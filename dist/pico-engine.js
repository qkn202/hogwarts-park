'use strict';

// ============================================================================
// SOCKBOUND PASTEL: PICO PARK × MONUMENT VALLEY EDITION
// Deterministic 60Hz Sequential Impulse Rigid-Body & Co-op Constraint Engine
// Shared identically between Node.js (server.cjs) and Browser (dist/pico-engine.js)
// ============================================================================

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PicoEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PW = 30;
  const PH = 38;
  const GRAV = 0.50;
  const MOVE_ACCEL = 0.78;
  const AIR_ACCEL = 0.52;
  const MAX_VX = 3.85;
  const JUMP_VY = 10.6;
  const COYOTE_TICKS = 7;
  const JUMP_BUFFER_TICKS = 7;
  const SYNC_JUMP_WINDOW = 8; // 133ms simultaneous team jump grace window

  // Authentic Harry Potter House-Elf Cast
  const CAST = [
    {
      id: 'dobby',
      name: 'Dobby',
      title: 'Gia Tinh Tự Do',
      skin: '#f2c6a0',
      innerEar: '#f4978e',
      eyeColor: '#16a34a', // Big emerald-green tennis-ball eyes
      tunicColor: '#efe5d5', // Knotted oatmeal pillowcase
      trimColor: '#ff7b9c',
      earStyle: 'bat',
      noseStyle: 'pointed',
      prop: 'sock',
      sockColor: '#ffd166'
    },
    {
      id: 'winky',
      name: 'Winky',
      title: 'Gia Tinh Bếp Hogwarts',
      skin: '#ecc19c',
      innerEar: '#f28482',
      eyeColor: '#92400e', // Big soulful chestnut eyes
      tunicColor: '#7dd3fc', // Neat sky-blue tea-towel dress
      trimColor: '#fef08a',
      earStyle: 'droop',
      noseStyle: 'petite',
      prop: 'bow',
      sockColor: '#ff9ebb'
    },
    {
      id: 'kreacher',
      name: 'Kreacher',
      title: 'Quản Gia Nhà Black',
      skin: '#dfc0a8',
      innerEar: '#d4a373',
      eyeColor: '#d97706', // Piercing amber eyes + bushy white ear tufts
      tunicColor: '#cbd5e1',
      trimColor: '#5cd6b3',
      earStyle: 'tuft',
      noseStyle: 'bulbous',
      prop: 'locket',
      sockColor: '#5cd6b3'
    },
    {
      id: 'hokey',
      name: 'Hokey',
      title: 'Nghệ Nhân Bánh Mật Ong',
      skin: '#f0c49e',
      innerEar: '#f4978e',
      eyeColor: '#4f46e5',
      tunicColor: '#fde68a', // Warm butter-cream kitchen apron
      trimColor: '#ffffff',
      earStyle: 'perk',
      noseStyle: 'pointed',
      prop: 'glasses',
      sockColor: '#b8a9ff'
    },
    {
      id: 'pitts',
      name: 'Pitts',
      title: 'Gia Tinh Tháp Chuông',
      skin: '#eab996',
      innerEar: '#f4978e',
      eyeColor: '#0284c7',
      tunicColor: '#fecdd3',
      trimColor: '#ffd166',
      earStyle: 'bat',
      noseStyle: 'pointed',
      prop: 'scarf',
      sockColor: '#ff7b9c'
    },
    {
      id: 'pokey',
      name: 'Pokey',
      title: 'Gia Tinh Nhà Kính',
      skin: '#f3caa7',
      innerEar: '#f28482',
      eyeColor: '#15803d',
      tunicColor: '#a7f3d0',
      trimColor: '#fef08a',
      earStyle: 'perk',
      noseStyle: 'petite',
      prop: 'sprout',
      sockColor: '#6ee7b7'
    },
    {
      id: 'mimsy',
      name: 'Mimsy',
      title: 'Gia Tinh Tháp Thiên Văn',
      skin: '#edd0b4',
      innerEar: '#f4978e',
      eyeColor: '#7c3aed',
      tunicColor: '#ddd6fe',
      trimColor: '#fde047',
      earStyle: 'droop',
      noseStyle: 'petite',
      prop: 'star',
      sockColor: '#c4b5fd'
    },
    {
      id: 'pip',
      name: 'Pip',
      title: 'Gia Tinh Hầm Bơ Bia',
      skin: '#f5cba7',
      innerEar: '#f4978e',
      eyeColor: '#b45309',
      tunicColor: '#fed7aa',
      trimColor: '#fb7185',
      earStyle: 'bat',
      noseStyle: 'pointed',
      prop: 'chef',
      sockColor: '#fdba74'
    }
  ];

  const HOUSES = [
    { id: 0, name: 'Gryffindor Pastel', color: '#ff7b9c', accent: '#ffd166' },
    { id: 1, name: 'Slytherin Mint', color: '#5cd6b3', accent: '#e2e8f0' },
    { id: 2, name: 'Ravenclaw Sky', color: '#6ec3ff', accent: '#b8a9ff' },
    { id: 3, name: 'Hufflepuff Honey', color: '#ffc857', accent: '#fff3b0' }
  ];

  // 12 Handcrafted Pico Park × Monument Valley Co-op Stages
  const levels = [
    {
      id: 0,
      code: '01',
      name: 'Tháp Chồng Gia Tinh',
      subtitle: 'Trèo lên vai nhau thành bậc thang lấy Chiếc Vớ Vàng trên vòm cao!',
      mechanic: 'stack',
      palette: 'peach',
      width: 1080
    },
    {
      id: 1,
      code: '02',
      name: 'Khối Đá Khắc Số [N]',
      subtitle: 'Tất cả Gia Tinh phải cùng tì vai mới đẩy nổi khối lập phương lấp vực!',
      mechanic: 'push_block',
      palette: 'mint',
      width: 1120
    },
    {
      id: 2,
      code: '03',
      name: 'Trạm Công Tắc Tiếp Sức',
      subtitle: 'Giữ nút mở cầu cho bạn sang đảo giữa khóa chốt, không bỏ lại ai!',
      mechanic: 'switch_relay',
      palette: 'lavender',
      width: 1160
    },
    {
      id: 3,
      code: '04',
      name: 'Đòn Bẩy Mô-men Xoắn',
      subtitle: 'Cân trọng lượng hai đầu ván bập bênh để nâng đồng đội chạm Vớ Vàng!',
      mechanic: 'seesaw',
      palette: 'honey',
      width: 1120
    },
    {
      id: 4,
      code: '05',
      name: 'Ngọc Tiên Tri Không Chạm Đất',
      subtitle: 'Dùng đầu tâng Quả Cầu Pha Lê bay qua tường chắn vào Bệ Đích!',
      mechanic: 'crystal_volley',
      palette: 'sky',
      width: 1140
    },
    {
      id: 5,
      code: '06',
      name: 'Sợi Dây Vỏ Gối Chung Vận Mệnh',
      subtitle: 'Cả hội buộc chung dây đàn hồi — ghì chân kéo đồng đội lơ lửng qua vực!',
      mechanic: 'tether',
      palette: 'coral',
      width: 1180
    },
    {
      id: 6,
      code: '07',
      name: 'Thang Máy Giới Hạn Tải Trọng',
      subtitle: 'Đi quá đông thang sẽ sụt báo động! Hãy chia lượt lên tháp rồi gọi thang đón bạn.',
      mechanic: 'weight_lift',
      palette: 'periwinkle',
      width: 1120
    },
    {
      id: 7,
      code: '08',
      name: 'Khiên Gương Khúc Xạ Tia Nắng',
      subtitle: 'Người cầm Khiên Gương đón tia sáng chiếu trúng Tinh Thể Khóa để mở bậc thang!',
      mechanic: 'laser_mirror',
      palette: 'sunlit',
      width: 1140
    },
    {
      id: 8,
      code: '09',
      name: 'Đom Đóm Soi Bậc Vô Hình',
      subtitle: 'Chỉ ánh Đèn Lumos mới làm cứng các bậc mây tàng hình — bấm E chuyền đèn qua vực!',
      mechanic: 'lantern',
      palette: 'twilight',
      width: 1180
    },
    {
      id: 9,
      code: '10',
      name: 'Kim Đồng Hồ Nhảy Dây',
      subtitle: 'Cả đội nhảy qua kim đồng hồ quét ngang đủ 6 nhịp liên tiếp không ai vấp!',
      mechanic: 'jump_rope',
      palette: 'mint',
      width: 1060
    },
    {
      id: 10,
      code: '11',
      name: 'Nhảy Đồng Thanh Đảo Gạch',
      subtitle: 'Mỗi cú nhảy đảo đóng/mở toàn bộ gạch Hồng ↔ Xanh! Hãy đếm 1-2-3 nhảy cùng nhau!',
      mechanic: 'sync_jump',
      palette: 'peach',
      width: 1180
    },
    {
      id: 11,
      code: '12',
      name: 'Đại Tháp Tự Do Gia Tinh',
      subtitle: 'Kết hợp đẩy Khối [N], cân Bập Bênh và Chồng Tháp để rước Vớ Vàng Khải Hoàn!',
      mechanic: 'finale',
      palette: 'royal_pastel',
      width: 1260
    }
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function buildStageGeometry(room, levelIdx) {
    const n = Math.max(2, room.players.length);
    const platforms = [];
    const blocks = [];
    const buttons = [];
    const bridges = [];
    const seesaws = [];
    const lifts = [];
    const togglePlatforms = [];
    let orb = null;
    let laser = null;
    let lantern = null;
    let jumpRope = null;
    let key = { x: 540, y: 200, taken: false, carrierId: null, spawned: true };
    let door = { x: 960, y: 80, w: 58, h: 76, enteredIds: [] };

    if (levelIdx === 0) {
      // 01: Human Pyramid — high Monument arch requires stacking N elves
      const stackBoost = Math.min(3, n - 1) * 34;
      platforms.push(
        { id: 'f1', x: 40, y: 0, w: 980, h: 80, color: 'peach' },
        { id: 'arch_pillar_l', x: 410, y: 80, w: 36, h: 98 + stackBoost, color: 'lavender', decoOnly: true },
        { id: 'arch_pillar_r', x: 574, y: 80, w: 36, h: 98 + stackBoost, color: 'lavender', decoOnly: true },
        { id: 'high_ledge', x: 400, y: 158 + stackBoost, w: 220, h: 24, color: 'honey' }
      );
      key = { x: 510, y: 202 + stackBoost, taken: false, carrierId: null, spawned: true };
      door = { x: 910, y: 80, w: 60, h: 78, enteredIds: [] };
    } else if (levelIdx === 1) {
      // 02: Heavy Numbered Block [N] — push into chasm to form bridge
      platforms.push(
        { id: 'f_left', x: 40, y: 0, w: 500, h: 80, color: 'mint' },
        { id: 'f_right', x: 628, y: 0, w: 450, h: 80, color: 'mint' }
      );
      blocks.push({
        id: 'b_main',
        x: 370,
        y: 80,
        w: 84,
        h: 80,
        vx: 0,
        vy: 0,
        req: n,
        pushers: 0,
        strainDir: 0,
        bridged: false,
        holeX: 542,
        color: 'honey'
      });
      key = { x: 740, y: 122, taken: false, carrierId: null, spawned: true };
      door = { x: 960, y: 80, w: 60, h: 78, enteredIds: [] };
    } else if (levelIdx === 2) {
      // 03: Switch Relay — hold button 1 for bridge 1, latch button 2 on island for both bridges
      platforms.push(
        { id: 'bank_l', x: 40, y: 0, w: 310, h: 80, color: 'lavender' },
        { id: 'island_m', x: 490, y: 0, w: 200, h: 80, color: 'peach' },
        { id: 'bank_r', x: 830, y: 0, w: 290, h: 80, color: 'lavender' }
      );
      buttons.push(
        { id: 'btn_hold', x: 250, y: 80, w: 46, hold: true, pressed: false, targetBridge: 'br1', color: 'coral' },
        { id: 'btn_latch', x: 590, y: 80, w: 46, hold: false, pressed: false, targetBridge: 'all', color: 'mint' }
      );
      bridges.push(
        { id: 'br1', x: 350, y: 62, w: 140, h: 18, active: false, progress: 0, color: 'honey' },
        { id: 'br2', x: 690, y: 62, w: 140, h: 18, active: false, progress: 0, color: 'mint' }
      );
      key = { x: 590, y: 155, taken: false, carrierId: null, spawned: true };
      door = { x: 1000, y: 80, w: 60, h: 78, enteredIds: [] };
    } else if (levelIdx === 3) {
      // 04: Rotational Torque Seesaw
      platforms.push(
        { id: 's_left', x: 40, y: 0, w: 290, h: 80, color: 'honey' },
        { id: 's_pedestal', x: 505, y: 0, w: 50, h: 112, color: 'lavender', decoOnly: true },
        { id: 's_high_key', x: 640, y: 232, w: 130, h: 20, color: 'coral' },
        { id: 's_right', x: 740, y: 0, w: 340, h: 80, color: 'honey' }
      );
      seesaws.push({
        id: 'see_1',
        x: 530,
        y: 126,
        length: 340,
        thickness: 16,
        angle: 0,
        omega: 0,
        color: 'mint'
      });
      key = { x: 705, y: 274, taken: false, carrierId: null, spawned: true };
      door = { x: 960, y: 80, w: 60, h: 78, enteredIds: [] };
    } else if (levelIdx === 4) {
      // 05: Crystal Keep-Up Volley
      platforms.push(
        { id: 'v_floor', x: 40, y: 0, w: 1060, h: 80, color: 'sky' },
        { id: 'v_wall', x: 530, y: 80, w: 28, h: 64, color: 'coral' },
        { id: 'v_goal_ped', x: 800, y: 80, w: 84, h: 26, color: 'honey' }
      );
      orb = {
        x: 250,
        y: 225,
        r: 20,
        vx: 1.5,
        vy: 2.0,
        spawnX: 250,
        spawnY: 225,
        goalX: 842,
        goalY: 122,
        bounces: 0,
        delivered: false
      };
      key = { x: 842, y: 158, taken: false, carrierId: null, spawned: false };
      door = { x: 980, y: 80, w: 60, h: 78, enteredIds: [] };
    } else if (levelIdx === 5) {
      // 06: Tethered Elastic Climb
      platforms.push(
        { id: 't_1', x: 40, y: 0, w: 240, h: 80, color: 'coral' },
        { id: 't_2', x: 355, y: 20, w: 165, h: 85, color: 'honey' },
        { id: 't_3', x: 600, y: 45, w: 165, h: 90, color: 'mint' },
        { id: 't_4', x: 845, y: 0, w: 295, h: 80, color: 'lavender' }
      );
      key = { x: 682, y: 172, taken: false, carrierId: null, spawned: true };
      door = { x: 1020, y: 80, w: 60, h: 78, enteredIds: [] };
    } else if (levelIdx === 6) {
      // 07: Weight-Limit Lift
      const cap = Math.max(1, Math.ceil(n / 2));
      platforms.push(
        { id: 'l_base', x: 40, y: 0, w: 420, h: 80, color: 'sky' },
        { id: 'l_top', x: 630, y: 0, w: 450, h: 210, color: 'lavender' }
      );
      lifts.push({
        id: 'lift_1',
        x: 475,
        y: 80,
        minY: 80,
        maxY: 210,
        w: 140,
        h: 18,
        vy: 0,
        maxLoad: cap,
        passengers: 0,
        overloaded: false,
        recallDown: false,
        color: 'honey'
      });
      buttons.push({
        id: 'btn_recall',
        x: 675,
        y: 210,
        w: 44,
        hold: true,
        pressed: false,
        targetBridge: 'recall_lift',
        color: 'mint'
      });
      key = { x: 810, y: 248, taken: false, carrierId: null, spawned: true };
      door = { x: 965, y: 210, w: 60, h: 78, enteredIds: [] };
    } else if (levelIdx === 7) {
      // 08: Mirror Shield Laser Relay
      platforms.push(
        { id: 'm_floor', x: 40, y: 0, w: 680, h: 80, color: 'honey' },
        { id: 'm_ped', x: 350, y: 80, w: 120, h: 36, color: 'lavender' },
        { id: 'm_goal_bank', x: 850, y: 0, w: 250, h: 150, color: 'mint' }
      );
      bridges.push({
        id: 'laser_stairs',
        x: 720,
        y: 112,
        w: 130,
        h: 20,
        active: false,
        progress: 0,
        color: 'coral'
      });
      laser = {
        emitterX: 410,
        emitterY: 330,
        targetX: 835,
        targetY: 210,
        mirrorX: 230,
        mirrorY: 98,
        carrierId: null,
        hitTarget: false,
        chargeTicks: 0,
        segments: []
      };
      key = { x: 905, y: 188, taken: false, carrierId: null, spawned: true };
      door = { x: 1005, y: 150, w: 60, h: 78, enteredIds: [] };
    } else if (levelIdx === 8) {
      // 09: Lumos Lantern Invisible Platforms
      platforms.push(
        { id: 'lan_l', x: 40, y: 0, w: 280, h: 80, color: 'lavender' },
        { id: 'lan_ghost_1', x: 365, y: 65, w: 105, h: 20, color: 'honey', ghost: true },
        { id: 'lan_ghost_2', x: 515, y: 90, w: 105, h: 20, color: 'mint', ghost: true },
        { id: 'lan_ghost_3', x: 665, y: 65, w: 105, h: 20, color: 'peach', ghost: true },
        { id: 'lan_r', x: 815, y: 0, w: 325, h: 80, color: 'lavender' }
      );
      lantern = {
        x: 220,
        y: 98,
        vx: 0,
        vy: 0,
        radius: 205,
        carrierId: null
      };
      key = { x: 568, y: 145, taken: false, carrierId: null, spawned: true };
      door = { x: 1020, y: 80, w: 60, h: 78, enteredIds: [] };
    } else if (levelIdx === 9) {
      // 10: Clockwork Jump-Rope
      platforms.push(
        { id: 'jr_start', x: 40, y: 0, w: 220, h: 80, color: 'mint' },
        { id: 'jr_stage', x: 260, y: 0, w: 520, h: 92, color: 'honey' },
        { id: 'jr_end', x: 780, y: 0, w: 240, h: 80, color: 'mint' }
      );
      jumpRope = {
        minX: 280,
        maxX: 760,
        x: 285,
        y: 98,
        dir: 1,
        speed: 4.2,
        clears: 0,
        target: 6
      };
      key = { x: 520, y: 152, taken: false, carrierId: null, spawned: false };
      door = { x: 910, y: 80, w: 60, h: 78, enteredIds: [] };
    } else if (levelIdx === 10) {
      // 11: Sync-Jump Harmony Toggle Blocks
      platforms.push(
        { id: 'sj_l', x: 40, y: 0, w: 230, h: 80, color: 'peach' },
        { id: 'sj_r', x: 870, y: 0, w: 270, h: 80, color: 'peach' }
      );
      togglePlatforms.push(
        { id: 'tg_0', x: 310, y: 65, w: 102, h: 20, parity: 0, color: 'coral' },
        { id: 'tg_1', x: 450, y: 85, w: 102, h: 20, parity: 1, color: 'mint' },
        { id: 'tg_2', x: 590, y: 85, w: 102, h: 20, parity: 0, color: 'coral' },
        { id: 'tg_3', x: 730, y: 65, w: 102, h: 20, parity: 1, color: 'mint' }
      );
      key = { x: 641, y: 140, taken: false, carrierId: null, spawned: true };
      door = { x: 1010, y: 80, w: 60, h: 78, enteredIds: [] };
    } else {
      // 12: Grand Finale — Heavy Block [N] + Seesaw + Stack
      platforms.push(
        { id: 'fin_l', x: 40, y: 0, w: 450, h: 80, color: 'peach' },
        { id: 'fin_m', x: 576, y: 0, w: 620, h: 80, color: 'lavender' },
        { id: 'fin_ped', x: 790, y: 80, w: 46, h: 98, color: 'honey', decoOnly: true },
        { id: 'fin_crown_ledge', x: 940, y: 208, w: 220, h: 24, color: 'mint' }
      );
      blocks.push({
        id: 'b_fin',
        x: 335,
        y: 80,
        w: 84,
        h: 80,
        vx: 0,
        vy: 0,
        req: n,
        pushers: 0,
        strainDir: 0,
        bridged: false,
        holeX: 492,
        color: 'honey'
      });
      seesaws.push({
        id: 'see_fin',
        x: 813,
        y: 112,
        length: 260,
        thickness: 16,
        angle: 0,
        omega: 0,
        color: 'coral'
      });
      key = { x: 995, y: 252, taken: false, carrierId: null, spawned: true };
      door = { x: 1085, y: 232, w: 60, h: 78, enteredIds: [] };
    }

    // Optional Extreme Hard Mode crumbling plates (honors AGENTS.md!)
    if (room.difficulty === 'hardcore') {
      platforms.forEach(pl => {
        if (!pl.decoOnly && pl.w <= 230) {
          pl.crumbleMax = 150;
          pl.crumbleTicks = 0;
          pl.collapsed = false;
        }
      });
    }

    return {
      platforms,
      blocks,
      buttons,
      bridges,
      seesaws,
      lifts,
      togglePlatforms,
      orb,
      laser,
      lantern,
      jumpRope,
      key,
      door
    };
  }

  function init(room) {
    room.edition = 'pico';
    room.status = 'playing';
    room.level = clamp(Number(room.level) || 0, 0, levels.length - 1);
    room.difficulty = room.difficulty === 'hardcore' ? 'hardcore' : 'standard';
    room.ticks = 0;
    room.teamRespawn = 0;
    room.deaths = Number(room.deaths) || 0;
    room.runDeaths = Number(room.runDeaths) || 0;
    room.score = Number(room.score) || 0;
    room.squadMode = room.squadMode || 'assist'; // 'follow' | 'assist' | 'hold'
    room.toggleParity = 0;
    room.lastSyncJumpTick = -999;
    room.events = [];

    const stage = buildStageGeometry(room, room.level);
    Object.assign(room, stage);

    const players = room.players || [];
    players.forEach((p, idx) => {
      const castMember = CAST[idx % CAST.length];
      p.elfModel = p.elfModel || castMember.id;
      if (!p.name || /^Phù thủy|^Elf /i.test(p.name)) {
        p.name = castMember.name;
      }
      p.house = Number.isInteger(p.house) ? ((p.house % 4) + 4) % 4 : (idx % 4);
      p.x = 76 + idx * 38;
      p.y = 80;
      p.z = 0;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.stepDx = 0;
      p.facing = 1;
      p.onGround = true;
      p.coyote = COYOTE_TICKS;
      p.jumpBuf = 0;
      p.prevJump = false;
      p.prevAction = false;
      p.carrierId = null;
      p.stackDepth = 0;
      p.pushing = false;
      p.inDoor = false;
      p.dead = 0;
      p.idleTicks = 0;
      p.callout = '';
      p.calloutTicks = 0;
      p.keys = p.keys || {};
    });

    room.tethered = (levels[room.level].mechanic === 'tether' || room.difficulty === 'hardcore');
    return room;
  }

  function pushEvent(room, type, x, y, extra) {
    if (!room.events) room.events = [];
    if (room.events.length < 16) {
      room.events.push({ type, x: Math.round(x), y: Math.round(y), ...(extra || {}) });
    }
  }

  function wipeTeam(room, reason) {
    if (room.teamRespawn > 0) return;
    room.teamRespawn = 42;
    room.deaths = (room.deaths || 0) + 1;
    room.runDeaths = (room.runDeaths || 0) + 1;
    room.players.forEach(p => {
      p.dead = 42;
      p.callout = '💫';
      p.calloutTicks = 40;
    });
    pushEvent(room, 'wipe', 400, 140, { reason: reason || 'fall' });
  }

  // Collect all active solid horizontal surfaces for AABB resolution
  function collectSolids(room) {
    const solids = [];
    for (const pl of room.platforms) {
      if (pl.decoOnly || pl.collapsed) continue;
      if (pl.ghost) {
        const lan = room.lantern;
        if (!lan) continue;
        const dist = Math.hypot((pl.x + pl.w * 0.5) - lan.x, (pl.y + pl.h * 0.5) - lan.y);
        pl.revealed = dist <= lan.radius;
        if (!pl.revealed) continue;
      }
      solids.push(pl);
    }
    for (const br of room.bridges) {
      if (br.progress >= 0.45) {
        solids.push({ id: br.id, x: br.x, y: br.y, w: br.w * br.progress, h: br.h });
      }
    }
    for (const lf of room.lifts) {
      solids.push({ id: lf.id, x: lf.x, y: lf.y, w: lf.w, h: lf.h, vy: lf.vy, isLift: true });
    }
    for (const tg of room.togglePlatforms) {
      if (tg.parity === room.toggleParity) {
        solids.push(tg);
      }
    }
    for (const b of room.blocks) {
      solids.push({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, isBlock: true, ref: b });
    }
    return solids;
  }

  // Smart Squad AI for Solo + Bots (handles all 12 Pico Park mechanics!)
  function updateSquadBots(room) {
    const bots = room.players.filter(p => p.isBot && !p.inDoor && p.dead <= 0);
    if (!bots.length) return;
    const leader = room.players.find(p => !p.isBot) || room.players[0];
    if (!leader) return;

    const mech = levels[room.level].mechanic;
    const mode = room.squadMode || 'assist';

    bots.forEach((bot, bIdx) => {
      const k = { left: false, right: false, jump: false, action: false };

      if (mode === 'hold' && bIdx === 0) {
        // Hold nearest unlatched switch or current spot
        const holdBtn = room.buttons.find(btn => btn.hold);
        if (holdBtn && Math.abs(bot.x - (holdBtn.x + holdBtn.w * 0.5)) > 10) {
          k.left = bot.x > holdBtn.x + holdBtn.w * 0.5;
          k.right = !k.left;
        }
        bot.keys = k;
        return;
      }

      // Stage-specific cooperative intelligence
      if (room.key && room.key.taken) {
        // Everyone march to Exit Door!
        const dx = (room.door.x + room.door.w * 0.5) - bot.x;
        if (Math.abs(dx) > 12) {
          k.right = dx > 0;
          k.left = dx < 0;
        }
        // Jump across gaps or steps when heading to door
        if (Math.abs(bot.vx) < 0.3 && (k.left || k.right) && bot.onGround) k.jump = true;
      } else if ((mech === 'push_block' || mech === 'finale') && room.blocks[0] && !room.blocks[0].bridged && mode === 'assist') {
        const blk = room.blocks[0];
        const pushSpot = blk.x - PW * 0.6 - bIdx * (PW * 0.86);
        if (bot.x < pushSpot - 6) k.right = true;
        else if (bot.x > blk.x + blk.w) k.left = true;
        else k.right = true; // Push right!
      } else if (mech === 'stack' && mode === 'assist' && !room.key.taken) {
        // Form a crisp vertical House-Elf tower right under the key ledge!
        const towerX = 395;
        const targetX = towerX;
        if (Math.abs(bot.x - targetX) > 8) {
          k.right = bot.x < targetX;
          k.left = bot.x > targetX;
        }
        // Climb onto previous bot to build staircase
        if (bIdx > 0 && Math.abs(bot.x - targetX) < 34 && bot.y <= 82 && bot.onGround && (room.ticks + bIdx * 11) % 32 === 0) {
          k.jump = true;
        }
      } else if (mech === 'switch_relay' && bIdx === 0 && !room.bridges[1].active) {
        // Bot 0 dutifully holds Button 1 while P1 crosses to Island Button 2!
        const btn1 = room.buttons[0];
        const tx = btn1.x + btn1.w * 0.5;
        if (Math.abs(bot.x - tx) > 8) {
          k.right = bot.x < tx;
          k.left = bot.x > tx;
        }
      } else if (mech === 'seesaw' && mode === 'assist') {
        // Counterweight left side of seesaw so P1 gets lifted on right side!
        const see = room.seesaws[0];
        const tx = see.x - 115 + bIdx * 24;
        if (Math.abs(bot.x - tx) > 10) {
          k.right = bot.x < tx;
          k.left = bot.x > tx;
        }
        if (bot.x > 315 && bot.x < 365 && bot.y <= 82 && bot.onGround) k.jump = true;
      } else if (mech === 'crystal_volley' && room.orb && !room.orb.delivered) {
        // Spread across court & header the Crystal Orb right!
        const zoneX = 200 + (bIdx + 1) * 195;
        const targetX = Math.abs(room.orb.x - zoneX) < 150 ? room.orb.x - 8 : zoneX;
        if (Math.abs(bot.x - targetX) > 8) {
          k.right = bot.x < targetX;
          k.left = bot.x > targetX;
        }
        if (Math.abs(room.orb.x - bot.x) < 36 && room.orb.y - bot.y < 88 && bot.onGround) {
          k.jump = true;
        }
      } else if (mech === 'jump_rope' && room.jumpRope) {
        const jr = room.jumpRope;
        const standX = 360 + bIdx * 65;
        if (Math.abs(bot.x - standX) > 10) {
          k.right = bot.x < standX;
          k.left = bot.x > standX;
        }
        if (Math.abs(jr.x - bot.x) < 42 && bot.onGround) {
          k.jump = true;
        }
      } else if (mech === 'sync_jump') {
        // Follow tightly and ONLY jump on the exact tick leader jumps!
        const tx = leader.x - (bIdx + 1) * 26;
        if (Math.abs(bot.x - tx) > 10) {
          k.right = bot.x < tx;
          k.left = bot.x > tx;
        }
        if (leader.keys && leader.keys.jump && !leader.prevJump && bot.onGround) {
          k.jump = true;
        }
      } else {
        // Default cohesive follow
        const offset = (bIdx + 1) * 34 * (leader.facing || 1) * -1;
        const tx = leader.x + offset;
        if (Math.abs(bot.x - tx) > 14) {
          k.right = bot.x < tx;
          k.left = bot.x > tx;
        }
        if (leader.vy > 4 && bot.onGround && Math.abs(leader.x - bot.x) < 95) {
          k.jump = true;
        }
      }

      bot.keys = k;
    });
  }

  function commandSquad(room, nextMode) {
    const order = ['assist', 'follow', 'hold'];
    if (nextMode && order.includes(nextMode)) {
      room.squadMode = nextMode;
    } else {
      const idx = order.indexOf(room.squadMode || 'assist');
      room.squadMode = order[(idx + 1) % order.length];
    }
    const icon = room.squadMode === 'assist' ? '🤝' : room.squadMode === 'hold' ? '🛑' : '🐾';
    room.players.forEach(p => {
      if (p.isBot) {
        p.callout = icon;
        p.calloutTicks = 45;
      }
    });
    pushEvent(room, 'whistle', room.players[0]?.x || 120, room.players[0]?.y || 100, { mode: room.squadMode });
    return room.squadMode;
  }

  function tick(room) {
    if (!room || room.status !== 'playing') return;
    if (!room.platforms) init(room);

    room.events = [];
    room.ticks++;

    if (room.teamRespawn > 0) {
      room.teamRespawn--;
      if (room.teamRespawn === 0) {
        const savedDeaths = room.deaths;
        const savedRunDeaths = room.runDeaths;
        const savedScore = room.score;
        init(room);
        room.status = 'playing';
        room.deaths = savedDeaths;
        room.runDeaths = savedRunDeaths;
        room.score = savedScore;
      }
      return;
    }

    updateSquadBots(room);

    const activePlayers = room.players.filter(p => !p.inDoor && p.dead <= 0);
    const levelCfg = levels[room.level];

    // 1. Update Lifts (Weight-Limit Elevators)
    for (const lf of room.lifts) {
      let count = 0;
      for (const p of activePlayers) {
        const onLift = p.x + PW * 0.4 > lf.x && p.x - PW * 0.4 < lf.x + lf.w && Math.abs(p.y - (lf.y + lf.h)) < 8;
        if (onLift) count++;
      }
      lf.passengers = count;
      lf.overloaded = count > lf.maxLoad;
      const prevY = lf.y;
      if (lf.overloaded) {
        lf.y = Math.max(lf.minY, lf.y - 2.2);
      } else if (lf.recallDown) {
        lf.y = Math.max(lf.minY, lf.y - 2.4);
      } else if (count >= 1 && count <= lf.maxLoad) {
        lf.y = Math.min(lf.maxY, lf.y + 1.85);
      } else if (count === 0 && lf.y < lf.maxY) {
        lf.y = Math.max(lf.minY, lf.y - 0.8);
      }
      lf.vy = lf.y - prevY;
      for (const p of activePlayers) {
        const onLift = p.x + PW * 0.4 > lf.x && p.x - PW * 0.4 < lf.x + lf.w && Math.abs(p.y - (prevY + lf.h)) < 9;
        if (onLift) p.y += lf.vy;
      }
    }

    // 2. Player Input, Coyote Time, Jump Buffer & Sync-Jump Detection
    let syncJumpTriggered = false;
    for (const p of activePlayers) {
      const k = p.keys || {};
      if (p.calloutTicks > 0) p.calloutTicks--;
      else p.callout = '';

      const moveDir = (k.right ? 1 : 0) - (k.left ? 1 : 0) || (Number.isFinite(k.moveX) ? Math.sign(k.moveX) : 0);
      if (moveDir !== 0) {
        p.facing = moveDir > 0 ? 1 : -1;
        const acc = p.onGround ? MOVE_ACCEL : AIR_ACCEL;
        p.vx = clamp(p.vx + moveDir * acc, -MAX_VX, MAX_VX);
        p.idleTicks = 0;
      } else {
        p.vx *= p.onGround ? 0.74 : 0.90;
        if (Math.abs(p.vx) < 0.05) p.vx = 0;
        p.idleTicks = (p.idleTicks || 0) + 1;
      }

      if (p.onGround) p.coyote = COYOTE_TICKS;
      else if (p.coyote > 0) p.coyote--;

      const jumpPressed = Boolean(k.jump && !p.prevJump);
      p.prevJump = Boolean(k.jump);
      if (jumpPressed) p.jumpBuf = JUMP_BUFFER_TICKS;
      else if (p.jumpBuf > 0) p.jumpBuf--;

      // Hardcore No-Dangling-Jump rule (AGENTS.md): cannot air-jump while dangling below floor
      const danglingBlocked = room.difficulty === 'hardcore' && p.y < 60 && !p.onGround;
      if (p.jumpBuf > 0 && p.coyote > 0 && !danglingBlocked) {
        p.vy = JUMP_VY;
        p.onGround = false;
        p.coyote = 0;
        p.jumpBuf = 0;
        p.carrierId = null;
        p.idleTicks = 0;
        pushEvent(room, 'jump', p.x, p.y, { stack: p.stackDepth || 0 });
        if (!p.isBot && levelCfg.mechanic === 'sync_jump') {
          syncJumpTriggered = true;
        }
      }

      // Action button (Pass Lantern / Squad Whistle)
      const actPressed = Boolean((k.action || k.spell || k.toss) && !p.prevAction);
      p.prevAction = Boolean(k.action || k.spell || k.toss);
      if (actPressed) {
        if (room.lantern && room.lantern.carrierId === p.id) {
          room.lantern.carrierId = null;
          room.lantern.vx = p.facing * 6.4;
          room.lantern.vy = 6.2;
          p.callout = '🔦!';
          p.calloutTicks = 28;
          pushEvent(room, 'toss_lantern', p.x, p.y);
        } else if (!p.isBot && room.players.some(q => q.isBot)) {
          commandSquad(room);
        }
      }

      // Hardcore Standing Death rule (AGENTS.md)
      if (room.difficulty === 'hardcore' && p.idleTicks > 210 && !room.key.taken) {
        wipeTeam(room, 'standing_death');
        return;
      }
    }

    if (syncJumpTriggered && room.ticks - room.lastSyncJumpTick > SYNC_JUMP_WINDOW) {
      room.toggleParity = 1 - room.toggleParity;
      room.lastSyncJumpTick = room.ticks;
      pushEvent(room, 'toggle_blocks', 580, 120, { parity: room.toggleParity });
    }

    // 4. Horizontal Integration + Solid Wall Collision
    const solids = collectSolids(room);
    for (const p of activePlayers) {
      const startX = p.x;
      p.x = clamp(p.x + p.vx, 48 + PW * 0.5, levelCfg.width - 48 - PW * 0.5);

      for (const s of solids) {
        if (s.isBlock) continue; // Heavy blocks handled in impulse chain solver
        const overlapY = p.y < s.y + s.h - 2 && p.y + PH > s.y + 4;
        if (!overlapY) continue;
        const halfW = PW * 0.5;
        if (p.x + halfW > s.x && p.x - halfW < s.x + s.w) {
          if (startX <= s.x) p.x = s.x - halfW;
          else if (startX >= s.x + s.w) p.x = s.x + s.w + halfW;
          p.vx = 0;
        }
      }
      p.stepDx = p.x - startX;
    }

    // 4b. Carrier Velocity Inheritance (Bottom-Up N-Tier Stack Order)
    const byHeight = [...activePlayers].sort((a, b) => (a.y - b.y) || ((a.stackDepth || 0) - (b.stackDepth || 0)));
    for (const p of byHeight) {
      if (p.carrierId) {
        const carrier = activePlayers.find(c => c.id === p.carrierId);
        const carrierPrevX = carrier ? carrier.x - (carrier.stepDx || 0) : 0;
        if (carrier && Math.abs(p.x - carrierPrevX) < PW * 0.98 && Math.abs(p.y - (carrier.y + PH)) < 10) {
          const carryStart = p.x;
          p.x = clamp(p.x + (carrier.stepDx || 0), 48 + PW * 0.5, levelCfg.width - 48 - PW * 0.5);
          for (const s of solids) {
            if (s.isBlock) continue;
            const overlapY = p.y < s.y + s.h - 2 && p.y + PH > s.y + 4;
            if (!overlapY) continue;
            const halfW = PW * 0.5;
            if (p.x + halfW > s.x && p.x - halfW < s.x + s.w) {
              if (carryStart <= s.x) p.x = s.x - halfW;
              else if (carryStart >= s.x + s.w) p.x = s.x + s.w + halfW;
            }
          }
          p.stepDx = (p.stepDx || 0) + (p.x - carryStart);
        } else {
          p.carrierId = null;
          p.stackDepth = 0;
        }
      }
    }

    // 5. Horizontal Player-to-Player Separation & Chain-Push Impulse Solver for Heavy Blocks [N]
    for (const b of room.blocks) {
      b.pushers = 0;
      b.strainDir = 0;
    }

    // Iterative Gauss-Seidel horizontal player spacing (4 passes)
    for (let iter = 0; iter < 4; iter++) {
      for (let i = 0; i < activePlayers.length; i++) {
        for (let j = i + 1; j < activePlayers.length; j++) {
          const a = activePlayers[i];
          const b = activePlayers[j];
          if (a.carrierId === b.id || b.carrierId === a.id) continue;
          const sameBand = Math.abs(a.y - b.y) < PH * 0.78;
          if (!sameBand) continue;
          const dx = b.x - a.x;
          const minDist = PW * 0.90;
          if (Math.abs(dx) < minDist) {
            const sign = dx >= 0 ? 1 : -1;
            const corr = (minDist - Math.abs(dx)) * 0.5;
            a.x -= sign * corr;
            b.x += sign * corr;
          }
        }
      }
    }

    // Solve Heavy Numbered Blocks [N]
    for (const blk of room.blocks) {
      if (blk.bridged) continue;

      // Find all players forming a continuous horizontal or stacked push chain into blk!
      let rightPushers = 0;
      let leftPushers = 0;

      const sortedLeftToRight = [...activePlayers].sort((a, b) => b.x - a.x);
      let chainLeftEdge = blk.x;
      for (const p of sortedLeftToRight) {
        const verticallyAligned = p.y + PH > blk.y + 4 && p.y < blk.y + blk.h + PH * 1.6;
        const touchingChain = p.x + PW * 0.5 >= chainLeftEdge - 10 && p.x <= blk.x + 6;
        const pushingRight = (p.keys && (p.keys.right || p.keys.moveX > 0.2)) || p.vx > 0.25;
        if (verticallyAligned && touchingChain && pushingRight) {
          rightPushers++;
          p.pushing = true;
          chainLeftEdge = Math.min(chainLeftEdge, p.x - PW * 0.5);
        }
      }

      const sortedRightToLeft = [...activePlayers].sort((a, b) => a.x - b.x);
      let chainRightEdge = blk.x + blk.w;
      for (const p of sortedRightToLeft) {
        const verticallyAligned = p.y + PH > blk.y + 4 && p.y < blk.y + blk.h + PH * 1.6;
        const touchingChain = p.x - PW * 0.5 <= chainRightEdge + 10 && p.x >= blk.x + blk.w - 6;
        const pushingLeft = (p.keys && (p.keys.left || p.keys.moveX < -0.2)) || p.vx < -0.25;
        if (verticallyAligned && touchingChain && pushingLeft) {
          leftPushers++;
          p.pushing = true;
          chainRightEdge = Math.max(chainRightEdge, p.x + PW * 0.5);
        }
      }

      const netPushers = Math.max(rightPushers, leftPushers);
      const dir = rightPushers >= leftPushers ? 1 : -1;
      blk.pushers = netPushers;

      if (netPushers >= blk.req) {
        blk.vx = dir * 2.15;
        blk.x += blk.vx;
        if (room.ticks % 12 === 0) pushEvent(room, 'block_slide', blk.x + blk.w * 0.5, blk.y + 20);
      } else {
        blk.vx = 0;
        if (netPushers > 0) blk.strainDir = dir;
      }

      // Prevent players from clipping inside unbridged heavy block
      for (const p of activePlayers) {
        const overlapY = p.y < blk.y + blk.h - 4 && p.y + PH > blk.y + 2;
        if (!overlapY) continue;
        const halfW = PW * 0.5;
        if (p.x + halfW > blk.x && p.x - halfW < blk.x + blk.w) {
          if (p.x < blk.x + blk.w * 0.5) p.x = blk.x - halfW;
          else p.x = blk.x + blk.w + halfW;
        }
      }

      // Snap block into chasm hole as a flush walkable bridge!
      if (blk.holeX && blk.x >= blk.holeX - 4) {
        blk.x = blk.holeX;
        blk.vy -= GRAV * 1.2;
        blk.y += blk.vy;
        if (blk.y <= 0) {
          blk.y = 0;
          blk.vy = 0;
          blk.bridged = true;
          room.score += 250;
          pushEvent(room, 'bridge_locked', blk.x + blk.w * 0.5, 80);
        }
      }
    }

    // 6. Vertical Gravity + Floor / Seesaw / N-Tier Player Stacking Resolution
    const updatedSolids = collectSolids(room);
    for (const p of activePlayers) {
      const prevY = p.y;
      p.vy = Math.max(-15, p.vy - GRAV);
      p.y += p.vy;
      p.onGround = false;

      // Solid platform landing & ceiling bonk
      for (const s of updatedSolids) {
        const overlapX = p.x + PW * 0.42 > s.x && p.x - PW * 0.42 < s.x + s.w;
        if (!overlapX) continue;
        const top = s.y + s.h;
        if (prevY >= top - 5 && p.y <= top && p.vy <= 0) {
          p.y = top;
          p.vy = 0;
          p.onGround = true;
          p.carrierId = null;
          p.stackDepth = 0;
          if (s.crumbleMax) {
            s.crumbleTicks = (s.crumbleTicks || 0) + 1;
            if (s.crumbleTicks >= s.crumbleMax) s.collapsed = true;
          }
        } else if (prevY + PH <= s.y + 4 && p.y + PH >= s.y && p.vy > 0) {
          p.y = s.y - PH;
          p.vy = -0.5;
        }
      }

      // Rotational Torque Seesaw support
      for (const see of room.seesaws) {
        const halfLen = see.length * 0.5;
        const relX = p.x - see.x;
        if (Math.abs(relX) <= halfLen) {
          const surfaceY = see.y + Math.tan(see.angle) * relX + see.thickness * 0.5;
          if (prevY >= surfaceY - 12 && p.y <= surfaceY + 4 && p.vy <= 0) {
            p.y = surfaceY;
            p.vy = 0;
            p.onGround = true;
            p.carrierId = null;
            p.stackDepth = 0;
          }
        }
      }
    }

    // Update Rotational Torque Seesaws (τ = Σ r × F)
    for (const see of room.seesaws) {
      let torque = 0;
      const halfLen = see.length * 0.5;
      for (const p of activePlayers) {
        const relX = p.x - see.x;
        if (Math.abs(relX) <= halfLen) {
          const surfaceY = see.y + Math.tan(see.angle) * relX + see.thickness * 0.5;
          if (Math.abs(p.y - surfaceY) < 12) {
            // Positive relX (standing on right) tilts right side DOWN (negative angle in standard math, or positive slope)
            // Here surfaceY = see.y + tan(angle)*relX => standing on LEFT (relX < 0) pushes left down => angle > 0 raises RIGHT!
            torque += (-relX / halfLen) * 0.0048;
          }
        }
      }
      see.omega = (see.omega + torque - see.angle * 0.016) * 0.90;
      see.angle = clamp(see.angle + see.omega, -0.38, 0.38);

      // Re-snap riders to updated seesaw angle cleanly
      for (const p of activePlayers) {
        const relX = p.x - see.x;
        if (Math.abs(relX) <= halfLen && p.onGround && !p.carrierId) {
          const surfaceY = see.y + Math.tan(see.angle) * relX + see.thickness * 0.5;
          if (Math.abs(p.y - surfaceY) < 16) p.y = surfaceY;
        }
      }
    }

    // Solve N-Tier Rigid Player-on-Player Stacking (Bottom-to-Top)
    const stackOrder = [...activePlayers].sort((a, b) => a.y - b.y);
    for (let i = 0; i < stackOrder.length; i++) {
      const lower = stackOrder[i];
      for (let j = i + 1; j < stackOrder.length; j++) {
        const upper = stackOrder[j];
        if (Math.abs(upper.x - lower.x) < PW * 0.84) {
          const headY = lower.y + PH;
          if (upper.y <= headY + 3 && upper.y >= lower.y + PH * 0.45 && upper.vy <= Math.max(0, lower.vy)) {
            upper.y = headY;
            upper.vy = Math.max(0, lower.vy);
            upper.onGround = true;
            upper.carrierId = lower.id;
            upper.stackDepth = (lower.stackDepth || 0) + 1;
          }
        }
      }
    }

    // 7. Gauss-Seidel Elastic Tether Constraint (Stage 06 & Extreme Mode)
    if (room.tethered && activePlayers.length >= 2) {
      const maxLen = 104;
      for (let iter = 0; iter < 6; iter++) {
        for (let i = 0; i < activePlayers.length - 1; i++) {
          const a = activePlayers[i];
          const b = activePlayers[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          if (dist > maxLen) {
            const excess = dist - maxLen;
            const nx = dx / dist;
            const ny = dy / dist;
            // Grounded teammates act as heavy anchors rescuing dangling partners!
            const wA = a.onGround ? 0.18 : 0.82;
            const wB = b.onGround ? 0.18 : 0.82;
            const wSum = wA + wB || 1;
            a.x += nx * excess * (wA / wSum);
            a.y += ny * excess * (wA / wSum);
            b.x -= nx * excess * (wB / wSum);
            b.y -= ny * excess * (wB / wSum);
            if (!b.onGround && a.onGround && b.y < a.y) {
              b.vy = Math.max(b.vy, 1.35); // Active hauling lift!
            }
            if (!a.onGround && b.onGround && a.y < b.y) {
              a.vy = Math.max(a.vy, 1.35);
            }
          }
        }
      }
    }

    // 8. Switches & Bridges
    for (const btn of room.buttons) {
      const hit = activePlayers.some(
        p => Math.abs(p.x - (btn.x + btn.w * 0.5)) < btn.w * 0.65 && Math.abs(p.y - btn.y) < 12
      );
      if (btn.hold) btn.pressed = hit;
      else if (hit && !btn.pressed) {
        btn.pressed = true;
        pushEvent(room, 'switch_latch', btn.x + btn.w * 0.5, btn.y + 10);
      }
    }

    const latchAll = room.buttons.some(b => !b.hold && b.targetBridge === 'all' && b.pressed);
    for (const br of room.bridges) {
      if (br.id === 'laser_stairs') {
        br.active = Boolean(room.laser && room.laser.hitTarget);
      } else {
        const holdMatch = room.buttons.some(b => b.targetBridge === br.id && b.pressed);
        br.active = latchAll || holdMatch;
      }
      br.progress = clamp(br.progress + (br.active ? 0.08 : -0.06), 0, 1);
    }
    for (const lf of room.lifts) {
      lf.recallDown = room.buttons.some(b => b.targetBridge === 'recall_lift' && b.pressed);
    }

    // 9. Stage 05: Crystal Keep-Up Orb Physics
    if (room.orb && !room.orb.delivered) {
      const orb = room.orb;
      orb.vy -= GRAV * 0.42;
      orb.x += orb.vx;
      orb.y += orb.vy;

      // Wall bounce
      if (orb.x < 70 + orb.r) { orb.x = 70 + orb.r; orb.vx = Math.abs(orb.vx); }
      if (orb.x > levelCfg.width - 70 - orb.r) { orb.x = levelCfg.width - 70 - orb.r; orb.vx = -Math.abs(orb.vx); }

      // Divider wall bounce
      const divWall = room.platforms.find(pl => pl.id === 'v_wall');
      if (divWall && orb.y - orb.r < divWall.y + divWall.h && Math.abs(orb.x - (divWall.x + divWall.w * 0.5)) < orb.r + divWall.w * 0.5) {
        if (orb.y > divWall.y + divWall.h - 8) {
          orb.y = divWall.y + divWall.h + orb.r;
          orb.vy = Math.max(4.8, Math.abs(orb.vy));
        } else {
          orb.vx *= -1;
        }
      }

      // Bounce off House-Elf heads!
      for (const p of activePlayers) {
        const cx = p.x;
        const cy = p.y + PH * 0.72;
        const dx = orb.x - cx;
        const dy = orb.y - cy;
        const d = Math.hypot(dx, dy);
        if (d < orb.r + 22 && orb.vy < 2.5) {
          orb.vy = 6.6;
          orb.vx = clamp(dx * 0.16 + p.vx * 0.45 + 1.1, -4.4, 4.4);
          orb.y = cy + orb.r + 20;
          orb.bounces++;
          room.score += 30;
          pushEvent(room, 'orb_boop', orb.x, orb.y, { bounces: orb.bounces });
        }
      }

      // Goal Pedestal check
      if (Math.hypot(orb.x - orb.goalX, orb.y - orb.goalY) < 42) {
        orb.delivered = true;
        room.key.spawned = true;
        room.score += 300;
        pushEvent(room, 'orb_goal', orb.goalX, orb.goalY);
      } else if (orb.y - orb.r <= 80) {
        // Touched floor -> reset orb cleanly
        orb.x = orb.spawnX;
        orb.y = orb.spawnY;
        orb.vx = 1.4;
        orb.vy = 2.0;
        orb.bounces = 0;
        pushEvent(room, 'orb_reset', orb.x, 95);
      }
    }

    // 10. Stage 08: Mirror Shield Raycast Optics
    if (room.laser) {
      const ls = room.laser;
      if (!ls.carrierId) {
        const picker = activePlayers.find(p => Math.hypot(p.x - ls.mirrorX, p.y - ls.mirrorY) < 32);
        if (picker) ls.carrierId = picker.id;
      } else {
        const holder = activePlayers.find(p => p.id === ls.carrierId);
        if (holder) {
          ls.mirrorX = holder.x;
          ls.mirrorY = holder.y + PH + 6;
        } else {
          ls.carrierId = null;
        }
      }

      // Vertical sunbeam at emitterX=410 reflects horizontally/diagonally when mirror is aligned!
      if (Math.abs(ls.mirrorX - ls.emitterX) < 34) {
        ls.segments = [
          [ls.emitterX, ls.emitterY, ls.mirrorX, ls.mirrorY],
          [ls.mirrorX, ls.mirrorY, ls.targetX, ls.targetY]
        ];
        ls.chargeTicks = Math.min(25, ls.chargeTicks + 1);
        if (ls.chargeTicks >= 12 && !ls.hitTarget) {
          ls.hitTarget = true;
          room.score += 250;
          pushEvent(room, 'laser_unlock', ls.targetX, ls.targetY);
        }
      } else {
        ls.segments = [[ls.emitterX, ls.emitterY, ls.emitterX, 116]];
      }
    }

    // 11. Stage 09: Lumos Lantern Pickup & Physics
    if (room.lantern) {
      const lan = room.lantern;
      if (lan.carrierId) {
        const holder = activePlayers.find(p => p.id === lan.carrierId);
        if (holder) {
          lan.x = holder.x + holder.facing * 14;
          lan.y = holder.y + 24;
          lan.vx = 0;
          lan.vy = 0;
        } else {
          lan.carrierId = null;
        }
      } else {
        lan.vy -= GRAV * 0.75;
        lan.x = clamp(lan.x + lan.vx, 60, levelCfg.width - 60);
        lan.y += lan.vy;
        lan.vx *= 0.96;
        for (const s of updatedSolids) {
          if (lan.x >= s.x && lan.x <= s.x + s.w && lan.y <= s.y + s.h + 10 && lan.y >= s.y - 6 && lan.vy <= 0) {
            lan.y = s.y + s.h + 10;
            lan.vy = 0;
            lan.vx = 0;
          }
        }
        if (lan.y < -20) {
          lan.x = 220;
          lan.y = 98;
          lan.vx = 0;
          lan.vy = 0;
        }
        const catcher = activePlayers.find(p => Math.hypot(p.x - lan.x, (p.y + 18) - lan.y) < 30);
        if (catcher && lan.vy <= 1) {
          lan.carrierId = catcher.id;
        }
      }
    }

    // 12. Stage 10: Clockwork Jump-Rope Sweeper
    if (room.jumpRope && !room.key.spawned) {
      const jr = room.jumpRope;
      jr.x += jr.dir * jr.speed;
      for (const p of activePlayers) {
        const onStage = p.x > jr.minX - 10 && p.x < jr.maxX + 10;
        if (onStage && Math.abs(p.x - jr.x) < 14 && p.y < jr.y + 14) {
          // Tripped on jump-rope! Knock up & reset combo (fair, non-lethal slapstick!)
          p.vy = 6.5;
          p.vx = -jr.dir * 3.2;
          jr.clears = 0;
          p.callout = '⚡ VẤP!';
          p.calloutTicks = 30;
          pushEvent(room, 'rope_trip', p.x, p.y);
        }
      }
      if (jr.x >= jr.maxX || jr.x <= jr.minX) {
        jr.dir *= -1;
        const someoneInRing = activePlayers.some(p => p.x > jr.minX + 20 && p.x < jr.maxX - 20);
        if (someoneInRing) {
          jr.clears++;
          jr.speed = Math.min(6.0, 4.2 + jr.clears * 0.25);
          pushEvent(room, 'rope_clear', 520, 140, { clears: jr.clears });
          if (jr.clears >= jr.target) {
            room.key.spawned = true;
            room.score += 300;
            pushEvent(room, 'key_spawn', room.key.x, room.key.y);
          }
        }
      }
    }

    // 13. Abyss Fall Check, Golden Sock Key & Co-op Exit Door (All N/N Must Enter!)
    for (const p of activePlayers) {
      if (p.y < -65) {
        wipeTeam(room, 'abyss');
        return;
      }
      if (room.key.spawned && !room.key.taken) {
        if (Math.hypot(p.x - room.key.x, (p.y + PH * 0.5) - room.key.y) < 34) {
          room.key.taken = true;
          room.key.carrierId = p.id;
          room.score += 200;
          p.callout = '🧦!';
          p.calloutTicks = 50;
          pushEvent(room, 'sock_taken', room.key.x, room.key.y);
        }
      }

      if (room.key.taken) {
        const d = room.door;
        const atDoor = p.x > d.x - 6 && p.x < d.x + d.w + 6 && Math.abs(p.y - d.y) < 22;
        if (atDoor && !d.enteredIds.includes(p.id)) {
          d.enteredIds.push(p.id);
          p.inDoor = true;
          pushEvent(room, 'door_enter', d.x + d.w * 0.5, d.y + 30, { count: d.enteredIds.length });
        }
      }
    }

    if (room.key.taken && room.door.enteredIds.length >= room.players.length) {
      room.score += 500;
      room.status = 'won';
      pushEvent(room, room.level < levels.length - 1 ? 'stage_clear' : 'game_won', 500, 180, { level: room.level });
    }
  }

  function scoring(room) {
    const secs = Math.round((room.ticks || 0) / 60);
    const deaths = room.runDeaths || 0;
    const stars = deaths === 0 ? 3 : deaths <= 2 ? 2 : 1;
    const rank = stars === 3 ? 'S' : stars === 2 ? 'A' : 'B';
    const speed = Math.max(100, 450 - secs * 4);
    const care = Math.max(0, 300 - deaths * 80);
    const total = (room.score || 0) + speed + care;
    return {
      total,
      score: total,
      stars,
      rank,
      seconds: secs,
      deaths,
      sockCount: room.key?.taken ? 1 : 0,
      sockTotal: 1,
      checkpoints: 200,
      bossClear: 300,
      sock: 200,
      finish: 300,
      speed,
      care,
      socks: 200,
      bonus: deaths === 0 ? 250 : 50
    };
  }

  function snapshot(room) {
    const sc = scoring(room);
    return {
      edition: 'pico',
      code: room.code,
      host: room.host,
      status: room.status,
      level: room.level,
      difficulty: room.difficulty,
      squadMode: room.squadMode,
      ticks: room.ticks,
      seconds: Math.floor((room.ticks || 0) / 60),
      deaths: room.deaths || 0,
      runDeaths: room.runDeaths || 0,
      score: sc,
      rawScore: room.score || 0,
      teamRespawn: room.teamRespawn || 0,
      toggleParity: room.toggleParity || 0,
      tethered: Boolean(room.tethered),
      players: (room.players || []).map(p => ({
        id: p.id,
        name: p.name,
        elfModel: p.elfModel,
        house: p.house,
        hat: p.hat,
        cape: p.cape,
        isBot: Boolean(p.isBot),
        connected: p.connected !== false,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round((p.vx || 0) * 100) / 100,
        vy: Math.round((p.vy || 0) * 100) / 100,
        facing: p.facing || 1,
        onGround: Boolean(p.onGround),
        stackDepth: p.stackDepth || 0,
        pushing: Boolean(p.pushing),
        inDoor: Boolean(p.inDoor),
        dead: p.dead || 0,
        callout: p.callout || ''
      })),
      spectators: (room.spectators || []).map(s => ({ id: s.id, name: s.name })),
      platforms: (room.platforms || []).map(pl => ({
        id: pl.id,
        x: pl.x,
        y: pl.y,
        w: pl.w,
        h: pl.h,
        color: pl.color,
        decoOnly: Boolean(pl.decoOnly),
        ghost: Boolean(pl.ghost),
        revealed: Boolean(pl.revealed),
        collapsed: Boolean(pl.collapsed),
        crumbleRatio: pl.crumbleMax ? (pl.crumbleTicks || 0) / pl.crumbleMax : 0
      })),
      blocks: (room.blocks || []).map(b => ({
        id: b.id,
        x: Math.round(b.x * 10) / 10,
        y: Math.round(b.y * 10) / 10,
        w: b.w,
        h: b.h,
        req: b.req,
        pushers: b.pushers || 0,
        strainDir: b.strainDir || 0,
        bridged: Boolean(b.bridged),
        color: b.color
      })),
      buttons: room.buttons || [],
      bridges: (room.bridges || []).map(br => ({
        id: br.id,
        x: br.x,
        y: br.y,
        w: br.w,
        h: br.h,
        active: br.active,
        progress: Math.round(br.progress * 100) / 100,
        color: br.color
      })),
      seesaws: (room.seesaws || []).map(s => ({
        id: s.id,
        x: s.x,
        y: s.y,
        length: s.length,
        thickness: s.thickness,
        angle: Math.round(s.angle * 1000) / 1000,
        color: s.color
      })),
      lifts: (room.lifts || []).map(lf => ({
        id: lf.id,
        x: lf.x,
        y: Math.round(lf.y * 10) / 10,
        w: lf.w,
        h: lf.h,
        maxLoad: lf.maxLoad,
        passengers: lf.passengers,
        overloaded: lf.overloaded,
        color: lf.color
      })),
      togglePlatforms: room.togglePlatforms || [],
      orb: room.orb
        ? {
            x: Math.round(room.orb.x * 10) / 10,
            y: Math.round(room.orb.y * 10) / 10,
            r: room.orb.r,
            goalX: room.orb.goalX,
            goalY: room.orb.goalY,
            bounces: room.orb.bounces,
            delivered: room.orb.delivered
          }
        : null,
      laser: room.laser
        ? {
            emitterX: room.laser.emitterX,
            emitterY: room.laser.emitterY,
            targetX: room.laser.targetX,
            targetY: room.laser.targetY,
            mirrorX: Math.round(room.laser.mirrorX),
            mirrorY: Math.round(room.laser.mirrorY),
            carrierId: room.laser.carrierId,
            hitTarget: room.laser.hitTarget,
            segments: room.laser.segments
          }
        : null,
      lantern: room.lantern
        ? {
            x: Math.round(room.lantern.x),
            y: Math.round(room.lantern.y),
            radius: room.lantern.radius,
            carrierId: room.lantern.carrierId
          }
        : null,
      jumpRope: room.jumpRope
        ? {
            minX: room.jumpRope.minX,
            maxX: room.jumpRope.maxX,
            x: Math.round(room.jumpRope.x),
            y: room.jumpRope.y,
            clears: room.jumpRope.clears,
            target: room.jumpRope.target
          }
        : null,
      key: room.key,
      door: room.door,
      events: room.events || []
    };
  }

  return {
    edition: 'pico',
    PW,
    PH,
    CAST,
    HOUSES,
    levels,
    init,
    tick,
    snapshot,
    scoring,
    commandSquad
  };
});
