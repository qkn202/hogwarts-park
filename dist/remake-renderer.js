(() => {
'use strict';

// ============================================================================
// SOCKBOUND: ENCHANTED 2.5D ISOMETRIC / OBLIQUE 3D DIORAMA RENDERER
// Depth-sorted 3D architecture, dynamic glow sprites, skeletal elf rig & bosses
// ============================================================================

const BIOME_PALETTES = {
  hearth:     { skyTop: '#1f1216', skyBot: '#3b211e', abyss: '#2a0d0a', stoneTop: '#564740', stoneFront: '#382c28', stoneSide: '#291f1c', accent: '#f29f4b', fog: 'rgba(255,145,66,0.08)' },
  hall:       { skyTop: '#14192b', skyBot: '#2c2638', abyss: '#121020', stoneTop: '#545363', stoneFront: '#353442', stoneSide: '#252430', accent: '#f5d076', fog: 'rgba(245,208,118,0.07)' },
  cosmos:     { skyTop: '#0b132b', skyBot: '#1c2e4a', abyss: '#070c1d', stoneTop: '#3e4f6b', stoneFront: '#263349', stoneSide: '#1a2334', accent: '#7bdff2', fog: 'rgba(123,223,242,0.08)' },
  greenhouse: { skyTop: '#142822', skyBot: '#294a39', abyss: '#0d1d16', stoneTop: '#4c614e', stoneFront: '#314233', stoneSide: '#223024', accent: '#a7e87b', fog: 'rgba(167,232,123,0.08)' },
  stairs:     { skyTop: '#161729', skyBot: '#2d2b42', abyss: '#0e0e1c', stoneTop: '#59556b', stoneFront: '#3a3749', stoneSide: '#292736', accent: '#c8b6ff', fog: 'rgba(200,182,255,0.07)' },
  kitchen:    { skyTop: '#241b15', skyBot: '#463222', abyss: '#1c120c', stoneTop: '#665341', stoneFront: '#453629', stoneSide: '#32261c', accent: '#ffb85c', fog: 'rgba(255,184,92,0.08)' },
  chamber:    { skyTop: '#071b1c', skyBot: '#123834', abyss: '#041211', stoneTop: '#355952', stoneFront: '#1f3b36', stoneSide: '#142825', accent: '#4ef2b8', fog: 'rgba(78,242,184,0.09)' },
  courtyard:  { skyTop: '#0e1b2e', skyBot: '#2c4257', abyss: '#08111e', stoneTop: '#4e6070', stoneFront: '#313f4d', stoneSide: '#222d38', accent: '#9be7ff', fog: 'rgba(155,231,255,0.09)' }
};

// Skew factors for crisp 2.5D Oblique-Isometric 3D projection:
//   wx: castle corridor axis, wy: lateral floor depth (-250..+250), wz: elevation height
const SKEW_X = 0.24;
const SCALE_Y = 0.56;
const SCALE_Z = 0.90;

const glowSpriteCache = new Map();
let backdropSurface = null;
let backdropKey = '';
let backdropDrawnAt = -999;

const particles = [];
const combatPopups = [];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function project3D(wx, wy, wz, camX, camZoom) {
  const relX = (wx - camX) + wy * SKEW_X;
  const relY = wy * SCALE_Y - wz * SCALE_Z;
  return {
    x: 600 + relX * camZoom,
    y: 382 + relY * camZoom
  };
}

function getGlowSprite(color, radius = 64) {
  const key = color + '_' + radius;
  if (glowSpriteCache.has(key)) return glowSpriteCache.get(key);
  if (glowSpriteCache.size > 48) glowSpriteCache.clear();
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = radius * 2;
  c.height = radius * 2;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(radius, radius, 1, radius, radius, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, radius * 2, radius * 2);
  glowSpriteCache.set(key, c);
  return c;
}

function drawGlow(ctx, x, y, r, color) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(r) || r <= 1) return;
  const sprite = getGlowSprite(color, 64);
  if (sprite) {
    ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
  }
}

function addPopup(text, wx, wy, wz, color = '#ffe596') {
  if (combatPopups.length > 24) combatPopups.shift();
  combatPopups.push({ text, wx, wy, wz, color, life: 1.0 });
}

// ============================================================================
// PARALLAX HOGWARTS BIOME MURAL (CACHED FOR MOBILE & DESKTOP SPEED)
// ============================================================================

