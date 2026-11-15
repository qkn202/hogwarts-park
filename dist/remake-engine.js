(() => {
'use strict';

// ============================================================================
// SOCKBOUND: CHRONICLES OF HOGWARTS — 3D (x, y, z) ISOMETRIC CO-OP ENGINE
// Shared authoritative 60Hz simulation for Browser, Supabase Host, & LAN Server
// ============================================================================

const W = 1200, H = 660;
const PR = 15;          // Elf horizontal collision radius in (x, y)
const PH = 44;          // Elf vertical height in z
const VOID_Z = -195;    // Falling below VOID_Z triggers chasm wipeout
const SOCK_R = 24;
const SOCK_POINTS = 120;
const SOCK_SET_BONUS = 400;

const HOUSES = [
  { id: 'gryffindor', name: 'Gryffindor', primary: '#c84b31', secondary: '#e8b949', glow: '#ff7b47', perk: 'Cường Hóa Bùa & Ném Xa' },
  { id: 'slytherin',  name: 'Slytherin',  primary: '#2d7d53', secondary: '#b8cfc4', glow: '#52f29c', perk: 'Lướt Pháp Thuật Nhanh' },
  { id: 'ravenclaw',  name: 'Ravenclaw',  primary: '#3568a8', secondary: '#d4a857', glow: '#6ac4ff', perk: 'Tia Phép Tầm Xa Siêu Tốc' },
  { id: 'hufflepuff', name: 'Hufflepuff', primary: '#d4a238', secondary: '#36322b', glow: '#ffe066', perk: 'Mỏ Neo Kiên Cố & Kéo Nhanh' }
];

const HATS = [
  { id: 'wizard',  name: 'Nón Phù Thủy' },
  { id: 'teacosy', name: 'Mũ Len Ấm Trà' },
  { id: 'crown',   name: 'Vương Miện Snitch' },
  { id: 'chef',    name: 'Mũ Bếp Trưởng' },
  { id: 'auror',   name: 'Mũ Thần Sáng' },
  { id: 'none',    name: 'Tai Dài Tự Nhiên' }
];

const CAPES = [
  { id: 'scarf',     name: 'Khăn Choàng Nhà' },
  { id: 'cloak',     name: 'Áo Choàng Sao Đêm' },
  { id: 'bandolier', name: 'Đai Đựng Vớ Phép' },
  { id: 'none',      name: 'Áo Gia Tinh Mộc' }
];

const DIFFICULTIES = {
  standard: {
    id: 'standard',
    name: 'Hội Phượng Hoàng (Chuẩn Co-op)',
    standingDeathTicks: 0,      // Disabled in Standard
    noDanglingJump: false,
    crumbleTicks: 105,
    ropeRest: 165,
    ropeMax: 245,
    ropeFrayTicks: 240,
    maxTeamHearts: 6,
    respawnTicks: 42,
    bossHpMult: 1.0,
    scoreMult: 1.0
  },
  hardcore: {
    id: 'hardcore',
    name: 'Ác Mộng Azkaban (Hardcore)',
    standingDeathTicks: 120,    // 2.0s idle on ground = frostbite lightning wipe (AGENTS.md preserved!)
    noDanglingJump: true,       // Cannot self-jump while dangling below z < -8 (AGENTS.md preserved!)
    crumbleTicks: 68,           // Fast collapsing slabs (~1.13s)
    ropeRest: 148,
    ropeMax: 222,
    ropeFrayTicks: 150,         // 2.5s max chasm hang before rope snaps
    maxTeamHearts: 3,
    respawnTicks: 48,
    bossHpMult: 1.3,
    scoreMult: 1.25
  }
};

const PHYS = {
  gravity: 0.62,
  maxFall: -15.5,
  accelGround: 1.05,
  accelAir: 0.68,
  frictionGround: 0.76,
  frictionIce: 0.955,
  frictionAir: 0.90,
  maxSpeed: 4.55,
  jumpVel: 11.4,
  springVel: 16.2,
  coyoteMax: 8,
  jumpBufMax: 8,
  dashSpeed: 10.6,
  dashTicks: 10,
  dashCooldown: 46,
  tossHoriz: 8.4,
  tossVert: 12.8,
  spellCooldown: 20,
  spellSpeed: 10.5,
  spellRangeTicks: 48,
  castSyncWindow: 30,           // 0.5s window for two tethered elves to trigger Patronus Tether Surge
  surgeDuration: 34
};

// ============================================================================
// PROCEDURAL 3D ARCHITECTURAL LEVEL BUILDER (8 ICONIC HOGWARTS RAID CHAPTERS)
// Coordinates:
//   x: 0 .. level.length (left -> right progression)
//   y: -250 .. +250 (back -> front depth)
//   z: height (0 = main floor, >0 = balconies/towers, <0 = abyss)
// ============================================================================

function makePlat(x, y, w, d, z = 0, extra = {}) {
  return {
    x, y, w, d, z,
    h: extra.h || Math.max(48, z + 70),
    kind: extra.kind || 'stone', // 'stone' | 'carpet' | 'wood' | 'ice' | 'crumble' | 'conveyor' | 'house' | 'elevator' | 'bridge'
    house: extra.house ?? -1,
    vx: extra.vx || 0,
    vy: extra.vy || 0,
    moveX: extra.moveX || 0,
    moveY: extra.moveY || 0,
    moveZ: extra.moveZ || 0,
    speed: extra.speed || 0.03,
    phase: extra.phase || 0,
    gateId: extra.gateId ?? -1
  };
}

const CHAPTER_SPECS = [
  {
    id: 'common-room',
    code: '01',
    name: 'Tháp Gryffindor',
    subtitle: 'Lò Sưởi Hồng & Hiệp Sĩ Giáp Sắt',
    theme: 'hearth',
    weather: 'embers',
    par: 145,
    hint: 'Di chuyển 8 hướng (WASD/Mũi tên) · Nhảy (Space) · Bắn phép (E) · Ném bạn/Lướt (X) · Giữ Neo (S/Shift)!',
    toast: 'Chào mừng tới Đại Cuộc Nổi Loạn Gia Tinh! Phối hợp tia phép làm sáng dây Patronus!',
    boss: {
      kind: 'knight',
      name: 'Hiệp Sĩ Giáp Sắt Sir Cadogan',
      title: 'Hộ Vệ Chân Dung Tháp Đỏ',
      maxHp: 260,
      phases: 2,
      radius: 30,
      shielded: false
    }
  },
  {
    id: 'great-hall',
    code: '02',
    name: 'Đại Sảnh Đường',
    subtitle: 'Đại Tiệc Nến Bay & Quản Gia Bí Ngô',
    theme: 'hall',
    weather: 'candles',
    par: 165,
    hint: '⚡ Khi khiên Boss bật sáng: 2 gia tinh nối dây cùng bắn phép (E) để kích hoạt DÂY PATRONUS phá khiên!',
    toast: 'Coi chừng sóng chấn động 3D trên mặt sàn — nhảy vọt qua vòng lửa!',
    boss: {
      kind: 'pumpkin_golem',
      name: 'Đại Quản Gia Bí Ngô Khổng Lồ',
      title: 'Trùm Đại Tiệc Halloween (2 Phase)',
      maxHp: 420,
      phases: 2,
      radius: 40,
      shielded: true
    }
  },
  {
    id: 'charms',
    code: '03',
    name: 'Đài Thiên Văn Bùa Chú',
    subtitle: 'Sách Phép Lơ Lửng & Tinh Thể Sao',
    theme: 'cosmos',
    weather: 'stardust',
    par: 160,
    hint: '💨 Cột gió Wingardium nâng bạn bay cao · Đứng đúng ấn chú màu Nhà và thắp sáng Chậu Lửa Sao!',
    toast: 'Mỗi gia tinh mang sắc phép của Nhà mình — ném nhau qua cầu sách lơ lửng!',
    boss: {
      kind: 'astral_sentinel',
      name: 'Tinh Thể Sao Bắc Đẩu',
      title: 'Lõi Pháp Thuật Đài Thiên Văn',
      maxHp: 340,
      phases: 2,
      radius: 34,
      shielded: true
    }
  },
  {
    id: 'greenhouse',
    code: '04',
    name: 'Nhà Kính Thảo Dược',
    subtitle: 'Vườn Nấm Nảy & Nữ Hoàng Mandrake',
    theme: 'greenhouse',
    weather: 'spores',
    par: 175,
    hint: '🌿 Bám Mỏ Neo (Shift/C) khi Mandrake hét siêu âm · Dùng Dây Patronus cắt đứt rễ độc!',
    toast: 'Nấm Puffapod tím sẽ phóng bạn vút lên tầng giàn hoa trên cao!',
    boss: {
      kind: 'mandrake_queen',
      name: 'Nữ Hoàng Mandrake Cổ Đại',
      title: 'Cơn Ác Mộng Nhà Kính Số 3 (2 Phase)',
      maxHp: 480,
      phases: 2,
      radius: 42,
      shielded: true
    }
  },
  {
    id: 'stairs',
    code: '05',
    name: 'Cầu Thang Chuyển Dịch',
    subtitle: 'Tháp Đá Đa Tầng & Song Tượng Gargoyle',
    theme: 'stairs',
    weather: 'arcane_mist',
    par: 175,
    hint: '🏔️ Chồng vai 2–3 tầng hoặc dùng Ném Bạn (X) để chinh phục tháp cao z=120!',
    toast: 'Cầu thang Hogwarts tự xoay chuyển — nhìn bóng tròn dưới chân để đáp chuẩn xác!',
    boss: {
      kind: 'gargoyle_warden',
      name: 'Thạch Tượng Gargoyle Canh Tháp',
      title: 'Hộ Pháp Cầu Thang Cẩm Thạch',
      maxHp: 410,
      phases: 2,
      radius: 36,
      shielded: true
    }
  },
  {
    id: 'kitchen',
    code: '06',
    name: 'Nhà Bếp Gia Tinh',
    subtitle: 'Sàn Bơ Trơn & Nồi Độc Dược Nổi Loạn',
    theme: 'kitchen',
    weather: 'steam',
    par: 180,
    hint: '🧈 Sàn bơ trơn trượt cực căng · Tránh bóng thiên thạch súp nóng và phá khiên Nồi Đồng!',
    toast: 'Quê hương của hội gia tinh — giải phóng nhà bếp khỏi chiếc nồi bị ếm bùa!',
    boss: {
      kind: 'cauldron_boss',
      name: 'Nồi Độc Dược Tự Hành',
      title: 'Cỗ Máy Sôi Sục Hầm Bếp (2 Phase)',
      maxHp: 520,
      phases: 2,
      radius: 42,
      shielded: true
    }
  },
  {
    id: 'chamber',
    code: '07',
    name: 'Phòng Chứa Bí Mật',
    subtitle: 'Cống Ngầm Xà Vương & Ánh Nhìn Hóa Đá',
    theme: 'chamber',
    weather: 'venom_mist',
    par: 185,
    hint: '🐍 Vùng Bùa Rút Dây buộc cả đội bước sát nhau · Nấp sau cột đá khi Tượng Rắn quét tia hóa đá!',
    toast: 'Đừng đứng lâu trên phiến đá cổ nứt nẻ — nó sẽ sập xuống vực axit!',
    boss: {
      kind: 'basilisk_conduit',
      name: 'Hóa Thân Xà Vương Slytherin',
      title: 'Linh Hồn Hầm Ngầm Cổ Đại',
      maxHp: 540,
      phases: 2,
      radius: 40,
      shielded: true
    }
  },
  {
    id: 'courtyard',
    code: '08',
    name: 'Đại Chiến Sân Trường Hogwarts',
    subtitle: 'Bão Tuyết Giám Ngục & Trái Snitch Tự Do',
    theme: 'courtyard',
    weather: 'blizzard',
    par: 210,
    hint: '❄️ Thắp Lửa Hộ Thần đẩy lùi lốc xoáy Giám Ngục · Đánh bại Boss và nhảy chộp Vớ Vàng Snitch bay trên không!',
    toast: 'CHẶNG CUỐI! Phá tan bóng tối Azkaban và giành lấy Chiếc Vớ Tự Do Tối Thượng!',
    boss: {
      kind: 'arch_wraith',
      name: 'Ảo Ảnh Giám Ngục Tối Cao',
      title: 'Chúa Tể Sương Lạnh & Vớ Snitch Vàng (3 Phase)',
      maxHp: 680,
      phases: 3,
      radius: 44,
      shielded: true
    }
  }
];

function buildLevel(spec, idx) {
  const platforms = [];
  const springs = [];
  const geysers = [];
  const braziers = [];
  const runeGroups = [];
  const pillars = [];
  const hazards = [];
  const shrinkZones = [];
  const checkpoints = [];
  const bonusSocks = [];

  // ---- ZONE 0: Entrance Terrace (0 .. 460) ----
  platforms.push(makePlat(0, -190, 460, 380, 0, { kind: idx === 0 ? 'carpet' : 'stone' }));
  // Decorative side balcony with early co-op high bonus sock (requires 2-stack or toss!)
  platforms.push(makePlat(160, -230, 150, 95, 76, { kind: 'wood' }));
  bonusSocks.push({ x: 235, y: -182, z: 96, kind: 'balcony' });

  // ---- ZONE 1: 3D Traversal & Chasm Crossing (460 .. 1240) ----
  if (idx === 0) {
    // Ch1: Toss gap + hearth stepping islands + twin rune bridge
    // Gap from 460..585 (125px: solo jump ~95px max, toss or dash+anchor crosses!)
    platforms.push(makePlat(580, -170, 280, 340, 0, { kind: 'carpet' }));
    springs.push({ x: 525, y: 120, z: -8, r: 26, power: 14.8 }); // solo/safety side spring pad
    // Elevated hearth mantel shelf
    platforms.push(makePlat(650, -220, 160, 90, 62, { kind: 'stone' }));
    bonusSocks.push({ x: 730, y: -175, z: 82, kind: 'ledge' });
    // Diagonal 3D stepping stones across ember pit (860 .. 1240)
    platforms.push(makePlat(900, -150, 115, 115, 18, { kind: 'stone' }));
    platforms.push(makePlat(1025, 25, 115, 115, 34, { kind: 'stone' }));
    platforms.push(makePlat(1140, -110, 120, 130, 16, { kind: 'stone' }));
    bonusSocks.push({ x: 1082, y: 82, z: 56, kind: 'island' });
  } else if (idx === 1) {
    // Ch2: Great Hall floating banquet tables + conveyor dishes + rolling pumpkins
    platforms.push(makePlat(500, -200, 310, 155, 20, { kind: 'wood' }));
    platforms.push(makePlat(500, 45, 310, 155, 20, { kind: 'wood' }));
    bonusSocks.push({ x: 655, y: 0, z: 52, kind: 'gap_hover' });
    platforms.push(makePlat(855, -180, 385, 360, 0, { kind: 'conveyor', vx: -1.35, vy: 0 }));
    hazards.push({ kind: 'roller', x: 960, y: -90, z: 0, vx: 0, vy: 2.6, minY: -155, maxY: 155, r: 22 });
    hazards.push({ kind: 'roller', x: 1110, y: 90, z: 0, vx: 0, vy: -2.6, minY: -155, maxY: 155, r: 22 });
    bonusSocks.push({ x: 1035, y: -145, z: 24, kind: 'conveyor' });
  } else if (idx === 2) {
    // Ch3: Charms wind updraft geysers + floating spellbook islands + house-tinted ledges
    geysers.push({ x: 525, y: 0, w: 90, d: 180, zBase: -40, zTop: 125, force: 1.18 });
    platforms.push(makePlat(610, -165, 150, 130, 72, { kind: 'house', house: 0 }));
    platforms.push(makePlat(610, 35, 150, 130, 72, { kind: 'house', house: 1 }));
    platforms.push(makePlat(625, -45, 130, 90, 52, { kind: 'wood' })); // neutral central spellbook
    bonusSocks.push({ x: 690, y: 0, z: 96, kind: 'sky' });
    platforms.push(makePlat(815, -150, 165, 300, 35, { kind: 'stone', moveY: 55, speed: 0.028, phase: 0 }));
    platforms.push(makePlat(1030, -175, 210, 350, 0, { kind: 'stone' }));
    bonusSocks.push({ x: 895, y: 0, z: 62, kind: 'mover' });
  } else if (idx === 3) {
    // Ch4: Greenhouse puffapod spring pads + crumbling moss bridges
    springs.push({ x: 430, y: -70, z: 0, r: 28, power: 15.6 });
    springs.push({ x: 430, y: 70, z: 0, r: 28, power: 15.6 });
    platforms.push(makePlat(565, -175, 180, 350, 58, { kind: 'wood' }));
    bonusSocks.push({ x: 655, y: 0, z: 82, kind: 'canopy' });
    platforms.push(makePlat(795, -140, 110, 110, 28, { kind: 'crumble' }));
    platforms.push(makePlat(935, 20, 110, 110, 18, { kind: 'crumble' }));
    platforms.push(makePlat(1070, -120, 145, 240, 0, { kind: 'stone' }));
    bonusSocks.push({ x: 850, y: -85, z: 52, kind: 'crumble' });
  } else if (idx === 4) {
    // Ch5: Shifting Staircase — multi-tier 3D moving bridges & high tower climb
    platforms.push(makePlat(500, -130, 175, 130, 28, { kind: 'stone', moveY: 70, speed: 0.032, phase: 0 }));
    platforms.push(makePlat(720, 0, 175, 130, 58, { kind: 'stone', moveY: -70, speed: 0.032, phase: 1.5 }));
    platforms.push(makePlat(940, -160, 280, 320, 84, { kind: 'stone' }));
    springs.push({ x: 910, y: 120, z: 0, r: 26, power: 16.5 }); // safety lower catch spring
    platforms.push(makePlat(875, 75, 90, 90, 0, { kind: 'stone' }));
    bonusSocks.push({ x: 805, y: 50, z: 88, kind: 'stair' });
    bonusSocks.push({ x: 1080, y: -110, z: 112, kind: 'tower' });
  } else if (idx === 5) {
    // Ch6: Kitchens — butter ice slide + spinning ladle rotors + baking catapults
    platforms.push(makePlat(460, -195, 430, 390, 0, { kind: 'ice' }));
    hazards.push({ kind: 'spinner', x: 675, y: 0, z: 16, r: 125, angle: 0, speed: 0.042 });
    springs.push({ x: 850, y: -90, z: 0, r: 30, power: 16.2 });
    springs.push({ x: 850, y: 90, z: 0, r: 30, power: 16.2 });
    platforms.push(makePlat(990, -180, 250, 360, 44, { kind: 'wood' }));
    bonusSocks.push({ x: 675, y: -145, z: 24, kind: 'ice' });
    bonusSocks.push({ x: 1110, y: 0, z: 68, kind: 'shelf' });
  } else if (idx === 6) {
    // Ch7: Chamber of Secrets — shrink tether curse + crumbling serpent aqueduct stones
    shrinkZones.push([470, 1020]);
    platforms.push(makePlat(495, -90, 105, 180, 0, { kind: 'stone' }));
    platforms.push(makePlat(635, -130, 105, 140, 12, { kind: 'crumble' }));
    platforms.push(makePlat(775, -10, 105, 140, 24, { kind: 'crumble' }));
    platforms.push(makePlat(915, -110, 115, 220, 10, { kind: 'stone' }));
    platforms.push(makePlat(1065, -185, 185, 370, 0, { kind: 'stone' }));
    bonusSocks.push({ x: 688, y: -60, z: 36, kind: 'aqueduct' });
    bonusSocks.push({ x: 970, y: 0, z: 36, kind: 'serpent' });
  } else {
    // Ch8: Courtyard Blizzard — ice + wind geyser + crumbling bridge + spinning frost blades
    platforms.push(makePlat(460, -180, 260, 360, 0, { kind: 'ice' }));
    hazards.push({ kind: 'spinner', x: 590, y: 0, z: 16, r: 115, angle: 0.7, speed: -0.048 });
    geysers.push({ x: 765, y: 0, w: 95, d: 220, zBase: -45, zTop: 120, force: 1.22 });
    platforms.push(makePlat(890, -145, 130, 125, 65, { kind: 'crumble' }));
    platforms.push(makePlat(890, 20, 130, 125, 65, { kind: 'crumble' }));
    platforms.push(makePlat(1065, -190, 185, 380, 25, { kind: 'stone' }));
    bonusSocks.push({ x: 812, y: 0, z: 108, kind: 'blizzard_sky' });
    bonusSocks.push({ x: 955, y: -82, z: 90, kind: 'battlement' });
  }

  // ---- CHECKPOINT 1 & ZONE 2: Co-op Sanctum & Rune/Brazier Puzzle (1240 .. 2080) ----
  const cp1X = 1285;
  checkpoints.push({ x: cp1X, y: 0, z: idx === 4 ? 84 : idx === 5 ? 44 : idx === 7 ? 25 : 0 });
  const z2 = checkpoints[0].z;
  platforms.push(makePlat(1235, -210, 530, 420, z2, { kind: idx === 5 ? 'ice' : 'stone' }));

  // Co-op Rune Seal + Twin Spell Braziers that unlock Drawbridge Gate #0 across the Sanctum Chasm!
  runeGroups.push({
    id: 0,
    gateId: 0,
    unlocked: false,
    timer: 0,
    holdTicks: 0, // stays open once solved!
    plates: [
      { x: 1410, y: -105, z: z2, r: 30 },
      { x: 1410, y: 105,  z: z2, r: 30 },
      { x: 1545, y: -95,  z: z2, r: 30 },
      { x: 1545, y: 95,   z: z2, r: 30 }
    ]
  });
  braziers.push(
    { id: 0, gateId: 0, x: 1665, y: -155, z: z2 + 18, lit: false },
    { id: 1, gateId: 0, x: 1665, y: 155,  z: z2 + 18, lit: false }
  );
  // High alcove in Sanctum for a skillful stack/toss bonus sock
  platforms.push(makePlat(1445, -235, 140, 85, z2 + 78, { kind: 'wood' }));
  bonusSocks.push({ x: 1515, y: -192, z: z2 + 98, kind: 'sanctum_high' });

  if (idx >= 2) {
    // Rotating hazard or moving obstacle inside Sanctum to keep co-op coordination lively
    hazards.push({ kind: 'roller', x: 1480, y: 0, z: z2, vx: 2.2, vy: 0, minX: 1355, maxX: 1620, r: 20 });
  }

  // Drawbridge across Sanctum Abyss (1765 .. 2050) — solidifies when Gate #0 is unlocked!
  platforms.push(makePlat(1765, -120, 290, 240, z2, { kind: 'bridge', gateId: 0 }));
  bonusSocks.push({ x: 1910, y: 0, z: z2 + 26, kind: 'bridge_center' });

  // ---- CHECKPOINT 2 & ZONE 3: GRAND BOSS / GUARDIAN ARENA (2050 .. 2980) ----
  const arenaZ = 0;
  // Step-down / arrival terrace before Boss Arena
  platforms.push(makePlat(2050, -240, 860, 480, arenaZ, { kind: idx === 5 ? 'ice' : idx === 0 ? 'carpet' : 'stone' }));
  checkpoints.push({ x: 2115, y: 0, z: arenaZ });

  // Tactical 3D Arena Architecture (Cover Pillars, Corner Balconies, Springs & Patronus Braziers!)
  pillars.push(
    { x: 2330, y: -135, z: arenaZ, r: 24, h: 95 },
    { x: 2330, y: 135,  z: arenaZ, r: 24, h: 95 },
    { x: 2660, y: -135, z: arenaZ, r: 24, h: 95 },
    { x: 2660, y: 135,  z: arenaZ, r: 24, h: 95 }
  );
  // Elevated side balconies in Boss Arena for aerial spells, dodging ground shockwaves, & catching Snitch!
  platforms.push(makePlat(2415, -245, 175, 78, 58, { kind: 'wood' }));
  platforms.push(makePlat(2415, 167,  175, 78, 58, { kind: 'wood' }));
  springs.push(
    { x: 2245, y: -175, z: arenaZ, r: 25, power: 14.5 },
    { x: 2245, y: 175,  z: arenaZ, r: 25, power: 14.5 }
  );
  // Arena Patronus Braziers (help weaken Boss phase wards & banish Dementor vortex!)
  braziers.push(
    { id: 2, gateId: -1, arena: true, x: 2280, y: -195, z: 16, lit: false },
    { id: 3, gateId: -1, arena: true, x: 2710, y: 195,  z: 16, lit: false }
  );
  bonusSocks.push({ x: 2502, y: -206, z: 80, kind: 'arena_balcony' });
  bonusSocks.push({ x: 2502, y: 206,  z: 80, kind: 'arena_balcony_2' });

  // ---- EXIT SANCTUARY PORTAL (2910 .. 3220) ----
  // Bridge + Grand Exit Gate opens once Boss drops the Master Relic Sock!
  platforms.push(makePlat(2910, -170, 310, 340, 0, { kind: 'carpet' }));

  return {
    ...spec,
    index: idx,
    width: 3220,
    length: 3220,
    depth: 500,
    platforms,
    springs,
    geysers,
    braziers,
    runeGroups,
    pillars,
    hazards,
    shrinkZones,
    checkpoints,
    bonusSocks,
    arenaTriggerX: 2150,
    arenaCenter: { x: 2505, y: 0, z: 0 },
    door: [3095, 0, 0] // [x, y, z]
  };
}

const levels = CHAPTER_SPECS.map(buildLevel);

// ============================================================================
// DETERMINISTIC RNG & GEOMETRY HELPERS
// ============================================================================

function nextRand(room) {
  room._seed = ((room._seed || 1234567) * 1664525 + 1013904223) >>> 0;
  return (room._seed & 0xfffffff) / 0x10000000;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist2D(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function pointToSegment2D(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return { dist: Math.hypot(px - ax, py - ay), t: 0, cx: ax, cy: ay };
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / lenSq, 0, 1);
  const cx = ax + t * vx, cy = ay + t * vy;
  return { dist: Math.hypot(px - cx, py - cy), t, cx, cy };
}

function livePlatform(plat, ticks, room) {
  let x = plat.x, y = plat.y, z = plat.z;
  if (plat.moveX || plat.moveY || plat.moveZ) {
    const s = Math.sin(ticks * (plat.speed || 0.03) + (plat.phase || 0));
    x += (plat.moveX || 0) * s;
    y += (plat.moveY || 0) * s;
    z += (plat.moveZ || 0) * s;
  }
  let active = true;
  if (plat.gateId >= 0) {
    const g = (room.runeState || [])[plat.gateId];
    active = !!(g && g.open);
  }
  return { ...plat, x, y, z, active };
}

function platformUsable(plat, player, numPlayers) {
  if (!plat.active) return false;
  if (plat.collapsed) return false;
  if (plat.kind === 'house' && plat.house >= 0) {
    const allowed = Math.min(4, Math.max(2, numPlayers));
    const playerHouse = ((player.house ?? 0) % allowed + allowed) % allowed;
    const reqHouse = plat.house % allowed;
    return playerHouse === reqHouse;
  }
  return true;
}

function activeRuneCount(group, numPlayers) {
  return clamp(numPlayers, 2, group.plates.length);
}

// ============================================================================
// ROOM INITIALIZATION & PLAYER STATE
// ============================================================================

function ensurePlayers(room) {
  const raw = room.players || [];
  // Solo-friendly: if room.soloBot is enabled and only 1 human is in local mode, spawn Winky AI Companion!
  if (room.allowBot && raw.length === 1 && !raw[0].isBot) {
    raw.push({
      id: 'bot_winky',
      name: 'Winky (AI)',
      house: (Number(raw[0].house || 0) + 3) % 4,
      hat: 'teacosy',
      cape: 'scarf',
      isBot: true,
      connected: true,
      keys: {}
    });
  }
  return raw;
}

function initPlayerAt(p, idx, spawnX, spawnY, spawnZ) {
  const row = Math.floor(idx / 2);
  const side = (idx % 2 === 0 ? -1 : 1) * (28 + row * 12);
  p.x = spawnX - row * 38;
  p.y = clamp(spawnY + side, -140, 140);
  p.z = spawnZ;
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;
  p.kickX = 0;
  p.kickY = 0;
  p.aimX = 1;
  p.aimY = 0;
  p.facing = 1;
  p.onGround = true;
  p.groundZ = spawnZ;
  p.coyote = PHYS.coyoteMax;
  p.jumpBuf = 0;
  p.dashTicks = 0;
  p.dashCd = 0;
  p.spellCd = 0;
  p.castPulse = 0;
  p.anchor = false;
  p.hauling = false;
  p.dangling = false;
  p.dangleTicks = 0;
  p.standingTicks = 0;
  p.stackHeight = 0;
  p.carryingPlayer = false;
  p.invincible = 85;
  p.dead = 0;
  p.ready = false;
  p.stretch = 1;
  p.house = Number.isInteger(p.house) ? ((p.house % 4) + 4) % 4 : (idx % 4);
  p.hat = p.hat || HATS[idx % HATS.length].id;
  p.cape = p.cape || CAPES[idx % CAPES.length].id;
  p.keys = p.keys || {};
}

function initBoss(lv, diff, numPlayers) {
  const spec = lv.boss;
  const scale = (1 + Math.max(0, numPlayers - 2) * 0.16) * diff.bossHpMult;
  const maxHp = Math.round(spec.maxHp * scale);
  return {
    kind: spec.kind,
    name: spec.name,
    title: spec.title,
    x: lv.arenaCenter.x + 115,
    y: 0,
    z: spec.kind === 'arch_wraith' ? 28 : 0,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: spec.radius,
    hp: maxHp,
    maxHp,
    phase: 1,
    maxPhases: spec.phases,
    active: false,
    defeated: false,
    shield: false,
    shieldHp: 0,
    stunTicks: 0,
    aiTimer: 45,
    state: 'idle', // 'idle' | 'telegraph' | 'charge' | 'slam' | 'barrage' | 'vortex' | 'stunned'
    targetX: lv.arenaCenter.x,
    targetY: 0,
    flash: 0,
    angle: 0
  };
}

function init(room) {
  const levelIdx = clamp(Number(room.level) || 0, 0, levels.length - 1);
  room.level = levelIdx;
  const lv = levels[levelIdx];
  const diff = DIFFICULTIES[room.difficulty] || DIFFICULTIES.standard;
  room.difficulty = diff.id;

  ensurePlayers(room);
  const n = Math.max(1, room.players.length);

  room.status = 'playing';
  room.ticks = 0;
  room.elapsed = 0;
  room._seed = 9876543 + levelIdx * 7919 + n * 131;
  room.key = false;                 // True once Relic Sock is picked up!
  room.relicSock = {
    spawned: false,
    collected: false,
    flying: lv.boss.kind === 'arch_wraith',
    x: lv.arenaCenter.x + 80,
    y: 0,
    z: 24
  };

  room.checkpointIdx = -1;
  room.checkpointsPassed = 0;
  room.checkpointPos = { x: 110, y: 0, z: 0 };
  room.teamRespawn = 0;
  room.runDeaths = 0;
  room.deaths = room.deaths || 0;
  room.maxHearts = diff.maxTeamHearts;
  room.hearts = diff.maxTeamHearts;
  room.combo = 0;
  room.maxCombo = 0;
  room.surgeCount = 0;
  room.dangleTotal = 0;
  room.pranks = 0;
  room.bumps = 0;
  room.screenShake = 0;
  room.hitstop = 0;

  room.socksCarried = [];
  room.socksBanked = [];

  // Dynamic world states
  room.crumblingState = lv.platforms
    .map((p, idx) => p.kind === 'crumble' ? { platIdx: idx, timer: 0, collapsed: false } : null)
    .filter(Boolean);

  room.runeState = lv.runeGroups.map(g => ({
    id: g.id,
    gateId: g.gateId,
    open: false,
    timer: 0,
    litPlates: []
  }));

  room.brazierState = lv.braziers.map(b => ({
    id: b.id,
    gateId: b.gateId,
    arena: !!b.arena,
    x: b.x,
    y: b.y,
    z: b.z,
    lit: false
  }));

  room.hazardState = lv.hazards.map(h => ({ ...h }));
  room.projectiles = [];     // Friendly spells & enemy/boss orbs/meteors
  room.shockwaves = [];      // Expanding 3D ground rings { x, y, z, r, maxR, speed, friendly }
  room.tetherSurges = [];    // Active Patronus tether beams { aId, bId, ticks }
  room.events = [];          // Ephemeral audio/VFX cues for the latest snapshot

  room.boss = initBoss(lv, diff, n);

  room.players.forEach((p, i) => initPlayerAt(p, i, 110, 0, 0));
  return room;
}

// ============================================================================
// SMART AI COMPANION ("WINKY BOT") FOR SOLO PLAY
// ============================================================================

function updateBotInputs(room, bot, idx) {
  const lv = levels[room.level];
  const leader = room.players.find(p => !p.isBot && p.dead <= 0) || room.players[0];
  if (!leader || leader === bot) {
    bot.keys = {};
    return;
  }

  const keys = { left: false, right: false, up: false, down: false, jump: false, spell: false, toss: false, anchor: false };

  // 1. Emergency: If leader is dangling in a chasm, brace Anchor immediately to haul them up!
  if (leader.dangling || leader.z < -8) {
    if (bot.onGround) {
      keys.anchor = true;
      keys.left = leader.x > bot.x;
      keys.right = leader.x < bot.x;
      bot.keys = keys;
      return;
    }
  }

  // 2. Co-op Rune Puzzle: If near an unsolved rune group, stand on the second rune plate!
  for (let gi = 0; gi < lv.runeGroups.length; gi++) {
    const rs = room.runeState[gi];
    const grp = lv.runeGroups[gi];
    if (!rs.open && Math.abs(leader.x - grp.plates[0].x) < 280) {
      const targetPlate = grp.plates[Math.min(1, grp.plates.length - 1)];
      const dx = targetPlate.x - bot.x, dy = targetPlate.y - bot.y;
      if (Math.hypot(dx, dy) > 14) {
        if (dx > 8) keys.right = true; else if (dx < -8) keys.left = true;
        if (dy > 8) keys.down = true;  else if (dy < -8) keys.up = true;
        if (targetPlate.z > bot.z + 12 && bot.onGround) keys.jump = true;
      } else if (room.ticks % 45 === 0) {
        // Light nearby unlit sanctum braziers with spells while holding plate!
        const unlit = room.brazierState.find(b => !b.lit && Math.hypot(b.x - bot.x, b.y - bot.y) < 340);
        if (unlit) {
          const d = Math.hypot(unlit.x - bot.x, unlit.y - bot.y) || 1;
          bot.aimX = (unlit.x - bot.x) / d;
          bot.aimY = (unlit.y - bot.y) / d;
          keys.spell = true;
        }
      }
      bot.keys = keys;
      return;
    }
  }

  // 3. Boss Combat Synergy: Follow leader at good tether angle, jump shockwaves, & sync Patronus Surge!
  const boss = room.boss;
  if (boss && boss.active && !boss.defeated) {
    // Position across from leader so the tether cuts through the boss!
    const desiredX = clamp(boss.x - (leader.x - boss.x) * 0.65, lv.arenaTriggerX + 60, lv.arenaCenter.x + 320);
    const desiredY = clamp(-leader.y * 0.75, -175, 175);
    const dx = desiredX - bot.x, dy = desiredY - bot.y;
    if (Math.abs(dx) > 22) { if (dx > 0) keys.right = true; else keys.left = true; }
    if (Math.abs(dy) > 22) { if (dy > 0) keys.down = true; else keys.up = true; }

    // Jump incoming shockwaves!
    for (const sw of room.shockwaves) {
      if (sw.friendly) continue;
      const dist = dist2D(bot.x, bot.y, sw.x, sw.y);
      if (Math.abs(dist - sw.r) < 36 && bot.onGround) keys.jump = true;
    }

    // Anchor during Boss vortex pull
    if (boss.state === 'vortex' && bot.onGround) keys.anchor = true;

    // Aim at boss & synchronize spell whenever leader casts (triggers Patronus Tether Surge!) or periodically
    const bDist = dist2D(bot.x, bot.y, boss.x, boss.y) || 1;
    bot.aimX = (boss.x - bot.x) / bDist;
    bot.aimY = (boss.y - bot.y) / bDist;
    if (leader.castPulse > 0 || room.ticks % 38 === 0) keys.spell = true;

    bot.keys = keys;
    return;
  }

  // 4. Default Companion Follow + Relic/Exit navigation
  let goalX = leader.x - 42;
  let goalY = leader.y + (idx % 2 ? 34 : -34);
  if (room.key && leader.x > lv.door[0] - 180) {
    goalX = lv.door[0] - 25;
    goalY = 0;
  }
  const dx = goalX - bot.x, dy = goalY - bot.y;
  if (dx > 18) keys.right = true; else if (dx < -18) keys.left = true;
  if (dy > 16) keys.down = true;  else if (dy < -16) keys.up = true;

  // Jump if leader is higher or jumping, or if approaching a gap edge!
  if ((leader.z > bot.z + 20 || (!leader.onGround && leader.vz > 3)) && bot.onGround) {
    keys.jump = true;
  }
  // Keep moving slightly in Hardcore mode so Winky never triggers Standing Death!
  if (room.difficulty === 'hardcore' && bot.standingTicks > 65) {
    keys.jump = true;
  }

  bot.keys = keys;
}

// ============================================================================
// TEAM WIPEOUT & CHECKPOINT RESPAWN
// ============================================================================

function triggerTeamWipe(room, reason = 'wipe') {
  if (room.teamRespawn > 0 || room.status !== 'playing') return;
  const diff = DIFFICULTIES[room.difficulty] || DIFFICULTIES.standard;
  room.teamRespawn = diff.respawnTicks;
  room.deaths = (room.deaths || 0) + 1;
  room.runDeaths = (room.runDeaths || 0) + 1;
  room.hearts = diff.maxTeamHearts;
  room.combo = 0;
  room.socksCarried = []; // Unbanked bonus socks return to the map!
  room.projectiles = [];
  room.shockwaves = [];
  room.tetherSurges = [];
  room.screenShake = Math.max(room.screenShake || 0, 14);
  room.events.push({ type: 'wipe', reason, tick: room.ticks });

  room.players.forEach(p => {
    p.dead = diff.respawnTicks;
    p.vx = p.vy = p.vz = 0;
  });

  // If wiped in Boss Arena before defeating boss, reset boss cleanly for a fair retry
  if (room.boss && !room.boss.defeated) {
    const lv = levels[room.level];
    room.boss = initBoss(lv, diff, room.players.length);
    room.brazierState.forEach(b => { if (b.arena) b.lit = false; });
  }
}

function damageTeam(room, amount, sourcePlayer, reason) {
  if (room.teamRespawn > 0) return;
  if (sourcePlayer && sourcePlayer.invincible > 0) return;
  if (sourcePlayer) {
    sourcePlayer.invincible = 55;
    sourcePlayer.stretch = 0.72;
  }
  room.bumps = (room.bumps || 0) + 1;
  room.combo = 0;
  room.hearts = Math.max(0, (room.hearts || 1) - amount);
  room.screenShake = Math.max(room.screenShake || 0, 9);
  room.events.push({ type: 'hurt', reason, x: sourcePlayer?.x || 0, y: sourcePlayer?.y || 0, z: sourcePlayer?.z || 0 });
  if (room.hearts <= 0) {
    triggerTeamWipe(room, reason || 'damage');
  }
}

function respawnTeam(room) {
  const cp = room.checkpointPos || { x: 110, y: 0, z: 0 };
  room.crumblingState.forEach(c => { c.timer = 0; c.collapsed = false; });
  room.players.forEach((p, i) => initPlayerAt(p, i, cp.x, cp.y, cp.z));
  room.events.push({ type: 'respawn', x: cp.x, y: cp.y, z: cp.z });
}

// ============================================================================
// 3D GOLDEN TETHER & PATRONUS SURGE SOLVER
// ============================================================================

function solveGoldenTether(room, solids, numPlayers) {
  const diff = DIFFICULTIES[room.difficulty] || DIFFICULTIES.standard;
  const lv = levels[room.level];
  const alive = room.players.filter(p => p.dead <= 0);
  if (alive.length < 2) return;

  for (let i = 0; i < alive.length - 1; i++) {
    const a = alive[i];
    const b = alive[i + 1];

    // Check Patronus Tether Surge trigger (both cast within window!)
    if (a.castPulse > 0 && b.castPulse > 0) {
      a.castPulse = 0;
      b.castPulse = 0;
      const existing = room.tetherSurges.find(s => s.aId === a.id && s.bId === b.id);
      if (existing) existing.ticks = PHYS.surgeDuration;
      else room.tetherSurges.push({ aId: a.id, bId: b.id, ticks: PHYS.surgeDuration, hitIds: [] });
      room.surgeCount = (room.surgeCount || 0) + 1;
      room.combo = (room.combo || 0) + 2;
      room.maxCombo = Math.max(room.maxCombo || 0, room.combo);
      room.hitstop = 2;
      room.screenShake = Math.max(room.screenShake || 0, 7);
      room.events.push({ type: 'surge', ax: a.x, ay: a.y, az: a.z + 22, bx: b.x, by: b.y, bz: b.z + 22 });
    }

    const midX = (a.x + b.x) * 0.5;
    const inShrink = lv.shrinkZones.some(([z1, z2]) => midX >= z1 && midX <= z2);
    let rest = inShrink ? 95 : diff.ropeRest;
    let maxDist = inShrink ? 138 : diff.ropeMax;

    // Adaptive elevation slack when climbing 3D balconies (while neither elf is falling into a chasm)
    const dzAbs = Math.abs(a.z - b.z);
    if (!inShrink && a.z >= -4 && b.z >= -4 && dzAbs > 48) {
      rest = Math.max(rest, Math.hypot(120, dzAbs));
      maxDist = Math.max(maxDist, rest + 75);
    }

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.001) continue;

    const nx = dx / d, ny = dy / d, nz = dz / d;

    // Active Anchor Reel-In: An anchored elf on solid ground reels up a dangling partner even before full slack!
    if (b.z < -8 && !b.onGround && a.onGround && a.anchor) {
      b.dangling = true;
      a.hauling = true;
      const reel = a.house === 3 ? 6.8 : 5.4;
      b.vz = Math.max(b.vz, reel);
      b.z += a.house === 3 ? 3.6 : 2.8;
      b.vx += -nx * 1.45;
      b.vy += -ny * 1.45;
    } else if (a.z < -8 && !a.onGround && b.onGround && b.anchor) {
      a.dangling = true;
      b.hauling = true;
      const reel = b.house === 3 ? 6.8 : 5.4;
      a.vz = Math.max(a.vz, reel);
      a.z += b.house === 3 ? 3.6 : 2.8;
      a.vx += nx * 1.45;
      a.vy += ny * 1.45;
    }

    if (d <= rest) continue;

    const pull = Math.min(2.8, (d - rest) * 0.045);

    // Chasm Dangling & Anchor Hauling when rope is taut
    const aAnchored = a.onGround && (a.anchor || a.z >= b.z + 18);
    const bAnchored = b.onGround && (b.anchor || b.z >= a.z + 18);

    if (b.z < -8 && a.onGround) {
      b.dangling = true;
      a.hauling = a.anchor || (a.house === 3); // Hufflepuff natural hauling boost!
      const haulBoost = a.anchor ? (a.house === 3 ? 6.2 : 4.8) : 1.9;
      b.vz = Math.max(b.vz, haulBoost);
      b.z += a.anchor ? 3.2 : 1.1;
      b.vx += -nx * pull * 1.35;
      b.vy += -ny * pull * 1.35;
      if (!a.anchor) {
        a.kickX += nx * pull * 0.45;
        a.kickY += ny * pull * 0.45;
      }
    } else if (a.z < -8 && b.onGround) {
      a.dangling = true;
      b.hauling = b.anchor || (b.house === 3);
      const haulBoost = b.anchor ? (b.house === 3 ? 6.2 : 4.8) : 1.9;
      a.vz = Math.max(a.vz, haulBoost);
      a.z += b.anchor ? 3.2 : 1.1;
      a.vx += nx * pull * 1.35;
      a.vy += ny * pull * 1.35;
      if (!b.anchor) {
        b.kickX -= nx * pull * 0.45;
        b.kickY -= ny * pull * 0.45;
      }
    } else {
      const aWeight = aAnchored ? 0.14 : 0.5;
      const bWeight = bAnchored ? 0.14 : 0.5;
      a.kickX += nx * pull * aWeight * 1.5;
      a.kickY += ny * pull * aWeight * 1.5;
      b.kickX -= nx * pull * bWeight * 1.5;
      b.kickY -= ny * pull * bWeight * 1.5;
    }

    // Hard max-length positional solver so the party stays genuinely tethered
    if (d > maxDist) {
      const excess = d - maxDist;
      const aShare = aAnchored ? 0.12 : (bAnchored ? 0.88 : 0.5);
      const bShare = 1 - aShare;
      movePlayerClamped(a, nx * excess * aShare, ny * excess * aShare, nz * excess * aShare * 0.5, solids, numPlayers, lv);
      movePlayerClamped(b, -nx * excess * bShare, -ny * excess * bShare, -nz * excess * bShare * 0.5, solids, numPlayers, lv);
    }
  }
}

function movePlayerClamped(p, dx, dy, dz, solids, numPlayers, lv) {
  const nx = clamp(p.x + dx, 24, lv.length - 24);
  const ny = clamp(p.y + dy, -238, 238);
  const nz = p.z + dz;
  if (!collidesSolid3D(nx, p.y, p.z, solids, p, numPlayers, lv.pillars)) p.x = nx;
  if (!collidesSolid3D(p.x, ny, p.z, solids, p, numPlayers, lv.pillars)) p.y = ny;
  if (!collidesSolid3D(p.x, p.y, nz, solids, p, numPlayers, lv.pillars)) p.z = nz;
}

function collidesSolid3D(x, y, z, solids, player, numPlayers, pillars) {
  // Check stone pillars
  for (const pil of pillars || []) {
    if (z < pil.z + pil.h && z + PH > pil.z) {
      if (dist2D(x, y, pil.x, pil.y) < PR + pil.r) return true;
    }
  }
  // Check 3D platform side walls (allow small 10-unit step-up lip for smooth feel!)
  for (const s of solids) {
    if (!platformUsable(s, player, numPlayers)) continue;
    const topZ = s.z;
    const botZ = s.z - s.h;
    if (z + 10 < topZ && z + PH > botZ) {
      if (x + PR > s.x && x - PR < s.x + s.w && y + PR > s.y && y - PR < s.y + s.d) {
        return true;
      }
    }
  }
  return false;
}

// ============================================================================
// MULTI-PHASE BOSS AI & PATRONUS INTERACTIONS
// ============================================================================

function updateBoss(room, lv, diff) {
  const boss = room.boss;
  if (!boss || boss.defeated) return;

  const alive = room.players.filter(p => p.dead <= 0);
  if (!alive.length) return;

  // Activate boss when any elf crosses into the Arena!
  if (!boss.active) {
    if (alive.some(p => p.x >= lv.arenaTriggerX)) {
      boss.active = true;
      boss.aiTimer = 42;
      room.events.push({ type: 'boss_intro', name: boss.name, title: boss.title });
    } else {
      return;
    }
  }

  if (boss.flash > 0) boss.flash--;
  boss.angle += 0.04;

  // Phase transition check!
  const hpRatio = boss.hp / boss.maxHp;
  const targetPhase = boss.maxPhases === 3
    ? (hpRatio <= 0.34 ? 3 : hpRatio <= 0.68 ? 2 : 1)
    : (hpRatio <= 0.52 ? 2 : 1);

  if (targetPhase > boss.phase) {
    boss.phase = targetPhase;
    boss.stunTicks = 0;
    boss.state = 'idle';
    boss.aiTimer = 38;
    // Activate Boss Arcane Ward Shield on phase shift (requires Patronus Tether Surge or 2 lit Arena Braziers!)
    if (lv.boss.shielded) {
      boss.shield = true;
      boss.shieldHp = 100;
    }
    room.shockwaves.push({ x: boss.x, y: boss.y, z: 0, r: 24, maxR: 340, speed: 5.2, friendly: false });
    room.screenShake = Math.max(room.screenShake || 0, 12);
    room.events.push({ type: 'boss_phase', phase: boss.phase, shielded: boss.shield });
  }

  // Lighting both Arena Braziers weakens/cracks the Boss Shield automatically too!
  if (boss.shield) {
    const arenaBraziers = room.brazierState.filter(b => b.arena);
    if (arenaBraziers.length >= 2 && arenaBraziers.every(b => b.lit)) {
      boss.shield = false;
      boss.stunTicks = 95;
      arenaBraziers.forEach(b => { b.lit = false; });
      room.events.push({ type: 'shield_break', x: boss.x, y: boss.y, z: boss.z });
    }
  }

  // Stunned state (vulnerable to bonus damage!)
  if (boss.stunTicks > 0) {
    boss.stunTicks--;
    boss.state = 'stunned';
    boss.vx *= 0.8;
    boss.vy *= 0.8;
    return;
  }

  // Pick nearest live target
  let target = alive[0];
  let bestD = Infinity;
  for (const p of alive) {
    const d = dist2D(boss.x, boss.y, p.x, p.y);
    if (d < bestD) { bestD = d; target = p; }
  }

  boss.aiTimer--;

  // State machine tailored by Boss Archetype
  if (boss.state === 'idle' || boss.state === 'vortex') {
    // Gentle hover/stalk movement inside arena bounds
    const homeX = clamp(target.x + 110, lv.arenaTriggerX + 120, lv.arenaCenter.x + 280);
    const homeY = clamp(target.y * 0.65, -165, 165);
    boss.vx += clamp((homeX - boss.x) * 0.012, -0.32, 0.32);
    boss.vy += clamp((homeY - boss.y) * 0.012, -0.32, 0.32);
    boss.vx *= 0.88;
    boss.vy *= 0.88;

    if (boss.state === 'vortex') {
      // Arch-Wraith / Mandrake pull or push wind!
      const dir = boss.kind === 'mandrake_queen' ? -1 : 1; // Mandrake screams push out; Wraith pulls in!
      for (const p of alive) {
        if (p.anchor) continue;
        const dx = boss.x - p.x, dy = boss.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        p.kickX += (dx / d) * 1.15 * dir;
        p.kickY += (dy / d) * 1.15 * dir;
      }
      if (boss.aiTimer <= 0) {
        boss.state = 'idle';
        boss.aiTimer = 55;
      }
    } else if (boss.aiTimer <= 0) {
      // Choose next signature attack!
      const roll = nextRand(room);
      if (boss.kind === 'knight' || boss.kind === 'cauldron_boss' || (roll < 0.36 && boss.kind !== 'mandrake_queen')) {
        boss.state = 'telegraph';
        boss.targetX = clamp(target.x, lv.arenaTriggerX + 70, lv.arenaCenter.x + 310);
        boss.targetY = clamp(target.y, -185, 185);
        boss.aiTimer = 34; // Clear visual telegraph before charge!
        room.events.push({ type: 'boss_telegraph', kind: 'charge', x: boss.x, y: boss.y });
      } else if (roll < 0.70) {
        boss.state = 'slam';
        boss.aiTimer = 28;
        room.events.push({ type: 'boss_telegraph', kind: 'slam', x: boss.x, y: boss.y });
      } else if (boss.phase >= 2 && (boss.kind === 'arch_wraith' || boss.kind === 'mandrake_queen')) {
        boss.state = 'vortex';
        boss.aiTimer = 85;
        room.events.push({ type: 'boss_vortex', kind: boss.kind });
      } else {
        boss.state = 'barrage';
        boss.aiTimer = 36;
      }
    }
  } else if (boss.state === 'telegraph') {
    boss.vx *= 0.7;
    boss.vy *= 0.7;
    if (boss.aiTimer <= 0) {
      const dx = boss.targetX - boss.x, dy = boss.targetY - boss.y;
      const d = Math.hypot(dx, dy) || 1;
      const spd = (boss.phase >= 2 ? 8.8 : 7.2);
      boss.vx = (dx / d) * spd;
      boss.vy = (dy / d) * spd;
      boss.state = 'charge';
      boss.aiTimer = 34;
      room.events.push({ type: 'boss_charge', x: boss.x, y: boss.y });
    }
  } else if (boss.state === 'charge') {
    if (boss.aiTimer <= 0) {
      boss.state = 'idle';
      boss.aiTimer = boss.phase >= 2 ? 44 : 58;
    }
    // Colliding with a stone Arena Pillar during charge stuns the boss!
    for (const pil of lv.pillars) {
      if (dist2D(boss.x, boss.y, pil.x, pil.y) < boss.radius + pil.r) {
        boss.vx = -boss.vx * 0.4;
        boss.vy = -boss.vy * 0.4;
        boss.stunTicks = 65;
        room.screenShake = Math.max(room.screenShake || 0, 9);
        room.events.push({ type: 'boss_pillar_crash', x: pil.x, y: pil.y });
        break;
      }
    }
  } else if (boss.state === 'slam') {
    boss.vx *= 0.75;
    boss.vy *= 0.75;
    if (boss.aiTimer === 14) boss.vz = 7.5;
    if (boss.aiTimer <= 0) {
      // Emit 3D ground shockwave ring (elves jump over it in z!)
      room.shockwaves.push({
        x: boss.x,
        y: boss.y,
        z: 0,
        r: 28,
        maxR: 380,
        speed: boss.phase >= 2 ? 5.6 : 4.5,
        friendly: false
      });
      room.screenShake = Math.max(room.screenShake || 0, 8);
      room.events.push({ type: 'boss_slam', x: boss.x, y: boss.y });
      boss.state = 'idle';
      boss.aiTimer = boss.phase >= 2 ? 46 : 62;
    }
  } else if (boss.state === 'barrage') {
    if (boss.aiTimer % 12 === 0) {
      const count = boss.phase >= 2 ? 5 : 3;
      const baseAngle = Math.atan2(target.y - boss.y, target.x - boss.x);
      for (let k = 0; k < count; k++) {
        const ang = baseAngle + (k - (count - 1) / 2) * 0.34;
        room.projectiles.push({
          id: 'orb_' + room.ticks + '_' + k,
          friendly: false,
          deflectable: true,
          x: boss.x + Math.cos(ang) * (boss.radius + 8),
          y: boss.y + Math.sin(ang) * (boss.radius + 8),
          z: 22,
          vx: Math.cos(ang) * (boss.phase >= 2 ? 5.4 : 4.4),
          vy: Math.sin(ang) * (boss.phase >= 2 ? 5.4 : 4.4),
          vz: 0,
          r: 12,
          ttl: 110,
          color: '#ff5e7e'
        });
      }
      room.events.push({ type: 'boss_cast', x: boss.x, y: boss.y });
    }
    if (boss.aiTimer <= 0) {
      boss.state = 'idle';
      boss.aiTimer = 54;
    }
  }

  // Integrate Boss 3D motion within Arena
  boss.x = clamp(boss.x + boss.vx, lv.arenaTriggerX + 55, lv.arenaCenter.x + 345);
  boss.y = clamp(boss.y + boss.vy, -205, 205);
  const hoverZ = boss.kind === 'arch_wraith' ? 24 + Math.sin(room.ticks * 0.07) * 8 : 0;
  if (boss.z > hoverZ || boss.vz !== 0) {
    boss.vz -= PHYS.gravity;
    boss.z += boss.vz;
    if (boss.z <= hoverZ) { boss.z = hoverZ; boss.vz = 0; }
  }

  // Boss body contact with players
  for (const p of alive) {
    if (p.invincible > 0 || p.dashTicks > 0) continue;
    if (Math.abs((p.z + PH * 0.5) - (boss.z + 32)) < 42) {
      const d = dist2D(p.x, p.y, boss.x, boss.y);
      if (d < PR + boss.radius - 4) {
        const nx = (p.x - boss.x) / (d || 1), ny = (p.y - boss.y) / (d || 1);
        p.vx = nx * 7.5;
        p.vy = ny * 7.5;
        p.vz = 6.2;
        damageTeam(room, 1, p, 'boss_hit');
      }
    }
  }
}

function hurtBoss(room, rawDamage, isSurge = false) {
  const boss = room.boss;
  if (!boss || !boss.active || boss.defeated) return false;

  if (boss.shield) {
    if (isSurge) {
      boss.shield = false;
      boss.shieldHp = 0;
      boss.stunTicks = 105;
      boss.hp = Math.max(0, boss.hp - Math.round(rawDamage * 0.8));
      room.hitstop = 4;
      room.screenShake = Math.max(room.screenShake || 0, 13);
      room.events.push({ type: 'shield_break', x: boss.x, y: boss.y, z: boss.z });
    } else {
      boss.flash = 4;
      room.events.push({ type: 'shield_clink', x: boss.x, y: boss.y, z: boss.z });
      return false;
    }
  } else {
    const mult = boss.stunTicks > 0 ? 1.45 : 1.0;
    boss.hp = Math.max(0, boss.hp - Math.round(rawDamage * mult));
    boss.flash = 7;
    if (isSurge && boss.stunTicks <= 0) boss.stunTicks = 55;
  }

  if (boss.hp <= 0) {
    boss.hp = 0;
    boss.defeated = true;
    boss.shield = false;
    room.projectiles = room.projectiles.filter(pr => pr.friendly);
    room.shockwaves = [];
    room.hitstop = 6;
    room.screenShake = 16;
    // Spawn the Master Relic Sock! (In Ch. 8 Finale, Golden Snitch Sock hovers & swoops!)
    room.relicSock.spawned = true;
    room.relicSock.x = boss.x;
    room.relicSock.y = boss.y;
    room.relicSock.z = room.relicSock.flying ? 76 : 20;
    room.events.push({ type: 'boss_defeated', name: boss.name, x: boss.x, y: boss.y, z: boss.z });
  }
  return true;
}

// ============================================================================
// MAIN 60HZ AUTHORITATIVE SIMULATION STEP
// ============================================================================

function tick(room) {
  if (!room || room.status !== 'playing') return;

  if (room.events && room.events.length > 24) room.events.length = 0;
  else room.events = [];

  if (room.screenShake > 0) room.screenShake = Math.max(0, room.screenShake - 0.65);
  if (room.hitstop > 0) {
    room.hitstop--;
    return;
  }

  const lv = levels[room.level];
  const diff = DIFFICULTIES[room.difficulty] || DIFFICULTIES.standard;
  room.ticks = (room.ticks || 0) + 1;

  // Handle Team Respawn Countdown
  if (room.teamRespawn > 0) {
    room.teamRespawn--;
    room.players.forEach(p => { if (p.dead > 0) p.dead--; });
    if (room.teamRespawn === 0) respawnTeam(room);
    return;
  }

  const numPlayers = Math.max(1, room.players.length);

  // Update AI Companion inputs if solo bot is present
  room.players.forEach((p, idx) => {
    if (p.isBot && p.dead <= 0) updateBotInputs(room, p, idx);
  });

  // 1. Build live 3D platform list for this tick
  const crumbleLookup = new Map();
  room.crumblingState.forEach(c => crumbleLookup.set(c.platIdx, c));

  const solids = lv.platforms.map((plat, idx) => {
    const lp = livePlatform(plat, room.ticks, room);
    const cr = crumbleLookup.get(idx);
    if (cr) {
      lp.collapsed = cr.collapsed;
      lp.crumbleTimer = cr.timer;
    }
    return lp;
  });

  // 2. Step each Elf in 3D (x, y, z)
  const touchedCrumbles = new Set();

  for (let i = 0; i < room.players.length; i++) {
    const p = room.players[i];
    if (p.dead > 0) { p.dead--; continue; }

    const k = p.keys || {};
    if (p.invincible > 0) p.invincible--;
    if (p.dashCd > 0) p.dashCd--;
    if (p.spellCd > 0) p.spellCd--;
    if (p.castPulse > 0) p.castPulse--;
    p.stretch += (1 - p.stretch) * 0.22;
    p.hauling = false;
    p.carryingPlayer = false;

    // Analog / 8-directional input vector
    let ix = Number.isFinite(k.moveX) ? clamp(k.moveX, -1, 1) : ((k.right ? 1 : 0) - (k.left ? 1 : 0));
    let iy = Number.isFinite(k.moveY) ? clamp(k.moveY, -1, 1) : ((k.down ? 1 : 0) - (k.up ? 1 : 0));
    const iLen = Math.hypot(ix, iy);
    if (iLen > 1) { ix /= iLen; iy /= iLen; }

    if (iLen > 0.12) {
      p.aimX = ix / iLen;
      p.aimY = iy / iLen;
      if (Math.abs(ix) > 0.08) p.facing = ix > 0 ? 1 : -1;
    }

    p.anchor = !!k.anchor && p.onGround;

    // Edge-triggered Jump Buffer + Coyote Time
    const jumpEdge = !!k.jump && !p._prevJump;
    p._prevJump = !!k.jump;
    if (jumpEdge) p.jumpBuf = PHYS.jumpBufMax;
    else if (p.jumpBuf > 0) p.jumpBuf--;

    if (p.onGround) p.coyote = PHYS.coyoteMax;
    else if (p.coyote > 0) p.coyote--;

    // Edge-triggered Toss (if near teammate) OR Arcane Dash-Roll!
    const tossEdge = !!k.toss && !p._prevToss;
    p._prevToss = !!k.toss;
    const dashEdge = !!k.dash && !p._prevDash;
    p._prevDash = !!k.dash;

    if (tossEdge) {
      // Find closest live teammate within 48 units to Wingardium-Toss!
      let mate = null, mateDist = 48;
      for (const other of room.players) {
        if (other === p || other.dead > 0) continue;
        const d3 = Math.hypot(other.x - p.x, other.y - p.y, (other.z - p.z) * 0.7);
        if (d3 < mateDist) { mate = other; mateDist = d3; }
      }
      if (mate) {
        const rangeMult = p.house === 0 ? 1.12 : 1.0; // Gryffindor toss perk!
        mate.vx = p.aimX * PHYS.tossHoriz * rangeMult;
        mate.vy = p.aimY * PHYS.tossHoriz * rangeMult;
        mate.vz = PHYS.tossVert;
        mate.onGround = false;
        mate.boosted = true;
        mate.stretch = 1.42;
        room.pranks = (room.pranks || 0) + 1;
        room.events.push({ type: 'toss', x: mate.x, y: mate.y, z: mate.z });
      } else if (p.dashCd <= 0 && !(diff.noDanglingJump && p.z < -8)) {
        const slytherinCd = p.house === 1 ? 32 : PHYS.dashCooldown;
        p.dashTicks = PHYS.dashTicks;
        p.dashCd = slytherinCd;
        p.invincible = Math.max(p.invincible, 12);
        p.vx = p.aimX * PHYS.dashSpeed;
        p.vy = p.aimY * PHYS.dashSpeed;
        p.stretch = 0.76;
        room.events.push({ type: 'dash', x: p.x, y: p.y, z: p.z });
      }
    } else if (dashEdge && p.dashCd <= 0 && !(diff.noDanglingJump && p.z < -8)) {
      const slytherinCd = p.house === 1 ? 32 : PHYS.dashCooldown;
      p.dashTicks = PHYS.dashTicks;
      p.dashCd = slytherinCd;
      p.invincible = Math.max(p.invincible, 12);
      p.vx = p.aimX * PHYS.dashSpeed;
      p.vy = p.aimY * PHYS.dashSpeed;
      p.stretch = 0.76;
      room.events.push({ type: 'dash', x: p.x, y: p.y, z: p.z });
    }

    // Edge-triggered or held Spell Cast!
    const spellEdge = !!k.spell && !p._prevSpell;
    p._prevSpell = !!k.spell;
    if ((spellEdge || (k.spell && p.spellCd <= 0)) && p.spellCd <= 0) {
      p.spellCd = PHYS.spellCooldown;
      p.castPulse = PHYS.castSyncWindow;
      const houseInfo = HOUSES[p.house % 4];
      const spdMult = p.house === 2 ? 1.24 : 1.0; // Ravenclaw fast/long bolt perk!
      const dmg = p.house === 0 ? 31 : 26;        // Gryffindor spell damage perk!
      room.projectiles.push({
        id: 'sp_' + p.id + '_' + room.ticks,
        ownerId: p.id,
        house: p.house,
        friendly: true,
        damage: dmg,
        x: p.x + p.aimX * 18,
        y: p.y + p.aimY * 18,
        z: p.z + 24,
        vx: p.aimX * PHYS.spellSpeed * spdMult,
        vy: p.aimY * PHYS.spellSpeed * spdMult,
        vz: 0,
        r: 10,
        ttl: p.house === 2 ? 60 : PHYS.spellRangeTicks,
        color: houseInfo.glow
      });
      room.events.push({ type: 'spell', house: p.house, x: p.x, y: p.y, z: p.z + 24 });
    }

    // Execute Buffered Jump if Coyote Time allows (respecting Hardcore No-Dangling-Jump!)
    const blockedDangleJump = diff.noDanglingJump && (p.dangling || p.z < -8);
    if (p.jumpBuf > 0 && p.coyote > 0 && !blockedDangleJump) {
      p.vz = PHYS.jumpVel;
      p.onGround = false;
      p.boosted = false;
      p.coyote = 0;
      p.jumpBuf = 0;
      p.stretch = 1.36;
      room.events.push({ type: 'jump', x: p.x, y: p.y, z: p.z });
    }

    // Variable jump height cut when releasing Jump early
    if (!k.jump && p.vz > 4.6 && !p.boosted) {
      p.vz *= 0.68;
    }

    // Surface properties (ice / conveyor) on current ground platform
    let onIce = false;
    let convVx = 0, convVy = 0;
    if (p.onGround && p._groundPlat) {
      if (p._groundPlat.kind === 'ice') onIce = true;
      if (p._groundPlat.kind === 'conveyor') {
        convVx = p._groundPlat.vx || 0;
        convVy = p._groundPlat.vy || 0;
      }
    }

    // Horizontal Acceleration & Friction
    if (p.dashTicks > 0) {
      p.dashTicks--;
    } else if (p.anchor) {
      const brace = p.house === 3 ? 0.10 : 0.18;
      p.vx *= brace;
      p.vy *= brace;
      p.kickX *= brace;
      p.kickY *= brace;
    } else {
      const accel = p.onGround ? (onIce ? 0.42 : PHYS.accelGround) : PHYS.accelAir;
      const fric = p.onGround ? (onIce ? PHYS.frictionIce : PHYS.frictionGround) : (p.boosted ? 0.96 : PHYS.frictionAir);
      p.vx = (p.vx + ix * accel) * fric;
      p.vy = (p.vy + iy * accel) * fric;
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > PHYS.maxSpeed && !onIce && !p.boosted) {
        p.vx = (p.vx / spd) * PHYS.maxSpeed;
        p.vy = (p.vy / spd) * PHYS.maxSpeed;
      }
    }

    const totalVx = p.vx + p.kickX + convVx;
    const totalVy = p.vy + p.kickY + convVy;
    p.kickX *= 0.72;
    p.kickY *= 0.72;

    // Wind Geysers (Wingardium Updrafts!)
    for (const g of lv.geysers) {
      if (p.x >= g.x - g.w * 0.5 && p.x <= g.x + g.w * 0.5 &&
          p.y >= g.y - g.d * 0.5 && p.y <= g.y + g.d * 0.5 &&
          p.z >= g.zBase && p.z <= g.zTop) {
        p.vz = Math.min(9.6, p.vz + g.force);
        p.onGround = false;
        p.boosted = true;
      }
    }

    // Gravity
    if (p.dashTicks <= 0) {
      p.vz = Math.max(PHYS.maxFall, p.vz - PHYS.gravity);
    }

    // Horizontal X & Y Swept Collision
    const nextX = clamp(p.x + totalVx, 24, lv.length - 24);
    if (!collidesSolid3D(nextX, p.y, p.z, solids, p, numPlayers, lv.pillars)) {
      p.x = nextX;
    } else {
      p.vx = 0;
    }

    const nextY = clamp(p.y + totalVy, -238, 238);
    if (!collidesSolid3D(p.x, nextY, p.z, solids, p, numPlayers, lv.pillars)) {
      p.y = nextY;
    } else {
      p.vy = 0;
    }

    // Vertical Z Movement & Surface Landing Detection
    const prevZ = p.z;
    const wasGrounded = p.onGround;
    p.z += p.vz;
    p.onGround = false;
    p._groundPlat = null;
    p.stackHeight = 0;

    // Find highest usable platform directly beneath (p.x, p.y)
    let highestSurfaceZ = -9999;
    let surfacePlat = null;
    for (let sIdx = 0; sIdx < solids.length; sIdx++) {
      const s = solids[sIdx];
      if (!platformUsable(s, p, numPlayers)) continue;
      if (p.x + PR * 0.75 > s.x && p.x - PR * 0.75 < s.x + s.w &&
          p.y + PR * 0.75 > s.y && p.y - PR * 0.75 < s.y + s.d) {
        if (s.z > highestSurfaceZ && prevZ >= s.z - 12) {
          highestSurfaceZ = s.z;
          surfacePlat = { s, sIdx };
        }
      }
    }
    p.groundZ = highestSurfaceZ > -900 ? highestSurfaceZ : -180;

    if (surfacePlat && p.vz <= 0 && p.z <= surfacePlat.s.z && prevZ >= surfacePlat.s.z - 14) {
      p.z = surfacePlat.s.z;
      if (!wasGrounded && p.vz < -3.5) p.stretch = 0.76; // Juicy landing squash!
      p.vz = 0;
      p.onGround = true;
      p.boosted = false;
      p.dangling = false;
      p._groundPlat = surfacePlat.s;
      if (surfacePlat.s.kind === 'crumble') touchedCrumbles.add(surfacePlat.sIdx);
    }

    // 3D Shoulder Stacking on Teammates!
    if (!p.onGround && p.vz <= 0) {
      for (const other of room.players) {
        if (other === p || other.dead > 0) continue;
        const topShoulder = other.z + 38;
        if (dist2D(p.x, p.y, other.x, other.y) < 28 &&
            p.z <= topShoulder && prevZ >= topShoulder - 16) {
          p.z = topShoulder;
          p.vz = 0;
          p.onGround = true;
          p.dangling = false;
          p.stackHeight = (other.stackHeight || 0) + 1;
          other.carryingPlayer = true;
          break;
        }
      }
    }

    // Spring Mushroom Pads!
    for (const sp of lv.springs) {
      if (dist2D(p.x, p.y, sp.x, sp.y) < sp.r + PR * 0.6 && Math.abs(p.z - sp.z) < 24 && p.vz <= 2) {
        p.vz = sp.power || PHYS.springVel;
        p.onGround = false;
        p.boosted = true;
        p.dangling = false;
        p.stretch = 1.45;
        room.events.push({ type: 'spring', x: sp.x, y: sp.y, z: sp.z });
      }
    }

    // Chasm Dangle Fray & Void Wipe Check
    if (p.z < -12 && !p.onGround) {
      p.dangling = true;
      p.dangleTicks = (p.dangleTicks || 0) + 1;
      room.dangleTotal = (room.dangleTotal || 0) + 1;
      if (p.dangleTicks > diff.ropeFrayTicks || p.z < VOID_Z) {
        triggerTeamWipe(room, 'chasm');
        return;
      }
    } else {
      p.dangling = false;
      p.dangleTicks = 0;
    }
  }

  // 3. Soft Player-to-Player Horizontal Separation (when at same elevation so stacking still works!)
  const alive = room.players.filter(p => p.dead <= 0);
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i], b = alive[j];
      if (Math.abs(a.z - b.z) > 26) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = PR * 1.65;
      if (d > 0.01 && d < minD) {
        const push = (minD - d) * 0.35;
        const nx = dx / d, ny = dy / d;
        movePlayerClamped(a, -nx * push, -ny * push, 0, solids, numPlayers, lv);
        movePlayerClamped(b, nx * push, ny * push, 0, solids, numPlayers, lv);
      }
    }
  }

  // 4. Solve 3D Golden Tether & Co-op Patronus Surges
  solveGoldenTether(room, solids, numPlayers);

  // 5. Hardcore Standing Death Curse Check (AGENTS.md Core Feature!)
  if (diff.standingDeathTicks > 0) {
    for (const p of alive) {
      const atExitSafe = room.key && dist2D(p.x, p.y, lv.door[0], lv.door[1]) < 130;
      const exempt = p.invincible > 0 || p.anchor || p.hauling || p.carryingPlayer || p.stackHeight > 0 || atExitSafe;
      const moving = Math.hypot(p.vx, p.vy) > 0.55 || !p.onGround;
      if (!exempt && !moving) {
        p.standingTicks = (p.standingTicks || 0) + 1;
        if (p.standingTicks >= diff.standingDeathTicks) {
          triggerTeamWipe(room, 'standing_curse');
          return;
        }
      } else {
        p.standingTicks = Math.max(0, (p.standingTicks || 0) - 3);
      }
    }
  }

  // 6. Crumbling Platforms Update
  for (const cr of room.crumblingState) {
    if (cr.collapsed) continue;
    if (touchedCrumbles.has(cr.platIdx)) {
      cr.timer++;
      if (cr.timer >= diff.crumbleTicks) {
        cr.collapsed = true;
        room.events.push({ type: 'crumble', platIdx: cr.platIdx });
      }
    }
  }

  // 7. Co-op Rune Groups & Elemental Braziers
  for (let gi = 0; gi < lv.runeGroups.length; gi++) {
    const grp = lv.runeGroups[gi];
    const rs = room.runeState[gi];
    if (rs.open) continue;
    const req = activeRuneCount(grp, numPlayers);
    const lit = [];
    for (let pi = 0; pi < req; pi++) {
      const pl = grp.plates[pi];
      const stood = alive.some(p => dist2D(p.x, p.y, pl.x, pl.y) <= pl.r + PR * 0.5 && Math.abs(p.z - pl.z) < 20);
      if (stood) lit.push(pi);
    }
    rs.litPlates = lit;

    // Gate unlocks when EITHER all required Runes are stood on simultaneously OR all Braziers for that gate are lit!
    const gateBraziers = room.brazierState.filter(b => b.gateId === grp.gateId);
    const braziersAllLit = gateBraziers.length > 0 && gateBraziers.every(b => b.lit);
    if (lit.length >= req || braziersAllLit) {
      rs.open = true;
      room.events.push({ type: 'gate_open', gateId: grp.gateId });
    }
  }

  // 8. Dynamic Hazards (Rollers & Spinning Blades)
  for (const h of room.hazardState) {
    if (h.kind === 'roller') {
      h.x += h.vx || 0;
      h.y += h.vy || 0;
      if (h.minX !== undefined && (h.x < h.minX || h.x > h.maxX)) h.vx = -h.vx;
      if (h.minY !== undefined && (h.y < h.minY || h.y > h.maxY)) h.vy = -h.vy;
      for (const p of alive) {
        if (p.invincible > 0 || p.dashTicks > 0) continue;
        if (Math.abs(p.z - h.z) < 28 && dist2D(p.x, p.y, h.x, h.y) < PR + h.r) {
          p.vz = 7.8;
          p.vx = (p.x >= h.x ? 1 : -1) * 5.2;
          damageTeam(room, 1, p, 'roller');
        }
      }
    } else if (h.kind === 'spinner') {
      h.angle += h.speed;
      for (let b = 0; b < 4; b++) {
        const ang = h.angle + (b * Math.PI) / 2;
        const bx = h.x + Math.cos(ang) * h.r;
        const by = h.y + Math.sin(ang) * h.r;
        for (const p of alive) {
          if (p.invincible > 0 || p.dashTicks > 0) continue;
          if (Math.abs(p.z - h.z) < 28) {
            const seg = pointToSegment2D(p.x, p.y, h.x, h.y, bx, by);
            if (seg.dist < PR + 8) {
              p.vz = 7.5;
              p.vx = -Math.sin(ang) * 6.5;
              p.vy = Math.cos(ang) * 6.5;
              damageTeam(room, 1, p, 'spinner');
            }
          }
        }
      }
    }
  }

  // 9. Update Patronus Tether Surges (Damages Boss, Breaks Shields, Deflects Orbs, Lights Braziers!)
  for (let s = room.tetherSurges.length - 1; s >= 0; s--) {
    const surge = room.tetherSurges[s];
    surge.ticks--;
    const a = alive.find(p => p.id === surge.aId);
    const b = alive.find(p => p.id === surge.bId);
    if (a && b) {
      // Light any brazier crossed by the electrified Golden Tether!
      for (const br of room.brazierState) {
        if (!br.lit && pointToSegment2D(br.x, br.y, a.x, a.y, b.x, b.y).dist < 38) {
          br.lit = true;
          room.events.push({ type: 'brazier_lit', x: br.x, y: br.y, z: br.z });
        }
      }
      // Hit Boss once per surge activation!
      const boss = room.boss;
      if (boss && boss.active && !boss.defeated && !surge.hitIds.includes('boss')) {
        const seg = pointToSegment2D(boss.x, boss.y, a.x, a.y, b.x, b.y);
        if (seg.dist < boss.radius + 26) {
          surge.hitIds.push('boss');
          hurtBoss(room, 95, true);
        }
      }
      // Evaporate enemy projectiles along the tether!
      for (let pi = room.projectiles.length - 1; pi >= 0; pi--) {
        const pr = room.projectiles[pi];
        if (!pr.friendly && pointToSegment2D(pr.x, pr.y, a.x, a.y, b.x, b.y).dist < pr.r + 22) {
          room.projectiles.splice(pi, 1);
        }
      }
    }
    if (surge.ticks <= 0) room.tetherSurges.splice(s, 1);
  }

  // 10. Update Projectiles (Player Spells & Boss Orbs)
  for (let pi = room.projectiles.length - 1; pi >= 0; pi--) {
    const pr = room.projectiles[pi];
    pr.x += pr.vx;
    pr.y += pr.vy;
    pr.z += pr.vz || 0;
    pr.ttl--;

    // Pillar blocking
    const hitPillar = lv.pillars.some(pil => pr.z < pil.z + pil.h && dist2D(pr.x, pr.y, pil.x, pil.y) < pil.r + pr.r * 0.6);
    if (hitPillar || pr.ttl <= 0 || pr.x < 0 || pr.x > lv.length || Math.abs(pr.y) > 255) {
      room.projectiles.splice(pi, 1);
      continue;
    }

    if (pr.friendly) {
      // Light Braziers!
      let consumed = false;
      for (const br of room.brazierState) {
        if (!br.lit && dist2D(pr.x, pr.y, br.x, br.y) < 28 + pr.r) {
          br.lit = true;
          consumed = true;
          room.events.push({ type: 'brazier_lit', x: br.x, y: br.y, z: br.z });
          break;
        }
      }
      // Deflect Enemy Cursed Orbs!
      if (!consumed) {
        for (const other of room.projectiles) {
          if (!other.friendly && other.deflectable && dist2D(pr.x, pr.y, other.x, other.y) < pr.r + other.r + 8) {
            other.friendly = true;
            other.damage = 45;
            other.vx = -other.vx * 1.35;
            other.vy = -other.vy * 1.35;
            other.color = '#7ef7ff';
            other.ttl = 65;
            consumed = true;
            room.events.push({ type: 'deflect', x: other.x, y: other.y, z: other.z });
            break;
          }
        }
      }
      // Hit Boss!
      const boss = room.boss;
      if (!consumed && boss && boss.active && !boss.defeated) {
        if (dist2D(pr.x, pr.y, boss.x, boss.y) < boss.radius + pr.r && Math.abs(pr.z - (boss.z + 28)) < 46) {
          hurtBoss(room, pr.damage || 26, false);
          consumed = true;
        }
      }
      if (consumed) room.projectiles.splice(pi, 1);
    } else {
      // Enemy projectile vs Players
      for (const p of alive) {
        if (p.invincible > 0 || p.dashTicks > 0) continue;
        if (dist2D(pr.x, pr.y, p.x, p.y) < PR + pr.r && Math.abs(pr.z - (p.z + 22)) < 28) {
          damageTeam(room, 1, p, 'orb');
          room.projectiles.splice(pi, 1);
          break;
        }
      }
    }
  }

  // 11. Update 3D Expanding Ground Shockwaves
  for (let si = room.shockwaves.length - 1; si >= 0; si--) {
    const sw = room.shockwaves[si];
    sw.r += sw.speed;
    if (!sw.friendly) {
      for (const p of alive) {
        if (p.invincible > 0 || p.dashTicks > 0) continue;
        // Jumping above z + 20 cleanly clears the ground shockwave ring!
        if (p.z <= sw.z + 18) {
          const d = dist2D(p.x, p.y, sw.x, sw.y);
          if (Math.abs(d - sw.r) < 15) {
            p.vz = 6.5;
            damageTeam(room, 1, p, 'shockwave');
          }
        }
      }
    }
    if (sw.r >= sw.maxR) room.shockwaves.splice(si, 1);
  }

  // 12. Update Boss AI
  updateBoss(room, lv, diff);

  // 13. Checkpoints & Bonus Socks Collection + Banking
  for (let ci = 0; ci < lv.checkpoints.length; ci++) {
    if (ci <= room.checkpointIdx) continue;
    const cp = lv.checkpoints[ci];
    if (alive.every(p => p.x >= cp.x - 45)) {
      room.checkpointIdx = ci;
      room.checkpointsPassed = ci + 1;
      room.checkpointPos = { x: cp.x, y: cp.y, z: cp.z };
      room.hearts = diff.maxTeamHearts; // Heal squad at checkpoint!
      if (room.socksCarried.length) {
        room.socksBanked.push(...room.socksCarried);
        room.socksCarried = [];
      }
      room.events.push({ type: 'checkpoint', index: ci, x: cp.x, y: cp.y, z: cp.z });
    }
  }

  for (let si = 0; si < lv.bonusSocks.length; si++) {
    if (room.socksBanked.includes(si) || room.socksCarried.includes(si)) continue;
    const bs = lv.bonusSocks[si];
    if (alive.some(p => dist2D(p.x, p.y, bs.x, bs.y) < SOCK_R + PR && Math.abs((p.z + 22) - bs.z) < 34)) {
      room.socksCarried.push(si);
      room.combo = (room.combo || 0) + 1;
      room.maxCombo = Math.max(room.maxCombo || 0, room.combo);
      room.events.push({ type: 'bonus_sock', index: si, x: bs.x, y: bs.y, z: bs.z });
    }
  }

  // 14. Master Relic Sock (Dropped by Chapter Guardian / Swooping Golden Snitch in Finale!)
  if (room.relicSock.spawned && !room.relicSock.collected) {
    const rs = room.relicSock;
    if (rs.flying) {
      rs.x = lv.arenaCenter.x + Math.cos(room.ticks * 0.032) * 165;
      rs.y = Math.sin(room.ticks * 0.048) * 135;
      rs.z = 68 + Math.sin(room.ticks * 0.06) * 20;
    }
    if (alive.some(p => dist2D(p.x, p.y, rs.x, rs.y) < 30 + PR && Math.abs((p.z + 24) - rs.z) < 38)) {
      rs.collected = true;
      room.key = true;
      room.events.push({ type: 'relic_sock', x: rs.x, y: rs.y, z: rs.z });
    }
  }

  // 15. Exit Sanctuary Portal Clearance
  const [doorX, doorY, doorZ] = lv.door;
  alive.forEach(p => {
    p.ready = !!room.key && dist2D(p.x, p.y, doorX, doorY) < 95 && Math.abs(p.z - doorZ) < 40;
  });

  if (room.key && alive.length > 0 && alive.every(p => p.ready)) {
    room.status = 'won';
    room.elapsed = room.ticks / 60;
    if (room.socksCarried.length) {
      room.socksBanked.push(...room.socksCarried);
      room.socksCarried = [];
    }
    room.events.push({ type: 'victory', level: room.level });
  }
}

