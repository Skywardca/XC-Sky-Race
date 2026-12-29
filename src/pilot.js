// Virtual pilot for 1P VS PILOT.
//
// It flies by pressing the same four keys as a player, with the same physics, and it only knows what a
// player in its seat would know:
//  - terrain, clouds and dust devils on its own screen
//  - thermals and sink on its screen when Vario Mode is off
//  - with Vario Mode on, only thermals marked by a bird on its screen, or lift it is flying through
//  - the HUD: wind here, height, distance to goal and where the lakes are
import {
  CLIFF_X,
  CLIFF_Y,
  GROUND_Y,
  MIN_FLIGHT_Y,
  SCREEN_W,
  getPolarSink,
  getRidgeEffectAt,
  getWindAt,
  sampleTerrainHeight,
} from './levels.js';

export const PILOT_SKILLS = [
  {
    id: 'club',
    label: 'CLUB',
    think: 0.6, // Seconds between decisions
    climbTo: 72, // Leaves a thermal at this height (smaller is higher)
    startGap: 26, // Only stops to climb when this far below climbTo
    turnAt: 13, // Distance past the core before turning back
    margin: 15, // Clearance wanted over ridges
    reserve: 108, // Height wanted at the edge of the screen before diving for speed
    heightError: 12, // Misjudgement of height
    stormLimit: 0.95, // Accepts this much predicted static charge
    usesRidge: false,
    memory: 6, // Seconds it remembers a thermal that has left the screen
  },
  {
    id: 'sport',
    label: 'SPORT',
    think: 0.45,
    climbTo: 66,
    startGap: 18,
    turnAt: 11,
    margin: 11,
    reserve: 94,
    heightError: 11,
    stormLimit: 0.85,
    usesRidge: true,
    memory: 12,
  },
  {
    id: 'comp',
    label: 'COMP',
    think: 0.12,
    climbTo: 50,
    startGap: 10,
    turnAt: 6,
    margin: 5,
    reserve: 85,
    heightError: 1,
    stormLimit: 0.95,
    usesRidge: true,
    memory: 16,
  },
];

const STEP = 0.12; // Seconds per step when imagining the flight ahead
const STORM_DARK = 0.6; // Clouds this dark look dangerous

export function createPilot(skillIdx) {
  return {
    skill: PILOT_SKILLS[skillIdx] || PILOT_SKILLS[1],
    keys: { left: false, right: false, up: false, down: false },
    clock: 0,
    thinkTimer: 0,
    error: 0,
    known: new Map(), // Thermals seen: thermal -> { x, width, seenAt }
    felt: null, // Lift found by feel when nothing marks it
    climbing: false,
    seeking: false, // Looking for height before carrying on
    seekFromX: 0,
    seekFromY: 0,
    seekTime: 0,
    toppedAt: -99, // When it last left a thermal as high as it could go
    patience: 0, // While above zero it presses on instead of waiting any longer
    seekHeight: false, // True when it needs height, false when it is only waiting for a storm
    seekDir: -1,
    wantFacing: 1,
  };
}

// The part of the world on the pilot's own screen
function getView(racer, level) {
  const left = Math.max(0, Math.min(level.length - SCREEN_W, racer.x - SCREEN_W * 0.42));
  return { left, right: left + SCREEN_W };
}

