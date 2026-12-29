// Custom gliders: file format, realistic limits, and the list kept in this browser.
// Shared by the game and the Workshop.
import { WINGS, getPolarSink } from './levels.js';

export const FPM_PER_MPH = 88; // Feet per minute of sink in 1 MPH
export const MS_PER_MPH = 0.44704;
export const KMH_PER_MPH = 1.609344;
export const NAME_MAX = 20;
export const GLIDERS_KEY = 'hangglider_gliders';
const FILE_APP = 'XC Sky Race';
const FILE_TYPE = 'glider';

// Lowest and highest figures accepted for each kind of wing. Speeds in MPH
export const GLIDER_LIMITS = {
  hang: { label: 'Hang glider', stall: [13, 26], trim: [15, 45], best: [17, 42], ratio: [6, 20], top: [28, 85] },
  para: { label: 'Paraglider', stall: [11, 20], trim: [13, 36], best: [15, 34], ratio: [5, 14], top: [20, 48] },
};

export const BUILT_IN_GLIDERS = [fromSpecs('Hang glider', 'hang'), fromSpecs('Paraglider', 'para')];

function fromSpecs(name, wing) {
  const w = WINGS[wing];
  return {
    name,
    wing,
    stallMph: w.stallSpeed,
    trimMph: w.trimSpeed,
    bestGlideMph: w.trimSpeed,
    bestGlideRatio: w.glideRatio,
    topMph: w.trimSpeed + w.maxDiveBoost,
    topSinkFpm: Math.round(w.topSpeedSink * FPM_PER_MPH),
  };
}

