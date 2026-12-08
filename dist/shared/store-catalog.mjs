// HOGWARTS BOOM ONLINE — Character Unlock Economy & Diagon Alley Store Catalog (Shared ESM, v16.6)
// Pure, DOM-free module shared by client UI & automated Node tests.
import { CHARACTERS, CHAR_BY_ID } from './catalog.mjs?v=15.1';

// Exactly 4 starter characters free & selectable at game start: Harry, Hermione, Ron, Dobby (Gia tinh)
export const STARTER_CHAR_IDS = Object.freeze(['harry', 'hermione', 'ron', 'dobby']);
export const STARTER_CHAR_SET = new Set(STARTER_CHAR_IDS);
export const STARTING_GALLEONS = 500;

export const RARITY_META = Object.freeze({
  starter: Object.freeze({ id: 'starter', label: 'Khởi Đầu', color: '#22c55e', order: 0 }),
  rare: Object.freeze({ id: 'rare', label: 'Hiếm', color: '#38bdf8', order: 1 }),
  epic: Object.freeze({ id: 'epic', label: 'Sử Thi', color: '#a855f7', order: 2 }),
  legendary: Object.freeze({ id: 'legendary', label: 'Huyền Thoại', color: '#facc15', order: 3 })
});

// Explicit Store pricing & rarity tiers for all 20 Hogwarts wizards
const RAW_OFFERS = Object.freeze({
  // 4 Free Starters
  harry: { price: 0, rarity: 'starter', badge: 'Miễn Phí' },
  hermione: { price: 0, rarity: 'starter', badge: 'Miễn Phí' },
  ron: { price: 0, rarity: 'starter', badge: 'Miễn Phí' },
  dobby: { price: 0, rarity: 'starter', badge: 'Miễn Phí' },
  // 5 Rare (600 - 800 Galleons)
  neville: { price: 600, rarity: 'rare', badge: 'Bền Bỉ' },
  ginny: { price: 700, rarity: 'rare', badge: 'Tốc Độ' },
  cho: { price: 750, rarity: 'rare', badge: 'Phi Tiêu ×2' },
  cedric: { price: 800, rarity: 'rare', badge: 'Quán Quân' },
  draco: { price: 800, rarity: 'rare', badge: 'Siêu Tốc 7' },
  // 7 Epic (1,000 - 1,400 Galleons)
  luna: { price: 1000, rarity: 'epic', badge: 'Kim + Tiêu' },
  fred: { price: 1100, rarity: 'epic', badge: '9 Bóng' },
  george: { price: 1100, rarity: 'epic', badge: 'Đá Bom' },
  hagrid: { price: 1200, rarity: 'epic', badge: 'Tia Cực Đại 9' },
  tonks: { price: 1250, rarity: 'epic', badge: 'Thần Sáng' },
  newt: { price: 1300, rarity: 'epic', badge: 'Độn Thổ' },
  sirius: { price: 1400, rarity: 'epic', badge: 'Xung Kích' },
  // 4 Legendary (1,800 - 2,500 Galleons)
  mcgonagall: { price: 1800, rarity: 'legendary', badge: 'Giáo Sư' },
  snape: { price: 2000, rarity: 'legendary', badge: 'Độc Dược' },
  bellatrix: { price: 2200, rarity: 'legendary', badge: 'Hỏa Lực 3' },
  dumbledore: { price: 2500, rarity: 'legendary', badge: 'Đũa Cơm Nguội' }
});

export const STORE_CHARACTER_OFFERS = Object.freeze(
  CHARACTERS.map((c) => {
    const meta = RAW_OFFERS[c.id] || { price: 1000, rarity: 'epic', badge: 'Phù Thủy' };
    const isStarter = STARTER_CHAR_SET.has(c.id);
    return Object.freeze({
      charId: c.id,
      price: isStarter ? 0 : meta.price,
      rarity: isStarter ? 'starter' : meta.rarity,
      badge: isStarter ? 'Miễn Phí' : meta.badge,
      isStarter
    });
  })
);

const offerMap = Object.create(null);
for (const offer of STORE_CHARACTER_OFFERS) offerMap[offer.charId] = offer;
export const STORE_OFFER_BY_ID = Object.freeze(offerMap);

