// HOGWARTS BOOM ONLINE — Daily Quests & 7-Day Hogwarts Check-In Engine (Shared ESM, v16.8)
// Pure, DOM-free module shared by client UI & automated Node tests.
// Uses Temporal.PlainDate when natively available, with deterministic local calendar fallback (no UTC drift).

export const DAILY_BONUS_REWARD = 250;

export const CHECKIN_REWARDS = Object.freeze([
  Object.freeze({ day: 1, galleons: 120, emoji: '✉️', title: 'Thư Nhập Học' }),
  Object.freeze({ day: 2, galleons: 180, emoji: '🍬', title: 'Kẹo Đủ Vị' }),
  Object.freeze({ day: 3, galleons: 240, emoji: '🍺', title: 'Bia Bơ Hogsmeade' }),
  Object.freeze({ day: 4, galleons: 300, emoji: '🗺️', title: 'Bản Đồ Đạo Tặc' }),
  Object.freeze({ day: 5, galleons: 400, emoji: '🧪', title: 'Phúc Lạc Dược' }),
  Object.freeze({ day: 6, galleons: 550, emoji: '🔑', title: 'Chìa Hầm Gringotts' }),
  Object.freeze({ day: 7, galleons: 900, emoji: '👑', title: 'Rương Đại Sảnh', isGrand: true })
]);

// 3 buckets ensure every day's 3 quests stay varied and never overlap in category.
export const DAILY_QUEST_BUCKETS = Object.freeze([
  // Bucket 0: Combat & Spellcraft
  Object.freeze([
    Object.freeze({
      id: 'ko_5',
      metric: 'kills',
      emoji: '💥',
      title: 'Thợ Săn Bóng Nước',
      desc: 'Hạ gục 5 đối thủ hoặc quái vật trong trận',
      target: 5,
      reward: 160,
      accent: '#f97316'
    }),
    Object.freeze({
      id: 'bombs_25',
      metric: 'bombsPlaced',
      emoji: '💧',
      title: 'Bậc Thầy Đặt Bóng',
      desc: 'Đặt tổng cộng 25 quả bóng nước trong các trận đấu',
      target: 25,
      reward: 130,
      accent: '#38bdf8'
    }),
    Object.freeze({
      id: 'ult_3',
      metric: 'ultsCast',
      emoji: '⚡',
      title: 'Pháp Sư Tuyệt Chiêu',
      desc: 'Kích hoạt Tuyệt Chiêu [R] đủ 3 lần',
      target: 3,
      reward: 150,
      accent: '#a855f7'
    })
  ]),
  // Bucket 1: Matches & Victory
  Object.freeze([
    Object.freeze({
      id: 'play_2',
      metric: 'matchesPlayed',
      emoji: '⚔️',
      title: 'Chăm Chỉ Luyện Phép',
      desc: 'Hoàn thành 2 trận đấu ở bất kỳ chế độ nào',
      target: 2,
      reward: 140,
      accent: '#22c55e'
    }),
    Object.freeze({
      id: 'win_1',
      metric: 'wins',
      emoji: '🏆',
      title: 'Hào Quang Chiến Thắng',
      desc: 'Giành 1 chiến thắng (FFA, 2v2, 20P hoặc Săn Trùm)',
      target: 1,
      reward: 200,
      accent: '#facc15'
    }),
    Object.freeze({
      id: 'boss_1',
      metric: 'bossHits',
      emoji: '🐉',
      title: 'Dũng Sĩ Săn Trùm',
      desc: 'Gây sát thương lên Đại Trùm hoặc vượt 1 tầng Boss',
      target: 1,
      reward: 180,
      accent: '#ec4899'
    })
  ]),
  // Bucket 2: Adventure & Survival
  Object.freeze([
    Object.freeze({
      id: 'adv_2',
      metric: 'advClears',
      emoji: '🗺️',
      title: 'Nhà Thám Hiểm 777',
      desc: 'Vượt qua 2 tầng trong chế độ Phiêu Lưu 777',
      target: 2,
      reward: 180,
      accent: '#10b981'
    }),
    Object.freeze({
      id: 'rescue_2',
      metric: 'rescues',
      emoji: '🛡️',
      title: 'Cứu Tinh Hogwarts',
      desc: 'Cứu đồng đội hoặc dùng Kim/Khiên thoát hiểm 2 lần',
      target: 2,
      reward: 160,
      accent: '#0ea5e9'
    })
  ])
]);

