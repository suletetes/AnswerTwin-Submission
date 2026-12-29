import { readSnapshot, matchesEvidence } from './replay.mjs';
import {
  sample,
  parse,
  validate,
  render,
  repair,
  toCSV,
  plot,
  columnX,
  valueY,
} from './engine.mjs';
import { createLatestRunner } from './jobs.mjs';
import { makeRecord, saveDraft, loadDraft, clearDraft } from './storage.mjs';
import { studentSheet, teacherReport } from './print.mjs';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  );
const PROFILE = {
  RGB: 'Original colour (RGB)',
  G1: 'Grayscale (G1)',
  B1: 'Black & white threshold (B1)',
};
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();
const VERSION = '0.1.0';

let d = structuredClone(sample);
let parent = null;
let kind = 0;
let mask = 0;
let result = null;
let busy = false;
let pendingFocus = null;

const question = () => formatQuestion(d, kind);
const formatQuestion = (d, k) =>
  k
    ? `What is the combined value in ${d.categories[d.index]}?`
    : `What is the value for ${d.series[d.seriesIndex]} in ${d.categories[d.index]}?`;
const notice = (s) => {
  $('notice').textContent = s;
};

let approved = null;
const revision = () => JSON.stringify([d, kind]);
function invalidate() {
  approved = null;
  $('confirm').checked = false;
}
function selectQuestion(next) {
  mask = 0;
  if (kind !== next) invalidate();
  kind = next;
  display();
  setBusy();
}
function draw(c = $('chart'), data = d, assignment = mask, numbered = false) {
  const ctx = c.getContext('2d'),
    b = render(data, assignment),
    im = ctx.createImageData(plot.width, plot.height);
  for (let i = 0, j = 0; i < b.length; i += 3, j += 4) {
    im.data[j] = b[i];
    im.data[j + 1] = b[i + 1];
    im.data[j + 2] = b[i + 2];
    im.data[j + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  ctx.fillStyle = '#172b28';
  ctx.font = '20px system-ui';
  data.series.forEach((name, i) =>
    ctx.fillText(
      numbered || ctx.measureText(name).width > 360 ? (i ? 'B' : 'A') : name,
      130 + 416 * i,
      55,
    ),
  );
  for (let v = 0; v <= 20; v += 5) ctx.fillText(v, 55, valueY(v) + 7);
  ctx.textAlign = 'center';
  const useNumbers =
    numbered ||
    data.categories.some(
      (name) =>
        ctx.measureText(name).width >
        (plot.right - plot.left) / data.values.length - 6,
    );
  data.categories.forEach((name, i) =>
    ctx.fillText(
      useNumbers ? String(i + 1) : name,
      columnX(i, data.values.length),
      585,
    ),
  );
  ctx.textAlign = 'start';
  c.setAttribute('aria-label', 'Dot chart. See the corresponding data table.');
  return useNumbers;
}
function chartImage(data = d) {
  const c = document.createElement('canvas');
  c.width = plot.width;
  c.height = plot.height;
  draw(c, data, 0, true);
  return c.toDataURL();
}

const matchingLabel = (count) => count === 1 ? 'matching assignment' : 'matching assignments';

function display() {
  const numbered = draw();
  $('question').textContent = question();
  $('lookup').setAttribute('aria-pressed', String(kind === 0));
  $('sum').setAttribute('aria-pressed', String(kind === 1));
  $('original').setAttribute('aria-pressed', String(mask === 0));
  $('twin').setAttribute('aria-pressed', String(mask !== 0));
  for (const b of document.querySelectorAll('[data-profile]'))
    b.setAttribute('aria-pressed', String(b.dataset.profile === d.profile));
  for (const [id, items, value] of [
    ['row', d.categories, d.index],
    ['series', d.series, d.seriesIndex],
  ]) {
    $(id).replaceChildren(...items.map((s, i) => new Option(s, i)));
    $(id).value = value;
  }
  $('c0').value = d.colours[0];
  $('c1').value = d.colours[1];
  $('legend').textContent =
    result?.complete && result.answers[0].length > 1
      ? 'Marks are identical in this profile. The table lists each row’s values without assigning them to a series.'
      : d.series
          .map(
            (s, i) =>
              `${i ? 'B' : 'A'} · ${d.markers[i] === 'square' ? 'Square' : 'Circle'} = ${s}`,
          )
          .join(' · ') + '. Values are listed in the table.';
  if (!result?.complete) {
    $('legend').textContent = 'No current evidence.';
    $('table').replaceChildren();
    return;
  }
  if (numbered) $('legend').textContent += ' Row numbers follow table order.';

  const answers = result.answers[kind],
    ambiguous = result.answers[0].length > 1;
  $('status').textContent =
    answers.length > 1
      ? 'The copy cannot tell these answers apart.'
      : 'One answer in scope.';
  $('explanation').textContent =
    `${answers.join(' or ')} · ${result.matches} ${matchingLabel(result.matches)} · ${result.examined} assignments bounded. Human readability remains untested.`;
  $('count').textContent = result.matches;
  $('count').nextElementSibling.textContent = matchingLabel(result.matches);
  $('table').innerHTML =
    '<table><caption>' +
    (ambiguous
      ? 'Observable values, unassigned to a series'
      : 'Observable values by named series') +
    '</caption><thead><tr><th scope="col">Category</th>' +
    (ambiguous
      ? '<th scope="col" colspan="2">Values</th>'
      : d.series.map((s) => `<th scope="col">${esc(s)}</th>`).join('')) +
    '</tr></thead><tbody>' +
    d.values
      .map(
        (p, i) =>
          `<tr><th scope="row">${numbered ? i + 1 + ' · ' : ''}${esc(d.categories[i])}</th>` +
          (ambiguous ? [...p].sort((a, b) => a - b) : p)
            .map((v) => `<td>${v}</td>`)
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table>';
}

function setBusy() {
  const ready = !busy && !!result?.complete;
  $('status').setAttribute('aria-busy', String(busy));
  $('twin').disabled = !ready || result.witness[kind] === null;
  $('fix').disabled = busy || d.markers[1] === 'circle';
  $('undo').disabled = busy || !parent;
  $('proof').disabled = !ready;
  $('confirm').disabled = !ready || result.answers[kind].length !== 1;
  $('retry').hidden = busy || ready;
  $('report').disabled = !ready;
  $('teacherReport').disabled = !ready;
  $('print').disabled =
    !ready ||
    approved !== revision() ||
    !$('confirm').checked ||
    result.answers[kind].length !== 1;
}

const runner = createLatestRunner({
  timeoutMs: 5000,
  // Coalesce rapid edits before creating workers and fetching their modules.
  // Cancellation and the five-second deadline still start at the edit.
  start(input, settle, id) {
    let terminate;
    const pending = setTimeout(() => {
      terminate = startWorker(input, settle, id);
    }, 60);
    return () => {
      clearTimeout(pending);
      terminate?.();
    };
  },
  onResult(r) {
    busy = false;
    result = r;
    setBusy();
    display();
    restoreFocus();
  },
  onTimeout() {
    busy = false;
    result = null;
    setBusy();
    restoreFocus();
    $('status').textContent = 'Check stopped after 5 seconds.';
    $('explanation').textContent =
      'No conclusion yet. Retry, or use a smaller table.';
  },
  onError(message) {
    busy = false;
    result = null;
    setBusy();
    restoreFocus();
    $('status').textContent = 'Check failed.';
    $('explanation').textContent = message;
  },
});

function restoreFocus() {
  const id = pendingFocus;
  pendingFocus = null;
  if (!id) return;
  const el = $(id);
  if (el && !el.disabled && document.activeElement === document.body)
    el.focus({ preventScroll: true });
}

function recompute() {
  pendingFocus = document.activeElement?.id ?? null;
  invalidate();
  busy = true;
  result = null;
  mask = 0;
  display();
  setBusy();
  $('status').textContent = 'Checking…';
  $('explanation').textContent =
    'Comparing every possible swap of the two series in each row.';
  $('count').textContent = '…';
  $('count').nextElementSibling.textContent = matchingLabel(null);
  runner.run(structuredClone(d));
}

function change(next) {
  try {
    validate(next);
    d = next;
    mask = 0;
    parent = null;
    $('error').textContent = '';
    recompute();
  } catch (error) {
    display();
    $('error').textContent = error.message;
  }
}

for (const b of document.querySelectorAll('[data-profile]'))
  b.onclick = () => change({ ...d, profile: b.dataset.profile });
$('lookup').onclick = () => {
  selectQuestion(0);
};
$('sum').onclick = () => {
  selectQuestion(1);
};
$('original').onclick = () => {
  mask = 0;
  display();
};
$('twin').onclick = () => {
  mask = result?.witness[kind] ?? 0;
  display();
};
$('fix').onclick = () => {
  const p = structuredClone(d);
  change(repair(d));
  parent = p;
  setBusy();
};
$('undo').onclick = () => {
  const p = parent;
  parent = null;
  if (p) change(p);
};
$('row').onchange = (e) => change({ ...d, index: +e.target.value });
$('series').onchange = (e) => change({ ...d, seriesIndex: +e.target.value });
for (let i = 0; i < 2; i++)
  $('c' + i).onchange = (e) => {
    const colours = [...d.colours];
    colours[i] = e.target.value;
    change({ ...d, colours });
  };
$('import').onclick = () => {
  try {
    change(parse($('csv').value, d));
  } catch (error) {
    $('error').textContent = error.message;
    $('csv').focus();
  }
};
$('reset').onclick = () => {
  kind = 0;
  $('csv').value = 'Week,Farm A,Farm B\n1,2,7\n2,3,8\n3,4,9\n4,5,6';
  change(structuredClone(sample));
};

$('save').onclick = () => {
  if (!result?.complete)
    return notice('Wait for the check to finish before saving.');
  if (!storage)
    return notice('Storage unavailable; download evidence instead.');
  const outcome = saveDraft(storage, {
    ...makeRecord(structuredClone(d), result, kind),
    app: VERSION,
  });
  notice(
    outcome.ok
      ? 'Saved locally with this result.'
      : 'Storage unavailable; download evidence instead.',
  );
};
$('load').onclick = () => {
  if (!storage) return notice('Storage unavailable in this browser.');
  const outcome = loadDraft(storage);
  if (outcome.status === 'ok') {
    kind = outcome.record.question;
    change(outcome.record.input);
    $('csv').value = toCSV(d);
    notice('Local draft restored.');
  } else notice(outcome.error ?? 'No local draft saved.');
};
$('clear').onclick = () => {
  const outcome = storage ? clearDraft(storage) : { ok: false };
  notice(outcome.ok ? 'Local draft cleared.' : 'Storage unavailable.');
};
$('report').onclick = () => {
  if (!result?.complete) return;
  const record = {
    ...makeRecord(structuredClone(d), result, kind),
    app: VERSION,
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `answertwin-evidence-${record.savedAt.slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notice('Evidence exported.');
};
$('confirm').onchange = () => {
  approved = $('confirm').checked ? revision() : null;
  setBusy();
};
$('retry').onclick = recompute;

function openPrint(html) {
  const win = window.open('', '_blank');
  if (!win) return notice('Allow popups to print.');
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  win.onafterprint = () =>
    notice('Print window closed. Check the paper before sharing it.');
  Promise.all([...win.document.images].map((img) => img.decode()))
    .then(() => win.print())
    .catch(() => notice('Chart failed to load. Retry printing.'));
}

$('proof').onclick = () =>
  openPrint(
    studentSheet({
      series: result.answers[0].length === 1 ? d.series : null,
      categories: d.categories,
      values: d.values,
      question: question(),
      image: chartImage(),
      proof: true,
      version: VERSION,
    }),
  );
$('print').onclick = () => {
  if (
    approved !== revision() ||
    !$('confirm').checked ||
    result?.answers?.[kind]?.length !== 1
  )
    return;
  openPrint(
    studentSheet({
      series: result.answers[0].length === 1 ? d.series : null,
      categories: d.categories,
      values: d.values,
      question: question(),
      image: chartImage(),
      proof: false,
      version: VERSION,
    }),
  );
};
$('teacherReport').onclick = () => {
  if (result?.complete)
    openPrint(
      teacherReport({
        d,
        result,
        kind,
        question: question(),
        profileName: PROFILE[d.profile],
        version: VERSION,
      }),
    );
};

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
const offlineState = () => {
  if (!navigator.onLine)
    notice('Working offline. Cloud review is unavailable.');
};
addEventListener('online', () => {
  notice('Back online.');
  if (!cloud) loadCloud();
});
addEventListener('offline', offlineState);
offlineState();

$('csv').value = 'Week,Farm A,Farm B\n1,2,7\n2,3,8\n3,4,9\n4,5,6';
display();
recompute();

function startWorker(input, settle, id) {
  if (typeof Worker === 'function') {
    try {
      const worker = new Worker(new URL('./worker.mjs', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = ({ data }) => {
        worker.terminate();
        if (!data || data.id !== id) return;
        settle(data.ok ? { value: data.result } : { error: data.error });
      };
      worker.onerror = () => {
        worker.terminate();
        settle({ error: 'Check failed in the worker.' });
      };
      worker.postMessage({ id, input });
      return () => worker.terminate();
    } catch {
      /* No synchronous fallback can enforce a deadline. */
    }
  }
  settle({ error: 'Web Workers unavailable. Enable workers and retry.' });
  return null;
}

let cloud,
  account = null,
  project = null,
  epoch = 0,
  request = 0,
  saving = false,
  replayJob = null;
const message = (text) => ($('cloud-status').textContent = text);
const errorText = (e) => e?.message || 'Cloud unavailable.';
function clearLists() {
  request++;
  replayJob?.cancel();
  $('cloud-items').replaceChildren();
  $('cloud-grants').replaceChildren();
}
function clearSession() {
  epoch++;
  account = null;
  project = null;
  saving = false;
  $('cloud-grants').inert = false;
  clearLists();
  for (const id of [
    'cloud-password',
    'cloud-code',
    'cloud-email',
    'cloud-reviewer',
    'cloud-project',
  ])
    $(id).value = '';
  $('cloud-username').textContent = '';
  for (const id of [
    'cloud-signed-in',
    'cloud-signed-out',
    'cloud-code',
    'cloud-code-label',
    'cloud-confirm',
    'projects',
  ])
    $(id).hidden = true;
  $('cloud-create').disabled = $('cloud-save').disabled = false;
  message('Checking account…');
  return epoch;
}
async function authenticate(operation) {
  const token = clearSession();
  try {
    await operation();
    if (token !== epoch) return;
    const user = await cloud.currentUser();
    if (token !== epoch) return;
    account = user;
    $('cloud-signed-out').hidden = !!user;
    $('cloud-signed-in').hidden = !user;
    if (!user) {
      message('Sign in to save a frozen revision.');
      return;
    }
    $('cloud-username').textContent = user.userId;
    message('Signed in.');
    await refresh();
  } catch (e) {
    if (token === epoch) {
      $('cloud-signed-out').hidden = false;
      message(errorText(e));
    }
  }
}
function replay(input) {
  return new Promise((resolve, reject) => {
    const runner = createLatestRunner({
      start: startWorker,
      onResult: resolve,
      onTimeout: () => reject(Error('Replay timed out.')),
      onError: (m) => reject(Error(m)),
    });
    replayJob = {
      cancel() {
        runner.cancel();
        reject(Error('Cancelled'));
      },
    };
    runner.run(input);
  });
}
async function reviewRow(g, active) {
  const mine = g.teacherId === account.userId;
  const row = document.createElement('article');
  const reviewer = esc(g.reviewerId);
  row.innerHTML = `<h4>Revision ${esc(g.revisionId)}</h4><p>Reviewer ${reviewer} · ${esc(g.decision ?? 'Pending')} ${esc(g.note ?? '')}</p>`;
  if (mine)
    button(row, 'Revoke', () =>
      mutate(() => cloud.revokeGrant(g.id), 'Grant revoked.'),
    );
  $('cloud-grants').append(row);
  const detail = document.createElement('div');
  row.append(detail);
  try {
    const record = readSnapshot(g.snapshot);
    const { input, question: k, expected } = record;
    detail.innerHTML = `<p>${esc(formatQuestion(input, k))} · ${esc(PROFILE[input.profile])}</p><img alt="Chart with numbered rows and series A and B" width="320" style="max-width:100%" src="${chartImage(input)}"><pre>${esc(toCSV(input))}</pre><p>${esc(input.series.map((s, i) => (i ? 'B' : 'A') + ' ' + s + ' ' + input.markers[i] + ' ' + input.colours[i]).join(' · '))}</p>`;
    const actual = await replay(input);
    if (!active()) return;
    const ok = matchesEvidence(expected, actual);
    const outcome = document.createElement('p');
    outcome.textContent =
      (ok ? 'Reproduced' : 'Mismatch') +
      ' · ' +
      actual.answers[k].join(' or ') +
      ' · ' +
      actual.matches +
      ' ' + matchingLabel(actual.matches);
    detail.append(outcome);
    if (!mine && !g.decision && account.userId === g.reviewerId) {
      const note = document.createElement('input');
      note.maxLength = 1000;
      note.setAttribute('aria-label', 'Review note');
      detail.append(note);
      for (const decision of ['agree', 'disagree']) {
        const control = button(
          detail,
          decision === 'agree' ? 'Agree' : 'Disagree',
          () => {
            if (!active() || (!ok && decision === 'agree')) return;
            mutate(
              () => cloud.decideGrant(g.id, decision, note.value),
              'Decision recorded.',
            );
          },
        );
        control.disabled = !ok && decision === 'agree';
      }
    }
  } catch (e) {
    if (active()) detail.textContent = 'Cannot verify review. ' + errorText(e);
  }
}
function button(container, label, action) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = action;
  container.append(b);
  return b;
}
async function refresh() {
  if (!account) return;
  clearLists();
  const id = request,
    active = () => id === request;
  $('projects').hidden = !project;
  const list = $('cloud-items');
  try {
    const items = project
      ? await cloud.listRevisions(project.id, active)
      : await cloud.listProjects(active);
    if (!active()) return;
    list.textContent = project
      ? 'Revisions in ' + project.name
      : 'Your projects';
    for (const item of items) {
      const row = document.createElement('p');
      list.append(row);
      if (!project)
        button(row, item.name, () => {
          project = item;
          refresh();
        });
      else {
        row.textContent = item.createdAt + ' · ' + item.id + ' ';
        button(row, 'Grant review', () => {
          const reviewer = $('cloud-reviewer').value.trim();
          if (!reviewer || reviewer === account.userId)
            return message('Enter another reviewer ID.');
          mutate(() => cloud.grantReview(item.id, reviewer), 'Review granted.');
        });
      }
    }
  } catch (e) {
    if (active()) message(errorText(e));
  }
  if (!active()) return;
  try {
    const grants = await cloud.listGrants(active);
    if (!active()) return;
    if (!grants.length) $('cloud-grants').textContent = 'No review grants.';
    for (const g of grants) {
      if (!active()) break;
      await reviewRow(g, active);
    }
  } catch (e) {
    if (active()) message(errorText(e));
  }
}
async function mutate(operation, success) {
  if (!account || saving) return;
  const token = epoch;
  saving = true;
  message('Saving changes…');
  $('cloud-grants').inert = true;
  $('cloud-save').disabled = $('cloud-create').disabled = true;
  try {
    await operation();
    if (token === epoch) message(success);
  } catch (e) {
    if (token === epoch) message(errorText(e));
  } finally {
    if (token === epoch) {
      saving = false;
      $('cloud-grants').inert = false;
      $('cloud-save').disabled = $('cloud-create').disabled = false;
      await refresh();
    }
  }
}
function saveCloud(createOnly) {
  if (!createOnly && !result?.complete)
    return message('Wait for the check to finish.');
  const record = createOnly
    ? null
    : {
        ...makeRecord(structuredClone(d), structuredClone(result), kind),
        app: VERSION,
      };
  const name = $('cloud-project').value.trim() || 'Untitled',
    token = epoch,
    selected = project;
  mutate(
    async () => {
      const target =
        createOnly || !selected ? await cloud.createProject(name) : selected;
      if (token !== epoch) return;
      if (project === selected) project = target;
      if (record) await cloud.saveRevision(target.id, record);
    },
    createOnly ? 'Project created.' : 'Frozen revision saved.',
  );
}
$('cloud-create').onclick = () => saveCloud(true);
$('cloud-save').onclick = () => saveCloud(false);
$('cloud-list').onclick = () => {
  if (saving) return;
  message('Signed in.');
  return refresh();
};
$('projects').onclick = () => {
  project = null;
  refresh();
};
$('cloud-signout').onclick = () => authenticate(() => cloud.signOut());
const credentials = () => ({
  username: $('cloud-email').value.trim(),
  password: $('cloud-password').value,
});
$('cloud-signin').onclick = () => {
  const data = credentials();
  authenticate(() => cloud.signIn(data));
};
$('cloud-signup').onclick = async () => {
  const token = epoch;
  try {
    await cloud.signUp(credentials());
    if (token !== epoch) return;
    for (const id of ['cloud-code', 'cloud-code-label', 'cloud-confirm'])
      $(id).hidden = false;
    message('Enter the emailed confirmation code.');
  } catch (e) {
    if (token === epoch) message(errorText(e));
  }
};
$('cloud-confirm').onclick = async () => {
  const token = epoch;
  try {
    await cloud.confirmSignUp({
      username: credentials().username,
      confirmationCode: $('cloud-code').value,
    });
    if (token === epoch) message('Confirmed. Sign in now.');
  } catch (e) {
    if (token === epoch) message(errorText(e));
  }
};
let loadingCloud = false;
async function loadCloud() {
  if (loadingCloud || cloud) return;
  loadingCloud = true;
  try {
    const response = await fetch('./amplify_outputs.json', {
      cache: 'no-store',
    });
    if (!response.ok) throw Error();
    const outputs = await response.json();
    const client = await import('./cloud.js');
    if (!(await client.setup(outputs))) throw Error();
    cloud = client;
    await authenticate(async () => {});
  } catch {
    message('Cloud review unavailable. Local tools remain available.');
  } finally {
    loadingCloud = false;
  }
}
loadCloud();
