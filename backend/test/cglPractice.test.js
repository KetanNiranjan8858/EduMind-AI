import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cglAdditions, cglPractice } from '../src/utils/cglPractice.js';
import { testQuestionPool } from '../src/utils/testQuestionPool.js';

const { bank, mock } = cglPractice();
const rows = bank.map(row => ({ id: row[0], exam_id: row[1], question_text: row[9] }));

test('a CGL mock without a practice bank is repaired on a new or upgraded database', () => {
  for (const first of [false, true]) {
    const additions = cglAdditions([], mock, first);
    assert.deepEqual(additions.bank, bank);
    assert.equal(additions.mock, null);
  }
  assert.deepEqual(cglAdditions(rows, mock, false), { bank: [], mock: null });
  assert.deepEqual(cglAdditions(rows.slice(1), mock, false), { bank: [], mock: null });
  assert.deepEqual(cglAdditions([], null, false), { bank: [], mock: null });
});

test('a partial CGL bank keeps admin edits and existing IDs when adding the original mock', () => {
  const existing = [{ ...rows[0], question_text: 'Admin edit' }, { ...rows[1], id: 'existing-2' }];
  const additions = cglAdditions(existing, null, true);
  assert.deepEqual(additions.bank, bank.slice(2));
  const questions = JSON.parse(additions.mock.questions_json).questions;
  assert.equal(questions[1].dbQuestionId, 'existing-2');
  assert.equal(testQuestionPool([...existing, ...rows.slice(2)], questions, 'ssc_cgl').length, 100);
});

test('test filtering uses live IDs, never a missing snapshot, position, duplicate or another exam', () => {
  const original = JSON.parse(mock.questions_json).questions;
  const bank = rows.map(row => ({ id: row.id, examId: row.exam_id }));
  assert.deepEqual(testQuestionPool(bank.slice(1), [
    original[0], original[1], original[1], { id: 3 },
    { ...original[3], examId: 'ssc_chsl' }
  ], 'ssc_cgl'), [bank[1]]);
  assert.deepEqual(testQuestionPool(bank, original, 'gate_cs'), []);
});
