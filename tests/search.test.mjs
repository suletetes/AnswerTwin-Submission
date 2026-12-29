import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sample, analyze, search, render, equal, repair } from '../public/engine.mjs';

const brute = (d) => {
  let count = 0;
  const base = render(d);
  for (let m = 0; m < 2 ** d.values.length; m++) if (equal(base, render(d, m))) count++;
  return count;
};

test('search is exact and exposes the column proof', () => {
  const s = search(sample);
  assert.equal(s.complete, true);
  assert.equal(s.reason, null);
  assert.equal(s.matches, brute(sample));
  assert.equal(s.examined, 16);
  assert.equal(s.columnMatches, 0b1111);
});

test('search stops between columns and returns no conclusion', () => {
  let calls = 0;
  const s = search(sample, { shouldStop: () => ++calls > 2 });
  assert.equal(s.complete, false);
  assert.equal(s.reason, 'cancelled');
  assert.equal(s.examined, 2);
  assert.equal(s.matches, null);
  assert.equal(s.columnMatches, null);
});

test('search reports progress per compared column', () => {
  const seen = [];
  search(sample, { onProgress: (p) => seen.push(p.examined) });
  assert.deepEqual(seen, [1, 2, 3, 4]);
});

test('analyze keeps its published answers and witness', () => {
  assert.deepEqual(analyze(sample).answers, [[4, 9], [13]]);
  assert.deepEqual(analyze({ ...sample, profile: 'RGB' }).answers, [[4], [13]]);
  assert.deepEqual(analyze(repair(sample)).answers, [[4], [13]]);
  assert.equal(analyze(sample).matches, 16);
  assert.equal(analyze({ ...sample, profile: 'RGB' }).witness[0], null);
});

test('witness is matching, answer-changing and minimal', () => {
  const r = analyze(sample);
  const w = r.witness[0];
  assert.notEqual(w, null);
  assert.ok(equal(render(sample), render(sample, w)));
  const matching = [];
  for (let m = 1; m < 16; m++) if (equal(render(sample), render(sample, m))) matching.push(m);
  const changing = matching.filter((m) => sample.values[sample.index][sample.seriesIndex ^ ((m >> sample.index) & 1)] !== sample.values[sample.index][sample.seriesIndex]);
  const weight = (m) => m.toString(2).split('1').length - 1;
  const best = changing.sort((a, b) => weight(a) - weight(b) || a - b)[0];
  assert.equal(w, best);
});

test('answers sort numerically, not as text', () => {
  assert.deepEqual(analyze({ ...sample, index: 0, values: [[2, 10], [4, 5], [6, 7], [8, 9]] }).answers[0], [2, 10]);
});

test('search validates before working', () => {
  assert.throws(() => search({ ...sample, categories: ['a', 'b'], values: [[1, 1], [2, 3]] }), /Row 1/);
});
