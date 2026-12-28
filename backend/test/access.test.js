import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { test } from 'node:test';
import { hashPassword } from '../src/utils/security.js';
import { adaptiveOrder, rankCoinEarners } from '../src/utils/questionProgress.js';

test('the leaderboard returns 15 names and the full rank of a student outside the top 15', () => {
  const users = Array.from({ length: 18 }, (_, index) => ({ id: 'candidate-' + index, name: 'Candidate ' + index }));
  const totals = users.map((user, index) => ({ user_id: user.id, coins: 17 - index })).reverse();
  const leaderboard = rankCoinEarners(users[16].id, totals, users);

  assert.deepEqual(leaderboard.entries.map(entry => entry.name), users.slice(0, 15).map(user => user.name));
  assert.deepEqual(leaderboard.entries.map(entry => entry.rank), users.slice(0, 15).map((_, index) => index + 1));
  assert.deepEqual(leaderboard.viewer, { rank: 17, coins: 1, you: true, name: 'Candidate 16' });
  assert.equal(rankCoinEarners(users[17].id, totals, users).viewer, null);
});

test('adaptive mock ordering gives a weaker topic a larger share', () => {
  const bank = ['Strong', 'Weak'].flatMap(topic => Array.from({ length: 12 }, () => ({ subject_id: 'os', topic })));
  const topics = [
    { subjectId: 'os', topic: 'Strong', attempted: 15, correct: 15 },
    { subjectId: 'os', topic: 'Weak', attempted: 15, correct: 3 }
  ];
  const mock = adaptiveOrder(bank, topics).slice(0, 10);
  assert.ok(mock.filter(question => question.topic === 'Weak').length >= 7);
  assert.ok(mock.some(question => question.topic === 'Strong'));
});

