import { C64 } from './palette.js';
import { CLIFF_X, CLIFF_Y, GROUND_Y, HUD_H, SCREEN_H, SCREEN_W, WINGS } from './levels.js';

// Scenery colours. 'desert' is the original look.
const THEMES = {
  desert: {
    ground: ['#c45238', '#9e3b28', '#6b2217'],
    cliff: ['#c46a3b', '#8f4426', '#5e2816'],
    groundRim: '#e07a52',
    ripple: 'rgba(244, 178, 122, 0.35)',
    midHill: '#a85a40',
    mountainBase: '#6b271c',
    mountainLit: '#b54e34',
    mountainFace: '#9c402a',
    mountainHighlight: '#e08558',
    cliffRim: '#e89d68',
    cliffStrata: 'rgba(232, 157, 104, 0.3)',
    retroGround: C64.RED,
    retroRim: C64.LIGHT_RED,
    retroDither: C64.ORANGE,
    retroMountain: C64.BROWN,
    retroMountainLit: C64.ORANGE,
    retroPeak: C64.LIGHT_RED,
    retroCliffRim: C64.ORANGE,
  },
  valley: {
    sky: ['#2563ad', '#5b9bd8', '#a9d3ee', '#e4f1ea'],
    ground: ['#6aa84f', '#4d8a3e', '#2f5e2a'],
    cliff: ['#8d9078', '#6b6f5a', '#454a3c'],
    groundRim: '#93cc6b',
    ripple: 'rgba(196, 232, 150, 0.35)',
    farRidge: '#7fa3bd',
    midHill: '#5f9460',
    mountainBase: '#35552f',
    mountainLit: '#5b8c47',
    mountainFace: '#4a773b',
    mountainHighlight: '#b3b097',
    cliffRim: '#86bf5e',
    cliffStrata: 'rgba(214, 218, 194, 0.25)',
    trees: true,
    retroGround: C64.GREEN,
    retroRim: C64.LIGHT_GREEN,
    retroDither: C64.BROWN,
    retroMountain: C64.BROWN,
    retroMountainLit: C64.GREEN,
    retroPeak: C64.LIGHT_GREEN,
    retroCliffRim: C64.LIGHT_GREEN,
  },
  alpine: {
    sky: ['#174f9e', '#4488cf', '#9cc9ec', '#e8f2f7'],
    ground: ['#6fa35a', '#4c7f45', '#2c5230'],
    cliff: ['#9aa0a6', '#6c737b', '#434a52'],
    groundRim: '#a3cc7f',
    ripple: 'rgba(208, 232, 176, 0.3)',
    farRidge: '#7b93b0',
    midHill: '#3f6b4c',
    mountainBase: '#434c57',
    mountainLit: '#7d8792',
    mountainFace: '#606a76',
    mountainHighlight: '#a9b2bb',
    cliffRim: '#f4f8fb',
    cliffStrata: 'rgba(225, 232, 238, 0.22)',
    trees: true,
    snow: true,
    retroGround: C64.GREEN,
    retroRim: C64.LIGHT_GREEN,
    retroDither: C64.BROWN,
    retroMountain: C64.DARK_GREY,
    retroMountainLit: C64.GREY,
    retroPeak: C64.WHITE,
    retroCliff: C64.DARK_GREY,
    retroCliffRim: C64.WHITE,
  },
};

function getTheme(level) {
  return THEMES[level.theme] || THEMES.desert;
}

const gradientCache = new WeakMap();

function getCachedGradients(ctx, level) {
  let entry = gradientCache.get(ctx);
  if (!entry) {
    entry = { skies: {}, grounds: {}, cliffs: {} };
    gradientCache.set(ctx, entry);
  }
  const theme = getTheme(level);
  const themeKey = THEMES[level.theme] ? level.theme : 'desert';
  if (!entry.grounds[themeKey]) {
    const groundGrad = ctx.createLinearGradient(0, GROUND_Y, 0, SCREEN_H);
    groundGrad.addColorStop(0, theme.ground[0]);
    groundGrad.addColorStop(0.25, theme.ground[1]);
    groundGrad.addColorStop(1, theme.ground[2]);
    entry.grounds[themeKey] = groundGrad;

    const cliffGrad = ctx.createLinearGradient(0, level.cliffY ?? CLIFF_Y, 0, GROUND_Y);
    cliffGrad.addColorStop(0, theme.cliff[0]);
    cliffGrad.addColorStop(0.4, theme.cliff[1]);
    cliffGrad.addColorStop(1, theme.cliff[2]);
    entry.cliffs[themeKey] = cliffGrad;
  }
  const skyKey = theme.sky ? themeKey : level.id === 1 ? 1 : level.id === 2 ? 2 : 3;
  if (!entry.skies[skyKey]) {
    const skyGrad = ctx.createLinearGradient(0, HUD_H, 0, GROUND_Y);
    if (theme.sky) {
      skyGrad.addColorStop(0, theme.sky[0]);
      skyGrad.addColorStop(0.55, theme.sky[1]);
      skyGrad.addColorStop(0.85, theme.sky[2]);
      skyGrad.addColorStop(1, theme.sky[3]);
    } else if (skyKey === 1) {
      skyGrad.addColorStop(0, '#1e3c78');
      skyGrad.addColorStop(0.58, '#4a7ec7');
      skyGrad.addColorStop(0.86, '#93c4e8');
      skyGrad.addColorStop(1, '#f4c78e');
    } else if (skyKey === 2) {
      skyGrad.addColorStop(0, '#232c6b');
      skyGrad.addColorStop(0.55, '#6a529c');
      skyGrad.addColorStop(0.85, '#c9788e');
      skyGrad.addColorStop(1, '#f2b872');
    } else {
      skyGrad.addColorStop(0, '#163466');
      skyGrad.addColorStop(0.55, '#3b7fa8');
      skyGrad.addColorStop(0.85, '#8ad0c8');
      skyGrad.addColorStop(1, '#f5d293');
    }
    entry.skies[skyKey] = skyGrad;
  }
  return {
    skyGrad: entry.skies[skyKey],
    groundGrad: entry.grounds[themeKey],
    cliffGrad: entry.cliffs[themeKey],
  };
}

