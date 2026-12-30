import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leastUsedFirst, questionFrequency } from '../src/utils/questionFrequency.js';

test('least used ranking counts distinct answered sessions, even for NAT zero, with issued tests breaking ties', () => {
  const frequency = questionFrequency({
    attempts: [{
      quiz: { sessionId: 'mock', questions: ['a', 'b', 'c', 'd'].map((dbQuestionId, i) => ({ id: i + 1, dbQuestionId })) },
      userAnswers: { 1: 0, 2: ['A', 'B'], 3: [], 4: '  ' }
    }],
    practice: [{ id: 'practice', questionIds: ['a', 'a'] }, { id: 'practice', questionIds: ['a'] }],
    runs: [{ id: 'mock', outcomes: [{ key: 'bank:a', result: 'wrong' }, { key: 'bank:c', result: 'skipped' }] }],
    recentIds: ['a', 'b', 'e'], generated: [['c', 'a', 'e'], ['a', 'c']]
  });
  assert.deepEqual([...frequency.answered], [['a', 2], ['b', 1], ['e', 1]]);
  const pool = ['a', 'e', 'c', 'b', 'd'].map(id => ({ id }));
  assert.deepEqual(leastUsedFirst(pool, frequency).map(q => q.id), ['d', 'c', 'b', 'e', 'a']);
  assert.deepEqual(pool.map(q => q.id), ['a', 'e', 'c', 'b', 'd']);
});

test('questions with equal frequency retain the input topic weighting or random order', () => {
  const pool = [{ id: 'z' }, { id: 'y' }, { id: 'a' }];
  assert.deepEqual(leastUsedFirst(pool, questionFrequency({})), pool);
});
