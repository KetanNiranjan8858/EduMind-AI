import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import mysql from 'mysql2/promise';
import { hashPassword } from '../src/utils/security.js';

const mysqlPort = Number(process.env.EDUMIND_TEST_MYSQL_PORT);
const userId = 'fixture-admin';
const email = 'fixture-owner@gmail.com';
const studentEmail = 'fixture-student@gmail.com';
const password = 'fixture-password';
const legacyQuestion = {
  id: 'legacy-q', exam_id: 'gate_cs', subject_id: 'os', subject_name: 'Operating Systems',
  difficulty: 'Hard', question_text: 'Legacy question', correct_answer: 'A',
  option_a: 'A1', option_b: 'B1', option_c: 'C1', option_d: 'D1'
};

function libraryPdfFixture() {
  const firstPage = 'BT /F1 20 Tf 20 350 Td (First preview page) Tj ET';
  const secondPage = 'BT /F1 20 Tf 20 350 Td (Second preview page) Tj ET';
  const resource = '/MediaBox [0 0 300 380] /Resources << /Font << /F1 7 0 R >> >>';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R ' + resource + ' /Contents 5 0 R >>',
    '<< /Type /Page /Parent 2 0 R ' + resource + ' /Contents 6 0 R >>',
    ...[firstPage, secondPage].map(page => `<< /Length ${page.length} >>\nstream\n${page}\nendstream`),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  const xref = pdf.length;
  return pdf + `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}

async function prepareMySQL(port, passwordHash) {
  const db = await mysql.createConnection({ host: '127.0.0.1', port, user: 'root' });
  const name = 'edumind_test_' + randomUUID().replaceAll('-', '');
  await db.query('CREATE DATABASE ??', [name]);
  await db.changeUser({ database: name });
  const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
  const oldQuestionTable = schema.match(/CREATE TABLE IF NOT EXISTS exam_prep_questions [\s\S]*?;/)[0]
    .replace(/^.*(?:question_type|image_name|negative_marks|\bmarks DECIMAL).*\r?\n/gm, '')
    .replace('VARCHAR(255) NOT NULL', 'VARCHAR(10) NOT NULL');
  const userTable = schema.match(/CREATE TABLE IF NOT EXISTS users [\s\S]*?;/)[0];
  await db.query(oldQuestionTable);
  await db.query(userTable);
  await db.query('INSERT INTO exam_prep_questions SET ?', [legacyQuestion]);
  await db.query('INSERT INTO users SET ?', [{ id: userId, email, name: 'Fixture Admin', password_hash: passwordHash }]);
  await db.query('INSERT INTO users SET ?', [{
    id: 'fixture-student', name: 'Fixture Student', email: studentEmail, password_hash: passwordHash
  }]);
  return { db, name };
}

async function exercisePersistence(t, mode) {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'edumind-storage-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  const passwordHash = hashPassword(password);
  const landingFile = path.join(dataDir, 'landing_studio_db.json');
  const prepFile = path.join(dataDir, 'exam_prep_db.json');
  await writeFile(landingFile, JSON.stringify({
    users: [{ id: userId, name: 'Fixture Admin', email, password_hash: passwordHash }, {
      id: 'fixture-student', name: 'Fixture Student', email: studentEmail, password_hash: passwordHash
    }],
    exam_attempts: [{
      id: 'legacy-attempt', user_id: userId, workspace_id: 'ws_gate_prep',
      quiz_json: JSON.stringify({ quizTitle: 'Legacy Exam', questions: [] })
    }]
  }));
  await writeFile(prepFile, JSON.stringify({ exam_prep_questions: [legacyQuestion] }));
  const originalPrepContent = await readFile(prepFile, 'utf8');
  const mysqlFixture = mode === 'mysql' ? await prepareMySQL(mysqlPort, passwordHash) : null;
  if (mysqlFixture) t.after(() => mysqlFixture.db.end());

  const listener = net.createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address();
  await new Promise(resolve => listener.close(resolve));

  const base = 'http://127.0.0.1:' + port;
  let processHandle;
  let cookie;
  let startupOutput = '';
  async function stop() {
    if (!processHandle || processHandle.exitCode !== null || processHandle.signalCode !== null) return;
    const closed = once(processHandle, 'close');
    processHandle.kill();
    await closed;
  }
  t.after(stop);

  async function request(url, { method = 'GET', payload, form, expected = 200 } = {}) {
    const headers = {};
    if (payload !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    if ((url.startsWith('/api/admin/') && method !== 'GET') || payload?.publish === true || payload?.weeklyQuestionIds) {
      headers['X-Admin-Password'] = encodeURIComponent(password);
    }
    const response = await fetch(base + url, { method, headers, body: form || JSON.stringify(payload) });
    const result = await response.json();
    assert.equal(response.status, expected, method + ' ' + url + ' ' + JSON.stringify(result));
    const session = response.headers.get('set-cookie');
    if (session) cookie = session.split(';')[0];
    return result;
  }

  async function start({ database = mysqlFixture?.name || 'unused', signIn = true } = {}) {
    cookie = null;
    startupOutput = '';
    processHandle = spawn(process.execPath, ['src/app.js'], {
      cwd: new URL('../', import.meta.url),
      env: {
        ...process.env, NODE_ENV: 'test', PORT: String(port), DB_MODE: mode, DB_HOST: '127.0.0.1',
        DB_NAME: database, DB_USER: 'root', DB_PASSWORD: '',
        DB_PORT: mysqlFixture ? String(mysqlPort) : '1', EDUMIND_DATA_DIR: dataDir,
        UPLOAD_DIR: path.join(dataDir, 'uploads'), ADMIN_USER_IDS: userId, GEMINI_API_KEY: ''
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    processHandle.stdout.on('data', chunk => { startupOutput += chunk; });
    processHandle.stderr.on('data', chunk => { startupOutput += chunk; });

    let health;
    for (let attempts = 0; attempts < 80; attempts++) {
      health = await fetch(base + '/api/health').then(response => response.json()).catch(() => null);
      if (health?.status === 'healthy' || processHandle.exitCode !== null) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(health?.storage, mode, startupOutput);
    if (signIn) await request('/api/auth/login', { method: 'POST', payload: { email, password } });
  }

  await start();
  const topicDraft = { examId: 'gate_cs', subjectId: 'os', name: 'Reusable scheduling topic' };
  const addTopic = payload => request('/api/admin/topics', { method: 'POST', payload, expected: 201 });
  assert.equal((await addTopic(topicDraft)).created, true);
  const duplicateTopic = await request('/api/admin/topics', {
    method: 'POST', payload: { ...topicDraft, name: ' reusable SCHEDULING topic ' }
  });
  assert.equal(duplicateTopic.created, false);
  const sscQuery = '?examId=ssc_chsl';
  const { subjects } = await request('/api/examprep/subjects' + sscQuery);
  assert.deepEqual(subjects.map(subject => subject.questionCount), [8, 2, 2, 2, 2]);
  const { questions: sscQuestions } = await request('/api/examprep/questions' + sscQuery);
  assert.equal(sscQuestions.length, 8);
  const sscDashboard = { heading: 'Fixture SSC Prep', summary: 'Edited overview', announcement: 'New practice available' };
  await request('/api/admin/dashboards/ssc_chsl', { method: 'PUT', payload: sscDashboard });
  const sscNotes = new FormData();
  sscNotes.set('examId', 'ssc_chsl');
  sscNotes.set('kind', 'notes');
  sscNotes.set('title', 'Fixture SSC notes');
  sscNotes.set('content', 'An SSC preparation note.');
  const { id: sscNoteId } = await request('/api/admin/library', { method: 'POST', form: sscNotes, expected: 201 });
  const sscMock = await request('/api/examprep/generate', {
    method: 'POST', payload: { examId: 'ssc_chsl', subjectIds: ['ssc_quant'], questionCount: 2, timeLimitMinutes: 2 }
  });
  assert.equal(sscMock.quiz.track, 'ssc_chsl');
  assert.ok(sscMock.quiz.questions.every(question => question.subjectId === 'ssc_quant'));
  const { quiz: easyMock } = await request('/api/examprep/generate', {
    method: 'POST', payload: { examId: 'ssc_chsl', difficulty: 'Easy', questionCount: 2 }
  });
  assert.equal(easyMock.difficulty, 'Easy');
  assert.ok(easyMock.questions.every(question => question.difficulty === 'Easy'));
  await request('/api/examprep/generate', {
    method: 'POST', payload: { examId: 'ssc_chsl', difficulty: 'Hard', questionCount: 2 }, expected: 404
  });
  assert.ok(!(await request('/api/examprep/tests')).tests.some(test => test.title === sscMock.quiz.quizTitle));
  const weeklySsc = { examId: 'ssc_chsl', publish: true, weeklyQuestionIds: [sscQuestions[0].id], timeLimitMinutes: 5 };
  await request('/api/examprep/generate', {
    method: 'POST', payload: { ...weeklySsc, weeklyQuestionIds: ['legacy-q'] }, expected: 400
  });
  const { quiz: publishedSsc } = await request('/api/examprep/generate', { method: 'POST', payload: weeklySsc });
  assert.ok(publishedSsc.weeklyChallenge?.week);
  assert.ok((await request('/api/examprep/tests' + sscQuery)).tests.some(test => test.id === publishedSsc.id));
  assert.ok(!(await request('/api/examprep/tests')).tests.some(test => test.id === publishedSsc.id));


  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/vWQAAAAASUVORK5CYII=', 'base64');
  const image = new FormData();
  image.append('file', new Blob([png], { type: 'image/png' }), 'diagram.png');
  await request('/api/admin/questions/extract', { method: 'POST', form: image, expected: 503 });
  const invalidImage = new FormData();
  invalidImage.append('file', new Blob(['not an image'], { type: 'image/png' }), 'bad.png');
  await request('/api/admin/question-images', { method: 'POST', form: invalidImage, expected: 400 });
  const { imageUrl } = await request('/api/admin/question-images', { method: 'POST', form: image, expected: 201 });
  const notes = new FormData();
  notes.set('kind', 'notes');
  notes.set('title', 'Fixture notes');
  notes.set('subject', 'Operating Systems');
  notes.set('content', 'A note on scheduling.');
  const { id: noteId } = await request('/api/admin/library', { method: 'POST', form: notes, expected: 201 });

  const book = new FormData();
  book.set('kind', 'pyq');
  book.set('title', 'Fixture PYQ book');
  book.set('file', new Blob([libraryPdfFixture()], { type: 'application/pdf' }), 'book.pdf');
  const { id: bookId } = await request('/api/admin/library', { method: 'POST', form: book, expected: 201 });

  const { questions: initialQuestions } = await request('/api/admin/questions');
  assert.equal(initialQuestions[0].questionType, 'MCQ');
  assert.equal(initialQuestions[0].marks, 2);
  assert.equal(initialQuestions[0].negativeMarks, 0.66);
  const editedQuestion = {
    subjectId: 'os', questionText: 'Edited numerical question', questionType: 'NAT',
    difficulty: 'Hard', marks: 2, negativeMarks: 0, correctAnswer: '1234567890.125', explanation: 'First explanation', imageUrl
  };
  await request('/api/admin/questions/legacy-q', { method: 'PUT', payload: editedQuestion });
  await request('/api/admin/questions/legacy-q/explanation', { method: 'PATCH', payload: { explanation: 'Saved explanation' } });
  await request('/api/admin/questions/missing', { method: 'PUT', payload: editedQuestion, expected: 404 });

  const multiSelect = {
    subjectId: 'os', topic: 'Scheduling', questionText: 'Select two answers', questionType: 'MSQ',
    optionA: 'One', optionB: 'Two', optionC: 'Three', optionD: 'Four', correctAnswer: 'A, C',
    marks: 1.5, negativeMarks: 0
  };
  const { questionId } = await request('/api/admin/questions', { method: 'POST', payload: multiSelect, expected: 201 });
  await request('/api/admin/questions/bulk', {
    method: 'POST', payload: { questions: [multiSelect, { questionText: '' }] }, expected: 400
  });
  const { addedCount } = await request('/api/admin/questions/bulk', {
    method: 'POST', payload: { questions: [{ ...editedQuestion, subjectId: 'fixture_custom', subjectName: 'Custom subject', questionText: 'Bulk numeric question' }] }, expected: 201
  });
  assert.equal(addedCount, 1);
  const { groups: initialGroups } = await request('/api/admin/topics');
  const customCode = initialGroups.find(subject => subject.id === 'fixture_custom').code;
  assert.match(customCode, /^\d{2}$/);
  const payload = { quiz: { quizTitle: 'Studio paper', questions: [{ id: 1 }] }, userAnswers: { 1: 'A' } };
  const studio = await request('/api/history', { method: 'POST', payload, expected: 201 });
  const prepPayload = {
    category: 'examprep',
    quiz: {
      sessionId: 'fixture-student-mock',
      quizTitle: 'Mixed question mock',
      questions: [
        { id: 1, questionType: 'MSQ', marks: 2, correctAnswer: 'A,C' },
        { id: 2, questionType: 'NAT', marks: 2, correctAnswer: '[-2.5, -1.5]' },
        { id: 3, questionType: 'MCQ', marks: 1, negativeMarks: 0.33, correctAnswer: 'B' },
        { id: 4, questionType: 'NAT', marks: 1, correctAnswer: '0' },
        { id: 5, questionType: 'MSQ', marks: 1, correctAnswer: 'A,B' }
      ]
    },
    userAnswers: { 1: ['C', 'A'], 2: '-1.50', 3: 'A', 4: '', 5: ['A'] },
    stats: { correctCount: 5, overallPercentage: 100 }
  };
  const prep = await request('/api/history', { method: 'POST', payload: prepPayload, expected: 201 });
  const repeated = await request('/api/history', { method: 'POST', payload: prepPayload, expected: 201 });
  assert.equal(repeated.attemptId, prep.attemptId);

  await request('/api/examprep/practice-activity', {
    method: 'POST', payload: { id: 'practice-persistence', attempted: 2, completedAt: Date.now() }, expected: 201
  });
  await request('/api/examprep/practice-activity', {
    method: 'POST', payload: { id: 'practice-persistence', attempted: 2, correct: 1, examId: 'ssc_chsl', questionIds: sscQuestions.slice(0, 2).map(question => question.id) }
  });
  await request('/api/examprep/practice-activity', {
    method: 'POST', payload: { id: 'practice-persistence', attempted: 2, correct: 3 }, expected: 400
  });
  await request('/api/examprep/practice-activity', {
    method: 'POST', payload: { id: 'practice-persistence', attempted: 2, correct: 1 }
  });
  await request('/api/examprep/practice-activity', {
    method: 'POST', payload: { id: 'practice-persistence', attempted: 2, correct: 2 }
  });

  const reportUrl = '/api/examprep/questions/' + questionId + '/reports';
  const reportPayload = { reason: 'wrong_answer', details: 'Recheck option C for this fixture.' };
  await request(reportUrl, { method: 'POST', payload: reportPayload, expected: 201 });
  const duplicate = await request(reportUrl, { method: 'POST', payload: reportPayload });
  assert.equal(duplicate.duplicate, true);
  await request(reportUrl, { method: 'POST', payload: { reason: 'image_problem', details: 'x'.repeat(501) }, expected: 400 });

  if (mysqlFixture) {
    const { db } = mysqlFixture;
    await db.query("CREATE TRIGGER reject_fixture_update BEFORE UPDATE ON exam_prep_questions FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'fixture write rejected'");
    await request('/api/admin/questions/legacy-q', {
      method: 'PUT', payload: { ...editedQuestion, questionText: 'Must not spill to JSON' }, expected: 500
    });
    assert.equal(await readFile(prepFile, 'utf8'), originalPrepContent);
    await db.query('DROP TRIGGER reject_fixture_update');
  }

  const preRestartCookie = cookie;
  await stop();
  await start({ signIn: !mysqlFixture });
  if (mysqlFixture) {
    cookie = preRestartCookie;
    const { user } = await request('/api/auth/session');
    assert.equal(user.id, userId);
    const logout = await fetch(base + '/api/auth/logout', { method: 'POST', headers: { Cookie: cookie } });
    assert.equal(logout.status, 204);
    await request('/api/auth/session', { expected: 401 });
    await request('/api/auth/login', { method: 'POST', payload: { email, password } });
  }
  const { groups: savedTopics } = await request('/api/admin/topics?examId=gate_cs&subjectId=os');
  assert.deepEqual(savedTopics[0].topics.find(topic => topic.name === topicDraft.name), { name: topicDraft.name, count: 0 });
  const sscTopics = await request('/api/admin/topics?examId=ssc_chsl');
  assert.ok(!Object.values(sscTopics.topics).flat().includes(topicDraft.name));
  assert.deepEqual((await request('/api/examprep/dashboards/ssc_chsl')).dashboard, sscDashboard);
  assert.equal((await request('/api/examprep/questions' + sscQuery)).questions.length, 8);
  const { resources: sscResources } = await request('/api/examprep/library' + sscQuery);
  assert.deepEqual(sscResources.map(item => item.id), [sscNoteId]);
  assert.ok(!(await request('/api/examprep/library')).resources.some(item => item.id === sscNoteId));

  const activity = await request('/api/examprep/practice-activity');
  const practice = activity.activity.find(run => run.id === 'practice-persistence');
  assert.equal(practice?.attempted, 2);
  assert.equal(practice?.correct, 1);
  assert.equal(practice?.examId, 'ssc_chsl');
  assert.deepEqual(practice?.questionIds, sscQuestions.slice(0, 2).map(question => question.id));
  const generateSsc = payload => request('/api/examprep/generate', { method: 'POST', payload: { examId: 'ssc_chsl', ...payload } });
  const { quiz: allNew } = await generateSsc({ questionCount: 5 });
  assert.deepEqual(allNew.repeatSummary, { newCount: 5, repeatCount: 0 });
  const { quiz: withinLimit } = await generateSsc({ questionCount: 8 });
  assert.deepEqual(withinLimit.repeatSummary, { newCount: 6, repeatCount: 2 });
  const pendingIds = sscQuestions.slice(2, 6).map(question => question.id);
  const repeatOptions = { questionCount: 5, recentAttemptedIds: pendingIds };
  const testsBeforeReview = (await request('/api/examprep/tests' + sscQuery)).tests.length;
  const { repeatReview, quiz: unconfirmed } = await generateSsc(repeatOptions);
  assert.deepEqual(repeatReview, { questionCount: 5, repeatCount: 3, recommendedCount: 2 });
  assert.equal(unconfirmed, undefined);
  assert.equal((await request('/api/examprep/tests' + sscQuery)).tests.length, testsBeforeReview);
  const { quiz: shorter } = await generateSsc({ ...repeatOptions, repeatMode: 'limited' });
  assert.deepEqual(shorter.repeatSummary, { newCount: 2, repeatCount: 0 });
  const { quiz: full } = await generateSsc({ ...repeatOptions, repeatMode: 'full' });
  assert.deepEqual(full.repeatSummary, { newCount: 2, repeatCount: 3 });
  assert.equal(new Set(full.questions.map(question => question.dbQuestionId)).size, 5);
  const reportQuery = '/api/admin/question-reports?search=recheck&status=open&reason=wrong_answer&subjectId=os';
  const inbox = await request(reportQuery);
  assert.equal(inbox.total, 1);
  const report = inbox.reports[0];
  assert.equal(report.questionId, questionId);
  assert.equal(report.question, 'Select two answers');
  assert.equal((await request('/api/admin/question-reports?subjectId=cn')).total, 0);
  assert.deepEqual((await request('/api/admin/questions?questionId=' + questionId)).questions.map(question => question.id), [questionId]);
  await request('/api/admin/question-reports/' + report.id + '/resolve', { method: 'PATCH' });
  assert.equal((await request(reportQuery)).total, 0);
  const resolved = await request('/api/admin/question-reports?status=resolved');
  assert.equal(resolved.reports[0].id, report.id);
  assert.ok(resolved.reports[0].resolvedAt);
  await request(reportUrl, { method: 'POST', payload: reportPayload, expected: 201 });

  const { questions } = await request('/api/admin/questions');
  assert.equal(questions.length, 3);
  const edited = questions.find(question => question.id === 'legacy-q');
  assert.equal(edited.questionCode, '08-legacy-q');
  assert.equal(edited.subjectCode, '08');
  const customQuestion = questions.find(question => question.subjectId === 'fixture_custom');
  assert.equal(customQuestion.subjectCode, customCode);
  assert.equal(customQuestion.questionCode, `${customCode}-${customQuestion.id}`);
  assert.equal(new Set(questions.map(question => question.questionCode)).size, questions.length);
  assert.deepEqual((await request('/api/admin/questions?search=' + encodeURIComponent(customQuestion.questionCode))).questions.map(question => question.id), [customQuestion.id]);
  assert.equal(edited.question, 'Edited numerical question');
  assert.equal(edited.correctAnswer, '1234567890.125');
  assert.equal(edited.questionType, 'NAT');
  assert.equal(edited.marks, 2);
  assert.equal(edited.negativeMarks, 0);
  assert.equal(edited.explanation, 'Saved explanation');
  const sessionCookie = cookie;
  cookie = null;
  const { questions: publicQuestions } = await request('/api/examprep/questions');
  const publicEdited = publicQuestions.find(question => question.id === 'legacy-q');
  assert.equal(publicEdited.questionType, 'NAT');
  assert.equal(publicEdited.imageUrl, imageUrl);
  const imageResponse = await fetch(base + imageUrl);
  assert.equal(imageResponse.status, 200);
  assert.equal(imageResponse.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()), png);
  const libraryUrl = '/api/examprep/library';
  const previewUrl = libraryUrl + '/' + bookId + '/pages/';
  const originalUrl = libraryUrl + '/' + bookId + '/file';
  await request(libraryUrl, { expected: 401 });
  await request(previewUrl + '1', { expected: 401 });
  await request('/api/auth/login', { method: 'POST', payload: { email: studentEmail, password } });
  const { resources } = await request(libraryUrl);
  const studentBook = resources.find(resource => resource.id === bookId);
  assert.equal(studentBook.kind, 'pyq');
  assert.equal(studentBook.hasFile, true);
  assert.equal(studentBook.fileUrl, undefined);
  assert.equal(resources.find(resource => resource.id === noteId).content, 'A note on scheduling.');
  await request(originalUrl, { expected: 404 });
  await request(previewUrl + '0', { expected: 400 });
  await request(previewUrl + '3', { expected: 404 });
  async function readPreview(page) {
    const response = await fetch(base + previewUrl + page, { headers: { Cookie: cookie } });
    assert.equal(response.status, 200, response.ok ? '' : await response.clone().text());
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.equal(response.headers.get('content-disposition'), null);
    assert.equal(response.headers.get('x-library-page-count'), '2');
    assert.match(response.headers.get('cache-control'), /no-store/);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    return bytes;
  }
  const studentPage = await readPreview(1);
  assert.notDeepEqual(await readPreview(2), studentPage);
  cookie = sessionCookie;
  assert.notDeepEqual(await readPreview(1), studentPage);
  assert.equal(publicEdited.correctAnswer, '1234567890.125');
  assert.equal(publicEdited.explanation, 'Saved explanation');
  assert.ok(publicQuestions.some(question => question.id === questionId && question.questionType === 'MSQ'));
  cookie = sessionCookie;
  const { quiz: picturedQuiz } = await request('/api/examprep/generate', { method: 'POST', payload: { questionCount: 10 } });
  assert.ok(picturedQuiz.questions.some(question => question.dbQuestionId === 'legacy-q' && question.imageUrl === imageUrl));
  assert.equal(picturedQuiz.questions.find(question => question.dbQuestionId === questionId)?.topic, 'Scheduling');
  const publishWeekly = { method: 'POST', payload: { publish: true, weeklyQuestionIds: [questionId, 'legacy-q'], timeLimitMinutes: 5 } };
  await request('/api/examprep/generate', {
    ...publishWeekly, payload: { ...publishWeekly.payload, weeklyQuestionIds: ['unknown-id'] }, expected: 400
  });
  const { quiz: weekly } = await request('/api/examprep/generate', publishWeekly);
  assert.deepEqual(weekly.questions.map(question => question.dbQuestionId), [questionId, 'legacy-q']);
  assert.equal(weekly.timeLimitMinutes, 5);
  assert.match(weekly.weeklyChallenge.week, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Date(weekly.weeklyChallenge.week).getUTCDay(), 1);
  const weeklyAttempt = await request('/api/history', {
    method: 'POST', expected: 201, payload: {
      quiz: { ...weekly, weeklyChallenge: { week: '1900-01-01' } }, category: 'examprep',
      userAnswers: { 1: ['C', 'A'], 2: '1234567890.125' }
    }
  });
  const { history: weeklyHistory } = await request('/api/history?category=examprep');
  const savedWeekly = weeklyHistory.find(attempt => attempt.id === weeklyAttempt.attemptId);
  assert.deepEqual(savedWeekly.quiz.weeklyChallenge, weekly.weeklyChallenge);
  assert.equal(savedWeekly.overall_percentage, 100);
  cookie = null;
  const { tests: publicTests } = await request('/api/examprep/tests');
  assert.ok(publicTests.some(test => test.id === weekly.id && test.weeklyChallenge.week === weekly.weeklyChallenge.week));
  assert.ok(!publicTests.some(test => test.id === picturedQuiz.id));
  cookie = sessionCookie;
  notes.set('title', 'Updated notes');
  notes.set('content', 'Updated instructions for scheduling.');
  await request('/api/admin/library/' + noteId, { method: 'PUT', form: notes });
  const { resources: visibleResources } = await request('/api/examprep/library');
  const publishedNote = visibleResources.find(resource => resource.id === noteId);
  assert.equal(publishedNote.title, 'Updated notes');
  assert.equal(publishedNote.content, 'Updated instructions for scheduling.');
  assert.ok(visibleResources.every(resource => ['notes', 'pyq'].includes(resource.kind)));
  cookie = null;
  const readOnlyRoute = await fetch(base + '/api/examprep/library/' + noteId, { method: 'PUT', body: notes });
  assert.equal(readOnlyRoute.status, 404);
  await request('/api/admin/library/' + noteId, { method: 'PUT', form: notes, expected: 401 });
  cookie = sessionCookie;
  await request('/api/admin/library/' + bookId, { method: 'DELETE' });
  await request(previewUrl + '1', { expected: 404 });
  await request('/api/admin/questions/' + questionId, { method: 'DELETE' });
  const { questions: afterDeletion } = await request('/api/examprep/questions');
  assert.ok(!afterDeletion.some(question => question.id === questionId));
  const remainingIds = questions.filter(question => question.id !== questionId).map(question => question.id);
  const { deletedCount } = await request('/api/admin/questions/bulk', {
    method: 'DELETE', payload: { examId: 'gate_cs', ids: remainingIds }
  });
  assert.equal(deletedCount, 2);
  assert.deepEqual((await request('/api/admin/questions')).questions, []);

  const msq = questions.find(question => question.id === questionId);
  assert.equal(msq.correctAnswer, 'A,C');
  assert.equal(msq.marks, 1.5);
  assert.equal(msq.questionType, 'MSQ');
  const { history: studioHistory } = await request('/api/history?category=studio');
  const { history: prepHistory } = await request('/api/history?category=examprep');
  assert.deepEqual(studioHistory.map(attempt => attempt.id), [studio.attemptId]);
  assert.deepEqual(studioHistory[0].userAnswers, { 1: 'A' });
  const graded = prepHistory.filter(attempt => attempt.id === prep.attemptId);
  assert.equal(graded.length, 1);
  assert.equal(graded[0].total_questions, 5);
  assert.equal(graded[0].attempted_count, 4);
  assert.equal(graded[0].correct_count, 2);
  assert.equal(graded[0].incorrect_count, 2);
  assert.equal(graded[0].accuracy_percentage, 50);
  assert.equal(graded[0].overall_percentage, 52);
  if (mysqlFixture) {
    await stop();
    await start({ database: 'edumind_test_' + randomUUID().replaceAll('-', ''), signIn: false });
    const { totalQuestions } = await request('/api/examprep/subjects');
    assert.equal(totalQuestions, 0);
  } else {
    assert.ok(prepHistory.some(attempt => attempt.id === 'legacy-attempt'));
  }
}

test('JSON question and attempt writes survive an API restart', async t => exercisePersistence(t, 'json'));
test('MySQL migrates legacy questions and keeps reads and writes on MySQL', {
  skip: !mysqlPort && 'set EDUMIND_TEST_MYSQL_PORT for a disposable local MySQL instance'
}, async t => exercisePersistence(t, 'mysql'));
