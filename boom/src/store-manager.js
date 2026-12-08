// HOGWARTS BOOM ONLINE — Client LocalStorage Wallet, Wizards & Cosmetics Store Manager (v17.0)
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
} from '../shared/store-catalog.mjs';

export const STORE_STORAGE_KEY = 'hogwarts_boom_store_v1';
const STORE_TOKEN_KEY = 'hogwarts_boom_store_token_v1';

export function getStoreToken() {
  try {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem(STORE_TOKEN_KEY) || '';
  } catch (_) {
    return '';
  }
}

export function saveStoreToken(token) {
  try {
    if (typeof localStorage === 'undefined' || typeof token !== 'string') return;
    localStorage.setItem(STORE_TOKEN_KEY, token);
  } catch (_) {}
}

// FIFO serialized server Store Entitlement sync queue:
// - Uses keepalive: true and exposes waitForStoreSync() so navigations / Online room joins wait for updated storeToken!
// - Auto-refreshes stale/rotated server storeToken on HTTP 401 and retries once seamlessly!
let storeSyncQueue = Promise.resolve(null);

export function waitForStoreSync(timeoutMs = 2200) {
  const pending = storeSyncQueue;
  if (!timeoutMs || timeoutMs <= 0) return pending.catch(() => null);
  return Promise.race([
    pending.catch(() => null),
    new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs))
  ]);
}

async function fetchFreshStoreSessionToken() {
  const sRes = await fetch('/api/store/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({})
  });
  if (!sRes.ok) return '';
  const sData = await sRes.json();
  if (sData?.storeToken) {
    saveStoreToken(sData.storeToken);
    return sData.storeToken;
  }
  return '';
}

export function enqueueStoreSync(endpoint, body = {}) {
  const task = async () => {
    if (typeof fetch !== 'function' || typeof window === 'undefined') return null;
    try {
      let token = getStoreToken();
      if (!token && endpoint !== '/api/store/session') {
        token = await fetchFreshStoreSessionToken();
      }
      let res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({ ...body, storeToken: token || undefined })
      });
      let data = null;
      try { data = await res.json(); } catch (_) {}
      // Recover automatically on BOTH HTTP 401 AND evicted/post-restart 409 (stale_store_token with no replacement token!)
      const isEvicted409 = res.status === 409 && data?.reason === 'stale_store_token' && !data?.storeToken;
      if ((res.status === 401 || isEvicted409) && endpoint !== '/api/store/session') {
        const refreshed = await fetchFreshStoreSessionToken();
        if (refreshed) {
          res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            keepalive: true,
            body: JSON.stringify({ ...body, storeToken: refreshed })
          });
          data = null;
          try { data = await res.json(); } catch (_) {}
        }
      }
      if (!res.ok) {
        if (data?.storeToken) saveStoreToken(data.storeToken);
        return {
          ok: false,
          status: res.status,
          reason: data?.reason || '',
          error: data?.error || '',
          state: data?.state || null
        };
      }
      if (data?.storeToken) saveStoreToken(data.storeToken);
      return data;
    } catch (_) {
      return null;
    }
  };
  const next = storeSyncQueue.then(task, task);
  storeSyncQueue = next.catch(() => null);
  return next;
}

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

export function reconcileServerStoreState(srvState, overrides = null) {
  const local = loadStoreState();
  const next = normalizeStoreState(srvState);
  // Preserve player's locally equipped wizard/balloon/trail whenever still owned in server truth (unless explicitly overridden by a fresh buy)!
  const wantedChar = overrides?.selectedCharId ?? local.selectedCharId;
  const wantedBalloon = overrides?.selectedBalloonId ?? local.selectedBalloonId;
  const wantedTrail = overrides?.selectedTrailId ?? local.selectedTrailId;
  return saveStoreState({
    ...next,
    selectedCharId: isCharacterUnlocked(next, wantedChar) ? wantedChar : next.selectedCharId,
    selectedBalloonId: isBalloonUnlocked(next, wantedBalloon) ? wantedBalloon : next.selectedBalloonId,
    selectedTrailId: isTrailUnlocked(next, wantedTrail) ? wantedTrail : next.selectedTrailId
  });
}