// Gringotts Vault Galleon Top-Up Packs (Simulated Store Checkout)
export const GALLEON_PACKS = Object.freeze([
  Object.freeze({
    id: 'pouch_500',
    name: 'Túi Galleon Hẻm Xéo',
    galleons: 500,
    bonusLabel: '',
    displayPrice: '20.000₫',
    emoji: '💰',
    accent: '#38bdf8',
    desc: 'Khởi động nhanh — đủ sức rước ngay phù thủy Hiếm đầu tiên!'
  }),
  Object.freeze({
    id: 'chest_1500',
    name: 'Rương Vàng Gringotts',
    galleons: 1500,
    bonusLabel: 'Phổ Biến',
    displayPrice: '49.000₫',
    emoji: '🪙',
    accent: '#a855f7',
    desc: 'Mở khóa tức thì các phù thủy Sử Thi như Luna, Hagrid, Sirius!'
  }),
  Object.freeze({
    id: 'vault_3500',
    name: 'Hầm Kho Báu Phù Thủy',
    galleons: 3500,
    bonusLabel: '+40% Giá Trị',
    displayPrice: '99.000₫',
    emoji: '👑',
    accent: '#f59e0b',
    desc: 'Đủ sức chiêu mộ cả Hiệu Trưởng Dumbledore & Giáo Sư Snape!'
  }),
  Object.freeze({
    id: 'hogwarts_12000',
    name: 'Gia Sản Đại Sảnh Hogwarts',
    galleons: 12000,
    bonusLabel: 'Siêu Ưu Đãi',
    displayPrice: '199.000₫',
    emoji: '🏰',
    accent: '#22c55e',
    desc: 'Bùng nổ Galleon — thoải mái sưu tầm hàng loạt phù thủy Huyền Thoại!'
  })
]);

const packMap = Object.create(null);
for (const p of GALLEON_PACKS) packMap[p.id] = p;
export const GALLEON_PACK_BY_ID = Object.freeze(packMap);

export function createDefaultStoreState() {
  return {
    version: 1,
    galleons: STARTING_GALLEONS,
    unlockedChars: [...STARTER_CHAR_IDS],
    selectedCharId: STARTER_CHAR_IDS[0],
    totalEarned: 0,
    totalSpent: 0
  };
}

export function normalizeStoreState(raw) {
  const base = createDefaultStoreState();
  if (!raw || typeof raw !== 'object') return base;

  const unlockedSet = new Set(STARTER_CHAR_IDS);
  if (Array.isArray(raw.unlockedChars)) {
    for (const id of raw.unlockedChars) {
      if (typeof id === 'string' && Object.hasOwn(CHAR_BY_ID, id)) {
        unlockedSet.add(id);
      }
    }
  }

  // Keep canonical order: starters first (Harry, Hermione, Ron, Dobby), then remaining unlocked in catalog order
  const orderedUnlocked = [
    ...STARTER_CHAR_IDS,
    ...CHARACTERS.map((c) => c.id).filter((id) => !STARTER_CHAR_SET.has(id) && unlockedSet.has(id))
  ];

  const galleons = Number.isFinite(Number(raw.galleons))
    ? Math.max(0, Math.min(9999999, Math.trunc(Number(raw.galleons))))
    : STARTING_GALLEONS;

  const rawSelected = typeof raw.selectedCharId === 'string' ? raw.selectedCharId : STARTER_CHAR_IDS[0];
  const selectedCharId = unlockedSet.has(rawSelected) ? rawSelected : STARTER_CHAR_IDS[0];

  return {
    version: 1,
    galleons,
    unlockedChars: orderedUnlocked,
    selectedCharId,
    totalEarned: Math.max(0, Math.trunc(Number(raw.totalEarned) || 0)),
    totalSpent: Math.max(0, Math.trunc(Number(raw.totalSpent) || 0))
  };
}

export function isCharacterUnlocked(storeState, charId) {
  if (!charId || !Object.hasOwn(CHAR_BY_ID, charId)) return false;
  if (STARTER_CHAR_SET.has(charId)) return true;
  const list = storeState?.unlockedChars;
  return Array.isArray(list) && list.includes(charId);
}

export function getUnlockedCharacters(storeState) {
  const norm = normalizeStoreState(storeState);
  return norm.unlockedChars.map((id) => CHAR_BY_ID[id]).filter(Boolean);
}

