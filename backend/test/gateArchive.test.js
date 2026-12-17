import assert from 'node:assert/strict';
import test from 'node:test';
import { gradeAttempt } from '../src/utils/examScoring.js';
import { gateArchive, readArchivePaper } from '../src/services/gateArchive.js';

test('Each GATE set is worth 100 marks and all its accepted answers can be graded', () => {
  const ids = new Set();
  for (const { year, set } of gateArchive) {
    const { rows, images } = readArchivePaper(year, set);
    if (year < 2024) assert.equal(images.length, 65);
    const questions = rows.map(row => ({
      id: row[0], questionType: row[6], marks: row[7], negativeMarks: row[8],
      options: row.slice(10, 14), correctAnswer: row[14]
    }));
    for (const q of questions) ids.add(q.id);
    for (const position of [0, -1]) {
      const answers = {};
      for (const q of questions) {
        const key = q.correctAnswer.split(' OR ').at(position);
        if (key === 'MTA') continue;
        answers[q.id] = q.questionType === 'NAT' ? key.replace(/^\[/, '').split(/,| to /)[0] : key.split(',');
      }
      const score = gradeAttempt(questions, answers);
      assert.equal(score.maximumMarks, 100);
      assert.equal(score.earnedMarks, 100, score.reviewBreakdown.filter(r => r.marksEarned !== r.marks).map(r => r.questionId).join(', '));
    }
  }
  assert.equal(ids.size, 845);
});

test('Alternative keys reject partial matches and values between ranges', () => {
  const questions = [
    { id: 1, questionType: 'NAT', correctAnswer: '3.7 to 3.8 OR 4.0 to 4.1' },
    { id: 2, questionType: 'MSQ', correctAnswer: 'A,C,D OR C,D' },
    { id: 3, questionType: 'MCQ', correctAnswer: 'C OR D' }
  ];
  assert.equal(gradeAttempt(questions, { 1: '3.9', 2: ['C'], 3: 'B' }).correctCount, 0);
  assert.equal(gradeAttempt(questions, { 1: '4.05', 2: ['D', 'C'], 3: 'D' }).correctCount, 3);
});
