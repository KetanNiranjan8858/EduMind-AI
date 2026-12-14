import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeAttempt, getSafeOptions, getQuestionRules } from '../src/utils/examScoring.js';

test('numeric answers include zero and negative intervals, with both endpoints accepted', () => {
  for (const key of ['[-2.5, -1.5]', '-1.5 to -2.5', '-2.5..-1.5']) {
    for (const answer of [-2.5, '-2', '-1.50']) {
      assert.equal(gradeAttempt([{ correctAnswer: key }], { 1: answer }).correctCount, 1);
    }
    assert.equal(gradeAttempt([{ correctAnswer: key }], { 1: -1.49 }).correctCount, 0);
  }
  const score = gradeAttempt([{ correctAnswer: 0 }, { correctAnswer: 0 }], { 1: '0', 2: ' ' });
  assert.equal(score.correctCount, 1);
  assert.equal(score.attemptedCount, 1);
  assert.equal(score.accuracyPercentage, 100);
});

test('MCQs respect explicit penalty overrides and MSQs require exactly the right set', () => {
  const score = gradeAttempt([
    { marks: 2, correctAnswer: 'B' }, { correctAnswer: 'C', negativeMarks: 0 },
    { correctAnswer: 'A,C' }, { correctAnswer: 'A,C' }, { correctAnswer: 'A' }
  ], { 1: 'C', 2: 'A', 3: ['C', 'A'], 4: ['A'] });
  assert.equal(score.earnedMarks, 0.34);
  assert.equal(score.accuracyPercentage, 25);
  assert.equal(score.unattemptedCount, 1);
  assert.equal(getQuestionRules({ marks: 2, questionType: ' NAT ' }).negativeMarks, 0);
});

test('six options are supported without truncating expressions containing minus signs', () => {
  const options = getSafeOptions(['A. 1','B. 2','C. 3','D. 4','F. 6',{ key: 'E', text: '5' }]);
  assert.deepEqual(options.map(o => o.key), ['A','B','C','D','F','E']);
  assert.equal(getSafeOptions(['A-B'])[0].text, 'A-B');
  assert.equal(getSafeOptions(['A- Binary tree'])[0].text, 'Binary tree');
});
