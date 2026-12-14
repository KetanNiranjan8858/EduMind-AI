import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('JSON storage preserves original answers and rewards if a submission is retried', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'edumind-history-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  process.env.EDUMIND_DATA_DIR = dir;
  process.env.DB_MODE = 'json';
  const { default: db } = await import('../src/config/db.js');
  const { saveExamAttempt, getExamHistory } = await import('../src/controllers/historyController.js');
  await db.initDB();
  const user = { id: 'learner', role: 'student' };
  const [item] = await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', ['ssc_chsl']);
  const questions = [{ id: 1, dbQuestionId: item.id, correctAnswer: item.correct_answer }];
  await db.query('INSERT INTO exam_prep_tests (id, exam_id, title, subject_ids, difficulty, total_questions, time_limit_minutes, questions_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ['mock', 'ssc_chsl', 'Example', 'all', 'Easy', 1, 1, JSON.stringify({ questions })]);
  const quiz = { id: 'mock', sessionId: 'example', questions };
  const response = () => ({
    code: 200,
    status(code) { this.code = code; return this; },
    json(data) { return { ...data, code: this.code }; }
  });
  const submit = body => saveExamAttempt({ user, body: { category: 'examprep', quiz, ...body } }, response());
  const first = await submit({ userAnswers: { 1: item.correct_answer } });
  assert.equal(first.code, 201);
  const second = await submit({ userAnswers: { 1: item.correct_answer === 'A' ? 'B' : 'A' } });
  assert.equal(second.attemptId, first.attemptId);
  const { history } = await getExamHistory({ user, query: { category: 'examprep' } }, response());
  assert.equal(history.length, 1);
  assert.equal(history[0].correct_count, 1);
  const progress = await db.query('SELECT * FROM exam_question_progress WHERE user_id = ? AND exam_id = ?', [user.id, 'ssc_chsl']);
  assert.equal(progress.length, 1);
  assert.equal(Number(progress[0].correct), 1);
  assert.equal(progress[0].coins, 1);
  assert.equal((await submit({ quiz: { ...quiz, id: 'another' } })).code, 409);
  for (const invalid of [{ timeTakenSeconds: -2 }, { questionTimes: null }, { quiz: { questions: [null] } }]) {
    assert.equal((await submit(invalid)).code, 400);
  }
});
