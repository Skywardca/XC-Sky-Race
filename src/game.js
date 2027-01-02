import { C64, drawPixelText } from './palette.js';
import { sidAudio } from './audio.js?v=vario';
import { netManager } from './net.js';
import {
  DIFFICULTIES,
  LEVELS,
  COURSES as BUILT_IN_COURSES,
  WINGS,
  SCREEN_W,
  SCREEN_H,
  HUD_H,
  GROUND_Y,
  CLIFF_X,
  CLIFF_Y,
  MIN_FLIGHT_Y,
  buildLevel,
  isOverWater,
  getPolarSink,
  getWindAt,
  getRidgeEffectAt,
  sampleTerrainHeight,
} from './levels.js';
import { GLIDERS_KEY, loadGliders, makeWingSpecs, readFileText, removeGlider, saveGlider, sameName } from './gliders.js';
import { COURSES_KEY, checkCourse, loadCourses, makeCourseEntry, readCourseText, removeCourse, saveCourse } from './courses.js';
import { PILOT_SKILLS, createPilot, updatePilot } from './pilot.js';
import {
  drawBackground,
  drawTerrain,
  drawWaterOverlay,
  drawRidgeWisps,
  drawThermals,
  drawThermalBirds,
  drawSinkZones,
  drawDustDevils,
  drawClouds,
  drawLightningBolt,
  drawImpactPuffs,
  drawWreckage,
  drawGlider,
} from './sprites.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const btnStart = document.getElementById('btn-start');
const btnPause = document.getElementById('btn-pause');
const btnMenu = document.getElementById('btn-menu');
const btnGfx = document.getElementById('btn-gfx');
const btnWing = document.getElementById('btn-wing');
const btnUnits = document.getElementById('btn-units');
const btnSound = document.getElementById('btn-sound');
const btnFull = document.getElementById('btn-full');
const gameFrame = document.querySelector('.c64-bezel');
const srStatus = document.getElementById('sr-status');
const touchLeft = document.getElementById('touch-left');
const touchRight = document.getElementById('touch-right');
const touchUp = document.getElementById('touch-up');
const touchDown = document.getElementById('touch-down');
const touchAction = document.getElementById('touch-action');
const netDialog = document.getElementById('net-dialog');
const btnNetHost = document.getElementById('btn-net-host');
const btnNetJoin = document.getElementById('btn-net-join');
const btnNetCancel = document.getElementById('btn-net-cancel');
const netCodeInput = document.getElementById('net-code-input');
const netStatus = document.getElementById('net-status');
const netChat = document.getElementById('net-chat');
const netChatLog = document.getElementById('net-chat-log');
const netChatForm = document.getElementById('net-chat-form');
const netChatInput = document.getElementById('net-chat-input');
const netReadyYou = document.getElementById('net-ready-you');
const netReadyOther = document.getElementById('net-ready-other');
const guideDialog = document.getElementById('guide-dialog');
const btnGuideClose = document.getElementById('btn-guide-close');
const btnGuideCloseTop = document.getElementById('btn-guide-close-top');

const HIGH_SCORE_KEY = 'hangglider_c64_highscore';
const WING_KEY = 'hangglider_wing';
const UNITS_KEY = 'hangglider_units';
const CONTROLS_KEY = 'hangglider_controls';
const KMH_PER_MPH = 1.609344;

const ALL_GAME_MODES = [
  { id: '1p_time', label: '1P ELAPSED TIME', mobile: true },
  { id: '1p_ai', label: '1P VS PILOT', mobile: true },
  { id: 'net_2p', label: 'NETWORK 2P RACE', mobile: true },
  { id: '2p_sim', label: '2P SIMULTANEOUS', mobile: false },
  { id: '2p_turn', label: '2P TURN MATCH-UP', mobile: false },
];

function isMobileDevice() {
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  );
}

function getAvailableModes() {
  return isMobileDevice() ? ALL_GAME_MODES.filter((m) => m.mobile) : ALL_GAME_MODES;
}

const p1Keys = { left: false, right: false, up: false, down: false };
const p2Keys = { left: false, right: false, up: false, down: false };

let state = 'title'; // 'title' | 'playing' | 'paused' | 'turn_handoff' | 'flight_summary' | 'level_clear' | 'game_over' | 'victory'
let selectedModeIdx = 0;
let menuFocusIdx = 0; // 0..modes.length-1 = modes, +0 = VARIO, +1 = DIFFICULTY, +2 = SERIES, +3 = CONTROLS, +4 = COURSE, +5 = PILOT
const SETTING_ROWS = 6;
let selectedDiffIdx = 1; // 0: EASY, 1: MEDIUM, 2: HARD
let gameMode = ALL_GAME_MODES[0].id;
let pilotSkillIdx = 1; // Index into PILOT_SKILLS
let pilotScore = { you: 0, pilot: 0 }; // Courses won in this series
let fastForward = false; // Playing out the rest of the pilot's flight at once, in silence
let pilotResult = null; // { title, color, lines } for the last race against the pilot
let varioMode = false;
let varioBeepTimer = 0;
let endlessMode = false; // false: 3-race competition (default), true: endless courses
let graphicsStyle = 'modern'; // 'modern' | 'c64'

// Modern graphics are drawn at the size they are shown, so they stay sharp on a big screen
function applyCanvasResolution() {
  const shown = (canvas.clientWidth * (window.devicePixelRatio || 1)) / SCREEN_W;
  const scale = graphicsStyle === 'modern' ? Math.max(3, Math.min(6, Math.ceil(shown - 0.1))) : 1;
  if (canvas.width !== SCREEN_W * scale || canvas.height !== SCREEN_H * scale) {
    canvas.width = SCREEN_W * scale;
    canvas.height = SCREEN_H * scale;
  }
  canvas.style.imageRendering = graphicsStyle === 'modern' ? 'auto' : 'pixelated';
}

function toggleGraphicsStyle() {
  graphicsStyle = graphicsStyle === 'modern' ? 'c64' : 'modern';
  applyCanvasResolution();
  if (btnGfx) {
    btnGfx.setAttribute('aria-pressed', String(graphicsStyle === 'c64'));
    btnGfx.textContent = graphicsStyle === 'modern' ? 'GFX: MODERN' : 'GFX: RETRO';
  }
  announce(`Graphics style set to ${graphicsStyle === 'modern' ? 'modern' : 'retro'}.`);
}

applyCanvasResolution();
new ResizeObserver(() => {
  applyCanvasResolution();
  render();
}).observe(canvas);

function updateFullButton() {
  const isFull = Boolean(document.fullscreenElement) || gameFrame.classList.contains('fill-window');
  btnFull.setAttribute('aria-pressed', String(isFull));
  btnFull.textContent = isFull ? 'EXIT FULL SCREEN' : 'FULL SCREEN';
}

// Where the browser refuses full screen, fill its window instead
async function toggleFullScreen() {
  canvas.focus();
  if (document.fullscreenElement) {
    await document.exitFullscreen();
  } else if (!gameFrame.classList.toggle('fill-window')) {
    updateFullButton();
    return;
  } else {
    updateFullButton();
    try {
      await gameFrame.requestFullscreen();
      gameFrame.classList.remove('fill-window');
    } catch {
      // Stay filling the window
    }
  }
  updateFullButton();
}

document.addEventListener('fullscreenchange', updateFullButton);

// Selected wing. Its look and flight physics lock in at launch.
// A wing is 'hang', 'para' (WINGS in levels.js) or 'custom:' and the name of a custom glider
const CUSTOM = 'custom:';
const customWings = new Map(); // Wing id -> { name, kind, specs }. Kept after removal in case one is still flying
let customIds = []; // Custom gliders that can be chosen now
let wingType = 'hang';
let remoteWingType = 'hang'; // Network opponent's kind of wing: 'hang' | 'para'

function refreshCustomGliders() {
  customIds = loadGliders().map((g) => {
    const id = CUSTOM + g.name;
    customWings.set(id, { name: g.name, kind: g.wing, specs: makeWingSpecs(g) });
    return id;
  });
}

function getWingLabel(id) {
  return customWings.get(id)?.name || (id === 'para' ? 'Paraglider' : 'Hang glider');
}

// 'hang' or 'para': decides how the wing is drawn
function getWingKind(id) {
  return customWings.get(id)?.kind || (id === 'para' ? 'para' : 'hang');
}

function getWingChoices() {
  return ['hang', 'para', ...customIds];
}

function updateWingButton() {
  if (!btnWing) return;
  btnWing.textContent = `WING: ${getWingLabel(wingType).toUpperCase()}`;
}

function selectWing(id) {
  wingType = getWingChoices().includes(id) ? id : 'hang';
  updateWingButton();
  try {
    localStorage.setItem(WING_KEY, wingType);
  } catch {
    // Ignore storage errors
  }
  const wingLabel = getWingLabel(wingType);
  const localRacer = getLocalRacer();
  if ((state === 'playing' || state === 'paused') && localRacer.state !== 'ready') {
    if (localRacer.wing !== wingType) showBanner(`NEXT LAUNCH: ${wingLabel}`, 2.0);
    announce(`Wing changes to ${wingLabel} at next launch.`);
  } else {
    announce(`Wing set to ${wingLabel}.`);
  }
}

function toggleWingType() {
  const choices = getWingChoices();
  selectWing(choices[(choices.indexOf(wingType) + 1) % choices.length]);
  canvas.focus();
}

function getLocalRacer() {
  return gameMode === 'net_2p' && netManager.role === 'guest' ? racer2 : glider;
}

// True when a second glider shares the sky
function hasSecondGlider() {
  return gameMode === '2p_sim' || gameMode === 'net_2p' || gameMode === '1p_ai';
}

// Sounds made by the virtual pilot are only heard when it is close by
function isHeard(racer) {
  return !racer.ai || (!fastForward && Math.abs(racer.x - glider.x) < 180);
}

// Distance flown along the course
function getProgress(racer) {
  const out = level.pylonX - CLIFF_X;
  const total = level.oneWay ? out : out + level.pylonX - level.finishX;
  if (racer.finished) return total;
  const flown = racer.leg === 'back' ? out + level.pylonX - racer.x : racer.x - CLIFF_X;
  return Math.max(0, Math.min(total, flown));
}

function getWingFor(racer) {
  if (gameMode === 'net_2p' && racer !== getLocalRacer()) return remoteWingType;
  return racer.wing || wingType;
}

function getWingSpecs(racer) {
  const id = getWingFor(racer);
  return customWings.get(id)?.specs || WINGS[id] || WINGS.hang;
}

function getAirspeed(racer) {
  const w = getWingSpecs(racer);
  return Math.max(w.stallSpeed, w.trimSpeed + racer.diveBoost);
}

refreshCustomGliders();
{
  const saved = localStorage.getItem(WING_KEY);
  if (getWingChoices().includes(saved)) wingType = saved;
}
updateWingButton();

// 'classic': speed returns to trim when Up/Down is released. 'set': speed holds where you leave it
let controlMode = localStorage.getItem(CONTROLS_KEY) === 'set' ? 'set' : 'classic';

function toggleControlMode() {
  controlMode = controlMode === 'set' ? 'classic' : 'set';
  try {
    localStorage.setItem(CONTROLS_KEY, controlMode);
  } catch {
    // Ignore storage errors
  }
  announce(`Controls: ${controlMode === 'set' ? 'set speed' : 'classic'}.`);
}

// Set Speed handling
const TAP_HOLD_DELAY = 0.25; // Seconds before a held key starts changing speed steadily
const SET_SPEED_RATE = 18; // MPH per second while a key is held, above trim speed
const ZOOM_ENERGY = 0.019; // Height traded per MPH of speed gained or lost, times airspeed

// Moves the racer's airspeed towards the speed the pilot has set. Returns the acceleration (MPH/s)
function updateSetSpeed(racer, ctrlKeys, wing, slowRange, dt) {
  // Both keys together return to trim; ignore the keys until both are released
  if (ctrlKeys.up && ctrlKeys.down) {
    racer.setBoost = 0;
    racer.speedKeyLock = true;
  } else if (!ctrlKeys.up && !ctrlKeys.down) {
    racer.speedKeyLock = false;
  }
  const dir = racer.speedKeyLock ? 0 : (ctrlKeys.down ? 1 : 0) - (ctrlKeys.up ? 1 : 0);
  if (dir !== racer.speedKeyDir) {
    racer.speedKeyDir = dir;
    racer.speedKeyHold = 0;
  } else if (dir !== 0) {
    racer.speedKeyHold += dt;
    if (racer.speedKeyHold > TAP_HOLD_DELAY) {
      const slowSide = racer.setBoost < 0 || (racer.setBoost === 0 && dir < 0);
      const rate = slowSide ? (2 * slowRange) / wing.stallTime : SET_SPEED_RATE;
      racer.setBoost += dir * rate * dt;
    }
  }

  // Turning inside a thermal returns to trim speed; flying straight through does not
  if (racer.activeThermal && racer.turnTimer > 0) {
    racer.setBoost = 0;
  }
  racer.setBoost = Math.max(-slowRange, Math.min(wing.maxDiveBoost, racer.setBoost));

  const accel = Math.max(-20, Math.min(20, (racer.setBoost - racer.diveBoost) * 6));
  racer.diveBoost += accel * dt;

  // Nose attitude follows the speed being flown
  const attitude = racer.diveBoost >= 0 ? racer.diveBoost / wing.maxDiveBoost : racer.diveBoost / slowRange;
  racer.pitch += (attitude - racer.pitch) * Math.min(1, dt * 5.5);
  return accel;
}

// Each key press changes the set speed by 1 MPH. Handled per press so quick taps are never missed
function tapSetSpeed(racer, dir) {
  if (controlMode !== 'set' || state !== 'playing' || racer.state !== 'flying' || racer.stallTimer > 0) return;
  racer.setBoost = Math.round(racer.setBoost) + dir;
}

function returnToTrim(racer) {
  if (controlMode === 'set' && state === 'playing' && racer.state === 'flying') racer.setBoost = 0;
}

// Speed units are display only: the game always simulates in MPH
let speedUnits = localStorage.getItem(UNITS_KEY) === 'kmh' ? 'kmh' : 'mph'; // 'mph' | 'kmh'

function updateUnitsButton() {
  if (!btnUnits) return;
  const label = speedUnits === 'kmh' ? 'KM/H' : 'MPH';
  btnUnits.setAttribute('aria-label', `Speed units: ${label}`);
  btnUnits.textContent = label;
}

function toggleSpeedUnits() {
  speedUnits = speedUnits === 'kmh' ? 'mph' : 'kmh';
  updateUnitsButton();
  try {
    localStorage.setItem(UNITS_KEY, speedUnits);
  } catch {
    // Ignore storage errors
  }
  announce(`Speeds shown in ${speedUnits === 'kmh' ? 'kilometres' : 'miles'} per hour.`);
  canvas.focus();
}

function formatSpeed(mph) {
  const value = Math.round(Math.abs(mph) * (speedUnits === 'kmh' ? KMH_PER_MPH : 1));
  return String(value).padStart(2, '0');
}

updateUnitsButton();

function getDifficulty() {
  return DIFFICULTIES[selectedDiffIdx % DIFFICULTIES.length];
}
let courseList = [...BUILT_IN_COURSES, ...loadCourses().map(makeCourseEntry)]; // The game's courses, then custom ones
let courseIdx = 0; // Index into courseList; 0 is the original desert series
let hostCourse = null; // Custom course sent by the host of a network race
let levelIndex = 0;

function makeLevel(index) {
  const joined = gameMode === 'net_2p' && netManager.role === 'guest';
  return buildLevel(index, getDifficulty(), (joined && hostCourse) || courseList[courseIdx]);
}

function getLandingHint() {
  return level.oneWay ? 'LAND IN THE FIELD' : 'LAND ON GROUND OR CLIFF';
}

function getCompleteTitle() {
  return level.oneWay ? 'GOAL REACHED!' : 'COURSE COMPLETE!';
}

let level = makeLevel(0);
let score = 0;
let highScore = Number(localStorage.getItem(HIGH_SCORE_KEY) || 0);
let lives = 3;
let camX = 0;
let elapsed = 0;
let elapsedTime = 0;
let stateTimer = 0;
let lightningFlash = 0;
let activeBolt = null;
let staticBeepTimer = 0;
let thermalSpawnTimer = 2.0;
let bannerMsg = '';
let bannerTimer = 0;
let lastAnnouncement = '';
let summaryTitle = '';
let summaryColor = C64.YELLOW;
let summaryReason = '';
let netSyncTimer = 0;
let netSyncCount = 0;
const THERMAL_SYNC_EVERY = 3; // Thermals are most of the data, so only every third update carries them
let spectateTimer = 0;
let impactPuffs = [];

