// HOGWARTS BOOM ONLINE — Character, Cosmetic Skin & Diagon Alley Store Catalog (Shared ESM, v16.8)
// Pure, DOM-free module shared by client UI, Renderer & automated Node tests.
import { CHARACTERS, CHAR_BY_ID } from './catalog.mjs';

// Exactly 4 starter characters free & selectable at game start: Harry, Hermione, Ron, Dobby (Gia tinh)
export const STARTER_CHAR_IDS = Object.freeze(['harry', 'hermione', 'ron', 'dobby']);
export const STARTER_CHAR_SET = new Set(STARTER_CHAR_IDS);
export const DEFAULT_BALLOON_ID = 'classic';
export const DEFAULT_TRAIL_ID = 'none';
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
  // 5 Rare (250,000 - 350,000 Galleons)
  neville: { price: 250000, rarity: 'rare', badge: 'Bền Bỉ' },
  ginny: { price: 280000, rarity: 'rare', badge: 'Tốc Độ' },
  cho: { price: 300000, rarity: 'rare', badge: 'Phi Tiêu ×2' },
  cedric: { price: 320000, rarity: 'rare', badge: 'Quán Quân' },
  draco: { price: 350000, rarity: 'rare', badge: 'Siêu Tốc 7' },
  // 7 Epic (420,000 - 600,000 Galleons)
  luna: { price: 420000, rarity: 'epic', badge: 'Kim + Tiêu' },
  fred: { price: 450000, rarity: 'epic', badge: '9 Bóng' },
  george: { price: 450000, rarity: 'epic', badge: 'Đá Bom' },
  hagrid: { price: 500000, rarity: 'epic', badge: 'Tia Cực Đại 9' },
  tonks: { price: 520000, rarity: 'epic', badge: 'Thần Sáng' },
  newt: { price: 550000, rarity: 'epic', badge: 'Độn Thổ' },
  sirius: { price: 600000, rarity: 'epic', badge: 'Xung Kích' },
  // 4 Legendary (750,000 - 1,000,000 Galleons)
  mcgonagall: { price: 750000, rarity: 'legendary', badge: 'Giáo Sư' },
  snape: { price: 820000, rarity: 'legendary', badge: 'Độc Dược' },
  bellatrix: { price: 900000, rarity: 'legendary', badge: 'Hỏa Lực 3' },
  dumbledore: { price: 1000000, rarity: 'legendary', badge: 'Đũa Cơm Nguội' }
});

