import assert from 'node:assert/strict';
import test from 'node:test';
import { SSC_CHSL_SUBJECTS } from '../../../../backend/src/utils/examCatalog.js';
import { gradeAttempt } from '../../../../backend/src/utils/examScoring.js';
import { cleanQuestionStatement } from '../../utils/helpers.js';
import { chslPapers, loadChslPractice } from './papers.js';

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

for (const paper of chslPapers) {
  test(paper.year + ' practice covers all listed shifts and all four subjects', async () => {
    const { default: sections } = await paper.load();
    const items = Object.values(sections).flat();
    const sources = new Set(items.map(({ source }) => source.day + '/' + source.shift));
    assert.deepEqual(sources, new Set(paper.dates.flatMap(({ day, links }) => links.map(link => day + '/' + link.shift))));
    const quiz = await loadChslPractice(paper, SSC_CHSL_SUBJECTS);
    assert.equal(quiz.track, 'ssc_chsl');
    assert.match(quiz.id, /^test_pyq_chsl_/);
    assert.deepEqual(quiz.pyqPaper, { year: paper.year, set: paper.set });
    assert.equal(quiz.timeLimitMinutes, 60);
    assert.equal(quiz.questions.length, 100);
    assert.equal(quiz.totalQuestions, paper.questionCount);
    assert.equal(new Set(quiz.questions.map(q => q.question)).size, 100);
    for (const subject of SSC_CHSL_SUBJECTS.slice(1)) {
      assert.equal(quiz.questions.filter(q => q.subjectId === subject.id && q.subjectName === subject.name).length, 25);
    }
    quiz.questions.forEach((q, index) => {
      assert.equal(q.id, index + 1);
      assert.equal(q.questionType, 'MCQ');
      const { day, shift } = items[index].source;
      assert.deepEqual(q.pyqPaper, { ...quiz.pyqPaper, number: q.id, day, shift });
      assert.equal(cleanQuestionStatement(q.question), q.question);
      assert.deepEqual(Object.keys(q.options), ['A', 'B', 'C', 'D']);
      assert.equal(new Set(Object.values(q.options)).size, 4);
      assert.ok(q.options[q.correctAnswer] && items[index].explanation && q.topic && q.question);
      assert.ok(q.explanation.includes(paper.month + ' ' + paper.year + ', shift ' + items[index].source.shift));
    });
  });

  test(paper.year + ' practice uses CHSL scoring and a fresh snapshot on retake', async () => {
    const { questions } = await loadChslPractice(paper, SSC_CHSL_SUBJECTS);
    const answers = Object.fromEntries(questions.map(q => [q.id, q.correctAnswer]));
    const full = gradeAttempt(questions, answers);
    assert.equal(full.correctCount, 100);
    assert.equal(full.maximumMarks, 200);
    assert.equal(full.earnedMarks, 200);
    const mixed = gradeAttempt(questions, { 1: answers[1], 2: answers[2] === 'A' ? 'B' : 'A' });
    assert.equal(mixed.earnedMarks, 1.5);
    assert.equal(mixed.unattemptedCount, 98);
    assert.equal(mixed.reviewBreakdown[1].explanation, questions[1].explanation);
    const retake = await loadChslPractice(paper, SSC_CHSL_SUBJECTS);
    assert.deepEqual(retake.questions, questions);
    assert.notEqual(retake.questions[0].options, questions[0].options);
  });
}