// 2P Turn Match-Up state
let turnPlayer = 1;
let p1TurnTime = null;
let p2TurnTime = null;
let matchWinnerText = '';
let raceWinner = 0; // 0: none yet, 1: P1, 2: P2
let matchWins = [0, 0]; // Two-player races won in this series
let matchResult = null; // The last two-player race: { winner (0 is a tie), finished, time, notes, wins }

function createRacer(offsetX = -2) {
  return {
    x: CLIFF_X + offsetX,
    y: level.cliffY - 6,
    vx: 0,
    vy: 0,
    facing: 1,
    pitch: 0,
    diveBoost: 0,
    stallTimer: 0,
    turnTimer: 0,
    thermalBoost: 0,
    thermalCombo: 0,
    staticCharge: 0,
    cloudCharges: new Map(),
    leg: 'out',
    state: 'ready', // 'ready' | 'flying' | 'falling' | 'crashing' | 'landed' | 'crashed'
    endReason: '',
    crashTimer: 0,
    finished: false,
    finishTime: null,
    maxReachX: CLIFF_X + offsetX,
    wing: null, // Wing id, set at launch
    setBoost: 0, // Set Speed controls: chosen speed relative to trim
    speedKeyDir: 0,
    speedKeyHold: 0,
    speedKeyLock: false,
    lakeWarned: '', // The last lake crossing announced
    ai: null, // Virtual pilot state, when one is flying this glider
    bestProgress: 0,
    activeThermal: null,
    activeSink: null,
  };
}

const glider = createRacer(-2);
const racer2 = createRacer(-8); // Used for P2 in 2p_sim and net_2p

function announce(msg) {
  if (msg !== lastAnnouncement) {
    lastAnnouncement = msg;
    srStatus.textContent = msg;
  }
}

function showBanner(msg, duration = 2.2) {
  bannerMsg = msg;
  bannerTimer = duration;
}

function formatTime(secs) {
  if (secs == null) return 'DNF';
  const total = Math.floor(secs);
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function createThermalAt(tx, strength = 11, width = 34, immediate = false) {
  return {
    x: Math.round(tx),
    width,
    bottomY: Math.round(sampleTerrainHeight(tx, level.mountains, level.cliffY)) - 2,
    topY: MIN_FLIGHT_Y,
    strength,
    phase: Math.random() * Math.PI * 2,
    whooshDelay: immediate ? 0 : 1.15,
    visible: immediate,
    reveal: immediate ? 1 : 0,
    life: 22 + Math.random() * 8,
    hasBird: Math.random() < 0.5,
    birdPhase: Math.random() * Math.PI * 2,
    birdAlt: 0.2 + Math.random() * 0.55,
  };
}

function clearOfSinkZone(tx, width, minX, maxX) {
  for (const sz of level.sinkZones) {
    if (tx + width > sz.x - 8 && tx < sz.x + sz.width + 8) {
      const leftOpt = sz.x - width - 10;
      const rightOpt = sz.x + sz.width + 10;
      if (leftOpt >= minX) return leftOpt;
      if (rightOpt + width <= maxX) return rightOpt;
      return null;
    }
  }
  return tx;
}

function seedThermalsForLevel() {
  const diff = getDifficulty();
  const usableMin = CLIFF_X + 75;
  const usableMax = level.pylonX - 65;
  const usableSpan = usableMax - usableMin;

  // Seed thermals: prioritize cloud street, then other mature clouds (~75%), plus ~25% blue thermals
  level.thermals = [];
  const targetCount = Math.max(2, 5 + level.tier + (level.startThermals || 0) + diff.initialThermalsDelta);
  const eligibleClouds = level.clouds
    .filter((c) => !isOverWater(level, c.x, 30))
    .filter((c) => c.x >= usableMin && c.x <= usableMax && (c.isStorm || c.inStreet || (c.maturity ?? 1) >= 0.55))
    .sort((a, b) => (b.inStreet ? 1 : 0) - (a.inStreet ? 1 : 0) || Math.random() - 0.5);

  const cloudThermalTarget = Math.min(eligibleClouds.length, Math.max(3, Math.round(targetCount * 0.78)));
  for (let i = 0; i < cloudThermalTarget; i++) {
    const cloud = eligibleClouds[i];
    const thWidth = cloud.isStorm ? 38 : 34;
    const tx = clearOfSinkZone(cloud.x - thWidth * 0.5, thWidth, usableMin, usableMax);
    if (tx == null) continue;
    const str = cloud.isStorm ? 16.5 : cloud.inStreet ? 12.5 : 11;
    level.thermals.push(createThermalAt(tx, str, thWidth, true));
  }

  // Add remaining as open-sky "blue thermals" (capped attempts to prevent infinite loop)
  let attempts = 0;
  while (level.thermals.length < targetCount && attempts < 60) {
    attempts += 1;
    const rawX = usableMin + Math.random() * usableSpan;
    const underCloud = level.clouds.some((c) => Math.abs(c.x - (rawX + 17)) < 26);
    if (underCloud && attempts < 40) continue;
    if (isOverWater(level, rawX + 17, 30)) continue;
    const tx = clearOfSinkZone(rawX, 34, usableMin, usableMax);
    if (tx == null) continue;
    level.thermals.push(createThermalAt(tx, 11, 34, true));
  }

  // The dependable thermal in the approach to each lake
  for (const lake of level.lakes || []) {
    for (const x of [lake.thermalX, lake.farThermalX]) {
      if (x === undefined) continue;
      const shore = createThermalAt(x, 12.5, 38, true);
      shore.anchored = true;
      shore.hasBird = true;
      level.thermals.push(shore);
    }
  }
}

function seedHazards() {
  const diff = getDifficulty();
  const usableMin = CLIFF_X + 75;
  const usableMax = level.pylonX - 65;
  const usableSpan = usableMax - usableMin;

  // Random sink zones (scaled by difficulty)
  level.sinkZones = [];
  const sinkCount = Math.max(1, 2 + level.tier + diff.sinkZoneDelta);
  for (let i = 0; i < sinkCount; i++) {
    const segStart = usableMin + (i / sinkCount) * usableSpan;
    let sx = segStart + Math.random() * (usableSpan / sinkCount) * 0.75;
    // Keep sink away from lakes and the dependable thermal before them
    for (const lake of level.lakes || []) {
      const nearThermal = [lake.thermalX, lake.farThermalX].some((t) => sx + 28 > t - 20 && sx < t + 58);
      const nearWater = sx + 28 > lake.x0 - 40 && sx < lake.x1 + 60;
      if (nearThermal || nearWater) sx = lake.x0 - 560 - Math.random() * 250;
    }
    level.sinkZones.push({
      x: Math.round(sx),
      width: 28,
      topY: MIN_FLIGHT_Y + 6,
      bottomY: GROUND_Y - 8,
      strength: 8.5 * diff.sinkMultiplier,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // Random swirling desert dust devils (avoiding mountains)
  level.dustDevils = [];
  const devilCount = level.noDustDevils ? 0 : 2 + level.tier;
  for (let i = 0; i < devilCount; i++) {
    const segStart = usableMin + (i / devilCount) * usableSpan;
    let dx = segStart + Math.random() * (usableSpan / devilCount) * 0.8;
    if (level.mountains) {
      for (const m of level.mountains) {
        if (Math.abs(dx - m.x) < m.halfW + 14) {
          dx = m.x + m.halfW + 22;
        }
      }
    }
    level.dustDevils.push({
      x: Math.round(Math.min(usableMax, dx)),
      height: 36,
      phase: Math.random() * Math.PI * 2,
    });
  }

  seedThermalsForLevel();
}

function resetRacer(racer, offsetX) {
  Object.assign(racer, createRacer(offsetX));
}

function resetAllRacers() {
  resetRacer(glider, -2);
  resetRacer(racer2, -8);
  p1Keys.left = p1Keys.right = p1Keys.up = p1Keys.down = false;
  p2Keys.left = p2Keys.right = p2Keys.up = p2Keys.down = false;
  raceWinner = 0;
  camX = 0;
  spectateTimer = 0;
  varioBeepTimer = 0;
  activeBolt = null;
  lightningFlash = 0;
  bannerTimer = 0;
  impactPuffs = [];
}

function spawnImpactPuffs(x, y, water = false) {
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI * Math.random();
    const spd = 8 + Math.random() * 18;
    const maxLife = 0.45 + Math.random() * 0.3;
    impactPuffs.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y - Math.random() * 3,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 4,
      r: 2 + Math.random() * 2.5,
      life: maxLife,
      maxLife,
      water,
    });
  }
}

function splashDown(racer) {
  racer.y = GROUND_Y + 2;
  racer.vx = 0;
  racer.vy = 0;
  racer.state = 'crashing';
  racer.crashTimer = 0.9;
  racer.endReason = racer.endReason || 'CAME DOWN IN THE LAKE!';
  spawnImpactPuffs(racer.x, GROUND_Y - 1, true);
  spawnImpactPuffs(racer.x, GROUND_Y - 3, true);
  if (isHeard(racer)) sidAudio.playNoise(0.6, 1400, 0.4, 0, 'lowpass');
}

function startNewGame() {
  // Only the host can start a network race
  if (gameMode === 'net_2p' && netManager.role === 'guest' && netManager.isConnected()) return;

  sidAudio.ensureContext();
  sidAudio.stopTitleMusic();
  const modes = getAvailableModes();
  const modeObj = modes[selectedModeIdx % modes.length];
  gameMode = modeObj.id;

  if (gameMode === 'net_2p' && !netManager.isConnected()) {
    if (netDialog && !netDialog.open) {
      netStatus.textContent = 'CHOOSE HOST OR ENTER CODE';
      netStatus.classList.remove('is-error');
      netDialog.showModal();
    }
    return;
  }

  if (gameMode !== 'net_2p' && netManager.isConnected()) {
    netManager.cleanup();
  }

  levelIndex = 0;
  score = 0;
  lives = 3;
  elapsedTime = 0;
  turnPlayer = 1;
  p1TurnTime = null;
  p2TurnTime = null;
  matchWinnerText = '';
  matchWins = [0, 0];
  matchResult = null;
  pilotScore = { you: 0, pilot: 0 };
  pilotResult = null;
  level = makeLevel(levelIndex);
  seedHazards();
  thermalSpawnTimer = 2.0;
  resetAllRacers();
  state = 'playing';
  btnPause.setAttribute('aria-pressed', 'false');
  btnPause.textContent = 'PAUSE';
  if (gameMode === 'net_2p' && netManager.role === 'host') {
    netManager.send({
      t: 'init',
      step: startReadyStep(),
      lvl: levelIndex,
      vario: varioMode,
      diffIdx: selectedDiffIdx,
      endless: endlessMode,
      course: courseList[courseIdx].id,
      courseFile: courseList[courseIdx].file,
      baseSink: level.baseSink,
      wind: level.windX,
      windSeed: level.windSeed,
      clouds: level.clouds,
      mountains: level.mountains,
      lakes: level.lakes,
      sinkZones: level.sinkZones,
      dustDevils: level.dustDevils,
      thermals: level.thermals,
    });
  }
  announce(`Started ${modeObj.label}. Press Space to launch.`);
  canvas.focus();
}

function startNextLevel() {
  levelIndex += 1;
  if (level.singleCourse || (!endlessMode && levelIndex >= LEVELS.length)) {
    state = 'victory';
    stateTimer = 0;
    if (gameMode === 'net_2p' && netManager.role === 'host') {
      netManager.send({ t: 'victory', step: startReadyStep() });
    }
    announce(
      matchResult
        ? `${getMatchTitle()} ${getMatchLines()[0].text}`
        : level.singleCourse
        ? `${getCompleteTitle()} ${level.name}. Elapsed Time ${formatTime(elapsedTime)}.`
        : `Champion! 3-race series complete! Elapsed Time ${formatTime(elapsedTime)}.`
    );
    return;
  }
  level = makeLevel(levelIndex);
  seedHazards();
  thermalSpawnTimer = 2.0;
  resetAllRacers();
  state = 'playing';
  if (gameMode === 'net_2p' && netManager.role === 'host') {
    netManager.send({
      t: 'init',
      step: startReadyStep(),
      lvl: levelIndex,
      vario: varioMode,
      diffIdx: selectedDiffIdx,
      endless: endlessMode,
      course: courseList[courseIdx].id,
      courseFile: courseList[courseIdx].file,
      baseSink: level.baseSink,
      wind: level.windX,
      windSeed: level.windSeed,
      clouds: level.clouds,
      mountains: level.mountains,
      lakes: level.lakes,
      sinkZones: level.sinkZones,
      dustDevils: level.dustDevils,
      thermals: level.thermals,
    });
  }
  announce(`Course ${level.id}: ${level.name}. Press Space to launch.`);
}

function launchRacers() {
  if (state !== 'playing' || glider.state !== 'ready') return;
  if (gameMode === 'net_2p' && netManager.role === 'guest') return;

  const startX = CLIFF_X + 6;
  glider.wing = wingType;
  if (gameMode === '2p_sim' || gameMode === '1p_ai') racer2.wing = wingType;
  if (gameMode === '1p_ai') racer2.ai = createPilot(pilotSkillIdx);
  const startVx = getWingSpecs(glider).trimSpeed - 1 + getWindAt(level, startX);

  glider.state = 'flying';
  glider.x = startX;
  glider.y = level.cliffY - 9;
  glider.vx = startVx;
  glider.vy = -4;

  if (hasSecondGlider()) {
    racer2.state = 'flying';
    racer2.x = CLIFF_X + 4;
    racer2.y = level.cliffY - 12;
    racer2.vx = startVx;
    racer2.vy = -3;
  }

  if (gameMode === 'net_2p' && netManager.role === 'host') {
    netManager.send({ t: 'launch', wind: level.windX, windSeed: level.windSeed, clouds: level.clouds });
  }

  sidAudio.playTurn();
  const target = level.oneWay ? 'GOAL' : 'PYLON';
  showBanner(
    gameMode === '2p_turn'
      ? `PLAYER ${turnPlayer}: GO FOR ${target}!`
      : level.oneWay
        ? 'RACE TO GOAL!'
        : 'RACE TO THE TURN PYLON!',
    2.0
  );
  announce('Launched!');
}

let pausedByOther = false;
let remotePauseMs = -Infinity; // When the other player last paused or resumed a network race

function showPauseButton() {
  btnPause.setAttribute('aria-pressed', String(state === 'paused'));
  btnPause.textContent = state === 'paused' ? 'RESUME' : 'PAUSE';
}

function setPaused(on, byOther = false) {
  if (on ? state !== 'playing' || glider.state === 'ready' : state !== 'paused') return false;
  state = on ? 'paused' : 'playing';
  pausedByOther = byOther;
  showPauseButton();
  announce(`${byOther ? 'The other pilot' : 'Game'} ${on ? 'paused' : 'resumed'}${byOther ? ' the race' : ''}.`);
  if (!on) canvas.focus();
  return true;
}

// In a network race either player can pause or resume, for both
function togglePause() {
  // Both reaching for the key at once must not undo each other
  if (gameMode === 'net_2p' && performance.now() - remotePauseMs < 600) return;
  const on = state !== 'paused';
  if (setPaused(on) && gameMode === 'net_2p') netManager.send({ t: 'pause', on });
}

function receivePause(on) {
  if (!setPaused(on, true)) return;
  remotePauseMs = performance.now();
  sidAudio.playTurn();
  if (!on) showBanner('OTHER PILOT RESUMED', 1.5);
}

// Show the chosen course behind the menu
function previewCourse() {
  level = makeLevel(0);
  if (level.lakes) camX = level.lakes[0].x0 - 200;
  else {
    const ridge = level.singleCourse && (level.mountains[1] || level.mountains[0]);
    camX = ridge ? Math.max(0, ridge.x - 60) : 0;
  }
}

function returnToMenu() {
  if (netManager.isConnected()) {
    netManager.cleanup();
  }
  if (netDialog && netDialog.open) {
    netDialog.close();
  }
  p1Keys.left = p1Keys.right = p1Keys.up = p1Keys.down = false;
  p2Keys.left = p2Keys.right = p2Keys.up = p2Keys.down = false;
  btnPause.setAttribute('aria-pressed', 'false');
  btnPause.textContent = 'PAUSE';
  state = 'title';
  previewCourse();
  sidAudio.startTitleMusic();
  announce('Main menu. Select a game mode.');
  canvas.focus();
}

function toggleMute() {
  const nextMuted = !sidAudio.muted;
  sidAudio.setMuted(nextMuted);
  btnSound.setAttribute('aria-pressed', String(nextMuted));
  btnSound.textContent = nextMuted ? 'SOUND: OFF' : 'SOUND: ON';
  if (!nextMuted && state === 'title') {
    sidAudio.startTitleMusic();
  }
}

function saveHighScore() {
  if (score > highScore) {
    highScore = score;
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
    } catch {
      // Ignore storage errors
    }
  }
}

