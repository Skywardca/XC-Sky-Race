// Custom courses: file format, sensible limits, and the list kept in this browser.
// Shared by the game and the Workshop.
import { C64 } from './palette.js';
import { COURSES, WINGS } from './levels.js';
import { NAME_MAX, cleanName, sameName } from './gliders.js';

export { NAME_MAX };
export const COURSES_KEY = 'hangglider_courses';
const FILE_APP = 'XC Sky Race';
const FILE_TYPE = 'course';

const RIDGE_HALF_WIDTH = 93; // Widest a regular ridge can be, from its peak to its foot
const RIDGE_PEAK = 89; // Tallest a regular ridge can be
const TOWN_WIDTH = 166;
const CEILING = 145; // Highest a glider can fly above the ground

export const COURSE_LIMITS = {
  distance: [2000, 15000],
  maxWind: [0, 12],
  ridgeHeight: [40, 140], // Percent of a regular ridge
  ridgeWidth: [60, 160],
  ridges: 12,
  lakes: 3,
  towns: 6,
};

export const SCENERY = {
  desert: { label: 'Desert', scenery: 'mesas', horizonColor: C64.LIGHT_BLUE, farColor: C64.BROWN },
  valley: { label: 'Green valley', theme: 'valley', scenery: 'hills', horizonColor: C64.CYAN, farColor: C64.GREEN },
  alpine: { label: 'Alpine', theme: 'alpine', scenery: 'hills', horizonColor: C64.LIGHT_BLUE, farColor: C64.LIGHT_GREY },
};

// Thermals in the air at any time, and storm clouds, for each 1000 of course
export const THERMALS = {
  few: { label: 'Few', density: 0.8 },
  normal: { label: 'Normal', density: 1.2 },
  plenty: { label: 'Plenty', density: 2 },
  lots: { label: 'Lots', density: 3.2 },
};
export const STORMS = {
  none: { label: 'None', density: 0 },
  few: { label: 'Few', density: 0.5 },
  some: { label: 'Some', density: 1 },
  many: { label: 'Many', density: 1.6 },
};

// How far from its peak position a ridge can reach
export const ridgeReach = (ridge) => (RIDGE_HALF_WIDTH * ridge.width) / 100;
export const ridgePeak = (ridge) => (RIDGE_PEAK * ridge.height) / 100;
export const townSpan = (town) => ({ from: town.at, to: town.at + TOWN_WIDTH });

// Widest lake a wing can cross from full height against the wind, keeping some height in hand
function widestLake(wing, wind) {
  return (0.87 * CEILING * (wing.trimSpeed - wind)) / (wing.trimSpeed / wing.glideRatio);
}

