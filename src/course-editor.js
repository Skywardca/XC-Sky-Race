// XC Sky Race Workshop: the course editor
import { CLIFF_X, CLIFF_Y, DIFFICULTIES, GROUND_Y, SCREEN_H, SCREEN_W, buildLevel } from './levels.js';
import { drawBackground, drawClouds, drawTerrain, drawWaterOverlay } from './sprites.js';
import { loadGliders, sameName } from './gliders.js';
import { FLIGHTS, flyCheck, summarise } from './course-check.js';
import {
  COURSE_LIMITS,
  COURSE_TEMPLATES,
  SCENERY,
  STORMS,
  THERMALS,
  checkCourse,
  loadCourses,
  makeCourseEntry,
  readCourseText,
  removeCourse,
  ridgePeak,
  ridgeReach,
  saveCourse,
  toCourseFileName,
  toCourseText,
  townSpan,
} from './courses.js';

const $ = (id) => document.getElementById(id);
const BLANK = {
  name: '',
  scenery: 'valley',
  layout: 'oneway',
  distance: 6000,
  highLaunch: false,
  maxWind: 6,
  thermals: 'normal',
  storms: 'few',
  dustDevils: false,
  ridges: [
    { from: 900, to: 1300, height: 100, width: 100 },
    { from: 3200, to: 3700, height: 90, width: 100 },
  ],
  lakes: [],
  towns: [],
};

let draft = structuredClone(BLANK);
let shown = null; // The checked copy of the draft that is on the map
let level = null; // The course as it might turn out, for the preview
let seed = 1; // Changes with Show Another, so edits alone do not move the ridges about
let viewX = 0;
let confirmReplace = '';
let confirmRemove = '';

