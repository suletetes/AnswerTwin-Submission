import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LatestGuard, createLatestRunner } from '../public/jobs.mjs';

function harness() {
  const timers = [];
  const runs = [];
  const events = [];
  const runner = createLatestRunner({
    timeoutMs: 5000,
    start(input, settle, id) {
      runs.push({ input, settle, id });
      return () => events.push(['cancelled', id]);
    },
    onResult: (value, id) => events.push(['result', value, id]),
    onTimeout: (id) => events.push(['timeout', id]),
    onError: (error, id) => events.push(['error', error, id]),
    timer: (fn) => { timers.push(fn); return timers.length; },
    clearTimer: () => {},
  });
  return { runner, runs, events, fireLastTimer: () => timers.at(-1)() };
}

test('guard accepts only the latest request', () => {
  const g = new LatestGuard();
  const a = g.begin(), b = g.begin();
  assert.equal(g.isCurrent(a), false);
  assert.equal(g.accept(a, 'old').accepted, false);
  assert.deepEqual(g.accept(b, 'new'), { accepted: true, value: 'new' });
  g.cancel();
  assert.equal(g.isCurrent(b), false);
});

test('a delayed older result cannot replace the newer one', () => {
  const { runner, runs, events } = harness();
  runner.run('A');
  runner.run('B');
  assert.deepEqual(events, [['cancelled', 1]]);
  runs[0].settle({ value: 'from A' });
  assert.deepEqual(events, [['cancelled', 1]]);
  runs[1].settle({ value: 'from B' });
  assert.deepEqual(events, [['cancelled', 1], ['result', 'from B', 2]]);
});

test('timeout cancels the run and ignores a late result', () => {
  const { runner, runs, events, fireLastTimer } = harness();
  runner.run('A');
  fireLastTimer();
  assert.deepEqual(events, [['cancelled', 1], ['timeout', 1]]);
  runs[0].settle({ value: 'too late' });
  assert.deepEqual(events, [['cancelled', 1], ['timeout', 1]]);
});

test('errors are reported once for the current run', () => {
  const { runner, runs, events } = harness();
  runner.run('A');
  runs[0].settle({ error: 'boom' });
  runs[0].settle({ value: 'again' });
  assert.deepEqual(events, [['error', 'boom', 1]]);
});
