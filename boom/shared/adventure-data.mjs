// HOGWARTS BOOM ONLINE — Single Player Adventure (777 Stages) Static Definitions (Shared ESM)
import { CHARACTERS, CHAR_BY_ID } from './catalog.mjs';

export const ADVENTURE_TOTAL_STAGES = 777;
export const ADVENTURE_DEFAULT_LIVES = 3;
export const ADVENTURE_MAX_LIVES = 5;

/**
 * 7 Hogwarts School Years (Acts I..VII), summing strictly to 777 stages!
 * Every Act starts on 7k+1 and ends on a multiple of 7 (Grand Year-End Boss Stage):
 *   105 + 105 + 105 + 112 + 112 + 112 + 126 = 777 (111 Boss Cycles x 7)
 */
export const ADVENTURE_ACTS = Object.freeze([
  Object.freeze({
    id: 1,
    roman: 'I',
    name: 'Năm 1 · Hòn Đá Phù Thủy',
    shortName: 'Năm 1',
    startStage: 1,
    endStage: 105,
    count: 105,
    accent: '#22c55e',
    biomes: Object.freeze([0, 1, 2, 3, 4, 5]),
    desc: 'Làm quen quái vật Hogwarts, băng chuyền, mạng Floo & đối đầu các Trùm đầu tiên!'
  }),
  Object.freeze({
    id: 2,
    roman: 'II',
    name: 'Năm 2 · Phòng Chứa Bí Mật',
    shortName: 'Năm 2',
    startStage: 106,
    endStage: 210,
    count: 105,
    accent: '#10b981',
    biomes: Object.freeze([2, 3, 5, 0, 1, 6]),
    desc: 'Hầm Độc Dược sâu thẳm, tường gia cố 2 HP, thùng pháo nổ dây chuyền & bầy Nhện Tử Xà!'
  }),
  Object.freeze({
    id: 3,
    roman: 'III',
    name: 'Năm 3 · Ngục Azkaban & Tuyết Trắng',
    shortName: 'Năm 3',
    startStage: 211,
    endStage: 315,
    count: 105,
    accent: '#38bdf8',
    biomes: Object.freeze([4, 5, 2, 3, 7, 1]),
    desc: 'Làng Tuyết Hogsmeade trơn trượt, Bóng Ma xuyên tường mềm & Giám Ngục Dementor!'
  }),
  Object.freeze({
    id: 4,
    roman: 'IV',
    name: 'Năm 4 · Cúp Tam Pháp Thuật',
    shortName: 'Năm 4',
    startStage: 316,
    endStage: 427,
    count: 112,
    accent: '#f59e0b',
    biomes: Object.freeze([6, 7, 0, 3, 4, 5]),
    desc: 'Sân Quidditch tốc độ, Trụ Đệm Bludger bật 180°, Mê Cung Pha Lê & Rồng Đuôi Gai Hungary!'
  }),
  Object.freeze({
    id: 5,
    roman: 'V',
    name: 'Năm 5 · Hội Phượng Hoàng',
    shortName: 'Năm 5',
    startStage: 428,
    endStage: 539,
    count: 112,
    accent: '#f97316',
    biomes: Object.freeze([1, 2, 3, 5, 6, 7]),
    desc: 'Tử Thần Thực Tử đặt bom thông minh, Trụ Triệu Hồi Hắc Ám & những đợt tổng công kích!'
  }),
  Object.freeze({
    id: 6,
    roman: 'VI',
    name: 'Năm 6 · Hoàng Tử Lai',
    shortName: 'Năm 6',
    startStage: 540,
    endStage: 651,
    count: 112,
    accent: '#a855f7',
    biomes: Object.freeze([2, 4, 5, 7, 1, 3]),
    desc: 'Biến thể đấu trường khắc nghiệt, Ông Kẹ Boggart giáp dày & chiến thuật phá tường liên hoàn!'
  }),
  Object.freeze({
    id: 7,
    roman: 'VII',
    name: 'Năm 7 · Bảo Bối Tử Thần',
    shortName: 'Năm 7',
    startStage: 652,
    endStage: 777,
    count: 126,
    accent: '#ef4444',
    biomes: Object.freeze([7, 3, 5, 6, 4, 2, 1, 0]),
    desc: 'Hành trình tối thượng tiến về Đại Chiến Tầng 777 — Hạ Gục Chúa Tể Voldemort Cực Đại!'
  })
]);