function getThermalCoreFactor(racer, th) {
  const center = th.x + th.width * 0.5;
  const normDist = Math.min(1, Math.abs(racer.x - center) / (th.width * 0.5 + 4));
  return 1.35 - normDist * 0.85; // 1.35x in center core, 0.50x at edges
}

function turnRacer(racer, newFacing, isP1 = true) {
  if (state !== 'playing' || racer.state !== 'flying') return;
  if (racer.facing === newFacing) return;

  racer.facing = newFacing;
  racer.turnTimer = 0.22;
  if (!racer.ai) sidAudio.playTurn();

  if (racer.activeThermal) {
    const coreFactor = getThermalCoreFactor(racer, racer.activeThermal);
    racer.thermalBoost = 1.4;
    racer.thermalCombo = Math.min(6, racer.thermalCombo + 1);
    racer.vy = Math.min(racer.vy, -8.5 * coreFactor * getWingSpecs(racer).thermalClimb);
    if (isP1) score += 20 * racer.thermalCombo;
    if (!racer.ai) sidAudio.playThermalLift(racer.thermalCombo);
  }
}

function cycleMenuSetting(rowIdx, dir = 1) {
  const modes = getAvailableModes();
  if (rowIdx === modes.length) {
    varioMode = !varioMode;
    sidAudio.playTurn();
    return true;
  }
  if (rowIdx === modes.length + 1) {
    selectedDiffIdx = (selectedDiffIdx + dir + DIFFICULTIES.length) % DIFFICULTIES.length;
    sidAudio.playTurn();
    return true;
  }
  if (rowIdx === modes.length + 2) {
    endlessMode = !endlessMode;
    sidAudio.playTurn();
    return true;
  }
  if (rowIdx === modes.length + 3) {
    toggleControlMode();
    sidAudio.playTurn();
    return true;
  }
  if (rowIdx === modes.length + 4) {
    courseIdx = (courseIdx + dir + courseList.length) % courseList.length;
    previewCourse();
    sidAudio.playTurn();
    announce(`Course: ${courseList[courseIdx].label}.`);
    return true;
  }
  if (rowIdx === modes.length + 5) {
    pilotSkillIdx = (pilotSkillIdx + dir + PILOT_SKILLS.length) % PILOT_SKILLS.length;
    sidAudio.playTurn();
    announce(`Virtual pilot: ${PILOT_SKILLS[pilotSkillIdx].label}.`);
    return true;
  }
  return false;
}

// Menu box position. Rows sit closer together when there are too many for the usual spacing
function getMenuLayout() {
  const lineCount = getAvailableModes().length + SETTING_ROWS + (isMobileDevice() ? 1 : 2);
  const rowH = lineCount > 11 ? 10 : 12;
  const boxH = Math.max(122, 40 + lineCount * rowH);
  const boxY = Math.max(HUD_H + 4, Math.round((SCREEN_H + HUD_H - boxH) / 2));
  return { rowH, boxY };
}

function openGuideDialog() {
  if (guideDialog && !guideDialog.open) {
    sidAudio.playTurn();
    guideDialog.showModal();
  }
}

function closeGuideDialog() {
  if (guideDialog && guideDialog.open) {
    guideDialog.close();
  }
  canvas.focus();
}

if (btnGuideClose) btnGuideClose.addEventListener('click', closeGuideDialog);
if (btnGuideCloseTop) btnGuideCloseTop.addEventListener('click', closeGuideDialog);
if (guideDialog) {
  guideDialog.addEventListener('click', (e) => {
    if (e.target === guideDialog) closeGuideDialog();
  });
}

// Lists of gliders and courses: choose, import or remove
function createLibrary({ prefix, using, getItems, isChosen, choose, remove, importText }) {
  const dialog = document.getElementById(`${prefix}-dialog`);
  const list = document.getElementById(`${prefix}-list`);
  const status = document.getElementById(`${prefix}-status`);
  const fileInput = document.getElementById(`${prefix}-file`);
  let toRemove = ''; // Id waiting for a second press on Remove

  function showStatus(msg, isError = false) {
    status.textContent = msg;
    status.classList.toggle('is-error', isError);
  }

  function showChosen(before = '') {
    const item = getItems().find((i) => isChosen(i.id));
    if (item) showStatus(`${before}${using}: ${item.name.toUpperCase()}`);
  }

  function renderList() {
    list.replaceChildren(
      ...getItems().map(({ id, name, custom }) => {
        const row = document.createElement('li');
        const pick = document.createElement('button');
        pick.type = 'button';
        pick.className = 'glider-choice';
        pick.setAttribute('aria-pressed', String(isChosen(id)));
        pick.textContent = name.toUpperCase();
        pick.addEventListener('click', () => {
          toRemove = '';
          choose(id);
          renderList();
          showChosen();
        });
        row.append(pick);
        if (custom) {
          const sure = toRemove === id;
          const drop = document.createElement('button');
          drop.type = 'button';
          drop.textContent = sure ? 'REALLY?' : 'REMOVE';
          drop.setAttribute('aria-label', `${sure ? 'Really remove' : 'Remove'} ${name}`);
          drop.addEventListener('click', () => {
            toRemove = sure ? '' : id;
            if (sure) {
              remove(id, name);
              showStatus(`REMOVED ${name.toUpperCase()}`);
            }
            renderList();
          });
          row.append(drop);
        }
        return row;
      })
    );
  }

  // Returns after every file has been read. importText gives { id, errors }
  async function importFiles(files) {
    let last = null;
    const problems = [];
    for (const file of files) {
      const { id, errors } = importText(file.size > 50000 ? '' : await file.text());
      if (errors.length) problems.push(`${file.name}: ${errors[0]}`);
      else last = id;
    }
    if (last) choose(last);
    renderList();
    if (problems.length) showStatus(problems.join(' '), true);
    else if (last) showChosen('IMPORTED. ');
  }

  document.getElementById(`btn-${prefix}`).addEventListener('click', () => {
    if (state === 'playing' && gameMode !== 'net_2p') togglePause();
    toRemove = '';
    renderList();
    showChosen();
    dialog.showModal();
  });
  document.getElementById(`btn-${prefix}-import`).addEventListener('click', () => fileInput.click());
  document.getElementById(`btn-${prefix}-close`).addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => canvas.focus());
  fileInput.addEventListener('change', async () => {
    const files = [...fileInput.files];
    fileInput.value = '';
    await importFiles(files);
  });
  return {
    importFiles,
    update: () => {
      if (dialog.open) renderList();
    },
  };
}

const NOT_SAVED = 'This browser would not save it.';

const gliderLibrary = createLibrary({
  prefix: 'gliders',
  using: 'FLYING',
  getItems: () => getWingChoices().map((id) => ({ id, name: getWingLabel(id), custom: customWings.has(id) })),
  isChosen: (id) => id === wingType,
  choose: selectWing,
  remove: (id, name) => {
    removeGlider(name);
    refreshCustomGliders();
    if (wingType === id) selectWing('hang');
  },
  importText: (text) => {
    const { glider, errors } = readFileText(text);
    if (!errors.length && !saveGlider(glider)) errors.push(NOT_SAVED);
    if (errors.length) return { errors };
    refreshCustomGliders();
    return { id: customIds.find((id) => sameName(getWingLabel(id), glider.name)), errors };
  },
});

function refreshCourses() {
  const { id } = courseList[courseIdx];
  courseList = [...BUILT_IN_COURSES, ...loadCourses().map(makeCourseEntry)];
  courseIdx = Math.max(0, courseList.findIndex((c) => c.id === id));
  if (state === 'title') previewCourse();
}

const courseLibrary = createLibrary({
  prefix: 'courses',
  using: 'COURSE',
  getItems: () => courseList.map((c) => ({ id: c.id, name: c.label, custom: Boolean(c.file) })),
  isChosen: (id) => id === courseList[courseIdx].id,
  choose: (id) => {
    courseIdx = Math.max(0, courseList.findIndex((c) => c.id === id));
    if (state === 'title') previewCourse();
    else returnToMenu();
    announce(`Course: ${courseList[courseIdx].label}.`);
  },
  remove: (id, name) => {
    removeCourse(name);
    refreshCourses();
  },
  importText: (text) => {
    const { course, errors } = readCourseText(text);
    if (!errors.length && !saveCourse(course)) errors.push(NOT_SAVED);
    if (errors.length) return { errors };
    refreshCourses();
    return { id: courseList.find((c) => c.file && sameName(c.file.name, course.name)).id, errors };
  },
});

// Pick up gliders and courses added or removed in the Workshop
function refreshLibraries() {
  refreshCustomGliders();
  if (!getWingChoices().includes(wingType)) selectWing('hang');
  gliderLibrary.update();
  refreshCourses();
  courseLibrary.update();
}
window.addEventListener('storage', (e) => {
  if (e.key === GLIDERS_KEY || e.key === COURSES_KEY) refreshLibraries();
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) refreshLibraries();
});

window.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (netChat.contains(e.target)) return; // Typing a message

  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
    e.preventDefault();
  }

  // Ignore OS key auto-repeat during gameplay so holding Dive/Flare doesn't spam keydown work
  if (e.repeat && state !== 'title') return;

  if (state === 'title') {
    const modes = getAvailableModes();
    const totalRows = modes.length + SETTING_ROWS; // modes + VARIO + DIFFICULTY + SERIES + CONTROLS + COURSE
    if (e.key === 'ArrowUp') {
      menuFocusIdx = (menuFocusIdx - 1 + totalRows) % totalRows;
      if (menuFocusIdx < modes.length) selectedModeIdx = menuFocusIdx;
      sidAudio.playTurn();
      return;
    }
    if (e.key === 'ArrowDown') {
      menuFocusIdx = (menuFocusIdx + 1) % totalRows;
      if (menuFocusIdx < modes.length) selectedModeIdx = menuFocusIdx;
      sidAudio.playTurn();
      return;
    }
    if (e.key >= '1' && e.key <= String(modes.length)) {
      selectedModeIdx = Number(e.key) - 1;
      menuFocusIdx = selectedModeIdx;
      sidAudio.playTurn();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      if (!cycleMenuSetting(menuFocusIdx, dir)) {
        // Fallback if still on a mode row: allow V/D/E or move down to settings
        return;
      }
      return;
    }
    if (e.key === 'v' || e.key === 'V') {
      varioMode = !varioMode;
      sidAudio.playTurn();
      return;
    }
    if (e.key === 'd' || e.key === 'D') {
      selectedDiffIdx = (selectedDiffIdx + 1) % DIFFICULTIES.length;
      sidAudio.playTurn();
      return;
    }
    if (e.key === 'e' || e.key === 'E') {
      endlessMode = !endlessMode;
      sidAudio.playTurn();
      return;
    }
    if (e.key === 'c' || e.key === 'C') {
      toggleControlMode();
      sidAudio.playTurn();
      return;
    }
    if (e.key === '?') {
      openGuideDialog();
      return;
    }
  }

  if (isNetWaiting() && (e.key === ' ' || e.key === 'Enter')) {
    e.preventDefault();
    if (e.key === ' ') setReady(true);
    else netChatInput.focus();
    return;
  }

  // Player 1 controls (Arrow keys; controls racer2 when acting as Network Guest!)
  const localRacer = gameMode === 'net_2p' && netManager.role === 'guest' ? racer2 : glider;
  const localIsP1 = !(gameMode === 'net_2p' && netManager.role === 'guest');
  if (e.key === 'ArrowLeft') {
    if (!p1Keys.left) turnRacer(localRacer, -1, localIsP1);
    p1Keys.left = true;
  } else if (e.key === 'ArrowRight') {
    if (!p1Keys.right) turnRacer(localRacer, 1, localIsP1);
    p1Keys.right = true;
  } else if (e.key === 'ArrowUp') {
    if (!p1Keys.up) tapSetSpeed(localRacer, -1);
    p1Keys.up = true;
  } else if (e.key === 'ArrowDown') {
    if (!p1Keys.down) tapSetSpeed(localRacer, 1);
    p1Keys.down = true;
  }

  // Player 2 controls (WASD for 2P Simultaneous)
  if (gameMode === '2p_sim') {
    const k = e.key.toLowerCase();
    if (k === 'a') {
      if (!p2Keys.left) turnRacer(racer2, -1, false);
      p2Keys.left = true;
    } else if (k === 'd') {
      if (!p2Keys.right) turnRacer(racer2, 1, false);
      p2Keys.right = true;
    } else if (k === 'w') {
      if (!p2Keys.up) tapSetSpeed(racer2, -1);
      p2Keys.up = true;
    } else if (k === 's') {
      if (!p2Keys.down) tapSetSpeed(racer2, 1);
      p2Keys.down = true;
    }
  }

  if (e.key === ' ' || e.key === 'Enter') {
    if (state === 'title' && menuFocusIdx >= getAvailableModes().length) {
      cycleMenuSetting(menuFocusIdx, 1);
      return;
    }
    if (
      state === 'title' ||
      state === 'game_over' ||
      state === 'victory' ||
      (state === 'level_clear' && gameMode === '2p_turn')
    ) {
      startNewGame();
    } else if (state === 'flight_summary') {
      continueAfterSummary();
    } else if (state === 'turn_handoff') {
      beginPlayer2Turn();
    } else if (state === 'level_clear' && hasSecondGlider()) {
      startNextLevel();
    } else if (isWatchingPilot()) {
      skipPilotFlight();
    } else if (e.key === ' ' && state === 'playing' && glider.state === 'ready') {
      launchRacers();
    } else if (e.key === ' ' && (state === 'playing' || state === 'paused')) {
      togglePause();
    }
  } else if (e.key === 'm' || e.key === 'M') {
    toggleMute();
  } else if (e.key === 't' || e.key === 'T') {
    returnToTrim(localRacer);
  } else if (e.key === 'g' || e.key === 'G') {
    toggleGraphicsStyle();
  } else if ((e.key === 'f' || e.key === 'F') && !e.repeat && !e.ctrlKey && !e.metaKey) {
    toggleFullScreen();
  } else if (e.key === 'Escape' && state !== 'title') {
    returnToMenu();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft') p1Keys.left = false;
  else if (e.key === 'ArrowRight') p1Keys.right = false;
  else if (e.key === 'ArrowUp') p1Keys.up = false;
  else if (e.key === 'ArrowDown') p1Keys.down = false;

  const k = e.key.toLowerCase();
  if (k === 'a') p2Keys.left = false;
  else if (k === 'd') p2Keys.right = false;
  else if (k === 'w') p2Keys.up = false;
  else if (k === 's') p2Keys.down = false;
});

btnStart.addEventListener('click', () => (isNetWaiting() ? setReady(true) : startNewGame()));
btnPause.addEventListener('click', togglePause);
if (btnMenu) btnMenu.addEventListener('click', returnToMenu);
if (btnWing) btnWing.addEventListener('click', toggleWingType);
if (btnUnits) btnUnits.addEventListener('click', toggleSpeedUnits);
if (btnGfx) btnGfx.addEventListener('click', toggleGraphicsStyle);
btnSound.addEventListener('click', toggleMute);
btnFull.addEventListener('click', toggleFullScreen);

