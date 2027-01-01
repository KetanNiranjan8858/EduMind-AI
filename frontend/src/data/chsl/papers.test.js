import assert from 'node:assert/strict';
import test from 'node:test';
import { SSC_CHSL_SUBJECTS } from '../../../../backend/src/utils/examCatalog.js';
import { gradeAttempt } from '../../../../backend/src/utils/examScoring.js';
import { cleanQuestionStatement } from '../../utils/helpers.js';
import { chslSet, chslSource, missingChslRows } from '../../../../backend/src/utils/chslPapers.js';
import { readPyq } from '../../../../backend/src/utils/pyq.js';
import { chslPapers } from './papers.js';
import { missingChslPractice } from '../../../../backend/src/utils/chslPractice.js';

test('practice questions keep their complete statements when displayed and reviewed', () => {
  for (const [id, , , , , , , , , text] of missingChslPractice([])) {
    assert.equal(cleanQuestionStatement(text), text, id);
  }
  const stem = 'In a row of 35 students, how many stand behind the tenth?';
  assert.equal(cleanQuestionStatement(stem), stem);
  assert.equal(cleanQuestionStatement('In "Chapter one", ' + stem), stem);
  assert.equal(cleanQuestionStatement('In notes.pdf: ' + stem, ['notes.pdf']), stem);
});

test('the CHSL archive lists only the indexed shifts, newest year first', () => {
  assert.deepEqual(chslPapers.map(paper => paper.year), [2025, 2024]);
  const [november, july] = chslPapers;
  assert.deepEqual(november.dates[0].links.map(link => link.shift), [2, 3]);
  assert.equal(november.dates[0].links[0].url,
    'https://www.airgurukul.com/library/pyp/ssc-chsl-tier-1/ssc-chsl-tier-1-12-nov-2025-shift-2');
  assert.equal(july.dates.at(-1).links.at(-1).url,
    'https://pdf.questions.examgoal.com/past-years/year-wise/ssc/ssc-chsl-tier-i/ssc-chsl-tier-i-11th-july-2024-shift-4');
  for (const paper of chslPapers) {
    const links = paper.dates.flatMap(date => date.links);
    assert.equal(links.length, paper.year === 2025 ? 50 : 36);
    assert.equal(new Set(links.map(link => link.url)).size, links.length);
  }
});

const rows = missingChslRows([], []);
test('CHSL import leaves existing papers, even partial and hidden ones, alone', () => {
  assert.equal(rows.length, 200);
  assert.equal(new Set(rows.map(row => row[0])).size, 200);
  const occupied = [{ exam_id: 'ssc_chsl', id: 'custom', question_text: rows[0][9] }];
  const hidden = [{ exam_id: 'ssc_chsl', paper_year: 2024, paper_set: chslSet, published: 0 }];
  assert.equal(missingChslRows(occupied, []).length, 100);
  assert.equal(missingChslRows(occupied, hidden).length, 0);
  assert.equal(missingChslRows([{ id: rows[0][0], exam_id: 'ssc_chsl', question_text: 'Renamed' }], hidden).length, 0);
});

for (const paper of chslPapers) {
  const questions = rows.filter(([id]) => chslSource(id).year === paper.year).map(row => {
    const [id, examId, subjectId, subjectName, topic, difficulty, questionType, marks, negativeMarks,
      text, A, B, C, D, correctAnswer, explanation] = row;
    const pyqPaper = readPyq(text, topic);
    return { id, examId, subjectId, subjectName, topic, difficulty, questionType, marks, negativeMarks,
      question: pyqPaper.body, pyqPaper, options: { A, B, C, D }, correctAnswer, explanation };
  });

  test(paper.year + ' bank questions cover all listed shifts and all four subjects', () => {
    const sources = new Set(questions.map(q => {
      const { day, shift } = chslSource(q.id);
      return day + '/' + shift;
    }));
    assert.deepEqual(sources, new Set(paper.dates.flatMap(({ day, links }) => links.map(link => day + '/' + link.shift))));
    assert.equal(questions.length, 100);
    assert.equal(new Set(questions.map(q => q.question)).size, 100);
    for (const subject of SSC_CHSL_SUBJECTS.slice(1)) {
      assert.equal(questions.filter(q => q.subjectId === subject.id && q.subjectName === subject.name).length, 25);
    }
    questions.forEach((q, index) => {
      assert.equal(q.examId, 'ssc_chsl');
      assert.equal(q.pyqPaper.number, index + 1);
      assert.equal(q.pyqPaper.set, chslSet);
      assert.equal(q.pyqPaper.year, paper.year);
      assert.equal(q.questionType, 'MCQ');
      assert.equal(cleanQuestionStatement(q.question), q.question);
      assert.equal(new Set(Object.values(q.options)).size, 4);
      assert.ok(q.options[q.correctAnswer] && q.topic && q.question);
      assert.ok(q.explanation.includes(paper.month + ' ' + paper.year + ', shift ' + chslSource(q.id).shift));
    });
  });

  test(paper.year + ' database questions use CHSL scoring and retain explanations', () => {
    const answers = Object.fromEntries(questions.map(q => [q.id, q.correctAnswer]));
    const full = gradeAttempt(questions, answers);
    assert.equal(full.correctCount, 100);
    assert.equal(full.maximumMarks, 200);
    assert.equal(full.earnedMarks, 200);
    const [first, second] = questions;
    const mixed = gradeAttempt(questions, {
      [first.id]: first.correctAnswer, [second.id]: second.correctAnswer === 'A' ? 'B' : 'A'
    });
    assert.equal(mixed.earnedMarks, 1.5);
    assert.equal(mixed.unattemptedCount, 98);
    assert.equal(mixed.reviewBreakdown[1].explanation, second.explanation);
  });
}
