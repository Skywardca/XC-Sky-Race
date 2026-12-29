// XC Sky Race Workshop: create gliders for the game
import { getPolarSink } from './levels.js';
import {
  BUILT_IN_GLIDERS,
  FPM_PER_MPH,
  GLIDER_LIMITS,
  KMH_PER_MPH,
  MS_PER_MPH,
  checkGlider,
  loadGliders,
  makeWingSpecs,
  readFileText,
  removeGlider,
  sameName,
  saveGlider,
  toFileName,
  toFileText,
} from './gliders.js';

const UNITS_KEY = 'hangglider_units';
const $ = (id) => document.getElementById(id);
const fields = { stallMph: $('f-stall'), trimMph: $('f-trim'), bestGlideMph: $('f-best'), bestGlideRatio: $('f-ratio'), topMph: $('f-top'), topSinkFpm: $('f-sink') };

let units = localStorage.getItem(UNITS_KEY) === 'kmh' ? 'kmh' : 'mph';
let draft = null; // The glider being edited. Always in MPH and ft/min
let confirmReplace = '';
let confirmRemove = '';

// --- Units
const speedFactor = () => (units === 'kmh' ? KMH_PER_MPH : 1);
const sinkFactor = () => (units === 'kmh' ? MS_PER_MPH / FPM_PER_MPH : 1);
const speedUnit = () => (units === 'kmh' ? 'km/h' : 'mph');
const sinkUnit = () => (units === 'kmh' ? 'm/s' : 'ft/min');
const factorFor = (key) => (key === 'topSinkFpm' ? sinkFactor() : key === 'bestGlideRatio' ? 1 : speedFactor());
const trimNumber = (value, digits) => String(Number(value.toFixed(digits)));
const text = {
  speed: (mph) => `${trimNumber(mph * speedFactor(), 1)} ${speedUnit()}`,
  sink: (fpm) => `${(fpm * sinkFactor()).toFixed(units === 'kmh' ? 2 : 0)} ${sinkUnit()}`,
};

// --- The form
function showDraft() {
  $('f-name').value = draft.name;
  for (const radio of document.getElementsByName('wing')) radio.checked = radio.value === draft.wing;
  for (const key in fields) {
    const digits = key === 'topSinkFpm' ? (units === 'kmh' ? 2 : 0) : 1;
    fields[key].value = Number.isFinite(draft[key]) ? trimNumber(draft[key] * factorFor(key), digits) : '';
  }
  for (const el of document.querySelectorAll('[data-unit]')) {
    el.textContent = `(${el.dataset.unit === 'speed' ? speedUnit() : sinkUnit()})`;
  }
  $('btn-units').textContent = units === 'kmh' ? 'KM/H' : 'MPH';
}

function startWith(glider, note) {
  draft = { ...glider };
  showDraft();
  refresh(note);
}

function startFromBuiltIn(wing) {
  startWith({ ...BUILT_IN_GLIDERS.find((g) => g.wing === wing), name: '' });
  $('f-name').focus();
}

function refresh(note = '') {
  confirmReplace = '';
  $('btn-add').textContent = 'ADD TO GAME';
  const { glider, errors } = checkGlider(draft, text);
  $('btn-add').disabled = $('btn-save').disabled = errors.length > 0;
  if (note) showMessages([note], 'good');
  else if (errors.length) showMessages(errors, 'bad');
  else showMessages(['Ready to fly.'], 'good');

  // The curve only needs sound figures, not a name
  const figures = checkGlider({ ...glider, name: 'X' });
  drawPolar(figures.errors.length ? null : glider);
}

function showMessages(list, kind) {
  $('messages').replaceChildren(
    ...list.map((message) => {
      const p = document.createElement('p');
      p.className = kind;
      p.textContent = message;
      return p;
    })
  );
}

// --- The polar
function getFacts(glider) {
  const specs = makeWingSpecs(glider);
  let minSink = Infinity;
  let minSinkSpeed = specs.stallSpeed;
  const top = specs.trimSpeed + specs.maxDiveBoost;
  for (let v = specs.stallSpeed; v <= top; v += 0.1) {
    const sink = getPolarSink(specs, v);
    if (sink < minSink) {
      minSink = sink;
      minSinkSpeed = v;
    }
  }
  return { specs, top, minSink, minSinkSpeed };
}

