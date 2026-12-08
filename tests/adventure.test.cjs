'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { TILE, BOSS_BY_ID } = require('../boom/shared/catalog.mjs');
const {
  ADVENTURE_TOTAL_STAGES,
  ADVENTURE_ACTS,
  MILESTONE_BOSS_STAGES,
  MONSTER_CATALOG,
  ADVENTURE_BUFFS,
  getActForStage,
  makeEmptyCarryStats,
  extractNextCarryStats
} = require('../boom/shared/adventure-data.mjs');
const {
  getAdventureStage,
  getAdventureStageSummary
} = require('../boom/shared/adventure-stages.mjs');
const Engine = require('../boom/shared/boom-engine.mjs');

function isReachBlocking(t) {
  return t === TILE.SOLID || t === TILE.SUDDEN || t === TILE.MAGIC_WALL || t === TILE.BUMPER;
}

function bfsReachable(grid, w, h, start) {
  const visited = new Uint8Array(w * h);
  const qx = new Int16Array(w * h);
  const qy = new Int16Array(w * h);
  let head = 0, tail = 0;
  qx[tail] = start.x;
  qy[tail] = start.y;
  tail++;
  visited[start.y * w + start.x] = 1;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (head < tail) {
    const cx = qx[head];
    const cy = qy[head];
    head++;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const idx = ny * w + nx;
      if (visited[idx] || isReachBlocking(grid[idx])) continue;
      visited[idx] = 1;
      qx[tail] = nx;
      qy[tail] = ny;
      tail++;
    }
  }
  return visited;
}

test('Adventure 777-Stage Structure: 7 Acts partition 1..777 cleanly, every 7th stage is a Boss cycling all 4 bosses, and ALL 777 stages are deterministic & 100% BFS-solvable', () => {
  assert.equal(ADVENTURE_TOTAL_STAGES, 777);
  assert.equal(ADVENTURE_ACTS.length, 7);

  let expectedStart = 1;
  let totalCount = 0;
  for (const act of ADVENTURE_ACTS) {
    assert.equal(act.startStage, expectedStart, `Act ${act.id} starts at ${expectedStart}`);
    assert.equal(act.endStage - act.startStage + 1, act.count);
    assert.equal(act.endStage % 7, 0, `Act ${act.id} ends cleanly on a Boss stage (${act.endStage})`);
    expectedStart = act.endStage + 1;
    totalCount += act.count;
  }
  assert.equal(totalCount, 777);

  const bossIdsSeen = new Set();
  const themesSeen = new Set();
  const objectivesSeen = new Set();
  let bossStageCount = 0;
  let expeditionCount = 0;

  const t0 = performance.now();
  for (let s = 1; s <= ADVENTURE_TOTAL_STAGES; s++) {
    const st = getAdventureStage(s);
    assert.equal(st.stage, s);
    assert.equal(st.actId, getActForStage(s).id);
    assert.equal(st.baseGrid.length, st.width * st.height);

    themesSeen.add(st.theme);
    objectivesSeen.add(st.objectiveType);
    if (st.isExpedition) expeditionCount++;

    // Every 7th stage is a Boss stage
    if (s % 7 === 0) {
      bossStageCount++;
      assert.equal(st.isBossStage, true, `Stage ${s} must be Boss stage`);
      assert.equal(st.objectiveType, 'boss');
      assert.ok(Object.hasOwn(BOSS_BY_ID, st.bossId), `Stage ${s} valid bossId=${st.bossId}`);
      assert.ok(st.bossHp >= 14, `Stage ${s} bossHp >= 14`);
      bossIdsSeen.add(st.bossId);
    } else {
      assert.equal(st.isBossStage, false);
    }

    // Safe L-pocket around playerSpawn (0,0)
    const { x: sx, y: sy } = st.playerSpawn;
    assert.equal(st.baseGrid[sy * st.width + sx], TILE.EMPTY, `Stage ${s} spawn empty`);
    assert.equal(st.baseGrid[sy * st.width + (sx + 1)], TILE.EMPTY, `Stage ${s} spawn right empty`);
    assert.equal(st.baseGrid[(sy + 1) * st.width + sx], TILE.EMPTY, `Stage ${s} spawn down empty`);
    assert.equal(st.baseGrid[(sy + 1) * st.width + (sx + 1)], TILE.EMPTY, `Stage ${s} spawn diag empty`);

    // 100% BFS Solvability: every monster, relic, totem, portal, and boss must be reachable!
    const reachable = bfsReachable(st.baseGrid, st.width, st.height, st.playerSpawn);
    assert.equal(reachable[st.portalPos.y * st.width + st.portalPos.x], 1, `Stage ${s} portal reachable`);
    for (const m of st.initialMonsters) {
      assert.equal(reachable[m.y * st.width + m.x], 1, `Stage ${s} monster (${m.kind}) reachable`);
      assert.ok(Math.abs(m.x - sx) + Math.abs(m.y - sy) >= 4, `Stage ${s} monster safely away from spawn`);
    }
    for (const r of st.relics) {
      assert.equal(reachable[r.y * st.width + r.x], 1, `Stage ${s} relic reachable`);
    }
    for (const tm of st.totems) {
      assert.equal(reachable[tm.y * st.width + tm.x], 1, `Stage ${s} totem reachable`);
    }
    if (st.isBossStage) {
      assert.equal(reachable[st.bossSpawn.y * st.width + st.bossSpawn.x], 1, `Stage ${s} boss reachable`);
    }
  }
  const elapsedMs = performance.now() - t0;

  assert.equal(bossStageCount, 111, 'Exact 111 Boss stages across 777 stages');
  assert.equal(bossIdsSeen.size, 4, 'All 4 Hogwarts bosses appear across campaign');
  assert.equal(themesSeen.size, 8, 'All 8 Hogwarts map biomes appear across campaign');
  assert.equal(objectivesSeen.size, 5, 'All 5 objective types appear across campaign');
  assert.ok(expeditionCount >= 30, `Expedition 23x17 maps appear across campaign (${expeditionCount})`);
  assert.ok(elapsedMs < 1500, `All 777 stages generated & verified quickly (${elapsedMs.toFixed(1)}ms)`);

  // Determinism check + Grand Finale Stage 777 check
  const s777a = getAdventureStage(777);
  const s777b = getAdventureStage(777);
  assert.deepEqual(Array.from(s777a.baseGrid), Array.from(s777b.baseGrid));
  assert.equal(s777a.bossId, 'voldemort');
  assert.equal(s777a.bossHp, 64);
  assert.equal(s777a.isMilestoneBoss, true);
  assert.equal(MILESTONE_BOSS_STAGES.has(777), true);
  assert.equal(getAdventureStageSummary(777).bossId, 'voldemort');
});

