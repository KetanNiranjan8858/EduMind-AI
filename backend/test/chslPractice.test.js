import assert from 'node:assert/strict';
import { test } from 'node:test';
import { questionFields } from '../src/controllers/adminController.js';
import { missingChslRows } from '../src/utils/chslPapers.js';
import { missingChslPractice } from '../src/utils/chslPractice.js';
import { SSC_CHSL_SUBJECTS, sscStarterRows } from '../src/utils/examCatalog.js';
import { gradeAttempt } from '../src/utils/examScoring.js';
import { readPyq } from '../src/utils/pyq.js';

function bankRow([id, exam_id, , , topic, , , , , question_text]) {
  return { id, exam_id, topic, question_text };
}

const previous = [...sscStarterRows, ...missingChslRows([], [])].map(bankRow);
const rows = missingChslPractice(previous);

test('CHSL practice covers all subjects, levels and formats and can be edited in Admin', () => {
  assert.equal(rows.length, 400);
  assert.equal(new Set(rows.map(row => row[0])).size, rows.length);
  assert.equal(new Set(rows.map(row => row[9].toLowerCase())).size, rows.length);
  for (const { id } of SSC_CHSL_SUBJECTS.slice(1)) {
    const section = rows.filter(row => row[2] === id);
    assert.equal(section.length, 100);
    assert.deepEqual(new Set(section.map(row => row[5])), new Set(['Easy', 'Medium', 'Hard']));
  }
  const questions = rows.map(row => {
    const [id, examId, subjectId, subjectName, topic, difficulty, questionType, marks,
      negativeMarks, questionText, A, B, C, D, correctAnswer, explanation] = row;
    const options = { A, B, C, D };
    assert.equal(examId, 'ssc_chsl');
    assert.equal(readPyq(questionText, topic), null);
    assert.ok(topic && questionText && explanation);
    assert.equal(marks, 2);
    assert.equal(negativeMarks, questionType === 'MCQ' ? 0.5 : 0);
    if (questionType === 'NAT') {
      assert.equal(A + B + C + D, '');
      assert.ok(Number.isFinite(Number(correctAnswer)));
    } else {
      assert.equal(new Set(Object.values(options)).size, 4);
      assert.ok(Object.values(options).every(value => value.trim()));
      if (questionType === 'MSQ') assert.ok(correctAnswer.includes(','));
    }
    const question = { id, examId, subjectId, subjectName, topic, difficulty, questionType, marks,
      negativeMarks, questionText, options, correctAnswer, explanation };
    const fields = questionFields(question, false, examId);
    assert.equal(fields.error, undefined, id);
    assert.deepEqual(fields.values.slice(0, -1), row.slice(2), id);
    return question;
  });
  for (const [type, total] of [['MCQ', 320], ['MSQ', 40], ['NAT', 40]]) {
    assert.equal(questions.filter(q => q.questionType === type).length, total);
  }
  const answers = Object.fromEntries(questions.map(q => [q.id, q.questionType === 'MSQ'
    ? q.correctAnswer.split(',').reverse() : q.correctAnswer]));
  assert.equal(gradeAttempt(questions, answers).earnedMarks, 800);
  assert.equal(gradeAttempt(questions, {}).attemptedCount, 0);
});

test('CHSL practice skips existing IDs and text and never modifies older content', () => {
  const existing = rows.map(bankRow);
  assert.deepEqual(missingChslPractice(existing), []);
  const [one, two, three] = existing;
  const partial = [
    { ...one, question_text: 'Edited by an administrator' },
    { ...two, id: 'local', question_text: '  ' + two.question_text.replaceAll(' ', '  ') },
    { ...three, id: 'other', exam_id: 'ssc_cgl' }
  ];
  const before = structuredClone(partial);
  assert.deepEqual(missingChslPractice(partial), rows.slice(2));
  assert.deepEqual(partial, before);
});
