import { C64 } from './palette.js';

export const SCREEN_W = 320;
export const SCREEN_H = 200;
export const HUD_H = 22;
export const GROUND_Y = SCREEN_H - 12; // 188: flat red desert very close to bottom
export const CLIFF_X = 48;
export const CLIFF_Y = 104; // Halfway up the playfield
export const CLOUD_Y = HUD_H + 15; // Uniform cloud ceiling at the top
export const MIN_FLIGHT_Y = CLOUD_Y + 6; // Cannot fly above the clouds

export const DIFFICULTIES = [
  {
    id: 'easy',
    label: 'EASY',
    sinkMultiplier: 0.78,
    sinkZoneDelta: -1,
    stormDelta: -2,
    initialThermalsDelta: 2,
    maxThermals: 11,
    thermalIntervalMin: 2.5,
  },
  {
    id: 'medium',
    label: 'MEDIUM',
    sinkMultiplier: 1.0,
    sinkZoneDelta: 0,
    stormDelta: 0,
    initialThermalsDelta: 0,
    maxThermals: 9,
    thermalIntervalMin: 3.5,
  },
  {
    id: 'hard',
    label: 'HARD',
    sinkMultiplier: 1.25,
    sinkZoneDelta: 2,
    stormDelta: 3,
    initialThermalsDelta: -2,
    maxThermals: 6,
    thermalIntervalMin: 5.0,
  },
];

// Flight characteristics per wing. Speeds are in MPH. Best glide is at trimSpeed unless
// bestGlideSpeed is given (custom gliders).
export const WINGS = {
  hang: {
    trimSpeed: 25, // Hands-off airspeed (AS on the HUD)
    glideRatio: 12, // Best glide 12:1
    maxDiveBoost: 24, // Extra airspeed in a full dive (top speed 49)
    topSpeedSink: 8.9, // Set Speed controls: sink rate when holding top speed
    stallSpeed: 18,
    stallTime: 2.5, // Seconds of held flare to slow from trim speed to a stall
    buffetBoost: -5, // Wing shakes as a stall warning at this speed below trim
    thermalClimb: 1.0, // Multiplier on thermal lift
    stallRecovery: 1.0, // Seconds of nose-drop after a stall
    stallDrop: 13.7, // Sink rate during that nose-drop
  },
  para: {
    trimSpeed: 19,
    glideRatio: 10, // Best glide 10:1
    maxDiveBoost: 14, // Top speed 33
    topSpeedSink: 7.6,
    stallSpeed: 15,
    stallTime: 2.5,
    buffetBoost: -2.9,
    thermalClimb: 1.1,
    stallRecovery: 1.5,
    stallDrop: 18,
  },
};

// Speed polar for Set Speed controls: still-air sink rate at a steady airspeed.
// A parabola whose best glide is exactly glideRatio at best glide speed and which reaches
// topSpeedSink at top speed. Minimum sink falls a little below trim speed.
export function getPolarSink(wing, airspeed) {
  const bestSpeed = wing.bestGlideSpeed ?? wing.trimSpeed;
  const dv = airspeed - bestSpeed;
  const topSpeed = wing.trimSpeed + wing.maxDiveBoost;
  const curve = (wing.topSpeedSink - topSpeed / wing.glideRatio) / (topSpeed - bestSpeed) ** 2;
  return airspeed / wing.glideRatio + curve * dv * dv;
}

export const LEVELS = [
  {
    id: 1,
    name: 'RED DESERT',
    scenery: 'dunes',
    length: 2400,
    skyColor: C64.BLUE,
    horizonColor: C64.LIGHT_BLUE,
    farColor: C64.BROWN,
    baseSink: 2.08,
    windX: 6,
    stormCount: 4,
    mountainCount: 1,
    chargeDuration: 1.8,
  },
  {
    id: 2,
    name: 'SCORCHED FLATS',
    scenery: 'mesas',
    length: 2900,
    skyColor: C64.BLUE,
    horizonColor: C64.PURPLE,
    farColor: C64.ORANGE,
    baseSink: 2.08,
    windX: -5,
    stormCount: 6,
    mountainCount: 2,
    chargeDuration: 1.8,
  },
  {
    id: 3,
    name: 'SOLAR CANYON',
    scenery: 'mesas',
    length: 3400,
    skyColor: C64.BLUE,
    horizonColor: C64.CYAN,
    farColor: C64.BROWN,
    baseSink: 2.08,
    windX: 9,
    stormCount: 8,
    mountainCount: 2,
    chargeDuration: 1.8,
  },
];

