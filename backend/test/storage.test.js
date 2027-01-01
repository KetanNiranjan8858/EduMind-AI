import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import mysql from 'mysql2/promise';
import { hashPassword } from '../src/utils/security.js';
import { capturedForPurchase, questionPackages, questionPricePaise } from '../src/utils/examPrepPayments.js';
import db from '../src/config/db.js';
import { chslSet } from '../src/utils/chslPapers.js';
import { gradeAttempt } from '../src/utils/examScoring.js';
import { getExamPrepTests } from '../src/controllers/examPrepController.js';

const mysqlPort = Number(process.env.EDUMIND_TEST_MYSQL_PORT);
const mysqlPassword = process.env.EDUMIND_TEST_MYSQL_PASSWORD || '';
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
  const db = await mysql.createConnection({ host: '127.0.0.1', port, user: 'root', password: mysqlPassword });
  const name = 'edumind_test_' + randomUUID().replaceAll('-', '');
  await db.query('CREATE DATABASE ??', [name]);
  await db.query('USE ??', [name]);
  const schema = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
  const oldQuestionTable = schema.match(/CREATE TABLE IF NOT EXISTS exam_prep_questions [\s\S]*?;/)[0]
    .replace(/^.*(?:question_type|image_name|negative_marks|\bmarks DECIMAL).*\r?\n/gm, '')
    .replace('VARCHAR(255) NOT NULL', 'VARCHAR(10) NOT NULL');
  const userTable = schema.match(/CREATE TABLE IF NOT EXISTS users [\s\S]*?;/)[0];
  const oldPracticeTable = schema.match(/CREATE TABLE IF NOT EXISTS practice_activity [\s\S]*?;/)[0]
    .replace(/^.*(?:skipped|question_seconds).*\r?\n/gm, '');
  await db.query(oldPracticeTable);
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
  const providerFixture = pathToFileURL(path.join(dataDir, 'razorpay-fixture.mjs'));
  if (mode === 'mysql') {
    await writeFile(providerFixture, `
      const originalFetch = globalThis.fetch;
      const order = { id: 'order_Fixture1', amount: 1000, currency: 'INR' };
      const payment = { id: 'pay_Fixture1', order_id: order.id, amount: order.amount,
        currency: 'INR', status: 'captured', amount_refunded: 0 };
      globalThis.fetch = async (url, init) => {
        if (url === 'https://api.razorpay.com/v1/orders') {
          const input = JSON.parse(init.body);
          if (input.amount !== order.amount || input.currency !== order.currency || input.partial_payment !== false) {
            return new Response(null, { status: 400 });
          }
          return Response.json(order);
        }
        if (url === 'https://api.razorpay.com/v1/payments/pay_Fixture1') return Response.json(payment);
        if (url === 'https://api.razorpay.com/v1/orders/order_Fixture1/payments') return Response.json({ items: [payment] });
        if (String(url).startsWith('https://api.razorpay.com/')) throw new Error('Unexpected provider request');
        return originalFetch(url, init);
      };
    `);
  }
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
    processHandle = spawn(process.execPath, [...(mysqlFixture ? ['--import', providerFixture.href] : []), 'src/app.js'], {
      cwd: new URL('../', import.meta.url),
      env: {
        ...process.env, NODE_ENV: 'test', PORT: String(port), DB_MODE: mode, DB_HOST: '127.0.0.1',
        DB_NAME: database, DB_USER: 'root', DB_PASSWORD: mysqlPassword,
        DB_PORT: mysqlFixture ? String(mysqlPort) : '1', EDUMIND_DATA_DIR: dataDir,
        UPLOAD_DIR: path.join(dataDir, 'uploads'), ADMIN_USER_IDS: userId, GEMINI_API_KEY: '',
        EXAM_PREP_PAYMENTS_ENABLED: String(Boolean(mysqlFixture)), RAZORPAY_KEY_ID: 'rzp_test_Fixture1',
        RAZORPAY_KEY_SECRET: 'test-signing-fixture', RAZORPAY_WEBHOOK_SECRET: 'webhook-signing-fixture'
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
  const workspace = (await request('/api/workspaces', { method: 'POST', payload: { name: 'Fixture studio' }, expected: 201 })).workspace;
  const workspaceQuery = '?workspaceId=' + workspace.id;
  const documents = new FormData();
  for (const name of ['one', 'two']) {
    documents.append('files', new Blob([name], { type: 'text/plain' }), name + '.txt');
  }
  await request('/api/files/upload' + workspaceQuery, { method: 'POST', form: documents, expected: 201 });
  await request('/api/files/note', { method: 'POST', payload: { workspaceId: workspace.id, title: 'Intro', content: 'Summary' }, expected: 201 });
  const topicDraft = { examId: 'gate_cs', subjectId: 'os', name: 'Reusable scheduling topic' };
  const addTopic = payload => request('/api/admin/topics', { method: 'POST', payload, expected: 201 });
  assert.equal((await addTopic(topicDraft)).created, true);
  const duplicateTopic = await request('/api/admin/topics', {
    method: 'POST', payload: { ...topicDraft, name: ' reusable SCHEDULING topic ' }
  });
  assert.equal(duplicateTopic.created, false);
  const cglQuery = '?examId=ssc_cgl';
  const cglSubjects = (await request('/api/examprep/subjects' + cglQuery)).subjects;
  assert.deepEqual(cglSubjects.map(subject => subject.questionCount), [200, 50, 50, 50, 50]);
  assert.equal((await request('/api/admin/questions' + cglQuery + '&source=pyq')).total, 100);
  const cglPapers = (await request('/api/examprep/pyq-papers' + cglQuery)).papers;
  assert.deepEqual(cglPapers.map(p => [p.year, p.set, p.adapted, p.marks, p.negativeMarks]),
    [[2026, '30 September, Shift 2 (adapted)', true, 2, 0.5]]);
  const cglPaper = { ...cglPapers[0], examId: 'ssc_cgl' };
  const startCgl = async () => (await request('/api/examprep/pyq-papers/start', {
    method: 'POST', payload: cglPaper
  })).quiz;
  const timedCgl = await startCgl();
  assert.match(timedCgl.id, /^test_pyq_/);
  assert.equal(timedCgl.timeLimitMinutes, 60);
  assert.equal(timedCgl.questions.length, 100);
  assert.ok(timedCgl.questions.every((q, i) => q.id === i + 1 && q.pyqPaper.number === i + 1 &&
    q.examId === 'ssc_cgl' && q.marks === 2 && q.negativeMarks === 0.5 && q.explanation));
  const gradedCgl = gradeAttempt(timedCgl.questions, { 1: 'B', 2: 'D' });
  assert.deepEqual([gradedCgl.earnedMarks, gradedCgl.maximumMarks, gradedCgl.unattemptedCount], [1.5, 200, 98]);
  const [cglMock] = (await request('/api/examprep/tests' + cglQuery)).tests;
  assert.equal(cglMock.id, 'test_cgl_original_v1');
  assert.equal(cglMock.timeLimitMinutes, 60);
  assert.equal(cglMock.questions.length, 100);
  const cglImages = new Set(cglMock.questions.map(q => q.imageUrl).filter(Boolean));
  assert.equal(cglImages.size, 4);
  for (const url of cglImages) {
    const image = await fetch(base + url, { headers: { Cookie: cookie } });
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.ok((await image.arrayBuffer()).byteLength > 1000);
  }
  const cglFixture = '/api/admin/questions' + cglQuery + '&questionId=' + cglMock.questions[0].dbQuestionId;
  const [firstCgl] = (await request(cglFixture)).questions;
  await request('/api/admin/questions/' + firstCgl.id, {
    method: 'PUT', payload: { ...firstCgl, questionText: 'Updated CGL fixture' }
  });
  const sscQuery = '?examId=ssc_chsl';
  const { subjects } = await request('/api/examprep/subjects' + sscQuery);
  assert.deepEqual(subjects.map(subject => subject.questionCount), [608, 152, 152, 152, 152]);
  // Test the repeat policy with a small pool even as the bank grows.
  const pool = { subjectIds: ['ssc_english'], difficulty: 'Easy', topic: 'Spelling' };
  const { questions: easy } = await request('/api/examprep/questions' + sscQuery + '&difficulty=Easy&subjectId=ssc_english');
  const sscQuestions = easy.filter(question => question.topic === pool.topic);
  assert.equal(sscQuestions.length, 8);
  const pyqFilter = '/api/admin/questions' + sscQuery + '&source=pyq&pyqSet=' + encodeURIComponent(chslSet);
  const chslPapers = (await request('/api/admin/pyq-papers' + sscQuery)).papers;
  assert.deepEqual(chslPapers.map(p => [p.year, p.set, p.availableCount, p.complete, p.published, p.adapted]),
    [[2025, chslSet, 100, true, true, true], [2024, chslSet, 100, true, true, true]]);
  assert.equal((await request('/api/admin/questions' + sscQuery)).total, 608);
  assert.equal((await request(pyqFilter)).total, 200);
  for (const paper of chslPapers) {
    const { total, questions } = await request(pyqFilter + '&limit=100&pyqYear=' + paper.year);
    assert.equal(total, 100);
    assert.ok(questions.every((q, i) => q.pyq.number === i + 1 && q.adaptedFrom.year === paper.year));
    const { quiz } = await request('/api/examprep/pyq-papers/start', {
      method: 'POST', payload: { examId: 'ssc_chsl', year: paper.year, set: paper.set }
    });
    assert.deepEqual(quiz.questions.map(q => q.dbQuestionId), questions.map(q => q.id));
    assert.equal(quiz.timeLimitMinutes, 60);
    assert.ok(quiz.questions.every(q => q.marks === 2 && q.negativeMarks === 0.5));
  }
  const [firstChsl] = (await request(pyqFilter + '&pyqYear=2025')).questions;
  await request('/api/admin/questions/' + firstChsl.id, {
    method: 'PUT', payload: { ...firstChsl, questionText: 'Revised by admin', explanation: 'Updated explanation' }
  });
  const bookmarkUrl = '/api/examprep/bookmarks/sync';
  const bookmarks = (data = {}, expected = 200) => request(bookmarkUrl, {
    method: 'POST', payload: { examId: 'ssc_chsl', accountId: userId, ...data }, expected
  });
  const savedId = sscQuestions[0].id;
  const savedMark = { id: savedId, bookmarked: true };
  const removedMark = { ...savedMark, bookmarked: false };
  await bookmarks({ accountId: 'fixture-student' }, 409);
  await bookmarks({ changes: [{ id: savedId, bookmarked: 1 }] }, 400);
  assert.deepEqual((await bookmarks({ importIds: [savedId, savedId, 'legacy-q'] })).bookmarks, [savedMark]);
  assert.deepEqual((await bookmarks({ examId: 'gate_cs' })).bookmarks, []);
  assert.deepEqual((await bookmarks({ changes: [removedMark] })).bookmarks, [removedMark]);
  assert.deepEqual((await bookmarks({ importIds: [savedId] })).bookmarks, [removedMark]);
  assert.deepEqual((await bookmarks({ changes: [savedMark] })).bookmarks, [savedMark]);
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
  const issuedIds = new Set(sscMock.quiz.questions.map(question => question.dbQuestionId));
  assert.ok(easyMock.questions.every(question => !issuedIds.has(question.dbQuestionId)),
    'an unattempted question already included in a private mock should rotate behind never-issued questions');
  const savedMocks = await request('/api/examprep/tests' + sscQuery);
  assert.deepEqual(savedMocks.tests.slice(0, 2).map(test => test.id), [easyMock.id, sscMock.quiz.id]);
  const { quiz: hardMock } = await request('/api/examprep/generate', {
    method: 'POST', payload: { examId: 'ssc_chsl', difficulty: 'Hard', questionCount: 2 }
  });
  assert.equal(hardMock.questions.length, 2);
  assert.ok(hardMock.questions.every(q => q.difficulty === 'Hard' && !q.pyqYear));
  await request('/api/examprep/generate', {
    method: 'POST', payload: { examId: 'ssc_chsl', difficulty: 'Hard', topic: 'Unavailable fixture', questionCount: 2 }, expected: 404
  });
  await request('/api/admin/questions/chsl-pr-quant-001', { method: 'DELETE' });
  await request('/api/admin/questions/chsl-pr-quant-002/explanation', {
    method: 'PATCH', payload: { explanation: 'Edited by admin' }
  });
  assert.ok(!(await request('/api/examprep/tests')).tests.some(test => test.title === sscMock.quiz.quizTitle));
  const weeklySsc = { examId: 'ssc_chsl', publish: true, weeklyQuestionIds: [sscQuestions[0].id], timeLimitMinutes: 5 };
  await request('/api/examprep/generate', {
    method: 'POST', payload: { ...weeklySsc, weeklyQuestionIds: ['legacy-q'] }, expected: 400
  });
  const { quiz: publishedSsc } = await request('/api/examprep/generate', { method: 'POST', payload: weeklySsc });
  assert.ok(publishedSsc.weeklyChallenge?.week);
  const editWeekly = { examId: 'ssc_chsl', title: 'Corrected weekly paper', timeLimitMinutes: 12, refreshQuestions: true };
  const editUrl = '/api/admin/tests/' + publishedSsc.id;
  await request(editUrl, { method: 'PATCH', payload: { ...editWeekly, examId: 'gate_cs' }, expected: 404 });
  await request(editUrl, { method: 'PATCH', payload: { ...editWeekly, timeLimitMinutes: 31 }, expected: 400 });
  await request('/api/admin/tests/' + easyMock.id, { method: 'PATCH', payload: editWeekly, expected: 404 });
  await request(editUrl, { method: 'PATCH', payload: editWeekly });
  const updatedWeekly = (await request('/api/examprep/tests' + sscQuery)).tests.find(item => item.id === publishedSsc.id);
  assert.equal(updatedWeekly.title, editWeekly.title);
  assert.equal(updatedWeekly.timeLimitMinutes, 12);
  assert.equal(updatedWeekly.questions[0].dbQuestionId, sscQuestions[0].id);
  assert.deepEqual(updatedWeekly.weeklyChallenge, publishedSsc.weeklyChallenge);
  if (mysqlFixture) {
    const adminCookie = cookie;
    cookie = null;
    await request('/api/auth/login', { method: 'POST', payload: { email: studentEmail, password } });
    const studentCookie = cookie;
    const payments = '/api/examprep/payments';
    assert.equal((await request(payments)).remainingQuestions, 20);
    const generate = (questionCount, generationId = randomUUID()) => request('/api/examprep/generate', {
      method: 'POST', payload: { examId: 'ssc_chsl', questionCount, generationId, repeatMode: 'full' }
    });
    const generationId = randomUUID();
    const first = await generate(8, generationId);
    assert.equal(first.remainingQuestions, 12);
    assert.equal((await generate(8, generationId)).quiz.id, first.quiz.id);
    assert.equal((await request(payments)).remainingQuestions, 12);
    assert.equal((await generate(8)).remainingQuestions, 4);
    assert.deepEqual((await generate(8)).insufficientQuestions, { remainingQuestions: 4, neededQuestions: 8 });
    const finalFreeMocks = await Promise.all([generate(4), generate(4)]);
    assert.equal(finalFreeMocks.filter(result => result.quiz).length, 1);
    assert.deepEqual(finalFreeMocks.find(result => result.insufficientQuestions).insufficientQuestions,
      { remainingQuestions: 0, neededQuestions: 4 });
    await request('/api/history', { method: 'POST', expected: 201, payload: {
      quiz: { ...first.quiz, sessionId: 'credit-test-retake-one' }, category: 'examprep', userAnswers: { 1: 'A' }
    } });
    await request('/api/history', { method: 'POST', expected: 201, payload: {
      quiz: { ...first.quiz, sessionId: 'credit-test-retake-two' }, category: 'examprep', userAnswers: { 1: 'A' }
    } });
    assert.equal((await request(payments)).remainingQuestions, 0);
    const orderRequest = { method: 'POST', payload: { questionCount: 30 } };
    const { checkout } = await request(payments + '/orders', { ...orderRequest, expected: 201 });
    assert.equal(checkout.amount, 1000);
    assert.equal((await request(payments + '/orders', orderRequest)).checkout.id, checkout.id);
    const confirm = payments + '/' + checkout.id + '/confirm';
    const payment = { razorpay_order_id: checkout.orderId, razorpay_payment_id: 'pay_Fixture1' };
    const confirmRequest = { method: 'POST', payload: { ...payment,
      razorpay_signature: createHmac('sha256', 'test-signing-fixture').update(checkout.orderId + '|pay_Fixture1').digest('hex') } };
    cookie = adminCookie;
    await request(confirm, { ...confirmRequest, expected: 404 });
    cookie = studentCookie;
    await request(confirm, { ...confirmRequest, payload: { ...payment, razorpay_signature: '0'.repeat(64) }, expected: 400 });
    assert.equal((await request(payments)).remainingQuestions, 0);
    const webhookBody = JSON.stringify({ event: 'payment.captured', payload: {
      payment: { entity: { id: 'pay_Fixture1', order_id: checkout.orderId } }
    } });
    const webhook = () => fetch(base + payments + '/webhook', { method: 'POST', body: webhookBody, headers: {
      'Content-Type': 'application/json',
      'X-Razorpay-Signature': createHmac('sha256', 'webhook-signing-fixture').update(webhookBody).digest('hex')
    } });
    const [confirmation, delivery] = await Promise.all([request(confirm, confirmRequest), webhook()]);
    assert.equal(delivery.status, 200);
    assert.equal(confirmation.remainingQuestions, 30);
    assert.equal((await webhook()).status, 200);
    assert.equal((await request(payments)).remainingQuestions, 30);
    assert.equal((await generate(8)).remainingQuestions, 22);
    cookie = adminCookie;
  }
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
  await request('/api/history', {
    method: 'POST', payload: { ...prepPayload, quiz: { ...prepPayload.quiz, id: 'other-mock' } }, expected: 409
  });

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
    method: 'POST', payload: { id: 'practice-persistence', attempted: 2, correct: 1, skipped: 3, questionSeconds: 70 }
  });
  await request('/api/examprep/practice-activity', {
    method: 'POST', payload: { id: 'practice-persistence', attempted: 2, correct: 2, skipped: 3, questionSeconds: 999 }
  });

  const skippedRun = { id: 'practice-skips', examId: 'ssc_chsl', attempted: 0, skipped: 4, questionSeconds: 21 };
  await request('/api/examprep/practice-activity', { method: 'POST', payload: skippedRun, expected: 201 });
  await request('/api/examprep/practice-activity', { method: 'POST', payload: skippedRun });
  for (const invalid of [{ skipped: 0 }, { skipped: -1 }, { skipped: 5001 }, { questionSeconds: -1 },
    { questionSeconds: 0.5 }, { correct: 1 }, { attempted: 2, skipped: null, questionSeconds: 30 }]) {
    await request('/api/examprep/practice-activity', {
      method: 'POST', payload: { ...skippedRun, ...invalid }, expected: 400
    });
  }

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
    const restoredAdminCookie = cookie;
    cookie = null;
    await request('/api/auth/login', { method: 'POST', payload: { email: studentEmail, password } });
    assert.equal((await request('/api/examprep/payments')).remainingQuestions, 22);
    assert.equal((await request('/api/examprep/tests' + sscQuery)).tests.filter(saved => saved.isPrivate).length, 4);
    cookie = restoredAdminCookie;
  }
  const { groups: savedTopics } = await request('/api/admin/topics?examId=gate_cs&subjectId=os');
  const { sources } = await request('/api/files' + workspaceQuery);
  assert.deepEqual(sources.map(source => source.original_name).sort(), ['Intro.txt', 'one.txt', 'two.txt']);
  assert.equal(sources.find(source => source.is_note).note_content, 'Summary');
  assert.deepEqual(savedTopics[0].topics.find(topic => topic.name === topicDraft.name), { name: topicDraft.name, count: 0 });
  const sscTopics = await request('/api/admin/topics?examId=ssc_chsl');
  assert.ok(!Object.values(sscTopics.topics).flat().includes(topicDraft.name));
  assert.deepEqual((await request('/api/examprep/dashboards/ssc_chsl')).dashboard, sscDashboard);
  const restoredChsl = (await request('/api/examprep/questions' + sscQuery)).questions;
  assert.equal(restoredChsl.length, 607);
  assert.ok(!restoredChsl.some(q => q.id === 'chsl-pr-quant-001'));
  assert.equal(restoredChsl.find(q => q.id === 'chsl-pr-quant-002').explanation, 'Edited by admin');
  const restoredCgl = await request(cglFixture);
  assert.equal((await startCgl()).id, timedCgl.id);
  assert.equal(restoredCgl.questions.find(q => q.id === firstCgl.id).question, 'Updated CGL fixture');
  assert.equal((await request('/api/examprep/tests' + cglQuery)).tests.length, 1);
  // The original snapshot stays fixed. Custom practice must use the editable bank.
  const generateCgl = (settings, expected = 200) => request('/api/examprep/generate', {
    method: 'POST', payload: { examId: 'ssc_cgl', generationId: randomUUID(), ...settings }, expected
  });
  const { quiz: allCgl } = await generateCgl({ questionCount: 100, sourceTestId: cglMock.id });
  assert.deepEqual(new Set(allCgl.questions.map(q => q.dbQuestionId)), new Set(cglMock.questions.map(q => q.dbQuestionId)));
  assert.equal(allCgl.questions.find(q => q.dbQuestionId === firstCgl.id).question, 'Updated CGL fixture');
  assert.deepEqual(new Set(allCgl.questions.map(q => q.imageUrl).filter(Boolean)), cglImages);
  const { quiz: section } = await generateCgl({
    sourceTestId: cglMock.id, subjectIds: ['cgl_quant'], questionCount: 10, timeLimitMinutes: 7
  });
  assert.equal(section.timeLimitMinutes, 7);
  assert.equal(section.questions.length, 10);
  assert.ok(section.questions.every(q => q.subjectId === 'cgl_quant' && q.marks === 2 && q.negativeMarks === 0.5));
  const { quiz: subset } = await generateCgl({ sourceTestId: section.id, questionCount: 5 });
  assert.equal(subset.questions.length, 5);
  assert.ok(subset.questions.every(q => section.questions.some(p => p.dbQuestionId === q.dbQuestionId)));
  const cglTests = (await request('/api/examprep/tests' + cglQuery)).tests;
  assert.equal(cglTests.find(test => test.id === subset.id).subjectIds, 'cgl_quant');
  await generateCgl({ sourceTestId: section.id, subjectIds: ['cgl_english'] }, 404);
  await generateCgl({ sourceTestId: easyMock.id }, 404);
  await generateCgl({ sourceTestId: cglMock.id, examId: 'ssc_chsl' }, 400);
  const ownerCookie = cookie;
  cookie = null;
  await request('/api/auth/login', { method: 'POST', payload: { email: studentEmail, password } });
  await generateCgl({ sourceTestId: section.id, questionCount: 1 }, 404);
  const { quiz: studentPractice } = await generateCgl({ sourceTestId: cglMock.id, questionCount: 3 });
  assert.equal(studentPractice.questions.length, 3);
  const { quiz: personal } = await generateCgl({ sourceTestId: studentPractice.id, questionCount: 2 });
  assert.ok(personal.questions.every(q => studentPractice.questions.some(p => p.dbQuestionId === q.dbQuestionId)));
  cookie = ownerCookie;
  await generateCgl({ sourceTestId: studentPractice.id }, 404);
  assert.equal((await request('/api/admin/questions' + cglQuery)).total, 200);
  const revisedChsl = (await request('/api/examprep/pyq-papers/start', {
    method: 'POST', payload: { examId: 'ssc_chsl', year: 2025, set: chslSet }
  })).quiz.questions[0];
  assert.equal(revisedChsl.dbQuestionId, firstChsl.id);
  assert.ok(revisedChsl.question.endsWith('Revised by admin'));
  assert.equal(revisedChsl.explanation, 'Updated explanation');
  const { resources: sscResources } = await request('/api/examprep/library' + sscQuery);
  assert.deepEqual(sscResources.map(item => item.id), [sscNoteId]);
  assert.ok(!(await request('/api/examprep/library')).resources.some(item => item.id === sscNoteId));

  assert.deepEqual((await bookmarks()).bookmarks, [savedMark]);
  const activity = await request('/api/examprep/practice-activity');
  const practice = activity.activity.find(run => run.id === 'practice-persistence');
  assert.equal(practice?.attempted, 2);
  assert.equal(practice?.correct, 1);
  assert.equal(practice.skipped, 3);
  assert.equal(practice.questionSeconds, 70);
  const skips = activity.activity.filter(run => run.id === skippedRun.id);
  assert.equal(skips.length, 1);
  assert.deepEqual([skips[0].attempted, skips[0].correct, skips[0].skipped, skips[0].questionSeconds], [0, 0, 4, 21]);
  assert.equal(practice?.examId, 'ssc_chsl');
  assert.deepEqual(practice?.questionIds, sscQuestions.slice(0, 2).map(question => question.id));
  const generateSsc = payload => request('/api/examprep/generate', { method: 'POST', payload: { examId: 'ssc_chsl', ...pool, ...payload } });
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
  await request('/api/examprep/practice-activity', {
    method: 'POST', payload: { id: 'second-try', examId: 'ssc_chsl', attempted: 1, questionIds: [savedId] }, expected: 201
  });
  const { quiz: leastUsed } = await generateSsc({ questionCount: 7, repeatMode: 'full' });
  assert.equal(leastUsed.questions.length, 7);
  assert.equal(leastUsed.questions.some(q => q.dbQuestionId === savedId), false);
  const reportQuery = '/api/admin/question-reports?search=recheck&status=open&reason=wrong_answer&subjectId=os';
  const inbox = await request(reportQuery);
  assert.equal(inbox.total, 1);
  const report = inbox.reports[0];
  assert.equal(report.questionId, questionId);
  assert.equal(report.question, 'Select two answers');
  assert.equal((await request('/api/admin/question-reports?subjectId=cn')).total, 0);
  assert.deepEqual((await request('/api/admin/questions?questionId=' + questionId)).questions.map(question => question.id), [questionId]);
  assert.equal((await request('/api/admin/questions?examId=gate_cs&questionId=' + questionId)).total, 1);
  assert.equal((await request('/api/admin/questions?examId=ssc_chsl&questionId=' + questionId)).total, 0);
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
  await bookmarks({}, 401);
  await request(previewUrl + '1', { expected: 401 });
  await request('/api/auth/login', { method: 'POST', payload: { email: studentEmail, password } });
  assert.deepEqual((await bookmarks({ accountId: 'fixture-student' })).bookmarks, []);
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
  for (const [examId, subjectId, set] of [['gate_cs', 'aptitude', 'CS1'], ['ssc_chsl', 'ssc_quant', '15 July, Shift 1']]) {
    const pyq = { year: 2025, set, number: 7 };
    const draft = { examId, subjectId, questionText: 'What is 4 + 5?', questionType: 'NAT', correctAnswer: '9', pyq };
    const { questionId: id } = await request('/api/admin/questions', { method: 'POST', payload: draft, expected: 201 });
    await request('/api/admin/questions', { method: 'POST', payload: draft, expected: 409 });
    const url = '/api/admin/questions?source=pyq&examId=' + examId + '&pyqSet=' + encodeURIComponent(set);
    const before = await request(url + '&pyqYear=2025');
    assert.equal(before.total, 1);
    assert.deepEqual(before.questions[0].pyq, { ...pyq, body: draft.questionText });
    const topics = await request('/api/admin/topics?source=pyq&examId=' + examId);
    const baseline = examId === 'ssc_chsl' ? [2025, 2024].map(year => ({ year, set: chslSet })) : [];
    assert.deepEqual(new Set(topics.pyqPapers), new Set([...baseline, { year: 2025, set }]));
    const update = (payload, expected = 200) => request('/api/admin/questions/' + id, { method: 'PUT', payload, expected });
    await update({ ...draft, examId: examId === 'gate_cs' ? 'ssc_chsl' : 'gate_cs' }, 404);
    await update({ ...draft, pyq: { ...pyq, year: 'bad' } }, 400);
    await update({ ...draft, topic: before.questions[0].topic, pyq: { ...pyq, year: 2026 }, questionText: 'Edited question' });
    assert.equal((await request(url + '&pyqYear=2025')).total, 0);
    const [edited] = (await request(url + '&pyqYear=2026')).questions;
    assert.equal(edited.pyq.body, 'Edited question');
    assert.ok(edited.topic.includes('2026'));
    const publicRow = (await request('/api/examprep/questions?examId=' + examId)).questions.find(row => row.id === id);
    assert.equal(publicRow.pyqYear, 2026);
    assert.match(publicRow.question, /^\(PYQ\)/);
    const catalog = async () => (await request('/api/examprep/pyq-papers?examId=' + examId)).papers;
    const saveSet = (payload, expected = 200) => request('/api/admin/pyq-papers', { method: 'PUT', payload, expected });
    const start = (payload, expected = 200) => request('/api/examprep/pyq-papers/start', { method: 'POST', payload, expected });
    assert.deepEqual((await catalog()).map(({ year, set }) => ({ year, set })), baseline);
    const paper = { examId, year: 2024, set: 'Set B', questionCount: 1, timeLimitMinutes: 12, published: true };
    await saveSet({ ...paper, original: { year: 2026, set } });
    await saveSet(paper, 409);
    await start(paper, 404);
    const managed = (await request('/api/admin/pyq-papers?examId=' + examId)).papers;
    assert.deepEqual(managed.find(item => item.set === paper.set).missing, [1]);
    const numbered = { ...draft, pyq: { year: paper.year, set: paper.set, number: 1 } };
    await update(numbered);
    const entry = (await catalog()).find(item => item.set === paper.set);
    assert.equal(entry.set, 'Set B');
    assert.equal(entry.questions, undefined);
    const { quiz } = await start(paper);
    assert.equal(quiz.questions[0].dbQuestionId, id);
    assert.equal(quiz.timeLimitMinutes, 12);
    assert.equal(quiz.questions[0].pyqPaper.year, 2024);
    assert.ok(!(await request('/api/examprep/tests?examId=' + examId)).tests.some(row => row.id === quiz.id));
    await update({ ...numbered, questionText: 'What is 3 + 6?' });
    assert.notEqual((await start(paper)).quiz.id, quiz.id);
    await saveSet({ ...paper, original: paper, published: false });
    assert.deepEqual((await catalog()).map(({ year, set }) => ({ year, set })), baseline);
    await start(paper, 404);
    await update({ ...draft, topic: edited.topic, pyq: null });
    assert.equal((await request('/api/admin/questions?source=pyq&examId=' + examId)).total, baseline.length * 100);
  }
  const uploadPaper = payload => request('/api/admin/pyq-papers/import', { method: 'POST', payload });
  const archivePaper = { examId: 'gate_cs', year: 2023, set: 'CS' };
  const partial = { year: 2016, set: 'CS2', number: 8 };
  await request('/api/admin/questions', { method: 'POST', expected: 201, payload: {
    examId: 'gate_cs', subjectId: 'aptitude', questionText: 'Keep this draft', questionType: 'NAT', correctAnswer: '1', pyq: partial
  } });
  assert.equal((await uploadPaper({ ...partial, examId: 'gate_cs' })).added, 0);
  assert.equal((await uploadPaper(archivePaper)).added, 65);
  assert.equal((await uploadPaper(archivePaper)).added, 0);
  const catalog = await request('/api/admin/pyq-papers?examId=gate_cs');
  assert.equal(catalog.archive.length, 13);
  assert.equal(catalog.papers.find(p => p.year === 2016).availableCount, 1);
  const started = await request('/api/examprep/pyq-papers/start', { method: 'POST', payload: archivePaper });
  assert.equal(started.quiz.questions.length, 65);
  assert.equal(started.quiz.timeLimitMinutes, 180);
  assert.ok(started.quiz.questions.every(q => q.imageUrl.endsWith('.webp')));
  const { quiz: cglDrill } = await generateCgl({ questionCount: 1, subjectIds: ['cgl_reasoning'], topic: 'Dates' });
  assert.equal(cglDrill.questions[0].dbQuestionId, timedCgl.questions[0].dbQuestionId);
  const savedCgl = await request('/api/history', { method: 'POST', expected: 201, payload: {
    category: 'examprep', quiz: timedCgl, userAnswers: { 1: 'B', 2: 'D' }, timeTakenSeconds: 45
  } });
  const resultCgl = (await request('/api/history?category=examprep')).history.find(a => a.id === savedCgl.attemptId);
  assert.deepEqual(resultCgl.quiz.pyqPaper, timedCgl.pyqPaper);
  assert.deepEqual([resultCgl.correct_count, resultCgl.incorrect_count, resultCgl.quiz.track], [1, 1, 'ssc_cgl']);
  await request('/api/admin/pyq-papers', { method: 'PUT', payload: { ...cglPaper, original: cglPaper, published: false } });
  assert.deepEqual((await request('/api/examprep/pyq-papers' + cglQuery)).papers, []);
  await request('/api/examprep/pyq-papers/start', { method: 'POST', payload: cglPaper, expected: 404 });
  if (mysqlFixture) {
    await stop();
    await start({ database: 'edumind_test_' + randomUUID().replaceAll('-', ''), signIn: false });
    const { totalQuestions } = await request('/api/examprep/subjects');
    assert.equal(totalQuestions, 0);
  } else {
    assert.ok(prepHistory.some(attempt => attempt.id === 'legacy-attempt'));
  }
}