test('Adventure Solo Mode: 1 human player, 0 bots, 3-Heart survivability (Shield -> Mount -> Needle saves Heart -> Heart loss + 2s invuln -> 0 Hearts = Defeat) & Heart pickup', () => {
  const room = Engine.createBoomRoom({ mode: 'adventure', adventureStage: 1, seed: 42 });
  Engine.addLobbyPlayer(room, { id: 'solo', name: 'HarrySolo', charId: 'harry' });
  Engine.startMatch(room, { mode: 'adventure', adventureStage: 1 });
  room.status = 'playing';

  assert.equal(room.players.length, 1, 'Solo Adventure has strictly 1 player and 0 bots');
  assert.equal(room.players[0].isBot, false);
  assert.equal(room.adventure.lives, 3);
  assert.equal(room.adventure.maxLives, 3);

  const p = room.players[0];
  p.x = 1.5;
  p.y = 0.5;
  p.shieldCharges = 1;
  p.mount = 'owl';
  p.needles = 1;
  p.invulnTimer = 0;

  // 1. Shield absorbs first splash (0 hearts lost)
  room.splashes.push({ x: 1, y: 0, kind: 'center', timer: 0.3, ownerId: 'monster', team: 99, isBoss: true });
  Engine.tick(room, Engine.DT);
  assert.equal(p.shieldCharges, 0, 'Shield absorbed hit');
  assert.equal(room.adventure.lives, 3, 'No heart lost when shield blocked');

  // 2. Mount absorbs second splash (0 hearts lost)
  room.splashes = [{ x: 1, y: 0, kind: 'center', timer: 0.3, ownerId: 'monster', team: 99, isBoss: true }];
  p.invulnTimer = 0;
  Engine.tick(room, Engine.DT);
  assert.equal(p.mount, null, 'Mount absorbed hit');
  assert.equal(room.adventure.lives, 3, 'No heart lost when mount saved');

  // 3. Holding Needle on water splash -> traps briefly so [E] saves Heart!
  room.splashes = [{ x: 1, y: 0, kind: 'center', timer: 0.3, ownerId: 'monster', team: 99, isBoss: true }];
  p.invulnTimer = 0;
  Engine.tick(room, Engine.DT);
  assert.equal(p.status, 'trapped', 'Brief trap window offered when player holds Needle');
  assert.equal(room.adventure.lives, 3);
  room.splashes = [];
  Engine.setPlayerInput(room, 'solo', { needle: true });
  Engine.tick(room, Engine.DT);
  assert.equal(p.status, 'alive', 'Needle freed solo player');
  assert.equal(p.needles, 0);
  assert.equal(room.adventure.lives, 3, 'Needle saved Heart cleanly');
  Engine.setPlayerInput(room, 'solo', {});

  // 4. With 0 shield/mount/needle -> splash costs 1 Heart + grants 2.0s invulnerability!
  room.splashes = [{ x: 1, y: 0, kind: 'center', timer: 0.3, ownerId: 'monster', team: 99, isBoss: true }];
  p.invulnTimer = 0;
  Engine.tick(room, Engine.DT);
  assert.equal(room.adventure.lives, 2, 'Lost 1 Heart (3 -> 2)');
  assert.equal(p.status, 'alive', 'Player stays alive with remaining Hearts');
  assert.ok(p.invulnTimer >= 1.9, `Granted ~2.0s invulnerability (${p.invulnTimer.toFixed(2)}s)`);

  // 5. Heart pickup restores +1 Heart (2 -> 3)
  room.splashes = [];
  room.items.push({ id: 9001, kind: 'heart', x: p.x, y: p.y, grace: 1 });
  Engine.tick(room, Engine.DT);
  assert.equal(room.adventure.lives, 3, 'Heart pickup restored +1 Heart');

  // 6. Losing all remaining Hearts triggers clean Defeat
  for (let h = 0; h < 3; h++) {
    p.invulnTimer = 0;
    room.splashes = [{ x: Math.floor(p.x), y: Math.floor(p.y), kind: 'center', timer: 0.3, ownerId: 'monster', team: 99, isBoss: true }];
    Engine.tick(room, Engine.DT);
  }
  assert.equal(room.adventure.lives, 0);
  assert.equal(p.status, 'dead');
  assert.equal(room.status, 'finished');
  assert.equal(room.winnerTeam, 99);
});