function make(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

function showMessages(items) {
  $('c-messages').replaceChildren(...items.map(([kind, message]) => make('p', { className: kind, textContent: message })));
}

// --- Settings
function fillSelect(select, options) {
  select.replaceChildren(...Object.entries(options).map(([value, o]) => new Option(o.label, value)));
}
fillSelect($('c-scenery'), SCENERY);
fillSelect($('c-thermals'), THERMALS);
fillSelect($('c-storms'), STORMS);
fillSelect($('c-layout'), { oneway: { label: 'Straight out' }, return: { label: 'Out and return' } });
fillSelect($('c-launch'), { normal: { label: 'Normal' }, high: { label: 'High' } });
$('c-template').append(new Option('New course', 'new'), ...COURSE_TEMPLATES.map((t, i) => new Option(`Copy of ${t.label}`, i)));

const settings = {
  'c-name': { get: () => draft.name, set: (v) => (draft.name = v) },
  'c-scenery': {
    get: () => draft.scenery,
    set: (v) => {
      draft.scenery = v;
      draft.dustDevils = v === 'desert';
      $('c-devils').checked = draft.dustDevils;
    },
  },
  'c-layout': { get: () => draft.layout, set: (v) => (draft.layout = v) },
  'c-distance': { get: () => draft.distance, set: (v) => (draft.distance = v === '' ? NaN : Number(v)) },
  'c-launch': { get: () => (draft.highLaunch ? 'high' : 'normal'), set: (v) => (draft.highLaunch = v === 'high') },
  'c-wind': { get: () => draft.maxWind, set: (v) => (draft.maxWind = v === '' ? NaN : Number(v)) },
  'c-thermals': { get: () => draft.thermals, set: (v) => (draft.thermals = v) },
  'c-storms': { get: () => draft.storms, set: (v) => (draft.storms = v) },
};
for (const id in settings) {
  $(id).addEventListener('input', () => {
    settings[id].set($(id).value);
    refresh();
  });
}
$('c-devils').addEventListener('change', () => {
  draft.dustDevils = $('c-devils').checked;
  refresh();
});

// --- Ridges, lakes and towns
const field = (key, label) => ({ label, get: (item) => item[key], set: (item, v) => (item[key] = v) });
// Lakes are kept as from and to, but set by where they start and how wide they are
const lakeWidth = (lake) => lake.width ?? lake.to - lake.from;
function setLake(lake, from, width) {
  Object.assign(lake, { from, width, to: from + width });
}
const startOf = (item) => item.from ?? item.at;

const KINDS = {
  ridges: {
    one: 'Ridge',
    fields: [field('from', 'From'), field('to', 'To'), field('height', 'Height %'), field('width', 'Width %')],
    size: 420, // Room to look for when adding one
    create: (x) => ({ from: x + 120, to: x + 300, height: 100, width: 100 }),
  },
  lakes: {
    one: 'Lake',
    fields: [
      { label: 'Start', get: (l) => l.from, set: (l, v) => setLake(l, v, lakeWidth(l)) },
      { label: 'Width', get: lakeWidth, set: (l, v) => setLake(l, l.from, v) },
    ],
    size: 540,
    create: (x) => ({ from: x + 20, to: x + 520 }),
  },
  towns: { one: 'Town', fields: [field('at', 'Start')], size: 206, create: (x) => ({ at: x + 20 }) },
};

// The middle of the widest free stretch of ground, or null when there is no room
function findRoom(kind) {
  const { size } = KINDS[kind];
  const start = kind === 'lakes' ? 1000 : 160;
  const end = draft.distance - (kind === 'lakes' && draft.layout === 'return' ? 600 : 160);
  const used = [
    ...draft.ridges.map((r) => ({ from: r.from - ridgeReach(r), to: r.to + ridgeReach(r) })),
    ...draft.lakes.map((l) => (kind === 'lakes' ? { from: l.from - 900, to: l.to + 900 } : l)),
    ...draft.towns.map(townSpan),
    { from: end, to: end },
  ].sort((a, b) => a.from - b.from);
  let best = null;
  let x = start;
  for (const u of used) {
    const gap = Math.min(u.from, end) - x;
    if (gap >= size && (!best || gap > best.gap)) best = { x, gap };
    x = Math.max(x, u.to);
  }
  return best && Math.round((best.x + (best.gap - size) / 2) / 10) * 10;
}

// Keeps a list in order along the course. Returns true if anything moved
function sortItems(kind) {
  const sorted = [...draft[kind]].sort((a, b) => startOf(a) - startOf(b));
  const moved = sorted.some((s, n) => s !== draft[kind][n]);
  draft[kind] = sorted;
  return moved;
}

function showItems(kind) {
  const { one, fields } = KINDS[kind];
  const rows = draft[kind].map((item, i) => {
    const cells = fields.map(({ label, get, set }) => {
      const value = get(item);
      const input = make('input', { type: 'number', step: 'any', value: Number.isFinite(value) ? value : '' });
      input.setAttribute('aria-label', `${one} ${i + 1} ${label}`);
      input.addEventListener('input', () => {
        set(item, input.value === '' ? NaN : Number(input.value));
        refresh();
      });
      input.addEventListener('focus', () => {
        if (Number.isFinite(startOf(item))) lookAt(startOf(item) - 130);
      });
      // Put the list back in order once the figure is finished
      input.addEventListener('change', () => {
        if (sortItems(kind)) {
          showItems(kind);
          refresh();
        }
        commit();
      });
      return make('td', {}, input);
    });
    const remove = make('button', { type: 'button', textContent: 'REMOVE' });
    remove.setAttribute('aria-label', `Remove ${one.toLowerCase()} ${i + 1}`);
    remove.addEventListener('click', () => {
      draft[kind].splice(i, 1);
      picked = null;
      showItems(kind);
      refresh();
      commit();
    });
    return make('tr', {}, make('th', { textContent: `${one} ${i + 1}`, scope: 'row' }), ...cells, make('td', {}, remove));
  });
  const head = make('tr', {}, make('th'), ...fields.map(({ label }) => make('th', { textContent: label, scope: 'col' })), make('th'));
  $(`c-${kind}`).replaceChildren(...(rows.length ? [head, ...rows] : [make('tr', {}, make('td', { textContent: 'None' }))]));
}

for (const kind in KINDS) {
  $(`c-add-${kind}`).addEventListener('click', () => {
    if (draft[kind].length >= COURSE_LIMITS[kind]) {
      showMessages([['bad', `A course can have up to ${COURSE_LIMITS[kind]} ${kind}.`]]);
      return;
    }
    const x = findRoom(kind);
    if (x === null) {
      showMessages([['bad', `There is no room for another ${KINDS[kind].one.toLowerCase()}. Make the course longer or move something.`]]);
      return;
    }
    const item = KINDS[kind].create(x);
    draft[kind].push(item);
    sortItems(kind);
    picked = { kind, item };
    showItems(kind);
    refresh();
    commit();
    lookAt(startOf(item) - 100);
  });
}

// --- Previews
function seededRandom(start) {
  let s = start * 7919;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function svg(name, attrs, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  if (text !== undefined) node.textContent = text;
  return node;
}

const MAP = { w: 1200, h: 190, left: 12, right: 1188, ground: 150, top: 14 };
const mapX = (x) => MAP.left + (x / level.length) * (MAP.right - MAP.left);
const mapY = (height) => MAP.ground - (height / 150) * (MAP.ground - MAP.top);

// Paints the course on a map. ends: flights to mark where they came down
function paintMap(map, course, ends = null) {
  map.replaceChildren();
  if (!level) return;
  const add = (name, attrs, text) => map.appendChild(svg(name, attrs, text));
  const label = (x, y, text) => add('text', { x, y, 'text-anchor': 'middle' }, text);

  // Launch
  const launch = GROUND_Y - level.cliffY;
  add('rect', { x: MAP.left - 12, y: mapY(launch), width: mapX(CLIFF_X) - MAP.left + 12, height: MAP.ground - mapY(launch), class: 'm-cliff' });

  course.ridges.forEach((r, i) => {
    const reach = ridgeReach(r);
    const top = mapY(ridgePeak(r));
    const points = [[r.from - reach, MAP.ground], [r.from, top], [r.to, top], [r.to + reach, MAP.ground]];
    add('polygon', { points: points.map(([x, y]) => `${mapX(x)},${y}`).join(' '), class: 'm-range' });
    const m = level.mountains[i];
    add('polygon', {
      points: `${mapX(m.x - m.halfW)},${MAP.ground} ${mapX(m.x)},${mapY(GROUND_Y - m.peakY)} ${mapX(m.x + m.halfW)},${MAP.ground}`,
      class: 'm-ridge',
    });
    label(mapX((r.from + r.to) / 2), top - 5, String(i + 1));
  });
  add('line', { x1: 0, x2: MAP.w, y1: MAP.ground, y2: MAP.ground, class: 'm-ground' });
  course.lakes.forEach((l) => add('rect', { x: mapX(l.from), y: MAP.ground - 2, width: mapX(l.to) - mapX(l.from), height: 9, class: 'm-lake' }));
  course.towns.forEach((t) => {
    const span = townSpan(t);
    const x = mapX(span.from);
    const w = mapX(span.to) - x;
    add('path', { d: `M${x} ${MAP.ground}v-8l${w / 4} -6l${w / 4} 6v-4l${w / 4} -6l${w / 4} 6v12z`, class: 'm-town' });
  });

  // Goal or turn pylon
  const px = mapX(level.pylonX);
  add('line', { x1: px, x2: px, y1: MAP.ground, y2: mapY(45), class: 'm-goal' });
  add('polygon', { points: `${px},${mapY(45)} ${px - 13},${mapY(38)} ${px},${mapY(31)}`, class: 'm-flag' });
  label(px - 4, mapY(45) - 5, course.layout === 'return' ? 'PYLON' : 'GOAL');

  const step = level.length > 9000 ? 2000 : level.length > 4500 ? 1000 : 500;
  for (let x = 0; x <= level.length; x += step) label(Math.max(16, mapX(x)), MAP.h - 14, String(x));

  if (ends) {
    const bins = 80;
    const counts = new Array(bins).fill(0);
    for (const f of ends) counts[Math.max(0, Math.min(bins - 1, Math.floor((f.x / level.length) * bins)))] += 1;
    const most = Math.max(...counts);
    counts.forEach((n, i) => {
      if (!n) return;
      const x = (i / bins) * level.length;
      const h = Math.max(5, (n / most) * 90);
      const bar = add('rect', { x: mapX(x) + 1, y: MAP.ground - h, width: (MAP.right - MAP.left) / bins - 2, height: h, class: 'm-end' });
      bar.append(svg('title', {}, `${n} came down near ${Math.round(((i + 0.5) / bins) * level.length / 10) * 10}`));
    });
  }
}

function drawMap() {
  const map = $('c-map');
  paintMap(map, shown);
  if (!level) return;
  map.append(svg('rect', { id: 'c-window', y: MAP.top - 8, height: MAP.ground - MAP.top + 16, width: mapX(SCREEN_W) - mapX(0), class: 'm-window' }));
  moveWindow();
  if (!picked) return;
  for (const h of getHandles(picked)) map.append(svg('circle', { cx: h.x, cy: h.y, r: 6, class: 'm-handle' }));
  const { text, x } = describe(picked);
  map.append(svg('text', { x: Math.max(70, Math.min(MAP.w - 70, mapX(x))), y: 13, 'text-anchor': 'middle', class: 'm-readout' }, text));
}

// --- Dragging on the map
let picked = null; // { kind, item } under the mouse or last touched. kind is a list name or 'goal'
let isDragging = false;

function getHandles({ kind, item }) {
  if (kind === 'ridges') {
    const reach = ridgeReach(item);
    const top = mapY(ridgePeak(item));
    const half = (top + MAP.ground) / 2;
    return [
      { part: 'from', x: mapX(item.from - reach / 2), y: half, cursor: 'ew-resize' },
      { part: 'to', x: mapX(item.to + reach / 2), y: half, cursor: 'ew-resize' },
      { part: 'height', x: mapX((item.from + item.to) / 2), y: top, cursor: 'ns-resize' },
      { part: 'width', x: mapX(item.to + reach), y: MAP.ground, cursor: 'ew-resize' },
    ];
  }
  if (kind === 'lakes') {
    return [
      { part: 'from', x: mapX(item.from), y: MAP.ground + 2, cursor: 'ew-resize' },
      { part: 'to', x: mapX(item.to), y: MAP.ground + 2, cursor: 'ew-resize' },
    ];
  }
  return [];
}

function describe({ kind, item }) {
  if (kind === 'goal') return { text: `${draft.layout === 'return' ? 'Pylon' : 'Goal'} at ${draft.distance}`, x: draft.distance };
  const name = `${KINDS[kind].one} ${draft[kind].indexOf(item) + 1}`;
  if (kind === 'ridges') {
    return { text: `${name}: ${item.from} to ${item.to}, ${item.height}% high, ${item.width}% wide`, x: (item.from + item.to) / 2 };
  }
  if (kind === 'lakes') return { text: `${name}: starts ${item.from}, ${lakeWidth(item)} wide`, x: (item.from + item.to) / 2 };
  return { text: `${name}: starts ${item.at}`, x: item.at };
}

// What is at a point on the map: { kind, item, part, cursor }, or null
function findAt(p) {
  if (picked) {
    const near = getHandles(picked)
      .map((h) => ({ ...h, d: Math.hypot(h.x - p.x, h.y - p.y) }))
      .sort((a, b) => a.d - b.d)[0];
    if (near?.d < 11) return { ...picked, part: near.part, cursor: near.cursor };
  }
  if (Math.abs(p.x - mapX(level.pylonX)) < 12 && p.y < MAP.ground + 6 && p.y > mapY(60)) {
    return { kind: 'goal', item: null, part: 'move', cursor: 'ew-resize' };
  }
  const found = (kind, item) => item && { kind, item, part: 'move', cursor: 'grab' };
  const within = (from, to, spare = 3) => p.x >= mapX(from) - spare && p.x <= mapX(to) + spare;
  const low = p.y > MAP.ground - 16 && p.y < MAP.ground + 12;
  return (
    found('lakes', low && draft.lakes.find((l) => within(l.from, l.to))) ||
    found('towns', low && draft.towns.find((t) => within(townSpan(t).from, townSpan(t).to))) ||
    found('ridges', draft.ridges.find((r) => {
      const up = (MAP.ground - p.y) / (MAP.ground - mapY(ridgePeak(r)));
      const reach = ridgeReach(r) * (1 - up);
      return up >= 0 && up <= 1.1 && within(r.from - reach, r.to + reach);
    })) ||
    null
  );
}

const snap = (v, step = 10) => Math.round(v / step) * step;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Applies a drag. was: the item as it started. dx: distance along the course, px and py: movement on the map
function dragTo({ kind, item, part }, was, dx, px, py) {
  const { distance: dLim, ridgeHeight, ridgeWidth } = COURSE_LIMITS;
  if (kind === 'goal') {
    // The map rescales as the course grows, so stretch in proportion to the movement
    draft.distance = clamp(snap(was.distance * Math.exp(px / 150), 50), ...dLim);
    $('c-distance').value = draft.distance;
    return;
  }
  if (kind === 'ridges') {
    const reach = Math.ceil(ridgeReach(item));
    const first = Math.ceil((150 + reach) / 10) * 10;
    const last = Math.floor((draft.distance - 120 - reach) / 10) * 10;
    const span = was.to - was.from;
    if (part === 'move') {
      item.from = clamp(snap(was.from + dx), first, last - span);
      item.to = item.from + span;
    } else if (part === 'from') item.from = clamp(snap(was.from + dx), first, item.to);
    else if (part === 'to') item.to = Math.max(item.from, Math.min(last, snap(was.to + dx)));
    else if (part === 'height') {
      const perPercent = MAP.ground - mapY(ridgePeak({ height: 1 }));
      item.height = clamp(snap(was.height - py / perPercent, 5), ...ridgeHeight);
    } else item.width = clamp(snap(was.width + dx / ridgeReach({ width: 1 }), 5), ...ridgeWidth);
  } else if (kind === 'lakes') {
    const last = draft.distance - (draft.layout === 'return' ? 600 : 150);
    const width = was.to - was.from;
    if (part === 'move') setLake(item, clamp(snap(was.from + dx), 1000, last - width), width);
    else if (part === 'from') {
      const from = clamp(snap(was.from + dx), 1000, was.to - 150);
      setLake(item, from, was.to - from);
    } else setLake(item, was.from, Math.max(150, Math.min(last, snap(was.to + dx)) - was.from));
  } else {
    const { from, to } = townSpan({ at: 0 });
    item.at = clamp(snap(was.at + dx), 150, draft.distance - 60 - (to - from));
  }
  sortItems(kind);
  showItems(kind);
}

function lookAtPicked() {
  const { kind, item } = picked;
  const x =
    kind === 'goal' ? level.pylonX :
    kind === 'ridges' ? level.mountains[draft.ridges.indexOf(item)].x :
    kind === 'lakes' ? item.from + 60 : item.at + 83;
  lookAt(x - SCREEN_W / 2);
}

function mapPoint(e) {
  const rect = $('c-map').getBoundingClientRect();
  return { x: ((e.clientX - rect.left) / rect.width) * MAP.w, y: ((e.clientY - rect.top) / rect.height) * MAP.h };
}

$('c-map').addEventListener('pointermove', (e) => {
  if (!level || isDragging || e.pointerType === 'touch') return;
  const at = findAt(mapPoint(e));
  $('c-map').style.cursor = at?.cursor || 'pointer';
  if (at && (at.kind !== picked?.kind || at.item !== picked.item)) {
    picked = { kind: at.kind, item: at.item };
    drawMap();
  }
});

$('c-map').addEventListener('pointerdown', (e) => {
  if (!level || e.button !== 0 || isDragging) return;
  const map = $('c-map');
  const start = mapPoint(e);
  const at = findAt(start);
  const unitsPerPx = level.length / (MAP.right - MAP.left);
  const was = at && structuredClone(at.item || { distance: draft.distance });
  let moved = false;
  isDragging = true;
  document.activeElement?.blur(); // Finish any figure being typed
  if (at) {
    picked = { kind: at.kind, item: at.item };
    lookAtPicked();
    drawMap();
  }
  const go = (ev) => {
    const p = mapPoint(ev);
    if (!at) {
      lookAt((p.x - MAP.left) * unitsPerPx - SCREEN_W / 2);
      return;
    }
    const px = p.x - start.x;
    const py = p.y - start.y;
    if (!moved && Math.hypot(px, py) < 3) return;
    moved = true;
    dragTo(at, was, px * unitsPerPx, px, py);
    refresh();
    if (level) lookAtPicked();
  };
  const stop = () => {
    map.removeEventListener('pointermove', go);
    isDragging = false;
    if (moved) commit();
  };
  map.setPointerCapture(e.pointerId);
  if (!at) go(e);
  map.addEventListener('pointermove', go);
  map.addEventListener('lostpointercapture', stop, { once: true });
});

// --- Undo
let committed = null; // The draft after the last finished change
let history = [];
function commit() {
  if (JSON.stringify(draft) === JSON.stringify(committed)) return;
  if (committed) history.push(committed);
  history = history.slice(-100);
  committed = structuredClone(draft);
  $('c-undo').disabled = history.length === 0;
}
$('c-undo').addEventListener('click', () => {
  const last = history.pop();
  if (!last) return;
  committed = structuredClone(last);
  showDraft(last);
  $('c-undo').disabled = history.length === 0;
});
$('course-form').addEventListener('change', commit);

const view = $('c-view');
const ctx = view.getContext('2d');

function drawView() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, view.width, view.height);
  if (!level) return;
  const scale = view.width / SCREEN_W;
  // Leave out the strip where the game shows its instruments
  ctx.setTransform(scale, 0, 0, scale, 0, (view.height / scale - SCREEN_H) * scale);
  drawBackground(ctx, level, viewX, 'modern');
  drawTerrain(ctx, level, viewX, 'modern');
  drawClouds(ctx, level.clouds, viewX, 0, 'modern');
  drawWaterOverlay(ctx, level, viewX, 'modern');
}

