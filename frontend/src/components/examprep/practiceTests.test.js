import assert from 'node:assert/strict';
import test from 'node:test';
import { filterPracticeTests, indexPracticeTests } from './practiceTests.js';

const tests = [
  { id: 'first', title: 'Mock (10 Questions)', subjectIds: ['os', 'cn'] },
  { id: 'second', title: 'Mock (10 Questions)', subjectIds: 'dbms' },
  { id: 'third', title: 'Mock', subject_ids: 'os, dbms' }
];
const subjects = [{ id: 'os', name: 'Operating Systems' }, { id: 'dbms', name: 'Databases' }];

test('same-title and partial-title mocks do not inherit another test’s review or score', () => {
  const attempts = [
    { quiz_id: 'removed', quiz_title: 'Mock' },
    { quiz: { id: 'first' }, quiz_title: tests[0].title },
    { quiz_id: 'first', quiz_title: tests[0].title }
  ];
  const index = indexPracticeTests(tests, attempts, subjects);
  assert.equal(index[0].latestAttempt, attempts[1]);
  assert.equal(index[1].latestAttempt, undefined);
  assert.equal(index[2].latestAttempt, undefined);
});

test('legacy history with no ID only matches a unique exact title', () => {
  const attempts = [{ quiz_title: tests[0].title }, { quiz_title: ' mock ' }];
  const index = indexPracticeTests(tests, attempts, subjects);
  assert.deepEqual(index.map(row => row.latestAttempt), [undefined, undefined, attempts[1]]);
});

test('search handles names, codes, old CSVs, arrays and empty selections', () => {
  const index = indexPracticeTests(tests, [], subjects);
  const matches = (selected, query) => filterPracticeTests(index, selected, query).map(row => row.test.id);
  assert.deepEqual(matches(['all'], ' OPERATING systems '), ['first', 'third']);
  assert.deepEqual(matches(['dbms'], '10 questions'), ['second']);
  assert.deepEqual(matches(['os'], 'DBMS'), ['third']);
  assert.deepEqual(matches([], ''), []);
});