export const MILESTONE_BOSS_STAGES = new Set([7, 77, 105, 210, 315, 427, 539, 651, 700, 777]);

export function getActForStage(stageNum) {
  const s = Math.max(1, Math.min(ADVENTURE_TOTAL_STAGES, Math.trunc(Number(stageNum) || 1)));
  for (let i = 0; i < ADVENTURE_ACTS.length; i++) {
    const act = ADVENTURE_ACTS[i];
    if (s >= act.startStage && s <= act.endStage) return act;
  }
  return ADVENTURE_ACTS[0];
}

export const MONSTER_CATALOG = Object.freeze({
  pixie: Object.freeze({
    id: 'pixie',
    name: 'Yêu Tinh Pixie',
    emoji: '🧚',
    hp: 1,
    speed: 2.45,
    score: 120,
    radius: 0.34,
    phaseSoft: false,
    color: '#38bdf8',
    desc: 'Nhanh nhẹn, hay đổi hướng bất ngờ tại ngã rẽ.'
  }),
  spider: Object.freeze({
    id: 'spider',
    name: 'Nhện Acromantula',
    emoji: '🕷️',
    hp: 1,
    speed: 2.22,
    score: 180,
    radius: 0.36,
    phaseSoft: false,
    color: '#84cc16',
    desc: 'Phát hiện phù thủy trong tầm 5 ô sẽ truy đuổi quyết liệt!'
  }),
  ghost: Object.freeze({
    id: 'ghost',
    name: 'Bóng Ma Bóng Đêm',
    emoji: '👻',
    hp: 1,
    speed: 1.82,
    score: 210,
    radius: 0.34,
    phaseSoft: true,
    color: '#c084fc',
    desc: 'Bay xuyên tường gạch mềm & bụi rậm — không thể nấp sau hộp mãi!'
  }),
  bludger: Object.freeze({
    id: 'bludger',
    name: 'Bóng Quỷ Bludger',
    emoji: '☄️',
    hp: 2,
    speed: 3.05,
    score: 260,
    radius: 0.36,
    phaseSoft: false,
    color: '#f97316',
    desc: 'Lao thẳng tốc độ cao và bật ngược 180°/90° khi đụng tường.'
  }),
  deatheater: Object.freeze({
    id: 'deatheater',
    name: 'Tử Thần Thực Tử',
    emoji: '☠️',
    hp: 2,
    speed: 2.30,
    score: 340,
    radius: 0.35,
    phaseSoft: false,
    color: '#6366f1',
    desc: 'Biết né vùng nổ nguy hiểm và đặt Bóng Nước Hắc Ám vây ép!'
  }),
  boggart: Object.freeze({
    id: 'boggart',
    name: 'Ông Kẹ Boggart',
    emoji: '👾',
    hp: 3,
    speed: 1.95,
    score: 420,
    radius: 0.40,
    phaseSoft: false,
    color: '#ec4899',
    desc: 'Giáp dày nhiều máu, tung sóng băng làm chậm & gọi Pixie ở tầng cao!'
  })
});

export const MONSTER_IDS = Object.freeze(Object.keys(MONSTER_CATALOG));

export const OBJECTIVE_CATALOG = Object.freeze({
  clear: Object.freeze({
    id: 'clear',
    name: 'Diệt Quái Mở Cổng',
    short: 'Diệt Quái',
    emoji: '⚔️',
    desc: 'Hạ toàn bộ quái vật Hắc ám để mở Cổng Khóa Cảng!'
  }),
  relics: Object.freeze({
    id: 'relics',
    name: 'Truy Tìm Cổ Vật',
    short: 'Cổ Vật',
    emoji: '✨',
    desc: 'Phá rương phát sáng và thu thập đủ Cổ Vật Hoàng Kim để mở Cổng!'
  }),
  totems: Object.freeze({
    id: 'totems',
    name: 'Phá Trụ Hắc Ám',
    short: 'Phá Trụ',
    emoji: '🗿',
    desc: 'Phá hủy toàn bộ Trụ Triệu Hồi Hắc Ám đang sinh quái vật!'
  }),
  survive: Object.freeze({
    id: 'survive',
    name: 'Cố Thủ Đợt Quái',
    short: 'Đợt Quái',
    emoji: '🛡️',
    desc: 'Vượt qua tất cả các đợt quái vật liên tiếp trong đấu trường!'
  }),
  boss: Object.freeze({
    id: 'boss',
    name: 'Đại Chiến Trùm',
    short: 'Đấu Trùm',
    emoji: '👑',
    desc: 'Đánh bại Đại Trùm Hogwarts giữ cổng tầng!'
  })
});