function moveWindow() {
  $('c-window')?.setAttribute('x', mapX(viewX));
}

function lookAt(x) {
  if (!level) return;
  viewX = Math.max(0, Math.min(level.length - SCREEN_W, Math.round(x)));
  $('c-scroll').value = viewX;
  drawView();
  moveWindow();
}

$('c-scroll').addEventListener('input', () => lookAt(Number($('c-scroll').value)));
$('c-another').addEventListener('click', () => {
  seed += 1;
  refresh();
});

// --- Checking and showing
function refresh(note = '') {
  confirmReplace = '';
  $('c-add').textContent = 'ADD TO GAME';
  const { course, errors, warnings } = checkCourse(draft);
  $('c-add').disabled = $('c-save').disabled = errors.length > 0;
  if (note) showMessages([['good', note], ...warnings.map((w) => ['warn', w])]);
  else if (errors.length) showMessages(errors.map((e) => ['bad', e]));
  else showMessages([['good', 'Ready to fly.'], ...warnings.map((w) => ['warn', w])]);

  $('c-distance-label').textContent = course.layout === 'return' ? 'Distance to the pylon' : 'Distance to goal';
  // Show the course even while a name or a position still needs fixing
  const drawable =
    course.scenery && course.layout && course.thermals && course.storms &&
    course.distance >= COURSE_LIMITS.distance[0] && course.distance <= COURSE_LIMITS.distance[1] &&
    Number.isFinite(course.maxWind) &&
    [...course.ridges, ...course.lakes, ...course.towns].every((item) => Object.values(item).every(Number.isFinite));
  level = drawable ? buildLevel(0, DIFFICULTIES[1], makeCourseEntry(course), seededRandom(seed)) : null;
  $('c-preview').classList.toggle('is-blank', !level);
  shown = course;
  drawMap();
  updateCheck(course);
  if (level) {
    $('c-scroll').max = level.length - SCREEN_W;
    const minutes = ((course.distance * (course.layout === 'return' ? 2 : 1)) / 25 / 60).toFixed(0);
    $('c-time').textContent = `About ${minutes} minutes on the hang glider, plus time spent climbing.`;
    lookAt(viewX);
  } else {
    $('c-time').textContent = '';
    drawView();
  }
}

