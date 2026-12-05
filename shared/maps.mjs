// HOGWARTS BOOM ONLINE — 8 Authentic Hogwarts Maps (4 Classic 15x13 + 31x25 Mega Variants & 4 Native 31x25 Mega Arenas)
import { GRID_W, GRID_H, MEGA_GRID_W, MEGA_GRID_H, TILE } from './catalog.mjs';

// Legend for map blueprints:
// '.' = Empty walkable floor
// '#' = Indestructible Solid Landmark (Quidditch Tent / Diagon Shop / Rune Pillar / Marble Column / Ancient Tree / Maze Wall)
// 'B' = Soft Destructible Block A (Red/Wood Crate / Cauldron / Trunk / Butterbeer Barrel / Moss Stone)
// 'P' = Soft Destructible Block B (Yellow Brick / Pumpkin / Weasley Gift Box / Crest Chest / Snowman / Mushroom)
// 'G' = Stealth Bush (Hide inside like Crazy Arcade Village 10!)
// '>', '<', '^', 'v' = Magic Conveyor Belts
// '1', '2' = Floo Teleport Fireplace Pair (1 <-> 1, 2 <-> 2)
// 'R' = Reinforced Stone/Iron Wall (2 HP -> cracks to 'r', then breaks with 100% item drop!)
// 'r' = Cracked Reinforced Wall (1 HP)
// 'X' = Weasley Explosive Barrel (instant 3-tile chain cross explosion!)
// 'I' = Glacius Ice Wall (melts into slippery Ice Floor '~' + 45% item drop!)
// '~' = Slippery Ice Floor (+24% wizard speed, +30% sliding bomb speed!)
// 'M' = Magic Crystal Wall (blocks movement/bombs, water splash passes straight through!)
// 'U' = Bludger Bumper Pillar (immortal, bounces sliding bombs & darts 180 degrees!)

export const CHAR_MAP = Object.freeze({
  '.': TILE.EMPTY,
  '#': TILE.SOLID,
  'B': TILE.SOFT,
  'P': TILE.SOFT_ALT,
  'G': TILE.BUSH,
  '>': TILE.CONV_R,
  '<': TILE.CONV_L,
  '^': TILE.CONV_U,
  'v': TILE.CONV_D,
  '1': TILE.FLOO_A,
  '2': TILE.FLOO_B,
  'R': TILE.REINFORCED,
  'r': TILE.REINFORCED_CRACKED,
  'X': TILE.EXPLOSIVE,
  'I': TILE.ICE_WALL,
  '~': TILE.ICE_FLOOR,
  'M': TILE.MAGIC_WALL,
  'U': TILE.BUMPER
});

const FULL_CORNER_SPAWNS = Object.freeze([
  { x: 0, y: 0 },
  { x: 14, y: 12 },
  { x: 14, y: 0 },
  { x: 0, y: 12 }
]);

// 20 evenly distributed 5x4 spawn points on 31x25 (x in {1,8,15,22,29}, y in {1,8,16,23}):
// Minimum spacing between ANY pair >= 7 tiles (>= 6), paired diametrically opposite for fair 20P FFA/Royale & 10v10 Team!
export const MEGA_SPAWNS = Object.freeze([
  { x: 1, y: 1 },   { x: 29, y: 23 },
  { x: 29, y: 1 },  { x: 1, y: 23 },
  { x: 15, y: 1 },  { x: 15, y: 23 },
  { x: 1, y: 8 },   { x: 29, y: 16 },
  { x: 29, y: 8 },  { x: 1, y: 16 },
  { x: 8, y: 1 },   { x: 22, y: 23 },
  { x: 22, y: 1 },  { x: 8, y: 23 },
  { x: 8, y: 8 },   { x: 22, y: 16 },
  { x: 22, y: 8 },  { x: 8, y: 16 },
  { x: 15, y: 8 },  { x: 15, y: 16 }
]);

/**
 * Architectural 4-quadrant symmetric 31x25 arena builder.
 * Every spawn point is guaranteed a safe open cross + corner escape (>= 4 directly adjacent EMPTY tiles).
 */
function buildMegaArena(painter, extra = {}) {
  const W = MEGA_GRID_W;
  const H = MEGA_GRID_H;
  const grid = new Uint8Array(W * H);

  const inB = (x, y) => x >= 0 && x < W && y >= 0 && y < H;
  const set = (x, y, t) => {
    if (inB(x, y)) grid[y * W + x] = t;
  };
  const get = (x, y) => (inB(x, y) ? grid[y * W + x] : TILE.SOLID);
  const sym4 = (x, y, t) => {
    set(x, y, t);
    set(W - 1 - x, y, t);
    set(x, H - 1 - y, t);
    set(W - 1 - x, H - 1 - y, t);
  };
  const symHLine = (x1, x2, y, t) => {
    for (let x = x1; x <= x2; x++) sym4(x, y, t);
  };
  const symVLine = (x, y1, y2, t) => {
    for (let y = y1; y <= y2; y++) sym4(x, y, t);
  };
  const symRect = (x1, y1, x2, y2, t) => {
    for (let y = y1; y <= y2; y++) {
      for (let x = x1; x <= x2; x++) sym4(x, y, t);
    }
  };
  const rect = (x1, y1, x2, y2, t) => {
    for (let y = y1; y <= y2; y++) {
      for (let x = x1; x <= x2; x++) set(x, y, t);
    }
  };
  const conveyorLoop = (x1, y1, x2, y2, clockwise = true) => {
    if (clockwise) {
      for (let x = x1; x < x2; x++) set(x, y1, TILE.CONV_R);
      for (let y = y1; y < y2; y++) set(x2, y, TILE.CONV_D);
      for (let x = x2; x > x1; x--) set(x, y2, TILE.CONV_L);
      for (let y = y2; y > y1; y--) set(x1, y, TILE.CONV_U);
    } else {
      for (let x = x2; x > x1; x--) set(x, y1, TILE.CONV_L);
      for (let y = y1; y < y2; y++) set(x1, y, TILE.CONV_D);
      for (let x = x1; x < x2; x++) set(x, y2, TILE.CONV_R);
      for (let y = y2; y > y1; y--) set(x2, y, TILE.CONV_U);
    }
  };

  painter({ W, H, set, get, sym4, symHLine, symVLine, symRect, rect, conveyorLoop });

  // Carve safe open pockets for all 20 spawn points (spawn + 4 orthogonal neighbors + L-corner escape!)
  for (const sp of MEGA_SPAWNS) {
    set(sp.x, sp.y, TILE.EMPTY);
    set(sp.x - 1, sp.y, TILE.EMPTY);
    set(sp.x + 1, sp.y, TILE.EMPTY);
    set(sp.x, sp.y - 1, TILE.EMPTY);
    set(sp.x, sp.y + 1, TILE.EMPTY);
    const dy = sp.y < 12 ? 1 : -1;
    if (sp.x === 15) {
      set(sp.x - 1, sp.y + dy, TILE.EMPTY);
      set(sp.x + 1, sp.y + dy, TILE.EMPTY);
    } else {
      const dx = sp.x < 15 ? 1 : -1;
      set(sp.x + dx, sp.y + dy, TILE.EMPTY);
    }
  }

  const flooA = [];
  const flooB = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = grid[y * W + x];
      if (t === TILE.FLOO_A) flooA.push({ x, y });
      else if (t === TILE.FLOO_B) flooB.push({ x, y });
    }
  }

  return Object.freeze({
    width: W,
    height: H,
    baseGrid: grid,
    spawns: MEGA_SPAWNS,
    bossSpawn: extra.bossSpawn || { x: 15, y: 12 },
    cupPos: extra.cupPos || null,
    flooA,
    flooB
  });
}

