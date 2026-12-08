// HOGWARTS BOOM ONLINE — Deterministic 777-Stage Adventure Generator & BFS Solvability Verifier (Shared ESM)
import { GRID_W, GRID_H, TILE, BOSS_BY_ID } from './catalog.mjs';
import { MAPS } from './maps.mjs';
import {
  ADVENTURE_TOTAL_STAGES,
  MILESTONE_BOSS_STAGES,
  MONSTER_CATALOG,
  OBJECTIVE_CATALOG,
  MUTATOR_CATALOG,
  getActForStage
} from './adventure-data.mjs';

const BOSS_CYCLE = Object.freeze(['basilisk', 'dementor', 'horntail', 'voldemort']);
const EXPEDITION_W = 23;
const EXPEDITION_H = 17;

const DIRS_4 = Object.freeze([
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
]);

function makeStageRng(stageNum) {
  let s = (((stageNum * 2654435761) ^ 0x9e3779b9) >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clampStage(stageNum) {
  const n = Math.trunc(Number(stageNum) || 1);
  return n < 1 ? 1 : n > ADVENTURE_TOTAL_STAGES ? ADVENTURE_TOTAL_STAGES : n;
}

function isBlockingForReachability(t) {
  return t === TILE.SOLID || t === TILE.SUDDEN || t === TILE.MAGIC_WALL || t === TILE.BUMPER;
}

function isSpecialMechanicTile(t) {
  return (
    t === TILE.FLOO_A ||
    t === TILE.FLOO_B ||
    t === TILE.CONV_R ||
    t === TILE.CONV_L ||
    t === TILE.CONV_U ||
    t === TILE.CONV_D
  );
}

function isWalkableFloor(t) {
  return (
    t === TILE.EMPTY ||
    t === TILE.BUSH ||
    t === TILE.ICE_FLOOR ||
    t === TILE.CONV_R ||
    t === TILE.CONV_L ||
    t === TILE.CONV_U ||
    t === TILE.CONV_D ||
    t === TILE.FLOO_A ||
    t === TILE.FLOO_B
  );
}

// Hand-tuned onboarding curve for Stages 1..14 (first 2 Boss Cycles!)
const ONBOARDING_SPECS = Object.freeze({
  1: {
    title: 'Cổng Làng Xanh Quidditch',
    subtitle: 'Đặt Bóng Nước hạ 3 Yêu Tinh Pixie để mở Cổng Khóa Cảng!',
    mapIndex: 0,
    objectiveType: 'clear',
    mutator: 'none',
    arch: 'classic',
    roster: ['pixie', 'pixie', 'pixie'],
    softDensity: 0.42
  },
  2: {
    title: 'Vườn Bụi Rậm Truy Đuổi',
    subtitle: 'Coi chừng Nhện Acromantula — chúng sẽ đuổi theo khi thấy bạn!',
    mapIndex: 0,
    objectiveType: 'clear',
    mutator: 'none',
    arch: 'courtyard',
    roster: ['pixie', 'pixie', 'spider', 'spider'],
    softDensity: 0.44
  },
  3: {
    title: 'Hẻm Xéo Pháo Weasley',
    subtitle: 'Kích nổ Thùng Pháo Weasley chữ thập & tận dụng băng chuyền!',
    mapIndex: 1,
    objectiveType: 'clear',
    mutator: 'chain_blast',
    arch: 'conveyor',
    roster: ['pixie', 'spider', 'spider', 'pixie'],
    softDensity: 0.42
  },
  4: {
    title: 'Hầm Độc Dược Bóng Ma',
    subtitle: 'Bóng Ma bay xuyên thùng gỗ! Dùng Mạng Floo dịch chuyển phản công!',
    mapIndex: 2,
    objectiveType: 'clear',
    mutator: 'none',
    arch: 'floo',
    roster: ['ghost', 'ghost', 'pixie', 'spider'],
    softDensity: 0.45
  },
  5: {
    title: 'Kho Báu Tuyết Hogsmeade',
    subtitle: 'Phá rương phát sáng & trượt sàn băng thu thập 3 Cổ Vật Hoàng Kim!',
    mapIndex: 4,
    objectiveType: 'relics',
    mutator: 'frozen_floor',
    arch: 'classic',
    roster: ['pixie', 'spider', 'ghost', 'pixie'],
    relicCount: 3,
    softDensity: 0.48
  },
  6: {
    title: 'Rừng Cấm Thực Tử Đột Kích',
    subtitle: 'Tử Thần Thực Tử biết đặt bom phép! Bắn tia xuyên Rào Pha Lê!',
    mapIndex: 5,
    objectiveType: 'clear',
    mutator: 'crystal_maze',
    arch: 'crystal',
    roster: ['deatheater', 'spider', 'ghost', 'pixie'],
    softDensity: 0.44
  },
  7: {
    title: 'ĐẠI TRÙM #1 · TỬ XÀ BASILISK',
    subtitle: 'Đánh bại Tử Xà Basilisk trong Đại Sảnh để hoàn tất Chu Kỳ 1!',
    mapIndex: 3,
    objectiveType: 'boss',
    mutator: 'none',
    arch: 'boss_sanctum',
    bossId: 'basilisk',
    bossHp: 14,
    roster: ['pixie'],
    softDensity: 0.30
  },
  8: {
    title: 'Sân Quidditch Pinball Bludger',
    subtitle: 'Đá bom đập Trụ Đệm bật ngược 180° hạ Bóng Quỷ Bludger!',
    mapIndex: 6,
    objectiveType: 'clear',
    mutator: 'bludger_pinball',
    arch: 'courtyard',
    roster: ['bludger', 'bludger', 'pixie', 'spider'],
    softDensity: 0.40
  },
  9: {
    title: 'Trụ Triệu Hồi Hầm Ngầm',
    subtitle: 'Phá sạch 2 Trụ Hắc Ám trước khi chúng gọi thêm bầy quái!',
    mapIndex: 2,
    objectiveType: 'totems',
    mutator: 'none',
    arch: 'floo',
    roster: ['pixie', 'spider', 'ghost'],
    totemCount: 2,
    softDensity: 0.44
  },
  10: {
    title: 'Cố Thủ Hẻm Xéo Ban Đêm',
    subtitle: 'Sống sót và dọn sạch 2 đợt tấn công liên tiếp trên băng chuyền!',
    mapIndex: 1,
    objectiveType: 'survive',
    mutator: 'chain_blast',
    arch: 'conveyor',
    roster: ['pixie', 'spider', 'bludger'],
    waveCount: 2,
    softDensity: 0.38
  },
  11: {
    title: 'Thám Hiểm Mê Cung Cổ Đại (23×17)',
    subtitle: 'Bản đồ Thám Hiểm rộng lớn với Minimap — truy tìm 4 Cổ Vật!',
    mapIndex: 7,
    objectiveType: 'relics',
    mutator: 'treasure_rush',
    arch: 'crystal',
    expedition: true,
    roster: ['spider', 'ghost', 'bludger', 'deatheater', 'pixie'],
    relicCount: 4,
    softDensity: 0.46
  },
  12: {
    title: 'Tuyết Phủ Trụ Đệm Băng',
    subtitle: 'Phá 2 Trụ Hắc Ám trên mặt băng siêu tốc Hogsmeade!',
    mapIndex: 4,
    objectiveType: 'totems',
    mutator: 'frozen_floor',
    arch: 'courtyard',
    roster: ['ghost', 'bludger', 'spider', 'pixie'],
    totemCount: 2,
    softDensity: 0.45
  },
  13: {
    title: 'Ông Kẹ Boggart Canh Cổng',
    subtitle: 'Đối mặt Ông Kẹ Boggart giáp dày cùng Tử Thần Thực Tử!',
    mapIndex: 5,
    objectiveType: 'clear',
    mutator: 'crystal_maze',
    arch: 'classic',
    roster: ['boggart', 'deatheater', 'ghost', 'spider'],
    softDensity: 0.44
  },
  14: {
    title: 'ĐẠI TRÙM #2 · GIÁM NGỤC DEMENTOR',
    subtitle: 'Cẩn thận sương băng làm chậm — hạ Giám Ngục Dementor tại Hogsmeade!',
    mapIndex: 4,
    objectiveType: 'boss',
    mutator: 'frozen_floor',
    arch: 'boss_sanctum',
    bossId: 'dementor',
    bossHp: 17,
    roster: ['ghost'],
    softDensity: 0.30
  }
});

const STAGE_TITLES_BY_THEME = Object.freeze({
  village: ['Làng Xanh', 'Sân Cỏ Quidditch', 'Đồi Lều Đỏ', 'Vườn Bí Ngô'],
  diagon: ['Hẻm Xéo', 'Phố Đũa Phép', 'Tiệm Pháo Weasley', 'Ngã Tư Gringotts'],
  dungeon: ['Hầm Độc Dược', 'Hành Lang Xà Vương', 'Lò Sưởi Mạng Floo', 'Mật Thất Đá Ngọc'],
  greathall: ['Đại Sảnh Đường', 'Khán Đài Bốn Nhà', 'Điện Cẩm Thạch', 'Bàn Tiệc Phép Thuật'],
  hogsmeade: ['Làng Tuyết Hogsmeade', 'Quán Ba Cây Chổi', 'Hồ Băng Glacius', 'Tiệm Kẹo Công Tước'],
  forest: ['Rừng Cấm Cổ Thụ', 'Thung Lũng Nhện', 'Trảng Nấm Ánh Trăng', 'Đầm Lầy Sương Mù'],
  stadium: ['Sân Vận Động Quidditch', 'Khán Đài Vòng Vàng', 'Đường Bay Truy Thủ', 'Đấu Trường Bludger'],
  maze: ['Mê Cung Tam Pháp', 'Hành Lang Pha Lê', 'Điện Cúp Huyền Thoại', 'Thánh Địa Tối Thượng']
});

/**
 * Ultra-fast metadata summary for any stage 1..777 (no grid allocation — ideal for 777-Stage UI Map!).
 */
export function getAdventureStageSummary(stageNum) {
  const stage = clampStage(stageNum);
  const act = getActForStage(stage);
  const isBossStage = stage % 7 === 0;
  const bossCycleIndex = Math.floor((stage - 1) / 7); // 0..110
  const isMilestoneBoss = MILESTONE_BOSS_STAGES.has(stage);
  const isExpedition = !isBossStage && (stage % 21 === 11);

  if (Object.hasOwn(ONBOARDING_SPECS, stage)) {
    const ob = ONBOARDING_SPECS[stage];
    const map = MAPS[ob.mapIndex] || MAPS[0];
    return {
      stage,
      actId: act.id,
      actName: act.name,
      actShort: act.shortName,
      isBossStage,
      isMilestoneBoss,
      isExpedition: Boolean(ob.expedition),
      mapIndex: ob.mapIndex,
      theme: map.theme,
      mapName: map.name,
      width: ob.expedition ? EXPEDITION_W : GRID_W,
      height: ob.expedition ? EXPEDITION_H : GRID_H,
      objectiveType: ob.objectiveType,
      mutator: ob.mutator,
      bossId: ob.bossId || null,
      bossName: ob.bossId ? BOSS_BY_ID[ob.bossId].name : null,
      bossEmoji: ob.bossId ? BOSS_BY_ID[ob.bossId].emoji : null,
      title: ob.title,
      subtitle: ob.subtitle
    };
  }

  const rng = makeStageRng(stage);
  const r0 = rng();
  const r1 = rng();
  const r2 = rng();

  let bossId = null;
  let mapIndex;
  let objectiveType;
  let mutator = 'none';

  if (isBossStage) {
    objectiveType = 'boss';
    if (stage === ADVENTURE_TOTAL_STAGES) {
      bossId = 'voldemort';
      mapIndex = 7; // Triwizard Maze Grand Finale!
    } else {
      bossId = BOSS_CYCLE[bossCycleIndex % BOSS_CYCLE.length];
      mapIndex = BOSS_BY_ID[bossId].defaultMapIndex;
      // Vary boss arena slightly in higher Acts while keeping iconic match on milestones
      if (!isMilestoneBoss && stage > 28 && r0 < 0.35) {
        mapIndex = act.biomes[Math.floor(r1 * act.biomes.length)];
      }
    }
  } else {
    mapIndex = act.biomes[(stage + Math.floor(r0 * 3)) % act.biomes.length];
    const objRoll = (stage + Math.floor(r1 * 4)) % 10;
    if (isExpedition) {
      objectiveType = r1 < 0.65 ? 'relics' : 'totems';
    } else if (objRoll <= 3) {
      objectiveType = 'clear';
    } else if (objRoll <= 5) {
      objectiveType = 'relics';
    } else if (objRoll <= 7) {
      objectiveType = 'totems';
    } else {
      objectiveType = 'survive';
    }
  }

  // Mutators ramp up naturally from Act 2 onward (and on themed maps!)
  const mutatorChance = Math.min(0.75, 0.12 + (act.id - 1) * 0.11);
  if (r2 < mutatorChance || isMilestoneBoss) {
    const mapTheme = (MAPS[mapIndex] || MAPS[0]).theme;
    const pool = ['chain_blast', 'frozen_floor', 'crystal_maze', 'bludger_pinball', 'treasure_rush'];
    if (mapTheme === 'hogsmeade') mutator = 'frozen_floor';
    else if (mapTheme === 'stadium') mutator = 'bludger_pinball';
    else if (mapTheme === 'diagon') mutator = 'chain_blast';
    else if (mapTheme === 'maze' || mapTheme === 'forest') mutator = 'crystal_maze';
    else mutator = pool[(stage + act.id) % pool.length];
  }

  const map = MAPS[mapIndex] || MAPS[0];
  const titles = STAGE_TITLES_BY_THEME[map.theme] || STAGE_TITLES_BY_THEME.village;
  const baseTitle = titles[(stage + bossCycleIndex) % titles.length];
  const objDef = OBJECTIVE_CATALOG[objectiveType];
  const mutDef = MUTATOR_CATALOG[mutator];

  let title;
  let subtitle;
  if (stage === ADVENTURE_TOTAL_STAGES) {
    title = 'ĐẠI KẾT CỤC 777 · CHÚA TỂ VOLDEMORT TỐI THƯỢNG';
    subtitle = 'Trận chiến cuối cùng định đoạt vận mệnh Hogwarts — hạ gục Chúa Tể Hắc Ám!';
  } else if (isBossStage) {
    const bDef = BOSS_BY_ID[bossId];
    const rankTag = isMilestoneBoss ? 'ĐẠI TRÙM MỐC' : `TRÙM TẦNG ${stage}`;
    title = `${rankTag} · ${bDef.name.toUpperCase()}`;
    subtitle = `${bDef.desc}${mutator !== 'none' ? ` · ${mutDef.name}` : ''}`;
  } else {
    title = `${baseTitle} · ${objDef.short}${isExpedition ? ' (Thám Hiểm)' : ''}`;
    subtitle = `${objDef.desc}${mutator !== 'none' ? ` · Biến thể: ${mutDef.name}` : ''}`;
  }

  return {
    stage,
    actId: act.id,
    actName: act.name,
    actShort: act.shortName,
    isBossStage,
    isMilestoneBoss,
    isExpedition,
    mapIndex,
    theme: map.theme,
    mapName: map.name,
    width: isExpedition ? EXPEDITION_W : GRID_W,
    height: isExpedition ? EXPEDITION_H : GRID_H,
    objectiveType,
    mutator,
    bossId,
    bossName: bossId ? BOSS_BY_ID[bossId].name : null,
    bossEmoji: bossId ? BOSS_BY_ID[bossId].emoji : null,
    title,
    subtitle
  };
}

function buildProceduralMonsterRoster(stage, actId, objectiveType, isExpedition, isBossStage, rng) {
  const progress = (stage - 1) / (ADVENTURE_TOTAL_STAGES - 1); // 0..1

  // Unlock pool gradually across stages
  const pool = ['pixie', 'spider'];
  if (stage >= 4) pool.push('ghost');
  if (stage >= 8) pool.push('bludger');
  if (stage >= 6) pool.push('deatheater');
  if (stage >= 13) pool.push('boggart');

  if (isBossStage) {
    // Boss stages have light thematic minion escort scaling gently in higher Acts (1..3 max!)
    const escortCount = stage === ADVENTURE_TOTAL_STAGES ? 3 : Math.min(3, Math.floor(actId / 2));
    const list = [];
    for (let i = 0; i < escortCount; i++) {
      list.push(pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]);
    }
    return list;
  }

  const baseCount = objectiveType === 'survive'
    ? 3 + Math.min(3, Math.floor(actId / 2))
    : objectiveType === 'totems'
      ? 3 + Math.min(3, Math.floor(actId / 2))
      : 4 + Math.min(6, Math.floor(progress * 6.5) + (isExpedition ? 2 : 0));

  const count = Math.min(11, Math.max(3, baseCount));
  const roster = [];
  for (let i = 0; i < count; i++) {
    // Weight higher-tier monsters slightly more in later Acts
    const bias = Math.pow(rng(), Math.max(0.55, 1.15 - progress * 0.55));
    const idx = Math.min(pool.length - 1, Math.floor(bias * pool.length));
    roster.push(pool[idx]);
  }
  return roster;
}

function paintArchitecture(grid, W, H, arch, theme, mutator, isBossStage, rng, softDensityOverride = null) {
  const set = (x, y, t) => {
    if (x >= 0 && x < W && y >= 0 && y < H) grid[y * W + x] = t;
  };
  const get = (x, y) => (x >= 0 && x < W && y >= 0 && y < H ? grid[y * W + x] : TILE.SOLID);

  const midX = Math.floor(W / 2);
  const midY = Math.floor(H / 2);

  if (arch === 'boss_sanctum' || isBossStage) {
    // Outer symmetric cover pillars with generous central 5x5 boss arena!
    for (let y = 1; y < H - 1; y += 2) {
      for (let x = 1; x < W - 1; x += 2) {
        if (Math.abs(x - midX) <= 3 && Math.abs(y - midY) <= 2) continue;
        if ((x === 1 || x === W - 2) && (y === 1 || y === H - 2)) continue;
        set(x, y, TILE.SOLID);
      }
    }
  } else if (arch === 'conveyor') {
    // Classic checkerboard outer pillars + inner conveyor loop!
    const x1 = 3, x2 = W - 4, y1 = 2, y2 = H - 3;
    for (let x = x1; x < x2; x++) set(x, y1, TILE.CONV_R);
    for (let y = y1; y < y2; y++) set(x2, y, TILE.CONV_D);
    for (let x = x2; x > x1; x--) set(x, y2, TILE.CONV_L);
    for (let y = y2; y > y1; y--) set(x1, y, TILE.CONV_U);

    for (let y = 1; y < H - 1; y += 2) {
      for (let x = 1; x < W - 1; x += 2) {
        if (get(x, y) !== TILE.EMPTY) continue;
        if (x === 1 && y === 1) continue;
        set(x, y, TILE.SOLID);
      }
    }
  } else if (arch === 'floo') {
    // Classic dungeon pillars + 2 pairs of Floo teleport fireplaces!
    for (let y = 1; y < H - 1; y += 2) {
      for (let x = 1; x < W - 1; x += 2) {
        if (x === 1 && y === 1) continue;
        set(x, y, TILE.SOLID);
      }
    }
    set(midX, 1, TILE.FLOO_A);
    set(midX, H - 2, TILE.FLOO_A);
    set(1, midY, TILE.FLOO_B);
    set(W - 2, midY, TILE.FLOO_B);
  } else if (arch === 'courtyard') {
    // Open central tactical courtyard framed by pillars & stealth bushes
    for (let y = 1; y < H - 1; y += 2) {
      for (let x = 1; x < W - 1; x += 2) {
        if (Math.abs(x - midX) <= 2 && Math.abs(y - midY) <= 1) continue;
        if (x === 1 && y === 1) continue;
        set(x, y, TILE.SOLID);
      }
    }
    for (let x = midX - 2; x <= midX + 2; x += 2) {
      set(x, midY - 2, TILE.BUSH);
      set(x, midY + 2, TILE.BUSH);
    }
  } else if (arch === 'crystal') {
    // Alternating SOLID pillars and MAGIC_WALL crystal partitions (water splashes pierce!)
    for (let y = 1; y < H - 1; y += 2) {
      for (let x = 1; x < W - 1; x += 2) {
        if (x === 1 && y === 1) continue;
        const isMagic = ((x + y) / 2) % 2 === 1;
        set(x, y, isMagic ? TILE.MAGIC_WALL : TILE.SOLID);
      }
    }
  } else {
    // Classic Bomberman/Boom Online alternating pillar grid
    for (let y = 1; y < H - 1; y += 2) {
      for (let x = 1; x < W - 1; x += 2) {
        if (x === 1 && y === 1) continue;
        set(x, y, TILE.SOLID);
      }
    }
  }

  // Biome & Mutator floor accents before soft blocks
  if (theme === 'hogsmeade' || mutator === 'frozen_floor') {
    for (let x = 2; x < W - 2; x++) {
      if (get(x, midY) === TILE.EMPTY) set(x, midY, TILE.ICE_FLOOR);
    }
    for (let y = 2; y < H - 2; y++) {
      if (get(midX, y) === TILE.EMPTY) set(midX, y, TILE.ICE_FLOOR);
    }
  }

  if (theme === 'stadium' || mutator === 'bludger_pinball') {
    // Place Bludger Bumper pillars at symmetric mid-ring positions (never blocking edge lanes!)
    const spots = [
      [3, 3], [W - 4, 3], [3, H - 4], [W - 4, H - 4],
      [midX, 3], [midX, H - 4]
    ];
    for (const [bx, by] of spots) {
      if (bx > 1 && bx < W - 2 && by > 1 && by < H - 2) {
        if (isBossStage && Math.abs(bx - midX) <= 2 && Math.abs(by - midY) <= 2) continue;
        if (isSpecialMechanicTile(get(bx, by))) continue;
        set(bx, by, TILE.BUMPER);
      }
    }
  }

  if (theme === 'village' || theme === 'forest') {
    // Scenic stealth bushes along flank avenues
    const bushSpots = [[2, midY], [W - 3, midY], [midX, 2], [midX, H - 3]];
    for (const [gx, gy] of bushSpots) {
      if (get(gx, gy) === TILE.EMPTY && (!isBossStage || Math.abs(gx - midX) > 2 || Math.abs(gy - midY) > 2)) {
        set(gx, gy, TILE.BUSH);
      }
    }
  }

  // Scatter soft destructible crates + tactical walls based on biome & mutator (honoring onboarding softDensity!)
  const softDensity = Number.isFinite(softDensityOverride)
    ? softDensityOverride
    : (isBossStage ? 0.28 : (0.40 + rng() * 0.14));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (get(x, y) !== TILE.EMPTY) continue;
      if (isBossStage && Math.abs(x - midX) <= 2 && Math.abs(y - midY) <= 2) continue;
      // Keep Floo adjacent tiles accessible
      if (arch === 'floo' && (
        (Math.abs(x - midX) + Math.abs(y - 1) <= 1) ||
        (Math.abs(x - midX) + Math.abs(y - (H - 2)) <= 1) ||
        (Math.abs(x - 1) + Math.abs(y - midY) <= 1) ||
        (Math.abs(x - (W - 2)) + Math.abs(y - midY) <= 1)
      )) continue;

      if (rng() > softDensity) continue;

      const roll = rng();
      if ((mutator === 'chain_blast' || theme === 'diagon') && roll < 0.17) {
        set(x, y, TILE.EXPLOSIVE);
      } else if ((mutator === 'frozen_floor' || theme === 'hogsmeade') && roll < 0.28) {
        set(x, y, TILE.ICE_WALL);
      } else if ((mutator === 'treasure_rush' || theme === 'dungeon') && roll < 0.22) {
        set(x, y, TILE.REINFORCED);
      } else if ((mutator === 'crystal_maze' || theme === 'maze') && roll < 0.09) {
        set(x, y, TILE.MAGIC_WALL);
      } else if (roll < 0.08) {
        set(x, y, TILE.EXPLOSIVE);
      } else if (roll < 0.16) {
        set(x, y, TILE.REINFORCED);
      } else {
        set(x, y, roll < 0.56 ? TILE.SOFT : TILE.SOFT_ALT);
      }
    }
  }
}