function renderBackdropMural(bctx, theme, t) {
  const pal = BIOME_PALETTES[theme] || BIOME_PALETTES.hearth;
  const sky = bctx.createLinearGradient(0, 0, 0, 660);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.68, pal.skyBot);
  sky.addColorStop(1, pal.abyss);
  bctx.fillStyle = sky;
  bctx.fillRect(0, 0, 1200, 660);

  // Distant Hogwarts Gothic Arches & Castle Masonry
  bctx.strokeStyle = 'rgba(255,255,255,0.04)';
  bctx.lineWidth = 1;
  for (let y = 30; y < 340; y += 44) {
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(1200, y);
    bctx.stroke();
  }

  for (let i = 0; i < 6; i++) {
    const ax = 70 + i * 200;
    // Tall gothic stained-glass window / archway
    bctx.fillStyle = 'rgba(8, 12, 22, 0.48)';
    bctx.beginPath();
    bctx.moveTo(ax, 250);
    bctx.lineTo(ax, 95);
    bctx.quadraticCurveTo(ax + 42, 42, ax + 84, 95);
    bctx.lineTo(ax + 84, 250);
    bctx.closePath();
    bctx.fill();

    // Window glow & mullion crossbars
    bctx.fillStyle = pal.fog;
    bctx.fill();
    bctx.strokeStyle = 'rgba(220, 205, 170, 0.14)';
    bctx.lineWidth = 2;
    bctx.stroke();

    // Diagonal sunbeam / moonbeam shaft!
    bctx.fillStyle = pal.fog;
    bctx.beginPath();
    bctx.moveTo(ax + 12, 95);
    bctx.lineTo(ax + 72, 95);
    bctx.lineTo(ax + 150, 420);
    bctx.lineTo(ax + 35, 420);
    bctx.closePath();
    bctx.fill();
  }

  // Biome-specific centerpiece details
  if (theme === 'hearth') {
    // Roaring Gryffindor Tapestries
    for (const bx of [175, 575, 975]) {
      bctx.fillStyle = '#7d2428';
      bctx.fillRect(bx, 48, 52, 130);
      bctx.fillStyle = '#e5b84b';
      bctx.fillRect(bx, 48, 52, 6);
      bctx.fillRect(bx + 20, 88, 12, 34);
    }
  } else if (theme === 'hall') {
    // Floating Enchanted Candles in the Great Hall!
    for (let i = 0; i < 18; i++) {
      const cx = (i * 67 + 30) % 1160;
      const cy = 42 + (i * 29) % 135 + Math.sin(t * 2 + i) * 6;
      bctx.fillStyle = '#f4efe0';
      bctx.fillRect(cx - 2, cy, 5, 18);
      bctx.fillStyle = '#ffbe42';
      bctx.beginPath();
      bctx.arc(cx + 0.5, cy - 4, 3.5, 0, Math.PI * 2);
      bctx.fill();
    }
  } else if (theme === 'cosmos') {
    // Golden Astrolabe Rings & Constellations
    bctx.strokeStyle = 'rgba(218, 188, 123, 0.22)';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.arc(600, 145, 95, 0, Math.PI * 2);
    bctx.stroke();
    bctx.beginPath();
    bctx.ellipse(600, 145, 135, 46, 0.35, 0, Math.PI * 2);
    bctx.stroke();
  } else if (theme === 'chamber') {
    // Slytherin Serpent Pillars
    for (const sx of [160, 560, 960]) {
      bctx.fillStyle = '#1b4740';
      bctx.fillRect(sx, 40, 38, 240);
      bctx.fillStyle = '#4ef2b8';
      bctx.fillRect(sx + 10, 85, 5, 5);
      bctx.fillRect(sx + 23, 85, 5, 5);
    }
  } else if (theme === 'courtyard') {
    // Full Moon over Hogwarts Spires
    bctx.fillStyle = '#eef4dc';
    bctx.beginPath();
    bctx.arc(960, 88, 36, 0, Math.PI * 2);
    bctx.fill();
    for (const tx of [240, 620, 1040]) {
      bctx.fillStyle = '#1a2a3c';
      bctx.fillRect(tx, 105, 46, 190);
      bctx.beginPath();
      bctx.moveTo(tx - 8, 105);
      bctx.lineTo(tx + 23, 42);
      bctx.lineTo(tx + 54, 105);
      bctx.closePath();
      bctx.fill();
    }
  }

  // Deep Subterranean Abyss Mist along the bottom
  const abyssGrad = bctx.createLinearGradient(0, 440, 0, 660);
  abyssGrad.addColorStop(0, 'rgba(0,0,0,0)');
  abyssGrad.addColorStop(1, pal.abyss);
  bctx.fillStyle = abyssGrad;
  bctx.fillRect(0, 440, 1200, 220);
}

function drawBackdrop(ctx, theme, t, camX, quality) {
  const interval = quality === 'low' ? 0.25 : quality === 'mobile' ? 1 / 15 : 1 / 30;
  if (!backdropSurface || backdropKey !== theme || Math.abs(t - backdropDrawnAt) >= interval) {
    if (!backdropSurface && typeof document !== 'undefined') {
      backdropSurface = document.createElement('canvas');
      backdropSurface.width = 1200;
      backdropSurface.height = 660;
    }
    if (backdropSurface) {
      const bctx = backdropSurface.getContext('2d');
      if (bctx) renderBackdropMural(bctx, theme, t);
      backdropKey = theme;
      backdropDrawnAt = t;
    }
  }
  if (backdropSurface) {
    const drift = -(((camX * 0.18) % 1200 + 1200) % 1200);
    ctx.drawImage(backdropSurface, drift, 0, 1200, 660);
    if (drift < 0) ctx.drawImage(backdropSurface, drift + 1200, 0, 1200, 660);
  }
}

// ============================================================================
// 3D ARCHITECTURAL BLOCK RENDERER (WITH FRUSTUM CULLING!)
// ============================================================================

function isBlockVisible(x, w, viewLeft, viewRight, margin = 160) {
  return x + w >= viewLeft - margin && x <= viewRight + margin;
}