// ===========================================================================
// 8 ARCHITECTURAL 31x25 MEGA ARENA PAINTERS (4 Classic Mega + 4 New Mega)
// ===========================================================================

function buildVillageMega() {
  return buildMegaArena(({ sym4, symHLine, symVLine, rect }) => {
    // Classic Village 10 architectural grid of red/yellow/blue houses (#)
    const pillars = [
      [3, 1], [5, 1], [3, 3], [5, 3], [3, 5], [5, 5],
      [10, 1], [12, 1], [10, 3], [12, 3], [10, 5], [12, 5],
      [3, 10], [5, 10], [10, 10], [12, 10],
      [1, 4], [8, 4], [13, 3]
    ];
    for (const [x, y] of pillars) sym4(x, y, TILE.SOLID);

    // Orange crate neighborhoods (B) & yellow brick alleys (P)
    symHLine(4, 6, 0, TILE.SOFT);
    symHLine(10, 13, 0, TILE.SOFT_ALT);
    symHLine(3, 6, 2, TILE.SOFT);
    symHLine(10, 13, 2, TILE.SOFT);
    symHLine(3, 6, 4, TILE.SOFT_ALT);
    symHLine(10, 13, 4, TILE.SOFT_ALT);
    symHLine(3, 6, 6, TILE.SOFT);
    symHLine(10, 13, 6, TILE.SOFT);
    symVLine(4, 1, 5, TILE.SOFT);
    symVLine(6, 1, 5, TILE.SOFT_ALT);
    symVLine(11, 1, 5, TILE.SOFT);
    symVLine(13, 1, 5, TILE.SOFT_ALT);
    symHLine(0, 2, 3, TILE.SOFT);
    symHLine(0, 2, 5, TILE.SOFT_ALT);
    symHLine(7, 9, 3, TILE.SOFT_ALT);
    symHLine(7, 9, 5, TILE.SOFT);
    symHLine(3, 6, 11, TILE.SOFT);
    symHLine(8, 11, 11, TILE.SOFT_ALT);

    // Lush stealth bush gardens (G) framing village avenues
    symHLine(3, 6, 7, TILE.BUSH);
    symHLine(10, 12, 7, TILE.BUSH);
    symVLine(6, 8, 10, TILE.BUSH);
    symVLine(13, 7, 10, TILE.BUSH);
    sym4(0, 4, TILE.BUSH);
    sym4(2, 4, TILE.BUSH);
    sym4(7, 4, TILE.BUSH);
    sym4(9, 4, TILE.BUSH);
    sym4(14, 4, TILE.BUSH);
    sym4(14, 5, TILE.BUSH);

    // Reinforced stone corners (R) guarding the central Quidditch square & explosive barrels (X) at crossroads
    sym4(12, 10, TILE.REINFORCED);
    sym4(13, 11, TILE.REINFORCED);
    sym4(5, 8, TILE.REINFORCED);
    sym4(4, 6, TILE.EXPLOSIVE);
    sym4(11, 6, TILE.EXPLOSIVE);

    // Wide sunlit cross-boulevard (x=15, y=12) + open central market plaza
    rect(0, 12, 30, 12, TILE.EMPTY);
    rect(15, 0, 15, 24, TILE.EMPTY);
    rect(14, 11, 16, 13, TILE.EMPTY);
    // Corner market stalls (P) around the central plaza
    sym4(13, 10, TILE.SOFT_ALT);
    sym4(14, 10, TILE.SOFT);
  });
}

