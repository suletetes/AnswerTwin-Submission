import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sample, analyze } from '../public/engine.mjs';
import { KEY, makeRecord, checkRecord, saveDraft, loadDraft, clearDraft } from '../public/storage.mjs';

function fakeStorage(initial = {}, { failGet = false, failSet = false, failRemove = false } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(k) { if (failGet) throw Error('blocked'); return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { if (failSet) throw Error('quota'); map.set(k, String(v)); },
    removeItem(k) { if (failRemove) throw Error('blocked'); map.delete(k); },
  };
}

const record = () => makeRecord(structuredClone(sample), analyze(sample), 0, new Date('2026-12-20T00:00:00Z'));

test('one canonical record round-trips through storage', () => {
  const s = fakeStorage();
  const r = record();
  assert.equal(r.savedAt, '2026-12-20T00:00:00.000Z');
  assert.deepEqual(saveDraft(s, r), { ok: true });
  const loaded = loadDraft(s);
  assert.equal(loaded.status, 'ok');
  assert.deepEqual(loaded.record, r);
});

test('empty storage is not an error', () => {
  assert.equal(loadDraft(fakeStorage()).status, 'empty');
});

test('malformed JSON is reported and preserved', () => {
  const s = fakeStorage({ [KEY]: '{not json' });
  const out = loadDraft(s);
  assert.equal(out.status, 'malformed');
  assert.equal(s.map.get(KEY), '{not json');
});

test('unsupported engine and invalid input are rejected', () => {
  const s = fakeStorage({ [KEY]: JSON.stringify({ ...record(), engine: 'dots-2' }) });
  assert.equal(loadDraft(s).status, 'unsupported');
  const bad = record(); bad.input.values = bad.input.values.map((p, i) => (i === 0 ? [1, 1] : p));
  assert.throws(() => checkRecord(bad), /Row 1/);
  assert.equal(saveDraft(fakeStorage(), bad).ok, false);
});

test('invalid question is rejected', () => {
  assert.throws(() => checkRecord({ ...record(), question: 2 }), /question/);
});

test('storage failures never throw', () => {
  assert.equal(loadDraft(fakeStorage({}, { failGet: true })).status, 'unavailable');
  assert.equal(saveDraft(fakeStorage({}, { failSet: true }), record()).ok, false);
  assert.equal(saveDraft(fakeStorage({}, { failRemove: true }), record()).ok, true);
  assert.equal(clearDraft(fakeStorage({}, { failRemove: true })).ok, false);
  assert.equal(clearDraft(fakeStorage()).ok, true);
});

test('a write that does not persist is reported as a failure', () => {
  const silent = fakeStorage();
  silent.setItem = () => {};
  assert.deepEqual(saveDraft(silent, record()), { ok: false, error: 'Save did not persist.' });
});