function el(name, attrs, content) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  if (content !== undefined) node.textContent = content;
  return node;
}

function niceStep(range, count) {
  const raw = range / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw);
}

function getCompared() {
  const value = $('compare').value;
  return [...BUILT_IN_GLIDERS, ...loadGliders()].find((g) => g.name === value) || null;
}

function drawPolar(glider) {
  const chart = $('chart');
  const other = getCompared();
  const series = [];
  if (glider) series.push({ label: glider.name || 'This glider', color: 'var(--series-1)', ...getFacts(glider) });
  if (other) series.push({ label: other.name, color: 'var(--series-2)', ...getFacts(other) });

  $('legend').replaceChildren(
    ...series.map((s) => {
      const span = document.createElement('span');
      span.style.setProperty('--key', s.color);
      span.textContent = s.label;
      return span;
    })
  );
  if (glider) {
    const span = document.createElement('span');
    span.className = 'dashed';
    span.style.setProperty('--key', 'var(--text-secondary)');
    span.textContent = 'Best glide line';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.textContent = 'Trim speed';
    $('legend').append(span, dot);
  }
  showFacts(glider ? series[0] : null);
  showTable(series);
  if (!series.length) {
    chart.replaceChildren();
    return;
  }

  const W = 700;
  const H = 400;
  const box = { left: 62, right: W - 16, top: 16, bottom: H - 46 };
  const maxV = Math.max(...series.map((s) => s.top)) * 1.06;
  const maxS = Math.max(...series.map((s) => getPolarSink(s.specs, s.top))) * 1.08;
  const X = (v) => box.left + (v / maxV) * (box.right - box.left);
  const Y = (s) => box.top + (s / maxS) * (box.bottom - box.top);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Speed polar: sink rate against airspeed. The table below has the figures.' });

  const vf = speedFactor();
  const vStep = niceStep(maxV * vf, 8);
  for (let v = 0; v <= maxV * vf; v += vStep) {
    svg.append(el('text', { x: X(v / vf), y: box.bottom + 18, 'text-anchor': 'middle' }, trimNumber(v, 1)));
  }
  const sf = FPM_PER_MPH * sinkFactor();
  const sStep = niceStep(maxS * sf, 6);
  for (let s = 0; s <= maxS * sf; s += sStep) {
    const y = Y(s / sf);
    svg.append(el('line', { x1: box.left, x2: box.right, y1: y, y2: y, stroke: 'var(--grid)' }));
    svg.append(el('text', { x: box.left - 8, y: y + 4, 'text-anchor': 'end' }, trimNumber(s, 2)));
  }
  svg.append(el('text', { x: (box.left + box.right) / 2, y: H - 8, 'text-anchor': 'middle' }, `Airspeed (${speedUnit()})`));
  svg.append(
    el('text', { x: 0, y: 0, 'text-anchor': 'middle', transform: `translate(14 ${(box.top + box.bottom) / 2}) rotate(-90)` }, `Sink (${sinkUnit()})`)
  );

  if (glider) {
    const { specs } = series[0];
    const v = Math.min(maxV, maxS * specs.glideRatio);
    svg.append(
      el('line', { x1: X(0), y1: Y(0), x2: X(v), y2: Y(v / specs.glideRatio), stroke: 'var(--text-secondary)', 'stroke-dasharray': '5 5' })
    );
  }
  for (const s of [...series].reverse()) {
    const points = [];
    for (let i = 0; i <= 80; i++) {
      const v = s.specs.stallSpeed + ((s.top - s.specs.stallSpeed) * i) / 80;
      points.push(`${X(v).toFixed(1)},${Y(getPolarSink(s.specs, v)).toFixed(1)}`);
    }
    svg.append(el('polyline', { points: points.join(' '), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    svg.append(
      el('circle', { cx: X(s.specs.trimSpeed), cy: Y(getPolarSink(s.specs, s.specs.trimSpeed)), r: 5, fill: s.color, stroke: 'var(--surface-1)', 'stroke-width': 2 })
    );
  }

  // Crosshair and figures under the pointer
  const cross = el('line', { y1: box.top, y2: box.bottom, stroke: 'var(--text-secondary)', visibility: 'hidden' });
  svg.append(cross);
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  svg.addEventListener('pointermove', (e) => {
    const rect = svg.getBoundingClientRect();
    const v = ((((e.clientX - rect.left) / rect.width) * W - box.left) / (box.right - box.left)) * maxV;
    const inside = series.filter((s) => v >= s.specs.stallSpeed && v <= s.top);
    tip.hidden = inside.length === 0;
    cross.setAttribute('visibility', inside.length ? 'visible' : 'hidden');
    if (!inside.length) return;
    cross.setAttribute('x1', X(v));
    cross.setAttribute('x2', X(v));
    tip.replaceChildren(
      ...[text.speed(v), ...inside.map((s) => {
        const sink = getPolarSink(s.specs, v);
        return `${s.label}: ${text.sink(sink * FPM_PER_MPH)}, ${(v / sink).toFixed(1)}:1`;
      })].map((line) => {
        const div = document.createElement('div');
        div.textContent = line;
        return div;
      })
    );
    const at = e.clientX - rect.left;
    tip.style.left = at < rect.width / 2 ? `${at + 14}px` : 'auto';
    tip.style.right = at < rect.width / 2 ? 'auto' : `${rect.width - at + 14}px`;
  });
  svg.addEventListener('pointerleave', () => {
    tip.hidden = true;
    cross.setAttribute('visibility', 'hidden');
  });
  chart.replaceChildren(svg, tip);
}

function showFacts(s) {
  const facts = s
    ? [
        ['Minimum sink', `${text.sink(s.minSink * FPM_PER_MPH)} at ${text.speed(s.minSinkSpeed)}`],
        ['Hands off at trim', `${text.sink(getPolarSink(s.specs, s.specs.trimSpeed) * FPM_PER_MPH)}, ${(s.specs.trimSpeed / getPolarSink(s.specs, s.specs.trimSpeed)).toFixed(1)}:1`],
        ['Sink at best glide', text.sink((s.specs.bestGlideSpeed / s.specs.glideRatio) * FPM_PER_MPH)],
        ['Glide at top speed', `${(s.top / s.specs.topSpeedSink).toFixed(1)}:1`],
      ]
    : [];
  $('facts').replaceChildren(
    ...facts.map(([name, value]) => {
      const div = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = name;
      dd.textContent = value;
      div.append(dt, dd);
      return div;
    })
  );
}

function showTable(series) {
  const row = (cells, tag) => {
    const tr = document.createElement('tr');
    for (const cell of cells) {
      const td = document.createElement(tag);
      td.textContent = cell;
      tr.append(td);
    }
    return tr;
  };
  const rows = [row(['Airspeed', ...series.flatMap((s) => [`${s.label} sink`, 'glide'])], 'th')];
  if (series.length) {
    const from = Math.min(...series.map((s) => s.specs.stallSpeed)) * speedFactor();
    const to = Math.max(...series.map((s) => s.top)) * speedFactor();
    const step = units === 'kmh' ? 5 : 3;
    for (let v = Math.ceil(from); v <= to; v += step) {
      const mph = v / speedFactor();
      rows.push(
        row(
          [text.speed(mph), ...series.flatMap((s) => {
            if (mph < s.specs.stallSpeed || mph > s.top) return ['-', '-'];
            const sink = getPolarSink(s.specs, mph);
            return [text.sink(sink * FPM_PER_MPH), `${(mph / sink).toFixed(1)}:1`];
          })],
          'td'
        )
      );
    }
  }
  $('polar-table').replaceChildren(...rows);
}

// --- Saved gliders
function showSaved() {
  const saved = loadGliders();
  const compare = $('compare');
  const chosen = compare.value || BUILT_IN_GLIDERS[0].name;
  compare.replaceChildren(new Option('Nothing', 'none'), ...[...BUILT_IN_GLIDERS, ...saved].map((g) => new Option(g.name, g.name)));
  compare.value = chosen;
  if (!compare.value) compare.value = 'none';

  if (!saved.length) {
    const li = document.createElement('li');
    li.textContent = 'No gliders yet. Create one above and choose Add to Game.';
    $('mine').replaceChildren(li);
    return;
  }
  $('mine').replaceChildren(
    ...saved.map((g) => {
      const li = document.createElement('li');
      const info = document.createElement('span');
      info.className = 'info';
      info.textContent = `${g.name} - ${GLIDER_LIMITS[g.wing].label}, ${trimNumber(g.bestGlideRatio, 1)}:1 at ${text.speed(g.bestGlideMph)}, top speed ${text.speed(g.topMph)}`;
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'EDIT';
      edit.setAttribute('aria-label', `Edit ${g.name}`);
      edit.addEventListener('click', () => startWith(g));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = confirmRemove === g.name ? 'REALLY REMOVE?' : 'REMOVE';
      remove.setAttribute('aria-label', `${confirmRemove === g.name ? 'Really remove' : 'Remove'} ${g.name}`);
      remove.addEventListener('click', () => {
        if (confirmRemove === g.name) {
          confirmRemove = '';
          removeGlider(g.name);
        } else {
          confirmRemove = g.name;
        }
        showSaved();
        refresh();
      });
      li.append(info, edit, remove);
      return li;
    })
  );
}

// --- Buttons
$('btn-new-hang').addEventListener('click', () => startFromBuiltIn('hang'));
$('btn-new-para').addEventListener('click', () => startFromBuiltIn('para'));
$('btn-open').addEventListener('click', () => $('file-input').click());
$('file-input').addEventListener('change', async () => {
  const file = $('file-input').files[0];
  $('file-input').value = '';
  if (!file) return;
  const { glider, errors } = file.size > 20000 ? { errors: ['This is not a glider file.'] } : readFileText(await file.text(), text);
  if (glider && glider.wing) {
    startWith(glider, errors.length ? '' : `Opened ${glider.name}.`);
  } else {
    showMessages(errors, 'bad');
  }
});

$('btn-units').addEventListener('click', () => {
  units = units === 'kmh' ? 'mph' : 'kmh';
  try {
    localStorage.setItem(UNITS_KEY, units);
  } catch {
    // Ignore storage errors
  }
  showDraft();
  showSaved();
  refresh();
});

$('f-name').addEventListener('input', () => {
  draft.name = $('f-name').value;
  refresh();
});
for (const radio of document.getElementsByName('wing')) {
  radio.addEventListener('change', () => {
    draft.wing = radio.value;
    refresh();
  });
}
for (const key in fields) {
  fields[key].addEventListener('input', () => {
    draft[key] = fields[key].value === '' ? NaN : Number(fields[key].value) / factorFor(key);
    refresh();
  });
}
$('glider-form').addEventListener('submit', (e) => e.preventDefault());
$('compare').addEventListener('change', () => refresh());

$('btn-add').addEventListener('click', () => {
  const { glider, errors } = checkGlider(draft, text);
  if (errors.length) return;
  const exists = loadGliders().some((g) => sameName(g.name, glider.name));
  if (exists && confirmReplace !== glider.name) {
    confirmReplace = glider.name;
    $('btn-add').textContent = 'REPLACE IT';
    showMessages([`You already have a glider called ${glider.name}. Press Replace It to update it.`], 'bad');
    return;
  }
  const saved = saveGlider(glider);
  showSaved();
  refresh(saved ? `${glider.name} is in the game. Choose it with the WING button.` : '');
  if (!saved) showMessages(['This browser would not save the glider. Use Save File instead.'], 'bad');
});

$('btn-save').addEventListener('click', () => {
  const { glider, errors } = checkGlider(draft, text);
  if (errors.length) return;
  const url = URL.createObjectURL(new Blob([toFileText(glider)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = toFileName(glider);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showMessages([`Saved as ${toFileName(glider)} in your downloads.`], 'good');
});

window.addEventListener('storage', () => {
  showSaved();
  refresh();
});

draft = { ...BUILT_IN_GLIDERS[0], name: '' };
showDraft();
showSaved();
refresh();
