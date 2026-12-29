// Seeded oracle suite for the AnswerTwin engine.
//
// Every generated table is valid and fully determined by (size, seed, case).
// For each case the complete renderer is brute-forced over all 2^n masks and
// the result is compared with the optimised analyze() output: matching count,
// examined count, answer sets and witness selection.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sample, analyze, repair, render, equal, parse, validate} from '../public/engine.mjs';

// mulberry32: tiny seeded PRNG. Same seed => same tables => same failure.
function mulberry32(seed){
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rnd, items) => items[Math.floor(rnd() * items.length)];
const int = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const popcount = mask => {
  let count = 0;
  for (; mask; mask >>>= 1) count += mask & 1;
  return count;
};

// Fixed palette. Every entry has G1 < 160, so it stays visible on white in
// all three profiles (B1 turns anything with G1 >= 160 into white).
const PALETTE = ['#0072B2', '#D62800', '#004488', '#993300', '#003366', '#B05A00', '#117733', '#882255'];
const MARKER_SETS = [['square', 'square'], ['circle', 'circle'], ['square', 'circle']];
const SERIES_LABELS = [['Alpha', 'Beta'], ['Farm A', 'Farm B'], ['North', 'South'], ['East', 'West'], ['Series A', 'Series B']];

function generateCase(rnd, n){
  const series = pick(rnd, SERIES_LABELS);
  const categories = Array.from({length: n}, (_, i) => `Cat ${i + 1}`);
  const values = Array.from({length: n}, () => {
    const first = int(rnd, 0, 20);
    let second = int(rnd, 0, 19);
    if (second >= first) second += 1;
    return [first, second];
  });
  return {
    series,
    categories,
    values,
    profile: pick(rnd, ['RGB', 'G1', 'B1']),
    colours: [pick(rnd, PALETTE), pick(rnd, PALETTE)],
    markers: pick(rnd, MARKER_SETS),
    index: int(rnd, 0, n - 1),
    seriesIndex: int(rnd, 0, 1),
  };
}

// Slow but independent reference: full render for every mask.
function bruteForce(d){
  const n = d.values.length;
  const base = render(d);
  const matching = [];
  for (let mask = 0; mask < 2 ** n; mask++) if (equal(base, render(d, mask))) matching.push(mask);
  const lookupAnswer = mask => d.values[d.index][d.seriesIndex ^ ((mask >> d.index) & 1)];
  const rowTotal = d.values[d.index][0] + d.values[d.index][1];
  const lookups = [...new Set(matching.map(lookupAnswer))].sort((x, y) => x - y);
  const totals = [...new Set(matching.map(() => rowTotal))].sort((x, y) => x - y);
  let witness = null;
  for (const mask of matching){
    if (lookupAnswer(mask) === lookupAnswer(0)) continue;
    if (witness === null || popcount(mask) < popcount(witness) || (popcount(mask) === popcount(witness) && mask < witness)) witness = mask;
  }
  return {matching, lookups, totals, witness};
}

function checkCase(d, label){
  assert.doesNotThrow(() => validate(d), `${label}: generated table must be valid`);
  const oracle = bruteForce(d);
  const result = analyze(d);
  assert.equal(result.complete, true, `${label}: complete`);
  assert.equal(result.examined, 2 ** d.values.length, `${label}: examined`);
  assert.equal(result.matches, oracle.matching.length, `${label}: matches vs brute force`);
  assert.deepEqual(result.answers, [oracle.lookups, oracle.totals], `${label}: answers`);
  const witness = result.witness[0];
  if (witness !== null) assert.ok(oracle.matching.includes(witness), `${label}: witness ${witness} must be a matching mask`);
  assert.equal(witness, oracle.witness, `${label}: witness must be minimal popcount, then smallest mask`);
}

// Named seeds. Fewer cases for larger n: each n=8 case is 256 full renders.
const SUITES = [
  {name: 'n=2', n: 2, seed: 0x5EED_0202, cases: 6},
  {name: 'n=3', n: 3, seed: 0x5EED_0303, cases: 6},
  {name: 'n=4', n: 4, seed: 0x5EED_0404, cases: 5},
  {name: 'n=5', n: 5, seed: 0x5EED_0505, cases: 4},
  {name: 'n=6', n: 6, seed: 0x5EED_0606, cases: 2},
  {name: 'n=7', n: 7, seed: 0x5EED_0707, cases: 1},
  {name: 'n=8', n: 8, seed: 0x5EED_0808, cases: 1},
];

for (const suite of SUITES){
  test(`seeded oracle ${suite.name} seed=0x${suite.seed.toString(16)} cases=${suite.cases}`, () => {
    const rnd = mulberry32(suite.seed);
    for (let k = 0; k < suite.cases; k++) checkCase(generateCase(rnd, suite.n), `${suite.name} seed=0x${suite.seed.toString(16)} case=${k}`);
  });
}

test('numeric sorting uses value order, not string order (2 before 10)', () => {
  // G1 + demo palette (both 87) + equal markers => all 16 masks match.
  const d = {...sample, values: [[10, 2], [3, 8], [4, 9], [5, 6]], index: 0, seriesIndex: 0};
  const result = analyze(d);
  assert.equal(result.matches, 16);
  assert.deepEqual(result.answers[0], [2, 10]);
  const oracle = bruteForce(d);
  assert.deepEqual(result.answers, [oracle.lookups, oracle.totals]);
});

test('repair keeps data and leaves exactly one matching assignment with the original answer', () => {
  const d = {...sample, markers: ['circle', 'circle'], profile: 'B1', colours: ['#004488', '#993300']};
  const fixed = repair(d);
  assert.deepEqual(fixed.values, d.values);
  assert.deepEqual(fixed.series, d.series);
  assert.deepEqual(fixed.categories, d.categories);
  assert.deepEqual(fixed.markers, ['square', 'circle']);
  const oracle = bruteForce(fixed);
  assert.equal(oracle.matching.length, 1);
  const result = analyze(fixed);
  assert.equal(result.matches, 1);
  assert.deepEqual(result.answers[0], [d.values[d.index][d.seriesIndex]]);
});

test('parse rejects malformed tables', () => {
  const nineRows = 'x,a,b\n' + Array.from({length: 9}, (_, i) => `${i + 1},${i},${i + 1}`).join('\n');
  const bad = [
    ['duplicate pair in a row', 'x,a,b\n1,2,3\n2,4,4'],
    ['value above range', 'x,a,b\n1,2,3\n2,21,4'],
    ['negative value', 'x,a,b\n1,2,3\n2,-1,4'],
    ['nine rows', nineRows],
    ['duplicate category label', 'x,a,b\n1,2,3\n1,4,5'],
    ['duplicate series label', 'x,a,a\n1,2,3\n2,4,5'],
  ];
  for (const [label, text] of bad) assert.throws(() => parse(text), Error, label);
  assert.equal(parse('x\ta\tb\n1\t2\t3\n2\t4\t5').values.length, 2);
});

test('validate rejects a marker that disappears on white under B1', () => {
  assert.throws(() => validate({...sample, profile: 'B1', colours: ['#DDCC77', '#004488']}), /disappears/);
  assert.throws(() => validate({...sample, profile: 'B1', colours: ['#004488', '#ffffff']}), /disappears/);
  assert.doesNotThrow(() => validate({...sample, profile: 'B1', colours: ['#004488', '#993300']}));
});