export const MUTATOR_CATALOG = Object.freeze({
  none: Object.freeze({
    id: 'none',
    name: 'Chuẩn Hogwarts',
    badge: '',
    color: '#38bdf8',
    desc: 'Luật phiêu lưu tiêu chuẩn.'
  }),
  chain_blast: Object.freeze({
    id: 'chain_blast',
    name: 'Pháo Hoa Weasley',
    badge: '💥 Pháo Chuỗi',
    color: '#f97316',
    desc: 'Tăng mật độ Thùng Pháo Weasley nổ dây chuyền 3 ô!'
  }),
  frozen_floor: Object.freeze({
    id: 'frozen_floor',
    name: 'Mùa Đông Glacius',
    badge: '❄️ Băng Giá',
    color: '#38bdf8',
    desc: 'Nhiều Tường Băng & Sàn Trượt Băng tăng tốc lướt +24%!'
  }),
  crystal_maze: Object.freeze({
    id: 'crystal_maze',
    name: 'Rào Pha Lê',
    badge: '💎 Pha Lê',
    color: '#a855f7',
    desc: 'Tường Pha Lê chặn bước nhưng tia nước xuyên thẳng qua!'
  }),
  bludger_pinball: Object.freeze({
    id: 'bludger_pinball',
    name: 'Trụ Đệm Bludger',
    badge: '🟡 Pinball',
    color: '#eab308',
    desc: 'Thêm Trụ Đệm bật 180° & tặng sẵn Găng Đá Bom trong màn!'
  }),
  treasure_rush: Object.freeze({
    id: 'treasure_rush',
    name: 'Kho Báu Gringotts',
    badge: '💰 Kho Báu',
    color: '#22c55e',
    desc: 'Tỷ lệ rơi vật phẩm +35% & nhiều Tường Gia Cố 2 HP!'
  })
});

