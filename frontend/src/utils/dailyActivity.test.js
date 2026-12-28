import assert from 'node:assert/strict';
import test from 'node:test';
import {
  currentQuestionStreak, overviewQuestionActivity, practiceRunsToSync, questionProgressTotals,
  recordDailyActivity, restorePracticeDetails
} from './dailyActivity.js';
import { calculateScore, summarizeExamSubjects } from './helpers.js';
import { formatPace, questionSeconds } from './attemptMetrics.js';

const now = Date.now();
const questions = [
  { id: 1, correctAnswer: 'A', subjectId: 'os' },
  { id: 2, questionType: 'NAT', correctAnswer: '0', subjectId: 'os' },
  { id: 3, questionType: 'MSQ', correctAnswer: 'A,C', subjectId: 'os' },
  { id: 4, correctAnswer: 'B', subjectId: 'db' },
  { id: 5, questionType: 'MSQ', correctAnswer: 'B,D', subjectId: 'db' },
  { id: 6, correctAnswer: 'D', subjectId: 'db' }
];
const paper = {
  id: 'history-row', submitted_at: new Date(now).toISOString(),
  quiz: { sessionId: 'paper-1', track: 'gate_cs', questions },
  userAnswers: { 1: 'B', 2: 0, 3: ['C', 'A'], 4: ' ', 5: [], 6: null },
  questionTimes: { 1: 20, 2: 30, 3: 40, 4: 10, 5: 20 },
  total_questions: 6, attempted_count: 6, correct_count: 5, time_taken_seconds: 120
};

test('Progress matches review for numeric zero, MSQs, cleared responses and stale saved counts', () => {
  const totals = questionProgressTotals([paper]);
  const review = calculateScore(questions, paper.userAnswers);
  assert.deepEqual([totals.attempted, totals.correct, totals.wrong, totals.skipped, totals.accuracy],
    [3, 2, 1, 3, 67]);
  assert.equal(totals.correct + totals.wrong, review.attemptedCount);
  assert.equal(totals.attempted + totals.skipped, review.totalQuestions);
  assert.equal(totals.accuracy, review.accuracyPercentage);
  assert.equal(totals.averageQuestionSeconds, 20);
});

test('one submission is counted once across history, browser, sync and topic review, but a retake counts again', () => {
  const retake = { ...paper, id: 'retake', quiz: { ...paper.quiz, sessionId: 'paper-2' } };
  const daily = { id: 'paper-1', attempted: 3, correct: 2, skipped: 3, completedAt: now, questionSeconds: 120 };
  const practice = { id: 'practice', attempted: 1, correct: 1, completedAt: now };
  const progress = {
    dailyRuns: [daily, { ...practice, skipped: 1, questionSeconds: 12, practice: true }],
    topicRuns: [{ id: 'practice', outcomes: [{ key: 'bank:1', result: 'correct' }, { key: 'bank:2', result: 'skipped' }] }]
  };
  const totals = questionProgressTotals([paper, paper, retake], [practice], progress);
  assert.deepEqual([totals.attempted, totals.correct, totals.wrong, totals.skipped], [7, 5, 2, 7]);
  assert.equal(totals.accuracy, 71);
  assert.equal(totals.timedQuestions, 14);
  assert.equal(totals.seconds, 252);
  assert.equal(totals.averageQuestionSeconds, 18);
  assert.equal(overviewQuestionActivity([paper, retake], [practice], progress, new Date(now)).total, 7);
});

test('time is weighted by question count, includes skips and excludes untimed rows', () => {
  const totals = questionProgressTotals([
    { id: 'a', total_questions: '10', attempted_count: '6', correct_count: '4', time_taken_seconds: '200' },
    { id: 'b', totalQuestions: 2, attemptedCount: 2, incorrectCount: 2, timeTakenSeconds: 100 },
    { id: 'c', totalQuestions: 88, attemptedCount: 0, correctCount: 0 }
  ]);
  assert.equal(totals.averageQuestionSeconds, 25);
  assert.equal(totals.averageMockSeconds, 150);
  assert.equal(totals.timedQuestions, 12);
  assert.equal(totals.accuracy, 50);
  assert.equal(totals.skipped, 92);
  assert.equal(formatPace(65), '1m 05s');
  assert.equal(formatPace(null), '—');
  assert.equal(questionSeconds({ ...paper, time_taken_seconds: 0 }), 120);
  assert.equal(questionSeconds({ ...paper, quiz: { ...paper.quiz, practice: true } }), null);
  assert.equal(questionSeconds({ questionTimes: { 1: 0, 2: 0 } }), 0);
});