function lookAround(racer, level, varioMode) {
  const pilot = racer.ai;
  const view = getView(racer, level);
  const onScreen = (a, b) => b >= view.left && a <= view.right;

  const spotted = new Set();
  for (const th of level.thermals) {
    if (!th.visible || th.reveal < 0.15 || !onScreen(th.x, th.x + th.width)) continue;
    if (varioMode && !th.hasBird) continue;
    spotted.add(th);
    pilot.known.set(th, { x: th.x, width: th.width, seenAt: pilot.clock });
  }
  for (const [th, memory] of pilot.known) {
    if (spotted.has(th)) continue;
    const shouldBeVisible = onScreen(memory.x + 4, memory.x + memory.width - 4);
    if (shouldBeVisible || pilot.clock - memory.seenAt > pilot.skill.memory) pilot.known.delete(th);
  }

  // Unmarked lift can only be felt. Guess the core from where the lift began, then correct on leaving it
  const inUnmarkedLift = racer.activeThermal && !spotted.has(racer.activeThermal);
  if (inUnmarkedLift) {
    if (!pilot.felt || !pilot.felt.inside) {
      if (!pilot.felt || Math.abs(pilot.felt.center - racer.x) > 40) {
        pilot.felt = { edge: racer.x, center: racer.x + racer.facing * 16 };
      }
      pilot.felt.inside = true;
    }
    pilot.felt.at = pilot.clock;
  } else if (pilot.felt) {
    if (pilot.felt.inside && Math.abs(racer.x - pilot.felt.edge) > 20) {
      pilot.felt.center = (pilot.felt.edge + racer.x) / 2;
      pilot.felt.edge = racer.x;
    }
    pilot.felt.inside = false;
    if (pilot.clock - pilot.felt.at > 3) pilot.felt = null;
  }

  return {
    ...view,
    thermals: [
      ...[...pilot.known.values()].map((t) => ({ center: t.x + t.width / 2, half: t.width / 2 + 4 })),
      ...(pilot.felt ? [{ center: pilot.felt.center, half: 18 }] : []),
    ],
    sinks: varioMode ? [] : level.sinkZones.filter((s) => onScreen(s.x, s.x + s.width)),
    mountains: level.mountains.filter((m) => onScreen(m.x - m.halfW, m.x + m.halfW)),
    devils: level.dustDevils.filter((d) => onScreen(d.x - 8, d.x + 8)),
    storms: level.clouds.filter((c) => c.isStorm && c.darkness >= STORM_DARK && onScreen(c.x - 18, c.x + 18)),
    cumulus: level.clouds.filter((c) => !c.isStorm && (c.maturity ?? 1) >= 0.6 && onScreen(c.x - 18, c.x + 18)),
    wind: getWindAt(level, racer.x),
  };
}

// Imagine flying on in one direction, at trim or diving, using only what is in view
function imagine(racer, level, wing, seen, dir, dive, distance, height = racer.y) {
  let x = racer.x;
  let y = height;
  let boost = Math.max(0, racer.diveBoost);
  let charge = racer.staticCharge;
  let maxCharge = charge;
  let ridgeClearance = Infinity;
  // The HUD only shows the wind here, so assume it is the same everywhere
  const trimSink = getPolarSink(wing, wing.trimSpeed);
  const view = { ...level, mountains: seen.mountains, maxHeadwind: -seen.wind, maxTailwind: seen.wind };

  for (let t = 0; t < 40 && Math.abs(x - racer.x) < distance; t += STEP) {
    boost = dive ? Math.min(wing.maxDiveBoost, boost + 9.5 * STEP) : Math.max(0, boost - 6.5 * STEP);
    let vy = trimSink + (dive ? 4 + boost * 0.12 : 0) + getRidgeEffectAt(view, x, y);
    if (seen.thermals.some((th) => Math.abs(x - th.center) < th.half)) vy = -1.8;
    else if (seen.sinks.some((s) => x > s.x && x < s.x + s.width)) vy += 8.5;
    x += (dir * (wing.trimSpeed + boost) + seen.wind) * STEP;
    y = Math.max(MIN_FLIGHT_Y, y + vy * STEP);

    if (y <= CLIFF_Y && seen.storms.some((c) => Math.abs(x - c.x) <= c.width * 0.65)) {
      charge += STEP / level.chargeDuration;
    } else {
      charge = Math.max(0, charge - 0.85 * STEP);
    }
    maxCharge = Math.max(maxCharge, charge);

    const ground = sampleTerrainHeight(x, seen.mountains, level.cliffY);
    if (ground < GROUND_Y - 1) ridgeClearance = Math.min(ridgeClearance, ground - y - 5);
    if (y + 5 >= ground) {
      return { x, y, ridgeClearance: ground < GROUND_Y - 1 ? -1 : ridgeClearance, charge: maxCharge, down: true };
    }
    if (seen.devils.some((d) => Math.abs(x - d.x) < 17 && y >= GROUND_Y - d.height - 5)) {
      return { x, y, ridgeClearance: -1, charge: maxCharge, down: true };
    }
  }
  return { x, y, ridgeClearance, charge: maxCharge, down: false };
}

