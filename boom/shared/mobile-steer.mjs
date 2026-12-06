// HOGWARTS BOOM ONLINE — PC-Feel Mobile Steering Engine (v16.5)
// Pure, DOM-free module implementing:
// 1. Dynamic Floating Anchor 4-Way Swipe (instant 90deg L-turns & 180deg U-turns from any screen spot)
// 2. Hybrid Quick-Tap detection (hands-free BFS Tap-to-Move when tapping cleanly)
// 3. Smart Corridor Turn Buffering (glides seamlessly around pillar corners into open escape alleys)

export const DIR_VECTORS = Object.freeze({
  up: Object.freeze({ dx: 0, dy: -1 }),
  down: Object.freeze({ dx: 0, dy: 1 }),
  left: Object.freeze({ dx: -1, dy: 0 }),
  right: Object.freeze({ dx: 1, dy: 0 })
});

export const STEER_DEFAULTS = Object.freeze({
  engagePx: 10,        // Minimum drag distance from touch-down to enter instant 4-way swipe
  deadzonePx: 7,       // Inner center deadzone when re-centered
  anchorRadiusPx: 26,  // Max tether distance of the floating anchor behind the thumb
  turnSnapPx: 13,      // Instant 90deg L-turn or 180deg U-turn flick threshold (px)
  axisHysteresis: 1.18,// Prevents 45deg boundary chatter between axes
  quickTapMaxMs: 280,  // Max touch duration to qualify as quick Tap-to-Move
  turnBufferWindowMs: 300, // How long a pre-corner turn request stays latched
  turnBufferMaxDist: 1.12, // Max distance (tiles) to center of upcoming corner lane (~0.62 tiles before entering it)
  turnCommitEps: 0.36      // Offset (tiles) where engine corner-assist takes over smoothly
});

export function dirToFlags(dir) {
  return {
    up: dir === 'up',
    down: dir === 'down',
    left: dir === 'left',
    right: dir === 'right'
  };
}

export function isOrthogonalDirs(a, b) {
  if (!a || !b || a === b) return false;
  const va = DIR_VECTORS[a];
  const vb = DIR_VECTORS[b];
  if (!va || !vb) return false;
  return va.dx * vb.dx + va.dy * vb.dy === 0;
}

/**
 * Stateful Dynamic Floating Anchor 4-Way Swipe controller.
 * - Touch anywhere -> starts in 'pending' (0 jitter during quick tap).
 * - Move >= 10px -> immediately enters 'swipe' with crisp 4-way cardinal lock.
 * - Pulls anchor smoothly behind finger (radius 26px) AND detects 13px orthogonal/reversal flicks
 *   from the stroke extremum so 90deg L-turns & 180deg U-turns trigger with PC-keyboard crispness.
 */