// Courses offered on the menu. 'race' is the original LEVELS series; the others are single courses.
export const COURSES = [
  { id: 'race', label: 'DESERT RACE' },
  {
    id: 'desert',
    label: 'DESERT DISTANCE',
    def: {
      name: 'DESERT DISTANCE',
      tagline: 'STRAIGHT OUT TO GOAL',
      scenery: 'mesas',
      singleCourse: true,
      oneWay: true,
      goalX: 9000,
      length: 9500,
      maxHeadwind: 6,
      mountainSpots: [
        [900, 1400, 1],
        [2600, 3200, 0.75],
        [4500, 5200, 1],
        [6700, 7400, 0.75],
      ],
      tier: 5,
      cloudCount: 42,
      extraThermals: 4,
      thermalRate: 1.3, // Thermals are further apart than on the lake course
      stormCount: 9,
      skyColor: C64.BLUE,
      horizonColor: C64.LIGHT_BLUE,
      farColor: C64.BROWN,
    },
  },
  {
    id: 'lake',
    label: 'LAKE CROSSING',
    def: {
      name: 'LAKE CROSSING',
      tagline: 'STRAIGHT OUT TO GOAL, OVER THE LAKE',
      theme: 'valley',
      scenery: 'hills',
      singleCourse: true,
      oneWay: true, // Straight out: the finish is a goal line, with no return leg
      goalX: 8000,
      length: 8500, // Leaves a landing field beyond the goal
      lakes: [{ x0: 5300, x1: 6100 }], // No thermals, sink or storms over water
      towns: [{ x0: 5120, x1: 5286 }], // Scenery only, on the near shore
      maxHeadwind: 6, // A stronger headwind could make the lake uncrossable on a paraglider
      // Range each ridge can appear in, then its height and width compared with a regular ridge
      mountainSpots: [
        [650, 1000, 1],
        [1700, 2150, 0.75],
        [2950, 3400, 1],
        [4100, 4500, 0.75],
      ],
      tier: 5, // Sets hazard and thermal counts, as the course number does in the desert series
      cloudCount: 42,
      extraThermals: 7,
      thermalRate: 1.7, // New thermals form this much faster, to suit the longer course
      stormCount: 9,
      noDustDevils: true,
      skyColor: C64.BLUE,
      horizonColor: C64.CYAN,
      farColor: C64.GREEN,
    },
  },
  {
    id: 'alpine',
    label: 'ALPINE RIDGE',
    def: {
      name: 'ALPINE RIDGE',
      tagline: 'OUT AROUND THE PYLON AND BACK',
      theme: 'alpine',
      scenery: 'hills',
      singleCourse: true,
      cliffY: 64, // High launch
      length: 4120,
      maxHeadwind: 7, // The wind is against you on one leg or the other
      maxTailwind: 7,
      mountainSpots: [
        [650, 900, 0.9],
        [1400, 1700, 1.25, 1.25],
        [2250, 2500, 0.8],
        [3050, 3350, 1.25, 1.25],
      ],
      towns: [{ x0: 1930, x1: 2096 }],
      tier: 3,
      cloudCount: 24,
      startThermals: 5, // Added to the usual number at launch
      extraThermals: 8,
      thermalRate: 2.4,
      stormCount: 2,
      noDustDevils: true,
      skyColor: C64.BLUE,
      horizonColor: C64.LIGHT_BLUE,
      farColor: C64.LIGHT_GREY,
    },
  },
  {
    id: 'tour',
    label: 'ALPINE GRAND TOUR',
    def: {
      name: 'ALPINE GRAND TOUR',
      tagline: 'STRAIGHT OUT TO GOAL',
      theme: 'alpine',
      scenery: 'hills',
      singleCourse: true,
      oneWay: true,
      cliffY: 64,
      goalX: 10000,
      length: 10500,
      lakes: [{ x0: 4700, x1: 5600 }],
      towns: [
        { x0: 4520, x1: 4686 },
        { x0: 9560, x1: 9726 },
      ],
      maxHeadwind: 5, // Wider lake than Lake Crossing, so a lighter headwind limit
      mountainSpots: [
        [750, 1050, 0.9],
        [1800, 2200, 1.25, 1.25],
        [3200, 3600, 0.8],
        [6500, 6900, 1.25, 1.25],
        [8000, 8500, 0.9],
      ],
      tier: 5,
      cloudCount: 52,
      startThermals: 10,
      extraThermals: 15,
      thermalRate: 3.6,
      stormCount: 10,
      noDustDevils: true,
      skyColor: C64.BLUE,
      horizonColor: C64.LIGHT_BLUE,
      farColor: C64.LIGHT_GREY,
    },
  },
];