/**
 * Guarantee 100% reachability from playerSpawn to every target tile (via walkable + destructible tiles).
 * If any target is sealed behind SOLID/MAGIC_WALL/BUMPER barriers, carve a soft-crate corridor cleanly!
 */
function ensureReachability(grid, W, H, start, targets) {
  const computeVisited = () => {
    const visited = new Uint8Array(W * H);
    const qx = new Int16Array(W * H);
    const qy = new Int16Array(W * H);
    let head = 0, tail = 0;
    qx[tail] = start.x;
    qy[tail] = start.y;
    tail++;
    visited[start.y * W + start.x] = 1;
    while (head < tail) {
      const cx = qx[head];
      const cy = qy[head];
      head++;
      for (let i = 0; i < 4; i++) {
        const nx = cx + DIRS_4[i][0];
        const ny = cy + DIRS_4[i][1];
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        const idx = ny * W + nx;
        if (visited[idx]) continue;
        if (isBlockingForReachability(grid[idx])) continue;
        visited[idx] = 1;
        qx[tail] = nx;
        qy[tail] = ny;
        tail++;
      }
    }
    return visited;
  };

  let visited = computeVisited();
  for (const tgt of targets) {
    if (!tgt) continue;
    const tIdx = tgt.y * W + tgt.x;
    if (visited[tIdx]) continue;

    // Carve an L-shaped Manhattan breach from target toward start replacing blocking walls with EMPTY
    let cx = tgt.x;
    let cy = tgt.y;
    while (cx !== start.x || cy !== start.y) {
      if (isBlockingForReachability(grid[cy * W + cx])) {
        grid[cy * W + cx] = TILE.EMPTY;
      }
      if (visited[cy * W + cx]) break;
      if (cx !== start.x) cx += cx < start.x ? 1 : -1;
      else if (cy !== start.y) cy += cy < start.y ? 1 : -1;
    }
    visited = computeVisited();
  }

  // Eliminate ANY sealed non-blocking pockets (e.g., 1x1 crystal_maze cells enclosed by MAGIC_WALL/SOLID)
  // so Apparate [R] or Survival wave spawns can NEVER get caged!
  for (let pass = 0; pass < 4; pass++) {
    let breached = false;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        if (visited[idx] || isBlockingForReachability(grid[idx])) continue;
        // Prefer breaking an adjacent MAGIC_WALL that borders a visited cell, else carve toward start
        let opened = false;
        for (let i = 0; i < 4; i++) {
          const mx = x + DIRS_4[i][0];
          const my = y + DIRS_4[i][1];
          if (mx < 0 || mx >= W || my < 0 || my >= H) continue;
          const mIdx = my * W + mx;
          if (grid[mIdx] === TILE.MAGIC_WALL) {
            grid[mIdx] = TILE.EMPTY;
            opened = true;
            breached = true;
            break;
          }
        }
        if (!opened) {
          let cx = x;
          let cy = y;
          while (cx !== start.x || cy !== start.y) {
            const cIdx = cy * W + cx;
            if (visited[cIdx]) break;
            if (isBlockingForReachability(grid[cIdx])) {
              grid[cIdx] = TILE.EMPTY;
              breached = true;
              break;
            }
            if (cx !== start.x) cx += cx < start.x ? 1 : -1;
            else if (cy !== start.y) cy += cy < start.y ? 1 : -1;
          }
        }
      }
    }
    if (!breached) break;
    visited = computeVisited();
  }
}