// Puts a whole course in the form
function showDraft(course, note) {
  draft = structuredClone(course);
  picked = null;
  for (const id in settings) $(id).value = settings[id].get();
  $('c-devils').checked = draft.dustDevils;
  for (const kind in KINDS) showItems(kind);
  refresh(note);
}

function startWith(course, note) {
  viewX = 0;
  showDraft(course, note);
  commit();
}

// --- Check Course
let checkRun = null; // { stopped } while the pilots are flying
let checkedKey = ''; // The course the results on show belong to

// The course as the pilots would fly it, whatever it is called
const getCheckable = () => checkCourse({ ...draft, name: 'Check' });
const checkKey = (course) => JSON.stringify({ ...course, name: '' });

function fillCheckGliders() {
  const before = $('c-check-wing').value;
  $('c-check-wing').replaceChildren(
    new Option('Hang glider', 'hang'),
    new Option('Paraglider', 'para'),
    ...loadGliders().map((g) => new Option(g.name, `custom:${g.name}`))
  );
  $('c-check-wing').value = before;
  if (!$('c-check-wing').value) $('c-check-wing').value = 'hang';
}
DIFFICULTIES.forEach((d, i) => $('c-check-diff').append(new Option(d.label[0] + d.label.slice(1).toLowerCase(), i)));
$('c-check-diff').value = 1;

