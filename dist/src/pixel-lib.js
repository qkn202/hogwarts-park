// HOGWARTS BOOM ONLINE — Glossy 2D Cartoon Drawing Primitives (Boom Online 2007 / Rodumani Style)

export const SPRITE_SCALE = 2; // 2x supersampled offscreen sprites for razor-sharp Retina cartoon art!

export function parseHex(hex) {
  const s = hex.startsWith('#') ? hex.slice(1) : hex;
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  const n = parseInt(full.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function shadeColor(hex, factor = 0.72) {
  const [r, g, b] = parseHex(hex);
  // Subtle cool hue-shift on shadows (classic Korean glossy cartoon look!)
  const shiftB = factor < 1 ? (1 - factor) * 24 : 0;
  const shiftR = factor > 1 ? (factor - 1) * 18 : 0;
  return rgbToHex(r * factor + shiftR, g * factor, b * factor + shiftB);
}

export function mixColor(hexA, hexB, t = 0.5) {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

export function makeSpriteCanvas(w, h, scale = SPRITE_SCALE) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return { canvas, ctx, w, h, scale };
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function fillGlossyRect(ctx, x, y, w, h, r, topCol, botCol, strokeCol, lw = 2) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, topCol);
  g.addColorStop(1, botCol);
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = g;
  ctx.fill();
  if (strokeCol && lw > 0) {
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function drawGlossPill(ctx, cx, cy, rx, ry, angle = -0.45, alpha = 0.85) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawSoftShadow(ctx, cx, cy, rx, ry, alpha = 0.25) {
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, rx * 0.15, cx, cy, rx);
  g.addColorStop(0, `rgba(15, 28, 56, ${alpha})`);
  g.addColorStop(0.7, `rgba(15, 28, 56, ${alpha * 0.65})`);
  g.addColorStop(1, 'rgba(15, 28, 56, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
