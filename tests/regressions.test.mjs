import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import vm from 'node:vm';
import { sample, render, analyze, toCSV, parse } from '../public/engine.mjs';
import { matchesEvidence, readSnapshot } from '../public/replay.mjs';
import { makeRecord } from '../public/storage.mjs';
import { createLatestRunner } from '../public/jobs.mjs';
import { pages } from '../cloud/cloud.mjs';
const read = (p) => readFileSync(p, 'utf8');

test('pixel fixtures use independently calculated positions and colour', () => {
  const pixel = (frame, x, y) => [
    ...frame.slice(3 * (960 * y + x), 3 * (960 * y + x) + 3),
  ];
  const original = render(sample);
  assert.equal(original.length, 960 * 640 * 3);
  assert.deepEqual(pixel(original, 616, 464), [87, 87, 87]);
  assert.deepEqual(pixel(original, 624, 472), [87, 87, 87]);
  assert.deepEqual(pixel(original, 625, 472), [255, 255, 255]);
  assert.deepEqual(pixel(original, 96, 552), [220, 220, 220]);
  const changed = render({
    ...sample,
    profile: 'RGB',
    markers: ['square', 'circle'],
  });
  assert.deepEqual(pixel(changed, 616, 354), [214, 40, 0]);
  assert.deepEqual(pixel(changed, 624, 362), [255, 255, 255]);
  assert.deepEqual(pixel(changed, 616, 464), [0, 114, 178]);
});
test('TSV restores as editable CSV with heading intact', () => {
  const d = parse('Period\tA\tB\nNov\t0\t20\nDec\t1\t19');
  assert.deepEqual(parse(toCSV(d)), d);
});
test('reject stale, incomplete, corrupt or unsupported evidence', () => {
  const result = analyze(sample),
    record = { ...makeRecord(sample, result, 1), app: '0.1.0' };
  assert.deepEqual(readSnapshot(JSON.stringify(record)), record);
  for (const key of ['answers', 'witness', 'matches', 'examined', 'complete'])
    assert.equal(matchesEvidence({ ...result, [key]: null }, result), false);
  for (const key of ['app', 'schema', 'engine'])
    assert.throws(() => readSnapshot({ ...record, [key]: 'unknown' }));
  assert.throws(() => readSnapshot('{'));
  assert.ok(matchesEvidence(record.expected, result));
});
test('late response fails even if the timeout callback was delayed', () => {
  let time = 0,
    stop = false,
    outcome;
  const runner = createLatestRunner({
    now: () => time,
    start: (_, settle) => {
      time = 5100;
      settle({ value: 'late' });
    },
    onResult: (r) => (outcome = r),
    onTimeout: () => (stop = true),
  });
  runner.run({});
  assert.ok(stop);
  assert.equal(outcome, undefined);
});
test('all pages retain filter and stop when account changes', async () => {
  const filter = { projectId: { eq: 'project' } };
  let calls = 0;
  const list = async (opts) => {
    calls++;
    assert.deepEqual(opts.filter, filter);
    return opts.nextToken ? { data: [2] } : { data: [1], nextToken: 'next' };
  };
  assert.deepEqual(await pages(list, { filter }), [1, 2]);
  await assert.rejects(
    pages(list, { filter }, () => calls === 2),
    /Session/,
  );
  assert.equal(calls, 3);
});
test('offline cache isolates namespaces and refuses missing non-HTML assets', async () => {
  const handlers = {},
    deleted = [],
    saved = [];
  const cache = {
    match: async (key) => (key === './index.html' ? 'shell' : null),
    put: async (req) => saved.push(req.url),
  };
  let online = false;
  vm.runInNewContext(read('public/sw.js'), {
    URL,
    Response,
    self: {
      location: new URL('https://example.org/sw.js'),
      clients: { claim() {} },
      addEventListener: (name, fn) => (handlers[name] = fn),
    },
    caches: {
      keys: async () => ['sibling', 'answertwin-shell-v2'],
      delete: (k) => deleted.push(k),
      open: async () => cache,
    },
    fetch: async () => {
      if (!online) throw Error();
      return new Response('ok');
    },
  });
  let task;
  handlers.activate({ waitUntil: (p) => (task = p) });
  await task;
  assert.deepEqual(deleted, ['answertwin-shell-v2']);
  function request(path, mode = 'cors') {
    let response;
    handlers.fetch({
      request: { url: 'https://example.org/' + path, mode, method: 'GET' },
      respondWith: (p) => (response = p),
    });
    return response;
  }
  assert.equal(request('amplify_outputs.json'), undefined);
  assert.equal((await request('app.mjs')).type, 'error');
  assert.equal(await request('other', 'navigate'), 'shell');
  online = true;
  await request('style.css');
  assert.deepEqual(saved, ['https://example.org/style.css']);
});
test('local Markdown links resolve', () => {
  for (const file of [
    'README.md',
    ...['docs', 'docs/builder', 'amplify', 'cloud', 'public', 'tests']
      .flatMap((dir) => readdirSync(dir)
        .filter((p) => p.endsWith('.md'))
        .map((p) => dir + '/' + p)),
  ]) {
    for (const [, link] of read(file).matchAll(/\]\(([^)]+)\)/g)) {
      if (!/^(https?:|#)/.test(link))
        assert.ok(
          existsSync(resolve(dirname(file), link.split('#')[0])),
          file + ' ' + link,
        );
    }
  }
});
