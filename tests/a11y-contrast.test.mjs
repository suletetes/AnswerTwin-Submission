import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Pairwise WCAG contrast checks on the declared design tokens.
// This is evidence for the text pairs below, not an accessibility certificate.
import { sample } from '../public/engine.mjs';
const css = readFileSync(
  new URL('../public/style.css', import.meta.url),
  'utf8',
);
const html = readFileSync(
  new URL('../public/index.html', import.meta.url),
  'utf8',
);
const TOKENS = Object.fromEntries(
  [...css.matchAll(/--([a-z]+):\s*(#[a-f0-9]{6})/gi)].map(([, name, value]) => [
    name,
    value,
  ]),
);
[TOKENS.chartA, TOKENS.chartB] = sample.colours;
function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const cases = [
  ['ink on sheet', 'ink', 'sheet', 4.5],
  ['ink on desk', 'ink', 'desk', 4.5],
  ['muted on sheet', 'muted', 'sheet', 4.5],
  ['muted on desk', 'muted', 'desk', 4.5],
  ['white on action', null, 'action', 4.5],
  ['warning on wash', 'warning', 'wash', 4.5],
  ['error on sheet', 'error', 'sheet', 4.5],
  ['edge on sheet', 'edge', 'sheet', 3],
  ['edge on desk', 'edge', 'desk', 3],
  ['focus on desk', 'focus', 'desk', 3],
  ['focus on sheet', 'focus', 'sheet', 3],
  ['chart A on sheet', 'chartA', 'sheet', 3],
  ['chart B on sheet', 'chartB', 'sheet', 3],
];

for (const [name, fg, bg, minimum] of cases) {
  test(`contrast: ${name} >= ${minimum}`, () => {
    const value = ratio(fg ? TOKENS[fg] : '#FFFFFF', TOKENS[bg]);
    assert.ok(value >= minimum, `${name} is ${value.toFixed(2)}`);
  });
}

test('stylesheet uses the audited focus token and respects zoom', () => {
  const css = readFileSync(
    new URL('../public/style.css', import.meta.url),
    'utf8',
  );
  assert.match(css, /--focus:#174EB6/);
  assert.match(css, /:focus-visible\{outline:3px solid var\(--focus\)/);
  assert.doesNotMatch(html, /user-scalable=no|maximum-scale=1/);
  assert.match(css, /@media\(max-width:400px\)/);
  assert.match(css, /@media\(forced-colors:active\)/);
});