function clearCheck(status) {
  if (checkRun) checkRun.stopped = true;
  checkRun = null;
  checkedKey = '';
  $('c-check').textContent = 'CHECK COURSE';
  $('c-check-progress').hidden = true;
  $('c-check-results').hidden = true;
  $('c-check-status').textContent = status;
}

// Results only stay while they match the course
function updateCheck(course) {
  const { errors } = getCheckable();
  $('c-check').disabled = errors.length > 0;
  if (checkedKey && checkedKey !== checkKey(course)) clearCheck('The course has changed. Check it again to see how it flies now.');
}

function showResults(pilots, course) {
  const { rows, failed, verdict, reasons } = summarise(pilots, course);
  $('c-check-status').textContent = verdict;
  $('c-check-table').replaceChildren(
    make('tr', {}, ...['Pilot', 'Finished', 'Typical time', 'Most often came down'].map((t) => make('th', { textContent: t, scope: 'col' }))),
    ...rows.map((r) =>
      make('tr', {}, make('th', { textContent: r.skill, scope: 'row' }), ...[`${r.percent}%`, r.time, r.place].map((t) => make('td', { textContent: t })))
    )
  );
  $('c-check-reasons').textContent = reasons;
  paintMap($('c-check-map'), course, failed);
  $('c-check-map').hidden = $('c-check-key').hidden = failed.length === 0;
  $('c-check-results').hidden = false;
}

