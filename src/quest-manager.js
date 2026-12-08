// HOGWARTS BOOM ONLINE — Client LocalStorage Daily Quests & 7-Day Check-In Manager (v16.8)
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
} from '../shared/daily-quests.mjs?v=16.8';
import { grantBonusGalleons } from './store-manager.js?v=16.8';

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
  const norm = normalizeQuestState(safeReadQuests(), todayKey);
  return norm;
}

export function saveQuestState(state, todayKey = getLocalDateKey()) {
  const norm = normalizeQuestState(state, todayKey);
  safeWriteQuests(norm);
  return norm;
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
  saveQuestState(res.state, todayKey);
  const walletRes = grantBonusGalleons(res.reward);
  return {
    ...res,
    storeState: walletRes.state
  };
}

export function claimDailyQuest(questId, todayKey = getLocalDateKey()) {
  const cur = loadQuestState(todayKey);
  const res = claimQuestReward(cur, questId, todayKey);
  if (!res.ok) return res;
  saveQuestState(res.state, todayKey);
  const walletRes = grantBonusGalleons(res.reward);
  return {
    ...res,
    storeState: walletRes.state
  };
}

export function claimAllClearBonus(todayKey = getLocalDateKey()) {
  const cur = loadQuestState(todayKey);
  const res = claimDailyBonusChest(cur, todayKey);
  if (!res.ok) return res;
  saveQuestState(res.state, todayKey);
  const walletRes = grantBonusGalleons(res.reward);
  return {
    ...res,
    storeState: walletRes.state
  };
}
