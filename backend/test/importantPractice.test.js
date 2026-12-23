import assert from 'node:assert/strict';
import { test } from 'node:test';
import db from '../src/config/db.js';
import { savePracticeActivity } from '../src/controllers/practiceActivityController.js';

test('large practice sessions require one valid exam question per answer and save all progress', async t => {
  const questions = Array.from({ length: 1001 }, (_, i) => ({
    id: 'q' + i, question_text: 'Example ' + i, option_a: 'Yes', option_b: 'No',
    correct_answer: 'A', difficulty: 'Easy'
  }));
  const questionIds = questions.map(q => q.id);
  const answers = Object.fromEntries(questionIds.map(id => [id, 'A']));
  const run = { id: 'all-subjects', examId: 'gate_cs', attempted: questions.length, questionIds, answers };
  const writes = [];
  t.mock.method(db, 'query', async (sql, params) => {
    if (sql.startsWith('SELECT * FROM exam_prep_questions')) {
      assert.deepEqual(params[1], questionIds);
      return params[0] === 'gate_cs' ? questions : [];
    }
    writes.push({ sql, params });
  });
  const post = body => savePracticeActivity({ user: { role: 'student', id: 'student' }, body }, {
    status(code) { return { json: () => code }; }
  }, error => { throw error; });

  assert.equal(await post({ ...run, answers: undefined }), 400);
  assert.equal(await post({ ...run, attempted: 5001 }), 400);
  assert.equal(await post({ ...run, examId: 'ssc_chsl' }), 400);
  assert.equal(await post({ ...run, answers: { ...answers, q0: 'Z' } }), 400);
  assert.equal(writes.length, 0);
  assert.equal(await post(run), 201);
  assert.equal(writes.length, 2);
  assert.match(writes[0].sql, /INSERT INTO practice_activity/);
  assert.deepEqual(JSON.parse(writes[0].params[6]), questionIds);
  assert.match(writes[1].sql, /INSERT INTO exam_question_progress/);
  assert.deepEqual(writes[1].params[0].map(row => row[2]), questionIds);
});