// Height lost per unit of distance at trim speed, in the wind the HUD shows here
function getGlideSlope(wing, wind, dir) {
  return getPolarSink(wing, wing.trimSpeed) / Math.max(4, wing.trimSpeed + wind * dir);
}

function decide(racer, level, wing, varioMode) {
  const pilot = racer.ai;
  const { skill, keys } = pilot;
  keys.up = keys.down = false;

  const seen = lookAround(racer, level, varioMode);
  const dir = racer.leg === 'back' ? -1 : 1;

  if (racer.finished) {
    // Race over: land in the field, or circle down between the finish pylon and the first ridge
    if (level.oneWay) pilot.wantFacing = 1;
    else if (racer.x < level.finishX + 30) pilot.wantFacing = 1;
    else if (racer.x > level.finishX + 260) pilot.wantFacing = -1;
    return;
  }

  pilot.error += ((Math.random() * 2 - 1) * skill.heightError - pilot.error) * 0.15;
  const y = racer.y + pilot.error;
  const slope = getGlideSlope(wing, seen.wind, dir);
  const remaining = dir > 0 ? level.pylonX - racer.x : racer.x - level.finishX;
  const ahead = Math.max(60, dir > 0 ? seen.right - racer.x : racer.x - seen.left);
  const reach = Math.min(ahead, remaining);
  const trim = imagine(racer, level, wing, seen, dir, false, reach, y);
  const dive = imagine(racer, level, wing, seen, dir, true, reach, y);
  const heightOf = (flight) => (flight.down ? 0 : GROUND_Y - flight.y);

  // Height wanted at the edge of the screen: enough for the unknown, or enough to glide home
  const beyond = remaining - reach;
  const finalLeg = level.oneWay || racer.leg === 'back';
  let wanted = skill.reserve;
  // With no lift in sight ahead, keep more height in hand
  if (skill.id !== 'club' && !seen.thermals.some((t) => (t.center - racer.x) * dir > 24)) wanted += 28;
  if (finalLeg) {
    const glideHome = beyond > 0 ? beyond * slope * 1.15 + 14 : 8;
    // Once the finish is within reach, do not waste the height that gets there
    if (glideHome < wanted || GROUND_Y - y > remaining * slope * 1.05 + 6) wanted = glideHome;
  }

  // Lakes show on the progress bar, so allow for the crossing in good time
  let lakeShort = false;
  for (const lake of level.lakes || []) {
    const near = dir > 0 ? lake.x0 : lake.x1;
    const far = dir > 0 ? lake.x1 : lake.x0;
    const toFar = (far - racer.x) * dir;
    const toNear = (near - racer.x) * dir;
    if (toFar <= 0 || toNear > 500) continue;
    const edge = racer.x + dir * reach;
    const waterLeft = Math.max(0, (far - edge) * dir);
    wanted = Math.max(wanted, waterLeft * slope * 1.12 + 12);
    if (toNear > 0 && toNear < 70) {
      const needed = toFar * slope * (1.06 + skill.margin * 0.006) + 6;
      // Having climbed as high as it can, there is nothing to gain by waiting any longer
      lakeShort = GROUND_Y - y < needed && pilot.clock - pilot.toppedAt > 25;
    }
  }

  const byDistance = (a, b) => Math.abs(a.center - racer.x) - Math.abs(b.center - racer.x);
  const thermalsAhead = seen.thermals.filter((t) => (t.center - racer.x) * dir > 24).sort(byDistance);
  const here = seen.thermals.filter((t) => Math.abs(t.center - racer.x) < t.half + 12).sort(byDistance)[0];

  // --- Already charging under a storm: leave by the quickest way
  if (racer.staticCharge > 0.15 && racer.y <= CLIFF_Y && seen.storms.length) {
    const onward = imagine(racer, level, wing, seen, racer.facing, true, 70);
    const back = imagine(racer, level, wing, seen, -racer.facing, true, 70);
    const risk = (f) => f.charge + (f.down ? 1 : 0);
    pilot.climbing = false;
    pilot.wantFacing = risk(back) + 0.25 < risk(onward) ? -racer.facing : racer.facing;
    keys.down = true;
    return;
  }

  // --- Climbing. Under a storm it is only safe to climb to a little below half height
  if (here) {
    const stormy = seen.storms.some((c) => Math.abs(c.x - here.center) < c.width * 0.65 + 22);
    const top = stormy ? CLIFF_Y + 24 : skill.climbTo;
    const canGlideHome = finalLeg && GROUND_Y - y > remaining * slope * 1.25 + 16 && !lakeShort;
    if (pilot.climbing) pilot.climbing = y > top && !canGlideHome;
    else pilot.climbing = y > top + (pilot.seeking ? 4 : skill.startGap) && !canGlideHome;
  } else {
    pilot.climbing = false;
  }
  if (y <= skill.climbTo + 2) pilot.toppedAt = pilot.clock;
  if (pilot.climbing) {
    const past = (racer.x - here.center) * racer.facing;
    const slopeAhead = sampleTerrainHeight(racer.x + racer.facing * 22, seen.mountains, level.cliffY);
    if (past > skill.turnAt || racer.y + 12 > slopeAhead) pilot.wantFacing = -racer.facing;
    else pilot.wantFacing = racer.facing;
    if (racer.diveBoost > 4 && skill.id !== 'club') keys.up = true; // Wash off speed to stay in the lift
    return;
  }

  // --- Is it safe to carry on?
  const nextThermal = thermalsAhead[0];
  const trimClears = trim.ridgeClearance >= skill.margin;
  const diveClears = dive.ridgeClearance >= skill.margin && !dive.down;
  const trimStormy = trim.charge >= skill.stormLimit;
  const diveStormy = dive.charge >= skill.stormLimit;
  const passable = (trimClears && !trimStormy) || (diveClears && !diveStormy);
  const height = GROUND_Y - y;
  const known = seen.thermals.slice().sort(byDistance);
  const thermalBehind = known.find((t) => (t.center - racer.x) * dir < -10);
  const lowAndBlind =
    height < 42 &&
    !nextThermal &&
    thermalBehind &&
    Math.abs(thermalBehind.center - racer.x) * getGlideSlope(wing, seen.wind, -dir) < height - 10 &&
    remaining * slope > height - 8;

  if (!pilot.seeking && pilot.patience <= 0 && (!passable || lakeShort || lowAndBlind)) {
    pilot.seeking = true;
    pilot.seekFromX = racer.x;
    pilot.seekFromY = y;
    pilot.seekTime = 0;
    pilot.seekHeight = (!trimClears && !diveClears) || lakeShort || lowAndBlind;
    pilot.seekDir = -dir;
  } else if (pilot.seeking) {
    // Carry on once there is comfortably enough height, or no longer any reason to wait
    const comfortable =
      ((trim.ridgeClearance >= skill.margin + 4 && !trimStormy) || (diveClears && !diveStormy)) && !lakeShort;
    // Having turned back for height, do not try again until some has been gained
    const gained = !pilot.seekHeight || y < pilot.seekFromY - 12 || y <= skill.climbTo + 6;
    if (comfortable && gained && !lowAndBlind) pilot.seeking = false;
    // Tired of waiting: go for it if the way is at least clear of rock
    if (pilot.seekTime > 60 && trim.ridgeClearance >= 3 && trim.charge < 1) {
      pilot.seeking = false;
      pilot.patience = 15;
    }
  }

  if (pilot.seeking) {
    const ridge = seen.mountains.find((m) => {
      const toPeak = (m.x - racer.x) * dir;
      return toPeak > 0 && toPeak < m.halfW + 50;
    });
    const target = known.find((t) => {
      const way = Math.sign(t.center - racer.x);
      const flight = imagine(racer, level, wing, seen, way, false, Math.abs(t.center - racer.x), y);
      return !flight.down;
    });
    // Lift often forms under a well grown cloud, so wait beneath one
    const cloud =
      skill.id !== 'club' &&
      seen.cumulus
        .filter((c) => Math.abs(c.x - racer.x) * slope < height - 12)
        .sort((a, b) => Math.abs(a.x - racer.x) - Math.abs(b.x - racer.x))[0];
    if (skill.usesRidge && ridge && seen.wind * dir >= 5) {
      // Beat back and forth close to the windward slope, where the lift is
      const toSlope = sampleTerrainHeight(racer.x + dir * 18, seen.mountains, level.cliffY) - racer.y;
      const aboveSlope = sampleTerrainHeight(racer.x, seen.mountains, level.cliffY) - racer.y;
      if (toSlope < 12 || (ridge.x - racer.x) * dir < 6) pilot.seekDir = -dir;
      else if (aboveSlope > 24) pilot.seekDir = dir;
    } else if (target && Math.abs(target.center - racer.x) > 6) {
      pilot.seekDir = Math.sign(target.center - racer.x);
    } else if (cloud) {
      pilot.seekDir = Math.abs(cloud.x - racer.x) > 14 ? Math.sign(cloud.x - racer.x) : racer.facing;
    } else {
      // Nothing known: search back a little way, then try again
      const back = (pilot.seekFromX - racer.x) * dir;
      if (back > 330) pilot.seekDir = dir;
      else if (back < 5) pilot.seekDir = -dir;
      if (racer.x < CLIFF_X + 60) pilot.seekDir = 1;
    }
    pilot.wantFacing = pilot.seekDir;
    return;
  }

  // --- Carry on, as fast as is sensible
  pilot.wantFacing = dir;
  if (!diveClears || diveStormy) return;
  // Through sinking air, flying faster can cost no more height than flying slowly
  const costsNothing = skill.id !== 'club' && dive.y <= trim.y + 3;
  if (trimStormy || costsNothing) {
    keys.down = true;
    return;
  }
  const spareAtEdge = heightOf(dive) >= wanted;
  let reachesThermal = false;
  if (nextThermal && skill.id !== 'club' && (nextThermal.center - racer.x) * dir < reach) {
    const run = imagine(racer, level, wing, seen, dir, true, (nextThermal.center - racer.x) * dir, y);
    // A thermal under a storm is only half as useful, so do not rely on it
    const stormy = seen.storms.some((c) => Math.abs(c.x - nextThermal.center) < c.width * 0.65 + 22);
    reachesThermal = !run.down && !stormy && heightOf(run) >= skill.margin * 2 + 30;
  }
  keys.down = spareAtEdge || reachesThermal;
}

// Called every physics step. Sets the pilot's keys and returns the way it wants to face.
export function updatePilot(racer, level, wing, varioMode, dt) {
  const pilot = racer.ai;
  pilot.clock += dt;
  pilot.patience = Math.max(0, pilot.patience - dt);
  if (pilot.seeking) pilot.seekTime += dt;
  pilot.thinkTimer -= dt;
  if (pilot.thinkTimer <= 0) {
    pilot.thinkTimer = pilot.skill.think * (0.8 + Math.random() * 0.4);
    decide(racer, level, wing, varioMode);
    // Never fly on into rising ground
    const groundAt = (d) => sampleTerrainHeight(racer.x + d, level.mountains, level.cliffY);
    if (racer.y + 9 > groundAt(pilot.wantFacing * 16) && groundAt(-pilot.wantFacing * 16) > groundAt(0)) {
      pilot.wantFacing = -pilot.wantFacing;
      pilot.keys.down = false;
    }
  }
  return pilot.wantFacing;
}