export const ADVENTURE_BUFFS = Object.freeze([
  Object.freeze({
    id: 'bonus_bomb',
    name: 'Bùa Túi Không Đáy',
    short: '+1 Bóng Nước',
    emoji: '💧',
    rarity: 'common',
    color: '#38bdf8',
    desc: 'Tăng +1 giới hạn Bóng Nước khởi đầu cho các màn tiếp theo trong chuyến đi.',
    maxStacks: 4
  }),
  Object.freeze({
    id: 'bonus_power',
    name: 'Bùa Tia Lửa Phép',
    short: '+1 Độ Dài Tia',
    emoji: '🔥',
    rarity: 'common',
    color: '#facc15',
    desc: 'Tăng +1 Độ Dài Tia Nước khởi đầu xuyên suốt hành trình.',
    maxStacks: 4
  }),
  Object.freeze({
    id: 'bonus_speed',
    name: 'Bùa Gió Chổi Bay',
    short: '+1 Tốc Chạy',
    emoji: '⚡',
    rarity: 'common',
    color: '#4ade80',
    desc: 'Tăng +1 Tốc Chạy khởi đầu để né quái và đòn Boss cực mượt.',
    maxStacks: 3
  }),
  Object.freeze({
    id: 'heal_heart',
    name: 'Bình Dược Trường Sinh',
    short: 'Hồi +1 Tim (Max 5)',
    emoji: '❤️',
    rarity: 'rare',
    color: '#ef4444',
    desc: 'Hồi ngay +1 Tim; nếu Tim đang đầy thì mở rộng +1 Tim tối đa (tối đa 5 Tim)!',
    maxStacks: 99
  }),
  Object.freeze({
    id: 'protego_start',
    name: 'Bùa Hộ Mệnh Protego',
    short: '+1 Khiên đầu màn',
    emoji: '🛡️',
    rarity: 'rare',
    color: '#22d3ee',
    desc: 'Mỗi màn bắt đầu sẵn +1 Khiên Phép (tối đa 2) hấp thụ trọn vẹn đòn đánh!',
    maxStacks: 2
  }),
  Object.freeze({
    id: 'needle_pack',
    name: 'Hộp Kim Chích Phép',
    short: '+2 Kim Chích',
    emoji: '💉',
    rarity: 'common',
    color: '#f472b6',
    desc: 'Nhận ngay +2 Kim Chích [E] để tự giải thoát bóng nước không mất Tim.',
    maxStacks: 99
  }),
  Object.freeze({
    id: 'dart_quiver',
    name: 'Ống Phi Tiêu Tinh Nhuệ',
    short: '+2 Phi Tiêu',
    emoji: '🎯',
    rarity: 'common',
    color: '#c084fc',
    desc: 'Nhận ngay +2 Phi Tiêu [Q] xuyên tường pha lê, bắn tỉa quái & nổ bom từ xa.',
    maxStacks: 99
  }),
  Object.freeze({
    id: 'golden_kick',
    name: 'Găng Đá Bom Vàng',
    short: 'Mở khóa Đá Bom',
    emoji: '🥾',
    rarity: 'rare',
    color: '#fb923c',
    desc: 'Luôn có sẵn Găng Đá Bom từ giây đầu mỗi màn trong chuyến đi!',
    maxStacks: 1
  }),
  Object.freeze({
    id: 'leviosa_glove',
    name: 'Găng Ném Leviosa',
    short: 'Mở khóa Ném [F]',
    emoji: '🧤',
    rarity: 'rare',
    color: '#f59e0b',
    desc: 'Luôn có sẵn Găng Ném Bóng [F] vượt tường làm choáng quái & Trùm!',
    maxStacks: 1
  }),
  Object.freeze({
    id: 'remote_detonator',
    name: 'Kíp Nổ Weasley',
    short: '+3 Bom Điều Khiển/màn',
    emoji: '📡',
    rarity: 'rare',
    color: '#e879f9',
    desc: 'Bắt đầu mỗi màn với +3 Bom Điều Khiển kích nổ tức thì bằng phím [X]!',
    maxStacks: 2
  }),
  Object.freeze({
    id: 'ult_haste',
    name: 'Đồng Hồ Cát Thời Gian',
    short: '-25% Hồi Chiêu [R]',
    emoji: '⏳',
    rarity: 'legendary',
    color: '#a855f7',
    desc: 'Giảm 25% thời gian hồi Chiêu Cuối [R] (cộng dồn tối đa -50%)!',
    maxStacks: 2
  }),
  Object.freeze({
    id: 'mount_companion',
    name: 'Triệu Hồi Thú Cưỡi',
    short: 'Thú Cưỡi đầu màn',
    emoji: '🦉',
    rarity: 'legendary',
    color: '#fde047',
    desc: 'Bắt đầu mỗi màn trên lưng Cú Tuyết / Chổi Tia Chớp (+tốc độ & đỡ 1 đòn)!',
    maxStacks: 1
  })
]);

const buffByIdMap = Object.create(null);
for (const b of ADVENTURE_BUFFS) buffByIdMap[b.id] = b;
export const ADVENTURE_BUFF_BY_ID = Object.freeze(buffByIdMap);

/**
 * Balanced scaling starter bonus when jumping directly into an Act from the 777-Stage Map,
 * so higher Acts remain fair and fun even without an existing multi-stage run!
 */
export function getActStarterBonus(actId) {
  const a = Math.max(1, Math.min(7, Math.trunc(Number(actId) || 1)));
  return {
    bombs: Math.min(3, Math.floor((a - 1) / 2)),
    power: Math.min(3, Math.floor((a - 1) / 2)),
    speed: Math.min(2, Math.floor(a / 3)),
    needles: a >= 2 ? 1 : 0,
    darts: a >= 3 ? 1 : 0,
    kick: a >= 4,
    canThrow: a >= 5,
    shield: a >= 6 ? 1 : 0
  };
}

/**
 * Create a clean default Adventure Run Carry-Over stats object.
 */
export function makeEmptyCarryStats() {
  return {
    bonusBombs: 0,
    bonusPower: 0,
    bonusSpeed: 0,
    kick: false,
    canThrow: false,
    startShield: 0,
    startRemote: 0,
    bonusNeedles: 0,
    bonusDarts: 0,
    mount: null,
    ultCdMult: 1.0
  };
}

/**
 * Apply Act starter scaling + active run carry-over stats + selected buffs onto a match player.
 */
