import test from 'node:test';
import assert from 'node:assert/strict';
import { cglPapers, cglYears, filterPapers, tierOneCount, tierTwoCount } from './papers.js';
import { sheetKey, sheetStats, parseKey } from './sheet.js';
import { examTracks, examPrepPath, examPrepRoute, profileExamTrack } from '../examTracks.js';
import { searchExams } from '../../utils/examSearch.js';
import { examPrepWorkspace, targetExamId, SSC_CGL_SUBJECTS } from '../../../../backend/src/utils/examCatalog.js';
import { cglPractice } from '../../../../backend/src/utils/cglPractice.js';
import { cglShiftId } from '../../../../backend/src/utils/cglShift.js';
import { gradeAttempt } from '../../../../backend/src/utils/examScoring.js';

test('SSC CGL routes, search, subjects and workspace resolve to the same exam', () => {
  const path = examPrepPath('ssc_cgl', 'pyq');
  assert.equal(path, '/examprep/ssc-cgl/pyq');
  assert.deepEqual(examPrepRoute(path), { examId: 'ssc_cgl', section: 'pyq' });
  for (const term of ['SSC CGL', 'CGL', 'Combined Graduate Level', 'ssc_cgl']) {
    assert.equal(searchExams(examTracks, term).match?.id, 'ssc_cgl');
    assert.equal(targetExamId(term), 'ssc_cgl');
    assert.equal(profileExamTrack(term)?.id, 'ssc_cgl');
  }
  const track = profileExamTrack('CGL');
  assert.deepEqual(track.subjects, SSC_CGL_SUBJECTS);
  assert.equal(examPrepWorkspace(track.tutorWorkspace), track.id);
  assert.equal(examPrepWorkspace('ws_ssc_prep'), 'ssc_chsl');
});

test('CGL archive preserves individual shifts, retests and the Tier II exam cycle', () => {
  assert.equal(tierOneCount, 135);
  assert.equal(tierTwoCount, 4);
  assert.deepEqual(cglYears.map(year => filterPapers({ year, tier: 1 }).length), [53, 46, 36]);
  const urls = new Set(cglPapers.map(p => new URL(p.url).href));
  assert.equal(urls.size, cglPapers.length);
  assert.equal(new Set(cglPapers.map(p => p.id)).size, urls.size);
  assert.ok(cglPapers.every(p => p.url.startsWith('https://') && p.provider && p.dateLabel));
  assert.deepEqual(filterPapers({ tier: 1, date: '2026-09-30' }).map(p => p.shift), [2, 3]);
  assert.equal(filterPapers({ tier: 1, year: '2025', date: '2025-10-14', shift: '2' })[0].label, 'Retest');
  assert.equal(filterPapers({ tier: 2, year: '2024', date: '2025-01-19' })[0].label, 'Paper II · Statistics');
});

test('a published CGL quiz only matches its own archive shift', () => {
  const id = cglShiftId(2026, '30 September, Shift 2 (adapted)');
  assert.deepEqual(cglPapers.filter(p => p.id === id).map(p => [p.date, p.shift, p.tier]), [['2026-09-30', 2, 1]]);
  assert.equal(cglShiftId(2026, 'Tier I 30 Sep Shift 2'), id);
  assert.notEqual(cglShiftId(2026, '30 September, Shift 3'), id);
  assert.equal(cglShiftId(2026, 'Shift 2'), null);
  assert.equal(cglShiftId(2026, 'Tier II 30 September, Shift 2'), null);
});

test('local sheets separate users, validate keys and never score skipped answers as mistakes', () => {
  assert.notEqual(sheetKey('student1', 'a'), sheetKey('student2', 'a'));
  assert.notEqual(sheetKey('student1', 'a'), sheetKey('student1', 'b'));
  assert.equal(parseKey('ABCD'.repeat(24)), null);
  assert.equal(parseKey('ABCD'.repeat(25) + 'A'), null);
  assert.equal(parseKey('ABCD'.repeat(24) + 'ABCE'), null);
  const key = parseKey('a, 2 c 4\n'.repeat(25));
  assert.equal(key, 'ABCD'.repeat(25));
  const answers = { 0: 'A', 1: 'C', 99: 'B' };
  assert.deepEqual(sheetStats(answers, null), { attempted: 3, skipped: 97 });
  assert.deepEqual(sheetStats(answers, key), { attempted: 3, skipped: 97, correct: 1, wrong: 2, score: 1 });
  assert.equal(sheetStats({ 8: 'B' }, key).score, -0.5);
});

test('original CGL mock has complete distinct questions and uses the same marking as a keyed sheet', () => {
  const { bank, mock } = cglPractice();
  const { questions } = JSON.parse(mock.questions_json);
  assert.equal(new Set(bank.map(row => row[0])).size, 100);
  assert.equal(new Set(questions.map(q => q.question)).size, 100);
  assert.deepEqual(questions.map(q => q.dbQuestionId), bank.map(row => row[0]));
  for (const q of questions) {
    assert.equal(q.examId, 'ssc_cgl');
    assert.equal(new Set(Object.values(q.options)).size, 4);
    assert.ok(q.options[q.correctAnswer] && q.explanation && q.topic);
    assert.equal(q.marks, 2);
    assert.equal(q.negativeMarks, 0.5);
  }
  const answers = Object.fromEntries(questions.map(q => [q.id, q.correctAnswer]));
  assert.equal(gradeAttempt(questions, answers).earnedMarks, 200);
  delete answers[4];
  answers[1] = answers[1] === 'A' ? 'B' : 'A';
  const graded = gradeAttempt(questions, answers);
  const local = sheetStats(questions.map(q => answers[q.id]), questions.map(q => q.correctAnswer).join(''));
  assert.equal(graded.earnedMarks, local.score);
  assert.deepEqual([graded.correctCount, graded.incorrectCount, graded.unattemptedCount], [98, 1, 1]);
});
