import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sample, analyze } from '../public/engine.mjs';
import { studentSheet, teacherReport, printCSS } from '../public/print.mjs';

const image = 'data:image/png;base64,AAAA';
const question = 'What is the value for Farm A in 3?';
const student = (extra = {}) =>
  studentSheet({
    categories: sample.categories,
    values: sample.values,
    question,
    image,
    version: '0.1.0',
    ...extra,
  });
const report = (extra = {}) =>
  teacherReport({
    d: sample,
    result: analyze(sample),
    kind: 0,
    question,
    profileName: 'Grayscale (G1)',
    date: '2026-12-20T00:00:00.000Z',
    version: '0.1.0',
    ...extra,
  });

test('student sheet carries no answer, witness or count', () => {
  const html = student();
  assert.doesNotMatch(html, /4 or 9/);
  assert.doesNotMatch(html, /matching assignment/i);
  assert.doesNotMatch(html, /witness|possible answer|"answers"/i);
  assert.equal(
    (html.match(/Farm A/g) ?? []).length,
    1,
    'series name appears only in the question',
  );
  assert.match(html, /Values shown in the chart \(unordered\)/);
  assert.match(html, /scope="row"/);
  assert.match(html, /no answer key/);
});

test('accessible mapping follows visible series only', () => {
  const named = student({ series: sample.series });
  assert.match(named, /A · Farm A/);
  assert.match(named, /B · Farm B/);
  assert.doesNotMatch(student(), /B · Farm B/);
});
test('total report has the correct key and no lookup witness', () => {
  for (const d of [sample, { ...sample, markers: ['square', 'circle'] }]) {
    const html = report({
      d,
      result: analyze(d),
      kind: 1,
      question: 'Combined?',
    });
    assert.match(html, /Possible answers<\/th><td>13</);
    assert.doesNotMatch(html, /4 or 9|Swap the series/);
  }
});

test('proof is watermarked in real text and final is not', () => {
  assert.match(student({ proof: true }), /PROOF — NOT FOR DISTRIBUTION/);
  assert.doesNotMatch(student({ proof: false }), /PROOF/);
});

test('teacher report includes answers, bounds, witness, version and limits', () => {
  const html = report();
  assert.match(html, /4 or 9/);
  assert.match(html, /13/);
  assert.match(html, /16/);
  assert.match(html, /Swap the series labels in row 3/);
  assert.match(html, /dots-1 · v0\.1\.0/);
  assert.match(html, /do not give to learners/);
  assert.match(html, /not a calibrated printer/);
  assert.match(html, /Not independently reviewed/);
  assert.match(html, /<th scope="row">Question<\/th>/);
});

test('teacher report says when no swap changes the answer', () => {
  const html = report({
    d: { ...sample, profile: 'RGB' },
    result: analyze({ ...sample, profile: 'RGB' }),
  });
  assert.match(html, /None: the selected question has one answer/);
});

test('print CSS keeps A4 geometry and type sizes', () => {
  assert.match(printCSS, /@page\{size:A4;margin:15mm\}/);
  assert.match(printCSS, /body\{font:12pt/);
  assert.match(printCSS, /\.question\{font-size:16pt/);
  assert.match(printCSS, /break-inside:avoid/);
});

test('question text is escaped', () => {
  assert.match(
    student({ question: '<script>alert(1)</script>' }),
    /&lt;script&gt;/,
  );
  assert.doesNotMatch(
    student({ question: '<script>alert(1)</script>' }),
    /<script>alert/,
  );
});