// ============================================================================
// SCORING, RANKS & SNAPSHOT SERIALIZATION
// ============================================================================

function scoring(room) {
  const lv = levels[room.level] || levels[0];
  const diff = DIFFICULTIES[room.difficulty] || DIFFICULTIES.standard;
  const won = room.status === 'won';
  const seconds = (room.ticks || 0) / 60;

  const checkpoints = Math.round(((room.checkpointsPassed || 0) / Math.max(1, lv.checkpoints.length)) * 1600);
  const bossClear = room.boss?.defeated ? 1000 : 0;
  const sock = room.key ? 600 : 0;
  const finish = won ? 1000 : 0;
  const par = lv.par || 170;
  const speed = won ? Math.max(0, 1000 - Math.floor(Math.max(0, seconds - par) * 5)) : 0;
  const care = won ? Math.max(0, 700 - (room.runDeaths || 0) * 100) : 0;

  const sockTotal = lv.bonusSocks.length;
  const sockCount = (room.socksBanked || []).length;
  const socks = sockCount * SOCK_POINTS + (sockTotal > 0 && sockCount >= sockTotal ? SOCK_SET_BONUS : 0);

  const surgeBadge = won && (room.surgeCount || 0) >= 1;
  const deathlessBadge = won && (room.runDeaths || 0) === 0;
  const bonus = (surgeBadge ? 300 : 0) + (deathlessBadge ? 300 : 0);

  const rawTotal = checkpoints + bossClear + sock + finish + speed + care + socks + bonus;
  const total = Math.round(rawTotal * diff.scoreMult);
  const stars = won ? (total >= 5600 ? 3 : total >= 4400 ? 2 : 1) : 0;
  const rank = !won ? '—' : total >= 6400 ? 'S' : total >= 5600 ? 'A' : total >= 4400 ? 'B' : 'C';

  return {
    checkpoints,
    bossClear,
    sock,
    finish,
    speed,
    care,
    socks,
    sockCount,
    sockTotal,
    bonus,
    difficulty: diff.id,
    scoreMult: diff.scoreMult,
    badges: { surge: surgeBadge, deathless: deathlessBadge, sync: surgeBadge, rope: deathlessBadge },
    total,
    stars,
    rank
  };
}