canvas.addEventListener('click', (e) => {
  sidAudio.ensureContext();
  if (state === 'title') {
    sidAudio.startTitleMusic();
    // Allow tapping/clicking directly on menu rows on the canvas
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * SCREEN_W;
    const cy = ((e.clientY - rect.top) / rect.height) * SCREEN_H;
    const modes = getAvailableModes();
    const { rowH, boxY } = getMenuLayout();

    // Top-right [?] User Guide button inside the main menu box
    if (cx >= SCREEN_W - 48 && cx <= SCREEN_W - 26 && cy >= boxY + 4 && cy <= boxY + 24) {
      openGuideDialog();
      return;
    }

    if (cx >= 28 && cx <= SCREEN_W - 28) {
      const row = Math.floor((cy - (boxY + 33) + (rowH - 7) / 2) / rowH);
      if (row >= 0 && row < modes.length) {
        if (selectedModeIdx === row && menuFocusIdx === row) {
          startNewGame();
        } else {
          selectedModeIdx = row;
          menuFocusIdx = row;
          sidAudio.playTurn();
        }
      } else if (row >= modes.length && row < modes.length + SETTING_ROWS) {
        menuFocusIdx = row;
        cycleMenuSetting(row, 1);
      }
    }
  }
  canvas.focus();
});

let lastActionTriggerMs = 0;

function handleActionTrigger() {
  const now = performance.now();
  if (now - lastActionTriggerMs < 220) return;
  lastActionTriggerMs = now;

  sidAudio.ensureContext();
  if (isNetWaiting()) {
    setReady(true);
    return;
  }
  if (
    state === 'title' ||
    state === 'game_over' ||
    state === 'victory' ||
    (state === 'level_clear' && gameMode === '2p_turn')
  ) {
    if (state === 'title' && menuFocusIdx >= getAvailableModes().length) {
      cycleMenuSetting(menuFocusIdx, 1);
      return;
    }
    startNewGame();
  } else if (state === 'paused') {
    togglePause();
  } else if (state === 'flight_summary') {
    continueAfterSummary();
  } else if (state === 'turn_handoff') {
    beginPlayer2Turn();
  } else if (state === 'level_clear' && hasSecondGlider()) {
    startNextLevel();
  } else if (isWatchingPilot()) {
    skipPilotFlight();
  } else if (state === 'playing' && glider.state === 'ready') {
    launchRacers();
  }
}

function bindTouchHold(el, onDown, onUp) {
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sidAudio.ensureContext();
    onDown();
  });
  const end = (e) => {
    e.preventDefault();
    onUp();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', end);
}

bindTouchHold(
  touchLeft,
  () => {
    if (state === 'title') {
      cycleMenuSetting(menuFocusIdx, -1);
      return;
    }
    const lr = gameMode === 'net_2p' && netManager.role === 'guest' ? racer2 : glider;
    if (!p1Keys.left) turnRacer(lr, -1, lr === glider);
    p1Keys.left = true;
  },
  () => {
    p1Keys.left = false;
  }
);

bindTouchHold(
  touchRight,
  () => {
    if (state === 'title') {
      cycleMenuSetting(menuFocusIdx, 1);
      return;
    }
    const lr = gameMode === 'net_2p' && netManager.role === 'guest' ? racer2 : glider;
    if (!p1Keys.right) turnRacer(lr, 1, lr === glider);
    p1Keys.right = true;
  },
  () => {
    p1Keys.right = false;
  }
);

bindTouchHold(
  touchUp,
  () => {
    if (state === 'title') {
      const modes = getAvailableModes();
      const totalRows = modes.length + SETTING_ROWS;
      menuFocusIdx = (menuFocusIdx - 1 + totalRows) % totalRows;
      if (menuFocusIdx < modes.length) selectedModeIdx = menuFocusIdx;
      sidAudio.playTurn();
      return;
    }
    if (!p1Keys.up) tapSetSpeed(getLocalRacer(), -1);
    p1Keys.up = true;
  },
  () => {
    p1Keys.up = false;
  }
);

bindTouchHold(
  touchDown,
  () => {
    if (state === 'title') {
      const modes = getAvailableModes();
      const totalRows = modes.length + SETTING_ROWS;
      menuFocusIdx = (menuFocusIdx + 1) % totalRows;
      if (menuFocusIdx < modes.length) selectedModeIdx = menuFocusIdx;
      sidAudio.playTurn();
      return;
    }
    if (!p1Keys.down) tapSetSpeed(getLocalRacer(), 1);
    p1Keys.down = true;
  },
  () => {
    p1Keys.down = false;
  }
);

if (touchAction) {
  touchAction.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handleActionTrigger();
  });
  touchAction.addEventListener('click', (e) => {
    e.preventDefault();
    handleActionTrigger();
  });
}

// Network Lobby Dialog & PeerJS Event Wiring
netManager.onStatus = (msg, isError = false) => {
  if (!netStatus) return;
  netStatus.textContent = msg;
  netStatus.classList.toggle('is-error', isError);
};

netManager.onConnected = (role) => {
  if (netDialog && netDialog.open) netDialog.close();
  gameMode = 'net_2p';
  remoteWingType = 'hang';
  netChatLog.replaceChildren();
  netChatInput.value = '';
  startReadyStep(0);
  if (role === 'host') {
    startNewGame();
  } else {
    sidAudio.stopTitleMusic();
    levelIndex = 0;
    score = 0;
    lives = 3;
    elapsedTime = 0;
    level = makeLevel(levelIndex);
    seedHazards();
    resetAllRacers();
    state = 'playing';
    announce('Connected as Player 2! Press Space when you are ready.');
  }
};

netManager.onDisconnected = () => {
  if (gameMode === 'net_2p' && state !== 'title') {
    showBanner('OPPONENT DISCONNECTED', 2.5);
    state = 'title';
    showPauseButton();
  }
};

// Between network races both players must say they are ready before the game moves on: to launch, and to leave
// a result. The host counts these waits, so a late message about an earlier one is ignored
const CHAT_MAX_LENGTH = 200;
const CHAT_KEPT = 60;
const ready = { you: false, other: false };
let readyStep = 0;

function isNetWaiting() {
  if (gameMode !== 'net_2p' || !netManager.isConnected()) return false;
  return (state === 'playing' && glider.state === 'ready') || state === 'level_clear' || state === 'victory';
}

function startReadyStep(step = readyStep + 1) {
  readyStep = step;
  ready.you = false;
  ready.other = false;
  showReady();
  return readyStep;
}

function showReady() {
  netReadyYou.textContent = `YOU: ${ready.you ? 'READY' : 'NOT READY'}`;
  netReadyOther.textContent = `OTHER PILOT: ${ready.other ? 'READY' : 'NOT READY'}`;
  netReadyYou.classList.toggle('is-ready', ready.you);
  netReadyOther.classList.toggle('is-ready', ready.other);
}

function setReady(on) {
  if (!isNetWaiting() || ready.you === on) return;
  ready.you = on;
  showReady();
  sidAudio.playTurn();
  netManager.send({ t: 'ready', on, step: readyStep });
  if (on) canvas.focus();
  startWhenBothReady();
}

function receiveReady(msg) {
  if (msg.step !== readyStep || !isNetWaiting()) return;
  ready.other = Boolean(msg.on);
  showReady();
  if (ready.other) {
    sidAudio.playThermalLift(3);
    announce('The other pilot is ready. Press Space when you are.');
  }
  startWhenBothReady();
}

function startWhenBothReady() {
  if (netManager.role !== 'host' || !ready.you || !ready.other) return;
  if (state === 'playing') launchRacers();
  else if (state === 'level_clear') startNextLevel();
  else startNewGame();
}

function getReadyPrompt() {
  if (ready.you) return 'READY! WAITING FOR OTHER PILOT';
  const word = isMobileDevice() ? 'GO' : 'SPACE';
  return ready.other ? `OTHER PILOT IS READY: PRESS ${word}` : `PRESS ${word} WHEN READY`;
}

function addChatLine(who, text) {
  const line = document.createElement('p');
  const name = document.createElement('strong');
  name.textContent = `${who}: `;
  name.className = who === 'YOU' ? 'chat-you' : 'chat-other';
  line.append(name, text);
  netChatLog.append(line);
  while (netChatLog.childElementCount > CHAT_KEPT) netChatLog.firstElementChild.remove();
  netChatLog.scrollTop = netChatLog.scrollHeight;
}

function receiveChat(text) {
  if (typeof text !== 'string' || !text.trim()) return;
  addChatLine('OTHER PILOT', text.trim().slice(0, CHAT_MAX_LENGTH));
  sidAudio.playTone(880, 0.09, 'triangle', 0.2);
  sidAudio.playTone(1175, 0.12, 'triangle', 0.2, 0.09);
}

netChatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = netChatInput.value.trim();
  if (!text) {
    canvas.focus();
    return;
  }
  netManager.send({ t: 'chat', text });
  addChatLine('YOU', text);
  netChatInput.value = '';
  netChatInput.focus();
});

netChatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    canvas.focus();
  } else if (e.key === ' ' && !netChatInput.value) {
    e.preventDefault(); // Nothing typed, so this is the ready key
    if (!e.repeat) setReady(true);
  }
});

// Nobody should be launched halfway through a sentence
netChatInput.addEventListener('input', () => {
  if (netChatInput.value.trim()) setReady(false);
});

// The message window is only there while the players wait
function updateNetChat() {
  const show = isNetWaiting();
  if (netChat.hidden !== show) return;
  const hadFocus = netChat.contains(document.activeElement);
  netChat.hidden = !show;
  if (show) netChatLog.scrollTop = netChatLog.scrollHeight;
  else if (hadFocus) canvas.focus();
}

function blendNetCoord(current, target) {
  if (typeof target !== 'number') return current;
  if (typeof current !== 'number' || Math.abs(target - current) > 18) return target;
  return current + (target - current) * 0.45;
}

netManager.onMessage = (msg) => {
  if (!msg || typeof msg !== 'object') return;
  if (msg.t === 'init') {
    sidAudio.stopTitleMusic();
    if (typeof msg.vario === 'boolean') varioMode = msg.vario;
    if (typeof msg.diffIdx === 'number' && msg.diffIdx >= 0 && msg.diffIdx < DIFFICULTIES.length) {
      selectedDiffIdx = msg.diffIdx;
    }
    if (typeof msg.endless === 'boolean') endlessMode = msg.endless;
    courseIdx = Math.max(0, courseList.findIndex((c) => c.id === msg.course && !c.file));
    const sent = msg.courseFile ? checkCourse(msg.courseFile) : null;
    hostCourse = sent && sent.errors.length === 0 ? makeCourseEntry(sent.course) : null;
    levelIndex = msg.lvl || 0;
    elapsedTime = 0;
    level = makeLevel(levelIndex);
    if (typeof msg.baseSink === 'number') level.baseSink = msg.baseSink;
    if (typeof msg.wind === 'number') level.windX = msg.wind;
    if (typeof msg.windSeed === 'number') level.windSeed = msg.windSeed;
    if (Array.isArray(msg.clouds)) level.clouds = msg.clouds;
    if (Array.isArray(msg.mountains)) level.mountains = msg.mountains;
    if (Array.isArray(msg.lakes)) level.lakes = msg.lakes;
    if (Array.isArray(msg.sinkZones)) level.sinkZones = msg.sinkZones;
    if (Array.isArray(msg.dustDevils)) level.dustDevils = msg.dustDevils;
    if (Array.isArray(msg.thermals)) level.thermals = msg.thermals;
    else seedHazards();
    resetAllRacers();
    state = 'playing';
    showPauseButton();
    startReadyStep(msg.step);
  } else if (msg.t === 'pause') {
    receivePause(Boolean(msg.on));
  } else if (msg.t === 'ready') {
    receiveReady(msg);
  } else if (msg.t === 'chat') {
    receiveChat(msg.text);
  } else if (msg.t === 'launch') {
    if (typeof msg.wind === 'number') level.windX = msg.wind;
    if (typeof msg.windSeed === 'number') level.windSeed = msg.windSeed;
    if (Array.isArray(msg.clouds)) level.clouds = msg.clouds; // They drift while the players wait
    const startX = CLIFF_X + 6;
    getLocalRacer().wing = wingType;
    const startVx = getWingSpecs(getLocalRacer()).trimSpeed - 1 + getWindAt(level, startX);
    glider.state = 'flying';
    glider.x = startX;
    glider.y = level.cliffY - 9;
    glider.vx = startVx;
    glider.vy = -4;
    racer2.state = 'flying';
    racer2.x = CLIFF_X + 4;
    racer2.y = level.cliffY - 12;
    racer2.vx = startVx;
    racer2.vy = -3;
    sidAudio.playTurn();
    showBanner(level.oneWay ? 'RACE TO GOAL!' : 'RACE TO THE TURN PYLON!', 2.0);
  } else if (msg.t === 'whoosh') {
    const wx = typeof msg.x === 'number' ? msg.x - racer2.x : 0;
    sidAudio.playThermalWhoosh(wx);
  } else if (msg.t === 'state' && netManager.role === 'guest') {
    elapsedTime = msg.et ?? elapsedTime;
    if (typeof msg.wind === 'number') level.windX = msg.wind;
    if (typeof msg.windSeed === 'number') level.windSeed = msg.windSeed;
    if (msg.p1) {
      remoteWingType = msg.p1.w === 'para' ? 'para' : 'hang';
      glider.x = blendNetCoord(glider.x, msg.p1.x);
      glider.y = blendNetCoord(glider.y, msg.p1.y);
      glider.vx = msg.p1.vx ?? 0;
      glider.vy = msg.p1.vy ?? 0;
      glider.facing = msg.p1.f;
      glider.pitch = msg.p1.p;
      glider.diveBoost = msg.p1.db ?? 0;
      glider.stallTimer = msg.p1.sl ?? 0;
      glider.turnTimer = msg.p1.tt;
      glider.leg = msg.p1.leg;
      glider.state = msg.p1.st;
      if (msg.p1.fin && !glider.finished) showBanner(racer2.finished ? 'OTHER PILOT FINISHED' : 'OTHER PILOT FINISHED FIRST!', 3.0);
      glider.finished = msg.p1.fin;
    }
    if (Array.isArray(msg.th)) {
      level.thermals = msg.th;
    }
    if (Array.isArray(msg.dd)) {
      level.dustDevils = msg.dd;
    }
  } else if (msg.t === 'p2' && netManager.role === 'host') {
    remoteWingType = msg.w === 'para' ? 'para' : 'hang';
    racer2.x = blendNetCoord(racer2.x, msg.x);
    racer2.y = blendNetCoord(racer2.y, msg.y);
    racer2.vx = msg.vx ?? 0;
    racer2.vy = msg.vy ?? 0;
    racer2.facing = msg.f;
    racer2.pitch = msg.p;
    racer2.diveBoost = msg.db ?? 0;
    racer2.stallTimer = msg.sl ?? 0;
    racer2.turnTimer = msg.tt;
    racer2.leg = msg.leg;
    racer2.state = msg.st;
    racer2.endReason = msg.er || '';
    racer2.finished = msg.fin;
    racer2.bestProgress = Number(msg.bp) || 0;
  } else if (msg.t === 'result' && netManager.role === 'guest' && msg.result) {
    if (msg.result.finished) sidAudio.playGoalFanfare();
    showMatchResult(msg.result);
    startReadyStep(msg.step);
  } else if (msg.t === 'victory') {
    state = 'victory';
    stateTimer = 0;
    startReadyStep(msg.step);
  }
};

if (btnNetHost) {
  btnNetHost.addEventListener('click', () => netManager.hostGame());
}
if (btnNetJoin) {
  btnNetJoin.addEventListener('click', () => netManager.joinGame(netCodeInput?.value));
}
if (btnNetCancel) {
  btnNetCancel.addEventListener('click', () => {
    netManager.cleanup();
    if (netDialog && netDialog.open) netDialog.close();
  });
}

