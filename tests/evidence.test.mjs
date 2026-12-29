import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze, repair, render } from '../public/engine.mjs';

function record(name) {
  return JSON.parse(readFileSync(new URL('../demo/premium/v1/evidence/' + name + '.json', import.meta.url), 'utf8'));
}

test('published demonstration agrees with every possible assignment', () => {
  const before = record('before');
  const after = record('after');
  assert.deepEqual(repair(before.input), after.input);
  for (const evidence of [before, after]) {
    const { input, expected } = evidence;
    assert.deepEqual(analyze(input), expected);
    const original = Buffer.from(render(input));
    const matching = [];
    const answers = new Set();
    for (let mask = 0; mask < 16; mask++) {
      if (!original.equals(Buffer.from(render(input, mask)))) continue;
      matching.push(mask);
      answers.add(input.values[2][(mask >> 2) & 1]);
    }
    assert.equal(matching.length, evidence === before ? 16 : 1);
    assert.deepEqual([...answers], evidence === before ? [4, 9] : [4]);
    assert.deepEqual(expected.answers, [[...answers], [13]]);
    assert.deepEqual(expected.witness, [evidence === before ? 4 : null, null]);
  }
});
