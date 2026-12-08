// HOGWARTS BOOM ONLINE — Client LocalStorage Wallet & Character Unlock Store Manager (v16.6)
import {
  GALLEON_PACK_BY_ID,
  normalizeStoreState,
  isCharacterUnlocked,
  purchaseCharacter,
  addGalleons,
  resolvePlayableCharId,
  computeMatchGalleonReward
} from '../shared/store-catalog.mjs?v=16.7';

const STORE_STORAGE_KEY = 'hogwarts_boom_store_v1';

function safeReadStore() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}

function safeWriteStore(state) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(STORE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (_) {
    return false;
  }
}

export function loadStoreState() {
  return normalizeStoreState(safeReadStore());
}

export function saveStoreState(state) {
  const norm = normalizeStoreState(state);
  safeWriteStore(norm);
  return norm;
}

export function isCharUnlocked(charId, state = null) {
  return isCharacterUnlocked(state || loadStoreState(), charId);
}

export function getSafeSelectedCharId(candidateCharId = null, state = null) {
  const st = state || loadStoreState();
  return resolvePlayableCharId(st, candidateCharId || st.selectedCharId);
}

export function saveSelectedCharId(charId) {
  const cur = loadStoreState();
  const safeId = resolvePlayableCharId(cur, charId);
  if (cur.selectedCharId === safeId) return cur;
  return saveStoreState({ ...cur, selectedCharId: safeId });
}

export function buyCharacterInStore(charId) {
  const cur = loadStoreState();
  const res = purchaseCharacter(cur, charId);
  if (res.ok) saveStoreState(res.state);
  return res;
}

export function topUpGalleonPack(packId) {
  const pack = GALLEON_PACK_BY_ID[packId];
  if (!pack) return { ok: false, reason: 'invalid_pack', state: loadStoreState() };
  const cur = loadStoreState();
  const res = addGalleons(cur, pack.galleons);
  if (res.ok) saveStoreState(res.state);
  return { ...res, pack };
}

export function grantMatchGalleonReward(rewardOpts) {
  const reward = computeMatchGalleonReward(rewardOpts);
  const cur = loadStoreState();
  const res = addGalleons(cur, reward.amount);
  if (res.ok) saveStoreState(res.state);
  return {
    amount: res.added,
    label: reward.label,
    state: res.state
  };
}