test('Adventure Objectives (clear, relics, totems, survive, boss), Portkey opening, Monster AI & Star Rating', () => {
  // A. CLEAR objective (Stage 1): kill all Pixies -> Portkey opens -> step in -> 3-Star Victory!
  const rClear = Engine.createBoomRoom({ mode: 'adventure', adventureStage: 1, seed: 101 });
  Engine.addLobbyPlayer(rClear, { id: 'p1', name: 'Harry', charId: 'harry' });
  Engine.startMatch(rClear, { mode: 'adventure', adventureStage: 1 });
  rClear.status = 'playing';
  assert.equal(rClear.adventure.portal.open, false);

  for (const m of rClear.adventure.monsters) {
    rClear.splashes.push({ x: Math.floor(m.x), y: Math.floor(m.y), kind: 'center', timer: 0.3, ownerId: 'p1', team: 0, isBoss: false });
  }
  Engine.tick(rClear, Engine.DT);
  assert.equal(rClear.adventure.monsters.filter((m) => m.alive).length, 0, 'All Stage 1 monsters defeated');
  assert.equal(rClear.adventure.portal.open, true, 'Portkey Portal unlocked after clearing monsters');

  rClear.splashes = [];
  rClear.players[0].x = rClear.adventure.portal.x + 0.5;
  rClear.players[0].y = rClear.adventure.portal.y + 0.5;
  Engine.tick(rClear, Engine.DT);
  assert.equal(rClear.status, 'finished', 'Stepping into open Portkey completes stage');
  assert.equal(rClear.winnerTeam, 0);
  assert.equal(rClear.adventure.starsEarned, 3, '0 damage & fast clear awards 3 Stars');

  // B. RELICS objective (Stage 5): collect all relics -> Portkey opens!
  const rRelic = Engine.createBoomRoom({ mode: 'adventure', adventureStage: 5, seed: 105 });
  Engine.addLobbyPlayer(rRelic, { id: 'p1', name: 'Hermione', charId: 'hermione' });
  Engine.startMatch(rRelic, { mode: 'adventure', adventureStage: 5 });
  rRelic.status = 'playing';
  for (const rel of rRelic.adventure.relics) {
    rRelic.grid[rel.y * rRelic.gridW + rel.x] = TILE.EMPTY;
    rel.revealed = true;
    rRelic.players[0].x = rel.x + 0.5;
    rRelic.players[0].y = rel.y + 0.5;
    rRelic.players[0].invulnTimer = 2;
    Engine.tick(rRelic, Engine.DT);
  }
  assert.equal(rRelic.adventure.portal.open, true, 'Collecting all Golden Relics opens Portkey');

  // C. TOTEMS objective (Stage 9): destroy all Dark Totems -> Portkey opens!
  const rTotem = Engine.createBoomRoom({ mode: 'adventure', adventureStage: 9, seed: 109 });
  Engine.addLobbyPlayer(rTotem, { id: 'p1', name: 'Ron', charId: 'ron' });
  Engine.startMatch(rTotem, { mode: 'adventure', adventureStage: 9 });
  rTotem.status = 'playing';
  for (const tm of rTotem.adventure.totems) {
    tm.hp = 1;
    tm.hitCooldown = 0;
    rTotem.splashes.push({ x: tm.x, y: tm.y, kind: 'center', timer: 0.3, ownerId: 'p1', team: 0, isBoss: false });
  }
  Engine.tick(rTotem, Engine.DT);
  assert.equal(rTotem.adventure.portal.open, true, 'Breaking all Dark Totems opens Portkey');

  // D. SURVIVE objective (Stage 10): clear Wave 1 -> spawns Wave 2 -> clear Wave 2 -> Portkey opens!
  const rWave = Engine.createBoomRoom({ mode: 'adventure', adventureStage: 10, seed: 110 });
  Engine.addLobbyPlayer(rWave, { id: 'p1', name: 'Draco', charId: 'draco' });
  Engine.startMatch(rWave, { mode: 'adventure', adventureStage: 10 });
  rWave.status = 'playing';
  assert.equal(rWave.adventure.waves.total, 2);
  for (const m of rWave.adventure.monsters) m.alive = false;
  rWave.players[0].invulnTimer = 5;
  for (let t = 0; t < 110; t++) Engine.tick(rWave, Engine.DT);
  assert.equal(rWave.adventure.waves.current, 2, 'Wave 2 spawned after Wave 1 cleared');
  assert.ok(rWave.adventure.monsters.some((m) => m.alive), 'Wave 2 monsters active');
  for (const m of rWave.adventure.monsters) m.alive = false;
  Engine.tick(rWave, Engine.DT);
  assert.equal(rWave.adventure.portal.open, true, 'Clearing final Wave opens Portkey');

  // E. BOSS objective across all 4 Bosses (Stages 7, 14, 21, 28)
  const expectedBosses = [
    [7, 'basilisk'],
    [14, 'dementor'],
    [21, 'horntail'],
    [28, 'voldemort']
  ];
  for (const [stNum, bId] of expectedBosses) {
    const rb = Engine.createBoomRoom({ mode: 'adventure', adventureStage: stNum, seed: 200 + stNum });
    Engine.addLobbyPlayer(rb, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.startMatch(rb, { mode: 'adventure', adventureStage: stNum });
    rb.status = 'playing';
    assert.equal(rb.boss.bossId, bId, `Stage ${stNum} spawns ${bId}`);
    rb.boss.hp = 1;
    rb.boss.hitCooldown = 0;
    rb.splashes.push({ x: Math.floor(rb.boss.x), y: Math.floor(rb.boss.y), kind: 'center', timer: 0.3, ownerId: 'p1', team: 0, isBoss: false });
    Engine.tick(rb, Engine.DT);
    assert.equal(rb.boss.alive, false);
    assert.equal(rb.status, 'finished', `Defeating ${bId} on Stage ${stNum} wins Adventure stage`);
    assert.equal(rb.winnerTeam, 0);
  }
});

test('Adventure Monster AI (Ghost soft-wall phasing, Death Eater bomb drop, Carry-over Buffs) & Snapshot Schema', () => {
  // Ghost phases through SOFT tile on Stage 4
  const rGhost = Engine.createBoomRoom({ mode: 'adventure', adventureStage: 4, seed: 404 });
  Engine.addLobbyPlayer(rGhost, { id: 'p1', name: 'Luna', charId: 'luna' });
  Engine.startMatch(rGhost, { mode: 'adventure', adventureStage: 4 });
  rGhost.status = 'playing';
  const ghost = rGhost.adventure.monsters.find((m) => m.kind === 'ghost');
  assert.ok(ghost, 'Stage 4 includes Ghost monster');
  ghost.x = 4.5;
  ghost.y = 4.5;
  ghost.dir = 'right';
  ghost.aiTimer = 2.0;
  rGhost.grid[4 * rGhost.gridW + 4] = TILE.EMPTY;
  rGhost.grid[4 * rGhost.gridW + 5] = TILE.SOFT;
  rGhost.grid[4 * rGhost.gridW + 6] = TILE.EMPTY;
  for (let i = 0; i < 45; i++) Engine.tick(rGhost, Engine.DT);
  assert.ok(ghost.x > 5.0, `Ghost phased through SOFT wall cleanly (x=${ghost.x.toFixed(2)})`);

  // Carry-over + Buff application
  const baseCarry = makeEmptyCarryStats();
  const nextCarry = extractNextCarryStats(
    baseCarry,
    { charId: 'harry', maxBombs: 4, power: 4, speed: 7, hasKick: true, canThrow: false },
    'ult_haste'
  );
  assert.equal(nextCarry.bonusBombs, 1);
  assert.equal(nextCarry.bonusPower, 1);
  assert.equal(nextCarry.bonusSpeed, 1);
  assert.equal(nextCarry.kick, true);
  assert.equal(nextCarry.ultCdMult, 0.75);

  // Snapshot exposes clean adventure state & 0 suddenDeath
  const snap = Engine.getSnapshot(rGhost, false);
  assert.equal(snap.mode, 'adventure');
  assert.equal(snap.suddenDeath, false);
  assert.ok(snap.adventure && snap.adventure.stage === 4);
  assert.ok(Array.isArray(snap.adventure.monsters));
  assert.equal(Object.keys(MONSTER_CATALOG).length, 6);
  assert.equal(ADVENTURE_BUFFS.length, 12);

  // Death Eater drops a dark bomb when actionTimer reaches 0 near player (real assertion!)
  const rDE = Engine.createBoomRoom({ mode: 'adventure', adventureStage: 6, seed: 406 });
  Engine.addLobbyPlayer(rDE, { id: 'p1', name: 'Harry', charId: 'harry' });
  Engine.startMatch(rDE, { mode: 'adventure', adventureStage: 6 });
  rDE.status = 'playing';
  const de = rDE.adventure.monsters.find((m) => m.kind === 'deatheater');
  assert.ok(de, 'Stage 6 includes a Death Eater monster');
  de.x = 5.5;
  de.y = 5.5;
  de.actionTimer = 0.01;
  rDE.players[0].x = 7.5;
  rDE.players[0].y = 5.5;
  rDE.players[0].invulnTimer = 3;
  rDE.grid[5 * rDE.gridW + 5] = TILE.EMPTY;
  rDE.grid[5 * rDE.gridW + 6] = TILE.EMPTY;
  rDE.grid[5 * rDE.gridW + 7] = TILE.EMPTY;
  rDE.bombs = [];
  Engine.tick(rDE, Engine.DT);
  assert.ok(rDE.bombs.some((b) => b.isBossBomb), 'Death Eater actually dropped a dark bomb');
});

test('v17.0 AAA Adventure Regressions: 0 Broken Floo/Conveyor Across All 777 Stages & Living Totem Apparate/Throw Guard', () => {
  // 1. Exhaustive audit of ALL 777 stages: 0 orphaned Floo pads & 0 broken Conveyor loops!
  let flooStageCount = 0;
  let conveyorStageCount = 0;
  let brokenFloo = 0;
  let brokenConv = 0;
  for (let s = 1; s <= ADVENTURE_TOTAL_STAGES; s++) {
    const st = getAdventureStage(s);
    let fa = 0, fb = 0, conv = 0;
    for (let i = 0; i < st.baseGrid.length; i++) {
      const t = st.baseGrid[i];
      if (t === TILE.FLOO_A) fa++;
      else if (t === TILE.FLOO_B) fb++;
      else if (t >= TILE.CONV_R && t <= TILE.CONV_D) conv++;
    }
    if (fa > 0 || fb > 0) flooStageCount++;
    if (fa === 1 || fb === 1) brokenFloo++;
    if (st.arch === 'conveyor') {
      conveyorStageCount++;
      if (conv < 14) brokenConv++;
    }
  }
  assert.ok(flooStageCount >= 100, `Verified ${flooStageCount} Floo stages (non-vacuous)`);
  assert.ok(conveyorStageCount >= 100, `Verified ${conveyorStageCount} Conveyor-arch stages (non-vacuous)`);
  assert.equal(brokenFloo, 0, 'ALL 777 stages have complete Floo pairs (0 orphaned pads)');
  assert.equal(brokenConv, 0, 'ALL 777 conveyor-architecture stages have intact conveyor loops');

  // 1b. Zero sealed 1x1 non-blocking pockets across ALL 777 stages (prevents Apparate [R] caging & caged spawns)
  let sealedPocketStages = 0;
  for (let s = 1; s <= 777; s++) {
    const st = getAdventureStage(s);
    const W = st.width;
    const H = st.height;
    const g = st.baseGrid;
    const isBlocking = (t) => t === TILE.SOLID || t === TILE.SUDDEN || t === TILE.MAGIC_WALL || t === TILE.BUMPER;
    const vis = new Uint8Array(W * H);
    const q = [st.playerSpawn.y * W + st.playerSpawn.x];
    vis[q[0]] = 1;
    let head = 0;
    while (head < q.length) {
      const idx = q[head++];
      const cx = idx % W;
      const cy = Math.floor(idx / W);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        const ni = ny * W + nx;
        if (vis[ni] || isBlocking(g[ni])) continue;
        vis[ni] = 1;
        q.push(ni);
      }
    }
    let hasSealed = false;
    for (let i = 0; i < g.length; i++) {
      if (!isBlocking(g[i]) && !vis[i]) {
        hasSealed = true;
        break;
      }
    }
    if (hasSealed) sealedPocketStages++;
  }
  assert.equal(sealedPocketStages, 0, 'ALL 777 stages have ZERO sealed non-blocking pockets');

  // 2. Apparate [R] and Power Glove thrown bombs NEVER land on a living Dark Totem (Stage 9)
  const room = Engine.createBoomRoom({ mode: 'adventure', adventureStage: 9, seed: 909 });
  Engine.addLobbyPlayer(room, { id: 'p1', name: 'Harry', charId: 'harry' });
  Engine.startMatch(room, { mode: 'adventure', adventureStage: 9 });
  room.status = 'playing';
  const p1 = room.players[0];
  const totem = room.adventure.totems[0];
  assert.ok(totem && totem.alive, 'Stage 9 has living Dark Totem');

  // Place player 3 tiles left of totem facing right so Apparate [R] (3 tiles) aims directly at the Totem tile!
  const startTx = Math.max(1, totem.x - 3);
  for (let x = startTx; x <= totem.x; x++) room.grid[totem.y * room.gridW + x] = TILE.EMPTY;
  p1.x = startTx + 0.5;
  p1.y = totem.y + 0.5;
  p1.dir = 'right';
  p1.ultCd = 0;
  p1.prevUltPressed = false;
  Engine.setPlayerInput(room, 'p1', { ultimate: true });
  Engine.tick(room, Engine.DT);
  assert.ok(
    !(Math.floor(p1.x) === totem.x && Math.floor(p1.y) === totem.y),
    'Apparate [R] did NOT teleport player inside living Dark Totem'
  );

  // Throw bomb directly onto the living Totem tile -> thrown bomb must bounce past/around, never lodge inside Totem!
  p1.x = startTx + 0.5;
  p1.y = totem.y + 0.5;
  p1.dir = 'right';
  p1.canThrow = true;
  p1.throwCooldown = 0;
  p1.maxBombs = 2;
  room.bombs = [];
  room.thrownBombs = [];
  assert.ok(Engine.placeBomb(room, p1));
  p1.prevThrowPressed = false;
  Engine.setPlayerInput(room, 'p1', { ultimate: false, throwBomb: true });
  for (let i = 0; i < 40; i++) Engine.tick(room, Engine.DT);
  const landedOnTotem = room.bombs.some((b) => Math.floor(b.x) === totem.x && Math.floor(b.y) === totem.y);
  assert.equal(landedOnTotem, false, 'Thrown bomb never lands inside living Dark Totem');
});