function buildDiagonMega() {
  return buildMegaArena(({ sym4, symHLine, symVLine, rect, conveyorLoop }) => {
    // Grand outer clockwise Diagon conveyor ring (23x17, 100% spawn-pocket free!)
    conveyorLoop(4, 4, 26, 20, true);
    // Inner counter-clockwise magical showcase conveyor ring around central plaza
    conveyorLoop(12, 10, 18, 14, false);

    // Diagon Alley brick shopfronts (#) outside and inside conveyor avenues
    const shops = [
      [3, 1], [5, 1], [6, 2], [10, 1], [12, 1], [13, 2],
      [1, 3], [2, 5], [1, 6], [6, 6], [10, 6], [12, 6],
      [3, 10], [6, 10], [10, 10]
    ];
    for (const [x, y] of shops) sym4(x, y, TILE.SOLID);

    // Shop crates (B) & Weasley Wizard Wheezes gift boxes (P)
    symHLine(4, 6, 0, TILE.SOFT);
    symHLine(10, 13, 0, TILE.SOFT_ALT);
    symHLine(3, 6, 2, TILE.SOFT_ALT);
    symHLine(10, 12, 2, TILE.SOFT);
    symHLine(0, 2, 3, TILE.SOFT);
    symHLine(5, 13, 5, TILE.SOFT);
    symHLine(5, 13, 6, TILE.SOFT_ALT);
    symVLine(5, 7, 11, TILE.SOFT);
    symVLine(11, 6, 10, TILE.SOFT_ALT);
    symHLine(0, 3, 11, TILE.SOFT);
    symHLine(7, 10, 11, TILE.SOFT);
    sym4(14, 5, TILE.SOFT_ALT);
    sym4(14, 6, TILE.SOFT);

    // Signature Weasley Explosive Barrels (X) lined up for explosive chain combos!
    const barrels = [
      [6, 5], [10, 5], [13, 5],
      [6, 8], [10, 8], [5, 11],
      [8, 5], [11, 11], [13, 9]
    ];
    for (const [x, y] of barrels) sym4(x, y, TILE.EXPLOSIVE);

    // Reinforced vault walls (R) flanking the inner Gringotts plaza
    sym4(11, 9, TILE.REINFORCED);
    sym4(13, 11, TILE.REINFORCED);
    sym4(5, 9, TILE.REINFORCED);

    // Keep conveyor rings pristine & central Gringotts vault open
    conveyorLoop(4, 4, 26, 20, true);
    conveyorLoop(12, 10, 18, 14, false);
    rect(13, 11, 17, 13, TILE.EMPTY);
    // Keep cross-street entries onto conveyors clear
    sym4(15, 3, TILE.EMPTY);
    sym4(3, 12, TILE.EMPTY);
    sym4(15, 12, TILE.EMPTY);
  });
}

function buildDungeonMega() {
  return buildMegaArena(({ set, sym4, symHLine, symVLine, rect }) => {
    // Ancient Slytherin dungeon stone columns (#)
    const pillars = [
      [3, 1], [5, 1], [10, 1], [12, 1],
      [3, 3], [5, 3], [10, 3], [12, 3],
      [3, 5], [5, 5], [10, 5], [12, 5],
      [3, 10], [5, 10], [10, 10],
      [1, 4], [8, 4], [13, 4]
    ];
    for (const [x, y] of pillars) sym4(x, y, TILE.SOLID);

    // Cauldrons (B) & Emerald Potion Chests (P)
    symHLine(4, 6, 0, TILE.SOFT);
    symHLine(10, 13, 0, TILE.SOFT_ALT);
    symHLine(3, 6, 2, TILE.SOFT_ALT);
    symHLine(10, 13, 2, TILE.SOFT);
    symHLine(3, 6, 6, TILE.SOFT);
    symHLine(10, 13, 6, TILE.SOFT_ALT);
    symHLine(0, 2, 5, TILE.SOFT);
    symHLine(7, 9, 5, TILE.SOFT_ALT);
    symVLine(6, 7, 11, TILE.SOFT);
    symHLine(3, 5, 11, TILE.SOFT_ALT);
    symHLine(7, 9, 11, TILE.SOFT);

    // Signature Reinforced 2-HP Dungeon Vault Walls (R)
    const reinforced = [
      [4, 4], [6, 4], [11, 4], [13, 6],
      [11, 9], [11, 10], [12, 10], [13, 10],
      [4, 8], [10, 8], [5, 11]
    ];
    for (const [x, y] of reinforced) sym4(x, y, TILE.REINFORCED);

    // Signature Magic Crystal Barriers (M) — block wizards but let water beams pierce across dungeon corridors!
    const magicWalls = [
      [6, 1], [6, 3], [6, 5],
      [13, 1], [13, 3], [13, 5],
      [12, 11], [14, 10], [10, 11],
      [4, 10], [5, 8], [12, 7]
    ];
    for (const [x, y] of magicWalls) sym4(x, y, TILE.MAGIC_WALL);

    // Central dungeon potion hall + cross lanes
    rect(13, 11, 17, 13, TILE.EMPTY);
    set(15, 12, TILE.SOLID); // Central dungeon monolith (mirrors classic map 3!)
    rect(14, 11, 16, 11, TILE.EMPTY);
    rect(14, 13, 16, 13, TILE.EMPTY);
    set(14, 12, TILE.EMPTY);
    set(16, 12, TILE.EMPTY);

    // 2 Pairs of Floo Fireplaces (North <-> South & West <-> East)
    set(15, 4, TILE.FLOO_A);
    set(15, 20, TILE.FLOO_A);
    set(4, 12, TILE.FLOO_B);
    set(26, 12, TILE.FLOO_B);
    // Keep tiles directly around Floo fireplaces walkable
    for (const [fx, fy] of [[15, 4], [15, 20], [4, 12], [26, 12]]) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (getSafeWritable(fx + dx, fy + dy)) set(fx + dx, fy + dy, TILE.EMPTY);
      }
    }
    function getSafeWritable(x, y) {
      return x >= 0 && x < MEGA_GRID_W && y >= 0 && y < MEGA_GRID_H;
    }
  });
}

function buildGreatHallMega() {
  return buildMegaArena(({ sym4, symHLine, symVLine, rect }) => {
    // Grand Marble Columns (#) framing the four House Banquet wings
    const cols = [
      [3, 1], [6, 1], [10, 1], [13, 1],
      [3, 4], [6, 4], [10, 4],
      [3, 10], [6, 10], [10, 10],
      [1, 5], [13, 5]
    ];
    for (const [x, y] of cols) sym4(x, y, TILE.SOLID);

    // Four symmetric House Banquet Tables (B benches + P House crest chests)
    symHLine(4, 5, 2, TILE.SOFT);
    symHLine(4, 5, 3, TILE.SOFT_ALT);
    symHLine(4, 5, 5, TILE.SOFT);
    symHLine(4, 5, 6, TILE.SOFT_ALT);
    symHLine(11, 12, 2, TILE.SOFT_ALT);
    symHLine(11, 12, 3, TILE.SOFT);
    symHLine(11, 12, 5, TILE.SOFT_ALT);
    symHLine(11, 12, 6, TILE.SOFT);
    symHLine(0, 2, 3, TILE.SOFT);
    symHLine(7, 9, 4, TILE.SOFT_ALT);
    symHLine(7, 9, 5, TILE.SOFT);
    symHLine(3, 5, 11, TILE.SOFT);
    symHLine(7, 9, 11, TILE.SOFT_ALT);

    // Reinforced marble plinths (R), enchanted glass dividers (M), festive barrels (X)
    sym4(10, 6, TILE.REINFORCED);
    sym4(11, 9, TILE.REINFORCED);
    sym4(6, 8, TILE.REINFORCED);
    sym4(10, 11, TILE.MAGIC_WALL);
    sym4(13, 4, TILE.MAGIC_WALL);
    sym4(5, 8, TILE.EXPLOSIVE);
    sym4(12, 8, TILE.EXPLOSIVE);

    // Wide open central Great Hall Boss/Royale arena (x=11..19, y=10..14)
    rect(11, 10, 19, 14, TILE.EMPTY);
    rect(14, 4, 16, 20, TILE.EMPTY);
    rect(4, 12, 26, 12, TILE.EMPTY);
    // Keep 4 corner guards outside boss center
    sym4(11, 10, TILE.SOFT_ALT);
  });
}

