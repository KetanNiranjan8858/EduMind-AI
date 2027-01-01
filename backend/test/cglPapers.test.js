import test from 'node:test';
import assert from 'node:assert/strict';
import { missingCglPaperRows } from '../src/utils/cglPapers.js';
import { readPyq } from '../src/utils/pyq.js';
import { questionFields } from '../src/controllers/adminController.js';

test('the CGL sitting retains its answer sequence, unique questions and four ordered sections', () => {
  const rows = missingCglPaperRows([], []);
  assert.equal(new Set(rows.map(row => row[0])).size, 100);
  assert.equal(new Set(rows.map(row => readPyq(row[9]).body)).size, 100);
  const keys = ['BACCCBACAAACCDCDCCBCACDBC', 'AACCDCBCCCCDCBCAACAABBADC', 'CBABAADDDBDBDDBBDADADCCAA', 'ABABABDBBACABBCBBAADBABBB'];
  assert.equal(rows.map(row => row[14]).join(''), keys.join(''));
  rows.forEach((row, i) => {
    assert.equal(row[2], ['cgl_reasoning', 'cgl_awareness', 'cgl_quant', 'cgl_english'][Math.floor(i / 25)]);
    assert.equal(readPyq(row[9]).number, i + 1);
    assert.ok(row.slice(10, 14).every(text => text.trim()));
    const [id, examId, subjectId, subjectName, topic, difficulty, questionType, marks,
      negativeMarks, questionText, A, B, C, D, correctAnswer, explanation] = row;
    const fields = questionFields({ subjectId, subjectName, topic, difficulty, questionType, marks,
      negativeMarks, questionText, options: { A, B, C, D }, correctAnswer, explanation, pyq: readPyq(questionText) }, false, examId);
    assert.equal(fields.error, undefined, id);
    assert.deepEqual(fields.values.slice(0, -1), row.slice(2), id);
  });
});

test('CGL paper import leaves partial sets, admin drafts and renamed records alone', () => {
  const draft = { exam_id: 'ssc_cgl', paper_year: 2026, paper_set: '30 September, Shift 2' };
  assert.deepEqual(missingCglPaperRows([], [draft]), []);
  const row = { id: 'admin-q', exam_id: 'ssc_cgl', question_text: '(PYQ) SSC CGL 2026 Tier I 30 Sep Shift 2 · Q37\n\nEdited' };
  assert.deepEqual(missingCglPaperRows([row], []), []);
  assert.deepEqual(missingCglPaperRows([{ ...row, id: 'cgl-pyq-2026-09-30-2-q001', question_text: 'Edited' }], []), []);
  assert.equal(missingCglPaperRows([{ ...row, exam_id: 'ssc_chsl' }], [{ ...draft, paper_year: 2025 }]).length, 100);
});