export function getOrderedRosterForDock(storeState) {
  const norm = normalizeStoreState(storeState);
  const unlockedSet = new Set(norm.unlockedChars);
  const unlocked = norm.unlockedChars.map((id) => CHAR_BY_ID[id]).filter(Boolean);
  const locked = CHARACTERS.filter((c) => !unlockedSet.has(c.id));
  return [...unlocked, ...locked];
}

export function resolvePlayableCharId(storeState, candidateCharId) {
  if (isCharacterUnlocked(storeState, candidateCharId)) return candidateCharId;
  return STARTER_CHAR_IDS[0];
}

export function purchaseCharacter(storeState, charId) {
  const state = normalizeStoreState(storeState);
  if (!charId || !Object.hasOwn(CHAR_BY_ID, charId)) {
    return { ok: false, reason: 'invalid_character', state };
  }
  const offer = STORE_OFFER_BY_ID[charId];
  if (!offer) {
    return { ok: false, reason: 'invalid_character', state };
  }
  if (isCharacterUnlocked(state, charId)) {
    return { ok: false, reason: 'already_unlocked', state, offer };
  }
  if (state.galleons < offer.price) {
    return {
      ok: false,
      reason: 'insufficient_galleons',
      missing: offer.price - state.galleons,
      state,
      offer
    };
  }
  const nextState = normalizeStoreState({
    ...state,
    galleons: state.galleons - offer.price,
    unlockedChars: [...state.unlockedChars, charId],
    selectedCharId: charId,
    totalSpent: state.totalSpent + offer.price
  });
  return {
    ok: true,
    charId,
    spent: offer.price,
    state: nextState,
    offer
  };
}

export function addGalleons(storeState, amount) {
  const state = normalizeStoreState(storeState);
  const delta = Math.max(0, Math.trunc(Number(amount) || 0));
  if (delta <= 0) return { ok: false, added: 0, state };
  const nextState = normalizeStoreState({
    ...state,
    galleons: Math.min(9999999, state.galleons + delta),
    totalEarned: state.totalEarned + delta
  });
  return { ok: true, added: delta, state: nextState };
}

/**
 * Deterministic Galleon reward formula after every battle or Adventure stage clear.
 */
export function computeMatchGalleonReward({
  mode = 'ffa',
  didWin = false,
  kills = 0,
  rescues = 0,
  bossDamage = 0,
  rank = null,
  starsEarned = 1,
  isBossStage = false
} = {}) {
  const safeKills = Math.max(0, Math.min(30, Math.trunc(Number(kills) || 0)));
  const safeRescues = Math.max(0, Math.min(20, Math.trunc(Number(rescues) || 0)));
  const safeBossDmg = Math.max(0, Math.min(40, Math.trunc(Number(bossDamage) || 0)));
  const safeStars = Math.max(1, Math.min(3, Math.trunc(Number(starsEarned) || 1)));

  let base = 60;
  let bonus = 0;
  let label = 'Thưởng tham chiến';

  if (mode === 'adventure') {
    if (!didWin) {
      return { amount: 25, label: 'Thưởng thử thách Phiêu Lưu' };
    }
    const raw = 80 + safeStars * 30;
    const mult = isBossStage ? 2 : 1;
    return {
      amount: raw * mult,
      label: isBossStage ? `Hạ Trùm Phiêu Lưu (${safeStars}★)` : `Vượt Tầng Phiêu Lưu (${safeStars}★)`
    };
  }

  if (mode === 'royale') {
    if (didWin || rank === 1) {
      base = 320;
      label = 'Vô Địch Đại Chiến 20P';
    } else if (typeof rank === 'number' && rank <= 3) {
      base = 180;
      label = `Top ${rank} Đại Chiến 20P`;
    } else {
      base = 70;
      label = 'Tham chiến Đại Chiến 20P';
    }
    bonus = safeKills * 25 + safeRescues * 20;
  } else if (mode === 'boss') {
    base = didWin ? 260 : 80;
    label = didWin ? 'Hạ Gục Đại Trùm Hogwarts' : 'Săn Trùm Hogwarts';
    bonus = Math.min(180, safeBossDmg * 15) + safeRescues * 25;
  } else {
    // ffa or team
    base = didWin ? 180 : 60;
    label = didWin ? 'Chiến Thắng Trận Đấu' : 'Thưởng Tham Chiến';
    bonus = safeKills * 25 + safeRescues * 20;
  }

  return { amount: base + bonus, label };
}