// MAP 5 (index 4): LÀNG TUYẾT HOGSMEADE (theme: 'hogsmeade')
function buildHogsmeadeMega() {
  return buildMegaArena(({ sym4, symHLine, symVLine, rect }) => {
    // Frozen skating cross-avenues & central frozen lake rink (~)
    rect(14, 3, 16, 21, TILE.ICE_FLOOR);
    rect(3, 12, 27, 12, TILE.ICE_FLOOR);
    rect(12, 10, 18, 14, TILE.ICE_FLOOR);
    symHLine(4, 11, 4, TILE.ICE_FLOOR);
    symVLine(4, 4, 11, TILE.ICE_FLOOR);

    // Snow-capped Hogsmeade cottages & stone chimneys (#)
    const cottages = [
      [3, 1], [5, 1], [10, 1], [12, 1],
      [3, 3], [6, 3], [10, 3], [12, 3],
      [3, 6], [6, 6], [10, 6], [12, 6],
      [3, 10], [6, 10], [10, 10],
      [1, 5]
    ];
    for (const [x, y] of cottages) sym4(x, y, TILE.SOLID);

    // Glacius Ice Walls (I) — blast them to expand slippery skating lanes!
    const iceWalls = [
      [4, 2], [5, 2], [5, 4], [6, 4], [7, 4], [9, 4], [10, 4], [11, 4],
      [4, 5], [4, 7], [4, 9], [4, 11],
      [11, 6], [12, 5], [13, 5], [13, 6],
      [12, 10], [13, 10], [14, 10], [12, 11],
      [5, 11], [7, 11], [9, 11], [11, 11],
      [14, 5], [14, 11]
    ];
    for (const [x, y] of iceWalls) sym4(x, y, TILE.ICE_WALL);

    // Butterbeer barrels (B) & Snowmen (P)
    symHLine(4, 6, 0, TILE.SOFT);
    symHLine(10, 13, 0, TILE.SOFT_ALT);
    symHLine(0, 2, 3, TILE.SOFT_ALT);
    symHLine(7, 9, 3, TILE.SOFT);
    symHLine(5, 6, 5, TILE.SOFT);
    symHLine(7, 9, 5, TILE.SOFT_ALT);
    symHLine(10, 11, 5, TILE.SOFT);
    sym4(5, 8, TILE.SOFT_ALT);
    sym4(6, 8, TILE.SOFT);
    sym4(11, 8, TILE.SOFT_ALT);
    sym4(12, 8, TILE.SOFT);
    sym4(8, 11, TILE.SOFT_ALT);

    // Frosted pine stealth bushes (G)
    const pines = [
      [0, 4], [2, 4], [5, 7], [6, 7], [11, 7], [12, 7],
      [13, 4], [5, 10], [11, 10], [0, 11], [2, 11]
    ];
    for (const [x, y] of pines) sym4(x, y, TILE.BUSH);

    // Reinforced frozen stone walls (R) protecting high-value loot alcoves
    const reinforced = [
      [6, 1], [13, 1], [6, 5], [13, 3],
      [11, 9], [5, 9], [10, 11]
    ];
    for (const [x, y] of reinforced) sym4(x, y, TILE.REINFORCED);

    // Open frozen pond center
    rect(13, 11, 17, 13, TILE.ICE_FLOOR);
  });
}

// MAP 6 (index 5): RỪNG CẤM CỔ THỤ (theme: 'forest')
function buildForbiddenForestMega() {
  return buildMegaArena(({ sym4, symHLine, symVLine, rect }) => {
    // Ancient oak & willow trunks (#)
    const trees = [
      [3, 1], [6, 1], [10, 1], [13, 1],
      [3, 4], [6, 4], [10, 4], [13, 4],
      [1, 5], [8, 5], [3, 10], [6, 10], [10, 10],
      [13, 10], [5, 6], [11, 6]
    ];
    for (const [x, y] of trees) sym4(x, y, TILE.SOLID);

    // Wide Forbidden Forest stealth bush groves (G) for deep ambush tactics!
    const groves = [
      [4, 2], [5, 2], [4, 3], [5, 3], [6, 3],
      [11, 2], [12, 2], [11, 3], [12, 3],
      [0, 4], [2, 4], [4, 5], [6, 5], [7, 4], [9, 4],
      [4, 7], [5, 7], [6, 7], [10, 7], [11, 7], [12, 7], [13, 7],
      [4, 9], [5, 9], [11, 9], [12, 9],
      [0, 11], [2, 11], [7, 11], [9, 11]
    ];
    for (const [x, y] of groves) sym4(x, y, TILE.BUSH);

    // Moss boulders (B) & Glowing forest mushrooms (P)
    symHLine(4, 5, 0, TILE.SOFT);
    symHLine(11, 12, 0, TILE.SOFT_ALT);
    symHLine(0, 2, 3, TILE.SOFT_ALT);
    symHLine(7, 9, 3, TILE.SOFT);
    sym4(4, 6, TILE.SOFT);
    sym4(6, 6, TILE.SOFT_ALT);
    sym4(10, 6, TILE.SOFT_ALT);
    sym4(12, 6, TILE.SOFT);
    sym4(4, 8, TILE.SOFT_ALT);
    sym4(6, 8, TILE.SOFT);
    sym4(10, 8, TILE.SOFT);
    sym4(12, 8, TILE.SOFT_ALT);
    sym4(4, 11, TILE.SOFT);
    sym4(6, 11, TILE.SOFT_ALT);
    sym4(8, 11, TILE.SOFT);

    // Enchanted Magic Crystal Walls (M) framing the moonlit central glade & forest trails
    const magic = [
      [12, 10], [14, 10], [12, 11],
      [5, 4], [11, 4], [13, 6],
      [5, 10], [11, 10], [10, 11], [14, 5]
    ];
    for (const [x, y] of magic) sym4(x, y, TILE.MAGIC_WALL);

    // Mossy Reinforced Monoliths (R) & Volatile Spore/Powder Barrels (X)
    const reinforced = [
      [3, 3], [10, 3], [13, 3], [5, 8], [11, 8], [13, 9]
    ];
    for (const [x, y] of reinforced) sym4(x, y, TILE.REINFORCED);

    const barrels = [
      [6, 2], [12, 5], [4, 10], [11, 11], [8, 4]
    ];
    for (const [x, y] of barrels) sym4(x, y, TILE.EXPLOSIVE);

    // Moonlit forest crossroads & open central glade
    rect(13, 11, 17, 13, TILE.EMPTY);
    rect(15, 10, 15, 14, TILE.EMPTY);
    rect(11, 12, 19, 12, TILE.EMPTY);
  });
}

