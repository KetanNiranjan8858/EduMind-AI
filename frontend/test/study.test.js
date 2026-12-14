import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanQuestionStatement, formatTime } from '../src/utils/helpers.js';
import { filterMockTests, indexMockAttempts } from '../src/utils/mockTests.js';
import { emptyStudyProgress, loadStudyProgress, recordStudyResult } from '../src/utils/studyProgress.js';
import { buildPrepPerformance } from '../src/utils/prepPerformance.js';
import { overviewQuestionActivity, questionProgressTotals } from '../src/utils/dailyActivity.js';

test('preserve context, case and identifiers in exam prompts', () => {
  for (const text of ['In a 32-bit system, how many bytes are addressable?', 'In a queue, what is the rear index?',
    'i = x + y. What is i?', 'According to the pigeonhole principle, what must be true?']) {
    assert.equal(cleanQuestionStatement(text, ['i.pdf', 'queue.txt']), text);
  }
  assert.equal(cleanQuestionStatement('[Easy] Based on the uploaded documents: What is a tree?'), 'What is a tree?');
  assert.equal(cleanQuestionStatement('notes[1].pdf: Find x.'), 'Find x.');
});

test('format long and invalid durations consistently', () => {
  assert.equal(formatTime(10800), '03:00:00');
  assert.equal(formatTime(61.9), '01:01');
  assert.equal(formatTime(Infinity), '00:00');
});

const tests = [{ id: 'a', title: 'Mock 1', subjectIds: ['os'] }, { id: 'b', title: 'Mock 10', subjectIds: 'dbms' },
  { id: 'c', title: 'Mock 1', subjectIds: 'cn' }];
test('match exact mock IDs, avoiding ambiguous or partial title matches', () => {
  const saved = { quiz_id: 'a', quiz_title: 'Mock 1', submitted_at: '2026-01-02' };
  const result = indexMockAttempts(tests, [{ ...saved, submitted_at: '2026-01-01' }, saved,
    { quiz_title: 'Mock 1' }, { quiz_id: 'removed', quiz_title: 'Mock 10' }]);
  assert.deepEqual([...result], [['a', saved]]);
  assert.ok(indexMockAttempts(tests, [{ quiz_title: ' mock 10 ' }]).has('b'));
});

test('subject filter handles arrays, empty selection, and full subject names', () => {
  const subjects = [{ id: 'os', name: 'Operating Systems' }];
  assert.deepEqual(filterMockTests(tests, subjects, ['all'], 'Operating'), [tests[0]]);
  assert.deepEqual(filterMockTests(tests, subjects, [], ''), []);
  assert.deepEqual(filterMockTests(tests, subjects, ['os'], 'mock'), [tests[0]]);
});

test('one session contributes only once across server history and browser records', () => {
  const now = new Date(2026, 11, 14, 10);
  const attempts = [{ quiz: { sessionId: 'mock' }, submitted_at: now.toISOString(), attempted_count: 2, correct_count: 1 }];
  const run = { id: 'practice', completedAt: +now, attempted: 3, correct: 3 };
  const local = { dailyRuns: [run, { ...run, id: 'mock', attempted: 2, correct: 1 }] };
  const overview = overviewQuestionActivity(attempts, [run], local, now);
  assert.equal(overview.weekTotal, 5);
  assert.equal(overview.today.accuracy, 80);
  assert.equal(questionProgressTotals(attempts, [run], local).accuracy, 80);
});

test('review preserves the exam track and correct retries remove weak topics', () => {
  const q = { id: 1, dbQuestionId: 'a', subjectId: 's', topic: 'Queues', question: 'Example', correctAnswer: 'B' };
  const quiz = { track: 'exam_example', questions: [q], practice: true };
  const first = recordStudyResult(emptyStudyProgress, { quiz, topicRunId: '1', userAnswers: { 1: 'A' } }, true, 100);
  assert.equal(first.progress.review['bank:a'].question.examId, 'exam_example');
  assert.equal(buildPrepPerformance([], first.progress, null, [q]).weakTopics.length, 1);
  const retry = recordStudyResult(first.progress, { quiz, topicRunId: '2', userAnswers: { 1: 'B' } }, true, 200);
  assert.equal(retry.recovered, 1);
  assert.deepEqual(buildPrepPerformance([], retry.progress, null, [q]).weakTopics, []);
});

test('malformed browser entries do not hide valid study history', () => {
  const data = { review: { bad: null, good: { question: { id: 2 } } }, weekly: null, topicRuns: [null, { outcomes: [null] }] };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => JSON.stringify(data) } });
  try {
    const saved = loadStudyProgress('test');
    assert.deepEqual(saved.topicRuns, []);
    assert.deepEqual(Object.keys(saved.review), ['good']);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  }
});

test('recommend missed questions first and keep same-named topics in different subjects separate', async () => {
  const { practicePlan, practiceSet } = await import('../src/utils/recommendations.js');
  const qs = ['dbms','os','os','os'].map((subjectId, i) => ({ id: 'q' + i, subjectId, topic: 'Locks' }));
  const weak = [{ key: JSON.stringify(['os', 'locks']), missedKeys: ['bank:q3'] }];
  const { suggested } = practicePlan(qs, weak);
  const retry = practiceSet(suggested, 2);
  assert.equal(retry.questions[0].id, 'q3');
  assert.equal(retry.questions[1].subjectId, 'os');
  assert.equal(new Set(retry.questions).size, 2);
  const mastered = [{ outcomes: [{ key: 'bank:q1', result: 'correct' }] }];
  const fresh = practicePlan(qs.slice(1), [], mastered);
  assert.deepEqual(fresh.suggested.pool, qs.slice(2));
});