function updateClouds(dt) {
  for (const cloud of level.clouds) {
    cloud.preStrike = false;
    cloud.x += (cloud.speedX + level.windX * 0.25) * dt;
    if (cloud.x < 40) {
      cloud.x = 40;
      cloud.speedX = Math.abs(cloud.speedX);
    } else if (cloud.x > level.length - 40) {
      cloud.x = level.length - 40;
      cloud.speedX = -Math.abs(cloud.speedX);
    }

    // Storms fade where a pilot has no choice but to be high: over lakes and the dependable thermal
    // before them, over the highest peaks, and in front of a high launch
    const noStorm =
      isOverWater(level, cloud.x, 60) ||
      (level.lakes || []).some((l) => [l.thermalX, l.farThermalX].some((t) => Math.abs(cloud.x - t - 19) < 70)) ||
      level.mountains.some((m) => m.high && Math.abs(cloud.x - m.x) < m.halfW) ||
      (level.cliffY < CLIFF_Y && cloud.x < CLIFF_X + 260);
    if (cloud.isStorm && noStorm) {
      cloud.darkness = Math.max(0, cloud.darkness - 0.5 * dt);
    } else if (isOverWater(level, cloud.x)) {
      cloud.maturity = 0.3; // Cool water thins out ordinary cumulus
    } else if (cloud.isStorm && cloud.darkness < 1) {
      cloud.darkness = Math.min(1, cloud.darkness + cloud.cycleSpeed * 0.45 * dt);
    } else if (!cloud.isStorm) {
      // Cumulus lifecycle: building -> mature -> dissipating -> reforming
      const baseMat = cloud.inStreet ? 0.85 : 0.62;
      const amp = cloud.inStreet ? 0.15 : 0.38;
      cloud.maturity = baseMat + amp * Math.sin(elapsed * cloud.cycleSpeed * Math.PI * 2 + cloud.phase);
    }
  }
}

function updateThermalsAndHazards(dt) {
  const diff = getDifficulty();
  thermalSpawnTimer -= dt;
  // Against the virtual pilot, new thermals favour neither glider
  const focus = gameMode === '1p_ai' && racer2.state === 'flying' && Math.random() < 0.5 ? racer2 : glider;
  if (thermalSpawnTimer <= 0 && level.thermals.length < diff.maxThermals + (level.extraThermals || 0)) {
    const usableMin = CLIFF_X + 60;
    const usableMax = level.pylonX - 40;
    let spawnX = null;
    let strength = 11;
    let thWidth = 34;

    // ~75% of new thermals spawn directly beneath a mature/building cloud without an active thermal
    if (Math.random() < 0.75) {
      const openClouds = level.clouds.filter(
        (c) =>
          c.x >= usableMin &&
          c.x <= usableMax &&
          !isOverWater(level, c.x, 30) &&
          (c.isStorm || c.inStreet || (c.maturity ?? 1) >= 0.6) &&
          !level.thermals.some((th) => Math.abs(th.x + th.width * 0.5 - c.x) < 28)
      );
      if (openClouds.length > 0) {
        const picked = openClouds[Math.floor(Math.random() * openClouds.length)];
        thWidth = picked.isStorm ? 38 : 34;
        strength = picked.isStorm ? 16.5 : picked.inStreet ? 12.5 : 11;
        spawnX = clearOfSinkZone(picked.x - thWidth * 0.5, thWidth, usableMin, usableMax);
      }
    }

    // Fallback or ~25% open-sky "blue thermal"
    if (spawnX == null) {
      const dir = focus.leg === 'out' ? 1 : -1;
      const aheadX = Math.min(usableMax, Math.max(usableMin, focus.x + dir * (110 + Math.random() * 90)));
      const hasNearbyAhead = level.thermals.some((th) => Math.abs(th.x - aheadX) < 165);
      const rawX = hasNearbyAhead ? usableMin + Math.random() * (usableMax - usableMin) : aheadX;
      spawnX = clearOfSinkZone(rawX, thWidth, usableMin, usableMax) ?? rawX;
    }

    // Nothing rises over water: form somewhere before the lake, or on the far shore once past the near one
    for (const lake of level.lakes || []) {
      if (spawnX + thWidth > lake.x0 - 10 && spawnX < lake.x1 + 10) {
        spawnX =
          focus.x < lake.x0
            ? lake.x0 - 60 - thWidth - Math.random() * 1200
            : lake.x1 + 20 + Math.random() * 250;
      }
    }

    level.thermals.push(createThermalAt(spawnX, strength, thWidth, false));

    const dx = spawnX - glider.x;
    if (Math.abs(dx) < 280 && !fastForward) {
      sidAudio.playThermalWhoosh(dx);
      if (gameMode === 'net_2p' && netManager.role === 'host') {
        netManager.send({ t: 'whoosh', x: spawnX });
      }
    }
    thermalSpawnTimer = (diff.thermalIntervalMin + Math.random() * 2.5) / (level.thermalRate || 1);
  }

  moveThermalsAndHazards(dt);
}

// Also run by a player who has joined a network race, to keep things moving between the host's updates
function moveThermalsAndHazards(dt) {
  for (let i = level.thermals.length - 1; i >= 0; i--) {
    const th = level.thermals[i];
    if (!th.visible) {
      th.whooshDelay -= dt;
      if (th.whooshDelay <= 0) th.visible = true;
    } else {
      th.reveal = Math.min(1, th.reveal + dt * 1.4);
      if (th.anchored) continue;
      th.x += level.windX * 0.3 * dt;
      th.bottomY = Math.round(sampleTerrainHeight(th.x + th.width * 0.5, level.mountains, level.cliffY)) - 2;
      if (isOverWater(level, th.x + th.width * 0.5)) th.life = Math.min(th.life, 1);
      th.life -= dt;
      if (th.life <= 0) level.thermals.splice(i, 1);
    }
  }

  for (const dd of level.dustDevils) {
    dd.x += level.windX * 0.45 * dt;
    if (dd.x < CLIFF_X + 30) dd.x = level.pylonX - 40;
    if (dd.x > level.pylonX - 30) dd.x = CLIFF_X + 35;
  }
}

function updateHumanRacer(racer, ctrlKeys, dt, label, isPrimary) {
  if (racer.turnTimer > 0) racer.turnTimer = Math.max(0, racer.turnTimer - dt);
  if (racer.thermalBoost > 0) racer.thermalBoost = Math.max(0, racer.thermalBoost - dt);

  racer.activeThermal = null;
  for (const th of level.thermals) {
    if (!th.visible) continue;
    if (
      racer.x >= th.x - 4 &&
      racer.x <= th.x + th.width + 4 &&
      racer.y >= th.topY &&
      racer.y <= th.bottomY
    ) {
      racer.activeThermal = th;
      break;
    }
  }
  if (!racer.activeThermal) racer.thermalCombo = 0;

  racer.activeSink = null;
  for (const sz of level.sinkZones) {
    if (
      racer.x >= sz.x - 2 &&
      racer.x <= sz.x + sz.width + 2 &&
      racer.y >= sz.topY &&
      racer.y <= sz.bottomY
    ) {
      racer.activeSink = sz;
      break;
    }
  }

  if (racer.state === 'flying') {
    const wing = getWingSpecs(racer);
    const slowRange = wing.trimSpeed - wing.stallSpeed;
    if (racer.stallTimer > 0) {
      // Stalled nose-drop (wing.stallRecovery seconds): drops rapidly while recovering airspeed
      racer.stallTimer = Math.max(0, racer.stallTimer - dt);
      racer.pitch += (1.0 - racer.pitch) * Math.min(1, dt * 8);
      racer.diveBoost = Math.min(3, racer.diveBoost + 9.0 * dt);
      const localWind = getWindAt(level, racer.x);
      const airspeed = wing.trimSpeed + racer.diveBoost;
      const targetVx = racer.facing * airspeed + localWind;
      racer.vx += (targetVx - racer.vx) * Math.min(1, dt * 4.5);
      racer.vy += (wing.stallDrop - racer.vy) * Math.min(1, dt * 5.5);
    } else {
      const setSpeed = controlMode === 'set' && !racer.ai;
      let setAccel = 0;
      let targetPitch = 0;
      if (ctrlKeys.up) targetPitch = -1;
      else if (ctrlKeys.down) targetPitch = 1;
      const pitchRate = targetPitch === 0 ? 2.8 : 5.5;
      if (!setSpeed) {
        racer.pitch += (targetPitch - racer.pitch) * Math.min(1, dt * pitchRate);
        if (targetPitch === 0 && Math.abs(racer.pitch) < 0.01) racer.pitch = 0;
      }

      // Diving accelerates over time; flaring slows progressively down toward stall speed
      if (setSpeed) {
        setAccel = updateSetSpeed(racer, ctrlKeys, wing, slowRange, dt);
      } else if (ctrlKeys.down) {
        racer.diveBoost = Math.min(wing.maxDiveBoost, racer.diveBoost + (racer.diveBoost < 0 ? 15 : 9.5) * dt);
      } else if (ctrlKeys.up) {
        const decel = racer.diveBoost > 0 ? 16 : slowRange / wing.stallTime;
        racer.diveBoost = Math.max(-slowRange, racer.diveBoost - decel * dt);
      } else if (racer.diveBoost > 0) {
        racer.diveBoost = Math.max(0, racer.diveBoost - 6.5 * dt);
      } else if (racer.diveBoost < 0) {
        racer.diveBoost = Math.min(0, racer.diveBoost + (slowRange / 1.9) * dt);
      }

      const localWind = getWindAt(level, racer.x);
      const airspeed = getAirspeed(racer);
      const turnSlowdown = racer.turnTimer > 0 ? 0.4 : 1;
      const targetVx = racer.facing * airspeed * turnSlowdown + localWind;
      racer.vx += (targetVx - racer.vx) * Math.min(1, dt * 4.5);

      // Zoom climb when flaring with airspeed (stronger out of a dive); mush/sink near stall
      let pitchSink;
      if (setSpeed) {
        // Sink from the wing's polar, plus height traded for speed (or speed for height)
        pitchSink =
          getPolarSink(wing, airspeed) - getPolarSink(wing, wing.trimSpeed) + ZOOM_ENERGY * airspeed * setAccel;
      } else if (racer.pitch >= 0) {
        pitchSink = racer.pitch * (4.0 + racer.diveBoost * 0.12);
      } else if (racer.diveBoost >= 0) {
        pitchSink = racer.pitch * (2.8 + racer.diveBoost * 0.73);
      } else {
        const slowness = (-racer.diveBoost / slowRange) * 14; // 0 at trim speed, 14 at stall
        pitchSink = racer.pitch * 2.8 * Math.max(0, 1 - slowness / 12) + slowness * 0.28;
      }
      let targetVy = getPolarSink(wing, wing.trimSpeed) + pitchSink + getRidgeEffectAt(level, racer.x, racer.y);
      if (racer.activeThermal) {
        const coreFactor = getThermalCoreFactor(racer, racer.activeThermal);
        const passiveLift = -2.0 * coreFactor * wing.thermalClimb;
        const turnLift = racer.thermalBoost > 0 ? -racer.activeThermal.strength * coreFactor * wing.thermalClimb : 0;
        targetVy = passiveLift + turnLift + getRidgeEffectAt(level, racer.x, racer.y);
        if (setSpeed) targetVy += pitchSink; // Flying fast through lift gains less height
      } else if (racer.activeSink) {
        targetVy += racer.activeSink.strength;
      }
      racer.vy += (targetVy - racer.vy) * Math.min(1, dt * 3.8);

      // Trigger stall if flared all the way down to stall speed
      if (airspeed <= wing.stallSpeed + 0.2) {
        racer.stallTimer = wing.stallRecovery;
        racer.setBoost = 0; // Set Speed controls recover to trim speed
        racer.pitch = 1.0;
        racer.diveBoost = -4;
        racer.vy = Math.max(racer.vy, wing.stallDrop * (24 / 28));
      }
    }

    racer.x += racer.vx * dt;
    racer.y += racer.vy * dt;

    racer.x = Math.max(16, Math.min(level.length - 16, racer.x));
    if (racer.y < MIN_FLIGHT_Y) {
      racer.y = MIN_FLIGHT_Y;
      racer.vy = Math.max(0, racer.vy);
    }

    if (isPrimary && racer.leg === 'out' && racer.x > racer.maxReachX) {
      score += Math.floor((racer.x - racer.maxReachX) * 0.5);
      racer.maxReachX = racer.x;
    }

    if (isPrimary && level.lakes) {
      const back = racer.leg === 'back';
      const lake = level.lakes.find((l) => {
        const toShore = back ? racer.x - l.x1 : l.x0 - racer.x;
        return toShore > 0 && toShore < 550;
      });
      const crossing = lake && `${lake.x0}${back}`;
      if (lake && !racer.finished && racer.lakeWarned !== crossing) {
        racer.lakeWarned = crossing;
        showBanner('LAKE AHEAD', 3);
      }
    }

    // Hitting a dust devil tosses the glider into a tumbling fall
    for (const dd of level.dustDevils) {
      if (Math.abs(racer.x - dd.x) < 11 && racer.y >= GROUND_Y - dd.height) {
        racer.state = 'falling';
        racer.endReason = 'CAUGHT IN A DUST DEVIL!';
        racer.vy = -28;
        racer.vx = (racer.x >= dd.x ? 1 : -1) * 18;
        if (isHeard(racer)) sidAudio.playTurn();
        showBanner(`${label} CAUGHT IN DUST DEVIL!`, 1.4);
        announce(`${label} caught in a dust devil! Falling!`);
        break;
      }
    }

    if (racer.state === 'falling') {
      return 'ok';
    }

    // Lightning can reach a glider anywhere from the top of the screen down to halfway (CLIFF_Y)
    let nearestBlackCloud = null;
    let nearestDist = Infinity;
    if (racer.y <= CLIFF_Y) {
      for (const cloud of level.clouds) {
        if (!cloud.isStorm || cloud.darkness < 0.72) continue;
        const dx = Math.abs(racer.x - cloud.x);
        if (dx <= cloud.width * 0.65 && dx < nearestDist) {
          nearestDist = dx;
          nearestBlackCloud = cloud;
        }
      }
    }

    // Drain any storm clouds the glider is not currently under
    let maxRemainingCharge = 0;
    for (const [cloud, chg] of racer.cloudCharges.entries()) {
      if (cloud === nearestBlackCloud) continue;
      const decayed = chg - dt * 0.85;
      if (decayed <= 0) {
        racer.cloudCharges.delete(cloud);
      } else {
        racer.cloudCharges.set(cloud, decayed);
        if (decayed > maxRemainingCharge) maxRemainingCharge = decayed;
      }
    }

    if (nearestBlackCloud) {
      const nextCharge = (racer.cloudCharges.get(nearestBlackCloud) || 0) + dt / level.chargeDuration;
      racer.cloudCharges.set(nearestBlackCloud, nextCharge);
      racer.staticCharge = Math.min(1, nextCharge);

      if (racer.staticCharge >= 0.65) {
        nearestBlackCloud.preStrike = true;
      }
      if (isPrimary) {
        staticBeepTimer -= dt;
        if (staticBeepTimer <= 0) {
          if (isHeard(racer)) sidAudio.playStaticTick(Math.min(1, racer.staticCharge));
          staticBeepTimer = Math.max(0.08, 0.28 - racer.staticCharge * 0.2);
        }
      }

      if (racer.staticCharge >= 1) {
        racer.staticCharge = 1;
        racer.state = 'falling';
        racer.endReason = 'STRUCK BY LIGHTNING!';
        racer.vy = 14;
        racer.vx *= 0.3;
        if (isHeard(racer)) lightningFlash = 0.35;
        activeBolt = {
          x1: nearestBlackCloud.x,
          y1: nearestBlackCloud.y + 4,
          x2: racer.x,
          y2: racer.y,
          timer: 0.42,
        };
        if (isHeard(racer)) sidAudio.playLightningStrike();
        announce(`${label} struck by lightning!`);
      }
    } else {
      racer.staticCharge = Math.min(1, maxRemainingCharge);
    }

    if (level.oneWay && racer.leg === 'out' && racer.x >= level.pylonX) {
      racer.leg = 'landing';
      racer.finished = true;
      racer.finishTime = elapsedTime;
      if (isPrimary) score += 300;
      if (isHeard(racer)) sidAudio.playGoalFanfare();
      return 'crossed_finish';
    }
    if (!level.oneWay && racer.leg === 'out' && racer.x >= level.pylonX - 10) {
      racer.leg = 'back';
      if (isPrimary) score += 300;
      if (isHeard(racer)) sidAudio.playThermalLift(4);
      showBanner(`${label} ROUNDED PYLON!`, 2.0);
    } else if (racer.leg === 'back' && racer.x <= level.finishX + 6) {
      racer.leg = 'landing';
      racer.finished = true;
      racer.finishTime = elapsedTime;
      if (isHeard(racer)) sidAudio.playGoalFanfare();
      return 'crossed_finish';
    }

    const terrainY = sampleTerrainHeight(racer.x, level.mountains, level.cliffY);
    if (racer.y + 5 >= terrainY) {
      // Allow safe landing on the flat top of the launch cliff (when approaching from above, not stalled)
      const onFlatCliffTop =
        racer.x <= CLIFF_X - 2 &&
        terrainY === level.cliffY &&
        racer.y - racer.vy * dt <= level.cliffY - 1 &&
        racer.stallTimer <= 0;

      if (onFlatCliffTop) {
        racer.y = level.cliffY - 5;
        racer.vx = 0;
        racer.vy = 0;
        racer.state = 'landed';
        racer.endReason = 'LANDED ON LAUNCH CLIFF!';
        return 'landed';
      }

      if (isOverWater(level, racer.x)) {
        splashDown(racer);
        return 'ok';
      }

      if (terrainY < GROUND_Y - 1 || racer.stallTimer > 0) {
        // Hit a mountain/cliff face or hit the ground while stalled -> crash!
        racer.y = terrainY - 2;
        racer.vx = 0;
        racer.vy = 0;
        racer.state = 'crashing';
        racer.crashTimer = 0.75;
        racer.endReason =
          racer.stallTimer > 0
            ? 'STALLED INTO GROUND!'
            : racer.x <= CLIFF_X + 18
              ? 'CRASHED INTO LAUNCH CLIFF!'
              : 'CRASHED INTO MOUNTAIN!';
        spawnImpactPuffs(racer.x, terrainY - 1);
        if (isHeard(racer)) sidAudio.playCrash();
        return 'ok';
      }
      racer.y = GROUND_Y - 5;
      racer.vx = 0;
      racer.vy = 0;
      racer.state = 'landed';
      racer.endReason = level.oneWay && racer.finished ? 'LANDED IN THE GOAL FIELD!' : 'SANK OUT - SAFE LANDING';
      return 'landed';
    }
  } else if (racer.state === 'falling') {
    racer.vy = Math.min(95, racer.vy + 110 * dt);
    racer.x += racer.vx * dt;
    racer.y += racer.vy * dt;

    const terrainY = sampleTerrainHeight(racer.x, level.mountains, level.cliffY);
    if (racer.y + 5 >= terrainY && isOverWater(level, racer.x)) {
      splashDown(racer);
    } else if (racer.y + 5 >= terrainY) {
      racer.y = terrainY - 2;
      racer.vx = 0;
      racer.vy = 0;
      racer.state = 'crashing';
      racer.crashTimer = 0.65;
      racer.endReason = racer.endReason || 'CRASHED ON DESERT!';
      spawnImpactPuffs(racer.x, terrainY - 1);
      if (isHeard(racer)) sidAudio.playCrash();
    }
  } else if (racer.state === 'crashing') {
    racer.crashTimer -= dt;
    if (racer.crashTimer <= 0) {
      racer.state = 'crashed';
      return 'crashed';
    }
  }
  return 'ok';
}

