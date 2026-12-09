// HOGWARTS BOOM ONLINE — Option 5A AI-Artist 60 FPS Renderer (Classic 15x13 + Mega 31x25 Follow-Camera, 20 Wizards, 4 Bosses, Ultimates, Parabolic Throws, Quick Emotes, Replicated Cosmetics & Reduced Motion, v17.4)
import {
  GRID_W,
  GRID_H,
  MEGA_GRID_W,
  MEGA_GRID_H,
  TILE_PX,
  TOP_PAD,
  ARENA_H,
  CANVAS_W,
  CANVAS_H,
  TILE,
  BOSS_BY_ID,
  EMOTE_BY_ID
} from '../shared/catalog.mjs';
import {
  BALLOON_SKIN_BY_ID,
  TRAIL_SKIN_BY_ID
} from '../shared/store-catalog.mjs';
import { BoomSpriteAtlas } from './boom-sprites.js';
import {
  SPRITE_SCALE,
  makeSpriteCanvas,
  fillGlossyRect,
  drawSoftShadow,
  drawGlossPill,
  roundRectPath,
  parseHex
} from './pixel-lib.js';

const SPLASH_MAX_T = 0.48;
const WET_FLOOR_DURATION = 0.75;
const MAX_DEBRIS = 96;
const MAX_SHOCKWAVES = 32;
const MAX_FLOO_VORTICES = 12;
const MAX_ULT_EFFECTS = 28;
const MAX_PARTICLES = 320;
const DROP_ANIM_DURATION = 0.18;
const BOMB_SPAWN_DURATION = 0.18;
const WALL_CRACK_DURATION = 0.38;
const MAGIC_PASS_DURATION = 0.44;
const BUMPER_BOUNCE_DURATION = 0.42;
const EMOTE_DURATION = 2.5;
const MAX_FLOOR_CACHE = 3;
const HOGWARTS_CONFETTI = Object.freeze(['#dc2626', '#facc15', '#2563eb', '#16a34a']);

const EMOTE_SHORT_LABELS = Object.freeze({
  sos: 'CỨU!',
  haha: 'HAHA!',
  warn: 'CHẠY!',
  gg: 'ĐỈNH!'
});

function hexToRgba(hex, alpha = 1) {
  const [r, g, b] = parseHex(typeof hex === 'string' && hex.startsWith('#') ? hex : '#a855f7');
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isTelegraphSolidTile(t) {
  return (
    t === TILE.SOLID ||
    t === TILE.SOFT ||
    t === TILE.SOFT_ALT ||
    t === TILE.SUDDEN ||
    t === TILE.REINFORCED ||
    t === TILE.REINFORCED_CRACKED ||
    t === TILE.EXPLOSIVE ||
    t === TILE.ICE_WALL ||
    t === TILE.BUMPER
  );
}

// Per-character front-view (dir === 'down') wand/umbrella/accessory tip offsets relative to player feet center
const FRONT_WAND_OFFSETS = Object.freeze({
  harry: { x: -11, y: -15 },
  hermione: { x: -11, y: -15 },
  ron: { x: -14, y: -14 },
  draco: { x: 11, y: -18 },
  luna: { x: -12, y: -14 },
  hagrid: { x: 15, y: -26 },
  neville: { x: 14, y: -21 },
  ginny: { x: -12, y: -15 },
  cedric: { x: -11, y: -15 },
  cho: { x: -11, y: -15 },
  fred: { x: -6, y: -7 },
  george: { x: -11, y: -15 },
  dumbledore: { x: -17, y: -24 },
  snape: { x: -11, y: -15 },
  mcgonagall: { x: -12, y: -16 },
  dobby: { x: 13, y: -16 },
  sirius: { x: -12, y: -15 },
  tonks: { x: -12, y: -15 },
  bellatrix: { x: -13, y: -16 },
  newt: { x: -12, y: -15 }
});

// Tight opaque crop for tile.village.fence (160x48 -> bbox 29,1..130,48) so pickets tile seamlessly edge-to-edge!
const FENCE_CROP = Object.freeze({ sx: 29, sy: 1, sw: 101, sh: 47 });
// Tight opaque crop for tile.hogsmeade.fence (160x54 -> bbox 38,1..122,54) removing transparent side/top margins!
const HOGSMEADE_FENCE_CROP = Object.freeze({ sx: 38, sy: 1, sw: 84, sh: 53 });
// Tight full-outline crop for tile.village.bush1 (86x88 -> bbox 1,46..84,88) keeping crisp dark outline on all 4 sides!
const HEDGE_CROP = Object.freeze({ sx: 0, sy: 44, sw: 86, sh: 44 });

const PICKUP_LABELS = Object.freeze({
  bomb: { text: '+1 BÓNG!', color: '#38bdf8' },
  power: { text: '+1 TIA!', color: '#fde047' },
  max_power: { text: 'MAX TIA!', color: '#fb7185' },
  speed: { text: '+TỐC!', color: '#4ade80' },
  kick: { text: 'ĐÁ BOM!', color: '#fb923c' },
  needle: { text: '+1 KIM!', color: '#f472b6' },
  dart: { text: '+1 TIÊU!', color: '#c084fc' },
  mount: { text: 'THÚ CƯỠI!', color: '#fde047' },
  glove: { text: 'GĂNG NÉM!', color: '#f59e0b' },
  shield: { text: '+KHIÊN PHÉP!', color: '#22d3ee' },
  remote: { text: '+3 BOM NỔ!', color: '#e879f9' },
  heart: { text: '+1 TIM ❤️!', color: '#fb7185' }
});

/**
 * Deterministic spatial hash so Online and Offline render identical houses, trees, crates & bushes at every (x, y).
 */
function tileHash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function isRoadTile(map, x, y, gridW = GRID_W, gridH = GRID_H) {
  if (x < 0 || x >= gridW || y < 0 || y >= gridH) return false;
  if (map.theme === 'stadium') return false;
  const midX = Math.floor(gridW / 2);
  const midY = Math.floor(gridH / 2);
  return x === midX || y === midY;
}

function isVerticalObstacleTile(t) {
  return (
    t === TILE.SOLID ||
    t === TILE.SOFT ||
    t === TILE.SOFT_ALT ||
    t === TILE.BUSH ||
    t === TILE.SUDDEN ||
    t === TILE.REINFORCED ||
    t === TILE.REINFORCED_CRACKED ||
    t === TILE.EXPLOSIVE ||
    t === TILE.ICE_WALL ||
    t === TILE.MAGIC_WALL ||
    t === TILE.BUMPER
  );
}

function isStadiumHoopPos(x, y, gridW, gridH) {
  return (
    (y === 3 || y === 10 || y === gridH - 4 || y === gridH - 11) &&
    (x === 3 || x === 10 || x === gridW - 4 || x === gridW - 11)
  );
}

/**
 * Automatically traces every boundary between road tiles (`isRoad`) and non-road tiles (`!isRoad`)
 * into continuous polylines (extending vertical road entrances smoothly into TOP_PAD)
 * and renders Boom 5A 3D raised stone curbs (Village stone OR Hogsmeade snow-dusted stone)
 * with rounded outer corners and individual stone slab joints!
 */
function drawRaisedRoadCurbs(ctx, map, gridW = GRID_W, gridH = GRID_H, style = 'village') {
  const isRoad = (x, y) => {
    if (x < 0 || x >= gridW) return false;
    if (y < 0) return isRoadTile(map, x, 0, gridW, gridH); // Extend top road opening through TOP_PAD!
    if (y >= gridH) return false;
    return isRoadTile(map, x, y, gridW, gridH);
  };

  const toPxX = (vx) => vx * TILE_PX;
  const toPxY = (vy) => (vy < 0 ? 0 : TOP_PAD + vy * TILE_PX);

  // Collect directed boundary edges with non-road on the LEFT of travel
  const adj = new Map();
  const inDeg = new Map();
  const vKey = (vx, vy) => `${vx},${vy}`;
  const addEdge = (x1, y1, x2, y2) => {
    const k1 = vKey(x1, y1);
    const k2 = vKey(x2, y2);
    if (!adj.has(k1)) adj.set(k1, []);
    adj.get(k1).push({ x1, y1, x2, y2, k2, used: false });
    inDeg.set(k2, (inDeg.get(k2) || 0) + 1);
  };

  for (let y = -1; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      if (isRoad(x, y)) continue;
      if (y < gridH - 1 && isRoad(x, y + 1)) addEdge(x, y + 1, x + 1, y + 1);
      if (y > 0 && isRoad(x, y - 1)) addEdge(x + 1, y, x, y);
      if (x < gridW - 1 && isRoad(x + 1, y)) addEdge(x + 1, y + 1, x + 1, y);
      if (x > 0 && isRoad(x - 1, y)) addEdge(x, y, x, y + 1);
    }
  }

  // Chain edges into open polylines / closed loops and simplify collinear runs
  const polylines = [];
  const traceFrom = (startKey) => {
    const list = adj.get(startKey);
    if (!list) return;
    for (const edge of list) {
      if (edge.used) continue;
      const pts = [{ x: toPxX(edge.x1), y: toPxY(edge.y1) }];
      let cur = edge;
      while (cur && !cur.used) {
        cur.used = true;
        pts.push({ x: toPxX(cur.x2), y: toPxY(cur.y2) });
        const nextList = adj.get(cur.k2);
        cur = nextList ? nextList.find((e) => !e.used) : null;
      }
      if (pts.length >= 2) {
        const simplified = [pts[0]];
        for (let i = 1; i < pts.length - 1; i++) {
          const prev = simplified[simplified.length - 1];
          const mid = pts[i];
          const next = pts[i + 1];
          const colX = prev.x === mid.x && mid.x === next.x;
          const colY = prev.y === mid.y && mid.y === next.y;
          if (!colX && !colY) simplified.push(mid);
        }
        simplified.push(pts[pts.length - 1]);
        polylines.push(simplified);
      }
    }
  };

  // Start from open-chain heads first (in-degree === 0) so each quadrant curb traces cleanly start-to-end
  for (const k of adj.keys()) {
    if (!inDeg.has(k)) traceFrom(k);
  }
  for (const k of adj.keys()) {
    traceFrom(k);
  }

  const cornerRadius = 7.5;
  const traceRoundedPath = (pts, offsetX = 0, offsetY = 0) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x + offsetX, pts[0].y + offsetY);
    for (let i = 1; i < pts.length - 1; i++) {
      ctx.arcTo(
        pts[i].x + offsetX,
        pts[i].y + offsetY,
        pts[i + 1].x + offsetX,
        pts[i + 1].y + offsetY,
        cornerRadius
      );
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x + offsetX, last.y + offsetY);
  };

  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  const isSnow = style === 'hogsmeade';
  const outlineCol = isSnow ? '#476282' : '#475569';
  const sideCol = isSnow ? '#93b4d4' : '#94a3b8';
  const topCol = isSnow ? '#f0f9ff' : '#e2e8f0';
  const jointCol = isSnow ? 'rgba(71, 98, 130, 0.44)' : 'rgba(71, 85, 105, 0.52)';

  for (const pts of polylines) {
    // 1. Soft ambient curb shadow onto the stone avenue
    traceRoundedPath(pts, 0, 2.2);
    ctx.strokeStyle = isSnow ? 'rgba(30, 58, 95, 0.18)' : 'rgba(30, 41, 59, 0.22)';
    ctx.lineWidth = 9.0;
    ctx.stroke();

    // 2. Crisp outer dark slate outline
    traceRoundedPath(pts, 0, 0);
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 8.4;
    ctx.stroke();

    // 3. Lower 3D shaded curb wall
    traceRoundedPath(pts, 0, 0.5);
    ctx.strokeStyle = sideCol;
    ctx.lineWidth = 6.0;
    ctx.stroke();

    // 4. Raised bright sunlit / snow-dusted top stone face
    traceRoundedPath(pts, 0, -1.0);
    ctx.strokeStyle = topCol;
    ctx.lineWidth = 4.0;
    ctx.stroke();

    // 5. Crisp white bevel highlight along the top ridge
    traceRoundedPath(pts, 0, -2.0);
    ctx.strokeStyle = isSnow ? 'rgba(255, 255, 255, 0.94)' : 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // 6. Individual stone curb slab mortar joints (~3 blocks per 40px tile, matching Option 5A mockup!)
    ctx.strokeStyle = jointCol;
    ctx.lineWidth = 1.1;
    const step = TILE_PX / 3;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < step * 1.4) continue;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      for (let d = step; d < len - cornerRadius; d += step) {
        if (i > 0 && d < cornerRadius + 2) continue;
        const jx = a.x + ux * d;
        const jy = a.y + uy * d;
        ctx.beginPath();
        ctx.moveTo(jx - nx * 2.8, jy - ny * 2.8);
        ctx.lineTo(jx + nx * 2.8, jy + ny * 2.8);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

function drawSparkleStar(ctx, cx, cy, r, color = '#fef08a', alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.34;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export class BoomRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    // 2x HiDPI backing resolution (1200x1088) for ultra-crisp Option 5A rendering!
    this.canvas.width = CANVAS_W * SPRITE_SCALE;
    this.canvas.height = CANVAS_H * SPRITE_SCALE;
    this.ctx = canvas.getContext('2d');
    this.atlas = new BoomSpriteAtlas();

    this.mode = 'glossy'; // 'glossy' | 'vivid'
    this.clock = 0;
    this.shake = 0;
    this.chainExplodeCount = 0;
    this.chainExplodeTimer = 0;
    this.particles = [];
    this.blockBreaks = [];
    this.koAnims = [];
    this.floatingTexts = [];
    this.shockwaves = [];
    this.flooVortices = [];
    this.ultEffects = [];
    this.interpPlayers = new Map();
    this.wetTiles = new Map();
    this.playerDustTimers = new Map();
    this.playerDropTimers = new Map();
    this.bombSpawnTimers = new Map();
    this.knownBombIds = new Set();
    this.hasRenderedFrame = false;
    this.prevPlayerTiles = new Map();
    this.winnerConfettiTimers = new Map();
    this.mountFxTimers = new Map();
    this.trailFxTimers = new Map();
    this.dartTrails = new Map();
    this.floorCache = new Map();
    this.skinnedBombCache = new Map();
    this.glowStamps = new Map();
    this.playerCosmetics = {
      balloonId: 'classic',
      trailId: 'none',
      balloon: BALLOON_SKIN_BY_ID.classic,
      trail: TRAIL_SKIN_BY_ID.none
    };

    // Dynamic world dimensions + Smooth 60 FPS Follow-Camera, Mobile Dynamic Zoom & Spectator state
    this.gridW = GRID_W;
    this.gridH = GRID_H;
    this.worldW = CANVAS_W;
    this.worldH = CANVAS_H;
    this.viewW = CANVAS_W;
    this.viewH = CANVAS_H;
    this.renderScaleX = SPRITE_SCALE;
    this.renderScaleY = SPRITE_SCALE;
    this.isMobileViewport = false;
    this.mobileZoomMode = 'zoom'; // 'zoom' (default enlarged mobile view) | 'fit' (full classic view)
    this.viewportCssW = 0;
    this.viewportCssH = 0;
    this.canvasClientRect = null;
    this.camX = 0;
    this.camY = 0;
    this.camInitialized = false;
    this.lastCameraKey = '';
    this.lastRenderStatus = '';
    this.spectateTargetId = null;
    this.lastFollowId = null;
    this.touchNavVisual = null;

    // Tactical Wall FX Timers (Reinforced crack shake, Magic Wall beam pass glow, Bludger Bumper spring recoil!)
    this.wallCrackTimers = new Map();
    this.magicPassTimers = new Map();
    this.bumperTimers = new Map();

    // Fixed 96-slot debris pool (material-specific shards with gravity + 1 floor bounce, zero GC churn)
    this.debris = Array.from({ length: MAX_DEBRIS }, () => ({
      active: false,
      x: 0,
      y: 0,
      groundY: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      w: 6,
      h: 4,
      color: '#ea580c',
      stroke: '#7c2d12',
      shape: 'rect',
      life: 0,
      maxLife: 0.55,
      gravity: 420,
      bounced: false
    }));
    this.debrisCursor = 0;

    // Cached per-map lightweight fixed-pool atmosphere state
    this.ambientMapId = null;
    this.ambientData = null;

    // Reusable offscreen scratch canvases for zero-ctx.filter source-atop flashes & ghost spirits!
    this.bossFlashScratch = null;
    this.bombFlashScratch = null;
    this.ghostTintScratch = null;
    this.flooVioletCanvas = null;

    // Pre-baked 4x7 vertical cast-shadow strip (eliminates ~200 linear gradient allocations per frame on 31x25!)
    this.castShadowStrip = (() => {
      if (typeof document === 'undefined') return null;
      const sc = makeSpriteCanvas(4, 7, 1);
      const sg = sc.ctx.createLinearGradient(0, 0, 0, 7);
      sg.addColorStop(0, 'rgba(15, 28, 56, 0.20)');
      sg.addColorStop(1, 'rgba(15, 28, 56, 0)');
      sc.ctx.fillStyle = sg;
      sc.ctx.fillRect(0, 0, 4, 7);
      return sc.canvas;
    })();

    // Automatically re-bake floor & skinned bomb caches whenever tiered PNGs finish loading!
    const onAssetsRefreshed = () => {
      this.floorCache.clear();
      this.skinnedBombCache.clear();
      this.flooVioletCanvas = null;
    };
    this.atlas.onAssetsReady(onAssetsRefreshed);
    this.atlas.onAssetsUpdate?.(onAssetsRefreshed);

    // WCAG 2.1 AA Reduced Motion listener (disables screen shake & rapid 16-18Hz flashing)
    this.reducedMotion = false;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = Boolean(mql.matches);
      const onChange = (ev) => {
        this.reducedMotion = Boolean(ev.matches);
        if (this.reducedMotion) this.shake = 0;
      };
      if (typeof mql.addEventListener === 'function') mql.addEventListener('change', onChange);
      else if (typeof mql.addListener === 'function') mql.addListener(onChange);
    }
  }

  toggleMode() {
    this.mode = this.mode === 'glossy' ? 'vivid' : 'glossy';
    return this.mode;
  }

  setSpectateTarget(id) {
    this.spectateTargetId = id || null;
  }

  getSpectateTargetId() {
    return this.lastFollowId || this.spectateTargetId || null;
  }

  cycleSpectateTarget(snap, myId) {
    const living = (snap?.players || []).filter((p) => p.status !== 'dead' && p.id !== myId);
    if (!living.length) {
      this.spectateTargetId = null;
      return null;
    }
    const curId = this.spectateTargetId || this.lastFollowId;
    const idx = living.findIndex((p) => p.id === curId);
    const next = living[(idx + 1) % living.length];
    this.spectateTargetId = next.id;
    return next;
  }

  resetCamera() {
    this.camX = 0;
    this.camY = 0;
    this.camInitialized = false;
    this.lastCameraKey = '';
    this.spectateTargetId = null;
    this.lastFollowId = null;
    this.touchNavVisual = null;
  }

  resetInterpolation() {
    this.interpPlayers.clear();
  }

  resetMatchFX() {
    this.shake = 0;
    this.particles.length = 0;
    this.blockBreaks.length = 0;
    this.koAnims.length = 0;
    this.floatingTexts.length = 0;
    this.shockwaves.length = 0;
    this.flooVortices.length = 0;
    this.ultEffects.length = 0;
    this.wetTiles.clear();
    this.playerDustTimers.clear();
    this.playerDropTimers.clear();
    this.bombSpawnTimers.clear();
    this.knownBombIds.clear();
    this.hasRenderedFrame = false;
    this.prevPlayerTiles.clear();
    this.winnerConfettiTimers.clear();
    this.mountFxTimers.clear();
    this.trailFxTimers.clear();
    this.dartTrails.clear();
    this.wallCrackTimers.clear();
    this.magicPassTimers.clear();
    this.bumperTimers.clear();
    this.camInitialized = false;
    this.lastCameraKey = '';
    for (let i = 0; i < this.debris.length; i++) {
      this.debris[i].active = false;
    }
  }

  drawGlowStamp(ctx, key, cx, cy, rx, ry, innerColor, midColor = null, alpha = 1) {
    if (alpha <= 0.01 || rx <= 0 || ry <= 0) return;
    let stamp = this.glowStamps.get(key);
    if (!stamp) {
      const sz = 64;
      const half = sz * 0.5;
      const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
      if (!c) return;
      c.width = sz;
      c.height = sz;
      const gctx = c.getContext('2d');
      const grad = gctx.createRadialGradient(half, half, 2, half, half, half);
      grad.addColorStop(0, innerColor);
      if (midColor) grad.addColorStop(0.58, midColor);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, sz, sz);
      this.glowStamps.set(key, c);
      stamp = c;
    }
    const prevAlpha = ctx.globalAlpha;
    if (alpha < 0.999) ctx.globalAlpha = prevAlpha * alpha;
    ctx.drawImage(stamp, cx - rx, cy - ry, rx * 2, ry * 2);
    if (alpha < 0.999) ctx.globalAlpha = prevAlpha;
  }

  syncOnlineInterpolation(snap, dt, isOnline, myId = null) {
    if (!isOnline || !snap || snap.status === 'lobby') {
      if (this.interpPlayers.size > 0) this.interpPlayers.clear();
      return;
    }
    if (snap.status === 'countdown' && this.lastRenderStatus !== 'countdown') {
      this.interpPlayers.clear();
    }
    // Frame-rate independent exponential smoothing (works identically on 60Hz, 90Hz & 120Hz displays!)
    const safeDt = Math.max(0, Math.min(0.05, dt));
    const lerpRemote = 1 - Math.exp(-24 * safeDt);
    const lerpLocal = 1 - Math.exp(-32 * safeDt);
    const grid = snap.grid;
    const gw = snap.gridW || this.gridW || GRID_W;
    const gh = snap.gridH || this.gridH || GRID_H;
    const activeIds = new Set();
    for (const p of snap.players || []) {
      if (p.status === 'dead') continue;
      activeIds.add(p.id);
      let targetX = p.x;
      let targetY = p.y;
      // Gentle wall-safe velocity lead for the local player (~32ms perceived latency reduction, zero wall clipping!)
      if (myId && p.id === myId && p.moving && p.status === 'alive') {
        const leadDist = Math.min(0.28, (p.speed || 4) * 0.032);
        const dx = p.dir === 'right' ? leadDist : p.dir === 'left' ? -leadDist : 0;
        const dy = p.dir === 'down' ? leadDist : p.dir === 'up' ? -leadDist : 0;
        const nx = p.x + dx;
        const ny = p.y + dy;
        const ntx = Math.floor(nx);
        const nty = Math.floor(ny);
        const aheadTile = (grid && ntx >= 0 && ntx < gw && nty >= 0 && nty < gh) ? grid[nty * gw + ntx] : TILE.EMPTY;
        const passable = aheadTile === TILE.EMPTY || aheadTile === TILE.BUSH || aheadTile === TILE.ICE_FLOOR ||
          (aheadTile >= TILE.CONV_R && aheadTile <= TILE.FLOO_B);
        if (passable) {
          targetX = nx;
          targetY = ny;
        }
      }
      const prev = this.interpPlayers.get(p.id);
      if (!prev || Math.hypot(targetX - prev.x, targetY - prev.y) >= 2.2) {
        this.interpPlayers.set(p.id, { x: targetX, y: targetY });
      } else {
        const k = (myId && p.id === myId) ? lerpLocal : lerpRemote;
        prev.x += (targetX - prev.x) * k;
        prev.y += (targetY - prev.y) * k;
      }
    }
    for (const oldId of this.interpPlayers.keys()) {
      if (!activeIds.has(oldId)) this.interpPlayers.delete(oldId);
    }
  }

  getPlayerDisplayPos(p, isOnline) {
    if (isOnline && p) {
      const pos = this.interpPlayers.get(p.id);
      if (pos) return pos;
    }
    return { x: p.x, y: p.y };
  }

  setViewportProfile({ isMobile = false, zoomMode = 'zoom', cssW = 0, cssH = 0 } = {}) {
    this.isMobileViewport = Boolean(isMobile);
    this.mobileZoomMode = zoomMode === 'fit' ? 'fit' : 'zoom';
    if (cssW > 0) this.viewportCssW = cssW;
    if (cssH > 0) this.viewportCssH = cssH;
    this.refreshCanvasClientRect();
  }

  refreshCanvasClientRect() {
    if (!this.canvas || typeof this.canvas.getBoundingClientRect !== 'function') {
      this.canvasClientRect = null;
      return null;
    }
    const r = this.canvas.getBoundingClientRect();
    if (r && r.width > 0 && r.height > 0) {
      this.canvasClientRect = { left: r.left, top: r.top, width: r.width, height: r.height };
    } else {
      this.canvasClientRect = null;
    }
    return this.canvasClientRect;
  }

  getCachedCanvasRect() {
    if (this.canvasClientRect && this.canvasClientRect.width > 0 && this.canvasClientRect.height > 0) {
      return this.canvasClientRect;
    }
    return this.refreshCanvasClientRect();
  }

  setTouchNavVisual(visual) {
    this.touchNavVisual = visual || null;
  }

  screenToWorld(clientX, clientY) {
    if (!this.canvas) return null;
    // Pointer events occur on user input, so refreshing rect on demand stays exact without 60Hz render thrash
    const rect = this.refreshCanvasClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    const viewW = this.viewW || CANVAS_W;
    const viewH = this.viewH || CANVAS_H;
    const worldPxX = this.camX + nx * viewW;
    const worldPxY = this.camY + ny * viewH;
    const tileX = Math.max(0.1, Math.min((this.gridW || GRID_W) - 0.1, worldPxX / TILE_PX));
    const tileY = Math.max(0.1, Math.min((this.gridH || GRID_H) - 0.1, (worldPxY - TOP_PAD) / TILE_PX));
    return { worldPxX, worldPxY, tileX, tileY };
  }

  clientToView(clientX, clientY) {
    if (!this.canvas) return null;
    // Read ResizeObserver-cached bounding rect (ZERO getBoundingClientRect calls inside 60Hz render loop!)
    const rect = this.getCachedCanvasRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const viewW = this.viewW || CANVAS_W;
    const viewH = this.viewH || CANVAS_H;
    return {
      x: ((clientX - rect.left) / rect.width) * viewW,
      y: ((clientY - rect.top) / rect.height) * viewH,
      scaleX: viewW / rect.width,
      scaleY: viewH / rect.height
    };
  }

  renderTouchNavIndicator(ctx) {
    const nav = this.touchNavVisual;
    if (!nav || nav.mode === 'swipe') return;
    const tx = nav.x * TILE_PX;
    const ty = TOP_PAD + nav.y * TILE_PX;
    const pulse = (this.clock * 2.4) % 1;

    ctx.save();
    // Subtle glowing magic path breadcrumbs for Tap-to-Move around obstacles
    if (Array.isArray(nav.path) && nav.path.length >= 2) {
      ctx.fillStyle = 'rgba(125, 211, 252, 0.56)';
      ctx.strokeStyle = 'rgba(12, 74, 110, 0.45)';
      ctx.lineWidth = 1;
      for (let i = 0; i < nav.path.length - 1; i++) {
        const pt = nav.path[i];
        const bx = pt.x * TILE_PX;
        const by = TOP_PAD + pt.y * TILE_PX;
        ctx.beginPath();
        ctx.arc(bx, by, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Expanding translucent touch ripple ring
    const rippleR = 9 + pulse * 13;
    ctx.strokeStyle = `rgba(56, 242, 255, ${(1 - pulse) * 0.78})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(tx, ty, rippleR, rippleR * 0.68, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Inner crisp glowing destination ring & center jewel
    ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
    ctx.strokeStyle = '#38f2ff';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(tx, ty, 11, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(tx, ty, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  renderFloatingSwipeCompass(ctx, viewW, viewH) {
    const nav = this.touchNavVisual;
    if (!nav || nav.mode !== 'swipe' || nav.renderedInDom) return;
    const anchor = this.clientToView(nav.anchorClientX, nav.anchorClientY);
    const finger = this.clientToView(nav.fingerClientX, nav.fingerClientY);
    if (!anchor || !finger) return;

    const avgScale = (anchor.scaleX + anchor.scaleY) * 0.5;
    const ringR = Math.max(20, Math.min(34, (nav.radiusPx || 26) * avgScale));
    const ax = Math.max(ringR + 6, Math.min(viewW - ringR - 6, anchor.x));
    const ay = Math.max(ringR + 6, Math.min(viewH - ringR - 6, anchor.y));

    const dx = finger.x - anchor.x;
    const dy = finger.y - anchor.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, ringR * 0.54);
    const kx = dist > 0.001 ? ax + (dx / dist) * clamped : ax;
    const ky = dist > 0.001 ? ay + (dy / dist) * clamped : ay;

    ctx.save();
    // Minimal translucent floating anchor ring (appears only while thumb slides, vanishes on lift)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.44)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(ax, ay, ringR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4 cardinal micro-chevrons (active locked dir = gold, queued corner Turn Buffer = cyan)
    const cardinals = [
      { id: 'up', vx: 0, vy: -1 },
      { id: 'down', vx: 0, vy: 1 },
      { id: 'left', vx: -1, vy: 0 },
      { id: 'right', vx: 1, vy: 0 }
    ];
    const chevDist = ringR * 0.78;
    for (const c of cardinals) {
      const isActive = nav.activeDir === c.id;
      const isBuffered = nav.bufferedDir === c.id;
      const tipX = ax + c.vx * (chevDist + (isActive ? 4.4 : 2.8));
      const tipY = ay + c.vy * (chevDist + (isActive ? 4.4 : 2.8));
      const baseX = ax + c.vx * (chevDist - 1.6);
      const baseY = ay + c.vy * (chevDist - 1.6);
      const px = -c.vy;
      const py = c.vx;
      const halfW = isActive || isBuffered ? 4.2 : 3.0;

      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(baseX + px * halfW, baseY + py * halfW);
      ctx.lineTo(baseX - px * halfW, baseY - py * halfW);
      ctx.closePath();

      if (isActive) {
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.lineWidth = 1.25;
        ctx.fill();
        ctx.stroke();
      } else if (isBuffered) {
        ctx.fillStyle = '#38f2ff';
        ctx.strokeStyle = 'rgba(12, 74, 110, 0.85)';
        ctx.lineWidth = 1.25;
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.34)';
        ctx.fill();
      }
    }

    // Subtle tether + glowing thumb orb cleanly inside the chevron track
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(kx, ky);
    ctx.stroke();

    ctx.fillStyle = nav.bufferedDir ? 'rgba(56, 242, 255, 0.90)' : 'rgba(253, 224, 71, 0.90)';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(kx, ky, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  syncRenderViewport(worldW, worldH) {
    // Prefer ResizeObserver-cached dimensions to avoid 60Hz forced synchronous layout reads!
    const liveCssW = this.viewportCssW || this.canvas?.clientWidth || 0;
    const liveCssH = this.viewportCssH || this.canvas?.clientHeight || 0;

    if (!this.isMobileViewport || this.mobileZoomMode === 'fit' || liveCssW < 80 || liveCssH < 80) {
      const devDpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : SPRITE_SCALE;
      // Adaptive DPR: keep crisp 2x on Retina screens, use 1.5x on 1x displays/iframes (-44% GPU fill-rate!)
      const effScale = devDpr <= 1.15 ? 1.5 : SPRITE_SCALE;
      this.viewW = CANVAS_W;
      this.viewH = CANVAS_H;
      this.renderScaleX = effScale;
      this.renderScaleY = effScale;
      const stdW = Math.round(CANVAS_W * effScale);
      const stdH = Math.round(CANVAS_H * effScale);
      if (this.canvas.width !== stdW || this.canvas.height !== stdH) {
        this.canvas.width = stdW;
        this.canvas.height = stdH;
      }
      return;
    }

    const aspect = liveCssW / Math.max(1, liveCssH);
    const isPortrait = aspect < 1;
    // Enlarge in-game tiles to ~47 CSS px on portrait phones & ~44 CSS px on landscape phones (~1.8x-2x larger!)
    const targetTileCss = isPortrait ? 47 : 44;
    let viewW = (liveCssW / targetTileCss) * TILE_PX;
    let viewH = viewW / aspect;

    // Guarantee at least ~7.2 tiles on the narrower axis so player always has fair blast awareness
    const minSpan = TILE_PX * 7.2;
    const curMin = Math.min(viewW, viewH);
    if (curMin < minSpan) {
      const k = minSpan / Math.max(1, curMin);
      viewW *= k;
      viewH *= k;
    }

    // Never zoom out past the arena edges (zero empty margins around the map!)
    if (viewW > worldW) {
      const k = worldW / viewW;
      viewW = worldW;
      viewH *= k;
    }
    if (viewH > worldH) {
      const k = worldH / viewH;
      viewH = worldH;
      viewW *= k;
    }

    viewW = Math.max(TILE_PX * 5, Math.min(worldW, viewW));
    viewH = Math.max(TILE_PX * 5, Math.min(worldH, viewH));

    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 2);
    const backW = Math.max(320, Math.min(1600, Math.round(liveCssW * dpr)));
    const backH = Math.max(280, Math.min(1600, Math.round(liveCssH * dpr)));
    if (Math.abs(this.canvas.width - backW) > 1 || Math.abs(this.canvas.height - backH) > 1) {
      this.canvas.width = backW;
      this.canvas.height = backH;
    }

    this.viewW = viewW;
    this.viewH = viewH;
    this.renderScaleX = this.canvas.width / viewW;
    this.renderScaleY = this.canvas.height / viewH;
  }

  getCameraRect() {
    return {
      x: this.camX,
      y: this.camY,
      w: this.viewW,
      h: this.viewH,
      worldW: this.worldW,
      worldH: this.worldH
    };
  }

  isInView(px, py, pad = 72) {
    return (
      px >= this.camX - pad &&
      px <= this.camX + this.viewW + pad &&
      py >= this.camY - pad &&
      py <= this.camY + this.viewH + pad
    );
  }

  isNearCamera(px, py, radius = Math.max(this.viewW, this.viewH) * 0.82) {
    if (this.worldW <= this.viewW + 0.5 && this.worldH <= this.viewH + 0.5) return true;
    const cx = this.camX + this.viewW * 0.5;
    const cy = this.camY + this.viewH * 0.5;
    return Math.abs(px - cx) <= radius && Math.abs(py - cy) <= radius;
  }

  getScratch(propName, logicalW, logicalH) {
    let sc = this[propName];
    if (!sc) {
      sc = makeSpriteCanvas(logicalW, logicalH, SPRITE_SCALE);
      this[propName] = sc;
      return sc;
    }
    const targetW = Math.round(logicalW * SPRITE_SCALE);
    const targetH = Math.round(logicalH * SPRITE_SCALE);
    if (sc.canvas.width !== targetW || sc.canvas.height !== targetH) {
      sc.canvas.width = targetW;
      sc.canvas.height = targetH;
      sc.w = logicalW;
      sc.h = logicalH;
    }
    return sc;
  }

  /**
   * Pre-bakes a crisp amethyst-violet Pair B variant of `dungeon_floo.png` once by hue-mapping
   * ONLY emerald-green flame & inner arch radiance pixels into luminous purple while leaving the
   * inked dark-stone fireplace masonry 100% untouched!
   */
  getVioletFlooCanvas(flooImg) {
    if (!flooImg) return null;
    if (this.flooVioletCanvas) return this.flooVioletCanvas;
    if (typeof document === 'undefined') return null;

    const w = flooImg.naturalWidth || flooImg.width || 92;
    const h = flooImg.naturalHeight || flooImg.height || 96;
    try {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const c = cv.getContext('2d', { willReadFrequently: true });
      if (!c) return null;
      c.drawImage(flooImg, 0, 0, w, h);
      const imgData = c.getImageData(0, 0, w, h);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 8) continue;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const greenExcess = g - Math.max(r, b);
        if (greenExcess > 10) {
          // Smooth blend factor so inner flame core + stone rim bounce light shift cleanly to amethyst violet
          const mix = Math.min(1, greenExcess / 48);
          const vr = Math.min(255, Math.round(g * 0.84 + r * 0.16));
          const vg = Math.min(255, Math.round(r * 0.56 + b * 0.24));
          const vb = Math.min(255, Math.round(g * 1.04 + b * 0.08));
          d[i] = Math.round(r * (1 - mix) + vr * mix);
          d[i + 1] = Math.round(g * (1 - mix) + vg * mix);
          d[i + 2] = Math.round(b * (1 - mix) + vb * mix);
        }
      }
      c.putImageData(imgData, 0, 0);
      this.flooVioletCanvas = cv;
      return cv;
    } catch (_) {
      return null;
    }
  }

  /**
   * Draws an image with clean solid-color tint flash via offscreen `source-atop` (NO ctx.filter!).
   */
  drawTintedSprite(ctx, scratchProp, logicalW, logicalH, img, dx, dy, dw, dh, tintColor) {
    const sc = this.getScratch(scratchProp, logicalW, logicalH);
    const sctx = sc.ctx;
    sctx.save();
    sctx.setTransform(SPRITE_SCALE, 0, 0, SPRITE_SCALE, 0, 0);
    sctx.globalCompositeOperation = 'source-over';
    sctx.clearRect(0, 0, logicalW, logicalH);
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(img, 0, 0, logicalW, logicalH);
    sctx.globalCompositeOperation = 'source-atop';
    sctx.fillStyle = tintColor;
    sctx.fillRect(0, 0, logicalW, logicalH);
    sctx.restore();
    ctx.drawImage(sc.canvas, dx, dy, dw, dh);
  }

  /**
   * Vivid orange-red-white urgent bomb flash (replaces muddy blue+red purple wash)
   * while preserving the water balloon's crisp white candy specular highlights!
   */
  drawUrgentBombSprite(ctx, img, dx, dy, dw, dh, hotWhite) {
    const sc = this.getScratch('bombFlashScratch', 46, 46);
    const sctx = sc.ctx;
    sctx.save();
    sctx.setTransform(SPRITE_SCALE, 0, 0, SPRITE_SCALE, 0, 0);
    sctx.globalCompositeOperation = 'source-over';
    sctx.clearRect(0, 0, 46, 46);
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(img, 0, 0, 46, 46);

    sctx.globalCompositeOperation = 'source-atop';
    const grad = sctx.createRadialGradient(18, 19, 2, 23, 25, 22);
    if (hotWhite) {
      grad.addColorStop(0, 'rgba(255, 255, 245, 0.92)');
      grad.addColorStop(0.42, 'rgba(254, 215, 110, 0.84)');
      grad.addColorStop(0.78, 'rgba(249, 115, 22, 0.80)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0.78)');
    } else {
      grad.addColorStop(0, 'rgba(255, 247, 237, 0.78)');
      grad.addColorStop(0.38, 'rgba(251, 146, 60, 0.82)');
      grad.addColorStop(0.78, 'rgba(239, 68, 68, 0.84)');
      grad.addColorStop(1, 'rgba(185, 28, 28, 0.80)');
    }
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 46, 46);

    // Re-stamp crisp Boom Online double white glossy candy speculars inside the bomb silhouette!
    drawGlossPill(sctx, 16.5, 18.5, 5.2, 2.7, -0.62, 0.96);
    drawGlossPill(sctx, 21.5, 14.5, 2.2, 1.3, -0.35, 0.90);
    sctx.restore();
    ctx.drawImage(sc.canvas, dx, dy, dw, dh);
  }

  /**
   * Equip player-owned Diagon Alley cosmetics (Balloon Skin + Footstep Trail).
   */
  setPlayerCosmetics(cosmetics = null) {
    const bId = cosmetics?.balloonId || 'classic';
    const tId = cosmetics?.trailId || 'none';
    const balloon = BALLOON_SKIN_BY_ID[bId] || BALLOON_SKIN_BY_ID.classic;
    const trail = TRAIL_SKIN_BY_ID[tId] || TRAIL_SKIN_BY_ID.none;
    this.playerCosmetics = {
      balloonId: balloon.id,
      trailId: trail.id,
      balloon,
      trail
    };
  }

  /**
   * Cached offscreen source-atop tinted Balloon Skin sprite (zero ctx.filter, zero per-frame alloc!).
   */
  resolveBalloonSkin(entity, myId) {
    if (!entity || entity.isBossBomb || entity.isBoss) return null;
    if (entity.balloonId !== undefined && entity.balloonId !== null) {
      return entity.balloonId !== 'classic' ? (BALLOON_SKIN_BY_ID[entity.balloonId] || null) : null;
    }
    if (myId && entity.ownerId === myId && this.playerCosmetics?.balloon && this.playerCosmetics.balloon.id !== 'classic') {
      return this.playerCosmetics.balloon;
    }
    return null;
  }

  resolveTrailSkin(player, myId) {
    if (!player) return null;
    if (player.trailId !== undefined && player.trailId !== null) {
      return player.trailId !== 'none' ? (TRAIL_SKIN_BY_ID[player.trailId] || null) : null;
    }
    if (myId && player.id === myId && this.playerCosmetics?.trail && this.playerCosmetics.trail.id !== 'none') {
      return this.playerCosmetics.trail;
    }
    return null;
  }

  getSkinnedBombSprite(baseImg, skin) {
    if (!baseImg || !skin || skin.id === 'classic') return baseImg;
    const srcTag = baseImg.currentSrc || baseImg.src || `fallback_${baseImg.naturalWidth || baseImg.width || 0}`;
    const cacheKey = `${skin.id}:${srcTag}`;
    const cached = this.skinnedBombCache.get(cacheKey);
    if (cached) return cached;

    const { canvas, ctx: sctx } = makeSpriteCanvas(46, 46, SPRITE_SCALE);
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(baseImg, 0, 0, 46, 46);

    sctx.globalCompositeOperation = 'source-atop';
    const stops = skin.tintStops || ['rgba(186,230,253,0.4)', 'rgba(56,189,248,0.6)', 'rgba(2,132,199,0.7)'];
    const grad = sctx.createRadialGradient(17, 17, 2, 23, 25, 22);
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(0.48, stops[1]);
    grad.addColorStop(1, stops[2]);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 46, 46);

    sctx.globalCompositeOperation = 'source-over';
    drawGlossPill(sctx, 16.5, 18.5, 5.2, 2.7, -0.62, 0.94);
    drawGlossPill(sctx, 21.5, 14.5, 2.2, 1.3, -0.35, 0.88);
    this.skinnedBombCache.set(cacheKey, canvas);
    return canvas;
  }

  drawBombSkinEmblem(ctx, px, py, skin, bombId) {
    if (!skin || !skin.emblem || skin.emblem === 'none') return;
    const wave = Math.sin(this.clock * 14 + bombId);
    ctx.save();
    if (skin.emblem === 'wings') {
      const flap = wave * 0.24;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(px + side * 14.5, py - 5);
        ctx.scale(side, 1);
        ctx.rotate(-0.22 + flap);
        ctx.fillStyle = '#fef9c3';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.quadraticCurveTo(9, -8, 15, -4);
        ctx.quadraticCurveTo(10, 3, 5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else if (skin.emblem === 'flame') {
      const fp = 0.72 + wave * 0.28;
      drawSparkleStar(ctx, px, py - 22, 4.2 * fp, '#fef08a', 0.92);
    } else if (skin.emblem === 'snowflake') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3 + this.clock * 0.5;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(a) * -5.8, py - 2 + Math.sin(a) * -5.8);
        ctx.lineTo(px + Math.cos(a) * 5.8, py - 2 + Math.sin(a) * 5.8);
        ctx.stroke();
      }
    } else if (skin.emblem === 'fangs') {
      ctx.fillStyle = '#ecfdf5';
      ctx.beginPath();
      ctx.moveTo(px - 5.5, py - 5); ctx.lineTo(px - 2.6, py + 3); ctx.lineTo(px - 0.6, py - 5);
      ctx.moveTo(px + 0.6, py - 5); ctx.lineTo(px + 2.6, py + 3); ctx.lineTo(px + 5.5, py - 5);
      ctx.fill();
    } else if (skin.emblem === 'petal') {
      drawSparkleStar(ctx, px + 11, py - 14, 3.2 + wave * 0.7, '#fbcfe8', 0.88);
    } else if (skin.emblem === 'rune') {
      ctx.strokeStyle = `rgba(216, 180, 254, ${0.58 + wave * 0.22})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py - 3, 17.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  getFloorCanvas(map, gridW = GRID_W, gridH = GRID_H) {
    const cacheKey = `${map.id}:${gridW}x${gridH}`;
    let cached = this.floorCache.get(cacheKey);
    if (cached) return cached;

    const worldW = gridW * TILE_PX;
    const arenaH = gridH * TILE_PX;
    const worldH = TOP_PAD + arenaH;
    const midX = Math.floor(gridW / 2);
    const midY = Math.floor(gridH / 2);
    const isMega = gridW > GRID_W || gridH > GRID_H;

    const { canvas, ctx } = makeSpriteCanvas(worldW, worldH, SPRITE_SCALE);
    const theme = map.theme;
    const isVillage = theme === 'village';
    const isHogsmeade = theme === 'hogsmeade';
    const isForest = theme === 'forest';
    const isStadium = theme === 'stadium';
    const isMaze = theme === 'maze';

    // 1. Top Overhang Backdrop Strip (y: 0..TOP_PAD = 24px across full worldW!)
    if (isVillage) {
      // Bright pale-sky lip blending into lush meadow grass behind the white picket fence!
      const topGrad = ctx.createLinearGradient(0, 0, 0, TOP_PAD);
      topGrad.addColorStop(0, '#c8eeff');
      topGrad.addColorStop(0.24, '#79d04a');
      topGrad.addColorStop(1, '#58b032');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, worldW, TOP_PAD);

      // Central cream stone road opening extending cleanly to top edge
      ctx.fillStyle = '#e8d8b0';
      ctx.fillRect(midX * TILE_PX, 0, TILE_PX, TOP_PAD);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(midX * TILE_PX + 2, 0, TILE_PX - 4, 2);

      // Soft ground shadow beneath picket fence
      ctx.fillStyle = 'rgba(20, 62, 18, 0.24)';
      ctx.fillRect(0, TOP_PAD - 3, midX * TILE_PX - 3, 4);
      ctx.fillRect((midX + 1) * TILE_PX + 3, TOP_PAD - 3, worldW - ((midX + 1) * TILE_PX + 3), 4);

      // Seamless real AI White Picket Fence (tile.village.fence) along left & right grass spans!
      const fenceImg = this.atlas.getAsset('tile.village.fence');
      const drawFenceSpan = (startX, endX) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(startX, 0, endX - startX, TOP_PAD + 1);
        ctx.clip();
        if (fenceImg) {
          const fh = 21.5;
          const fw = (FENCE_CROP.sw / FENCE_CROP.sh) * fh;
          const step = fw - 1.5;
          for (let fx = startX - 2; fx < endX + 2; fx += step) {
            ctx.drawImage(
              fenceImg,
              FENCE_CROP.sx,
              FENCE_CROP.sy,
              FENCE_CROP.sw,
              FENCE_CROP.sh,
              fx,
              TOP_PAD - fh - 0.5,
              fw,
              fh
            );
          }
        } else {
          for (let fx = startX + 3; fx < endX - 6; fx += 14) {
            fillGlossyRect(ctx, fx, 6, 9, 17, 3, '#ffffff', '#e2e8f0', '#64748b', 1.1);
          }
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.fillRect(startX, 14, endX - startX, 3);
        }
        ctx.restore();
      };
      drawFenceSpan(0, midX * TILE_PX - 4);
      drawFenceSpan((midX + 1) * TILE_PX + 4, worldW);
    } else if (isHogsmeade) {
      // Map 5 (Làng Tuyết Hogsmeade): Frosty winter sky-snow verge + tight-cropped snow-covered wooden fence!
      const topGrad = ctx.createLinearGradient(0, 0, 0, TOP_PAD);
      topGrad.addColorStop(0, '#bae6fd');
      topGrad.addColorStop(0.35, '#e0f2fe');
      topGrad.addColorStop(1, '#cbe6ff');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, worldW, TOP_PAD);

      // Central snowy cobblestone road entrance opening cleanly to top edge
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(midX * TILE_PX, 0, TILE_PX, TOP_PAD);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(midX * TILE_PX + 2, 0, TILE_PX - 4, 2);

      // Soft blue snow shadow beneath wooden snow fence
      ctx.fillStyle = 'rgba(30, 64, 115, 0.20)';
      ctx.fillRect(0, TOP_PAD - 3, midX * TILE_PX - 3, 4);
      ctx.fillRect((midX + 1) * TILE_PX + 3, TOP_PAD - 3, worldW - ((midX + 1) * TILE_PX + 3), 4);

      const snowFenceImg = this.atlas.getAsset('tile.hogsmeade.fence');
      const drawSnowFenceSpan = (startX, endX) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(startX, 0, endX - startX, TOP_PAD + 1);
        ctx.clip();
        if (snowFenceImg) {
          const fh = 22.0;
          const fw = (HOGSMEADE_FENCE_CROP.sw / HOGSMEADE_FENCE_CROP.sh) * fh;
          const step = fw - 1.4;
          for (let fx = startX - 2; fx < endX + 2; fx += step) {
            ctx.drawImage(
              snowFenceImg,
              HOGSMEADE_FENCE_CROP.sx,
              HOGSMEADE_FENCE_CROP.sy,
              HOGSMEADE_FENCE_CROP.sw,
              HOGSMEADE_FENCE_CROP.sh,
              fx,
              TOP_PAD - fh - 0.5,
              fw,
              fh
            );
          }
        } else {
          for (let fx = startX + 3; fx < endX - 6; fx += 14) {
            fillGlossyRect(ctx, fx, 6, 9, 17, 3, '#b45309', '#78350f', '#451a03', 1.1);
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(fx + 1, 5, 7, 4);
          }
        }
        ctx.restore();
      };
      drawSnowFenceSpan(0, midX * TILE_PX - 4);
      drawSnowFenceSpan((midX + 1) * TILE_PX + 4, worldW);
    } else if (isForest) {
      // Map 6 (Rừng Cấm Cổ Thụ): Misty twilight canopy boughs + luminous emerald dew along TOP_PAD!
      const topGrad = ctx.createLinearGradient(0, 0, 0, TOP_PAD);
      topGrad.addColorStop(0, '#0f2d21');
      topGrad.addColorStop(0.65, '#194532');
      topGrad.addColorStop(1, '#255c42');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, worldW, TOP_PAD);

      // Layered scalloped misty forest canopy silhouette
      for (let fx = -8; fx < worldW + 24; fx += 26) {
        const h = tileHash(fx, 7);
        const r = 13 + (h % 6);
        ctx.fillStyle = (h & 1) ? '#153b2b' : '#1d4f39';
        ctx.beginPath();
        ctx.arc(fx, 11 + (h % 4), r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
        ctx.beginPath();
        ctx.arc(fx - 2, 7 + (h % 3), r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        // Occasional glowing forest vine droplet
        if ((h % 3) === 0) {
          ctx.fillStyle = 'rgba(103, 232, 249, 0.55)';
          ctx.beginPath();
          ctx.arc(fx + 5, 19, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = 'rgba(8, 28, 20, 0.36)';
      ctx.fillRect(0, TOP_PAD - 3, worldW, 3);
    } else if (isStadium) {
      // Map 7 (Sân Vận Động Quidditch): Timber spectator balustrade + continuous 4-House Hogwarts bunting flags!
      const topGrad = ctx.createLinearGradient(0, 0, 0, TOP_PAD);
      topGrad.addColorStop(0, '#784820');
      topGrad.addColorStop(0.6, '#5c3415');
      topGrad.addColorStop(1, '#3d210b');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, worldW, TOP_PAD);

      // Warm golden wooden rail top & bottom trim
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 1.5, worldW, 2.2);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(0, TOP_PAD - 3.5, worldW, 2.0);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
      ctx.fillRect(0, TOP_PAD - 1.5, worldW, 1.5);

      // Continuous row of 4-House Quidditch triangular bunting pennants!
      const flagColors = [
        ['#dc2626', '#facc15'], // Gryffindor
        ['#2563eb', '#e2e8f0'], // Ravenclaw
        ['#eab308', '#1e293b'], // Hufflepuff
        ['#16a34a', '#e2e8f0']  // Slytherin
      ];
      ctx.save();
      const fw = 18;
      let idx = 0;
      for (let fx = 4; fx < worldW - 4; fx += fw + 4) {
        const [main, trim] = flagColors[idx++ % flagColors.length];
        ctx.fillStyle = main;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(fx, 4);
        ctx.lineTo(fx + fw, 4);
        ctx.lineTo(fx + fw * 0.5, 19);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = trim;
        ctx.fillRect(fx + fw * 0.5 - 1.2, 4.5, 2.4, 10.5);
      }
      ctx.restore();
    } else if (isMaze) {
      // Map 8 (Mê Cung Cúp Tam Pháp Thuật): Moonlit stone battlement wall + silver moonlight rim & ivy!
      const topGrad = ctx.createLinearGradient(0, 0, 0, TOP_PAD);
      topGrad.addColorStop(0, '#19352b');
      topGrad.addColorStop(0.55, '#254c3e');
      topGrad.addColorStop(1, '#1a382e');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, worldW, TOP_PAD);

      // Moonlit stone parapet battlements & ashlar stone courses
      for (let mx = 0; mx < worldW; mx += 40) {
        fillGlossyRect(ctx, mx + 2, 2, 36, 17, 2.5, '#607d73', '#39544b', '#162b24', 1.2);
        // Silver-cyan moonlight catchlight along top ridge
        ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
        ctx.fillRect(mx + 4, 3, 32, 1.5);
        // Creeping dark emerald maze ivy sprigs
        if ((mx / 40) % 2 === 0) {
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.arc(mx + 12, 16, 4.2, 0, Math.PI * 2);
          ctx.arc(mx + 18, 18, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = 'rgba(10, 26, 20, 0.48)';
      ctx.fillRect(0, TOP_PAD - 3, worldW, 3);
    } else if (theme === 'diagon') {
      // Map 2 (Hẻm Xéo): Aged brick cornice molding + warm glowing golden hanging lanterns along TOP_PAD!
      const topGrad = ctx.createLinearGradient(0, 0, 0, TOP_PAD);
      topGrad.addColorStop(0, '#5a6b82');
      topGrad.addColorStop(0.72, '#435266');
      topGrad.addColorStop(1, '#313d4f');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, worldW, TOP_PAD);

      ctx.strokeStyle = 'rgba(20, 30, 46, 0.34)';
      ctx.lineWidth = 1;
      for (const by of [6, 12, 18]) {
        ctx.beginPath();
        ctx.moveTo(0, by + 0.5);
        ctx.lineTo(worldW, by + 0.5);
        ctx.stroke();
      }
      for (let row = 0; row < 3; row++) {
        const y0 = row * 6;
        const off = (row & 1) * 14;
        for (let bx = off; bx < worldW; bx += 28) {
          ctx.beginPath();
          ctx.moveTo(bx + 0.5, y0);
          ctx.lineTo(bx + 0.5, y0 + 6);
          ctx.stroke();
        }
      }

      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, TOP_PAD - 5, worldW, 2.5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.fillRect(0, TOP_PAD - 5, worldW, 1);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.fillRect(0, TOP_PAD - 2.5, worldW, 2.5);

      // Wrought-iron festoon wire + warm amber-gold Diagon Alley hanging lanterns across full worldW!
      const lanternXs = isMega
        ? Array.from({ length: Math.floor((worldW - 40) / 60) + 1 }, (_, i) => 40 + i * 60)
        : [40, 100, 160, 220, 280, 320, 380, 440, 500, 560];
      ctx.save();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      for (let i = 0; i < lanternXs.length; i++) {
        const lx = lanternXs[i];
        const prevX = i === 0 ? 0 : lanternXs[i - 1];
        ctx.quadraticCurveTo((prevX + lx) * 0.5, 9, lx, 5.5);
      }
      ctx.quadraticCurveTo((lanternXs[lanternXs.length - 1] + worldW) * 0.5, 9, worldW, 4);
      ctx.stroke();

      for (const lx of lanternXs) {
        const ly = 12.5;
        const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 14);
        glow.addColorStop(0, 'rgba(254, 240, 138, 0.58)');
        glow.addColorStop(0.5, 'rgba(245, 158, 11, 0.24)');
        glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, 14, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(lx - 0.7, 5.5, 1.4, 3);
        ctx.beginPath();
        ctx.moveTo(lx - 4.2, 9.2);
        ctx.lineTo(lx, 6.8);
        ctx.lineTo(lx + 4.2, 9.2);
        ctx.closePath();
        ctx.fill();

        const lg = ctx.createRadialGradient(lx - 1, ly - 1, 0.5, lx, ly, 4.5);
        lg.addColorStop(0, '#ffffff');
        lg.addColorStop(0.45, '#fef08a');
        lg.addColorStop(1, '#d97706');
        ctx.fillStyle = lg;
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.1;
        roundRectPath(ctx, lx - 3.2, 9.2, 6.4, 7.2, 2.4);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    } else if (theme === 'dungeon') {
      // Map 3 (Hầm Độc Dược): Minimalist jade Gothic pointed stone arches + emerald torch sparks across all gridW columns!
      const topGrad = ctx.createLinearGradient(0, 0, 0, TOP_PAD);
      topGrad.addColorStop(0, '#2a524d');
      topGrad.addColorStop(0.75, '#1e3e3a');
      topGrad.addColorStop(1, '#152d2a');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, worldW, TOP_PAD);

      ctx.save();
      for (let col = 0; col < gridW; col++) {
        const ax = col * TILE_PX;
        const acx = ax + TILE_PX * 0.5;
        ctx.beginPath();
        ctx.moveTo(ax + 5, TOP_PAD - 3);
        ctx.lineTo(ax + 5, 11);
        ctx.quadraticCurveTo(ax + 6, 4.5, acx, 2.5);
        ctx.quadraticCurveTo(ax + TILE_PX - 6, 4.5, ax + TILE_PX - 5, 11);
        ctx.lineTo(ax + TILE_PX - 5, TOP_PAD - 3);
        ctx.closePath();
        ctx.fillStyle = 'rgba(10, 26, 24, 0.52)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(112, 166, 157, 0.42)';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        ctx.fillStyle = 'rgba(134, 239, 172, 0.12)';
        ctx.fillRect(ax + 1, 2, 2, TOP_PAD - 5);

        if (col !== midX && (col % 2 === 1)) {
          const ty = 12.5;
          const tg = ctx.createRadialGradient(acx, ty, 1, acx, ty, 13);
          tg.addColorStop(0, 'rgba(167, 243, 208, 0.62)');
          tg.addColorStop(0.48, 'rgba(16, 185, 129, 0.25)');
          tg.addColorStop(1, 'rgba(16, 185, 129, 0)');
          ctx.fillStyle = tg;
          ctx.beginPath();
          ctx.arc(acx, ty, 13, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#0f2422';
          ctx.fillRect(acx - 2, ty + 2, 4, 4);
          ctx.beginPath();
          ctx.moveTo(acx, ty - 4.2);
          ctx.quadraticCurveTo(acx + 3.2, ty + 0.5, acx, ty + 3.2);
          ctx.quadraticCurveTo(acx - 3.2, ty + 0.5, acx, ty - 4.2);
          ctx.closePath();
          ctx.fillStyle = '#34d399';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(acx, ty + 0.4, 1.4, 0, Math.PI * 2);
          ctx.fillStyle = '#ecfdf5';
          ctx.fill();
        }
      }
      ctx.restore();

      ctx.fillStyle = 'rgba(112, 166, 157, 0.42)';
      ctx.fillRect(0, TOP_PAD - 4, worldW, 2);
      ctx.fillStyle = 'rgba(8, 22, 20, 0.48)';
      ctx.fillRect(0, TOP_PAD - 2, worldW, 2);
    } else {
      // Map 4 (Đại Sảnh): Sunlit marble cornice with double gold fillets + 4 House Ribbons on outer flanks
      const topGrad = ctx.createLinearGradient(0, 0, 0, TOP_PAD);
      topGrad.addColorStop(0, '#d8be9a');
      topGrad.addColorStop(0.55, '#c2a27a');
      topGrad.addColorStop(1, '#9e7d57');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, worldW, TOP_PAD);

      ctx.strokeStyle = 'rgba(120, 86, 48, 0.22)';
      ctx.lineWidth = 1;
      for (let mx = 40; mx < worldW; mx += 40) {
        ctx.beginPath();
        ctx.moveTo(mx + 0.5, 4);
        ctx.lineTo(mx + 0.5, TOP_PAD - 4);
        ctx.stroke();
      }

      const goldG = ctx.createLinearGradient(0, 0, 0, 4);
      goldG.addColorStop(0, '#fef9c3');
      goldG.addColorStop(0.55, '#eab308');
      goldG.addColorStop(1, '#a16207');
      ctx.fillStyle = goldG;
      ctx.fillRect(0, 2, worldW, 2.5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0, TOP_PAD - 5.5, worldW, 1.4);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(0, TOP_PAD - 4.1, worldW, 1.8);
      ctx.fillStyle = 'rgba(56, 36, 16, 0.34)';
      ctx.fillRect(0, TOP_PAD - 2.3, worldW, 2.3);

      const houseRibbons = [
        { x: 39, main: '#dc2626', accent: '#fde047', rim: '#7f1d1d' },
        { x: 52, main: '#eab308', accent: '#1e293b', rim: '#713f12' },
        { x: worldW - 63, main: '#2563eb', accent: '#e2e8f0', rim: '#1e3a8a' },
        { x: worldW - 50, main: '#16a34a', accent: '#e2e8f0', rim: '#14532d' }
      ];
      ctx.save();
      for (const r of houseRibbons) {
        const rw = 11;
        const rh = 17;
        const ry = 3;
        ctx.fillStyle = 'rgba(30, 20, 10, 0.28)';
        ctx.beginPath();
        ctx.moveTo(r.x + 1, ry + 1);
        ctx.lineTo(r.x + rw + 1, ry + 1);
        ctx.lineTo(r.x + rw + 1, ry + rh + 1);
        ctx.lineTo(r.x + rw * 0.5 + 1, ry + rh - 3.2);
        ctx.lineTo(r.x + 1, ry + rh + 1);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(r.x, ry);
        ctx.lineTo(r.x + rw, ry);
        ctx.lineTo(r.x + rw, ry + rh);
        ctx.lineTo(r.x + rw * 0.5, ry + rh - 3.8);
        ctx.lineTo(r.x, ry + rh);
        ctx.closePath();
        ctx.fillStyle = r.main;
        ctx.fill();
        ctx.strokeStyle = r.rim;
        ctx.lineWidth = 1.0;
        ctx.stroke();

        ctx.fillStyle = r.accent;
        ctx.fillRect(r.x + 2, ry + 1, 1.8, rh - 5);
        ctx.fillRect(r.x + rw - 3.8, ry + 1, 1.8, rh - 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(r.x - 1, ry - 0.5, rw + 2, 2);
      }
      ctx.restore();
    }

    // 2. Full Arena Checkerboard / Mowed Pitch Floor (shifted down by TOP_PAD!)
    for (let y = 0; y < gridH; y++) {
      for (let x = 0; x < gridW; x++) {
        const px = x * TILE_PX;
        const py = TOP_PAD + y * TILE_PX;
        const alt = (x + y) & 1;
        const road = isRoadTile(map, x, y, gridW, gridH);

        if (isVillage) {
          ctx.fillStyle = road
            ? (alt ? '#f1e5c4' : '#e8d8b0')
            : (alt ? '#6cc53f' : '#5cb434');
          ctx.fillRect(px, py, TILE_PX, TILE_PX);

          if (!road) {
            const h = tileHash(x, y);
            if ((h & 3) === 0) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
              ctx.beginPath();
              ctx.arc(px + 9 + (h % 12), py + 10 + ((h >>> 4) % 12), 1.6, 0, Math.PI * 2);
              ctx.arc(px + 24 + ((h >>> 8) % 9), py + 25 + ((h >>> 12) % 9), 1.3, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.fillRect(px + 1, py + 1, TILE_PX - 2, 1.2);
          }
        } else if (isHogsmeade) {
          // Winter blue-white snow checker + frosted gray cobblestone crossroad
          ctx.fillStyle = road
            ? (alt ? '#cbd5e1' : '#bccad9')
            : (alt ? '#e8f5ff' : '#d8ecff');
          ctx.fillRect(px, py, TILE_PX, TILE_PX);
          const h = tileHash(x, y);
          if (!road) {
            if ((h & 3) === 0) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
              ctx.beginPath();
              ctx.arc(px + 10 + (h % 18), py + 11 + ((h >>> 4) % 18), 1.6, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            ctx.strokeStyle = 'rgba(100, 116, 139, 0.18)';
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 1.5, py + 1.5, TILE_PX - 3, TILE_PX - 3);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
            ctx.fillRect(px + 2, py + 2, TILE_PX - 4, 1.5);
          }
        } else if (isForest) {
          // Rich emerald-moss ancient woodland floor + rustic stone woodland footpath
          ctx.fillStyle = road
            ? (alt ? '#8c7a5c' : '#7d6c50')
            : (alt ? '#4b8653' : '#3f7647');
          ctx.fillRect(px, py, TILE_PX, TILE_PX);
          const h = tileHash(x, y);
          if (!road) {
            if ((h & 3) === 0) {
              ctx.fillStyle = 'rgba(134, 239, 172, 0.15)';
              ctx.beginPath();
              ctx.arc(px + 8 + (h % 20), py + 9 + ((h >>> 5) % 20), 2.1, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            ctx.fillStyle = 'rgba(255, 251, 235, 0.10)';
            roundRectPath(ctx, px + 4, py + 4, TILE_PX - 8, TILE_PX - 8, 6);
            ctx.fill();
          }
        } else if (isStadium) {
          // Lush Quidditch Stadium mowed alternating vertical grass stripes!
          const stripeA = (x & 1) === 0;
          ctx.fillStyle = stripeA
            ? (alt ? '#62c842' : '#5bc03c')
            : (alt ? '#50b432' : '#4aab2d');
          ctx.fillRect(px, py, TILE_PX, TILE_PX);
          const h = tileHash(x, y);
          if ((h & 7) === 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.fillRect(px + 8, py + 12, 5, 1.5);
          }
        } else if (isMaze) {
          // Moonlit Triwizard ancient labyrinth carved flagstones!
          const inSanctuary = Math.abs(x - midX) <= 2 && Math.abs(y - midY) <= 1;
          ctx.fillStyle = inSanctuary
            ? (alt ? '#5b8a78' : '#507d6c')
            : road
              ? (alt ? '#4e7c6a' : '#446f5e')
              : (alt ? '#3f6b59' : '#355d4d');
          ctx.fillRect(px, py, TILE_PX, TILE_PX);
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.10)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, TILE_PX - 1, TILE_PX - 1);
          const h = tileHash(x, y);
          if ((h % 5) === 0) {
            ctx.fillStyle = 'rgba(34, 197, 94, 0.14)';
            ctx.beginPath();
            ctx.arc(px + 5 + (h % 10), py + 32, 3.0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = road
            ? (alt ? map.palette.laneA : map.palette.laneB)
            : (alt ? map.palette.floorA : map.palette.floorB);
          ctx.fillRect(px, py, TILE_PX, TILE_PX);

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, TILE_PX - 1, TILE_PX - 1);

          if (road) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.05)';
            ctx.fillRect(px + 2, py + TILE_PX - 2, TILE_PX - 4, 1.5);
          }
        }
      }
    }

    // 3. Raised Curbs, Pitch Chalk Markings, Sanctuary Emblems & Banners!
    if (isVillage) {
      drawRaisedRoadCurbs(ctx, map, gridW, gridH, 'village');

      const bRed = this.atlas.getAsset('tile.village.bannerRed');
      const bBlue = this.atlas.getAsset('tile.village.bannerBlue');
      const drawVillageBanner = (img, cx, footY) => {
        if (!img) return;
        const crop = this.atlas.getOpaqueBBox(img);
        const bw = 20;
        const bh = 31;
        drawSoftShadow(ctx, cx, footY - 1, 8.5, 3.2, 0.28);
        if (crop) {
          ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, cx - bw * 0.5, footY - bh, bw, bh);
        } else {
          ctx.drawImage(img, cx - bw * 0.5, footY - bh, bw, bh);
        }
      };
      if (!isMega) {
        drawVillageBanner(bRed, 4.5 * TILE_PX, TOP_PAD + 2.80 * TILE_PX);
        drawVillageBanner(bBlue, 10.5 * TILE_PX, TOP_PAD + 2.80 * TILE_PX);
      }
      // Note: On Village Mega (31x25), tiles (13,11) & (17,11) hold TILE.REINFORCED stone walls,
      // so decorative banners are intentionally omitted there instead of being buried under walls.
    } else if (isHogsmeade) {
      drawRaisedRoadCurbs(ctx, map, gridW, gridH, 'hogsmeade');
    } else if (isForest) {
      // Soft mossy earth edge framing the woodland footpath
      ctx.save();
      ctx.strokeStyle = 'rgba(30, 62, 38, 0.34)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(midX * TILE_PX + 1, TOP_PAD, TILE_PX - 2, arenaH);
      ctx.strokeRect(0, TOP_PAD + midY * TILE_PX + 1, worldW, TILE_PX - 2);
      ctx.restore();
    } else if (isStadium) {
      // Crisp white chalk Quidditch Stadium pitch markings!
      const cx = worldW * 0.5;
      const cy = TOP_PAD + arenaH * 0.5;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.lineWidth = 3.2;
      // Outer pitch touchline
      ctx.strokeRect(TILE_PX * 0.5, TOP_PAD + TILE_PX * 0.5, worldW - TILE_PX, arenaH - TILE_PX);
      // Halfway line
      ctx.beginPath();
      ctx.moveTo(cx, TOP_PAD + TILE_PX * 0.5);
      ctx.lineTo(cx, TOP_PAD + arenaH - TILE_PX * 0.5);
      ctx.stroke();
      // Central Snitch starting circle + inner gold ring
      ctx.beginPath();
      ctx.arc(cx, cy, TILE_PX * 2.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.52)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, TILE_PX * 1.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      // Left & right scoring semi-circles
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(TILE_PX * 0.5, cy, TILE_PX * 3.8, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(worldW - TILE_PX * 0.5, cy, TILE_PX * 3.8, Math.PI * 0.5, Math.PI * 1.5);
      ctx.stroke();
      ctx.restore();
    } else if (isMaze) {
      // Triwizard Sanctuary inlaid silver-cyan glowing runic circle at center!
      const cup = map.cupPos || { x: midX, y: midY };
      const cx = (cup.x + 0.5) * TILE_PX;
      const cy = TOP_PAD + (cup.y + 0.5) * TILE_PX;
      ctx.save();
      const sg = ctx.createRadialGradient(cx, cy, 8, cx, cy, TILE_PX * 2.4);
      sg.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
      sg.addColorStop(0.55, 'rgba(56, 189, 248, 0.16)');
      sg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(cx, cy, TILE_PX * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.42)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, TILE_PX * 1.85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 242, 255, 0.36)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, TILE_PX * 1.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (theme === 'diagon') {
      ctx.save();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
      ctx.lineWidth = 2;
      ctx.strokeRect(midX * TILE_PX + 1, TOP_PAD, TILE_PX - 2, arenaH);
      ctx.strokeRect(0, TOP_PAD + midY * TILE_PX + 1, worldW, TILE_PX - 2);
      ctx.restore();
    } else if (theme === 'greathall') {
      const cx = (midX + 0.5) * TILE_PX;
      const cy = TOP_PAD + (midY + 0.5) * TILE_PX;
      const medImg = this.atlas.getAsset('tile.greathall.medallion');

      ctx.save();
      ctx.strokeStyle = 'rgba(180, 134, 58, 0.30)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, isMega ? 148 : 114, 0, Math.PI * 2);
      ctx.stroke();

      if (medImg) {
        ctx.globalAlpha = 0.38;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const sz = isMega ? 276 : 216;
        ctx.drawImage(medImg, cx - sz * 0.5, cy - sz * 0.5, sz, sz);
      } else {
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#ca8a04';
        ctx.beginPath();
        ctx.arc(cx, cy, isMega ? 112 : 88, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (this.floorCache.size >= MAX_FLOOR_CACHE) {
      const oldestKey = this.floorCache.keys().next().value;
      if (oldestKey) this.floorCache.delete(oldestKey);
    }
    this.floorCache.set(cacheKey, canvas);
    return canvas;
  }

  spawnParticles(gx, gy, color, count = 10, speed = 85, size = 4) {
    const px = gx * TILE_PX;
    const py = TOP_PAD + gy * TILE_PX;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x: px + (Math.random() - 0.5) * 10,
        y: py + (Math.random() - 0.5) * 10,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 24,
        life: 0.25 + Math.random() * 0.34,
        maxLife: 0.58,
        color,
        size: size * (0.75 + Math.random() * 0.55),
        gravity: 240,
        shape: 'circle',
        rot: 0,
        vrot: 0
      });
    }
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
  }

  spawnStyledParticle(opts) {
    this.particles.push({
      x: opts.x,
      y: opts.y,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      life: opts.life || 0.45,
      maxLife: opts.life || 0.45,
      color: opts.color || '#fef08a',
      size: opts.size || 4.5,
      gravity: opts.gravity ?? 120,
      shape: opts.shape || 'circle',
      rot: opts.rot ?? Math.random() * Math.PI * 2,
      vrot: opts.vrot ?? (Math.random() - 0.5) * 8,
      sway: opts.sway || 0
    });
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
  }

  spawnSoftPuff(px, py, color = 'rgba(255,255,255,0.68)', size = 4.2, vx = 0, vy = -10, life = 0.28) {
    this.particles.push({
      x: px,
      y: py,
      vx,
      vy,
      life,
      maxLife: life,
      color,
      size,
      gravity: -18,
      shape: 'circle',
      rot: 0,
      vrot: 0
    });
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
  }

  spawnDebrisPiece(opts) {
    const slot = this.debris[this.debrisCursor];
    this.debrisCursor = (this.debrisCursor + 1) % MAX_DEBRIS;
    slot.active = true;
    slot.x = opts.x;
    slot.y = opts.y;
    slot.groundY = opts.groundY;
    slot.vx = opts.vx;
    slot.vy = opts.vy;
    slot.rot = opts.rot ?? Math.random() * Math.PI * 2;
    slot.vrot = opts.vrot ?? (Math.random() - 0.5) * 14;
    slot.w = opts.w || 6;
    slot.h = opts.h || 4;
    slot.color = opts.color || '#ea580c';
    slot.stroke = opts.stroke || null;
    slot.shape = opts.shape || 'rect';
    slot.life = opts.life || 0.62;
    slot.maxLife = slot.life;
    slot.gravity = opts.gravity ?? 440;
    slot.bounced = false;
  }

  spawnMaterialDebris(gx, gy, tx, ty, tile, map) {
    const cx = gx * TILE_PX;
    const cy = TOP_PAD + gy * TILE_PX;
    const groundY = cy + 14;
    const theme = map?.theme || 'village';
    const h = tileHash(tx, ty);

    const emit = (count, makePiece) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
        const sp = 52 + Math.random() * 72;
        const base = {
          x: cx + (Math.random() - 0.5) * 12,
          y: cy - 4 + (Math.random() - 0.5) * 10,
          groundY: groundY + (Math.random() - 0.5) * 7,
          vx: Math.cos(a) * sp,
          vy: -115 - Math.random() * 95,
          life: 0.52 + Math.random() * 0.24,
          gravity: 430
        };
        this.spawnDebrisPiece(Object.assign(base, makePiece(i)));
      }
    };

    if (tile === TILE.REINFORCED_CRACKED || tile === TILE.REINFORCED) {
      // Heavy iron-stone chunks + golden shield flecks!
      const stoneCols = ['#64748b', '#475569', '#94a3b8', '#334155'];
      emit(7, (i) => ({
        color: stoneCols[i % stoneCols.length],
        stroke: '#0f172a',
        shape: 'rect',
        w: 7.4,
        h: 5.4
      }));
      emit(3, () => ({
        color: '#facc15',
        stroke: '#854d0e',
        shape: 'star',
        w: 5.6,
        h: 5.6,
        gravity: 260
      }));
      return;
    }

    if (tile === TILE.EXPLOSIVE) {
      // Crimson barrel stave planks + golden hoop shards + blazing sparks!
      emit(7, (i) => ({
        color: i % 2 === 0 ? '#dc2626' : '#991b1b',
        stroke: '#450a0a',
        shape: 'plank',
        w: 9.8,
        h: 3.6,
        vy: -145 - Math.random() * 110
      }));
      emit(4, (i) => ({
        color: i % 2 === 0 ? '#fde047' : '#fb923c',
        stroke: '#9a3412',
        shape: 'star',
        w: 6.2,
        h: 6.2,
        gravity: 200
      }));
      return;
    }

    if (tile === TILE.ICE_WALL) {
      // Sparkling sky-blue & snow-white glacier crystal shards!
      const iceCols = ['#e0f2fe', '#7dd3fc', '#38bdf8', '#ffffff'];
      emit(9, (i) => ({
        color: iceCols[i % iceCols.length],
        stroke: '#0284c7',
        shape: 'shard',
        w: 6.8,
        h: 5.6,
        vy: -125 - Math.random() * 85
      }));
      for (let k = 0; k < 4; k++) {
        this.spawnSoftPuff(
          cx + (Math.random() - 0.5) * 16,
          cy + (Math.random() - 0.5) * 12,
          'rgba(224, 242, 254, 0.78)',
          5.5 + Math.random() * 3,
          (Math.random() - 0.5) * 26,
          -16 - Math.random() * 12,
          0.38
        );
      }
      return;
    }

    if (tile === TILE.BUSH) {
      const leafCols = theme === 'hogsmeade'
        ? ['#0f766e', '#14b8a6', '#e0f2fe', '#ef4444']
        : theme === 'forest' || theme === 'maze'
          ? ['#15803d', '#34d399', '#10b981', '#065f46']
          : ['#22c55e', '#4ade80', '#86efac', '#16a34a'];
      emit(8, (i) => ({
        color: leafCols[i % leafCols.length],
        stroke: '#14532d',
        shape: 'leaf',
        w: 7,
        h: 4,
        gravity: 210,
        vy: -85 - Math.random() * 65,
        life: 0.62 + Math.random() * 0.2
      }));
      return;
    }

    if (theme === 'hogsmeade') {
      if (tile === TILE.SOFT_ALT) {
        // Adorable Snowman: snowballs + Gryffindor red-gold scarf strips + carrot chip!
        emit(6, () => ({
          color: '#f8fafc',
          stroke: '#93c5fd',
          shape: 'droplet',
          w: 6.4,
          h: 6.4,
          gravity: 340
        }));
        emit(3, (i) => ({
          color: i % 2 === 0 ? '#dc2626' : '#facc15',
          stroke: '#7f1d1d',
          shape: 'ribbon',
          w: 9,
          h: 2.8,
          gravity: 190
        }));
        this.spawnDebrisPiece({
          x: cx, y: cy - 8, groundY,
          vx: (Math.random() - 0.5) * 50, vy: -140,
          color: '#f97316', stroke: '#9a3412', shape: 'wedge', w: 6, h: 3.5, life: 0.62, gravity: 390
        });
      } else {
        // Butterbeer barrel / snowy crate: oak planks + snow puffs
        emit(6, (i) => ({
          color: i % 2 === 0 ? '#b45309' : '#78350f',
          stroke: '#451a03',
          shape: 'plank',
          w: 9.2,
          h: 3.5
        }));
        emit(3, () => ({
          color: '#f0f9ff',
          stroke: '#7dd3fc',
          shape: 'rect',
          w: 5.5,
          h: 4.5,
          gravity: 260
        }));
      }
      return;
    }

    if (theme === 'forest') {
      if (tile === TILE.SOFT_ALT) {
        // Glowing forest mushroom: violet/cyan caps & sparkling spores
        const mushCols = ['#c084fc', '#a855f7', '#67e8f9', '#f1f5f9'];
        emit(7, (i) => ({
          color: mushCols[i % mushCols.length],
          stroke: '#3b0764',
          shape: 'wedge',
          w: 6.8,
          h: 4.8
        }));
      } else {
        // Mossy Rune Boulder: granite chunks + moss & emerald rune sparks
        const rockCols = ['#64748b', '#475569', '#22c55e', '#94a3b8'];
        emit(7, (i) => ({
          color: rockCols[i % rockCols.length],
          stroke: '#1e293b',
          shape: 'rect',
          w: 6.8,
          h: 5.0
        }));
      }
      return;
    }

    if (theme === 'stadium') {
      emit(6, (i) => ({
        color: tile === TILE.SOFT_ALT && i % 2 === 0 ? '#dc2626' : (i % 2 === 0 ? '#b45309' : '#78350f'),
        stroke: '#451a03',
        shape: 'plank',
        w: 9.4,
        h: 3.5
      }));
      emit(4, () => ({
        color: '#facc15',
        stroke: '#a16207',
        shape: 'star',
        w: 5.4,
        h: 5.4,
        gravity: 260
      }));
      return;
    }

    if (theme === 'maze') {
      const urnCols = ['#d6c7a1', '#9a8b68', '#64748b', '#fde047'];
      emit(7, (i) => ({
        color: urnCols[i % urnCols.length],
        stroke: '#3f3828',
        shape: i === 6 ? 'star' : 'shard',
        w: 6.8,
        h: 5.0
      }));
      return;
    }

    if (theme === 'village') {
      if (tile === TILE.SOFT_ALT) {
        // Pumpkin: glowing orange wedges + bright gold seeds + green stem
        emit(6, (i) => ({
          color: i % 2 === 0 ? '#fb923c' : '#f97316',
          stroke: '#9a3412',
          shape: 'wedge',
          w: 7.5,
          h: 5.5
        }));
        emit(3, () => ({
          color: '#fef08a',
          stroke: '#ca8a04',
          shape: 'seed',
          w: 4.5,
          h: 3,
          vy: -145 - Math.random() * 60
        }));
        this.spawnDebrisPiece({
          x: cx, y: cy - 10, groundY,
          vx: (Math.random() - 0.5) * 40, vy: -155,
          color: '#22c55e', stroke: '#14532d', shape: 'plank', w: 6, h: 3.2, life: 0.65, gravity: 410
        });
      } else if ((h & 1) === 0) {
        // Orange Brick: terracotta chunks + warm dust smoke puffs
        const brickCols = ['#ea580c', '#c2410c', '#fb923c', '#fdba74'];
        emit(8, (i) => ({
          color: brickCols[i % brickCols.length],
          stroke: '#7c2d12',
          shape: 'rect',
          w: 6.8,
          h: 4.8
        }));
        for (let k = 0; k < 4; k++) {
          this.spawnSoftPuff(
            cx + (Math.random() - 0.5) * 16,
            cy + (Math.random() - 0.5) * 12,
            'rgba(254, 215, 170, 0.72)',
            5.8 + Math.random() * 3,
            (Math.random() - 0.5) * 28,
            -18 - Math.random() * 14,
            0.38
          );
        }
      } else {
        // Wooden Crate: spinning wood planks + golden flecks
        emit(6, (i) => ({
          color: i % 2 === 0 ? '#d97706' : '#a16207',
          stroke: '#451a03',
          shape: 'plank',
          w: 9.5,
          h: 3.4
        }));
        emit(3, () => ({
          color: '#fde047',
          stroke: '#a16207',
          shape: 'star',
          w: 5.5,
          h: 5.5,
          gravity: 260
        }));
      }
      return;
    }

    if (theme === 'diagon') {
      if (tile === TILE.SOFT_ALT) {
        // Weasley Gift Box: emerald/orange/violet confetti + golden ribbon strips!
        const confCols = ['#34d399', '#fb923c', '#c084fc', '#f472b6'];
        emit(6, (i) => ({
          color: confCols[i % confCols.length],
          stroke: null,
          shape: 'confetti',
          w: 6.5,
          h: 4.2,
          gravity: 190,
          vy: -130 - Math.random() * 75,
          life: 0.72 + Math.random() * 0.25
        }));
        emit(4, (i) => ({
          color: i % 2 === 0 ? '#fde047' : '#f59e0b',
          stroke: '#854d0e',
          shape: 'ribbon',
          w: 10,
          h: 2.6,
          gravity: 165,
          vy: -120 - Math.random() * 65,
          life: 0.75 + Math.random() * 0.2
        }));
      } else {
        // Diagon Leather Trunk: spinning wood/leather planks + brass gold specks
        emit(6, (i) => ({
          color: i % 2 === 0 ? '#b45309' : '#78350f',
          stroke: '#451a03',
          shape: 'plank',
          w: 9.2,
          h: 3.6
        }));
        emit(3, () => ({
          color: '#fde047',
          stroke: '#92400e',
          shape: 'star',
          w: 5.2,
          h: 5.2,
          gravity: 280
        }));
      }
      return;
    }

    if (theme === 'dungeon') {
      if (tile === TILE.SOFT_ALT) {
        // Potion Rack: sparkling ruby/gold/sapphire/emerald glass shards + green drops
        const glassCols = ['#ef4444', '#fde047', '#38bdf8', '#34d399'];
        emit(7, (i) => ({
          color: glassCols[i % glassCols.length],
          stroke: '#ffffff',
          shape: 'shard',
          w: 6.2,
          h: 5.2,
          vy: -125 - Math.random() * 80
        }));
        emit(3, () => ({
          color: '#4ade80',
          stroke: '#15803d',
          shape: 'droplet',
          w: 5.2,
          h: 5.2,
          gravity: 340
        }));
      } else {
        // Potion Cauldron: emerald potion splashes + iron shards
        emit(6, (i) => ({
          color: i % 2 === 0 ? '#4ade80' : '#86efac',
          stroke: '#15803d',
          shape: 'droplet',
          w: 5.6,
          h: 5.6,
          gravity: 350,
          vy: -135 - Math.random() * 75
        }));
        emit(3, () => ({
          color: '#475569',
          stroke: '#0f172a',
          shape: 'shard',
          w: 6.5,
          h: 4.5
        }));
      }
      return;
    }

    // Great Hall Crate / Crest Chest: oak & crimson wood planks + bright gold glints
    emit(6, (i) => ({
      color: tile === TILE.SOFT_ALT && i % 2 === 0 ? '#dc2626' : (i % 2 === 0 ? '#c47b3a' : '#8c5220'),
      stroke: '#451a03',
      shape: 'plank',
      w: 9.5,
      h: 3.5
    }));
    emit(4, () => ({
      color: '#fde047',
      stroke: '#a16207',
      shape: 'star',
      w: 5.5,
      h: 5.5,
      gravity: 270
    }));
  }

  spawnShockwave(gx, gy, opts = {}) {
    this.shockwaves.push({
      x: gx * TILE_PX,
      y: TOP_PAD + gy * TILE_PX,
      r0: opts.r0 ?? 8,
      r1: opts.r1 ?? 46,
      life: opts.life ?? 0.28,
      maxLife: opts.life ?? 0.28,
      kind: opts.kind || 'explode',
      color: opts.color || '#38f2ff',
      innerColor: opts.innerColor || '#ffffff',
      lineWidth: opts.lineWidth ?? 4.5,
      elliptical: Boolean(opts.elliptical)
    });
    if (this.shockwaves.length > MAX_SHOCKWAVES) {
      this.shockwaves.splice(0, this.shockwaves.length - MAX_SHOCKWAVES);
    }
  }

  spawnFlooVortex(gx, gy, variant = 'A') {
    this.flooVortices.push({
      x: gx * TILE_PX,
      y: TOP_PAD + gy * TILE_PX,
      variant,
      life: 0.56,
      maxLife: 0.56
    });
    if (this.flooVortices.length > MAX_FLOO_VORTICES) {
      this.flooVortices.splice(0, this.flooVortices.length - MAX_FLOO_VORTICES);
    }
  }

  spawnUltEffect(opts) {
    const life = opts.life ?? 0.46;
    this.ultEffects.push({
      ...opts,
      life,
      maxLife: life
    });
    if (this.ultEffects.length > MAX_ULT_EFFECTS) {
      this.ultEffects.splice(0, this.ultEffects.length - MAX_ULT_EFFECTS);
    }
  }

  spawnBushLeaves(gx, gy, count = 4) {
    const px = gx * TILE_PX;
    const py = TOP_PAD + gy * TILE_PX;
    const cols = ['#22c55e', '#4ade80', '#86efac', '#16a34a'];
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const sp = 32 + Math.random() * 44;
      this.spawnStyledParticle({
        x: px + (Math.random() - 0.5) * 14,
        y: py - 2 + (Math.random() - 0.5) * 10,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 18,
        life: 0.48 + Math.random() * 0.22,
        color: cols[i % cols.length],
        size: 5.5,
        gravity: 95,
        shape: 'leaf',
        sway: 14 + Math.random() * 10
      });
    }
  }

  spawnFloatingText(gx, gy, text, color = '#fef08a', scale = 1.0) {
    const px = Math.max(42, Math.min(this.worldW - 42, gx * TILE_PX));
    const py = Math.max(14, TOP_PAD + gy * TILE_PX - 12);
    if (!this.isNearCamera(px, py, CANVAS_W * 0.85)) return;
    this.floatingTexts.push({
      x: px,
      y: py,
      text,
      color,
      scale,
      life: 0.95,
      maxLife: 0.95
    });
    if (this.floatingTexts.length > 32) {
      this.floatingTexts.splice(0, this.floatingTexts.length - 32);
    }
  }

  handleEvents(events = [], map) {
    const flooA = (this.gridW > GRID_W && map?.mega?.flooA) ? map.mega.flooA : map?.flooA;
    const flooB = (this.gridW > GRID_W && map?.mega?.flooB) ? map.mega.flooB : map?.flooB;
    const nearEv = (ev, radius = CANVAS_W * 0.85) => {
      if (typeof ev.x !== 'number' || typeof ev.y !== 'number') return true;
      return this.isNearCamera(ev.x * TILE_PX, TOP_PAD + ev.y * TILE_PX, radius);
    };
    const addCameraShake = (ev, amount) => {
      if (nearEv(ev, CANVAS_W * 0.72)) {
        this.shake = Math.max(this.shake, amount);
      }
    };

    for (const ev of events) {
      if (ev.kind === 'place_bomb') {
        if (ev.id) this.playerDropTimers.set(ev.id, DROP_ANIM_DURATION);
        if (!nearEv(ev)) continue;
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + Math.random() * 0.5;
          this.spawnStyledParticle({
            x: ev.x * TILE_PX + (Math.random() - 0.5) * 6,
            y: TOP_PAD + ev.y * TILE_PX - 8,
            vx: Math.cos(a) * 38,
            vy: Math.sin(a) * 28 - 18,
            life: 0.22,
            color: k % 2 === 0 ? '#fef08a' : '#ffffff',
            size: 4.2,
            gravity: 30,
            shape: 'star'
          });
        }
        this.spawnShockwave(ev.x, ev.y + 0.25, {
          kind: 'bomb_drop',
          r0: 6,
          r1: 24,
          life: 0.26,
          color: '#38bdf8',
          innerColor: '#e0f2fe',
          lineWidth: 2.2,
          elliptical: true
        });
      } else if (ev.kind === 'wall_crack') {
        const tx = Number.isInteger(ev.tx) ? ev.tx : Math.floor(ev.x);
        const ty = Number.isInteger(ev.ty) ? ev.ty : Math.floor(ev.y);
        this.wallCrackTimers.set(`${tx},${ty}`, WALL_CRACK_DURATION);
        if (!nearEv(ev)) continue;
        const cx = (tx + 0.5) * TILE_PX;
        const cy = TOP_PAD + (ty + 0.5) * TILE_PX;
        // Flying stone chips + glowing amber sparks!
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.random() * 0.5;
          const sp = 48 + Math.random() * 62;
          this.spawnDebrisPiece({
            x: cx + (Math.random() - 0.5) * 10,
            y: cy - 4,
            groundY: cy + 14,
            vx: Math.cos(a) * sp,
            vy: -95 - Math.random() * 75,
            color: k % 2 === 0 ? '#64748b' : '#475569',
            stroke: '#0f172a',
            shape: 'rect',
            w: 5.5,
            h: 4.2,
            life: 0.48 + Math.random() * 0.16,
            gravity: 420
          });
        }
        for (let k = 0; k < 5; k++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnStyledParticle({
            x: cx + (Math.random() - 0.5) * 10,
            y: cy + (Math.random() - 0.5) * 10,
            vx: Math.cos(a) * 68,
            vy: Math.sin(a) * 58 - 25,
            life: 0.34,
            color: k % 2 === 0 ? '#fb923c' : '#fef08a',
            size: 4.6,
            gravity: 120,
            shape: 'star'
          });
        }
        addCameraShake(ev, 2.0);
      } else if (ev.kind === 'barrel_boom') {
        const tx = Number.isInteger(ev.tx) ? ev.tx : Math.floor(ev.x);
        const ty = Number.isInteger(ev.ty) ? ev.ty : Math.floor(ev.y);
        if (!nearEv(ev)) continue;
        // Fiery Weasley Explosive Barrel shockwaves + planks + blazing ember sparks!
        this.spawnShockwave(ev.x, ev.y, {
          kind: 'explode',
          r0: 10,
          r1: 66,
          life: 0.36,
          color: '#f97316',
          innerColor: '#fef08a',
          lineWidth: 5.8
        });
        this.spawnShockwave(ev.x, ev.y, {
          kind: 'explode',
          r0: 6,
          r1: 44,
          life: 0.26,
          color: '#ef4444',
          innerColor: '#ffffff',
          lineWidth: 3.6
        });
        this.spawnMaterialDebris(ev.x, ev.y, tx, ty, TILE.EXPLOSIVE, map);
        const fireCols = ['#ef4444', '#f97316', '#fbbf24', '#fef08a'];
        for (let k = 0; k < 18; k++) {
          const a = (k / 18) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
          const sp = 75 + Math.random() * 115;
          this.spawnStyledParticle({
            x: ev.x * TILE_PX + (Math.random() - 0.5) * 8,
            y: TOP_PAD + ev.y * TILE_PX + (Math.random() - 0.5) * 8,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 28,
            life: 0.35 + Math.random() * 0.28,
            color: fireCols[k % fireCols.length],
            size: k % 3 === 0 ? 5.8 : 4.2,
            gravity: 165,
            shape: k % 3 === 0 ? 'star' : 'circle'
          });
        }
        this.spawnFloatingText(ev.x, ev.y - 0.2, 'BÙM!!', '#fb923c', 1.15);
        addCameraShake(ev, 3.8);
      } else if (ev.kind === 'ice_melt') {
        const tx = Number.isInteger(ev.tx) ? ev.tx : Math.floor(ev.x);
        const ty = Number.isInteger(ev.ty) ? ev.ty : Math.floor(ev.y);
        if (!nearEv(ev)) continue;
        this.spawnShockwave(ev.x, ev.y, {
          kind: 'explode',
          r0: 8,
          r1: 38,
          life: 0.30,
          color: '#38bdf8',
          innerColor: '#f0f9ff',
          lineWidth: 3.4
        });
        this.spawnMaterialDebris(ev.x, ev.y, tx, ty, TILE.ICE_WALL, map);
      } else if (ev.kind === 'magic_pass') {
        const tx = Number.isInteger(ev.tx) ? ev.tx : Math.floor(ev.x);
        const ty = Number.isInteger(ev.ty) ? ev.ty : Math.floor(ev.y);
        this.magicPassTimers.set(`${tx},${ty}`, MAGIC_PASS_DURATION);
        if (!nearEv(ev)) continue;
        const cx = (tx + 0.5) * TILE_PX;
        const cy = TOP_PAD + (ty + 0.5) * TILE_PX;
        this.spawnShockwave(tx + 0.5, ty + 0.5, {
          kind: 'explode',
          r0: 10,
          r1: 32,
          life: 0.28,
          color: '#38f2ff',
          innerColor: '#fef08a',
          lineWidth: 3.0
        });
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.random() * 0.4;
          this.spawnStyledParticle({
            x: cx + Math.cos(a) * 10,
            y: cy + Math.sin(a) * 10,
            vx: Math.cos(a) * 48,
            vy: Math.sin(a) * 48 - 10,
            life: 0.32,
            color: k % 2 === 0 ? '#38f2ff' : '#fef08a',
            size: 4.5,
            gravity: 0,
            shape: 'star'
          });
        }
      } else if (ev.kind === 'bumper_bounce') {
        const tx = Number.isInteger(ev.tx) ? ev.tx : Math.floor(ev.x);
        const ty = Number.isInteger(ev.ty) ? ev.ty : Math.floor(ev.y);
        this.bumperTimers.set(`${tx},${ty}`, BUMPER_BOUNCE_DURATION);
        if (!nearEv(ev)) continue;
        const cx = (tx + 0.5) * TILE_PX;
        const cy = TOP_PAD + (ty + 0.5) * TILE_PX;
        this.spawnShockwave(tx + 0.5, ty + 0.5, {
          kind: 'explode',
          r0: 10,
          r1: 40,
          life: 0.28,
          color: '#facc15',
          innerColor: '#ffffff',
          lineWidth: 4.0
        });
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + Math.random() * 0.25;
          const sp = 68 + Math.random() * 58;
          this.spawnStyledParticle({
            x: cx,
            y: cy - 4,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 20,
            life: 0.42 + Math.random() * 0.16,
            color: k % 3 === 0 ? '#ffffff' : (k % 2 === 0 ? '#fde047' : '#fb923c'),
            size: 5.4,
            gravity: 110,
            shape: 'star'
          });
        }
        this.spawnFloatingText(tx + 0.5, ty + 0.25, 'BOING!', '#fde047', 0.96);
        addCameraShake(ev, 2.2);
      } else if (ev.kind === 'explode') {
        if (!nearEv(ev)) continue;
        this.chainExplodeCount = Math.min(8, this.chainExplodeCount + 1);
        this.chainExplodeTimer = 0.22;
        const power = ev.power || 2;
        const col = ev.isBarrel ? '#fb923c' : (ev.isBoss ? '#c084fc' : '#22d3ee');
        this.spawnParticles(ev.x, ev.y, col, 16, 125, 5);
        this.spawnParticles(ev.x, ev.y, '#ffffff', 10, 98, 3.8);

        this.spawnShockwave(ev.x, ev.y, {
          kind: 'explode',
          r0: 8,
          r1: 36 + Math.min(5, power) * 5.5,
          life: 0.28,
          color: ev.isBarrel ? '#f97316' : (ev.isBoss ? '#c084fc' : '#38f2ff'),
          innerColor: ev.isBarrel ? '#fef08a' : '#ffffff',
          lineWidth: 4.8
        });

        const armDist = Math.min(4.2, power) * TILE_PX * 0.65;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dy] of dirs) {
          for (let k = 0; k < 2; k++) {
            const spread = (Math.random() - 0.5) * 42;
            const speed = 135 + Math.random() * 85;
            this.spawnStyledParticle({
              x: ev.x * TILE_PX + dx * armDist * (0.45 + k * 0.35),
              y: TOP_PAD + ev.y * TILE_PX + dy * armDist * (0.45 + k * 0.35),
              vx: dx * speed + (dy !== 0 ? spread : 0),
              vy: dy * speed + (dx !== 0 ? spread : 0) - 18,
              life: 0.26 + Math.random() * 0.14,
              color: k === 0 ? '#ffffff' : col,
              size: 4.4 - k * 0.8,
              gravity: 210,
              shape: 'circle'
            });
          }
        }

        const microShake = Math.min(4.0, 1.8 + Math.min(4, this.chainExplodeCount - 1) * 0.45 + Math.min(3, power - 1) * 0.22);
        addCameraShake(ev, microShake);
      } else if (ev.kind === 'block_break') {
        if (!nearEv(ev)) continue;
        const tx = Number.isInteger(ev.tx) ? ev.tx : Math.floor(ev.x);
        const ty = Number.isInteger(ev.ty) ? ev.ty : Math.floor(ev.y);
        const tileCol = ev.tile === TILE.BUSH
          ? '#4ade80'
          : ev.tile === TILE.REINFORCED_CRACKED
            ? '#94a3b8'
            : ev.tile === TILE.SOFT_ALT
              ? (map?.palette?.altTop || '#fbbf24')
              : (map?.palette?.softTop || '#f97316');
        this.blockBreaks.push({
          x: ev.x * TILE_PX,
          y: TOP_PAD + ev.y * TILE_PX,
          color: tileCol,
          life: 0.28,
          maxLife: 0.28
        });
        this.spawnMaterialDebris(ev.x, ev.y, tx, ty, ev.tile, map);
      } else if (ev.kind === 'trapped') {
        if (!nearEv(ev)) continue;
        this.spawnParticles(ev.x, ev.y, '#7dd3fc', 12, 75, 4.5);
      } else if (ev.kind === 'rescue' || ev.kind === 'needle_escape') {
        if (!nearEv(ev)) continue;
        const isNeedle = ev.kind === 'needle_escape';
        const accent = isNeedle ? '#f472b6' : '#4ade80';
        this.spawnParticles(ev.x, ev.y, '#e0f2fe', 14, 105, 4.2);
        this.spawnShockwave(ev.x, ev.y - 0.15, {
          kind: 'rainbow_burst',
          r0: 14,
          r1: 46,
          life: 0.36,
          lineWidth: 4.0
        });
        const starCols = ['#fef08a', '#ffffff', accent, '#38bdf8'];
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2 + Math.random() * 0.3;
          const sp = 68 + Math.random() * 62;
          this.spawnStyledParticle({
            x: ev.x * TILE_PX,
            y: TOP_PAD + ev.y * TILE_PX - 8,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 24,
            life: 0.45 + Math.random() * 0.22,
            color: starCols[k % starCols.length],
            size: 5.5 + Math.random() * 2.2,
            gravity: 95,
            shape: 'star'
          });
        }
        this.spawnFloatingText(ev.x, ev.y, isNeedle ? 'KIM THOÁT!' : 'CỨU BỒ!', accent, 1.08);
      } else if (ev.kind === 'pop_ko') {
        if (!nearEv(ev)) continue;
        this.spawnParticles(ev.x, ev.y, '#22d3ee', 20, 135, 5.2);
        this.spawnParticles(ev.x, ev.y, '#ffffff', 12, 105, 4.0);
        this.spawnShockwave(ev.x, ev.y - 0.2, {
          kind: 'explode',
          r0: 14,
          r1: 52,
          life: 0.34,
          color: '#38f2ff',
          innerColor: '#ffffff',
          lineWidth: 5.0
        });
        addCameraShake(ev, 3.8);
        this.koAnims.push({
          x: ev.x * TILE_PX,
          y: TOP_PAD + ev.y * TILE_PX,
          charId: ev.charId || 'harry',
          life: 1.05,
          maxLife: 1.05
        });
        // Spawn BỤP KO! cleanly high above the rising emerald spirit ghost so text NEVER covers the ghost's face!
        this.spawnFloatingText(ev.x, ev.y - 1.38, 'BỤP KO!', '#7dd3fc', 1.22);
      } else if (ev.kind === 'mount_save') {
        if (!nearEv(ev)) continue;
        this.spawnParticles(ev.x, ev.y, '#fef08a', 14, 100, 5);
        this.spawnFloatingText(ev.x, ev.y, 'ĐỠ ĐÒN!', '#fde047', 1.05);
      } else if (ev.kind === 'floo_tp' || ev.kind === 'floo_teleport') {
        const tx = Math.floor(ev.x);
        const ty = Math.floor(ev.y);
        const isPairB = Boolean(flooB?.some((f) => f.x === tx && f.y === ty));
        const variant = isPairB ? 'B' : 'A';
        const flooCol = isPairB ? '#c084fc' : '#34d399';
        const pairList = isPairB ? flooB : flooA;
        if (pairList && pairList.length) {
          for (const f of pairList) {
            this.spawnFlooVortex(f.x + 0.5, f.y + 0.5, variant);
          }
        } else {
          this.spawnFlooVortex(ev.x, ev.y, variant);
        }
        if (!nearEv(ev)) continue;
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2;
          this.spawnStyledParticle({
            x: ev.x * TILE_PX + Math.cos(a) * 8,
            y: TOP_PAD + ev.y * TILE_PX + Math.sin(a) * 5,
            vx: Math.cos(a) * 48,
            vy: -55 - Math.random() * 65,
            life: 0.45 + Math.random() * 0.22,
            color: k % 3 === 0 ? '#ffffff' : flooCol,
            size: 4.8,
            gravity: -25,
            shape: 'star'
          });
        }
      } else if (ev.kind === 'fire_dart') {
        if (!nearEv(ev)) continue;
        for (let k = 0; k < 5; k++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnStyledParticle({
            x: ev.x * TILE_PX,
            y: TOP_PAD + ev.y * TILE_PX - 4,
            vx: Math.cos(a) * 52,
            vy: Math.sin(a) * 52,
            life: 0.24,
            color: k % 2 === 0 ? '#c084fc' : '#fde047',
            size: 4.5,
            gravity: 0,
            shape: 'star'
          });
        }
      } else if (ev.kind === 'kick_bomb') {
        if (!nearEv(ev)) continue;
        for (let k = 0; k < 5; k++) {
          this.spawnSoftPuff(
            ev.x * TILE_PX + (Math.random() - 0.5) * 10,
            TOP_PAD + ev.y * TILE_PX + 10,
            'rgba(224, 242, 254, 0.72)',
            4.5,
            (Math.random() - 0.5) * 35,
            -12,
            0.26
          );
        }
      } else if (ev.kind === 'pickup') {
        if (!nearEv(ev)) continue;
        const meta = PICKUP_LABELS[ev.item] || { text: '+VẬT PHẨM!', color: '#fef08a' };
        this.spawnParticles(ev.x, ev.y, meta.color, 10, 78, 3.8);
        this.spawnParticles(ev.x, ev.y, '#ffffff', 5, 55, 2.8);
        this.spawnFloatingText(ev.x, ev.y, meta.text, meta.color, 1.0);
      } else if (ev.kind === 'boss_attack') {
        const bCol = BOSS_BY_ID[ev.bossId]?.color || '#a855f7';
        this.spawnParticles(ev.x, ev.y, bCol, 16, 115, 5.2);
        this.spawnShockwave(ev.x, ev.y + 0.5, {
          kind: 'boss_attack',
          r0: 18,
          r1: 118,
          life: 0.44,
          color: bCol,
          innerColor: '#fde047',
          lineWidth: 5.0,
          elliptical: true
        });
        addCameraShake(ev, 2.6);
      } else if (ev.kind === 'boss_phase2') {
        const bCol = BOSS_BY_ID[ev.bossId]?.color || '#f97316';
        this.shake = Math.max(this.shake, 7.5);
        this.spawnShockwave(ev.x, ev.y + 0.3, {
          kind: 'boss_attack',
          r0: 20,
          r1: 148,
          life: 0.58,
          color: bCol,
          innerColor: '#fef08a',
          lineWidth: 6.2,
          elliptical: true
        });
        this.spawnShockwave(ev.x, ev.y, {
          kind: 'explode',
          r0: 12,
          r1: 96,
          life: 0.44,
          color: '#ef4444',
          innerColor: '#ffffff',
          lineWidth: 4.5
        });
        const burstCols = [bCol, '#fef08a', '#fb923c', '#ffffff'];
        for (let k = 0; k < 30; k++) {
          const a = (k / 30) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
          const sp = 85 + Math.random() * 140;
          this.spawnStyledParticle({
            x: ev.x * TILE_PX,
            y: TOP_PAD + ev.y * TILE_PX - 12,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 36,
            life: 0.48 + Math.random() * 0.34,
            color: burstCols[k % burstCols.length],
            size: k % 2 === 0 ? 6.4 : 4.6,
            gravity: 120,
            shape: k % 2 === 0 ? 'star' : 'circle'
          });
        }
        this.spawnFloatingText(ev.x, ev.y - 0.9, 'TRÙM NỔI GIẬN!', '#fb923c', 1.34);
      } else if (ev.kind === 'boss_hit' || ev.kind === 'boss_defeated') {
        this.spawnParticles(ev.x, ev.y, '#fde047', ev.kind === 'boss_defeated' ? 40 : 18, 135, 6);
        addCameraShake(ev, ev.kind === 'boss_defeated' ? 4.4 : 3.4);
        const defeatTitle = ev.name ? `HẠ GỤC ${String(ev.name).toUpperCase()}!` : 'HẠ GỤC TRÙM!';
        this.spawnFloatingText(
          ev.x,
          ev.y - 0.5,
          ev.kind === 'boss_defeated' ? defeatTitle : '-1 HP!',
          '#fde047',
          ev.kind === 'boss_defeated' ? 1.24 : 1.05
        );
      } else if (ev.kind === 'ult_cast') {
        const ultId = ev.ultId || 'apparate';
        if (ultId === 'apparate') {
          const fx = typeof ev.fromX === 'number' ? ev.fromX : ev.x;
          const fy = typeof ev.fromY === 'number' ? ev.fromY : ev.y;
          this.spawnUltEffect({
            kind: 'apparate_beam',
            x1: fx * TILE_PX,
            y1: TOP_PAD + fy * TILE_PX,
            x2: ev.x * TILE_PX,
            y2: TOP_PAD + ev.y * TILE_PX,
            life: 0.48
          });
          this.spawnShockwave(fx, fy, {
            kind: 'explode',
            r0: 8,
            r1: 38,
            life: 0.32,
            color: '#a855f7',
            innerColor: '#fef08a',
            lineWidth: 3.6
          });
          this.spawnShockwave(ev.x, ev.y, {
            kind: 'explode',
            r0: 10,
            r1: 46,
            life: 0.36,
            color: '#c084fc',
            innerColor: '#ffffff',
            lineWidth: 4.2
          });
          for (const [tx, ty] of [[fx, fy], [ev.x, ev.y]]) {
            if (!this.isNearCamera(tx * TILE_PX, TOP_PAD + ty * TILE_PX, CANVAS_W * 0.9)) continue;
            for (let k = 0; k < 10; k++) {
              const a = (k / 10) * Math.PI * 2 + Math.random() * 0.3;
              const sp = 48 + Math.random() * 64;
              this.spawnStyledParticle({
                x: tx * TILE_PX,
                y: TOP_PAD + ty * TILE_PX - 6,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp - 20,
                life: 0.36 + Math.random() * 0.2,
                color: k % 2 === 0 ? '#c084fc' : '#fde047',
                size: 5.0,
                gravity: 20,
                shape: 'star'
              });
            }
          }
          this.spawnFloatingText(ev.x, ev.y - 0.35, 'ĐỘN THỔ!', '#d8b4fe', 1.06);
        } else if (ultId === 'patronus') {
          if (!nearEv(ev)) continue;
          const radPx = (ev.radius || 3.2) * TILE_PX;
          this.spawnShockwave(ev.x, ev.y, {
            kind: 'explode',
            r0: 12,
            r1: radPx,
            life: 0.46,
            color: '#38bdf8',
            innerColor: '#ffffff',
            lineWidth: 5.6
          });
          this.spawnShockwave(ev.x, ev.y, {
            kind: 'explode',
            r0: 8,
            r1: radPx * 0.78,
            life: 0.38,
            color: '#e0f2fe',
            innerColor: '#7dd3fc',
            lineWidth: 3.4
          });
          for (let k = 0; k < 22; k++) {
            const a = (k / 22) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
            const sp = 120 + Math.random() * (radPx * 1.15);
            this.spawnStyledParticle({
              x: ev.x * TILE_PX,
              y: TOP_PAD + ev.y * TILE_PX - 6,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              life: 0.42 + Math.random() * 0.24,
              color: k % 3 === 0 ? '#ffffff' : (k % 3 === 1 ? '#bae6fd' : '#38bdf8'),
              size: 5.8 + Math.random() * 2.0,
              gravity: 0,
              shape: 'star'
            });
          }
          this.spawnFloatingText(ev.x, ev.y - 0.4, 'HỘ MỆNH!', '#7dd3fc', 1.12);
        } else if (ultId === 'protego') {
          if (!nearEv(ev)) continue;
          this.spawnUltEffect({
            kind: 'protego_hex',
            x: ev.x * TILE_PX,
            y: TOP_PAD + ev.y * TILE_PX - 12,
            life: 0.54
          });
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            const sp = 55 + Math.random() * 55;
            this.spawnStyledParticle({
              x: ev.x * TILE_PX + Math.cos(a) * 14,
              y: TOP_PAD + ev.y * TILE_PX - 12 + Math.sin(a) * 14,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp - 12,
              life: 0.42,
              color: k % 2 === 0 ? '#22d3ee' : '#fef08a',
              size: 5.0,
              gravity: 30,
              shape: 'star'
            });
          }
          this.spawnFloatingText(ev.x, ev.y - 0.35, 'PROTEGO!', '#22d3ee', 1.10);
        } else if (ultId === 'fiendfyre') {
          if (!nearEv(ev)) continue;
          this.spawnShockwave(ev.x, ev.y, {
            kind: 'explode',
            r0: 10,
            r1: 70,
            life: 0.42,
            color: '#f97316',
            innerColor: '#fef08a',
            lineWidth: 5.8
          });
          const fCols = ['#f97316', '#facc15', '#ef4444', '#fef08a'];
          for (let k = 0; k < 20; k++) {
            const a = (k / 20) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
            const sp = 75 + Math.random() * 110;
            this.spawnStyledParticle({
              x: ev.x * TILE_PX,
              y: TOP_PAD + ev.y * TILE_PX - 6,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp - 24,
              life: 0.38 + Math.random() * 0.25,
              color: fCols[k % fCols.length],
              size: k % 2 === 0 ? 5.8 : 4.2,
              gravity: 110,
              shape: k % 2 === 0 ? 'star' : 'circle'
            });
          }
          this.spawnFloatingText(ev.x, ev.y - 0.4, 'FIENDFYRE!', '#fb923c', 1.18);
          addCameraShake(ev, 2.8);
        } else if (ultId === 'leviosa') {
          if (!nearEv(ev)) continue;
          this.spawnUltEffect({
            kind: 'leviosa_wind',
            x: ev.x * TILE_PX,
            y: TOP_PAD + ev.y * TILE_PX - 6,
            life: 0.50
          });
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            this.spawnStyledParticle({
              x: ev.x * TILE_PX + Math.cos(a) * 14,
              y: TOP_PAD + ev.y * TILE_PX + Math.sin(a) * 6,
              vx: Math.cos(a + 1.2) * 58,
              vy: -48 - Math.random() * 44,
              life: 0.40 + Math.random() * 0.18,
              color: k % 2 === 0 ? '#facc15' : '#fef9c3',
              size: 4.8,
              gravity: -15,
              shape: 'star'
            });
          }
          this.spawnFloatingText(ev.x, ev.y - 0.4, 'LEVIOSA!', '#facc15', 1.12);
        }
      } else if (ev.kind === 'shield_block') {
        if (!nearEv(ev)) continue;
        const cx = ev.x * TILE_PX;
        const cy = TOP_PAD + ev.y * TILE_PX - 10;
        const shardCols = ['#22d3ee', '#67e8f9', '#fef08a', '#ffffff'];
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
          const sp = 68 + Math.random() * 78;
          this.spawnDebrisPiece({
            x: cx + Math.cos(a) * 10,
            y: cy + Math.sin(a) * 8,
            groundY: cy + 26,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 65,
            color: shardCols[k % shardCols.length],
            stroke: '#0284c7',
            shape: 'shard',
            w: 6.4,
            h: 5.2,
            life: 0.48 + Math.random() * 0.2,
            gravity: 320
          });
        }
        this.spawnShockwave(ev.x, ev.y - 0.2, {
          kind: 'explode',
          r0: 12,
          r1: 44,
          life: 0.30,
          color: '#22d3ee',
          innerColor: '#ffffff',
          lineWidth: 4.2
        });
        this.spawnFloatingText(ev.x, ev.y - 0.35, 'CHẮN ĐÒN!', '#22d3ee', 1.12);
      } else if (ev.kind === 'remote_detonate') {
        if (!nearEv(ev)) continue;
        this.spawnUltEffect({
          kind: 'remote_bolt',
          x: ev.x * TILE_PX,
          y: TOP_PAD + ev.y * TILE_PX - 10,
          life: 0.38
        });
        this.spawnShockwave(ev.x, ev.y, {
          kind: 'explode',
          r0: 10,
          r1: 52,
          life: 0.30,
          color: '#e879f9',
          innerColor: '#fef08a',
          lineWidth: 4.2
        });
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + Math.random() * 0.3;
          const sp = 68 + Math.random() * 75;
          this.spawnStyledParticle({
            x: ev.x * TILE_PX,
            y: TOP_PAD + ev.y * TILE_PX - 8,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 18,
            life: 0.34,
            color: k % 2 === 0 ? '#e879f9' : '#fef08a',
            size: 5.0,
            gravity: 40,
            shape: 'star'
          });
        }
        this.spawnFloatingText(ev.x, ev.y - 0.35, 'KÍCH NỔ!', '#e879f9', 1.14);
        addCameraShake(ev, 2.4);
      } else if (ev.kind === 'stun') {
        if (!nearEv(ev)) continue;
        this.spawnShockwave(ev.x, ev.y - 0.35, {
          kind: 'explode',
          r0: 8,
          r1: 36,
          life: 0.30,
          color: '#facc15',
          innerColor: '#ffffff',
          lineWidth: 3.6
        });
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const sp = 52 + Math.random() * 55;
          this.spawnStyledParticle({
            x: ev.x * TILE_PX,
            y: TOP_PAD + ev.y * TILE_PX - 18,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 28,
            life: 0.42 + Math.random() * 0.16,
            color: k % 2 === 0 ? '#facc15' : '#ffffff',
            size: 5.6,
            gravity: 110,
            shape: 'star'
          });
        }
        this.spawnFloatingText(ev.x, ev.y - 0.45, 'CHOÁNG!', '#facc15', 1.14);
      } else if (ev.kind === 'throw_bomb') {
        const fx = typeof ev.fromX === 'number' ? ev.fromX : ev.x;
        const fy = typeof ev.fromY === 'number' ? ev.fromY : ev.y;
        const tx = typeof ev.toX === 'number' ? ev.toX : fx;
        const ty = typeof ev.toY === 'number' ? ev.toY : fy;
        if (typeof fx === 'number' && typeof fy === 'number') {
          if (!this.isNearCamera(fx * TILE_PX, TOP_PAD + fy * TILE_PX, CANVAS_W * 0.9)) continue;
          this.spawnUltEffect({
            kind: 'throw_arc',
            x1: fx * TILE_PX,
            y1: TOP_PAD + fy * TILE_PX,
            x2: tx * TILE_PX,
            y2: TOP_PAD + ty * TILE_PX,
            life: 0.34
          });
          const ang = Math.atan2(ty - fy, tx - fx);
          for (let k = 0; k < 6; k++) {
            const sp = 42 + k * 14;
            this.spawnSoftPuff(
              fx * TILE_PX + Math.cos(ang) * (k * 4),
              TOP_PAD + fy * TILE_PX + Math.sin(ang) * (k * 4) - 6,
              k % 2 === 0 ? 'rgba(254, 240, 138, 0.78)' : 'rgba(255, 255, 255, 0.72)',
              3.8 + (k % 2),
              Math.cos(ang) * sp,
              Math.sin(ang) * sp - 22,
              0.26
            );
          }
        }
      } else if (ev.kind === 'killstreak') {
        const bursts = (ev.count || 2) >= 3 ? [0.24, 0.50, 0.76] : [0.32, 0.68];
        const fwCols = ['#fde047', '#facc15', '#ffffff', '#fb923c', '#38bdf8'];
        for (let bi = 0; bi < bursts.length; bi++) {
          const cx = this.camX + this.viewW * bursts[bi];
          const cy = this.camY + this.viewH * (0.24 + (bi % 2) * 0.12);
          for (let k = 0; k < 14; k++) {
            const a = (k / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
            const sp = 62 + Math.random() * 98;
            this.spawnStyledParticle({
              x: cx,
              y: cy,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp - 22,
              life: 0.55 + Math.random() * 0.35,
              color: fwCols[k % fwCols.length],
              size: k % 2 === 0 ? 6.2 : 4.8,
              gravity: 135,
              shape: k % 3 === 0 ? 'confetti' : 'star',
              sway: k % 3 === 0 ? 14 : 0
            });
          }
        }
      } else if (ev.kind === 'loot_drop') {
        if (!nearEv(ev)) continue;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const sp = 42 + Math.random() * 44;
          this.spawnStyledParticle({
            x: ev.x * TILE_PX,
            y: TOP_PAD + ev.y * TILE_PX,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 24,
            life: 0.40,
            color: k % 2 === 0 ? '#fde047' : '#ffffff',
            size: 4.5,
            gravity: 95,
            shape: 'star'
          });
        }
      } else if (ev.kind === 'monster_ko') {
        if (!nearEv(ev)) continue;
        this.spawnParticles(ev.x, ev.y, '#c084fc', 16, 110, 4.8);
        this.spawnParticles(ev.x, ev.y, '#fef08a', 8, 82, 3.6);
        const comboTag = ev.combo >= 2 ? ` ×${ev.combo}` : '';
        this.spawnFloatingText(ev.x, ev.y - 0.2, `+${ev.score || 120}${comboTag}`, '#fef08a', ev.combo >= 3 ? 1.15 : 0.98);
        addCameraShake(ev, 1.8);
      } else if (ev.kind === 'relic_pickup') {
        this.spawnParticles(ev.x, ev.y, '#fde047', 20, 118, 5.0);
        this.spawnShockwave(ev.x, ev.y, { kind: 'explode', r0: 8, r1: 46, life: 0.34, color: '#facc15', innerColor: '#ffffff', lineWidth: 4.0 });
        this.spawnFloatingText(ev.x, ev.y - 0.25, '✨ +CỔ VẬT!', '#fef08a', 1.18);
      } else if (ev.kind === 'totem_break') {
        this.spawnParticles(ev.x, ev.y, '#a855f7', 24, 128, 5.4);
        this.spawnShockwave(ev.x, ev.y, { kind: 'explode', r0: 10, r1: 58, life: 0.36, color: '#c084fc', innerColor: '#fef08a', lineWidth: 4.6 });
        this.spawnFloatingText(ev.x, ev.y - 0.3, 'PHÁ TRỤ HẮC ÁM!', '#e879f9', 1.16);
        addCameraShake(ev, 3.2);
      } else if (ev.kind === 'portal_open') {
        this.spawnParticles(ev.x, ev.y, '#38f2ff', 28, 125, 5.2);
        this.spawnShockwave(ev.x, ev.y, { kind: 'explode', r0: 10, r1: 68, life: 0.48, color: '#facc15', innerColor: '#38f2ff', lineWidth: 5.0 });
        this.spawnFloatingText(ev.x, ev.y - 0.4, '🌀 CỔNG ĐÃ MỞ!', '#fef08a', 1.22);
      } else if (ev.kind === 'adventure_hurt') {
        this.spawnParticles(ev.x, ev.y, '#ef4444', 18, 110, 4.8);
        this.spawnFloatingText(ev.x, ev.y - 0.3, '-1 TIM 💔', '#fb7185', 1.18);
        addCameraShake(ev, 3.6);
      } else if (ev.kind === 'block_drop') {
        if (!nearEv(ev)) continue;
        this.spawnParticles(ev.x, ev.y, '#94a3b8', 10, 70, 4.5);
        addCameraShake(ev, 2.2);
      }
    }
  }

  /**
   * Initializes lightweight fixed-size ambient atmosphere structures once per (map.id, gridW, gridH).
   */
  initMapAtmosphere(map, gridW = this.gridW, gridH = this.gridH) {
    const key = `${map.id}:${gridW}x${gridH}`;
    if (this.ambientMapId === key && this.ambientData) return this.ambientData;
    this.ambientMapId = key;
    const grid = (gridW > GRID_W && map.mega?.baseGrid) ? map.mega.baseGrid : map.baseGrid;
    const worldW = gridW * TILE_PX;
    const arenaH = gridH * TILE_PX;
    const theme = map.theme;

    const collectConveyorCorners = () => {
      const isConv = (t) => t >= TILE.CONV_R && t <= TILE.CONV_D;
      const gearCorners = [];
      for (let y = 0; y < gridH; y++) {
        for (let x = 0; x < gridW; x++) {
          if (isConv(grid[y * gridW + x])) {
            const hasL = x > 0 && isConv(grid[y * gridW + (x - 1)]);
            const hasR = x < gridW - 1 && isConv(grid[y * gridW + (x + 1)]);
            const hasU = y > 0 && isConv(grid[(y - 1) * gridW + x]);
            const hasD = y < gridH - 1 && isConv(grid[(y + 1) * gridW + x]);
            if ((hasL || hasR) && (hasU || hasD)) {
              gearCorners.push({
                cx: x * TILE_PX + (hasR ? TILE_PX - 6.5 : 6.5),
                cy: TOP_PAD + y * TILE_PX + (hasD ? TILE_PX - 6.5 : 6.5),
                dir: 1
              });
            }
          }
        }
      }
      return gearCorners;
    };

    if (theme === 'village') {
      const chimneys = [];
      for (let y = 1; y < gridH - 1; y++) {
        for (let x = 0; x < gridW; x++) {
          if (grid[y * gridW + x] === TILE.SOLID) {
            const h = tileHash(x, y);
            if ((h % 3) !== 2) {
              chimneys.push({
                x: x * TILE_PX + 28,
                y: TOP_PAD + y * TILE_PX - 11,
                phase: (h % 100) * 0.06
              });
            }
          }
        }
      }
      const pollen = Array.from({ length: 16 }, (_, i) => ({
        x: ((i * 73 + 29) % CANVAS_W),
        y: TOP_PAD + ((i * 59 + 17) % ARENA_H),
        vx: 7 + (i % 5) * 1.8,
        vy: -3 + ((i % 3) - 1) * 2.5,
        r: 1.4 + (i % 3) * 0.55,
        phase: i * 0.9
      }));
      const snitchTrail = Array.from({ length: 18 }, () => ({ x: 0, y: 0, life: 0, r: 2.5 }));
      this.ambientData = { theme, chimneys, pollen, snitchTrail, snitchTrailCursor: 0, snitchTrailAcc: 0 };
    } else if (theme === 'diagon') {
      const shopWindows = [];
      for (let y = 0; y < gridH; y++) {
        for (let x = 0; x < gridW; x++) {
          if (grid[y * gridW + x] === TILE.SOLID && y < gridH - 1 && grid[(y + 1) * gridW + x] !== TILE.SOLID) {
            shopWindows.push({
              x: (x + 0.5) * TILE_PX,
              y: TOP_PAD + (y + 1) * TILE_PX + 6,
              phase: (tileHash(x, y) % 100) * 0.07
            });
          }
        }
      }
      const gearCorners = collectConveyorCorners();
      const sparks = Array.from({ length: 16 }, (_, i) => ({
        x: ((i * 89 + 34) % (CANVAS_W - 24)) + 12,
        y: TOP_PAD + ((i * 67 + 21) % ARENA_H),
        vy: -14 - (i % 4) * 4,
        phase: i * 1.15,
        color: i % 3 === 0 ? '#c084fc' : '#fde047'
      }));
      this.ambientData = { theme, shopWindows, gearCorners, sparks };
    } else if (theme === 'dungeon') {
      const spores = Array.from({ length: 22 }, (_, i) => ({
        x: ((i * 61 + 19) % (CANVAS_W - 20)) + 10,
        y: TOP_PAD + ((i * 47 + 23) % ARENA_H),
        vy: -9 - (i % 4) * 3,
        r: 1.4 + (i % 3) * 0.7,
        phase: i * 0.85
      }));
      this.ambientData = { theme, spores };
    } else if (theme === 'hogsmeade') {
      // Hogsmeade: Cottage chimneys + 44 gentle drifting white snowflakes across the entire winter village!
      const chimneys = [];
      for (let y = 1; y < gridH - 1; y++) {
        for (let x = 0; x < gridW; x++) {
          if (grid[y * gridW + x] === TILE.SOLID) {
            const h = tileHash(x, y);
            if ((h % 5) !== 0) {
              chimneys.push({
                x: x * TILE_PX + 29,
                y: TOP_PAD + y * TILE_PX - 11,
                phase: (h % 100) * 0.06
              });
            }
          }
        }
      }
      const snowflakes = Array.from({ length: 44 }, (_, i) => ({
        x: (i * 83 + 17) % (CANVAS_W + 40),
        y: (i * 53 + 11) % (CANVAS_H + 40),
        vx: -10 - (i % 4) * 4.5,
        vy: 24 + (i % 5) * 7.5,
        r: 1.3 + (i % 4) * 0.52,
        par: 0.82 + (i % 3) * 0.14,
        phase: i * 0.73
      }));
      this.ambientData = { theme, chimneys, snowflakes };
    } else if (theme === 'forest') {
      // Forbidden Forest: 34 flickering emerald-gold fireflies weaving between ancient trees!
      const fireflies = Array.from({ length: 34 }, (_, i) => ({
        x: (i * 79 + 23) % (CANVAS_W + 40),
        y: (i * 61 + 19) % (CANVAS_H + 40),
        vx: ((i % 2 === 0 ? 1 : -1) * (6 + (i % 4) * 2.5)),
        vy: -5 + ((i % 3) - 1) * 4.5,
        r: 1.6 + (i % 3) * 0.65,
        par: 0.88 + (i % 3) * 0.10,
        phase: i * 1.07,
        color: i % 3 === 0 ? '#34d399' : (i % 3 === 1 ? '#bef264' : '#fde047')
      }));
      this.ambientData = { theme, fireflies };
    } else if (theme === 'stadium') {
      // Quidditch Stadium: Twin sprint conveyor gears + 2 crisscrossing Golden Snitches!
      const gearCorners = collectConveyorCorners();
      const snitches = [
        {
          phase: 0,
          speed: 0.34,
          ampX: Math.min(worldW * 0.41, 460),
          ampY: Math.min(arenaH * 0.39, 360),
          trail: Array.from({ length: 16 }, () => ({ x: 0, y: 0, life: 0, r: 2.5 })),
          trailCursor: 0,
          trailAcc: 0
        },
        {
          phase: Math.PI * 0.72,
          speed: -0.29,
          ampX: Math.min(worldW * 0.37, 420),
          ampY: Math.min(arenaH * 0.36, 330),
          trail: Array.from({ length: 16 }, () => ({ x: 0, y: 0, life: 0, r: 2.5 })),
          trailCursor: 0,
          trailAcc: 0
        }
      ];
      this.ambientData = { theme, gearCorners, snitches };
    } else if (theme === 'maze') {
      // Triwizard Maze: 28 moonlit silver-cyan glowing magic motes drifting upward!
      const moonMotes = Array.from({ length: 28 }, (_, i) => ({
        x: (i * 71 + 13) % (CANVAS_W + 40),
        y: (i * 59 + 29) % (CANVAS_H + 40),
        vy: -10 - (i % 4) * 3.2,
        r: 1.5 + (i % 3) * 0.6,
        par: 0.90 + (i % 3) * 0.08,
        phase: i * 0.95,
        color: i % 2 === 0 ? '#7dd3fc' : '#a7f3d0'
      }));
      this.ambientData = { theme, moonMotes };
    } else {
      // Great Hall: Enchanted floating Hogwarts candles framing flanks!
      const isMega = gridW > GRID_W;
      const candleCoords = isMega
        ? [
            [24, 68], [48, 178], [24, 300], [48, 430], [24, 560], [48, 690], [24, 820], [48, 930],
            [worldW - 24, 68], [worldW - 48, 178], [worldW - 24, 300], [worldW - 48, 430],
            [worldW - 24, 560], [worldW - 48, 690], [worldW - 24, 820], [worldW - 48, 930]
          ]
        : [
            [20, 62], [44, 118], [18, 198], [46, 286], [20, 384], [44, 474],
            [580, 62], [556, 118], [582, 198], [554, 286], [580, 384], [556, 474]
          ];
      const candles = candleCoords.map(([x, y], i) => ({
        x,
        y: TOP_PAD + y,
        h: 12 + (i % 3) * 2.5,
        phase: i * 0.75
      }));
      this.ambientData = { theme, candles };
    }
    return this.ambientData;
  }

  /**
   * Floor-plane atmosphere pass (drawn above floor/conveyors, beneath entities; strictly viewport-culled!).
   */
  renderMapAtmosphereFloor(ctx, map) {
    const amb = this.initMapAtmosphere(map, this.gridW, this.gridH);
    if (!amb) return;

    if (amb.theme === 'diagon' || amb.theme === 'stadium') {
      ctx.save();
      if (amb.shopWindows) {
        for (const sw of amb.shopWindows) {
          if (!this.isInView(sw.x, sw.y, 44)) continue;
          const flick = 0.84 + Math.sin(this.clock * 5.2 + sw.phase) * 0.16;
          const g = ctx.createRadialGradient(sw.x, sw.y, 2, sw.x, sw.y, 28);
          g.addColorStop(0, `rgba(254, 240, 138, ${0.30 * flick})`);
          g.addColorStop(0.55, `rgba(245, 158, 11, ${0.14 * flick})`);
          g.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(sw.x, sw.y, 28, 16, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (amb.gearCorners && amb.gearCorners.length) {
        const rot = this.clock * 2.6;
        for (const gc of amb.gearCorners) {
          if (!this.isInView(gc.cx, gc.cy, 24)) continue;
          ctx.save();
          ctx.translate(gc.cx, gc.cy);
          ctx.rotate(rot * gc.dir);

          ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
          ctx.beginPath();
          ctx.arc(1, 1.5, 8.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#d97706';
          ctx.strokeStyle = '#5c2d0c';
          ctx.lineWidth = 1.1;
          for (let k = 0; k < 8; k++) {
            ctx.save();
            ctx.rotate((k * Math.PI) / 4);
            ctx.fillRect(-1.8, -9.0, 3.6, 3.2);
            ctx.strokeRect(-1.8, -9.0, 3.6, 3.2);
            ctx.restore();
          }

          const gg = ctx.createRadialGradient(-2, -2, 1, 0, 0, 6.8);
          gg.addColorStop(0, '#fef08a');
          gg.addColorStop(0.6, '#eab308');
          gg.addColorStop(1, '#92400e');
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.arc(0, 0, 6.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#451a03';
          ctx.beginPath();
          ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef9c3';
          ctx.beginPath();
          ctx.arc(-0.6, -0.6, 0.9, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  /**
   * Reusable 16 Hz Golden Snitch renderer (used by Village & twin crisscrossing Snitches in Quidditch Stadium!).
   */
  drawGoldenSnitch(ctx, snX, snY, vx, vy, trailObj, dt, phaseOffset = 0) {
    const flapUp = Math.sin(this.clock * 16 * Math.PI * 2 + phaseOffset) >= 0;

    trailObj.trailAcc += dt;
    if (trailObj.trailAcc >= 0.032) {
      trailObj.trailAcc = 0;
      const slot = trailObj.trail[trailObj.trailCursor];
      trailObj.trailCursor = (trailObj.trailCursor + 1) % trailObj.trail.length;
      slot.x = snX + (Math.random() - 0.5) * 4;
      slot.y = snY + (Math.random() - 0.5) * 4;
      slot.life = 0.55;
      slot.r = 2.0 + Math.random() * 2.1;
    }

    for (const tr of trailObj.trail) {
      if (tr.life <= 0) continue;
      tr.life -= dt;
      if (tr.life <= 0) continue;
      if (!this.isInView(tr.x, tr.y, 24)) continue;
      const p = tr.life / 0.55;
      drawSparkleStar(ctx, tr.x, tr.y, tr.r * p, p > 0.5 ? '#ffffff' : '#fde047', p * 0.85);
    }

    if (!this.isInView(snX, snY, 48)) return;

    drawSoftShadow(ctx, snX, Math.min(this.worldH - 6, snY + 30), 7.5, 2.8, 0.14);

    ctx.globalAlpha = 0.48;
    const sg = ctx.createRadialGradient(snX, snY, 2, snX, snY, 17);
    sg.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
    sg.addColorStop(0.55, 'rgba(250, 204, 21, 0.35)');
    sg.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(snX, snY, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    const snImg = this.atlas.getAsset(flapUp ? 'fx.snitch.up' : 'fx.snitch.down')
      || this.atlas.getAsset('fx.snitch.up');
    const bankTilt = Math.max(-0.24, Math.min(0.24, vy / 260));
    ctx.save();
    ctx.translate(snX, snY);
    if (vx < 0) ctx.scale(-1, 1);
    ctx.rotate(vx < 0 ? -bankTilt : bankTilt);
    if (snImg) {
      const sw = 32;
      const sh = sw * ((snImg.naturalHeight || 72) / (snImg.naturalWidth || 84));
      const orbAnchorY = flapUp ? 0.70 : 0.49;
      ctx.drawImage(snImg, -sw * 0.5, -sh * orbAnchorY, sw, sh);
    } else {
      const wingAng = flapUp ? -0.55 : 0.45;
      ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.rotate(s * wingAng);
        ctx.beginPath();
        ctx.ellipse(s * 9, -1, 7.5, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * High-altitude / ambient overlay pass (drawn above entities & gameplay particles; camera-wrapped & culled!).
   */
  renderMapAtmosphereOverlay(ctx, map, dt) {
    const amb = this.initMapAtmosphere(map, this.gridW, this.gridH);
    if (!amb) return;
    const arenaH = this.worldH - TOP_PAD;
    const wrapW = CANVAS_W + 40;
    const wrapH = CANVAS_H + 40;
    const wrapCoord = (val, span) => ((val % span) + span) % span;

    if (amb.theme === 'village') {
      ctx.save();
      for (const ch of amb.chimneys) {
        if (!this.isInView(ch.x, ch.y, 44)) continue;
        for (let k = 0; k < 3; k++) {
          const prog = (this.clock * 0.36 + ch.phase + k * 0.333) % 1;
          const sx = ch.x + prog * 11 + Math.sin(prog * 5.2 + ch.phase) * 2.5;
          const sy = ch.y - prog * 22;
          const r = 2.4 + prog * 4.4;
          const alpha = Math.sin(prog * Math.PI) * 0.34;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (const m of amb.pollen) {
        m.x += m.vx * dt;
        m.y += (m.vy + Math.sin(this.clock * 1.9 + m.phase) * 6) * dt;
        const wx = this.camX - 10 + wrapCoord(m.x - this.camX * 0.9, CANVAS_W + 20);
        const wy = this.camY + TOP_PAD + wrapCoord(m.y - this.camY * 0.9, ARENA_H);
        const tw = 0.42 + Math.sin(this.clock * 3.8 + m.phase) * 0.32;
        ctx.globalAlpha = tw;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(wx, wy, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      const t = this.clock * 0.36;
      const ampX = Math.min(this.worldW * 0.39, 440);
      const ampY = Math.min(arenaH * 0.28, 280);
      const snX = this.worldW * 0.5 + Math.sin(t) * ampX;
      const snY = TOP_PAD + arenaH * 0.44 + Math.sin(t * 2) * ampY;
      const vx = Math.cos(t) * ampX * 0.36;
      const vy = Math.cos(t * 2) * ampY * 0.72;
      this.drawGoldenSnitch(
        ctx,
        snX,
        snY,
        vx,
        vy,
        {
          trail: amb.snitchTrail,
          get trailCursor() { return amb.snitchTrailCursor; },
          set trailCursor(v) { amb.snitchTrailCursor = v; },
          get trailAcc() { return amb.snitchTrailAcc; },
          set trailAcc(v) { amb.snitchTrailAcc = v; }
        },
        dt
      );
      ctx.restore();
    } else if (amb.theme === 'hogsmeade') {
      ctx.save();
      // 1. Cozy cottage chimney smoke wisps (culled to viewport)
      for (const ch of amb.chimneys) {
        if (!this.isInView(ch.x, ch.y, 44)) continue;
        for (let k = 0; k < 3; k++) {
          const prog = (this.clock * 0.34 + ch.phase + k * 0.333) % 1;
          const sx = ch.x + prog * 10 + Math.sin(prog * 5 + ch.phase) * 2.5;
          const sy = ch.y - prog * 22;
          ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.30;
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(sx, sy, 2.5 + prog * 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. Gentle falling white snowflakes drifting smoothly across the winter arena!
      for (const sf of amb.snowflakes) {
        sf.x += (sf.vx + Math.sin(this.clock * 1.6 + sf.phase) * 8) * dt;
        sf.y += sf.vy * dt;
        const wx = this.camX - 20 + wrapCoord(sf.x - this.camX * sf.par, wrapW);
        const wy = this.camY - 20 + wrapCoord(sf.y - this.camY * sf.par, wrapH);
        const alpha = 0.58 + Math.sin(this.clock * 2.4 + sf.phase) * 0.24;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(wx, wy, sf.r, 0, Math.PI * 2);
        ctx.fill();
        if (sf.r > 2.2) {
          ctx.globalAlpha = alpha * 0.45;
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
      ctx.restore();
    } else if (amb.theme === 'forest') {
      ctx.save();
      // Glowing green-gold fireflies weaving softly through the Forbidden Forest!
      for (const ff of amb.fireflies) {
        ff.x += (ff.vx + Math.sin(this.clock * 1.4 + ff.phase) * 10) * dt;
        ff.y += (ff.vy + Math.cos(this.clock * 1.7 + ff.phase) * 8) * dt;
        const wx = this.camX - 20 + wrapCoord(ff.x - this.camX * ff.par, wrapW);
        const wy = this.camY - 20 + wrapCoord(ff.y - this.camY * ff.par, wrapH);
        const pulse = 0.30 + Math.max(0, Math.sin(this.clock * 3.8 + ff.phase)) * 0.65;
        ctx.globalAlpha = pulse * 0.42;
        ctx.fillStyle = ff.color;
        ctx.beginPath();
        ctx.arc(wx, wy, ff.r * 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = Math.min(1, pulse * 1.1);
        ctx.fillStyle = '#fefce8';
        ctx.beginPath();
        ctx.arc(wx, wy, ff.r * 0.95, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (amb.theme === 'stadium') {
      ctx.save();
      // 2 Golden Snitches soaring on crisscrossing Lissajous figure-8 orbits across the Quidditch Stadium!
      for (let idx = 0; idx < amb.snitches.length; idx++) {
        const sn = amb.snitches[idx];
        const t = this.clock * sn.speed + sn.phase;
        const snX = this.worldW * 0.5 + Math.sin(t) * sn.ampX;
        const snY = TOP_PAD + arenaH * 0.5 + Math.sin(t * 2 + idx * 1.1) * sn.ampY;
        const vx = Math.cos(t) * sn.ampX * sn.speed;
        const vy = Math.cos(t * 2 + idx * 1.1) * sn.ampY * (sn.speed * 2);
        this.drawGoldenSnitch(ctx, snX, snY, vx, vy, sn, dt, idx * 2.2);
      }
      ctx.restore();
    } else if (amb.theme === 'maze') {
      ctx.save();
      // Moonlit silver-cyan glowing magic dust motes drifting across the Triwizard Maze!
      for (const mm of amb.moonMotes) {
        mm.y += mm.vy * dt;
        mm.x += Math.sin(this.clock * 1.5 + mm.phase) * 7 * dt;
        const wx = this.camX - 20 + wrapCoord(mm.x - this.camX * mm.par, wrapW);
        const wy = this.camY - 20 + wrapCoord(mm.y - this.camY * mm.par, wrapH);
        const pulse = 0.34 + Math.sin(this.clock * 3.2 + mm.phase) * 0.30;
        ctx.globalAlpha = pulse * 0.45;
        ctx.fillStyle = mm.color;
        ctx.beginPath();
        ctx.arc(wx, wy, mm.r * 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#f0f9ff';
        ctx.beginPath();
        ctx.arc(wx, wy, mm.r * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (amb.theme === 'diagon') {
      ctx.save();
      for (const sp of amb.sparks) {
        sp.y += sp.vy * dt;
        sp.x += Math.sin(this.clock * 2.6 + sp.phase) * 7 * dt;
        const wx = this.camX - 10 + wrapCoord(sp.x - this.camX * 0.9, CANVAS_W + 20);
        const wy = this.camY + TOP_PAD + wrapCoord(sp.y - this.camY * 0.9, ARENA_H);
        const a = 0.35 + Math.sin(this.clock * 5.2 + sp.phase) * 0.35;
        drawSparkleStar(ctx, wx, wy, 2.8, sp.color, a);
      }
      ctx.restore();
    } else if (amb.theme === 'dungeon') {
      ctx.save();
      for (const sp of amb.spores) {
        sp.y += sp.vy * dt;
        sp.x += Math.sin(this.clock * 1.6 + sp.phase) * 9 * dt;
        const wx = this.camX - 10 + wrapCoord(sp.x - this.camX * 0.9, CANVAS_W + 20);
        const wy = this.camY + TOP_PAD + wrapCoord(sp.y - this.camY * 0.9, ARENA_H);
        const pulse = 0.36 + Math.sin(this.clock * 3.4 + sp.phase) * 0.32;
        ctx.globalAlpha = pulse * 0.5;
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(wx, wy, sp.r * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#d1fae5';
        ctx.beginPath();
        ctx.arc(wx, wy, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (amb.theme === 'greathall') {
      ctx.save();
      for (const c of amb.candles) {
        if (!this.isInView(c.x, c.y, 40)) continue;
        const bob = Math.sin(this.clock * 2.2 + c.phase) * 4.2;
        const flick = 0.82 + Math.sin(this.clock * 11.5 + c.phase * 2) * 0.18;
        const cx = c.x;
        const cy = c.y + bob;
        const flameY = cy - c.h * 0.5 - 3.5;

        const hg = ctx.createRadialGradient(cx, flameY, 1, cx, flameY, 15);
        hg.addColorStop(0, `rgba(254, 249, 195, ${0.55 * flick})`);
        hg.addColorStop(0.5, `rgba(251, 191, 36, ${0.22 * flick})`);
        hg.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(cx, flameY, 15, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fefce8';
        ctx.strokeStyle = 'rgba(120, 86, 48, 0.72)';
        ctx.lineWidth = 1.0;
        roundRectPath(ctx, cx - 2.2, cy - c.h * 0.5, 4.4, c.h, 1.5);
        ctx.fill();
        ctx.stroke();

        const fSway = Math.sin(this.clock * 14 + c.phase) * 0.7;
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(cx + fSway, flameY - 4.2 * flick);
        ctx.quadraticCurveTo(cx + 2.8, flameY, cx, flameY + 2.4);
        ctx.quadraticCurveTo(cx - 2.8, flameY, cx + fSway, flameY - 4.2 * flick);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, flameY + 0.3, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * Renders expanding shockwaves (explosion rings, bomb-drop ripples, Boss tremors, rainbow rescue bursts).
   */
  renderShockwaves(ctx, dt) {
    if (!this.shockwaves.length) return;
    ctx.save();
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      const ease = 1 - Math.pow(1 - p, 2.2);
      const r = sw.r0 + (sw.r1 - sw.r0) * ease;
      if (!this.isInView(sw.x, sw.y, r + 16)) continue;
      const alpha = Math.max(0, 1 - p);

      ctx.save();
      ctx.translate(sw.x, sw.y);
      if (sw.elliptical) ctx.scale(1, 0.54);

      if (sw.kind === 'rainbow_burst') {
        // 6 iridescent soap-film rainbow arcs expanding outward!
        const cols = ['#38bdf8', '#f472b6', '#fde047', '#4ade80', '#c084fc', '#ffffff'];
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1, sw.lineWidth * (1 - p * 0.65));
        for (let k = 0; k < cols.length; k++) {
          const a0 = p * 1.4 + (k * Math.PI * 2) / cols.length;
          ctx.globalAlpha = alpha * 0.92;
          ctx.strokeStyle = cols[k];
          ctx.beginPath();
          ctx.arc(0, 0, r, a0, a0 + 0.72);
          ctx.stroke();
        }
      } else {
        // Outer luminous ring
        ctx.globalAlpha = alpha * 0.78;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1, sw.lineWidth * (1 - p * 0.7));
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp bright inner core ring
        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = sw.innerColor;
        ctx.lineWidth = Math.max(0.8, sw.lineWidth * 0.42 * (1 - p * 0.7));
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2, r - 2.2), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Renders swirling radiant Floo Network teleport vortices when `floo_tp` / `floo_teleport` fires.
   */
  renderFlooVortices(ctx, dt) {
    if (!this.flooVortices.length) return;
    ctx.save();
    for (let i = this.flooVortices.length - 1; i >= 0; i--) {
      const fv = this.flooVortices[i];
      fv.life -= dt;
      if (fv.life <= 0) {
        this.flooVortices.splice(i, 1);
        continue;
      }
      const p = 1 - fv.life / fv.maxLife;
      if (!this.isInView(fv.x, fv.y, 72)) continue;
      const alpha = Math.sin(p * Math.PI);
      const isA = fv.variant === 'A';
      const cCore = isA ? '#ecfdf5' : '#faf5ff';
      const cMid = isA ? '#34d399' : '#c084fc';
      const cOuter = isA ? '#059669' : '#7e22ce';

      ctx.save();
      ctx.translate(fv.x, fv.y);

      // Vertical magical flame pillar glow
      ctx.globalAlpha = alpha * 0.65;
      const colG = ctx.createLinearGradient(0, 12, 0, -56 * (0.5 + p * 0.6));
      colG.addColorStop(0, cMid);
      colG.addColorStop(0.55, cOuter);
      colG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = colG;
      ctx.beginPath();
      ctx.ellipse(0, -14 * p, 14 * (1 - p * 0.35), 26 + p * 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3 ascending swirling vortex rings
      for (let k = 0; k < 3; k++) {
        const rp = (p * 1.4 + k * 0.28) % 1;
        const ry = 8 - rp * 42;
        const rr = 12 + Math.sin(rp * Math.PI) * 14;
        ctx.save();
        ctx.translate(0, ry);
        ctx.scale(1, 0.42);
        ctx.rotate(this.clock * 12 + k * 2.1);
        ctx.globalAlpha = alpha * (1 - rp * 0.5) * 0.9;
        ctx.strokeStyle = k === 0 ? cCore : cMid;
        ctx.lineWidth = 2.8 * (1 - rp * 0.4);
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, Math.PI * 1.45);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Renders v15.0 Ultimate, Remote Detonation & Parabolic Throw VFX overlays (ZERO ctx.filter!).
   */
  renderUltEffects(ctx, dt) {
    if (!this.ultEffects.length) return;
    ctx.save();
    for (let i = this.ultEffects.length - 1; i >= 0; i--) {
      const fx = this.ultEffects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.ultEffects.splice(i, 1);
        continue;
      }
      const p = 1 - fx.life / fx.maxLife;
      const alpha = Math.max(0, 1 - p);

      if (fx.kind === 'apparate_beam') {
        if (!this.isInView(fx.x1, fx.y1, 140) && !this.isInView(fx.x2, fx.y2, 140)) continue;
        ctx.save();
        // Glowing violet-gold tether line connecting departure -> arrival
        ctx.globalAlpha = alpha * 0.72;
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = Math.max(1.5, 9 * (1 - p));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(fx.x1, fx.y1 - 10);
        ctx.lineTo(fx.x2, fx.y2 - 10);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = Math.max(1, 3.2 * (1 - p));
        ctx.beginPath();
        ctx.moveTo(fx.x1, fx.y1 - 10);
        ctx.lineTo(fx.x2, fx.y2 - 10);
        ctx.stroke();

        // Twin swirling violet-gold Apparate vortices at departure & destination!
        for (const [vx, vy] of [[fx.x1, fx.y1], [fx.x2, fx.y2]]) {
          ctx.save();
          ctx.translate(vx, vy + 4);
          ctx.scale(1, 0.5);
          ctx.rotate(this.clock * 11 + p * 4);
          const rr = 14 + p * 20;
          ctx.globalAlpha = alpha * 0.92;
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 3.2 * (1 - p * 0.5);
          for (let k = 0; k < 3; k++) {
            const a0 = (k * Math.PI * 2) / 3;
            ctx.beginPath();
            ctx.arc(0, 0, rr, a0, a0 + 1.25);
            ctx.stroke();
          }
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.0 * (1 - p * 0.5);
          ctx.beginPath();
          ctx.arc(0, 0, rr * 0.62, 0, Math.PI * 1.6);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      } else if (fx.kind === 'protego_hex') {
        if (!this.isInView(fx.x, fx.y, 72)) continue;
        const r = 16 + (1 - Math.pow(1 - p, 2)) * 28;
        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.rotate(p * 0.65);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3 - Math.PI / 6;
          const hx = Math.cos(a) * r;
          const hy = Math.sin(a) * r;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.globalAlpha = alpha * 0.28;
        ctx.fillStyle = '#22d3ee';
        ctx.fill();
        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = Math.max(1.5, 4.4 * (1 - p * 0.55));
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = Math.max(1.0, 2.0 * (1 - p * 0.55));
        ctx.scale(0.82, 0.82);
        ctx.stroke();
        ctx.restore();
      } else if (fx.kind === 'leviosa_wind') {
        if (!this.isInView(fx.x, fx.y, 64)) continue;
        ctx.save();
        ctx.translate(fx.x, fx.y);
        for (let k = 0; k < 3; k++) {
          const rp = (p + k * 0.22) % 1;
          const rr = 14 + rp * 20;
          const ry = 10 - rp * 34;
          ctx.save();
          ctx.translate(0, ry);
          ctx.scale(1, 0.45);
          ctx.rotate(this.clock * 14 + k * 2.1);
          ctx.globalAlpha = alpha * (1 - rp * 0.5) * 0.9;
          ctx.strokeStyle = k === 0 ? '#ffffff' : '#facc15';
          ctx.lineWidth = 2.8 * (1 - rp * 0.4);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, Math.PI * 1.35);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      } else if (fx.kind === 'remote_bolt') {
        if (!this.isInView(fx.x, fx.y, 64)) continue;
        ctx.save();
        ctx.translate(fx.x, fx.y);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let k = 0; k < 5; k++) {
          const ang = (k * Math.PI * 2) / 5 + 0.4;
          const len = 14 + p * 26;
          const mx = Math.cos(ang + 0.22) * (len * 0.52);
          const my = Math.sin(ang + 0.22) * (len * 0.52);
          const ex = Math.cos(ang) * len;
          const ey = Math.sin(ang) * len;
          ctx.globalAlpha = alpha * 0.9;
          ctx.strokeStyle = '#e879f9';
          ctx.lineWidth = 3.2 * (1 - p * 0.5);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(mx, my);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4 * (1 - p * 0.5);
          ctx.stroke();
        }
        ctx.restore();
      } else if (fx.kind === 'throw_arc') {
        if (!this.isInView(fx.x1, fx.y1, 180) && !this.isInView(fx.x2, fx.y2, 180)) continue;
        const mx = (fx.x1 + fx.x2) * 0.5;
        const my = (fx.y1 + fx.y2) * 0.5 - 52;
        ctx.save();
        ctx.globalAlpha = alpha * 0.62;
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = Math.max(1.2, 4.2 * (1 - p));
        ctx.lineCap = 'round';
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(fx.x1, fx.y1 - 8);
        ctx.quadraticCurveTo(mx, my, fx.x2, fx.y2 - 4);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /**
   * Renders floor-plane Boss Special Attack Telegraphs (Dementor Frost Blink, Horntail Flame Lanes, Voldemort Avada Cross).
   */
  renderBossTelegraph(ctx, boss, grid, gridW, gridH) {
    if (!boss || !boss.alive || !boss.telegraph || typeof boss.telegraph !== 'object') return;
    const td = boss.telegraph;
    const flash = 0.55 + Math.sin(this.clock * 22) * 0.45;
    const fastFlash = 0.5 + Math.sin(this.clock * 32) * 0.5;

    ctx.save();

    if (td.kind === 'dementor_blink' && td.teleportTo) {
      const fromX = boss.x * TILE_PX;
      const fromY = TOP_PAD + boss.y * TILE_PX;
      const destX = td.teleportTo.x * TILE_PX;
      const destY = TOP_PAD + td.teleportTo.y * TILE_PX;
      const prog = Math.max(0, Math.min(1, 1 - (td.timer || 0) / 0.65));

      // Glowing icy-blue energy tether connecting Dementor -> Blink destination
      ctx.save();
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.42 + 0.35 * flash})`;
      ctx.lineWidth = 4.0;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -this.clock * 90;
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(destX, destY);
      ctx.stroke();
      ctx.strokeStyle = `rgba(224, 242, 254, ${0.72 * flash})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Flashing swirling ice vortex at teleport destination
      if (this.isInView(destX, destY, 96)) {
        const r = 46 - prog * 10;
        const vg = ctx.createRadialGradient(destX, destY, 4, destX, destY, r + 14);
        vg.addColorStop(0, `rgba(224, 242, 254, ${0.60 * flash})`);
        vg.addColorStop(0.5, `rgba(56, 189, 248, ${0.44 * flash})`);
        vg.addColorStop(1, 'rgba(14, 165, 233, 0)');
        ctx.fillStyle = vg;
        ctx.beginPath();
        ctx.arc(destX, destY, r + 14, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(destX, destY);
        ctx.rotate(this.clock * 4.8);
        ctx.strokeStyle = `rgba(56, 242, 255, ${0.80 + 0.20 * fastFlash})`;
        ctx.lineWidth = 3.2;
        for (let k = 0; k < 4; k++) {
          const a0 = (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.arc(0, 0, r, a0, a0 + 1.05);
          ctx.stroke();
        }
        // Rotating 6-point ice crystal star inside vortex
        ctx.rotate(-this.clock * 7.2);
        ctx.strokeStyle = `rgba(240, 249, 255, ${0.85 * flash})`;
        ctx.lineWidth = 2.0;
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * (r * 0.65), Math.sin(a) * (r * 0.65));
          ctx.stroke();
        }
        ctx.restore();
      }
    } else if (td.kind === 'horntail_flame' && Array.isArray(td.lanes)) {
      const prog = Math.max(0, Math.min(1, 1 - (td.timer || 0) / 0.7));
      for (const lane of td.lanes) {
        const tiles = lane.tiles || [];
        const isH = lane.axis === 'h';
        for (let i = 0; i < tiles.length; i++) {
          const tx = tiles[i].x;
          const ty = tiles[i].y;
          const px = tx * TILE_PX;
          const py = TOP_PAD + ty * TILE_PX;
          if (!this.isInView(px + 20, py + 20, 48)) continue;

          // Pulsing orange-red dragon flame danger carpet
          ctx.fillStyle = `rgba(239, 68, 68, ${0.24 + 0.24 * flash + prog * 0.14})`;
          ctx.fillRect(px + 1.5, py + 1.5, TILE_PX - 3, TILE_PX - 3);
          ctx.fillStyle = `rgba(249, 115, 22, ${0.22 + 0.20 * fastFlash})`;
          ctx.fillRect(px + 5, py + 5, TILE_PX - 10, TILE_PX - 10);

          ctx.strokeStyle = `rgba(254, 240, 138, ${0.65 + 0.35 * fastFlash})`;
          ctx.lineWidth = 2.0;
          ctx.strokeRect(px + 2.5, py + 2.5, TILE_PX - 5, TILE_PX - 5);

          // Animated directional warning chevron pointing along the flame lane
          const cx = px + TILE_PX * 0.5;
          const cy = py + TILE_PX * 0.5;
          const sign = isH ? (tx >= lane.x ? 1 : -1) : (ty >= lane.y ? 1 : -1);
          const slide = ((this.clock * 24) % 10) - 5;
          ctx.strokeStyle = `rgba(255, 251, 235, ${0.75 * flash})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          if (isH) {
            const ox = cx + sign * slide;
            ctx.moveTo(ox - sign * 5, cy - 7);
            ctx.lineTo(ox + sign * 4, cy);
            ctx.lineTo(ox - sign * 5, cy + 7);
          } else {
            const oy = cy + sign * slide;
            ctx.moveTo(cx - 7, oy - sign * 5);
            ctx.lineTo(cx, oy + sign * 4);
            ctx.lineTo(cx + 7, oy - sign * 5);
          }
          ctx.stroke();
        }
      }
    } else if (td.kind === 'voldemort_avada') {
      const prog = Math.max(0, Math.min(1, 1 - (td.timer || 0) / 0.7));
      if (td.teleportTo) {
        const fromX = boss.x * TILE_PX;
        const fromY = TOP_PAD + boss.y * TILE_PX;
        const destX = td.teleportTo.x * TILE_PX;
        const destY = TOP_PAD + td.teleportTo.y * TILE_PX;

        // Dark Apparate tether arc
        ctx.save();
        ctx.strokeStyle = `rgba(168, 85, 247, ${0.46 + 0.32 * flash})`;
        ctx.lineWidth = 3.6;
        ctx.setLineDash([8, 7]);
        ctx.lineDashOffset = -this.clock * 80;
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(destX, destY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Swirling violet-emerald Apparate arrival circle at teleportTo
        if (this.isInView(destX, destY, 96)) {
          const vr = 42 - prog * 8;
          ctx.save();
          ctx.translate(destX, destY);
          const ag = ctx.createRadialGradient(0, 0, 4, 0, 0, vr + 10);
          ag.addColorStop(0, `rgba(74, 222, 128, ${0.42 * flash})`);
          ag.addColorStop(0.55, `rgba(168, 85, 247, ${0.44 * flash})`);
          ag.addColorStop(1, 'rgba(88, 28, 135, 0)');
          ctx.fillStyle = ag;
          ctx.beginPath();
          ctx.arc(0, 0, vr + 10, 0, Math.PI * 2);
          ctx.fill();

          ctx.rotate(this.clock * 5.2);
          ctx.strokeStyle = `rgba(192, 132, 252, ${0.85 + 0.15 * fastFlash})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 0, vr, 0, Math.PI * 2);
          ctx.stroke();

          ctx.rotate(-this.clock * 8.4);
          ctx.strokeStyle = `rgba(74, 222, 128, ${0.9 * flash})`;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([9, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, vr * 0.66, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // Toxic emerald-green Avada Kedavra cross danger lanes along avadaCross (x, y, range)
      if (td.avadaCross) {
        const ac = td.avadaCross;
        const range = Math.max(1, ac.range || 4);
        const crossTiles = [];
        if (ac.x >= 0 && ac.x < gridW && ac.y >= 0 && ac.y < gridH) {
          crossTiles.push({ x: ac.x, y: ac.y, axis: 'c' });
        }
        const dirs = [[1, 0, 'h'], [-1, 0, 'h'], [0, 1, 'v'], [0, -1, 'v']];
        for (const [dx, dy, axis] of dirs) {
          for (let step = 1; step <= range; step++) {
            const tx = ac.x + dx * step;
            const ty = ac.y + dy * step;
            if (tx < 0 || tx >= gridW || ty < 0 || ty >= gridH) break;
            const t = grid[ty * gridW + tx];
            if (t === TILE.MAGIC_WALL) {
              crossTiles.push({ x: tx, y: ty, axis });
              continue;
            }
            if (isTelegraphSolidTile(t)) break;
            crossTiles.push({ x: tx, y: ty, axis });
          }
        }

        for (const ct of crossTiles) {
          const px = ct.x * TILE_PX;
          const py = TOP_PAD + ct.y * TILE_PX;
          if (!this.isInView(px + 20, py + 20, 48)) continue;

          ctx.fillStyle = `rgba(34, 197, 94, ${0.26 + 0.24 * flash + prog * 0.14})`;
          ctx.fillRect(px + 1.5, py + 1.5, TILE_PX - 3, TILE_PX - 3);
          ctx.strokeStyle = `rgba(187, 247, 208, ${0.68 + 0.32 * fastFlash})`;
          ctx.lineWidth = 2.0;
          ctx.strokeRect(px + 2.5, py + 2.5, TILE_PX - 5, TILE_PX - 5);

          // Crackling Avada Kedavra green lightning spine inside each tile
          const cx = px + TILE_PX * 0.5;
          const cy = py + TILE_PX * 0.5;
          const jitter = Math.sin(this.clock * 40 + ct.x * 3 + ct.y * 5) * 3.5;
          ctx.strokeStyle = `rgba(220, 252, 231, ${0.88 * flash})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          if (ct.axis === 'h' || ct.axis === 'c') {
            ctx.moveTo(px + 3, cy);
            ctx.lineTo(cx, cy + jitter);
            ctx.lineTo(px + TILE_PX - 3, cy);
          }
          if (ct.axis === 'v' || ct.axis === 'c') {
            ctx.moveTo(cx, py + 3);
            ctx.lineTo(cx + jitter, cy);
            ctx.lineTo(cx, py + TILE_PX - 3);
          }
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  /**
   * Renders parabolic airborne thrown bombs (`snap.thrownBombs`) soaring OVER walls & players!
   */
  renderThrownBombs(ctx, thrownBombs, myId = null) {
    if (!thrownBombs || !thrownBombs.length) return;
    const aiBomb = this.atlas.getAsset('bomb.water');
    const fallbackBomb = this.atlas.bombs[Math.floor(this.clock * 10) & 3];

    ctx.save();
    for (const tb of thrownBombs) {
      const dur = Math.max(0.01, tb.duration || 0.42);
      const u = Math.max(0, Math.min(1, (tb.t || 0) / dur));
      const gx = tb.fromX + (tb.toX - tb.fromX) * u;
      const gy = tb.fromY + (tb.toY - tb.fromY) * u;
      const px = gx * TILE_PX;
      const py = TOP_PAD + gy * TILE_PX;
      const toPx = tb.toX * TILE_PX;
      const toPy = TOP_PAD + tb.toY * TILE_PX;

      if (!this.isInView(px, py, 110) && !this.isInView(toPx, toPy, 72)) continue;

      const arc = Math.sin(u * Math.PI);
      const liftPx = arc * 54;
      const bombScale = 1 + 0.22 * arc;
      const spinDir = tb.toX >= tb.fromX ? 1 : -1;
      const spinAngle = u * Math.PI * 2.5 * spinDir;

      // 1. Pulsing target landing ring at (toX, toY)
      const lp = 0.55 + Math.sin(this.clock * 20 + tb.id) * 0.45;
      ctx.save();
      ctx.strokeStyle = tb.diagBlast
        ? `rgba(249, 115, 22, ${0.75 * lp})`
        : tb.remote
          ? `rgba(232, 121, 249, ${0.75 * lp})`
          : `rgba(250, 204, 21, ${0.68 * lp})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(toPx, toPy + 12, 13 + (1 - u) * 7, 6 + (1 - u) * 3.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 2. Linearly moving ground shadow directly beneath the flying balloon
      drawSoftShadow(
        ctx,
        px,
        py + 14,
        Math.max(7.5, 14.5 - arc * 5.0),
        Math.max(3.2, 5.8 - arc * 2.0),
        Math.max(0.14, 0.32 - arc * 0.14)
      );

      // 3. Trailing parabolic magic stars falling behind the airborne arc!
      for (let k = 1; k <= 5; k++) {
        const tu = u - k * 0.068;
        if (tu <= 0) break;
        const tx = (tb.fromX + (tb.toX - tb.fromX) * tu) * TILE_PX;
        const ty = TOP_PAD + (tb.fromY + (tb.toY - tb.fromY) * tu) * TILE_PX - Math.sin(tu * Math.PI) * 54;
        const tAlpha = (1 - k / 6) * 0.88;
        const tCol = tb.diagBlast
          ? (k % 2 === 0 ? '#fb923c' : '#fef08a')
          : tb.remote
            ? (k % 2 === 0 ? '#e879f9' : '#ffffff')
            : (k % 2 === 0 ? '#fde047' : '#7dd3fc');
        drawSparkleStar(ctx, tx, ty - 2, (5.2 - k * 0.7), tCol, tAlpha);
      }

      if (Math.floor(this.clock * 45 + tb.id) % 2 === 0) {
        this.spawnStyledParticle({
          x: px + (Math.random() - 0.5) * 6,
          y: py - liftPx + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 24,
          vy: 12 + Math.random() * 24,
          life: 0.26,
          color: tb.diagBlast ? '#fb923c' : '#fef08a',
          size: 3.8,
          gravity: 110,
          shape: 'star'
        });
      }

      // 4. Airborne spinning & scaled water balloon!
      ctx.save();
      ctx.translate(px, py - liftPx);
      ctx.scale(bombScale, bombScale);
      ctx.rotate(spinAngle);

      if (tb.diagBlast) {
        const fg = ctx.createRadialGradient(0, 0, 4, 0, 0, 24);
        fg.addColorStop(0, 'rgba(254, 240, 138, 0.70)');
        fg.addColorStop(0.55, 'rgba(249, 115, 22, 0.42)');
        fg.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.fill();
      } else if (tb.remote) {
        ctx.strokeStyle = 'rgba(232, 121, 249, 0.9)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 19, 0, Math.PI * 2);
        ctx.stroke();
      }

      const tbSkin = this.resolveBalloonSkin(tb, myId);
      const drawThrownImg = tbSkin && aiBomb ? this.getSkinnedBombSprite(aiBomb, tbSkin) : aiBomb;
      if (drawThrownImg) {
        ctx.drawImage(drawThrownImg, -19.5, -19.5, 39, 39);
      } else {
        ctx.drawImage(fallbackBomb, -22, -22, 44, 44);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Renders v15.0 Wizard status effects: Shield (1 or 2 charges), Stun stars, Speed boost trails & Chill frost crystals (ZERO ctx.filter!).
   */
  drawPlayerStatusEffects(ctx, p, riderPx, drawFeetY, targetOpaqueH, dir) {
    // 1. Chill / Frost (p.chillTimer > 0): icy blue frost ring & rotating crystals at feet
    if ((p.chillTimer || 0) > 0) {
      ctx.save();
      const pulse = 0.72 + Math.sin(this.clock * 8 + (p.slot || 0)) * 0.28;
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.68 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(riderPx, drawFeetY - 2, 18, 7.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      for (let k = 0; k < 4; k++) {
        const a = this.clock * 2.8 + (k * Math.PI) / 2;
        const cx = riderPx + Math.cos(a) * 17;
        const cy = drawFeetY - 5 + Math.sin(a) * 6.5;
        ctx.fillStyle = k % 2 === 0 ? '#e0f2fe' : '#7dd3fc';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 5.2);
        ctx.lineTo(cx + 3.4, cy);
        ctx.lineTo(cx, cy + 5.2);
        ctx.lineTo(cx - 3.4, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Speed Boost (p.boostTimer > 0): sleek golden-white wind slipstream ribbons at feet
    if ((p.boostTimer || 0) > 0) {
      ctx.save();
      const bx = dir === 'right' ? -1 : dir === 'left' ? 1 : 0;
      const by = dir === 'down' ? -1 : dir === 'up' ? 1 : 0;
      ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const phase = (this.clock * 8 + k * 0.33) % 1;
        const off = (k - 1) * 7;
        const sx = riderPx + (bx !== 0 ? bx * (8 + phase * 14) : off);
        const sy = drawFeetY - 8 + (by !== 0 ? by * (6 + phase * 12) : off * 0.45);
        const ex = sx + (bx !== 0 ? bx * 12 : 0);
        const ey = sy + (by !== 0 ? by * 10 : -8);
        ctx.globalAlpha = (1 - phase) * 0.85;
        ctx.strokeStyle = k === 1 ? '#ffffff' : '#fde047';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Magic Shield (p.shieldCharges > 0): sparkling cyan-gold crystal armor aura (double ring when >= 2!)
    if ((p.shieldCharges || 0) > 0) {
      const scy = drawFeetY - targetOpaqueH * 0.48;
      const r = 24.5;
      const pulse = 0.78 + Math.sin(this.clock * 7 + (p.slot || 0)) * 0.22;
      ctx.save();
      ctx.translate(riderPx, scy);

      const sg = ctx.createRadialGradient(-4, -6, 4, 0, 0, r + 4);
      sg.addColorStop(0, 'rgba(236, 254, 255, 0.08)');
      sg.addColorStop(0.72, `rgba(34, 211, 238, ${0.18 * pulse})`);
      sg.addColorStop(1, `rgba(250, 204, 21, ${0.26 * pulse})`);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Primary rotating crystal arcs (cyan & gold)
      ctx.save();
      ctx.rotate(this.clock * 2.4);
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.88 * pulse})`;
      ctx.lineWidth = 2.6;
      for (let k = 0; k < 3; k++) {
        const a0 = (k * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, r, a0, a0 + 1.35);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgba(254, 240, 138, ${0.9 * pulse})`;
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 3; k++) {
        const a0 = (k * Math.PI * 2) / 3 + 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, r - 1.5, a0, a0 + 0.45);
        ctx.stroke();
      }
      ctx.restore();

      // Double-ring golden-cyan reinforcement when shieldCharges >= 2!
      if (p.shieldCharges >= 2) {
        ctx.save();
        ctx.rotate(-this.clock * 3.1);
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.86 * pulse})`;
        ctx.lineWidth = 2.1;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let k = 0; k < 2; k++) {
          const a = k * Math.PI;
          drawSparkleStar(ctx, Math.cos(a) * (r + 4.5), Math.sin(a) * (r + 4.5), 4.2, '#fef08a', 0.95);
        }
        ctx.restore();
      } else {
        const ga = this.clock * 2.4;
        drawSparkleStar(ctx, Math.cos(ga) * r, Math.sin(ga) * r, 3.8, '#ecfeff', 0.92);
      }

      ctx.restore();
    }

    // 4. Stunned (p.stunTimer > 0): 3 golden cartoon stars orbiting above the wizard's head!
    if ((p.stunTimer || 0) > 0) {
      const haloY = drawFeetY - targetOpaqueH - 4;
      ctx.save();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(riderPx, haloY, 15.5, 4.8, 0, 0, Math.PI * 2);
      ctx.stroke();

      for (let k = 0; k < 3; k++) {
        const a = this.clock * 7.2 + (k * Math.PI * 2) / 3;
        const sx = riderPx + Math.cos(a) * 15.5;
        const sy = haloY + Math.sin(a) * 4.8;
        const sr = 4.6 + Math.sin(a) * 1.1;
        drawSparkleStar(ctx, sx, sy, sr, k === 0 ? '#ffffff' : '#facc15', 0.98);
      }
      ctx.restore();
    }
  }

  /**
   * Renders classic Boom Online 2007 glossy white speech-bubble Quick Emote above a wizard's head!
   */
  drawEmoteBubble(ctx, p, anchorX, anchorY) {
    if (!p || !p.emoteId || !(p.emoteTimer > 0)) return;
    const emote = EMOTE_BY_ID[p.emoteId];
    if (!emote) return;

    const label = EMOTE_SHORT_LABELS[p.emoteId] || String(emote.label || emote.text || '').toUpperCase();
    const accent = emote.color || '#38bdf8';
    const elapsed = Math.max(0, EMOTE_DURATION - p.emoteTimer);
    // Elastic Boom 2007 pop-in during first 0.22s, smooth fade-out in final 0.35s
    let popScale = 1.0;
    if (elapsed < 0.12) {
      popScale = 0.35 + (elapsed / 0.12) * 0.83;
    } else if (elapsed < 0.24) {
      popScale = 1.18 - ((elapsed - 0.12) / 0.12) * 0.18;
    }
    const alpha = p.emoteTimer < 0.35 ? Math.max(0, p.emoteTimer / 0.35) : 1.0;
    const bob = Math.sin(this.clock * 8.5 + (p.slot || 0)) * 1.8;

    ctx.save();
    ctx.font = '900 10.5px "Nunito", "Segoe UI", system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const iconW = 14;
    const pillW = Math.max(54, textW + iconW + 16);
    const pillH = 21;

    const bx = Math.max(this.camX + pillW * 0.5 + 4, Math.min(this.camX + this.viewW - pillW * 0.5 - 4, anchorX));
    const by = Math.max(this.camY + pillH + 5, anchorY + bob);

    ctx.globalAlpha = alpha;
    ctx.translate(bx, by);
    ctx.scale(popScale, popScale);

    // Subtle soft drop shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    roundRectPath(ctx, -pillW * 0.5 + 1, -pillH + 1.5, pillW, pillH, 9.5);
    ctx.fill();

    // Glossy white speech bubble with deep Boom-blue border (#1e3a8a) + speech tail
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2.0;
    roundRectPath(ctx, -pillW * 0.5, -pillH, pillW, pillH, 9.5);
    ctx.fill();
    ctx.stroke();

    // Little bottom pointer tail
    ctx.beginPath();
    ctx.moveTo(-4.5, -1);
    ctx.lineTo(0, 5.2);
    ctx.lineTo(4.5, -1);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4.8, -0.5);
    ctx.lineTo(0, 5.2);
    ctx.lineTo(4.8, -0.5);
    ctx.stroke();

    // Top inner glossy highlight sheen
    ctx.fillStyle = 'rgba(219, 234, 254, 0.45)';
    roundRectPath(ctx, -pillW * 0.5 + 3, -pillH + 2, pillW - 6, 5.5, 3);
    ctx.fill();

    // Vibrant colored emblem icon badge on the left (crisp vector icon for every emote!)
    const icX = -pillW * 0.5 + 11.5;
    const icY = -pillH * 0.5;
    ctx.fillStyle = accent;
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(icX, icY, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    if (p.emoteId === 'sos') {
      // Bold white exclamation mark
      ctx.fillRect(icX - 1.1, icY - 3.6, 2.2, 4.4);
      ctx.beginPath();
      ctx.arc(icX, icY + 2.7, 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.emoteId === 'haha') {
      // Cute dark smiling eyes + grin on yellow badge
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(icX - 2.1, icY - 1.2, 1.0, 0, Math.PI * 2);
      ctx.arc(icX + 2.1, icY - 1.2, 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(icX, icY + 0.5, 2.6, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else if (p.emoteId === 'warn') {
      // Crisp white warning bolt/triangle
      ctx.beginPath();
      ctx.moveTo(icX + 1.2, icY - 3.8);
      ctx.lineTo(icX - 2.4, icY + 0.4);
      ctx.lineTo(icX + 0.2, icY + 0.4);
      ctx.lineTo(icX - 1.2, icY + 3.8);
      ctx.lineTo(icX + 2.4, icY - 0.4);
      ctx.lineTo(icX - 0.2, icY - 0.4);
      ctx.closePath();
      ctx.fill();
    } else {
      // Bright white star for 'gg' (ĐỈNH!)
      drawSparkleStar(ctx, icX, icY, 4.3, '#ffffff', 1);
    }

    // Crisp bold colored/navy label text
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(label, -pillW * 0.5 + 21, -pillH * 0.5 + 0.5);

    ctx.restore();
  }

  /**
   * Updates & renders the fixed 96-slot material debris pool (gravity + 1 crisp ground bounce!).
   */
  renderDebris(ctx, dt) {
    ctx.save();
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const d = this.debris[i];
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        continue;
      }

      d.vy += d.gravity * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.vrot * dt;

      // Single crisp ground bounce when shard hits floor plane!
      if (!d.bounced && d.y >= d.groundY && d.vy > 0) {
        d.y = d.groundY;
        d.vy = -d.vy * 0.42;
        d.vx *= 0.68;
        d.vrot *= 0.62;
        d.bounced = true;
      } else if (d.bounced && d.y >= d.groundY) {
        d.y = d.groundY;
        d.vy = 0;
        d.vx *= Math.pow(0.06, dt);
        d.vrot *= Math.pow(0.08, dt);
      }

      if (!this.isInView(d.x, d.y, 24)) continue;

      const alpha = Math.min(1, (d.life / d.maxLife) * 2.2);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.fillStyle = d.color;

      if (d.shape === 'leaf') {
        ctx.beginPath();
        ctx.ellipse(0, 0, d.w * 0.55, d.h * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        if (d.stroke) {
          ctx.strokeStyle = d.stroke;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      } else if (d.shape === 'wedge') {
        ctx.beginPath();
        ctx.arc(0, 0, d.w * 0.55, -0.4, Math.PI + 0.4);
        ctx.closePath();
        ctx.fill();
        if (d.stroke) {
          ctx.strokeStyle = d.stroke;
          ctx.lineWidth = 1.0;
          ctx.stroke();
        }
      } else if (d.shape === 'seed' || d.shape === 'droplet') {
        ctx.beginPath();
        ctx.ellipse(0, 0, d.w * 0.5, d.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        if (d.stroke) {
          ctx.strokeStyle = d.stroke;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      } else if (d.shape === 'shard') {
        ctx.beginPath();
        ctx.moveTo(0, -d.h * 0.65);
        ctx.lineTo(d.w * 0.55, 0);
        ctx.lineTo(0, d.h * 0.65);
        ctx.lineTo(-d.w * 0.55, 0);
        ctx.closePath();
        ctx.fill();
        if (d.stroke) {
          ctx.strokeStyle = d.stroke;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      } else if (d.shape === 'star') {
        drawSparkleStar(ctx, 0, 0, d.w * 0.65, d.color, 1);
      } else if (d.shape === 'ribbon') {
        ctx.beginPath();
        ctx.moveTo(-d.w * 0.5, 0);
        ctx.quadraticCurveTo(0, -3.2, d.w * 0.5, 0);
        ctx.lineWidth = d.h;
        ctx.strokeStyle = d.color;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else {
        // 'rect', 'plank', 'confetti'
        ctx.fillRect(-d.w * 0.5, -d.h * 0.5, d.w, d.h);
        if (d.stroke) {
          ctx.strokeStyle = d.stroke;
          ctx.lineWidth = 1.0;
          ctx.strokeRect(-d.w * 0.5, -d.h * 0.5, d.w, d.h);
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Draws a bottom-anchored character PNG normalized by its cached opaque bounding box height
   * so switching across multi-frame walk sprites produces ZERO vertical head jitter!
   */
  drawBottomAnchoredChar(ctx, img, targetOpaqueH, meta = null) {
    if (meta && meta.canonical) {
      // Canonical pixel-locked character sheet (144x152 normal, 152x160 Hagrid):
      // Head X is locked to exact canvas center & ground baseline to (h - groundPad),
      // so scale & head position NEVER drift or shrink between idle/walk/turn frames!
      const natW = img.naturalWidth || meta.w || 144;
      const natH = img.naturalHeight || meta.h || 152;
      const groundPad = typeof meta.groundPad === 'number' ? meta.groundPad : 4;
      const canonicalBodyH = Math.max(100, natH - groundPad - 13);
      const scale = targetOpaqueH / canonicalBodyH;
      const drawW = natW * scale;
      const drawH = natH * scale;
      const groundOffset = groundPad * scale;
      ctx.drawImage(img, -drawW * 0.5, -(drawH - groundOffset) + 1, drawW, drawH);
      return;
    }
    const bbox = this.atlas.getOpaqueBBox(img);
    if (bbox && bbox.sw > 0 && bbox.sh > 0) {
      const drawH = targetOpaqueH;
      const drawW = drawH * (bbox.sw / bbox.sh);
      ctx.drawImage(img, bbox.sx, bbox.sy, bbox.sw, bbox.sh, -drawW * 0.5, -drawH + 1, drawW, drawH);
      return;
    }
    const aspect = (img.naturalWidth || 120) / (img.naturalHeight || 144);
    const drawH = targetOpaqueH * 1.06;
    const drawW = drawH * aspect;
    ctx.drawImage(img, -drawW * 0.5, -drawH + 1, drawW, drawH);
  }

  /**
   * Resolves deterministic Option 5A AI PNG sprite + draw geometry for each map block & tactical wall tile.
   * Supports all 8 Hogwarts themes (including Hogsmeade, Forbidden Forest, Quidditch Stadium & Triwizard Maze)
   * and all 5 new tactical walls (`REINFORCED`, `REINFORCED_CRACKED`, `EXPLOSIVE`, `ICE_WALL`, `MAGIC_WALL`, `BUMPER`)!
   */
  resolveTileSprite(map, grid, x, y, t, gridW = this.gridW, gridH = this.gridH) {
    const h = tileHash(x, y);
    const theme = map.theme;
    const midY = Math.floor(gridH / 2);

    // 5 New Tactical Walls (universal across ALL 8 maps!)
    if (t === TILE.REINFORCED) {
      const img = this.atlas.getAsset('wall.reinforced');
      if (img) {
        const crop = this.atlas.getOpaqueBBox(img);
        return { img, dw: 41, dh: 43, footOffset: 0.5, crop };
      }
      return null;
    }
    if (t === TILE.REINFORCED_CRACKED) {
      const img = this.atlas.getAsset('wall.reinforced_cracked');
      if (img) {
        const crop = this.atlas.getOpaqueBBox(img);
        return { img, dw: 41, dh: 43, footOffset: 0.5, crop, fx: 'crackedGlow' };
      }
      return null;
    }
    if (t === TILE.EXPLOSIVE) {
      const img = this.atlas.getAsset('wall.explosive');
      if (img) {
        const crop = this.atlas.getOpaqueBBox(img);
        let dh = 49;
        if (y === 0) dh = Math.min(dh, TILE_PX + 18);
        return { img, dw: 31, dh, footOffset: 0.5, crop, fx: 'explosiveFuse' };
      }
      return null;
    }
    if (t === TILE.ICE_WALL) {
      const img = this.atlas.getAsset('wall.ice');
      if (img) {
        const crop = this.atlas.getOpaqueBBox(img);
        return { img, dw: 40, dh: 45, footOffset: 0.5, crop, fx: 'iceGlint' };
      }
      return null;
    }
    if (t === TILE.MAGIC_WALL) {
      const img = this.atlas.getAsset('wall.magic');
      if (img) {
        const crop = this.atlas.getOpaqueBBox(img);
        return { img, dw: 42, dh: 41, footOffset: 0.5, crop, fx: 'magicCrystal' };
      }
      return null;
    }
    if (t === TILE.BUMPER) {
      const img = this.atlas.getAsset('wall.bumper');
      if (img) {
        const crop = this.atlas.getOpaqueBBox(img);
        return { img, dw: 39, dh: 47, footOffset: 0.5, crop, fx: 'bumperSpring' };
      }
      return null;
    }

    if (t === TILE.SOLID) {
      if (theme === 'village') {
        let key;
        if (y === 0 || y === gridH - 1) {
          key = 'tile.village.tree';
        } else if ((x <= 1 || x >= gridW - 2) && (y <= 1 || y >= gridH - 2)) {
          key = 'tile.village.solid0';
        } else if (x <= 1 || x >= gridW - 2) {
          key = y < midY ? 'tile.village.solid2' : 'tile.village.solid1';
        } else {
          key = y < midY ? 'tile.village.solid1' : 'tile.village.solid2';
        }
        const img = this.atlas.getAsset(key);
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          let dw, dh, footOffset;
          if (key === 'tile.village.tree') {
            dw = 38; dh = 57; footOffset = 1;
          } else if (key === 'tile.village.solid1') {
            dw = 41; dh = 56; footOffset = 0.5;
          } else if (key === 'tile.village.solid2') {
            dw = 49; dh = 55.5; footOffset = 0.5;
          } else {
            dw = 50; dh = 55.5; footOffset = 0.5;
          }
          if (y === 0) dh = Math.min(dh, TILE_PX + 21);
          return { img, dw, dh, footOffset, crop };
        }
      } else if (theme === 'hogsmeade') {
        // Three Broomsticks Inn, Honeydukes Sweetshop & Snow Pines!
        let key;
        if (y === 0 || y === gridH - 1 || (h % 5 === 0)) {
          key = 'tile.hogsmeade.tree';
        } else {
          key = (h & 1) === 0 ? 'tile.hogsmeade.solid0' : 'tile.hogsmeade.solid1';
        }
        const img = this.atlas.getAsset(key);
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          let dw = key === 'tile.hogsmeade.tree' ? 37 : 49;
          let dh = key === 'tile.hogsmeade.tree' ? 57 : 55;
          if (y === 0) dh = Math.min(dh, TILE_PX + 21);
          return { img, dw, dh, footOffset: 0.5, crop, glow: key !== 'tile.hogsmeade.tree' ? 'warm' : null };
        }
      } else if (theme === 'forest') {
        // Glowing Ancient Forbidden Forest Willow Tree!
        const img = this.atlas.getAsset('tile.forest.solid0');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          let dh = 56;
          if (y === 0) dh = Math.min(dh, TILE_PX + 21);
          return { img, dw: 50, dh, footOffset: 0.5, crop, glow: 'forestWillow' };
        }
      } else if (theme === 'stadium') {
        // Alternating 4-House Grandstand Towers & Iconic Golden Quidditch Goal Hoops!
        const isHoop = isStadiumHoopPos(x, y, gridW, gridH);
        const key = isHoop ? 'tile.stadium.hoop' : 'tile.stadium.solid0';
        const img = this.atlas.getAsset(key);
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          let dw = isHoop ? 28 : 49;
          let dh = isHoop ? 60 : 55;
          if (y === 0) dh = Math.min(dh, TILE_PX + 21);
          return { img, dw, dh, footOffset: 0.5, crop, glow: isHoop ? 'goldHoop' : null };
        }
      } else if (theme === 'maze') {
        // Tall Moonlit Ancient Stone-Framed Maze Hedge Wall!
        const img = this.atlas.getAsset('tile.maze.solid0');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          let dh = 46;
          if (y === 0) dh = Math.min(dh, TILE_PX + 19);
          return { img, dw: 43, dh, footOffset: 0.5, crop };
        }
      } else if (theme === 'diagon') {
        const key = (h & 1) === 0 ? 'tile.diagon.solid0' : 'tile.diagon.solid1';
        const img = this.atlas.getAsset(key);
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          let dh = 55.5;
          if (y === 0) dh = Math.min(dh, TILE_PX + 21);
          return { img, dw: 47, dh, footOffset: 0.5, glow: 'warm', crop };
        }
      } else if (theme === 'dungeon') {
        const img = this.atlas.getAsset('tile.dungeon.solid0');
        if (img) return { img, dw: 43, dh: 57, footOffset: 0.5, glow: 'emeraldTorch' };
      } else if (theme === 'greathall') {
        const img = this.atlas.getAsset('tile.greathall.solid0');
        if (img) return { img, dw: 43, dh: 58, footOffset: 0.5, glow: 'candles' };
      }
      return null;
    }

    if (t === TILE.SOFT) {
      if (theme === 'village') {
        const key = (h & 1) === 0 ? 'tile.village.soft0' : 'tile.village.soft1';
        const img = this.atlas.getAsset(key);
        if (img) return { img, dw: key === 'tile.village.soft1' ? 42 : 41, dh: 45, footOffset: 0.5 };
      } else if (theme === 'hogsmeade') {
        const key = (h & 1) === 0 ? 'tile.hogsmeade.soft0' : 'tile.hogsmeade.soft1';
        const img = this.atlas.getAsset(key);
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          return { img, dw: key === 'tile.hogsmeade.soft0' ? 37 : 41, dh: 44, footOffset: 0.5, crop };
        }
      } else if (theme === 'forest') {
        const img = this.atlas.getAsset('tile.forest.soft0');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          return { img, dw: 40, dh: 44, footOffset: 0.5, crop };
        }
      } else if (theme === 'stadium') {
        const img = this.atlas.getAsset('tile.stadium.soft0');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          return { img, dw: 41, dh: 44, footOffset: 0.5, crop };
        }
      } else if (theme === 'maze') {
        const img = this.atlas.getAsset('tile.maze.soft0');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          return { img, dw: 36, dh: 46, footOffset: 0.5, crop };
        }
      } else if (theme === 'diagon') {
        const img = this.atlas.getAsset('tile.diagon.soft0');
        if (img) return { img, dw: 41, dh: 45, footOffset: 0.5 };
      } else if (theme === 'dungeon') {
        const img = this.atlas.getAsset('tile.dungeon.soft0');
        if (img) return { img, dw: 41, dh: 45, footOffset: 0.5, fx: 'cauldronBubbles' };
      } else if (theme === 'greathall') {
        const img = this.atlas.getAsset('tile.greathall.soft0');
        if (img) return { img, dw: 41, dh: 45, footOffset: 0.5 };
      }
      return null;
    }

    if (t === TILE.SOFT_ALT) {
      if (theme === 'village') {
        const img = this.atlas.getAsset('tile.village.softAlt');
        if (img) return { img, dw: 41, dh: 44, footOffset: 0.5, glow: 'pumpkin' };
      } else if (theme === 'hogsmeade') {
        const img = this.atlas.getAsset('tile.hogsmeade.softAlt');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          return { img, dw: 41, dh: 45, footOffset: 0.5, crop };
        }
      } else if (theme === 'forest') {
        const img = this.atlas.getAsset('tile.forest.softAlt');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          return { img, dw: 41, dh: 44, footOffset: 0.5, crop, glow: 'forestMushroom' };
        }
      } else if (theme === 'stadium') {
        const img = this.atlas.getAsset('tile.greathall.softAlt') || this.atlas.getAsset('tile.stadium.soft0');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          return { img, dw: 41, dh: 44, footOffset: 0.5, crop };
        }
      } else if (theme === 'maze') {
        const img = this.atlas.getAsset('tile.maze.soft0');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          return { img, dw: 36, dh: 46, footOffset: 0.5, crop, fx: 'mazeBrazier' };
        }
      } else if (theme === 'diagon') {
        const img = this.atlas.getAsset('tile.diagon.softAlt');
        if (img) return { img, dw: 41, dh: 46, footOffset: 0.5 };
      } else if (theme === 'dungeon') {
        const img = this.atlas.getAsset('tile.dungeon.softAlt');
        if (img) return { img, dw: 41, dh: 46, footOffset: 0.5 };
      } else if (theme === 'greathall') {
        const img = this.atlas.getAsset('tile.greathall.softAlt');
        if (img) return { img, dw: 42, dh: 45, footOffset: 0.5 };
      }
      return null;
    }

    if (t === TILE.BUSH) {
      if (theme === 'hogsmeade') {
        const img = this.atlas.getAsset('tile.hogsmeade.bush0');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          return { img, dw: 43, dh: 46, footOffset: 1, crop };
        }
      } else if (theme === 'forest' || theme === 'maze') {
        const img = this.atlas.getAsset('tile.forest.bush0');
        if (img) {
          const crop = this.atlas.getOpaqueBBox(img);
          return { img, dw: 43, dh: 46, footOffset: 1, crop };
        }
      }
      const hasHorizBush =
        (x > 0 && grid[y * gridW + (x - 1)] === TILE.BUSH) ||
        (x < gridW - 1 && grid[y * gridW + (x + 1)] === TILE.BUSH);
      if (hasHorizBush) {
        const img = this.atlas.getAsset('tile.village.bush1');
        if (img) return { img, dw: 44, dh: 46, footOffset: 0.5, crop: HEDGE_CROP };
      }
      const img = this.atlas.getAsset('tile.village.bush0');
      if (img) return { img, dw: 43, dh: 46, footOffset: 1 };
      return null;
    }

    return null;
  }

  /**
   * Post-explosion glistening wet floor puddle reflection + concentric water ripples (fades smoothly over 0.75s).
   */
  renderWetFloor(ctx, dt, minTx = 0, maxTx = this.gridW - 1, minTy = 0, maxTy = this.gridH - 1) {
    if (this.wetTiles.size === 0) return;
    ctx.save();
    for (const [key, wt] of this.wetTiles.entries()) {
      wt.life -= dt;
      if (wt.life <= 0) {
        this.wetTiles.delete(key);
        continue;
      }
      if (wt.x < minTx || wt.x > maxTx || wt.y < minTy || wt.y > maxTy) continue;
      const ratio = wt.life / wt.maxLife;
      const elapsed = 1 - ratio;
      const px = wt.x * TILE_PX;
      const py = TOP_PAD + wt.y * TILE_PX;
      const cx = px + TILE_PX * 0.5;
      const cy = py + TILE_PX * 0.5;

      ctx.globalAlpha = ratio * 0.42;
      const grad = ctx.createRadialGradient(cx, cy, 3, cx, cy, 20);
      grad.addColorStop(0, wt.isBoss ? 'rgba(216, 180, 254, 0.55)' : 'rgba(125, 211, 252, 0.55)');
      grad.addColorStop(0.7, wt.isBoss ? 'rgba(147, 51, 234, 0.25)' : 'rgba(14, 165, 233, 0.22)');
      grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 19, 15, 0, 0, Math.PI * 2);
      ctx.fill();

      // Concentric water ripple rings expanding gently across the glistening wet floor!
      ctx.strokeStyle = wt.isBoss ? 'rgba(243, 232, 255, 0.85)' : 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 1.15;
      for (let k = 0; k < 2; k++) {
        const rp = (elapsed * 1.45 + k * 0.45) % 1;
        const rx = 4 + rp * 14.5;
        const ry = rx * 0.72;
        ctx.globalAlpha = ratio * (1 - rp) * 0.58;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 2, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Diagonal glistening water sheen highlights on the wet ground
      ctx.globalAlpha = ratio * 0.65;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 3);
      ctx.lineTo(cx - 2, cy - 9);
      ctx.moveTo(cx + 2, cy + 8);
      ctx.lineTo(cx + 11, cy + 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 3-Pass Option 5A Organic Foamy Water Cross Renderer (`+` chữ thập chuẩn 5A!):
   * - Pass 1: Continuous frothy scalloped WHITE FOAM silhouette around the ENTIRE cross (no internal seams!)
   * - Pass 2: Seamless blazing electric cyan (#38f2ff -> #0284c7) liquid body merging center & arms into ONE flow!
   * - Pass 3: Luminous animated white swirling current ribbons inside the stream + spraying tip droplets (no crude center dot!)
   */
  drawAllWaterSplashes(ctx, splashes, myId = null) {
    if (!splashes || !splashes.length) return;

    const isDiagKind = (k) => (
      k === 'diag' || k === 'end_ne' || k === 'end_nw' || k === 'end_se' || k === 'end_sw'
    );
    const diagCoords = new Set();
    for (const sp of splashes) {
      if (sp.kind === 'center' || isDiagKind(sp.kind)) {
        diagCoords.add(`${sp.x},${sp.y}`);
      }
    }

    // Precompute geometry metrics for every splash tile once (fat 14px halfWater matching Mock 5A!)
    const items = splashes.map((sp) => {
      const px = sp.x * TILE_PX;
      const py = TOP_PAD + sp.y * TILE_PX;
      const cx = px + TILE_PX * 0.5;
      const cy = py + TILE_PX * 0.5;
      const life = Math.max(0, Math.min(1, (sp.timer || SPLASH_MAX_T) / SPLASH_MAX_T));
      const envelope = life > 0.84
        ? 0.94 + (1 - life) * 0.42
        : life > 0.24
          ? 1.0
          : life / 0.24;
      const wave = Math.sin(this.clock * 32 + sp.x * 1.3 + sp.y * 1.3) * 1.4;
      const halfWater = Math.max(3.0, (14.0 + wave) * envelope);
      const halfFoam = halfWater + Math.max(2.4, 4.2 * envelope);
      const alpha = Math.min(1, life * 4.0);
      const isDiag = isDiagKind(sp.kind);
      return { sp, px, py, cx, cy, life, envelope, halfWater, halfFoam, alpha, isDiag };
    });

    const drawArmShape = (m, half, padOverlap = 0.8) => {
      const { sp, px, py, cx, cy } = m;
      if (m.isDiag) {
        const dHalf = half * 0.84;
        if (sp.kind === 'diag') {
          const hasNwSe = diagCoords.has(`${sp.x - 1},${sp.y - 1}`) || diagCoords.has(`${sp.x + 1},${sp.y + 1}`);
          const hasNeSw = diagCoords.has(`${sp.x + 1},${sp.y - 1}`) || diagCoords.has(`${sp.x - 1},${sp.y + 1}`);
          const drawNwSe = hasNwSe || !hasNeSw;
          const drawNeSw = hasNeSw || !hasNwSe;
          const len = TILE_PX * 1.46 + padOverlap * 2;
          if (drawNwSe) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(Math.PI * 0.25);
            ctx.beginPath();
            roundRectPath(ctx, -len * 0.5, -dHalf, len, dHalf * 2, dHalf * 0.6);
            ctx.fill();
            ctx.restore();
          }
          if (drawNeSw) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(-Math.PI * 0.25);
            ctx.beginPath();
            roundRectPath(ctx, -len * 0.5, -dHalf, len, dHalf * 2, dHalf * 0.6);
            ctx.fill();
            ctx.restore();
          }
        } else {
          const ang = sp.kind === 'end_se'
            ? Math.PI * 0.25
            : sp.kind === 'end_sw'
              ? Math.PI * 0.75
              : sp.kind === 'end_nw'
                ? -Math.PI * 0.75
                : -Math.PI * 0.25;
          const tail = TILE_PX * 0.74 + padOverlap;
          const tip = TILE_PX * 0.62;
          const flare = dHalf * 1.15;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(-tail, -dHalf);
          ctx.quadraticCurveTo(tip * 0.35, -dHalf * 0.92, tip - 3, -flare);
          ctx.quadraticCurveTo(tip + 4, 0, tip - 3, flare);
          ctx.quadraticCurveTo(tip * 0.35, dHalf * 0.92, -tail, dHalf);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        return;
      }

      ctx.beginPath();
      if (sp.kind === 'center') {
        // Seamless rounded cross junction fusing smoothly into all 4 arms with zero bulbous dot!
        const r = half + 1.8;
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.rect(px - padOverlap, cy - half, TILE_PX + padOverlap * 2, half * 2);
        ctx.rect(cx - half, py - padOverlap, half * 2, TILE_PX + padOverlap * 2);
      } else if (sp.kind === 'h') {
        ctx.rect(px - padOverlap, cy - half, TILE_PX + padOverlap * 2, half * 2);
      } else if (sp.kind === 'v') {
        ctx.rect(cx - half, py - padOverlap, half * 2, TILE_PX + padOverlap * 2);
      } else if (sp.kind === 'end_r') {
        const tipX = px + TILE_PX - 2;
        const flare = half * 1.16;
        ctx.moveTo(px - padOverlap, cy - half);
        ctx.quadraticCurveTo(px + TILE_PX * 0.65, cy - half * 0.92, tipX - 2, cy - flare);
        ctx.quadraticCurveTo(tipX + 3, cy, tipX - 2, cy + flare);
        ctx.quadraticCurveTo(px + TILE_PX * 0.65, cy + half * 0.92, px - padOverlap, cy + half);
        ctx.closePath();
      } else if (sp.kind === 'end_l') {
        const tipX = px + 2;
        const flare = half * 1.16;
        ctx.moveTo(px + TILE_PX + padOverlap, cy - half);
        ctx.quadraticCurveTo(px + TILE_PX * 0.35, cy - half * 0.92, tipX + 2, cy - flare);
        ctx.quadraticCurveTo(tipX - 3, cy, tipX + 2, cy + flare);
        ctx.quadraticCurveTo(px + TILE_PX * 0.35, cy + half * 0.92, px + TILE_PX + padOverlap, cy + half);
        ctx.closePath();
      } else if (sp.kind === 'end_d') {
        const tipY = py + TILE_PX - 2;
        const flare = half * 1.16;
        ctx.moveTo(cx - half, py - padOverlap);
        ctx.quadraticCurveTo(cx - half * 0.92, py + TILE_PX * 0.65, cx - flare, tipY - 2);
        ctx.quadraticCurveTo(cx, tipY + 3, cx + flare, tipY - 2);
        ctx.quadraticCurveTo(cx + half * 0.92, py + TILE_PX * 0.65, cx + half, py - padOverlap);
        ctx.closePath();
      } else if (sp.kind === 'end_u') {
        const tipY = py + 2;
        const flare = half * 1.16;
        ctx.moveTo(cx - half, py + TILE_PX + padOverlap);
        ctx.quadraticCurveTo(cx - half * 0.92, py + TILE_PX * 0.35, cx - flare, tipY + 2);
        ctx.quadraticCurveTo(cx, tipY - 3, cx + flare, tipY + 2);
        ctx.quadraticCurveTo(cx + half * 0.92, py + TILE_PX * 0.35, cx + half, py + TILE_PX + padOverlap);
        ctx.closePath();
      }
      ctx.fill();
    };

    ctx.save();

    // PASS 1A: Crisp vibrant aqua/violet/Fiendfyre/Balloon-Skin outer rim glow so foam pops sharply on both grass & cream road
    for (const m of items) {
      const skin = (!m.sp.isBoss && !m.isDiag) ? this.resolveBalloonSkin(m.sp, myId) : null;
      ctx.globalAlpha = m.alpha * 0.44;
      ctx.fillStyle = m.sp.isBoss ? '#9333ea' : (m.isDiag ? '#ea580c' : (skin ? skin.splashOuter : '#0284c7'));
      drawArmShape(m, m.halfFoam + 1.8, 1.2);
    }

    // PASS 1B: Crisp frothy scalloped WHITE/GOLD/SKIN FOAM silhouette along the entire water/Fiendfyre cross!
    for (const m of items) {
      const { sp, px, py, cx, cy, halfFoam, envelope } = m;
      const skin = (!sp.isBoss && !m.isDiag) ? this.resolveBalloonSkin(sp, myId) : null;
      ctx.globalAlpha = m.alpha * 0.98;
      ctx.fillStyle = m.sp.isBoss ? '#fae8ff' : (m.isDiag ? '#fef9c3' : (skin ? skin.splashFoam : '#ffffff'));
      drawArmShape(m, halfFoam, 1.0);

      // Organic scalloped white foam waves along arm edges
      const isH = sp.kind === 'h' || sp.kind === 'end_l' || sp.kind === 'end_r';
      const isV = sp.kind === 'v' || sp.kind === 'end_u' || sp.kind === 'end_d';
      if (isH || isV) {
        for (let k = 0; k < 3; k++) {
          const frac = 0.2 + k * 0.3;
          const phase = this.clock * 18 + k * 2.2 + sp.x + sp.y;
          const bumpR = (3.4 + Math.sin(phase) * 1.0) * envelope;
          for (const side of [-1, 1]) {
            const bx = isH ? px + TILE_PX * frac : cx + side * (halfFoam - 0.9);
            const by = isH ? cy + side * (halfFoam - 0.9) : py + TILE_PX * frac;
            ctx.beginPath();
            ctx.arc(bx, by, bumpR, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (!m.isDiag) {
        // Gentle corner foam fillets nestled in the 4 inner corners of the cross junction
        for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath();
          ctx.arc(cx + ox * (halfFoam * 0.72), cy + oy * (halfFoam * 0.72), 3.6 * envelope, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // PASS 2: Unified Electric Cyan / Fiendfyre Gold-Orange Liquid Body (ZERO inner seams!)
    for (const m of items) {
      const { sp, cx, cy, halfWater, life } = m;
      ctx.globalAlpha = m.alpha;
      const isH = sp.kind === 'h' || sp.kind === 'end_l' || sp.kind === 'end_r';
      const isV = sp.kind === 'v' || sp.kind === 'end_u' || sp.kind === 'end_d';
      const flash = life > 0.88;

      let grad;
      if (isH) {
        grad = ctx.createLinearGradient(0, cy - halfWater, 0, cy + halfWater);
      } else if (isV) {
        grad = ctx.createLinearGradient(cx - halfWater, 0, cx + halfWater, 0);
      } else {
        grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, halfWater + 6);
      }

      const skin = (!sp.isBoss && !m.isDiag) ? this.resolveBalloonSkin(sp, myId) : null;
      if (sp.isBoss) {
        grad.addColorStop(0, flash ? '#faf5ff' : '#7e22ce');
        grad.addColorStop(0.5, '#d8b4fe');
        grad.addColorStop(1, '#7e22ce');
      } else if (m.isDiag) {
        grad.addColorStop(0, flash ? '#ffffff' : '#fef08a');
        grad.addColorStop(0.45, '#fb923c');
        grad.addColorStop(1, '#ea580c');
      } else if (skin) {
        const stops = skin.splashStops;
        if (sp.kind === 'center') {
          grad.addColorStop(0, flash ? skin.splashFlash : stops[2]);
          grad.addColorStop(0.58, stops[1]);
          grad.addColorStop(1, stops[0]);
        } else {
          grad.addColorStop(0, stops[0]);
          grad.addColorStop(0.2, stops[1]);
          grad.addColorStop(0.5, flash ? skin.splashFlash : stops[2]);
          grad.addColorStop(0.8, stops[1]);
          grad.addColorStop(1, stops[0]);
        }
      } else if (sp.kind === 'center') {
        // Smooth electric cyan cross hub matching arm core color — NO harsh white circle!
        grad.addColorStop(0, flash ? '#a5f3fc' : '#38f2ff');
        grad.addColorStop(0.58, '#06b6d4');
        grad.addColorStop(1, '#0284c7');
      } else {
        grad.addColorStop(0, '#0284c7');
        grad.addColorStop(0.18, '#06b6d4');
        grad.addColorStop(0.5, flash ? '#a5f3fc' : '#38f2ff');
        grad.addColorStop(0.82, '#06b6d4');
        grad.addColorStop(1, '#0284c7');
      }

      ctx.fillStyle = grad;
      drawArmShape(m, halfWater, 1.6);
    }

    // PASS 3: Flowing Bright White Swirling Current Ribbons, Sparkling Bubbles & Tip Spray Droplets!
    ctx.lineCap = 'round';
    for (const m of items) {
      const { sp, px, py, cx, cy, halfWater, envelope, life } = m;
      ctx.globalAlpha = m.alpha * 0.92;
      const isH = sp.kind === 'h' || sp.kind === 'end_l' || sp.kind === 'end_r';
      const isV = sp.kind === 'v' || sp.kind === 'end_u' || sp.kind === 'end_d';
      const scroll = (this.clock * 82) % 24;

      if (m.isDiag) {
        // Glowing golden-white spark cores dancing inside Fiendfyre 8-way diagonal jets
        drawSparkleStar(ctx, cx, cy, 4.8 * envelope, '#ffffff', m.alpha * 0.92);
        if (sp.kind.startsWith('end_') && life > 0.20) {
          const dx = (sp.kind === 'end_ne' || sp.kind === 'end_se') ? 1 : -1;
          const dy = (sp.kind === 'end_se' || sp.kind === 'end_sw') ? 1 : -1;
          const burst = (1 - life) * 7.0;
          ctx.fillStyle = '#fef9c3';
          ctx.beginPath();
          ctx.arc(cx + dx * (15 + burst), cy + dy * (15 + burst), 2.8 * envelope, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }

      if (sp.kind === 'center') {
        // Silky curved white current streamlines sweeping smoothly around the cross hub into the 4 arms (NO crude circle or grid!)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.86)';
        ctx.lineWidth = Math.max(1.3, 2.1 * envelope);
        const sway = Math.sin(this.clock * 14) * 1.8;
        for (const [sxSign, sySign] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath();
          ctx.moveTo(cx + sxSign * (TILE_PX * 0.48), cy + sySign * (halfWater * 0.36));
          ctx.quadraticCurveTo(
            cx + sxSign * (halfWater * 0.34) + sway * 0.4,
            cy + sySign * (halfWater * 0.34) - sway * 0.4,
            cx + sxSign * (halfWater * 0.36),
            cy + sySign * (TILE_PX * 0.48)
          );
          ctx.stroke();
        }
        // Subtle tiny sparkling water bubbles dancing near center
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        const rot = this.clock * 6.5;
        for (let k = 0; k < 3; k++) {
          const a = rot + (k * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * (halfWater * 0.34), cy + Math.sin(a) * (halfWater * 0.34), 1.7 * envelope, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (isH) {
        // Wavy flowing bright white current ribbons inside horizontal stream
        const dir = sp.kind === 'end_l' ? -1 : 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = Math.max(1.3, 2.2 * envelope);
        for (const offset of [-0.40, 0.38]) {
          const sy = cy + offset * halfWater;
          ctx.beginPath();
          ctx.moveTo(px + 1, sy + Math.sin(scroll * 0.28 + offset * 4) * 2.2);
          ctx.bezierCurveTo(
            px + 13, sy - dir * 3.0,
            px + 27, sy + dir * 3.0,
            px + TILE_PX - 1, sy - Math.sin(scroll * 0.28 + offset * 4) * 2.0
          );
          ctx.stroke();
        }
        // Sparkling inner water bubbles
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        const bx = px + ((sp.x * 13 + scroll * dir + 40) % 34) + 3;
        ctx.beginPath();
        ctx.arc(bx, cy - halfWater * 0.10, 2.1 * envelope, 0, Math.PI * 2);
        ctx.fill();
      } else if (isV) {
        // Wavy flowing bright white current ribbons inside vertical stream
        const dir = sp.kind === 'end_u' ? -1 : 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = Math.max(1.3, 2.2 * envelope);
        for (const offset of [-0.40, 0.38]) {
          const sx = cx + offset * halfWater;
          ctx.beginPath();
          ctx.moveTo(sx + Math.sin(scroll * 0.28 + offset * 4) * 2.2, py + 1);
          ctx.bezierCurveTo(
            sx - dir * 3.0, py + 13,
            sx + dir * 3.0, py + 27,
            sx - Math.sin(scroll * 0.28 + offset * 4) * 2.0, py + TILE_PX - 1
          );
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        const by = py + ((sp.y * 13 + scroll * dir + 40) % 34) + 3;
        ctx.beginPath();
        ctx.arc(cx + halfWater * 0.10, by, 2.1 * envelope, 0, Math.PI * 2);
        ctx.fill();
      }

      // Spraying foamy water droplets fanning off the 4 cross tips!
      if (sp.kind.startsWith('end_') && life > 0.20) {
        const horiz = sp.kind === 'end_l' || sp.kind === 'end_r';
        const dir = (sp.kind === 'end_r' || sp.kind === 'end_d') ? 1 : -1;
        const tipX = horiz ? (dir > 0 ? px + TILE_PX - 1 : px + 1) : cx;
        const tipY = horiz ? cy : (dir > 0 ? py + TILE_PX - 1 : py + 1);
        const burst = (1 - life) * 7.5;

        for (const [s, rMul, dist] of [[-1, 2.8, 0.85], [1, 2.8, 0.85], [-0.45, 2.0, 1.35], [0.45, 2.0, 1.35]]) {
          const ox = horiz ? dir * (2 + burst * dist) : s * (halfWater * 1.12);
          const oy = horiz ? s * (halfWater * 1.12) : dir * (2 + burst * dist);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(tipX + ox, tipY + oy, rMul * envelope, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = sp.isBoss ? '#9333ea' : '#0284c7';
          ctx.lineWidth = 1.0;
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  /**
   * Crystal-clear Boom 5A Water Bubble Trap Sphere around a trapped wizard:
   * rotating iridescent soap-film rainbow rim, floating internal air bubbles, and glowing red warning cracks < 1.8s!
   */
  drawCrystalBubbleTrap(ctx, cx, cy, radius, urgent, ratio, isWarning = false) {
    const bScale = 1 + Math.sin(this.clock * (urgent ? 18 : 7.5)) * (urgent ? 0.065 : 0.042);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(bScale, 2 - bScale);

    // 1. Translucent crystal sphere gradient glaze
    const grad = ctx.createRadialGradient(-radius * 0.28, -radius * 0.30, radius * 0.08, 0, 0, radius);
    if (urgent) {
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
      grad.addColorStop(0.55, 'rgba(248, 113, 113, 0.22)');
      grad.addColorStop(0.84, 'rgba(239, 68, 68, 0.56)');
      grad.addColorStop(1, 'rgba(254, 226, 226, 0.92)');
    } else {
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
      grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.18)');
      grad.addColorStop(0.84, 'rgba(14, 165, 233, 0.52)');
      grad.addColorStop(1, 'rgba(224, 247, 255, 0.92)');
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // 2. Crisp turquoise/crimson bubble outline
    ctx.strokeStyle = urgent ? '#dc2626' : '#0284c7';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 3. Smoothly rotating iridescent soap-film rainbow rim arcs!
    const spin = this.clock * 1.65;
    ctx.save();
    ctx.rotate(spin);
    ctx.lineCap = 'round';
    const rainbowArcs = urgent
      ? [
          ['rgba(254, 202, 202, 0.85)', 2.8, 0.05, 0.60],
          ['rgba(253, 224, 71, 0.68)', 2.2, 0.68, 1.15],
          ['rgba(248, 113, 113, 0.72)', 2.4, 1.25, 1.72]
        ]
      : [
          ['rgba(165, 243, 252, 0.88)', 2.8, 0.05, 0.55],
          ['rgba(244, 114, 182, 0.56)', 2.2, 0.58, 0.96],
          ['rgba(253, 224, 71, 0.52)', 2.0, 1.02, 1.38],
          ['rgba(110, 231, 183, 0.58)', 2.2, 1.45, 1.88]
        ];
    for (const [col, lw, a0, a1] of rainbowArcs) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, radius - 3.6, a0 * Math.PI, a1 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();

    // 3b. Tiny air bubbles drifting upward gently inside the crystal water sphere
    for (let i = 0; i < 4; i++) {
      const bp = (this.clock * (0.45 + i * 0.11) + i * 0.37) % 1;
      const bx = Math.sin(bp * 5 + i * 2.1) * (radius * 0.48);
      const by = radius * 0.56 - bp * (radius * 1.08);
      const br = 1.6 + (i % 2) * 0.9;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3c. Glowing crimson-white warning crack lines when trapTimer < 1.8s!
    if (isWarning) {
      const sev = Math.max(0.25, Math.min(1, 1 - ratio / 0.36));
      const pulse = 0.65 + Math.sin(this.clock * 24) * 0.35;
      const drawCrack = (pts) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.strokeStyle = `rgba(239, 68, 68, ${0.85 * pulse})`;
        ctx.lineWidth = 2.8;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 241, 242, ${0.95 * pulse})`;
        ctx.lineWidth = 1.15;
        ctx.stroke();
      };
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawCrack([
        [radius * 0.72, -radius * 0.52],
        [radius * 0.42, -radius * 0.24],
        [radius * 0.50, -radius * 0.04],
        [radius * 0.22 * sev + radius * 0.2, radius * 0.14]
      ]);
      drawCrack([
        [-radius * 0.66, radius * 0.54],
        [-radius * 0.38, radius * 0.34],
        [-radius * 0.44, radius * 0.14],
        [-radius * 0.20, radius * 0.04]
      ]);
      if (sev > 0.45) {
        drawCrack([
          [-radius * 0.12, -radius * 0.82],
          [0, -radius * 0.56],
          [radius * 0.14, -radius * 0.40]
        ]);
      }
      ctx.restore();
    }

    // 4. Big curved glossy white specular window sheen (upper-left) + secondary dot!
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, radius - 6.2, Math.PI * 1.12, Math.PI * 1.44);
    ctx.stroke();
    drawGlossPill(ctx, -radius * 0.46, -radius * 0.44, 5.8, 2.8, -0.78, 0.95);
    drawGlossPill(ctx, -radius * 0.14, -radius * 0.68, 2.4, 1.5, -0.35, 0.90);
    drawGlossPill(ctx, radius * 0.42, radius * 0.44, 3.6, 1.8, -0.6, 0.68);

    ctx.restore();

    // 5. Slim rounded countdown pill cleanly clamped below the bubble
    const barCx = Math.max(20, Math.min(this.worldW - 20, cx));
    const barY = Math.min(this.worldH - 8, cy + radius + 3);
    fillGlossyRect(ctx, barCx - 17, barY, 34, 5.5, 2.75, '#0f172a', '#1e293b', 'rgba(255,255,255,0.9)', 1.1);
    ctx.fillStyle = ratio < 0.36 ? '#ef4444' : '#22d3ee';
    roundRectPath(ctx, barCx - 16, barY + 1, Math.max(2, 32 * ratio), 3.5, 1.8);
    ctx.fill();
  }

  /**
   * Computes smooth 60 FPS Follow-Camera position for Mega 31x25 arenas AND Mobile Zoomed viewports!
   */
  updateCamera(map, snap, myId, dt, gridW, gridH, worldW, worldH, isOnline = false) {
    const viewW = this.viewW || CANVAS_W;
    const viewH = this.viewH || CANVAS_H;
    const isMegaWorld = worldW > CANVAS_W || worldH > CANVAS_H;
    const hasFollowCam = worldW > viewW + 0.5 || worldH > viewH + 0.5;
    const players = snap.players || [];

    if (!hasFollowCam) {
      this.camX = 0;
      this.camY = 0;
      this.camInitialized = false;
      this.lastFollowId = myId;
      this.lastCameraKey = `${map.id}:${gridW}x${gridH}:${Math.round(viewW)}x${Math.round(viewH)}`;
      this.lastRenderStatus = snap.status || '';
      return { camX: 0, camY: 0, isMegaWorld, hasFollowCam: false, spectating: false, followId: myId };
    }

    const me = players.find((p) => p.id === myId);
    let target = null;
    let spectating = false;

    if (me && me.status !== 'dead') {
      target = me;
      this.spectateTargetId = null;
    } else {
      spectating = true;
      if (this.spectateTargetId) {
        const chosen = players.find((p) => p.id === this.spectateTargetId && p.status !== 'dead');
        if (chosen) target = chosen;
      }
      if (!target) {
        const living = players.filter((p) => p.status !== 'dead');
        if (living.length) {
          // Pick nearest living wizard to current camera center so camera transitions calmly!
          const curCx = (this.camX + viewW * 0.5) / TILE_PX;
          const curCy = (this.camY + viewH * 0.5 - TOP_PAD) / TILE_PX;
          let best = living[0];
          let bestD = Infinity;
          for (const lp of living) {
            const d = Math.hypot(lp.x - curCx, lp.y - curCy);
            if (d < bestD) { bestD = d; best = lp; }
          }
          target = best;
          this.spectateTargetId = best.id;
        } else if (snap.winnerTeam !== null) {
          target = players.find((p) => p.team === snap.winnerTeam) || me || players[0] || null;
        } else {
          target = me || players[0] || null;
        }
      }
    }

    const maxCamX = Math.max(0, worldW - viewW);
    const maxCamY = Math.max(0, worldH - viewH);
    const targetPos = target ? this.getPlayerDisplayPos(target, isOnline) : null;
    const targetPxX = targetPos ? targetPos.x * TILE_PX : worldW * 0.5;
    const targetPxY = targetPos ? (TOP_PAD + targetPos.y * TILE_PX) : worldH * 0.5;
    const desiredX = Math.max(0, Math.min(maxCamX, targetPxX - viewW * 0.5));
    const desiredY = Math.max(0, Math.min(maxCamY, targetPxY - viewH * 0.5));

    const camKey = `${map.id}:${gridW}x${gridH}:${Math.round(viewW)}x${Math.round(viewH)}`;
    const matchRestarted = snap.status === 'countdown' && this.lastRenderStatus !== 'countdown';
    if (!this.camInitialized || camKey !== this.lastCameraKey || matchRestarted) {
      this.camX = desiredX;
      this.camY = desiredY;
      this.camInitialized = true;
      this.lastCameraKey = camKey;
    } else {
      const alpha = 1 - Math.exp(-10 * dt);
      this.camX += (desiredX - this.camX) * alpha;
      this.camY += (desiredY - this.camY) * alpha;
    }

    this.camX = Math.max(0, Math.min(maxCamX, this.camX));
    this.camY = Math.max(0, Math.min(maxCamY, this.camY));
    this.lastFollowId = target ? target.id : null;
    this.lastRenderStatus = snap.status || '';

    // Half-pixel snap matches 2x HiDPI backing grid cleanly without tile shimmer!
    const snapCamX = Math.max(0, Math.min(maxCamX, Math.round(this.camX * SPRITE_SCALE) / SPRITE_SCALE));
    const snapCamY = Math.max(0, Math.min(maxCamY, Math.round(this.camY * SPRITE_SCALE) / SPRITE_SCALE));
    return { camX: snapCamX, camY: snapCamY, isMegaWorld, hasFollowCam: true, spectating, followId: this.lastFollowId };
  }

  /**
   * Compact clean wizard nameplate pill for 20-player / Mega arenas (never shown on 4P classic!).
   */
  drawWizardNameplate(ctx, p, snap, myId, followId, px, baseY) {
    // Never draw ghost nameplates for off-camera wizards!
    if (
      px < this.camX + 4 ||
      px > this.camX + this.viewW - 4 ||
      baseY < this.camY + 6 ||
      baseY > this.camY + this.viewH + 16
    ) {
      return;
    }
    const raw = String(p.name || p.charId || '').replace(/\s*\(AI\)\s*$/i, '').trim();
    if (!raw) return;
    const label = raw.length > 10 ? `${raw.slice(0, 9)}…` : raw;
    const isMe = p.id === myId;
    const isSpectated = !isMe && p.id === followId;
    const isAlly = !isMe && (snap.mode === 'boss' || (snap.mode === 'team' && p.team === ((snap.players || []).find((q) => q.id === myId)?.team)));

    ctx.save();
    ctx.font = isMe
      ? '800 9px "Nunito", "Segoe UI", system-ui, sans-serif'
      : '700 8.5px "Nunito", "Segoe UI", system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = Math.max(24, textW + 8);
    const pillH = 12.5;
    const minX = this.camX + 2;
    const maxX = this.camX + this.viewW - pillW - 2;
    const bx = Math.max(minX, Math.min(maxX, px - pillW * 0.5));
    const by = Math.max(this.camY + 2, Math.min(this.camY + this.viewH - pillH - 2, Math.min(this.worldH - pillH - 2, baseY)));

    roundRectPath(ctx, bx, by, pillW, pillH, 6);
    ctx.fillStyle = isMe
      ? 'rgba(10, 42, 34, 0.86)'
      : isAlly
        ? 'rgba(12, 46, 86, 0.80)'
        : isSpectated
          ? 'rgba(20, 48, 82, 0.84)'
          : 'rgba(15, 23, 42, 0.68)';
    ctx.fill();

    if (isMe || isSpectated || isAlly) {
      ctx.strokeStyle = isMe ? '#fde047' : (isSpectated ? '#38f2ff' : '#38bdf8');
      ctx.lineWidth = isMe ? 1.2 : 0.9;
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isMe ? '#fef08a' : (isSpectated ? '#e0f2fe' : '#f8fafc');
    ctx.fillText(label, bx + pillW * 0.5, by + pillH * 0.5 + 0.4);
    ctx.restore();
  }

  /**
   * Radiant Triwizard Cup (`tile.maze.trophy`) at `map.cupPos` on Map 8!
   */
  drawTriwizardCup(ctx, cx, py, fadeForOverlap = false) {
    const trophyImg = this.atlas.getAsset('tile.maze.trophy');
    const cy = py + TILE_PX * 0.5;
    const pulse = 0.78 + Math.sin(this.clock * 4.2) * 0.22;

    ctx.save();
    if (fadeForOverlap) ctx.globalAlpha = 0.52;

    // 1. Rotating silver-cyan magical light rays behind the Cup!
    ctx.save();
    ctx.translate(cx, py + 12);
    ctx.rotate(this.clock * 0.65);
    for (let k = 0; k < 6; k++) {
      ctx.rotate(Math.PI / 3);
      const rg = ctx.createLinearGradient(0, 0, 0, -48);
      rg.addColorStop(0, `rgba(224, 242, 254, ${0.42 * pulse})`);
      rg.addColorStop(0.55, `rgba(56, 242, 255, ${0.22 * pulse})`);
      rg.addColorStop(1, 'rgba(56, 242, 255, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(-10, -48);
      ctx.lineTo(10, -48);
      ctx.lineTo(4, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 2. Glowing azure-silver aura orb
    const ag = ctx.createRadialGradient(cx, cy - 6, 4, cx, cy - 6, 36);
    ag.addColorStop(0, `rgba(240, 249, 255, ${0.65 * pulse})`);
    ag.addColorStop(0.45, `rgba(56, 242, 255, ${0.34 * pulse})`);
    ag.addColorStop(1, 'rgba(56, 242, 255, 0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 36, 0, Math.PI * 2);
    ctx.fill();

    drawSoftShadow(ctx, cx, py + 38.5, 18, 6, 0.30);

    // 3. Crisp Triwizard Cup PNG (or procedural fallback)
    if (trophyImg) {
      const crop = this.atlas.getOpaqueBBox(trophyImg);
      const dh = 58;
      const dw = crop ? dh * (crop.sw / crop.sh) : 44;
      const dx = cx - dw * 0.5;
      const dy = py + TILE_PX - dh + 1;
      if (crop) {
        ctx.drawImage(trophyImg, crop.sx, crop.sy, crop.sw, crop.sh, dx, dy, dw, dh);
      } else {
        ctx.drawImage(trophyImg, dx, dy, dw, dh);
      }
    } else {
      fillGlossyRect(ctx, cx - 14, py + 18, 28, 20, 4, '#94a3b8', '#475569', '#1e293b', 1.8);
      fillGlossyRect(ctx, cx - 11, py - 10, 22, 24, 8, '#e0f2fe', '#38bdf8', '#0284c7', 1.8);
    }

    // 4. Rising cyan-silver star sparkles around the Triwizard Cup!
    for (let s = 0; s < 3; s++) {
      const sp = (this.clock * 0.65 + s * 0.333) % 1;
      const sx = cx + Math.sin(sp * 7 + s * 2.4) * 14;
      const sy = py + 14 - sp * 34;
      const sa = Math.sin(sp * Math.PI) * 0.95;
      drawSparkleStar(ctx, sx, sy, 3.8 * (1 - sp * 0.3), s === 0 ? '#ffffff' : '#67e8f9', sa);
    }

    ctx.restore();
  }

  render(map, snap, myId, dt, opts = null) {
    this.clock += dt;
    const ctx = this.ctx;
    const tiles = this.atlas.getThemeTiles(map);
    const grid = snap.grid || map.baseGrid;
    const gridW = snap.gridW || (grid && grid.length === MEGA_GRID_W * MEGA_GRID_H ? MEGA_GRID_W : (map.width || GRID_W));
    const gridH = snap.gridH || (grid && grid.length === MEGA_GRID_W * MEGA_GRID_H ? MEGA_GRID_H : (map.height || GRID_H));
    const worldW = gridW * TILE_PX;
    const worldH = TOP_PAD + gridH * TILE_PX;
    this.gridW = gridW;
    this.gridH = gridH;
    this.worldW = worldW;
    this.worldH = worldH;

    const isOnline = Boolean(opts?.isOnline || snap?.online);
    this.syncOnlineInterpolation(snap, dt, isOnline, myId);

    const convFrame = Math.floor(this.clock * 20) & 7; // Silky 20fps 8-frame brass conveyor!
    const flooFrame = Math.floor(this.clock * 8) & 3;

    // Sync dynamic mobile zoom viewport BEFORE computing follow-camera!
    this.syncRenderViewport(worldW, worldH);
    const viewW = this.viewW;
    const viewH = this.viewH;

    // Update smooth follow-camera (locked 0,0 on 15x13 desktop; silky elastic follow on 31x25 & Mobile Zoom!)
    const cam = this.updateCamera(map, snap, myId, dt, gridW, gridH, worldW, worldH, isOnline);
    const { camX, camY, isMegaWorld, hasFollowCam, spectating, followId } = cam;
    const showNameplates = isMegaWorld || (snap.players && snap.players.length > 4);

    // Strict Viewport Culling bounds (tile indices + 2-tile overhang margin!)
    const minTx = Math.max(0, Math.floor(camX / TILE_PX) - 2);
    const maxTx = Math.min(gridW - 1, Math.ceil((camX + viewW) / TILE_PX) + 2);
    const minTy = Math.max(0, Math.floor((camY - TOP_PAD) / TILE_PX) - 2);
    const maxTy = Math.min(gridH - 1, Math.ceil((camY + viewH - TOP_PAD) / TILE_PX) + 2);

    // Tick chain-explosion micro-shake decay & animation reflex / wall FX timers
    if (this.chainExplodeTimer > 0) {
      this.chainExplodeTimer -= dt;
      if (this.chainExplodeTimer <= 0) {
        this.chainExplodeTimer = 0;
        this.chainExplodeCount = 0;
      }
    }
    const tickTimerMap = (m) => {
      for (const [k, t] of m.entries()) {
        const rem = t - dt;
        if (rem <= 0) m.delete(k);
        else m.set(k, rem);
      }
    };
    tickTimerMap(this.playerDropTimers);
    tickTimerMap(this.bombSpawnTimers);
    tickTimerMap(this.wallCrackTimers);
    tickTimerMap(this.magicPassTimers);
    tickTimerMap(this.bumperTimers);

    // Track newly spawned water balloons (player & boss) for rubbery Boom 2007 pop-in bounce!
    const activeBombIds = new Set();
    for (const b of snap.bombs || []) {
      activeBombIds.add(b.id);
      if (!this.knownBombIds.has(b.id) && (this.hasRenderedFrame || b.fuse > 2.0)) {
        this.bombSpawnTimers.set(b.id, BOMB_SPAWN_DURATION);
        if (b.isBossBomb) {
          this.spawnShockwave(b.x, b.y + 0.25, {
            kind: 'bomb_drop',
            r0: 6,
            r1: 24,
            life: 0.26,
            color: '#c084fc',
            innerColor: '#faf5ff',
            lineWidth: 2.2,
            elliptical: true
          });
        }
      }
    }
    this.knownBombIds = activeBombIds;
    this.hasRenderedFrame = true;

    // Gentle decaying micro screen-shake (disabled under prefers-reduced-motion)
    let sx = 0, sy = 0;
    if (!this.reducedMotion && this.shake > 0.12) {
      sx = (Math.random() - 0.5) * this.shake * 2;
      sy = (Math.random() - 0.5) * this.shake * 2;
      this.shake *= Math.pow(0.012, dt);
    } else {
      this.shake = 0;
    }

    ctx.save();
    ctx.setTransform(this.renderScaleX, 0, 0, this.renderScaleY, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.fillStyle = map.palette.bg;
    ctx.fillRect(0, 0, viewW, viewH);

    // World camera sub-stack (so screen-space overlays like 'vivid' vignette stay locked to viewport!)
    ctx.save();
    ctx.translate(sx, sy);

    // 1. Pre-baked Floor Cache slice (exact 600x544 on desktop 15x13; safe clamped camera slice on 31x25 & Mobile Zoom!)
    const floorCanvas = this.getFloorCanvas(map, gridW, gridH);
    if (hasFollowCam) {
      const srcX = Math.max(0, Math.min(floorCanvas.width - 1, camX * SPRITE_SCALE));
      const srcY = Math.max(0, Math.min(floorCanvas.height - 1, camY * SPRITE_SCALE));
      const srcW = Math.max(1, Math.min(floorCanvas.width - srcX, viewW * SPRITE_SCALE));
      const srcH = Math.max(1, Math.min(floorCanvas.height - srcY, viewH * SPRITE_SCALE));
      ctx.drawImage(
        floorCanvas,
        srcX,
        srcY,
        srcW,
        srcH,
        0,
        0,
        srcW / SPRITE_SCALE,
        srcH / SPRITE_SCALE
      );
      ctx.translate(-camX, -camY);
    } else {
      ctx.drawImage(floorCanvas, 0, 0, viewW, viewH);
    }

    // 2. Floor Gimmicks (Brass Conveyors, Slippery Crystal Ice Floor, Floo Portals, Soft Cast Shadows — Viewport Culled!)
    const flooImg = this.atlas.getAsset('tile.dungeon.floo');
    const iceFloorTile = this.atlas.iceFloor;
    for (let y = minTy; y <= maxTy; y++) {
      for (let x = minTx; x <= maxTx; x++) {
        const t = grid[y * gridW + x];
        const px = x * TILE_PX;
        const py = TOP_PAD + y * TILE_PX;

        if (t === TILE.ICE_FLOOR) {
          if (iceFloorTile) {
            ctx.drawImage(iceFloorTile, px, py, TILE_PX, TILE_PX);
          } else {
            ctx.fillStyle = '#99e2ff';
            ctx.fillRect(px, py, TILE_PX, TILE_PX);
          }
          // Subtle glistening crystalline ice glint sliding softly across frozen skating lanes!
          const shimmer = Math.sin(this.clock * 2.8 + x * 0.7 + y * 0.55);
          if (shimmer > 0.55) {
            const sa = (shimmer - 0.55) * 1.1;
            ctx.fillStyle = `rgba(255, 255, 255, ${sa * 0.65})`;
            ctx.beginPath();
            ctx.arc(px + 12 + ((x * 7) % 16), py + 11 + ((y * 9) % 16), 2.1, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (t === TILE.CONV_R) ctx.drawImage(this.atlas.conveyors.r[convFrame], px, py, TILE_PX, TILE_PX);
        else if (t === TILE.CONV_L) ctx.drawImage(this.atlas.conveyors.l[convFrame], px, py, TILE_PX, TILE_PX);
        else if (t === TILE.CONV_U) ctx.drawImage(this.atlas.conveyors.u[convFrame], px, py, TILE_PX, TILE_PX);
        else if (t === TILE.CONV_D) ctx.drawImage(this.atlas.conveyors.d[convFrame], px, py, TILE_PX, TILE_PX);
        else if (t === TILE.FLOO_A || t === TILE.FLOO_B) {
          const isA = t === TILE.FLOO_A;
          const cx = px + TILE_PX * 0.5;
          const cy = py + TILE_PX * 0.5;
          const pulse = 0.72 + Math.sin(this.clock * 6 + x + y) * 0.25;

          this.drawGlowStamp(
            ctx,
            isA ? 'floo_a' : 'floo_b',
            cx,
            cy + 4,
            23,
            23,
            isA ? 'rgba(52, 211, 153, 0.55)' : 'rgba(192, 132, 252, 0.58)',
            null,
            pulse
          );

          if (flooImg) {
            const violetImg = !isA ? this.getVioletFlooCanvas(flooImg) : null;
            ctx.drawImage(violetImg || flooImg, px - 1, py - 4, 42, 44);

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(cx - 7.5, cy + 14.5);
            ctx.lineTo(cx - 7.5, cy + 5.5);
            ctx.quadraticCurveTo(cx - 7.0, cy - 0.5, cx, cy - 3.2);
            ctx.quadraticCurveTo(cx + 7.0, cy - 0.5, cx + 7.5, cy + 5.5);
            ctx.lineTo(cx + 7.5, cy + 14.5);
            ctx.closePath();
            ctx.clip();

            const sway = Math.sin(this.clock * 11 + x * 1.7 + y) * 1.6;
            const flick = 0.85 + Math.sin(this.clock * 16 + x) * 0.15;

            if (!isA) {
              if (!violetImg) {
                const bg = ctx.createRadialGradient(cx, cy + 9, 1, cx, cy + 8, 12);
                bg.addColorStop(0, '#581c87');
                bg.addColorStop(0.65, '#2e1065');
                bg.addColorStop(1, '#140826');
                ctx.fillStyle = bg;
                ctx.fillRect(cx - 9, cy - 4, 18, 20);
              }
              const fg = ctx.createRadialGradient(cx + sway * 0.4, cy + 10, 1, cx, cy + 7, 10);
              fg.addColorStop(0, `rgba(250, 245, 255, ${0.88 * flick})`);
              fg.addColorStop(0.45, `rgba(216, 180, 254, ${0.72 * flick})`);
              fg.addColorStop(0.85, `rgba(147, 51, 234, ${0.42 * flick})`);
              fg.addColorStop(1, 'rgba(147, 51, 234, 0)');
              ctx.fillStyle = fg;
              ctx.beginPath();
              ctx.moveTo(cx - 5.2, cy + 14.5);
              ctx.quadraticCurveTo(cx - 6.2, cy + 6, cx + sway, cy + 0.5);
              ctx.quadraticCurveTo(cx + 6.2, cy + 6, cx + 5.2, cy + 14.5);
              ctx.closePath();
              ctx.fill();

              ctx.strokeStyle = 'rgba(243, 232, 255, 0.86)';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(cx - 2.5, cy + 12);
              ctx.quadraticCurveTo(cx + 3.2, cy + 8, cx - 1.2 + sway, cy + 2.8);
              ctx.stroke();

              for (let sp = 0; sp < 2; sp++) {
                const pSpark = (this.clock * 1.4 + sp * 0.5 + x * 0.2) % 1;
                const sxSp = cx + Math.sin(pSpark * 7 + sp * 3) * 3.5;
                const sySp = cy + 12 - pSpark * 12;
                ctx.fillStyle = `rgba(245, 208, 254, ${(1 - pSpark) * 0.92})`;
                ctx.beginPath();
                ctx.arc(sxSp, sySp, 1.3 * (1 - pSpark * 0.4), 0, Math.PI * 2);
                ctx.fill();
              }
            } else {
              ctx.strokeStyle = 'rgba(209, 250, 229, 0.78)';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(cx - 2.2, cy + 12);
              ctx.quadraticCurveTo(cx + 2.8, cy + 8, cx + sway, cy + 3);
              ctx.stroke();

              for (let sp = 0; sp < 2; sp++) {
                const pSpark = (this.clock * 1.3 + sp * 0.5 + y * 0.3) % 1;
                const sxSp = cx + Math.sin(pSpark * 6.5 + sp * 3) * 3.4;
                const sySp = cy + 12 - pSpark * 12;
                ctx.fillStyle = `rgba(167, 243, 208, ${(1 - pSpark) * 0.88})`;
                ctx.beginPath();
                ctx.arc(sxSp, sySp, 1.3 * (1 - pSpark * 0.4), 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();
          } else {
            ctx.drawImage(isA ? this.atlas.flooA[flooFrame] : this.atlas.flooB[flooFrame], px, py, TILE_PX, TILE_PX);
          }
        }

        // Subtle soft ground cast shadow below ALL vertical blocks/walls onto open floor (zero gradient allocs!)
        if (y > 0) {
          const above = grid[(y - 1) * gridW + x];
          if (isVerticalObstacleTile(above)) {
            if (t === TILE.EMPTY || t === TILE.ICE_FLOOR || (t >= TILE.CONV_R && t <= TILE.FLOO_B)) {
              if (this.castShadowStrip) {
                ctx.drawImage(this.castShadowStrip, px, py, TILE_PX, 7);
              } else {
                ctx.fillStyle = 'rgba(15, 28, 56, 0.14)';
                ctx.fillRect(px, py, TILE_PX, 6);
              }
            }
          }
        }
      }
    }

    // 2a. Floor-plane living atmosphere (Diagon warm shop windows + Diagon/Stadium conveyor corner gears)
    this.renderMapAtmosphereFloor(ctx, map);

    // 2b. Record active splashes into wet floor sheen map & render fading wet reflections (culled!)
    const visibleSplashes = [];
    for (const sp of snap.splashes || []) {
      const key = `${sp.x},${sp.y}`;
      this.wetTiles.set(key, {
        x: sp.x,
        y: sp.y,
        life: WET_FLOOR_DURATION,
        maxLife: WET_FLOOR_DURATION,
        isBoss: Boolean(sp.isBoss)
      });
      if (sp.x >= minTx && sp.x <= maxTx && sp.y >= minTy && sp.y <= maxTy) {
        visibleSplashes.push(sp);
      }
    }
    this.renderWetFloor(ctx, dt, minTx, maxTx, minTy, maxTy);

    // 2c. Boss Special Attack Telegraphs on arena floor (Dementor blink, Horntail flame lanes, Voldemort Avada cross)
    this.renderBossTelegraph(ctx, snap.boss, grid, gridW, gridH);

    // 2d. Direct-Touch Destination Waypoint Ring & Path Breadcrumbs (Mobile Touch Navigation)
    this.renderTouchNavIndicator(ctx);

    // 3. Sudden Death Falling Block Warning Shadows (culled!)
    for (const fb of snap.fallingBlocks || []) {
      if (fb.x < minTx || fb.x > maxTx || fb.y < minTy || fb.y > maxTy) continue;
      const px = (fb.x + 0.5) * TILE_PX;
      const py = TOP_PAD + (fb.y + 0.5) * TILE_PX;
      const prog = Math.max(0, Math.min(1, 1 - fb.timer / 0.85));
      drawSoftShadow(ctx, px, py + 4, 8 + prog * 11, 5 + prog * 6, 0.45);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 16 - prog * 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Determine viewer's team & precompute O(1) stealth-bush occupancy map (eliminates O(bushes * 20) nested loop!)
    const me = (snap.players || []).find((p) => p.id === myId);
    const myTeam = me ? me.team : -1;
    const bushOccupants = new Map();
    for (const p of snap.players || []) {
      if (p.status === 'dead') continue;
      const ptx = Math.floor(p.x);
      const pty = Math.floor(p.y);
      if (ptx < 0 || ptx >= gridW || pty < 0 || pty >= gridH) continue;
      const idx = pty * gridW + ptx;
      if (grid[idx] !== TILE.BUSH) continue;
      let occ = bushOccupants.get(idx);
      if (!occ) {
        occ = { moving: false, visible: false };
        bushOccupants.set(idx, occ);
      }
      if (p.moving) occ.moving = true;
      if (spectating || p.id === myId || p.team === myTeam || p.status === 'trapped') {
        occ.visible = true;
      }
    }

    const splashTileSet = new Set();
    for (const sp of visibleSplashes) {
      splashTileSet.add(`${sp.x},${sp.y}`);
    }

    // 4. Pre-Splash Ground Layer (Bushes/Hedges + Power-Up Items) so Water Crosses (+) ALWAYS shine ABOVE them!
    const groundList = [];
    const drawList = [];
    const nameplateList = [];
    const emoteList = [];

    const drawBushSprite = (cx, py, resolved, rustleX, rustleScale, alpha) => {
      ctx.save();
      if (alpha < 1) ctx.globalAlpha = alpha;
      drawSoftShadow(ctx, cx + rustleX * 0.5, py + 38.5, 18, 6, 0.24);
      ctx.translate(cx + rustleX, py + TILE_PX);
      ctx.scale(rustleScale, 2 - rustleScale);
      if (resolved && resolved.img) {
        if (resolved.crop) {
          const c = resolved.crop;
          ctx.drawImage(
            resolved.img,
            c.sx, c.sy, c.sw, c.sh,
            -resolved.dw * 0.5,
            -resolved.dh + resolved.footOffset,
            resolved.dw,
            resolved.dh
          );
        } else {
          ctx.drawImage(
            resolved.img,
            -resolved.dw * 0.5,
            -resolved.dh + resolved.footOffset,
            resolved.dw,
            resolved.dh
          );
        }
      } else {
        ctx.drawImage(tiles.bush, -20, -54, 40, 54);
      }
      ctx.restore();
    };

    // 5a. Map Blocks, Stealth Bushes & ALL 5 New Tactical Walls (Strictly Viewport Culled!)
    for (let y = minTy; y <= maxTy; y++) {
      for (let x = minTx; x <= maxTx; x++) {
        const idx = y * gridW + x;
        const t = grid[idx];
        if (!isVerticalObstacleTile(t)) continue;
        const px = x * TILE_PX;
        const py = TOP_PAD + y * TILE_PX;
        const cx = px + TILE_PX * 0.5;

        if (t === TILE.BUSH) {
          const resolved = this.resolveTileSprite(map, grid, x, y, t, gridW, gridH);
          const occ = bushOccupants.get(idx);
          const anyInside = Boolean(occ);
          const visibleInside = Boolean(occ && occ.visible);
          const movingInside = Boolean(occ && occ.moving);
          const rustleX = anyInside
            ? Math.sin(this.clock * (movingInside ? 34 : 14) + x * 2.3 + y) * (movingInside ? 2.2 : 0.85)
            : 0;
          const rustleScale = movingInside ? 1 + Math.sin(this.clock * 28 + x) * 0.035 : 1;
          const underSplash = splashTileSet.has(`${x},${y}`);

          if (underSplash) {
            // Keep active water-cross explosions (+) shining cleanly ABOVE bushes being blasted!
            groundList.push({
              sortY: py + TILE_PX,
              draw: () => drawBushSprite(cx, py, resolved, rustleX, rustleScale, visibleInside ? 0.82 : 1)
            });
          } else if (visibleInside) {
            // Depth-sorted dual-layer stealth bush:
            // - Backing layer at py + 12.5 sits IN FRONT OF wizards above the bush (sortY <= py + 12.9)
            //   and BEHIND the visible wizard inside the bush (sortY in [py + 13, py + 52.9])!
            // - Translucent foliage overlay at py + TILE_PX + 12.95 covers the wizard inside
            //   all the way to the very bottom pixel (99.9%) of the bush tile, while wizards below (sortY >= py + 53) draw in front!
            drawList.push({
              sortY: py + 12.5,
              draw: () => drawBushSprite(cx, py, resolved, rustleX, rustleScale, 0.72)
            });
            drawList.push({
              sortY: py + TILE_PX + 12.95,
              draw: () => drawBushSprite(cx, py, resolved, rustleX, rustleScale, 0.50)
            });
          } else {
            // Solid depth-sorted bush: wizards above (sortY <= py + 12.9) tuck feet behind canopy;
            // wizards below (sortY >= py + 53.0) stand cleanly in front of the bush!
            drawList.push({
              sortY: py + TILE_PX + 12.5,
              draw: () => drawBushSprite(cx, py, resolved, rustleX, rustleScale, 1)
            });
          }
          continue;
        }

        const tileKey = `${x},${y}`;
        const sortY = py + TILE_PX;
        drawList.push({
          sortY,
          draw: () => {
            if (t === TILE.SUDDEN) {
              drawSoftShadow(ctx, cx, py + 39, 17, 5.5, 0.28);
              ctx.drawImage(this.atlas.sudden, px, py - 8, 40, 48);
              return;
            }

            const resolved = this.resolveTileSprite(map, grid, x, y, t, gridW, gridH);
            const shadowRx = t === TILE.SOLID ? 19 : (t === TILE.EXPLOSIVE ? 15 : 17.5);
            const shadowRy = t === TILE.SOLID ? 6.5 : 5.5;
            drawSoftShadow(ctx, cx, py + 39, shadowRx, shadowRy, 0.26);

            // Ambient under-glows (Pumpkin, Forest Willow, Forest Mushroom, Magic Wall)
            if (resolved?.glow === 'pumpkin') {
              const pulse = 0.82 + Math.sin(this.clock * 4.5 + x * 1.7 + y) * 0.18;
              const pg = ctx.createRadialGradient(cx, py + 24, 3, cx, py + 24, 24);
              pg.addColorStop(0, `rgba(251, 146, 60, ${0.34 * pulse})`);
              pg.addColorStop(1, 'rgba(251, 146, 60, 0)');
              ctx.fillStyle = pg;
              ctx.beginPath();
              ctx.arc(cx, py + 24, 24, 0, Math.PI * 2);
              ctx.fill();
            } else if (resolved?.glow === 'forestMushroom') {
              const pulse = 0.72 + Math.sin(this.clock * 3.8 + x * 2 + y) * 0.28;
              const mg = ctx.createRadialGradient(cx, py + 22, 2, cx, py + 22, 23);
              mg.addColorStop(0, `rgba(192, 132, 252, ${0.34 * pulse})`);
              mg.addColorStop(0.55, `rgba(56, 242, 255, ${0.14 * pulse})`);
              mg.addColorStop(1, 'rgba(56, 242, 255, 0)');
              ctx.fillStyle = mg;
              ctx.beginPath();
              ctx.arc(cx, py + 22, 23, 0, Math.PI * 2);
              ctx.fill();
            } else if (resolved?.glow === 'forestWillow') {
              const pulse = 0.74 + Math.sin(this.clock * 3.0 + x + y * 2) * 0.26;
              const wg = ctx.createRadialGradient(cx, py + 26, 3, cx, py + 26, 24);
              wg.addColorStop(0, `rgba(52, 211, 153, ${0.26 * pulse})`);
              wg.addColorStop(1, 'rgba(52, 211, 153, 0)');
              ctx.fillStyle = wg;
              ctx.beginPath();
              ctx.arc(cx, py + 26, 24, 0, Math.PI * 2);
              ctx.fill();
            }

            // Compute live transform for Reinforced crack vibration & Bludger Bumper spring recoil!
            let shakeX = 0;
            let scaleX = 1;
            let scaleY = 1;
            let blockAlpha = 1;

            const crackRem = t === TILE.REINFORCED_CRACKED ? (this.wallCrackTimers.get(tileKey) || 0) : 0;
            if (crackRem > 0) {
              const cp = crackRem / WALL_CRACK_DURATION;
              shakeX = Math.sin(this.clock * 72 + x) * 2.8 * cp;
            }

            const bumperRem = t === TILE.BUMPER ? (this.bumperTimers.get(tileKey) || 0) : 0;
            if (bumperRem > 0) {
              const bp = 1 - bumperRem / BUMPER_BOUNCE_DURATION;
              const spring = Math.sin(bp * Math.PI * 3.5) * Math.exp(-bp * 3.0);
              scaleX = 1 + spring * 0.28;
              scaleY = 1 - spring * 0.24;
            }

            const magicRem = t === TILE.MAGIC_WALL ? (this.magicPassTimers.get(tileKey) || 0) : 0;
            const magicPierced = t === TILE.MAGIC_WALL && (magicRem > 0 || splashTileSet.has(tileKey));
            if (magicPierced) {
              blockAlpha = 0.84;
            }

            ctx.save();
            if (blockAlpha < 1) ctx.globalAlpha = blockAlpha;
            ctx.translate(cx + shakeX, py + TILE_PX);
            if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);

            let localTopY = -44;
            if (resolved && resolved.img) {
              const drawX = -resolved.dw * 0.5;
              const drawY = -resolved.dh + resolved.footOffset;
              localTopY = drawY;
              if (resolved.crop) {
                const c = resolved.crop;
                ctx.drawImage(resolved.img, c.sx, c.sy, c.sw, c.sh, drawX, drawY, resolved.dw, resolved.dh);
              } else {
                ctx.drawImage(resolved.img, drawX, drawY, resolved.dw, resolved.dh);
              }
            } else {
              // Procedural fallback for classic & 5 new tactical walls
              if (t === TILE.SOLID) { ctx.drawImage(tiles.solid, -20, -58, 40, 58); localTopY = -58; }
              else if (t === TILE.SOFT) { ctx.drawImage(tiles.soft, -20, -48, 40, 48); localTopY = -48; }
              else if (t === TILE.SOFT_ALT) { ctx.drawImage(tiles.softAlt, -20, -48, 40, 48); localTopY = -48; }
              else if (t === TILE.REINFORCED) { ctx.drawImage(this.atlas.walls.reinforced, -20, -48, 40, 48); localTopY = -48; }
              else if (t === TILE.REINFORCED_CRACKED) { ctx.drawImage(this.atlas.walls.reinforcedCracked, -20, -48, 40, 48); localTopY = -48; }
              else if (t === TILE.EXPLOSIVE) { ctx.drawImage(this.atlas.walls.explosive, -20, -48, 40, 48); localTopY = -48; }
              else if (t === TILE.ICE_WALL) { ctx.drawImage(this.atlas.walls.ice, -20, -48, 40, 48); localTopY = -48; }
              else if (t === TILE.MAGIC_WALL) { ctx.drawImage(this.atlas.walls.magic, -20, -48, 40, 48); localTopY = -48; }
              else if (t === TILE.BUMPER) { ctx.drawImage(this.atlas.walls.bumper, -20, -48, 40, 48); localTopY = -48; }
            }

            // Live Wall-Specific Overlays (ZERO ctx.filter!)
            if (t === TILE.REINFORCED_CRACKED) {
              // Flickering warm orange-amber crack glow signaling 1 HP remaining!
              const flick = 0.55 + Math.sin(this.clock * 11 + x * 2.1 + y) * 0.45;
              const cg = ctx.createRadialGradient(0, -22, 2, 0, -22, 18);
              cg.addColorStop(0, `rgba(254, 240, 138, ${0.38 * flick})`);
              cg.addColorStop(0.55, `rgba(249, 115, 22, ${0.26 * flick})`);
              cg.addColorStop(1, 'rgba(249, 115, 22, 0)');
              ctx.fillStyle = cg;
              ctx.beginPath();
              ctx.arc(0, -22, 18, 0, Math.PI * 2);
              ctx.fill();
            } else if (t === TILE.EXPLOSIVE) {
              // Sizzling live Weasley Explosive Barrel fuse spark right on top!
              const sparkX = 8.2;
              const sparkY = localTopY + 5.0;
              const sPulse = 0.72 + Math.sin(this.clock * 28 + x * 3 + y * 5) * 0.28;
              const fg = ctx.createRadialGradient(sparkX, sparkY, 1, sparkX, sparkY, 11.5);
              fg.addColorStop(0, `rgba(255, 255, 255, ${0.95 * sPulse})`);
              fg.addColorStop(0.45, `rgba(253, 224, 71, ${0.72 * sPulse})`);
              fg.addColorStop(0.8, `rgba(249, 115, 22, ${0.36 * sPulse})`);
              fg.addColorStop(1, 'rgba(239, 68, 68, 0)');
              ctx.fillStyle = fg;
              ctx.beginPath();
              ctx.arc(sparkX, sparkY, 11.5, 0, Math.PI * 2);
              ctx.fill();

              drawSparkleStar(ctx, sparkX, sparkY, 5.2 * sPulse, '#fef08a', 0.96);
              drawSparkleStar(ctx, sparkX, sparkY, 2.6 * sPulse, '#ffffff', 1);

              // Two tiny sizzling wick sparks hopping off the burning fuse!
              for (let k = 0; k < 2; k++) {
                const sp = (this.clock * 3.4 + k * 0.5 + x * 0.37 + y * 0.19) % 1;
                const ang = -Math.PI * 0.85 + k * 1.15 + Math.sin(x + y) * 0.4;
                const ex = sparkX + Math.cos(ang) * sp * 9.5;
                const ey = sparkY + Math.sin(ang) * sp * 8.5 + sp * sp * 5;
                ctx.fillStyle = k === 0 ? '#fde047' : '#fb923c';
                ctx.globalAlpha = (1 - sp) * 0.95;
                ctx.beginPath();
                ctx.arc(ex, ey, 1.5 * (1 - sp * 0.4), 0, Math.PI * 2);
                ctx.fill();
              }
            } else if (t === TILE.ICE_WALL) {
              // Twinkling glacier crystal specular glint!
              const tw = Math.sin(this.clock * 3.6 + x * 1.7 + y * 2.3);
              if (tw > 0.45) {
                const a = (tw - 0.45) * 1.65;
                drawSparkleStar(ctx, -7, localTopY + 11, 4.2 * a, '#ffffff', a);
              }
            } else if (t === TILE.MAGIC_WALL) {
              // Soft cyan-gold arcane crystal radiance + bright turquoise frame halo when water beam pierces through!
              const ambPulse = 0.55 + Math.sin(this.clock * 4.0 + x + y) * 0.45;
              ctx.strokeStyle = `rgba(103, 232, 249, ${0.26 + 0.16 * ambPulse})`;
              ctx.lineWidth = 1.6;
              roundRectPath(ctx, -18, localTopY + 2, 36, 36, 5);
              ctx.stroke();

              if (magicPierced) {
                const mp = magicRem > 0 ? (magicRem / MAGIC_PASS_DURATION) : 0.72;
                const mg = ctx.createRadialGradient(0, -20, 4, 0, -20, 26);
                mg.addColorStop(0, `rgba(224, 242, 254, ${0.58 * mp})`);
                mg.addColorStop(0.55, `rgba(56, 242, 255, ${0.42 * mp})`);
                mg.addColorStop(1, 'rgba(56, 242, 255, 0)');
                ctx.fillStyle = mg;
                ctx.beginPath();
                ctx.arc(0, -20, 26, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = `rgba(56, 242, 255, ${0.95 * mp})`;
                ctx.lineWidth = 2.6;
                roundRectPath(ctx, -19.5, localTopY + 1, 39, 38, 6);
                ctx.stroke();
                drawSparkleStar(ctx, -16, localTopY + 5, 4.5 * mp, '#fef08a', mp);
                drawSparkleStar(ctx, 16, localTopY + 5, 4.5 * mp, '#38f2ff', mp);
              }
            } else if (t === TILE.BUMPER && bumperRem > 0) {
              const bp = bumperRem / BUMPER_BOUNCE_DURATION;
              ctx.strokeStyle = `rgba(254, 240, 138, ${0.9 * bp})`;
              ctx.lineWidth = 2.6;
              ctx.beginPath();
              ctx.ellipse(0, -26, 17 + (1 - bp) * 9, 9 + (1 - bp) * 4, 0, 0, Math.PI * 2);
              ctx.stroke();
            }

            ctx.restore();

            // Extra living magical glows on Dungeon torches, Cauldrons, Great Hall candles, Quidditch Hoops & Maze Braziers!
            if (resolved) {
              const drawY = py + TILE_PX - resolved.dh + resolved.footOffset;
              if (resolved.glow === 'emeraldTorch') {
                const flick = 0.72 + Math.sin(this.clock * 11 + x * 3 + y * 5) * 0.28;
                const tg = ctx.createRadialGradient(cx, drawY + 18, 2, cx, drawY + 18, 18);
                tg.addColorStop(0, `rgba(110, 231, 183, ${0.50 * flick})`);
                tg.addColorStop(0.55, `rgba(16, 185, 129, ${0.22 * flick})`);
                tg.addColorStop(1, 'rgba(16, 185, 129, 0)');
                ctx.fillStyle = tg;
                ctx.beginPath();
                ctx.arc(cx, drawY + 18, 18, 0, Math.PI * 2);
                ctx.fill();
              } else if (resolved.glow === 'candles') {
                const flick = 0.78 + Math.sin(this.clock * 9 + x * 4 + y) * 0.22;
                for (const ox of [-8.5, 8.5]) {
                  const cg = ctx.createRadialGradient(cx + ox, drawY + 7, 1, cx + ox, drawY + 7, 11);
                  cg.addColorStop(0, `rgba(254, 249, 195, ${0.58 * flick})`);
                  cg.addColorStop(0.5, `rgba(251, 191, 36, ${0.24 * flick})`);
                  cg.addColorStop(1, 'rgba(251, 191, 36, 0)');
                  ctx.fillStyle = cg;
                  ctx.beginPath();
                  ctx.arc(cx + ox, drawY + 7, 11, 0, Math.PI * 2);
                  ctx.fill();
                }
              } else if (resolved.glow === 'goldHoop') {
                const glint = Math.sin(this.clock * 3.4 + x * 1.3 + y);
                if (glint > 0.5) {
                  drawSparkleStar(ctx, cx + 6, drawY + 8, 4.4 * (glint - 0.5) * 2, '#fef08a', (glint - 0.5) * 1.9);
                }
              } else if (resolved.fx === 'mazeBrazier') {
                // Flickering silver-cyan Triwizard flame inside Maze urn braziers!
                const flick = 0.75 + Math.sin(this.clock * 12 + x * 2 + y * 3) * 0.25;
                const fy = drawY + 5;
                const bg = ctx.createRadialGradient(cx, fy, 1, cx, fy, 12);
                bg.addColorStop(0, `rgba(224, 242, 254, ${0.72 * flick})`);
                bg.addColorStop(0.5, `rgba(56, 242, 255, ${0.36 * flick})`);
                bg.addColorStop(1, 'rgba(56, 242, 255, 0)');
                ctx.fillStyle = bg;
                ctx.beginPath();
                ctx.arc(cx, fy, 12, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#67e8f9';
                ctx.beginPath();
                ctx.moveTo(cx, fy - 5 * flick);
                ctx.quadraticCurveTo(cx + 3.5, fy, cx, fy + 3);
                ctx.quadraticCurveTo(cx - 3.5, fy, cx, fy - 5 * flick);
                ctx.closePath();
                ctx.fill();
              } else if (resolved.fx === 'cauldronBubbles') {
                ctx.save();
                for (let v = 0; v < 2; v++) {
                  const vp = (this.clock * 0.52 + (x * 0.29 + y * 0.43) + v * 0.5) % 1;
                  const vx0 = cx + (v === 0 ? -4 : 4);
                  const vy0 = drawY + 12 - vp * 18;
                  ctx.globalAlpha = Math.sin(vp * Math.PI) * 0.42;
                  ctx.strokeStyle = '#6ee7b7';
                  ctx.lineWidth = 2.6 * (1 - vp * 0.45);
                  ctx.lineCap = 'round';
                  ctx.beginPath();
                  ctx.moveTo(vx0, vy0 + 6);
                  ctx.quadraticCurveTo(
                    vx0 + Math.sin(vp * 8 + v * 3) * 4.5,
                    vy0,
                    vx0 - Math.sin(vp * 7 + v * 2) * 3.5,
                    vy0 - 7
                  );
                  ctx.stroke();
                }
                for (let b = 0; b < 2; b++) {
                  const prog = ((this.clock * 0.85 + (x * 0.37 + y * 0.61) + b * 0.5) % 1);
                  const bx = cx + Math.sin(prog * 6 + b * 3) * 5.5 + (b === 0 ? -3 : 3);
                  const by = drawY + 12 - prog * 14;
                  ctx.globalAlpha = (1 - prog) * 0.85;
                  ctx.fillStyle = '#86efac';
                  ctx.beginPath();
                  ctx.arc(bx, by, 1.8 + (1 - prog) * 1.1, 0, Math.PI * 2);
                  ctx.fill();
                }
                ctx.restore();
              }
            }
          }
        });
      }
    }

    // 5a-cup. Radiant Triwizard Cup Trophy (`tile.maze.trophy`) at heart of Map 8 (`map.cupPos`)!
    if (map.theme === 'maze' && map.cupPos) {
      const cupX = map.cupPos.x;
      const cupY = map.cupPos.y;
      if (cupX >= minTx && cupX <= maxTx && cupY >= minTy && cupY <= maxTy) {
        const cupPx = (cupX + 0.5) * TILE_PX;
        const cupPy = TOP_PAD + cupY * TILE_PX;
        const overlapPlayer = (snap.players || []).some(
          (p) => p.status !== 'dead' && Math.hypot(p.x - (cupX + 0.5), p.y - (cupY + 0.5)) < 0.75
        );
        drawList.push({
          sortY: cupPy + TILE_PX - 4,
          draw: () => this.drawTriwizardCup(ctx, cupPx, cupPy, overlapPlayer)
        });
      }
    }

    // 5b-adv. Adventure Portkey Exit Portal + Hidden Relic Shimmer & Revealed Golden Relics!
    if (snap.adventure) {
      const adv = snap.adventure;
      if (adv.portal && !adv.isBossStage) {
        const ppx = (adv.portal.x + 0.5) * TILE_PX;
        const ppy = TOP_PAD + (adv.portal.y + 0.5) * TILE_PX;
        if (this.isInView(ppx, ppy, 64)) {
          groundList.push({
            sortY: ppy - 12,
            draw: () => {
              const open = Boolean(adv.portal.open);
              const pulse = 0.65 + Math.sin(this.clock * (open ? 8 : 3)) * 0.35;
              ctx.save();
              ctx.translate(ppx, ppy);
              if (open) {
                const pg = ctx.createRadialGradient(0, 0, 2, 0, 0, 22 + pulse * 4);
                pg.addColorStop(0, '#ffffff');
                pg.addColorStop(0.35, '#fef08a');
                pg.addColorStop(0.7, 'rgba(56, 242, 255, 0.85)');
                pg.addColorStop(1, 'rgba(56, 189, 248, 0)');
                ctx.fillStyle = pg;
                ctx.beginPath();
                ctx.arc(0, 0, 22 + pulse * 4, 0, Math.PI * 2);
                ctx.fill();

                ctx.save();
                ctx.rotate(this.clock * 2.8);
                ctx.strokeStyle = '#fde047';
                ctx.lineWidth = 2.6;
                ctx.setLineDash([7, 5]);
                ctx.beginPath();
                ctx.arc(0, 0, 15, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.restore();

                const bounceY = -22 + Math.sin(this.clock * 9) * 4;
                ctx.fillStyle = '#fde047';
                ctx.strokeStyle = '#78350f';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(0, bounceY + 10);
                ctx.lineTo(-7, bounceY);
                ctx.lineTo(7, bounceY);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
              } else {
                ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
                ctx.strokeStyle = 'rgba(148, 163, 184, 0.62)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, 14, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.arc(0, 0, 8, 0, Math.PI * 2);
                ctx.stroke();
              }
              ctx.restore();
            }
          });
        }
      }

      const snitchImg = this.atlas.getAsset(Math.floor(this.clock * 12) % 2 === 0 ? 'fx.snitch.up' : 'fx.snitch.down');
      for (const rel of adv.relics || []) {
        const rpx = (rel.x + 0.5) * TILE_PX;
        const rpy = TOP_PAD + (rel.y + 0.5) * TILE_PX;
        if (!this.isInView(rpx, rpy, 48)) continue;
        if (rel.revealed) {
          groundList.push({
            sortY: rpy + 6,
            draw: () => {
              const bob = Math.sin(this.clock * 6 + rel.id) * 4;
              drawSoftShadow(ctx, rpx, rpy + 13, 11, 4.5, 0.30);
              const rg = ctx.createRadialGradient(rpx, rpy - 2 + bob, 2, rpx, rpy - 2 + bob, 20);
              rg.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
              rg.addColorStop(0.45, 'rgba(250, 204, 21, 0.65)');
              rg.addColorStop(1, 'rgba(250, 204, 21, 0)');
              ctx.fillStyle = rg;
              ctx.beginPath();
              ctx.arc(rpx, rpy - 2 + bob, 20, 0, Math.PI * 2);
              ctx.fill();
              if (snitchImg) {
                ctx.drawImage(snitchImg, rpx - 18, rpy - 17 + bob, 36, 31);
              } else {
                drawSparkleStar(ctx, rpx, rpy - 2 + bob, 11, '#fde047', 1);
                drawSparkleStar(ctx, rpx, rpy - 2 + bob, 5, '#ffffff', 1);
              }
            }
          });
        } else {
          drawList.push({
            sortY: rpy + TILE_PX + 2,
            draw: () => {
              const tw = 0.45 + Math.sin(this.clock * 5.2 + rel.id) * 0.45;
              drawSparkleStar(ctx, rpx + Math.cos(this.clock * 2.5 + rel.id) * 10, rpy - 14, 6.2 * tw, '#fde047', tw);
            }
          });
        }
      }
    }

    // 5b. 8 Free-Floating AI Artist Power-Up Items (culled & rendered BEFORE splashes!)
    for (const it of snap.items || []) {
      const px = it.x * TILE_PX;
      const py = TOP_PAD + it.y * TILE_PX;
      if (!this.isInView(px, py, 48)) continue;
      const bob = Math.sin(this.clock * 5.4 + it.id * 1.3) * 3.2;
      const aiItem = this.atlas.getAsset(`item.${it.kind}`);
      const fallbackItem = this.atlas.items.get(it.kind);
      if (!aiItem && !fallbackItem) continue;

      groundList.push({
        sortY: py + 4,
        draw: () => {
          drawSoftShadow(ctx, px, py + 14.5, 11.5 - bob * 0.45, 4.6 - bob * 0.16, 0.28);

          const glowPulse = 0.65 + Math.sin(this.clock * 6 + it.id) * 0.25;
          this.drawGlowStamp(ctx, 'item_white', px, py - 1 + bob, 19, 19, 'rgba(255, 255, 255, 0.36)', null, glowPulse);

          if (aiItem) {
            ctx.drawImage(aiItem, px - 17, py - 18 + bob, 34, 34);
          } else {
            ctx.drawImage(fallbackItem, px - 17, py - 19 + bob, 34, 34);
          }

          const sparkPhase = (this.clock * 3.2 + it.id * 1.9) % (Math.PI * 2);
          const sparkAlpha = Math.max(0, Math.sin(sparkPhase));
          if (sparkAlpha > 0.15) {
            drawSparkleStar(
              ctx,
              px + Math.cos(it.id + this.clock * 1.2) * 12,
              py - 8 + bob + Math.sin(it.id + this.clock * 1.2) * 5,
              4.2 * sparkAlpha,
              '#fef9c3',
              sparkAlpha * 0.92
            );
          }
        }
      });
    }

    // Flush Pre-Splash Ground Layer (Bushes + Items), then draw Unified Water Cross Splashes (+) RIGHT ON TOP!
    groundList.sort((a, b) => a.sortY - b.sortY);
    for (const gItem of groundList) gItem.draw();

    this.drawAllWaterSplashes(ctx, visibleSplashes, myId);

    // 5c. Pulsing Glossy Water Balloons (Viewport Culled!)
    for (const b of snap.bombs || []) {
      const px = b.x * TILE_PX;
      const py = TOP_PAD + b.y * TILE_PX;
      if (!this.isInView(px, py, 56)) continue;
      const urgent = b.fuse < 0.72;
      const pulseSpeed = urgent ? 20 : 8.5;
      const pulseWave = Math.sin(this.clock * pulseSpeed + b.id);
      let scaleX = 1 + pulseWave * (urgent ? 0.11 : 0.06);
      let scaleY = 1 - pulseWave * (urgent ? 0.10 : 0.055);

      const spawnRem = this.bombSpawnTimers.get(b.id) || 0;
      if (spawnRem > 0) {
        const sp = 1 - spawnRem / BOMB_SPAWN_DURATION;
        if (sp < 0.55) {
          const t = sp / 0.55;
          const ease = 1 - Math.pow(1 - t, 2);
          const pop = 0.45 + (1.18 - 0.45) * ease;
          scaleX *= pop * (1 + 0.07 * t);
          scaleY *= pop * (1 - 0.05 * t);
        } else {
          const t = (sp - 0.55) / 0.45;
          const ease = 1 - Math.pow(1 - t, 2);
          const pop = 1.18 - 0.18 * ease;
          scaleX *= pop * (1 - 0.04 * (1 - t));
          scaleY *= pop * (1 + 0.04 * (1 - t));
        }
      }

      const aiBomb = this.atlas.getAsset(b.isBossBomb ? 'bomb.boss' : 'bomb.water');
      const myBalloonSkin = this.resolveBalloonSkin(b, myId);
      const drawBombImg = myBalloonSkin && aiBomb ? this.getSkinnedBombSprite(aiBomb, myBalloonSkin) : aiBomb;
      const frame = Math.floor(this.clock * pulseSpeed + b.id) & 3;
      const fallbackBomb = b.isBossBomb ? this.atlas.bossBombs[frame] : this.atlas.bombs[frame];
      const urgentStep = urgent ? (this.reducedMotion ? 1 : (Math.floor(this.clock * 18) % 3)) : 0;

      if (b.sliding && Math.floor(this.clock * 30 + b.id) % 3 === 0) {
        this.spawnSoftPuff(px, py + 12, 'rgba(186, 230, 253, 0.55)', 3.8, 0, -6, 0.22);
      }

      drawList.push({
        sortY: py + 8,
        draw: () => {
          drawSoftShadow(ctx, px, py + 15.5, 14.5 * scaleX, 5.8, 0.30);

          ctx.save();
          if (urgent) {
            const wp = 0.65 + Math.sin(this.clock * 22 + b.id) * 0.35;
            this.drawGlowStamp(ctx, 'bomb_urgent', px, py + 12, 22, 11.5, 'rgba(255, 115, 36, 0.60)', 'rgba(239, 68, 68, 0.42)', wp);

            ctx.strokeStyle = urgentStep === 2 ? '#fef08a' : '#ff4d2e';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.ellipse(px, py + 12.5, 17.5 + wp * 2.5, 8.8 + wp * 1.4, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else if (b.diagBlast) {
            const fp = 0.68 + Math.sin(this.clock * 14 + b.id) * 0.32;
            this.drawGlowStamp(ctx, 'bomb_diag', px, py + 12, 23, 12, 'rgba(254, 240, 138, 0.62)', 'rgba(249, 115, 22, 0.46)', fp);
            ctx.strokeStyle = `rgba(250, 204, 21, ${0.85 * fp})`;
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.ellipse(px, py + 12, 18.5, 9.2, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else if (b.remote) {
            const rp = 0.62 + Math.sin(this.clock * 16 + b.id) * 0.38;
            this.drawGlowStamp(ctx, 'bomb_remote', px, py + 12, 22, 11, 'rgba(240, 171, 252, 0.56)', 'rgba(217, 70, 239, 0.38)', rp);
            ctx.strokeStyle = `rgba(232, 121, 249, ${0.90 * rp})`;
            ctx.lineWidth = 2.0;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.ellipse(px, py + 12, 18, 9, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            if (b.isBossBomb) {
              this.drawGlowStamp(ctx, 'bomb_boss', px, py + 12, 20, 10, 'rgba(192, 132, 252, 0.38)', null, 1);
            } else if (myBalloonSkin) {
              this.drawGlowStamp(ctx, `bomb_skin_${myBalloonSkin.id}`, px, py + 12, 20, 10, myBalloonSkin.ringGlow, null, 1);
            } else {
              this.drawGlowStamp(ctx, 'bomb_water', px, py + 12, 20, 10, 'rgba(56, 189, 248, 0.36)', null, 1);
            }
            if (myBalloonSkin) {
              ctx.strokeStyle = myBalloonSkin.ringStroke;
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.ellipse(px, py + 12, 16.5, 8.2, 0, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
          ctx.restore();

          // Fiendfyre 8-direction fiery aura behind the balloon
          if (b.diagBlast) {
            const fp = 0.72 + Math.sin(this.clock * 16 + b.id) * 0.28;
            ctx.save();
            const fg = ctx.createRadialGradient(px, py - 3, 4, px, py - 3, 25);
            fg.addColorStop(0, `rgba(254, 240, 138, ${0.65 * fp})`);
            fg.addColorStop(0.52, `rgba(249, 115, 22, ${0.46 * fp})`);
            fg.addColorStop(1, 'rgba(234, 88, 12, 0)');
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.arc(px, py - 3, 25, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          ctx.save();
          ctx.translate(px, py + 15);
          ctx.scale(scaleX, scaleY);
          if (drawBombImg) {
            if (urgentStep > 0) {
              this.drawUrgentBombSprite(ctx, drawBombImg, -19.5, -38.5, 39, 39, urgentStep === 2);
            } else {
              ctx.drawImage(drawBombImg, -19.5, -38.5, 39, 39);
            }
          } else {
            ctx.drawImage(fallbackBomb, -22, -39, 44, 44);
          }
          ctx.restore();

          if (myBalloonSkin && !urgent) {
            this.drawBombSkinEmblem(ctx, px, py, myBalloonSkin, b.id);
          }

          // Remote Detonator [X] electric magenta-violet pulsing ring + mini lightning spark on top of balloon!
          if (b.remote) {
            const rp = 0.55 + Math.sin(this.clock * 18 + b.id) * 0.45;
            ctx.save();
            ctx.strokeStyle = rp > 0.6 ? '#f0abfc' : '#e879f9';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.arc(px, py - 3, 18.5, 0, Math.PI * 2);
            ctx.stroke();

            // Crisp miniature lightning bolt right above the balloon knot
            const lx = px;
            const ly = py - 24;
            ctx.fillStyle = '#fef08a';
            ctx.strokeStyle = '#a21caf';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(lx + 2.5, ly - 6.5);
            ctx.lineTo(lx - 4.0, ly + 0.5);
            ctx.lineTo(lx + 0.4, ly + 0.5);
            ctx.lineTo(lx - 2.2, ly + 7.0);
            ctx.lineTo(lx + 4.4, ly - 0.8);
            ctx.lineTo(lx + 0.1, ly - 0.8);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          // Fiendfyre 8-Way Bomb luminous golden '×' emblem + orbiting flame motes!
          if (b.diagBlast) {
            const fp = 0.72 + Math.sin(this.clock * 18 + b.id) * 0.28;
            ctx.save();
            ctx.translate(px, py - 2);
            ctx.lineCap = 'round';
            const arm = 12.5 + fp * 1.8;
            // Crisp dark-amber outline + fiery orange body + bright yellow-white core '×'
            for (const [col, lw] of [['#7c2d12', 5.2], ['#f97316', 3.4], ['#fef9c3', 1.5]]) {
              ctx.strokeStyle = col;
              ctx.lineWidth = lw;
              ctx.beginPath();
              ctx.moveTo(-arm, -arm); ctx.lineTo(arm, arm);
              ctx.moveTo(arm, -arm); ctx.lineTo(-arm, arm);
              ctx.stroke();
            }
            for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
              drawSparkleStar(ctx, ox * (arm + 2), oy * (arm + 2), 3.4 * fp, '#fef08a', 0.92);
            }
            ctx.restore();
          }
        }
      });
    }

    // 5d. Hogwarts Chibi Wizards (Up to 20 Players, Online Interpolation, Status VFX, Quick Emotes & 20P Nameplates!)
    for (const p of snap.players || []) {
      if (p.status === 'dead') {
        this.prevPlayerTiles.delete(p.id);
        continue;
      }
      const tx = Math.floor(p.x);
      const ty = Math.floor(p.y);
      const curTile = (tx >= 0 && tx < gridW && ty >= 0 && ty < gridH) ? grid[ty * gridW + tx] : TILE.EMPTY;
      const inBush = curTile === TILE.BUSH;
      const dispPos = this.getPlayerDisplayPos(p, isOnline);
      const px = dispPos.x * TILE_PX;
      const py = TOP_PAD + dispPos.y * TILE_PX;

      const prevTile = this.prevPlayerTiles.get(p.id);
      if (inBush && (!prevTile || prevTile.tx !== tx || prevTile.ty !== ty) && this.isInView(px, py, 64)) {
        this.spawnBushLeaves(p.x, p.y, 4);
      }
      this.prevPlayerTiles.set(p.id, { tx, ty });

      // Classic Village 10 Stealth Rule: enemies hidden inside bushes remain invisible while alive (visible when spectating!)
      if (!spectating && inBush && p.id !== myId && p.team !== myTeam && p.status === 'alive') continue;

      // Strict Viewport Culling for off-camera wizards!
      if (!this.isInView(px, py, 76)) continue;

      const dir = p.dir || 'down';
      const isWinner = snap.status === 'finished' && snap.winnerTeam !== null && snap.winnerTeam === p.team;
      const isHagrid = p.charId === 'hagrid';

      if (isWinner) {
        const lastConf = this.winnerConfettiTimers.get(p.id) || 0;
        if (this.clock - lastConf >= 0.14) {
          this.winnerConfettiTimers.set(p.id, this.clock);
          for (let k = 0; k < 2; k++) {
            const a = -Math.PI * 0.88 + Math.random() * Math.PI * 0.76;
            const sp = 52 + Math.random() * 68;
            this.spawnStyledParticle({
              x: px + (Math.random() - 0.5) * 18,
              y: py - 24 + (Math.random() - 0.5) * 12,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp - 36,
              life: 0.75 + Math.random() * 0.35,
              color: HOGWARTS_CONFETTI[Math.floor(Math.random() * HOGWARTS_CONFETTI.length)],
              size: 5.5,
              gravity: 115,
              shape: 'confetti',
              sway: 16
            });
          }
          const sa = Math.random() * Math.PI * 2;
          this.spawnStyledParticle({
            x: px + Math.cos(sa) * 18,
            y: py - 34 + Math.sin(sa) * 12,
            vx: Math.cos(sa) * 44,
            vy: Math.sin(sa) * 32 - 38,
            life: 0.52 + Math.random() * 0.22,
            color: Math.random() < 0.35 ? '#ffffff' : '#fde047',
            size: 6.2,
            gravity: 55,
            shape: 'star'
          });
        }
      }

      if (p.status === 'alive') {
        const lastMountFx = this.mountFxTimers.get(p.id) || 0;
        if (p.mount === 'owl') {
          const interval = p.moving ? 0.22 : 0.46;
          if (this.clock - lastMountFx >= interval) {
            this.mountFxTimers.set(p.id, this.clock);
            this.spawnStyledParticle({
              x: px + (Math.random() - 0.5) * 20,
              y: py - 2 + (Math.random() - 0.5) * 8,
              vx: (dir === 'right' ? -16 : dir === 'left' ? 16 : 0) + (Math.random() - 0.5) * 14,
              vy: 8 + Math.random() * 10,
              life: 0.65 + Math.random() * 0.25,
              color: '#ffffff',
              size: 5.5,
              gravity: 22,
              shape: 'feather',
              sway: 18
            });
          }
        } else if (p.mount === 'niffler' && p.moving) {
          if (this.clock - lastMountFx >= 0.16) {
            this.mountFxTimers.set(p.id, this.clock);
            const backX = dir === 'right' ? -13 : dir === 'left' ? 13 : (Math.random() - 0.5) * 10;
            this.spawnStyledParticle({
              x: px + backX,
              y: py + 9,
              vx: backX * 1.4 + (Math.random() - 0.5) * 16,
              vy: -36 - Math.random() * 24,
              life: 0.44 + Math.random() * 0.16,
              color: '#facc15',
              size: 4.8,
              gravity: 210,
              shape: 'coin'
            });
            this.spawnStyledParticle({
              x: px + backX,
              y: py + 6,
              vx: (Math.random() - 0.5) * 20,
              vy: -22,
              life: 0.28,
              color: '#fef9c3',
              size: 4.0,
              gravity: 20,
              shape: 'star'
            });
          }
        } else if (p.mount === 'broom' && p.moving) {
          if (this.clock - lastMountFx >= 0.065) {
            this.mountFxTimers.set(p.id, this.clock);
            const tailX = dir === 'right' ? -18 : dir === 'left' ? 18 : (Math.random() - 0.5) * 8;
            const tailY = dir === 'down' ? -4 : dir === 'up' ? 12 : 4;
            this.spawnStyledParticle({
              x: px + tailX,
              y: py + tailY + (Math.random() - 0.5) * 5,
              vx: (dir === 'right' ? -24 : dir === 'left' ? 24 : (Math.random() - 0.5) * 16),
              vy: -8 + (Math.random() - 0.5) * 12,
              life: 0.36 + Math.random() * 0.14,
              color: Math.random() < 0.35 ? '#ffffff' : '#fde047',
              size: 4.8,
              gravity: 10,
              shape: 'star'
            });
            this.spawnSoftPuff(
              px + tailX * 0.85,
              py + tailY + 2,
              'rgba(253, 224, 71, 0.55)',
              3.6,
              (Math.random() - 0.5) * 14,
              -8,
              0.24
            );
          }
        }

        // v17.0 Replicated Footstep Trail VFX for ALL wizards (local & online)!
        const equippedTrail = this.resolveTrailSkin(p, myId);
        if (equippedTrail && p.moving) {
          const lastTr = this.trailFxTimers.get(p.id) || 0;
          if (this.clock - lastTr >= (equippedTrail.interval || 0.09)) {
            this.trailFxTimers.set(p.id, this.clock);
            const col = equippedTrail.colors[Math.floor(Math.random() * equippedTrail.colors.length)] || '#fde047';
            const backX = dir === 'right' ? -10 : dir === 'left' ? 10 : (Math.random() - 0.5) * 10;
            const backY = dir === 'down' ? 6 : dir === 'up' ? 16 : 12;
            this.spawnSoftPuff(
              px + backX * 0.7,
              py + backY,
              equippedTrail.puffColor,
              4.2,
              (Math.random() - 0.5) * 14,
              -10,
              0.28
            );
            this.spawnStyledParticle({
              x: px + backX + (Math.random() - 0.5) * 8,
              y: py + backY + (Math.random() - 0.5) * 5,
              vx: backX * 1.1 + (Math.random() - 0.5) * 18,
              vy: equippedTrail.shape === 'coin' ? (-34 - Math.random() * 18) : (-14 - Math.random() * 14),
              life: 0.44 + Math.random() * 0.18,
              color: col,
              size: equippedTrail.shape === 'feather' ? 5.6 : 4.8,
              gravity: equippedTrail.shape === 'coin' ? 175 : (equippedTrail.shape === 'feather' ? 28 : 18),
              shape: equippedTrail.shape === 'puff' ? 'star' : equippedTrail.shape,
              sway: equippedTrail.shape === 'feather' ? 16 : 0
            });
          }
        } else if (!p.mount && p.moving) {
          const lastT = this.playerDustTimers.get(p.id) || 0;
          if (this.clock - lastT >= 0.13) {
            this.playerDustTimers.set(p.id, this.clock);
            this.spawnSoftPuff(
              px + (Math.random() - 0.5) * 8,
              py + 14,
              curTile === TILE.ICE_FLOOR ? 'rgba(186, 230, 253, 0.80)' : 'rgba(255, 255, 255, 0.58)',
              curTile === TILE.ICE_FLOOR ? 4.4 : 3.8,
              (Math.random() - 0.5) * 14,
              -8,
              0.24
            );
          }
        }
      }

      drawList.push({
        sortY: py + 13,
        draw: () => {
          if (p.invulnTimer > 0 && !this.reducedMotion && Math.floor(this.clock * 16) % 2 === 0) return;
          const invulnAlphaApplied = Boolean(p.invulnTimer > 0 && this.reducedMotion);
          if (invulnAlphaApplied) {
            ctx.save();
            ctx.globalAlpha *= 0.62;
          }

          const slot = p.slot || 0;
          const stepPhase = (p.walkPhase || 0) * 0.85;
          const isLuna = p.charId === 'luna';

          if (p.status === 'trapped') {
            const trapBob = Math.sin(this.clock * 6.5 + slot) * 3.0;
            const panicX = Math.sin(this.clock * 22 + slot) * 2.0;
            const panicRot = Math.sin(this.clock * 16 + slot) * 0.075;
            const bCx = Math.max(30, Math.min(worldW - 30, px));
            const bCy = Math.max(TOP_PAD + 20, Math.min(worldH - 32, py - 8 + trapBob));

            drawSoftShadow(ctx, bCx, py + 15.5, 18, 7, 0.30);
            if (snap.mode === 'team') {
              this.drawTeamFootRing(ctx, p, snap, myId, bCx, py + 15.5, 18, 7);
            }

            ctx.save();
            const backG = ctx.createRadialGradient(bCx, bCy, 4, bCx, bCy, 28);
            backG.addColorStop(0, 'rgba(186, 230, 253, 0.25)');
            backG.addColorStop(1, 'rgba(14, 165, 233, 0.34)');
            ctx.fillStyle = backG;
            ctx.beginPath();
            ctx.arc(bCx, bCy, 28, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            const trappedImg = this.atlas.getAsset(`char.${p.charId}.trapped`);
            ctx.save();
            ctx.translate(bCx + panicX, bCy + 1);
            ctx.rotate(panicRot);
            if (trappedImg) {
              const targetH = isHagrid ? 50 : 46;
              const aspect = (trappedImg.naturalWidth || 140) / (trappedImg.naturalHeight || 144);
              const targetW = targetH * aspect;
              ctx.drawImage(trappedImg, -targetW * 0.5, -targetH * 0.5, targetW, targetH);
            } else {
              const cAtlas = this.atlas.getCharFallback(p.charId);
              const spr = cAtlas.trapped[Math.floor(this.clock * 7) & 1];
              ctx.drawImage(spr, -23, -29, 46, 56);
            }
            ctx.restore();

            const isWarning = p.trapTimer < 1.8;
            const urgent = isWarning && (this.reducedMotion || Math.floor(this.clock * 12) % 2 === 0);
            const ratio = Math.max(0, Math.min(1, p.trapTimer / 5.0));
            this.drawCrystalBubbleTrap(ctx, bCx, bCy, 28, urgent, ratio, isWarning);
            if (snap.mode === 'team') {
              // Draw rescue/target callout in top overlay pass so roofs/trees NEVER hide "CỨU BỒ!"
              nameplateList.push(() => this.drawTrappedTeamMarker(ctx, p, snap, myId, bCx, bCy, urgent));
            }
            const trappedInView =
              bCx >= this.camX + 4 &&
              bCx <= this.camX + CANVAS_W - 4 &&
              bCy >= this.camY + 4 &&
              bCy <= this.camY + CANVAS_H + 14;
            if (showNameplates && trappedInView) {
              nameplateList.push(() => this.drawWizardNameplate(ctx, p, snap, myId, spectating ? followId : null, bCx, bCy + 38));
            }
            if (p.emoteId && p.emoteTimer > 0) {
              emoteList.push(() => this.drawEmoteBubble(ctx, p, bCx, bCy - 33));
            }
            if (invulnAlphaApplied) ctx.restore();
            return;
          }

          let yLift = 0;
          let mountBob = 0;
          let mountTilt = 0;
          let wingCompY = 0;
          let mountRiderOffX = 0;
          let mountInFront = false;
          let mountDrawInfo = null;

          if (p.mount && p.status === 'alive') {
            const mIsSide = dir === 'left' || dir === 'right';
            const mIsUp = dir === 'up';
            let mKey = `mount.${p.mount}.${mIsSide ? 'side' : mIsUp ? 'back' : 'front'}`;
            let useOpaqueCrop = false;
            let mountDrawYOff = 16;
            let targetW = 54;

            if (p.mount === 'owl') {
              const owlFreq = p.moving ? 10 : 6;
              const flapWave = Math.sin(this.clock * owlFreq * Math.PI * 2 + slot * 1.3);
              const wingDown = flapWave < 0;
              mKey = mIsSide
                ? (wingDown ? 'mount.owl.side_down' : 'mount.owl.side')
                : mIsUp
                  ? (wingDown ? 'mount.owl.back_down' : 'mount.owl.back')
                  : (wingDown ? 'mount.owl.front_down' : 'mount.owl.front');
              wingCompY = wingDown ? 1.5 : 0;
              mountBob = Math.sin(this.clock * (p.moving ? 12 : 7) + slot) * 3.0;
              mountTilt = p.moving ? Math.sin(this.clock * 7 + slot) * 0.024 : 0;
              yLift = (mIsSide ? (isHagrid ? -19 : -17.5) : mIsUp ? (isHagrid ? -17 : -16) : (isHagrid ? -18.5 : -17.5)) + mountBob + wingCompY;
              mountRiderOffX = dir === 'right' ? -6.5 : dir === 'left' ? 6.5 : 0;
              mountInFront = dir === 'down';
              mountDrawYOff = dir === 'down' ? 18.5 : mIsSide ? 16.5 : 17.0;
              targetW = mIsSide ? 56 : 54;
            } else if (p.mount === 'broom') {
              mKey = mIsSide ? 'mount.broom.side' : mIsUp ? 'mount.broom.back' : 'mount.broom.front';
              useOpaqueCrop = mIsSide;
              mountBob = Math.sin(this.clock * (p.moving ? 11 : 7) + slot) * 2.4;
              mountTilt = mIsSide
                ? (p.moving ? 0.072 : Math.sin(this.clock * 5 + slot) * 0.024)
                : Math.sin(this.clock * 8 + slot) * (p.moving ? 0.055 : 0.02);
              yLift = (mIsSide ? (isHagrid ? -13.5 : -12.5) : -15.5) + mountBob;
              mountRiderOffX = dir === 'right' ? 3.5 : dir === 'left' ? -3.5 : 0;
              mountInFront = false;
              mountDrawYOff = mIsSide ? 15.5 : mIsUp ? 21.5 : 21.0;
              targetW = mIsSide ? 58 : 54;
            } else {
              const niffNorm = (((p.walkPhase || 0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
              const niffStep = p.moving ? (niffNorm >= Math.PI ? 1 : 0) : 0;
              mKey = mIsSide
                ? (niffStep ? 'mount.niffler.side_b' : 'mount.niffler.side')
                : mIsUp
                  ? (p.moving ? (niffStep ? 'mount.niffler.back_b' : 'mount.niffler.back_a') : 'mount.niffler.back')
                  : (p.moving ? (niffStep ? 'mount.niffler.front_b' : 'mount.niffler.front_a') : 'mount.niffler.front');
              mountBob = p.moving ? -Math.abs(Math.sin(niffNorm)) * 2.4 : Math.sin(this.clock * 4.5 + slot) * 0.8;
              mountTilt = p.moving ? Math.sin(niffNorm) * 0.042 : 0;
              yLift = (mIsSide ? (isHagrid ? -18.5 : -17.0) : mIsUp ? -15.0 : (isHagrid ? -17.5 : -16.5)) + mountBob;
              mountRiderOffX = dir === 'right' ? -5.5 : dir === 'left' ? 5.5 : 0;
              mountInFront = dir === 'down';
              mountDrawYOff = dir === 'down' ? 16.5 : 16.0;
              targetW = mIsSide ? 48 : 44;
            }

            const fallbackMountKey = `mount.${p.mount}.${mIsSide ? 'side' : mIsUp ? 'back' : 'front'}`;
            const mImg = this.atlas.getAsset(mKey) || this.atlas.getAsset(fallbackMountKey) || this.atlas.getAsset(`mount.${p.mount}.${mIsSide ? 'side' : 'front'}`);
            mountDrawInfo = {
              mImg,
              useOpaqueCrop,
              mountDrawYOff,
              targetW,
              runSx: p.mount === 'niffler' && p.moving ? 1 + Math.cos(stepPhase * 2) * 0.035 : 1
            };
          }

          let hopY = 0;
          let tilt = 0;
          let scaleX = 1;
          let scaleY = 1;

          // Unified, mathematically locked 4-beat Boom Online walk phase (0..2*PI = 1 full Left+Right stride)
          const TAU = Math.PI * 2;
          const normPhase = (((stepPhase || 0) % TAU) + TAU) % TAU;
          const beat = Math.floor(normPhase / (Math.PI * 0.5)) & 3; // 0: Stride A, 1: Passing, 2: Stride B, 3: Passing

          if (isWinner) {
            const vJump = Math.abs(Math.sin(this.clock * 8.2 + slot));
            hopY = -vJump * 10.5;
            scaleX = 1 + (0.5 - vJump) * 0.085;
            scaleY = 1 - (0.5 - vJump) * 0.085;
          } else if (p.moving && !p.mount) {
            // Peak lift synchronized cleanly with passing beats (1 & 3), grounded on stride contact (0 & 2)
            const passLift = Math.max(0, -Math.cos(normPhase * 2));
            hopY = -passLift * 2.0;
            tilt = Math.sin(normPhase) * (dir === 'left' || dir === 'right' ? 0.024 : 0.018);
            const squash = Math.cos(normPhase * 2) * 0.016;
            scaleX = 1 + squash;
            scaleY = 1 - squash;
          } else if (p.mount) {
            // Sync rider lean smoothly with broom, niffler & owl mount motion!
            const mountLeanFactor = p.mount === 'niffler' ? 0.72 : p.mount === 'owl' ? 0.60 : 0.65;
            tilt = dir === 'left' ? -mountTilt * mountLeanFactor : mountTilt * mountLeanFactor;
          } else {
            // Crisp ultra-gentle idle breathing (never jiggly!)
            const breath = Math.sin(this.clock * 3.8 + slot * 1.7);
            scaleY = 1 + breath * 0.014;
            scaleX = 1 - breath * 0.010;
          }

          const dropRem = this.playerDropTimers.get(p.id) || 0;
          let dropProg = 0;
          if (dropRem > 0) {
            dropProg = 1 - dropRem / DROP_ANIM_DURATION;
            const wave = Math.sin(dropProg * Math.PI * 1.65) * (1 - dropProg * 0.4);
            scaleX *= 1 + wave * 0.13;
            scaleY *= 1 - wave * 0.12;
            hopY += Math.max(0, wave) * 2.0;
          }

          let poseKey = 'front';
          let flipCharX = false;

          if (isWinner) {
            poseKey = 'victory';
          } else if (dir === 'up') {
            // Never horizontally flip back poses — keeps Hermione's red bow, Harry's scarf & Hagrid's coat rock-solid!
            if (p.moving && !p.mount) {
              poseKey = beat === 0 ? 'back_a' : beat === 2 ? 'back_b' : 'back';
            } else {
              poseKey = 'back';
            }
          } else if (dir === 'left' || dir === 'right') {
            flipCharX = dir === 'left';
            if (p.moving && !p.mount) {
              // Authentic 4-beat Boom Online side scissor run: Stride 1 -> Passing -> Opposite Stride 2 -> Passing
              poseKey = beat === 0 ? 'side_a' : beat === 2 ? 'side_b' : 'side_pass';
            } else {
              // Clean standing side profile (used both when idle AND when riding mounts!)
              poseKey = 'side';
            }
          } else {
            if (p.moving && !p.mount) {
              poseKey = beat === 0 ? 'front_a' : beat === 2 ? 'front_b' : 'front';
            } else {
              poseKey = 'front';
            }
          }

          const basePose = dir === 'up' ? 'back' : (dir === 'left' || dir === 'right') ? 'side' : 'front';
          const primaryKey = `char.${p.charId}.${poseKey}`;
          const fallbackKey = `char.${p.charId}.${basePose}`;
          const primaryChar = this.atlas.getAsset(primaryKey);
          const aiChar = primaryChar || this.atlas.getAsset(fallbackKey);
          const aiMeta = primaryChar
            ? this.atlas.getAssetMeta(primaryKey)
            : this.atlas.getAssetMeta(fallbackKey);
          // Tall pointed hats (Luna, Dumbledore, McGonagall) take ~15% of canvas height; scale so faces match cleanly!
          // Dobby keeps an adorable compact house-elf silhouette.
          const isTallHat = isLuna || p.charId === 'dumbledore' || p.charId === 'mcgonagall';
          const isSmallElf = p.charId === 'dobby';
          const targetOpaqueH = isWinner
            ? (isHagrid ? 66 : isTallHat ? 66.5 : isSmallElf ? 56.5 : 60.5)
            : (isHagrid ? 63 : isTallHat ? 64.5 : isSmallElf ? 53.5 : 57.5);
          const arrowOffsetH = isHagrid ? 67 : isTallHat ? 68 : isSmallElf ? 57 : 61;

          // Edge-safe visual clamping so heads, wizard hats & mounts NEVER clip off top (y=0) or side (x=0, x=gridW-1) arena edges!
          const halfVisW = p.mount
            ? (p.mount === 'broom' ? 32 : p.mount === 'owl' ? 31 : 28)
            : (isHagrid ? 30 : 25);
          const drawPx = Math.max(halfVisW + 1, Math.min(worldW - halfVisW - 1, px));
          const rawFeetY = py + 15 + yLift + hopY;
          const visualTopY = rawFeetY - targetOpaqueH;
          const edgePushDown = visualTopY < 3 ? (3 - visualTopY) : 0;
          const drawFeetY = rawFeetY + edgePushDown;
          const riderPx = drawPx + mountRiderOffX;

          const shadowRx = p.mount ? 20 : isHagrid ? 16 : 14;
          const shadowRy = p.mount ? 7.5 : 5.6;
          const groundY = py + 15.5 + edgePushDown * 0.45;
          drawSoftShadow(ctx, drawPx, groundY, shadowRx, shadowRy, 0.30);
          if (snap.mode === 'team') {
            this.drawTeamFootRing(ctx, p, snap, myId, drawPx, groundY, shadowRx, shadowRy);
          }

          const drawMountLayer = () => {
            if (!mountDrawInfo) return;
            const { mImg, useOpaqueCrop, mountDrawYOff, targetW, runSx } = mountDrawInfo;
            if (mImg) {
              const crop = useOpaqueCrop ? this.atlas.getOpaqueBBox(mImg) : null;
              const srcW = crop ? crop.sw : (mImg.naturalWidth || 128);
              const srcH = crop ? crop.sh : (mImg.naturalHeight || 96);
              const targetH = targetW * (srcH / srcW);

              ctx.save();
              ctx.translate(drawPx, py + mountDrawYOff + mountBob + wingCompY + edgePushDown);
              if (dir === 'left') ctx.scale(-1, 1);
              if (mountTilt !== 0) ctx.rotate(mountTilt);
              ctx.scale(runSx, 1);
              if (crop) {
                ctx.drawImage(mImg, crop.sx, crop.sy, crop.sw, crop.sh, -targetW * 0.5, -targetH + 1, targetW, targetH);
              } else {
                ctx.drawImage(mImg, -targetW * 0.5, -targetH + 2, targetW, targetH);
              }
              ctx.restore();
            } else {
              const mEntry = this.atlas.mounts.get(p.mount);
              if (mEntry) {
                const mDir = mEntry[dir] || mEntry.down;
                const mSprite = mDir[Math.floor(this.clock * (p.moving ? 10 : 6)) & 1];
                ctx.drawImage(mSprite, drawPx - 28, py - 14 + mountBob + edgePushDown, 56, 38);
              }
            }
          };

          if (mountDrawInfo && !mountInFront) {
            drawMountLayer();
          }

          ctx.save();
          ctx.translate(riderPx, drawFeetY);
          ctx.rotate(tilt);
          ctx.scale(scaleX, scaleY);

          if (aiChar) {
            if (flipCharX) ctx.scale(-1, 1);
            this.drawBottomAnchoredChar(ctx, aiChar, targetOpaqueH, aiMeta);
          } else {
            // charAtlas['left'] is already baked facing left — never double-flip in the fallback branch!
            const charAtlas = this.atlas.getCharFallback(p.charId);
            const walkIdx = p.moving ? beat : 0;
            const fallbackSpr = isWinner ? charAtlas.victory : (charAtlas[dir] || charAtlas.down)[walkIdx];
            ctx.drawImage(fallbackSpr, -29, -68, 58, 72);
          }
          ctx.restore();

          // In down-facing view on Owl/Niffler, draw mount front head/wings/coins IN FRONT of rider's lower legs
          // so Hedwig's golden eyes & Niffler's face/bill/coins are 100% clearly visible!
          if (mountDrawInfo && mountInFront) {
            drawMountLayer();
          }

          if (dropRem > 0) {
            const flashAlpha = Math.sin(dropProg * Math.PI);
            const frontWand = FRONT_WAND_OFFSETS[p.charId] || FRONT_WAND_OFFSETS.harry;
            const wandOffX = dir === 'left' ? -15 : dir === 'right' ? 15 : dir === 'up' ? 0 : frontWand.x;
            const wandOffY = dir === 'up' ? -26 : dir === 'down' ? frontWand.y : -21;
            drawSparkleStar(
              ctx,
              riderPx + wandOffX,
              drawFeetY + wandOffY,
              7.2 * flashAlpha,
              '#fef08a',
              flashAlpha * 0.95
            );
            drawSparkleStar(
              ctx,
              riderPx + wandOffX,
              drawFeetY + wandOffY,
              3.8 * flashAlpha,
              '#ffffff',
              flashAlpha
            );
          }

          if (isWinner) {
            for (let k = 0; k < 3; k++) {
              const a = this.clock * 3.8 + (k * Math.PI * 2) / 3;
              const sxStar = riderPx + Math.cos(a) * 23;
              const syStar = drawFeetY - 39 + Math.sin(a * 1.5) * 9;
              drawSparkleStar(ctx, sxStar, syStar, 5.4, k === 1 ? '#ffffff' : '#fde047', 0.95);
            }
          }

          // v15.0 Status Visuals (Magic Shield 1/2 charges, Stun stars, Speed Boost wind, Chill frost crystals)
          this.drawPlayerStatusEffects(ctx, p, riderPx, drawFeetY, targetOpaqueH, dir);

          // Floating Ownership / Team / Spectator Arrow (never overlaps forehead at top border y=0!)
          const arrowBaseY = drawFeetY - arrowOffsetH - 5;
          if (snap.mode === 'team' && p.id !== myId && myTeam !== -1 && p.team === myTeam) {
            // Render teammate "ĐỒNG ĐỘI" badge in top overlay pass so trees/houses NEVER occlude it!
            const allyFeetY = py + 15.5 + edgePushDown * 0.45;
            nameplateList.push(() => this.drawOwnershipArrow(ctx, p, snap, myId, riderPx, arrowBaseY, spectating ? followId : null, allyFeetY));
          } else {
            this.drawOwnershipArrow(ctx, p, snap, myId, riderPx, arrowBaseY, spectating ? followId : null, py + 15.5 + edgePushDown * 0.45);
          }
          // Only enqueue 20P nameplate when the wizard's body is actually inside the camera viewport (eliminates ghost nameplates!)
          const bodyInView =
            drawPx >= this.camX + 4 &&
            drawPx <= this.camX + CANVAS_W - 4 &&
            py + 17.5 >= this.camY + 6 &&
            py + 17.5 <= this.camY + CANVAS_H + 14;
          if (showNameplates && bodyInView) {
            nameplateList.push(() => this.drawWizardNameplate(ctx, p, snap, myId, spectating ? followId : null, drawPx, py + 17.5 + edgePushDown * 0.45));
          }
          if (p.emoteId && p.emoteTimer > 0) {
            emoteList.push(() => this.drawEmoteBubble(ctx, p, riderPx, drawFeetY - arrowOffsetH - 12));
          }
          if (invulnAlphaApplied) ctx.restore();
        }
      });
    }

    // 5d-adv. Single Player Adventure Dark Totems & 6 Hogwarts Monsters (Y-sorted 2.5D!)
    if (snap.adventure) {
      for (const tm of snap.adventure.totems || []) {
        const tx = (tm.x + 0.5) * TILE_PX;
        const ty = TOP_PAD + (tm.y + 0.5) * TILE_PX;
        if (!this.isInView(tx, ty, 64)) continue;
        const sprite = this.atlas.getAdventureTotem(tm.hp < tm.maxHp);
        drawList.push({
          sortY: ty + 16,
          draw: () => {
            drawSoftShadow(ctx, tx, ty + 16, 17, 6.5, 0.36);
            const pulse = 0.65 + Math.sin(this.clock * 5 + tm.id) * 0.35;
            const ag = ctx.createRadialGradient(tx, ty - 4, 2, tx, ty - 4, 24);
            ag.addColorStop(0, `rgba(232, 121, 249, ${0.42 * pulse})`);
            ag.addColorStop(1, 'rgba(126, 34, 206, 0)');
            ctx.fillStyle = ag;
            ctx.beginPath();
            ctx.arc(tx, ty - 4, 24, 0, Math.PI * 2);
            ctx.fill();

            ctx.drawImage(sprite, tx - 22, ty - 40, 44, 58);
            const bw = 30;
            const pct = Math.max(0, Math.min(1, tm.hp / Math.max(1, tm.maxHp)));
            ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
            ctx.fillRect(tx - bw * 0.5, ty - 44, bw, 5);
            ctx.fillStyle = '#e879f9';
            ctx.fillRect(tx - bw * 0.5 + 1, ty - 43, (bw - 2) * pct, 3);
          }
        });
      }

      for (const m of snap.adventure.monsters || []) {
        const mx = m.x * TILE_PX;
        const my = TOP_PAD + m.y * TILE_PX;
        if (!this.isInView(mx, my, 64)) continue;
        const mFrame = Math.floor(this.clock * 6 + m.id) & 1;
        const mSprite = this.atlas.getAdventureMonster(m.kind, mFrame);
        const hurtOn = (m.hitFlash || 0) > 0 && Math.floor(this.clock * 22) % 2 === 0;
        drawList.push({
          sortY: my + 16,
          draw: () => {
            drawSoftShadow(ctx, mx, my + 15, 13.5, 5.2, 0.32);
            const hop = Math.abs(Math.sin((m.walkPhase || 0) * 1.4)) * -3.5;
            ctx.save();
            ctx.translate(mx, my + 15 + hop);
            if (m.dir === 'left') ctx.scale(-1, 1);
            if (m.kind === 'ghost') ctx.globalAlpha = 0.88;
            if (hurtOn) {
              this.drawTintedSprite(ctx, 'bossFlashScratch', 48, 56, mSprite, -24, -52, 48, 56, 'rgba(255,255,255,0.82)');
            } else {
              ctx.drawImage(mSprite, -24, -52, 48, 56);
            }
            ctx.restore();

            if ((m.stunTimer || 0) > 0) {
              for (let k = 0; k < 3; k++) {
                const a = this.clock * 8 + (k * Math.PI * 2) / 3;
                drawSparkleStar(ctx, mx + Math.cos(a) * 12, my - 32 + Math.sin(a) * 4, 4.2, '#fde047', 0.95);
              }
            }
            if ((m.maxHp || 1) > 1) {
              const bw = 28;
              const pct = Math.max(0, Math.min(1, m.hp / m.maxHp));
              ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
              ctx.fillRect(mx - bw * 0.5, my - 38, bw, 4.5);
              ctx.fillStyle = pct > 0.5 ? '#ef4444' : '#fb923c';
              ctx.fillRect(mx - bw * 0.5 + 1, my - 37, (bw - 2) * pct, 2.5);
            }
          }
        });
      }
    }

    // 5e. 4 Giant Hogwarts Bosses (Basilisk, Dementor, Horntail, Voldemort — Option 5A PNG + Lazy Fallback + Phase 2 Aura — 0 ctx.filter!)
    if (snap.boss && snap.boss.alive) {
      const b = snap.boss;
      const bossId = b.bossId || 'basilisk';
      const bossDef = BOSS_BY_ID[bossId] || BOSS_BY_ID.basilisk;
      const bossColor = b.color || bossDef?.color || '#a855f7';
      const isPhase2 = b.phase === 2 || Boolean(b.enraged);
      const bx = b.x * TILE_PX;
      const by = TOP_PAD + b.y * TILE_PX;
      if (this.isInView(bx, by, 140)) {
      const hurtFlash = (b.hurtFlash || b.hitFlash || 0) > 0;
      const hurtFlashOn = hurtFlash && Math.floor(this.clock * 22) % 2 === 0;
      const breathRate = isPhase2 ? 5.8 : 3.2;
      const breath = Math.sin(this.clock * breathRate);
      const swayX = Math.sin(this.clock * (isPhase2 ? 3.5 : 2.1)) * 3.0;
      const coilTilt = Math.sin(this.clock * (isPhase2 ? 3.2 : 1.9)) * 0.032;
      const bScaleX = 1 + breath * 0.034;
      const bScaleY = 1 - breath * 0.038;

      // Spawn themed rising Phase 2 aura particles continuously when Boss enters Phase 2 / Enraged!
      if (isPhase2 && Math.floor(this.clock * 40) % 3 === 0) {
        const emberCols = bossId === 'dementor'
          ? ['#38bdf8', '#e0f2fe', '#7dd3fc']
          : bossId === 'voldemort'
            ? ['#22c55e', '#c084fc', '#bbf7d0']
            : bossId === 'horntail'
              ? ['#f97316', '#fde047', '#ef4444']
              : ['#fb923c', '#fde047', '#22c55e'];
        this.spawnStyledParticle({
          x: bx + (Math.random() - 0.5) * 86,
          y: by + 22 + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 26,
          vy: -42 - Math.random() * 38,
          life: 0.48 + Math.random() * 0.25,
          color: emberCols[Math.floor(Math.random() * emberCols.length)],
          size: 4.5 + Math.random() * 2.2,
          gravity: -28,
          shape: Math.random() < 0.45 ? 'star' : 'circle',
          sway: 14
        });
      }

      drawList.push({
        sortY: by + 34,
        draw: () => {
          // Ground shadow underneath giant boss
          drawSoftShadow(ctx, bx, by + 37, 56, 19, 0.38);

          // TELEGRAPH: Rotating Arcane Rune Magic Circle under Boss!
          if (b.telegraph) {
            const tp = 0.55 + Math.sin(this.clock * 18) * 0.45;
            const runeR = 64 + tp * 4;
            ctx.save();
            ctx.translate(bx, by + 24);
            ctx.scale(1, 0.50);

            const wg = ctx.createRadialGradient(0, 0, 10, 0, 0, runeR + 12);
            wg.addColorStop(0, hexToRgba(bossColor, 0.44 * tp));
            wg.addColorStop(0.55, hexToRgba(bossColor, 0.30 * tp));
            wg.addColorStop(1, hexToRgba(bossColor, 0));
            ctx.fillStyle = wg;
            ctx.beginPath();
            ctx.arc(0, 0, runeR + 12, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            ctx.rotate(this.clock * 1.9);
            ctx.strokeStyle = hexToRgba(bossColor, 0.78 + 0.22 * tp);
            ctx.lineWidth = 4.2;
            ctx.beginPath();
            ctx.arc(0, 0, runeR, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = `rgba(254, 240, 138, ${0.86 * tp + 0.14})`;
            ctx.lineWidth = 2.4;
            for (let k = 0; k < 6; k++) {
              const a = (k * Math.PI) / 3;
              const rx = Math.cos(a) * (runeR - 9);
              const ry = Math.sin(a) * (runeR - 9);
              ctx.save();
              ctx.translate(rx, ry);
              ctx.rotate(a + Math.PI * 0.5);
              ctx.beginPath();
              ctx.moveTo(0, -6);
              ctx.lineTo(5.5, 5);
              ctx.lineTo(-5.5, 5);
              ctx.closePath();
              ctx.stroke();
              ctx.restore();
            }
            ctx.restore();

            ctx.save();
            ctx.rotate(-this.clock * 2.6);
            ctx.strokeStyle = hexToRgba(bossColor, 0.72 + 0.28 * tp);
            ctx.lineWidth = 2.6;
            ctx.setLineDash([12, 7]);
            ctx.beginPath();
            ctx.arc(0, 0, runeR * 0.72, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.strokeStyle = `rgba(255, 255, 255, ${0.62 * tp + 0.2})`;
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            for (let k = 0; k <= 3; k++) {
              const a = (k * Math.PI * 2) / 3;
              const pxR = Math.cos(a) * (runeR * 0.68);
              const pyR = Math.sin(a) * (runeR * 0.68);
              if (k === 0) ctx.moveTo(pxR, pyR);
              else ctx.lineTo(pxR, pyR);
            }
            ctx.stroke();
            ctx.restore();
            ctx.restore();
          }

          // PHASE 2 AURA: Rotating magic ring beneath Boss + radiating energy rays in boss.color (ZERO ctx.filter!)
          if (isPhase2) {
            const ep = 0.72 + Math.sin(this.clock * 12) * 0.28;
            ctx.save();

            // 1. Soft colored radial power halo behind Boss
            const eg = ctx.createRadialGradient(bx, by - 12, 12, bx, by - 12, 84);
            eg.addColorStop(0, `rgba(254, 240, 138, ${0.34 * ep})`);
            eg.addColorStop(0.42, hexToRgba(bossColor, 0.44 * ep));
            eg.addColorStop(0.76, hexToRgba(bossColor, 0.22 * ep));
            eg.addColorStop(1, hexToRgba(bossColor, 0));
            ctx.fillStyle = eg;
            ctx.beginPath();
            ctx.arc(bx, by - 12, 84, 0, Math.PI * 2);
            ctx.fill();

            // 2. Radiating energy rays pulsing around the Boss!
            ctx.save();
            ctx.translate(bx, by - 12);
            ctx.rotate(this.clock * 0.85);
            ctx.strokeStyle = hexToRgba(bossColor, 0.56 * ep);
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            for (let k = 0; k < 8; k++) {
              const a = (k * Math.PI) / 4;
              const rIn = 46;
              const rOut = 66 + Math.sin(this.clock * 14 + k * 1.4) * 10;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
              ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
              ctx.stroke();
            }
            ctx.restore();

            // 3. Rotating magic circle under Boss feet in boss.color!
            ctx.save();
            ctx.translate(bx, by + 26);
            ctx.scale(1, 0.46);
            ctx.rotate(this.clock * 1.45);
            const mr = 64 + ep * 3.5;
            ctx.strokeStyle = hexToRgba(bossColor, 0.78 * ep);
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(0, 0, mr, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = `rgba(254, 240, 138, ${0.72 * ep})`;
            ctx.lineWidth = 2.0;
            ctx.setLineDash([10, 8]);
            ctx.beginPath();
            ctx.arc(0, 0, mr * 0.82, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            for (let k = 0; k < 6; k++) {
              const a = (k * Math.PI) / 3;
              ctx.fillStyle = k % 2 === 0 ? '#fef08a' : bossColor;
              ctx.beginPath();
              ctx.arc(Math.cos(a) * mr, Math.sin(a) * mr, 4.2, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
            ctx.restore();
          }

          let aiBoss = null;
          if (bossId === 'basilisk' && b.telegraph) {
            aiBoss = this.atlas.getAsset('boss.basilisk.telegraph');
          }
          if (!aiBoss && isPhase2) {
            aiBoss = this.atlas.getAsset(`boss.${bossId}.enraged`);
          }
          if (!aiBoss) {
            aiBoss = this.atlas.getAsset(`boss.${bossId}.normal`);
          }
          const bFrame = Math.floor(this.clock * (isPhase2 ? 9 : 5)) & 3;
          const bossSprite = aiBoss || this.atlas.getBossFallback(bossId, isPhase2, bFrame);
          const size = 138;

          ctx.save();
          ctx.translate(bx + swayX, by + 40);
          ctx.rotate(coilTilt);
          ctx.scale(bScaleX, bScaleY);
          if (hurtFlashOn) {
            // Crisp white hit-flash using offscreen source-atop (NO ctx.filter!)
            this.drawTintedSprite(
              ctx,
              'bossFlashScratch',
              size,
              size,
              bossSprite,
              -size * 0.5,
              -size + 2,
              size,
              size,
              'rgba(255, 255, 255, 0.76)'
            );
          } else {
            ctx.drawImage(bossSprite, -size * 0.5, -size + 2, size, size);
          }
          ctx.restore();
        }
      });
      }
    }

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) item.draw();
    for (const drawLabel of nameplateList) drawLabel();

    // 5f. Airborne Parabolic Thrown Bombs (drawn ABOVE walls & players!)
    this.renderThrownBombs(ctx, snap.thrownBombs, myId);

    // 5g. Quick Emote Speech Bubbles (drawn cleanly ABOVE walls & entities!)
    for (const drawEmote of emoteList) drawEmote();

    // 6. Flying Magic Darts ([Q] with Violet-Gold Shooting-Star Comet Tail + Sparkling Motes — Viewport Culled!)
    const dartImg = this.atlas.getAsset('item.dart');
    const activeDartIds = new Set();
    for (const d of snap.darts || []) {
      activeDartIds.add(d.id);
      const px = d.x * TILE_PX;
      const py = TOP_PAD + d.y * TILE_PX;
      const angle = Math.atan2(d.dy, d.dx);

      let trail = this.dartTrails.get(d.id);
      if (!trail) {
        trail = [];
        this.dartTrails.set(d.id, trail);
      }
      trail.push({ x: px, y: py });
      if (trail.length > 9) trail.shift();

      if (!this.isInView(px, py, 64)) continue;

      if (Math.floor(this.clock * 60 + d.id) % 2 === 0) {
        this.spawnStyledParticle({
          x: px - d.dx * 10 + (Math.random() - 0.5) * 6,
          y: py - d.dy * 10 + (Math.random() - 0.5) * 6,
          vx: -d.dx * 22 + (Math.random() - 0.5) * 18,
          vy: -d.dy * 22 + (Math.random() - 0.5) * 18,
          life: 0.24,
          color: Math.random() < 0.5 ? '#fde047' : '#c084fc',
          size: 4.0,
          gravity: 0,
          shape: 'star'
        });
      }

      ctx.save();
      if (trail.length >= 2) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < trail.length; i++) {
          const frac = i / trail.length;
          const aPt = trail[i - 1];
          const bPt = trail[i];
          ctx.strokeStyle = `rgba(168, 85, 247, ${frac * 0.52})`;
          ctx.lineWidth = 2.0 + frac * 8.5;
          ctx.beginPath();
          ctx.moveTo(aPt.x, aPt.y);
          ctx.lineTo(bPt.x, bPt.y);
          ctx.stroke();

          ctx.strokeStyle = `rgba(254, 240, 138, ${frac * 0.92})`;
          ctx.lineWidth = 1.0 + frac * 3.8;
          ctx.beginPath();
          ctx.moveTo(aPt.x, aPt.y);
          ctx.lineTo(bPt.x, bPt.y);
          ctx.stroke();
        }
      }

      ctx.translate(px, py);
      ctx.rotate(angle);
      const tg = ctx.createLinearGradient(-34, 0, 6, 0);
      tg.addColorStop(0, 'rgba(168, 85, 247, 0)');
      tg.addColorStop(0.45, 'rgba(192, 132, 252, 0.55)');
      tg.addColorStop(0.85, 'rgba(254, 240, 138, 0.92)');
      tg.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
      ctx.strokeStyle = tg;
      ctx.lineWidth = 5.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-34, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();

      if (dartImg) {
        ctx.rotate((-3 * Math.PI) / 4);
        ctx.drawImage(dartImg, -13, -13, 26, 26);
      } else {
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#6b21a8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(10, 0); ctx.lineTo(-4, -5); ctx.lineTo(-2, 0); ctx.lineTo(-4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const oldId of this.dartTrails.keys()) {
      if (!activeDartIds.has(oldId)) this.dartTrails.delete(oldId);
    }

    // 6b. Expanding Shockwaves, Floo Network Teleport Vortices, v15.0 Ultimate VFX & Fixed-Pool Material Debris (culled!)
    this.renderShockwaves(ctx, dt);
    this.renderFlooVortices(ctx, dt);
    this.renderUltEffects(ctx, dt);
    this.renderDebris(ctx, dt);

    // 7. Quick Block Break Dust Puffs (culled!)
    for (let i = this.blockBreaks.length - 1; i >= 0; i--) {
      const br = this.blockBreaks[i];
      br.life -= dt;
      if (br.life <= 0) {
        this.blockBreaks.splice(i, 1);
        continue;
      }
      if (!this.isInView(br.x, br.y, 40)) continue;
      const p = 1 - br.life / br.maxLife;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.fillStyle = '#ffffff';
      for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.arc(br.x + ox * (5 + p * 14), br.y + oy * (5 + p * 14), 6.5 * (1 - p * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 8. Pop KO Cinematic Bubble Burst + Translucent Emerald-Cyan Chibi Spirit Ghost (culled!)
    for (let i = this.koAnims.length - 1; i >= 0; i--) {
      const k = this.koAnims[i];
      k.life -= dt;
      if (k.life <= 0) {
        this.koAnims.splice(i, 1);
        continue;
      }
      const p = 1 - k.life / k.maxLife;
      const ghostX = k.x + Math.sin(p * Math.PI * 3) * 6;
      const ghostY = k.y - 8 - p * 40;
      if (!this.isInView(ghostX, ghostY, 72)) continue;
      // Hold crisp spirit visibility through the first 55% of rise so chibi face is unmistakable under BỤP KO!
      const ghostAlpha = p < 0.55 ? 0.95 : Math.max(0, 0.95 * (1 - (p - 0.55) / 0.45));

      ctx.save();
      if (p < 0.65) {
        const rp = p / 0.65;
        ctx.globalAlpha = Math.max(0, 1 - rp);
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = Math.max(1, 5.2 * (1 - rp));
        ctx.beginPath();
        ctx.arc(k.x, k.y - 8, 16 + rp * 38, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.translate(ghostX, ghostY);
      const sc = 1.0 - p * 0.14;
      ctx.scale(sc, sc);

      ctx.globalAlpha = ghostAlpha * 0.68;
      const sg = ctx.createRadialGradient(0, -2, 4, 0, -2, 30);
      sg.addColorStop(0, 'rgba(209, 250, 229, 0.98)');
      sg.addColorStop(0.52, 'rgba(45, 212, 191, 0.68)');
      sg.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, -2, 30, 0, Math.PI * 2);
      ctx.fill();

      const tailWave = Math.sin(this.clock * 14 + i) * 3.5;
      ctx.globalAlpha = ghostAlpha * 0.72;
      ctx.fillStyle = '#5eead4';
      ctx.beginPath();
      ctx.moveTo(-13, 10);
      ctx.quadraticCurveTo(-8, 23, tailWave, 31);
      ctx.quadraticCurveTo(8, 23, 13, 10);
      ctx.closePath();
      ctx.fill();

      const ghostImg = this.atlas.getAsset(`char.${k.charId}.trapped`);
      const srcGhost = ghostImg || this.atlas.getCharFallback(k.charId).trapped[0];
      ctx.globalAlpha = ghostAlpha * 0.94;
      ctx.save();
      ctx.rotate(Math.sin(p * Math.PI * 4) * 0.12);
      this.drawTintedSprite(
        ctx,
        'ghostTintScratch',
        52,
        56,
        srcGhost,
        -25,
        -27,
        50,
        54,
        'rgba(56, 232, 212, 0.34)'
      );
      ctx.restore();

      const haloY = -28;
      ctx.globalAlpha = Math.min(1, ghostAlpha * 1.18);
      for (let s = 0; s < 3; s++) {
        const a = this.clock * 7.5 + (s * Math.PI * 2) / 3;
        const starX = Math.cos(a) * 16;
        const starY = haloY + Math.sin(a) * 5.2;
        const starR = 4.6 + Math.sin(a) * 1.1;
        drawSparkleStar(ctx, starX, starY, starR, s === 0 ? '#ffffff' : '#fde047', Math.min(1, ghostAlpha * 1.2));
      }
      ctx.restore();
    }

    // 9. Glossy Splash, Star, Feather, Leaf, Confetti & Coin Particles (culled!)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += (pt.gravity ?? 240) * dt;
      pt.x += pt.vx * dt;
      if (pt.sway) pt.x += Math.sin(this.clock * 8 + i) * pt.sway * dt;
      pt.y += pt.vy * dt;
      if (pt.vrot) pt.rot = (pt.rot || 0) + pt.vrot * dt;
      if (!this.isInView(pt.x, pt.y, 24)) continue;

      const alpha = Math.min(1, (pt.life / pt.maxLife) * 1.4);
      const shape = pt.shape || 'circle';
      if (shape === 'star') {
        drawSparkleStar(ctx, pt.x, pt.y, pt.size * 0.85, pt.color, alpha);
      } else {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(pt.x, pt.y);
        if (pt.rot) ctx.rotate(pt.rot);
        ctx.fillStyle = pt.color;
        if (shape === 'leaf') {
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size * 0.72, pt.size * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#14532d';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        } else if (shape === 'feather') {
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size * 0.9, pt.size * 0.34, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)';
          ctx.lineWidth = 0.75;
          ctx.stroke();
        } else if (shape === 'confetti') {
          ctx.fillRect(-pt.size * 0.55, -pt.size * 0.32, pt.size * 1.1, pt.size * 0.64);
        } else if (shape === 'coin') {
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size * 0.58, pt.size * 0.44, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#a16207';
          ctx.lineWidth = 1.0;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 9b. High-Altitude & Ambient Map Atmosphere Overlay (Snitches, Snow, Fireflies, Moon Motes, Smoke, Candles!)
    this.renderMapAtmosphereOverlay(ctx, map, dt);

    // 10. Floating Arcade Pickup & Action Texts (+1 BÓNG!, BÙM!!, BOING!, BỤP KO! — culled!)
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      const p = 1 - ft.life / ft.maxLife;
      const fy = ft.y - p * 26;
      if (!this.isInView(ft.x, fy, 64)) continue;
      const pop = p < 0.16 ? 0.65 + (p / 0.16) * 0.52 : p < 0.3 ? 1.17 - ((p - 0.16) / 0.14) * 0.17 : 1.0;
      const alpha = p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 1.0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ft.x, fy);
      ctx.scale(pop * ft.scale, pop * ft.scale);
      ctx.font = '900 12px "Nunito", "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = '#0f172a';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }

    // End world-camera transform so screen-space overlays lock cleanly to viewport (0..viewW, 0..viewH)
    ctx.restore();

    // 10b. Minimal Floating Dynamic Anchor Swipe Compass (screen-space, vanishes immediately on thumb lift)
    this.renderFloatingSwipeCompass(ctx, viewW, viewH);

    // 11. Optional 'vivid' Warm Sunlight Vignette Overlay (toggle with KeyP)
    if (this.mode === 'vivid') {
      const vig = ctx.createRadialGradient(
        viewW * 0.5,
        viewH * 0.5,
        Math.min(viewW, viewH) * 0.36,
        viewW * 0.5,
        viewH * 0.5,
        Math.max(viewW, viewH) * 0.68
      );
      vig.addColorStop(0, 'rgba(255, 251, 235, 0)');
      vig.addColorStop(1, 'rgba(12, 74, 110, 0.22)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    ctx.restore();
  }

  /**
   * Grounded elliptical team halo beneath every wizard's feet in Team mode (2v2 & 10v10).
   * Distinguishes YOU (team color + gold), TEAMMATE (pulsing emerald + team color), and ENEMIES (team color).
   */
  drawTeamFootRing(ctx, p, snap, myId, cx, ringY, shadowRx = 14, shadowRy = 5.6) {
    const me = (snap.players || []).find((q) => q.id === myId);
    const myTeam = me ? me.team : -1;
    const isMe = p.id === myId;
    const isAlly = !isMe && myTeam !== -1 && p.team === myTeam;
    const isRed = p.team === 0;
    const teamStroke = isRed ? '#ef4444' : '#38bdf8';
    const teamFill = isRed ? 'rgba(239, 68, 68, 0.20)' : 'rgba(56, 189, 248, 0.20)';
    const pulse = this.reducedMotion ? 0.5 : (0.5 + 0.5 * Math.sin(this.clock * 5.2));

    ctx.save();
    // Soft tinted base disc on the arena floor
    ctx.fillStyle = isAlly ? 'rgba(16, 185, 129, 0.22)' : teamFill;
    ctx.beginPath();
    ctx.ellipse(cx, ringY, shadowRx + (isAlly ? 4.4 : 2.8), shadowRy + (isAlly ? 2.6 : 1.7), 0, 0, Math.PI * 2);
    ctx.fill();

    if (isAlly) {
      // Unmistakable pulsing emerald ally outer halo + team-colored inner ring!
      ctx.strokeStyle = `rgba(52, 211, 153, ${0.72 + pulse * 0.26})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, ringY, shadowRx + 4.4 + pulse * 0.9, shadowRy + 2.6 + pulse * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = teamStroke;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, ringY, shadowRx + 1.2, shadowRy + 0.9, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (isMe) {
      // Team-colored outer ring + bright gold inner self ring
      ctx.strokeStyle = teamStroke;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx, ringY, shadowRx + 3.4, shadowRy + 2.1, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, ringY, shadowRx + 0.8, shadowRy + 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Clean single team-colored ring for enemies
      ctx.strokeStyle = teamStroke;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(cx, ringY, shadowRx + 2.4, shadowRy + 1.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Trapped-bubble ally rescue / enemy target callout in Team mode (2v2 & 10v10).
   */
  drawTrappedTeamMarker(ctx, p, snap, myId, bCx, bCy, urgent) {
    const me = (snap.players || []).find((q) => q.id === myId);
    const myTeam = me ? me.team : -1;
    const isMe = p.id === myId;
    const isAlly = !isMe && myTeam !== -1 && p.team === myTeam;
    const isRed = p.team === 0;
    const teamColor = isRed ? '#ef4444' : '#38bdf8';
    const bob = this.reducedMotion ? 0 : Math.sin(this.clock * (isAlly ? 9.5 : 6.0)) * (isAlly ? 2.6 : 1.5);

    ctx.save();
    if (isAlly) {
      // Pulsing emerald-gold rescue ring around trapped teammate's bubble!
      const ringPulse = this.reducedMotion ? 1 : (0.7 + 0.3 * Math.sin(this.clock * 10));
      ctx.strokeStyle = urgent ? '#fde047' : `rgba(52, 211, 153, ${ringPulse})`;
      ctx.lineWidth = urgent ? 3.0 : 2.4;
      ctx.beginPath();
      ctx.arc(bCx, bCy, 31.5 + (urgent ? 1.5 : 0), 0, Math.PI * 2);
      ctx.stroke();
    }

    const label = isAlly ? 'CỨU BỒ!' : (isMe ? 'BẠN' : 'HẠ!');
    ctx.font = isAlly
      ? '900 9.5px "Nunito", "Segoe UI", system-ui, sans-serif'
      : '800 8.5px "Nunito", "Segoe UI", system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const dotPad = 9;
    const pillW = Math.max(30, textW + dotPad + 10);
    const pillH = isAlly ? 15.5 : 13.5;
    const pillX = Math.max(this.camX + 3, Math.min(this.camX + this.viewW - pillW - 3, bCx - pillW * 0.5));
    const preferredY = bCy - 32 - pillH + bob;
    const pillY = preferredY < this.camY + 3 ? Math.min(this.camY + this.viewH - pillH - 3, bCy + 30) : preferredY;

    roundRectPath(ctx, pillX, pillY, pillW, pillH, 7.5);
    ctx.fillStyle = isAlly
      ? (urgent ? 'rgba(180, 83, 9, 0.96)' : 'rgba(6, 95, 70, 0.94)')
      : isMe
        ? 'rgba(120, 53, 15, 0.92)'
        : (isRed ? 'rgba(127, 29, 29, 0.90)' : 'rgba(12, 74, 110, 0.90)');
    ctx.fill();
    ctx.strokeStyle = isAlly ? (urgent ? '#fef08a' : '#6ee7b7') : (isMe ? '#fde047' : teamColor);
    ctx.lineWidth = isAlly ? 1.6 : 1.2;
    ctx.stroke();

    // Crisp team color dot on left
    ctx.fillStyle = teamColor;
    ctx.beginPath();
    ctx.arc(pillX + 6.5, pillY + pillH * 0.5, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isAlly ? '#ffffff' : (isMe ? '#fef08a' : '#f8fafc');
    ctx.fillText(label, pillX + 12, pillY + pillH * 0.5 + 0.4);
    ctx.restore();
  }

  drawOwnershipArrow(ctx, p, snap, myId, px, baseY, spectateId = null, feetY = null) {
    let fill = null;
    let stroke = null;
    let lw = 1.6;
    let halfW = 5.0;
    let tipH = 7.0;

    const me = (snap.players || []).find((q) => q.id === myId);
    const myTeam = me ? me.team : -1;
    const isTeamMode = snap.mode === 'team';
    const isMe = p.id === myId;
    const isTeamAlly = isTeamMode && !isMe && myTeam !== -1 && p.team === myTeam;
    const isRed = p.team === 0;
    const teamColor = isRed ? '#ef4444' : '#38bdf8';

    // Distinct overhead teammate badge ("ĐỒNG ĐỘI" in 2v2, compact "★" in 10v10) so allies stand out instantaneously!
    if (isTeamAlly) {
      const compact = (snap.players || []).length > 4;
      const label = compact ? '★ ĐỒ' : 'ĐỒNG ĐỘI';
      const bob = this.reducedMotion ? 0 : Math.sin(this.clock * 6.5) * 2.0;
      const pillH = compact ? 13 : 14.5;

      ctx.save();
      ctx.font = compact
        ? '800 8px "Nunito", "Segoe UI", system-ui, sans-serif'
        : '900 8.8px "Nunito", "Segoe UI", system-ui, sans-serif';
      const textW = ctx.measureText(label).width;
      const pillW = textW + 17;
      const rawTopY = baseY - pillH + 2 + bob;
      const nearTopEdge = rawTopY < this.camY + 2 && feetY !== null;
      const pillX = Math.max(this.camX + 2, Math.min(this.camX + this.viewW - pillW - 2, px - pillW * 0.5));
      const pillY = nearTopEdge
        ? Math.min(this.camY + this.viewH - pillH - 2, feetY + 6.5 + Math.abs(bob) * 0.35)
        : rawTopY;

      // Pill body (deep emerald + bright mint outline)
      roundRectPath(ctx, pillX, pillY, pillW, pillH, 7);
      ctx.fillStyle = 'rgba(6, 78, 59, 0.92)';
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Team-color indicator dot (red/blue) inside left of badge
      ctx.fillStyle = teamColor;
      ctx.beginPath();
      ctx.arc(pillX + 6.5, pillY + pillH * 0.5, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      // Crisp Vietnamese label
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ecfdf5';
      ctx.fillText(label, pillX + 12, pillY + pillH * 0.5 + 0.4);

      // Tiny crisp pointer triangle toward teammate
      ctx.fillStyle = '#34d399';
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (nearTopEdge) {
        ctx.moveTo(px, pillY - 4.2);
        ctx.lineTo(px - 3.8, pillY + 0.5);
        ctx.lineTo(px + 3.8, pillY + 0.5);
      } else {
        ctx.moveTo(px, pillY + pillH + 4.4);
        ctx.lineTo(px - 4.0, pillY + pillH - 0.4);
        ctx.lineTo(px + 4.0, pillY + pillH - 0.4);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (isMe) {
      fill = '#fde047';
      stroke = isTeamMode ? (isRed ? '#dc2626' : '#0284c7') : '#92400e';
      lw = isTeamMode ? 2.2 : 1.8;
      halfW = 6.5;
      tipH = 9.0;
    } else if (spectateId && p.id === spectateId) {
      fill = '#38f2ff';
      stroke = '#0c4a6e';
      lw = 1.7;
      halfW = 5.8;
      tipH = 8.0;
    } else if (snap.mode === 'boss') {
      fill = '#22c55e';
      stroke = '#14532d';
      lw = 1.6;
      halfW = 5.0;
      tipH = 7.0;
    } else if (isTeamMode) {
      fill = isRed ? '#ef4444' : '#0ea5e9';
      stroke = isRed ? '#7f1d1d' : '#0c4a6e';
      lw = 1.6;
      halfW = 4.8;
      tipH = 6.8;
    }
    if (!fill) return;

    const bob = Math.sin(this.clock * 7) * 2.2;
    const rawY = baseY + bob;

    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;

    if (rawY < this.camY + 2.5 && feetY !== null) {
      // Near top arena edge (y=0) with no headroom above hair/hat: NEVER clamp down onto forehead!
      // Instead draw a crisp ground halo + compact upward pointer cleanly beneath the wizard's feet.
      const ringY = feetY + 0.5;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = fill;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(px, ringY, 13.5, 4.8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const ptrY = ringY + 5.5 + Math.abs(bob) * 0.5;
      ctx.beginPath();
      ctx.moveTo(px, ptrY - 5.5);
      ctx.lineTo(px - halfW * 0.82, ptrY + 1.5);
      ctx.lineTo(px + halfW * 0.82, ptrY + 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      const arrowY = Math.max(this.camY + 2.5, rawY);
      ctx.beginPath();
      ctx.moveTo(px, arrowY + tipH - 2);
      ctx.lineTo(px - halfW, arrowY - 2);
      ctx.lineTo(px + halfW, arrowY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Live Tactical Minimap Radar (`renderer.renderMinimap(targetCanvas, snap, myId)`):
   * Draws crisp walls, 5 tactical wall types, ice floor, dark Sudden Death perimeter, blinking water bombs,
   * all 20 Hogwarts wizards (Green+White = YOU, Blue = Ally, Red/Orange = Enemy, Pulsing Cyan Ring = Trapped),
   * and a crisp White Camera Viewport Rectangle! (0 ctx.filter, < 0.12ms!)
   */
  renderMinimap(targetCanvas, snap, myId) {
    if (!targetCanvas || !snap) return;
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;

    const w = targetCanvas.width;
    const h = targetCanvas.height;
    const grid = snap.grid;
    const gridW = snap.gridW || this.gridW || GRID_W;
    const gridH = snap.gridH || this.gridH || GRID_H;
    if (!grid || grid.length < gridW * gridH) return;

    const pad = Math.max(2, Math.round(Math.min(w, h) * 0.025));
    const cell = Math.min((w - pad * 2) / gridW, (h - pad * 2) / gridH);
    const mapW = cell * gridW;
    const mapH = cell * gridH;
    const ox = (w - mapW) * 0.5;
    const oy = (h - mapH) * 0.5;
    const inset = Math.max(0.4, cell * 0.08);

    ctx.save();
    // 1. Tactical deep-navy radar backdrop
    ctx.fillStyle = '#081730';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#11284b';
    ctx.fillRect(ox, oy, mapW, mapH);

    // 2. Single-pass Arena Grid (Walls, Special Walls, Ice Floor, Conveyors, Floo, Sudden Death)
    for (let y = 0; y < gridH; y++) {
      const ry = oy + y * cell;
      for (let x = 0; x < gridW; x++) {
        const t = grid[y * gridW + x];
        if (t === TILE.EMPTY) continue;
        const rx = ox + x * cell;

        if (t === TILE.SOLID) {
          ctx.fillStyle = '#475569';
          ctx.fillRect(rx + inset * 0.5, ry + inset * 0.5, cell - inset, cell - inset);
          ctx.fillStyle = '#64748b';
          ctx.fillRect(rx + inset * 0.5, ry + inset * 0.5, cell - inset, Math.max(1, cell * 0.25));
        } else if (t === TILE.SOFT || t === TILE.SOFT_ALT) {
          ctx.fillStyle = t === TILE.SOFT_ALT ? '#b47b3a' : '#85582e';
          ctx.fillRect(rx + inset, ry + inset, Math.max(1, cell - inset * 2), Math.max(1, cell - inset * 2));
        } else if (t === TILE.BUSH) {
          ctx.fillStyle = '#166534';
          ctx.fillRect(rx + inset, ry + inset, Math.max(1, cell - inset * 2), Math.max(1, cell - inset * 2));
        } else if (t >= TILE.CONV_R && t <= TILE.CONV_D) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.52)';
          ctx.fillRect(rx, ry, Math.ceil(cell), Math.ceil(cell));
        } else if (t === TILE.FLOO_A || t === TILE.FLOO_B) {
          ctx.fillStyle = t === TILE.FLOO_A ? '#34d399' : '#c084fc';
          ctx.beginPath();
          ctx.arc(rx + cell * 0.5, ry + cell * 0.5, Math.max(1.5, cell * 0.42), 0, Math.PI * 2);
          ctx.fill();
        } else if (t === TILE.SUDDEN) {
          // Dark ominous Sudden Death perimeter block
          ctx.fillStyle = '#1d0d21';
          ctx.fillRect(rx, ry, Math.ceil(cell), Math.ceil(cell));
          ctx.fillStyle = 'rgba(185, 28, 28, 0.55)';
          ctx.fillRect(rx + inset, ry + inset, Math.max(1, cell - inset * 2), Math.max(1, cell - inset * 2));
        } else if (t === TILE.REINFORCED || t === TILE.REINFORCED_CRACKED) {
          ctx.fillStyle = t === TILE.REINFORCED ? '#94a3b8' : '#64748b';
          ctx.fillRect(rx + inset * 0.4, ry + inset * 0.4, cell - inset * 0.8, cell - inset * 0.8);
          ctx.fillStyle = t === TILE.REINFORCED ? '#facc15' : '#fb923c';
          ctx.fillRect(rx + cell * 0.28, ry + cell * 0.28, Math.max(1, cell * 0.44), Math.max(1, cell * 0.44));
        } else if (t === TILE.EXPLOSIVE) {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(rx + inset * 0.5, ry + inset * 0.5, cell - inset, cell - inset);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(rx + cell * 0.30, ry + cell * 0.30, Math.max(1, cell * 0.40), Math.max(1, cell * 0.40));
        } else if (t === TILE.ICE_WALL) {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(rx + inset * 0.4, ry + inset * 0.4, cell - inset * 0.8, cell - inset * 0.8);
          ctx.fillStyle = '#e0f2fe';
          ctx.fillRect(rx + inset, ry + inset, Math.max(1, cell * 0.42), Math.max(1, cell * 0.35));
        } else if (t === TILE.ICE_FLOOR) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.46)';
          ctx.fillRect(rx, ry, Math.ceil(cell), Math.ceil(cell));
        } else if (t === TILE.MAGIC_WALL) {
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(rx + inset * 0.5, ry + inset * 0.5, cell - inset, cell - inset);
          ctx.fillStyle = '#38f2ff';
          ctx.fillRect(rx + cell * 0.25, ry + cell * 0.25, Math.max(1, cell * 0.50), Math.max(1, cell * 0.50));
        } else if (t === TILE.BUMPER) {
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.arc(rx + cell * 0.5, ry + cell * 0.5, Math.max(1.6, cell * 0.46), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 3. Sudden Death Falling Warnings
    if (snap.fallingBlocks && snap.fallingBlocks.length) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.72)';
      for (const fb of snap.fallingBlocks) {
        ctx.fillRect(ox + fb.x * cell, oy + fb.y * cell, cell, cell);
      }
    }

    // 4. Active Water Splashes & Blinking Water Bombs
    if (snap.splashes && snap.splashes.length) {
      ctx.fillStyle = 'rgba(56, 242, 255, 0.74)';
      for (const sp of snap.splashes) {
        ctx.fillRect(ox + sp.x * cell, oy + sp.y * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
    if (snap.bombs && snap.bombs.length) {
      const blinkOn = Math.floor(this.clock * 8) % 2 === 0;
      const bombR = Math.max(1.5, cell * 0.30);
      for (const b of snap.bombs) {
        const urgent = b.fuse < 0.72;
        ctx.fillStyle = urgent
          ? (blinkOn ? '#ef4444' : '#fef08a')
          : (blinkOn ? '#38f2ff' : '#ffffff');
        ctx.beginPath();
        ctx.arc(ox + b.x * cell, oy + b.y * cell, urgent ? bombR * 1.25 : bombR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. Boss Raid Marker
    if (snap.boss && snap.boss.alive) {
      const bCol = snap.boss.color || BOSS_BY_ID[snap.boss.bossId]?.color || '#a855f7';
      ctx.fillStyle = (snap.boss.phase === 2 || snap.boss.enraged) ? '#ef4444' : bCol;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = Math.max(1.2, cell * 0.16);
      ctx.beginPath();
      ctx.arc(ox + snap.boss.x * cell, oy + snap.boss.y * cell, Math.max(4, cell * 0.85), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 5b. Adventure Minimap Markers (Monsters, Totems, Relics, Open Portkey!)
    if (snap.adventure) {
      const adv = snap.adventure;
      if (adv.portal && !adv.isBossStage) {
        ctx.fillStyle = adv.portal.open ? '#fde047' : '#94a3b8';
        ctx.strokeStyle = adv.portal.open ? '#38f2ff' : '#334155';
        ctx.lineWidth = Math.max(1.2, cell * 0.18);
        ctx.beginPath();
        ctx.arc(ox + (adv.portal.x + 0.5) * cell, oy + (adv.portal.y + 0.5) * cell, Math.max(3, cell * 0.52), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      for (const rel of adv.relics || []) {
        ctx.fillStyle = rel.revealed ? '#fef08a' : 'rgba(250, 204, 21, 0.55)';
        ctx.beginPath();
        ctx.arc(ox + (rel.x + 0.5) * cell, oy + (rel.y + 0.5) * cell, Math.max(2.2, cell * 0.34), 0, Math.PI * 2);
        ctx.fill();
      }
      for (const tm of adv.totems || []) {
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(ox + (tm.x + 0.15) * cell, oy + (tm.y + 0.15) * cell, Math.max(3, cell * 0.7), Math.max(3, cell * 0.7));
      }
      for (const m of adv.monsters || []) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(ox + m.x * cell, oy + m.y * cell, Math.max(2.2, cell * 0.34), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. All 20 Hogwarts Wizards (Enemies -> Allies -> Spectated -> YOU on top!)
    const players = snap.players || [];
    const me = players.find((p) => p.id === myId);
    const myTeam = me ? me.team : -1;
    const isSpectating = !me || me.status === 'dead';
    const dotR = Math.max(2.3, Math.min(4.8, cell * 0.44));
    const pulse = 0.65 + Math.sin(this.clock * 8) * 0.35;

    const drawBlip = (p, role) => {
      const bx = ox + p.x * cell;
      const by = oy + p.y * cell;
      const isMe = role === 'me';
      const isTrapped = p.status === 'trapped';

      // Pulsing water-bubble ring around ANY trapped wizard!
      if (isTrapped) {
        const warn = p.trapTimer < 1.8 && Math.floor(this.clock * 10) % 2 === 0;
        ctx.strokeStyle = warn ? '#ef4444' : '#38f2ff';
        ctx.lineWidth = Math.max(1.3, cell * 0.18);
        ctx.beginPath();
        ctx.arc(bx, by, dotR + Math.max(1.8, cell * 0.28) + pulse * 0.9, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isMe) {
        // Subtle green radar ping ring around YOU
        ctx.strokeStyle = `rgba(74, 222, 128, ${0.45 + 0.35 * pulse})`;
        ctx.lineWidth = Math.max(1.0, cell * 0.12);
        ctx.beginPath();
        ctx.arc(bx, by, dotR + 2.4 + pulse * 1.4, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = isMe
        ? '#22c55e'
        : role === 'ally'
          ? '#38bdf8'
          : role === 'spectate'
            ? '#67e8f9'
            : (p.slot % 2 === 0 ? '#ef4444' : '#fb923c');
      ctx.strokeStyle = isMe ? '#ffffff' : (role === 'ally' || role === 'spectate' ? '#e0f2fe' : '#0f172a');
      ctx.lineWidth = isMe ? Math.max(1.5, cell * 0.18) : Math.max(0.9, cell * 0.12);
      ctx.beginPath();
      ctx.arc(bx, by, isMe ? dotR * 1.22 : dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };

    const ordered = { enemy: [], ally: [], spectate: [], me: [] };
    for (const p of players) {
      if (p.status === 'dead') continue;
      const tx = Math.floor(p.x);
      const ty = Math.floor(p.y);
      const inBush = tx >= 0 && tx < gridW && ty >= 0 && ty < gridH && grid[ty * gridW + tx] === TILE.BUSH;
      if (!isSpectating && inBush && p.id !== myId && p.team !== myTeam && p.status === 'alive') continue;

      if (p.id === myId) ordered.me.push(p);
      else if (isSpectating && p.id === this.lastFollowId) ordered.spectate.push(p);
      else if ((snap.mode === 'team' || snap.mode === 'boss') && p.team === myTeam) ordered.ally.push(p);
      else ordered.enemy.push(p);
    }
    for (const p of ordered.enemy) drawBlip(p, 'enemy');
    for (const p of ordered.ally) drawBlip(p, 'ally');
    for (const p of ordered.spectate) drawBlip(p, 'spectate');
    for (const p of ordered.me) drawBlip(p, 'me');

    // 7. Crisp White Camera Viewport Frame!
    const camTileX = Math.max(0, Math.min(gridW, this.camX / TILE_PX));
    const camTileY = Math.max(0, Math.min(gridH, Math.max(0, this.camY - TOP_PAD) / TILE_PX));
    const camTileW = Math.min(gridW - camTileX, (this.viewW || CANVAS_W) / TILE_PX);
    const camTileH = Math.min(gridH - camTileY, ((this.viewH || CANVAS_H) - Math.max(0, TOP_PAD - this.camY)) / TILE_PX);
    const vx = ox + camTileX * cell;
    const vy = oy + camTileY * cell;
    const vw = camTileW * cell;
    const vh = camTileH * cell;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(vx, vy, vw, vh);
    ctx.strokeStyle = 'rgba(8, 23, 48, 0.85)';
    ctx.lineWidth = Math.max(2.6, w / 110);
    ctx.strokeRect(vx, vy, vw, vh);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.4, w / 190);
    ctx.strokeRect(vx, vy, vw, vh);

    // Subtle crisp outer border around the tactical map field
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + 0.5, oy + 0.5, mapW - 1, mapH - 1);

    ctx.restore();
  }
}

export function createBoomRenderer(canvas) {
  return new BoomRenderer(canvas);
}

export { TILE_PX, TOP_PAD, CANVAS_W, CANVAS_H };