function snapshot(room) {
  const lv = levels[room.level] || levels[0];
  return {
    edition: 'remake',
    code: room.code,
    host: room.host,
    status: room.status,
    difficulty: room.difficulty || 'standard',
    level: room.level,
    ticks: room.ticks || 0,
    seconds: (room.ticks || 0) / 60,
    elapsed: room.elapsed || 0,
    key: !!room.key,
    relicSock: room.relicSock ? { ...room.relicSock } : null,
    hearts: room.hearts ?? 6,
    maxHearts: room.maxHearts ?? 6,
    combo: room.combo || 0,
    surgeCount: room.surgeCount || 0,
    deaths: room.deaths || 0,
    runDeaths: room.runDeaths || 0,
    checkpointsPassed: room.checkpointsPassed || 0,
    checkpointPos: room.checkpointPos || { x: 110, y: 0, z: 0 },
    teamRespawn: room.teamRespawn || 0,
    spectatorCount: (room.spectators || []).filter(s => s.connected).length,
    socksBanked: [...(room.socksBanked || [])],
    socksCarried: [...(room.socksCarried || [])],
    crumblingState: (room.crumblingState || []).map(c => ({ ...c })),
    runeState: (room.runeState || []).map(r => ({ id: r.id, gateId: r.gateId, open: r.open, litPlates: [...r.litPlates] })),
    brazierState: (room.brazierState || []).map(b => ({ id: b.id, x: b.x, y: b.y, z: b.z, lit: b.lit, arena: b.arena })),
    hazardState: (room.hazardState || []).map(h => ({ ...h })),
    projectiles: (room.projectiles || []).map(pr => ({
      id: pr.id, friendly: pr.friendly, x: pr.x, y: pr.y, z: pr.z, vx: pr.vx, vy: pr.vy, r: pr.r, color: pr.color
    })),
    shockwaves: (room.shockwaves || []).map(sw => ({ x: sw.x, y: sw.y, z: sw.z, r: sw.r, maxR: sw.maxR })),
    tetherSurges: (room.tetherSurges || []).map(ts => ({ aId: ts.aId, bId: ts.bId, ticks: ts.ticks })),
    boss: room.boss ? {
      kind: room.boss.kind,
      name: room.boss.name,
      title: room.boss.title,
      x: room.boss.x,
      y: room.boss.y,
      z: room.boss.z,
      radius: room.boss.radius,
      hp: room.boss.hp,
      maxHp: room.boss.maxHp,
      phase: room.boss.phase,
      maxPhases: room.boss.maxPhases,
      active: room.boss.active,
      defeated: room.boss.defeated,
      shield: room.boss.shield,
      stunTicks: room.boss.stunTicks,
      state: room.boss.state,
      targetX: room.boss.targetX,
      targetY: room.boss.targetY,
      flash: room.boss.flash,
      angle: room.boss.angle
    } : null,
    screenShake: room.screenShake || 0,
    events: [...(room.events || [])],
    score: scoring(room),
    players: (room.players || []).map(p => ({
      id: p.id,
      name: p.name,
      isBot: !!p.isBot,
      connected: p.connected !== false,
      house: p.house || 0,
      hat: p.hat || 'wizard',
      cape: p.cape || 'scarf',
      x: p.x,
      y: p.y,
      z: p.z,
      groundZ: p.groundZ ?? 0,
      vx: p.vx,
      vy: p.vy,
      vz: p.vz,
      aimX: p.aimX ?? 1,
      aimY: p.aimY ?? 0,
      facing: p.facing || 1,
      onGround: !!p.onGround,
      anchor: !!p.anchor,
      hauling: !!p.hauling,
      dangling: !!p.dangling,
      dashTicks: p.dashTicks || 0,
      castPulse: p.castPulse || 0,
      standingTicks: p.standingTicks || 0,
      stackHeight: p.stackHeight || 0,
      invincible: p.invincible || 0,
      dead: p.dead || 0,
      ready: !!p.ready,
      stretch: p.stretch || 1
    })),
    levelMeta: { code: lv.code, name: lv.name, subtitle: lv.subtitle }
  };
}

const api = {
  W, H, PR, PH, VOID_Z, SOCK_R, SOCK_POINTS, SOCK_SET_BONUS,
  HOUSES, HATS, CAPES, DIFFICULTIES, PHYS,
  levels, init, tick, snapshot, scoring,
  livePlatform, platformUsable, activeRuneCount, hurtBoss, triggerTeamWipe
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
}
if (typeof window !== 'undefined') {
  window.RemakeEngine = api;
}
})();
