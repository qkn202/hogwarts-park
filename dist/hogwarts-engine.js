'use strict';

// ============================================================================
// HOGWARTS: KẺ PHẢN BỘI ÁO CHÙNG — Authoritative 3D Social Deduction Engine
// 60 Hz deterministic simulation: 7-Room Castle Loop, Raycast Fog-of-War,
// Shared Physical Tasks (Cauldron, Rune Bridge, Mandrake), 3 Factions, 8 Roles,
// 4 Global Sabotages, Floo Network, Ghosts, Anti-Cheat Per-Player Snapshots & AI.
// ============================================================================

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HogwartsEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const WORLD_W = 2400;
  const WORLD_H = 1680;
  const TICK_HZ = 60;
  const PLAYER_R = 20;

  const HOUSES = [
    { id: 0, key: 'gryffindor', name: 'Gryffindor', primary: '#b91c1c', accent: '#fbbf24' },
    { id: 1, key: 'slytherin', name: 'Slytherin', primary: '#15803d', accent: '#cbd5e1' },
    { id: 2, key: 'ravenclaw', name: 'Ravenclaw', primary: '#1d4ed8', accent: '#f59e0b' },
    { id: 3, key: 'hufflepuff', name: 'Hufflepuff', primary: '#ca8a04', accent: '#1e293b' }
  ];

  const ROBE_PALETTE = [
    { id: 'crimson', name: 'Đỏ Phượng Hoàng', hex: '#dc2626' },
    { id: 'emerald', name: 'Xanh Độc Dược', hex: '#16a34a' },
    { id: 'sapphire', name: 'Lam Tinh Cầu', hex: '#2563eb' },
    { id: 'amber', name: 'Vàng Hổ Phách', hex: '#eab308' },
    { id: 'violet', name: 'Tím Huyền Bí', hex: '#9333ea' },
    { id: 'cyan', name: 'Ngọc Băng Giá', hex: '#06b6d4' },
    { id: 'rose', name: 'Hồng Tình Dược', hex: '#f43f5e' },
    { id: 'orange', name: 'Cam Lửa Chồn', hex: '#f97316' },
    { id: 'lime', name: 'Lục Thảo Dược', hex: '#84cc16' },
    { id: 'pearl', name: 'Trắng Bạc Hà', hex: '#e2e8f0' },
    { id: 'plum', name: 'Đỏ Rượu Vang', hex: '#be185d' },
    { id: 'teal', name: 'Xanh Hồ Đen', hex: '#0d9488' }
  ];

  const BOT_NAMES = [
    'Hermione', 'Ron', 'Draco', 'Luna', 'Neville',
    'Ginny', 'Fred', 'George', 'Cedric', 'Cho',
    'Pansy', 'Seamus', 'Dean', 'Lavender', 'Blaise'
  ];

  const ROLES = {
    prefect: {
      id: 'prefect',
      faction: 'student',
      name: 'Huynh Trưởng',
      icon: '⚡',
      color: '#fbbf24',
      summary: 'Bắn bùa Trừng Phạt hạ kẻ gian. Bắn nhầm Học Sinh hoặc Peeves sẽ tự phản đòn Hóa Đá chính mình!'
    },
    weasley_twin: {
      id: 'weasley_twin',
      faction: 'student',
      name: 'Song Sinh Weasley',
      icon: '🔥',
      color: '#fb923c',
      summary: 'Học sinh duy nhất chui được vào Lò Sưởi Floo để rình bắt kẻ gian (coi chừng bị hiểu lầm!).'
    },
    seer: {
      id: 'seer',
      faction: 'student',
      name: 'Tiên Tri',
      icon: '🔮',
      color: '#38bdf8',
      summary: 'Soi Tượng Hóa Đá biết thời gian bị hạ & hướng hung thủ chạy trốn; phát xung soi dấu chân ma thuật.'
    },
    student: {
      id: 'student',
      faction: 'student',
      name: 'Học Sinh Hogwarts',
      icon: '🪄',
      color: '#60a5fa',
      summary: 'Hợp sức làm nhiệm vụ chung trên sân 3D, quan sát Bản Đồ Đạo Tặc & suy luận tìm kẻ phản bội.'
    },
    morphling: {
      id: 'morphling',
      faction: 'death_eater',
      name: 'Bậc Thầy Đa Dịch',
      icon: '🧪',
      color: '#ef4444',
      summary: 'Lấy mẫu tóc 1 người rồi biến hình thành y hệt họ trong 18s để đi bóp vạc hoặc ám sát đổ tội!'
    },
    swooper: {
      id: 'swooper',
      faction: 'death_eater',
      name: 'Áo Khoác Tàng Hình',
      icon: '🧥',
      color: '#f87171',
      summary: 'Tàng hình hoàn toàn 10s để lẻn bỏ nấm độc vào vạc chung hoặc rút lui khỏi hiện trường.'
    },
    cleaner: {
      id: 'cleaner',
      faction: 'death_eater',
      name: 'Kẻ Giấu Xác',
      icon: '🌀',
      color: '#dc2626',
      summary: 'Niệm Evanesco xóa tan Tượng Hóa Đá khỏi sàn đấu (dùng chung hồi chiêu với đòn Hóa Đá).'
    },
    death_eater: {
      id: 'death_eater',
      faction: 'death_eater',
      name: 'Tử Thần Thực Tử',
      icon: '🐍',
      color: '#ef4444',
      summary: 'Trà trộn làm nhiệm vụ giả, bỏ độc nổ vạc, tung 4 Bùa Phá Hoại chia cắt đoàn và Hóa Đá con mồi.'
    },
    peeves: {
      id: 'peeves',
      faction: 'neutral',
      name: 'Yêu Tinh Peeves',
      icon: '🃏',
      color: '#e879f9',
      summary: 'Phe thứ 3 quậy phá: bỏ nấm độc nổ vạc & đẩy người diễn sâu — bị Đại Sảnh Đường vote đuổi là THẮNG NGAY!'
    },
    soul_thief: {
      id: 'soul_thief',
      faction: 'neutral',
      name: 'Kẻ Trộm Hồn',
      icon: '👻',
      color: '#a78bfa',
      summary: 'Phe thứ 3 săn xác: đi theo la bàn tâm linh hút đủ số Tượng Hóa Đá trước khi bị báo án là THẮNG RIÊNG!'
    }
  };

  // 7-Room Loop Castle Layout (2400 x 1680)
  const ROOMS = [
    { id: 'great_hall', name: 'Đại Sảnh Đường', x: 820, y: 540, w: 760, h: 600, theme: '#3b2d4a', accent: '#fbbf24' },
    { id: 'potions', name: 'Hầm Độc Dược', x: 100, y: 100, w: 620, h: 500, theme: '#17332b', accent: '#22c55e' },
    { id: 'filch_office', name: 'Phòng Giám Thị', x: 100, y: 660, w: 540, h: 360, theme: '#332621', accent: '#f59e0b' },
    { id: 'staircase', name: 'Cầu Thang Xoay', x: 100, y: 1080, w: 620, h: 500, theme: '#232742', accent: '#818cf8' },
    { id: 'library', name: 'Thư Viện Cấm', x: 1680, y: 100, w: 620, h: 500, theme: '#382330', accent: '#f472b6' },
    { id: 'hospital', name: 'Bệnh Thất', x: 1760, y: 660, w: 540, h: 360, theme: '#223544', accent: '#38bdf8' },
    { id: 'greenhouse', name: 'Nhà Kính Thảo Dược', x: 1680, y: 1080, w: 620, h: 500, theme: '#243824', accent: '#84cc16' }
  ];

  // Stone castle walls: block movement & cast raycast shadows (Ghosts phase through interior walls)
  const WALLS = [
    // Outer Castle Perimeter
    { x: 0, y: 0, w: 2400, h: 60, outer: true },
    { x: 0, y: 1620, w: 2400, h: 60, outer: true },
    { x: 0, y: 60, w: 60, h: 1560, outer: true },
    { x: 2340, y: 60, w: 60, h: 1560, outer: true },

    // Potions South & East partitions (leaving doorway South to Filch corridor & East to North Hallway)
    { x: 60, y: 590, w: 230, h: 44 },
    { x: 430, y: 590, w: 300, h: 44 },
    { x: 710, y: 60, w: 44, h: 210 },
    { x: 710, y: 410, w: 44, h: 224 },

    // Filch Office walls (doorway East toward Great Hall West corridor)
    { x: 630, y: 634, w: 44, h: 130 },
    { x: 630, y: 900, w: 44, h: 150 },
    { x: 60, y: 1020, w: 230, h: 44 },
    { x: 430, y: 1020, w: 244, h: 44 },

    // Staircase North & East walls
    { x: 710, y: 1064, w: 44, h: 190 },
    { x: 710, y: 1394, w: 44, h: 226 },

    // Great Hall Enclosure (4 grand arched entrances: North, South, West, East)
    { x: 810, y: 520, w: 310, h: 44 },
    { x: 1280, y: 520, w: 310, h: 44 },
    { x: 810, y: 1120, w: 310, h: 44 },
    { x: 1280, y: 1120, w: 310, h: 44 },
    { x: 810, y: 564, w: 44, h: 200 },
    { x: 810, y: 916, w: 44, h: 204 },
    { x: 1546, y: 564, w: 44, h: 200 },
    { x: 1546, y: 916, w: 44, h: 204 },

    // Library West & South walls + Internal Bookshelf blind-corner pillar
    { x: 1646, y: 60, w: 44, h: 210 },
    { x: 1646, y: 410, w: 44, h: 224 },
    { x: 1646, y: 590, w: 310, h: 44 },
    { x: 2096, y: 590, w: 244, h: 44 },
    { x: 1960, y: 220, w: 56, h: 210, shelf: true },

    // Hospital Wing West & South walls
    { x: 1726, y: 634, w: 44, h: 130 },
    { x: 1726, y: 900, w: 44, h: 150 },
    { x: 1726, y: 1020, w: 240, h: 44 },
    { x: 2106, y: 1020, w: 234, h: 44 },

    // Greenhouse West wall
    { x: 1646, y: 1064, w: 44, h: 190 },
    { x: 1646, y: 1394, w: 44, h: 226 },

    // North & South Corridor sightline pillars (creates stealth jukes)
    { x: 1160, y: 230, w: 80, h: 80, pillar: true },
    { x: 1160, y: 1360, w: 80, h: 80, pillar: true }
  ];

  // Lockable Castle Doors (Colloportus Sabotage closes room doors for 10s)
  const DOORS = [
    { id: 'door_potions_e', room: 'potions', x: 710, y: 270, w: 44, h: 140 },
    { id: 'door_potions_s', room: 'potions', x: 290, y: 590, w: 140, h: 44 },
    { id: 'door_stair_e', room: 'staircase', x: 710, y: 1254, w: 44, h: 140 },
    { id: 'door_stair_n', room: 'staircase', x: 290, y: 1020, w: 140, h: 44 },
    { id: 'door_lib_w', room: 'library', x: 1646, y: 270, w: 44, h: 140 },
    { id: 'door_lib_s', room: 'library', x: 1956, y: 590, w: 140, h: 44 },
    { id: 'door_green_w', room: 'greenhouse', x: 1646, y: 1254, w: 44, h: 140 },
    { id: 'door_green_n', room: 'greenhouse', x: 1966, y: 1020, w: 140, h: 44 },
    { id: 'door_gh_n', room: 'great_hall', x: 1120, y: 520, w: 160, h: 44 },
    { id: 'door_gh_s', room: 'great_hall', x: 1120, y: 1120, w: 160, h: 44 },
    { id: 'door_gh_w', room: 'great_hall', x: 810, y: 764, w: 44, h: 152 },
    { id: 'door_gh_e', room: 'great_hall', x: 1546, y: 764, w: 44, h: 152 }
  ];

  // Floo Network Fireplaces (Vents)
  const FLOO_NETWORK = [
    { id: 'floo_potions', name: 'Lò Floo Độc Dược', room: 'potions', x: 165, y: 165, links: ['floo_filch', 'floo_library'] },
    { id: 'floo_filch', name: 'Lò Floo Giám Thị', room: 'filch_office', x: 165, y: 945, links: ['floo_potions', 'floo_greenhouse'] },
    { id: 'floo_library', name: 'Lò Floo Thư Viện', room: 'library', x: 2215, y: 165, links: ['floo_potions', 'floo_greenhouse'] },
    { id: 'floo_greenhouse', name: 'Lò Floo Nhà Kính', room: 'greenhouse', x: 2215, y: 1515, links: ['floo_filch', 'floo_library'] }
  ];

  // Interactive Stations, Shared Tasks, Surveillance & Hazards
  const STATIONS = {
    goblet: { id: 'goblet', name: 'Cốc Lửa Khẩn Cấp', room: 'great_hall', x: 1200, y: 840, r: 85 },
    cauldron: { id: 'cauldron', name: 'Vạc Độc Dược Chung', room: 'potions', x: 420, y: 340, r: 95 },
    crates: [
      { id: 'crate_herb', item: 'herb', label: 'Thảo Dược Xanh', x: 190, y: 470, color: '#4ade80' },
      { id: 'crate_scale', item: 'scale', label: 'Vảy Rồng Bạc', x: 590, y: 175, color: '#38bdf8' },
      { id: 'crate_star', item: 'star', label: 'Phấn Sao Đêm', x: 1190, y: 390, color: '#facc15' }
    ],
    stairAbyss: { x: 320, y: 1190, w: 200, h: 290 },
    stairBridge: { x: 320, y: 1295, w: 200, h: 86 },
    bridgeAnchorPad: { id: 'bridge_pad', name: 'Bệ Giữ Cầu Phép', x: 585, y: 1338, r: 62 },
    bridgeRuneSource: { id: 'rune_chest', item: 'rune', label: 'Đá Cổ Ngữ', x: 195, y: 1338, color: '#a78bfa' },
    bridgePedestal: { id: 'rune_goal', name: 'Đài Cổ Ngữ Cầu Thang', x: 635, y: 1155, r: 72 },
    mandrake: { id: 'mandrake', name: 'Chậu Nhân Sâm Đồng Bộ', room: 'greenhouse', x: 1990, y: 1330, r: 92 },
    libraryTask: { id: 'books', name: 'Kệ Cổ Ngữ Thư Viện', room: 'library', x: 2145, y: 345, r: 82 },
    candleTask: { id: 'candles', name: 'Đài Thắp Nến Bay', room: 'great_hall', x: 960, y: 650, r: 78 },
    remedyTask: { id: 'remedy', name: 'Bàn Pha Thuốc Giải', room: 'hospital', x: 2145, y: 830, r: 78 },
    // Sabotage Fix Terminals
    lightBrazier: { id: 'fix_lights', name: 'Lò Lửa Phép (Thắp Sáng)', room: 'library', x: 1810, y: 480, r: 85 },
    ritualSealA: { id: 'seal_a', name: 'Ấn Giải Nguyền Tây Bắc', room: 'potions', x: 260, y: 240, r: 75 },
    ritualSealB: { id: 'seal_b', name: 'Ấn Giải Nguyền Đông Nam', room: 'greenhouse', x: 2140, y: 1460, r: 75 },
    // Surveillance
    marauderMap: { id: 'marauder', name: 'Bản Đồ Đạo Tặc', room: 'filch_office', x: 280, y: 820, r: 82 },
    portraits: { id: 'portraits', name: 'Tranh Chân Dung Canh Gác', room: 'filch_office', x: 495, y: 820, r: 82 },
    vitals: { id: 'vitals', name: 'Đồng Hồ Cát Sinh Mệnh', room: 'hospital', x: 1900, y: 830, r: 82 },
    portraitCams: [
      { id: 'cam_nw', name: 'Hành Lang Độc Dược', x: 780, y: 340 },
      { id: 'cam_sw', name: 'Ngã Tư Cầu Thang', x: 780, y: 1320 },
      { id: 'cam_ne', name: 'Cổng Thư Viện', x: 1600, y: 340 },
      { id: 'cam_se', name: 'Lối Nhà Kính', x: 1600, y: 1320 }
    ]
  };

  // Waypoint graph for smart AI navigation across all 7 rooms & hallways
  const WAYPOINTS = {
    gh_c: { x: 1200, y: 840, edges: ['gh_n', 'gh_s', 'gh_w', 'gh_e'] },
    gh_n: { x: 1200, y: 470, edges: ['gh_c', 'cor_nw', 'cor_ne'] },
    gh_s: { x: 1200, y: 1200, edges: ['gh_c', 'cor_sw', 'cor_se'] },
    gh_w: { x: 750, y: 840, edges: ['gh_c', 'filch_in', 'cor_nw', 'cor_sw'] },
    gh_e: { x: 1640, y: 840, edges: ['gh_c', 'hosp_in', 'cor_ne', 'cor_se'] },
    cor_nw: { x: 800, y: 340, edges: ['gh_n', 'gh_w', 'pot_e'] },
    cor_sw: { x: 800, y: 1320, edges: ['gh_s', 'gh_w', 'stair_e'] },
    cor_ne: { x: 1590, y: 340, edges: ['gh_n', 'gh_e', 'lib_w'] },
    cor_se: { x: 1590, y: 1320, edges: ['gh_s', 'gh_e', 'green_w'] },
    pot_e: { x: 610, y: 340, edges: ['cor_nw', 'pot_c'] },
    pot_c: { x: 410, y: 350, edges: ['pot_e', 'pot_s', 'pot_nw'] },
    pot_nw: { x: 230, y: 230, edges: ['pot_c'] },
    pot_s: { x: 360, y: 550, edges: ['pot_c', 'filch_n'] },
    filch_n: { x: 360, y: 690, edges: ['pot_s', 'filch_in', 'stair_n'] },
    filch_in: { x: 460, y: 830, edges: ['gh_w', 'filch_n'] },
    stair_n: { x: 360, y: 1090, edges: ['filch_n', 'stair_e', 'stair_w'] },
    stair_e: { x: 610, y: 1335, edges: ['cor_sw', 'stair_n', 'stair_w'] },
    stair_w: { x: 215, y: 1335, edges: ['stair_e', 'stair_n'] },
    lib_w: { x: 1760, y: 340, edges: ['cor_ne', 'lib_c', 'lib_s'] },
    lib_c: { x: 2130, y: 340, edges: ['lib_w', 'lib_s'] },
    lib_s: { x: 2020, y: 540, edges: ['lib_w', 'lib_c', 'hosp_n'] },
    hosp_n: { x: 2020, y: 700, edges: ['lib_s', 'hosp_in', 'green_n'] },
    hosp_in: { x: 1920, y: 830, edges: ['gh_e', 'hosp_n'] },
    green_n: { x: 2030, y: 1100, edges: ['hosp_n', 'green_c'] },
    green_w: { x: 1760, y: 1325, edges: ['cor_se', 'green_c'] },
    green_c: { x: 2000, y: 1340, edges: ['green_w', 'green_n', 'green_se'] },
    green_se: { x: 2140, y: 1465, edges: ['green_c'] }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(bx - ax, by - ay);
  }

  function compassDir(dx, dy) {
    const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const dirs = ['Đông', 'Đông-Nam', 'Nam', 'Tây-Nam', 'Tây', 'Tây-Bắc', 'Bắc', 'Đông-Bắc'];
    return dirs[Math.round(deg / 45) % 8];
  }

  function roomAt(x, y) {
    for (const rm of ROOMS) {
      if (x >= rm.x && x <= rm.x + rm.w && y >= rm.y && y <= rm.y + rm.h) {
        return rm.id;
      }
    }
    return 'corridor';
  }

  function roomName(roomId) {
    const found = ROOMS.find(r => r.id === roomId);
    return found ? found.name : 'Hành Lang Đá';
  }

  // Segment vs AABB intersection for true Raycast Line-of-Sight Fog-of-War
  function segIntersectsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
    let t0 = 0;
    let t1 = 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const checks = [
      [-dx, x1 - rx],
      [dx, rx + rw - x1],
      [-dy, y1 - ry],
      [dy, ry + rh - y1]
    ];
    for (let i = 0; i < 4; i++) {
      const p = checks[i][0];
      const q = checks[i][1];
      if (Math.abs(p) < 1e-8) {
        if (q < 0) return false;
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
      }
    }
    return t0 <= t1;
  }

  function activeBlockers(room) {
    const closed = [];
    if (room && room.closedDoors) {
      for (const d of DOORS) {
        if ((room.closedDoors[d.room] || 0) > 0) closed.push(d);
      }
    }
    return closed;
  }

  function hasLineOfSight(room, ax, ay, bx, by) {
    for (let i = 0; i < WALLS.length; i++) {
      const w = WALLS[i];
      if (segIntersectsRect(ax, ay, bx, by, w.x, w.y, w.w, w.h)) return false;
    }
    const doors = activeBlockers(room);
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      if (segIntersectsRect(ax, ay, bx, by, d.x, d.y, d.w, d.h)) return false;
    }
    return true;
  }

  function resolveCircleRect(p, r, rect) {
    const cx = clamp(p.x, rect.x, rect.x + rect.w);
    const cy = clamp(p.y, rect.y, rect.y + rect.h);
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return;
    const d = Math.sqrt(d2);
    if (d > 1e-4) {
      const push = r - d;
      p.x += (dx / d) * push;
      p.y += (dy / d) * push;
    } else {
      const leftPen = Math.abs(p.x - rect.x);
      const rightPen = Math.abs(rect.x + rect.w - p.x);
      const topPen = Math.abs(p.y - rect.y);
      const botPen = Math.abs(rect.y + rect.h - p.y);
      const m = Math.min(leftPen, rightPen, topPen, botPen);
      if (m === leftPen) p.x = rect.x - r;
      else if (m === rightPen) p.x = rect.x + rect.w + r;
      else if (m === topPen) p.y = rect.y - r;
      else p.y = rect.y + rect.h + r;
    }
  }

  function shortestWaypointPath(fromKey, toKey) {
    if (fromKey === toKey) return [toKey];
    const queue = [[fromKey]];
    const visited = new Set([fromKey]);
    while (queue.length) {
      const path = queue.shift();
      const last = path[path.length - 1];
      const node = WAYPOINTS[last];
      if (!node) continue;
      for (const next of node.edges) {
        if (next === toKey) return [...path, next];
        if (!visited.has(next)) {
          visited.add(next);
          queue.push([...path, next]);
        }
      }
    }
    return [toKey];
  }

  function nearestWaypointKey(x, y) {
    let best = 'gh_c';
    let bestD = Infinity;
    for (const [k, pt] of Object.entries(WAYPOINTS)) {
      const d = dist(x, y, pt.x, pt.y);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    return best;
  }

  function shuffle(arr, rng = Math.random) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function buildRoleDeck(count, rng = Math.random) {
    // Balanced 3-Faction Goose Goose Duck distribution for 4..12 players
    const deathEaterCount = count >= 9 ? 2 : count >= 6 ? 2 : 1;
    const neutralCount = count >= 8 ? 2 : count >= 5 ? 1 : 0;
    const studentCount = Math.max(1, count - deathEaterCount - neutralCount);

    const dePool = shuffle(['morphling', 'swooper', 'cleaner'], rng);
    const neuPool = shuffle(['peeves', 'soul_thief'], rng);
    const stuSpecials = shuffle(['prefect', 'weasley_twin', 'seer'], rng);

    const roles = [];
    for (let i = 0; i < deathEaterCount; i++) {
      roles.push(dePool[i] || 'death_eater');
    }
    for (let i = 0; i < neutralCount; i++) {
      roles.push(neuPool[i] || 'peeves');
    }
    for (let i = 0; i < studentCount; i++) {
      roles.push(i < stuSpecials.length ? stuSpecials[i] : 'student');
    }
    return shuffle(roles, rng);
  }

  function ensureBotRoster(room) {
    const desired = clamp(Number(room.targetCount || 8), 4, 12);
    room.players = (room.players || []).filter(p => !p.isBot || p.keepBot);
    const usedColors = new Set(room.players.map(p => p.robeColor));
    const usedNames = new Set(room.players.map(p => p.name));
    let botIdx = 0;
    let serial = 1;
    while (room.players.length < desired) {
      let bName = BOT_NAMES[botIdx % BOT_NAMES.length];
      botIdx++;
      if (usedNames.has(bName) && botIdx <= BOT_NAMES.length * 2) continue;
      if (usedNames.has(bName)) bName = `${bName} ${++serial}`;
      usedNames.add(bName);
      const availColor = ROBE_PALETTE.find(c => !usedColors.has(c.hex)) || ROBE_PALETTE[room.players.length % ROBE_PALETTE.length];
      usedColors.add(availColor.hex);
      room.players.push({
        id: `bot_${room.players.length}`,
        name: bName,
        isBot: true,
        connected: true,
        house: room.players.length % 4,
        robeColor: availColor.hex,
        hat: 'wizard',
        keys: {}
      });
    }
  }

  function spawnRingPosition(index, total) {
    const angle = (index / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2;
    return {
      x: Math.round(STATIONS.goblet.x + Math.cos(angle) * 155),
      y: Math.round(STATIONS.goblet.y + Math.sin(angle) * 125)
    };
  }

  function init(room, opts = {}) {
    if (opts.fillBots !== false && (room.fillBots || room.players.length < 4)) {
      room.fillBots = true;
      ensureBotRoster(room);
    }

    const total = room.players.length;
    const deck = Array.isArray(opts.forceRoles) && opts.forceRoles.length === total
      ? opts.forceRoles.slice()
      : buildRoleDeck(total, opts.rng || Math.random);

    room.edition = 'hogwarts';
    room.status = 'playing';
    room.phase = 'roam'; // 'roam' | 'meeting'
    room.ticks = 0;
    room.roundNumber = 1;
    room.taskProgress = 0; // 0..100
    room.winner = null;
    room.winReason = '';
    room.winnerIds = [];

    // Shared Cauldron State
    room.cauldron = {
      ingredients: [], // up to 3 items per batch
      poisonedTimer: 0, // >0 means poisoned & ticking toward explosion!
      poisonedBy: null,
      explodeFlash: 0,
      batchesDone: 0
    };

    // Staircase Rune Bridge State
    room.bridge = {
      extended: true, // held stable unless tampered or anchor dropped while carrying
      unstableTimer: 0,
      deliveries: 0
    };

    // Greenhouse Co-op Mandrake State
    room.mandrake = {
      charge: 0, // 0..100
      trapArmedBy: null,
      shriekFlash: 0
    };

    // Minor Castle Tasks cooldowns
    room.stationCooldowns = {
      books: 0,
      candles: 0,
      remedy: 0
    };

    // Global Sabotages
    room.sabotage = {
      active: null, // 'darkness' | 'ritual' | 'confundus' | null
      timer: 0,
      cooldown: 22 * TICK_HZ,
      sealAHolders: 0,
      sealBHolders: 0,
      ritualDisarmTicks: 0
    };
    room.closedDoors = {
      potions: 0,
      staircase: 0,
      library: 0,
      greenhouse: 0,
      great_hall: 0
    };
    room.doorCooldowns = {
      potions: 0,
      staircase: 0,
      library: 0,
      greenhouse: 0,
      great_hall: 0
    };

    // Petrified Statues (Bodies on floor), Wand Bolts, Floo Smoke, Footsteps, Events
    room.bodies = [];
    room.bolts = [];
    room.effects = [];
    room.footprints = [];
    room.portraitsActive = false;
    room.meeting = null;
    room.chatLog = [];
    room.ghostChatLog = [];
    room.targetSouls = total >= 8 ? 3 : 2;

    room.players.forEach((p, idx) => {
      const spawn = spawnRingPosition(idx, total);
      const roleId = deck[idx] || 'student';
      const spec = ROLES[roleId] || ROLES.student;
      const palette = ROBE_PALETTE[idx % ROBE_PALETTE.length];

      p.index = idx;
      p.roleId = roleId;
      p.faction = spec.faction;
      p.robeColor = p.robeColor || palette.hex;
      p.house = Number.isInteger(p.house) ? ((p.house % 4) + 4) % 4 : idx % 4;
      p.alive = true;
      p.x = spawn.x;
      p.y = spawn.y;
      p.vx = 0;
      p.vy = 0;
      p.facing = Math.atan2(STATIONS.goblet.y - spawn.y, STATIONS.goblet.x - spawn.x);
      p.carrying = null; // 'herb' | 'scale' | 'star' | 'rune' | null
      p.inFloo = null; // floo fireplace id if inside vent
      p.flooTimer = 0;
      p.stunTimer = 0;
      p.emote = '';
      p.emoteTimer = 0;
      p.emergenciesLeft = 1;

      // Role & Spell Cooldowns (in ticks)
      p.depulsoCd = 3 * TICK_HZ;
      p.killCd = spec.faction === 'death_eater' ? 10 * TICK_HZ : 0;
      p.roleCd = 6 * TICK_HZ;
      p.ghostCd = 0;

      // Special Role States
      p.sampledTargetId = null;
      p.disguise = null; // { targetId, name, robeColor, house, timer }
      p.invisibleTimer = 0;
      p.protegoTimer = 0;
      p.seerPulseTimer = 0;
      p.soulsCollected = 0;
      p.viewing = null; // 'marauder' | 'portraits' | 'vitals' | null
      p.keys = p.keys || {};

      // AI Memory
      p.ai = {
        goalKey: null,
        path: [],
        rethinkTicks: 15 + (idx * 7) % 35,
        susTargetId: null,
        lastWitnessedKillerId: null,
        alibiPartnerId: null,
        spokenInMeeting: false,
        voteDelayTicks: 0
      };
    });

    return room;
  }

  function addEffect(room, type, x, y, extra = {}) {
    room.effects.push({
      id: `${room.ticks}_${room.effects.length}_${type}`,
      type,
      x: Math.round(x),
      y: Math.round(y),
      ttl: extra.ttl || 45,
      ...extra
    });
    if (room.effects.length > 40) room.effects.shift();
  }

  function sayEmote(p, text, durationTicks = 130) {
    p.emote = text;
    p.emoteTimer = durationTicks;
  }

  function addTaskProgress(room, delta) {
    if (room.status !== 'playing') return;
    room.taskProgress = clamp(Math.round((room.taskProgress + delta) * 10) / 10, 0, 100);
    if (room.taskProgress >= 100) {
      finishMatch(room, 'student', 'Hoàn thành 100% Bài Kiểm Tra Phép Thuật Toàn Trường!');
    }
  }

  function finishMatch(room, winner, reason) {
    if (room.status === 'ended_match') return;
    room.status = 'ended_match';
    room.phase = 'ended';
    room.winner = winner;
    room.winReason = reason;
    if (winner === 'student') {
      room.winnerIds = room.players.filter(p => p.faction === 'student').map(p => p.id);
    } else if (winner === 'death_eater') {
      room.winnerIds = room.players.filter(p => p.faction === 'death_eater').map(p => p.id);
    } else if (winner === 'peeves') {
      room.winnerIds = room.players.filter(p => p.roleId === 'peeves').map(p => p.id);
    } else if (winner === 'soul_thief') {
      room.winnerIds = room.players.filter(p => p.roleId === 'soul_thief').map(p => p.id);
    }
  }

  function checkEliminationWin(room) {
    if (room.status !== 'playing') return;
    const living = room.players.filter(p => p.alive);
    const livingDE = living.filter(p => p.faction === 'death_eater').length;
    const livingNonDE = living.length - livingDE;

    if (livingDE === 0) {
      finishMatch(room, 'student', 'Toàn bộ Tử Thần Thực Tử đã bị vạch mặt và loại khỏi Hogwarts!');
      return;
    }
    if (livingDE >= livingNonDE) {
      finishMatch(room, 'death_eater', 'Tử Thần Thực Tử đã áp đảo quân số trong lâu đài Hogwarts!');
    }
  }

  function petrifyVictim(room, killer, victim, causeLabel) {
    if (!victim || !victim.alive) return false;

    // Check Student Ghost Protego Shield!
    if (victim.protegoTimer > 0 && killer && killer.id !== victim.id) {
      victim.protegoTimer = 0;
      addEffect(room, 'protego_block', victim.x, victim.y, { ttl: 55 });
      sayEmote(victim, '🛡️ Khiên Hộ Mệnh cứu mạng!', 140);
      if (killer) killer.killCd = Math.round(12 * TICK_HZ);
      return false;
    }

    victim.alive = false;
    victim.carrying = null;
    victim.inFloo = null;
    victim.viewing = null;
    victim.disguise = null;
    victim.invisibleTimer = 0;

    const escapeDir = killer && killer.id !== victim.id
      ? compassDir(killer.x - victim.x || Math.cos(killer.facing), killer.y - victim.y || Math.sin(killer.facing))
      : 'Tại chỗ';

    room.bodies.push({
      id: `body_${victim.id}_${room.ticks}`,
      victimId: victim.id,
      victimName: victim.name,
      robeColor: victim.robeColor,
      house: victim.house,
      x: Math.round(victim.x),
      y: Math.round(victim.y),
      room: roomAt(victim.x, victim.y),
      createdTick: room.ticks,
      killerId: killer ? killer.id : null,
      cause: causeLabel || 'Hóa Đá',
      escapeCompass: escapeDir
    });

    addEffect(room, 'petrify', victim.x, victim.y, { ttl: 60 });

    // Record witness memory for nearby living AI Bots who had Line-of-Sight!
    if (killer && killer.id !== victim.id) {
      const apparentId = killer.disguise ? killer.disguise.targetId : killer.id;
      for (const w of room.players) {
        if (!w.isBot || !w.alive || w.id === killer.id || w.id === victim.id) continue;
        const vr = getVisionRadius(room, w);
        if (
          room.sabotage.active !== 'confundus' &&
          killer.invisibleTimer <= 0 &&
          dist(w.x, w.y, victim.x, victim.y) <= vr &&
          hasLineOfSight(room, w.x, w.y, killer.x, killer.y)
        ) {
          w.ai.lastWitnessedKillerId = apparentId;
          w.ai.susTargetId = apparentId;
        }
      }
    }

    checkEliminationWin(room);
    return true;
  }

  function getVisionRadius(room, viewer) {
    if (!viewer || !viewer.alive) return 2800; // Ghosts & Spectators see everything
    if (viewer.faction === 'death_eater') return 450;
    if (room.sabotage.active === 'darkness') return 145; // Peruvian Instant Darkness!
    return 390;
  }

  function startMeeting(room, caller, reportedBody) {
    if (room.status !== 'playing' || room.phase === 'meeting') return false;

    room.phase = 'meeting';
    room.sabotage.active = rowSabotageReset(room.sabotage.active);
    room.sabotage.timer = 0;
    room.sabotage.cooldown = 16 * TICK_HZ;
    for (const k of Object.keys(room.closedDoors)) room.closedDoors[k] = 0;

    // Gather forensic note for any living Seer if a body was reported
    let forensicHint = null;
    if (reportedBody) {
      const ageSec = Math.max(1, Math.round((room.ticks - reportedBody.createdTick) / TICK_HZ));
      forensicHint = {
        victimName: reportedBody.victimName,
        roomName: roomName(reportedBody.room),
        ageSec,
        compass: reportedBody.escapeCompass
      };
    }

    // Clear bodies from floor when meeting convenes (classic Among Us rule) and place living players around Great Hall
    room.bodies = [];
    room.bolts = [];

    const total = room.players.length;
    room.players.forEach((p, idx) => {
      const pos = spawnRingPosition(idx, total);
      p.x = pos.x;
      p.y = pos.y;
      p.vx = 0;
      p.vy = 0;
      p.inFloo = null;
      p.viewing = null;
      p.disguise = null;
      p.invisibleTimer = 0;
      p.stunTimer = 0;
      p.ai.spokenInMeeting = false;
      p.ai.voteDelayTicks = (4 + (idx % 6) * 2) * TICK_HZ;
    });

    room.meeting = {
      callerId: caller.id,
      callerName: caller.name,
      type: reportedBody ? 'body' : 'emergency',
      victimName: reportedBody ? reportedBody.victimName : null,
      bodyRoomName: reportedBody ? roomName(reportedBody.room) : roomName('great_hall'),
      forensicHint,
      phase: 'discuss_vote', // 'discuss_vote' | 'tally'
      timer: 42 * TICK_HZ,
      votes: {}, // voterId -> targetId | 'skip'
      resultText: '',
      ejectedId: null,
      ejectedRoleName: null
    };

    const headline = reportedBody
      ? `📢 ${caller.name} phát hiện tượng Hóa Đá của ${reportedBody.victimName} tại ${roomName(reportedBody.room)}!`
      : `🔔 ${caller.name} đã rung Cốc Lửa triệu tập Họp Khẩn Cấp tại Đại Sảnh Đường!`;

    room.chatLog.push({
      id: `sys_${room.ticks}`,
      senderId: 'system',
      senderName: 'Đại Sảnh Đường',
      color: '#fbbf24',
      text: headline,
      badge: reportedBody ? 'BÁO ÁN' : 'KHẨN CẤP'
    });

    return true;
  }

  function rowSabotageReset(active) {
    // Critical ritual & darkness & confundus clear on meeting so nobody insta-loses while voting
    if (active === 'ritual' || active === 'confundus' || active === 'darkness') return null;
    return null;
  }

  // Handle discrete player actions (both Human & Bot AI use the exact same validated rules!)
  function performAction(room, playerId, action = {}) {
    if (!room || room.status !== 'playing') return { ok: false, reason: 'inactive' };
    const p = room.players.find(q => q.id === playerId);
    if (!p) return { ok: false, reason: 'no_player' };

    const type = String(action.type || '');

    // --- MEETING ACTIONS (Chat, Quick-Accuse, Vote, Ghost Chat) ---
    if (type === 'chat') {
      const raw = String(action.text || '').trim().slice(0, 160);
      if (!raw) return { ok: false };
      if (!p.alive) {
        room.ghostChatLog.push({
          id: `g_${room.ticks}_${room.ghostChatLog.length}`,
          senderId: p.id,
          senderName: `👻 ${p.name}`,
          color: '#cbd5e1',
          text: raw
        });
        if (room.ghostChatLog.length > 40) room.ghostChatLog.shift();
        return { ok: true };
      }
      if (room.phase !== 'meeting' || !room.meeting || room.meeting.phase !== 'discuss_vote') {
        return { ok: false, reason: 'chat_locked_on_field' };
      }
      room.chatLog.push({
        id: `c_${room.ticks}_${room.chatLog.length}`,
        senderId: p.id,
        senderName: p.name,
        color: p.robeColor,
        text: raw,
        badge: action.badge ? String(action.badge).slice(0, 18) : ''
      });
      if (room.chatLog.length > 60) room.chatLog.shift();
      return { ok: true };
    }

    if (type === 'vote') {
      if (room.phase !== 'meeting' || !room.meeting || room.meeting.phase !== 'discuss_vote' || !p.alive) {
        return { ok: false };
      }
      if (room.meeting.votes[p.id]) return { ok: false, reason: 'already_voted' };
      const targetId = action.targetId === 'skip' ? 'skip' : String(action.targetId || '');
      if (targetId !== 'skip') {
        const t = room.players.find(q => q.id === targetId && q.alive);
        if (!t) return { ok: false };
      }
      room.meeting.votes[p.id] = targetId;
      checkAllVoted(room);
      return { ok: true };
    }

    if (room.phase !== 'roam') return { ok: false, reason: 'in_meeting' };

    // --- GHOST ACTIONS (Spectral Task Aid, Protego Shield, Death Eater Ghost Sabotage) ---
    if (!p.alive) {
      if (type === 'sabotage' && p.faction === 'death_eater') {
        return triggerSabotage(room, p, action.sabotageId, action.targetRoom);
      }
      if (type === 'ghost_power' && p.ghostCd <= 0) {
        if (p.faction === 'student') {
          let ally = null;
          let bestD = 220;
          for (const q of room.players) {
            if (!q.alive) continue;
            const d = dist(p.x, p.y, q.x, q.y);
            if (d < bestD) {
              bestD = d;
              ally = q;
            }
          }
          if (ally) {
            ally.protegoTimer = 14 * TICK_HZ;
            p.ghostCd = 26 * TICK_HZ;
            addEffect(room, 'protego_cast', ally.x, ally.y, { ttl: 40 });
            return { ok: true };
          }
        }
      }
      if (type === 'interact' && p.ghostCd <= 0) {
        p.ghostCd = 14 * TICK_HZ;
        addTaskProgress(room, 5);
        addEffect(room, 'ghost_task', p.x, p.y, { ttl: 40 });
        return { ok: true };
      }
      return { ok: false };
    }

    if (p.stunTimer > 0) return { ok: false, reason: 'stunned' };

    // Toggle / Close Surveillance Panel
    if (type === 'close_view') {
      p.viewing = null;
      return { ok: true };
    }

    // --- REPORT BODY OR RING EMERGENCY GOBLET ---
    if (type === 'report') {
      if (p.inFloo) return { ok: false };
      let nearestBody = null;
      let bestD = 165;
      for (const b of room.bodies) {
        const d = dist(p.x, p.y, b.x, b.y);
        if (d < bestD) {
          bestD = d;
          nearestBody = b;
        }
      }
      if (nearestBody) {
        return { ok: startMeeting(room, p, nearestBody) };
      }
      // Check Emergency Goblet in Great Hall (blocked during active critical ritual or darkness)
      if (
        dist(p.x, p.y, STATIONS.goblet.x, STATIONS.goblet.y) <= STATIONS.goblet.r + 35 &&
        p.emergenciesLeft > 0 &&
        room.sabotage.active !== 'ritual'
      ) {
        p.emergenciesLeft--;
        return { ok: startMeeting(room, p, null) };
      }
      return { ok: false };
    }

    // --- FLOO NETWORK (Vents for Death Eaters & Weasley Twin) ---
    if (type === 'floo') {
      const canFloo = p.faction === 'death_eater' || p.roleId === 'weasley_twin';
      if (!canFloo) return { ok: false };
      if (p.inFloo) {
        const cur = FLOO_NETWORK.find(f => f.id === p.inFloo);
        if (action.cycle && cur) {
          const nextId = cur.links[(cur.links.indexOf(action.nextFloo) + 1) % cur.links.length] || cur.links[0];
          const nextFloo = FLOO_NETWORK.find(f => f.id === nextId) || cur;
          p.inFloo = nextFloo.id;
          p.x = nextFloo.x;
          p.y = nextFloo.y;
          addEffect(room, 'floo_puff', nextFloo.x, nextFloo.y, { ttl: 32 });
          return { ok: true };
        }
        p.inFloo = null;
        if (p.roleId === 'weasley_twin') p.roleCd = 10 * TICK_HZ;
        addEffect(room, 'floo_puff', p.x, p.y, { ttl: 38 });
        return { ok: true };
      }
      const nearFloo = FLOO_NETWORK.find(f => dist(p.x, p.y, f.x, f.y) <= 90);
      if (nearFloo && (p.faction === 'death_eater' || p.roleCd <= 0)) {
        p.inFloo = nearFloo.id;
        p.x = nearFloo.x;
        p.y = nearFloo.y;
        p.flooTimer = 10 * TICK_HZ;
        p.viewing = null;
        addEffect(room, 'floo_puff', nearFloo.x, nearFloo.y, { ttl: 38 });
        return { ok: true };
      }
      return { ok: false };
    }

    if (p.inFloo) return { ok: false, reason: 'inside_floo' };

    // --- UNIVERSAL PHYSICAL PUSH SPELL: DEPULSO ("Bóp nhau vật lý!") ---
    if (type === 'depulso') {
      if (p.depulsoCd > 0) return { ok: false, reason: 'cooldown' };
      const angle = Number.isFinite(action.angle) ? Number(action.angle) : p.facing;
      p.facing = angle;
      p.depulsoCd = (p.roleId === 'peeves' ? 5.5 : 8) * TICK_HZ;
      room.bolts.push({
        id: `bolt_${room.ticks}_${p.id}`,
        ownerId: p.id,
        x: p.x + Math.cos(angle) * 24,
        y: p.y + Math.sin(angle) * 24,
        vx: Math.cos(angle) * 11.5,
        vy: Math.sin(angle) * 11.5,
        ttl: 26,
        color: '#38bdf8'
      });
      addEffect(room, 'cast_spark', p.x, p.y, { ttl: 18 });
      return { ok: true };
    }

    // --- ANONYMOUS TASK SABOTAGE ("Bỏ Nấm Độc / Phá Mandrake ẩn danh!") ---
    if (type === 'poison') {
      const canSabotageTask = p.faction === 'death_eater' || p.roleId === 'peeves';
      if (!canSabotageTask) return { ok: false };
      if (dist(p.x, p.y, STATIONS.cauldron.x, STATIONS.cauldron.y) <= STATIONS.cauldron.r + 35) {
        if (room.cauldron.poisonedTimer <= 0) {
          room.cauldron.poisonedTimer = Math.round(4.2 * TICK_HZ); // Explodes 4.2s later!
          room.cauldron.poisonedBy = p.id;
          // Looks identical to normal cauldron stir so bystanders get fooled!
          addEffect(room, 'cauldron_add', STATIONS.cauldron.x, STATIONS.cauldron.y, { ttl: 30 });
          return { ok: true };
        }
      }
      if (dist(p.x, p.y, STATIONS.mandrake.x, STATIONS.mandrake.y) <= STATIONS.mandrake.r + 35) {
        if (!room.mandrake.trapArmedBy) {
          room.mandrake.trapArmedBy = p.id;
          return { ok: true };
        }
      }
      return { ok: false };
    }

    // --- GLOBAL SABOTAGES (Death Eaters) ---
    if (type === 'sabotage' && p.faction === 'death_eater') {
      return triggerSabotage(room, p, action.sabotageId, action.targetRoom);
    }

    // --- SPECIAL ROLE & PETRIFY KILL ABILITIES ---
    if (type === 'kill') {
      if (p.faction !== 'death_eater' || p.killCd > 0) return { ok: false };
      const victim = findNearestLivingTarget(room, p, 132, q => q.faction !== 'death_eater');
      if (!victim) return { ok: false, reason: 'no_target' };
      p.invisibleTimer = 0; // Uncloak on attack!
      p.x = Math.round((p.x + victim.x) * 0.5);
      p.y = Math.round((p.y + victim.y) * 0.5);
      p.killCd = 22 * TICK_HZ;
      if (p.roleId === 'cleaner') p.roleCd = Math.max(p.roleCd, 16 * TICK_HZ);
      petrifyVictim(room, p, victim, 'Lời Nguyền Hóa Đá');
      return { ok: true };
    }

    if (type === 'role_ability') {
      // 1. PREFECT (Huynh Trưởng — Sheriff with fatal backfire on innocents!)
      if (p.roleId === 'prefect' && p.roleCd <= 0) {
        const target = findNearestLivingTarget(room, p, 140, () => true);
        if (!target) return { ok: false };
        p.roleCd = 20 * TICK_HZ;
        const legitimateEvil = target.faction === 'death_eater' || target.roleId === 'soul_thief';
        if (legitimateEvil) {
          sayEmote(p, '⚡ Nhân danh Hogwarts!', 140);
          petrifyVictim(room, p, target, 'Bùa Trừng Phạt Huynh Trưởng');
        } else {
          // BACKFIRE! Innocent Student or Peeves -> Prefect petrifies themselves!
          sayEmote(target, '😱 Bắn nhầm người tốt rồi!!', 160);
          petrifyVictim(room, p, p, 'Phản Đòn Bắn Nhầm Học Sinh');
        }
        return { ok: true };
      }

      // 2. SEER (Tiên Tri — Forensic pulse)
      if (p.roleId === 'seer' && p.roleCd <= 0) {
        p.roleCd = 18 * TICK_HZ;
        p.seerPulseTimer = 7 * TICK_HZ;
        addEffect(room, 'seer_pulse', p.x, p.y, { ttl: 45 });
        return { ok: true };
      }

      // 3. WEASLEY TWIN (Floo shortcut via Q too)
      if (p.roleId === 'weasley_twin') {
        return performAction(room, p.id, { type: 'floo' });
      }

      // 4. MORPHLING (Bậc Thầy Đa Dịch Thuốc — Sample then Morph 18s)
      if (p.roleId === 'morphling' && p.roleCd <= 0) {
        if (!p.sampledTargetId || action.mode === 'sample') {
          const sampleTarget = findNearestLivingTarget(room, p, 145, q => q.id !== p.id);
          if (sampleTarget) {
            p.sampledTargetId = sampleTarget.id;
            p.roleCd = 3 * TICK_HZ;
            return { ok: true, sampled: sampleTarget.name };
          }
          return { ok: false };
        }
        const model = room.players.find(q => q.id === p.sampledTargetId);
        if (model) {
          p.disguise = {
            targetId: model.id,
            name: model.name,
            robeColor: model.robeColor,
            house: model.house,
            timer: 18 * TICK_HZ
          };
          p.sampledTargetId = null;
          p.roleCd = 26 * TICK_HZ;
          addEffect(room, 'polyjuice', p.x, p.y, { ttl: 35 });
          return { ok: true };
        }
      }

      // 5. SWOOPER (Áo Khoác Tàng Hình 10s)
      if (p.roleId === 'swooper' && p.roleCd <= 0) {
        p.invisibleTimer = 10 * TICK_HZ;
        p.roleCd = 24 * TICK_HZ;
        addEffect(room, 'cloak', p.x, p.y, { ttl: 28 });
        return { ok: true };
      }

      // 6. CLEANER (Kẻ Giấu Xác — Evanesco vanishes a body, shares cooldown with killCd)
      if (p.roleId === 'cleaner' && p.roleCd <= 0 && p.killCd <= 8 * TICK_HZ) {
        const idx = room.bodies.findIndex(b => dist(p.x, p.y, b.x, b.y) <= 135);
        if (idx >= 0) {
          const removed = room.bodies.splice(idx, 1)[0];
          p.roleCd = 22 * TICK_HZ;
          p.killCd = Math.max(p.killCd, 18 * TICK_HZ);
          addEffect(room, 'evanesco', removed.x, removed.y, { ttl: 40 });
          return { ok: true };
        }
      }

      // 7. SOUL THIEF (Kẻ Trộm Hồn — Absorbs Petrified Statues to win solo!)
      if (p.roleId === 'soul_thief' && p.roleCd <= 0) {
        const idx = room.bodies.findIndex(b => dist(p.x, p.y, b.x, b.y) <= 138);
        if (idx >= 0) {
          const absorbed = room.bodies.splice(idx, 1)[0];
          p.soulsCollected++;
          p.roleCd = 8 * TICK_HZ;
          addEffect(room, 'soul_absorb', absorbed.x, absorbed.y, { ttl: 48 });
          if (p.soulsCollected >= room.targetSouls) {
            finishMatch(room, 'soul_thief', `${p.name} (Kẻ Trộm Hồn) đã thu thập đủ ${room.targetSouls} linh hồn Hóa Đá!`);
          }
          return { ok: true };
        }
      }
      return { ok: false };
    }

    // --- CONTEXTUAL INTERACT (`E` key / Primary Touch Action) ---
    if (type === 'interact') {
      // 1. Fix Peruvian Darkness at Library Brazier
      if (
        room.sabotage.active === 'darkness' &&
        dist(p.x, p.y, STATIONS.lightBrazier.x, STATIONS.lightBrazier.y) <= STATIONS.lightBrazier.r + 30
      ) {
        room.sabotage.active = null;
        room.sabotage.timer = 0;
        room.sabotage.cooldown = 22 * TICK_HZ;
        sayEmote(p, '🕯️ Lumos Maxima! Đã thắp sáng!', 130);
        addEffect(room, 'lumos_restore', STATIONS.lightBrazier.x, STATIONS.lightBrazier.y, { ttl: 55 });
        return { ok: true };
      }

      // 2. Surveillance Stations (Marauder's Map, Moving Portraits, Hospital Vitals)
      if (dist(p.x, p.y, STATIONS.marauderMap.x, STATIONS.marauderMap.y) <= STATIONS.marauderMap.r + 25) {
        p.viewing = p.viewing === 'marauder' ? null : 'marauder';
        return { ok: true };
      }
      if (dist(p.x, p.y, STATIONS.portraits.x, STATIONS.portraits.y) <= STATIONS.portraits.r + 25) {
        p.viewing = p.viewing === 'portraits' ? null : 'portraits';
        return { ok: true };
      }
      if (dist(p.x, p.y, STATIONS.vitals.x, STATIONS.vitals.y) <= STATIONS.vitals.r + 25) {
        p.viewing = p.viewing === 'vitals' ? null : 'vitals';
        return { ok: true };
      }

      // 3. Pick up Ingredient from Crates or Rune Crystal from Staircase Ledge
      if (!p.carrying) {
        for (const c of STATIONS.crates) {
          if (dist(p.x, p.y, c.x, c.y) <= 78) {
            p.carrying = c.item;
            sayEmote(p, `📦 Nhặt ${c.label}`, 80);
            return { ok: true };
          }
        }
        if (dist(p.x, p.y, STATIONS.bridgeRuneSource.x, STATIONS.bridgeRuneSource.y) <= 82) {
          p.carrying = 'rune';
          sayEmote(p, '💎 Khiêng Đá Cổ Ngữ!', 90);
          return { ok: true };
        }
      }

      // 4. Deposit Ingredient into Shared Potions Cauldron
      if (
        p.carrying &&
        p.carrying !== 'rune' &&
        dist(p.x, p.y, STATIONS.cauldron.x, STATIONS.cauldron.y) <= STATIONS.cauldron.r + 35
      ) {
        const added = p.carrying;
        p.carrying = null;
        if (p.faction === 'student') {
          room.cauldron.ingredients.push(added);
          addEffect(room, 'cauldron_add', STATIONS.cauldron.x, STATIONS.cauldron.y, { ttl: 35 });
          if (room.cauldron.ingredients.length >= 3 && room.cauldron.poisonedTimer <= 0) {
            room.cauldron.ingredients = [];
            room.cauldron.batchesDone++;
            addTaskProgress(room, 16);
            sayEmote(p, '🧪 Hoàn tất mẻ Độc Dược (+16%)!', 130);
            addEffect(room, 'task_complete', STATIONS.cauldron.x, STATIONS.cauldron.y, { ttl: 55 });
          } else {
            sayEmote(p, `🧪 Thả nguyên liệu (${room.cauldron.ingredients.length}/3)`, 85);
          }
        } else {
          // Death Eaters / Neutrals can fake tossing an ingredient without advancing student progress!
          addEffect(room, 'cauldron_add', STATIONS.cauldron.x, STATIONS.cauldron.y, { ttl: 35 });
          sayEmote(p, '🧪 Đã thả nguyên liệu!', 85);
        }
        return { ok: true };
      }

      // 5. Deliver Rune Crystal across Staircase Bridge
      if (
        p.carrying === 'rune' &&
        dist(p.x, p.y, STATIONS.bridgePedestal.x, STATIONS.bridgePedestal.y) <= STATIONS.bridgePedestal.r + 32
      ) {
        p.carrying = null;
        if (p.faction === 'student') {
          room.bridge.deliveries++;
          addTaskProgress(room, 15);
          addEffect(room, 'task_complete', STATIONS.bridgePedestal.x, STATIONS.bridgePedestal.y, { ttl: 55 });
          sayEmote(p, '✨ Khắc xong Đài Cổ Ngữ (+15%)!', 130);
        } else {
          sayEmote(p, '✨ Đặt Đá Cổ Ngữ!', 90);
        }
        return { ok: true };
      }

      // 6. Minor Hogwarts Tasks (Library Runes, Great Hall Floating Candles, Hospital Remedy)
      for (const [key, st, reward, msg] of [
        ['books', STATIONS.libraryTask, 10, '📚 Đã xếp Sách Cổ Ngữ (+10%)'],
        ['candles', STATIONS.candleTask, 9, '🕯️ Thắp Nến Đại Sảnh (+9%)'],
        ['remedy', STATIONS.remedyTask, 10, '⚗️ Pha Thuốc Giải (+10%)']
      ]) {
        if (dist(p.x, p.y, st.x, st.y) <= st.r + 25 && room.stationCooldowns[key] <= 0) {
          room.stationCooldowns[key] = 15 * TICK_HZ;
          if (p.faction === 'student') addTaskProgress(room, reward);
          addEffect(room, 'task_complete', st.x, st.y, { ttl: 45 });
          sayEmote(p, msg, 110);
          return { ok: true };
        }
      }

      return { ok: false };
    }

    return { ok: false };
  }

  function triggerSabotage(room, actor, sabotageId, targetRoom) {
    const id = String(sabotageId || '');
    if (id === 'doors') {
      const rm = ROOMS.some(r => r.id === targetRoom) ? targetRoom : roomAt(actor.x, actor.y);
      const validDoorRoom = ['potions', 'staircase', 'library', 'greenhouse', 'great_hall'].includes(rm)
        ? rm
        : 'great_hall';
      if ((room.doorCooldowns[validDoorRoom] || 0) > 0) return { ok: false, reason: 'door_cd' };
      room.closedDoors[validDoorRoom] = 10 * TICK_HZ;
      room.doorCooldowns[validDoorRoom] = 24 * TICK_HZ;
      return { ok: true };
    }

    if (room.sabotage.active || room.sabotage.cooldown > 0) {
      return { ok: false, reason: 'sabotage_cd' };
    }

    if (id === 'darkness') {
      room.sabotage.active = 'darkness';
      room.sabotage.timer = 0;
      return { ok: true };
    }
    if (id === 'ritual') {
      room.sabotage.active = 'ritual';
      room.sabotage.timer = 35 * TICK_HZ;
      room.sabotage.ritualDisarmTicks = 0;
      return { ok: true };
    }
    if (id === 'confundus') {
      room.sabotage.active = 'confundus';
      room.sabotage.timer = 15 * TICK_HZ;
      return { ok: true };
    }
    return { ok: false };
  }

  function findNearestLivingTarget(room, actor, maxRange, predicate) {
    let best = null;
    let bestD = maxRange;
    for (const q of room.players) {
      if (!q.alive || q.id === actor.id || q.inFloo) continue;
      if (predicate && !predicate(q)) continue;
      const d = dist(actor.x, actor.y, q.x, q.y);
      if (d <= bestD && hasLineOfSight(room, actor.x, actor.y, q.x, q.y)) {
        bestD = d;
        best = q;
      }
    }
    return best;
  }

  function checkAllVoted(room) {
    if (!room.meeting || room.meeting.phase !== 'discuss_vote') return;
    const living = room.players.filter(p => p.alive);
    if (living.every(p => Boolean(room.meeting.votes[p.id]))) {
      resolveMeetingVotes(room);
    }
  }

  function resolveMeetingVotes(room) {
    if (!room.meeting || room.meeting.phase === 'tally') return;
    room.meeting.phase = 'tally';
    room.meeting.timer = 5 * TICK_HZ; // 5s dramatic ejection reveal before resuming roam

    const counts = {};
    for (const target of Object.values(room.meeting.votes)) {
      counts[target] = (counts[target] || 0) + 1;
    }

    let topTarget = 'skip';
    let topVotes = 0;
    let tied = false;
    for (const [k, c] of Object.entries(counts)) {
      if (c > topVotes) {
        topVotes = c;
        topTarget = k;
        tied = false;
      } else if (c === topVotes) {
        tied = true;
      }
    }

    if (tied || topTarget === 'skip' || topVotes === 0) {
      room.meeting.resultText = tied
        ? '⚖️ Số phiếu hòa nhau — Không ai bị đuổi học trong phiên họp này!'
        : '🕊️ Đa số chọn Bỏ Qua — Không ai bị đuổi khỏi Hogwarts!';
      return;
    }

    const ejected = room.players.find(p => p.id === topTarget && p.alive);
    if (!ejected) {
      room.meeting.resultText = 'Không ai bị đuổi học.';
      return;
    }

    ejected.alive = false;
    ejected.carrying = null;
    const roleSpec = ROLES[ejected.roleId] || ROLES.student;
    room.meeting.ejectedId = ejected.id;
    room.meeting.ejectedRoleName = `${roleSpec.icon} ${roleSpec.name}`;

    // JESTER WIN CHECK: Did the school vote out PEEVES?!
    if (ejected.roleId === 'peeves') {
      room.meeting.resultText = `🃏 TRÚNG BẪY PEEVES!! ${ejected.name} chính là Yêu Tinh Peeves và giành chiến thắng độc lập!`;
      finishMatch(room, 'peeves', `${ejected.name} (Yêu Tinh Peeves) đã lừa cả Đại Sảnh Đường bỏ phiếu đuổi mình!`);
      return;
    }

    const factionTag = ejected.faction === 'death_eater'
      ? 'ĐÚNG LÀ Tử Thần Thực Tử!'
      : 'KHÔNG PHẢI Tử Thần Thực Tử...';
    room.meeting.resultText = `🚪 ${ejected.name} đã bị trục xuất khỏi lâu đài (${roleSpec.name} — ${factionTag})`;
  }

  // ==========================================================================
  // SMART WIZARD BOT AI (Roam + Shared Tasks + Sabotage + Stealth + Meetings)
  // ==========================================================================
  function tickBotMeetingAI(room) {
    if (!room.meeting || room.meeting.phase !== 'discuss_vote') return;
    const living = room.players.filter(p => p.alive);

    for (const bot of living) {
      if (!bot.isBot) continue;
      if (bot.ai.voteDelayTicks > 0) {
        bot.ai.voteDelayTicks--;
        continue;
      }

      if (!bot.ai.spokenInMeeting) {
        bot.ai.spokenInMeeting = true;
        if (bot.faction === 'student' && bot.ai.lastWitnessedKillerId) {
          const sus = room.players.find(q => q.id === bot.ai.lastWitnessedKillerId && q.alive);
          if (sus) {
            performAction(room, bot.id, {
              type: 'chat',
              badge: 'BẮT QUẢ TANG',
              text: `Mình tận mắt thấy ${sus.name} ra tay đáng ngờ vừa nãy! Vote ${sus.name} đi!`
            });
          }
        } else if (bot.roleId === 'peeves' && Math.random() < 0.55) {
          performAction(room, bot.id, {
            type: 'chat',
            badge: 'KHẢ NGHI',
            text: `Haha vạc thuốc nổ vui thế còn gì, đừng nhìn mình nha... 👀`
          });
        } else if (Math.random() < 0.42) {
          const curRm = roomName(ROOMS[(bot.index + room.roundNumber) % ROOMS.length].id);
          performAction(room, bot.id, {
            type: 'chat',
            badge: 'NGOẠI PHẠM',
            text: `Lúc đó mình đang làm bài tập ở ${curRm}.`
          });
        }
      }

      if (!room.meeting.votes[bot.id]) {
        let pick = 'skip';
        const witnessTarget = room.players.find(q => q.id === bot.ai.lastWitnessedKillerId && q.alive);
        if (bot.faction === 'student' && witnessTarget) {
          pick = witnessTarget.id;
        } else if (bot.faction === 'death_eater') {
          const scapegoat = living.find(q => q.faction !== 'death_eater' && q.roleId !== 'peeves');
          pick = Math.random() < 0.5 && scapegoat ? scapegoat.id : 'skip';
        } else {
          // Check if multiple people already accused someone in chat/votes
          const tally = {};
          for (const v of Object.values(room.meeting.votes)) {
            if (v !== 'skip') tally[v] = (tally[v] || 0) + 1;
          }
          const hot = Object.entries(tally).find(([, cnt]) => cnt >= 2);
          pick = hot && Math.random() < 0.65 ? hot[0] : 'skip';
        }
        performAction(room, bot.id, { type: 'vote', targetId: pick });
      }
    }
  }

  function tickBotRoamAI(room, bot) {
    if (!bot.alive) {
      // Ghost bots occasionally help task progress or buff Protego
      if (bot.ghostCd <= 0 && Math.random() < 0.02) {
        performAction(room, bot.id, { type: bot.faction === 'student' ? 'ghost_power' : 'interact' });
        performAction(room, bot.id, { type: 'interact' });
      }
      return;
    }

    if (bot.inFloo) {
      if (bot.flooTimer < 7.5 * TICK_HZ) {
        performAction(room, bot.id, { type: 'floo', cycle: Math.random() < 0.5 });
        performAction(room, bot.id, { type: 'floo' });
      }
      return;
    }

    // 1. Report nearby Petrified Statue (Students almost always report; Soul Thief absorbs instead!)
    const nearBody = room.bodies.find(b => dist(bot.x, bot.y, b.x, b.y) <= 130);
    if (nearBody) {
      if (bot.roleId === 'soul_thief' && bot.roleCd <= 0) {
        performAction(room, bot.id, { type: 'role_ability' });
        return;
      }
      if (bot.roleId === 'cleaner' && bot.roleCd <= 0 && bot.killCd <= 8 * TICK_HZ) {
        performAction(room, bot.id, { type: 'role_ability' });
        return;
      }
      if (bot.faction === 'student' && hasLineOfSight(room, bot.x, bot.y, nearBody.x, nearBody.y)) {
        performAction(room, bot.id, { type: 'report' });
        return;
      }
    }

    // 2. Prefect Bot shoots witnessed killer!
    if (bot.roleId === 'prefect' && bot.roleCd <= 0 && bot.ai.lastWitnessedKillerId) {
      const killer = room.players.find(q => q.id === bot.ai.lastWitnessedKillerId && q.alive);
      if (killer && dist(bot.x, bot.y, killer.x, killer.y) <= 130) {
        performAction(room, bot.id, { type: 'role_ability' });
        return;
      }
    }

    // 3. Death Eater opportunistic stealth kill, sabotage & cauldron poisoning!
    if (bot.faction === 'death_eater') {
      if (room.sabotage.cooldown <= 0 && !room.sabotage.active && Math.random() < 0.006) {
        const sabs = ['darkness', 'ritual', 'confundus'];
        performAction(room, bot.id, { type: 'sabotage', sabotageId: sabs[room.ticks % sabs.length] });
      }
      if (
        dist(bot.x, bot.y, STATIONS.cauldron.x, STATIONS.cauldron.y) <= 115 &&
        room.cauldron.poisonedTimer <= 0 &&
        Math.random() < 0.04
      ) {
        performAction(room, bot.id, { type: 'poison' });
      }
      if (bot.killCd <= 0) {
        const prey = findNearestLivingTarget(room, bot, 120, q => q.faction !== 'death_eater');
        if (prey) {
          // Check witness count so Death Eater Bot prefers sneaky kills (or kills boldly during Confundus/Darkness!)
          const witnesses = room.players.filter(
            w =>
              w.alive &&
              w.faction !== 'death_eater' &&
              w.id !== prey.id &&
              dist(w.x, w.y, prey.x, prey.y) < 300 &&
              hasLineOfSight(room, w.x, w.y, prey.x, prey.y)
          );
          if (witnesses.length === 0 || room.sabotage.active === 'confundus' || room.sabotage.active === 'darkness') {
            if (bot.roleId === 'swooper' && bot.roleCd <= 0) performAction(room, bot.id, { type: 'role_ability' });
            performAction(room, bot.id, { type: 'kill' });
            // Try hopping into nearby Floo fireplace after a kill!
            const nearFloo = FLOO_NETWORK.find(f => dist(bot.x, bot.y, f.x, f.y) <= 95);
            if (nearFloo) performAction(room, bot.id, { type: 'floo' });
            return;
          }
        }
      }
      if (bot.roleId === 'morphling' && bot.roleCd <= 0 && Math.random() < 0.015) {
        performAction(room, bot.id, { type: 'role_ability' });
      }
    }

    // 4. Peeves Bot mischief (poison cauldron or cheeky Depulso push!)
    if (bot.roleId === 'peeves') {
      if (dist(bot.x, bot.y, STATIONS.cauldron.x, STATIONS.cauldron.y) <= 115 && Math.random() < 0.04) {
        performAction(room, bot.id, { type: 'poison' });
      }
      if (bot.depulsoCd <= 0) {
        const victim = findNearestLivingTarget(room, bot, 180, () => true);
        if (victim && Math.random() < 0.025) {
          const ang = Math.atan2(victim.y - bot.y, victim.x - bot.x);
          performAction(room, bot.id, { type: 'depulso', angle: ang });
        }
      }
    }

    // 5. Choose navigation destination (`bot.ai.goalKey`)
    bot.ai.rethinkTicks--;
    if (bot.ai.rethinkTicks <= 0 || !bot.ai.path.length) {
      bot.ai.rethinkTicks = 55 + (bot.index * 13) % 45;
      let targetKey = 'gh_c';

      if (room.sabotage.active === 'ritual' && bot.faction === 'student') {
        targetKey = bot.index % 2 === 0 ? 'pot_nw' : 'green_se';
      } else if (room.sabotage.active === 'darkness' && bot.faction === 'student') {
        targetKey = 'lib_w';
      } else if (bot.roleId === 'soul_thief' && room.bodies.length > 0) {
        targetKey = nearestWaypointKey(room.bodies[0].x, room.bodies[0].y);
      } else if (bot.carrying === 'rune') {
        targetKey = 'stair_e';
      } else if (bot.carrying) {
        targetKey = 'pot_c';
      } else {
        const patrol = ['pot_c', 'green_c', 'lib_c', 'stair_w', 'hosp_in', 'filch_in', 'gh_n'];
        targetKey = patrol[(bot.index + Math.floor(room.ticks / 240)) % patrol.length];
      }

      const startKey = nearestWaypointKey(bot.x, bot.y);
      bot.ai.path = shortestWaypointPath(startKey, targetKey);
    }

    const wpKey = bot.ai.path[0];
    const wp = WAYPOINTS[wpKey];
    if (wp) {
      const d = dist(bot.x, bot.y, wp.x, wp.y);
      if (d < 36) {
        bot.ai.path.shift();
        // Try interacting at destination stations!
        performAction(room, bot.id, { type: 'interact' });
      } else {
        bot.keys = {
          moveX: (wp.x - bot.x) / d,
          moveY: (wp.y - bot.y) / d
        };
      }
    } else {
      bot.keys = {};
    }
  }

  // ==========================================================================
  // 60 HZ AUTHORITATIVE SIMULATION TICK
  // ==========================================================================
  function tick(room) {
    if (!room || room.status !== 'playing') return;
    room.ticks++;

    // --- MEETING PHASE ---
    if (room.phase === 'meeting' && room.meeting) {
      room.meeting.timer--;
      if (room.meeting.phase === 'discuss_vote') {
        tickBotMeetingAI(room);
        if (room.meeting.timer <= 0) {
          resolveMeetingVotes(room);
        }
      } else if (room.meeting.phase === 'tally' && room.meeting.timer <= 0) {
        room.phase = 'roam';
        room.roundNumber++;
        room.meeting = null;
        for (const p of room.players) {
          if (p.faction === 'death_eater') p.killCd = Math.max(p.killCd, 14 * TICK_HZ);
          p.ai.lastWitnessedKillerId = null;
        }
        checkEliminationWin(room);
      }
      return;
    }

    // --- ROAM PHASE ---
    // 1. Decay station & door & sabotage timers
    for (const k of Object.keys(room.stationCooldowns)) {
      if (room.stationCooldowns[k] > 0) room.stationCooldowns[k]--;
    }
    for (const k of Object.keys(room.closedDoors)) {
      if (room.closedDoors[k] > 0) room.closedDoors[k]--;
      if (room.doorCooldowns[k] > 0) room.doorCooldowns[k]--;
    }
    if (!room.sabotage.active && room.sabotage.cooldown > 0) {
      room.sabotage.cooldown--;
    }

    // Global Sabotage Progression
    if (room.sabotage.active === 'confundus') {
      room.sabotage.timer--;
      if (room.sabotage.timer <= 0) {
        room.sabotage.active = null;
        room.sabotage.cooldown = 24 * TICK_HZ;
      }
    } else if (room.sabotage.active === 'ritual') {
      let holdA = 0;
      let holdB = 0;
      for (const p of room.players) {
        if (!p.alive || p.inFloo) continue;
        if (dist(p.x, p.y, STATIONS.ritualSealA.x, STATIONS.ritualSealA.y) <= STATIONS.ritualSealA.r + 16) holdA++;
        if (dist(p.x, p.y, STATIONS.ritualSealB.x, STATIONS.ritualSealB.y) <= STATIONS.ritualSealB.r + 16) holdB++;
      }
      room.sabotage.sealAHolders = holdA;
      room.sabotage.sealBHolders = holdB;
      if (holdA >= 1 && holdB >= 1) {
        room.sabotage.ritualDisarmTicks += 2;
        if (room.sabotage.ritualDisarmTicks >= 90) {
          room.sabotage.active = null;
          room.sabotage.timer = 0;
          room.sabotage.cooldown = 26 * TICK_HZ;
          addEffect(room, 'ritual_cleared', STATIONS.goblet.x, STATIONS.goblet.y, { ttl: 60 });
        }
      } else {
        room.sabotage.ritualDisarmTicks = Math.max(0, room.sabotage.ritualDisarmTicks - 1);
      }

      if (room.sabotage.active === 'ritual') {
        room.sabotage.timer--;
        if (room.sabotage.timer <= 0) {
          finishMatch(room, 'death_eater', 'Nghi Thức Hắc Ám đếm ngược về 0 mà chưa kịp hóa giải ở 2 đầu lâu đài!');
          return;
        }
      }
    }

    // 2. Shared Potions Cauldron Poison Countdown & Explosion!
    if (room.cauldron.explodeFlash > 0) room.cauldron.explodeFlash--;
    if (room.cauldron.poisonedTimer > 0) {
      room.cauldron.poisonedTimer--;
      if (room.cauldron.poisonedTimer === 0) {
        // KABOOM!! Cauldron explodes, blasting everyone nearby!
        room.cauldron.explodeFlash = 65;
        room.cauldron.ingredients = [];
        room.taskProgress = clamp(room.taskProgress - 7, 0, 100);
        addEffect(room, 'cauldron_boom', STATIONS.cauldron.x, STATIONS.cauldron.y, { ttl: 70 });
        for (const p of room.players) {
          if (!p.alive || p.inFloo) continue;
          const d = dist(p.x, p.y, STATIONS.cauldron.x, STATIONS.cauldron.y);
          if (d <= 250) {
            const ang = Math.atan2(p.y - STATIONS.cauldron.y, p.x - STATIONS.cauldron.x);
            p.vx += Math.cos(ang) * 18;
            p.vy += Math.sin(ang) * 18;
            p.carrying = null;
            p.stunTimer = Math.round(1.9 * TICK_HZ);
            sayEmote(p, '💥 Ááá NỔ VẠC THUỐC!!', 150);
          }
        }
      }
    }

    // 3. Co-op Greenhouse Mandrake Progress & Sabotage Shriek!
    if (room.mandrake.shriekFlash > 0) room.mandrake.shriekFlash--;
    const pullers = room.players.filter(
      p => p.alive && !p.inFloo && p.stunTimer <= 0 && dist(p.x, p.y, STATIONS.mandrake.x, STATIONS.mandrake.y) <= STATIONS.mandrake.r + 15
    );
    if (pullers.length >= 1) {
      const speed = pullers.length >= 2 ? 0.42 : 0.14;
      room.mandrake.charge += speed;
      if (room.mandrake.trapArmedBy && room.mandrake.charge >= 48) {
        room.mandrake.trapArmedBy = null;
        room.mandrake.charge = 0;
        room.mandrake.shriekFlash = 55;
        addEffect(room, 'mandrake_shriek', STATIONS.mandrake.x, STATIONS.mandrake.y, { ttl: 60 });
        for (const q of pullers) {
          q.stunTimer = Math.round(2.2 * TICK_HZ);
          sayEmote(q, '🌱 ÁÁÁ MANDRAKE HÉT!!', 140);
        }
      } else if (room.mandrake.charge >= 100) {
        room.mandrake.charge = 0;
        if (pullers.some(q => q.faction === 'student')) {
          addTaskProgress(room, 14);
        }
        addEffect(room, 'task_complete', STATIONS.mandrake.x, STATIONS.mandrake.y, { ttl: 55 });
        pullers.forEach(q => sayEmote(q, '🌱 Nhổ xong Mandrake (+14%)!', 120));
      }
    } else {
      room.mandrake.charge = Math.max(0, room.mandrake.charge - 0.08);
    }

    // 4. Staircase Rune Bridge Stability ("Bóp nhau sập cầu!")
    const anchorHolder = room.players.some(
      p => p.alive && !p.inFloo && dist(p.x, p.y, STATIONS.bridgeAnchorPad.x, STATIONS.bridgeAnchorPad.y) <= STATIONS.bridgeAnchorPad.r + 12
    );
    const someoneCarryingOnBridge = room.players.some(
      p =>
        p.alive &&
        p.carrying === 'rune' &&
        p.x >= STATIONS.stairBridge.x &&
        p.x <= STATIONS.stairBridge.x + STATIONS.stairBridge.w
    );
    // Bridge stays solid if anchor pad is held OR nobody sabotaged; flickers slightly if unanchored
    room.bridge.extended = anchorHolder || !someoneCarryingOnBridge || (Math.floor(room.ticks / 50) % 4 !== 3);

    // 5. Update Wand Bolts (Depulso physical knockback!)
    const doors = activeBlockers(room);
    for (let i = room.bolts.length - 1; i >= 0; i--) {
      const b = room.bolts[i];
      b.x += b.vx;
      b.y += b.vy;
      b.ttl--;

      let hitWall = b.ttl <= 0;
      for (let wIdx = 0; wIdx < WALLS.length && !hitWall; wIdx++) {
        const w = WALLS[wIdx];
        if (b.x >= w.x && b.x <= w.x + w.w && b.y >= w.y && b.y <= w.y + w.h) hitWall = true;
      }
      for (let dIdx = 0; dIdx < doors.length && !hitWall; dIdx++) {
        const d = doors[dIdx];
        if (b.x >= d.x && b.x <= d.x + d.w && b.y >= d.y && b.y <= d.y + d.h) hitWall = true;
      }

      if (!hitWall) {
        for (const target of room.players) {
          if (!target.alive || target.id === b.ownerId || target.inFloo) continue;
          if (dist(b.x, b.y, target.x, target.y) <= PLAYER_R + 10) {
            const mag = Math.hypot(b.vx, b.vy) || 1;
            target.vx += (b.vx / mag) * 16.5;
            target.vy += (b.vy / mag) * 16.5;
            if (target.carrying) {
              sayEmote(target, '💨 Ái rơi mất đồ rồi!!', 120);
              target.carrying = null;
            } else {
              sayEmote(target, '⚡ Ơ ai bắn đẩy tui?!', 110);
            }
            target.viewing = null;
            addEffect(room, 'depulso_hit', target.x, target.y, { ttl: 28 });
            hitWall = true;
            break;
          }
        }
      }

      if (hitWall) room.bolts.splice(i, 1);
    }

    // 6. Update Players & AI & Collisions
    let anyPortraitViewer = false;
    for (const p of room.players) {
      if (p.depulsoCd > 0) p.depulsoCd--;
      if (p.killCd > 0) p.killCd--;
      if (p.roleCd > 0) p.roleCd--;
      if (p.ghostCd > 0) p.ghostCd--;
      if (p.stunTimer > 0) p.stunTimer--;
      if (p.emoteTimer > 0) {
        p.emoteTimer--;
        if (p.emoteTimer === 0) p.emote = '';
      }
      if (p.invisibleTimer > 0) p.invisibleTimer--;
      if (p.protegoTimer > 0) p.protegoTimer--;
      if (p.seerPulseTimer > 0) p.seerPulseTimer--;
      if (p.disguise) {
        p.disguise.timer--;
        if (p.disguise.timer <= 0) p.disguise = null;
      }
      if (p.inFloo) {
        p.flooTimer--;
        if (p.flooTimer <= 0) p.inFloo = null;
      }

      if (p.isBot) tickBotRoamAI(room, p);

      // Movement vector
      let ix = 0;
      let iy = 0;
      const k = p.keys || {};
      if (Number.isFinite(k.moveX) || Number.isFinite(k.moveY)) {
        ix = Number(k.moveX || 0);
        iy = Number(k.moveY || 0);
      } else {
        if (k.left) ix -= 1;
        if (k.right) ix += 1;
        if (k.up) iy -= 1;
        if (k.down) iy += 1;
      }
      const len = Math.hypot(ix, iy);
      if (len > 1) {
        ix /= len;
        iy /= len;
      }

      if ((Math.abs(ix) > 0.15 || Math.abs(iy) > 0.15) && p.viewing) {
        p.viewing = null; // Walking closes surveillance popup
      }
      if (p.alive && p.viewing === 'portraits') {
        anyPortraitViewer = true;
      }

      if (!p.inFloo) {
        const baseSpeed = !p.alive ? 5.1 : p.carrying ? 3.55 : 4.25;
        const canControl = p.stunTimer <= 0;
        const moveVx = canControl ? ix * baseSpeed : 0;
        const moveVy = canControl ? iy * baseSpeed : 0;

        if (canControl && (Math.abs(ix) > 0.08 || Math.abs(iy) > 0.08)) {
          p.facing = Math.atan2(iy, ix);
        }

        p.x += moveVx + p.vx;
        p.y += moveVy + p.vy;
        p.vx *= 0.84;
        p.vy *= 0.84;
        if (Math.abs(p.vx) < 0.05) p.vx = 0;
        if (Math.abs(p.vy) < 0.05) p.vy = 0;

        // Collide with walls (Ghosts only collide with outer castle boundary!)
        for (let wIdx = 0; wIdx < WALLS.length; wIdx++) {
          const w = WALLS[wIdx];
          if (!p.alive && !w.outer) continue;
          resolveCircleRect(p, PLAYER_R, w);
        }
        if (p.alive) {
          for (let dIdx = 0; dIdx < doors.length; dIdx++) {
            resolveCircleRect(p, PLAYER_R, doors[dIdx]);
          }
        }

        // Staircase Abyss Hazard check (if pushed off the narrow bridge or bridge dropped!)
        if (p.alive) {
          const pit = STATIONS.stairAbyss;
          const br = STATIONS.stairBridge;
          const inPitBox = p.x > pit.x + 12 && p.x < pit.x + pit.w - 12 && p.y > pit.y + 12 && p.y < pit.y + pit.h - 12;
          const onSafeBridge = room.bridge.extended && p.y >= br.y - 6 && p.y <= br.y + br.h + 6;
          if (inPitBox && !onSafeBridge) {
            // Plunge into the Staircase Abyss -> ejected onto landing stunned & dropping item!
            addEffect(room, 'abyss_fall', p.x, p.y, { ttl: 48 });
            p.x = 605;
            p.y = 1455;
            p.vx = 0;
            p.vy = 0;
            p.carrying = null;
            p.stunTimer = Math.round(2.4 * TICK_HZ);
            sayEmote(p, '🌀 Rơi xuống vực Cầu Thang Xoay!!', 155);
          }
        }

        p.x = clamp(p.x, 82, WORLD_W - 82);
        p.y = clamp(p.y, 82, WORLD_H - 82);

        // Record subtle magical footprints every 30 ticks for Seer's pulse!
        if (p.alive && room.ticks % 30 === 0 && (Math.abs(moveVx) > 0.5 || Math.abs(moveVy) > 0.5)) {
          room.footprints.push({
            x: Math.round(p.x),
            y: Math.round(p.y),
            color: room.sabotage.active === 'confundus' ? '#64748b' : p.robeColor,
            ttl: 7 * TICK_HZ
          });
          if (room.footprints.length > 90) room.footprints.shift();
        }
      }
    }

    // Soft player-to-player physical bump ("chen lấn nhau ở hành lang hẹp!")
    for (let i = 0; i < room.players.length; i++) {
      const a = room.players[i];
      if (!a.alive || a.inFloo) continue;
      for (let j = i + 1; j < room.players.length; j++) {
        const b = room.players[j];
        if (!b.alive || b.inFloo) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = PLAYER_R * 1.75;
        if (d > 0.01 && d < minD) {
          const push = (minD - d) * 0.35;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }

    room.portraitsActive = anyPortraitViewer;

    // Decay transient effects & footprints
    for (let i = room.effects.length - 1; i >= 0; i--) {
      room.effects[i].ttl--;
      if (room.effects[i].ttl <= 0) room.effects.splice(i, 1);
    }
    for (let i = room.footprints.length - 1; i >= 0; i--) {
      room.footprints[i].ttl--;
      if (room.footprints[i].ttl <= 0) room.footprints.splice(i, 1);
    }
  }

  // ==========================================================================
  // SERVER-AUTHORITATIVE ANTI-CHEAT PER-PLAYER SNAPSHOT
  // Masks secret roles, invisible swoopers, Polyjuice true identity & out-of-LOS!
  // ==========================================================================
  function snapshot(room, viewerId = null) {
    if (!room) return null;
    if (room.status === 'lobby') {
      return {
        code: room.code,
        edition: 'hogwarts',
        status: 'lobby',
        host: room.host,
        targetCount: room.targetCount || 8,
        fillBots: Boolean(room.fillBots),
        spectatorCount: (room.spectators || []).length,
        players: (room.players || []).map(p => ({
          id: p.id,
          name: p.name,
          isBot: Boolean(p.isBot),
          house: p.house || 0,
          robeColor: p.robeColor || ROBE_PALETTE[0].hex,
          connected: Boolean(p.connected)
        }))
      };
    }

    const viewer = viewerId ? room.players.find(p => p.id === viewerId) : null;
    const revealAll = room.status === 'ended_match' || !viewer || !viewer.alive || room.phase === 'meeting';
    const visionR = getVisionRadius(room, viewer);
    const isConfundus = room.phase === 'roam' && room.sabotage.active === 'confundus';

    // Anonymous room occupancy for Marauder's Map (only sent when viewing Marauder's Map or Ghosts/Spectators)
    let marauderCounts = null;
    if (!viewer || !viewer.alive || viewer.viewing === 'marauder') {
      marauderCounts = {};
      for (const rm of ROOMS) marauderCounts[rm.id] = 0;
      for (const p of room.players) {
        if (!p.alive || p.inFloo) continue;
        const rId = roomAt(p.x, p.y);
        if (rId in marauderCounts) marauderCounts[rId]++;
      }
    }

    // Hospital Vitals list (alive vs petrified without room coordinates)
    let vitalsList = null;
    if (!viewer || !viewer.alive || viewer.viewing === 'vitals') {
      vitalsList = room.players.map(p => ({
        id: p.id,
        name: p.name,
        house: p.house,
        robeColor: p.robeColor,
        alive: p.alive
      }));
    }

    const canSeeViaPortraits = (tx, ty) => {
      if (!viewer || viewer.viewing !== 'portraits') return false;
      return STATIONS.portraitCams.some(cam => dist(cam.x, cam.y, tx, ty) <= 250 && hasLineOfSight(room, cam.x, cam.y, tx, ty));
    };

    const playersOut = room.players.map(p => {
      const isSelf = viewer && p.id === viewer.id;
      const viewerIsDETeammate = viewer && viewer.faction === 'death_eater' && p.faction === 'death_eater';
      const showTrueRole = room.status === 'ended_match' || isSelf || viewerIsDETeammate || (viewer && !viewer.alive);

      // Visibility check during Roam
      let visible = true;
      if (room.phase === 'roam' && viewer && viewer.alive && !isSelf) {
        if (!p.alive) {
          visible = false; // Living players NEVER see Ghosts!
        } else if (p.inFloo) {
          visible = false; // Hidden inside fireplace!
        } else if (p.invisibleTimer > 0 && !viewerIsDETeammate) {
          visible = false; // Swooper Invisibility Cloak!
        } else {
          const inDirectSight = dist(viewer.x, viewer.y, p.x, p.y) <= visionR && hasLineOfSight(room, viewer.x, viewer.y, p.x, p.y);
          visible = inDirectSight || canSeeViaPortraits(p.x, p.y);
        }
      }

      // Appearance masking (Confundus Shadow Sabotage or Morphling Polyjuice Disguise!)
      let shownName = p.name;
      let shownColor = p.robeColor;
      let shownHouse = p.house;
      if (room.phase === 'roam' && p.alive) {
        if (isConfundus && !isSelf) {
          shownName = 'Bóng Áo Chùng (?)';
          shownColor = '#1e1b4b';
          shownHouse = 0;
        } else if (p.disguise && !isSelf && !viewerIsDETeammate && room.status !== 'ended_match') {
          shownName = p.disguise.name;
          shownColor = p.disguise.robeColor;
          shownHouse = p.disguise.house;
        }
      }

      const out = {
        id: p.id,
        // During Confundus/Morphling in Roam, don't leak real name/color of disguised strangers!
        name: room.phase === 'meeting' || room.status === 'ended_match' || isSelf ? p.name : shownName,
        robeColor: room.phase === 'meeting' || room.status === 'ended_match' || isSelf ? p.robeColor : shownColor,
        house: room.phase === 'meeting' || room.status === 'ended_match' || isSelf ? p.house : shownHouse,
        isBot: Boolean(p.isBot),
        alive: room.phase === 'meeting' || room.status === 'ended_match' || isSelf || !viewer || !viewer.alive ? p.alive : true,
        visible
      };

      if (visible || revealAll || isSelf) {
        out.x = Math.round(p.x);
        out.y = Math.round(p.y);
        out.facing = Number((p.facing || 0).toFixed(2));
        out.carrying = p.carrying;
        out.stunned = p.stunTimer > 0;
        out.emote = p.emote;
        out.inFloo = isSelf || !viewer || !viewer.alive ? p.inFloo : null;
        out.invisible = p.invisibleTimer > 0;
        out.disguised = Boolean(p.disguise);
      }

      if (showTrueRole) {
        out.roleId = p.roleId;
        out.faction = p.faction;
      }

      if (isSelf) {
        out.depulsoCd = Math.ceil(p.depulsoCd / TICK_HZ);
        out.killCd = Math.ceil(p.killCd / TICK_HZ);
        out.roleCd = Math.ceil(p.roleCd / TICK_HZ);
        out.ghostCd = Math.ceil(p.ghostCd / TICK_HZ);
        out.emergenciesLeft = p.emergenciesLeft;
        out.sampledTargetId = p.sampledTargetId;
        out.soulsCollected = p.soulsCollected;
        out.viewing = p.viewing;
        out.seerPulse = p.seerPulseTimer > 0;
        out.protego = p.protegoTimer > 0;
        out.currentRoom = roomAt(p.x, p.y);
      }

      return out;
    });

    // Filter Petrified Statues on floor by Line-of-Sight (except Soul Thief gets spectral compass!)
    const visibleBodies = room.bodies
      .filter(b => {
        if (!viewer || !viewer.alive || room.status === 'ended_match') return true;
        const inSight = dist(viewer.x, viewer.y, b.x, b.y) <= visionR && hasLineOfSight(room, viewer.x, viewer.y, b.x, b.y);
        return inSight || canSeeViaPortraits(b.x, b.y);
      })
      .map(b => {
        const item = {
          id: b.id,
          victimId: b.victimId,
          victimName: b.victimName,
          robeColor: b.robeColor,
          x: b.x,
          y: b.y,
          room: b.room
        };
        if (viewer && (viewer.roleId === 'seer' || !viewer.alive)) {
          item.ageSec = Math.max(1, Math.round((room.ticks - b.createdTick) / TICK_HZ));
          item.escapeCompass = b.escapeCompass;
        }
        return item;
      });

    // Soul Thief compass hint (direction only, not exact cheat reveal unless in sight)
    let soulCompass = null;
    if (viewer && viewer.alive && viewer.roleId === 'soul_thief' && room.bodies.length > 0) {
      const nb = room.bodies[0];
      soulCompass = {
        angle: Number(Math.atan2(nb.y - viewer.y, nb.x - viewer.x).toFixed(2)),
        compass: compassDir(nb.x - viewer.x, nb.y - viewer.y)
      };
    }

    // Meeting payload (hide private Seer forensic note unless viewer is Seer or Dead)
    let meetingOut = null;
    if (room.meeting) {
      const votedIds = Object.keys(room.meeting.votes);
      meetingOut = {
        callerId: room.meeting.callerId,
        callerName: room.meeting.callerName,
        type: room.meeting.type,
        victimName: room.meeting.victimName,
        bodyRoomName: room.meeting.bodyRoomName,
        phase: room.meeting.phase,
        secondsLeft: Math.max(0, Math.ceil(room.meeting.timer / TICK_HZ)),
        votedIds,
        // Reveal individual vote targets only during 'tally' phase!
        votes: room.meeting.phase === 'tally' ? room.meeting.votes : null,
        myVote: viewer ? room.meeting.votes[viewer.id] || null : null,
        forensicHint: viewer && (viewer.roleId === 'seer' || !viewer.alive) ? room.meeting.forensicHint : null,
        resultText: room.meeting.resultText,
        ejectedId: room.meeting.ejectedId,
        ejectedRoleName: room.meeting.ejectedRoleName
      };
    }

    return {
      code: room.code,
      edition: 'hogwarts',
      status: room.status,
      phase: room.phase,
      host: room.host,
      ticks: room.ticks,
      roundNumber: room.roundNumber,
      spectatorCount: (room.spectators || []).length,
      taskProgress: room.taskProgress,
      targetSouls: room.targetSouls,
      visionRadius: visionR,
      portraitsActive: room.portraitsActive,
      cauldron: {
        count: room.cauldron.ingredients.length,
        unstable: room.cauldron.poisonedTimer > 0 && room.cauldron.poisonedTimer < 95, // Subtle dark bubble 1.5s before blast!
        explodeFlash: room.cauldron.explodeFlash
      },
      bridge: {
        extended: room.bridge.extended
      },
      mandrake: {
        charge: Math.round(room.mandrake.charge),
        shriekFlash: room.mandrake.shriekFlash
      },
      sabotage: {
        active: room.sabotage.active,
        secondsLeft: Math.ceil(room.sabotage.timer / TICK_HZ),
        cooldownSec: Math.ceil(room.sabotage.cooldown / TICK_HZ),
        sealAHolders: room.sabotage.sealAHolders,
        sealBHolders: room.sabotage.sealBHolders
      },
      closedDoors: Object.fromEntries(
        Object.entries(room.closedDoors).map(([k, v]) => [k, Math.ceil(v / TICK_HZ)])
      ),
      players: playersOut,
      bodies: visibleBodies,
      bolts: room.bolts.map(b => ({ x: Math.round(b.x), y: Math.round(b.y), color: b.color })),
      effects: room.effects.filter(ef => {
        if (!viewer || !viewer.alive) return true;
        if (ef.type === 'cauldron_boom' || ef.type === 'ritual_cleared' || ef.type === 'lumos_restore') return true;
        return dist(viewer.x, viewer.y, ef.x, ef.y) <= visionR + 80 && hasLineOfSight(room, viewer.x, viewer.y, ef.x, ef.y);
      }),
      footprints: viewer && (viewer.seerPulseTimer > 0 || !viewer.alive) ? room.footprints : [],
      marauderCounts,
      vitalsList,
      soulCompass,
      meeting: meetingOut,
      chatLog: room.chatLog.slice(-30),
      ghostChatLog: !viewer || !viewer.alive ? room.ghostChatLog.slice(-25) : [],
      winner: room.winner,
      winReason: room.winReason,
      winnerIds: room.winnerIds
    };
  }

  return {
    WORLD_W,
    WORLD_H,
    TICK_HZ,
    PLAYER_R,
    HOUSES,
    ROBE_PALETTE,
    ROLES,
    ROOMS,
    WALLS,
    DOORS,
    FLOO_NETWORK,
    STATIONS,
    levels: [{ id: 0, name: 'Lâu Đài Hogwarts — 7 Khu Vòng Tròn' }],
    roomAt,
    roomName,
    hasLineOfSight,
    buildRoleDeck,
    init,
    tick,
    performAction,
    snapshot
  };
});
