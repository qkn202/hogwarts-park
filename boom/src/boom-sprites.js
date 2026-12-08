// HOGWARTS BOOM ONLINE — Option 5A AI-Artist Sprite Atlas + Glossy 2D Cartoon Fallback (2x HiDPI, v17.0)
import {
  CHARACTERS,
  CHAR_BY_ID,
  GRID_W,
  GRID_H,
  TILE,
  TILE_PX,
  TOP_PAD,
  CANVAS_W,
  CANVAS_H
} from '../shared/catalog.mjs';
import {
  makeSpriteCanvas,
  roundRectPath,
  fillGlossyRect,
  drawGlossPill,
  shadeColor,
  mixColor
} from './pixel-lib.js';
import {
  assetLoader,
  ensureAssetsLoaded,
  ensureCharPreview
} from './asset-loader.js';

// =========================================================================
// 1. 2.5D GLOSSY EXTRUDED MAP TILES (40x58 Solid = 18px roof overhang, 40x48 Soft = 8px overhang)
// =========================================================================

function bakeSolidTile(theme) {
  const { canvas, ctx } = makeSpriteCanvas(40, 58);

  if (theme === 'village') {
    // Classic Boom Online Village 10-inspired Hogwarts Quidditch Cottage Pavilion!
    // Rounded sunlit stone base (y: 38..56)
    fillGlossyRect(ctx, 3, 38, 34, 18, 5, '#e8dfd1', '#b5a795', '#6e5f4f', 2);
    // Warm arched doorway + gold trim
    fillGlossyRect(ctx, 14, 44, 12, 12, 5, '#7c4a24', '#4d2b12', '#523015', 1.6);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(23, 50, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Crimson & gold striped pavilion walls (y: 23..40)
    ctx.save();
    roundRectPath(ctx, 3, 23, 34, 18, 4);
    ctx.clip();
    const stripeW = 34 / 6;
    for (let i = 0; i < 6; i++) {
      const g = ctx.createLinearGradient(0, 23, 0, 41);
      if (i % 2 === 0) {
        g.addColorStop(0, '#f87171');
        g.addColorStop(0.6, '#dc2626');
        g.addColorStop(1, '#991b1b');
      } else {
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.6, '#facc15');
        g.addColorStop(1, '#ca8a04');
      }
      ctx.fillStyle = g;
      ctx.fillRect(3 + i * stripeW, 23, stripeW + 0.5, 18);
    }
    ctx.restore();
    roundRectPath(ctx, 3, 23, 34, 18, 4);
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Scalloped awning trim
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#ef4444';
      ctx.beginPath();
      ctx.arc(6.5 + i * 6.8, 25, 3.8, 0, Math.PI);
      ctx.fill();
    }

    // Steep pointed glossy conical roof (y: 6..25)
    const roofG = ctx.createLinearGradient(6, 6, 34, 25);
    roofG.addColorStop(0, '#fb7185');
    roofG.addColorStop(0.45, '#ef4444');
    roofG.addColorStop(1, '#b91c1c');
    ctx.beginPath();
    ctx.moveTo(20, 6);
    ctx.quadraticCurveTo(32, 16, 38, 24);
    ctx.quadraticCurveTo(20, 28, 2, 24);
    ctx.quadraticCurveTo(8, 16, 20, 6);
    ctx.closePath();
    ctx.fillStyle = roofG;
    ctx.fill();
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Gold center roof stripe
    ctx.beginPath();
    ctx.moveTo(20, 7);
    ctx.lineTo(25, 25);
    ctx.quadraticCurveTo(20, 26.5, 15, 25);
    ctx.closePath();
    ctx.fillStyle = '#fde047';
    ctx.fill();

    // Waving little golden Quidditch pennant flag at top!
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, 7);
    ctx.lineTo(20, 2);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(20, 2);
    ctx.lineTo(28, 4.5);
    ctx.lineTo(20, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawGlossPill(ctx, 13, 15, 4.2, 1.8, -0.85, 0.55);
    return canvas;
  }

  if (theme === 'diagon') {
    // Cozy Glossy Diagon Alley Wizard Shopfront!
    fillGlossyRect(ctx, 3, 18, 34, 38, 6, '#d96b52', '#9e3e2b', '#5e2318', 2);
    // Darker brick lower facade
    fillGlossyRect(ctx, 4, 42, 32, 13, 4, '#8f3827', '#6e281b', null, 0);
    // Cozy pitched slate roof with overhang
    const rGrad = ctx.createLinearGradient(0, 4, 0, 22);
    rGrad.addColorStop(0, '#6366f1');
    rGrad.addColorStop(0.5, '#4338ca');
    rGrad.addColorStop(1, '#312e81');
    ctx.beginPath();
    ctx.moveTo(20, 4);
    ctx.lineTo(38, 17);
    ctx.lineTo(35, 22);
    ctx.lineTo(5, 22);
    ctx.lineTo(2, 17);
    ctx.closePath();
    ctx.fillStyle = rGrad;
    ctx.fill();
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Golden eaves trim
    fillGlossyRect(ctx, 4, 20, 32, 4, 2, '#fef08a', '#eab308', '#854d0e', 1.2);
    // Warm glowing arched shop window
    const wGrad = ctx.createRadialGradient(20, 33, 2, 20, 34, 12);
    wGrad.addColorStop(0, '#ffffff');
    wGrad.addColorStop(0.5, '#fef08a');
    wGrad.addColorStop(1, '#f59e0b');
    roundRectPath(ctx, 10, 26, 20, 15, 7);
    ctx.fillStyle = wGrad;
    ctx.fill();
    ctx.strokeStyle = '#5e2318';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Window crossbars
    ctx.strokeStyle = '#5e2318';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(20, 26); ctx.lineTo(20, 41);
    ctx.moveTo(10, 34); ctx.lineTo(30, 34);
    ctx.stroke();
    drawGlossPill(ctx, 14, 12, 4.5, 1.8, -0.5, 0.55);
    return canvas;
  }

  if (theme === 'dungeon') {
    // Glossy Slytherin Emerald Rune Pillar (bright jade-blue bevels, readable silhouette!)
    fillGlossyRect(ctx, 3, 12, 34, 44, 7, '#759eb8', '#46677d', '#243c4d', 2);
    // Front pedestal base
    fillGlossyRect(ctx, 4, 41, 32, 14, 5, '#416178', '#2c4659', '#1e3242', 1.5);
    // Top beveled stone cap
    fillGlossyRect(ctx, 2, 7, 36, 13, 6, '#9ec3d9', '#648aa3', '#243c4d', 2);
    // Emerald glowing gem diamond!
    const gemG = ctx.createRadialGradient(18, 28, 1, 20, 30, 10);
    gemG.addColorStop(0, '#ecfdf5');
    gemG.addColorStop(0.45, '#34d399');
    gemG.addColorStop(1, '#047857');
    ctx.beginPath();
    ctx.moveTo(20, 21);
    ctx.lineTo(29, 30);
    ctx.lineTo(20, 39);
    ctx.lineTo(11, 30);
    ctx.closePath();
    ctx.fillStyle = gemG;
    ctx.fill();
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    drawGlossPill(ctx, 17, 26, 2.5, 1.3, -0.6, 0.85);
    drawGlossPill(ctx, 11, 11, 5.5, 1.7, 0, 0.55);
    return canvas;
  }

  if (theme === 'hogsmeade') {
    // Cozy Snow-Capped Hogsmeade Cottage!
    fillGlossyRect(ctx, 3, 22, 34, 34, 6, '#a88462', '#6e4f35', '#3e2919', 2);
    fillGlossyRect(ctx, 13, 38, 14, 17, 5, '#7c4a24', '#4d2b12', '#3b1e0a', 1.5);
    // Warm lit cabin window
    fillGlossyRect(ctx, 7, 29, 9, 9, 3, '#fef9c3', '#f59e0b', '#78350f', 1.4);
    fillGlossyRect(ctx, 24, 29, 9, 9, 3, '#fef9c3', '#f59e0b', '#78350f', 1.4);
    // Thick snowy roof
    const rGrad = ctx.createLinearGradient(0, 6, 0, 25);
    rGrad.addColorStop(0, '#ffffff');
    rGrad.addColorStop(0.65, '#dbeafe');
    rGrad.addColorStop(1, '#93c5fd');
    ctx.beginPath();
    ctx.moveTo(20, 6);
    ctx.quadraticCurveTo(34, 15, 38, 24);
    ctx.quadraticCurveTo(20, 27, 2, 24);
    ctx.quadraticCurveTo(6, 15, 20, 6);
    ctx.closePath();
    ctx.fillStyle = rGrad;
    ctx.fill();
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawGlossPill(ctx, 14, 15, 5, 2, -0.5, 0.85);
    return canvas;
  }

  if (theme === 'forest') {
    // Ancient Forbidden Forest Glowing Willow Tree!
    fillGlossyRect(ctx, 12, 31, 16, 25, 5, '#6b4226', '#3e2313', '#24130a', 2);
    const blobs = [[11, 24, 10], [29, 24, 10], [20, 17, 13]];
    ctx.fillStyle = '#0f3828';
    for (const [bx, by, br] of blobs) {
      ctx.beginPath(); ctx.arc(bx, by, br + 2, 0, Math.PI * 2); ctx.fill();
    }
    for (const [bx, by, br] of blobs) {
      const g = ctx.createRadialGradient(bx - 3, by - 3, 2, bx, by, br);
      g.addColorStop(0, '#34d399'); g.addColorStop(1, '#115e49');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    }
    // Hanging glowing vine droplets
    ctx.fillStyle = '#67e8f9';
    for (const vx of [10, 29]) {
      ctx.beginPath(); ctx.arc(vx, 37, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    return canvas;
  }

  if (theme === 'stadium') {
    // Quidditch 4-House Grandstand Tower!
    fillGlossyRect(ctx, 3, 22, 34, 34, 5, '#b47840', '#784820', '#45240d', 2);
    fillGlossyRect(ctx, 5, 38, 12, 14, 2, '#dc2626', '#991b1b', '#fde047', 1.2);
    fillGlossyRect(ctx, 23, 38, 12, 14, 2, '#2563eb', '#1e40af', '#fde047', 1.2);
    ctx.beginPath();
    ctx.moveTo(20, 7);
    ctx.lineTo(38, 23);
    ctx.lineTo(2, 23);
    ctx.closePath();
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(20, 7); ctx.lineTo(26, 23); ctx.lineTo(14, 23); ctx.closePath(); ctx.fill();
    return canvas;
  }

  if (theme === 'maze') {
    // Triwizard Ancient Stone-Framed Hedge Wall!
    fillGlossyRect(ctx, 2, 12, 36, 44, 6, '#94a3b8', '#475569', '#1e293b', 2);
    fillGlossyRect(ctx, 6, 17, 28, 34, 5, '#228b5b', '#14533c', '#a16207', 1.8);
    drawGlossPill(ctx, 14, 22, 5, 2.2, -0.3, 0.35);
    return canvas;
  }

  // Great Hall Sunlit Marble & Gold Column!
  fillGlossyRect(ctx, 4, 12, 32, 44, 7, '#b5a6c9', '#7d6e94', '#483d59', 2);
  fillGlossyRect(ctx, 2, 7, 36, 12, 5, '#d6cbe3', '#9d8eb3', '#483d59', 2);
  fillGlossyRect(ctx, 3, 42, 34, 14, 5, '#7c6d91', '#5a4d6e', '#3d334d', 1.6);
  // Gold Hogwarts crest shield
  fillGlossyRect(ctx, 12, 22, 16, 17, 6, '#fef08a', '#d97706', '#78350f', 1.8);
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(20, 25);
  ctx.lineTo(24, 30.5);
  ctx.lineTo(20, 36);
  ctx.lineTo(16, 30.5);
  ctx.closePath();
  ctx.fill();
  drawGlossPill(ctx, 12, 10.5, 6, 1.8, 0, 0.65);
  return canvas;
}

function bakeSoftTile(theme, alt) {
  const { canvas, ctx } = makeSpriteCanvas(40, 48);

  if (theme === 'village') {
    if (alt) {
      // Adorable Glossy Hogwarts Halloween Pumpkin!
      const pGrad = ctx.createRadialGradient(15, 22, 3, 20, 28, 18);
      pGrad.addColorStop(0, '#fde047');
      pGrad.addColorStop(0.45, '#fb923c');
      pGrad.addColorStop(1, '#c2410c');
      ctx.beginPath();
      ctx.ellipse(20, 29, 16.5, 14.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = pGrad;
      ctx.fill();
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // Soft pumpkin ribs
      ctx.strokeStyle = 'rgba(154, 52, 18, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(20, 29, 8.5, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Curly green stem
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(17, 16);
      ctx.quadraticCurveTo(18, 8, 24, 9);
      ctx.quadraticCurveTo(22, 13, 22, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cute glowing jack-o-lantern smile!
      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 1.1;
      for (const ex of [14, 26]) {
        ctx.beginPath();
        ctx.arc(ex, 26, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(20, 31, 5.5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      drawGlossPill(ctx, 12, 21, 4.2, 2.0, -0.65, 0.78);
      return canvas;
    }
    // Iconic Village 10 Glossy Red-Orange Brick Block!
    fillGlossyRect(ctx, 2, 10, 36, 36, 7, '#fb923c', '#ea580c', '#7c2d12', 2.2);
    // Front extruded face (bottom 12px)
    fillGlossyRect(ctx, 3, 33, 34, 12, 5, '#d9480f', '#9a3412', '#7c2d12', 1.4);
    // Top face bevel & brick mortar seams
    fillGlossyRect(ctx, 4, 12, 32, 21, 5, '#fdba74', '#f97316', null, 0);
    ctx.strokeStyle = 'rgba(124, 45, 18, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(4, 22); ctx.lineTo(36, 22);
    ctx.moveTo(20, 12); ctx.lineTo(20, 22);
    ctx.moveTo(12, 22); ctx.lineTo(12, 33);
    ctx.moveTo(28, 22); ctx.lineTo(28, 33);
    ctx.stroke();
    drawGlossPill(ctx, 12, 16, 6.5, 2.0, 0, 0.65);
    return canvas;
  }

  if (theme === 'diagon' && alt) {
    // Glossy Weasley Wizard Wheezes Purple-Gold Gift Box!
    fillGlossyRect(ctx, 3, 12, 34, 34, 7, '#c084fc', '#7e22ce', '#4c1d95', 2.2);
    fillGlossyRect(ctx, 4, 34, 32, 11, 5, '#7e22ce', '#581c87', '#4c1d95', 1.2);
    // Satin golden ribbon cross
    fillGlossyRect(ctx, 16, 12, 8, 34, 2, '#fef08a', '#eab308', '#854d0e', 1.4);
    fillGlossyRect(ctx, 3, 20, 34, 7, 2, '#fef08a', '#eab308', '#854d0e', 1.4);
    // Cute puffy gold bow on top
    for (const bx of [14, 26]) {
      ctx.beginPath();
      ctx.ellipse(bx, 11, 5.5, 3.6, bx < 20 ? -0.35 : 0.35, 0, Math.PI * 2);
      ctx.fillStyle = '#fde047';
      ctx.fill();
      ctx.strokeStyle = '#854d0e';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    drawGlossPill(ctx, 11, 16, 4.2, 1.7, 0, 0.65);
    return canvas;
  }

  if (theme === 'dungeon' && !alt) {
    // Glossy Bubbling Hogwarts Potion Cauldron!
    const potG = ctx.createRadialGradient(14, 26, 3, 20, 31, 18);
    potG.addColorStop(0, '#94a3b8');
    potG.addColorStop(0.55, '#475569');
    potG.addColorStop(1, '#1e293b');
    ctx.beginPath();
    ctx.ellipse(20, 31, 15.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = potG;
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Cauldron rim
    ctx.beginPath();
    ctx.ellipse(20, 20, 14.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Luminous bubbling emerald potion!
    const brewG = ctx.createRadialGradient(17, 19, 1, 20, 20, 12);
    brewG.addColorStop(0, '#dcfce7');
    brewG.addColorStop(0.5, '#4ade80');
    brewG.addColorStop(1, '#15803d');
    ctx.beginPath();
    ctx.ellipse(20, 20, 11.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = brewG;
    ctx.fill();
    // Floating shiny potion bubbles
    for (const [bx, by, br] of [[15, 13, 3.6], [24, 15, 2.8], [20, 10, 2.2]]) {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = '#86efac';
      ctx.fill();
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      drawGlossPill(ctx, bx - br * 0.3, by - br * 0.3, br * 0.35, br * 0.22, -0.5, 0.9);
    }
    drawGlossPill(ctx, 11, 28, 3.2, 5.2, 0.2, 0.35);
    return canvas;
  }

  if (theme === 'hogsmeade' && alt) {
    // Cute Hogsmeade Snowman with Gryffindor Scarf!
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(20, 34, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(20, 19, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    fillGlossyRect(ctx, 11, 25, 18, 4.5, 2, '#dc2626', '#991b1b', '#7f1d1d', 1.2);
    ctx.fillStyle = '#facc15'; ctx.fillRect(15, 25.5, 3, 3.5); ctx.fillRect(22, 25.5, 3, 3.5);
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.moveTo(20, 19); ctx.lineTo(13, 21); ctx.lineTo(20, 22); ctx.closePath(); ctx.fill();
    return canvas;
  }

  if (theme === 'forest' && alt) {
    // Glowing Forest Magic Mushroom!
    fillGlossyRect(ctx, 14, 28, 12, 17, 4, '#f1f5f9', '#cbd5e1', '#475569', 1.8);
    const capG = ctx.createRadialGradient(16, 18, 2, 20, 22, 16);
    capG.addColorStop(0, '#e879f9'); capG.addColorStop(0.55, '#9333ea'); capG.addColorStop(1, '#581c87');
    ctx.beginPath(); ctx.ellipse(20, 23, 16, 11, 0, Math.PI, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = capG; ctx.fill(); ctx.strokeStyle = '#3b0764'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#67e8f9';
    for (const [sx, sy] of [[13, 19], [20, 16], [27, 20]]) {
      ctx.beginPath(); ctx.arc(sx, sy, 2.3, 0, Math.PI * 2); ctx.fill();
    }
    return canvas;
  }

  if (theme === 'forest' && !alt) {
    // Mossy Rune Boulder!
    fillGlossyRect(ctx, 3, 12, 34, 34, 11, '#94a3b8', '#475569', '#1e293b', 2.2);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath(); ctx.ellipse(16, 15, 11, 5, -0.2, 0, Math.PI * 2); ctx.fill();
    drawGlossPill(ctx, 13, 20, 5, 2, -0.4, 0.45);
    return canvas;
  }

  if (theme === 'maze') {
    // Triwizard Laurel Stone Pedestal!
    fillGlossyRect(ctx, 5, 20, 30, 26, 4, '#d6c7a1', '#9a8b68', '#443c2a', 2);
    fillGlossyRect(ctx, 10, 10, 20, 11, 5, '#e7dcc0', '#a89974', '#443c2a', 1.8);
    ctx.strokeStyle = '#eab308'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(20, 34, 6, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    return canvas;
  }

  // Glossy Hogwarts Brass-Bound Wooden / Crimson / Emerald Chest!
  const topCol = theme === 'dungeon' ? '#34d399' : (theme === 'greathall' && alt ? '#f87171' : '#e09f5a');
  const midCol = theme === 'dungeon' ? '#16a34a' : (theme === 'greathall' && alt ? '#dc2626' : '#ba7532');
  const frontCol = theme === 'dungeon' ? '#15803d' : (theme === 'greathall' && alt ? '#991b1b' : '#8a501b');
  const strokeCol = theme === 'dungeon' ? '#14532d' : (theme === 'greathall' && alt ? '#7f1d1d' : '#573110');

  fillGlossyRect(ctx, 2, 10, 36, 36, 7, topCol, midCol, strokeCol, 2.2);
  fillGlossyRect(ctx, 3, 33, 34, 12, 5, frontCol, shadeColor(frontCol, 0.78), strokeCol, 1.4);
  // Decorative plank groove & brass straps
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(5, 21); ctx.lineTo(35, 21);
  ctx.stroke();
  fillGlossyRect(ctx, 8, 10, 4.5, 36, 1.5, '#fef08a', '#d97706', '#78350f', 1.1);
  fillGlossyRect(ctx, 27.5, 10, 4.5, 36, 1.5, '#fef08a', '#d97706', '#78350f', 1.1);
  // Gold front latch
  fillGlossyRect(ctx, 17, 30, 6, 7, 2, '#fef9c3', '#f59e0b', '#78350f', 1.3);
  drawGlossPill(ctx, 18, 15, 5.5, 1.8, 0, 0.6);
  return canvas;
}

function bakeBushTile() {
  // Plump Multi-Lobe Glossy Village 10 Stealth Bush (40x54 — 14px fluffy top!)
  const { canvas, ctx } = makeSpriteCanvas(40, 54);
  const blobs = [
    [12, 34, 11],
    [28, 34, 11],
    [20, 38, 13],
    [13, 24, 11],
    [27, 24, 11],
    [20, 20, 12]
  ];
  // Outer colored outline silhouette pass
  ctx.fillStyle = '#14532d';
  for (const [bx, by, br] of blobs) {
    ctx.beginPath();
    ctx.arc(bx, by, br + 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Base shadow green
  ctx.fillStyle = '#15803d';
  for (const [bx, by, br] of blobs) {
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bright sunlit leaf clusters
  const lightBlobs = [
    [12, 31, 9, '#22c55e'],
    [27, 31, 9, '#22c55e'],
    [20, 34, 10, '#22c55e'],
    [13, 22, 9.5, '#4ade80'],
    [26, 22, 9.5, '#4ade80'],
    [20, 18, 10, '#86efac']
  ];
  for (const [bx, by, br, col] of lightBlobs) {
    const g = ctx.createRadialGradient(bx - 2, by - 3, 1, bx, by, br);
    g.addColorStop(0, mixColor(col, '#ffffff', 0.25));
    g.addColorStop(1, col);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tiny cute golden/white flowers
  for (const [fx, fy, fc] of [[11, 25, '#fef08a'], [28, 27, '#ffffff'], [21, 16, '#fef08a'], [18, 34, '#fbcfe8']]) {
    ctx.fillStyle = fc;
    ctx.beginPath();
    ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  drawGlossPill(ctx, 16, 14, 4.5, 2.0, -0.4, 0.55);
  return canvas;
}

function bakeSuddenBlock() {
  const { canvas, ctx } = makeSpriteCanvas(40, 48);
  fillGlossyRect(ctx, 2, 10, 36, 36, 6, '#94a3b8', '#475569', '#1e293b', 2.4);
  fillGlossyRect(ctx, 3, 34, 34, 11, 4, '#334155', '#1e293b', '#0f172a', 1.4);
  fillGlossyRect(ctx, 6, 14, 28, 17, 4, '#cbd5e1', '#64748b', '#334155', 1.5);
  // Hazard red-gold gem center
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(20, 22.5, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawGlossPill(ctx, 18.5, 21, 2.0, 1.1, -0.5, 0.85);
  return canvas;
}

function bakeReinforcedWall(cracked = false) {
  const { canvas, ctx } = makeSpriteCanvas(40, 48);
  fillGlossyRect(ctx, 2, 10, 36, 36, 6, '#94a3b8', '#475569', '#1e293b', 2.2);
  fillGlossyRect(ctx, 3, 33, 34, 12, 4, '#475569', '#334155', '#1e293b', 1.4);
  // 4 bolted iron corner plates
  for (const [cx, cy] of [[2, 10], [29, 10], [2, 37], [29, 37]]) {
    fillGlossyRect(ctx, cx, cy, 9, 9, 2.5, '#64748b', '#334155', '#0f172a', 1.3);
  }
  // Golden armor crest shield
  fillGlossyRect(ctx, 14, 18, 12, 14, 4, '#fef08a', '#d97706', '#78350f', 1.6);
  if (cracked) {
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(19, 10); ctx.lineTo(22, 18);
    ctx.moveTo(4, 26); ctx.lineTo(14, 27);
    ctx.moveTo(26, 26); ctx.lineTo(36, 23);
    ctx.moveTo(18, 32); ctx.lineTo(15, 45);
    ctx.stroke();
  }
  return canvas;
}

function bakeExplosiveBarrel() {
  const { canvas, ctx } = makeSpriteCanvas(40, 48);
  // Fiery crimson Weasley barrel with gold hoops & lit fuse
  fillGlossyRect(ctx, 5, 13, 30, 33, 9, '#ef4444', '#991b1b', '#450a0a', 2.2);
  fillGlossyRect(ctx, 5, 19, 30, 5, 2, '#fef08a', '#d97706', '#78350f', 1.2);
  fillGlossyRect(ctx, 5, 34, 30, 5, 2, '#fef08a', '#d97706', '#78350f', 1.2);
  // Flame emblem
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(20, 29, 4.5, 0, Math.PI * 2);
  ctx.fill();
  // Fuse stem
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(20, 14);
  ctx.quadraticCurveTo(22, 7, 27, 6);
  ctx.stroke();
  drawGlossPill(ctx, 12, 17, 3.2, 1.5, -0.4, 0.55);
  return canvas;
}

function bakeIceWall() {
  const { canvas, ctx } = makeSpriteCanvas(40, 48);
  fillGlossyRect(ctx, 2, 10, 36, 36, 7, '#e0f2fe', '#38bdf8', '#0369a1', 2.2);
  fillGlossyRect(ctx, 4, 12, 32, 11, 5, '#ffffff', '#bae6fd', null, 0);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(10, 25); ctx.lineTo(18, 37);
  ctx.moveTo(23, 24); ctx.lineTo(31, 35);
  ctx.stroke();
  drawGlossPill(ctx, 13, 16, 6, 2.0, -0.2, 0.85);
  return canvas;
}

function bakeIceFloorTile() {
  // Translucent glossy skating rink crystal tile (40x40) with diagonal skate scratches!
  const { canvas, ctx } = makeSpriteCanvas(40, 40);
  const g = ctx.createLinearGradient(0, 0, 40, 40);
  g.addColorStop(0, '#c8f1ff');
  g.addColorStop(0.5, '#99e2ff');
  g.addColorStop(1, '#70d0f8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 40, 40);

  // Subtle crystalline specular sheen bands
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.moveTo(0, 14); ctx.lineTo(14, 0); ctx.lineTo(24, 0); ctx.lineTo(0, 24);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(20, 40); ctx.lineTo(40, 20); ctx.lineTo(40, 29); ctx.lineTo(29, 40);
  ctx.closePath();
  ctx.fill();

  // Crisp skate-blade scratch glints & subtle crystalline bevel
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(7, 29); ctx.quadraticCurveTo(15, 25, 22, 16);
  ctx.moveTo(16, 33); ctx.quadraticCurveTo(24, 30, 33, 22);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(14, 165, 233, 0.34)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 39, 39);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.moveTo(1, 1.5); ctx.lineTo(39, 1.5);
  ctx.stroke();
  return canvas;
}

function bakeMagicWall() {
  const { canvas, ctx } = makeSpriteCanvas(40, 48);
  // Gold posts + glowing translucent cyan crystal lattice
  fillGlossyRect(ctx, 5, 14, 30, 30, 5, '#67e8f9', '#0284c7', '#1e3a8a', 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(15, 14); ctx.lineTo(15, 44);
  ctx.moveTo(25, 14); ctx.lineTo(25, 44);
  ctx.moveTo(5, 24); ctx.lineTo(35, 24);
  ctx.moveTo(5, 34); ctx.lineTo(35, 34);
  ctx.stroke();
  fillGlossyRect(ctx, 2, 11, 8, 35, 3, '#fef08a', '#d97706', '#78350f', 1.6);
  fillGlossyRect(ctx, 30, 11, 8, 35, 3, '#fef08a', '#d97706', '#78350f', 1.6);
  return canvas;
}

function bakeBumperWall() {
  const { canvas, ctx } = makeSpriteCanvas(40, 48);
  // Brass spring base + crimson-gold star Bludger bumper cap
  fillGlossyRect(ctx, 8, 35, 24, 11, 5, '#d97706', '#78350f', '#451a03', 1.8);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(13, 35); ctx.lineTo(27, 31); ctx.lineTo(13, 27); ctx.lineTo(27, 23);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(20, 19, 16, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ef4444';
  ctx.fill();
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(20, 18, 5.5, 0, Math.PI * 2);
  ctx.fill();
  drawGlossPill(ctx, 14, 14, 4, 1.8, -0.4, 0.7);
  return canvas;
}

function bakeConveyorFrame(dir, frameIdx) {
  // 8-frame silky-smooth scrolling Diagon Alley brass Hogwarts conveyor belt!
  const { canvas, ctx } = makeSpriteCanvas(40, 40);
  const horiz = dir === 'r' || dir === 'l';
  const offset = frameIdx * 5;

  // Rounded dark bronze-slate belt trough
  fillGlossyRect(ctx, 1, 1, 38, 38, 7, '#3f4756', '#1e2430', '#3d2810', 1.8);

  // Smooth rounded polished brass side rails with rivets
  if (horiz) {
    fillGlossyRect(ctx, 1, 1, 38, 6.5, 3, '#fef08a', '#b45309', '#5c2d0c', 1.2);
    fillGlossyRect(ctx, 1, 32.5, 38, 6.5, 3, '#fef08a', '#b45309', '#5c2d0c', 1.2);
    ctx.fillStyle = '#fffbeb';
    for (const rx of [6, 20, 34]) {
      ctx.beginPath(); ctx.arc(rx, 4.2, 1.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(rx, 35.8, 1.15, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    fillGlossyRect(ctx, 1, 1, 6.5, 38, 3, '#fef08a', '#b45309', '#5c2d0c', 1.2);
    fillGlossyRect(ctx, 32.5, 1, 6.5, 38, 3, '#fef08a', '#b45309', '#5c2d0c', 1.2);
    ctx.fillStyle = '#fffbeb';
    for (const ry of [6, 20, 34]) {
      ctx.beginPath(); ctx.arc(4.2, ry, 1.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(35.8, ry, 1.15, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Clipped scrolling tread slats + glowing brass-gold chevron arrows
  ctx.save();
  if (horiz) {
    roundRectPath(ctx, 2, 7.5, 36, 25, 3);
  } else {
    roundRectPath(ctx, 7.5, 2, 25, 36, 3);
  }
  ctx.clip();

  // Subtle moving belt rib slats
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  for (let k = -1; k <= 4; k++) {
    const pos = (dir === 'r' || dir === 'd') ? (k * 10 + offset) : (k * 10 - offset + 10);
    ctx.beginPath();
    if (horiz) {
      ctx.moveTo(pos, 8); ctx.lineTo(pos, 32);
    } else {
      ctx.moveTo(8, pos); ctx.lineTo(32, pos);
    }
    ctx.stroke();
  }

  // Luminous golden / amber directional chevrons
  const drawChevrons = (stroke, lw) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    for (let k = -1; k <= 2; k++) {
      const pos = (dir === 'r' || dir === 'd') ? (k * 20 + offset) : (k * 20 - offset + 20);
      ctx.beginPath();
      if (dir === 'r') {
        ctx.moveTo(pos - 6, 12); ctx.lineTo(pos + 3, 20); ctx.lineTo(pos - 6, 28);
      } else if (dir === 'l') {
        ctx.moveTo(pos + 6, 12); ctx.lineTo(pos - 3, 20); ctx.lineTo(pos + 6, 28);
      } else if (dir === 'd') {
        ctx.moveTo(12, pos - 6); ctx.lineTo(20, pos + 3); ctx.lineTo(28, pos - 6);
      } else {
        ctx.moveTo(12, pos + 6); ctx.lineTo(20, pos - 3); ctx.lineTo(28, pos + 6);
      }
      ctx.stroke();
    }
  };
  drawChevrons('rgba(245, 158, 11, 0.45)', 5.2);
  drawChevrons(horiz ? '#fde047' : '#fbbf24', 2.6);
  ctx.restore();
  return canvas;
}

function bakeFlooFrame(variant, frameIdx) {
  const { canvas, ctx } = makeSpriteCanvas(40, 40);
  const cOuter = variant === 'A' ? '#10b981' : '#a855f7';
  const cMid = variant === 'A' ? '#6ee7b7' : '#d8b4fe';
  const cStroke = variant === 'A' ? '#064e3b' : '#4c1d95';
  const rot = (frameIdx / 4) * Math.PI * 2;

  // Carved circular hearthstone base
  fillGlossyRect(ctx, 2, 2, 36, 36, 10, '#64748b', '#334155', '#1e293b', 2);
  // Glowing vortex center
  const g = ctx.createRadialGradient(20, 20, 2, 20, 20, 14);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.45, cMid);
  g.addColorStop(1, cOuter);
  ctx.beginPath();
  ctx.arc(20, 20, 13.5, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = cStroke;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Swirling magic arcs
  ctx.save();
  ctx.translate(20, 20);
  ctx.rotate(rot);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 3; i++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, 1.25);
    ctx.stroke();
  }
  ctx.restore();
  return canvas;
}

// =========================================================================
// 2. 20 ADORABLE GLOSSY CHIBI HOGWARTS WIZARDS (52x64 — True 4 Directions + Panic & Victory!)
// =========================================================================

function bakeWizardSprite(def, dir, frameIdx, mood = 'normal') {
  const { canvas, ctx } = makeSpriteCanvas(52, 64);
  const cx = 26;
  const isSide = dir === 'left' || dir === 'right';
  const isSmallElf = Boolean(def.smallElf);
  const isTallHat = Boolean(def.tallHat || def.id === 'luna');

  // Bouncy 4-frame Boom Online walk rhythm!
  const stepCycle = [0, 1, 0, -1][frameIdx % 4];
  const bob = mood === 'trapped' ? 0 : (Math.abs(stepCycle) * -2.0);
  const footL = stepCycle * 3.5;
  const footR = -stepCycle * 3.5;

  const hairOutline = shadeColor(def.hair, 0.55);
  const robeOutline = '#1e1b2e';
  const skinOutline = '#9a6340';
  const primaryOutline = shadeColor(def.primary, 0.55);

  ctx.save();
  if (dir === 'left') {
    // Flip right-facing side profile cleanly so left & right match 100%!
    ctx.translate(52, 0);
    ctx.scale(-1, 1);
  }
  const drawDir = dir === 'left' ? 'right' : dir;

  // 1. Little bobbing wizard shoes (or bare house-elf feet for Dobby)!
  const drawShoe = (sx, sy) => {
    if (isSmallElf) {
      fillGlossyRect(ctx, sx - 4.8, sy - 2.2, 9.6, 5.2, 2.6, mixColor(def.skin, '#ffffff', 0.14), shadeColor(def.skin, 0.88), skinOutline, 1.5);
      return;
    }
    fillGlossyRect(ctx, sx - 5.5, sy - 3, 11, 6.5, 3.5, '#475569', '#1e293b', '#0f172a', 1.8);
    drawGlossPill(ctx, sx - 1.5, sy - 1.2, 2.2, 1.0, 0, 0.45);
  };
  if (mood === 'trapped') {
    // Little dangling kicking feet inside bubble!
    drawShoe(cx - 7, 55 + (frameIdx % 2 === 0 ? -1.5 : 1.5));
    drawShoe(cx + 7, 55 + (frameIdx % 2 === 0 ? 1.5 : -1.5));
  } else if (isSide) {
    drawShoe(cx + footR * 1.1, 56.5);
    drawShoe(cx + footL * 1.1, 57.5);
  } else {
    drawShoe(cx - 7, 57 + footL * 0.65);
    drawShoe(cx + 7, 57 + footR * 0.65);
  }

  // 2. Cute compact chibi robe body (or tattered pillowcase tunic for Dobby!)
  const bodyY = (isSmallElf ? 42 : 39) + bob;
  const robeG = ctx.createLinearGradient(cx - 12, bodyY, cx + 12, bodyY + 17);
  if (isSmallElf) {
    robeG.addColorStop(0, '#e3c7a2');
    robeG.addColorStop(1, '#b69066');
  } else if (def.id === 'hagrid') {
    robeG.addColorStop(0, '#9c6644');
    robeG.addColorStop(1, '#5c3821');
  } else {
    robeG.addColorStop(0, '#453e59');
    robeG.addColorStop(1, '#262136');
  }
  const bodyHalf = isSmallElf ? 8.5 : 10;
  const bodyFlare = isSmallElf ? 10.5 : 12;
  const bodyH = isSmallElf ? 13 : 16;
  ctx.beginPath();
  ctx.moveTo(cx - bodyHalf, bodyY);
  ctx.lineTo(cx + bodyHalf, bodyY);
  ctx.quadraticCurveTo(cx + bodyFlare + 1.5, bodyY + bodyH * 0.68, cx + bodyFlare, bodyY + bodyH);
  ctx.quadraticCurveTo(cx, bodyY + bodyH + 2, cx - bodyFlare, bodyY + bodyH);
  ctx.quadraticCurveTo(cx - bodyFlare - 1.5, bodyY + bodyH * 0.68, cx - bodyHalf, bodyY);
  ctx.closePath();
  ctx.fillStyle = robeG;
  ctx.fill();
  ctx.strokeStyle = isSmallElf ? '#6b472b' : def.id === 'hagrid' ? '#3d2211' : robeOutline;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (isSmallElf) {
    // Cute rope belt tied around Dobby's pillowcase tunic
    fillGlossyRect(ctx, cx - 9.5, bodyY + 5.5, 19, 3.2, 1.4, '#b07b49', '#7c4d24', '#4a2c12', 1.2);
  } else {
    // Bright House Sweater V-front + fluttering House Scarf!
    if (drawDir !== 'up') {
      fillGlossyRect(ctx, cx - 5 + (isSide ? 3 : 0), bodyY + 4, 10, 9, 3, def.primary, shadeColor(def.primary, 0.72), primaryOutline, 1.2);
    }
    // Striped House Scarf collar
    fillGlossyRect(ctx, cx - 11.5, bodyY - 2, 23, 6.5, 3.2, def.primary, shadeColor(def.primary, 0.8), primaryOutline, 1.6);
    ctx.fillStyle = def.secondary;
    ctx.fillRect(cx - 6, bodyY - 1, 3.5, 4.5);
    ctx.fillRect(cx + 3, bodyY - 1, 3.5, 4.5);

    // Flowing scarf tail (on side view flutters behind; on front hangs down cute!)
    if (isSide) {
      fillGlossyRect(ctx, cx - 16, bodyY + 1 + stepCycle * 0.8, 8, 5, 2.5, def.primary, def.secondary, primaryOutline, 1.4);
    } else if (drawDir === 'down') {
      fillGlossyRect(ctx, cx + 3.5, bodyY + 3, 5, 9, 2, def.primary, shadeColor(def.primary, 0.82), primaryOutline, 1.3);
      ctx.fillStyle = def.secondary;
      ctx.fillRect(cx + 4.3, bodyY + 7, 3.4, 2.5);
    }
  }

  // Little waving hands!
  const drawHand = (hx, hy) => {
    ctx.beginPath();
    ctx.arc(hx, hy, isSmallElf ? 3.1 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = def.skin;
    ctx.fill();
    ctx.strokeStyle = skinOutline;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };
  if (mood === 'trapped' || mood === 'victory') {
    // Hands raised up in panic or celebration!
    drawHand(cx - (isSmallElf ? 12 : 14), bodyY - 2);
    drawHand(cx + (isSmallElf ? 12 : 14), bodyY - 2);
  } else if (isSide) {
    drawHand(cx + (isSmallElf ? 8 : 9) + footL * 0.5, bodyY + (isSmallElf ? 6.5 : 8));
  } else {
    drawHand(cx - (isSmallElf ? 11 : 13), bodyY + (isSmallElf ? 6.5 : 8) - footL * 0.4);
    drawHand(cx + (isSmallElf ? 11 : 13), bodyY + (isSmallElf ? 6.5 : 8) - footR * 0.4);
  }

  // 3. SUPER-DEFORMED BIG CHIBI HEAD (Classic Boom Online 2-Head Ratio! y: 8..40)
  const headY = (isSmallElf ? 29 : 24) + bob;
  const headRx = isSmallElf ? 13.0 : def.id === 'hagrid' ? 16.5 : 15.5;
  const headRy = isSmallElf ? 12.2 : 14.5;

  // Big pointed house-elf ears for Dobby (drawn behind head for front/back, swept back on side!)
  const drawElfEar = (ex, ey, dirSign) => {
    ctx.beginPath();
    ctx.moveTo(ex, ey - 4.2);
    ctx.quadraticCurveTo(ex + dirSign * 9.5, ey - 6.8, ex + dirSign * 12.5, ey - 1.5);
    ctx.quadraticCurveTo(ex + dirSign * 7.5, ey + 4.4, ex, ey + 3.6);
    ctx.closePath();
    ctx.fillStyle = def.skin;
    ctx.fill();
    ctx.strokeStyle = skinOutline;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Soft pink inner ear
    ctx.beginPath();
    ctx.moveTo(ex + dirSign * 1.4, ey - 1.8);
    ctx.quadraticCurveTo(ex + dirSign * 7.2, ey - 3.6, ex + dirSign * 9.2, ey - 1.0);
    ctx.quadraticCurveTo(ex + dirSign * 5.8, ey + 1.8, ex + dirSign * 1.4, ey + 1.4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(244, 114, 152, 0.42)';
    ctx.fill();
  };
  if (isSmallElf && !isSide) {
    drawElfEar(cx - headRx + 1.5, headY + 1.0, -1);
    drawElfEar(cx + headRx - 1.5, headY + 1.0, 1);
  }

  // Back hair layer (for Hermione / Luna / Bellatrix / Cho / Ginny long hair)
  if (!isSmallElf && (def.id === 'hermione' || def.id === 'luna' || def.id === 'bellatrix' || def.id === 'cho' || def.id === 'ginny')) {
    ctx.beginPath();
    ctx.ellipse(cx + (isSide ? -3 : 0), headY + 4, headRx + 3.5, headRy + 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = shadeColor(def.hair, 0.88);
    ctx.fill();
    ctx.strokeStyle = hairOutline;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Glossy soft face sphere
  const faceG = ctx.createRadialGradient(cx - 4, headY - 4, 2, cx, headY, headRx + 2);
  faceG.addColorStop(0, mixColor(def.skin, '#ffffff', 0.25));
  faceG.addColorStop(0.75, def.skin);
  faceG.addColorStop(1, shadeColor(def.skin, 0.88));
  ctx.beginPath();
  ctx.ellipse(cx, headY, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = faceG;
  ctx.fill();
  ctx.strokeStyle = skinOutline;
  ctx.lineWidth = 2.1;
  ctx.stroke();

  // Side ear on side profile (long swept-back elf ear for Dobby, cute round ear for wizards)
  if (isSide) {
    if (isSmallElf) {
      drawElfEar(cx - 8.5, headY + 1.5, -1);
    } else {
      ctx.beginPath();
      ctx.arc(cx - 12, headY + 2, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = def.skin;
      ctx.fill();
      ctx.strokeStyle = skinOutline;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  // 4. Hair Crown & Bangs (skip hair dome for bald house-elf Dobby!)
  const hairG = ctx.createRadialGradient(cx - 4, headY - 10, 2, cx, headY - 4, headRx + 3);
  hairG.addColorStop(0, mixColor(def.hair, '#ffffff', 0.28));
  hairG.addColorStop(0.65, def.hair);
  hairG.addColorStop(1, shadeColor(def.hair, 0.78));

  if (drawDir === 'up') {
    if (isSmallElf) {
      // Clean bald house-elf head back with subtle top gloss
      drawGlossPill(ctx, cx - 2.5, headY - 6.8, 5.4, 2.0, -0.2, 0.35);
    } else {
      // Full back-of-head hair dome (with bright rim sheen so Harry NEVER blends into dark floors!)
      ctx.beginPath();
      ctx.ellipse(cx, headY - 1, headRx + 1.5, headRy + 1.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = hairG;
      ctx.fill();
      ctx.strokeStyle = hairOutline;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // Bright glossy crescent arc on top of hair
      drawGlossPill(ctx, cx - 3, headY - 8.5, 7, 2.4, -0.2, 0.45);
    }
  } else {
    if (isSmallElf) {
      // Smooth bare elf forehead sheen (no hair dome!)
      drawGlossPill(ctx, cx - 2.5, headY - 7.4, 5.0, 1.8, -0.2, 0.36);
    } else {
      // Front / Side bangs dome
      ctx.beginPath();
      ctx.ellipse(cx + (isSide ? -2 : 0), headY - 5, headRx + 1.5, 11.5, 0, Math.PI, Math.PI * 2);
      if (isSide) {
        // Side hair sweeps back behind ear + cute front forelock
        ctx.quadraticCurveTo(cx + 15, headY - 2, cx + 8, headY - 2);
        ctx.quadraticCurveTo(cx + 1, headY - 6, cx - 3, headY + 6);
        ctx.quadraticCurveTo(cx - 14, headY + 7, cx - 17, headY - 4);
      } else {
        // Cute parted Boom Online bangs across forehead
        ctx.lineTo(cx + 16, headY - 1);
        ctx.quadraticCurveTo(cx + 9, headY - 5, cx + 4, headY - 1);
        ctx.quadraticCurveTo(cx, headY - 6, cx - 5, headY - 1);
        ctx.quadraticCurveTo(cx - 11, headY - 5, cx - 16, headY - 1);
      }
      ctx.closePath();
      ctx.fillStyle = hairG;
      ctx.fill();
      ctx.strokeStyle = hairOutline;
      ctx.lineWidth = 2.1;
      ctx.stroke();
      // Signature hair highlight sheen!
      drawGlossPill(ctx, cx - 4, headY - 11.5, 6.2, 2.1, -0.25, 0.48);
    }

    // 5. EXPRESSIVE BOOM ONLINE CHIBI FACE!
    const eyeY = headY + 2.5;
    const eyePositions = isSide ? [cx + 6.5] : [cx - 6.2, cx + 6.2];

    // Rosy pink chibi cheeks
    ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
    if (isSide) {
      ctx.beginPath(); ctx.ellipse(cx + (isSmallElf ? 8.8 : 10.5), eyeY + (isSmallElf ? 3.8 : 4.5), isSmallElf ? 2.6 : 3.2, isSmallElf ? 1.7 : 2.0, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      const cheekOff = isSmallElf ? 8.4 : 10;
      const cheekRx = isSmallElf ? 2.7 : 3.4;
      const cheekY = eyeY + (isSmallElf ? 3.8 : 4.5);
      ctx.beginPath(); ctx.ellipse(cx - cheekOff, cheekY, cheekRx, isSmallElf ? 1.7 : 2.0, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + cheekOff, cheekY, cheekRx, isSmallElf ? 1.7 : 2.0, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Ron's cute freckles
    if (def.id === 'ron' && !isSide) {
      ctx.fillStyle = '#c2410c';
      for (const fx of [cx - 10, cx - 8, cx + 8, cx + 10]) {
        ctx.beginPath(); ctx.arc(fx, eyeY + 4.2, 0.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Eyes by mood!
    if (mood === 'victory') {
      // Happy smiling ^ ^ eyes!
      ctx.strokeStyle = '#1e1b2e';
      ctx.lineWidth = 2.4;
      for (const ex of eyePositions) {
        ctx.beginPath();
        ctx.arc(ex, eyeY + 1, 3.4, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    } else if (mood === 'trapped') {
      // Wide panicked O_O eyes + cute little sweat/tear drops!
      for (const ex of eyePositions) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#1e1b2e';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 3.6, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1e1b2e';
        ctx.beginPath();
        ctx.arc(ex, eyeY + 0.5, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Teardrop sparkle
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx - 11, eyeY + 1, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Big adorable glossy chibi eyes with DOUBLE white catchlights!
      for (const ex of eyePositions) {
        ctx.fillStyle = '#1e1b2e';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 2.9, 3.8, 0, 0, Math.PI * 2);
        ctx.fill();
        // Big upper-left white catchlight
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 0.9, eyeY - 1.3, 1.3, 0, Math.PI * 2);
        ctx.fill();
        // Tiny lower-right sparkle
        ctx.beginPath();
        ctx.arc(ex + 0.9, eyeY + 1.3, 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Mouth expression!
    const mouthX = isSide ? cx + 8.5 : cx;
    const mouthY = eyeY + 6.5;
    if (mood === 'trapped') {
      // Wavy panicking 'O' mouth!
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(mouthX, mouthY, 3.2, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (mood === 'victory') {
      // Big joyful open grin!
      ctx.fillStyle = '#fb7185';
      ctx.strokeStyle = '#881337';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mouthX, mouthY - 1, 4.2, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Sweet Boom Online smile
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(mouthX, mouthY - 1.5, 3.0, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }

    // Harry's Lightning Scar!
    if (def.id === 'harry') {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      const sx = isSide ? cx + 6 : cx + 3;
      ctx.moveTo(sx, headY - 6);
      ctx.lineTo(sx - 2, headY - 3);
      ctx.lineTo(sx + 1, headY - 2);
      ctx.lineTo(sx - 1.5, headY + 0.5);
      ctx.stroke();
    }

    // Harry's Round Gold Glasses / Luna's Iconic Pink-Cyan Spectrespecs!
    if (def.glasses) {
      for (let i = 0; i < eyePositions.length; i++) {
        const ex = eyePositions[i];
        ctx.beginPath();
        ctx.arc(ex, eyeY, 5.2, 0, Math.PI * 2);
        if (def.specColors) {
          ctx.fillStyle = i === 0 ? 'rgba(244, 114, 182, 0.35)' : 'rgba(56, 189, 248, 0.35)';
          ctx.fill();
          ctx.strokeStyle = i === 0 ? '#ec4899' : '#0284c7';
          ctx.lineWidth = 2.0;
        } else {
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 1.6;
        }
        ctx.stroke();
      }
      if (!isSide) {
        ctx.strokeStyle = def.specColors ? '#f59e0b' : '#d97706';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx - 1.2, eyeY);
        ctx.lineTo(cx + 1.2, eyeY);
        ctx.stroke();
      }
    }

    // Hagrid's Big Fluffy Beard!
    if (def.beard) {
      ctx.fillStyle = def.hair;
      ctx.strokeStyle = hairOutline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx + (isSide ? 4 : 0), headY + 12, isSide ? 11 : 14, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // 6. Cute Accessories on Top (Pointed Wizard Hats for Dumbledore/McGonagall/Luna, Hermione's Ribbon!)
  if (isTallHat) {
    const hatTop = def.id === 'luna'
      ? '#60a5fa'
      : def.id === 'mcgonagall'
        ? '#16a34a'
        : def.id === 'dumbledore'
          ? '#6366f1'
          : mixColor(def.primary, '#ffffff', 0.22);
    const hatBot = def.id === 'luna'
      ? '#1d4ed8'
      : def.id === 'mcgonagall'
        ? '#14532d'
        : def.id === 'dumbledore'
          ? '#312e81'
          : shadeColor(def.primary, 0.72);
    const brimFill = def.id === 'luna' ? '#2563eb' : def.primary;
    const brimStroke = shadeColor(hatBot, 0.55);
    const hatG = ctx.createLinearGradient(cx, headY - 24, cx, headY - 10);
    hatG.addColorStop(0, hatTop);
    hatG.addColorStop(1, hatBot);
    // Hat brim
    ctx.beginPath();
    ctx.ellipse(cx, headY - 11.5, 16, 4.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = brimFill;
    ctx.fill();
    ctx.strokeStyle = brimStroke;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Pointed wizard cone
    ctx.beginPath();
    ctx.moveTo(cx - 9, headY - 12);
    ctx.quadraticCurveTo(cx - 2, headY - 24, cx + 4, headY - 23);
    ctx.quadraticCurveTo(cx + 5, headY - 17, cx + 9, headY - 12);
    ctx.closePath();
    ctx.fillStyle = hatG;
    ctx.fill();
    ctx.stroke();
    // Hat emblem / buckle (golden star pin for Luna/Dumbledore, tartan/gold buckle for McGonagall)
    if (def.id === 'mcgonagall') {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(cx - 8, headY - 14.2, 16, 2.4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(cx - 2.2, headY - 14.6, 4.4, 3.2);
    } else {
      ctx.fillStyle = def.secondary || '#fde047';
      ctx.beginPath();
      ctx.arc(cx, headY - 15.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (def.id === 'hermione') {
    // Cute red-gold Gryffindor hair bow on top!
    for (const dx of [-4.5, 4.5]) {
      ctx.beginPath();
      ctx.ellipse(cx + dx, headY - 15, 4.5, 2.8, dx < 0 ? -0.3 : 0.3, 0, Math.PI * 2);
      ctx.fillStyle = '#f43f5e';
      ctx.fill();
      ctx.strokeStyle = '#881337';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(cx, headY - 15, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return canvas;
}

// =========================================================================
// 3. 3 GLOSSY MOUNTS IN ALL 4 DIRECTIONS (56x38 — Owl, Firebolt Broom, Niffler!)
// =========================================================================

function bakeMountSprite(mountId, dir, frameIdx) {
  const { canvas, ctx } = makeSpriteCanvas(56, 38);
  const flap = frameIdx === 0 ? -3.5 : 3.5;

  ctx.save();
  if (dir === 'left') {
    ctx.translate(56, 0);
    ctx.scale(-1, 1);
  }
  const drawDir = dir === 'left' ? 'right' : dir;

  if (mountId === 'owl') {
    // Fluffy Snowy Hedwig Owl Mount!
    const wingY = 19 + flap;
    // Wings
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    if (drawDir === 'right') {
      ctx.beginPath(); ctx.ellipse(22, wingY, 13, 6.5, -0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(11, wingY, 10, 6, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(45, wingY, 10, 6, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Plump snow-white body
    const bg = ctx.createRadialGradient(24, 15, 2, 28, 21, 17);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.75, '#f1f5f9');
    bg.addColorStop(1, '#cbd5e1');
    ctx.beginPath();
    ctx.ellipse(28, 22, 16, 11.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cute golden eyes + orange beak (front or right side)
    if (drawDir === 'down') {
      for (const ex of [22, 34]) {
        ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ex, 22, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(ex, 22, 1.7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#f97316'; ctx.strokeStyle = '#9a3412'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(25, 25); ctx.lineTo(31, 25); ctx.lineTo(28, 30); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (drawDir === 'right') {
      ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(37, 20, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(38, 20, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f97316'; ctx.strokeStyle = '#9a3412'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(41, 21); ctx.lineTo(48, 23); ctx.lineTo(41, 26); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    drawGlossPill(ctx, 22, 16, 5.5, 2.2, -0.3, 0.8);
  } else if (mountId === 'broom') {
    // Sleek Glossy Mini Firebolt Magic Broomstick!
    const bob = frameIdx === 0 ? -1.5 : 1.5;
    if (drawDir === 'right') {
      // Swept golden twig bristle tail (on left)
      const tailG = ctx.createLinearGradient(4, 15, 20, 28);
      tailG.addColorStop(0, '#fde047'); tailG.addColorStop(1, '#d97706');
      ctx.beginPath();
      ctx.moveTo(20, 21 + bob);
      ctx.lineTo(5, 13 + bob);
      ctx.quadraticCurveTo(3, 21 + bob, 5, 29 + bob);
      ctx.closePath();
      ctx.fillStyle = tailG; ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2; ctx.stroke();
      // Polished mahogany shaft
      fillGlossyRect(ctx, 18, 17.5 + bob, 33, 7, 3.5, '#d97706', '#78350f', '#451a03', 2);
      // Gold clasp band
      fillGlossyRect(ctx, 19, 16.5 + bob, 5, 9, 2, '#fef08a', '#eab308', '#854d0e', 1.4);
      drawGlossPill(ctx, 35, 19.5 + bob, 8, 1.4, 0, 0.55);
    } else {
      // Front/back broom view
      fillGlossyRect(ctx, 24, 9 + bob, 8, 23, 4, '#d97706', '#78350f', '#451a03', 2);
      const ty = drawDir === 'down' ? 11 + bob : 26 + bob;
      ctx.beginPath(); ctx.ellipse(28, ty, 11, 6.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b'; ctx.fill();
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2; ctx.stroke();
      fillGlossyRect(ctx, 23, 18 + bob, 10, 4.5, 2, '#fef08a', '#eab308', '#854d0e', 1.3);
    }
  } else {
    // Chubby Glossy Niffler Mount carrying Gold Coins!
    const paw = frameIdx === 0 ? -2 : 2;
    const bodyG = ctx.createRadialGradient(24, 15, 2, 28, 22, 18);
    bodyG.addColorStop(0, '#64748b');
    bodyG.addColorStop(0.55, '#334155');
    bodyG.addColorStop(1, '#1e293b');
    ctx.beginPath();
    ctx.ellipse(28, 22, 17, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = bodyG; ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.stroke();
    // Little paws
    for (const [px, py] of [[18, 31 + paw], [38, 31 - paw]]) {
      ctx.fillStyle = '#f5d0a9'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(px, py, 4.5, 2.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Cute golden coin pouch & duck-bill snout
    if (drawDir === 'right') {
      fillGlossyRect(ctx, 39, 19, 11, 6.5, 3, '#fde68a', '#d97706', '#78350f', 1.6);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(38, 17, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(39, 17, 1.3, 0, Math.PI * 2); ctx.fill();
    } else if (drawDir === 'down') {
      fillGlossyRect(ctx, 22, 22, 12, 6, 3, '#fde68a', '#d97706', '#78350f', 1.6);
      for (const ex of [21, 35]) {
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex, 19, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(ex, 19, 1.3, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Gleaming gold coin on saddle
    ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(28, 17, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    drawGlossPill(ctx, 21, 15, 5, 2.0, -0.35, 0.45);
  }

  ctx.restore();
  return canvas;
}

// =========================================================================
// 4. GLOSSY WATER BALLOON, BUBBLE TRAP OVERLAY & 11 POWER-UP BADGES
// =========================================================================

function bakeWaterBalloon(isBoss, phaseIdx) {
  const { canvas, ctx } = makeSpriteCanvas(46, 46);
  const scales = [
    [15.5, 15.0],
    [17.5, 13.5],
    [14.2, 17.0],
    [16.5, 14.5]
  ];
  const [rx, ry] = scales[phaseIdx % scales.length];
  const cx = 23;
  const cy = 26;

  // Little water-balloon knot tied at top!
  ctx.fillStyle = isBoss ? '#9333ea' : '#0284c7';
  ctx.strokeStyle = isBoss ? '#4c1d95' : '#0c4a6e';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx - 4.5, cy - ry - 3.5);
  ctx.lineTo(cx + 4.5, cy - ry - 3.5);
  ctx.lineTo(cx + 2, cy - ry + 1);
  ctx.lineTo(cx - 2, cy - ry + 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Translucent glossy candy water orb!
  const g = ctx.createRadialGradient(cx - rx * 0.35, cy - ry * 0.35, 2, cx, cy, rx * 1.15);
  if (isBoss) {
    g.addColorStop(0, '#faf5ff');
    g.addColorStop(0.32, '#d8b4fe');
    g.addColorStop(0.72, '#9333ea');
    g.addColorStop(1, '#581c87');
  } else {
    g.addColorStop(0, '#f0f9ff');
    g.addColorStop(0.32, '#7dd3fc');
    g.addColorStop(0.72, '#0284c7');
    g.addColorStop(1, '#075985');
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = isBoss ? '#3b0764' : '#0c4a6e';
  ctx.lineWidth = 2.3;
  ctx.stroke();

  // Bottom-right cyan bounce rim glow!
  ctx.strokeStyle = isBoss ? 'rgba(243, 232, 255, 0.5)' : 'rgba(186, 230, 253, 0.65)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx - 3, ry - 3, 0, 0.15 * Math.PI, 0.65 * Math.PI);
  ctx.stroke();

  // Iconic Boom Online DOUBLE white glossy candy pill specular!
  drawGlossPill(ctx, cx - rx * 0.36, cy - ry * 0.36, rx * 0.28, ry * 0.16, -0.6, 0.92);
  drawGlossPill(ctx, cx - rx * 0.12, cy - ry * 0.6, rx * 0.11, ry * 0.08, -0.4, 0.85);

  return canvas;
}

function bakeBubbleTrap(urgent) {
  const { canvas, ctx } = makeSpriteCanvas(60, 60);
  const cx = 30;
  const cy = 30;
  const r = 25;

  const g = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, r);
  if (urgent) {
    g.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
    g.addColorStop(0.65, 'rgba(248, 113, 113, 0.35)');
    g.addColorStop(1, 'rgba(220, 38, 38, 0.72)');
  } else {
    g.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    g.addColorStop(0.65, 'rgba(56, 189, 248, 0.32)');
    g.addColorStop(1, 'rgba(2, 132, 199, 0.72)');
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = urgent ? '#ef4444' : '#0284c7';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Inner iridescent rainbow-cyan ring
  ctx.strokeStyle = urgent ? 'rgba(254, 202, 202, 0.8)' : 'rgba(224, 242, 254, 0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3.5, 0.2 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();

  // Huge glossy soap-bubble crescent highlight!
  drawGlossPill(ctx, cx - 10, cy - 10, 8.5, 4.2, -0.75, 0.9);
  drawGlossPill(ctx, cx - 2, cy - 17, 3.2, 2.0, -0.3, 0.85);
  return canvas;
}

function bakeItemBadge(kind) {
  const { canvas, ctx } = makeSpriteCanvas(36, 36);
  const cx = 18;
  const cy = 18;

  // Glossy translucent circular aura coin backing
  const auraCols = {
    bomb: ['#e0f2fe', '#0284c7', '#075985'],
    power: ['#fef9c3', '#eab308', '#854d0e'],
    max_power: ['#fee2e2', '#ef4444', '#991b1b'],
    speed: ['#dcfce7', '#22c55e', '#14532d'],
    kick: ['#ffedd5', '#f97316', '#9a3412'],
    needle: ['#fce7f3', '#ec4899', '#831843'],
    dart: ['#f3e8ff', '#a855f7', '#581c87'],
    mount: ['#fef3c7', '#f59e0b', '#78350f'],
    glove: ['#fef3c7', '#f59e0b', '#92400e'],
    shield: ['#cffafe', '#06b6d4', '#155e75'],
    remote: ['#fae8ff', '#d946ef', '#701a75']
  };
  const [cHi, cMid, cDk] = auraCols[kind] || auraCols.bomb;

  // Glossy rounded square/pill game item badge (classic Boom Online floating power-up!)
  fillGlossyRect(ctx, 3, 3, 30, 30, 9, cHi, cMid, cDk, 2.2);
  drawGlossPill(ctx, 12, 8.5, 7, 2.4, 0, 0.65);

  if (kind === 'bomb') {
    const g = ctx.createRadialGradient(15, 16, 1, 18, 19, 10);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#38bdf8'); g.addColorStop(1, '#0369a1');
    ctx.beginPath(); ctx.arc(18, 20, 8.5, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#0c4a6e'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#0284c7'; ctx.fillRect(16, 9, 4, 3);
    drawGlossPill(ctx, 15, 17, 2.6, 1.5, -0.5, 0.9);
  } else if (kind === 'power' || kind === 'max_power') {
    const isMax = kind === 'max_power';
    // Glowing potion bottle!
    ctx.fillStyle = isMax ? '#dc2626' : '#0ea5e9';
    ctx.strokeStyle = isMax ? '#7f1d1d' : '#0c4a6e';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(18, 22, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    fillGlossyRect(ctx, 15, 9, 6, 7, 2, '#f8fafc', '#cbd5e1', '#334155', 1.4);
    fillGlossyRect(ctx, 14, 7, 8, 3, 1.5, '#fde047', '#ca8a04', '#713f12', 1.2);
    if (isMax) {
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('M', 18, 26);
    } else {
      drawGlossPill(ctx, 15, 20, 2.5, 1.5, -0.5, 0.9);
    }
  } else if (kind === 'speed') {
    // Winged Skate / Broom Boot!
    fillGlossyRect(ctx, 11, 10, 9, 13, 3, '#fde047', '#eab308', '#854d0e', 1.6);
    fillGlossyRect(ctx, 11, 19, 17, 8, 4, '#22c55e', '#15803d', '#14532d', 1.8);
    // Cute little white wing on heel
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(9, 16, 5, 3, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (kind === 'kick') {
    // Chunky Kick Boot!
    fillGlossyRect(ctx, 10, 9, 10, 14, 3, '#fb923c', '#c2410c', '#7c2d12', 1.8);
    fillGlossyRect(ctx, 10, 19, 18, 9, 4, '#ef4444', '#b91c1c', '#7f1d1d', 1.8);
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(27, 13); ctx.lineTo(31, 13); ctx.moveTo(28, 17); ctx.lineTo(32, 17); ctx.stroke();
  } else if (kind === 'needle') {
    // Shiny Silver-Pink Needle!
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(10, 26); ctx.lineTo(24, 12); ctx.stroke();
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(10, 26); ctx.lineTo(24, 12); ctx.stroke();
    ctx.fillStyle = '#f43f5e'; ctx.strokeStyle = '#881337'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(24.5, 11.5, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    drawGlossPill(ctx, 23, 10, 2, 1.2, -0.5, 0.9);
  } else if (kind === 'dart') {
    // Feathered Violet Magic Dart!
    ctx.strokeStyle = '#4c1d95'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9, 27); ctx.lineTo(26, 10); ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#854d0e'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(28, 8); ctx.lineTo(20, 11); ctx.lineTo(25, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f472b6'; ctx.strokeStyle = '#831843'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(8, 28); ctx.lineTo(14, 27); ctx.lineTo(9, 22); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (kind === 'glove') {
    // Power Throwing Glove (Găng Ném Bóng) with gold cuff & arc swoosh!
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(19, 17, 11.5, -Math.PI * 0.85, -Math.PI * 0.25);
    ctx.stroke();
    // Cuff wrist band
    fillGlossyRect(ctx, 11, 23, 13, 5.5, 2.5, '#fef08a', '#d97706', '#78350f', 1.6);
    // Main padded throwing fist/palm
    fillGlossyRect(ctx, 10, 11, 15, 13.5, 5.5, '#fdba74', '#ea580c', '#7c2d12', 1.9);
    // Knuckle ridge lines
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(14, 11.5); ctx.lineTo(14, 16);
    ctx.moveTo(18, 11.5); ctx.lineTo(18, 16);
    ctx.moveTo(22, 11.5); ctx.lineTo(22, 16);
    ctx.stroke();
    // Chunky side thumb
    fillGlossyRect(ctx, 22, 15.5, 6.2, 6.2, 3, '#fed7aa', '#f97316', '#7c2d12', 1.6);
    drawGlossPill(ctx, 15.5, 15, 3.2, 1.5, -0.4, 0.8);
  } else if (kind === 'shield') {
    // Luminous Protego Crystal Shield (Khiên Phép)!
    const sg = ctx.createLinearGradient(9, 8, 27, 29);
    sg.addColorStop(0, '#ecfeff');
    sg.addColorStop(0.45, '#22d3ee');
    sg.addColorStop(1, '#0284c7');
    ctx.beginPath();
    ctx.moveTo(18, 7.5);
    ctx.lineTo(27.5, 11.5);
    ctx.quadraticCurveTo(27.5, 23, 18, 29);
    ctx.quadraticCurveTo(8.5, 23, 8.5, 11.5);
    ctx.closePath();
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.1;
    ctx.stroke();
    // Inner glowing crystal diamond emblem
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    ctx.moveTo(18, 12);
    ctx.lineTo(22.5, 18);
    ctx.lineTo(18, 24);
    ctx.lineTo(13.5, 18);
    ctx.closePath();
    ctx.fill();
    drawGlossPill(ctx, 14.5, 13, 2.8, 1.3, -0.6, 0.9);
  } else if (kind === 'remote') {
    // Arcane Violet Detonator Remote (Bom Điều Khiển [X])!
    // Glowing antenna + electric spark waves
    ctx.strokeStyle = '#4c1d95';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(22.5, 13);
    ctx.lineTo(25.5, 7.5);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#a21caf';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(26, 7.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Signal arcs
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(26, 7.5, 5.2, -0.35, 1.15);
    ctx.stroke();
    // Rounded remote body
    fillGlossyRect(ctx, 10, 12, 16, 17.5, 4.5, '#6b21a8', '#3b0764', '#1e1b4b', 1.9);
    // Bright crimson-magenta trigger button
    const bg = ctx.createRadialGradient(17, 18, 1, 18, 19.5, 5.2);
    bg.addColorStop(0, '#fef08a');
    bg.addColorStop(0.5, '#f43f5e');
    bg.addColorStop(1, '#9f1239');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#fdf4ff';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(18, 19.5, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Mini LED bars below button
    ctx.fillStyle = '#38f2ff';
    ctx.fillRect(13.5, 25.5, 3.8, 1.8);
    ctx.fillStyle = '#f0abfc';
    ctx.fillRect(18.7, 25.5, 3.8, 1.8);
    drawGlossPill(ctx, 16.5, 17.8, 1.8, 1.0, -0.5, 0.9);
  } else {
    // Magical Golden Hogwarts Mount Egg!
    const eg = ctx.createRadialGradient(15, 15, 2, 18, 19, 11);
    eg.addColorStop(0, '#ffffff'); eg.addColorStop(0.5, '#fef08a'); eg.addColorStop(1, '#d97706');
    ctx.beginPath(); ctx.ellipse(18, 19.5, 8.5, 10.5, 0, 0, Math.PI * 2); ctx.fillStyle = eg; ctx.fill();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(15, 21, 2.2, 0, Math.PI * 2); ctx.arc(21, 17, 1.8, 0, Math.PI * 2); ctx.fill();
    drawGlossPill(ctx, 15, 14, 2.6, 1.5, -0.5, 0.9);
  }

  return canvas;
}

// =========================================================================
// 5. GIANT GLOSSY 124x124 BASILISK BOSS (Normal & Enraged, 4 Animated Frames!)
// =========================================================================

function bakeBossBasilisk(enraged, frameIdx) {
  const { canvas, ctx } = makeSpriteCanvas(124, 124);
  const cx = 62;
  const sway = Math.sin((frameIdx / 4) * Math.PI * 2) * 3.5;
  const bob = Math.cos((frameIdx / 4) * Math.PI * 2) * 2.5;

  const cHi = enraged ? '#f87171' : '#4ade80';
  const cMid = enraged ? '#dc2626' : '#16a34a';
  const cDk = enraged ? '#7f1d1d' : '#14532d';
  const cOut = enraged ? '#450a0a' : '#052e16';

  // Giant glossy coiled tail body!
  const coilG = ctx.createRadialGradient(cx - 12, 82, 6, cx, 88, 52);
  coilG.addColorStop(0, cHi);
  coilG.addColorStop(0.55, cMid);
  coilG.addColorStop(1, cDk);
  ctx.beginPath();
  ctx.ellipse(cx + sway * 0.4, 90, 48, 26, 0, 0, Math.PI * 2);
  ctx.fillStyle = coilG;
  ctx.fill();
  ctx.strokeStyle = cOut;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Golden belly plates on lower coil
  ctx.fillStyle = enraged ? '#fca5a5' : '#bbf7d0';
  ctx.beginPath();
  ctx.ellipse(cx + sway * 0.4, 97, 32, 10, 0, 0, Math.PI);
  ctx.fill();

  // Muscular rising neck
  const neckG = ctx.createLinearGradient(cx - 22, 46, cx + 22, 86);
  neckG.addColorStop(0, cHi);
  neckG.addColorStop(0.6, cMid);
  neckG.addColorStop(1, cDk);
  ctx.beginPath();
  ctx.moveTo(cx - 22, 86);
  ctx.quadraticCurveTo(cx - 26 + sway * 0.6, 62, cx - 18 + sway, 46 + bob);
  ctx.lineTo(cx + 18 + sway, 46 + bob);
  ctx.quadraticCurveTo(cx + 26 + sway * 0.6, 62, cx + 22, 86);
  ctx.closePath();
  ctx.fillStyle = neckG;
  ctx.fill();
  ctx.strokeStyle = cOut;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Horned Serpent King Head!
  const hx = cx + sway;
  const hy = 46 + bob;
  // Golden crown spikes
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#854d0e';
  ctx.lineWidth = 2.2;
  for (const [ox, oy, tipY] of [[-18, -14, -30], [0, -18, -36], [18, -14, -30]]) {
    ctx.beginPath();
    ctx.moveTo(hx + ox - 6, hy + oy);
    ctx.lineTo(hx + ox, hy + tipY);
    ctx.lineTo(hx + ox + 6, hy + oy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const headG = ctx.createRadialGradient(hx - 10, hy - 10, 4, hx, hy, 36);
  headG.addColorStop(0, mixColor(cHi, '#ffffff', 0.2));
  headG.addColorStop(0.55, cMid);
  headG.addColorStop(1, cDk);
  ctx.beginPath();
  ctx.ellipse(hx, hy, 31, 24, 0, 0, Math.PI * 2);
  ctx.fillStyle = headG;
  ctx.fill();
  ctx.strokeStyle = cOut;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Hypnotic glowing Boss eyes!
  for (const ex of [hx - 13, hx + 13]) {
    ctx.fillStyle = enraged ? '#fef08a' : '#facc15';
    ctx.strokeStyle = cOut;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(ex, hy - 2, 7.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Slit pupil
    ctx.fillStyle = enraged ? '#dc2626' : '#0f172a';
    ctx.beginPath();
    ctx.ellipse(ex, hy - 2, 2.2, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    drawGlossPill(ctx, ex - 2.5, hy - 5.5, 2.2, 1.5, -0.5, 0.9);
  }

  // Open jaw, gleaming white fangs & flicking forked tongue!
  ctx.fillStyle = '#4c0519';
  ctx.beginPath();
  ctx.ellipse(hx, hy + 15, 16, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Fangs
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.4;
  for (const fx of [hx - 11, hx + 11]) {
    ctx.beginPath();
    ctx.moveTo(fx - 3.5, hy + 11);
    ctx.lineTo(fx, hy + 24);
    ctx.lineTo(fx + 3.5, hy + 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Flicking tongue
  const tLen = frameIdx % 2 === 0 ? 15 : 21;
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(hx, hy + 17);
  ctx.lineTo(hx, hy + 17 + tLen);
  ctx.lineTo(hx - 4, hy + 21 + tLen);
  ctx.moveTo(hx, hy + 17 + tLen);
  ctx.lineTo(hx + 4, hy + 21 + tLen);
  ctx.stroke();

  drawGlossPill(ctx, hx - 12, hy - 14, 9, 3.6, -0.35, 0.55);
  drawGlossPill(ctx, cx - 22, 82, 12, 4.2, -0.25, 0.38);
  return canvas;
}

function bakeBossDementor(enraged, frameIdx) {
  const { canvas, ctx } = makeSpriteCanvas(124, 124);
  const cx = 62;
  const hover = Math.sin((frameIdx / 4) * Math.PI * 2) * 4.0;
  const sway = Math.cos((frameIdx / 4) * Math.PI * 2) * 3.0;

  const cloakHi = enraged ? '#38bdf8' : '#475569';
  const cloakMid = enraged ? '#0f172a' : '#1e293b';
  const cloakDk = '#020617';
  const auraCol = enraged ? '#22d3ee' : '#7dd3fc';

  // Swirling frost mist underneath floating wraith
  const mistG = ctx.createRadialGradient(cx, 102, 4, cx, 102, 46);
  mistG.addColorStop(0, enraged ? 'rgba(56, 242, 255, 0.70)' : 'rgba(125, 211, 252, 0.52)');
  mistG.addColorStop(0.6, 'rgba(14, 165, 233, 0.24)');
  mistG.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = mistG;
  ctx.beginPath();
  ctx.ellipse(cx, 104, 46, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tattered spectral cloak flowing down into jagged strips
  const bodyG = ctx.createLinearGradient(cx, 24 + hover, cx, 112 + hover);
  bodyG.addColorStop(0, cloakHi);
  bodyG.addColorStop(0.35, cloakMid);
  bodyG.addColorStop(1, cloakDk);
  ctx.beginPath();
  ctx.moveTo(cx, 16 + hover);
  ctx.quadraticCurveTo(cx + 34, 28 + hover, cx + 42 + sway * 0.6, 86 + hover);
  ctx.lineTo(cx + 28 + sway, 106 + hover);
  ctx.lineTo(cx + 18 + sway * 0.4, 92 + hover);
  ctx.lineTo(cx + 6 + sway, 112 + hover);
  ctx.lineTo(cx - 5 + sway * 0.3, 95 + hover);
  ctx.lineTo(cx - 19 + sway, 110 + hover);
  ctx.lineTo(cx - 31 + sway * 0.5, 92 + hover);
  ctx.lineTo(cx - 42 + sway * 0.6, 86 + hover);
  ctx.quadraticCurveTo(cx - 34, 28 + hover, cx, 16 + hover);
  ctx.closePath();
  ctx.fillStyle = bodyG;
  ctx.fill();
  ctx.strokeStyle = auraCol;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Reaching tattered sleeves & bony frost claws
  for (const side of [-1, 1]) {
    const ax = cx + side * 34 + sway * 0.5;
    const ay = 64 + hover + (side < 0 ? -2 : 2);
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = auraCol;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(ax, ay, 14, 8, side * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.arc(ax + side * 11, ay + 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep pointed hood & chilling hollow dark void
  ctx.beginPath();
  ctx.ellipse(cx + sway * 0.3, 42 + hover, 22, 23, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#020617';
  ctx.fill();
  ctx.strokeStyle = auraCol;
  ctx.lineWidth = 3.0;
  ctx.stroke();

  // Glowing frosty eyes + spectral soul-suck vortex mouth
  const eyeCol = enraged ? '#f0f9ff' : '#38bdf8';
  for (const ex of [cx - 8 + sway * 0.3, cx + 8 + sway * 0.3]) {
    ctx.fillStyle = eyeCol;
    ctx.beginPath();
    ctx.ellipse(ex, 38 + hover, 4.5, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = enraged ? '#38f2ff' : '#0284c7';
  ctx.beginPath();
  ctx.ellipse(cx + sway * 0.3, 51 + hover, 6.2, 8.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting ice crystal shards
  ctx.fillStyle = '#e0f2fe';
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 1.4;
  for (let k = 0; k < 4; k++) {
    const a = (frameIdx / 4) * Math.PI * 2 + (k * Math.PI) / 2;
    const ix = cx + Math.cos(a) * 44;
    const iy = 54 + Math.sin(a) * 18 + hover;
    ctx.beginPath();
    ctx.moveTo(ix, iy - 6);
    ctx.lineTo(ix + 4, iy);
    ctx.lineTo(ix, iy + 6);
    ctx.lineTo(ix - 4, iy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  return canvas;
}

function bakeBossHorntail(enraged, frameIdx) {
  const { canvas, ctx } = makeSpriteCanvas(124, 124);
  const cx = 62;
  const wingFlap = Math.sin((frameIdx / 4) * Math.PI * 2) * 8.0;
  const bob = Math.cos((frameIdx / 4) * Math.PI * 2) * 2.5;

  const scaleHi = enraged ? '#fb923c' : '#b45309';
  const scaleMid = enraged ? '#dc2626' : '#7c2d12';
  const scaleDk = enraged ? '#450a0a' : '#29150b';
  const hornCol = '#fef08a';

  // Sweeping jagged dragon wings (flapping per frame)
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * 14, 58 + bob);
    ctx.quadraticCurveTo(cx + side * 44, 24 + wingFlap, cx + side * 57, 36 + wingFlap);
    ctx.lineTo(cx + side * 48, 76 + wingFlap * 0.5);
    ctx.lineTo(cx + side * 34, 68 + bob);
    ctx.lineTo(cx + side * 22, 82 + bob);
    ctx.closePath();
    const wg = ctx.createLinearGradient(cx, 32, cx + side * 56, 78);
    wg.addColorStop(0, enraged ? '#f97316' : '#9a3412');
    wg.addColorStop(1, scaleDk);
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.strokeStyle = '#1c0f0a';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  // Spiked tail curling behind
  ctx.strokeStyle = scaleMid;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(cx + 16, 94);
  ctx.quadraticCurveTo(cx + 46, 96, cx + 44, 72);
  ctx.stroke();
  ctx.fillStyle = hornCol;
  ctx.beginPath();
  ctx.moveTo(cx + 39, 72); ctx.lineTo(cx + 46, 61); ctx.lineTo(cx + 51, 74);
  ctx.closePath();
  ctx.fill();

  // Armored dragon chest & glowing fiery belly plates
  const bodyG = ctx.createRadialGradient(cx - 6, 76, 5, cx, 84, 34);
  bodyG.addColorStop(0, scaleHi);
  bodyG.addColorStop(0.6, scaleMid);
  bodyG.addColorStop(1, scaleDk);
  ctx.beginPath();
  ctx.ellipse(cx, 84 + bob * 0.5, 28, 24, 0, 0, Math.PI * 2);
  ctx.fillStyle = bodyG;
  ctx.fill();
  ctx.strokeStyle = '#1c0f0a';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = enraged ? '#fde047' : '#fb923c';
  ctx.beginPath();
  ctx.ellipse(cx, 88 + bob * 0.5, 16, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Horned Hungarian Horntail dragon head!
  const hy = 46 + bob;
  ctx.fillStyle = hornCol;
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  for (const [ox, tx, ty] of [[-18, -28, -24], [-8, -12, -30], [8, 12, -30], [18, 28, -24]]) {
    ctx.beginPath();
    ctx.moveTo(cx + ox - 4.5, hy - 12);
    ctx.lineTo(cx + tx, hy + ty);
    ctx.lineTo(cx + ox + 4.5, hy - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const headG = ctx.createRadialGradient(cx - 8, hy - 8, 4, cx, hy, 30);
  headG.addColorStop(0, scaleHi);
  headG.addColorStop(0.6, scaleMid);
  headG.addColorStop(1, scaleDk);
  ctx.beginPath();
  ctx.ellipse(cx, hy, 26, 21, 0, 0, Math.PI * 2);
  ctx.fillStyle = headG;
  ctx.fill();
  ctx.strokeStyle = '#1c0f0a';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Fierce golden-amber slit dragon eyes
  for (const ex of [cx - 11, cx + 11]) {
    ctx.fillStyle = enraged ? '#fef08a' : '#f97316';
    ctx.strokeStyle = '#1c0f0a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(ex, hy - 2, 6.5, 5.2, ex < cx ? 0.25 : -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(ex, hy - 2, 1.8, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fiery open snout & licking flames
  ctx.fillStyle = '#fef08a';
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(cx, hy + 13, 14, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawGlossPill(ctx, cx - 9, hy - 12, 8, 3, -0.35, 0.5);
  return canvas;
}

function bakeBossVoldemort(enraged, frameIdx) {
  const { canvas, ctx } = makeSpriteCanvas(124, 124);
  const cx = 62;
  const hover = Math.sin((frameIdx / 4) * Math.PI * 2) * 3.0;
  const pulse = 0.78 + Math.sin((frameIdx / 4) * Math.PI * 2) * 0.22;

  const auraCol = enraged ? '#22c55e' : '#a855f7';
  const robeHi = enraged ? '#4c1d95' : '#334155';
  const robeDk = '#090d16';

  // Dark arcane aura ring behind Dark Lord
  const ag = ctx.createRadialGradient(cx, 62 + hover, 8, cx, 62 + hover, 54);
  ag.addColorStop(0, enraged ? 'rgba(34, 197, 94, 0.55)' : 'rgba(168, 85, 247, 0.48)');
  ag.addColorStop(0.6, 'rgba(88, 28, 135, 0.22)');
  ag.addColorStop(1, 'rgba(88, 28, 135, 0)');
  ctx.fillStyle = ag;
  ctx.beginPath();
  ctx.arc(cx, 62 + hover, 54, 0, Math.PI * 2);
  ctx.fill();

  // Flowing dark-wizard robes with high collar
  const robeG = ctx.createLinearGradient(cx, 38 + hover, cx, 114);
  robeG.addColorStop(0, robeHi);
  robeG.addColorStop(0.55, '#1e1b2e');
  robeG.addColorStop(1, robeDk);
  ctx.beginPath();
  ctx.moveTo(cx - 24, 52 + hover);
  ctx.quadraticCurveTo(cx - 38, 88, cx - 40, 112);
  ctx.quadraticCurveTo(cx, 118, cx + 40, 112);
  ctx.quadraticCurveTo(cx + 38, 88, cx + 24, 52 + hover);
  ctx.closePath();
  ctx.fillStyle = robeG;
  ctx.fill();
  ctx.strokeStyle = auraCol;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Pale eerie bald skull head
  const hy = 38 + hover;
  const headG = ctx.createRadialGradient(cx - 6, hy - 6, 3, cx, hy, 24);
  headG.addColorStop(0, '#f8fafc');
  headG.addColorStop(0.7, '#cbd5e1');
  headG.addColorStop(1, '#64748b');
  ctx.beginPath();
  ctx.ellipse(cx, hy, 20, 22, 0, 0, Math.PI * 2);
  ctx.fillStyle = headG;
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Glowing crimson / Avada-green slit eyes
  for (const ex of [cx - 8, cx + 8]) {
    ctx.fillStyle = enraged ? '#4ade80' : '#ef4444';
    ctx.beginPath();
    ctx.ellipse(ex, hy - 1, 5.2, 3.4, ex < cx ? 0.2 : -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(ex, hy - 1, 1.4, 3.0, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Serpentine nose slits & sinister grimace
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 2.5, hy + 5); ctx.lineTo(cx - 1.5, hy + 8);
  ctx.moveTo(cx + 2.5, hy + 5); ctx.lineTo(cx + 1.5, hy + 8);
  ctx.moveTo(cx - 8, hy + 13); ctx.quadraticCurveTo(cx, hy + 10, cx + 8, hy + 13);
  ctx.stroke();

  // Raised Elder Wand + crackling Avada Kedavra emerald orb!
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx + 18, 72 + hover);
  ctx.lineTo(cx + 42, 42 + hover);
  ctx.stroke();

  const orbX = cx + 43;
  const orbY = 40 + hover;
  const og = ctx.createRadialGradient(orbX, orbY, 2, orbX, orbY, 16 * pulse);
  og.addColorStop(0, '#ffffff');
  og.addColorStop(0.45, '#4ade80');
  og.addColorStop(1, 'rgba(34, 197, 94, 0)');
  ctx.fillStyle = og;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 16 * pulse, 0, Math.PI * 2);
  ctx.fill();

  drawGlossPill(ctx, cx - 6, hy - 12, 6, 2.5, -0.3, 0.65);
  return canvas;
}

const BOSS_BAKERS = Object.freeze({
  basilisk: bakeBossBasilisk,
  dementor: bakeBossDementor,
  horntail: bakeBossHorntail,
  voldemort: bakeBossVoldemort
});

// =========================================================================
// 5B. SINGLE PLAYER ADVENTURE SPRITES (6 Hogwarts Monsters, Dark Totem, Heart Item!)
// =========================================================================

function bakeHeartItem() {
  const { canvas, ctx } = makeSpriteCanvas(40, 40);
  const cx = 20, cy = 21;
  const g = ctx.createRadialGradient(cx - 4, cy - 5, 2, cx, cy, 15);
  g.addColorStop(0, '#fecdd3');
  g.addColorStop(0.45, '#f43f5e');
  g.addColorStop(1, '#9f1239');
  ctx.beginPath();
  ctx.moveTo(cx, cy + 12);
  ctx.bezierCurveTo(cx - 16, cy + 2, cx - 16, cy - 13, cx - 6, cy - 13);
  ctx.bezierCurveTo(cx - 1, cy - 13, cx, cy - 8, cx, cy - 7);
  ctx.bezierCurveTo(cx, cy - 8, cx + 1, cy - 13, cx + 6, cy - 13);
  ctx.bezierCurveTo(cx + 16, cy - 13, cx + 16, cy + 2, cx, cy + 12);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#4c0519';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  drawGlossPill(ctx, cx - 5.5, cy - 6.5, 4.2, 2.2, -0.55, 0.9);
  return canvas;
}

function bakeDarkTotem(cracked = false) {
  const { canvas, ctx } = makeSpriteCanvas(44, 58);
  const cx = 22;
  // Base pedestal
  fillGlossyRect(ctx, 5, 42, 34, 13, 5, '#4c1d95', '#2e1065', '#0f0720', 2);
  // Tapered obsidian obelisk spire
  const g = ctx.createLinearGradient(8, 6, 36, 46);
  g.addColorStop(0, '#581c87');
  g.addColorStop(0.5, '#3b0764');
  g.addColorStop(1, '#1e1b4b');
  ctx.beginPath();
  ctx.moveTo(cx, 5);
  ctx.lineTo(35, 18);
  ctx.lineTo(33, 45);
  ctx.lineTo(11, 45);
  ctx.lineTo(9, 18);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#0f0720';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Glowing amethyst-crimson rune eye
  const eyeG = ctx.createRadialGradient(cx, 25, 1.5, cx, 25, 10);
  eyeG.addColorStop(0, '#ffffff');
  eyeG.addColorStop(0.4, cracked ? '#fb923c' : '#e879f9');
  eyeG.addColorStop(1, cracked ? '#dc2626' : '#7e22ce');
  ctx.beginPath();
  ctx.moveTo(cx, 16);
  ctx.lineTo(cx + 8, 25);
  ctx.lineTo(cx, 34);
  ctx.lineTo(cx - 8, 25);
  ctx.closePath();
  ctx.fillStyle = eyeG;
  ctx.fill();
  ctx.strokeStyle = '#1e1b4b';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (cracked) {
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(14, 15); ctx.lineTo(20, 23); ctx.lineTo(16, 33); ctx.lineTo(25, 42);
    ctx.moveTo(30, 19); ctx.lineTo(24, 27); ctx.lineTo(31, 37);
    ctx.stroke();
  }
  drawGlossPill(ctx, 16, 15, 3.8, 1.6, -0.7, 0.55);
  return canvas;
}

function bakeAdventureMonster(kind, frameIdx = 0) {
  const { canvas, ctx } = makeSpriteCanvas(48, 56);
  const cx = 24;
  const f = frameIdx & 1;
  const bob = f === 0 ? -1.5 : 1.5;

  if (kind === 'pixie') {
    // Cornish Pixie: mischievous electric-blue winged imp!
    const wingY = f === 0 ? -4 : 3;
    for (const s of [-1, 1]) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx + s * 14, 24 + wingY, 9, 5, s * -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const bg = ctx.createRadialGradient(cx - 3, 24 + bob, 2, cx, 28 + bob, 14);
    bg.addColorStop(0, '#7dd3fc');
    bg.addColorStop(0.55, '#0284c7');
    bg.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#0c1f4a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, 32 + bob, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Pointed ears + mischievous grin
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 8, 22 + bob);
      ctx.lineTo(cx + s * 17, 16 + bob);
      ctx.lineTo(cx + s * 10, 27 + bob);
      ctx.closePath();
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx - 4, 27 + bob, 2.7, 0, Math.PI * 2);
    ctx.arc(cx + 4, 27 + bob, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx - 4, 27 + bob, 1.3, 0, Math.PI * 2);
    ctx.arc(cx + 4, 27 + bob, 1.3, 0, Math.PI * 2);
    ctx.fill();
    drawGlossPill(ctx, cx - 3, 22 + bob, 3.6, 1.6, -0.3, 0.7);
    return canvas;
  }

  if (kind === 'spider') {
    // Acromantula: glossy dark-emerald & charcoal Hogwarts giant spider!
    ctx.strokeStyle = '#142019';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      for (let leg = 0; leg < 3; leg++) {
        const lift = ((leg + f) & 1) ? -2.5 : 2.0;
        const y0 = 28 + leg * 4;
        ctx.beginPath();
        ctx.moveTo(cx + s * 8, y0);
        ctx.lineTo(cx + s * 17, y0 - 4 + lift);
        ctx.lineTo(cx + s * 21, y0 + 7 + lift);
        ctx.stroke();
      }
    }
    const sg = ctx.createRadialGradient(cx - 4, 26 + bob, 2, cx, 31 + bob, 14);
    sg.addColorStop(0, '#65a30d');
    sg.addColorStop(0.5, '#365314');
    sg.addColorStop(1, '#1a2e05');
    ctx.fillStyle = sg;
    ctx.strokeStyle = '#090d07';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, 32 + bob, 12.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 4 gleaming red-amber spider eyes
    ctx.fillStyle = '#ef4444';
    for (const [ex, ey, er] of [[-5, 31, 2.5], [5, 31, 2.5], [-2, 28, 1.8], [2, 28, 1.8]]) {
      ctx.beginPath();
      ctx.arc(cx + ex, ey + bob, er, 0, Math.PI * 2);
      ctx.fill();
    }
    drawGlossPill(ctx, cx - 4, 24 + bob, 4.2, 2.0, -0.4, 0.55);
    return canvas;
  }

  if (kind === 'ghost') {
    // Spectral Phantom Ghost (phases through soft crates!)
    const gg = ctx.createLinearGradient(cx, 12 + bob, cx, 48 + bob);
    gg.addColorStop(0, 'rgba(243, 232, 255, 0.95)');
    gg.addColorStop(0.55, 'rgba(192, 132, 252, 0.88)');
    gg.addColorStop(1, 'rgba(107, 33, 168, 0.72)');
    ctx.beginPath();
    ctx.arc(cx, 25 + bob, 13, Math.PI, 0);
    ctx.lineTo(cx + 13, 43 + bob);
    ctx.quadraticCurveTo(cx + 9, 47 + bob - f * 2, cx + 5, 42 + bob);
    ctx.quadraticCurveTo(cx, 48 + bob + f * 2, cx - 5, 42 + bob);
    ctx.quadraticCurveTo(cx - 9, 47 + bob - f * 2, cx - 13, 43 + bob);
    ctx.closePath();
    ctx.fillStyle = gg;
    ctx.fill();
    ctx.strokeStyle = '#581c87';
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.fillStyle = '#38f2ff';
    ctx.beginPath();
    ctx.ellipse(cx - 4.5, 25 + bob, 2.8, 3.6, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 4.5, 25 + bob, 2.8, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    drawGlossPill(ctx, cx - 4, 17 + bob, 4.4, 2.0, -0.35, 0.78);
    return canvas;
  }

  if (kind === 'bludger') {
    // Cursed Iron Quidditch Bludger orb with glowing fiery bands!
    const bg = ctx.createRadialGradient(cx - 5, 24 + bob, 2, cx, 30 + bob, 15);
    bg.addColorStop(0, '#fb923c');
    bg.addColorStop(0.45, '#9a3412');
    bg.addColorStop(0.85, '#3b150a');
    bg.addColorStop(1, '#180905');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#0f0503';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, 31 + bob, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Equatorial iron rivet ring + angry burning eyes
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(cx, 31 + bob, 13.2, 4.2, f === 0 ? 0.18 : -0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(cx - 8, 26 + bob); ctx.lineTo(cx - 2, 29 + bob); ctx.lineTo(cx - 7, 31 + bob); ctx.closePath();
    ctx.moveTo(cx + 8, 26 + bob); ctx.lineTo(cx + 2, 29 + bob); ctx.lineTo(cx + 7, 31 + bob); ctx.closePath();
    ctx.fill();
    drawGlossPill(ctx, cx - 5, 22 + bob, 4.2, 2.0, -0.5, 0.75);
    return canvas;
  }

  if (kind === 'deatheater') {
    // Death Eater Wizard in hooded cloak + silver skull mask + dark wand!
    const rg = ctx.createLinearGradient(cx, 14, cx, 48);
    rg.addColorStop(0, '#312e81');
    rg.addColorStop(0.6, '#1e1b4b');
    rg.addColorStop(1, '#090915');
    ctx.beginPath();
    ctx.moveTo(cx, 10 + bob);
    ctx.quadraticCurveTo(cx + 16, 18 + bob, cx + 15, 45);
    ctx.quadraticCurveTo(cx, 49, cx - 15, 45);
    ctx.quadraticCurveTo(cx - 16, 18 + bob, cx, 10 + bob);
    ctx.closePath();
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Silver Death Eater mask
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, 25 + bob, 8.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(cx - 3.2, 24 + bob, 2.0, 0, Math.PI * 2);
    ctx.arc(cx + 3.2, 24 + bob, 2.0, 0, Math.PI * 2);
    ctx.fill();
    // Dark wand spark
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + 10, 35 + bob);
    ctx.lineTo(cx + 19, 26 + bob + f * 2);
    ctx.stroke();
    return canvas;
  }

  // Boggart: heavy armored horned dark spirit!
  const bg = ctx.createRadialGradient(cx - 4, 24 + bob, 3, cx, 31 + bob, 16);
  bg.addColorStop(0, '#f472b6');
  bg.addColorStop(0.5, '#831843');
  bg.addColorStop(1, '#3b0764');
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#1f0724';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(cx, 32 + bob, 15, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Curved golden horns
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#713f12';
  ctx.lineWidth = 1.8;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 9, 20 + bob);
    ctx.lineTo(cx + s * 17, 11 + bob);
    ctx.lineTo(cx + s * 13, 24 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#38f2ff';
  ctx.beginPath();
  ctx.ellipse(cx - 5.5, 30 + bob, 3.3, 2.4, 0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + 5.5, 30 + bob, 3.3, 2.4, -0.2, 0, Math.PI * 2);
  ctx.fill();
  drawGlossPill(ctx, cx - 5, 22 + bob, 5, 2.2, -0.3, 0.65);
  return canvas;
}

// =========================================================================
// 6. PORTRAIT MOOD OVERLAY HELPERS (Zero ctx.filter — iOS Safari 60 FPS Safe!)
// =========================================================================

function drawStarSparkle(ctx, cx, cy, outerR, innerR, fill = '#fef08a', stroke = '#b45309') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = Math.max(1, outerR * 0.16);
    ctx.stroke();
  }
  ctx.restore();
}

function applyPortraitDesaturate(ctx, w, h) {
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      d[i] = Math.round((d[i] * 0.14 + lum * 0.86) * 0.85);
      d[i + 1] = Math.round((d[i + 1] * 0.14 + lum * 0.86) * 0.86);
      d[i + 2] = Math.round((d[i + 2] * 0.14 + lum * 0.86) * 0.90);
    }
    ctx.putImageData(imgData, 0, 0);
  } catch (_) {
    // Tainted canvas guard: safe translucent slate wash fallback
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(71, 85, 105, 0.52)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

const opaqueBBoxCache = new WeakMap();
let bboxScratchCanvas = null;
let bboxScratchCtx = null;

/**
 * Computes & caches the real opaque bounding box (alpha > threshold) of a loaded PNG once.
 * Eliminates inconsistent transparent top padding across portraits and solid map tiles.
 */
function measureOpaqueBBox(img, alphaThreshold = 16) {
  if (!img) return null;
  const cached = opaqueBBoxCache.get(img);
  if (cached) return cached;

  const natW = img.naturalWidth || img.width || 0;
  const natH = img.naturalHeight || img.height || 0;
  if (natW <= 0 || natH <= 0) return null;

  const fallback = { sx: 0, sy: 0, sw: natW, sh: natH, natW, natH };
  if (typeof document === 'undefined') {
    opaqueBBoxCache.set(img, fallback);
    return fallback;
  }

  try {
    if (!bboxScratchCanvas) {
      bboxScratchCanvas = document.createElement('canvas');
      bboxScratchCtx = bboxScratchCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!bboxScratchCtx) {
      opaqueBBoxCache.set(img, fallback);
      return fallback;
    }
    if (bboxScratchCanvas.width !== natW) bboxScratchCanvas.width = natW;
    if (bboxScratchCanvas.height !== natH) bboxScratchCanvas.height = natH;
    bboxScratchCtx.clearRect(0, 0, natW, natH);
    bboxScratchCtx.drawImage(img, 0, 0, natW, natH);
    const data = bboxScratchCtx.getImageData(0, 0, natW, natH).data;

    let minX = natW;
    let minY = natH;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < natH; y++) {
      const rowOffset = y * natW * 4;
      for (let x = 0; x < natW; x++) {
        if (data[rowOffset + x * 4 + 3] > alphaThreshold) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const result = maxX >= minX && maxY >= minY
      ? { sx: minX, sy: minY, sw: maxX - minX + 1, sh: maxY - minY + 1, natW, natH }
      : fallback;
    opaqueBBoxCache.set(img, result);
    return result;
  } catch (_) {
    opaqueBBoxCache.set(img, fallback);
    return fallback;
  }
}

function drawPortraitVictoryBackdrop(ctx, cw, ch) {
  const cx = cw * 0.5;
  const cy = ch * 0.48;
  const r = Math.min(cw, ch) * 0.52;
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
  g.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
  g.addColorStop(0.6, 'rgba(250, 204, 21, 0.24)');
  g.addColorStop(1, 'rgba(250, 204, 21, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPortraitVictoryStars(ctx, cw, ch) {
  const u = Math.min(cw, ch);
  drawStarSparkle(ctx, cw * 0.14, ch * 0.15, u * 0.105, u * 0.04, '#fef08a', '#b45309');
  drawStarSparkle(ctx, cw * 0.87, ch * 0.15, u * 0.09, u * 0.035, '#ffffff', '#d97706');
  drawStarSparkle(ctx, cw * 0.85, ch * 0.34, u * 0.052, u * 0.02, '#fde047', '#b45309');
}

// =========================================================================
// 7. SPRITE ATLAS CONTAINER (Option 5A Real PNGs + Pre-baked Canvas 2D Fallback)
// =========================================================================

export class BoomSpriteAtlas {
  constructor() {
    this.assets = assetLoader;
    this.themes = new Map();
    this.chars = new Map();
    this.mounts = new Map();
    this.items = new Map();
    this.bossFallbacks = new Map();
    this._pendingPortraits = new Map();
    this._pendingItemIcons = new Map();

    // Auto-redraw any portraits/icons rendered while Option 5A PNGs were still streaming in
    this.assets.onReady(() => {
      const portraits = Array.from(this._pendingPortraits.entries());
      this._pendingPortraits.clear();
      for (const [cv, req] of portraits) {
        if (cv && req) this.drawPortrait(cv, req.charId, req.mood);
      }
      const icons = Array.from(this._pendingItemIcons.entries());
      this._pendingItemIcons.clear();
      for (const [cv, kind] of icons) {
        if (cv && kind) this.drawItemIcon(cv, kind);
      }
    });

    // 20 Hogwarts Chibi Wizards Canvas 2D fallback sprites are lazy-baked on demand via getCharFallback(charId)
    // to avoid eagerly allocating 380 HiDPI canvases at startup when Option 5A PNGs are present!

    // Pre-bake 3 Glossy Mounts in all 4 directions x 2 animation frames!
    for (const mId of ['owl', 'broom', 'niffler']) {
      const mEntry = { down: [], up: [], left: [], right: [] };
      for (const dir of ['down', 'up', 'left', 'right']) {
        mEntry[dir].push(bakeMountSprite(mId, dir, 0));
        mEntry[dir].push(bakeMountSprite(mId, dir, 1));
      }
      this.mounts.set(mId, mEntry);
    }

    // Pre-bake Water Balloons (4 frames normal + 4 frames boss)
    this.bombs = [0, 1, 2, 3].map((f) => bakeWaterBalloon(false, f));
    this.bossBombs = [0, 1, 2, 3].map((f) => bakeWaterBalloon(true, f));

    // Pre-bake Bubble Trap Overlays (normal & urgent red)
    this.bubble = bakeBubbleTrap(false);
    this.bubbleUrgent = bakeBubbleTrap(true);

    // Pre-bake 11 Glossy Item Badges + Adventure Heart Potion!
    for (const kind of ['bomb', 'power', 'max_power', 'speed', 'kick', 'needle', 'dart', 'mount', 'glove', 'shield', 'remote']) {
      this.items.set(kind, bakeItemBadge(kind));
    }
    this.items.set('heart', bakeHeartItem());
    this.adventureMonsters = new Map();
    this.adventureTotems = null;

    // Pre-bake 8-frame silky brass conveyors & 4-frame Floo portals
    this.conveyors = {
      r: Array.from({ length: 8 }, (_, f) => bakeConveyorFrame('r', f)),
      l: Array.from({ length: 8 }, (_, f) => bakeConveyorFrame('l', f)),
      u: Array.from({ length: 8 }, (_, f) => bakeConveyorFrame('u', f)),
      d: Array.from({ length: 8 }, (_, f) => bakeConveyorFrame('d', f))
    };
    this.flooA = [0, 1, 2, 3].map((f) => bakeFlooFrame('A', f));
    this.flooB = [0, 1, 2, 3].map((f) => bakeFlooFrame('B', f));
    this.sudden = bakeSuddenBlock();
    this.iceFloor = bakeIceFloorTile();
    this.walls = {
      reinforced: bakeReinforcedWall(false),
      reinforcedCracked: bakeReinforcedWall(true),
      explosive: bakeExplosiveBarrel(),
      ice: bakeIceWall(),
      magic: bakeMagicWall(),
      bumper: bakeBumperWall()
    };

    // All 4 Hogwarts Bosses (basilisk, dementor, horntail, voldemort) are lazy-baked on demand
    // via getBossFallback(bossId, enraged, frame) to keep startup canvas allocations <= 95!
  }

  get bossNormal() {
    return this.getBossFallbackFrames('basilisk', false);
  }

  get bossEnraged() {
    return this.getBossFallbackFrames('basilisk', true);
  }

  getBossFallbackFrames(bossId = 'basilisk', enraged = false) {
    const safeId = Object.hasOwn(BOSS_BAKERS, bossId) ? bossId : 'basilisk';
    const isEnraged = Boolean(enraged);
    const key = `${safeId}:${isEnraged ? 'enraged' : 'normal'}`;
    let frames = this.bossFallbacks.get(key);
    if (frames) return frames;
    const baker = BOSS_BAKERS[safeId] || bakeBossBasilisk;
    frames = [0, 1, 2, 3].map((f) => baker(isEnraged, f));
    this.bossFallbacks.set(key, frames);
    return frames;
  }

  getBossFallback(bossId = 'basilisk', enraged = false, frame = 0) {
    const frames = this.getBossFallbackFrames(bossId, enraged);
    const idx = ((Math.floor(frame) % frames.length) + frames.length) % frames.length;
    return frames[idx];
  }

  getAdventureMonster(kind = 'pixie', frame = 0) {
    const safeKind = kind || 'pixie';
    let frames = this.adventureMonsters.get(safeKind);
    if (!frames) {
      frames = [bakeAdventureMonster(safeKind, 0), bakeAdventureMonster(safeKind, 1)];
      this.adventureMonsters.set(safeKind, frames);
    }
    return frames[Math.floor(frame) & 1];
  }

  getAdventureTotem(cracked = false) {
    if (!this.adventureTotems) {
      this.adventureTotems = { normal: bakeDarkTotem(false), cracked: bakeDarkTotem(true) };
    }
    return cracked ? this.adventureTotems.cracked : this.adventureTotems.normal;
  }

  ensureAssetsLoaded() {
    return this.assets.ready;
  }

  loadAssets() {
    return this.assets.ready;
  }

  getAsset(key) {
    return this.assets.get(key);
  }

  getAssetMeta(key) {
    return this.assets.getMeta(key);
  }

  getOpaqueBBox(img) {
    return measureOpaqueBBox(img);
  }

  isAssetsReady() {
    return this.assets.isReady();
  }

  onAssetsReady(cb) {
    return this.assets.onReady(cb);
  }

  onAssetsUpdate(cb) {
    return this.assets.onUpdate ? this.assets.onUpdate(cb) : () => {};
  }

  ensureCharPreview(charId) {
    return ensureCharPreview(charId);
  }

  getCharFallback(charId) {
    const def = CHAR_BY_ID[charId] || CHAR_BY_ID.harry || CHARACTERS[0];
    const safeId = def ? def.id : 'harry';
    let entry = this.chars.get(safeId);
    if (entry) return entry;
    entry = { down: [], up: [], left: [], right: [], trapped: [], victory: null };
    for (const dir of ['down', 'up', 'left', 'right']) {
      for (let f = 0; f < 4; f++) {
        entry[dir].push(bakeWizardSprite(def, dir, f, 'normal'));
      }
    }
    entry.trapped.push(bakeWizardSprite(def, 'down', 0, 'trapped'));
    entry.trapped.push(bakeWizardSprite(def, 'down', 1, 'trapped'));
    entry.victory = bakeWizardSprite(def, 'down', 0, 'victory');
    this.chars.set(safeId, entry);
    return entry;
  }

  getThemeTiles(map) {
    let entry = this.themes.get(map.theme);
    if (entry) return entry;
    entry = {
      solid: bakeSolidTile(map.theme),
      soft: bakeSoftTile(map.theme, false),
      softAlt: bakeSoftTile(map.theme, true),
      bush: bakeBushTile()
    };
    this.themes.set(map.theme, entry);
    return entry;
  }

  /**
   * Draw a crisp Option 5A portrait (`char.${charId}.portrait`, `char.${charId}.victory` when
   * `mood === 'victory'`, or panicked `char.${charId}.trapped` head+shoulders crop when
   * `mood === 'trapped'`) using cached real opaque bounding boxes so all 6 wizards align
   * uniformly at crown & eye level (no low-sitting Hermione, NO double bubble on canvas!).
   */
  drawPortrait(targetCanvas, charId, mood = 'normal') {
    if (!targetCanvas) return;
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;

    const cw = targetCanvas.width;
    const ch = targetCanvas.height;
    const safeId = CHAR_BY_ID[charId] ? charId : 'harry';
    const isTrapped = mood === 'trapped';
    const isVictory = mood === 'victory';
    const trappedPng = isTrapped ? this.assets.get(`char.${safeId}.trapped`) : null;
    const victoryPng = isVictory ? this.assets.get(`char.${safeId}.victory`) : null;
    const portraitPng = this.assets.get(`char.${safeId}.portrait`);
    const png = trappedPng || victoryPng || portraitPng;

    ctx.clearRect(0, 0, cw, ch);

    if (!png && !this.assets.isReady()) {
      // Wait for Option 5A PNGs instead of eagerly baking 20 x 19 = 380 Canvas 2D fallbacks at startup
      this._pendingPortraits.set(targetCanvas, { charId: safeId, mood });
      return;
    }
    this._pendingPortraits.delete(targetCanvas);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (isVictory) {
      drawPortraitVictoryBackdrop(ctx, cw, ch);
    }

    if (png) {
      const bbox = measureOpaqueBBox(png);
      const natW = png.naturalWidth || 128;
      const natH = png.naturalHeight || 128;
      const sx = bbox ? bbox.sx : 0;
      const sy = bbox ? bbox.sy : 0;
      const sw = bbox ? bbox.sw : natW;
      // When trapped, crop the panicked head + frantic raised hands + shoulders (top ~74% of opaque body)
      const sh = trappedPng && bbox
        ? Math.max(1, Math.round(bbox.sh * 0.74))
        : (bbox ? bbox.sh : natH);

      if (isTrapped) {
        const maxW = cw * 0.90;
        const maxH = ch * 0.76;
        const scale = Math.min(maxW / sw, maxH / sh);
        const drawW = sw * scale;
        const drawH = sh * scale;
        const dx = (cw - drawW) * 0.5;
        const dy = (ch - drawH) * 0.48;
        ctx.drawImage(png, sx, sy, sw, sh, dx, dy, drawW, drawH);
      } else if (victoryPng) {
        // Fit full joyful victory pose + raised wand/stars prominently by opaque bbox
        const maxW = cw * 0.95;
        const maxH = ch * 0.93;
        const scale = Math.min(maxW / sw, maxH / sh);
        const drawW = sw * scale;
        const drawH = sh * scale;
        const dx = (cw - drawW) * 0.5;
        const dy = ch * 0.04 + (maxH - drawH) * 0.45;
        ctx.drawImage(png, sx, sy, sw, sh, dx, dy, drawW, drawH);
      } else {
        // Horizontal edge bleed (1.16) applies ONLY to bushy-hair portraits (Hermione & Bellatrix)
        // so Dobby's wide ears and McGonagall's pointed hat brim stay 100% unclipped!
        const isBushyHair = safeId === 'hermione' || safeId === 'bellatrix';
        const isWideFeature = safeId === 'dobby' || safeId === 'mcgonagall';
        const maxW = cw * (isBushyHair ? 1.16 : isWideFeature ? 0.96 : 1.0);
        const maxH = ch * 0.90;
        const scale = Math.min(maxW / sw, maxH / sh);
        const drawW = sw * scale;
        const drawH = sh * scale;
        const dx = (cw - drawW) * 0.5;
        // Aligns crown + eye line uniformly across all 20 wizards
        const dy = ch * (isBushyHair ? 0.08 : 0.06) + (maxH - drawH) * 0.42;
        ctx.drawImage(png, sx, sy, sw, sh, dx, dy, drawW, drawH);
      }
    } else {
      const cEntry = this.getCharFallback(safeId);
      const sprite = isVictory
        ? cEntry.victory
        : isTrapped
          ? cEntry.trapped[0]
          : cEntry.down[0];
      const pad = isTrapped ? 0.84 : 1.0;
      const dw = cw * pad;
      const dh = ch * pad;
      ctx.drawImage(sprite, (cw - dw) * 0.5, (ch - dh) * 0.5, dw, dh);
    }

    if (mood === 'ko' || mood === 'dead') {
      applyPortraitDesaturate(ctx, cw, ch);
    } else if (isVictory) {
      drawPortraitVictoryStars(ctx, cw, ch);
    }
    // Note: mood === 'trapped' intentionally draws NO canvas bubble so CSS .bubble-trap-overlay is the sole crystal sphere!
  }

  /**
   * Draw a crisp Option 5A item icon (`item.${itemKind}` PNG or procedural fallback) into a target canvas.
   */
  drawItemIcon(targetCanvas, itemKind) {
    if (!targetCanvas) return;
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;

    const cw = targetCanvas.width;
    const ch = targetCanvas.height;
    const png = this.assets.get(`item.${itemKind}`);

    if (!png && !this.assets.isReady()) {
      this._pendingItemIcons.set(targetCanvas, itemKind);
    } else {
      this._pendingItemIcons.delete(targetCanvas);
    }

    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (png) {
      const pad = 0.88;
      const size = Math.min(cw, ch) * pad;
      ctx.drawImage(png, (cw - size) * 0.5, (ch - size) * 0.5, size, size);
      return;
    }

    const sprite = this.items.get(itemKind);
    if (!sprite) return;
    ctx.drawImage(sprite, 0, 0, cw, ch);
  }

  /**
   * Render a crisp live miniature thumbnail of ANY Hogwarts map (15x13 classic OR 31x25 Mega!),
   * including all 8 Hogwarts themes and all 5 new tactical wall types + Ice Floor!
   */
  drawMapThumbnail(targetCanvas, map) {
    if (!targetCanvas || !map) return;
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    const gw = map.width || GRID_W;
    const gh = map.height || GRID_H;
    const midX = Math.floor(gw / 2);
    const midY = Math.floor(gh / 2);
    const tw = w / gw;
    const th = h / gh;
    const isMega = gw > GRID_W || gh > GRID_H;
    const padBlock = isMega ? Math.min(0.6, tw * 0.1) : 1.0;
    const padSoft = isMega ? Math.min(0.7, tw * 0.14) : 1.5;

    ctx.clearRect(0, 0, w, h);

    const theme = map.theme || 'village';
    const isVillage = theme === 'village';
    const isHogsmeade = theme === 'hogsmeade';
    const isForest = theme === 'forest';
    const isStadium = theme === 'stadium';
    const isMaze = theme === 'maze';

    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const t = map.baseGrid[y * gw + x];
        const isLane = (x === midX || y === midY);
        const alt = (x + y) & 1;

        if (isVillage) {
          ctx.fillStyle = isLane
            ? (alt ? '#f1e5c4' : '#e8d8b0')
            : (alt ? '#6cc53f' : '#5cb434');
        } else if (isHogsmeade) {
          ctx.fillStyle = isLane
            ? (alt ? '#cbd5e1' : '#b8c8db')
            : (alt ? '#e8f5ff' : '#d6ebff');
        } else if (isForest) {
          ctx.fillStyle = isLane
            ? (alt ? '#8c7a5b' : '#7a694c')
            : (alt ? '#4a8552' : '#3d7446');
        } else if (isStadium) {
          // Iconic mowed vertical Quidditch pitch stripes!
          ctx.fillStyle = (x & 1) ? '#62c842' : '#4fb232';
        } else if (isMaze) {
          const inSanctuary = Math.abs(x - midX) <= 2 && Math.abs(y - midY) <= 1;
          ctx.fillStyle = inSanctuary
            ? (alt ? '#6c9888' : '#5f8b7b')
            : isLane
              ? (alt ? '#588270' : '#4d7665')
              : (alt ? '#3f6d5a' : '#345e4d');
        } else {
          ctx.fillStyle = isLane
            ? (alt ? map.palette.laneA : map.palette.laneB)
            : (alt ? map.palette.floorA : map.palette.floorB);
        }
        ctx.fillRect(x * tw, y * th, Math.ceil(tw), Math.ceil(th));

        // Slippery crystal Ice Floor (~)
        if (t === TILE.ICE_FLOOR) {
          ctx.fillStyle = alt ? '#bae6fd' : '#7dd3fc';
          ctx.fillRect(x * tw, y * th, Math.ceil(tw), Math.ceil(th));
          ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.fillRect(x * tw + 0.5, y * th + 0.5, Math.max(1, tw * 0.45), Math.max(1, th * 0.35));
          continue;
        }

        if (t === TILE.SOLID) {
          if (isVillage) {
            if (y === 0 || y === gh - 1) ctx.fillStyle = '#15803d';
            else if ((x <= 1 || x >= gw - 2) && (y <= 1 || y >= gh - 2)) ctx.fillStyle = '#dc2626';
            else if (y < midY && (x <= 1 || x >= gw - 2)) ctx.fillStyle = '#2563eb';
            else if (y > midY && (x <= 1 || x >= gw - 2)) ctx.fillStyle = '#facc15';
            else ctx.fillStyle = y < midY ? '#facc15' : '#2563eb';
          } else if (isHogsmeade) {
            ctx.fillStyle = (y <= 1 || y >= gh - 2) ? '#0f766e' : (((x + y) & 1) ? '#2563eb' : '#b45309');
          } else if (isForest) {
            ctx.fillStyle = '#154d38';
          } else if (isStadium) {
            const isHoop = (y === 3 || y === 10 || y === gh - 4 || y === gh - 11) && (x === 3 || x === 10 || x === gw - 4 || x === gw - 11);
            ctx.fillStyle = isHoop ? '#facc15' : '#b91c1c';
          } else if (isMaze) {
            ctx.fillStyle = '#193d30';
          } else {
            ctx.fillStyle = map.palette.solidTop;
          }
          ctx.fillRect(x * tw + padBlock, y * th + padBlock * 0.5, Math.max(1.5, tw - padBlock * 2), Math.max(1.5, th - padBlock));
          // Subtle bottom depth lip for crisp jewel-like miniature tiles
          if (th >= 3.5) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
            ctx.fillRect(x * tw + padBlock, (y + 1) * th - Math.max(1, th * 0.22), Math.max(1.5, tw - padBlock * 2), Math.max(1, th * 0.18));
          }
        } else if (t === TILE.SOFT) {
          ctx.fillStyle = map.palette.softTop;
          ctx.fillRect(x * tw + padSoft, y * th + padSoft, Math.max(1.2, tw - padSoft * 2), Math.max(1.2, th - padSoft * 2));
        } else if (t === TILE.SOFT_ALT) {
          ctx.fillStyle = map.palette.altTop;
          ctx.fillRect(x * tw + padSoft, y * th + padSoft, Math.max(1.2, tw - padSoft * 2), Math.max(1.2, th - padSoft * 2));
        } else if (t === TILE.BUSH) {
          ctx.fillStyle = map.palette.bushTop;
          ctx.beginPath();
          ctx.arc((x + 0.5) * tw, (y + 0.5) * th, Math.min(tw, th) * 0.44, 0, Math.PI * 2);
          ctx.fill();
        } else if (t >= TILE.CONV_R && t <= TILE.CONV_D) {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(x * tw + padBlock, y * th + padBlock, Math.max(1.4, tw - padBlock * 2), Math.max(1.4, th - padBlock * 2));
        } else if (t === TILE.FLOO_A || t === TILE.FLOO_B) {
          ctx.fillStyle = t === TILE.FLOO_A ? '#34d399' : '#c084fc';
          ctx.beginPath();
          ctx.arc((x + 0.5) * tw, (y + 0.5) * th, Math.min(tw, th) * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else if (t === TILE.REINFORCED || t === TILE.REINFORCED_CRACKED) {
          ctx.fillStyle = t === TILE.REINFORCED ? '#64748b' : '#475569';
          ctx.fillRect(x * tw + padBlock * 0.6, y * th + padBlock * 0.6, Math.max(1.6, tw - padBlock * 1.2), Math.max(1.6, th - padBlock * 1.2));
          ctx.fillStyle = t === TILE.REINFORCED ? '#facc15' : '#fb923c';
          ctx.fillRect(x * tw + tw * 0.28, y * th + th * 0.28, Math.max(1.1, tw * 0.44), Math.max(1.1, th * 0.44));
        } else if (t === TILE.EXPLOSIVE) {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(x * tw + padBlock * 0.7, y * th + padBlock * 0.7, Math.max(1.6, tw - padBlock * 1.4), Math.max(1.6, th - padBlock * 1.4));
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc((x + 0.5) * tw, (y + 0.5) * th, Math.max(0.9, Math.min(tw, th) * 0.25), 0, Math.PI * 2);
          ctx.fill();
        } else if (t === TILE.ICE_WALL) {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x * tw + padBlock * 0.5, y * th + padBlock * 0.5, Math.max(1.6, tw - padBlock), Math.max(1.6, th - padBlock));
          ctx.fillStyle = '#f0f9ff';
          ctx.fillRect(x * tw + padBlock, y * th + padBlock, Math.max(1.2, tw * 0.45), Math.max(1.0, th * 0.35));
        } else if (t === TILE.MAGIC_WALL) {
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(x * tw + padBlock * 0.6, y * th + padBlock * 0.6, Math.max(1.6, tw - padBlock * 1.2), Math.max(1.6, th - padBlock * 1.2));
          ctx.fillStyle = '#38f2ff';
          ctx.fillRect(x * tw + tw * 0.24, y * th + th * 0.24, Math.max(1.2, tw * 0.52), Math.max(1.2, th * 0.52));
        } else if (t === TILE.BUMPER) {
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.arc((x + 0.5) * tw, (y + 0.5) * th, Math.min(tw, th) * 0.48, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc((x + 0.5) * tw, (y + 0.5) * th, Math.min(tw, th) * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (isVillage) {
      // Crisp miniature gray stone curb accent along the crossroad
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(midX * tw, 0); ctx.lineTo(midX * tw, midY * th); ctx.lineTo(0, midY * th);
      ctx.moveTo((midX + 1) * tw, 0); ctx.lineTo((midX + 1) * tw, midY * th); ctx.lineTo(w, midY * th);
      ctx.moveTo(0, (midY + 1) * th); ctx.lineTo(midX * tw, (midY + 1) * th); ctx.lineTo(midX * tw, h);
      ctx.moveTo(w, (midY + 1) * th); ctx.lineTo((midX + 1) * tw, (midY + 1) * th); ctx.lineTo((midX + 1) * tw, h);
      ctx.stroke();
    } else if (isStadium) {
      // Crisp miniature white Quidditch pitch lines & center circle!
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1;
      ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
      ctx.beginPath();
      ctx.moveTo(w * 0.5, 1.5); ctx.lineTo(w * 0.5, h - 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.14, 0, Math.PI * 2);
      ctx.stroke();
    } else if (isMaze && map.cupPos) {
      // Radiant Triwizard Cup cyan-silver emblem at center of the maze!
      const cx = (map.cupPos.x + 0.5) * tw;
      const cy = (map.cupPos.y + 0.5) * th;
      const cg = ctx.createRadialGradient(cx, cy, 1, cx, cy, tw * 2.8);
      cg.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
      cg.addColorStop(0.45, 'rgba(56, 242, 255, 0.65)');
      cg.addColorStop(1, 'rgba(56, 242, 255, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, tw * 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2.2, tw * 0.75), 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'greathall') {
      const crest = this.assets.get('tile.greathall.medallion');
      if (crest) {
        ctx.save();
        ctx.globalAlpha = 0.62;
        const sz = Math.min(w, h) * (isMega ? 0.36 : 0.34);
        ctx.drawImage(crest, (midX + 0.5) * tw - sz * 0.5, (midY + 0.5) * th - sz * 0.5, sz, sz);
        ctx.restore();
      } else {
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.arc((midX + 0.5) * tw, (midY + 0.5) * th, tw * 1.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Crisp subtle inner edge bevel so every tactical miniature pops cleanly inside dark cards
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.75, 0.75, w - 1.5, h - 1.5);
  }
}

let sharedDefaultAtlas = null;

export function createSpriteAtlas() {
  return new BoomSpriteAtlas();
}

export function drawPortrait(targetCanvas, charId, mood = 'normal') {
  if (!sharedDefaultAtlas) sharedDefaultAtlas = new BoomSpriteAtlas();
  sharedDefaultAtlas.drawPortrait(targetCanvas, charId, mood);
}

export { ensureAssetsLoaded, TILE_PX, TOP_PAD, CANVAS_W, CANVAS_H };
