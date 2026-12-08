// HOGWARTS BOOM ONLINE — Client LocalStorage Wallet, Wizards & Cosmetics Store Manager (v16.8)
import {
  GALLEON_PACK_BY_ID,
  BALLOON_SKIN_BY_ID,
  TRAIL_SKIN_BY_ID,
  normalizeStoreState,
  isCharacterUnlocked,
  isBalloonUnlocked,
  isTrailUnlocked,
  purchaseCharacter,
  purchaseBalloonSkin,
  purchaseTrailSkin,
  addGalleons,
  resolvePlayableCharId,
  resolveEquippedBalloonId,
  resolveEquippedTrailId,
  computeMatchGalleonReward
} from '../shared/store-catalog.mjs?v=16.8';

export const STORE_STORAGE_KEY = 'hogwarts_boom_store_v1';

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

export function isBalloonSkinUnlocked(skinId, state = null) {
  return isBalloonUnlocked(state || loadStoreState(), skinId);
}

export function isTrailSkinUnlocked(trailId, state = null) {
  return isTrailUnlocked(state || loadStoreState(), trailId);
}

export function getSafeSelectedCharId(candidateCharId = null, state = null) {
  const st = state || loadStoreState();
  return resolvePlayableCharId(st, candidateCharId || st.selectedCharId);
}

export function getEquippedCosmetics(state = null) {
  const st = state || loadStoreState();
  const balloonId = resolveEquippedBalloonId(st, st.selectedBalloonId);
  const trailId = resolveEquippedTrailId(st, st.selectedTrailId);
  return {
    balloonId,
    trailId,
    balloon: BALLOON_SKIN_BY_ID[balloonId] || BALLOON_SKIN_BY_ID.classic,
    trail: TRAIL_SKIN_BY_ID[trailId] || TRAIL_SKIN_BY_ID.none
  };
}

export function saveSelectedCharId(charId) {
  const cur = loadStoreState();
  const safeId = resolvePlayableCharId(cur, charId);
  if (cur.selectedCharId === safeId) return cur;
  return saveStoreState({ ...cur, selectedCharId: safeId });
}

export function saveSelectedBalloonId(skinId) {
  const cur = loadStoreState();
  const safeId = resolveEquippedBalloonId(cur, skinId);
  if (cur.selectedBalloonId === safeId) return cur;
  return saveStoreState({ ...cur, selectedBalloonId: safeId });
}

export function saveSelectedTrailId(trailId) {
  const cur = loadStoreState();
  const safeId = resolveEquippedTrailId(cur, trailId);
  if (cur.selectedTrailId === safeId) return cur;
  return saveStoreState({ ...cur, selectedTrailId: safeId });
}

export function buyCharacterInStore(charId) {
  const cur = loadStoreState();
  const res = purchaseCharacter(cur, charId);
  if (res.ok) saveStoreState(res.state);
  return res;
}

export function buyBalloonSkinInStore(skinId) {
  const cur = loadStoreState();
  const res = purchaseBalloonSkin(cur, skinId);
  if (res.ok) saveStoreState(res.state);
  return res;
}

export function buyTrailSkinInStore(trailId) {
  const cur = loadStoreState();
  const res = purchaseTrailSkin(cur, trailId);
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

export function grantBonusGalleons(amount) {
  const cur = loadStoreState();
  const res = addGalleons(cur, amount);
  if (res.ok) saveStoreState(res.state);
  return res;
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