// True when x is over a lake, or within margin of its shore
export function isOverWater(level, x, margin = 0) {
  return (level.lakes || []).some((l) => x > l.x0 - margin && x < l.x1 + margin);
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildLevel(levelIndex, diff = DIFFICULTIES[1], course = COURSES[0], rng = Math.random) {
  const single = course.def;
  const baseDef = single || LEVELS[levelIndex % LEVELS.length];
  const extra = single ? 0 : Math.max(0, levelIndex - 2);
  const def = {
    ...baseDef,
    id: levelIndex + 1,
    tier: single ? single.tier : levelIndex,
    length: single ? single.length : Math.min(4800, baseDef.length + extra * 300),
    stormCount: baseDef.stormCount + Math.min(6, extra),
    mountainCount: Math.min(4, baseDef.mountainCount + Math.floor(extra / 2)),
    chargeDuration: 1.8,
    baseSink: 2.08,
  };

  const goalX = def.oneWay ? def.goalX : def.length - 120;
  const goalWidth = 80;
  const finishX = CLIFF_X + 36;

  // Clouds are all at the same height at the top (CLOUD_Y); include a "cloud street" and random storm clouds
  const clouds = [];
  const totalClouds = def.cloudCount ?? 14 + levelIndex * 2;
  const spacing = (goalX - 110) / totalClouds;

  // Pick a 3-cloud "cloud street" cluster somewhere along the middle of the course
  const streetStartIdx = 2 + Math.floor(rng() * Math.max(2, totalClouds - 6));
  const streetSet = new Set([streetStartIdx, streetStartIdx + 1, streetStartIdx + 2]);
  const streetAnchorX = 110 + streetStartIdx * spacing;

  // Pick random cloud indices for storm clouds (skipping index 0 and cloud street)
  const candidateIndices = [];
  for (let i = 1; i < totalClouds; i++) {
    if (!streetSet.has(i)) candidateIndices.push(i);
  }
  for (let i = candidateIndices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidateIndices[i], candidateIndices[j]] = [candidateIndices[j], candidateIndices[i]];
  }
  const stormTarget = def.noStorms
    ? 0
    : Math.max(2, Math.min(candidateIndices.length, def.stormCount + diff.stormDelta));
  const stormSet = new Set(candidateIndices.slice(0, stormTarget));

  for (let i = 0; i < totalClouds; i++) {
    const inStreet = streetSet.has(i);
    const streetOffset = (i - streetStartIdx) * 68;
    const cx = inStreet
      ? streetAnchorX + streetOffset
      : 110 + i * spacing + (rng() - 0.5) * spacing * 0.65;
    const isStorm = stormSet.has(i);
    const phase = rng() * Math.PI * 2;
    clouds.push({
      x: Math.round(Math.min(goalX - 30, Math.max(95, cx))),
      y: CLOUD_Y,
      width: (inStreet ? 38 : 34) + Math.floor(rng() * 12),
      height: 14,
      speedX: (rng() - 0.5) * 3.5,
      isStorm,
      inStreet,
      darkness: isStorm ? rng() * 0.25 : 0,
      maturity: inStreet ? 0.9 : 0.4 + rng() * 0.6,
      cycleSpeed: isStorm ? 0.08 + rng() * 0.06 : 0.035 + rng() * 0.025,
      phase,
      dangerRadius: 36,
    });
  }

  // Random base wind direction and speed + deterministic spatial variation seed
  const windDir = rng() < 0.5 ? -1 : 1;
  // 2 to 9, or 2 to 5 in a direction the course limits
  const windLimit = windDir < 0 ? def.maxHeadwind : def.maxTailwind;
  const windSpeed = 2 + Math.floor(rng() * (def.baseWindSpan ?? (windLimit ? 4 : 8)));
  const windX = windDir * windSpeed;
  const windSeed = rng() * Math.PI * 2;

  // 1 or 2 desert mountains at random positions along the course
  const mountains = [];
  const mCount = def.mountainSpots ? def.mountainSpots.length : def.mountainCount || 1;
  const mSpan = goalX - CLIFF_X - 460;
  for (let i = 0; i < mCount; i++) {
    const segStart = CLIFF_X + 260 + (i / mCount) * mSpan;
    const spot = def.mountainSpots?.[i];
    const mx = Math.round(
      spot ? spot[0] + rng() * (spot[1] - spot[0]) : segStart + rng() * (mSpan / mCount) * 0.75
    );
    mountains.push({
      x: mx,
      halfW: Math.round((74 + Math.floor(rng() * 20)) * (spot?.[3] ?? 1)),
      peakY: Math.round(GROUND_Y - (GROUND_Y - 112 + Math.floor(rng() * 14)) * (spot?.[2] ?? 1)),
      high: (spot?.[2] ?? 1) > 1,
    });
  }

  // One dependable thermal somewhere in the last 500 before each lake, and on the far side too
  // when the course comes back
  const lakes = def.lakes?.map((l) => ({
    ...l,
    thermalX: Math.round(l.x0 - 130 - rng() * 365),
    ...(def.oneWay ? {} : { farThermalX: Math.round(l.x1 + 92 + rng() * 365) }),
  }));

  return {
    ...def,
    cliffY: def.cliffY ?? CLIFF_Y,
    lakes,
    baseSink: 2.08,
    windX,
    windSeed,
    clouds,
    mountains,
    thermals: [], // Spawned dynamically with pre-spawn whoosh
    dustDevils: [], // Swirling desert floor hazards
    sinkZones: [], // Downward sink columns
    finishX,
    goalX,
    goalWidth,
    goalY: GROUND_Y,
    pylonX: def.oneWay ? goalX : goalX + 20, // Turn pylon, or the goal line on a straight-out course
  };
}