export const ALL_DAILY_QUESTS = Object.freeze(DAILY_QUEST_BUCKETS.flat());
const questByIdMap = Object.create(null);
for (const q of ALL_DAILY_QUESTS) questByIdMap[q.id] = q;
export const DAILY_QUEST_BY_ID = Object.freeze(questByIdMap);

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Returns the user's local calendar date key ("YYYY-MM-DD") without UTC drift.
 * Prefers Temporal.Now.plainDateISO() when supported natively.
 */
export function getLocalDateKey(now = null) {
  if (typeof now === 'string' && isValidDateKey(now)) return now;
  if (!now && typeof globalThis.Temporal !== 'undefined' && globalThis.Temporal?.Now?.plainDateISO) {
    try {
      return globalThis.Temporal.Now.plainDateISO().toString();
    } catch (_) {}
  }
  const d = now instanceof Date ? now : new Date();
  if (Number.isNaN(d.getTime())) return '2026-01-01';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function isValidDateKey(key) {
  if (typeof key !== 'string') return false;
  const m = DATE_KEY_RE.exec(key);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const da = Number(m[3]);
  if (mo < 1 || mo > 12 || da < 1 || da > 31) return false;
  const check = new Date(Date.UTC(y, mo - 1, da));
  return check.getUTCFullYear() === y && check.getUTCMonth() === mo - 1 && check.getUTCDate() === da;
}

/**
 * Signed whole calendar days between dateKeyA -> dateKeyB (positive if B is later than A).
 * Uses Temporal.PlainDate when natively available, with exact UTC calendar fallback.
 */
export function diffCalendarDays(dateKeyA, dateKeyB) {
  if (!isValidDateKey(dateKeyA) || !isValidDateKey(dateKeyB)) return NaN;
  if (typeof globalThis.Temporal !== 'undefined' && globalThis.Temporal?.PlainDate?.from) {
    try {
      const a = globalThis.Temporal.PlainDate.from(dateKeyA);
      const b = globalThis.Temporal.PlainDate.from(dateKeyB);
      return a.until(b, { largestUnit: 'days' }).days;
    } catch (_) {}
  }
  const [, y1, m1, d1] = DATE_KEY_RE.exec(dateKeyA).map(Number);
  const [, y2, m2, d2] = DATE_KEY_RE.exec(dateKeyB).map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

function hashDateSeed(dateKey) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * Deterministic 3 daily quests for any calendar dateKey ("YYYY-MM-DD").
 */
export function getDailyQuestsForDate(dateKey) {
  const safeKey = isValidDateKey(dateKey) ? dateKey : getLocalDateKey();
  const seed = hashDateSeed(safeKey);
  return DAILY_QUEST_BUCKETS.map((bucket, idx) => {
    const pick = ((seed >>> (idx * 7)) + idx * 13) % bucket.length;
    return bucket[pick];
  });
}

export function createDefaultQuestState(todayKey = getLocalDateKey()) {
  const safeDate = isValidDateKey(todayKey) ? todayKey : getLocalDateKey();
  const defs = getDailyQuestsForDate(safeDate);
  return {
    version: 1,
    dateKey: safeDate,
    quests: defs.map((q) => ({
      id: q.id,
      progress: 0,
      claimed: false
    })),
    bonusClaimed: false,
    checkIn: {
      lastClaimDate: null,
      cycleDay: 0, // 0..7 claimed in current cycle
      streak: 0,
      cyclesCompleted: 0,
      totalCheckIns: 0
    }
  };
}

export function normalizeQuestState(raw, todayKey = getLocalDateKey()) {
  const safeToday = isValidDateKey(todayKey) ? todayKey : getLocalDateKey();
  const base = createDefaultQuestState(safeToday);
  if (!raw || typeof raw !== 'object') return base;

  const rawCheck = raw.checkIn && typeof raw.checkIn === 'object' ? raw.checkIn : {};
  const lastClaimDate = isValidDateKey(rawCheck.lastClaimDate) ? rawCheck.lastClaimDate : null;
  const cycleDay = Math.max(0, Math.min(7, Math.trunc(Number(rawCheck.cycleDay) || 0)));
  const streak = Math.max(0, Math.trunc(Number(rawCheck.streak) || 0));
  const cyclesCompleted = Math.max(0, Math.trunc(Number(rawCheck.cyclesCompleted) || 0));
  const totalCheckIns = Math.max(0, Math.trunc(Number(rawCheck.totalCheckIns) || 0));

  const checkIn = {
    lastClaimDate,
    cycleDay,
    streak,
    cyclesCompleted,
    totalCheckIns
  };

  // Same calendar day: preserve existing quest progress & claims
  if (raw.dateKey === safeToday && Array.isArray(raw.quests)) {
    const defs = getDailyQuestsForDate(safeToday);
    const prevById = new Map();
    for (const item of raw.quests) {
      if (item && typeof item.id === 'string') prevById.set(item.id, item);
    }
    const quests = defs.map((def) => {
      const prev = prevById.get(def.id);
      const progress = Math.max(0, Math.min(def.target, Math.trunc(Number(prev?.progress) || 0)));
      const claimed = Boolean(prev?.claimed && progress >= def.target);
      return { id: def.id, progress, claimed };
    });
    const allCompleted = quests.every((q) => {
      const def = DAILY_QUEST_BY_ID[q.id];
      return def && q.progress >= def.target;
    });
    return {
      version: 1,
      dateKey: safeToday,
      quests,
      bonusClaimed: Boolean(raw.bonusClaimed && allCompleted),
      checkIn
    };
  }

  // New day: fresh 3 daily quests, check-in streak preserved!
  return {
    ...base,
    checkIn
  };
}

/**
 * Computes today's 7-day check-in display state without mutating state.
 */
export function getCheckInStatus(questState, todayKey = getLocalDateKey()) {
  const safeToday = isValidDateKey(todayKey) ? todayKey : getLocalDateKey();
  const state = normalizeQuestState(questState, safeToday);
  const { lastClaimDate, cycleDay, streak, cyclesCompleted, totalCheckIns } = state.checkIn;

  if (!lastClaimDate) {
    return {
      canClaimToday: true,
      claimedToday: false,
      nextDay: 1,
      claimedDaysInCycle: 0,
      streak: 0,
      cyclesCompleted,
      totalCheckIns,
      todayReward: CHECKIN_REWARDS[0]
    };
  }

  const gap = diffCalendarDays(lastClaimDate, safeToday);
  if (gap < 0) {
    // Clock rollback or westward travel across International Date Line:
    // Refuse duplicate claim AND preserve the user's real streak without wiping it!
    return {
      canClaimToday: false,
      claimedToday: true,
      clockRollback: true,
      nextDay: cycleDay >= 7 ? 1 : cycleDay + 1,
      claimedDaysInCycle: cycleDay,
      streak,
      cyclesCompleted,
      totalCheckIns,
      todayReward: CHECKIN_REWARDS[Math.max(0, Math.min(6, cycleDay - 1))]
    };
  }
  if (gap === 0) {
    return {
      canClaimToday: false,
      claimedToday: true,
      nextDay: cycleDay >= 7 ? 1 : cycleDay + 1,
      claimedDaysInCycle: cycleDay,
      streak,
      cyclesCompleted,
      totalCheckIns,
      todayReward: CHECKIN_REWARDS[Math.max(0, Math.min(6, cycleDay - 1))]
    };
  }

  if (gap === 1) {
    // Consecutive day! If previous day completed Day 7, start a fresh Cycle on Day 1.
    const nextDay = cycleDay >= 7 ? 1 : cycleDay + 1;
    const claimedDaysInCycle = cycleDay >= 7 ? 0 : cycleDay;
    return {
      canClaimToday: true,
      claimedToday: false,
      nextDay,
      claimedDaysInCycle,
      streak,
      cyclesCompleted,
      totalCheckIns,
      todayReward: CHECKIN_REWARDS[nextDay - 1]
    };
  }

  // Missed >= 1 day (gap > 1): gracefully reset to Day 1.
  return {
    canClaimToday: true,
    claimedToday: false,
    nextDay: 1,
    claimedDaysInCycle: 0,
    streak: 0,
    cyclesCompleted,
    totalCheckIns,
    todayReward: CHECKIN_REWARDS[0]
  };
}

export function claimDailyCheckIn(questState, todayKey = getLocalDateKey()) {
  const safeToday = isValidDateKey(todayKey) ? todayKey : getLocalDateKey();
  const state = normalizeQuestState(questState, safeToday);
  const status = getCheckInStatus(state, safeToday);
  if (!status.canClaimToday) {
    return { ok: false, reason: status.clockRollback ? 'clock_rollback' : 'already_claimed_today', state, status };
  }

  const day = status.nextDay;
  const rewardDef = CHECKIN_REWARDS[day - 1];
  const gap = state.checkIn.lastClaimDate ? diffCalendarDays(state.checkIn.lastClaimDate, safeToday) : NaN;
  const nextStreak = gap === 1 ? state.checkIn.streak + 1 : 1;
  const nextCycles = state.checkIn.cyclesCompleted + (day === 7 ? 1 : 0);

  const nextState = normalizeQuestState(
    {
      ...state,
      checkIn: {
        lastClaimDate: safeToday,
        cycleDay: day,
        streak: nextStreak,
        cyclesCompleted: nextCycles,
        totalCheckIns: state.checkIn.totalCheckIns + 1
      }
    },
    safeToday
  );

  return {
    ok: true,
    day,
    reward: rewardDef.galleons,
    rewardDef,
    streak: nextStreak,
    state: nextState
  };
}

/**
 * Applies gameplay telemetry deltas to today's 3 active daily quests.
 */
export function applyQuestProgress(questState, deltas = {}, todayKey = getLocalDateKey()) {
  const safeToday = isValidDateKey(todayKey) ? todayKey : getLocalDateKey();
  const state = normalizeQuestState(questState, safeToday);
  const newlyCompleted = [];
  let changed = false;

  const nextQuests = state.quests.map((q) => {
    const def = DAILY_QUEST_BY_ID[q.id];
    if (!def) return q;
    const rawDelta = Number(deltas[def.metric] || 0);
    const inc = Number.isFinite(rawDelta) ? Math.max(0, Math.trunc(rawDelta)) : 0;
    if (inc <= 0 || q.progress >= def.target) return q;
    const nextProgress = Math.min(def.target, q.progress + inc);
    if (nextProgress !== q.progress) {
      changed = true;
      if (q.progress < def.target && nextProgress >= def.target) {
        newlyCompleted.push(def);
      }
      return { ...q, progress: nextProgress };
    }
    return q;
  });

  if (!changed) return { changed: false, newlyCompleted: [], state };
  const nextState = normalizeQuestState({ ...state, quests: nextQuests }, safeToday);
  return { changed: true, newlyCompleted, state: nextState };
}

export function claimQuestReward(questState, questId, todayKey = getLocalDateKey()) {
  const safeToday = isValidDateKey(todayKey) ? todayKey : getLocalDateKey();
  const state = normalizeQuestState(questState, safeToday);
  const def = DAILY_QUEST_BY_ID[questId];
  const idx = state.quests.findIndex((q) => q.id === questId);
  if (!def || idx < 0) return { ok: false, reason: 'invalid_quest', state };

  const entry = state.quests[idx];
  if (entry.claimed) return { ok: false, reason: 'already_claimed', state, quest: def };
  if (entry.progress < def.target) return { ok: false, reason: 'incomplete', state, quest: def };

  const nextQuests = state.quests.map((q, i) => (i === idx ? { ...q, claimed: true } : q));
  const nextState = normalizeQuestState({ ...state, quests: nextQuests }, safeToday);
  return {
    ok: true,
    questId,
    quest: def,
    reward: def.reward,
    state: nextState
  };
}

export function getDailyQuestSummary(questState, todayKey = getLocalDateKey()) {
  const safeToday = isValidDateKey(todayKey) ? todayKey : getLocalDateKey();
  const state = normalizeQuestState(questState, safeToday);
  const items = state.quests.map((entry) => {
    const def = DAILY_QUEST_BY_ID[entry.id];
    const completed = Boolean(def && entry.progress >= def.target);
    return {
      ...def,
      progress: entry.progress,
      claimed: entry.claimed,
      completed,
      canClaim: completed && !entry.claimed
    };
  });
  const completedCount = items.filter((q) => q.completed).length;
  const allCompleted = items.length > 0 && completedCount === items.length;
  const canClaimBonus = allCompleted && !state.bonusClaimed;
  return {
    dateKey: state.dateKey,
    items,
    completedCount,
    totalCount: items.length,
    allCompleted,
    bonusClaimed: state.bonusClaimed,
    canClaimBonus,
    bonusReward: DAILY_BONUS_REWARD
  };
}

export function claimDailyBonusChest(questState, todayKey = getLocalDateKey()) {
  const safeToday = isValidDateKey(todayKey) ? todayKey : getLocalDateKey();
  const state = normalizeQuestState(questState, safeToday);
  const summary = getDailyQuestSummary(state, safeToday);
  if (summary.bonusClaimed) return { ok: false, reason: 'already_claimed', state };
  if (!summary.allCompleted) return { ok: false, reason: 'incomplete', state };

  const nextState = normalizeQuestState({ ...state, bonusClaimed: true }, safeToday);
  return {
    ok: true,
    reward: DAILY_BONUS_REWARD,
    state: nextState
  };
}

export function countClaimableRewards(questState, todayKey = getLocalDateKey()) {
  const safeToday = isValidDateKey(todayKey) ? todayKey : getLocalDateKey();
  const state = normalizeQuestState(questState, safeToday);
  const checkIn = getCheckInStatus(state, safeToday);
  const summary = getDailyQuestSummary(state, safeToday);
  let count = 0;
  if (checkIn.canClaimToday) count += 1;
  for (const q of summary.items) {
    if (q.canClaim) count += 1;
  }
  if (summary.canClaimBonus) count += 1;
  return count;
}