// Checks a course. Returns { course, errors, warnings }; errors is empty when it can be flown
export function checkCourse(data) {
  const errors = [];
  const warnings = [];
  const src = data && typeof data === 'object' ? data : {};
  const int = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : NaN);
  const list = (v) => (Array.isArray(v) ? v.slice(0, 40).filter((i) => i && typeof i === 'object') : []);
  const oneOf = (v, options) => (Object.hasOwn(options, String(v)) ? String(v) : null);

  const course = {
    name: cleanName(src.name),
    scenery: oneOf(src.scenery, SCENERY),
    layout: src.layout === 'return' ? 'return' : src.layout === 'oneway' ? 'oneway' : null,
    distance: int(src.distance),
    highLaunch: src.highLaunch === true,
    maxWind: int(src.maxWind),
    thermals: oneOf(src.thermals, THERMALS),
    storms: oneOf(src.storms, STORMS),
    dustDevils: src.dustDevils === true,
    ridges: list(src.ridges)
      .map((r) => ({ from: int(r.from), to: int(r.to), height: int(r.height), width: int(r.width) }))
      .sort((a, b) => a.from - b.from),
    lakes: list(src.lakes)
      .map((l) => ({ from: int(l.from), to: int(l.to) }))
      .sort((a, b) => a.from - b.from),
    towns: list(src.towns)
      .map((t) => ({ at: int(t.at) }))
      .sort((a, b) => a.at - b.at),
  };
  const { ridges, lakes, towns, distance } = course;

  if (!course.name) errors.push('Give the course a name.');
  else if (COURSES.some((c) => sameName(c.label, course.name))) {
    errors.push(`"${course.name}" is already used by the game. Choose another name.`);
  }
  if (!course.scenery || !course.layout || !course.thermals || !course.storms) {
    errors.push('Some of the course settings are missing.');
  }
  const outside = (v, [lo, hi]) => !(v >= lo && v <= hi);
  const { distance: dLim, maxWind: wLim, ridgeHeight: hLim, ridgeWidth: rwLim } = COURSE_LIMITS;
  if (outside(distance, dLim)) {
    errors.push(`${course.layout === 'return' ? 'Distance to the pylon' : 'Distance to goal'} must be between ${dLim[0]} and ${dLim[1]}.`);
    return { course, errors, warnings };
  }
  if (outside(course.maxWind, wLim)) errors.push(`Strongest wind must be between ${wLim[0]} and ${wLim[1]} mph.`);
  if (ridges.length > COURSE_LIMITS.ridges) errors.push(`A course can have up to ${COURSE_LIMITS.ridges} ridges.`);
  if (lakes.length > COURSE_LIMITS.lakes) errors.push(`A course can have up to ${COURSE_LIMITS.lakes} lakes.`);
  if (towns.length > COURSE_LIMITS.towns) errors.push(`A course can have up to ${COURSE_LIMITS.towns} towns.`);

  const taken = []; // Ground already used, for finding overlaps
  ridges.forEach((r, i) => {
    const what = `Ridge ${i + 1}`;
    if (outside(r.height, hLim)) errors.push(`${what}: height must be between ${hLim[0]}% and ${hLim[1]}%.`);
    if (outside(r.width, rwLim)) errors.push(`${what}: width must be between ${rwLim[0]}% and ${rwLim[1]}%.`);
    if (!(r.to >= r.from)) {
      errors.push(`${what}: "to" must not be less than "from".`);
      return;
    }
    if (outside(r.height, hLim) || outside(r.width, rwLim)) return;
    const reach = Math.ceil(ridgeReach(r));
    const first = 150 + reach;
    const last = distance - 120 - reach;
    if (r.from < first) errors.push(`${what} is too close to the launch. It can start from ${first}.`);
    if (r.to > last) errors.push(`${what} is too close to the ${course.layout === 'return' ? 'pylon' : 'goal'}. It can go up to ${last}.`);
    taken.push({ what, from: r.from - reach, to: r.to + reach, ridge: r });
  });
  lakes.forEach((l, i) => {
    const what = `Lake ${i + 1}`;
    if (!(l.to - l.from >= 150)) {
      errors.push(`${what} must be at least 150 wide.`);
      return;
    }
    const last = distance - (course.layout === 'return' ? 600 : 150);
    const latest = last - (l.to - l.from);
    if (l.from < 1000) errors.push(`${what} is too close to the launch. It can start from 1000.`);
    if (l.to > last && latest < 1000) errors.push(`${what} is too wide for this course. Make it narrower or the course longer.`);
    else if (l.to > last) errors.push(`${what} is too close to the ${course.layout === 'return' ? 'pylon' : 'goal'}. At this width it can start no later than ${latest}.`);
    if (i > 0 && l.from - lakes[i - 1].to < 900) errors.push(`${what} must be at least 900 beyond the lake before it.`);
    const wind = Math.max(0, Math.min(12, course.maxWind || 0));
    const width = l.to - l.from;
    const hang = Math.floor(widestLake(WINGS.hang, wind) / 10) * 10;
    const para = Math.floor(widestLake(WINGS.para, wind) / 10) * 10;
    if (width > hang) errors.push(`${what} is too wide to glide across in a ${wind} mph headwind. Make it ${hang} or less, or lower the strongest wind.`);
    else if (width > para) warnings.push(`${what} may be too wide for a paraglider in a ${wind} mph headwind (up to ${para} is safe).`);
    taken.push({ what, from: l.from, to: l.to });
  });
  towns.forEach((t, i) => {
    const what = `Town ${i + 1}`;
    if (!(t.at >= 150 && t.at + TOWN_WIDTH <= distance - 60)) {
      errors.push(`${what} must be between 150 and ${distance - 60 - TOWN_WIDTH}.`);
      return;
    }
    taken.push({ what, ...townSpan(t) });
  });

  taken.sort((a, b) => a.from - b.from);
  for (let i = 0; i < taken.length; i++) {
    for (let j = i + 1; j < taken.length && taken[j].from < taken[i].to; j++) {
      const a = taken[i];
      const b = taken[j];
      if (a.ridge && b.ridge) {
        // Slopes may meet, but the peaks must stay apart and in order
        if (b.ridge.from - a.ridge.to < 100) errors.push(`${a.what} and ${b.what} can end up on top of each other. Leave at least 100 between them.`);
      } else {
        errors.push(`${a.what} and ${b.what} overlap.`);
      }
    }
  }

  const launchHeight = course.highLaunch ? 124 : 84;
  const firstRidge = ridges[0];
  if (!errors.length && firstRidge && launchHeight - firstRidge.from / 12 < ridgePeak(firstRidge)) {
    const quick = firstRidge.from < 600;
    if (quick) warnings.push('Ridge 1 is close to the launch and too high to clear without a climb first.');
  }
  return { course, errors, warnings };
}