$('c-check').addEventListener('click', async () => {
  if (checkRun) {
    clearCheck('Stopped.');
    return;
  }
  const { course, errors } = getCheckable();
  if (errors.length) return;
  clearCheck(`Each pilot is flying the course ${FLIGHTS} times...`);
  const run = { stopped: false };
  checkRun = run;
  checkedKey = checkKey(course);
  $('c-check').textContent = 'STOP';
  $('c-check-progress').value = 0;
  $('c-check-progress').hidden = false;
  try {
    const pilots = await flyCheck({
      course,
      wing: $('c-check-wing').value,
      difficulty: Number($('c-check-diff').value),
      onProgress: (part) => {
        if (!run.stopped) $('c-check-progress').value = part;
      },
      isStopped: () => run.stopped,
    });
    if (!pilots || run.stopped) return;
    const key = checkedKey;
    clearCheck('');
    checkedKey = key;
    showResults(pilots, course);
  } catch {
    if (!run.stopped) clearCheck('The check could not run. Reload this page and try again.');
  }
});
for (const id of ['c-check-wing', 'c-check-diff']) {
  $(id).addEventListener('change', () => {
    if (checkedKey) clearCheck('Check the course again to see how it flies with these settings.');
  });
}

// --- Saved courses
function showSaved() {
  const saved = loadCourses();
  if (!saved.length) {
    $('c-mine').replaceChildren(make('li', { textContent: 'No courses yet. Create one above and choose Add to Game.' }));
    return;
  }
  $('c-mine').replaceChildren(
    ...saved.map((c) => {
      const layout = c.layout === 'return' ? 'out and return' : 'straight out';
      const info = make('span', {
        className: 'info',
        textContent: `${c.name} - ${SCENERY[c.scenery].label}, ${layout}, ${c.distance}`,
      });
      const edit = make('button', { type: 'button', textContent: 'EDIT' });
      edit.setAttribute('aria-label', `Edit ${c.name}`);
      edit.addEventListener('click', () => startWith(c));
      const sure = confirmRemove === c.name;
      const remove = make('button', { type: 'button', textContent: sure ? 'REALLY REMOVE?' : 'REMOVE' });
      remove.setAttribute('aria-label', `${sure ? 'Really remove' : 'Remove'} ${c.name}`);
      remove.addEventListener('click', () => {
        confirmRemove = sure ? '' : c.name;
        if (sure) removeCourse(c.name);
        showSaved();
      });
      return make('li', {}, info, edit, remove);
    })
  );
}