test('sessions isolate data and enforce administrator access', async (t) => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'edumind-access-'));
  const listener = net.createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address();
  await new Promise(resolve => listener.close(resolve));

  const adminId = 'test-admin';
  const password = 'local-fixture-password';
  const secondAdminId = 'test-admin-two';
  const secondAdminPassword = 'other-fixture-password';
  await writeFile(path.join(dataDir, 'landing_studio_db.json'), JSON.stringify({
    users: [{
      id: adminId, email: 'fixture-owner@edumind.test', name: 'Fixture Admin',
      auth_provider: 'local', password_hash: hashPassword(password)
    }, {
      id: secondAdminId, email: 'fixture-second@edumind.test', name: 'Second Fixture Admin',
      auth_provider: 'local', password_hash: hashPassword(secondAdminPassword)
    }],
    workspaces: [{ id: 'ws_default', name: 'General Study Workspace' }]
  }));
  await writeFile(path.join(dataDir, 'exam_prep_db.json'), JSON.stringify({
    exam_prep_questions: [{
      id: 'q1', exam_id: 'gate_cs', subject_id: 'os', subject_name: 'Operating Systems',
      difficulty: 'Hard', question_text: 'Fixture question', correct_answer: 'A', topic: ' Scheduling '
    }]
  }));

  const base = 'http://127.0.0.1:' + port;
  const app = spawn(process.execPath, ['src/app.js'], {
    cwd: new URL('../', import.meta.url),
    env: {
      ...process.env, NODE_ENV: 'test', PORT: String(port), DB_MODE: 'auto', DB_HOST: '127.0.0.1', DB_PORT: '1',
      EDUMIND_DATA_DIR: dataDir, UPLOAD_DIR: path.join(dataDir, 'uploads'), ADMIN_USER_IDS: `${adminId},${secondAdminId}`,
      APP_ORIGINS: 'https://edumind.vercel.test', EMAIL_USER: '', EMAIL_PASS: '', BREVO_API_KEY: '', RESET_EMAIL_FROM: '',
      GOOGLE_CLIENT_ID: '', GEMINI_API_KEY: ''
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  app.stdout.on('data', chunk => { output += chunk; });
  app.stderr.on('data', chunk => { output += chunk; });
  t.after(async () => {
    if (app.exitCode === null && app.signalCode === null) {
      const closed = once(app, 'close');
      app.kill();
      await closed;
    }
    await rm(dataDir, { recursive: true, force: true });
  });

  async function request(url, { method = 'GET', cookie, json, form, headers = {}, status = 200 } = {}) {
    if (cookie) headers.Cookie = cookie;
    if (json !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + url, {
      method, headers, body: json === undefined ? form : JSON.stringify(json)
    });
    assert.equal(res.status, status, method + ' ' + url + ' — ' + await res.clone().text());
    return res;
  }
  const post = (url, json, cookie, status = 200) => request(url, { method: 'POST', json, cookie, status });
  const del = (url, cookie, status = 200) => request(url, { method: 'DELETE', cookie, status });

  let up = false;
  for (let i = 0; i < 50 && !up; i++) {
    up = await fetch(base + '/api/health').then(res => res.ok).catch(() => false);
    if (!up) await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(up, output);
  await request('/api/admin/students', { status: 401 });
  const missingApi = await request('/api/unused-route', { status: 404 });
  assert.equal((await missingApi.json()).message, 'API route not found.');
  await request('/api/examprep/tests?examId=unknown', { status: 400 });
  await request('/api/examprep/questions?examId=unknown', { status: 400 });
  const badJson = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(badJson.status, 400);
  await request('/api/workspaces?userId=' + adminId, { status: 401 });
  await request('/api/auth/signup', {
    method: 'POST', headers: { Origin: 'https://example.test' }, json: {}, status: 403
  });
  const proxiedLogin = { email: 'fixture-owner@edumind.test', password };
  const frontendOrigin = 'https://edumind.vercel.test';
  const proxyLogin = await request('/api/auth/login', {
    method: 'POST', headers: { Origin: frontendOrigin, 'Sec-Fetch-Site': 'same-origin' }, json: proxiedLogin
  });
  const proxyCookie = proxyLogin.headers.get('set-cookie').split(';')[0];
  await request('/api/admin/students', { cookie: proxyCookie });
  await request('/api/auth/login', {
    method: 'POST', headers: { Origin: frontendOrigin, 'Sec-Fetch-Site': 'cross-site' }, json: proxiedLogin, status: 403
  });

  await post('/api/auth/signup', { name: 'Local test', email: 'unprovisioned@edumind.test', password }, null, 400);
  await post('/api/auth/login', { email: 'unprovisioned@edumind.test', password }, null, 401);
  const aliceEmail = 'fixture-alice-admin@gmail.com';
  async function signup(name, email) {
    const res = await post('/api/auth/signup', { name, email, password, candidateId: 'shared-label', role: 'admin' }, null, 201);
    const cookie = res.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
    const { user } = await res.json();
    assert.equal(user.role, 'student');
    return { cookie: cookie.split(';')[0], id: user.id };
  }
  const alice = await signup('Alice', aliceEmail);
  const bobEmail = 'fixture-bob@outlook.com';
  const bob = await signup('Bob', bobEmail);
  await post('/api/auth/signup', { name: 'Duplicate', email: ` ${bobEmail.toUpperCase()} `, password }, null, 409);
  const bobLogin = await post('/api/auth/login', { email: ` ${bobEmail.toUpperCase()} `, password });
  assert.equal((await bobLogin.json()).user.id, bob.id);
  const deniedAdminLogin = await post('/api/auth/admin/login', { email: bobEmail, password }, bob.cookie, 403);
  assert.equal(deniedAdminLogin.headers.get('set-cookie'), null);
  assert.equal((await deniedAdminLogin.json()).message, 'This account does not have administrator access.');
  await post('/api/auth/admin/login', { email: 'fixture-owner@edumind.test', password: 'wrong-password' }, null, 401);
  const adminSession = await post('/api/auth/admin/login', { email: 'fixture-owner@edumind.test', password });
  const adminCookie = adminSession.headers.get('set-cookie').split(';')[0];
  const adminHeaders = { 'X-Admin-Password': encodeURIComponent(password) };
  assert.equal((await adminSession.json()).user.role, 'admin');
  await request('/api/admin/students', { cookie: adminCookie });
  await request('/api/admin/questions?search=first&search=second', { cookie: adminCookie, status: 400 });
  await request('/api/admin/students', { cookie: alice.cookie, status: 403 });
  await post('/api/admin/questions', { questionText: 'Student account edit' }, alice.cookie, 403);
  await post('/api/admin/questions/bulk', { questions: [] }, alice.cookie, 403);
  await request('/api/admin/library', { method: 'POST', cookie: alice.cookie, form: new FormData(), status: 403 });
  await request('/api/admin/library/some-resource', { method: 'PUT', cookie: alice.cookie, form: new FormData(), status: 403 });
  await del('/api/admin/library/some-resource', alice.cookie, 403);
  await request('/api/admin/questions/extract', { method: 'POST', cookie: alice.cookie, form: new FormData(), status: 403 });
  await request('/api/admin/students/' + bob.id, {
    method: 'PUT', cookie: adminCookie, json: { name: 'Attempted admin edit' }, status: 404
  });
  await del('/api/admin/students/' + bob.id, adminCookie, 404);
  await request('/api/auth/profile', { status: 401 });
  await request('/api/auth/profile', { method: 'PATCH', cookie: alice.cookie, json: { userId: bob.id, role: 'admin' }, status: 400 });
  await request('/api/admin/dashboards/ssc_chsl', {
    method: 'PUT', cookie: alice.cookie, json: { heading: 'Student edit', summary: 'Student edit' }, status: 403
  });
  const changes = { name: 'Bob Updated', candidateId: 'B-100', targetExam: 'SSC CHSL', email: 'fixture-bob-new@gmail.com' };
  await request('/api/auth/profile', { method: 'PATCH', cookie: bob.cookie, json: changes, status: 403 });
  const updated = await request('/api/auth/profile', {
    method: 'PATCH', cookie: bob.cookie, json: { ...changes, currentPassword: password }
  });
  await request('/api/auth/session', { cookie: bob.cookie, status: 401 });
  bob.cookie = updated.headers.get('set-cookie').split(';')[0];
  assert.equal((await updated.json()).user.name, 'Bob Updated');
  const own = await (await request('/api/auth/profile', { cookie: bob.cookie })).json();
  assert.equal(own.student.email, changes.email);
  assert.equal(own.student.targetExam, changes.targetExam);
  const roster = await (await request('/api/admin/students', { cookie: adminCookie })).json();
  assert.equal(roster.students.find(student => student.id === bob.id).targetExam, 'SSC CHSL');
  assert.ok(!('password_hash' in own.student));
  assert.equal((await (await request('/api/auth/session', { cookie: alice.cookie })).json()).user.id, alice.id);

  const sscPaper = {
    quizTitle: 'SSC CHSL Tier I mock', track: 'ssc_chsl',
    questions: [
      { id: 1, subjectId: 'ssc_quant', options: { A: 'One', B: 'Two' }, correctAnswer: 'A' },
      { id: 2, subjectId: 'ssc_english', options: { A: 'First', B: 'Second' }, correctAnswer: 'B' }
    ]
  };
  await post('/api/history', { quiz: sscPaper, userAnswers: { 1: 'A', 2: 'A' }, questionTimes: { 1: 5, 2: 12 } }, bob.cookie, 201);
  const adminSscProfile = await (await request('/api/admin/students/' + bob.id + '/performance', { cookie: adminCookie })).json();
  assert.deepEqual(adminSscProfile.subjectBreakdown.map(subject => subject.subjectId), ['ssc_english', 'ssc_reasoning', 'ssc_quant', 'ssc_awareness']);
  const quant = adminSscProfile.subjectBreakdown.find(subject => subject.subjectId === 'ssc_quant');
  const english = adminSscProfile.subjectBreakdown.find(subject => subject.subjectId === 'ssc_english');
  assert.deepEqual([quant.attemptedQuestions, quant.correctQuestions, quant.totalTime], [1, 1, 5]);
  assert.deepEqual([english.attemptedQuestions, english.correctQuestions, english.totalTime], [1, 0, 12]);

  const practiceRun = { id: 'daily-fixture', attempted: 3, completedAt: Date.now() - 1000 };
  await post('/api/examprep/practice-activity', practiceRun, null, 401);
  await post('/api/examprep/practice-activity', practiceRun, bob.cookie, 201);
  await post('/api/examprep/practice-activity', practiceRun, bob.cookie);
  const bobActivity = await (await request('/api/examprep/practice-activity', { cookie: bob.cookie })).json();
  assert.equal(bobActivity.activity.length, 1);
  assert.equal(bobActivity.activity[0].attempted, 3);
  const aliceActivity = await (await request('/api/examprep/practice-activity', { cookie: alice.cookie })).json();
  assert.deepEqual(aliceActivity.activity, []);
  const readOnlyProfile = await (await request('/api/admin/students/' + bob.id + '/performance', { cookie: adminCookie })).json();
  assert.equal(readOnlyProfile.student.name, 'Bob Updated');
  assert.equal(readOnlyProfile.practiceActivity[0].attempted, 3);
  await request('/api/admin/students/' + bob.id + '/performance', { cookie: alice.cookie, status: 403 });

  await t.test('dashboard creation and candidate records are scoped by exam', async () => {
    const studentsFor = async examId => (await request('/api/admin/students?examId=' + examId, { cookie: adminCookie })).json();
    const performanceFor = (examId, status = 200) => request(
      '/api/admin/students/' + bob.id + '/performance?examId=' + examId, { cookie: adminCookie, status }
    );
    assert.deepEqual((await studentsFor('gate_cs')).students.map(student => student.id), [alice.id]);
    const sscStudents = await studentsFor('ssc_chsl');
    assert.deepEqual(sscStudents.students.map(student => student.id), [bob.id]);
    assert.equal(sscStudents.metrics.totalExamsConducted, 1);
    await performanceFor('gate_cs', 404);
    assert.equal((await (await performanceFor('ssc_chsl')).json()).summary.totalTests, 1);

    const draft = { name: 'Fixture General Studies', summary: 'Fixture exam overview', subjects: ['Civics', 'History'], status: 'coming-soon' };
    await post('/api/admin/dashboards', draft, bob.cookie, 403);
    await post('/api/admin/dashboards', draft, adminCookie, 403);
    const create = () => request('/api/admin/dashboards', {
      method: 'POST', cookie: adminCookie, headers: adminHeaders, json: draft, status: 201
    });
    const { exam } = await (await create()).json();
    const catalog = await (await request('/api/examprep/dashboards')).json();
    assert.deepEqual(catalog.exams, [exam]);
    assert.equal(catalog.visibility[exam.id], 'coming-soon');
    await request('/api/examprep/dashboards/' + exam.id, { cookie: bob.cookie, status: 404 });
    await request('/api/examprep/questions?examId=' + exam.id, { cookie: bob.cookie, status: 404 });
    const { dashboard } = await (await request('/api/examprep/dashboards/' + exam.id, { cookie: adminCookie })).json();
    assert.equal(dashboard.summary, draft.summary);
    await request('/api/examprep/leaderboard?examId=' + exam.id, { cookie: bob.cookie, status: 404 });
    const saveNotes = async (examId, title) => {
      const form = new FormData();
      for (const [key, value] of Object.entries({ examId, kind: 'notes', title, content: 'Fixture notes' })) form.set(key, value);
      const saved = await request('/api/admin/library', {
        method: 'POST', cookie: adminCookie, headers: { 'X-Admin-Password': adminHeaders['X-Admin-Password'] }, form, status: 201
      });
      return (await saved.json()).id;
    };
    const customNotes = await saveNotes(exam.id, 'Civics notes');
    const gateNotes = await saveNotes('gate_cs', 'Algorithms notes');
    await request('/api/examprep/library?examId=' + exam.id, { cookie: bob.cookie, status: 404 });
    const subject = exam.subjects[1];
    const question = {
      examId: exam.id, subjectId: subject.id, topic: 'Elections', difficulty: 'Easy',
      questionText: '(PYQ) Fixture 2024 · Q01\n\nWhich answer is correct?', questionType: 'MCQ',
      optionA: 'First', optionB: 'Second', optionC: 'Third', optionD: 'Fourth', correctAnswer: 'A'
    };
    const { questionId } = await (await request('/api/admin/questions', {
      method: 'POST', cookie: adminCookie, headers: adminHeaders, json: question, status: 201
    })).json();
    const visibility = status => request('/api/admin/dashboards/' + exam.id + '/visibility', {
      method: 'PATCH', cookie: adminCookie, headers: adminHeaders, json: { status }
    });
    await visibility('visible');
    const resourcesFor = async examId => (await (await request('/api/examprep/library?examId=' + examId, { cookie: bob.cookie })).json()).resources;
    assert.deepEqual((await resourcesFor(exam.id)).map(item => item.id), [customNotes]);
    assert.deepEqual((await resourcesFor('gate_cs')).map(item => item.id), [gateNotes]);
    const flag = (important, cookie, status) => request('/api/admin/questions/' + questionId + '/importance', {
      method: 'PATCH', cookie, headers: adminHeaders, json: { examId: exam.id, important }, status
    });
    await flag(true, bob.cookie, 403);
    await flag(true, adminCookie, 200);
    const bank = await (await request('/api/examprep/questions?examId=' + exam.id)).json();
    assert.equal(bank.questions[0].important, true);
    assert.equal(bank.questions[0].pyqYear, 2024);
    const { quiz } = await (await post('/api/examprep/generate', { examId: exam.id, questionCount: 1 }, bob.cookie)).json();
    assert.equal(quiz.track, exam.id);
    assert.equal(quiz.questions[0].subjectId, subject.id);
    await visibility('deleted');
    const removed = await (await request('/api/examprep/dashboards')).json();
    assert.equal(removed.exams.some(item => item.id === exam.id), false);
    await request('/api/examprep/subjects?examId=' + exam.id, { cookie: bob.cookie, status: 404 });
    await visibility('visible');
    await request('/api/auth/profile', { method: 'PATCH', cookie: bob.cookie, json: { targetExam: exam.name } });
    assert.deepEqual((await studentsFor('ssc_chsl')).students, []);
    assert.deepEqual((await studentsFor(exam.id)).students.map(student => student.id), [bob.id]);
    assert.equal((await (await performanceFor(exam.id)).json()).summary.totalTests, 0);
    for (const mobileNumber of ['987654321', '98765432100', '+91 98765 43210', '98765abc10']) {
      await request('/api/auth/profile', { method: 'PATCH', cookie: bob.cookie, json: { mobileNumber }, status: 400 });
    }
    await request('/api/auth/profile', { method: 'PATCH', cookie: bob.cookie, json: { mobileNumber: '9876543210' } });
    assert.equal((await studentsFor(exam.id)).students[0].mobileNumber, '9876543210');
    await request('/api/auth/profile', { method: 'PATCH', cookie: bob.cookie, json: { targetExam: changes.targetExam } });

    const mockOptions = { examId: exam.id, questionCount: 1, selectionMode: 'analytics' };
    await post('/api/examprep/generate', mockOptions, bob.cookie, 400);
    const moreQuestions = Array.from({ length: 14 }, (_, index) => ({
      ...question, questionText: 'Election question ' + index, difficulty: 'Hard'
    }));
    await request('/api/admin/questions/bulk', { method: 'POST', cookie: adminCookie, headers: adminHeaders,
      json: { examId: exam.id, questions: moreQuestions }, status: 201 });
    const { questions } = await (await request('/api/examprep/questions?examId=' + exam.id)).json();
    const ids = questions.filter(item => item.difficulty === 'Hard').map(item => item.id);
    assert.equal(ids.length, 14);
    const practice = (id, questionIds) => ({
      id, examId: exam.id, attempted: questionIds.length, correct: 0, questionIds,
      answers: Object.fromEntries(questionIds.map(questionId => [questionId, 'B']))
    });
    // The saved score must come from the answer key, even if the submitted count is stale.
    await post('/api/examprep/practice-activity', {
      ...practice('rewards-fixture', ids), correct: ids.length, skipped: 2, questionSeconds: 90
    }, bob.cookie, 201);
    const saved = await (await request('/api/examprep/practice-activity', { cookie: bob.cookie })).json();
    const verified = saved.activity.find(run => run.id === 'rewards-fixture');
    assert.deepEqual([verified.attempted, verified.correct, verified.skipped, verified.questionSeconds], [ids.length, 0, 2, 90]);
    await post('/api/examprep/generate', mockOptions, bob.cookie, 400);
    await post('/api/examprep/practice-activity', practice('rewards-retry', [ids[0]]), bob.cookie, 201);
    await post('/api/examprep/generate', mockOptions, bob.cookie, 400);
    await post('/api/history', { quiz, userAnswers: { 1: 'A' } }, bob.cookie, 201);
    const readiness = await (await request('/api/examprep/generation-readiness?examId=' + exam.id, { cookie: bob.cookie })).json();
    assert.deepEqual(readiness.topics.map(({ attempted, correct }) => [attempted, correct]), [[15, 1]]);
    const adaptive = await (await post('/api/examprep/generate', { ...mockOptions, repeatMode: 'full' }, bob.cookie)).json();
    assert.equal(adaptive.quiz.selectionMode, 'analytics');
    const leaderboardPath = '/api/examprep/leaderboard?examId=' + exam.id;
    await request(leaderboardPath, { status: 401 });
    const rewards = await (await request(leaderboardPath, { cookie: bob.cookie })).json();
    assert.equal(rewards.coins, 29);
    assert.equal(rewards.milestone, 10_000);
    assert.equal(rewards.answered.length, 15);
    const leaderboard = await (await request(leaderboardPath, { cookie: alice.cookie })).json();
    assert.deepEqual(leaderboard.answered, []);
    assert.equal(leaderboard.entries[0].coins, 29);
    assert.equal(leaderboard.entries[0].name, changes.name);
    assert.deepEqual(rewards.viewer, { rank: 1, coins: 29, you: true, name: changes.name });
    assert.equal((await (await performanceFor('ssc_chsl')).json()).summary.coins, 0);
    const sscRewards = await (await request('/api/examprep/leaderboard?examId=ssc_chsl', { cookie: bob.cookie })).json();
    assert.equal(sscRewards.coins, 0);
    assert.deepEqual(sscRewards.entries, []);
    await request('/api/auth/profile', { method: 'PATCH', cookie: bob.cookie, json: { targetExam: exam.name } });
    assert.equal((await (await performanceFor(exam.id)).json()).summary.coins, 29);
    await request('/api/auth/profile', { method: 'PATCH', cookie: bob.cookie, json: { targetExam: changes.targetExam } });
    const yesterday = { ...practice('earlier-coin-attempt', [ids[0]]), completedAt: Date.now() - 86_400_000 };
    await post('/api/examprep/practice-activity', yesterday, alice.cookie, 201);
    await post('/api/examprep/practice-activity', { ...yesterday, completedAt: Date.now() }, alice.cookie);
    const afterRetry = await (await request(leaderboardPath, { cookie: alice.cookie })).json();
    assert.equal(afterRetry.coins, 2);
    await post('/api/examprep/practice-activity', practice('new-day-coin-attempt', [ids[0]]), alice.cookie, 201);
    const nextDay = await (await request(leaderboardPath, { cookie: alice.cookie })).json();
    assert.equal(nextDay.coins, 4);
  });

  const workspaceRes = await post('/api/workspaces', { name: 'Alice workspace', userId: bob.id }, alice.cookie, 201);
  const { workspace } = await workspaceRes.json();
  assert.equal(workspace.user_id, alice.id);
  const bobWorkspaces = await (await request('/api/workspaces?userId=' + alice.id, { cookie: bob.cookie })).json();
  assert.ok(!bobWorkspaces.workspaces.some(item => item.id === workspace.id));
  await del('/api/workspaces/' + workspace.id, bob.cookie, 404);

  await t.test('studio rejects invalid metadata and malformed uploads without saving partial records', async () => {
    await post('/api/workspaces', { name: ['not text'] }, alice.cookie, 400);
    await post('/api/workspaces', { name: 'x'.repeat(151) }, alice.cookie, 400);
    await post('/api/workspaces', { name: 'Valid', description: {} }, alice.cookie, 400);
    await post('/api/files/note', { title: 'Notes', content: {} }, alice.cookie, 400);
    await post('/api/files/note', { title: 'n'.repeat(252) }, alice.cookie, 400);
    await request('/api/files?workspaceId=ws_default&workspaceId=other', { cookie: alice.cookie, status: 404 });
    const uploadPath = '/api/files/upload?workspaceId=' + workspace.id;
    const files = new FormData();
    files.append('files', new Blob(['First']), 'first.txt');
    files.append('files', new Blob(['Second']), 'a'.repeat(256) + '.txt');
    await request(uploadPath, { method: 'POST', cookie: alice.cookie, form: files, status: 400 });
    await request(uploadPath, { method: 'POST', cookie: alice.cookie, headers: { 'Content-Type': 'multipart/form-data' }, form: 'missing-boundary', status: 400 });
    const result = await (await request('/api/files?workspaceId=' + workspace.id, { cookie: alice.cookie })).json();
    assert.deepEqual(result.sources, []);
  });

  const noteRes = await post('/api/files/note', {
    workspaceId: 'ws_default', userId: bob.id, title: 'Notes', content: 'Alice study material'
  }, alice.cookie, 201);
  const { note } = await noteRes.json();
  assert.equal(note.user_id, alice.id);
  const upload = new FormData();
  upload.append('files', new Blob(['Class outline'], { type: 'text/plain' }), 'outline.txt');
  upload.append('files', new Blob(['Another outline'], { type: 'text/plain' }), 'outline.txt');
  await request('/api/files/upload?workspaceId=' + workspace.id, { method: 'POST', cookie: bob.cookie, form: upload, status: 404 });
  const { files } = await (await request('/api/files/upload?workspaceId=' + workspace.id, { method: 'POST', cookie: alice.cookie, form: upload, status: 201 })).json();
  assert.equal(files.length, 2);
  assert.notEqual(files[0].filename, files[1].filename);
  assert.equal(await (await request('/api/files/' + files[1].id + '/content', { cookie: alice.cookie })).text(), 'Another outline');
  await del('/api/files/' + files[1].id, alice.cookie);
  await request('/api/files/' + files[1].id + '/content', { cookie: alice.cookie, status: 404 });
  const notePath = '/api/files/' + note.id + '/content';
  assert.equal(await (await request(notePath, { cookie: alice.cookie })).text(), 'Alice study material');
  await rm(path.join(dataDir, 'uploads', note.filename));
  const storedNote = await request(notePath, { cookie: alice.cookie });
  assert.equal(await storedNote.text(), 'Alice study material');
  assert.match(storedNote.headers.get('cache-control'), /no-store/);
  await request(notePath, { cookie: bob.cookie, status: 404 });
  await request(notePath, { status: 401 });
  await request('/uploads/' + note.filename, { status: 404 });
  await del('/api/files/' + note.id, bob.cookie, 404);
  await post('/api/ai/generate-quiz', { sourceIds: [note.id], userId: alice.id }, bob.cookie, 404);
  await post('/api/ai/generate-quiz', { sourceIds: [note.id], questionCount: 1.5 }, alice.cookie, 400);
  await post('/api/ai/chat', { messages: [null], userQuery: 'Hello' }, alice.cookie, 400);
  const unavailableQuiz = await post('/api/ai/generate-quiz', { sourceIds: [note.id] }, alice.cookie, 503);
  assert.match((await unavailableQuiz.json()).message, /Gemini is available/);
  const offlineReply = await (await post('/api/ai/chat', { sourceIds: [note.id], userQuery: 'Summarize the notes.' }, alice.cookie)).json();
  assert.doesNotMatch(offlineReply.reply, /GEMINI_API_KEY|\.env/);
  const aliceChat = await (await request('/api/ai/chat-history', { cookie: alice.cookie })).json();
  assert.equal(aliceChat.messages.length, 2);
  const bobChat = await (await request('/api/ai/chat-history?userId=' + alice.id, { cookie: bob.cookie })).json();
  assert.equal(bobChat.messages.length, 0);
  await del('/api/ai/chat-history?workspaceId=' + workspace.id, bob.cookie, 404);

  const coaching = {
    weakTopics: [{ topic: 'Deadlocks', subject: 'Operating Systems', wrong: 2, skipped: 1, correct: 0 }],
    subjects: [{ subject: 'Operating Systems', attempted: 2, correct: 0 }],
    papers: [
      { title: 'Latest fixture mock', earnedMarks: 1, maximumMarks: 3, incorrectCount: 2, unattemptedCount: 0, wrongTime: 60 },
      { title: 'Earlier fixture mock', earnedMarks: 2, maximumMarks: 3, incorrectCount: 0, unattemptedCount: 1, wrongTime: 0 }
    ]
  };
  const coachRequest = { workspaceId: 'ws_gate_prep', userQuery: 'What are my weak topics?', performanceContext: coaching };
  await post('/api/ai/chat', coachRequest, null, 401);
  const coachReply = await (await post('/api/ai/chat', coachRequest, alice.cookie)).json();
  assert.match(coachReply.reply, /Deadlocks.*2 wrong, 1 skipped/);
  assert.match(coachReply.reply, /Latest fixture mock/);
  assert.match(coachReply.reply, /Earlier fixture mock/);
  await post('/api/ai/chat', { ...coachRequest, performanceContext: { ...coaching, papers: [], weakTopics: null } }, alice.cookie, 400);
  const coachHistory = await (await request('/api/ai/chat-history?workspaceId=ws_gate_prep', { cookie: alice.cookie })).json();
  assert.equal(coachHistory.messages.find(message => message.sender === 'user').text, coachRequest.userQuery);
  const sscChat = { ...coachRequest, workspaceId: 'ws_ssc_prep', userQuery: 'What are my weak SSC topics?' };
  const sscReply = await (await post('/api/ai/chat', sscChat, alice.cookie)).json();
  assert.match(sscReply.reply, /2 wrong, 1 skipped/);
  const sscHistory = await (await request('/api/ai/chat-history?workspaceId=ws_ssc_prep', { cookie: alice.cookie })).json();
  assert.ok(sscHistory.messages.some(message => message.text === sscChat.userQuery));
  assert.ok(sscHistory.messages.every(message => message.text !== coachRequest.userQuery));
  const otherStudentHistory = await (await request('/api/ai/chat-history?workspaceId=ws_ssc_prep', { cookie: bob.cookie })).json();
  assert.deepEqual(otherStudentHistory.messages, []);


  const attempt = { quiz: { id: 'demo', quizTitle: 'Practice', questions: [] }, userId: bob.id };
  await post('/api/history', { quiz: { questions: [null] } }, alice.cookie, 400);
  await post('/api/history', { ...attempt, timeTakenSeconds: -1 }, alice.cookie, 400);
  await post('/api/history', { quiz: { ...attempt.quiz, quizTitle: {} } }, alice.cookie, 400);
  const saved = await (await post('/api/history', attempt, alice.cookie, 201)).json();
  assert.equal(saved.userId, alice.id);
  const history = await (await request('/api/history?category=studio', { cookie: alice.cookie })).json();
  assert.equal(history.history[0].id, saved.attemptId);
  const bobHistory = await (await request('/api/history?category=studio&userId=' + alice.id, { cookie: bob.cookie })).json();
  assert.equal(bobHistory.history.length, 0);
  await del('/api/history/' + saved.attemptId, bob.cookie, 404);

  await post('/api/examprep/generate', { publish: true }, bob.cookie, 403);
  await post('/api/examprep/generate', { weeklyQuestionIds: ['fixture'], timeLimitMinutes: 5 }, bob.cookie, 403);
  const privateTest = (await (await post('/api/examprep/generate', { testTitle: 'Admin only' }, alice.cookie)).json()).quiz;
  assert.notEqual(privateTest.quizTitle, 'Admin only');
  await post('/api/examprep/generate', { publish: true }, adminCookie, 403);
  await request('/api/examprep/generate', {
    method: 'POST', json: { publish: true, testTitle: 'x'.repeat(256) }, cookie: adminCookie, headers: { ...adminHeaders }, status: 400
  });
  const publicTest = (await (await request('/api/examprep/generate', {
    method: 'POST', json: { publish: true, testTitle: '  Custom mock  ' }, cookie: adminCookie, headers: { ...adminHeaders }
  })).json()).quiz;
  assert.equal(publicTest.quizTitle, 'Custom mock');
  const aliceTests = (await (await request('/api/examprep/tests', { cookie: alice.cookie })).json()).tests;
  const guestTests = (await (await request('/api/examprep/tests')).json()).tests;
  assert.ok(aliceTests.some(item => item.id === privateTest.id));
  assert.equal(guestTests.find(item => item.id === publicTest.id).title, 'Custom mock');
  assert.ok(!guestTests.some(item => item.id === privateTest.id));
  await del('/api/examprep/tests/' + privateTest.id, bob.cookie, 404);
  await del('/api/examprep/tests/' + publicTest.id, bob.cookie, 404);
  await del('/api/examprep/tests/' + publicTest.id, adminCookie, 403);
  await request('/api/examprep/tests/' + publicTest.id, { method: 'DELETE', cookie: adminCookie, headers: { ...adminHeaders } });
  await del('/api/examprep/tests/' + privateTest.id, alice.cookie);

  await request('/api/admin/question-reports', { status: 401 });
  await request('/api/admin/question-reports', { cookie: bob.cookie, status: 403 });
  await request('/api/admin/question-reports/example/resolve', { method: 'PATCH', cookie: bob.cookie, status: 403 });
  await post('/api/examprep/questions/unknown/reports', { reason: 'image_problem' }, null, 404);
  await post('/api/examprep/questions/q1/reports', { reason: 'unsupported' }, null, 400);
  await post('/api/examprep/questions/q1/reports', { reason: 'wrong_answer', details: 'Check the expected option.' }, null, 201);
  const inbox = await (await request('/api/admin/question-reports', { cookie: adminCookie })).json();
  assert.equal(inbox.total, 1);
  assert.equal(inbox.reports[0].question, 'Fixture question');
  assert.equal(inbox.reports[0].status, 'open');
  assert.equal(inbox.reports[0].examId, 'gate_cs');
  assert.equal((await (await request('/api/admin/question-reports?examId=ssc_chsl', { cookie: adminCookie })).json()).total, 0);
  const enquiry = { category: 'Problem', email: 'candidate@example.test', message: 'I need help with my exam.', examId: 'ssc_chsl' };
  await post('/api/support', enquiry, null, 401);
  await post('/api/support', { ...enquiry, examId: 'unknown' }, bob.cookie, 400);
  await post('/api/support', enquiry, bob.cookie, 201);
  await request('/api/admin/candidate-messages?examId=ssc_chsl', { cookie: bob.cookie, status: 403 });
  const gateInbox = await (await request('/api/admin/candidate-messages?examId=gate_cs', { cookie: adminCookie })).json();
  assert.equal(gateInbox.messages.length, 0);
  const sscInbox = await (await request('/api/admin/candidate-messages?examId=ssc_chsl', { cookie: adminCookie })).json();
  assert.equal(sscInbox.messages[0].message, enquiry.message);
  assert.equal(sscInbox.openCount, 1);
  await request('/api/admin/candidate-messages/ssc_chsl/' + sscInbox.messages[0].id + '/resolve', {
    method: 'PATCH', cookie: adminCookie, headers: adminHeaders, json: { resolved: true }
  });
  await post('/api/support', { ...enquiry, message: 'This is a new open enquiry.' }, bob.cookie, 201);
  const orderedMessages = await (await request('/api/admin/candidate-messages?examId=ssc_chsl&status=all', { cookie: adminCookie })).json();
  assert.equal(orderedMessages.totalCount, 2);
  assert.equal(orderedMessages.openCount, 1);
  assert.equal(orderedMessages.messages[0].resolvedAt, null);
  assert.ok(orderedMessages.messages[1].resolvedAt);
  await post('/api/examprep/questions/ssc-starter-1/reports', { reason: 'unclear_wording', details: 'The instructions need clarification.' }, null, 201);
  const sscReports = await (await request('/api/admin/question-reports?examId=ssc_chsl', { cookie: adminCookie })).json();
  assert.equal(sscReports.reports[0].questionId, 'ssc-starter-1');
  const gateReports = await (await request('/api/admin/question-reports?examId=gate_cs', { cookie: adminCookie })).json();
  assert.equal(gateReports.total, 1);

  const bulkDelete = (json, cookie, status = 200, headers = {}) => request('/api/admin/questions/bulk', {
    method: 'DELETE', json, cookie, status, headers: { ...headers }
  });
  const gateQuestionIds = { examId: 'gate_cs', ids: ['q1'] };
  await bulkDelete(gateQuestionIds, null, 401);
  await bulkDelete(gateQuestionIds, bob.cookie, 403);
  await bulkDelete(gateQuestionIds, adminCookie, 403);
  await bulkDelete(gateQuestionIds, adminCookie, 403, { 'X-Admin-Password': encodeURIComponent(secondAdminPassword) });
  await bulkDelete({ examId: 'gate_cs', ids: ['q1', null] }, adminCookie, 400, adminHeaders);
  await request('/api/admin/questions/bulk', {
    method: 'POST', json: { questions: [{ question: 'Disposable bulk deletion fixture', subjectId: 'os', topic: 'scheduling' }] },
    cookie: adminCookie, status: 201, headers: { ...adminHeaders }
  });
  const gateBank = await (await request('/api/admin/questions', { cookie: adminCookie })).json();
  const disposableId = gateBank.questions.find(item => item.question === 'Disposable bulk deletion fixture').id;
  const { groups } = await (await request('/api/admin/topics?examId=gate_cs', { cookie: adminCookie })).json();
  assert.equal(groups.length, 1);
  assert.equal(groups[0].id, 'os');
  assert.equal(groups[0].count, 2);
  assert.equal(groups[0].topics.length, 1);
  assert.equal(groups[0].topics[0].count, 2);
  const topicQuestions = await (await request('/api/admin/questions?subjectId=os&topic=Scheduling', { cookie: adminCookie })).json();
  assert.deepEqual(new Set(topicQuestions.questions.map(question => question.id)), new Set(['q1', disposableId]));
  const sscBank = await (await request('/api/admin/questions?examId=ssc_chsl', { cookie: adminCookie })).json();
  const sscId = sscBank.questions[0].id;
  const deletion = await bulkDelete({ examId: 'gate_cs', ids: ['q1', disposableId, 'q1', sscId] }, adminCookie, 200, adminHeaders);
  assert.equal((await deletion.json()).deletedCount, 2);
  const remaining = await (await request('/api/admin/questions?examId=ssc_chsl', { cookie: adminCookie })).json();
  assert.equal(remaining.total, sscBank.total);
  assert.equal((await (await bulkDelete(gateQuestionIds, adminCookie, 200, adminHeaders)).json()).deletedCount, 0);
  await bulkDelete({ examId: 'ssc_chsl', ids: [sscId] }, adminCookie, 403);

  await t.test('GATE papers load one complete set in original order', async () => {
    const makeQuestions = (year, set, count) => Array.from({ length: count }, (_, index) => ({
      subjectId: 'os', questionType: 'MCQ', correctAnswer: 'A',
      questionText: `(PYQ) GATE ${year} ${set} · Q${count - index}\n\nFixture question`
    }));
    await request('/api/admin/questions/bulk', {
      method: 'POST', cookie: adminCookie, headers: adminHeaders, status: 201,
      json: { questions: [
        ...makeQuestions(2026, 'CS1', 65), ...makeQuestions(2026, 'CS2', 65), ...makeQuestions(2025, 'CS1', 1)
      ] }
    });
    const endpoint = '/api/examprep/pyq-papers/start';
    await post(endpoint, { year: 2026, set: 'CS1' }, null, 401);
    await post(endpoint, { year: 2026 }, bob.cookie, 400);
    await post(endpoint, { year: 2025, set: 'CS1' }, bob.cookie, 404);
    const startPaper = async (set, cookie) => (await (await post(endpoint, { year: 2026, set }, cookie)).json()).quiz;
    const first = await startPaper('CS1', bob.cookie);
    const second = await startPaper('CS2', bob.cookie);
    for (const [quiz, set] of [[first, 'CS1'], [second, 'CS2']]) {
      assert.equal(quiz.timeLimitMinutes, 180);
      assert.equal(quiz.totalQuestions, 65);
      assert.deepEqual(quiz.questions.map(item => item.pyqPaper), Array.from({ length: 65 }, (_, index) =>
        ({ year: 2026, set, number: index + 1 })));
    }
    assert.equal((await startPaper('CS1', bob.cookie)).id, first.id);
    assert.notEqual((await startPaper('CS1', alice.cookie)).id, first.id);
    await post('/api/history', { quiz: first, userAnswers: { 1: 'A' } }, alice.cookie, 404);
  });

  await post('/api/auth/google', { email: aliceEmail }, null, 503);
  await post('/api/auth/forgot-password', { email: aliceEmail }, null, 503);
  await request('/api/auth/logout', { method: 'POST', cookie: alice.cookie, status: 204 });
  await request('/api/auth/session', { cookie: alice.cookie, status: 401 });
});
