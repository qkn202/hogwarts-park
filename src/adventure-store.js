// HOGWARTS BOOM ONLINE — Single Player Adventure (777 Stages) LocalStorage Progression & Run Manager
import {
  ADVENTURE_TOTAL_STAGES,
  ADVENTURE_DEFAULT_LIVES,
  ADVENTURE_MAX_LIVES,
  ADVENTURE_BUFFS,
  ADVENTURE_BUFF_BY_ID,
  makeEmptyCarryStats,
  extractNextCarryStats
} from '../shared/adventure-data.mjs?v=15.1';

const STORAGE_KEY = 'hogwarts_boom_adventure_v1';

function safeReadStorage() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}

function safeWriteStorage(data) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (_) {
    return false;
  }
}

function defaultState() {
  return {
    version: 1,
    maxUnlockedStage: 1,
    sandboxUnlock: false,
    stageStars: {},
    bestScores: {},
    activeRun: null
  };
}

export function loadAdventureProgress() {
  const saved = safeReadStorage();
  const base = defaultState();
  if (!saved) return base;

  const maxUnlocked = Math.max(
    1,
    Math.min(ADVENTURE_TOTAL_STAGES, Math.trunc(Number(saved.maxUnlockedStage) || 1))
  );

  const stageStars = {};
  if (saved.stageStars && typeof saved.stageStars === 'object') {
    for (const [k, v] of Object.entries(saved.stageStars)) {
      const s = Math.trunc(Number(k));
      const stars = Math.trunc(Number(v));
      if (s >= 1 && s <= ADVENTURE_TOTAL_STAGES && stars >= 1 && stars <= 3) {
        stageStars[s] = stars;
      }
    }
  }

  const bestScores = {};
  if (saved.bestScores && typeof saved.bestScores === 'object') {
    for (const [k, v] of Object.entries(saved.bestScores)) {
      const s = Math.trunc(Number(k));
      const sc = Math.trunc(Number(v));
      if (s >= 1 && s <= ADVENTURE_TOTAL_STAGES && sc > 0) {
        bestScores[s] = sc;
      }
    }
  }

  let activeRun = null;
  if (saved.activeRun && typeof saved.activeRun === 'object') {
    const curStage = Math.max(1, Math.min(ADVENTURE_TOTAL_STAGES, Math.trunc(Number(saved.activeRun.currentStage) || 1)));
    const maxLives = Math.max(1, Math.min(ADVENTURE_MAX_LIVES, Math.trunc(Number(saved.activeRun.maxLives) || ADVENTURE_DEFAULT_LIVES)));
    const lives = Math.max(1, Math.min(maxLives, Math.trunc(Number(saved.activeRun.lives) || maxLives)));
    activeRun = {
      charId: typeof saved.activeRun.charId === 'string' ? saved.activeRun.charId : 'harry',
      currentStage: curStage,
      lives,
      maxLives,
      score: Math.max(0, Math.trunc(Number(saved.activeRun.score) || 0)),
      carryStats: { ...makeEmptyCarryStats(), ...(saved.activeRun.carryStats || {}) },
      buffs: Array.isArray(saved.activeRun.buffs)
        ? saved.activeRun.buffs.filter((id) => Object.hasOwn(ADVENTURE_BUFF_BY_ID, id))
        : []
    };
  }

  return {
    version: 1,
    maxUnlockedStage: maxUnlocked,
    sandboxUnlock: Boolean(saved.sandboxUnlock),
    stageStars,
    bestScores,
    activeRun
  };
}

export function saveAdventureProgress(state) {
  safeWriteStorage(state);
  return state;
}

export function getTotalStars(state) {
  if (!state || !state.stageStars) return 0;
  let total = 0;
  for (const v of Object.values(state.stageStars)) {
    total += Number(v) || 0;
  }
  return total;
}

export function getClearedCount(state) {
  if (!state || !state.stageStars) return 0;
  return Object.keys(state.stageStars).length;
}

export function setSandboxUnlock(enabled) {
  const state = loadAdventureProgress();
  state.sandboxUnlock = Boolean(enabled);
  return saveAdventureProgress(state);
}

export function isStageUnlocked(state, stageNum) {
  const s = Math.max(1, Math.min(ADVENTURE_TOTAL_STAGES, Math.trunc(Number(stageNum) || 1)));
  if (!state) return s === 1;
  return Boolean(state.sandboxUnlock) || s <= (state.maxUnlockedStage || 1);
}

export function startNewAdventureRun(charId, startStage = 1) {
  const state = loadAdventureProgress();
  const stage = Math.max(1, Math.min(ADVENTURE_TOTAL_STAGES, Math.trunc(Number(startStage) || 1)));
  state.activeRun = {
    charId: charId || 'harry',
    currentStage: stage,
    lives: ADVENTURE_DEFAULT_LIVES,
    maxLives: ADVENTURE_DEFAULT_LIVES,
    score: 0,
    carryStats: makeEmptyCarryStats(),
    buffs: []
  };
  return saveAdventureProgress(state);
}