// Turns a checked course into the settings buildLevel uses
export function makeCourseEntry(course) {
  const km = course.distance / 1000;
  const oneWay = course.layout === 'oneway';
  const { label, ...look } = SCENERY[course.scenery];
  const tier = Math.max(1, Math.min(8, Math.round(km / 1.8))); // Sets sink and dust devil counts
  const flying = THERMALS[course.thermals].density * km;
  const storms = STORMS[course.storms].density;
  return {
    id: `custom:${course.name}`,
    label: course.name.toUpperCase(),
    file: course,
    def: {
      ...look,
      name: course.name.toUpperCase(),
      tagline: oneWay ? 'STRAIGHT OUT TO GOAL' : 'OUT AROUND THE PYLON AND BACK',
      singleCourse: true,
      oneWay,
      goalX: course.distance,
      length: course.distance + (oneWay ? 500 : 100),
      cliffY: course.highLaunch ? 64 : undefined,
      maxHeadwind: course.maxWind,
      maxTailwind: course.maxWind,
      baseWindSpan: Math.max(1, Math.min(8, course.maxWind - 1)),
      mountainSpots: course.ridges.map((r) => [r.from, r.to, r.height / 100, r.width / 100]),
      lakes: course.lakes.length ? course.lakes.map((l) => ({ x0: l.from, x1: l.to })) : undefined,
      towns: course.towns.map((t) => ({ x0: t.at, x1: t.at + TOWN_WIDTH })),
      tier,
      cloudCount: Math.max(14, Math.round(course.distance / 190)),
      startThermals: Math.round(flying) - 5 - tier,
      extraThermals: Math.max(0, Math.round(flying * 1.35) - 9),
      thermalRate: Math.max(0.6, flying / 5.5),
      stormCount: Math.round(storms * km),
      noStorms: storms === 0,
      noDustDevils: !course.dustDevils,
      skyColor: C64.BLUE,
    },
  };
}

// Copies of the game's own courses, as starting points
export const COURSE_TEMPLATES = COURSES.filter((c) => c.def).map(({ label, def }) => {
  const km = (def.goalX || def.length - 100) / 1000;
  const nearest = (options, density) =>
    Object.keys(options).reduce((a, b) => (Math.abs(options[b].density - density) < Math.abs(options[a].density - density) ? b : a));
  return {
    label,
    course: {
      name: '',
      scenery: def.theme || 'desert',
      layout: def.oneWay ? 'oneway' : 'return',
      distance: Math.round(km * 1000),
      highLaunch: Boolean(def.cliffY),
      maxWind: def.maxHeadwind,
      thermals: nearest(THERMALS, (5 + def.tier + (def.startThermals || 0)) / km),
      storms: nearest(STORMS, def.stormCount / km),
      dustDevils: !def.noDustDevils,
      ridges: def.mountainSpots.map(([from, to, height, width = 1]) => ({
        from,
        to,
        height: Math.round(height * 100),
        width: Math.round(width * 100),
      })),
      lakes: (def.lakes || []).map((l) => ({ from: l.x0, to: l.x1 })),
      towns: (def.towns || []).map((t) => ({ at: t.x0 })),
    },
  };
});

export function toCourseText(course) {
  return `${JSON.stringify({ app: FILE_APP, type: FILE_TYPE, version: 1, ...course }, null, 2)}\n`;
}

export function toCourseFileName(course) {
  return `${course.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'course'}.course.json`;
}

// Reads the text of a course file. Returns { course, errors, warnings }
export function readCourseText(fileText) {
  const bad = (message) => ({ course: null, errors: [message], warnings: [] });
  let data;
  try {
    data = JSON.parse(fileText);
  } catch {
    return bad('This is not a course file.');
  }
  if (data?.app === FILE_APP && data.type === 'glider') return bad('This is a glider file. Import it with the GLIDERS button.');
  if (data?.app !== FILE_APP || data.type !== FILE_TYPE) return bad('This is not an XC Sky Race course file.');
  if (data.version !== 1) return bad('This course file was made by a newer version of the game.');
  return checkCourse(data);
}

// The courses saved in this browser. Anything damaged is left out
export function loadCourses() {
  try {
    const list = JSON.parse(localStorage.getItem(COURSES_KEY) || '[]');
    if (!Array.isArray(list)) return [];
    return list.map((c) => checkCourse(c)).filter((r) => r.errors.length === 0).map((r) => r.course);
  } catch {
    return [];
  }
}

function store(list) {
  try {
    localStorage.setItem(COURSES_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

// Adds a course, replacing any other with the same name. Returns false if the browser would not save it
export function saveCourse(course) {
  const list = loadCourses().filter((c) => !sameName(c.name, course.name));
  list.push(course);
  list.sort((a, b) => a.name.localeCompare(b.name));
  return store(list);
}

export function removeCourse(name) {
  return store(loadCourses().filter((c) => !sameName(c.name, name)));
}