export function createDynamicSwipeController(cfg = {}) {
  const opt = { ...STEER_DEFAULTS, ...cfg };

  const st = {
    active: false,
    engaged: false,
    downX: 0,
    downY: 0,
    downAt: 0,
    anchorX: 0,
    anchorY: 0,
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    dir: null,
    prevDir: null,
    lastDirChangeAt: 0,
    // Extremum / orthogonal baseline along the currently held direction for instant 13px turns
    extVal: 0,
    orthoBase: 0
  };

  function seedAxisBaselines(dir, x, y) {
    if (dir === 'right' || dir === 'left') {
      st.extVal = x;
      st.orthoBase = y;
    } else if (dir === 'up' || dir === 'down') {
      st.extVal = y;
      st.orthoBase = x;
    }
  }

  function pickInitialDir(dx, dy) {
    if (Math.abs(dx) >= Math.abs(dy)) {
      return dx >= 0 ? 'right' : 'left';
    }
    return dy >= 0 ? 'down' : 'up';
  }

  function snapToDirection(newDir, now, snapAnchorX, snapAnchorY) {
    if (newDir && newDir !== st.dir) {
      st.prevDir = st.dir;
      st.dir = newDir;
      st.lastDirChangeAt = now;
      if (Number.isFinite(snapAnchorX) && Number.isFinite(snapAnchorY)) {
        st.anchorX = snapAnchorX;
        st.anchorY = snapAnchorY;
      }
      seedAxisBaselines(newDir, st.x, st.y);
      return true;
    }
    return false;
  }

  function clampAnchorToFinger() {
    const dx = st.x - st.anchorX;
    const dy = st.y - st.anchorY;
    const dist = Math.hypot(dx, dy);
    if (dist > opt.anchorRadiusPx && dist > 0.001) {
      const pull = (dist - opt.anchorRadiusPx) / dist;
      st.anchorX += dx * pull;
      st.anchorY += dy * pull;
    }
  }

  function begin(x, y, now = 0) {
    st.active = true;
    st.engaged = false;
    st.downX = x;
    st.downY = y;
    st.downAt = now;
    st.anchorX = x;
    st.anchorY = y;
    st.x = x;
    st.y = y;
    st.prevX = x;
    st.prevY = y;
    st.dir = null;
    st.prevDir = null;
    st.lastDirChangeAt = now;
    st.extVal = 0;
    st.orthoBase = 0;
  }

  /**
   * Processes a pointermove sample. Returns `{ engaged, dir, prevDir, changed }`.
   */
  function move(x, y, now = 0) {
    if (!st.active) {
      return { engaged: false, dir: null, prevDir: null, changed: false };
    }
    const stepX = x - st.x;
    const stepY = y - st.y;
    st.prevX = st.x;
    st.prevY = st.y;
    st.x = x;
    st.y = y;

    if (!st.engaged) {
      const ddx = x - st.downX;
      const ddy = y - st.downY;
      if (Math.hypot(ddx, ddy) < opt.engagePx) {
        return { engaged: false, dir: null, prevDir: null, changed: false };
      }
      st.engaged = true;
      st.anchorX = st.downX;
      st.anchorY = st.downY;
      const initial = pickInitialDir(ddx, ddy);
      st.dir = initial;
      st.prevDir = null;
      st.lastDirChangeAt = now;
      seedAxisBaselines(initial, x, y);
      clampAnchorToFinger();
      return { engaged: true, dir: st.dir, prevDir: st.prevDir, changed: true };
    }

    let changed = false;

    // 1. Instant Extremum Reversal (180deg U-turn) & Orthogonal Flick (90deg L-turn)
    if (st.dir === 'right') {
      if (x > st.extVal) {
        st.extVal = x;
        // Gently track slight diagonal hand drift only while actively advancing forward
        st.orthoBase += (y - st.orthoBase) * 0.14;
      }
      const pullBack = st.extVal - x;
      const orthoDelta = y - st.orthoBase;
      if (pullBack >= opt.turnSnapPx && Math.abs(pullBack) >= Math.abs(orthoDelta) * 0.92) {
        changed = snapToDirection('left', now, st.extVal, y);
      } else if (Math.abs(orthoDelta) >= opt.turnSnapPx && Math.abs(stepY) >= Math.abs(stepX) * 0.75) {
        changed = snapToDirection(orthoDelta < 0 ? 'up' : 'down', now, x, st.orthoBase);
      }
    } else if (st.dir === 'left') {
      if (x < st.extVal) {
        st.extVal = x;
        st.orthoBase += (y - st.orthoBase) * 0.14;
      }
      const pullBack = x - st.extVal;
      const orthoDelta = y - st.orthoBase;
      if (pullBack >= opt.turnSnapPx && Math.abs(pullBack) >= Math.abs(orthoDelta) * 0.92) {
        changed = snapToDirection('right', now, st.extVal, y);
      } else if (Math.abs(orthoDelta) >= opt.turnSnapPx && Math.abs(stepY) >= Math.abs(stepX) * 0.75) {
        changed = snapToDirection(orthoDelta < 0 ? 'up' : 'down', now, x, st.orthoBase);
      }
    } else if (st.dir === 'down') {
      if (y > st.extVal) {
        st.extVal = y;
        st.orthoBase += (x - st.orthoBase) * 0.14;
      }
      const pullBack = st.extVal - y;
      const orthoDelta = x - st.orthoBase;
      if (pullBack >= opt.turnSnapPx && Math.abs(pullBack) >= Math.abs(orthoDelta) * 0.92) {
        changed = snapToDirection('up', now, x, st.extVal);
      } else if (Math.abs(orthoDelta) >= opt.turnSnapPx && Math.abs(stepX) >= Math.abs(stepY) * 0.75) {
        changed = snapToDirection(orthoDelta < 0 ? 'left' : 'right', now, st.orthoBase, y);
      }
    } else if (st.dir === 'up') {
      if (y < st.extVal) {
        st.extVal = y;
        st.orthoBase += (x - st.orthoBase) * 0.14;
      }
      const pullBack = y - st.extVal;
      const orthoDelta = x - st.orthoBase;
      if (pullBack >= opt.turnSnapPx && Math.abs(pullBack) >= Math.abs(orthoDelta) * 0.92) {
        changed = snapToDirection('down', now, x, st.extVal);
      } else if (Math.abs(orthoDelta) >= opt.turnSnapPx && Math.abs(stepX) >= Math.abs(stepY) * 0.75) {
        changed = snapToDirection(orthoDelta < 0 ? 'left' : 'right', now, st.orthoBase, y);
      }
    }

    // 2. Fallback anchor-vector hysteresis (handles slow curved slides around the anchor)
    if (!changed) {
      const adx = x - st.anchorX;
      const ady = y - st.anchorY;
      const adist = Math.hypot(adx, ady);
      if (adist >= opt.deadzonePx) {
        const horiz = st.dir === 'left' || st.dir === 'right';
        let candidate = st.dir;
        if (!st.dir) {
          candidate = pickInitialDir(adx, ady);
        } else if (horiz) {
          if (Math.abs(ady) > Math.abs(adx) * opt.axisHysteresis) {
            candidate = ady < 0 ? 'up' : 'down';
          } else if ((st.dir === 'right' && adx < -opt.deadzonePx) || (st.dir === 'left' && adx > opt.deadzonePx)) {
            candidate = adx < 0 ? 'left' : 'right';
          }
        } else {
          if (Math.abs(adx) > Math.abs(ady) * opt.axisHysteresis) {
            candidate = adx < 0 ? 'left' : 'right';
          } else if ((st.dir === 'down' && ady < -opt.deadzonePx) || (st.dir === 'up' && ady > opt.deadzonePx)) {
            candidate = ady < 0 ? 'up' : 'down';
          }
        }
        if (candidate && candidate !== st.dir) {
          changed = snapToDirection(candidate, now);
        }
      }
    }

    clampAnchorToFinger();
    return { engaged: true, dir: st.dir, prevDir: st.prevDir, changed };
  }

  function end(now = 0, cancelled = false) {
    const elapsed = now - st.downAt;
    const wasQuickTap = !cancelled && st.active && !st.engaged && elapsed < opt.quickTapMaxMs;
    const tapX = st.x;
    const tapY = st.y;
    reset();
    return { wasQuickTap, tapX, tapY };
  }

  function reset() {
    st.active = false;
    st.engaged = false;
    st.dir = null;
    st.prevDir = null;
    st.lastDirChangeAt = 0;
  }

  function getVisualState() {
    if (!st.active || !st.engaged) return null;
    return {
      anchorClientX: st.anchorX,
      anchorClientY: st.anchorY,
      fingerClientX: st.x,
      fingerClientY: st.y,
      dir: st.dir,
      radiusPx: opt.anchorRadiusPx
    };
  }

  return {
    state: st,
    begin,
    move,
    end,
    reset,
    getVisualState
  };
}