$('c-new').addEventListener('click', () => {
  const choice = $('c-template').value;
  startWith(choice === 'new' ? BLANK : COURSE_TEMPLATES[Number(choice)].course);
  $('c-name').focus();
});
$('c-open').addEventListener('click', () => $('c-file').click());
$('c-file').addEventListener('change', async () => {
  const file = $('c-file').files[0];
  $('c-file').value = '';
  if (!file) return;
  const { course, errors } = file.size > 50000 ? { errors: ['This is not a course file.'] } : readCourseText(await file.text());
  if (course && course.scenery && course.layout && course.thermals && course.storms) {
    startWith(course, errors.length ? '' : `Opened ${course.name}.`);
  } else {
    showMessages(errors.map((e) => ['bad', e]));
  }
});

$('c-add').addEventListener('click', () => {
  const { course, errors } = checkCourse(draft);
  if (errors.length) return;
  const exists = loadCourses().some((c) => sameName(c.name, course.name));
  if (exists && confirmReplace !== course.name) {
    confirmReplace = course.name;
    $('c-add').textContent = 'REPLACE IT';
    showMessages([['warn', `You already have a course called ${course.name}. Press Replace It to update it.`]]);
    return;
  }
  const saved = saveCourse(course);
  showSaved();
  refresh(saved ? `${course.name} is in the game. Choose it with COURSE on the menu.` : '');
  if (!saved) showMessages([['bad', 'This browser would not save the course. Use Save File instead.']]);
});

$('c-save').addEventListener('click', () => {
  const { course, errors } = checkCourse(draft);
  if (errors.length) return;
  const url = URL.createObjectURL(new Blob([toCourseText(course)], { type: 'application/json' }));
  make('a', { href: url, download: toCourseFileName(course) }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showMessages([['good', `Saved as ${toCourseFileName(course)} in your downloads.`]]);
});

$('course-form').addEventListener('submit', (e) => e.preventDefault());
window.addEventListener('storage', () => {
  showSaved();
  fillCheckGliders();
});

// --- Gliders or courses
function showTab() {
  fillCheckGliders(); // One may just have been added
  const courses = location.hash === '#courses';
  $('tab-gliders').hidden = courses;
  $('tab-courses').hidden = !courses;
  $('btn-units').hidden = courses;
  for (const link of document.querySelectorAll('.shop-tabs a')) {
    if ((link.hash === '#courses') === courses) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', showTab);

showTab();
showSaved();
startWith(BLANK);
