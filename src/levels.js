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

// Flight characteristics per wing. Speeds are in MPH. Still-air sink rate = trimSpeed / glideRatio.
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
// A parabola whose best glide is exactly glideRatio at trimSpeed and which reaches
// topSpeedSink at top speed. Minimum sink falls a little below trim speed.
export function getPolarSink(wing, airspeed) {
  const dv = airspeed - wing.trimSpeed;
  const topSpeed = wing.trimSpeed + wing.maxDiveBoost;
  const curve = (wing.topSpeedSink - topSpeed / wing.glideRatio) / wing.maxDiveBoost ** 2;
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

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildLevel(levelIndex, diff = DIFFICULTIES[1]) {
  const baseDef = LEVELS[levelIndex % LEVELS.length];
  const extra = Math.max(0, levelIndex - 2);
  const def = {
    ...baseDef,
    id: levelIndex + 1,
    length: Math.min(4800, baseDef.length + extra * 300),
    stormCount: baseDef.stormCount + Math.min(6, extra),
    mountainCount: Math.min(4, baseDef.mountainCount + Math.floor(extra / 2)),
    chargeDuration: 1.8,
    baseSink: 2.08,
  };
  const rng = Math.random;

  const goalX = def.length - 120;
  const goalWidth = 80;
  const finishX = CLIFF_X + 36;

  // Clouds are all at the same height at the top (CLOUD_Y); include a "cloud street" and random storm clouds
  const clouds = [];
  const totalClouds = 14 + levelIndex * 2;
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
  const stormTarget = Math.max(2, Math.min(candidateIndices.length, def.stormCount + diff.stormDelta));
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
  const windSpeed = 2 + Math.floor(rng() * 8); // 2 to 9
  const windX = windDir * windSpeed;
  const windSeed = rng() * Math.PI * 2;

  // 1 or 2 desert mountains at random positions along the course
  const mountains = [];
  const mCount = def.mountainCount || 1;
  const mSpan = goalX - CLIFF_X - 460;
  for (let i = 0; i < mCount; i++) {
    const segStart = CLIFF_X + 260 + (i / mCount) * mSpan;
    const mx = Math.round(segStart + rng() * (mSpan / mCount) * 0.75);
    mountains.push({
      x: mx,
      halfW: 74 + Math.floor(rng() * 20),
      peakY: 112 - Math.floor(rng() * 14),
    });
  }

  return {
    ...def,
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
    pylonX: goalX + 20,
  };
}

export function getWindAt(level, x) {
  const base = level.windX || 0;
  const seed = level.windSeed || 0;
  const gust = Math.round(Math.sin(x * 0.0045 + seed) * 4);
  return Math.max(-12, Math.min(12, base + gust));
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

export function sampleTerrainHeight(x, mountains = []) {
  if (x <= CLIFF_X) return CLIFF_Y;
  if (x < CLIFF_X + 16) {
    const t = (x - CLIFF_X) / 16;
    return CLIFF_Y + (GROUND_Y - CLIFF_Y) * t;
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