// MAP 7 (index 6): SÂN VẬN ĐỘNG QUIDDITCH (theme: 'stadium')
function buildStadiumMega() {
  return buildMegaArena(({ sym4, symHLine, symVLine, rect, conveyorLoop }) => {
    // High-speed outer pitch conveyor track & inner center sprint loop
    conveyorLoop(4, 4, 26, 20, true);
    conveyorLoop(12, 10, 18, 14, false);

    // Grandstand towers & Quidditch Goal Hoops (#)
    const towers = [
      [3, 1], [5, 1], [10, 1], [12, 1],
      [3, 3], [10, 3], [1, 5], [3, 10], [10, 10]
    ];
    for (const [x, y] of towers) sym4(x, y, TILE.SOLID);

    // Signature Bludger Bumper Pillars (U) — immortal, bounce kicked bombs & darts 180 degrees!
    const bumpers = [
      [6, 2], [13, 2],
      [6, 6], [10, 6], [13, 6],
      [6, 10], [10, 8],
      [6, 12], [10, 12],
      [15, 6]
    ];
    for (const [x, y] of bumpers) sym4(x, y, TILE.BUMPER);

    // Explosive Firework Crates (X) placed along thrilling pitch lines
    const barrels = [
      [5, 6], [11, 6], [8, 5],
      [5, 10], [11, 9], [13, 11],
      [6, 8], [12, 8]
    ];
    for (const [x, y] of barrels) sym4(x, y, TILE.EXPLOSIVE);

    // Quidditch equipment trunks (B) & Golden Snitch chests (P)
    symHLine(4, 5, 0, TILE.SOFT);
    symHLine(11, 12, 0, TILE.SOFT_ALT);
    symHLine(0, 2, 3, TILE.SOFT);
    symHLine(7, 9, 3, TILE.SOFT_ALT);
    symHLine(5, 6, 5, TILE.SOFT);
    symHLine(11, 13, 5, TILE.SOFT_ALT);
    sym4(5, 7, TILE.SOFT_ALT);
    sym4(11, 7, TILE.SOFT);
    sym4(5, 11, TILE.SOFT);
    sym4(8, 11, TILE.SOFT_ALT);
    sym4(11, 11, TILE.SOFT);
    sym4(14, 5, TILE.SOFT_ALT);

    // Pitch-side grass bushes (G)
    const bushes = [
      [0, 4], [2, 4], [7, 5], [9, 5],
      [13, 7], [13, 9], [3, 11], [7, 11], [9, 11]
    ];
    for (const [x, y] of bushes) sym4(x, y, TILE.BUSH);

    // Ensure conveyor loops stay unbroken & center Snitch circle open
    conveyorLoop(4, 4, 26, 20, true);
    conveyorLoop(12, 10, 18, 14, false);
    rect(13, 11, 17, 13, TILE.EMPTY);
  });
}