function drawPlatform3D(ctx, plat, pal, houses, camX, camZoom, viewLeft, viewRight, t) {
  if (!plat.active || plat.collapsed) return;
  if (!isBlockVisible(plat.x, plat.w, viewLeft, viewRight)) return;

  // Clip ultra-wide platforms strictly to visible camera span to bound decoration work!
  const drawX0 = Math.max(plat.x, viewLeft - 180);
  const drawX1 = Math.min(plat.x + plat.w, viewRight + 180);
  const drawW = drawX1 - drawX0;
  if (drawW <= 0) return;

  let shakeX = 0, shakeY = 0;
  if (plat.kind === 'crumble' && plat.crumbleTimer > 0) {
    shakeX = Math.sin(t * 55) * 3.5;
    shakeY = Math.cos(t * 48) * 2.5;
  }

  const yBack = plat.y;
  const yFront = plat.y + plat.d;
  const zTop = plat.z;
  const zBot = plat.z - plat.h;

  const tl = project3D(drawX0 + shakeX, yBack, zTop, camX, camZoom);
  const tr = project3D(drawX1 + shakeX, yBack, zTop, camX, camZoom);
  const br = project3D(drawX1 + shakeX, yFront, zTop, camX, camZoom);
  const bl = project3D(drawX0 + shakeX, yFront, zTop, camX, camZoom);

  const blBot = project3D(drawX0 + shakeX, yFront, zBot, camX, camZoom);
  const brBot = project3D(drawX1 + shakeX, yFront, zBot, camX, camZoom);
  const trBot = project3D(drawX1 + shakeX, yBack, zBot, camX, camZoom);

  // Surface color selection by platform material
  let topCol = pal.stoneTop;
  let frontCol = pal.stoneFront;
  let sideCol = pal.stoneSide;
  let trimCol = 'rgba(235, 220, 185, 0.18)';

  if (plat.kind === 'carpet') {
    topCol = '#692930';
    frontCol = '#3d1b20';
    trimCol = '#dabc7b';
  } else if (plat.kind === 'wood') {
    topCol = '#6e5036';
    frontCol = '#473220';
    sideCol = '#332215';
    trimCol = '#b58d59';
  } else if (plat.kind === 'ice') {
    topCol = '#75b8c8';
    frontCol = '#467b8c';
    sideCol = '#315968';
    trimCol = '#d4f7ff';
  } else if (plat.kind === 'crumble') {
    topCol = plat.crumbleTimer > 0 ? '#8c5843' : '#635347';
    frontCol = '#3e322a';
    trimCol = '#e69d6c';
  } else if (plat.kind === 'conveyor') {
    topCol = '#464f5c';
    frontCol = '#2b323b';
    trimCol = '#e0b865';
  } else if (plat.kind === 'bridge') {
    topCol = '#7a6340';
    frontCol = '#4d3c24';
    trimCol = '#ffe08a';
  } else if (plat.kind === 'house' && plat.house >= 0) {
    const hInfo = houses[plat.house % houses.length];
    topCol = hInfo.primary;
    frontCol = '#25262e';
    trimCol = hInfo.secondary;
  }

  // 1. Right Side 3D Extrusion Wall
  ctx.fillStyle = sideCol;
  ctx.beginPath();
  ctx.moveTo(tr.x, tr.y + shakeY);
  ctx.lineTo(br.x, br.y + shakeY);
  ctx.lineTo(brBot.x, brBot.y + shakeY);
  ctx.lineTo(trBot.x, trBot.y + shakeY);
  ctx.closePath();
  ctx.fill();

  // 2. Front Cliff Wall
  ctx.fillStyle = frontCol;
  ctx.beginPath();
  ctx.moveTo(bl.x, bl.y + shakeY);
  ctx.lineTo(br.x, br.y + shakeY);
  ctx.lineTo(brBot.x, brBot.y + shakeY);
  ctx.lineTo(blBot.x, blBot.y + shakeY);
  ctx.closePath();
  ctx.fill();

  // 3. Top Isometric Walking Surface
  ctx.fillStyle = topCol;
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y + shakeY);
  ctx.lineTo(tr.x, tr.y + shakeY);
  ctx.lineTo(br.x, br.y + shakeY);
  ctx.lineTo(bl.x, bl.y + shakeY);
  ctx.closePath();
  ctx.fill();

  // Rim bevel highlight
  ctx.strokeStyle = trimCol;
  ctx.lineWidth = Math.max(1, 1.6 * camZoom);
  ctx.stroke();

  // Bounded Surface Details (Tile grid / Ice streaks / Conveyor arrows)
  const tileStep = 120;
  const startTile = Math.ceil(drawX0 / tileStep) * tileStep;
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let tx = startTile; tx < drawX1; tx += tileStep) {
    const a = project3D(tx, yBack, zTop, camX, camZoom);
    const b = project3D(tx, yFront, zTop, camX, camZoom);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  if (plat.kind === 'conveyor') {
    const shift = ((t * 55 * Math.sign(plat.vx || -1)) % 80 + 80) % 80;
    ctx.strokeStyle = 'rgba(255, 218, 128, 0.42)';
    ctx.lineWidth = 2;
    for (let cx = startTile - 80 + shift; cx < drawX1 - 20; cx += 80) {
      if (cx < drawX0 + 15) continue;
      const mid = project3D(cx, (yBack + yFront) * 0.5, zTop, camX, camZoom);
      const dir = (plat.vx || -1) < 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(mid.x - dir * 8, mid.y - 6);
      ctx.lineTo(mid.x + dir * 6, mid.y);
      ctx.lineTo(mid.x - dir * 8, mid.y + 6);
      ctx.stroke();
    }
  } else if (plat.kind === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(tl.x + 12, tl.y + 4);
    ctx.lineTo(tl.x + (tr.x - tl.x) * 0.35, tl.y + 4);
    ctx.lineTo(bl.x + (br.x - bl.x) * 0.22, bl.y - 4);
    ctx.lineTo(bl.x + 6, bl.y - 4);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGhostBridgeOutline(ctx, plat, camX, camZoom, viewLeft, viewRight) {
  if (!isBlockVisible(plat.x, plat.w, viewLeft, viewRight)) return;
  const tl = project3D(plat.x, plat.y, plat.z, camX, camZoom);
  const tr = project3D(plat.x + plat.w, plat.y, plat.z, camX, camZoom);
  const br = project3D(plat.x + plat.w, plat.y + plat.d, plat.z, camX, camZoom);
  const bl = project3D(plat.x, plat.y + plat.d, plat.z, camX, camZoom);
  ctx.save();
  ctx.setLineDash([7, 6]);
  ctx.strokeStyle = 'rgba(245, 210, 125, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// CHARACTER RIG (HOUSE-ELF + HATS + SCARVES) & BOSS RENDERERS
// ============================================================================

function drawShadow3D(ctx, wx, wy, wz, groundZ, radius, camX, camZoom) {
  if (groundZ < -160) return;
  const heightDiff = Math.max(0, wz - groundZ);
  const scale = clamp(1 - heightDiff / 210, 0.32, 1.0);
  const alpha = clamp(0.46 - heightDiff / 320, 0.12, 0.46);
  const pt = project3D(wx, wy, groundZ, camX, camZoom);
  ctx.fillStyle = `rgba(5, 8, 14, ${alpha.toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y, radius * scale * camZoom, radius * 0.52 * scale * camZoom, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawElf3D(ctx, p, houses, camX, camZoom, t, isHardcore) {
  if (p.dead > 0) return;
  const hInfo = houses[(p.house || 0) % houses.length];
  drawShadow3D(ctx, p.x, p.y, p.z, p.groundZ ?? 0, 16, camX, camZoom);

  const base = project3D(p.x, p.y, p.z, camX, camZoom);
  if (!Number.isFinite(base.x) || !Number.isFinite(base.y)) return;

  // Blink flicker when invincible
  if (p.invincible > 0 && Math.floor(t * 20) % 2 === 0 && p.dashTicks <= 0) {
    ctx.globalAlpha = 0.62;
  }

  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  const walkCycle = speed > 0.35 && p.onGround ? Math.sin(t * 15 + (p.house || 0)) : 0;
  const stretch = clamp(p.stretch || 1, 0.72, 1.45);
  const scaleX = (1 / Math.sqrt(stretch)) * camZoom * (p.facing < 0 ? -1 : 1);
  const scaleY = stretch * camZoom;

  ctx.save();
  ctx.translate(base.x, base.y);

  // Patronus Cast Sync Aura Ring!
  if (p.castPulse > 0) {
    drawGlow(ctx, 0, -20 * camZoom, 38 * camZoom, 'rgba(130, 238, 255, 0.55)');
  }
  if (p.anchor) {
    ctx.strokeStyle = '#ffd978';
    ctx.lineWidth = 2.5 * camZoom;
    ctx.beginPath();
    ctx.ellipse(0, 0, 21 * camZoom, 10 * camZoom, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.scale(scaleX, scaleY);

  // Flowing Cloak / Scarf behind elf
  if (p.cape === 'cloak') {
    ctx.fillStyle = hInfo.primary;
    ctx.beginPath();
    ctx.moveTo(-6, -28);
    ctx.lineTo(-18 - speed * 1.4, -5 + Math.sin(t * 10) * 2);
    ctx.lineTo(-4, -6);
    ctx.closePath();
    ctx.fill();
  }

  // Legs
  ctx.strokeStyle = '#c8a686';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5, -11);
  ctx.lineTo(-6 + walkCycle * 6, -1);
  ctx.moveTo(5, -11);
  ctx.lineTo(6 - walkCycle * 6, -1);
  ctx.stroke();

  // Tunic / Pillowcase Garment with House Trim
  ctx.fillStyle = p.cape === 'none' ? '#cbbba0' : hInfo.primary;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(-11, -30, 22, 20, 5) : ctx.rect(-11, -30, 22, 20);
  ctx.fill();
  ctx.fillStyle = hInfo.secondary;
  ctx.fillRect(-11, -15, 22, 3.5);

  if (p.cape === 'bandolier') {
    ctx.strokeStyle = '#e8c468';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-9, -29);
    ctx.lineTo(9, -12);
    ctx.stroke();
  } else if (p.cape === 'scarf') {
    ctx.fillStyle = hInfo.secondary;
    ctx.fillRect(-11, -31, 22, 5);
    ctx.fillStyle = hInfo.primary;
    ctx.fillRect(-14 - speed * 1.2, -29, 9, 11);
  }

  // Expressive Floppy House-Elf Ears (react to vertical velocity vz!)
  const earDroop = clamp(-(p.vz || 0) * 0.7, -7, 8);
  ctx.fillStyle = '#d9b596';
  ctx.beginPath();
  ctx.moveTo(-10, -39);
  ctx.quadraticCurveTo(-24, -41 + earDroop, -27, -33 + earDroop);
  ctx.quadraticCurveTo(-18, -31 + earDroop * 0.5, -9, -34);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(10, -39);
  ctx.quadraticCurveTo(23, -41 + earDroop, 25, -33 + earDroop);
  ctx.quadraticCurveTo(17, -31 + earDroop * 0.5, 9, -34);
  ctx.fill();

  // Head
  ctx.fillStyle = '#e3c1a2';
  ctx.beginPath();
  ctx.arc(0, -38, 11.5, 0, Math.PI * 2);
  ctx.fill();

  // Big Luminous House-Elf Eyes (with periodic blink)
  const blinking = (Math.floor(t * 2.3 + (p.house || 0)) % 9 === 0) && ((t * 10) % 1 < 0.25);
  if (blinking) {
    ctx.strokeStyle = '#36261d';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2, -38); ctx.lineTo(2, -38);
    ctx.moveTo(5, -38);  ctx.lineTo(9, -38);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.arc(0.5, -38.5, 3.6, 0, Math.PI * 2);
    ctx.arc(7.2, -38.5, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d4a34';
    ctx.beginPath();
    ctx.arc(1.4, -38.5, 1.9, 0, Math.PI * 2);
    ctx.arc(8.0, -38.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wand + Glowing Tip
  ctx.strokeStyle = '#6e472b';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(8, -22);
  ctx.lineTo(19, -27);
  ctx.stroke();
  ctx.fillStyle = hInfo.glow;
  ctx.beginPath();
  ctx.arc(20, -27.5, 3, 0, Math.PI * 2);
  ctx.fill();

  // Customizable Hats!
  if (p.hat === 'wizard') {
    ctx.fillStyle = '#262335';
    ctx.beginPath();
    ctx.ellipse(0, -47, 15, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-10, -47);
    ctx.lineTo(2, -66);
    ctx.lineTo(11, -47);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = hInfo.secondary;
    ctx.fillRect(-9, -50, 18, 3);
  } else if (p.hat === 'teacosy') {
    ctx.fillStyle = hInfo.primary;
    ctx.beginPath();
    ctx.arc(0, -45, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f5eedc';
    ctx.fillRect(-11, -47, 22, 4);
    ctx.beginPath();
    ctx.arc(0, -58, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.hat === 'crown') {
    ctx.fillStyle = '#f6cb52';
    ctx.beginPath();
    ctx.moveTo(-9, -47);
    ctx.lineTo(-9, -56);
    ctx.lineTo(-3, -51);
    ctx.lineTo(0, -58);
    ctx.lineTo(3, -51);
    ctx.lineTo(9, -56);
    ctx.lineTo(9, -47);
    ctx.closePath();
    ctx.fill();
  } else if (p.hat === 'chef') {
    ctx.fillStyle = '#f5f3eb';
    ctx.fillRect(-8, -53, 16, 6);
    ctx.beginPath();
    ctx.arc(-4, -56, 6, 0, Math.PI * 2);
    ctx.arc(4, -56, 6, 0, Math.PI * 2);
    ctx.arc(0, -59, 6.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.hat === 'auror') {
    ctx.fillStyle = '#2c3c4f';
    ctx.beginPath();
    ctx.arc(0, -45, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e8b949';
    ctx.fillRect(-2, -52, 14, 4);
  }

  ctx.restore(); // End squash-stretch local space

  // Hardcore Standing Death Frostbite Warning Ring!
  if (isHardcore && (p.standingTicks || 0) > 35) {
    const ratio = clamp(p.standingTicks / 120, 0, 1);
    ctx.strokeStyle = ratio > 0.7 ? '#ff5468' : '#7ae7ff';
    ctx.lineWidth = 2.5 * camZoom;
    ctx.beginPath();
    ctx.arc(0, -64 * camZoom, 8 * camZoom, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
  }

  // Crisp Overhead Nameplate
  ctx.font = `600 ${Math.max(10, Math.round(11 * camZoom))}px "Be Vietnam Pro", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(12, 18, 22, 0.72)';
  const label = (p.anchor ? '⚓ ' : '') + String(p.name || 'Dobby').slice(0, 12);
  const tw = Math.max(36, label.length * 6.2 * camZoom);
  ctx.fillRect(-tw * 0.5, -76 * camZoom, tw, 15 * camZoom);
  ctx.fillStyle = hInfo.secondary;
  ctx.fillText(label, 0, -65 * camZoom);

  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawGoldenTethers(ctx, players, surges, camX, camZoom, t) {
  const alive = players.filter(p => p.dead <= 0);
  if (alive.length < 2) return;

  for (let i = 0; i < alive.length - 1; i++) {
    const a = alive[i], b = alive[i + 1];
    const pa = project3D(a.x, a.y, a.z + 20, camX, camZoom);
    const pb = project3D(b.x, b.y, b.z + 20, camX, camZoom);
    if (!Number.isFinite(pa.x) || !Number.isFinite(pb.x)) continue;

    const isSurging = surges.some(s => (s.aId === a.id && s.bId === b.id) || (s.aId === b.id && s.bId === a.id));
    const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const sag = isSurging ? 0 : clamp((175 - dist) * 0.22, 2, 28) * camZoom;
    const mx = (pa.x + pb.x) * 0.5;
    const my = (pa.y + pb.y) * 0.5 + sag;

    if (isSurging) {
      // Blazing Silver-Cyan Patronus Razer Tether!
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 240, 255, 0.45)';
      ctx.lineWidth = 11 * camZoom;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2 * camZoom;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      for (let seg = 1; seg <= 6; seg++) {
        const u = seg / 6;
        const jx = pa.x + (pb.x - pa.x) * u + (seg < 6 ? Math.sin(t * 45 + seg * 2) * 5 * camZoom : 0);
        const jy = pa.y + (pb.y - pa.y) * u + (seg < 6 ? Math.cos(t * 42 + seg * 3) * 5 * camZoom : 0);
        ctx.lineTo(jx, jy);
      }
      ctx.stroke();
      ctx.restore();
    } else {
      // Warm Golden Enchanted Rope Catenary
      ctx.strokeStyle = dist > 185 ? '#ff7d5e' : '#e6c373';
      ctx.lineWidth = (dist > 185 ? 3.2 : 2.5) * camZoom;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
      ctx.stroke();
    }
  }
}

function drawBoss3D(ctx, boss, camX, camZoom, t) {
  if (!boss || !boss.active || boss.defeated) return;

  // 1. Boss Telegraph Floor Indicators in 3D space!
  if (boss.state === 'telegraph') {
    const start = project3D(boss.x, boss.y, 2, camX, camZoom);
    const end = project3D(boss.targetX, boss.targetY, 2, camX, camZoom);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 82, 98, 0.68)';
    ctx.lineWidth = 22 * camZoom;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.restore();
  } else if (boss.state === 'slam') {
    const c = project3D(boss.x, boss.y, 2, camX, camZoom);
    ctx.strokeStyle = 'rgba(255, 168, 76, 0.78)';
    ctx.lineWidth = 3 * camZoom;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 58 * camZoom, 32 * camZoom, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawShadow3D(ctx, boss.x, boss.y, boss.z, 0, boss.radius * 0.95, camX, camZoom);
  const pos = project3D(boss.x, boss.y, boss.z, camX, camZoom);
  if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;

  const r = boss.radius * camZoom;
  drawGlow(ctx, pos.x, pos.y - r * 0.7, r * 2.1, boss.shield ? 'rgba(130,220,255,0.42)' : 'rgba(255,110,70,0.34)');

  ctx.save();
  ctx.translate(pos.x, pos.y);

  // Archetype Visual Model
  const hitFlash = boss.flash > 0;
  if (boss.kind === 'pumpkin_golem') {
    ctx.fillStyle = hitFlash ? '#fff2cc' : '#d96426';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.85, r * 1.05, r * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    // Carved fiery eyes & grin!
    ctx.fillStyle = '#ffe869';
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, -r * 1.05); ctx.lineTo(-r * 0.18, -r * 1.05); ctx.lineTo(-r * 0.32, -r * 0.82); ctx.closePath();
    ctx.moveTo(r * 0.45, -r * 1.05);  ctx.lineTo(r * 0.18, -r * 1.05);  ctx.lineTo(r * 0.32, -r * 0.82);  ctx.closePath();
    ctx.fill();
    ctx.fillRect(-r * 0.42, -r * 0.58, r * 0.84, r * 0.18);
  } else if (boss.kind === 'mandrake_queen') {
    ctx.fillStyle = hitFlash ? '#f2ffd9' : '#6c8c3c';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.8, r * 0.9, r * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    // Crown of thrashing leaves
    for (let i = -2; i <= 2; i++) {
      ctx.fillStyle = i % 2 ? '#8ed058' : '#4a7a36';
      ctx.beginPath();
      ctx.ellipse(i * r * 0.28, -r * 1.75 + Math.sin(t * 8 + i) * 4, r * 0.22, r * 0.48, i * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (boss.kind === 'cauldron_boss') {
    ctx.fillStyle = hitFlash ? '#fff3d6' : '#8f5534';
    ctx.beginPath();
    ctx.arc(0, -r * 0.78, r * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6cf088';
    ctx.beginPath();
    ctx.ellipse(0, -r * 1.38, r * 0.75, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (boss.kind === 'arch_wraith') {
    // Towering Hooded Dementor Arch-Wraith!
    ctx.fillStyle = hitFlash ? '#d8f6ff' : '#182232';
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, 0);
    ctx.quadraticCurveTo(-r * 0.7, -r * 1.9, 0, -r * 2.15);
    ctx.quadraticCurveTo(r * 0.7, -r * 1.9, r * 0.95, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6ce8ff';
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 1.45, 4 * camZoom, 0, Math.PI * 2);
    ctx.arc(r * 0.2, -r * 1.45, 4 * camZoom, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Armored Knight / Gargoyle / Astral / Basilisk Conduit
    ctx.fillStyle = hitFlash ? '#ffffff' : (boss.kind === 'basilisk_conduit' ? '#2c7d66' : boss.kind === 'astral_sentinel' ? '#4a7bc7' : '#6f788a');
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, 0);
    ctx.lineTo(-r * 0.9, -r * 1.35);
    ctx.lineTo(0, -r * 1.85);
    ctx.lineTo(r * 0.9, -r * 1.35);
    ctx.lineTo(r * 0.8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffcf5c';
    ctx.fillRect(-r * 0.42, -r * 1.25, r * 0.84, r * 0.16);
  }

  // Boss Arcane Shield Dome (Requires Patronus Tether Surge or Arena Braziers!)
  if (boss.shield) {
    ctx.strokeStyle = '#7beeff';
    ctx.lineWidth = 3.2 * camZoom;
    ctx.fillStyle = 'rgba(110, 225, 255, 0.16)';
    ctx.beginPath();
    ctx.arc(0, -r * 0.9, r * 1.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (boss.stunTicks > 0) {
    ctx.fillStyle = '#ffe478';
    for (let k = 0; k < 3; k++) {
      const a = t * 6 + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.7, -r * 2.0 + Math.sin(a) * 5 * camZoom, 4 * camZoom, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

// ============================================================================
//SOCKS, RUNES, BRAZIERS, SPRINGS, GEYSERS, PILLARS & EXIT PORTAL
// ============================================================================

function drawSockIcon(ctx, sx, sy, scale, gold = false, winged = false, t = 0) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(scale, scale);

  if (winged) {
    const flap = Math.sin(t * 22) * 0.45;
    ctx.fillStyle = '#fff3b8';
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.rotate(flap);
      ctx.beginPath();
      ctx.ellipse(16, -6, 13, 4.5, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.fillStyle = gold ? '#ffd54f' : '#f28b82';
  ctx.strokeStyle = gold ? '#fff6c4' : '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, -12);
  ctx.lineTo(4, -12);
  ctx.lineTo(4, 2);
  ctx.quadraticCurveTo(13, 4, 12, 11);
  ctx.quadraticCurveTo(4, 14, -6, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// WEATHER PARTICLES & MAIN SCENE COMPOSITOR
// ============================================================================

function updateAndDrawWeather(ctx, weather, dt, t, quality) {
  const maxCount = quality === 'low' ? 18 : quality === 'mobile' ? 36 : 80;
  while (particles.length < maxCount) {
    particles.push({
      x: (particles.length * 97) % 1200,
      y: (particles.length * 53) % 660,
      s: 1.5 + (particles.length % 4) * 0.8,
      p: particles.length * 0.7
    });
  }
  if (particles.length > maxCount) particles.length = maxCount;

  const isSnow = weather === 'blizzard';
  const color = weather === 'embers' ? 'rgba(255,168,82,0.55)'
    : weather === 'venom_mist' ? 'rgba(92,245,186,0.45)'
    : weather === 'spores' ? 'rgba(182,240,128,0.48)'
    : isSnow ? 'rgba(230,245,255,0.68)'
    : 'rgba(245,222,158,0.45)';

  ctx.fillStyle = color;
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    if (isSnow) {
      pt.x = (pt.x - dt * 115 + 1200) % 1200;
      pt.y = (pt.y + dt * 95) % 660;
    } else {
      pt.x = (pt.x + Math.sin(t + pt.p) * dt * 18 + 1200) % 1200;
      pt.y = (pt.y - dt * 26 + 660) % 660;
    }
    ctx.fillRect(pt.x, pt.y, pt.s, pt.s);
  }
}

function renderScene(ctx, E, state, lv, camX, camZoom, dt, t, quality) {
  if (!ctx || !lv || !state) return;
  const pal = BIOME_PALETTES[lv.theme] || BIOME_PALETTES.hearth;
  const viewHalfW = (640 / Math.max(0.45, camZoom)) + 150;
  const viewLeft = camX - viewHalfW + 600;
  const viewRight = camX + viewHalfW + 600;

  // 1. Parallax Castle Mural Backdrop
  drawBackdrop(ctx, lv.theme, t, camX, quality);

  // 2. Build live 3D Platforms sorted back-to-front (smaller yBack first, lower z first)
  const crumbleMap = new Map();
  (state.crumblingState || []).forEach(c => crumbleMap.set(c.platIdx, c));

  const livePlats = lv.platforms.map((plat, idx) => {
    const lp = E.livePlatform(plat, state.ticks || 0, state);
    const cr = crumbleMap.get(idx);
    if (cr) {
      lp.collapsed = cr.collapsed;
      lp.crumbleTimer = cr.timer;
    }
    return { ...lp, origGateId: plat.gateId };
  }).sort((a, b) => (a.y - b.y) || (a.z - b.z));

  for (const plat of livePlats) {
    if (plat.origGateId >= 0 && !plat.active) {
      drawGhostBridgeOutline(ctx, plat, camX, camZoom, viewLeft, viewRight);
    } else {
      drawPlatform3D(ctx, plat, pal, E.HOUSES, camX, camZoom, viewLeft, viewRight, t);
    }
  }

  // 3. Floor Runes, Springs, Wind Geysers & Checkpoint Banners
  const numPlayers = Math.max(1, (state.players || []).length);
  for (let gi = 0; gi < lv.runeGroups.length; gi++) {
    const grp = lv.runeGroups[gi];
    const rs = (state.runeState || [])[gi] || { open: false, litPlates: [] };
    const req = E.activeRuneCount(grp, numPlayers);
    for (let pi = 0; pi < req; pi++) {
      const pl = grp.plates[pi];
      if (!isBlockVisible(pl.x - 40, 80, viewLeft, viewRight)) continue;
      const pos = project3D(pl.x, pl.y, pl.z + 1, camX, camZoom);
      const active = rs.open || (rs.litPlates || []).includes(pi);
      ctx.strokeStyle = active ? '#7ef7c4' : '#e8c468';
      ctx.fillStyle = active ? 'rgba(126, 247, 196, 0.34)' : 'rgba(232, 196, 104, 0.14)';
      ctx.lineWidth = 2.4 * camZoom;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, pl.r * camZoom, pl.r * 0.54 * camZoom, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  for (const sp of lv.springs) {
    if (!isBlockVisible(sp.x - 30, 60, viewLeft, viewRight)) continue;
    const pos = project3D(sp.x, sp.y, sp.z + 4, camX, camZoom);
    ctx.fillStyle = '#b95cf4';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, sp.r * 0.85 * camZoom, sp.r * 0.48 * camZoom, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2d4ff';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y - 3 * camZoom, sp.r * 0.45 * camZoom, sp.r * 0.22 * camZoom, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const g of lv.geysers) {
    if (!isBlockVisible(g.x - g.w, g.w * 2, viewLeft, viewRight)) continue;
    const base = project3D(g.x, g.y, 0, camX, camZoom);
    const top = project3D(g.x, g.y, g.zTop, camX, camZoom);
    const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
    grad.addColorStop(0, 'rgba(135, 228, 255, 0.34)');
    grad.addColorStop(1, 'rgba(135, 228, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(base.x - g.w * 0.42 * camZoom, top.y, g.w * 0.84 * camZoom, Math.max(10, base.y - top.y));
  }

  // 3D Expanding Boss Shockwave Rings
  for (const sw of state.shockwaves || []) {
    const c = project3D(sw.x, sw.y, sw.z + 3, camX, camZoom);
    ctx.strokeStyle = '#ff7854';
    ctx.lineWidth = 4.5 * camZoom;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, sw.r * camZoom, sw.r * SCALE_Y * camZoom, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Checkpoint Standards
  lv.checkpoints.forEach((cp, idx) => {
    if (!isBlockVisible(cp.x - 30, 60, viewLeft, viewRight)) return;
    const reached = (state.checkpointsPassed || 0) > idx;
    const p0 = project3D(cp.x, cp.y - 165, cp.z, camX, camZoom);
    ctx.strokeStyle = '#cfc4a8';
    ctx.lineWidth = 3 * camZoom;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p0.x, p0.y - 58 * camZoom);
    ctx.stroke();
    ctx.fillStyle = reached ? '#5ce6a0' : '#dabc7b';
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y - 58 * camZoom);
    ctx.lineTo(p0.x + 28 * camZoom, p0.y - 47 * camZoom);
    ctx.lineTo(p0.x, p0.y - 36 * camZoom);
    ctx.closePath();
    ctx.fill();
  });

  // Grand Exit Sanctuary Portal
  const [doorX, doorY, doorZ] = lv.door;
  if (isBlockVisible(doorX - 80, 160, viewLeft, viewRight)) {
    const dp = project3D(doorX, doorY, doorZ, camX, camZoom);
    drawGlow(ctx, dp.x, dp.y - 46 * camZoom, 72 * camZoom, state.key ? 'rgba(110,250,185,0.52)' : 'rgba(235,190,100,0.25)');
    ctx.fillStyle = state.key ? '#225e49' : '#2d2936';
    ctx.strokeStyle = state.key ? '#80ffca' : '#dabc7b';
    ctx.lineWidth = 3.5 * camZoom;
    ctx.beginPath();
    ctx.moveTo(dp.x - 32 * camZoom, dp.y);
    ctx.lineTo(dp.x - 32 * camZoom, dp.y - 65 * camZoom);
    ctx.quadraticCurveTo(dp.x, dp.y - 98 * camZoom, dp.x + 32 * camZoom, dp.y - 65 * camZoom);
    ctx.lineTo(dp.x + 32 * camZoom, dp.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 4. Golden Tethers & Patronus Beams
  drawGoldenTethers(ctx, state.players || [], state.tetherSurges || [], camX, camZoom, t);

  // 5. Depth-Sorted 3D Entities (Pillars, Braziers, Hazards, Socks, Boss, Elves, Projectiles!)
  const drawables = [];

  for (const pil of lv.pillars) {
    if (!isBlockVisible(pil.x - 40, 80, viewLeft, viewRight)) continue;
    drawables.push({
      depth: pil.y,
      draw: () => {
        const b = project3D(pil.x, pil.y, pil.z, camX, camZoom);
        const top = project3D(pil.x, pil.y, pil.z + pil.h, camX, camZoom);
        const rw = pil.r * camZoom;
        ctx.fillStyle = pal.stoneFront;
        ctx.fillRect(b.x - rw, top.y, rw * 2, b.y - top.y);
        ctx.fillStyle = pal.stoneTop;
        ctx.beginPath();
        ctx.ellipse(top.x, top.y, rw * 1.1, rw * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  for (const br of state.brazierState || []) {
    if (!isBlockVisible(br.x - 40, 80, viewLeft, viewRight)) continue;
    drawables.push({
      depth: br.y,
      draw: () => {
        const bp = project3D(br.x, br.y, br.z, camX, camZoom);
        ctx.fillStyle = '#4a3d33';
        ctx.beginPath();
        ctx.ellipse(bp.x, bp.y, 16 * camZoom, 9 * camZoom, 0, 0, Math.PI * 2);
        ctx.fill();
        if (br.lit) {
          drawGlow(ctx, bp.x, bp.y - 12 * camZoom, 46 * camZoom, 'rgba(110, 238, 255, 0.55)');
          ctx.fillStyle = '#8ef6ff';
          ctx.beginPath();
          ctx.moveTo(bp.x - 9 * camZoom, bp.y - 2 * camZoom);
          ctx.lineTo(bp.x, bp.y - (26 + Math.sin(t * 16) * 4) * camZoom);
          ctx.lineTo(bp.x + 9 * camZoom, bp.y - 2 * camZoom);
          ctx.closePath();
          ctx.fill();
        }
      }
    });
  }

  for (const hz of state.hazardState || []) {
    if (!isBlockVisible(hz.x - 140, 280, viewLeft, viewRight)) continue;
    drawables.push({
      depth: hz.y,
      draw: () => {
        if (hz.kind === 'roller') {
          drawShadow3D(ctx, hz.x, hz.y, hz.z, hz.z, hz.r, camX, camZoom);
          const hp = project3D(hz.x, hz.y, hz.z + hz.r * 0.8, camX, camZoom);
          ctx.fillStyle = '#d96b27';
          ctx.beginPath();
          ctx.arc(hp.x, hp.y, hz.r * camZoom, 0, Math.PI * 2);
          ctx.fill();
        } else if (hz.kind === 'spinner') {
          const cp = project3D(hz.x, hz.y, hz.z, camX, camZoom);
          ctx.strokeStyle = '#e5c170';
          ctx.lineWidth = 5 * camZoom;
          for (let b = 0; b < 4; b++) {
            const ang = hz.angle + (b * Math.PI) / 2;
            const ep = project3D(hz.x + Math.cos(ang) * hz.r, hz.y + Math.sin(ang) * hz.r, hz.z, camX, camZoom);
            ctx.beginPath();
            ctx.moveTo(cp.x, cp.y);
            ctx.lineTo(ep.x, ep.y);
            ctx.stroke();
          }
        }
      }
    });
  }

  // Collectible Bonus Socks
  lv.bonusSocks.forEach((bs, idx) => {
    if ((state.socksBanked || []).includes(idx) || (state.socksCarried || []).includes(idx)) return;
    if (!isBlockVisible(bs.x - 30, 60, viewLeft, viewRight)) return;
    drawables.push({
      depth: bs.y,
      draw: () => {
        const bob = Math.sin(t * 4 + idx) * 5;
        const sp = project3D(bs.x, bs.y, bs.z + bob, camX, camZoom);
        drawGlow(ctx, sp.x, sp.y, 26 * camZoom, 'rgba(255, 200, 150, 0.38)');
        drawSockIcon(ctx, sp.x, sp.y, 0.88 * camZoom, false, false, t);
      }
    });
  });

  // Master Relic Sock / Golden Snitch Sock!
  if (state.relicSock && state.relicSock.spawned && !state.relicSock.collected) {
    const rs = state.relicSock;
    drawables.push({
      depth: rs.y,
      draw: () => {
        drawShadow3D(ctx, rs.x, rs.y, rs.z, 0, 14, camX, camZoom);
        const sp = project3D(rs.x, rs.y, rs.z + Math.sin(t * 5) * 6, camX, camZoom);
        drawGlow(ctx, sp.x, sp.y, 44 * camZoom, 'rgba(255, 224, 98, 0.65)');
        drawSockIcon(ctx, sp.x, sp.y, 1.25 * camZoom, true, !!rs.flying, t);
      }
    });
  }

  // Boss Entity
  if (state.boss && state.boss.active && !state.boss.defeated) {
    drawables.push({
      depth: state.boss.y,
      draw: () => drawBoss3D(ctx, state.boss, camX, camZoom, t)
    });
  }

  // Players
  const isHardcore = state.difficulty === 'hardcore';
  for (const p of state.players || []) {
    drawables.push({
      depth: p.y + (p.stackHeight || 0) * 0.5,
      draw: () => drawElf3D(ctx, p, E.HOUSES, camX, camZoom, t, isHardcore)
    });
  }

  // Projectiles
  for (const pr of state.projectiles || []) {
    if (!isBlockVisible(pr.x - 25, 50, viewLeft, viewRight)) continue;
    drawables.push({
      depth: pr.y,
      draw: () => {
        const pp = project3D(pr.x, pr.y, pr.z, camX, camZoom);
        drawGlow(ctx, pp.x, pp.y, 22 * camZoom, pr.friendly ? 'rgba(130, 235, 255, 0.55)' : 'rgba(255, 90, 130, 0.55)');
        ctx.fillStyle = pr.color || '#ffffff';
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, (pr.r * 0.72) * camZoom, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  drawables.sort((a, b) => a.depth - b.depth);
  for (const item of drawables) item.draw();

  // 6. Floating World Popups ("PATRONUS SURGE!", "SHIELD BROKEN!", "+120 🧦")
  for (let i = combatPopups.length - 1; i >= 0; i--) {
    const pop = combatPopups[i];
    pop.life -= dt * 0.95;
    pop.wz += dt * 28;
    if (pop.life <= 0) {
      combatPopups.splice(i, 1);
      continue;
    }
    const pp = project3D(pop.wx, pop.wy, pop.wz, camX, camZoom);
    ctx.save();
    ctx.globalAlpha = clamp(pop.life, 0, 1);
    ctx.font = `700 ${Math.round(14 * camZoom)}px "Be Vietnam Pro", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pp.x, pp.y);
    ctx.restore();
  }

  // 7. Atmospheric Biome Weather Particles
  updateAndDrawWeather(ctx, lv.weather, dt, t, quality);
}

// Avatar Preview Renderer for Lobby Character Workshop!
function renderAvatarPreview(canvasEl, custom, houses, t = 0) {
  if (!canvasEl || !canvasEl.getContext) return;
  const pctx = canvasEl.getContext('2d');
  if (!pctx) return;
  const w = canvasEl.width, h = canvasEl.height;
  pctx.clearRect(0, 0, w, h);
  const hInfo = houses[(custom.house || 0) % houses.length];
  const bg = pctx.createRadialGradient(w * 0.5, h * 0.55, 6, w * 0.5, h * 0.55, w * 0.52);
  bg.addColorStop(0, hInfo.primary + '55');
  bg.addColorStop(1, 'rgba(12, 20, 22, 0)');
  pctx.fillStyle = bg;
  pctx.fillRect(0, 0, w, h);

  // Use drawElf3D centered inside preview canvas
  pctx.save();
  pctx.translate(w * 0.5 - 600, h * 0.80 - 382);
  drawElf3D(pctx, {
    name: custom.name || 'Dobby',
    house: custom.house || 0,
    hat: custom.hat || 'wizard',
    cape: custom.cape || 'scarf',
    x: 600, y: 0, z: 0, groundZ: 0,
    vx: Math.sin(t * 2) * 0.5, vy: 0, vz: 0,
    facing: 1, onGround: true, stretch: 1 + Math.sin(t * 3) * 0.03, dead: 0
  }, houses, 600, 1.32, t, false);
  pctx.restore();
}

const api = {
  project3D,
  isBlockVisible,
  renderScene,
  renderAvatarPreview,
  addPopup
};

if (typeof window !== 'undefined') {
  window.RemakeRenderer = api;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
}
})();
