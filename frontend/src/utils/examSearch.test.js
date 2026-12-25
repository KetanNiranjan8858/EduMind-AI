import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examDescription, searchExams } from './examSearch.js';

const gate = { id: 'gate_cs', name: 'GATE CS / IT', subjects: [] };
const chsl = { id: 'ssc_chsl', name: 'SSC CHSL', subjects: [] };
const custom = { id: 'exam_trial', name: 'SSC CGL', subjects: [{ id: 'all' }, { id: 'math', name: 'Mathematics' }] };

test('exam finder recognises common abbreviations, punctuation and expanded names', () => {
  for (const query of ['GATE CSE', 'gate CS/IT', 'computer science', 'GATE-IT']) {
    assert.equal(searchExams([gate, chsl], query).match, gate);
  }
  for (const query of ['ssc-chsl', 'CHSL', 'Higher Secondary']) {
    assert.equal(searchExams([gate, chsl], query).match, chsl);
  }
});

test('empty, unknown and ambiguous queries require an explicit choice', () => {
  const exams = [gate, chsl, custom];
  assert.deepEqual(searchExams(exams, '  ').results, exams);
  assert.deepEqual(searchExams(exams, 'ssc').results, [chsl, custom]);
  for (const query of ['', 'ssc', 'unknown']) assert.equal(searchExams(exams, query).match, undefined);
});

test('exam search respects the supplied catalogue and names of custom exams', () => {
  assert.deepEqual(searchExams([custom], 'chsl').results, []);
  assert.equal(searchExams([custom], 'math').match, custom);
  assert.equal(examDescription(custom), 'Mathematics');
  const advanced = { ...custom, id: 'exam_other', name: 'SSC CGL Advanced' };
  assert.equal(searchExams([advanced, custom], 'SSC CGL').match, custom);
});