function beginPlayer2Turn() {
  turnPlayer = 2;
  elapsedTime = 0;
  const saved = {
    windX: level.windX,
    windSeed: level.windSeed,
    clouds: level.clouds.map((c) => ({ ...c, darkness: c.isStorm ? 0.1 : 0 })),
    mountains: level.mountains,
    lakes: level.lakes,
    sinkZones: level.sinkZones,
    dustDevils: level.dustDevils.map((d) => ({ ...d })),
  };
  level = makeLevel(levelIndex);
  Object.assign(level, saved);
  seedThermalsForLevel();
  thermalSpawnTimer = getDifficulty().thermalIntervalMin;
  resetAllRacers();
  state = 'playing';
  announce('Player 2 turn. Press Space to launch.');
}

function continueAfterSummary() {
  if (lives <= 0) {
    startNewGame();
  } else {
    elapsedTime = 0;
    resetAllRacers();
    state = 'playing';
    announce(`Ready on launch cliff. ${lives} ${lives === 1 ? 'glider' : 'gliders'} left.`);
  }
}

function isDown(racer) {
  return racer.state === 'crashed' || racer.state === 'landed';
}

// The player is down without finishing and the virtual pilot is still flying
function isWatchingPilot() {
  return gameMode === '1p_ai' && state === 'playing' && isDown(glider) && !isDown(racer2);
}

// First across the line wins. If nobody finishes, the longest distance wins
function finishPilotRace() {
  const youFlew = Math.round(glider.bestProgress);
  const pilotFlew = Math.round(racer2.bestProgress);
  let youWin;
  if (glider.finished && racer2.finished) youWin = glider.finishTime <= racer2.finishTime;
  else if (glider.finished || racer2.finished) youWin = glider.finished;
  else youWin = youFlew >= pilotFlew;

  pilotScore[youWin ? 'you' : 'pilot'] += 1;
  const skill = PILOT_SKILLS[pilotSkillIdx].label;
  const describe = (racer, flew) =>
    racer.finished ? formatTime(racer.finishTime) : `${flew}M${isDown(racer) ? '' : ' (STILL FLYING)'}`;
  pilotResult = {
    title: youWin ? 'YOU WIN!' : 'PILOT WINS!',
    color: youWin ? C64.LIGHT_GREEN : C64.LIGHT_RED,
    lines: [
      { text: `YOU: ${describe(glider, youFlew)}`, color: C64.WHITE },
      { text: `${skill} PILOT: ${describe(racer2, pilotFlew)}`, color: C64.WHITE },
      { text: glider.endReason, color: C64.LIGHT_GREY },
    ],
  };
  if (!glider.finished && !racer2.finished) {
    pilotResult.lines.unshift({ text: 'NO FINISHERS: LONGEST DISTANCE WINS', color: C64.CYAN });
  }
  saveHighScore();
  state = level.singleCourse ? 'victory' : 'level_clear';
  stateTimer = 0;
  announce(`${pilotResult.title} ${pilotResult.lines.map((l) => l.text).join('. ')}`);
}

// The player is down: play out the rest of the pilot's flight at once, then show the true result
function skipPilotFlight() {
  fastForward = true;
  for (let t = 0; t < 900 && state === 'playing'; t += 1 / 60) updatePlaying(1 / 60);
  fastForward = false;
  if (state === 'playing') finishPilotRace();
}

function handlePilotRace(p1Status, p2Status) {
  if (p1Status === 'crossed_finish') {
    showBanner(`${racer2.finished ? 'SECOND' : 'FIRST'}! ${getLandingHint()}`, 4.0);
  } else if (p2Status === 'crossed_finish') {
    showBanner(glider.finished ? 'PILOT FINISHED' : 'PILOT FINISHED FIRST!', 3.0);
  } else if (isDown(racer2) && p2Status !== 'ok' && !racer2.finished) {
    showBanner(p2Status === 'crashed' ? 'PILOT CRASHED!' : 'PILOT LANDED OUT!', 3.0);
  }
  if (p1Status === 'landed') sidAudio.playTurn();
  if (isDown(glider) && (glider.finished || racer2.finished || isDown(racer2))) finishPilotRace();
}

// Ends a two-player race. First across the line wins. If nobody finishes, the longest distance wins
function finishMatch() {
  const flew = [glider, racer2].map((r) => Math.round(r.bestProgress));
  const winner = raceWinner || (flew[0] === flew[1] ? 0 : flew[0] > flew[1] ? 1 : 2);
  if (winner) matchWins[winner - 1] += 1;
  const notes = [glider, racer2].map((r, i) => {
    if (r.finished) return raceWinner === i + 1 ? formatTime(elapsedTime) : 'FINISHED SECOND';
    return `${flew[i]}M${isDown(r) ? '' : ' (STILL FLYING)'}`;
  });
  const result = { winner, finished: raceWinner > 0, time: elapsedTime, notes, wins: [...matchWins] };
  if (gameMode === 'net_2p') netManager.send({ t: 'result', result, step: startReadyStep() });
  showMatchResult(result);
}

function showMatchResult(result) {
  matchResult = result;
  elapsedTime = result.time;
  state = level.singleCourse ? 'victory' : 'level_clear';
  stateTimer = 0;
  showPauseButton();
  announce(`${getMatchTitle()} ${getMatchLines().map((l) => l.text).join('. ')}`);
}

// 1 or 2 in a network race, 0 when both players share this screen
function getOwnNumber() {
  if (gameMode !== 'net_2p') return 0;
  return netManager.role === 'guest' ? 2 : 1;
}

function getPlayerName(n) {
  const own = getOwnNumber();
  if (!own) return `PLAYER ${n}`;
  return n === own ? 'YOU' : 'OTHER PILOT';
}

const isSeriesOver = () => state === 'victory' && !level.singleCourse;

// Who won the race, or the series once it is over: 1, 2, or 0 for a tie
function getMatchWinner() {
  if (!isSeriesOver()) return matchResult.winner;
  const [a, b] = matchResult.wins;
  return a === b ? 0 : a > b ? 1 : 2;
}

function getMatchTitle() {
  const winner = getMatchWinner();
  const series = isSeriesOver() ? ' THE SERIES' : '';
  if (!winner) return isSeriesOver() ? 'SERIES TIED!' : 'TIE!';
  const own = getOwnNumber();
  if (!own) return isSeriesOver() ? `P${winner} WINS THE SERIES!` : `PLAYER ${winner} WINS!`;
  return winner === own ? `YOU WIN${series}!` : `YOU LOSE${series}`;
}

function getMatchLines() {
  const { finished, notes, wins } = matchResult;
  const names = [1, 2].map(getPlayerName);
  const tally = { text: `RACES WON  ${names[0]}:${wins[0]}  ${names[1]}:${wins[1]}`, color: C64.CYAN };
  if (isSeriesOver()) return [tally];
  return [
    ...(finished ? [] : [{ text: 'NO FINISHERS: LONGEST DISTANCE WINS', color: C64.CYAN }]),
    ...names.map((name, i) => ({ text: `${name}: ${notes[i]}`, color: C64.WHITE })),
    level.singleCourse ? { text: level.name, color: C64.LIGHT_GREY } : tally,
  ];
}

function handleFinishOrCrash(p1Status, p2Status) {
  if (gameMode === '1p_ai') {
    handlePilotRace(p1Status, p2Status);
    return;
  }

  if (gameMode === '2p_sim' || gameMode === 'net_2p') {
    if (!raceWinner) {
      if (p1Status === 'crossed_finish' || glider.finished) {
        raceWinner = 1;
        showBanner(`P1 FINISHED! ${getLandingHint()}`, 3.5);
        announce(`Player 1 crossed finish! ${getLandingHint()}.`);
      } else if (p2Status === 'crossed_finish' || racer2.finished) {
        raceWinner = 2;
        showBanner(`P2 FINISHED! ${getLandingHint()}`, 3.5);
        announce(`Player 2 crossed finish! ${getLandingHint()}.`);
      }
    }

    const p1Done = glider.state === 'crashed' || glider.state === 'landed';
    const p2Done = racer2.state === 'crashed' || racer2.state === 'landed';

    if (raceWinner ? (raceWinner === 1 ? p1Done : p2Done) : p1Done && p2Done) {
      finishMatch();
      return;
    }

    if (p1Status === 'landed' || p2Status === 'landed') sidAudio.playTurn();

    if (p1Status === 'crashed' || p1Status === 'landed') {
      showBanner(`P1 ${p1Status.toUpperCase()}!`, 1.8);
    } else if (p2Status === 'crashed' || p2Status === 'landed') {
      showBanner(`P2 ${p2Status.toUpperCase()}!`, 1.8);
    }
    return;
  }

  if (gameMode === '2p_turn') {
    if (p1Status === 'crossed_finish') {
      showBanner(`P${turnPlayer} FINISHED! NOW LAND SAFELY`, 3.5);
      announce(`Player ${turnPlayer} finished in ${formatTime(glider.finishTime)}! ${getLandingHint()}.`);
      return;
    }
    if (p1Status === 'crashed' || p1Status === 'landed') {
      if (p1Status === 'landed') sidAudio.playTurn();

      if (turnPlayer === 1) {
        p1TurnTime = glider.finished ? glider.finishTime : null;
        summaryReason = glider.finished
          ? (p1Status === 'landed' ? 'COURSE COMPLETED!' : `${glider.endReason} (TIME KEPT)`)
          : glider.endReason;
        state = 'turn_handoff';
        announce(`Player 1 ${p1TurnTime != null ? `finished in ${formatTime(p1TurnTime)}` : glider.endReason}. Player 2 press Space.`);
      } else {
        p2TurnTime = glider.finished ? glider.finishTime : null;
        if (p1TurnTime == null && p2TurnTime == null) matchWinnerText = 'NO FINISHER!';
        else if (p2TurnTime == null) matchWinnerText = 'PLAYER 1 WINS!';
        else if (p1TurnTime == null) matchWinnerText = 'PLAYER 2 WINS!';
        else if (p1TurnTime < p2TurnTime) matchWinnerText = 'PLAYER 1 WINS!';
        else if (p2TurnTime < p1TurnTime) matchWinnerText = 'PLAYER 2 WINS!';
        else matchWinnerText = 'TIE MATCH!';
        state = 'level_clear';
        stateTimer = 0;
      }
    }
    return;
  }

  // 1P Elapsed Time mode
  if (p1Status === 'crossed_finish') {
    showBanner(`FINISH! ${getLandingHint()}`, 4.0);
    announce(`Finish crossed in ${formatTime(glider.finishTime)}! ${getLandingHint()}.`);
    return;
  }

  if (p1Status === 'crashed' || p1Status === 'landed') {
    if (glider.finished) {
      // Finished the race: post-finish crash does NOT cost a glider!
      if (p1Status === 'landed') sidAudio.playTurn();
      summaryReason =
        p1Status === 'landed' ? glider.endReason : `${glider.endReason} (NO GLD LOST)`;
      state = 'level_clear';
      stateTimer = 0;
      announce(`Course ${level.id} complete! Elapsed Time ${formatTime(glider.finishTime)}.`);
    } else {
      if (p1Status === 'crashed') {
        summaryTitle = isOverWater(level, glider.x) ? 'SPLASH!' : 'CRASHED!';
        summaryColor = C64.LIGHT_RED;
      } else {
        sidAudio.playTurn();
        summaryTitle = 'LANDED';
        summaryColor = C64.YELLOW;
      }
      summaryReason = glider.endReason;
      lives -= 1;
      saveHighScore();
      state = 'flight_summary';
      announce(`${summaryTitle} ${summaryReason}. Elapsed Time ${formatTime(elapsedTime)}.`);
    }
  }
}

