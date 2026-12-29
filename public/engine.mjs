export const sample = {
  header: 'Week',
  series: ['Farm A', 'Farm B'],
  categories: ['1', '2', '3', '4'],
  values: [
    [2, 7],
    [3, 8],
    [4, 9],
    [5, 6],
  ],
  colours: ['#0072B2', '#D62800'],
  markers: ['square', 'square'],
  profile: 'G1',
  index: 2,
  seriesIndex: 0,
};
const label = (s) =>
  typeof s === 'string' &&
  /^[\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+)*$/u.test(s) &&
  [...s].length <= 20;
export function validate(d) {
  if (
    !d ||
    (d.header !== undefined && !label(d.header)) ||
    !Array.isArray(d.series) ||
    d.series.length !== 2 ||
    !Array.isArray(d.categories) ||
    !Array.isArray(d.values) ||
    d.categories.length !== d.values.length ||
    d.values.length < 2 ||
    d.values.length > 8
  )
    throw Error('Use two series and 2–8 rows.');
  for (const a of [d.series, d.categories])
    if (
      !a.every(label) ||
      new Set(a.map((x) => x.toLowerCase())).size !== a.length
    )
      throw Error(
        'Labels must be distinct, 1–20 characters, letters, numbers, spaces or hyphens.',
      );
  d.values.forEach((p, i) => {
    if (
      !Array.isArray(p) ||
      p.length !== 2 ||
      !p.every((x) => Number.isInteger(x) && x >= 0 && x <= 20) ||
      p[0] === p[1]
    )
      throw Error(`Row ${i + 1}: use two distinct integers from 0 to 20.`);
  });
  if (
    !['RGB', 'G1', 'B1'].includes(d.profile) ||
    !Array.isArray(d.colours) ||
    d.colours.length !== 2 ||
    !d.colours.every((x) => /^#[0-9a-f]{6}$/i.test(x)) ||
    !Array.isArray(d.markers) ||
    d.markers.length !== 2 ||
    !d.markers.every((x) => ['square', 'circle'].includes(x)) ||
    !Number.isInteger(d.index) ||
    d.index < 0 ||
    d.index >= d.values.length ||
    ![0, 1].includes(d.seriesIndex)
  )
    throw Error('Invalid chart settings.');
  if (d.colours.some((c) => colour(c, d.profile).every((v) => v === 255)))
    throw Error('Unsupported: a marker disappears on white.');
  return d;
}
export function parse(text, base = sample) {
  if (new TextEncoder().encode(text).length > 16384)
    throw Error('Input exceeds 16 KiB.');
  const lines = text.trim().split(/\r?\n/),
    sep = lines[0].includes('\t') ? '\t' : ',';
  const rows = lines.map((l) =>
    l.split(sep).map((s) => s.trim().normalize('NFC')),
  );
  if (rows.some((r) => r.length !== 3))
    throw Error('Each row needs exactly three columns.');
  return validate({
    ...base,
    header: rows[0][0],
    series: rows[0].slice(1),
    categories: rows.slice(1).map((r) => r[0]),
    values: rows
      .slice(1)
      .map((r) => r.slice(1).map((s) => (/^\d+$/.test(s) ? Number(s) : NaN))),
    index: 0,
    seriesIndex: 0,
  });
}
export function colour(hex, profile) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  if (profile === 'RGB') return rgb;
  let g = Math.floor((299 * rgb[0] + 587 * rgb[1] + 114 * rgb[2] + 500) / 1000);
  if (profile === 'B1') g = g < 160 ? 0 : 255;
  return [g, g, g];
}
export const plot = {
  width: 960,
  height: 640,
  left: 96,
  right: 928,
  baseline: 552,
  step: 22,
};
export const columnX = (i, n) =>
  plot.left + Math.floor(((2 * i + 1) * (plot.right - plot.left)) / (2 * n));
export const valueY = (v) => plot.baseline - plot.step * v;
export function toCSV(d) {
  return [
    [d.header ?? 'Category', ...d.series],
    ...d.categories.map((c, i) => [c, ...d.values[i]]),
  ]
    .map((row) => row.join(','))
    .join('\n');
}
export function render(d, mask = 0) {
  const w = plot.width,
    h = plot.height,
    b = new Uint8Array(w * h * 3).fill(255);
  const pixel = (x, y, c) => b.set(c, (y * w + x) * 3);
  for (let v = 0; v <= 20; v += 5)
    for (let x = plot.left; x < plot.right; x++)
      pixel(x, valueY(v), [220, 220, 220]);
  const mark = (x, y, s) => {
    const c = colour(d.colours[s], d.profile);
    for (let dy = -8; dy <= 8; dy++)
      for (let dx = -8; dx <= 8; dx++)
        if (d.markers[s] === 'square' || dx * dx + dy * dy <= 64)
          pixel(x + dx, y + dy, c);
  };
  mark(112, 48, 0);
  mark(528, 48, 1);
  d.values.forEach((p, i) => {
    const x = columnX(i, d.values.length);
    for (let s = 0; s < 2; s++) mark(x, valueY(p[s ^ ((mask >> i) & 1)]), s);
  });
  return b;
}
export function equal(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
const popcount = (m) => {
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
};
export function search(
  d,
  { shouldStop = () => false, onProgress = () => {} } = {},
) {
  validate(d);
  const n = d.values.length,
    total = 2 ** n,
    base = render(d);
  let columnMatches = 0;
  for (let i = 0; i < n; i++) {
    if (shouldStop())
      return {
        complete: false,
        reason: 'cancelled',
        examined: i,
        total,
        matches: null,
        columnMatches: null,
      };
    if (equal(base, render(d, 1 << i))) columnMatches |= 1 << i;
    onProgress({ examined: i + 1, total });
  }
  return {
    complete: true,
    reason: null,
    examined: total,
    total,
    rendered: n,
    matches: 2 ** popcount(columnMatches),
    columnMatches,
  };
}
export function analyze(d) {
  const s = search(d),
    p = d.values[d.index],
    indexBit = 1 << d.index,
    canSwap = (s.columnMatches & indexBit) !== 0;
  if (canSwap && !equal(render(d), render(d, indexBit)))
    throw Error('Renderer verification failed.');
  return {
    complete: true,
    examined: s.examined,
    matches: s.matches,
    answers: [
      canSwap ? [p[0], p[1]].sort((a, b) => a - b) : [p[d.seriesIndex]],
      [p[0] + p[1]],
    ],
    witness: [canSwap ? indexBit : null, null],
  };
}
export function repair(d) {
  return { ...d, markers: ['square', 'circle'] };
}
