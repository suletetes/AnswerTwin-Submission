// Local benchmark for the eight-row worst supported case. Run: npm run bench
// This measures this machine (Node), not a phone or browser.
import { analyze } from './public/engine.mjs';

const eight = {
  series: ['A', 'B'], categories: ['1', '2', '3', '4', '5', '6', '7', '8'],
  values: Array.from({ length: 8 }, () => [4, 9]), colours: ['#0072B2', '#D62800'],
  markers: ['square', 'square'], profile: 'G1', index: 3, seriesIndex: 0,
};

const runs = [];
for (let i = 0; i < 30; i++) {
  const t = performance.now();
  const r = analyze(eight);
  runs.push(performance.now() - t);
  if (r.matches !== 256) throw Error('unexpected result');
}
runs.sort((a, b) => a - b);
const at = (q) => runs[Math.min(runs.length - 1, Math.floor(q * runs.length))];
console.log(JSON.stringify({
  platform: `${process.platform} ${process.arch}`, node: process.version,
  runs: runs.length, rows: 8,
  minMs: +runs[0].toFixed(1), medianMs: +at(0.5).toFixed(1), p95Ms: +at(0.95).toFixed(1), maxMs: +runs.at(-1).toFixed(1),
}, null, 2));