function updatePlaying(dt) {
  updateClouds(dt);
  const isGuestNet = gameMode === 'net_2p' && netManager.role === 'guest';
  if (isGuestNet) moveThermalsAndHazards(dt);
  else updateThermalsAndHazards(dt);

  if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
  if (lightningFlash > 0) lightningFlash = Math.max(0, lightningFlash - dt);
  if (activeBolt) {
    activeBolt.timer -= dt;
    if (activeBolt.timer <= 0) activeBolt = null;
  }

  for (let i = impactPuffs.length - 1; i >= 0; i--) {
    const p = impactPuffs[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.r += 4 * dt;
    p.life -= dt;
    if (p.life <= 0) impactPuffs.splice(i, 1);
  }

  if (glider.state === 'ready' && (!isGuestNet || racer2.state === 'ready')) return;

  const timerStopped =
    ((gameMode === '1p_time' || gameMode === '2p_turn' || gameMode === '1p_ai') && glider.finished) ||
    ((gameMode === '2p_sim' || gameMode === 'net_2p') && raceWinner > 0);
  if (!timerStopped) {
    elapsedTime += dt;
  }

  let p1Status = 'ok';
  let p2Status = 'ok';

  if (gameMode === 'net_2p') {
    if (netManager.role === 'host') {
      p1Status = updateHumanRacer(glider, p1Keys, dt, 'P1', true);
      // Smoothly extrapolate P2 between 50ms packets
      if (racer2.state === 'flying' || racer2.state === 'falling') {
        racer2.x += racer2.vx * dt;
        racer2.y += racer2.vy * dt;
      }
      netSyncTimer -= dt;
      if (netSyncTimer <= 0) {
        netSyncTimer = 0.05;
        netManager.send({
          t: 'state',
          et: elapsedTime,
          wind: level.windX,
          windSeed: level.windSeed,
          p1: {
            x: glider.x,
            y: glider.y,
            vx: glider.vx,
            vy: glider.vy,
            f: glider.facing,
            p: glider.pitch,
            db: glider.diveBoost,
            sl: glider.stallTimer,
            tt: glider.turnTimer,
            leg: glider.leg,
            st: glider.state,
            fin: glider.finished,
            w: getWingKind(getWingFor(glider)),
          },
          ...(netSyncCount++ % THERMAL_SYNC_EVERY === 0 ? { th: level.thermals, dd: level.dustDevils } : {}),
        });
      }
      glider.bestProgress = Math.max(glider.bestProgress, getProgress(glider));
      handleFinishOrCrash(p1Status, p2Status);
    } else {
      // Guest controls racer2 locally and smoothly extrapolates P1 between packets
      if (glider.state === 'flying' || glider.state === 'falling') {
        glider.x += glider.vx * dt;
        glider.y += glider.vy * dt;
      }
      p2Status = updateHumanRacer(racer2, p1Keys, dt, 'P2', true);
      racer2.bestProgress = Math.max(racer2.bestProgress, getProgress(racer2));
      if (p2Status === 'crossed_finish') showBanner(`YOU FINISHED! ${getLandingHint()}`, 3.5);
      netSyncTimer -= dt;
      if (netSyncTimer <= 0) {
        netSyncTimer = 0.05;
        netManager.send({
          t: 'p2',
          x: racer2.x,
          y: racer2.y,
          vx: racer2.vx,
          vy: racer2.vy,
          f: racer2.facing,
          p: racer2.pitch,
          db: racer2.diveBoost,
          sl: racer2.stallTimer,
          tt: racer2.turnTimer,
          leg: racer2.leg,
          st: racer2.state,
          er: racer2.endReason,
          bp: racer2.bestProgress,
          fin: racer2.finished,
          w: getWingKind(getWingFor(racer2)),
        });
      }
      if (p2Status === 'crashed' || p2Status === 'landed') {
        showBanner(`P2 ${p2Status.toUpperCase()}!`, 1.8);
      }
    }
  } else {
    p1Status = updateHumanRacer(
      glider,
      p1Keys,
      dt,
      gameMode === '2p_turn' ? `P${turnPlayer}` : 'P1',
      true
    );

    if (
      gameMode === '2p_sim' &&
      (racer2.state === 'flying' || racer2.state === 'falling' || racer2.state === 'crashing')
    ) {
      p2Status = updateHumanRacer(racer2, p2Keys, dt, 'P2', false);
    }
    if (gameMode === '2p_sim') {
      for (const r of [glider, racer2]) r.bestProgress = Math.max(r.bestProgress, getProgress(r));
    }

    if (gameMode === '1p_ai' && racer2.ai && !isDown(racer2)) {
      const facing = updatePilot(racer2, level, getWingSpecs(racer2), varioMode, dt);
      if (facing !== racer2.facing && racer2.turnTimer <= 0) turnRacer(racer2, facing, false);
      p2Status = updateHumanRacer(racer2, racer2.ai.keys, dt, 'PILOT', false);
      glider.bestProgress = Math.max(glider.bestProgress, getProgress(glider));
      racer2.bestProgress = Math.max(racer2.bestProgress, getProgress(racer2));
    } else if (gameMode === '1p_ai') {
      glider.bestProgress = Math.max(glider.bestProgress, getProgress(glider));
    }

    handleFinishOrCrash(p1Status, p2Status);
  }

  // Variometer audio beeps in Vario Mode
  if (varioMode) {
    const varioRacer = gameMode === 'net_2p' && netManager.role === 'guest' ? racer2 : glider;
    if (varioRacer.state === 'flying') {
      varioBeepTimer -= dt;
      if (varioBeepTimer <= 0) {
        if (varioRacer.vy < -1.0) {
          sidAudio.playVarioBeep(varioRacer.vy);
          const climb = Math.min(1, (-varioRacer.vy - 1.0) / 14);
          varioBeepTimer = Math.max(0.14, 0.42 - climb * 0.28);
        } else if (varioRacer.vy > 1.5) {
          sidAudio.playVarioBeep(varioRacer.vy);
          const sink = Math.min(1, (varioRacer.vy - 1.5) / 14);
          varioBeepTimer = Math.max(0.45, 0.80 - sink * 0.35);
        } else {
          varioBeepTimer = 0.1;
        }
      }
    }
  }

  // In Network 2P, switch camera to follow the surviving player ~2s after local player dies/lands out
  let spectating = false;
  if (gameMode === 'net_2p' || gameMode === '1p_ai') {
    const localRacer = netManager.role === 'guest' ? racer2 : glider;
    const remoteRacer = netManager.role === 'guest' ? glider : racer2;
    const localOut = localRacer.state === 'crashed' || localRacer.state === 'landed';
    const remoteAlive =
      remoteRacer.state === 'flying' ||
      remoteRacer.state === 'falling' ||
      remoteRacer.state === 'crashing';
    if (localOut && remoteAlive) {
      const prevTimer = spectateTimer;
      spectateTimer += dt;
      if (spectateTimer >= 2.0) {
        spectating = true;
        if (prevTimer < 2.0) {
          const watchLabel = netManager.role === 'guest' ? 'P1' : 'P2';
          const skipWord = isMobileDevice() ? 'GO' : 'SPACE';
          showBanner(gameMode === '1p_ai' ? `WATCHING PILOT  ${skipWord}: SKIP` : `WATCHING ${watchLabel}`, 3.5);
        }
      }
    } else {
      spectateTimer = 0;
    }
  } else {
    spectateTimer = 0;
  }

  // Camera tracking
  let focusX = glider.x;
  if (gameMode === 'net_2p' || gameMode === '1p_ai') {
    if (spectating) {
      focusX = netManager.role === 'guest' ? glider.x : racer2.x;
    } else {
      focusX = netManager.role === 'guest' ? racer2.x : glider.x;
    }
  } else if (gameMode === '2p_sim') {
    if (glider.state === 'crashed' && racer2.state !== 'crashed') focusX = racer2.x;
    else if (racer2.state !== 'crashed') focusX = (glider.x + racer2.x) * 0.5;
  }
  const targetCamX = Math.max(0, Math.min(level.length - SCREEN_W, focusX - SCREEN_W * 0.42));
  camX += (targetCamX - camX) * Math.min(1, dt * 4.5);
}

function drawHud() {
  ctx.fillStyle = C64.BLACK;
  ctx.fillRect(0, 0, SCREEN_W, HUD_H);
  ctx.fillStyle = C64.LIGHT_BLUE;
  ctx.fillRect(0, HUD_H - 1, SCREEN_W, 1);

  const isGuest = gameMode === 'net_2p' && netManager.role === 'guest';
  const isSpectating = (gameMode === 'net_2p' || gameMode === '1p_ai') && spectateTimer >= 2.0;
  const hudRacer = isSpectating ? (isGuest ? glider : racer2) : isGuest ? racer2 : glider;
  const airspeedVal = hudRacer.state === 'flying' ? getAirspeed(hudRacer) : 0;
  const groundspeedVal = hudRacer.state === 'flying' ? hudRacer.vx : 0;

  if (gameMode === '1p_ai') {
    const lead = Math.round(getProgress(glider) - getProgress(racer2));
    drawPixelText(ctx, `GAP:${lead < 0 ? '-' : '+'}${Math.abs(lead)}`, 4, 4, lead < 0 ? C64.LIGHT_RED : C64.LIGHT_GREEN, 1);
  } else if (gameMode === '2p_sim' || gameMode === 'net_2p') {
    drawPixelText(ctx, `P1:${glider.leg === 'out' ? 'O' : glider.leg === 'back' ? 'B' : 'L'} P2:${racer2.leg === 'out' ? 'O' : racer2.leg === 'back' ? 'B' : 'L'}`, 4, 4, C64.YELLOW, 1);
  } else if (gameMode === '2p_turn') {
    drawPixelText(ctx, `P${turnPlayer}:${glider.leg === 'out' ? 'OUT' : glider.leg === 'back' ? 'BCK' : 'LND'}`, 4, 4, C64.YELLOW, 1);
  } else {
    drawPixelText(ctx, `GLD:${lives}`, 4, 4, C64.LIGHT_GREEN, 1);
  }

  drawPixelText(ctx, `AS:${formatSpeed(airspeedVal)}`, 60, 4, C64.WHITE, 1);
  drawPixelText(ctx, `GS:${formatSpeed(groundspeedVal)}`, 93, 4, C64.LIGHT_GREEN, 1);

  const currentWind = getWindAt(level, hudRacer.x);
  const windArrow = currentWind >= 0 ? '>' : '<';
  drawPixelText(ctx, `WND:${windArrow}${formatSpeed(currentWind)}`, 126, 4, C64.CYAN, 1);
  drawPixelText(ctx, speedUnits === 'kmh' ? 'KM/H' : 'MPH', 171, 4, C64.LIGHT_GREY, 1);

  const diff = getDifficulty();
  const diffShort = diff.id === 'medium' ? 'MED' : diff.label;
  const diffColor =
    diff.id === 'easy' ? C64.LIGHT_GREEN : diff.id === 'hard' ? C64.LIGHT_RED : C64.YELLOW;
  drawPixelText(ctx, diffShort, 198, 4, diffColor, 1);

  if (varioMode) {
    drawPixelText(ctx, 'VARIO', 225, 4, C64.YELLOW, 1);
  } else {
    // Speed-to-Fly / Vertical Speed Indicator (hidden in Vario Mode)
    const vs = hudRacer.state === 'flying' ? -hudRacer.vy : 0;
    const vsAbs = Math.min(99, Math.round(Math.abs(vs)));
    let vsColor = C64.LIGHT_GREY;
    if (hudRacer.state === 'flying') {
      if (vs >= 1.0) vsColor = vs >= 10 ? C64.WHITE : C64.LIGHT_GREEN;
      else if (vs > -1.2) vsColor = C64.CYAN;
      else if (vs <= -4.5) vsColor = C64.LIGHT_RED;
      else vsColor = C64.YELLOW;
    }
    // Crisp 5x5 pixel arrow (up if climbing, down if sinking)
    ctx.fillStyle = vsColor;
    if (vs >= 0.5) {
      ctx.fillRect(227, 4, 1, 1);
      ctx.fillRect(226, 5, 3, 1);
      ctx.fillRect(225, 6, 5, 1);
      ctx.fillRect(227, 7, 1, 3);
    } else if (hudRacer.state === 'flying') {
      ctx.fillRect(227, 4, 1, 3);
      ctx.fillRect(225, 7, 5, 1);
      ctx.fillRect(226, 8, 3, 1);
      ctx.fillRect(227, 9, 1, 1);
    } else {
      ctx.fillRect(225, 7, 4, 1);
    }
    const sign = vs >= 0.5 ? '+' : hudRacer.state === 'flying' && vs <= -0.5 ? '-' : ' ';
    drawPixelText(ctx, `${sign}${String(vsAbs).padStart(2, '0')}`, 232, 4, vsColor, 1);
  }

  drawPixelText(ctx, `TIME:${formatTime(elapsedTime)}`, 316, 4, C64.LIGHT_GREY, 1, 'right');

  const legProgress = hudRacer.leg === 'out'
    ? Math.max(0, Math.min(1, (hudRacer.x - CLIFF_X) / (level.pylonX - CLIFF_X))) * (level.oneWay ? 1 : 0.5)
    : hudRacer.leg === 'back'
      ? 0.5 + Math.max(0, Math.min(1, (level.pylonX - hudRacer.x) / (level.pylonX - level.finishX))) * 0.5
      : 1.0;

  ctx.fillStyle = C64.DARK_GREY;
  ctx.fillRect(6, 14, SCREEN_W - 12, 4);
  ctx.fillStyle = hudRacer.leg === 'out' ? C64.CYAN : C64.LIGHT_GREEN;
  ctx.fillRect(6, 14, Math.round((SCREEN_W - 12) * legProgress), 4);
  if (gameMode === '1p_ai' && state !== 'title') {
    const total = level.pylonX - CLIFF_X + (level.oneWay ? 0 : level.pylonX - level.finishX);
    ctx.fillStyle = C64.WHITE;
    ctx.fillRect(6 + Math.round(((SCREEN_W - 14) * getProgress(racer2)) / total), 12, 2, 8);
  }

  if (level.oneWay) {
    // Mark where the lakes are along the course
    const barX = (x) => 6 + ((SCREEN_W - 12) * (x - CLIFF_X)) / (level.pylonX - CLIFF_X);
    ctx.fillStyle = C64.LIGHT_BLUE;
    for (const lake of level.lakes || []) {
      ctx.fillRect(Math.round(barX(lake.x0)), 18, Math.round(barX(lake.x1) - barX(lake.x0)), 2);
    }
  } else {
    ctx.fillStyle = C64.YELLOW;
    ctx.fillRect(Math.round(SCREEN_W / 2) - 1, 13, 2, 6);
  }
}

function drawOffscreenIndicator(racer, label, color) {
  if (racer.state === 'crashed' || racer.finished) return;
  const sx = racer.x - camX;
  if (sx < 6) {
    drawPixelText(ctx, `<${label}`, 4, Math.max(HUD_H + 6, Math.min(GROUND_Y - 12, racer.y)), color, 1);
  } else if (sx > SCREEN_W - 6) {
    drawPixelText(ctx, `${label}>`, SCREEN_W - 4, Math.max(HUD_H + 6, Math.min(GROUND_Y - 12, racer.y)), color, 1, 'right');
  }
}

function drawOverlayBox(title, lines, titleColor = C64.YELLOW, rowH = 12) {
  // Leave the bottom of the screen for the message window
  const boxH = netChat.hidden ? Math.max(122, 40 + lines.length * rowH) : 38 + lines.length * rowH;
  const boxY = netChat.hidden ? Math.max(HUD_H + 4, Math.round((SCREEN_H + HUD_H - boxH) / 2)) : HUD_H + 4;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.84)';
  ctx.fillRect(24, boxY, SCREEN_W - 48, boxH);
  ctx.fillStyle = C64.LIGHT_BLUE;
  ctx.fillRect(24, boxY, SCREEN_W - 48, 2);
  ctx.fillRect(24, boxY + boxH - 2, SCREEN_W - 48, 2);
  ctx.fillRect(24, boxY, 2, boxH);
  ctx.fillRect(SCREEN_W - 26, boxY, 2, boxH);

  drawPixelText(ctx, title, SCREEN_W / 2, boxY + 10, titleColor, 2, 'center', C64.BLACK);
  lines.forEach((line, idx) => {
    drawPixelText(ctx, line.text, SCREEN_W / 2, boxY + 33 + idx * rowH, line.color || C64.WHITE, 1, 'center');
  });
}