export const STORE_CHARACTER_OFFERS = Object.freeze(
  CHARACTERS.map((c) => {
    const meta = RAW_OFFERS[c.id] || { price: 250000, rarity: 'epic', badge: 'Phù Thủy' };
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

// Gringotts Vault Galleon Top-Up Packs (Simulated Store Checkout — 250k to 5M Galleons)
export const GALLEON_PACKS = Object.freeze([
  Object.freeze({
    id: 'pouch_500',
    name: 'Túi Galleon Hẻm Xéo',
    galleons: 250000,
    bonusLabel: '',
    displayPrice: '20.000₫',
    emoji: '💰',
    accent: '#38bdf8',
    desc: 'Khởi động nhanh — đủ sức rước ngay phù thủy Hiếm hoặc Skin đầu tiên!'
  }),
  Object.freeze({
    id: 'chest_1500',
    name: 'Rương Vàng Gringotts',
    galleons: 750000,
    bonusLabel: 'Phổ Biến',
    displayPrice: '49.000₫',
    emoji: '🪙',
    accent: '#a855f7',
    desc: 'Mở khóa tức thì các phù thủy Sử Thi như Luna, Hagrid, Sirius hoặc Snitch Vàng!'
  }),
  Object.freeze({
    id: 'vault_3500',
    name: 'Hầm Kho Báu Phù Thủy',
    galleons: 1800000,
    bonusLabel: '+40% Giá Trị',
    displayPrice: '99.000₫',
    emoji: '👑',
    accent: '#f59e0b',
    desc: 'Đủ sức chiêu mộ cả Hiệu Trưởng Dumbledore & Giáo Sư Snape!'
  }),
  Object.freeze({
    id: 'hogwarts_12000',
    name: 'Gia Sản Đại Sảnh Hogwarts',
    galleons: 5000000,
    bonusLabel: 'Siêu Ưu Đãi',
    displayPrice: '199.000₫',
    emoji: '🏰',
    accent: '#22c55e',
    desc: 'Bùng nổ 5.000.000 Galleon — thoải mái sưu tầm hàng loạt phù thủy Huyền Thoại!'
  })
]);

const packMap = Object.create(null);
for (const p of GALLEON_PACKS) packMap[p.id] = p;
export const GALLEON_PACK_BY_ID = Object.freeze(packMap);

// ===================== BALLOON SKINS (DIAGON ALLEY COSMETICS v16.8) =====================
export const BALLOON_SKINS = Object.freeze([
  Object.freeze({
    id: 'classic',
    name: 'Bóng Nước Hogwarts',
    rarity: 'starter',
    price: 0,
    isStarter: true,
    emoji: '💧',
    badge: 'Mặc Định',
    desc: 'Bóng nước xanh ngọc nguyên bản với tia nổ xoáy bọt trắng cổ điển.',
    tintStops: Object.freeze(['rgba(186, 230, 253, 0.25)', 'rgba(56, 189, 248, 0.35)', 'rgba(2, 132, 199, 0.45)']),
    ringGlow: 'rgba(56, 189, 248, 0.38)',
    ringStroke: '#38bdf8',
    splashOuter: '#0284c7',
    splashFoam: '#ffffff',
    splashStops: Object.freeze(['#0284c7', '#06b6d4', '#38f2ff']),
    splashFlash: '#a5f3fc',
    accent: '#38bdf8',
    emblem: 'none'
  }),
  Object.freeze({
    id: 'basilisk',
    name: 'Bóng Độc Tử Xà',
    rarity: 'rare',
    price: 220000,
    isStarter: false,
    emoji: '🐍',
    badge: 'Lục Bảo',
    desc: 'Bóng ngọc lục bảo Slytherin phát sáng tia độc xanh rực khi phát nổ.',
    tintStops: Object.freeze(['rgba(209, 250, 229, 0.84)', 'rgba(16, 185, 129, 0.86)', 'rgba(6, 95, 70, 0.90)']),
    ringGlow: 'rgba(16, 185, 129, 0.48)',
    ringStroke: '#34d399',
    splashOuter: '#047857',
    splashFoam: '#d1fae5',
    splashStops: Object.freeze(['#047857', '#10b981', '#6ee7b7']),
    splashFlash: '#ecfdf5',
    accent: '#10b981',
    emblem: 'fangs'
  }),
  Object.freeze({
    id: 'crystal',
    name: 'Bóng Pha Lê Băng Giá',
    rarity: 'rare',
    price: 260000,
    isStarter: false,
    emoji: '❄️',
    badge: 'Hogsmeade',
    desc: 'Bóng tinh thể tuyết trong suốt kèm hoa tuyết băng giá lấp lánh.',
    tintStops: Object.freeze(['rgba(248, 250, 252, 0.92)', 'rgba(125, 211, 252, 0.86)', 'rgba(37, 99, 235, 0.86)']),
    ringGlow: 'rgba(186, 230, 253, 0.56)',
    ringStroke: '#bae6fd',
    splashOuter: '#2563eb',
    splashFoam: '#f0f9ff',
    splashStops: Object.freeze(['#1d4ed8', '#60a5fa', '#e0f2fe']),
    splashFlash: '#ffffff',
    accent: '#7dd3fc',
    emblem: 'snowflake'
  }),
  Object.freeze({
    id: 'sakura',
    name: 'Bóng Hoa Anh Đào',
    rarity: 'epic',
    price: 340000,
    isStarter: false,
    emoji: '🌸',
    badge: 'Mùa Xuân',
    desc: 'Bóng hồng cánh sen rạng rỡ tung sóng nổ hoa anh đào ngọt ngào.',
    tintStops: Object.freeze(['rgba(253, 242, 248, 0.90)', 'rgba(244, 114, 182, 0.86)', 'rgba(190, 24, 93, 0.88)']),
    ringGlow: 'rgba(244, 114, 182, 0.50)',
    ringStroke: '#f9a8d4',
    splashOuter: '#be185d',
    splashFoam: '#fdf2f8',
    splashStops: Object.freeze(['#be185d', '#ec4899', '#fbcfe8']),
    splashFlash: '#fff1f2',
    accent: '#f472b6',
    emblem: 'petal'
  }),
  Object.freeze({
    id: 'dementor',
    name: 'Bóng Hắc Ám Giám Ngục',
    rarity: 'epic',
    price: 400000,
    isStarter: false,
    emoji: '🔮',
    badge: 'Tử Quang',
    desc: 'Quả cầu tử quang tím thẫm cuốn sương đêm ma mị quanh mọi tia nổ.',
    tintStops: Object.freeze(['rgba(243, 232, 255, 0.82)', 'rgba(147, 51, 234, 0.88)', 'rgba(59, 7, 100, 0.92)']),
    ringGlow: 'rgba(168, 85, 247, 0.52)',
    ringStroke: '#c084fc',
    splashOuter: '#581c87',
    splashFoam: '#f3e8ff',
    splashStops: Object.freeze(['#581c87', '#9333ea', '#d8b4fe']),
    splashFlash: '#faf5ff',
    accent: '#a855f7',
    emblem: 'rune'
  }),
  Object.freeze({
    id: 'phoenix',
    name: 'Bóng Lửa Phượng Hoàng',
    rarity: 'legendary',
    price: 520000,
    isStarter: false,
    emoji: '🔥',
    badge: 'Fawkes',
    desc: 'Ngọn lửa Phượng Hoàng rực cháy biến sóng nước thành biển lửa vàng đỏ!',
    tintStops: Object.freeze(['rgba(254, 249, 195, 0.92)', 'rgba(249, 115, 22, 0.90)', 'rgba(185, 28, 28, 0.92)']),
    ringGlow: 'rgba(249, 115, 22, 0.58)',
    ringStroke: '#fb923c',
    splashOuter: '#b91c1c',
    splashFoam: '#fef3c7',
    splashStops: Object.freeze(['#b91c1c', '#f97316', '#fde047']),
    splashFlash: '#fffbeb',
    accent: '#f97316',
    emblem: 'flame'
  }),
  Object.freeze({
    id: 'snitch',
    name: 'Bóng Trái Snitch Vàng',
    rarity: 'legendary',
    price: 650000,
    isStarter: false,
    emoji: '🏆',
    badge: 'Hoàng Gia',
    desc: 'Trái Golden Snitch có đôi cánh vàng vỗ nhịp và sóng nổ ánh kim rực rỡ!',
    tintStops: Object.freeze(['rgba(255, 251, 235, 0.94)', 'rgba(250, 204, 21, 0.90)', 'rgba(180, 83, 9, 0.90)']),
    ringGlow: 'rgba(250, 204, 21, 0.58)',
    ringStroke: '#fde047',
    splashOuter: '#b45309',
    splashFoam: '#fefce8',
    splashStops: Object.freeze(['#b45309', '#eab308', '#fef08a']),
    splashFlash: '#ffffff',
    accent: '#facc15',
    emblem: 'wings'
  })
]);

const balloonMap = Object.create(null);
for (const s of BALLOON_SKINS) balloonMap[s.id] = s;
export const BALLOON_SKIN_BY_ID = Object.freeze(balloonMap);

// ===================== FOOTSTEP TRAILS (DIAGON ALLEY COSMETICS v16.8) =====================
export const TRAIL_SKINS = Object.freeze([
  Object.freeze({
    id: 'none',
    name: 'Bước Chân Nguyên Bản',
    rarity: 'starter',
    price: 0,
    isStarter: true,
    emoji: '👣',
    badge: 'Mặc Định',
    desc: 'Làn bụi trắng nhẹ tự nhiên theo nhịp chạy của phù thủy.',
    accent: '#94a3b8',
    colors: Object.freeze(['#ffffff', '#cbd5e1']),
    puffColor: 'rgba(255, 255, 255, 0.55)',
    shape: 'puff',
    interval: 0.13
  }),
  Object.freeze({
    id: 'stardust',
    name: 'Bụi Sao Thiên Văn',
    rarity: 'rare',
    price: 200000,
    isStarter: false,
    emoji: '🌟',
    badge: 'Tháp Sao',
    desc: 'Dải bụi sao vàng lam lấp lánh tung bay sau mỗi bước chạy.',
    accent: '#38bdf8',
    colors: Object.freeze(['#fef08a', '#38bdf8', '#ffffff']),
    puffColor: 'rgba(56, 189, 248, 0.46)',
    shape: 'star',
    interval: 0.085
  }),
  Object.freeze({
    id: 'frost',
    name: 'Dấu Chân Băng Tuyết',
    rarity: 'rare',
    price: 240000,
    isStarter: false,
    emoji: '❄️',
    badge: 'Mùa Đông',
    desc: 'Tinh thể băng ngọc và làn sương tuyết lạnh tỏa dưới gót chân.',
    accent: '#7dd3fc',
    colors: Object.freeze(['#e0f2fe', '#7dd3fc', '#38bdf8']),
    puffColor: 'rgba(186, 230, 253, 0.68)',
    shape: 'star',
    interval: 0.09
  }),
  Object.freeze({
    id: 'emerald_mist',
    name: 'Sương Xanh Slytherin',
    rarity: 'epic',
    price: 320000,
    isStarter: false,
    emoji: '💚',
    badge: 'Hầm Độc',
    desc: 'Làn khói lục bảo huyền bí cùng tinh tú xanh ngọc bay bổng.',
    accent: '#10b981',
    colors: Object.freeze(['#6ee7b7', '#10b981', '#a7f3d0']),
    puffColor: 'rgba(16, 185, 129, 0.52)',
    shape: 'confetti',
    interval: 0.085
  }),
  Object.freeze({
    id: 'phoenix_feathers',
    name: 'Lông Vũ Phượng Hoàng',
    rarity: 'epic',
    price: 400000,
    isStarter: false,
    emoji: '🪶',
    badge: 'Hỏa Diệm',
    desc: 'Lông vũ đỏ cam cùng tàn lửa vàng rực rỡ rơi theo từng bước chạy.',
    accent: '#f97316',
    colors: Object.freeze(['#fb923c', '#ef4444', '#fde047']),
    puffColor: 'rgba(251, 146, 60, 0.50)',
    shape: 'feather',
    interval: 0.09
  }),
  Object.freeze({
    id: 'galleon_shower',
    name: 'Mưa Vàng Gringotts',
    rarity: 'legendary',
    price: 500000,
    isStarter: false,
    emoji: '🪙',
    badge: 'Quý Tộc',
    desc: 'Tung đồng vàng Galleon nảy sáng chói cùng tia sao vàng đẳng cấp!',
    accent: '#facc15',
    colors: Object.freeze(['#facc15', '#fde047', '#ffffff']),
    puffColor: 'rgba(250, 204, 21, 0.48)',
    shape: 'coin',
    interval: 0.095
  })
]);

const trailMap = Object.create(null);
for (const t of TRAIL_SKINS) trailMap[t.id] = t;
export const TRAIL_SKIN_BY_ID = Object.freeze(trailMap);

export function createDefaultStoreState() {
  return {
    version: 2,
    galleons: STARTING_GALLEONS,
    unlockedChars: [...STARTER_CHAR_IDS],
    selectedCharId: STARTER_CHAR_IDS[0],
    unlockedBalloons: [DEFAULT_BALLOON_ID],
    selectedBalloonId: DEFAULT_BALLOON_ID,
    unlockedTrails: [DEFAULT_TRAIL_ID],
    selectedTrailId: DEFAULT_TRAIL_ID,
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

  const balloonSet = new Set([DEFAULT_BALLOON_ID]);
  if (Array.isArray(raw.unlockedBalloons)) {
    for (const id of raw.unlockedBalloons) {
      if (typeof id === 'string' && Object.hasOwn(BALLOON_SKIN_BY_ID, id)) {
        balloonSet.add(id);
      }
    }
  }
  const orderedBalloons = BALLOON_SKINS.map((s) => s.id).filter((id) => balloonSet.has(id));
  const rawBalloon = typeof raw.selectedBalloonId === 'string' ? raw.selectedBalloonId : DEFAULT_BALLOON_ID;
  const selectedBalloonId = balloonSet.has(rawBalloon) ? rawBalloon : DEFAULT_BALLOON_ID;

  const trailSet = new Set([DEFAULT_TRAIL_ID]);
  if (Array.isArray(raw.unlockedTrails)) {
    for (const id of raw.unlockedTrails) {
      if (typeof id === 'string' && Object.hasOwn(TRAIL_SKIN_BY_ID, id)) {
        trailSet.add(id);
      }
    }
  }
  const orderedTrails = TRAIL_SKINS.map((t) => t.id).filter((id) => trailSet.has(id));
  const rawTrail = typeof raw.selectedTrailId === 'string' ? raw.selectedTrailId : DEFAULT_TRAIL_ID;
  const selectedTrailId = trailSet.has(rawTrail) ? rawTrail : DEFAULT_TRAIL_ID;

  const galleons = Number.isFinite(Number(raw.galleons))
    ? Math.max(0, Math.min(999999999, Math.trunc(Number(raw.galleons))))
    : STARTING_GALLEONS;

  const rawSelected = typeof raw.selectedCharId === 'string' ? raw.selectedCharId : STARTER_CHAR_IDS[0];
  const selectedCharId = unlockedSet.has(rawSelected) ? rawSelected : STARTER_CHAR_IDS[0];

  return {
    version: 2,
    galleons,
    unlockedChars: orderedUnlocked,
    selectedCharId,
    unlockedBalloons: orderedBalloons,
    selectedBalloonId,
    unlockedTrails: orderedTrails,
    selectedTrailId,
    totalEarned: Math.max(0, Math.trunc(Number(raw.totalEarned) || 0)),
    totalSpent: Math.max(0, Math.trunc(Number(raw.totalSpent) || 0))
  };
}

export function isBalloonUnlocked(storeState, skinId) {
  if (typeof skinId !== 'string' || !skinId || !Object.hasOwn(BALLOON_SKIN_BY_ID, skinId)) return false;
  if (skinId === DEFAULT_BALLOON_ID) return true;
  const list = storeState?.unlockedBalloons;
  return Array.isArray(list) && list.includes(skinId);
}

export function isTrailUnlocked(storeState, trailId) {
  if (typeof trailId !== 'string' || !trailId || !Object.hasOwn(TRAIL_SKIN_BY_ID, trailId)) return false;
  if (trailId === DEFAULT_TRAIL_ID) return true;
  const list = storeState?.unlockedTrails;
  return Array.isArray(list) && list.includes(trailId);
}

export function resolveEquippedBalloonId(storeState, candidateId) {
  if (isBalloonUnlocked(storeState, candidateId)) return candidateId;
  return DEFAULT_BALLOON_ID;
}

export function resolveEquippedTrailId(storeState, candidateId) {
  if (isTrailUnlocked(storeState, candidateId)) return candidateId;
  return DEFAULT_TRAIL_ID;
}

export function purchaseBalloonSkin(storeState, skinId) {
  const state = normalizeStoreState(storeState);
  if (typeof skinId !== 'string' || !skinId) return { ok: false, reason: 'invalid_skin', state };
  const skin = Object.hasOwn(BALLOON_SKIN_BY_ID, skinId) ? BALLOON_SKIN_BY_ID[skinId] : null;
  if (!skin) return { ok: false, reason: 'invalid_skin', state };
  if (isBalloonUnlocked(state, skinId)) {
    return { ok: false, reason: 'already_unlocked', state, skin };
  }
  if (state.galleons < skin.price) {
    return {
      ok: false,
      reason: 'insufficient_galleons',
      missing: skin.price - state.galleons,
      state,
      skin
    };
  }
  const nextState = normalizeStoreState({
    ...state,
    galleons: state.galleons - skin.price,
    unlockedBalloons: [...state.unlockedBalloons, skinId],
    selectedBalloonId: skinId,
    totalSpent: state.totalSpent + skin.price
  });
  return { ok: true, skinId, spent: skin.price, state: nextState, skin };
}

export function purchaseTrailSkin(storeState, trailId) {
  const state = normalizeStoreState(storeState);
  if (typeof trailId !== 'string' || !trailId) return { ok: false, reason: 'invalid_trail', state };
  const trail = Object.hasOwn(TRAIL_SKIN_BY_ID, trailId) ? TRAIL_SKIN_BY_ID[trailId] : null;
  if (!trail) return { ok: false, reason: 'invalid_trail', state };
  if (isTrailUnlocked(state, trailId)) {
    return { ok: false, reason: 'already_unlocked', state, trail };
  }
  if (state.galleons < trail.price) {
    return {
      ok: false,
      reason: 'insufficient_galleons',
      missing: trail.price - state.galleons,
      state,
      trail
    };
  }
  const nextState = normalizeStoreState({
    ...state,
    galleons: state.galleons - trail.price,
    unlockedTrails: [...state.unlockedTrails, trailId],
    selectedTrailId: trailId,
    totalSpent: state.totalSpent + trail.price
  });
  return { ok: true, trailId, spent: trail.price, state: nextState, trail };
}

export function isCharacterUnlocked(storeState, charId) {
  if (typeof charId !== 'string' || !charId || !Object.hasOwn(CHAR_BY_ID, charId)) return false;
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
  if (typeof charId !== 'string' || !charId || !Object.hasOwn(CHAR_BY_ID, charId)) {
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
    galleons: Math.min(999999999, state.galleons + delta),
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
    bonus = Math.min(200, safeKills * 25) + Math.min(100, safeRescues * 20);
  } else if (mode === 'boss') {
    base = didWin ? 260 : 80;
    label = didWin ? 'Hạ Gục Đại Trùm Hogwarts' : 'Săn Trùm Hogwarts';
    bonus = Math.min(180, safeBossDmg * 15) + Math.min(didWin ? 125 : 75, safeRescues * 25);
  } else {
    // ffa or team
    base = didWin ? 180 : 60;
    label = didWin ? 'Chiến Thắng Trận Đấu' : 'Thưởng Tham Chiến';
    bonus = Math.min(200, safeKills * 25) + Math.min(100, safeRescues * 20);
  }

  return { amount: Math.min(600, base + bonus), label };
}