/**
 * Smart Corridor Turn Buffering (Combo #3):
 * When the player smoothly bends 90deg from `prevDir` -> `wantDir` slightly early before a corner,
 * checks if the immediate tile in `wantDir` is blocked while the next tile along `prevDir` opens
 * cleanly into `wantDir` (with zero bombs, totems, or active water splashes on the buffered corner).
 * Returns `{ outDir, buffered }` where `outDir` is the actual cardinal direction to send this frame.
 */
export function resolveBufferedTurn({
  wantDir,
  prevDir,
  lastDirChangeAt,
  now,
  playerX,
  playerY,
  gridW,
  gridH,
  isSafeWalkable,
  cfg = STEER_DEFAULTS
}) {
  if (!wantDir) return { outDir: null, buffered: false };
  if (!prevDir || !isOrthogonalDirs(prevDir, wantDir)) {
    return { outDir: wantDir, buffered: false };
  }
  const windowMs = cfg.turnBufferWindowMs ?? STEER_DEFAULTS.turnBufferWindowMs;
  if (now - lastDirChangeAt > windowMs) {
    return { outDir: wantDir, buffered: false };
  }

  const tx = Math.max(0, Math.min(gridW - 1, Math.floor(playerX)));
  const ty = Math.max(0, Math.min(gridH - 1, Math.floor(playerY)));
  const wv = DIR_VECTORS[wantDir];
  const pv = DIR_VECTORS[prevDir];

  // If the desired lane directly adjacent to our current tile is ALREADY open,
  // turn immediately (engine corner-assist smoothly centers us into it)!
  if (isSafeWalkable(tx + wv.dx, ty + wv.dy)) {
    return { outDir: wantDir, buffered: false };
  }

  // Otherwise check if 1 step ahead along prevDir opens cleanly into wantDir!
  const nextTx = tx + pv.dx;
  const nextTy = ty + pv.dy;
  const alleyTx = nextTx + wv.dx;
  const alleyTy = nextTy + wv.dy;

  if (!isSafeWalkable(nextTx, nextTy) || !isSafeWalkable(alleyTx, alleyTy)) {
    return { outDir: wantDir, buffered: false };
  }

  // Check distance along prevDir to the center of the turn tile (nextTx + 0.5, nextTy + 0.5)
  const distAlongPrev = pv.dx !== 0
    ? (nextTx + 0.5 - playerX) * pv.dx
    : (nextTy + 0.5 - playerY) * pv.dy;

  const maxDist = cfg.turnBufferMaxDist ?? STEER_DEFAULTS.turnBufferMaxDist;
  const commitEps = cfg.turnCommitEps ?? STEER_DEFAULTS.turnCommitEps;

  // Still approaching the corner tile -> keep gliding along prevDir until aligned!
  if (distAlongPrev > commitEps && distAlongPrev <= maxDist) {
    return { outDir: prevDir, buffered: true };
  }

  return { outDir: wantDir, buffered: false };
}