/**
 * Generate the complete, deterministic, 100%-solvable Stage Definition for any stage 1..777!
 */
export function getAdventureStage(stageNum) {
  const summary = getAdventureStageSummary(stageNum);
  const { stage, actId, isBossStage, isMilestoneBoss, isExpedition, mapIndex, theme, width: W, height: H, objectiveType, mutator, bossId } = summary;
  const rng = makeStageRng(stage * 31 + 17);
  const ob = Object.hasOwn(ONBOARDING_SPECS, stage) ? ONBOARDING_SPECS[stage] : null;

  const archPool = ['classic', 'courtyard', 'conveyor', 'floo', 'crystal'];
  let arch = ob ? ob.arch : (isBossStage ? 'boss_sanctum' : archPool[(stage + actId) % archPool.length]);
  if (!ob && !isBossStage) {
    if (theme === 'diagon') arch = 'conveyor';
    else if (theme === 'dungeon') arch = 'floo';
    else if (theme === 'maze') arch = 'crystal';
  }

  const grid = new Uint8Array(W * H);
  paintArchitecture(grid, W, H, arch, theme, mutator, isBossStage, rng, ob?.softDensity ?? null);

  const set = (x, y, t) => {
    if (x >= 0 && x < W && y >= 0 && y < H) grid[y * W + x] = t;
  };
  const get = (x, y) => (x >= 0 && x < W && y >= 0 && y < H ? grid[y * W + x] : TILE.SOLID);

  // Guaranteed safe Player Spawn at top-left (0, 0) with L-pocket of >= 5 open walkable tiles!
  const playerSpawn = { x: 0, y: 0 };
  const safePocket = [
    [0, 0], [1, 0], [2, 0],
    [0, 1], [0, 2], [1, 1]
  ];
  for (const [sx, sy] of safePocket) set(sx, sy, TILE.EMPTY);

  const midX = Math.floor(W / 2);
  const midY = Math.floor(H / 2);
  const bossSpawn = { x: midX, y: midY };

  // Keep central 5x5 open on Boss stages!
  if (isBossStage) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        set(midX + dx, midY + dy, TILE.EMPTY);
      }
    }
  }

  // Place Portkey Exit Portal in the far opposite quadrant (never blocked by permanent walls!)
  const portalPos = isBossStage
    ? { x: midX, y: midY }
    : { x: W - 1, y: H - 1 };
  set(portalPos.x, portalPos.y, TILE.EMPTY);
  set(portalPos.x - 1, portalPos.y, TILE.EMPTY);
  set(portalPos.x, portalPos.y - 1, TILE.EMPTY);

  // Helper to collect candidate tiles far enough from playerSpawn (Manhattan >= minDist)
  const usedCoords = new Set([`${playerSpawn.x},${playerSpawn.y}`, `${portalPos.x},${portalPos.y}`]);
  const pickSpot = (minDist, preferSoft = false, avoidBossCenter = isBossStage) => {
    const candidates = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const key = `${x},${y}`;
        if (usedCoords.has(key)) continue;
        const dist = Math.abs(x - playerSpawn.x) + Math.abs(y - playerSpawn.y);
        if (dist < minDist) continue;
        if (avoidBossCenter && Math.abs(x - midX) <= 2 && Math.abs(y - midY) <= 2) continue;
        const t = get(x, y);
        // Never overwrite Floo fireplace pairs or Conveyor belt loops when placing relics/totems/monsters!
        if (isSpecialMechanicTile(t)) continue;
        if (preferSoft) {
          if (t === TILE.SOFT || t === TILE.SOFT_ALT || t === TILE.EMPTY) {
            candidates.push({ x, y, priority: (t === TILE.SOFT || t === TILE.SOFT_ALT) ? 0 : 1 });
          }
        } else if (!isBlockingForReachability(t)) {
          candidates.push({ x, y, priority: isWalkableFloor(t) ? 0 : 1 });
        }
      }
    }
    if (!candidates.length) return { x: W - 2, y: H - 2 };
    // Sort lightly by priority, pick deterministically with RNG
    candidates.sort((a, b) => a.priority - b.priority);
    const sliceLen = Math.max(1, Math.min(candidates.length, Math.ceil(candidates.length * 0.6)));
    const picked = candidates[Math.floor(rng() * sliceLen)];
    usedCoords.add(`${picked.x},${picked.y}`);
    return { x: picked.x, y: picked.y };
  };

  const reachTargets = [portalPos];

  // Build Relics (for 'relics' objective)
  const relics = [];
  if (objectiveType === 'relics') {
    const relicCount = ob?.relicCount || Math.min(5, 3 + Math.floor(actId / 3) + (isExpedition ? 1 : 0));
    for (let i = 0; i < relicCount; i++) {
      const spot = pickSpot(5, i < Math.ceil(relicCount * 0.65), false);
      const t = get(spot.x, spot.y);
      const hiddenInCrate = t === TILE.SOFT || t === TILE.SOFT_ALT;
      if (!hiddenInCrate) set(spot.x, spot.y, TILE.EMPTY);
      relics.push({
        x: spot.x,
        y: spot.y,
        revealed: !hiddenInCrate
      });
      reachTargets.push(spot);
    }
  }

  // Build Dark Spawner Totems (for 'totems' objective)
  const totems = [];
  if (objectiveType === 'totems') {
    const totemCount = ob?.totemCount || Math.min(4, 2 + Math.floor(actId / 3));
    const totemHp = Math.min(4, 2 + Math.floor(actId / 4));
    for (let i = 0; i < totemCount; i++) {
      const spot = pickSpot(6, false, false);
      set(spot.x, spot.y, TILE.EMPTY);
      // Clear at least 1 neighbor so the totem can spawn cleanly and be bombed
      for (const [dx, dy] of DIRS_4) {
        const nx = spot.x + dx;
        const ny = spot.y + dy;
        if (nx >= 0 && nx < W && ny >= 0 && ny < H && isBlockingForReachability(get(nx, ny))) {
          set(nx, ny, TILE.EMPTY);
          break;
        }
      }
      totems.push({
        x: spot.x,
        y: spot.y,
        hp: totemHp,
        maxHp: totemHp,
        spawnInterval: Math.max(7.5, 13.5 - actId * 0.7)
      });
      reachTargets.push(spot);
    }
  }

  // Build Monster Roster + Difficulty Scaling across 1..777
  const progress = (stage - 1) / (ADVENTURE_TOTAL_STAGES - 1);
  const speedScale = Math.round((0.86 + progress * 0.44) * 100) / 100; // 0.86x -> 1.30x
  const hpBonus = actId >= 6 ? 1 : 0;

  const rosterKinds = ob
    ? ob.roster
    : buildProceduralMonsterRoster(stage, actId, objectiveType, isExpedition, isBossStage, rng);

  const makeMonsterDef = (kind, minDist = 5) => {
    const def = MONSTER_CATALOG[kind] || MONSTER_CATALOG.pixie;
    const spot = pickSpot(minDist, false, isBossStage);
    set(spot.x, spot.y, TILE.EMPTY);
    // Give monster at least 1 adjacent walkable tile so it can move immediately
    let hasExit = false;
    for (const [dx, dy] of DIRS_4) {
      const nx = spot.x + dx;
      const ny = spot.y + dy;
      if (nx >= 0 && nx < W && ny >= 0 && ny < H && isWalkableFloor(get(nx, ny))) {
        hasExit = true;
        break;
      }
    }
    if (!hasExit) {
      for (const [dx, dy] of DIRS_4) {
        const nx = spot.x + dx;
        const ny = spot.y + dy;
        if (nx >= 0 && nx < W && ny >= 0 && ny < H && !isBlockingForReachability(get(nx, ny)) && !isSpecialMechanicTile(get(nx, ny))) {
          set(nx, ny, TILE.EMPTY);
          break;
        }
      }
    }
    reachTargets.push(spot);
    const scaledHp = def.hp + (def.hp >= 2 ? hpBonus : (stage >= 500 ? 1 : 0));
    return {
      kind: def.id,
      x: spot.x,
      y: spot.y,
      hp: scaledHp,
      speed: Math.round(def.speed * speedScale * 100) / 100
    };
  };

  const initialMonsters = rosterKinds.map((k) => makeMonsterDef(k, 5));

  // Build Additional Waves (for 'survive' objective)
  const waves = [];
  if (objectiveType === 'survive') {
    const totalWaves = ob?.waveCount || (actId >= 4 ? 3 : 2);
    for (let w = 1; w < totalWaves; w++) {
      const waveKinds = buildProceduralMonsterRoster(stage + w * 2, actId, 'survive', false, false, rng);
      waves.push(waveKinds.map((k) => {
        const def = MONSTER_CATALOG[k] || MONSTER_CATALOG.pixie;
        const scaledHp = def.hp + (def.hp >= 2 ? hpBonus : 0);
        return {
          kind: def.id,
          hp: scaledHp,
          speed: Math.round(def.speed * speedScale * 100) / 100
        };
      }));
    }
  }

  // Re-ensure safe player spawn pocket stayed pristine after any edits
  for (const [sx, sy] of safePocket) set(sx, sy, TILE.EMPTY);
  if (isBossStage) {
    reachTargets.push(bossSpawn);
  }

  // Mandatory BFS Solvability Verification Pass!
  ensureReachability(grid, W, H, playerSpawn, reachTargets);

  // Extract Floo pairs from final grid
  const flooA = [];
  const flooB = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = grid[y * W + x];
      if (t === TILE.FLOO_A) flooA.push({ x, y });
      else if (t === TILE.FLOO_B) flooB.push({ x, y });
    }
  }

  // Solo-tuned Boss HP scaling (14 HP at Stage 7 -> 64 HP at Stage 777!)
  let bossHp = null;
  if (isBossStage) {
    if (ob && ob.bossHp) {
      bossHp = ob.bossHp;
    } else if (stage === ADVENTURE_TOTAL_STAGES) {
      bossHp = 64;
    } else {
      const cycle = Math.floor(stage / 7); // 1..111
      const baseSolo = 13 + Math.round(Math.pow(cycle, 0.72) * 1.45);
      bossHp = Math.min(58, baseSolo + (isMilestoneBoss ? 6 : 0));
    }
  }

  const timeLimit = isBossStage
    ? (isMilestoneBoss ? 210 : 180)
    : isExpedition
      ? 210
      : (objectiveType === 'survive' ? 180 : 150);

  return Object.freeze({
    ...summary,
    arch,
    baseGrid: grid,
    spawns: Object.freeze([playerSpawn]),
    playerSpawn,
    portalPos,
    bossSpawn,
    bossHp,
    flooA,
    flooB,
    timeLimit,
    speedScale,
    initialMonsters,
    totems,
    relics,
    waves
  });
}