export function cleanName(name) {
  return String(name ?? '')
    .replace(/[^A-Za-z0-9 .,+\-/()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
}

export const mphText = {
  speed: (mph) => `${Math.round(mph * 10) / 10} mph`,
  sink: (fpm) => `${Math.round(fpm)} ft/min`,
};

// Checks a glider. Returns { glider, errors }; errors is empty when it can be flown
export function checkGlider(data, text = mphText) {
  const errors = [];
  const src = data && typeof data === 'object' ? data : {};
  const wing = src.wing === 'para' ? 'para' : src.wing === 'hang' ? 'hang' : null;
  const name = cleanName(src.name);
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
  const glider = {
    name,
    wing,
    stallMph: num(src.stallMph),
    // Gliders made before trim speed was added trim at best glide speed
    trimMph: num(src.trimMph === undefined ? src.bestGlideMph : src.trimMph),
    bestGlideMph: num(src.bestGlideMph),
    bestGlideRatio: num(src.bestGlideRatio),
    topMph: num(src.topMph),
    topSinkFpm: num(src.topSinkFpm),
  };

  if (!name) errors.push('Give the glider a name.');
  else if (BUILT_IN_GLIDERS.some((g) => g.name.toLowerCase() === name.toLowerCase())) {
    errors.push(`"${name}" is already used by the game. Choose another name.`);
  }
  if (!wing) {
    errors.push('Choose hang glider or paraglider.');
    return { glider, errors };
  }

  const lim = GLIDER_LIMITS[wing];
  const kind = lim.label.toLowerCase();
  const inRange = (value, [lo, hi], what, show) => {
    if (value >= lo - 0.05 && value <= hi + 0.05) return true;
    errors.push(`${what} for a ${kind} must be between ${show(lo)} and ${show(hi)}.`);
    return false;
  };
  const ratioText = (r) => `${r}:1`;
  const ok = [
    inRange(glider.stallMph, lim.stall, 'Stall speed', text.speed),
    inRange(glider.trimMph, lim.trim, 'Trim speed', text.speed),
    inRange(glider.bestGlideMph, lim.best, 'Best glide speed', text.speed),
    inRange(glider.bestGlideRatio, lim.ratio, 'Best glide ratio', ratioText),
    inRange(glider.topMph, lim.top, 'Top speed', text.speed),
  ].every(Boolean);
  if (!ok) return { glider, errors };

  if (glider.bestGlideMph < glider.stallMph + 2) {
    errors.push(`Best glide speed must be at least ${text.speed(2)} above stall speed.`);
  }
  if (glider.trimMph < glider.stallMph + 2) {
    errors.push(`Trim speed must be at least ${text.speed(2)} above stall speed.`);
  }
  if (glider.topMph < glider.trimMph + 4) {
    errors.push(`Top speed must be at least ${text.speed(4)} above trim speed.`);
  }
  if (glider.topMph < glider.bestGlideMph + 4) {
    errors.push(`Top speed must be at least ${text.speed(4)} above best glide speed.`);
  }
  if (errors.length) return { glider, errors };

  // At top speed a wing must glide worse than its best, but not fall out of the sky
  const least = (glider.topMph / (glider.bestGlideRatio * 0.92)) * FPM_PER_MPH;
  const most = (glider.topMph / 2) * FPM_PER_MPH;
  if (!(glider.topSinkFpm >= least - 1 && glider.topSinkFpm <= most + 1)) {
    errors.push(`Sink at top speed must be between ${text.sink(least)} and ${text.sink(most)} for these figures.`);
    return { glider, errors };
  }
  const specs = makeWingSpecs(glider);
  if (getPolarSink(specs, specs.stallSpeed) > 2 * getPolarSink(specs, specs.bestGlideSpeed)) {
    errors.push(
      'These figures make the wing sink too fast near the stall. Lower the sink at top speed, or raise the top speed or stall speed.'
    );
  }
  return { glider, errors };
}

// Turns a checked glider into the flight figures the game uses
export function makeWingSpecs(glider) {
  const base = WINGS[glider.wing];
  const slowRange = glider.trimMph - glider.stallMph;
  return {
    ...base, // Stall recovery, thermal climb and handling come from the kind of wing
    trimSpeed: glider.trimMph,
    bestGlideSpeed: glider.bestGlideMph,
    glideRatio: glider.bestGlideRatio,
    maxDiveBoost: glider.topMph - glider.trimMph,
    topSpeedSink: glider.topSinkFpm / FPM_PER_MPH,
    stallSpeed: glider.stallMph,
    buffetBoost: -0.72 * slowRange,
  };
}

export function toFileText(glider) {
  const round = (v) => Math.round(v * 100) / 100;
  return `${JSON.stringify(
    {
      app: FILE_APP,
      type: FILE_TYPE,
      version: 1,
      name: glider.name,
      wing: glider.wing,
      stallMph: round(glider.stallMph),
      trimMph: round(glider.trimMph),
      bestGlideMph: round(glider.bestGlideMph),
      bestGlideRatio: round(glider.bestGlideRatio),
      topMph: round(glider.topMph),
      topSinkFpm: round(glider.topSinkFpm),
    },
    null,
    2
  )}\n`;
}

export function toFileName(glider) {
  return `${glider.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'glider'}.glider.json`;
}

// Reads the text of a glider file. Returns { glider, errors }
export function readFileText(fileText, text = mphText) {
  let data;
  try {
    data = JSON.parse(fileText);
  } catch {
    return { glider: null, errors: ['This is not a glider file.'] };
  }
  if (!data || data.app !== FILE_APP || data.type !== FILE_TYPE) {
    return { glider: null, errors: ['This is not an XC Sky Race glider file.'] };
  }
  if (data.version !== 1) {
    return { glider: null, errors: ['This glider file was made by a newer version of the game.'] };
  }
  return checkGlider(data, text);
}

// The gliders saved in this browser. Anything damaged is left out
export function loadGliders() {
  try {
    const list = JSON.parse(localStorage.getItem(GLIDERS_KEY) || '[]');
    if (!Array.isArray(list)) return [];
    return list.map((g) => checkGlider(g)).filter((r) => r.errors.length === 0).map((r) => r.glider);
  } catch {
    return [];
  }
}

function store(list) {
  try {
    localStorage.setItem(GLIDERS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

// Adds a glider, replacing any other with the same name. Returns false if the browser would not save it
export function saveGlider(glider) {
  const list = loadGliders().filter((g) => !sameName(g.name, glider.name));
  list.push(glider);
  list.sort((a, b) => a.name.localeCompare(b.name));
  return store(list);
}

export function removeGlider(name) {
  return store(loadGliders().filter((g) => !sameName(g.name, name)));
}
