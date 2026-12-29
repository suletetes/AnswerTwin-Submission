// Pure print-document builders. No DOM access, so the no-key-leak rules can be
// tested directly. Student output never receives result-derived values.

export const printCSS = `@page{size:A4;margin:15mm}body{font:12pt/1.25 system-ui,sans-serif;color:#000;margin:0}h1{font:18pt Georgia,serif;margin:0 0 4px}h2{font:14pt Georgia,serif;margin:20px 0 6px}.meta{font-size:9pt;color:#333}.question{font-size:16pt;margin:10px 0 14px}img{width:100%;max-height:86mm;object-fit:contain;border:1px solid #000}table{width:100%;border-collapse:collapse;margin:10px 0}th,td{border:1px solid #000;padding:2px 4px;overflow-wrap:anywhere;text-align:left;vertical-align:top}caption{text-align:left;font-weight:700;padding:4px 0}.proof{border:2px solid #000;padding:6px;font-weight:700;letter-spacing:.08em}.answer{margin-top:18px;border-bottom:1px solid #000;height:26px}.foot{position:fixed;bottom:0;left:0;right:0;font-size:8pt;border-top:1px solid #000;padding-top:3px;display:flex;justify-content:space-between}.limits li{margin:2px 0}figure{margin:0;break-inside:avoid}table{break-inside:auto}.observations{table-layout:fixed}.observations th:first-child{width:54%}.observations th,.observations td{box-sizing:border-box}.observations thead th{font-size:11pt}.question{overflow-wrap:anywhere}`;

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  );

const shell = (title, body) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${printCSS}</style></head><body>${body}</body></html>`;

// Only observable evidence: every row's values, sorted, with no series mapping.
export function studentSheet({
  categories,
  values,
  series,
  question,
  image,
  proof = false,
  version = '0.1.0',
}) {
  return shell(
    proof ? 'Proof' : 'Student worksheet',
    `
${proof ? '<p class="proof">PROOF — NOT FOR DISTRIBUTION</p>' : ''}
<h1>Worksheet</h1>
<p class="question">${esc(question)}</p>
<figure><img alt="Printed chart simulation: ${values.length} rows, two series. See the table for chart data." src="${image}"><figcaption class="meta">Digital simulation, not a calibrated printer.</figcaption></figure>
<table class="observations"><caption>${series ? 'Values by series' : 'Values shown in the chart (unordered)'}</caption><thead><tr><th scope="col">Row</th>${series ? series.map((name, i) => `<th scope="col">${i ? 'B' : 'A'} · ${esc(name)}</th>`).join('') : '<th scope="col">Values</th>'}</tr></thead><tbody>${values.map((p, i) => `<tr><th scope="row">${i + 1} · ${esc(categories[i])}</th>${series ? p.map((v) => `<td>${v}</td>`).join('') : `<td>${[...p].sort((a, b) => a - b).join(', ')}</td>`}</tr>`).join('')}</tbody></table>
<p class="meta">Numbers below the dots identify table rows. ${series ? 'A and B identify the series.' : 'Marks are identical. Values are unassigned.'}</p>
<p>Your answer: <span class="answer"></span></p>
<div class="foot"><span>Student copy · no answer key</span><span>${proof ? 'Proof' : 'Final'} · v${esc(version)}</span></div>`,
  );
}

export function teacherReport({
  d,
  result,
  kind,
  question,
  profileName,
  date = new Date().toISOString(),
  version = '0.1.0',
}) {
  const swap = result.witness[kind];
  const witness =
    swap === null
      ? 'None: the selected question has one answer under every matching assignment.'
      : `Swap the series labels in row ${d.index + 1} (“${esc(d.categories[d.index])}”) only. Every mark stays where it is.`;
  return shell(
    'Teacher report',
    `
<h1>AnswerTwin teacher report</h1>
<p class="meta">Engine dots-1 · schema 1 · app v${esc(version)} · ${esc(date)} · ${esc(profileName)}</p>
<table>
<tr><th scope="row">Question</th><td>${esc(question)}</td></tr>
<tr><th scope="row">Question type</th><td>${kind ? 'Combined value' : 'Series value'}</td></tr>
<tr><th scope="row">Chart bounds</th><td>${d.values.length} rows × 2 series (${d.values.length * 2} observations), values 0–20</td></tr>
<tr><th scope="row">Search bounds</th><td>Exhaustive over 2^${d.values.length} = ${result.examined} per-row label assignments</td></tr>
<tr><th scope="row">Matching assignments</th><td>${result.matches}</td></tr>
<tr><th scope="row">Possible answers</th><td>${result.answers[kind].join(' or ')}</td></tr>
<tr><th scope="row">Combined value</th><td>${result.answers[1].join(' or ')} (unchanged by the swap)</td></tr>
<tr><th scope="row">Minimal swap witness</th><td>${witness}</td></tr>
<tr><th scope="row">Markers</th><td>${d.series.map((s, i) => `${esc(s)}: ${d.markers[i]}, ${d.colours[i]}`).join(' · ')}</td></tr>
<tr><th scope="row">Review status</th><td>Not independently reviewed. This report does not include cloud decisions.</td></tr>
</table>
<h2>Data as entered</h2>
<table><thead><tr><th scope="col">Category</th>${d.series.map((s) => `<th scope="col">${esc(s)}</th>`).join('')}</tr></thead><tbody>${d.values.map((row, i) => `<tr><th scope="row">${esc(d.categories[i])}</th>${row.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>
<h2>Model and limitations</h2>
<ul class="limits">
<li>Only the association between marks and series names may change. Values, scale, legend, category order and the question are fixed.</li>
<li>This is a digital rendering simulation, not a calibrated printer or a medical model. Paper, ink, fonts and browser exports are not modelled.</li>
<li>Human readability, physical print behaviour and classroom outcomes are unmeasured. Reviewer agreement is reported by the reviewer, not attested by a server.</li>
<li>This report contains answer keys. Give learners only the isolated student sheet.</li>
</ul>
<div class="foot"><span>Teacher report · contains answer keys · do not give to learners</span><span>dots-1 · v${esc(version)}</span></div>`,
  );
}
