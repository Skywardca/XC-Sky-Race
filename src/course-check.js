// Check Course: the virtual pilot flies a course many times in a hidden copy of the game
import { PILOT_SKILLS } from './pilot.js';

export const FLIGHTS = 100; // For each pilot
const GAME_PAGE = './index.html';
const GAME_FILES = ['game.js', 'pilot.js', 'levels.js', 'courses.js', 'gliders.js', 'sprites.js'];

// Lets the page respond between flights, also when it is in the background
const breathe = () =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(0);
  });

async function openGame() {
  // Make sure the browser is not holding an older copy of the game
  await Promise.all(
    [GAME_PAGE, ...GAME_FILES.map((f) => `./src/${f}`)].map((f) => fetch(f, { cache: 'no-cache' }))
  );
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.src = `${GAME_PAGE}#check`;
  const loaded = new Promise((resolve, reject) => {
    frame.addEventListener('load', resolve, { once: true });
    setTimeout(() => reject(new Error('timed out')), 20000);
  });
  document.body.append(frame);
  try {
    await loaded;
    if (!frame.contentWindow.flyCourse) throw new Error('no flyCourse');
  } catch (e) {
    frame.remove();
    throw e;
  }
  return frame;
}

// Resolves with [{ skill, flights }] for each pilot, or null if stopped
export async function flyCheck({ course, wing, difficulty, onProgress, isStopped }) {
  const frame = await openGame();
  try {
    const { flyCourse } = frame.contentWindow;
    const pilots = PILOT_SKILLS.map((p) => ({ skill: p.label, flights: [] }));
    const total = FLIGHTS * pilots.length;
    for (let i = 0; i < total; i++) {
      if (isStopped()) return null;
      const n = i % pilots.length;
      pilots[n].flights.push(flyCourse(course, wing, difficulty, n));
      onProgress((i + 1) / total);
      await breathe();
    }
    return isStopped() ? null : pilots;
  } finally {
    frame.remove();
  }
}

// --- Making sense of the flights
const ENDINGS = [
  [/SANK/, 'ran out of height'],
  [/MOUNTAIN/, 'flew into a ridge'],
  [/LIGHTNING/, 'hit by lightning'],
  [/DUST/, 'caught in a dust devil'],
  [/LAKE/, 'came down in a lake'],
  [/CLIFF/, 'ended back at the launch'],
  [/STILL FLYING/, 'still flying when time ran out'],
];

function tally(items) {
  const counts = new Map();
  for (const item of items) counts.set(item, (counts.get(item) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

// Where a flight ended, in terms of the ridges and lakes as they were on that flight
function placeOf(flight, course) {
  const marks = [
    ...flight.ridges.map((r, i) => ({ name: `Ridge ${i + 1}`, on: 'on', from: r.x - r.halfW, to: r.x + r.halfW })),
    ...course.lakes.map((l, i) => ({ name: `Lake ${i + 1}`, on: 'in', from: l.from, to: l.to })),
  ].sort((a, b) => a.from - b.from);
  const back = flight.leg === 'back' ? ' on the way back' : '';
  const at = marks.find((m) => flight.x >= m.from && flight.x <= m.to);
  if (at) return `${at.on} ${at.name}${back}`;
  const before = marks.filter((m) => m.to < flight.x).pop()?.name || 'the launch';
  const after = marks.find((m) => m.from > flight.x)?.name || (course.layout === 'return' ? 'the pylon' : 'the goal');
  return `between ${before} and ${after}${back}`;
}

function clock(seconds) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function summarise(pilots, course) {
  const rows = pilots.map(({ skill, flights }) => {
    const times = flights.filter((f) => f.finished).map((f) => f.time).sort((a, b) => a - b);
    const places = tally(flights.filter((f) => !f.finished).map((f) => placeOf(f, course)));
    return {
      skill,
      percent: Math.round((100 * times.length) / flights.length),
      time: times.length ? clock(times[times.length >> 1]) : '-',
      place: places.length ? `${places[0][0]} (${places[0][1]} of ${flights.length - times.length})` : '-',
    };
  });
  const failed = pilots.flatMap((p) => p.flights).filter((f) => !f.finished);
  const reasons = tally(failed.map((f) => ENDINGS.find(([test]) => test.test(f.reason))?.[1] || 'crashed'));
  const sport = rows[1].percent;
  const verdict =
    sport >= 75 ? 'An easy course' : sport >= 45 ? 'A moderate course' : sport >= 20 ? 'A hard course' : 'A very hard course';
  return {
    rows,
    failed,
    verdict: `${verdict}: ${rows.map((r) => `${r.skill[0]}${r.skill.slice(1).toLowerCase()} finishes ${r.percent}%`).join(', ')}.`,
    reasons: failed.length
      ? `Of the ${failed.length} flights that did not finish: ${reasons.map(([why, n]) => `${n} ${why}`).join(', ')}.`
      : 'Every flight finished.',
  };
}