function rollbackOptimisticGalleons(delta) {
  const latest = loadStoreState();
  const amt = Math.max(0, Math.trunc(Number(delta) || 0));
  return saveStoreState({
    ...latest,
    galleons: Math.max(0, (latest.galleons || 0) - amt)
  });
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

function dispatchStoreReconciled(state, extra = {}) {
  try {
    if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('hogwarts:store-reconciled', { detail: { state, ...extra } }));
    }
  } catch (_) {}
}

export function grantBonusGalleons(amount, rewardMeta = null) {
  const cur = loadStoreState();
  const res = addGalleons(cur, amount);
  if (res.ok) {
    saveStoreState(res.state);
    if (res.added > 0 && rewardMeta && rewardMeta.kind && rewardMeta.rewardKey) {
      enqueueStoreSync('/api/store/claim-reward', {
        kind: rewardMeta.kind,
        amount: res.added,
        rewardKey: rewardMeta.rewardKey
      }).then((srv) => {
        if (!srv || srv.status === 404 || srv.status === 405) return; // Static hosting fallback
        if (srv.ok && srv.state) {
          const synced = reconcileServerStoreState(srv.state);
          dispatchStoreReconciled(synced, { kind: rewardMeta.kind, synced: true });
        } else if (!srv.ok) {
          const reconciled = srv.state ? reconcileServerStoreState(srv.state) : rollbackOptimisticGalleons(res.added);
          if (typeof rewardMeta.onRejected === 'function') {
            try { rewardMeta.onRejected(srv); } catch (_) {}
          }
          dispatchStoreReconciled(reconciled, { kind: rewardMeta.kind, rejected: true, status: srv.status, error: srv.error });
        }
      }).catch(() => {});
    }
  }
  return res;
}

export function grantMatchGalleonReward(rewardOpts, onlineAuth = null) {
  const reward = computeMatchGalleonReward(rewardOpts);
  const cur = loadStoreState();
  const res = addGalleons(cur, reward.amount);
  if (res.ok) {
    saveStoreState(res.state);
    if (onlineAuth && onlineAuth.code && onlineAuth.id && onlineAuth.token) {
      // Server-authoritative Online Match Reward Claim (zero client-amount trust; works even when ALLOW_DEMO_TOPUP=0!)
      // NOTE: An online match ALWAYS runs against a live server — HTTP 404 (!pending) is an authoritative rejection, NOT static hosting!
      enqueueStoreSync('/api/boom/claim-match-reward', {
        code: onlineAuth.code,
        id: onlineAuth.id,
        token: onlineAuth.token
      }).then((srv) => {
        if (!srv) return;
        if (srv.ok && srv.state) {
          const synced = reconcileServerStoreState(srv.state);
          dispatchStoreReconciled(synced, { kind: 'online_match', added: srv.added, label: srv.label, synced: true });
        } else if (!srv.ok) {
          // ALWAYS reconcile back to server truth (or subtract exact optimistic delta if srv.state is absent, including HTTP 404!)
          const reconciled = srv.state ? reconcileServerStoreState(srv.state) : rollbackOptimisticGalleons(res.added);
          dispatchStoreReconciled(reconciled, { kind: 'online_match', rejected: true, status: srv.status, error: srv.error });
        }
      }).catch(() => {});
    } else if (res.added > 0) {
      const rewardKey = `match:${rewardOpts?.mode || 'ffa'}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
      enqueueStoreSync('/api/store/claim-reward', {
        kind: 'match',
        amount: res.added,
        rewardKey
      }).then((srv) => {
        if (!srv || srv.status === 404 || srv.status === 405) return; // Static hosting fallback
        if (srv.ok && srv.state) {
          const synced = reconcileServerStoreState(srv.state);
          dispatchStoreReconciled(synced, { kind: 'match', synced: true });
        } else if (!srv.ok) {
          const reconciled = srv.state ? reconcileServerStoreState(srv.state) : rollbackOptimisticGalleons(res.added);
          dispatchStoreReconciled(reconciled, { kind: 'match', rejected: true, status: srv.status, error: srv.error });
        }
      }).catch(() => {});
    }
  }
  return {
    amount: res.added,
    label: reward.label,
    state: res.state
  };
}