// MAP 8 (index 7): MÊ CUNG CÚP TAM PHÁP THUẬT (theme: 'maze')
function buildTriwizardMazeMega() {
  return buildMegaArena(({ set, sym4, symHLine, symVLine, rect }) => {
    // Structured 4-quadrant ancient hedge-stone labyrinth corridors (#)
    // Outer labyrinth frame walls (with generous open gates so no spawn is ever boxed in!)
    symHLine(3, 6, 3, TILE.SOLID);
    symVLine(3, 3, 6, TILE.SOLID);
    symHLine(10, 13, 3, TILE.SOLID);
    symVLine(10, 3, 6, TILE.SOLID);
    symVLine(6, 0, 1, TILE.SOLID);
    symVLine(13, 0, 1, TILE.SOLID);

    // Mid labyrinth chamber walls
    symHLine(3, 6, 10, TILE.SOLID);
    symVLine(3, 10, 11, TILE.SOLID);
    symHLine(10, 12, 10, TILE.SOLID);
    symVLine(10, 10, 11, TILE.SOLID);
    sym4(1, 5, TILE.SOLID);
    sym4(6, 6, TILE.SOLID);
    sym4(13, 6, TILE.SOLID);

    // Enchanted Magic Crystal Walls (M) — crystalline maze partitions that let water splashes shoot across halls!
    const magicWalls = [
      [4, 3], [11, 3],
      [3, 5], [10, 5],
      [6, 5], [13, 5],
      [4, 10], [11, 10],
      [12, 11], [14, 10],
      [7, 5], [9, 5]
    ];
    for (const [x, y] of magicWalls) sym4(x, y, TILE.MAGIC_WALL);

    // Reinforced 2-HP Ancient Stone Gates (R) guarding shortcuts into inner Triwizard sanctuary
    const reinforced = [
      [5, 3], [12, 3],
      [6, 4], [13, 4],
      [5, 10], [12, 10],
      [13, 10], [12, 12],
      [4, 7], [11, 7]
    ];
    for (const [x, y] of reinforced) sym4(x, y, TILE.REINFORCED);

    // Explosive Powder Barrels (X) at strategic maze choke points for chain breaches!
    const barrels = [
      [5, 4], [12, 4], [6, 7], [13, 7],
      [5, 11], [11, 11], [8, 5]
    ];
    for (const [x, y] of barrels) sym4(x, y, TILE.EXPLOSIVE);

    // Weathered crates (B), Rune chests (P), and maze hedge bushes (G)
    symHLine(4, 5, 0, TILE.SOFT);
    symHLine(11, 12, 0, TILE.SOFT_ALT);
    symHLine(0, 2, 4, TILE.SOFT);
    symHLine(7, 9, 4, TILE.SOFT_ALT);
    sym4(4, 6, TILE.SOFT_ALT);
    sym4(5, 6, TILE.SOFT);
    sym4(11, 6, TILE.SOFT);
    sym4(12, 6, TILE.SOFT_ALT);
    sym4(4, 8, TILE.SOFT);
    sym4(6, 8, TILE.SOFT_ALT);
    sym4(11, 8, TILE.SOFT_ALT);
    sym4(13, 8, TILE.SOFT);
    sym4(7, 11, TILE.SOFT);
    sym4(9, 11, TILE.SOFT_ALT);
    sym4(14, 4, TILE.SOFT_ALT);

    const bushes = [
      [0, 3], [2, 3], [4, 2], [11, 2],
      [4, 9], [11, 9], [0, 11], [2, 11]
    ];
    for (const [x, y] of bushes) sym4(x, y, TILE.BUSH);

    // Central Triwizard Cup Sanctuary (15, 12) open with 4 cardinal entrances
    rect(13, 11, 17, 13, TILE.EMPTY);
    set(15, 10, TILE.EMPTY);
    set(15, 14, TILE.EMPTY);
    set(12, 12, TILE.REINFORCED);
    set(18, 12, TILE.REINFORCED);

    // Diagonal Floo Teleport Portals (A: NW <-> SE, B: NE <-> SW) — safe open floor around them!
    set(5, 5, TILE.FLOO_A);
    set(25, 19, TILE.FLOO_A);
    set(25, 5, TILE.FLOO_B);
    set(5, 19, TILE.FLOO_B);
    for (const [fx, fy] of [[5, 5], [25, 19], [25, 5], [5, 19]]) {
      set(fx - 1, fy, TILE.EMPTY);
      set(fx + 1, fy, TILE.EMPTY);
    }
  }, { cupPos: { x: 15, y: 12 } });
}

function parseClassicMap(def) {
  const grid = new Uint8Array(GRID_W * GRID_H);
  const flooA = [];
  const flooB = [];
  for (let y = 0; y < GRID_H; y++) {
    const row = def.rows[y] || '';
    for (let x = 0; x < GRID_W; x++) {
      const ch = row[x] || '.';
      const t = CHAR_MAP[ch] ?? TILE.EMPTY;
      grid[y * GRID_W + x] = t;
      if (t === TILE.FLOO_A) flooA.push({ x, y });
      if (t === TILE.FLOO_B) flooB.push({ x, y });
    }
  }
  return Object.freeze({
    id: def.id,
    order: def.order,
    name: def.name,
    subtitle: def.subtitle,
    theme: def.theme,
    gimmick: def.gimmick,
    palette: def.palette,
    width: GRID_W,
    height: GRID_H,
    isMega: false,
    spawns: def.spawns,
    bossSpawn: def.bossSpawn || { x: 7, y: 6 },
    cupPos: null,
    flooA,
    flooB,
    baseGrid: grid,
    mega: def.buildMega()
  });
}

function parseMegaMap(def) {
  const mega = def.buildMega();
  return Object.freeze({
    id: def.id,
    order: def.order,
    name: def.name,
    subtitle: def.subtitle,
    theme: def.theme,
    gimmick: def.gimmick,
    palette: def.palette,
    width: mega.width,
    height: mega.height,
    isMega: true,
    spawns: mega.spawns,
    bossSpawn: mega.bossSpawn,
    cupPos: mega.cupPos || null,
    flooA: mega.flooA,
    flooB: mega.flooB,
    baseGrid: mega.baseGrid,
    mega
  });
}