function render() {
  const scale = canvas.width / SCREEN_W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, SCREEN_W, SCREEN_H);

  drawBackground(ctx, level, camX, graphicsStyle);
  if (state === 'title' || !varioMode) {
    drawSinkZones(ctx, level.sinkZones, camX, elapsed, graphicsStyle);
    drawThermals(ctx, level.thermals, camX, elapsed, glider.activeThermal, graphicsStyle);
  } else if (varioMode) {
    drawThermalBirds(ctx, level.thermals, camX, elapsed, graphicsStyle);
  }
  drawTerrain(ctx, level, camX, graphicsStyle);
  if (state === 'title' || !varioMode) {
    drawRidgeWisps(ctx, level, camX, elapsed, getWindAt);
  }
  drawDustDevils(ctx, level.dustDevils, camX, elapsed, graphicsStyle);
  drawClouds(ctx, level.clouds, camX, elapsed, graphicsStyle);

  if (state !== 'title') {
    if (hasSecondGlider()) {
      if (racer2.state === 'crashing' || racer2.state === 'crashed') {
        drawWreckage(ctx, racer2, camX, true, graphicsStyle, getWingKind(getWingFor(racer2)));
      } else {
        drawGlider(ctx, racer2, camX, elapsed, true, graphicsStyle, getWingKind(getWingFor(racer2)));
      }
    }
    if (glider.state === 'crashing' || glider.state === 'crashed') {
      drawWreckage(ctx, glider, camX, gameMode === '2p_turn' && turnPlayer === 2, graphicsStyle, getWingKind(getWingFor(glider)));
    } else {
      drawGlider(ctx, glider, camX, elapsed, gameMode === '2p_turn' && turnPlayer === 2, graphicsStyle, getWingKind(getWingFor(glider)));
    }
    // Sunken wreckage sits below the lake surface
    if ([glider, racer2].some((r) => (r.state === 'crashing' || r.state === 'crashed') && isOverWater(level, r.x))) {
      drawWaterOverlay(ctx, level, camX, graphicsStyle);
    }
    drawImpactPuffs(ctx, impactPuffs, camX, graphicsStyle);
    if (gameMode === '1p_ai') {
      if (racer2.state !== 'landed') drawOffscreenIndicator(racer2, 'PILOT', C64.LIGHT_GREEN);
    } else if (gameMode === '2p_sim' || gameMode === 'net_2p') {
      drawOffscreenIndicator(glider, 'P1', C64.YELLOW);
      drawOffscreenIndicator(racer2, 'P2', C64.LIGHT_GREEN);
    }
  }

  if (activeBolt) {
    drawLightningBolt(ctx, activeBolt.x1 - camX, activeBolt.y1, activeBolt.x2 - camX, activeBolt.y2);
  }

  if (lightningFlash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, lightningFlash * 2.2)})`;
    ctx.fillRect(0, HUD_H, SCREEN_W, SCREEN_H - HUD_H);
  }

  drawHud();

  if (state === 'playing' && glider.state === 'ready') {
    const blink = Math.floor(elapsed * 3) % 2 === 0;
    const actionWord = isMobileDevice() ? 'GO' : 'SPACE';
    let readyLabel = `PRESS ${actionWord} TO LAUNCH`;
    if (gameMode === '2p_turn') readyLabel = `PLAYER ${turnPlayer}: PRESS ${actionWord}`;
    else if (gameMode === 'net_2p') readyLabel = getReadyPrompt();
    drawPixelText(ctx, readyLabel, SCREEN_W / 2, 74, blink ? C64.YELLOW : C64.WHITE, 1, 'center', C64.BLACK);
    if (level.tagline) {
      drawPixelText(ctx, level.tagline, SCREEN_W / 2, 60, C64.WHITE, 1, 'center', C64.BLACK);
    }
    if (controlMode === 'set') {
      const hint = isMobileDevice() ? 'SET SPEED: UP+DOWN FOR TRIM' : 'UP:SLOWER  DOWN:FASTER  T:TRIM';
      drawPixelText(ctx, hint, SCREEN_W / 2, 88, C64.CYAN, 1, 'center', C64.BLACK);
    }
  } else if (state === 'playing' && bannerTimer > 0) {
    drawPixelText(ctx, bannerMsg, SCREEN_W / 2, 60, C64.YELLOW, 1, 'center', C64.BLACK);
  } else if (state === 'playing' && glider.leg === 'landing' && glider.state === 'flying') {
    drawPixelText(ctx, `TIME STOPPED! ${getLandingHint()}`, SCREEN_W / 2, 60, C64.LIGHT_GREEN, 1, 'center', C64.BLACK);
  }

  if (state === 'title') {
    const modes = getAvailableModes();
    const totalRows = modes.length + SETTING_ROWS;
    const focusIdx = menuFocusIdx % totalRows;
    const activeModeIdx = selectedModeIdx % modes.length;
    const diff = getDifficulty();
    const diffColor =
      diff.id === 'easy' ? C64.LIGHT_GREEN : diff.id === 'hard' ? C64.LIGHT_RED : C64.YELLOW;

    const lines = modes.map((m, idx) => {
      const isFocused = idx === focusIdx;
      const isActive = idx === activeModeIdx;
      const prefix = isFocused ? '> ' : '  ';
      const suffix = isFocused ? ' <' : '  ';
      return {
        text: `${prefix}${m.label}${suffix}`,
        color: isFocused ? C64.LIGHT_GREEN : isActive ? C64.WHITE : C64.LIGHT_GREY,
      };
    });

    const varioFocused = focusIdx === modes.length;
    lines.push({
      text: `${varioFocused ? '> ' : '  '}VARIO MODE: ${varioMode ? 'ON (AUDIO ONLY)' : 'OFF'}${varioFocused ? ' <' : '  '}`,
      color: varioFocused ? C64.LIGHT_GREEN : varioMode ? C64.LIGHT_RED : C64.YELLOW,
    });

    const diffFocused = focusIdx === modes.length + 1;
    lines.push({
      text: `${diffFocused ? '> ' : '  '}DIFFICULTY: ${diff.label}${diffFocused ? ' <' : '  '}`,
      color: diffFocused ? C64.LIGHT_GREEN : diffColor,
    });

    const seriesFocused = focusIdx === modes.length + 2;
    lines.push({
      text: `${seriesFocused ? '> ' : '  '}SERIES: ${level.singleCourse ? 'SINGLE COURSE' : endlessMode ? 'ENDLESS' : '3-RACE'}${seriesFocused ? ' <' : '  '}`,
      color: seriesFocused ? C64.LIGHT_GREEN : endlessMode && !level.singleCourse ? C64.CYAN : C64.LIGHT_GREY,
    });

    const controlsFocused = focusIdx === modes.length + 3;
    lines.push({
      text: `${controlsFocused ? '> ' : '  '}CONTROLS: ${controlMode === 'set' ? 'SET SPEED' : 'CLASSIC'}${controlsFocused ? ' <' : '  '}`,
      color: controlsFocused ? C64.LIGHT_GREEN : controlMode === 'set' ? C64.CYAN : C64.LIGHT_GREY,
    });

    const courseFocused = focusIdx === modes.length + 4;
    lines.push({
      text: `${courseFocused ? '> ' : '  '}COURSE: ${courseList[courseIdx].label}${courseFocused ? ' <' : '  '}`,
      color: courseFocused ? C64.LIGHT_GREEN : courseIdx > 0 ? C64.CYAN : C64.LIGHT_GREY,
    });

    const pilotFocused = focusIdx === modes.length + 5;
    const pilotChosen = modes[activeModeIdx].id === '1p_ai';
    lines.push({
      text: `${pilotFocused ? '> ' : '  '}PILOT: ${PILOT_SKILLS[pilotSkillIdx].label}${pilotFocused ? ' <' : '  '}`,
      color: pilotFocused ? C64.LIGHT_GREEN : pilotChosen ? C64.CYAN : C64.LIGHT_GREY,
    });

    if (isMobileDevice()) {
      lines.push({ text: 'TAP LINE: SET   GO: START', color: C64.CYAN });
    } else {
      lines.push({ text: 'UP/DN: ROW  L/R: CHANGE', color: C64.CYAN });
      lines.push({ text: 'P1:ARROWS  P2:WASD  SPACE:GO', color: C64.YELLOW });
    }
    const { rowH, boxY } = getMenuLayout();
    drawOverlayBox('XC SKY RACE', lines, C64.YELLOW, rowH);

    // Draw clickable [?] User Guide button in the top-right corner of the main menu box
    const qx = SCREEN_W - 44;
    const qy = boxY + 8;
    ctx.fillStyle = C64.BLUE;
    ctx.fillRect(qx, qy, 14, 13);
    ctx.strokeStyle = C64.CYAN;
    ctx.lineWidth = 1;
    ctx.strokeRect(qx + 0.5, qy + 0.5, 13, 12);
    drawPixelText(ctx, '?', qx + 7, qy + 3, C64.YELLOW, 1, 'center');
  } else if (state === 'paused') {
    const lines = [{ text: `PRESS ${isMobileDevice() ? 'GO' : 'SPACE'} TO RESUME`, color: C64.CYAN }];
    if (gameMode === 'net_2p') {
      lines.unshift({ text: pausedByOther ? 'BY THE OTHER PILOT' : 'FOR BOTH PILOTS', color: C64.WHITE });
    }
    drawOverlayBox('PAUSED', lines);
  } else if (state === 'turn_handoff') {
    drawOverlayBox(
      'PLAYER 1 DONE',
      [
        { text: summaryReason, color: C64.YELLOW },
        { text: `P1 ELAPSED TIME: ${formatTime(p1TurnTime)}`, color: C64.WHITE },
        { text: 'PLAYER 2 READY ON CLIFF', color: C64.LIGHT_GREEN },
        { text: 'PRESS SPACE FOR P2 TURN', color: C64.CYAN },
      ],
      C64.CYAN
    );
  } else if (state === 'flight_summary') {
    const legDesc = level.oneWay ? 'STRAIGHT OUT TO GOAL' : glider.leg === 'out' ? 'OUTBOUND TO PYLON' : 'RETURN TO FINISH';
    const distMeters = Math.max(0, Math.round(glider.maxReachX - CLIFF_X));
    const actionWord = isMobileDevice() ? 'GO' : 'SPACE';
    let nextPrompt;
    if (lives <= 0) {
      nextPrompt = `PRESS ${actionWord} TO PLAY AGAIN`;
    } else {
      nextPrompt = `PRESS ${actionWord} (${lives} ${lives === 1 ? 'GLIDER' : 'GLIDERS'} LEFT)`;
    }
    drawOverlayBox(
      summaryTitle,
      [
        { text: summaryReason, color: C64.WHITE },
        { text: `ELAPSED TIME: ${formatTime(elapsedTime)}`, color: C64.CYAN },
        { text: `LEG: ${legDesc}`, color: C64.LIGHT_GREY },
        { text: `MAX DISTANCE: ${distMeters}M`, color: C64.LIGHT_GREEN },
        { text: nextPrompt, color: C64.YELLOW },
      ],
      summaryColor
    );
  } else if (gameMode === '1p_ai' && pilotResult && (state === 'level_clear' || state === 'victory')) {
    const word = isMobileDevice() ? 'GO' : 'SPACE';
    const { you, pilot } = pilotScore;
    if (state === 'victory' && !level.singleCourse) {
      const title = you > pilot ? 'YOU WIN THE SERIES!' : 'PILOT WINS SERIES!';
      drawOverlayBox(
        title,
        [
          { text: `COURSES WON  YOU:${you}  PILOT:${pilot}`, color: C64.WHITE },
          { text: `PRESS ${word} TO RACE AGAIN`, color: C64.YELLOW },
        ],
        you > pilot ? C64.LIGHT_GREEN : C64.LIGHT_RED
      );
    } else {
      const next =
        state === 'victory'
          ? { text: `PRESS ${word} TO RACE AGAIN`, color: C64.YELLOW }
          : { text: `COURSES WON  YOU:${you}  PILOT:${pilot}`, color: C64.CYAN };
      const lines = [...pilotResult.lines, next];
      if (state === 'level_clear') lines.push({ text: `PRESS ${word} TO CONTINUE`, color: C64.YELLOW });
      drawOverlayBox(pilotResult.title, lines, pilotResult.color);
    }
  } else if (matchResult && hasSecondGlider() && (state === 'level_clear' || state === 'victory')) {
    const winner = getMatchWinner();
    const own = getOwnNumber();
    const word = isMobileDevice() ? 'GO' : 'SPACE';
    const next = own ? getReadyPrompt() : `PRESS ${word} TO ${state === 'victory' ? 'RACE AGAIN' : 'CONTINUE'}`;
    drawOverlayBox(
      getMatchTitle(),
      [...getMatchLines(), { text: next, color: C64.YELLOW }],
      !winner ? C64.CYAN : own && winner !== own ? C64.LIGHT_RED : C64.LIGHT_GREEN
    );
  } else if (state === 'level_clear') {
    if (gameMode === '2p_turn') {
      drawOverlayBox(
        matchWinnerText,
        [
          { text: `P1 ELAPSED TIME: ${formatTime(p1TurnTime)}`, color: C64.YELLOW },
          { text: `P2 ELAPSED TIME: ${formatTime(p2TurnTime)}`, color: C64.LIGHT_GREEN },
          { text: 'PRESS SPACE TO PLAY AGAIN', color: C64.CYAN },
        ],
        C64.LIGHT_GREEN
      );
    } else {
      const resText = `ELAPSED TIME: ${formatTime(glider.finishTime ?? elapsedTime)}`;
      const landingNote = summaryReason || 'SAFE LANDING!';
      const nextMsg = level.singleCourse
        ? level.name
        : !endlessMode && levelIndex + 1 >= LEVELS.length
          ? 'FINISHING 3-RACE SERIES...'
          : `PREPARING COURSE ${level.id + 1}...`;
      drawOverlayBox(
        level.singleCourse ? getCompleteTitle() : `COURSE ${level.id} CLEAR!`,
        [
          { text: resText, color: C64.LIGHT_GREEN },
          { text: landingNote, color: C64.WHITE },
          { text: nextMsg, color: C64.CYAN },
        ],
        C64.LIGHT_GREEN
      );
    }
  } else if (state === 'game_over') {
    drawOverlayBox(
      'GAME OVER',
      [
        { text: `ELAPSED TIME: ${formatTime(elapsedTime)}`, color: C64.WHITE },
        { text: 'PRESS SPACE TO FLY AGAIN', color: C64.YELLOW },
      ],
      C64.LIGHT_RED
    );
  } else if (state === 'victory') {
    drawOverlayBox(
      level.singleCourse ? getCompleteTitle() : 'CHAMPION!',
      [
        ...(level.singleCourse ? [{ text: level.name, color: C64.WHITE }] : []),
        { text: `ELAPSED TIME: ${formatTime(elapsedTime)}`, color: C64.LIGHT_GREEN },
        { text: 'PRESS SPACE TO PLAY AGAIN', color: C64.YELLOW },
      ],
      C64.YELLOW
    );
  }
}

const MAX_SUB_DT = 1 / 120;
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.15, (now - lastTime) / 1000);
  lastTime = now;

  if (state === 'title') {
    elapsed += dt;
    camX = (camX + 14 * dt) % (level.length - SCREEN_W);
    updateClouds(dt);
  } else if (state === 'playing') {
    sidAudio.stopTitleMusic();
    elapsed += dt;
    // Step every display refresh evenly (smooth on 60Hz, 120Hz, 144Hz, 240Hz+)
    const steps = Math.max(1, Math.ceil(dt / MAX_SUB_DT));
    const subDt = dt / steps;
    for (let s = 0; s < steps; s++) {
      updatePlaying(subDt);
      if (state !== 'playing') break;
    }
  } else if (state === 'level_clear' && gameMode !== '2p_turn') {
    elapsed += dt;
    if (gameMode !== 'net_2p') {
      stateTimer += dt;
      if (stateTimer >= (hasSecondGlider() ? 8 : 2.4)) startNextLevel();
    }
  } else {
    elapsed += dt;
  }

  updateNetChat();
  render();
  requestAnimationFrame(loop);
}

// The Workshop's Check Course opens this page out of sight, with #check, and flies the virtual pilot alone.
// The player's glider is parked beside it, so thermals form as they would in a race
function flyCourse(course, wing, difficulty, skill) {
  courseList = [makeCourseEntry(course)];
  courseIdx = 0;
  selectedDiffIdx = difficulty;
  pilotSkillIdx = skill;
  wingType = getWingChoices().includes(wing) ? wing : 'hang';
  selectedModeIdx = getAvailableModes().findIndex((m) => m.id === '1p_ai');
  fastForward = true;
  startNewGame();
  launchRacers();
  glider.state = 'landed';
  const step = 1 / 60;
  const distance = course.distance * (level.oneWay ? 1 : 2);
  const limit = Math.max(900, distance / 6); // Seconds
  for (let t = 0; t < limit && state === 'playing' && !racer2.finished; t += step) {
    glider.x = racer2.x;
    glider.leg = racer2.leg;
    updatePlaying(step);
    elapsed += step;
  }
  return {
    finished: racer2.finished,
    time: racer2.finishTime,
    reason: isDown(racer2) ? racer2.endReason : 'STILL FLYING',
    x: Math.round(racer2.x),
    leg: racer2.leg,
    ridges: level.mountains.map(({ x, halfW }) => ({ x, halfW })),
  };
}

const isChecking = window !== window.parent && location.hash === '#check';
if (isChecking) {
  sidAudio.muted = true;
  window.flyCourse = flyCourse;
}

// Attempt autoplay on load, and unlock immediately on first user gesture anywhere
if (!isChecking) sidAudio.startTitleMusic();
const unlockAudioOnGesture = () => {
  sidAudio.ensureContext();
  if (state === 'title') {
    sidAudio.startTitleMusic();
  }
  if (sidAudio.ctx && sidAudio.ctx.state === 'running') {
    window.removeEventListener('pointerdown', unlockAudioOnGesture);
    window.removeEventListener('keydown', unlockAudioOnGesture);
  }
};
window.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true });
window.addEventListener('keydown', unlockAudioOnGesture, { passive: true });

if (!isChecking) requestAnimationFrame(loop);
