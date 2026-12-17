import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearPendingDrafts, discardDraft, readDraft, saveDraft } from './examDrafts.js';

test('restricted storage retains answers in this tab, even over an older saved paper', t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    clearPendingDrafts();
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const disk = new Map();
  let full = false;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => disk.get(key) ?? null,
    setItem(key, text) {
      if (full) throw new Error('Quota exceeded');
      disk.set(key, text);
    },
    removeItem: key => disk.delete(key)
  } });
  assert.equal(saveDraft('a', { id: 1 }), true);
  full = true;
  assert.equal(saveDraft('a', { id: 2 }), false);
  assert.deepEqual(readDraft('a'), { id: 2 });
  assert.equal(readDraft('b'), null);
  discardDraft('a');
  assert.equal(readDraft('a'), null);
  saveDraft('b', { answers: ['A'] });
  clearPendingDrafts();
  assert.equal(readDraft('b'), null);
  disk.set('broken', '{');
  assert.equal(readDraft('broken'), null);
});