const CLASSIC_MAP_DEFS = [
  // =========================================================================
  // MAP 1: LÀNG XANH QUIDDITCH (Bright Daylight Classic Village 10 — Full 15x13 + Mega 31x25!)
  // =========================================================================
  {
    id: 'quidditch_village',
    order: 1,
    name: 'Làng Xanh Quidditch',
    subtitle: 'Sân 15×13 toàn phần kiểu Làng Xanh 10 — rực rỡ ban ngày & bụi rậm ẩn thân!',
    theme: 'village',
    gimmick: 'Bụi rậm xanh rung lá & che khuất địch',
    palette: {
      floorA: '#78cf4c',
      floorB: '#6ac240',
      laneA: '#f2e8cf',
      laneB: '#e6d9b8',
      solidTop: '#ef4444',
      solidFront: '#b91c1c',
      solidTrim: '#fde047',
      softTop: '#ea580c',
      softFront: '#b43d09',
      altTop: '#fbbf24',
      altFront: '#d97706',
      bushTop: '#22a64c',
      bushHi: '#6ee777',
      bg: '#4aa336'
    },
    spawns: FULL_CORNER_SPAWNS,
    buildMega: buildVillageMega,
    rows: [
      '...#.GG.GG.#...',
      '.#..#.B.B.#..#.',
      '..B..G...G..B..',
      'G#.B..B.B..B.#G',
      'G..BBB...BBB..G',
      'GGBB.PP.PP.BBGG',
      '...............',
      'GGBB.PP.PP.BBGG',
      'G..BBB...BBB..G',
      'G#.B..B.B..B.#G',
      '..B..G...G..B..',
      '.#..#.B.B.#..#.',
      '...#.GG.GG.#...'
    ]
  },

  // =========================================================================
  // MAP 2: HẺM XÉO BĂNG CHUYỀN (Full 15x13 + Mega 31x25 with Weasley Explosive Barrels!)
  // =========================================================================
  {
    id: 'diagon_alley',
    order: 2,
    name: 'Hẻm Xéo Băng Chuyền',
    subtitle: 'Vòng băng chuyền khép kín 11×9 đẩy cả phù thủy lẫn Bóng Nước!',
    theme: 'diagon',
    gimmick: 'Băng chuyền phép thuật chạy vòng tròn & thùng pháo Weasley',
    palette: {
      floorA: '#94a8bd',
      floorB: '#859ab0',
      laneA: '#d4dce6',
      laneB: '#c3cedb',
      solidTop: '#c2513e',
      solidFront: '#8c3326',
      solidTrim: '#fde047',
      softTop: '#c68345',
      softFront: '#8f5827',
      altTop: '#9333ea',
      altFront: '#6b21a8',
      bushTop: '#22a64c',
      bushHi: '#6ee777',
      bg: '#6f849c'
    },
    spawns: FULL_CORNER_SPAWNS,
    buildMega: buildDiagonMega,
    rows: [
      '..BPB.B#B.BPB..',
      '.#P#B#...#B#P#.',
      'BP>>>>>>>>>>vPB',
      'B#^#B#P.P#B#v#B',
      'P.^PB.B#B.BPv.P',
      'B#^#B#...#B#v#B',
      '.B^P.B.P.B.PvB.',
      'B#^#B#...#B#v#B',
      'P.^PB.B#B.BPv.P',
      'B#^#B#P.P#B#v#B',
      'BP^<<<<<<<<<<PB',
      '.#P#B#...#B#P#.',
      '..BPB.B#B.BPB..'
    ]
  },

  // =========================================================================
  // MAP 3: HẦM ĐỘC DƯỢC MẠNG FLOO (Mid-Value Jade Floor + Mega 31x25 with Reinforced & Magic Walls!)
  // =========================================================================
  {
    id: 'potions_dungeon',
    order: 3,
    name: 'Hầm Độc Dược Mạng Floo',
    subtitle: '4 Lò Sưởi Mạng Floo dịch chuyển tức thì — nền ngọc sáng rõ mọi nhân vật!',
    theme: 'dungeon',
    gimmick: '2 cặp lò sưởi dịch chuyển mạng Floo, tường đá 2 HP & rào pha lê',
    palette: {
      floorA: '#558780',
      floorB: '#497871',
      laneA: '#70a69d',
      laneB: '#62968d',
      solidTop: '#567891',
      solidFront: '#385166',
      solidTrim: '#34d399',
      softTop: '#4c6578',
      softFront: '#324554',
      altTop: '#22a855',
      altFront: '#157a3c',
      bushTop: '#16a34a',
      bushHi: '#86efac',
      bg: '#38635d'
    },
    spawns: FULL_CORNER_SPAWNS,
    buildMega: buildDungeonMega,
    rows: [
      '..BP...1...PB..',
      '.#B#P#.#.#P#B#.',
      'B...BP.P.PB...B',
      'P#.#B#.#.#B#.#P',
      'B...P.B.B.P...B',
      'B..#B#.#.#B#..B',
      '.2...P.#.P...2.',
      'B..#B#.#.#B#..B',
      'B...P.B.B.P...B',
      'P#.#B#.#.#B#.#P',
      'B...BP.P.PB...B',
      '.#B#P#.#.#P#B#.',
      '..BP...1...PB..'
    ]
  },

  // =========================================================================
  // MAP 4: ĐẠI SẢNH · SĂN TRÙM TỬ XÀ (Warm Sunlit Marble Hall — Full 15x13 + Mega 31x25!)
  // =========================================================================
  {
    id: 'great_hall_boss',
    order: 4,
    name: 'Đại Sảnh · Săn Trùm Tử Xà',
    subtitle: 'Đại Sảnh lát đá ấm áp rộng mở — chiến Boss Tử Xà 3×3 & PvP tốc chiến!',
    theme: 'greathall',
    gimmick: 'Đấu trường rộng mở & Trùm Tử Xà 3×3',
    palette: {
      floorA: '#d4b895',
      floorB: '#c7a882',
      laneA: '#e8d2b5',
      laneB: '#dcc3a3',
      solidTop: '#8e7fa3',
      solidFront: '#5d5070',
      solidTrim: '#fbbf24',
      softTop: '#c47b3a',
      softFront: '#8c5220',
      altTop: '#dc2626',
      altFront: '#991b1b',
      bushTop: '#22a64c',
      bushHi: '#6ee777',
      bg: '#a88a68'
    },
    spawns: FULL_CORNER_SPAWNS,
    bossSpawn: { x: 7, y: 6 },
    buildMega: buildGreatHallMega,
    rows: [
      '..BPB.B.B.BPB..',
      '.#B#P.....P#B#.',
      'BPB..B...B..BPB',
      'B#..P.....P..#B',
      'P..B.......B..P',
      'B.P.........P.B',
      '.B...........B.',
      'B.P.........P.B',
      'P..B.......B..P',
      'B#..P.....P..#B',
      'BPB..B...B..BPB',
      '.#B#P.....P#B#.',
      '..BPB.B.B.BPB..'
    ]
  }
];