export function applyAdventurePlayerLoadout(player, actId, runState = null, mutatorId = 'none') {
  const def = CHAR_BY_ID[player.charId] || CHARACTERS[0];
  const actBonus = getActStarterBonus(actId);
  const carry = (runState && runState.carryStats) ? runState.carryStats : makeEmptyCarryStats();

  const maxB = Math.min(9, def.max.bombs + 1);
  const maxP = Math.min(9, def.max.power + 1);
  const maxS = Math.min(9, def.max.speed + 1);

  player.maxBombs = Math.min(maxB, Math.max(def.start.bombs + actBonus.bombs, def.start.bombs + (carry.bonusBombs || 0)));
  player.power = Math.min(maxP, Math.max(def.start.power + actBonus.power, def.start.power + (carry.bonusPower || 0)));
  player.speed = Math.min(maxS, Math.max(def.start.speed + actBonus.speed, def.start.speed + (carry.bonusSpeed || 0)));
  player.hasKick = Boolean(def.start.kick || actBonus.kick || carry.kick || mutatorId === 'bludger_pinball');
  player.canThrow = Boolean(actBonus.canThrow || carry.canThrow);
  player.shieldCharges = Math.min(2, Math.max(actBonus.shield, carry.startShield || 0));
  player.remoteCharges = Math.min(9, carry.startRemote || 0);
  player.needles = Math.min(3, Math.max((def.start.needle || 0) + actBonus.needles, (def.start.needle || 0) + (carry.bonusNeedles || 0)));
  player.darts = Math.min(3, Math.max((def.start.dart || 0) + actBonus.darts, (def.start.dart || 0) + (carry.bonusDarts || 0)));
  if (carry.mount) player.mount = carry.mount;

  const mult = Math.max(0.5, Math.min(1.0, Number(carry.ultCdMult) || 1.0));
  player.ultMaxCd = Math.max(5, Math.round(player.ultMaxCd * mult * 10) / 10);
  player.ultCd = Math.min(2.0, player.ultMaxCd * 0.2);
}

/**
 * Compute carried-over partial stats after clearing a stage:
 * preserves permanent buff bonuses + 50% of floor pickups collected above base character stats.
 */
export function extractNextCarryStats(prevCarry, player, buffId = null) {
  const def = CHAR_BY_ID[player.charId] || CHARACTERS[0];
  const next = {
    ...makeEmptyCarryStats(),
    ...(prevCarry || {})
  };

  // Carry over 50% of extra floor pickups above base start so progression feels rewarding without maxing instantly
  const floorExtraBombs = Math.floor(Math.max(0, (player.maxBombs || def.start.bombs) - def.start.bombs) * 0.5);
  const floorExtraPower = Math.floor(Math.max(0, (player.power || def.start.power) - def.start.power) * 0.5);
  const floorExtraSpeed = Math.floor(Math.max(0, (player.speed || def.start.speed) - def.start.speed) * 0.5);

  next.bonusBombs = Math.min(5, Math.max(next.bonusBombs || 0, floorExtraBombs));
  next.bonusPower = Math.min(5, Math.max(next.bonusPower || 0, floorExtraPower));
  next.bonusSpeed = Math.min(4, Math.max(next.bonusSpeed || 0, floorExtraSpeed));
  if (player.hasKick) next.kick = true;
  if (player.canThrow) next.canThrow = true;

  // Apply chosen post-stage Hogwarts Blessing Buff!
  switch (buffId) {
    case 'bonus_bomb':
      next.bonusBombs = Math.min(6, (next.bonusBombs || 0) + 1);
      break;
    case 'bonus_power':
      next.bonusPower = Math.min(6, (next.bonusPower || 0) + 1);
      break;
    case 'bonus_speed':
      next.bonusSpeed = Math.min(5, (next.bonusSpeed || 0) + 1);
      break;
    case 'protego_start':
      next.startShield = Math.min(2, (next.startShield || 0) + 1);
      break;
    case 'needle_pack':
      next.bonusNeedles = Math.min(3, (next.bonusNeedles || 0) + 2);
      break;
    case 'dart_quiver':
      next.bonusDarts = Math.min(3, (next.bonusDarts || 0) + 2);
      break;
    case 'golden_kick':
      next.kick = true;
      break;
    case 'leviosa_glove':
      next.canThrow = true;
      break;
    case 'remote_detonator':
      next.startRemote = Math.min(6, (next.startRemote || 0) + 3);
      break;
    case 'ult_haste':
      next.ultCdMult = Math.max(0.5, Math.round(((next.ultCdMult || 1.0) - 0.25) * 100) / 100);
      break;
    case 'mount_companion': {
      const mounts = ['owl', 'broom', 'niffler'];
      const curIdx = mounts.indexOf(next.mount);
      next.mount = mounts[(curIdx + 1) % mounts.length];
      break;
    }
    default:
      break;
  }

  return next;
}