// Lake surface. Water fills the ground strip between the shores.
function drawLakes(ctx, level, camX, style) {
  const t = performance.now() / 1000;
  for (const lake of level.lakes || []) {
    const left = Math.max(-10, lake.x0 - camX);
    const right = Math.min(SCREEN_W + 10, lake.x1 - camX);
    if (right <= -10 || left >= SCREEN_W + 10) continue;

    if (style === 'modern') {
      // Sandy banks sloping into the water
      ctx.fillStyle = '#d9c48c';
      ctx.fillRect(left - 5, GROUND_Y, right - left + 10, 3);
      ctx.fillStyle = '#2b7fb8';
      ctx.fillRect(left, GROUND_Y, right - left, 5);
      ctx.fillStyle = '#1f659c';
      ctx.fillRect(left, GROUND_Y + 5, right - left, SCREEN_H - GROUND_Y - 5);
      ctx.fillStyle = '#a8dcf2';
      ctx.fillRect(left, GROUND_Y, right - left, 1);
    } else {
      ctx.fillStyle = C64.LIGHT_BLUE;
      ctx.fillRect(Math.round(left), GROUND_Y, Math.round(right - left), SCREEN_H - GROUND_Y);
      ctx.fillStyle = C64.CYAN;
      ctx.fillRect(Math.round(left), GROUND_Y, Math.round(right - left), 1);
    }

    // Drifting glints
    ctx.fillStyle = style === 'modern' ? 'rgba(214, 242, 255, 0.55)' : C64.CYAN;
    for (let wx = lake.x0 + 8; wx < lake.x1 - 14; wx += 23) {
      const gx = wx - camX + Math.sin(t * 0.9 + wx) * 4;
      if (gx < -12 || gx > SCREEN_W) continue;
      ctx.fillRect(style === 'modern' ? gx : Math.round(gx), GROUND_Y + 3 + ((wx * 7) % 3) * 3, 8, 1);
    }

    // A sailboat for scale
    const bx = lake.x0 + (lake.x1 - lake.x0) * 0.45 - camX;
    if (bx > -12 && bx < SCREEN_W + 12) {
      const by = GROUND_Y + 2 + Math.sin(t * 1.6) * 0.4;
      ctx.fillStyle = style === 'modern' ? '#7a4a2b' : C64.BROWN;
      ctx.fillRect(bx - 5, by - 2, 10, 2);
      ctx.fillStyle = style === 'modern' ? '#fbfbf5' : C64.WHITE;
      ctx.beginPath();
      ctx.moveTo(bx, by - 13);
      ctx.lineTo(bx + 5, by - 3);
      ctx.lineTo(bx, by - 3);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// Water drawn over a wreck, so it looks partly sunk
export function drawWaterOverlay(ctx, level, camX, style = 'modern') {
  for (const lake of level.lakes || []) {
    const left = Math.max(0, lake.x0 - camX);
    const right = Math.min(SCREEN_W, lake.x1 - camX);
    if (right <= left) continue;
    ctx.fillStyle = style === 'modern' ? 'rgba(43, 127, 184, 0.7)' : C64.LIGHT_BLUE;
    ctx.fillRect(left, GROUND_Y + 2, right - left, SCREEN_H - GROUND_Y - 2);
  }
}

// Scattered conifers on open ground. Decoration only.
function drawTrees(ctx, level, camX) {
  const spacing = 46;
  for (let i = Math.floor(camX / spacing) - 1; i * spacing < camX + SCREEN_W + spacing; i++) {
    const wx = i * spacing + ((i * 29) % 31);
    if (i < 2 || (i * 7) % 5 === 0 || wx > level.pylonX - 60) continue;
    if ((level.lakes || []).some((l) => wx > l.x0 - 14 && wx < l.x1 + 14)) continue;
    if ((level.towns || []).some((t) => wx > t.x0 - 8 && wx < t.x1 + 8)) continue;
    if (level.mountains.some((m) => Math.abs(wx - m.x) < m.halfW * 1.1)) continue;
    const x = wx - camX;
    const h = 7 + ((i * 13) % 5);
    ctx.fillStyle = '#5a3d25';
    ctx.fillRect(x - 0.6, GROUND_Y - 2, 1.2, 2);
    ctx.fillStyle = (i % 2) === 0 ? '#2c5a34' : '#376b3a';
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y - h);
    ctx.lineTo(x + 3, GROUND_Y - 1.5);
    ctx.lineTo(x - 3, GROUND_Y - 1.5);
    ctx.closePath();
    ctx.fill();
  }
}

// Lakeside town: [offset, width, wall height, roof height, wall colour, roof colour]. Decoration only.
const TOWN_HOUSES = [
  [0, 13, 7, 5, '#efe6d2', '#a8483a'],
  [17, 11, 9, 5, '#e3cfae', '#7b4a35'],
  [31, 15, 7, 6, '#f4f0e6', '#b4553f'],
  [50, 11, 12, 5, '#d9b98c', '#8f3f34'],
  // Church stands at offset 65 to 87
  [91, 12, 9, 5, '#f1e4c8', '#a8483a'],
  [106, 16, 8, 6, '#dfe3e2', '#5f6f7d'],
  [125, 11, 11, 5, '#efd9b4', '#b4553f'],
  [140, 14, 7, 5, '#f4f0e6', '#7b4a35'],
];

function drawGabledHouse(ctx, x, w, wallH, roofH, wall, roof) {
  ctx.fillStyle = wall;
  ctx.fillRect(x, GROUND_Y - wallH, w, wallH);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 1, GROUND_Y - wallH);
  ctx.lineTo(x + w / 2, GROUND_Y - wallH - roofH);
  ctx.lineTo(x + w + 1, GROUND_Y - wallH);
  ctx.closePath();
  ctx.fill();
}

function drawTowns(ctx, level, camX, style) {
  const modern = style === 'modern';
  for (const town of level.towns || []) {
    const tx = modern ? town.x0 - camX : Math.round(town.x0 - camX);
    if (tx > SCREEN_W + 10 || tx + (town.x1 - town.x0) < -10) continue;

    TOWN_HOUSES.forEach(([dx, w, wallH, roofH, wall, roof], i) => {
      const x = tx + dx;
      drawGabledHouse(ctx, x, w, wallH, roofH, modern ? wall : i % 2 ? C64.LIGHT_GREY : C64.WHITE, modern ? roof : C64.RED);
      ctx.fillStyle = modern ? '#4b5a68' : C64.BLUE;
      for (let wx = x + 2; wx + 2 <= x + w - 1; wx += 4) {
        for (let wy = GROUND_Y - wallH + 2; wy < GROUND_Y - 4; wy += 4) ctx.fillRect(wx, wy, 2, 2);
      }
      ctx.fillStyle = modern ? '#6b4a33' : C64.BROWN;
      ctx.fillRect(x + Math.floor(w / 2) - 1, GROUND_Y - 3, 2, 3);
    });

    // Church with a steeple
    const cx = tx + 65;
    const stone = modern ? '#e9e4d6' : C64.WHITE;
    const slate = modern ? '#46545f' : C64.DARK_GREY;
    drawGabledHouse(ctx, cx + 7, 15, 9, 6, stone, slate);
    ctx.fillStyle = stone;
    ctx.fillRect(cx, GROUND_Y - 17, 8, 17);
    ctx.fillStyle = slate;
    ctx.beginPath();
    ctx.moveTo(cx - 1, GROUND_Y - 17);
    ctx.lineTo(cx + 4, GROUND_Y - 28);
    ctx.lineTo(cx + 9, GROUND_Y - 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx + 3, GROUND_Y - 14, 2, 3);
    ctx.fillRect(cx + 11, GROUND_Y - 6, 2, 4);
    ctx.fillRect(cx + 16, GROUND_Y - 6, 2, 4);

    // Jetty reaching into the lake
    const lake = (level.lakes || []).find((l) => Math.abs(l.x0 - town.x1) < 60);
    if (lake) {
      const jx = lake.x0 - camX;
      ctx.fillStyle = modern ? '#7d5a3c' : C64.BROWN;
      ctx.fillRect(jx - 4, GROUND_Y - 1, 24, 1.5);
      for (let p = 4; p <= 18; p += 7) ctx.fillRect(jx + p, GROUND_Y - 1, 1, 5);
    }
  }
}

// Goal line for straight-out courses: a chequered gate, with a faint line up to the clouds
function drawGoal(ctx, level, camX, style) {
  const px = style === 'modern' ? level.pylonX - camX : Math.round(level.pylonX - camX);
  if (px < -120 || px > SCREEN_W + 30) return;
  const modern = style === 'modern';
  const topY = GROUND_Y - 40;

  ctx.fillStyle = modern ? 'rgba(255, 255, 255, 0.4)' : C64.WHITE;
  for (let y = HUD_H + 4; y < topY; y += 8) ctx.fillRect(px - 0.5, y, 1, 3);

  ctx.fillStyle = modern ? '#f5f7fa' : C64.WHITE;
  ctx.fillRect(px - 18, topY, 2, 40);
  ctx.fillRect(px + 16, topY, 2, 40);
  ctx.fillRect(px - 18, topY, 36, 8);
  ctx.fillStyle = modern ? '#1d232e' : C64.BLACK;
  for (let i = 0; i < 9; i++) ctx.fillRect(px - 18 + i * 4, topY + (i % 2) * 4, 4, 4);

  // Wind flag in the landing field
  const fx = px + 90;
  const wDir = level.windX >= 0 ? 1 : -1;
  ctx.fillStyle = modern ? '#e6edf5' : C64.WHITE;
  ctx.fillRect(fx - 0.5, GROUND_Y - 22, 1, 22);
  ctx.fillStyle = modern ? '#e6392f' : C64.YELLOW;
  ctx.fillRect(wDir > 0 ? fx + 0.5 : fx - 9.5, GROUND_Y - 22, 9, 4);
}

// Distant snow-capped range behind the alpine foothills
function drawFarPeaks(ctx, farPx) {
  const spacing = 44;
  const first = Math.floor(farPx / spacing) - 1;
  for (let idx = first; idx * spacing < farPx + SCREEN_W + spacing; idx++) {
    const x = idx * spacing - farPx + (Math.abs(idx * 17) % 15);
    const h = 38 + (Math.abs(idx * 23 + 5) % 24);
    const w = 30 + (Math.abs(idx * 11) % 10);
    const top = GROUND_Y - h;
    ctx.fillStyle = idx % 2 ? '#8aa1bc' : '#7b93b0';
    ctx.beginPath();
    ctx.moveTo(x - w, GROUND_Y);
    ctx.lineTo(x, top);
    ctx.lineTo(x + w, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    // Snow cap with a ragged lower edge, following the slopes
    const d = h * 0.36;
    const half = (w * d) / h;
    ctx.fillStyle = '#eef4fa';
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + half, top + d);
    ctx.lineTo(x + half * 0.4, top + d * 0.72);
    ctx.lineTo(x, top + d * 1.05);
    ctx.lineTo(x - half * 0.45, top + d * 0.7);
    ctx.lineTo(x - half, top + d);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawBackground(ctx, level, camX, style = 'modern') {
  if (style === 'modern') {
    // 16-bit SNES-style sky gradient + warm desert horizon
    ctx.fillStyle = getCachedGradients(ctx, level).skyGrad;
    ctx.fillRect(0, HUD_H, SCREEN_W, SCREEN_H - HUD_H);

    // Far parallax ridge layer (slowest)
    const farPx = camX * 0.14;
    const farOff = ((farPx % 32) + 32) % 32;
    const farBaseIdx = Math.floor(farPx / 32);
    ctx.fillStyle = getTheme(level).farRidge || (level.id === 2 ? '#594270' : '#5878a8');
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let k = -1; k <= Math.ceil(SCREEN_W / 32) + 1; k++) {
      const idx = farBaseIdx + k;
      const h = 16 + Math.abs((idx * 19 + 7) % 18);
      ctx.lineTo(k * 32 - farOff + 16, GROUND_Y - h);
    }
    ctx.lineTo(SCREEN_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();
    if (getTheme(level).snow) drawFarPeaks(ctx, farPx);

    // Mid parallax desert mesas & dunes
    const midPx = camX * 0.28;
    for (let sx = -56; sx < SCREEN_W + 56; sx += 56) {
      const worldIdx = Math.floor((sx + midPx) / 56);
      const offset = -(((midPx % 56) + 56) % 56);
      const bx = sx + offset + 28;
      const h = 10 + Math.abs((worldIdx * 13) % 14);

      if (level.scenery === 'mesas') {
        ctx.fillStyle = '#9c523b';
        ctx.beginPath();
        ctx.moveTo(bx - 22, GROUND_Y);
        ctx.lineTo(bx - 14, GROUND_Y - h);
        ctx.lineTo(bx + 14, GROUND_Y - h);
        ctx.lineTo(bx + 22, GROUND_Y);
        ctx.closePath();
        ctx.fill();

        // Sunlit mesa rim
        ctx.fillStyle = '#c46f4e';
        ctx.fillRect(bx - 14, GROUND_Y - h, 28, 2);
      } else {
        ctx.fillStyle = getTheme(level).midHill;
        ctx.beginPath();
        ctx.moveTo(bx - 30, GROUND_Y);
        ctx.quadraticCurveTo(bx - 6, GROUND_Y - h, bx + 4, GROUND_Y - h + 2);
        ctx.quadraticCurveTo(bx + 18, GROUND_Y - h * 0.4, bx + 30, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      }
    }
    return;
  }

  // Retro C64 sky & parallax
  ctx.fillStyle = level.skyColor;
  ctx.fillRect(0, HUD_H, SCREEN_W, SCREEN_H - HUD_H);

  // Subtle C64 horizon band near the desert floor
  ctx.fillStyle = level.horizonColor;
  ctx.fillRect(0, GROUND_Y - 14, SCREEN_W, 14);
  for (let x = 0; x < SCREEN_W; x += 2) {
    ctx.fillRect(x, GROUND_Y - 16, 1, 2);
  }

  // Subtle distant desert mesas/dunes in far parallax (decorative only)
  const parallaxX = Math.floor(camX * 0.22);
  ctx.fillStyle = level.farColor;
  for (let sx = -48; sx < SCREEN_W + 48; sx += 48) {
    const worldIdx = Math.floor((sx + parallaxX) / 48);
    const offset = -((parallaxX % 48 + 48) % 48);
    const bx = sx + offset + 48;
    const h = 8 + Math.abs((worldIdx * 13) % 12);

    if (level.scenery === 'mesas') {
      ctx.fillRect(bx - 14, GROUND_Y - h, 28, h);
    } else {
      ctx.beginPath();
      ctx.moveTo(bx - 24, GROUND_Y);
      ctx.lineTo(bx, GROUND_Y - h);
      ctx.lineTo(bx + 24, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function drawTerrain(ctx, level, camX, style = 'modern') {
  const theme = getTheme(level);
  const cliffY = level.cliffY ?? CLIFF_Y;
  if (style === 'modern') {
    // 16-bit rich red desert floor with warm gradient & sand ripples
    ctx.fillStyle = getCachedGradients(ctx, level).groundGrad;
    ctx.fillRect(0, GROUND_Y, SCREEN_W, SCREEN_H - GROUND_Y);

    ctx.fillStyle = theme.groundRim;
    ctx.fillRect(0, GROUND_Y, SCREEN_W, 1.5);

    // Subtle scrolling sand ripples (batched into one path)
    ctx.fillStyle = theme.ripple;
    const rippleOff = -(((camX % 18) + 18) % 18);
    ctx.beginPath();
    for (let x = rippleOff; x < SCREEN_W; x += 18) {
      ctx.rect(x, GROUND_Y + 4, 6, 1);
      ctx.rect(x + 9, GROUND_Y + 8, 5, 1);
    }
    ctx.fill();

    if (theme.trees) drawTrees(ctx, level, camX);
    drawLakes(ctx, level, camX, style);
    drawTowns(ctx, level, camX, style);

    // 16-bit rugged desert mountains (natural multi-ridge silhouettes, not pyramids)
    if (level.mountains) {
      for (const m of level.mountains) {
        const mx = m.x - camX;
        if (mx + m.halfW < -14 || mx - m.halfW > SCREEN_W + 14) continue;

        const h = GROUND_Y - m.peakY;
        const hw = m.halfW;
        // Craggy multi-peak mountain profile
        const pts = [
          [mx - hw * 1.05, GROUND_Y],
          [mx - hw * 0.72, GROUND_Y - h * 0.34],
          [mx - hw * 0.48, GROUND_Y - h * 0.56],
          [mx - hw * 0.30, GROUND_Y - h * 0.52],
          [mx - hw * 0.08, m.peakY + 3],
          [mx + hw * 0.02, m.peakY],
          [mx + hw * 0.22, GROUND_Y - h * 0.72],
          [mx + hw * 0.38, GROUND_Y - h * 0.78],
          [mx + hw * 0.62, GROUND_Y - h * 0.45],
          [mx + hw * 0.85, GROUND_Y - h * 0.22],
          [mx + hw * 1.05, GROUND_Y],
        ];

        // Base shadowed rock mass
        ctx.fillStyle = theme.mountainBase;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.closePath();
        ctx.fill();

        // Sunlit left-facing slopes & shoulders
        ctx.fillStyle = theme.mountainLit;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], GROUND_Y);
        ctx.lineTo(pts[1][0], pts[1][1]);
        ctx.lineTo(pts[2][0], pts[2][1]);
        ctx.lineTo(pts[3][0], pts[3][1]);
        ctx.lineTo(pts[4][0], pts[4][1]);
        ctx.lineTo(pts[5][0], pts[5][1]);
        ctx.lineTo(mx - hw * 0.08, GROUND_Y - h * 0.45);
        ctx.lineTo(mx - hw * 0.22, GROUND_Y);
        ctx.closePath();
        ctx.fill();

        // Secondary sunlit sub-peak face on the right shoulder
        ctx.fillStyle = theme.mountainFace;
        ctx.beginPath();
        ctx.moveTo(pts[6][0], pts[6][1]);
        ctx.lineTo(pts[7][0], pts[7][1]);
        ctx.lineTo(mx + hw * 0.28, GROUND_Y - h * 0.25);
        ctx.lineTo(mx + hw * 0.10, GROUND_Y);
        ctx.closePath();
        ctx.fill();

        // Warm ochre sunlit ridge highlights
        ctx.fillStyle = theme.mountainHighlight;
        ctx.beginPath();
        ctx.moveTo(pts[2][0], pts[2][1]);
        ctx.lineTo(pts[2][0] + 6, pts[2][1] + 5);
        ctx.lineTo(pts[1][0] + 4, pts[1][1] + 4);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(pts[5][0], pts[5][1]);
        ctx.lineTo(pts[4][0], pts[4][1]);
        ctx.lineTo(mx - hw * 0.10, GROUND_Y - h * 0.65);
        ctx.lineTo(mx - hw * 0.02, GROUND_Y - h * 0.55);
        ctx.closePath();
        ctx.fill();

        if (theme.snow) {
          // Snow on the summit and the right shoulder, bright on the lit side and blue in shadow
          ctx.fillStyle = '#c9d8e8';
          ctx.beginPath();
          ctx.moveTo(pts[5][0], pts[5][1]);
          ctx.lineTo(pts[6][0], pts[6][1]);
          ctx.lineTo(pts[7][0], pts[7][1]);
          ctx.lineTo(mx + hw * 0.5, GROUND_Y - h * 0.61);
          ctx.lineTo(mx + hw * 0.38, GROUND_Y - h * 0.66);
          ctx.lineTo(mx + hw * 0.28, GROUND_Y - h * 0.56);
          ctx.lineTo(mx + hw * 0.16, GROUND_Y - h * 0.68);
          ctx.lineTo(mx + hw * 0.04, GROUND_Y - h * 0.6);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(pts[5][0], pts[5][1]);
          ctx.lineTo(pts[4][0], pts[4][1]);
          ctx.lineTo(mx - hw * 0.2, GROUND_Y - h * 0.73);
          ctx.lineTo(mx - hw * 0.14, GROUND_Y - h * 0.76);
          ctx.lineTo(mx - hw * 0.09, GROUND_Y - h * 0.62);
          ctx.lineTo(mx - hw * 0.03, GROUND_Y - h * 0.72);
          ctx.lineTo(mx + hw * 0.04, GROUND_Y - h * 0.6);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // 16-bit layered sandstone launch cliff
    const cliffRight = CLIFF_X - camX;
    if (cliffRight + 20 > 0) {
      const cliffLeft = Math.max(0, 0 - camX);
      ctx.fillStyle = getCachedGradients(ctx, level).cliffGrad;
      ctx.beginPath();
      ctx.moveTo(cliffLeft, GROUND_Y);
      ctx.lineTo(cliffLeft, cliffY);
      ctx.lineTo(cliffRight, cliffY);
      ctx.lineTo(cliffRight + 16, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Sandstone strata lines & sunlit rim
      ctx.fillStyle = theme.cliffRim;
      ctx.fillRect(cliffLeft, cliffY, Math.max(0, cliffRight - cliffLeft), 2);
      ctx.fillStyle = theme.cliffStrata;
      const strata = cliffY < CLIFF_Y ? [[20, 2], [45, 5], [70, 8], [96, 12]] : [[18, 3], [40, 7]];
      for (const [dy, extra] of strata) {
        ctx.fillRect(cliffLeft, cliffY + dy, Math.max(0, cliffRight - cliffLeft + extra), 1.5);
      }
    }

    if (level.oneWay) {
      drawGoal(ctx, level, camX, style);
      return;
    }

    // Finish Pylon & Turn Pylon
    const fx = level.finishX - camX;
    if (fx > -20 && fx < SCREEN_W + 20) {
      ctx.fillStyle = '#e6edf5';
      ctx.fillRect(fx - 1, GROUND_Y - 38, 2, 38);
      ctx.fillStyle = '#48c774';
      ctx.fillRect(fx + 1, GROUND_Y - 38, 8, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx + 3, GROUND_Y - 36, 3, 2);
    }

    const px = level.pylonX - camX;
    if (px < SCREEN_W + 20 && px > -20) {
      const gy = level.goalY;
      for (let y = gy - 44; y < gy; y += 6) {
        ctx.fillStyle = ((y / 6) | 0) % 2 === 0 ? '#f5f7fa' : '#f2c94c';
        ctx.fillRect(px - 2, y, 4, 6);
      }
      const wDir = level.windX >= 0 ? 1 : -1;
      ctx.fillStyle = '#f2c94c';
      ctx.fillRect(wDir > 0 ? px + 2 : px - 10, gy - 44, 10, 5);
      ctx.fillStyle = '#e6392f';
      ctx.fillRect(wDir > 0 ? px + 6 : px - 6, gy - 44, 4, 5);
    }
    return;
  }

  // Retro C64 flat red desert floor
  ctx.fillStyle = theme.retroGround;
  ctx.fillRect(0, GROUND_Y, SCREEN_W, SCREEN_H - GROUND_Y);

  // Crisp top desert rim + subtle pixel dither
  ctx.fillStyle = theme.retroRim;
  ctx.fillRect(0, GROUND_Y, SCREEN_W, 2);
  ctx.fillStyle = theme.retroDither;
  for (let x = (Math.floor(camX) % 6 + 6) % 6; x < SCREEN_W; x += 6) {
    ctx.fillRect(x, GROUND_Y + 4, 2, 1);
  }

  drawLakes(ctx, level, camX, style);
  drawTowns(ctx, level, camX, style);

  // Desert mountains that must be cleared
  if (level.mountains) {
    for (const m of level.mountains) {
      const mx = Math.round(m.x - camX);
      if (mx + m.halfW < -10 || mx - m.halfW > SCREEN_W + 10) continue;

      ctx.fillStyle = theme.retroMountain;
      ctx.beginPath();
      ctx.moveTo(mx - m.halfW, GROUND_Y);
      ctx.lineTo(mx, m.peakY);
      ctx.lineTo(mx + m.halfW, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Sunlit left slope highlight
      ctx.fillStyle = theme.retroMountainLit;
      ctx.beginPath();
      ctx.moveTo(mx - m.halfW, GROUND_Y);
      ctx.lineTo(mx, m.peakY);
      ctx.lineTo(mx - Math.round(m.halfW * 0.15), GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Crisp peak cap
      ctx.fillStyle = theme.retroPeak;
      if (theme.snow) {
        const capH = Math.round((GROUND_Y - m.peakY) * 0.25);
        const capW = Math.round(m.halfW * 0.25);
        ctx.beginPath();
        ctx.moveTo(mx, m.peakY);
        ctx.lineTo(mx + capW, m.peakY + capH);
        ctx.lineTo(mx - capW, m.peakY + capH);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(mx - 3, m.peakY, 6, 3);
      }
    }
  }

  // Launch cliff halfway up on the left
  const cliffRightScreen = Math.round(CLIFF_X - camX);
  if (cliffRightScreen + 20 > 0) {
    const cliffLeft = Math.max(0, Math.round(0 - camX));
    ctx.fillStyle = theme.retroCliff || C64.BROWN;
    ctx.beginPath();
    ctx.moveTo(cliffLeft, GROUND_Y);
    ctx.lineTo(cliffLeft, cliffY);
    ctx.lineTo(cliffRightScreen, cliffY);
    ctx.lineTo(cliffRightScreen + 16, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Cliff top ledge highlight
    ctx.fillStyle = theme.retroCliffRim;
    ctx.fillRect(cliffLeft, cliffY, Math.max(0, cliffRightScreen - cliffLeft), 2);
  }

  if (level.oneWay) {
    drawGoal(ctx, level, camX, style);
    return;
  }

  // Finish Pylon (near home base) & Turn Pylon (far end)
  const fx = Math.round(level.finishX - camX);
  if (fx > -20 && fx < SCREEN_W + 20) {
    ctx.fillStyle = C64.WHITE;
    ctx.fillRect(fx - 1, GROUND_Y - 38, 2, 38);
    ctx.fillStyle = C64.LIGHT_GREEN;
    ctx.fillRect(fx + 1, GROUND_Y - 38, 7, 5);
    ctx.fillStyle = C64.BLACK;
    ctx.fillRect(fx + 3, GROUND_Y - 36, 3, 2);
  }

  // Turn Pylon at far end
  const px = Math.round(level.pylonX - camX);
  if (px < SCREEN_W + 20 && px > -20) {
    const gy = level.goalY;
    for (let y = gy - 44; y < gy; y += 6) {
      ctx.fillStyle = ((y / 6) | 0) % 2 === 0 ? C64.WHITE : C64.YELLOW;
      ctx.fillRect(px - 2, y, 4, 6);
    }
    const wDir = level.windX >= 0 ? 1 : -1;
    ctx.fillStyle = C64.YELLOW;
    ctx.fillRect(wDir > 0 ? px + 2 : px - 10, gy - 44, 10, 5);
    ctx.fillStyle = C64.RED;
    ctx.fillRect(wDir > 0 ? px + 6 : px - 6, gy - 44, 4, 5);
  }
}

export function drawSinkZones(ctx, sinkZones, camX, time, style = 'modern') {
  ctx.fillStyle = C64.PURPLE;
  ctx.beginPath();
  for (const sz of sinkZones) {
    const sx = style === 'modern' ? sz.x - camX : Math.round(sz.x - camX);
    if (sx + sz.width < -10 || sx > SCREEN_W + 10) continue;

    for (let strand = 0; strand < 2; strand++) {
      const baseX = sx + 8 + strand * (sz.width - 16);
      for (let y = sz.topY; y < sz.bottomY; y += 6) {
        // Downward-moving squiggles for sink
        const wave = Math.sin((y * 0.16) - time * 5.0 + sz.phase + strand * 2) * 2;
        const px = style === 'modern' ? baseX + wave : Math.round(baseX + wave);
        ctx.rect(px, y, 2, 3);
      }
    }
  }
  ctx.fill();
}

export function drawDustDevils(ctx, dustDevils, camX, time, style = 'modern') {
  for (let pass = 0; pass < 2; pass++) {
    const wantYellow = pass === 0;
    ctx.fillStyle = wantYellow ? C64.YELLOW : C64.ORANGE;
    ctx.beginPath();
    for (const dd of dustDevils) {
      const dx = style === 'modern' ? dd.x - camX : Math.round(dd.x - camX);
      if (dx < -16 || dx > SCREEN_W + 16) continue;

      const h = dd.height;
      for (let row = wantYellow ? 0 : 3; row < h; row += 6) {
        const t = row / h;
        const halfW = Math.max(2, Math.round(2 + t * 8));
        const wobble = Math.sin(time * 14 + row * 0.35 + dd.phase) * 2;
        const px = style === 'modern' ? dx - halfW + wobble : Math.round(dx - halfW + wobble);
        ctx.rect(px, GROUND_Y - row - 2, halfW * 2, 2);
      }
    }
    ctx.fill();
  }
}

export function drawRidgeWisps(ctx, level, camX, time, getWindFn) {
  if (!level.mountains) return;
  ctx.fillStyle = 'rgba(180, 240, 255, 0.55)';
  ctx.beginPath();
  for (const m of level.mountains) {
    const mx = m.x - camX;
    if (mx + m.halfW < -10 || mx - m.halfW > SCREEN_W + 10) continue;
    const wind = getWindFn(level, m.x);
    if (Math.abs(wind) < 1) continue;
    const side = wind > 0 ? -1 : 1; // Windward side
    for (let i = 0; i < 3; i++) {
      const frac = 0.25 + i * 0.25;
      const wx = mx + side * m.halfW * frac;
      const slopeY = GROUND_Y - (GROUND_Y - m.peakY) * (1 - frac);
      const liftOff = ((time * 18 + i * 9) % 24);
      const wy = slopeY - 4 - liftOff;
      ctx.rect(wx, wy, 1.5, 3);
    }
  }
  ctx.fill();
}

export function drawThermals(ctx, thermals, camX, time, playerInThermal, style = 'modern') {
  for (const th of thermals) {
    if (!th.visible) continue;
    const sx = style === 'modern' ? th.x - camX : Math.round(th.x - camX);
    if (sx + th.width < -10 || sx > SCREEN_W + 10) continue;

    // Grow from bottom up as it fades in
    const growTop = th.bottomY - (th.bottomY - th.topY) * Math.min(1, th.reveal);
    const isLit = playerInThermal === th;

    for (let strand = 0; strand < 3; strand++) {
      const baseX = sx + 6 + strand * Math.floor((th.width - 12) / 2);
      const isCore = strand === 1;
      // Stronger/brighter core strand in the center, softer edge strands
      ctx.fillStyle = isLit
        ? (isCore ? C64.WHITE : C64.LIGHT_GREEN)
        : (isCore ? C64.WHITE : C64.LIGHT_BLUE);

      const dotSize = isCore ? 2.4 : 1.6;
      ctx.beginPath();
      for (let y = th.bottomY; y > growTop; y -= 4) {
        const wave = Math.sin((y * 0.14) + time * 5.5 + th.phase + strand * 1.7) * (isCore ? 2 : 3);
        const px = style === 'modern' ? baseX + wave : Math.round(baseX + wave);
        ctx.rect(px, y, dotSize, 2);
      }
      ctx.fill();
    }
  }
}

export function drawThermalBirds(ctx, thermals, camX, time, style = 'modern') {
  for (const th of thermals) {
    if (!th.visible || !th.hasBird) continue;
    const sx = style === 'modern' ? th.x - camX : Math.round(th.x - camX);
    if (sx + th.width < -16 || sx > SCREEN_W + 16) continue;

    const angle = time * 1.95 + (th.birdPhase || 0);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const bx = sx + th.width * 0.5 + sinA * (th.width * 0.36);

    const span = Math.max(24, th.bottomY - th.topY - 18);
    const climbFrac = ((th.birdAlt ?? 0.4) + time * 0.04) % 1;
    const by = th.bottomY - 12 - climbFrac * span + Math.cos(angle * 2) * 1.4;

    if (style === 'modern') {
      ctx.save();
      ctx.translate(bx, by);
      // Bank into the turn at the edges of the circling orbit
      const bankTilt = sinA * 0.38;
      ctx.rotate(bankTilt);
      const wingSpan = 4.2 + Math.abs(cosA) * 2.2;
      const wingLift = -1.1 + Math.sin(time * 2.5 + (th.birdPhase || 0)) * 0.35;

      // Swept soaring raptor wings
      ctx.fillStyle = '#231915';
      ctx.beginPath();
      ctx.moveTo(0, 0.5);
      ctx.quadraticCurveTo(-wingSpan * 0.55, wingLift - 1.1, -wingSpan, wingLift);
      ctx.quadraticCurveTo(-wingSpan * 0.5, 0.3, -1.0, 0.8);
      ctx.lineTo(0, 1.8); // Small fanned tail
      ctx.lineTo(1.0, 0.8);
      ctx.quadraticCurveTo(wingSpan * 0.5, 0.3, wingSpan, wingLift);
      ctx.quadraticCurveTo(wingSpan * 0.55, wingLift - 1.1, 0, 0.5);
      ctx.closePath();
      ctx.fill();

      // Subtle warm highlight along the leading wing edge
      ctx.strokeStyle = '#6b4d3b';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(-wingSpan * 0.85, wingLift + 0.1);
      ctx.quadraticCurveTo(0, -1.2, wingSpan * 0.85, wingLift + 0.1);
      ctx.stroke();

      ctx.restore();
    } else {
      const px = Math.round(bx);
      const py = Math.round(by);
      const bank = sinA > 0.35 ? 1 : sinA < -0.35 ? -1 : 0;
      ctx.fillStyle = C64.BLACK;
      ctx.fillRect(px - 1, py, 3, 1);
      ctx.fillRect(px - 3, py - 1 + bank, 2, 1);
      ctx.fillRect(px + 2, py - 1 - bank, 2, 1);
      ctx.fillStyle = C64.BROWN;
      ctx.fillRect(px, py + 1, 1, 1);
    }
  }
}

export function drawClouds(ctx, clouds, camX, time, style = 'modern') {
  for (const cloud of clouds) {
    const cx = style === 'modern' ? cloud.x - camX : Math.round(cloud.x - camX);
    if (cx + cloud.width < -24 || cx - cloud.width > SCREEN_W + 24) continue;

    if (style === 'modern') {
      const mat = cloud.isStorm ? 1.0 : Math.max(0.35, cloud.maturity ?? 1.0);
      const w = cloud.width * (0.55 + 0.45 * mat);
      const h = cloud.height * (0.55 + 0.45 * mat);
      const y = cloud.y;

      let topCol = '#ffffff';
      let midCol = '#e6eef8';
      let baseCol = '#a6bbd6';

      if (cloud.isStorm) {
        if (cloud.darkness >= 0.72) {
          topCol = '#3b4252';
          midCol = '#242936';
          baseCol = '#141720';
        } else if (cloud.darkness >= 0.45) {
          topCol = '#7b8799';
          midCol = '#525c6e';
          baseCol = '#343b48';
        } else if (cloud.darkness >= 0.22) {
          topCol = '#c8d1de';
          midCol = '#9aa6b8';
          baseCol = '#6f7c8f';
        }
      } else if (mat < 0.55) {
        // Wispy building/dissipating cumulus
        topCol = 'rgba(255, 255, 255, 0.75)';
        midCol = 'rgba(230, 238, 248, 0.65)';
        baseCol = 'rgba(166, 187, 214, 0.55)';
      }

      // 16-bit layered cumulus puffs
      ctx.fillStyle = baseCol;
      ctx.beginPath();
      ctx.ellipse(cx, y + 3, w * 0.48, h * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = midCol;
      ctx.beginPath();
      ctx.arc(cx - w * 0.24, y + 1, h * 0.42, 0, Math.PI * 2);
      ctx.arc(cx + w * 0.22, y + 1.5, h * 0.38, 0, Math.PI * 2);
      ctx.arc(cx, y - 1.5, h * 0.52, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = topCol;
      ctx.beginPath();
      ctx.arc(cx - w * 0.2, y - 0.5, h * 0.32, 0, Math.PI * 2);
      ctx.arc(cx + w * 0.16, y, h * 0.28, 0, Math.PI * 2);
      ctx.arc(cx - w * 0.02, y - 2.8, h * 0.4, 0, Math.PI * 2);
      ctx.fill();

      if (cloud.isStorm && cloud.darkness >= 0.72) {
        if (cloud.preStrike) {
          for (let k = 0; k < 3; k++) {
            ctx.fillStyle = (Math.floor(time * 28) + k) % 2 === 0 ? '#ffe066' : '#66e0ff';
            const sx = cx + Math.sin(time * 31 + k * 2.1) * (w * 0.35);
            const sy = y + h * 0.45 + (k % 2) * 3;
            ctx.fillRect(sx, sy, 2, 4);
          }
        } else if (Math.floor(time * 12 + cloud.phase * 5) % 2 === 0) {
          ctx.fillStyle = '#ffe066';
          const sx = cx + Math.sin(time * 19 + cloud.phase) * (w * 0.28);
          ctx.fillRect(sx, y + h * 0.45, 1.8, 3);
        }
      }
      continue;
    }

    let bodyColor = C64.WHITE;
    let shadeColor = C64.LIGHT_GREY;

    if (cloud.isStorm) {
      if (cloud.darkness >= 0.72) {
        bodyColor = C64.BLACK;
        shadeColor = C64.DARK_GREY;
      } else if (cloud.darkness >= 0.45) {
        bodyColor = C64.DARK_GREY;
        shadeColor = C64.GREY;
      } else if (cloud.darkness >= 0.22) {
        bodyColor = C64.GREY;
        shadeColor = C64.LIGHT_GREY;
      }
    }

    const x = cx - Math.floor(cloud.width / 2);
    const y = Math.round(cloud.y - cloud.height / 2);
    const w = cloud.width;
    const h = cloud.height;

    ctx.fillStyle = shadeColor;
    ctx.fillRect(x + 2, y + 4, w - 4, h - 3);
    ctx.fillStyle = bodyColor;
    ctx.fillRect(x, y + 4, w, h - 6);
    ctx.fillRect(x + 5, y, w - 10, h - 2);
    ctx.fillRect(x + 10, y - 3, w - 20, 5);

    if (cloud.isStorm && cloud.darkness >= 0.72) {
      if (cloud.preStrike) {
        // Rapid yellow/cyan pre-strike warning sparks ~0.5s before lightning
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = (Math.floor(time * 28) + k) % 2 === 0 ? C64.YELLOW : C64.CYAN;
          const sx = cx + Math.round(Math.sin(time * 31 + k * 2.1) * (w * 0.38));
          const sy = y + h + (k % 2) * 3;
          ctx.fillRect(sx, sy, 2, 4);
        }
      } else if (Math.floor(time * 12 + cloud.phase * 5) % 2 === 0) {
        ctx.fillStyle = C64.YELLOW;
        const sx = cx + Math.round(Math.sin(time * 19 + cloud.phase) * (w * 0.3));
        const sy = y + h;
        ctx.fillRect(sx, sy, 2, 3);
        ctx.fillRect(sx - 2, sy + 3, 2, 2);
      }
    }
  }
}

export function drawLightningBolt(ctx, x1, y1, x2, y2) {
  const segments = 7;
  let px = x1;
  let py = y1;

  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const nx = x1 + (x2 - x1) * t + (i < segments ? ((i % 2 === 0 ? 1 : -1) * 7) : 0);
    const ny = y1 + (y2 - y1) * t;

    const steps = Math.max(Math.abs(nx - px), Math.abs(ny - py));
    for (let s = 0; s <= steps; s++) {
      const st = steps === 0 ? 0 : s / steps;
      const bx = Math.round(px + (nx - px) * st);
      const by = Math.round(py + (ny - py) * st);
      ctx.fillStyle = C64.WHITE;
      ctx.fillRect(bx, by, 2, 2);
      ctx.fillStyle = C64.YELLOW;
      ctx.fillRect(bx - 1, by, 1, 2);
    }
    px = nx;
    py = ny;
  }
}

export function drawImpactPuffs(ctx, puffs, camX, style = 'modern') {
  for (const p of puffs) {
    const px = p.x - camX;
    if (px < -12 || px > SCREEN_W + 12) continue;
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    if (style === 'modern') {
      ctx.fillStyle = p.water ? `rgba(214, 240, 252, ${alpha * 0.9})` : `rgba(235, 190, 145, ${alpha * 0.85})`;
      ctx.beginPath();
      ctx.arc(px, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.water ? C64.WHITE : C64.LIGHT_RED;
      const sz = Math.max(2, Math.round(p.r));
      ctx.fillRect(Math.round(px - sz / 2), Math.round(p.y - sz / 2), sz, sz);
    }
  }
}

export function drawWreckage(ctx, glider, camX, isOpponent = false, style = 'modern', wing = 'hang') {
  const gx = Math.round(glider.x - camX);
  const gy = Math.round(glider.y);
  if (gx < -24 || gx > SCREEN_W + 24) return;

  if (wing === 'para') {
    ctx.save();
    ctx.translate(gx, gy);
    if (style === 'modern') drawModernParagliderWreck(ctx, isOpponent);
    else drawRetroParagliderWreck(ctx, isOpponent);
    ctx.restore();
    return;
  }

  if (style === 'modern') {
    ctx.save();
    ctx.translate(gx, gy);
    // Crumpled modern sail & bent aluminum downtubes resting on the sand
    ctx.strokeStyle = '#c8d2dc';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(-2, -3.5);
    ctx.lineTo(7, 0.5);
    ctx.stroke();

    ctx.fillStyle = isOpponent ? '#7b4bb7' : '#d63e34';
    ctx.beginPath();
    ctx.moveTo(-11, 1);
    ctx.quadraticCurveTo(-3, -3, 6, 0.5);
    ctx.lineTo(9, 1.5);
    ctx.lineTo(-9, 1.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isOpponent ? '#7ee081' : '#f2c94c';
    ctx.beginPath();
    ctx.moveTo(-8, 1);
    ctx.quadraticCurveTo(-1, -2.5, 4, 0.5);
    ctx.lineTo(-6, 1);
    ctx.closePath();
    ctx.fill();

    // Pilot in pod harness beside wreckage
    ctx.fillStyle = '#2d4b73';
    ctx.fillRect(-4, 1, 6, 2);
    ctx.fillStyle = '#f2f5f8';
    ctx.beginPath();
    ctx.arc(3, 1.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const wingTop = isOpponent ? C64.LIGHT_GREEN : C64.YELLOW;
  const wingMain = isOpponent ? C64.PURPLE : C64.RED;

  // Crumpled wing & broken frame resting on the desert floor
  ctx.fillStyle = C64.LIGHT_GREY;
  ctx.fillRect(gx - 9, gy - 1, 8, 1);
  ctx.fillRect(gx + 2, gy - 2, 7, 1);
  ctx.fillStyle = wingMain;
  ctx.fillRect(gx - 8, gy, 10, 2);
  ctx.fillRect(gx + 1, gy - 1, 6, 2);
  ctx.fillStyle = wingTop;
  ctx.fillRect(gx - 6, gy - 2, 5, 2);
  ctx.fillRect(gx + 3, gy, 4, 2);
  // Pilot beside wreckage
  ctx.fillStyle = C64.CYAN;
  ctx.fillRect(gx - 3, gy + 1, 5, 2);
  ctx.fillStyle = C64.WHITE;
  ctx.fillRect(gx + 2, gy + 1, 2, 2);
}

export function drawGlider(ctx, glider, camX, time, isOpponent = false, style = 'modern', wing = 'hang') {
  let gx = style === 'modern' ? glider.x - camX : Math.round(glider.x - camX);
  let gy = style === 'modern' ? glider.y : Math.round(glider.y);

  const isBuffeting =
    glider.state === 'flying' && !glider.stallTimer && glider.diveBoost <= WINGS[wing].buffetBoost;
  if (isBuffeting) {
    gy += Math.sin(time * 58) * 1.1;
  }

  // Trailing smoke/spark pixels while falling out of control
  if (glider.state === 'falling') {
    for (let i = 1; i <= 3; i++) {
      const tx = gx - Math.round(glider.vx * 0.04 * i) + ((i % 2 === 0 ? 1 : -1) * 2);
      const ty = gy - Math.round(glider.vy * 0.04 * i) - i * 2;
      ctx.fillStyle = i === 1 ? C64.YELLOW : i === 2 ? C64.LIGHT_RED : C64.GREY;
      ctx.fillRect(tx, ty, 2, 2);
    }
  }

  if (glider.staticCharge > 0.15 && glider.state === 'flying') {
    const sparkCount = Math.ceil(glider.staticCharge * 4);
    ctx.fillStyle = Math.floor(time * 20) % 2 === 0 ? C64.YELLOW : C64.CYAN;
    for (let i = 0; i < sparkCount; i++) {
      const ang = time * 14 + i * 1.7;
      const sx = gx + Math.round(Math.cos(ang) * 11);
      const sy = gy + Math.round(Math.sin(ang) * 7);
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  ctx.save();
  ctx.translate(gx, gy);

  if (glider.state === 'falling') {
    const frame = Math.floor(time * 16) % 4;
    ctx.rotate((frame * Math.PI) / 2);
  } else if (glider.state !== 'ready') {
    const buffetRot = isBuffeting ? Math.sin(time * 47) * 0.09 : 0;
    ctx.rotate(glider.pitch * 0.22 * glider.facing + buffetRot);
  }

  const dir = glider.facing >= 0 ? 1 : -1;
  const banking = glider.turnTimer > 0;

  if (wing === 'para') {
    if (style === 'modern') drawModernParaglider(ctx, dir, banking, isOpponent);
    else drawRetroParaglider(ctx, dir, banking, isOpponent);
    ctx.restore();
    return;
  }

  if (style === 'modern') {
    drawModernGlider(ctx, dir, banking, isOpponent);
    ctx.restore();
    return;
  }

  const wingTop = isOpponent ? C64.LIGHT_GREEN : C64.YELLOW;
  const wingMain = isOpponent ? C64.PURPLE : C64.RED;

  if (banking) {
    ctx.fillStyle = wingMain;
    ctx.fillRect(-5, -4, 10, 2);
    ctx.fillStyle = wingTop;
    ctx.fillRect(-3, -2, 6, 2);
    ctx.fillStyle = C64.WHITE;
    ctx.fillRect(-1, 1, 2, 3);
    ctx.fillStyle = C64.CYAN;
    ctx.fillRect(-2, 4, 4, 2);
  } else {
    ctx.fillStyle = wingTop;
    ctx.fillRect(-9 * dir, -4, 14 * dir, 2);
    ctx.fillStyle = wingMain;
    ctx.fillRect(-7 * dir, -2, 15 * dir, 2);
    ctx.fillStyle = C64.WHITE;
    ctx.fillRect(8 * dir, -2, 2 * dir, 2);
    ctx.fillStyle = C64.LIGHT_GREY;
    ctx.fillRect(-1, 0, 2, 3);
    ctx.fillStyle = C64.CYAN;
    ctx.fillRect(-4 * dir, 3, 6 * dir, 2);
    ctx.fillStyle = C64.WHITE;
    ctx.fillRect(1 * dir, 1, 3 * dir, 2);
  }

  ctx.restore();
}

function drawModernGlider(ctx, dir, banking, isOpponent) {
  const sailTop = isOpponent ? '#7fe089' : '#e6392f';
  const sailUnder = isOpponent ? '#4c2b8f' : '#d8dde4';
  const sailEdge = isOpponent ? '#522888' : '#3a3f47';
  const podColor = isOpponent ? '#3a2d5c' : '#3a424d';
  const podStripe = isOpponent ? '#7fe089' : '#e6392f';

  ctx.scale(dir, 1);

  if (banking) {
    // Banked turn: topless swept delta wing tilted toward viewer
    ctx.fillStyle = sailUnder;
    ctx.beginPath();
    ctx.moveTo(-10, -2.5);
    ctx.lineTo(0, -5.8);
    ctx.lineTo(10, -2.5);
    ctx.lineTo(0, -1.0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = sailTop;
    ctx.beginPath();
    ctx.moveTo(-9.5, -2.5);
    ctx.lineTo(0, -5.6);
    ctx.lineTo(9.5, -2.5);
    ctx.lineTo(0, -3.4);
    ctx.closePath();
    ctx.fill();

    // Forward-angled A-frame & base bar
    ctx.strokeStyle = '#cfd8e3';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, -2.4);
    ctx.lineTo(-2.6, 3.2);
    ctx.lineTo(2.6, 3.2);
    ctx.closePath();
    ctx.stroke();

    // Pilot tucked in pod
    ctx.fillStyle = podColor;
    ctx.beginPath();
    ctx.ellipse(0, 4.2, 2.2, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8d0d8';
    ctx.beginPath();
    ctx.arc(0, 2.2, 1.3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Stylized topless hang glider matching reference silhouette:
  // 1. Rear keel stinger tube extending back from center root
  ctx.strokeStyle = '#b8c2cc';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(-3.5, -2.5);
  ctx.lineTo(-10.5, -0.5);
  ctx.stroke();

  // 2. Rigging wires from control bar up to nose and rear keel
  ctx.strokeStyle = 'rgba(220, 230, 240, 0.55)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(5.6, 3.2);
  ctx.lineTo(11.4, -5.8);
  ctx.moveTo(5.6, 3.2);
  ctx.lineTo(-4.8, -2.2);
  ctx.stroke();

  // 3. Wing underside (near & far swept wing panels)
  ctx.fillStyle = sailUnder;
  ctx.beginPath();
  ctx.moveTo(11.6, -5.8);   // Nose
  ctx.lineTo(-13.2, -3.4);  // Far/left wingtip
  ctx.lineTo(-4.5, -2.0);   // Trailing center keel
  ctx.lineTo(3.2, -3.5);    // Root
  ctx.closePath();
  ctx.fill();

  // 4. Wing leading edge / top surface (nose-high sweep)
  ctx.fillStyle = sailTop;
  ctx.beginPath();
  ctx.moveTo(11.8, -5.9);   // Nose
  ctx.quadraticCurveTo(2.0, -5.5, -13.4, -3.4); // Swept leading edge
  ctx.lineTo(-11.8, -2.9);
  ctx.quadraticCurveTo(2.5, -4.3, 11.4, -5.4);
  ctx.closePath();
  ctx.fill();

  // Crisp dark leading-edge trim
  ctx.strokeStyle = sailEdge;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(11.7, -5.9);
  ctx.quadraticCurveTo(2.0, -5.5, -13.3, -3.4);
  ctx.stroke();

  // 5. Hang strap from keel to harness
  ctx.strokeStyle = '#1f252d';
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.moveTo(2.2, -3.3);
  ctx.lineTo(1.2, 2.5);
  ctx.stroke();

  // 6. Forward-angled aluminum A-frame downtube & speedbar
  ctx.strokeStyle = '#d4dce4';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(2.8, -3.5);
  ctx.lineTo(5.6, 3.2);
  ctx.stroke();

  // Speedbar / base bar + extension
  ctx.strokeStyle = '#222831';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(4.8, 3.3);
  ctx.lineTo(8.0, 3.1);
  ctx.stroke();

  // 7. Long tapered prone pod harness trailing behind pilot
  ctx.fillStyle = podColor;
  ctx.beginPath();
  ctx.moveTo(-8.5, 4.4);    // Tapered tail of pod
  ctx.quadraticCurveTo(-2.0, 2.0, 3.8, 1.9);
  ctx.lineTo(3.6, 3.3);
  ctx.quadraticCurveTo(-2.5, 4.8, -8.5, 4.4);
  ctx.closePath();
  ctx.fill();

  // Red/accent stripe on pod
  ctx.fillStyle = podStripe;
  ctx.beginPath();
  ctx.moveTo(-4.8, 3.4);
  ctx.lineTo(-1.4, 2.9);
  ctx.lineTo(-1.6, 3.5);
  ctx.lineTo(-5.0, 3.8);
  ctx.closePath();
  ctx.fill();

  // 8. Pilot arms reaching forward to grip the speedbar
  ctx.strokeStyle = '#2b6cb0';
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(3.2, 2.0);
  ctx.lineTo(5.6, 3.2);
  ctx.stroke();

  // 9. Rounded aero helmet above/behind control bar
  ctx.fillStyle = '#aeb7c2';
  ctx.beginPath();
  ctx.arc(4.8, 1.3, 1.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b303a';
  ctx.fillRect(5.3, 1.0, 0.9, 0.9);
}

// --- Paraglider (arched fabric canopy, suspension lines, seated pilot) ---

function drawModernParaglider(ctx, dir, banking, isOpponent) {
  const colors = {
    sailTop: isOpponent ? '#7fe089' : '#e6392f',
    sailShade: isOpponent ? '#55b566' : '#b52a22',
    sailUnder: isOpponent ? '#4c2b8f' : '#d8dde4',
    frontBand: isOpponent ? '#5b35a8' : '#f4f7fa',
    cellLine: isOpponent ? 'rgba(30, 90, 45, 0.6)' : 'rgba(110, 20, 15, 0.55)',
    pod: isOpponent ? '#3a2d5c' : '#2d4b73',
  };

  ctx.scale(dir, 1);
  if (banking) drawModernParagliderFront(ctx, colors);
  else drawModernParagliderSide(ctx, colors);
}

// Side view, nose to the right: tall canopy, wide at the crown and tapering to the wingtip
function drawModernParagliderSide(ctx, colors) {
  // Lines from the wingtip and lower leading edge to the risers
  ctx.strokeStyle = 'rgba(235, 240, 246, 0.6)';
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  for (const [lx, ly] of [[-1.9, -8.9], [-0.5, -8.8], [1, -8.7], [2.4, -8.7], [4.4, -11], [6.1, -13.7]]) {
    ctx.moveTo(lx, ly);
    ctx.lineTo(0.6, 0.4);
  }
  ctx.stroke();

  const cells = 9;
  const cellH = 12.2 / cells;
  const rearX = (i) => -3.6 + (1.6 * i) / cells;

  ctx.save();
  // Canopy outline
  ctx.beginPath();
  ctx.moveTo(-3.6, -21);
  ctx.quadraticCurveTo(2, -21.8, 6.6, -21.3); // Crown
  ctx.quadraticCurveTo(8.8, -21, 9, -20); // Rounded nose
  ctx.quadraticCurveTo(6.6, -13, 2.4, -8.6); // Leading edge sloping back to the wingtip
  ctx.lineTo(-2, -8.8); // Wingtip
  for (let i = cells; i > 0; i--) {
    // Rear edge, puffed slightly at each cell
    ctx.quadraticCurveTo(rearX(i - 0.5) - 0.45, -21 + cellH * (i - 0.5), rearX(i - 1), -21 + cellH * (i - 1));
  }
  ctx.closePath();

  const shade = ctx.createLinearGradient(0, -21, 0, -8.6);
  shade.addColorStop(0, colors.sailTop);
  shade.addColorStop(1, colors.sailShade);
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.clip();

  // Front band: straight rear edge, narrowing towards the wingtip
  ctx.fillStyle = colors.frontBand;
  ctx.beginPath();
  ctx.moveTo(5.4, -22);
  ctx.lineTo(10, -22);
  ctx.lineTo(10, -8);
  ctx.lineTo(1.6, -8);
  ctx.closePath();
  ctx.fill();

  // Horizontal cell seams
  ctx.strokeStyle = colors.cellLine;
  ctx.lineWidth = 0.22;
  ctx.beginPath();
  for (let i = 1; i < cells; i++) {
    const y = -21 + cellH * i;
    ctx.moveTo(-4, y);
    ctx.quadraticCurveTo(2, y - 0.3, 9.5, y + 0.4);
  }
  ctx.stroke();
  ctx.restore();

  // Seated harness with legs stretched forward
  ctx.fillStyle = colors.pod;
  ctx.beginPath();
  ctx.moveTo(-2.6, 0.8);
  ctx.quadraticCurveTo(-3.4, 4.6, 0.4, 4.7);
  ctx.lineTo(5.6, 3.6);
  ctx.lineTo(5.4, 2.6);
  ctx.lineTo(1.0, 2.6);
  ctx.lineTo(0.2, 0.6);
  ctx.closePath();
  ctx.fill();

  // Raised arm on the brake handle
  ctx.strokeStyle = '#e6392f';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-0.4, 1.4);
  ctx.lineTo(1.6, -1.2);
  ctx.stroke();

  // Helmet and visor
  ctx.fillStyle = '#f2f5f8';
  ctx.beginPath();
  ctx.arc(-0.8, -0.4, 1.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b303a';
  ctx.fillRect(-0.2, -0.8, 0.9, 0.9);
}

// Front view, shown briefly while turning around
function drawModernParagliderFront(ctx, colors) {
  ctx.strokeStyle = 'rgba(235, 240, 246, 0.6)';
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  for (const [lx, ly] of [[-9.6, -10.3], [-6, -14.4], [-2, -16.7], [2, -16.7], [6, -14.4], [9.6, -10.3]]) {
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx < 0 ? -0.9 : 0.9, 1);
  }
  ctx.stroke();

  ctx.fillStyle = colors.frontBand;
  ctx.beginPath();
  ctx.moveTo(-10.5, -9);
  ctx.quadraticCurveTo(0, -29, 10.5, -9);
  ctx.quadraticCurveTo(0, -25, -10.5, -9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors.sailTop;
  ctx.beginPath();
  ctx.moveTo(-10.5, -9);
  ctx.quadraticCurveTo(0, -33, 10.5, -9);
  ctx.quadraticCurveTo(0, -28.5, -10.5, -9);
  ctx.closePath();
  ctx.fill();

  // Pilot facing the viewer, arms up on the brakes
  ctx.strokeStyle = '#e6392f';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-1.2, 1.8);
  ctx.lineTo(-2.2, -0.8);
  ctx.moveTo(1.2, 1.8);
  ctx.lineTo(2.2, -0.8);
  ctx.stroke();
  ctx.fillStyle = colors.pod;
  ctx.beginPath();
  ctx.ellipse(0, 2.9, 1.9, 1.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2f5f8';
  ctx.beginPath();
  ctx.arc(0, 0, 1.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b303a';
  ctx.fillRect(-0.8, -0.3, 1.6, 0.8);
}

function drawRetroParaglider(ctx, dir, banking, isOpponent) {
  const wingTop = isOpponent ? C64.LIGHT_GREEN : C64.YELLOW;
  const wingMain = isOpponent ? C64.PURPLE : C64.RED;

  ctx.scale(dir, 1);

  if (banking) {
    // Front view while turning around: stepped pixel arch
    ctx.fillStyle = wingTop;
    ctx.fillRect(-5, -21, 10, 2);
    ctx.fillRect(-8, -19, 3, 3);
    ctx.fillRect(5, -19, 3, 3);
    ctx.fillStyle = wingMain;
    ctx.fillRect(-5, -19, 10, 1);
    ctx.fillRect(-10, -16, 3, 4);
    ctx.fillRect(7, -16, 3, 4);
    ctx.fillStyle = C64.LIGHT_GREY;
    for (let i = 0; i < 5; i++) {
      const off = 8 - Math.round(i * 1.6);
      ctx.fillRect(-off - 1, -12 + i * 2, 1, 2);
      ctx.fillRect(off, -12 + i * 2, 1, 2);
    }
    ctx.fillStyle = C64.WHITE;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.fillStyle = C64.CYAN;
    ctx.fillRect(-2, 1, 4, 4);
    return;
  }

  // Side view, nose to the right: [y, rear x, front band x, nose x] tapering to the wingtip
  const rows = [
    [-21, -4, 5, 8],
    [-19, -4, 5, 9],
    [-17, -3, 4, 8],
    [-15, -3, 4, 7],
    [-13, -3, 3, 5],
    [-11, -2, 2, 4],
  ];
  rows.forEach(([y, rear, band, nose], i) => {
    ctx.fillStyle = i === 0 ? wingTop : wingMain;
    ctx.fillRect(rear, y, band - rear, 2);
    ctx.fillStyle = isOpponent ? C64.LIGHT_GREEN : C64.WHITE;
    ctx.fillRect(band, y, nose - band, 2);
  });

  // Lines from the wingtip to the pilot
  ctx.fillStyle = C64.LIGHT_GREY;
  ctx.fillRect(-2, -9, 1, 5);
  ctx.fillRect(-1, -4, 1, 3);
  ctx.fillRect(3, -9, 1, 3);
  ctx.fillRect(2, -6, 1, 3);
  ctx.fillRect(1, -3, 1, 2);

  // Seated pilot, legs forward
  ctx.fillStyle = C64.WHITE;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.fillStyle = C64.CYAN;
  ctx.fillRect(-1, 1, 2, 3);
  ctx.fillRect(0, 3, 4, 2);
}
function drawModernParagliderWreck(ctx, isOpponent) {
  // Deflated canopy draped over the ground
  ctx.fillStyle = isOpponent ? '#4c2b8f' : '#d8dde4';
  ctx.beginPath();
  ctx.moveTo(-13, 2);
  ctx.quadraticCurveTo(-10, -2.5, -6, 0);
  ctx.quadraticCurveTo(-2, -4, 2, -0.5);
  ctx.quadraticCurveTo(5, -2, 7, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = isOpponent ? '#7fe089' : '#e6392f';
  ctx.beginPath();
  ctx.moveTo(-12, 1);
  ctx.quadraticCurveTo(-9.5, -2.5, -6, -0.2);
  ctx.quadraticCurveTo(-2, -4, 2, -0.6);
  ctx.quadraticCurveTo(-3, -1, -12, 1);
  ctx.closePath();
  ctx.fill();

  // Slack lines to the pilot
  ctx.strokeStyle = 'rgba(235, 240, 246, 0.7)';
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(3, 0);
  ctx.lineTo(9, 1.5);
  ctx.moveTo(6, 1);
  ctx.lineTo(9, 1.5);
  ctx.stroke();

  ctx.fillStyle = '#2d4b73';
  ctx.fillRect(8, 0.8, 5, 2);
  ctx.fillStyle = '#f2f5f8';
  ctx.beginPath();
  ctx.arc(13.5, 1.4, 1.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawRetroParagliderWreck(ctx, isOpponent) {
  ctx.fillStyle = isOpponent ? C64.PURPLE : C64.RED;
  ctx.fillRect(-11, 0, 16, 2);
  ctx.fillStyle = isOpponent ? C64.LIGHT_GREEN : C64.YELLOW;
  ctx.fillRect(-9, -2, 5, 2);
  ctx.fillRect(-2, -1, 5, 1);
  ctx.fillStyle = C64.LIGHT_GREY;
  ctx.fillRect(5, 1, 3, 1);
  ctx.fillStyle = C64.CYAN;
  ctx.fillRect(8, 1, 4, 2);
  ctx.fillStyle = C64.WHITE;
  ctx.fillRect(12, 1, 2, 2);
}