const MEGA_MAP_DEFS = [
  // =========================================================================
  // MAP 5: LÀNG TUYẾT HOGSMEADE (Native Mega 31x25 · 20 Players · Ice Walls & Skating!)
  // =========================================================================
  {
    id: 'hogsmeade_snow',
    order: 5,
    name: 'Làng Tuyết Hogsmeade',
    subtitle: 'Đấu trường tuyết 31×25 (20 phù thủy) — Tường Băng Glacius tan thành Sàn Băng Trơn siêu tốc!',
    theme: 'hogsmeade',
    gimmick: 'Tường Băng Glacius, Sàn Trượt Băng (+24% tốc) & Tường Đá 2 HP',
    palette: {
      floorA: '#dff0ff',
      floorB: '#cde4fa',
      laneA: '#bae6fd',
      laneB: '#93c5fd',
      solidTop: '#2563eb',
      solidFront: '#1e40af',
      solidTrim: '#f8fafc',
      softTop: '#b45309',
      softFront: '#78350f',
      altTop: '#f1f5f9',
      altFront: '#cbd5e1',
      bushTop: '#0f766e',
      bushHi: '#5eead4',
      bg: '#7dd3fc'
    },
    buildMega: buildHogsmeadeMega
  },

  // =========================================================================
  // MAP 6: RỪNG CẤM CỔ THỤ (Native Mega 31x25 · 20 Players · Stealth Groves & Magic Walls!)
  // =========================================================================
  {
    id: 'forbidden_forest',
    order: 6,
    name: 'Rừng Cấm Cổ Thụ',
    subtitle: 'Rừng Cấm 31×25 (20 phù thủy) — rừng bụi ẩn thân rộng lớn, Rào Pha Lê xuyên tia & nấm phát sáng!',
    theme: 'forest',
    gimmick: 'Rừng bụi ẩn thân rộng, Rào Pha Lê xuyên tia, Tường Rêu 2 HP & Thùng nổ',
    palette: {
      floorA: '#4d8b55',
      floorB: '#417a49',
      laneA: '#8c7a5b',
      laneB: '#7d6b4d',
      solidTop: '#2f5d34',
      solidFront: '#1e3f24',
      solidTrim: '#86efac',
      softTop: '#6b7280',
      softFront: '#4b5563',
      altTop: '#a855f7',
      altFront: '#7e22ce',
      bushTop: '#15803d',
      bushHi: '#4ade80',
      bg: '#2d5434'
    },
    buildMega: buildForbiddenForestMega
  },

  // =========================================================================
  // MAP 7: SÂN VẬN ĐỘNG QUIDDITCH (Native Mega 31x25 · 20 Players · Bludger Bumpers & Boost Belts!)
  // =========================================================================
  {
    id: 'quidditch_stadium',
    order: 7,
    name: 'Sân Vận Động Quidditch',
    subtitle: 'Sân Quidditch 31×25 (20 phù thủy) — Trụ Đệm Bludger bật ngược 180°, băng chuyền kép & pháo nổ!',
    theme: 'stadium',
    gimmick: 'Trụ Đệm Bludger bật ngược 180° bóng/tiêu, băng chuyền cao tốc & pháo nổ',
    palette: {
      floorA: '#5ec23e',
      floorB: '#4fb132',
      laneA: '#e5f5d0',
      laneB: '#d4ebb8',
      solidTop: '#b91c1c',
      solidFront: '#7f1d1d',
      solidTrim: '#facc15',
      softTop: '#b45309',
      softFront: '#78350f',
      altTop: '#eab308',
      altFront: '#a16207',
      bushTop: '#16a34a',
      bushHi: '#86efac',
      bg: '#3b8726'
    },
    buildMega: buildStadiumMega
  },

  // =========================================================================
  // MAP 8: MÊ CUNG CÚP TAM PHÁP THUẬT (Native Mega 31x25 · 20 Players · Crystal Maze & Floo!)
  // =========================================================================
  {
    id: 'triwizard_maze',
    order: 8,
    name: 'Mê Cung Cúp Tam Pháp Thuật',
    subtitle: 'Mê cung huyền thoại 31×25 (20 phù thủy) — Rào Pha Lê xuyên tia, tường đá 2 HP, cổng Floo & Cúp ở tâm!',
    theme: 'maze',
    gimmick: 'Mê cung cổ, Rào Pha Lê xuyên tia, Tường 2 HP, Thùng nổ & 2 cặp cổng Floo',
    palette: {
      floorA: '#4a7a64',
      floorB: '#3e6b57',
      laneA: '#7ca392',
      laneB: '#6b9180',
      solidTop: '#2c5545',
      solidFront: '#1c3b30',
      solidTrim: '#38bdf8',
      softTop: '#64748b',
      softFront: '#475569',
      altTop: '#0ea5e9',
      altFront: '#0369a1',
      bushTop: '#15803d',
      bushHi: '#4ade80',
      bg: '#23473a'
    },
    buildMega: buildTriwizardMazeMega
  }
];

export const MAPS = Object.freeze([
  ...CLASSIC_MAP_DEFS.map(parseClassicMap),
  ...MEGA_MAP_DEFS.map(parseMegaMap)
]);

const mapById = Object.create(null);
for (const m of MAPS) mapById[m.id] = m;
export const MAP_BY_ID = Object.freeze(mapById);

/**
 * Resolve effective arena layout for (mapIndex, mode).
 * Returns 31x25 (20 spawns) whenever mode === 'royale' or map.isMega === true;
 * otherwise returns the classic 15x13 (4 spawns) layout.
 */
export function resolveMapLayout(mapIndex, mode = 'ffa') {
  const raw = Number(mapIndex);
  const idx = Number.isFinite(raw) ? Math.max(0, Math.min(MAPS.length - 1, Math.trunc(raw))) : 0;
  const map = MAPS[idx];
  const useMega = mode === 'royale' || Boolean(map.isMega);
  if (useMega) {
    const src = map.isMega ? map : map.mega;
    return {
      map,
      width: src.width,
      height: src.height,
      baseGrid: src.baseGrid,
      spawns: src.spawns,
      flooA: src.flooA,
      flooB: src.flooB,
      bossSpawn: src.bossSpawn,
      cupPos: src.cupPos || map.cupPos || null,
      isMega: true
    };
  }
  return {
    map,
    width: map.width,
    height: map.height,
    baseGrid: map.baseGrid,
    spawns: map.spawns,
    flooA: map.flooA,
    flooB: map.flooB,
    bossSpawn: map.bossSpawn,
    cupPos: map.cupPos || null,
    isMega: false
  };
}

/**
 * Precomputed inward spiral tile coordinates across ALL w x h tiles for Sudden Death!
 */
export function buildSuddenDeathSpiral(w = GRID_W, h = GRID_H) {
  const order = [];
  let left = 0, right = w - 1, top = 0, bottom = h - 1;
  while (left <= right && top <= bottom) {
    for (let x = left; x <= right; x++) order.push({ x, y: top });
    top++;
    for (let y = top; y <= bottom; y++) order.push({ x: right, y });
    right--;
    if (top <= bottom) {
      for (let x = right; x >= left; x--) order.push({ x, y: bottom });
      bottom--;
    }
    if (left <= right) {
      for (let y = bottom; y >= top; y--) order.push({ x: left, y });
      left++;
    }
  }
  return order;
}

export const SUDDEN_DEATH_SPIRAL = Object.freeze(buildSuddenDeathSpiral(GRID_W, GRID_H));
export const MEGA_SUDDEN_DEATH_SPIRAL = Object.freeze(buildSuddenDeathSpiral(MEGA_GRID_W, MEGA_GRID_H));
