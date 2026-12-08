// HOGWARTS BOOM ONLINE — Client LocalStorage Daily Quests & 7-Day Check-In Manager (v17.0)
import {
  CHECKIN_REWARDS,
  getLocalDateKey,
  normalizeQuestState,
  getCheckInStatus,
  claimDailyCheckIn,
  applyQuestProgress,
  claimQuestReward,
  getDailyQuestSummary,
  claimDailyBonusChest,
  countClaimableRewards
} from '../shared/daily-quests.mjs';
import { grantBonusGalleons } from './store-manager.js';

export const QUEST_STORAGE_KEY = 'hogwarts_boom_quests_v1';

function safeReadQuests() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(QUEST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}

function safeWriteQuests(state) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(QUEST_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (_) {
    return false;
  }
}

export function loadQuestState(todayKey = getLocalDateKey()) {
  return normalizeQuestState(safeReadQuests(), todayKey);
}

export function saveQuestState(state, todayKey = getLocalDateKey()) {
  const norm = normalizeQuestState(state, todayKey);
  const ok = safeWriteQuests(norm);
  return { ok, state: norm };
}

export function getQuestDashboardData(todayKey = getLocalDateKey()) {
  const state = loadQuestState(todayKey);
  return {
    state,
    todayKey: state.dateKey,
    rewardsSchedule: CHECKIN_REWARDS,
    checkIn: getCheckInStatus(state, todayKey),
    daily: getDailyQuestSummary(state, todayKey),
    claimableCount: countClaimableRewards(state, todayKey)
  };
}

export function getClaimableQuestCount(todayKey = getLocalDateKey()) {
  return countClaimableRewards(loadQuestState(todayKey), todayKey);
}

export function recordMatchQuestStats(deltas = {}, todayKey = getLocalDateKey()) {
  const cur = loadQuestState(todayKey);
  const res = applyQuestProgress(cur, deltas, todayKey);
  if (res.changed) saveQuestState(res.state, todayKey);
  return {
    changed: res.changed,
    newlyCompleted: res.newlyCompleted,
    state: res.state,
    claimableCount: countClaimableRewards(res.state, todayKey)
  };
}

export function claimTodayCheckIn(todayKey = getLocalDateKey()) {
  const cur = loadQuestState(todayKey);
  const res = claimDailyCheckIn(cur, todayKey);
  if (!res.ok) return res;
  const saved = saveQuestState(res.state, todayKey);
  if (!saved.ok) return { ok: false, reason: 'storage_write_failed', state: cur };
  const walletRes = grantBonusGalleons(res.reward, {
    kind: 'checkin',
    rewardKey: `checkin:${res.state.dateKey}:d${res.day || 1}`
  });
  return {
    ...res,
    storeState: walletRes.state
  };
}

export function claimDailyQuest(questId, todayKey = getLocalDateKey()) {
  const cur = loadQuestState(todayKey);
  const res = claimQuestReward(cur, questId, todayKey);
  if (!res.ok) return res;
  const saved = saveQuestState(res.state, todayKey);
  if (!saved.ok) return { ok: false, reason: 'storage_write_failed', state: cur };
  const walletRes = grantBonusGalleons(res.reward, {
    kind: 'quest',
    rewardKey: `quest:${res.state.dateKey}:${questId}`
  });
  return {
    ...res,
    storeState: walletRes.state
  };
}

export function claimAllClearBonus(todayKey = getLocalDateKey()) {
  let cur = loadQuestState(todayKey);
  const preSummary = getDailyQuestSummary(cur, todayKey);
  if (!preSummary.allCompleted) return { ok: false, reason: 'incomplete', state: cur };
  if (preSummary.bonusClaimed) return { ok: false, reason: 'already_claimed', state: cur };
  // Auto-claim any completed-but-unclaimed daily quests FIRST so their /api/store/claim-reward {kind:'quest'} syncs enqueue FIFO before {kind:'quest_bonus'}!
  for (const item of preSummary.items) {
    if (item.completed && !item.claimed) {
      const qRes = claimDailyQuest(item.id, todayKey);
      if (qRes.ok) cur = qRes.state;
    }
  }
  const res = claimDailyBonusChest(cur, todayKey);
  if (!res.ok) return res;
  const saved = saveQuestState(res.state, todayKey);
  if (!saved.ok) return { ok: false, reason: 'storage_write_failed', state: cur };
  const walletRes = grantBonusGalleons(res.reward, {
    kind: 'quest_bonus',
    rewardKey: `bonus:${res.state.dateKey}`,
    onRejected: () => {
      // Roll back bonusClaimed on server rejection so player is NEVER permanently locked out of the 3/3 chest!
      const latest = loadQuestState(todayKey);
      if (latest.dateKey === res.state.dateKey && latest.bonusClaimed) {
        saveQuestState({ ...latest, bonusClaimed: false }, todayKey);
      }
    }
  });
  return {
    ...res,
    storeState: walletRes.state
  };
}