export function getWindAt(level, x) {
  const base = level.windX || 0;
  const seed = level.windSeed || 0;
  const gust = Math.round(Math.sin(x * 0.0045 + seed) * 4);
  return Math.max(-(level.maxHeadwind ?? 12), Math.min(level.maxTailwind ?? 12, base + gust));
}

export function getRidgeEffectAt(level, x, y) {
  if (!level.mountains || level.mountains.length === 0) return 0;
  for (const m of level.mountains) {
    const dx = x - m.x;
    if (Math.abs(dx) > m.halfW) continue;
    const slopeY = GROUND_Y - (GROUND_Y - m.peakY) * (1 - Math.abs(dx) / m.halfW);
    const heightAboveSlope = slopeY - y;
    // Lift/rotor envelope extends from slope up to ~38px above the ridge
    if (heightAboveSlope < 0 || heightAboveSlope > 44 || y < m.peakY - 34) continue;

    const wind = getWindAt(level, m.x);
    if (Math.abs(wind) < 1) continue;

    const isWindward = (wind > 0 && dx <= 0) || (wind < 0 && dx >= 0);
    const prox = Math.max(0, 1 - heightAboveSlope / 46);
    const slopeStrength = 0.5 + 0.5 * (1 - Math.abs(dx) / m.halfW);
    if (isWindward) {
      // Gentle updraft (negative vy) on windward slope to help clear the ridge
      return -(2.1 + Math.abs(wind) * 0.95) * prox * slopeStrength;
    }
    // Mild leeward sink (positive vy) on downwind slope
    return (0.9 + Math.abs(wind) * 0.4) * prox * slopeStrength;
  }
  return 0;
}

export function sampleTerrainHeight(x, mountains = [], cliffY = CLIFF_Y) {
  if (x <= CLIFF_X) return cliffY;
  if (x < CLIFF_X + 16) {
    const t = (x - CLIFF_X) / 16;
    return cliffY + (GROUND_Y - cliffY) * t;
  }
  let h = GROUND_Y;
  for (const m of mountains) {
    const dist = Math.abs(x - m.x);
    if (dist < m.halfW) {
      const t = 1 - dist / m.halfW;
      const my = GROUND_Y - (GROUND_Y - m.peakY) * t;
      if (my < h) h = my;
    }
  }
  return h;
}