test('saved mocks sort newest first even when the database returns unordered rows with equal seconds', async t => {
  const created_at = new Date('2026-01-01T00:00:00Z');
  const stamp = created_at.getTime();
  const earlier = { id: `test_${stamp + 100}_abc`, created_at, questions_json: '[]' };
  const later = { id: 'test_paid', created_at, questions_json: JSON.stringify({
    ownerId: 'student', questions: [], generation: { generatedAt: stamp + 900 }
  }) };
  const oldest = { ...earlier, id: 'legacy', created_at: new Date(stamp - 1000) };
  t.mock.method(db, 'query', async () => [earlier, oldest, later]);
  t.mock.method(db, 'getQuestionSubjectCodes', async () => ({}));
  const response = await getExamPrepTests({ query: {}, userId: 'student' }, { json: data => data });
  assert.deepEqual(response.tests.map(test => test.id), [later.id, earlier.id, oldest.id]);
});

test('JSON question and attempt writes survive an API restart', async t => exercisePersistence(t, 'json'));
test('packages use whole rupees and credit only the matching captured payment', () => {
  assert.equal(questionPricePaise(20), 700);
  assert.deepEqual(questionPackages.map(pack => pack.amount), [1000, 2000, 5000, 10000]);
  const purchase = { amount_paise: 1000, razorpay_order_id: 'order_Fixture1' };
  const payment = { id: 'pay_Fixture1', order_id: purchase.razorpay_order_id, currency: 'INR',
    amount: purchase.amount_paise, status: 'captured', amount_refunded: 0 };
  assert.equal(capturedForPurchase(payment, purchase), true);
  for (const change of [{ amount: 100 }, { currency: 'USD' }, { order_id: 'order_Other' },
    { status: 'authorized' }, { amount_refunded: 1000 }]) {
    assert.equal(capturedForPurchase({ ...payment, ...change }, purchase), false);
  }
});
test('MySQL migrates legacy questions and keeps reads and writes on MySQL', {
  skip: !mysqlPort && 'set EDUMIND_TEST_MYSQL_PORT for a disposable local MySQL instance'
}, async t => exercisePersistence(t, 'mysql'));