export function recordAdventureClear(stageNum, starsEarned, stageScore, totalRunScore) {
  const state = loadAdventureProgress();
  const s = Math.max(1, Math.min(ADVENTURE_TOTAL_STAGES, Math.trunc(Number(stageNum) || 1)));
  const stars = Math.max(1, Math.min(3, Math.trunc(Number(starsEarned) || 1)));
  const prevStars = state.stageStars[s] || 0;
  if (stars > prevStars) state.stageStars[s] = stars;

  const prevBest = state.bestScores[s] || 0;
  const scoreVal = Math.max(0, Math.trunc(Number(stageScore) || 0));
  if (scoreVal > prevBest) state.bestScores[s] = scoreVal;

  if (s >= state.maxUnlockedStage && s < ADVENTURE_TOTAL_STAGES) {
    state.maxUnlockedStage = s + 1;
  }
  if (state.activeRun) {
    state.activeRun.score = Math.max(0, Math.trunc(Number(totalRunScore) || state.activeRun.score || 0));
  }
  return saveAdventureProgress(state);
}

export function advanceRunAfterClear(nextStage, buffId, livePlayer, remainingLives, maxLives, totalScore) {
  const state = loadAdventureProgress();
  const run = state.activeRun || {
    charId: livePlayer?.charId || 'harry',
    currentStage: nextStage,
    lives: ADVENTURE_DEFAULT_LIVES,
    maxLives: ADVENTURE_DEFAULT_LIVES,
    score: 0,
    carryStats: makeEmptyCarryStats(),
    buffs: []
  };

  let nextMaxLives = Math.max(ADVENTURE_DEFAULT_LIVES, Math.min(ADVENTURE_MAX_LIVES, maxLives || run.maxLives || ADVENTURE_DEFAULT_LIVES));
  let nextLives = Math.max(1, Math.min(nextMaxLives, remainingLives || run.lives || ADVENTURE_DEFAULT_LIVES));

  if (buffId === 'heal_heart') {
    if (nextLives < nextMaxLives) {
      nextLives += 1;
    } else if (nextMaxLives < ADVENTURE_MAX_LIVES) {
      nextMaxLives += 1;
      nextLives = nextMaxLives;
    }
  }

  run.charId = livePlayer?.charId || run.charId;
  run.currentStage = Math.max(1, Math.min(ADVENTURE_TOTAL_STAGES, Math.trunc(Number(nextStage) || 1)));
  run.lives = nextLives;
  run.maxLives = nextMaxLives;
  run.score = Math.max(0, Math.trunc(Number(totalScore) || 0));
  run.carryStats = extractNextCarryStats(run.carryStats, livePlayer || { charId: run.charId }, buffId);
  if (buffId && Object.hasOwn(ADVENTURE_BUFF_BY_ID, buffId)) {
    run.buffs = [...(run.buffs || []), buffId].slice(-18);
  }

  state.activeRun = run;
  return saveAdventureProgress(state);
}

export function restoreRunLivesForRetry(stageNum) {
  const state = loadAdventureProgress();
  if (!state.activeRun) return state;
  const maxL = Math.max(ADVENTURE_DEFAULT_LIVES, Math.min(ADVENTURE_MAX_LIVES, state.activeRun.maxLives || ADVENTURE_DEFAULT_LIVES));
  state.activeRun.lives = maxL;
  state.activeRun.currentStage = Math.max(1, Math.min(ADVENTURE_TOTAL_STAGES, Math.trunc(Number(stageNum) || state.activeRun.currentStage)));
  return saveAdventureProgress(state);
}

/**
 * Roll 3 distinct, eligible Hogwarts Blessing Buff cards after clearing a stage.
 * Guarantees helpful variety (prioritizes Heart Potion if player is missing lives!).
 */
export function rollBuffChoices(activeRun, stageNum, lives, maxLives) {
  const counts = Object.create(null);
  for (const id of activeRun?.buffs || []) {
    counts[id] = (counts[id] || 0) + 1;
  }

  const eligible = ADVENTURE_BUFFS.filter((b) => {
    const have = counts[b.id] || 0;
    if (have >= b.maxStacks) return false;
    if (b.id === 'golden_kick' && activeRun?.carryStats?.kick) return false;
    if (b.id === 'leviosa_glove' && activeRun?.carryStats?.canThrow) return false;
    if (b.id === 'protego_start' && (activeRun?.carryStats?.startShield || 0) >= 2) return false;
    if (b.id === 'heal_heart' && lives >= ADVENTURE_MAX_LIVES && maxLives >= ADVENTURE_MAX_LIVES) return false;
    return true;
  });

  const pool = eligible.length >= 3 ? [...eligible] : [...ADVENTURE_BUFFS];
  const chosen = [];

  // If injured, guarantee Heart Potion as 1 of the 3 options!
  if (lives < maxLives) {
    const hIdx = pool.findIndex((b) => b.id === 'heal_heart');
    if (hIdx >= 0) {
      chosen.push(pool.splice(hIdx, 1)[0]);
    }
  }

  // Deterministic-flavored shuffle mixed with current stage & run length
  let seed = ((stageNum * 73856093) ^ ((activeRun?.buffs?.length || 0) * 19349663) ^ Date.now()) >>> 0;
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  while (chosen.length < 3 && pool.length > 0) {
    const idx = Math.floor(nextRand() * pool.length);
    chosen.push(pool.splice(idx, 1)[0]);
  }
  return chosen;
}
