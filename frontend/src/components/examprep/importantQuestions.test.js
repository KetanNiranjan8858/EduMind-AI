import assert from 'node:assert/strict';
import test from 'node:test';
import { groupBySubject, importantBanks, importantSearch, selectBundles } from './importantQuestions.js';

const subjects = [{ id: 'os', name: 'Operating Systems' }, { id: 'cn', name: 'Computer Networks' }];
const bank = [
  { id: 'a', examId: 'gate_cs', subjectId: 'os', difficulty: 'Easy', important: true },
  { id: 'b', examId: 'gate_cs', subjectId: 'cn', difficulty: 'Medium' },
  { id: 'c', examId: 'gate_cs', subjectId: 'os', difficulty: 'Hard', important: true },
  { id: 'd', examId: 'ssc_chsl', subjectId: 'ssc_quant', important: true }
];

test('personal selections and recommendations use distinct, exam-scoped bank records', () => {
  const review = {
    'bank:a': { bookmarked: true, question: { dbQuestionId: 'a', subjectId: 'old' } },
    'bank:b': { bookmarked: true }, 'bank:c': { bookmarked: false, scheduled: true },
    'bank:d': { bookmarked: true }, 'bank:deleted': { bookmarked: true }
  };
  const { saved, important } = importantBanks([...bank, bank[0]], review, 'gate_cs');
  assert.deepEqual(saved, [bank[0], bank[1]]);
  assert.deepEqual(important, [bank[0], bank[2]]);
  assert.deepEqual(importantBanks(bank, review, 'ssc_chsl').saved, [bank[3]]);
  assert.deepEqual(importantBanks(bank, {}, 'gate_cs').saved, []);
});

test('subject bundles use catalog names, include unlisted subjects and keep all matching rows', () => {
  const extra = { id: 'e', subjectId: 'custom', subjectName: 'Extra', difficulty: 'Easy' };
  const groups = groupBySubject([...bank.slice(0, 3), extra], subjects);
  assert.deepEqual(groups.map(g => g.name), ['Computer Networks', 'Extra', 'Operating Systems']);
  assert.deepEqual(groups[2].levels, { Easy: 1, Hard: 1 });
  assert.deepEqual(selectBundles(groups, ['os']).questions, [bank[0], bank[2]]);
  assert.deepEqual(selectBundles(groups, ['os', 'cn', 'os']).questions, [bank[1], bank[0], bank[2]]);
  assert.equal(selectBundles(groups, []).questions.length, 4);
  assert.equal(selectBundles(groups, ['no-longer-saved']).questions.length, 0);
});

test('attempt all includes every question regardless of the old sample and page sizes', () => {
  const many = Array.from({ length: 73 }, (_, index) => ({
    ...bank[index % 3], id: 'q' + index, important: true
  }));
  const groups = groupBySubject(many, subjects);
  const { questions } = selectBundles(groups, []);
  assert.equal(questions.length, 73);
  assert.deepEqual(new Set(questions), new Set(many));
  assert.deepEqual(selectBundles(groups, ['os']).questions, many.filter(q => q.subjectId === 'os'));
});

test('question view and multi-subject filters survive a round trip through the practice URL', () => {
  const ids = ['os', 'cs & metrics'];
  const params = new URLSearchParams(importantSearch('saved', ids, true));
  assert.equal(params.get('questions'), 'saved');
  assert.deepEqual(params.getAll('subject'), ids);
  assert.equal(params.get('view'), 'list');
  assert.equal(importantSearch('important'), '?questions=important');
});
