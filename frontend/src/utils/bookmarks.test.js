import assert from 'node:assert/strict';
import test from 'node:test';
import { bookmarkRequest, mergeBookmarks, reconnectBookmarks } from './bookmarks.js';
import { emptyStudyProgress, pickPracticeQuestions, recordStudyResult, updateBookmark } from './studyProgress.js';
import { importantBanks } from '../components/examprep/importantQuestions.js';
import { questionFrequency } from '../../../backend/src/utils/questionFrequency.js';

const exam = 'gate_cs';
const a = { id: 'a', examId: exam, subjectId: 'os', question: 'Page size?', options: { A: '1', B: '2' }, correctAnswer: 'A' };
const b = { ...a, id: 'b', question: 'Page faults?' };
const ssc = { ...a, id: 's', subjectId: 'ssc_quant', examId: 'ssc_chsl' };
const bank = [a, b, ssc];

test('legacy CGL marks stay separate from GATE and CHSL', () => {
  const entry = { bookmarked: true, question: { id: 'old', subjectId: 'cgl_quant', question: 'Estimate the sum.' } };
  const progress = { review: { old: entry } };
  const cgl = { ...entry.question, examId: 'ssc_cgl', id: 'new' };
  for (const id of ['gate_cs', 'ssc_chsl']) {
    assert.equal(importantBanks([], progress.review, id).older.length, 0);
  }
  const restored = reconnectBookmarks(progress, [cgl], 'ssc_cgl');
  assert.deepEqual(importantBanks([cgl], restored.review, 'ssc_cgl').saved, [cgl]);
});

test('legacy text and old bank keys reconnect only within the selected exam and keep revision data', () => {
  const old = { review: {
    'text:os:Page  size?': { bookmarked: true, question: { ...a, id: 3, question: 'Page  size?' } },
    'bank:a': { scheduled: true, dueAt: 45, missed: true, question: a },
    'bank:old': { bookmarked: true, question: { ...b, dbQuestionId: 'old' } },
    'bank:s': { bookmarked: true, question: ssc }
  } };
  const updated = reconnectBookmarks(old, bank, exam);
  assert.deepEqual(bookmarkRequest(updated, bank, exam), { importIds: ['a', 'b'], changes: [] });
  assert.equal(updated.review['bank:a'].dueAt, 45);
  assert.equal(updated.review['bank:a'].missed, true);
  assert.deepEqual(importantBanks(bank, updated.review, exam).saved, [a, b]);
  assert.deepEqual(importantBanks(bank, updated.review, 'ssc_chsl').saved, [ssc]);
  assert.equal(reconnectBookmarks(updated, bank, exam), updated);
  assert.equal(old.review['bank:a'].bookmarked, undefined);
});

test('ambiguous, removed and image-only marks remain readable without attaching to the wrong record', () => {
  const old = { review: {
    'text:os:Page size?': { bookmarked: true, question: { ...a, id: 1 } },
    'bank:old': { bookmarked: true, question: { ...b, id: 'old', imageUrl: '/different.png' } },
    'bank:s': { bookmarked: true, question: ssc }
  } };
  const rows = [...bank, { ...a, id: 'duplicate' }];
  const result = reconnectBookmarks(old, rows, exam);
  assert.deepEqual(bookmarkRequest(result, rows, exam).importIds, []);
  assert.equal(importantBanks(rows, result.review, exam).older.length, 2);
});

test('account sync restores remote marks and honors unmarks without dropping revision schedules or other exams', () => {
  const local = { review: {
    'bank:a': { bookmarked: true, scheduled: true, consecutive: 3, question: a },
    'bank:s': { bookmarked: true, question: ssc }
  } };
  const next = mergeBookmarks(local, bank, exam, [
    { id: 'a', bookmarked: false }, { id: 'b', bookmarked: true }, { id: 's', bookmarked: false }
  ], undefined, 100);
  assert.equal(next.review['bank:a'].consecutive, 3);
  assert.equal(next.review['bank:a'].bookmarked, false);
  assert.equal(next.review['bank:s'].bookmarked, true);
  assert.deepEqual(importantBanks(bank, next.review, exam).saved, [b]);
});

test('a fast unmark and a saved result survive a late response until the change is confirmed', () => {
  const marked = updateBookmark(emptyStudyProgress, a);
  const unmarked = updateBookmark(marked, a);
  const { progress } = recordStudyResult(unmarked, {
    quiz: { questions: [a], track: exam, sessionId: 'practice' }, userAnswers: { a: 'B' }
  }, true);
  const stale = mergeBookmarks(progress, bank, exam, [{ id: 'a', bookmarked: true }], marked.bookmarkChanges);
  assert.equal(stale.review['bank:a'].bookmarked, false);
  const { changes } = bookmarkRequest(stale, bank, exam);
  assert.deepEqual(changes, [{ id: 'a', bookmarked: false }]);
  const next = mergeBookmarks(stale, bank, exam, changes, stale.bookmarkChanges);
  assert.equal(next.bookmarkChanges, undefined);
  assert.equal(next.review['bank:a'].missed, true);
});

test('short practice chooses least attempted first and keeps the full subject list unchanged', () => {
  const pool = [a, b, { ...a, id: 'c' }];
  const frequency = questionFrequency({ practice: [{ id: 1, questionIds: ['a', 'b'] }, { id: 2, questionIds: ['a'] }] });
  assert.deepEqual(pickPracticeQuestions(pool, 2, frequency).map(q => q.id), ['c', 'b']);
  assert.deepEqual(pool.map(q => q.id), ['a', 'b', 'c']);
});