test('all-skipped practice survives sync but gives no streak, attempted questions or false accuracy', () => {
  const result = {
    quiz: { track: 'ssc_chsl', practice: true, questions: questions.slice(0, 2) },
    topicRunId: 'skip-only', topicCompletedAt: now, userAnswers: { 1: null, 2: null },
    questionTimes: { 1: 7, 2: 5 }, timeTakenSeconds: 250
  };
  const dailyRuns = recordDailyActivity({}, result, 0, 0);
  const [run] = practiceRunsToSync([], { dailyRuns }, now);
  assert.deepEqual([run.attempted, run.correct, run.skipped, run.questionSeconds], [0, 0, 2, 12]);
  assert.equal(run.answers, undefined);
  assert.deepEqual(practiceRunsToSync([run], { dailyRuns }, now), []);
  const totals = questionProgressTotals([], [run], { dailyRuns });
  assert.deepEqual([totals.skipped, totals.attempted, totals.wrong, totals.accuracy], [2, 0, 0, null]);
  assert.equal(totals.averageQuestionSeconds, 6);
  assert.equal(currentQuestionStreak([], [run], { dailyRuns }, new Date(now)), 0);
  assert.deepEqual(restorePracticeDetails({}, [result], now).dailyRuns, dailyRuns);
});

test('older practice is enriched only with matching outcome data and does not invent timing', () => {
  const old = { id: 'old', attempted: 2, correct: null, completedAt: now };
  const progress = {
    dailyRuns: [{ ...old, practice: true }],
    topicRuns: [{ id: old.id, examId: 'gate_cs', outcomes: [
      { key: 'bank:a', result: 'correct' }, { key: 'bank:b', result: 'wrong' }, { key: 'bank:c', result: 'skipped' }
    ] }]
  };
  const [patch] = practiceRunsToSync([old], progress, now);
  assert.deepEqual([patch.correct, patch.skipped, patch.questionIds], [1, 1, ['a', 'b']]);
  const totals = questionProgressTotals([], [old, { id: 'unknown', attempted: 5 }], progress);
  assert.deepEqual([totals.attempted, totals.correct, totals.wrong, totals.unscored], [7, 1, 1, 5]);
  assert.equal(totals.accuracy, 50);
  assert.equal(totals.missingSkips, 1);
  assert.equal(totals.skipped, 1);
  assert.equal(totals.averageQuestionSeconds, null);
  assert.equal(questionProgressTotals().accuracy, null);
});

test('only valid timed answers and skips contribute to practice data, including a numeric zero', () => {
  const quiz = { ...paper.quiz, practice: true, questions: questions.map(q => ({ ...q, dbQuestionId: 'q' + q.id })) };
  const dailyRuns = recordDailyActivity({}, { ...paper, quiz, topicRunId: 'practice', topicCompletedAt: now,
    questionTimes: { 1: 17, 2: 0, 3: 31, 4: 5, 5: 1, 6: 0, 9: 900 } }, 3, 2);
  assert.deepEqual(dailyRuns[0].questionIds, ['q1', 'q2', 'q3']);
  assert.equal(dailyRuns[0].answers.q2, 0);
  assert.equal(dailyRuns[0].questionSeconds, 54);
  assert.equal(questionProgressTotals([], [], { dailyRuns }).averageQuestionSeconds, 9);
  assert.equal(practiceRunsToSync([{ ...dailyRuns[0], questionSeconds: null }], { dailyRuns }, now).length, 1);
});

test('mock pace uses the subject’s full timed question count and never spreads missing times across subjects', () => {
  const noTimers = { ...paper, quiz: { ...paper.quiz, sessionId: 'no-timers' }, questionTimes: {} };
  const subjects = summarizeExamSubjects([paper, paper, noTimers]);
  assert.deepEqual([subjects.get('os').timeSeconds, subjects.get('os').timedQuestions], [90, 3]);
  assert.deepEqual([subjects.get('db').timeSeconds, subjects.get('db').timedQuestions], [30, 3]);
  const solo = summarizeExamSubjects([{ ...noTimers, quiz: { questions: questions.slice(0, 3) } }]);
  assert.equal(solo.get('os').timeSeconds, 120);
  assert.equal(solo.get('os').timedQuestions, 3);
});
