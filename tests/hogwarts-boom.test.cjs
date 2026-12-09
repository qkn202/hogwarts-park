'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const {
  GRID_W,
  GRID_H,
  MEGA_GRID_W,
  MEGA_GRID_H,
  MAX_ROYALE_PLAYERS,
  TILE_PX,
  TOP_PAD,
  CANVAS_W,
  CANVAS_H,
  TILE,
  WALL_CATALOG,
  ULTIMATE_ARCHETYPES,
  CHARACTERS,
  CHAR_BY_ID,
  ITEMS,
  BOSSES,
  BOSS_BY_ID,
  getDefaultBossForMap,
  EMOTES,
  EMOTE_BY_ID
} = require('../boom/shared/catalog.mjs');
const { MAPS, resolveMapLayout, buildSuddenDeathSpiral } = require('../boom/shared/maps.mjs');
const Engine = require('../boom/shared/boom-engine.mjs');
const { server, boomRooms, boomSockets, reapStaleRooms } = require('../server.cjs');

test('All 4 Hogwarts Boom maps have valid full 15x13 (40px, 600x544) blueprints with open corner spawns and AI matches finish cleanly', () => {
  assert.equal(TILE_PX, 40);
  assert.equal(TOP_PAD, 24);
  assert.equal(CANVAS_W, 600);
  assert.equal(CANVAS_H, 544);
  assert.equal(MAPS.length, 8);
  for (const m of MAPS.slice(0, 4)) {
    assert.equal(m.isMega, false);
    assert.equal(m.baseGrid.length, GRID_W * GRID_H);
    assert.deepEqual(m.spawns[0], { x: 0, y: 0 }, `${m.id} starts at true outer corner (0,0)`);
    assert.deepEqual(m.spawns[1], { x: 14, y: 12 }, `${m.id} opposite corner at (14,12)`);
    for (const sp of m.spawns) {
      assert.equal(m.baseGrid[sp.y * GRID_W + sp.x], TILE.EMPTY, `${m.id} spawn tile open`);
    }
  }

  for (const [mode, mapIndex] of [['ffa', 0], ['team', 1], ['ffa', 2], ['boss', 3]]) {
    const room = Engine.createBoomRoom({ mode, mapIndex, seed: 100 + mapIndex });
    Engine.startMatch(room, { mode, mapIndex });
    assert.equal(room.players.length, 4);
    let ticks = 0;
    while (room.status !== 'finished' && ticks < 60 * 160) {
      Engine.tick(room, Engine.DT);
      ticks++;
    }
    assert.equal(room.status, 'finished', `${mode} map ${mapIndex + 1} completes cleanly`);
    assert.ok(room.winnerText.length > 0);
  }
});

test('Corner-Assist slides off-center wizard cleanly around solid walls without getting stuck', () => {
  const room = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 5 });
  Engine.addLobbyPlayer(room, { id: 'p1', name: 'Harry', charId: 'harry' });
  Engine.startMatch(room, { mode: 'ffa', mapIndex: 0 });
  room.status = 'playing';
  const p = room.players.find((q) => q.id === 'p1');
  // Place slightly below the center of lane y=0 so moving right brushes the solid corner at (1,1)
  p.x = 0.5;
  p.y = 0.78;
  Engine.setPlayerInput(room, 'p1', { right: true });
  for (let i = 0; i < 30; i++) Engine.tick(room, Engine.DT);
  assert.ok(p.x > 1.2, `Corner-Assist guided wizard around corner (x=${p.x.toFixed(2)})`);
});

test('Water Balloon chain reaction, Mount protection, Bubble Trap, Ally Rescue, Enemy Pop KO, Needle & Magic Dart', () => {
  const room = Engine.createBoomRoom({ mode: 'team', mapIndex: 0, seed: 9 });
  Engine.addLobbyPlayer(room, { id: 'p1', name: 'Harry', charId: 'harry' });
  Engine.addLobbyPlayer(room, { id: 'p2', name: 'Draco', charId: 'draco' });
  Engine.addLobbyPlayer(room, { id: 'p3', name: 'Ron', charId: 'ron' });
  Engine.startMatch(room, { mode: 'team', mapIndex: 0 });
  room.status = 'playing';
  // Clear a horizontal test corridor on row y=1
  for (let x = 1; x <= 7; x++) room.grid[1 * GRID_W + x] = TILE.EMPTY;

  const p1 = room.players.find((q) => q.id === 'p1'); // team 0
  const p2 = room.players.find((q) => q.id === 'p2'); // team 1 (enemy)
  const p3 = room.players.find((q) => q.id === 'p3'); // team 0 (ally)
  const p4 = room.players[3];
  p4.status = 'dead'; // keep bots out of test lane

  // 1. Chain reaction: p1 places bomb at (2,1), p3 places bomb at (3,1); fuse on bomb 1 detonates both!
  p1.x = 2.5; p1.y = 1.5; p1.power = 2; p1.mount = 'owl';
  p3.x = 3.5; p3.y = 1.5; p3.power = 2;
  Engine.placeBomb(room, p1);
  Engine.placeBomb(room, p3);
  assert.equal(room.bombs.length, 2);
  // Move p1 to (4.5, 1.5) (hit by bomb 2's splash!) and p2 far away first
  p1.x = 4.5; p1.y = 1.5;
  p3.x = 1.5; p3.y = 1.5; p3.invulnTimer = 5;
  p2.x = 13.5; p2.y = 11.5;
  room.bombs[0].fuse = 0.01;
  Engine.tick(room, Engine.DT);
  assert.equal(room.bombs.length, 0, 'chain reaction detonated both bombs simultaneously');
  assert.equal(p1.mount, null, 'Mount absorbed water splash hit');
  assert.equal(p1.status, 'alive', 'Wizard stays free after Mount save');

  // 2. Without Mount, splash traps wizard in Water Bubble; Ally rescues!
  room.splashes = [];
  p1.invulnTimer = 0;
  room.splashes.push({ x: 4, y: 1, kind: 'center', timer: 0.4, ownerId: 'p2', team: 1, isBoss: false });
  Engine.tick(room, Engine.DT);
  assert.equal(p1.status, 'trapped', 'Splash traps wizard in Water Bubble');
  // Ally p3 runs into trapped p1 -> Rescue!
  room.splashes = [];
  p3.x = 4.5; p3.y = 1.5;
  Engine.tick(room, Engine.DT);
  assert.equal(p1.status, 'alive', 'Same-team ally rescued trapped wizard');
  assert.equal(p3.rescues, 1);

  // 3. Needle self-escape
  p1.status = 'trapped'; p1.trapTimer = 4.0; p1.needles = 1; p1.invulnTimer = 0;
  p3.x = 1.5; p3.y = 1.5;
  Engine.setPlayerInput(room, 'p1', { needle: true });
  Engine.tick(room, Engine.DT);
  assert.equal(p1.status, 'alive', 'Needle freed trapped wizard');
  assert.equal(p1.needles, 0);

  // 4. Enemy touch pops trapped wizard for instant KO!
  p2.status = 'trapped'; p2.trapTimer = 4.0; p2.x = 5.5; p2.y = 1.5;
  p1.x = 5.4; p1.y = 1.5;
  Engine.tick(room, Engine.DT);
  assert.equal(p2.status, 'dead', 'Enemy touch popped trapped bubble for KO');
  assert.equal(p1.kills, 1);

  // 5. Magic Dart rescues ally (increments rescues) AND detonates a waiting bomb remotely!
  p4.status = 'alive'; p4.x = 13.5; p4.y = 11.5; room.status = 'playing';
  p3.status = 'trapped'; p3.trapTimer = 4.0; p3.x = 4.5; p3.y = 1.5;
  p1.x = 1.5; p1.y = 1.5; p1.dir = 'right'; p1.darts = 2; p1.dartCooldown = 0; p1.prevDartPressed = false;
  Engine.setPlayerInput(room, 'p1', { dart: true });
  for (let i = 0; i < 20; i++) Engine.tick(room, Engine.DT);
  assert.equal(p3.status, 'alive', 'Magic Dart rescued trapped teammate');
  assert.equal(p1.rescues, 1, 'Magic Dart ally rescue increments rescues counter');

  p3.x = 1.5; p3.y = 11.5;
  p1.x = 1.5; p1.y = 1.5; p1.dir = 'right'; p1.dartCooldown = 0; p1.prevDartPressed = false;
  Engine.setPlayerInput(room, 'p1', { dart: false });
  Engine.tick(room, Engine.DT);
  room.bombs.push({ id: 999, ownerId: 'p2', team: 1, x: 4.5, y: 1.5, vx: 0, vy: 0, power: 2, fuse: 2.5, passIds: new Set(), isBossBomb: false });
  Engine.setPlayerInput(room, 'p1', { dart: true });
  for (let i = 0; i < 25; i++) Engine.tick(room, Engine.DT);
  assert.equal(room.bombs.some((b) => b.id === 999), false, 'Magic Dart remotely detonated target bomb 999');
});

test('Kick Bomb sliding, Conveyor Belts, Floo Teleporter, Boss Basilisk defeat, and Sudden Death', () => {
  // 1. Real Hagrid Kick Bomb sliding (tryKickBomb) + Conveyor Belt on Map 2
  const r2 = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 1, seed: 12 });
  Engine.addLobbyPlayer(r2, { id: 'h', name: 'Hagrid', charId: 'hagrid' });
  Engine.startMatch(r2, { mode: 'ffa', mapIndex: 1 });
  r2.status = 'playing';
  const hagrid = r2.players.find((q) => q.id === 'h');
  assert.equal(hagrid.hasKick, true, 'Hagrid starts with Kick Bomb');
  // Clear row y=1 tiles 1..6 and drive Hagrid directly into bomb at (3,1) to exercise tryKickBomb()
  for (let x = 1; x <= 6; x++) r2.grid[1 * GRID_W + x] = TILE.EMPTY;
  hagrid.x = 2.4; hagrid.y = 1.5;
  const kickedBomb = { id: 499, ownerId: 'h', team: 0, x: 3.5, y: 1.5, vx: 0, vy: 0, power: 2, fuse: 2.5, passIds: new Set(), isBossBomb: false };
  r2.bombs.push(kickedBomb);
  Engine.setPlayerInput(r2, 'h', { right: true });
  for (let i = 0; i < 8; i++) Engine.tick(r2, Engine.DT);
  assert.ok(kickedBomb.vx > 0 && kickedBomb.x > 4.0, `Hagrid kicked bomb sliding right (vx=${kickedBomb.vx}, x=${kickedBomb.x.toFixed(2)})`);
  Engine.setPlayerInput(r2, 'h', {});

  // Place bomb on Conveyor Right (x=4, y=2 on full 15x13 Diagon Alley loop)
  const convBomb = { id: 500, ownerId: 'h', team: 0, x: 4.5, y: 2.5, vx: 0, vy: 0, power: 2, fuse: 2.5, passIds: new Set(), isBossBomb: false };
  r2.bombs.push(convBomb);
  Engine.tick(r2, Engine.DT);
  assert.ok(convBomb.vx > 0, 'Conveyor belt slides bomb right');

  // 2. Floo Fireplace Teleport on Map 3
  const r3 = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 2, seed: 13 });
  Engine.addLobbyPlayer(r3, { id: 'p1', name: 'Luna', charId: 'luna' });
  Engine.startMatch(r3, { mode: 'ffa', mapIndex: 2 });
  r3.status = 'playing';
  const luna = r3.players.find((q) => q.id === 'p1');
  const floo0 = MAPS[2].flooA[0];
  const floo1 = MAPS[2].flooA[1];
  luna.x = floo0.x + 0.5; luna.y = floo0.y + 0.5; luna.flooCooldown = 0;
  Engine.tick(r3, Engine.DT);
  assert.equal(Math.floor(luna.x), floo1.x, 'Floo fireplace teleported wizard X');
  assert.equal(Math.floor(luna.y), floo1.y, 'Floo fireplace teleported wizard Y');

  // 3. Boss Basilisk damage & Co-op Victory on Map 4
  const r4 = Engine.createBoomRoom({ mode: 'boss', mapIndex: 3, seed: 14 });
  Engine.addLobbyPlayer(r4, { id: 'p1', name: 'Harry', charId: 'harry' });
  Engine.startMatch(r4, { mode: 'boss', mapIndex: 3 });
  r4.status = 'playing';
  assert.ok(r4.boss && r4.boss.alive);
  r4.boss.hp = 1;
  r4.boss.hitCooldown = 0;
  r4.splashes.push({ x: Math.floor(r4.boss.x), y: Math.floor(r4.boss.y), kind: 'center', timer: 0.4, ownerId: 'p1', team: 0, isBoss: false });
  Engine.tick(r4, Engine.DT);
  assert.equal(r4.boss.alive, false, 'Final water splash defeats Basilisk Boss');
  assert.equal(r4.status, 'finished');

  // 4. Sudden Death falling stone block in FFA
  r2.timeLeft = 40;
  for (let i = 0; i < 90; i++) Engine.tick(r2, Engine.DT);
  assert.ok(Array.from(r2.grid).includes(TILE.SUDDEN), 'Sudden Death dropped indestructible castle stone blocks');
});

test('Online Boom Multiplayer HTTP + SSE integration (2 players: create, join, SSE stream, select, start, input, leave)', async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const post = async (urlPath, body) => {
    const res = await fetch(base + urlPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() };
  };

  try {
    const h = await (await fetch(base + '/api/health')).json();
    assert.equal(h.ok, true);
    assert.equal(h.game, 'hogwarts-boom-online');
    assert.equal(h.version, require('../package.json').version);

    const c = await post('/api/boom/create', { name: 'HostHarry', charId: 'harry', mode: 'team', mapIndex: 0, fillBots: true });
    assert.equal(c.status, 200);
    assert.equal(c.data.code.length, 6);

    const j = await post('/api/boom/join', { code: c.data.code, name: 'AllyHermione', charId: 'hermione' });
    assert.equal(j.status, 200);

    // Select character & team + verify server-side 4-Starter Lock (403 without storeToken -> 200 after signed /api/store/buy!)
    const selBlocked = await post('/api/boom/select', { code: c.data.code, id: j.data.id, token: j.data.token, charId: 'luna', team: 0 });
    assert.equal(selBlocked.status, 403, 'Locked wizard rejected by server without signed storeToken');
    const stSess = await post('/api/store/session', {});
    assert.equal(stSess.status, 200);
    const stTopup = await post('/api/store/topup', { packId: 'chest_1500', storeToken: stSess.data.storeToken });
    assert.equal(stTopup.status, 200);
    const stBuyLuna = await post('/api/store/buy', { kind: 'char', id: 'luna', storeToken: stTopup.data.storeToken });
    assert.equal(stBuyLuna.status, 200);
    const sel = await post('/api/boom/select', { code: c.data.code, id: j.data.id, token: j.data.token, charId: 'luna', team: 0, storeToken: stBuyLuna.data.storeToken });
    assert.equal(sel.status, 200);
    const forbidden = await post('/api/boom/settings', { code: c.data.code, id: j.data.id, token: j.data.token, mapIndex: 2 });
    assert.equal(forbidden.status, 403, 'non-host rejected from host-only /api/boom/settings');
    const set = await post('/api/boom/settings', { code: c.data.code, id: c.data.id, token: c.data.token, mode: 'team', mapIndex: 1 });
    assert.equal(set.status, 200);

    const roomsList = await (await fetch(base + '/api/boom/rooms')).json();
    assert.ok(roomsList.some((r) => r.code === c.data.code && r.mapIndex === 1), 'open room listed via /api/boom/rooms');

    const firstSse = await new Promise((resolve, reject) => {
      const req = http.get(
        `${base}/api/boom/events?code=${c.data.code}&id=${c.data.id}&token=${c.data.token}`,
        (res) => {
          let buf = '';
          res.on('data', (chunk) => {
            buf += chunk.toString('utf8');
            const m = buf.match(/data: (\{.*\})\n\n/);
            if (m) {
              req.destroy();
              resolve(JSON.parse(m[1]));
            }
          });
        }
      );
      req.on('error', reject);
      setTimeout(() => { req.destroy(); reject(new Error('SSE timeout')); }, 3000);
    });
    assert.equal(firstSse.code, c.data.code);
    assert.equal(firstSse.lobbyPlayers.length, 2);
    assert.equal(firstSse.lobbyPlayers.find((p) => p.id === j.data.id)?.charId, 'luna');

    const st = await post('/api/boom/start', { code: c.data.code, id: c.data.id, token: c.data.token });
    assert.equal(st.status, 200);
    assert.equal(st.data.status, 'countdown');

    // Verify BOTH human players spawned in room.players (no eviction mid-handshake/reconnect) + 2v2 balanced teams
    const activeRoom = boomRooms.get(c.data.code);
    assert.ok(activeRoom, 'active room retained after start');
    const humanInMatch = activeRoom.players.filter((p) => !p.isBot);
    assert.equal(humanInMatch.length, 2, 'both HostHarry and AllyHermione spawned as human players');
    assert.equal(activeRoom.players.filter((p) => p.team === 0).length, 2, 'balanced 2v2 team 0 count');
    assert.equal(activeRoom.players.filter((p) => p.team === 1).length, 2, 'balanced 2v2 team 1 count');

    const inpHost = await post('/api/boom/input', {
      code: c.data.code, id: c.data.id, token: c.data.token,
      input: { right: true, bomb: true }
    });
    assert.equal(inpHost.status, 200);
    const inpGuest = await post('/api/boom/input', {
      code: c.data.code, id: j.data.id, token: j.data.token,
      input: { left: true }
    });
    assert.equal(inpGuest.status, 200, 'guest input accepted cleanly even before SSE finishes handshaking');

    const backLobby = await post('/api/boom/lobby', { code: c.data.code, id: c.data.id, token: c.data.token });
    assert.equal(backLobby.status, 200);

    const leave1 = await post('/api/boom/leave', { code: c.data.code, id: c.data.id, token: c.data.token });
    assert.equal(leave1.status, 200, 'host leave succeeded');
    const leave2 = await post('/api/boom/leave', { code: c.data.code, id: j.data.id, token: j.data.token });
    assert.equal(leave2.status, 200, 'guest leave succeeded');
    assert.equal(boomRooms.has(c.data.code), false, 'empty room cleaned up');

    // Security & DoS hardening checks:
    // 1. Malformed percent-encoding URI must NOT crash server or throw UnhandledPromiseRejection
    const badUri1 = await fetch(base + '/src/%E0%A4%A');
    assert.equal(badUri1.status, 404, 'malformed /src URI handled safely with 404');
    const badUri2 = await fetch(base + '/shared/%');
    assert.equal(badUri2.status, 404, 'malformed /shared URI handled safely with 404');

    // 2. Prototype-key charId ('toString', 'constructor') safely rejected/fallback, startMatch spawns human cleanly
    assert.equal(Object.getPrototypeOf(CHAR_BY_ID), null, 'CHAR_BY_ID uses null prototype');
    const protoRoom = await post('/api/boom/create', { name: 'ProtoTester', charId: 'toString', mode: 'ffa', fillBots: true });
    assert.equal(protoRoom.status, 200);
    const createdChar = protoRoom.data.snapshot.lobbyPlayers[0].charId;
    assert.ok(Object.hasOwn(CHAR_BY_ID, createdChar), `charId 'toString' fell back to valid character (${createdChar})`);
    await post('/api/boom/select', { code: protoRoom.data.code, id: protoRoom.data.id, token: protoRoom.data.token, charId: 'constructor' });
    const protoStart = await post('/api/boom/start', { code: protoRoom.data.code, id: protoRoom.data.id, token: protoRoom.data.token });
    assert.equal(protoStart.status, 200, 'startMatch succeeds cleanly after prototype-key charId attempts');
    assert.ok(
      boomRooms.get(protoRoom.data.code)?.players.some((p) => p.id === protoRoom.data.id),
      'ProtoTester retained and spawned in match players'
    );
    // Clean up protoRoom before testing 35s orphan reaping (v17.0 reaps ALL 0-connected rooms after 30s!)
    const leaveProto = await post('/api/boom/leave', { code: protoRoom.data.code, id: protoRoom.data.id, token: protoRoom.data.token });
    assert.equal(leaveProto.status, 200, 'protoRoom leave succeeded');

    // 3. Orphaned room (created without ever opening SSE) is reaped cleanly after TTL
    const orphan = await post('/api/boom/create', { name: 'NeverSSE', charId: 'ron', mode: 'ffa' });
    assert.equal(orphan.status, 200);
    assert.equal(boomRooms.get(orphan.data.code).lobbyPlayers[0].connected, false, 'online player starts connected=false until SSE');
    const reaped = reapStaleRooms(Date.now() + 35000);
    assert.ok(reaped >= 1, 'reapStaleRooms reaped orphaned lobby room');
    assert.equal(boomRooms.has(orphan.data.code), false, 'orphaned room evicted from boomRooms');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test('Engine snapshot exposes additive bomb ownerCharId/sliding and Boss Raid telegraph fields', () => {
  const room = Engine.createBoomRoom({ mode: 'boss', mapIndex: 3, seed: 55 });
  Engine.addLobbyPlayer(room, { id: 'p1', name: 'Harry', charId: 'harry' });
  Engine.startMatch(room, { mode: 'boss', mapIndex: 3 });
  room.status = 'playing';

  const harry = room.players.find((q) => q.id === 'p1');
  assert.ok(Engine.placeBomb(room, harry), 'Harry placed bomb cleanly');
  const placed = room.bombs[0];
  assert.equal(placed.ownerCharId, 'harry', 'placeBomb attaches ownerCharId');

  // Stationary bomb: ownerCharId present, sliding omitted
  let snap = Engine.getSnapshot(room, false);
  const snapBomb = snap.bombs.find((b) => b.id === placed.id);
  assert.equal(snapBomb.ownerCharId, 'harry');
  assert.equal(Object.hasOwn(snapBomb, 'sliding'), false, 'stationary bomb omits sliding flag');

  // Sliding bomb: sliding === true attached
  placed.vx = 9.5;
  snap = Engine.getSnapshot(room, false);
  const slidingSnapBomb = snap.bombs.find((b) => b.id === placed.id);
  assert.equal(slidingSnapBomb.sliding, true, 'moving bomb sets sliding=true');

  // Boss Raid telegraph: false when attackTimer > 0.65, true when <= 0.65, false when dead
  room.boss.attackTimer = 1.5;
  assert.equal(Engine.getSnapshot(room, false).boss.telegraph, false, 'boss.telegraph is false while attackTimer > 0.65');
  room.boss.attackTimer = 0.65;
  assert.equal(Engine.getSnapshot(room, false).boss.telegraph, true, 'boss.telegraph is true at attackTimer <= 0.65');
  room.boss.attackTimer = 0.25;
  assert.equal(Engine.getSnapshot(room, false).boss.telegraph, true, 'boss.telegraph stays true just before attack');
  room.boss.alive = false;
  assert.equal(Engine.getSnapshot(room, false).boss.telegraph, false, 'defeated boss does not telegraph');
});

test('GET /assets/ serves real asset files with 200 and blocks path traversal with 404', async () => {
  const assetsDir = path.resolve(__dirname, '../boom/assets');
  const existingManifest = path.join(assetsDir, 'manifest.json');
  const hasRealManifest = fs.existsSync(existingManifest);
  const createdAssetsDir = !fs.existsSync(assetsDir);
  const probeName = hasRealManifest ? 'manifest.json' : '_test_manifest_probe.json';
  const probePath = path.join(assetsDir, probeName);

  if (!hasRealManifest) {
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(probePath, JSON.stringify({ version: '11.0.0', sprites: {} }), 'utf8');
  }

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const rawGetStatus = (rawPath) =>
    new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port, method: 'GET', path: rawPath }, (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode));
      });
      req.on('error', reject);
      req.end();
    });

  try {
    // 1. Valid asset file served with HTTP 200 and JSON content type
    const okRes = await fetch(`${base}/assets/${probeName}`);
    assert.equal(okRes.status, 200, `GET /assets/${probeName} returns 200`);
    assert.match(okRes.headers.get('content-type') || '', /application\/json/);
    const manifestJson = await okRes.json();
    assert.equal(typeof manifestJson, 'object');

    // 2. Non-existent asset returns 404
    const missingRes = await fetch(`${base}/assets/does-not-exist-5a.png`);
    assert.equal(missingRes.status, 404, 'missing asset returns 404');

    // 3. Path traversal (both raw and percent-encoded) blocked with 404
    assert.equal(await rawGetStatus('/assets/../../package.json'), 404, 'raw /assets/../../package.json blocked with 404');
    assert.equal(
      await rawGetStatus('/assets/%2e%2e/%2e%2e/package.json'),
      404,
      'percent-encoded /assets/%2e%2e/%2e%2e/package.json blocked with 404'
    );
    assert.equal(await rawGetStatus('/assets/%E0%A4%A'), 404, 'malformed /assets/ URI handled safely with 404');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (!hasRealManifest && fs.existsSync(probePath)) {
      fs.unlinkSync(probePath);
    }
    if (createdAssetsDir && fs.existsSync(assetsDir) && fs.readdirSync(assetsDir).length === 0) {
      fs.rmdirSync(assetsDir);
    }
  }
});

test('All 8 Hogwarts maps & 31x25 Mega arenas have 20 unique safe spawns (spacing >= 6, >= 3 open neighbors) & valid spiral', () => {
  assert.equal(MEGA_GRID_W, 31);
  assert.equal(MEGA_GRID_H, 25);
  assert.equal(MAX_ROYALE_PLAYERS, 20);
  assert.equal(MAPS.length, 8);
  assert.equal(WALL_CATALOG.length, 5);

  const expectedThemes = ['village', 'diagon', 'dungeon', 'greathall', 'hogsmeade', 'forest', 'stadium', 'maze'];
  MAPS.forEach((m, idx) => {
    assert.equal(m.theme, expectedThemes[idx], `Map ${idx} theme matches ${expectedThemes[idx]}`);
    assert.equal(m.isMega, idx >= 4, `Map ${idx} isMega flag`);
  });

  // Verify ALL 8 maps resolve cleanly to 31x25 Mega arenas with 20 safe spawns
  for (let idx = 0; idx < MAPS.length; idx++) {
    const layout = resolveMapLayout(idx, 'royale');
    assert.equal(layout.width, MEGA_GRID_W, `Map ${idx} mega width === 31`);
    assert.equal(layout.height, MEGA_GRID_H, `Map ${idx} mega height === 25`);
    assert.equal(layout.isMega, true);
    assert.equal(layout.baseGrid.length, MEGA_GRID_W * MEGA_GRID_H);
    assert.equal(layout.spawns.length, 20, `Map ${idx} has exactly 20 spawns`);

    const seen = new Set();
    for (let i = 0; i < layout.spawns.length; i++) {
      const sp = layout.spawns[i];
      const key = `${sp.x},${sp.y}`;
      assert.equal(seen.has(key), false, `Map ${idx} spawn (${key}) is unique`);
      seen.add(key);
      assert.ok(sp.x >= 0 && sp.x < MEGA_GRID_W && sp.y >= 0 && sp.y < MEGA_GRID_H);
      assert.equal(layout.baseGrid[sp.y * MEGA_GRID_W + sp.x], TILE.EMPTY, `Map ${idx} spawn (${key}) is EMPTY`);

      // Spacing >= 6 between every pair of spawns
      for (let j = i + 1; j < layout.spawns.length; j++) {
        const other = layout.spawns[j];
        const dist = Math.hypot(sp.x - other.x, sp.y - other.y);
        assert.ok(dist >= 6, `Map ${idx} spawn distance (${dist.toFixed(1)}) >= 6 between (${sp.x},${sp.y}) and (${other.x},${other.y})`);
      }

      // Every spawn must have >= 3 open adjacent walkable tiles!
      let openNeighbors = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = sp.x + dx;
        const ny = sp.y + dy;
        if (nx >= 0 && nx < MEGA_GRID_W && ny >= 0 && ny < MEGA_GRID_H) {
          const nt = layout.baseGrid[ny * MEGA_GRID_W + nx];
          if (!Engine.isSolidTile(nt)) openNeighbors++;
        }
      }
      assert.ok(openNeighbors >= 3, `Map ${idx} spawn (${key}) has >= 3 open adjacent tiles (got ${openNeighbors})`);
    }
  }

  // Verify signature tactical tiles on each themed Mega arena
  const hasTile = (layout, tile) => layout.baseGrid.includes(tile);
  const diagonMega = resolveMapLayout(1, 'royale');
  assert.ok(hasTile(diagonMega, TILE.EXPLOSIVE), 'Diagon Mega includes Weasley Explosive Barrels');
  assert.ok(hasTile(diagonMega, TILE.CONV_R), 'Diagon Mega includes Conveyor loop');

  const dungeonMega = resolveMapLayout(2, 'royale');
  assert.ok(hasTile(dungeonMega, TILE.REINFORCED), 'Dungeon Mega includes Reinforced 2-HP walls');
  assert.ok(hasTile(dungeonMega, TILE.MAGIC_WALL), 'Dungeon Mega includes Magic Crystal walls');
  assert.ok(dungeonMega.flooA.length >= 2 && dungeonMega.flooB.length >= 2, 'Dungeon Mega includes Floo A & B pairs');

  const hogsmeade = resolveMapLayout(4, 'ffa');
  assert.equal(hogsmeade.isMega, true, 'Native Mega map resolves to 31x25 even in FFA');
  assert.ok(hasTile(hogsmeade, TILE.ICE_WALL) && hasTile(hogsmeade, TILE.ICE_FLOOR), 'Hogsmeade has Ice Wall & Ice Floor');
  assert.ok(hasTile(hogsmeade, TILE.REINFORCED) && hasTile(hogsmeade, TILE.BUSH), 'Hogsmeade has Reinforced walls & Pine bushes');

  const forest = resolveMapLayout(5, 'ffa');
  assert.ok(hasTile(forest, TILE.BUSH) && hasTile(forest, TILE.MAGIC_WALL), 'Forbidden Forest has Bushes & Magic Walls');
  assert.ok(hasTile(forest, TILE.REINFORCED) && hasTile(forest, TILE.EXPLOSIVE), 'Forbidden Forest has Reinforced & Explosive barrels');

  const stadium = resolveMapLayout(6, 'ffa');
  assert.ok(hasTile(stadium, TILE.BUMPER) && hasTile(stadium, TILE.EXPLOSIVE), 'Quidditch Stadium has Bumpers & Explosive barrels');
  assert.ok(hasTile(stadium, TILE.CONV_R), 'Quidditch Stadium has Conveyor tracks');

  const maze = resolveMapLayout(7, 'ffa');
  assert.ok(hasTile(maze, TILE.MAGIC_WALL) && hasTile(maze, TILE.REINFORCED) && hasTile(maze, TILE.EXPLOSIVE), 'Triwizard Maze has Magic, Reinforced & Explosive tiles');
  assert.ok(maze.flooA.length >= 2 && maze.flooB.length >= 2, 'Triwizard Maze has Floo A & B teleport portals');

  // Verify buildSuddenDeathSpiral(31, 25) covers all 775 tiles uniquely inward to the center strip (y=12)
  const spiral = buildSuddenDeathSpiral(MEGA_GRID_W, MEGA_GRID_H);
  assert.equal(spiral.length, MEGA_GRID_W * MEGA_GRID_H);
  assert.deepEqual(spiral[0], { x: 0, y: 0 });
  assert.deepEqual(spiral[spiral.length - 1], { x: 18, y: 12 });
  assert.ok(spiral.slice(-7).some((p) => p.x === 15 && p.y === 12), 'Exact arena center (15,12) sits in the final inner Sudden Death strip');
  assert.equal(new Set(spiral.map((p) => `${p.x},${p.y}`)).size, MEGA_GRID_W * MEGA_GRID_H);
});

test('All 5 tactical wall mechanics: Reinforced 2HP+100% drop, Explosive chain, Ice Wall->Floor boost, Magic Wall pierce, Bumper 180 bounce', () => {
  // Helper: clear a wide test strip on rows y=1..5 in a 15x13 room, keeping one idle opponent alive so match stays playing
  const makeLab = (seed = 42) => {
    const room = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed });
    Engine.addLobbyPlayer(room, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.addLobbyPlayer(room, { id: 'p2', name: 'Draco', charId: 'draco' });
    Engine.startMatch(room, { mode: 'ffa', mapIndex: 0 });
    room.status = 'playing';
    for (const q of room.players) {
      if (q.id !== 'p1' && q.id !== 'p2') q.status = 'dead';
    }
    for (let y = 1; y <= 5; y++) {
      for (let x = 1; x <= 13; x++) {
        room.grid[y * room.gridW + x] = TILE.EMPTY;
      }
    }
    const p1 = room.players.find((q) => q.id === 'p1');
    const p2 = room.players.find((q) => q.id === 'p2');
    p1.x = 1.5; p1.y = 5.5; p1.invulnTimer = 30;
    p2.x = 14.5; p2.y = 12.5; p2.invulnTimer = 30;
    return { room, p1, p2 };
  };

  // 1. REINFORCED (2 HP): Hit 1 -> REINFORCED_CRACKED + wall_crack + stops blast; Hit 2 -> EMPTY + 100% item drop!
  {
    const { room } = makeLab(101);
    room.grid[2 * room.gridW + 5] = TILE.REINFORCED;
    room.grid[2 * room.gridW + 6] = TILE.SOFT; // Behind reinforced wall — must survive hit 1!
    room.bombs.push({ id: 1, ownerId: 'p1', team: 0, x: 4.5, y: 2.5, vx: 0, vy: 0, power: 4, fuse: 0.01, passIds: new Set(), isBossBomb: false });
    room.events = [];
    Engine.tick(room, Engine.DT);
    assert.equal(room.grid[2 * room.gridW + 5], TILE.REINFORCED_CRACKED, '1st blast cracks REINFORCED -> REINFORCED_CRACKED');
    assert.equal(room.grid[2 * room.gridW + 6], TILE.SOFT, 'REINFORCED blocks splash from passing through');
    assert.ok(room.events.some((e) => e.type === 'wall_crack' && e.kind === 'wall_crack'), 'wall_crack event emitted');
    assert.equal(room.items.length, 0, 'No item dropped on 1st hit');

    // 2nd hit breaks REINFORCED_CRACKED -> EMPTY + 100% item drop!
    room.splashes = [];
    room.events = [];
    room.bombs.push({ id: 2, ownerId: 'p1', team: 0, x: 4.5, y: 2.5, vx: 0, vy: 0, power: 2, fuse: 0.01, passIds: new Set(), isBossBomb: false });
    Engine.tick(room, Engine.DT);
    assert.equal(room.grid[2 * room.gridW + 5], TILE.EMPTY, '2nd blast breaks REINFORCED_CRACKED -> EMPTY');
    assert.ok(room.events.some((e) => e.kind === 'block_break' && e.type === 'break_block'), 'break_block/block_break event emitted');
    assert.equal(room.items.filter((it) => Math.floor(it.x) === 5 && Math.floor(it.y) === 2).length, 1, 'REINFORCED guarantees 100% item drop');
  }

  // 2. EXPLOSIVE: Chain cross-explosion range 3 + infinite-loop safety on adjacent barrels
  {
    const { room } = makeLab(102);
    room.grid[2 * room.gridW + 4] = TILE.EXPLOSIVE;
    room.grid[2 * room.gridW + 7] = TILE.EXPLOSIVE; // 3 tiles east of barrel 1
    room.grid[3 * room.gridW + 4] = TILE.EXPLOSIVE; // Adjacent south of barrel 1 (tests loop safety!)
    room.grid[2 * room.gridW + 10] = TILE.SOFT;     // 3 tiles east of barrel 2 — destroyed by chain!
    room.events = [];
    room.bombs.push({ id: 10, ownerId: 'p1', team: 0, x: 3.5, y: 2.5, vx: 0, vy: 0, power: 2, fuse: 0.01, passIds: new Set(), isBossBomb: false });
    Engine.tick(room, Engine.DT);
    assert.equal(room.grid[2 * room.gridW + 4], TILE.EMPTY, 'Barrel 1 exploded');
    assert.equal(room.grid[2 * room.gridW + 7], TILE.EMPTY, 'Barrel 2 chain-exploded 3 tiles away');
    assert.equal(room.grid[3 * room.gridW + 4], TILE.EMPTY, 'Adjacent Barrel 3 chain-exploded without infinite loop');
    assert.equal(room.grid[2 * room.gridW + 10], TILE.EMPTY, 'Target SOFT block 3 tiles past Barrel 2 destroyed by chain');
    const barrelEvents = room.events.filter((e) => e.type === 'barrel_boom');
    assert.equal(barrelEvents.length, 3, 'All 3 explosive barrels emitted barrel_boom');
  }

  // 3. ICE_WALL -> ICE_FLOOR + Player +24% speed boost & Sliding Bomb +30% speed boost
  {
    const { room, p1 } = makeLab(103);
    room.grid[2 * room.gridW + 5] = TILE.ICE_WALL;
    room.events = [];
    room.bombs.push({ id: 20, ownerId: 'p1', team: 0, x: 4.5, y: 2.5, vx: 0, vy: 0, power: 2, fuse: 0.01, passIds: new Set(), isBossBomb: false });
    Engine.tick(room, Engine.DT);
    assert.equal(room.grid[2 * room.gridW + 5], TILE.ICE_FLOOR, 'ICE_WALL melted into ICE_FLOOR');
    assert.ok(room.events.some((e) => e.type === 'ice_melt'), 'ice_melt event emitted');

    // Measure player speed on EMPTY vs ICE_FLOOR
    room.splashes = [];
    p1.x = 2.5; p1.y = 3.5;
    Engine.setPlayerInput(room, 'p1', { right: true });
    for (let i = 0; i < 15; i++) Engine.tick(room, Engine.DT);
    const normalDist = p1.x - 2.5;

    for (let x = 2; x <= 10; x++) room.grid[3 * room.gridW + x] = TILE.ICE_FLOOR;
    p1.x = 2.5; p1.y = 3.5;
    for (let i = 0; i < 15; i++) Engine.tick(room, Engine.DT);
    const iceDist = p1.x - 2.5;
    const playerRatio = iceDist / normalDist;
    assert.ok(playerRatio > 1.21 && playerRatio < 1.27, `Player on ICE_FLOOR moves ~24% faster (ratio=${playerRatio.toFixed(3)})`);

    // Measure sliding bomb speed on EMPTY vs ICE_FLOOR
    Engine.setPlayerInput(room, 'p1', {});
    p1.x = 1.5; p1.y = 5.5;
    const bNorm = { id: 21, ownerId: 'p1', team: 0, x: 2.5, y: 4.5, vx: 9.5, vy: 0, power: 2, fuse: 5, passIds: new Set(), isBossBomb: false };
    const bIce = { id: 22, ownerId: 'p1', team: 0, x: 2.5, y: 3.5, vx: 9.5, vy: 0, power: 2, fuse: 5, passIds: new Set(), isBossBomb: false };
    room.bombs.push(bNorm, bIce);
    for (let i = 0; i < 10; i++) Engine.tick(room, Engine.DT);
    const bombRatio = (bIce.x - 2.5) / (bNorm.x - 2.5);
    assert.ok(bombRatio > 1.27 && bombRatio < 1.33, `Sliding bomb on ICE_FLOOR moves ~30% faster (ratio=${bombRatio.toFixed(3)})`);
  }

  // 4. MAGIC_WALL: Blocks wizard & sliding bomb, but lets water splash PASS STRAIGHT THROUGH!
  {
    const { room, p1 } = makeLab(104);
    room.grid[2 * room.gridW + 5] = TILE.MAGIC_WALL;
    room.grid[2 * room.gridW + 6] = TILE.SOFT; // Behind magic wall — SHOULD be destroyed!

    // Wizard cannot walk through MAGIC_WALL
    p1.x = 4.5; p1.y = 2.5;
    Engine.setPlayerInput(room, 'p1', { right: true });
    for (let i = 0; i < 15; i++) Engine.tick(room, Engine.DT);
    assert.ok(p1.x < 5.0, `MAGIC_WALL blocked wizard (x=${p1.x.toFixed(2)})`);
    Engine.setPlayerInput(room, 'p1', {});
    p1.x = 1.5; p1.y = 5.5;

    // Bomb blast passes straight through MAGIC_WALL and breaks SOFT behind it!
    room.events = [];
    room.bombs.push({ id: 30, ownerId: 'p1', team: 0, x: 4.5, y: 2.5, vx: 0, vy: 0, power: 3, fuse: 0.01, passIds: new Set(), isBossBomb: false });
    Engine.tick(room, Engine.DT);
    assert.equal(room.grid[2 * room.gridW + 5], TILE.MAGIC_WALL, 'MAGIC_WALL stays intact');
    assert.equal(room.grid[2 * room.gridW + 6], TILE.EMPTY, 'Water splash pierced MAGIC_WALL and destroyed SOFT behind it');
    assert.ok(room.events.some((e) => e.type === 'magic_pass'), 'magic_pass event emitted');
  }

  // 5. BUMPER: Immortal, blocks splash, bounces sliding bomb & dart 180 degrees up to 4 times!
  {
    const { room, p1 } = makeLab(105);
    room.grid[2 * room.gridW + 2] = TILE.BUMPER;
    room.grid[2 * room.gridW + 5] = TILE.BUMPER;
    room.grid[2 * room.gridW + 6] = TILE.SOFT; // Behind bumper — must survive splash!

    // Splash stops at bumper and bumper survives
    room.bombs.push({ id: 40, ownerId: 'p1', team: 0, x: 4.5, y: 2.5, vx: 0, vy: 0, power: 3, fuse: 0.01, passIds: new Set(), isBossBomb: false });
    Engine.tick(room, Engine.DT);
    assert.equal(room.grid[2 * room.gridW + 5], TILE.BUMPER, 'BUMPER is indestructible');
    assert.equal(room.grid[2 * room.gridW + 6], TILE.SOFT, 'BUMPER stops water splash');

    // Sliding bomb bounces 180° back and forth between bumpers (2,2) and (5,2) max 4 times then stops!
    room.splashes = [];
    room.events = [];
    const pingBomb = { id: 41, ownerId: 'p1', team: 0, x: 3.5, y: 2.5, vx: 9.5, vy: 0, bounces: 0, power: 2, fuse: 10, passIds: new Set(), isBossBomb: false };
    room.bombs.push(pingBomb);
    for (let i = 0; i < 120; i++) Engine.tick(room, Engine.DT);
    assert.equal(pingBomb.bounces, 4, 'Sliding bomb bounced exactly 4 times off BUMPER');
    assert.equal(pingBomb.vx, 0, 'Sliding bomb stopped cleanly after 4th bounce');
    const bombBounces = room.events.filter((e) => e.type === 'bumper_bounce' && e.entity === 'bomb');
    assert.equal(bombBounces.length, 4, '4 bumper_bounce events emitted for bomb');

    // Magic Dart bounces 180° off BUMPER max 4 times then disappears on 5th hit!
    room.bombs = [];
    room.events = [];
    p1.x = 3.5; p1.y = 2.5; p1.dir = 'right'; p1.darts = 1; p1.dartCooldown = 0; p1.prevDartPressed = false;
    Engine.setPlayerInput(room, 'p1', { dart: true });
    Engine.tick(room, Engine.DT);
    Engine.setPlayerInput(room, 'p1', {});
    p1.x = 1.5; p1.y = 5.5;
    for (let i = 0; i < 90; i++) Engine.tick(room, Engine.DT);
    assert.equal(room.darts.length, 0, 'Dart removed cleanly after exceeding 4 bumper bounces');
    const dartBounces = room.events.filter((e) => e.type === 'bumper_bounce' && e.entity === 'dart');
    assert.equal(dartBounces.length, 4, '4 bumper_bounce events emitted for dart');
  }
});

test('Battle Royale 20-player simulation (31x25), 10v10 Mega Team, Sudden Death 3-drop waves & < 0.6ms/tick performance', () => {
  // 1. 20-player Royale on Hogsmeade (Map 4)
  const royale = Engine.createBoomRoom({ mode: 'royale', mapIndex: 4, seed: 2026 });
  Engine.addLobbyPlayer(royale, { id: 'human_1', name: 'Harry', charId: 'harry' });
  Engine.startMatch(royale, { mode: 'royale', mapIndex: 4 });
  assert.equal(royale.gridW, 31);
  assert.equal(royale.gridH, 25);
  assert.equal(royale.isMega, true);
  assert.equal(royale.players.length, 20, 'Royale fills exactly 20 wizards');
  assert.equal(royale.timeLeft, 180, 'Royale round duration is 180s');

  const initSnap = Engine.getSnapshot(royale, false);
  assert.equal(initSnap.gridW, 31);
  assert.equal(initSnap.gridH, 25);
  assert.equal(initSnap.isMega, true);
  assert.equal(initSnap.maxPlayers, 20);
  assert.equal(initSnap.totalPlayers, 20);
  assert.equal(initSnap.aliveCount, 20);

  // Switch straight into active 20P gameplay and benchmark 600 ticks (10 seconds of intense 20-player combat)
  royale.status = 'playing';
  // Warm up JIT for 60 ticks before measuring steady-state tick time
  for (let i = 0; i < 60; i++) Engine.tick(royale, Engine.DT);
  const benchTicks = 600;
  const t0 = performance.now();
  for (let i = 0; i < benchTicks && royale.status === 'playing'; i++) {
    Engine.tick(royale, Engine.DT);
  }
  const elapsedMs = performance.now() - t0;
  const avgMsPerTick = elapsedMs / benchTicks;
  assert.ok(avgMsPerTick < 0.6, `20-player Royale 31x25 tick performance ${avgMsPerTick.toFixed(3)}ms/tick (< 0.6ms budget)`);

  // Verify Sudden Death on 31x25 starts at <= 60s and drops 3 blocks per wave
  const sdRoom = Engine.createBoomRoom({ mode: 'royale', mapIndex: 0, seed: 77 });
  Engine.startMatch(sdRoom, { mode: 'royale', mapIndex: 0 });
  sdRoom.status = 'playing';
  sdRoom.timeLeft = 60;
  sdRoom.suddenTimer = 0;
  Engine.tick(sdRoom, Engine.DT);
  assert.equal(sdRoom.fallingBlocks.length, 3, 'Mega 31x25 Sudden Death queues 3 blocks per wave at <= 60s');
  assert.equal(Engine.getSnapshot(sdRoom, false).suddenDeath, true);

  // Finish the full 20-player Royale match cleanly!
  let safetyTicks = 0;
  while (sdRoom.status !== 'finished' && safetyTicks < 60 * 190) {
    Engine.tick(sdRoom, Engine.DT);
    safetyTicks++;
  }
  assert.equal(sdRoom.status, 'finished', '20-player Royale match finishes cleanly');
  assert.ok(sdRoom.winnerText.length > 0);

  // 2. 10v10 Team mode on Mega Map 7 (Triwizard Maze)
  const megaTeam = Engine.createBoomRoom({ mode: 'team', mapIndex: 7, seed: 99 });
  Engine.startMatch(megaTeam, { mode: 'team', mapIndex: 7 });
  assert.equal(megaTeam.players.length, 20, 'Mega Team mode fills 20 players (10v10)');
  assert.equal(megaTeam.players.filter((p) => p.team === 0).length, 10, 'Team 0 has 10 players');
  assert.equal(megaTeam.players.filter((p) => p.team === 1).length, 10, 'Team 1 has 10 players');
});

test('Online Server supports 20-player Royale rooms, Mega map 20P capacity & dynamic settings switching', async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const post = async (urlPath, body) => {
    const res = await fetch(base + urlPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() };
  };

  try {
    // /api/boom/maps exposes all 8 maps
    const mapsRes = await (await fetch(base + '/api/boom/maps')).json();
    assert.equal(mapsRes.length, 8, '/api/boom/maps returns all 8 Hogwarts maps');
    assert.equal(mapsRes[4].isMega, true);
    assert.equal(mapsRes[4].maxPlayers, 20);

    // 1. Create a 20-player Royale room
    const created = await post('/api/boom/create', { name: 'RoyaleHost', charId: 'harry', mode: 'royale', mapIndex: 4, fillBots: true });
    assert.equal(created.status, 200);
    assert.equal(created.data.mode, 'royale');
    assert.equal(created.data.maxPlayers, 20);
    assert.equal(created.data.snapshot.maxPlayers, 20);
    assert.equal(created.data.snapshot.gridW, 31);
    assert.equal(created.data.snapshot.gridH, 25);
    assert.equal(created.data.snapshot.isMega, true);

    const openRooms = await (await fetch(base + '/api/boom/rooms')).json();
    const listed = openRooms.find((r) => r.code === created.data.code);
    assert.ok(listed && listed.maxPlayers === 20 && listed.mode === 'royale', 'Royale room listed with maxPlayers === 20');

    // Join 5 more human players (total 6 humans > classic 4-player cap!)
    const guests = [];
    for (let i = 2; i <= 6; i++) {
      const joined = await post('/api/boom/join', { code: created.data.code, name: `Wizard${i}` });
      assert.equal(joined.status, 200, `Human #${i} joined 20P Royale room`);
      assert.equal(joined.data.maxPlayers, 20);
      guests.push(joined.data);
    }

    const started = await post('/api/boom/start', { code: created.data.code, id: created.data.id, token: created.data.token });
    assert.equal(started.status, 200);
    assert.equal(started.data.snapshot.totalPlayers, 20, 'Royale match spawned 6 humans + 14 bots = 20 players');
    assert.equal(started.data.snapshot.players.filter((p) => !p.isBot).length, 6, 'All 6 human players spawned');

    // Clean up Royale room
    for (const g of guests) {
      await post('/api/boom/leave', { code: created.data.code, id: g.id, token: g.token });
    }
    await post('/api/boom/leave', { code: created.data.code, id: created.data.id, token: created.data.token });
    assert.equal(boomRooms.has(created.data.code), false);

    // 2. Classic room can toggle to Royale / Mega map via /api/boom/settings and back to 4P classic cap
    const classic = await post('/api/boom/create', { name: 'ClassicHost', charId: 'ron', mode: 'ffa', mapIndex: 0 });
    assert.equal(classic.data.maxPlayers, 4);
    const toRoyale = await post('/api/boom/settings', {
      code: classic.data.code, id: classic.data.id, token: classic.data.token, mode: 'royale', mapIndex: 1
    });
    assert.equal(toRoyale.status, 200);
    assert.equal(toRoyale.data.maxPlayers, 20);
    assert.equal(boomRooms.get(classic.data.code).gridW, 31);

    // Switch back to classic 4P map and verify 5th join is rejected with 409
    await post('/api/boom/settings', {
      code: classic.data.code, id: classic.data.id, token: classic.data.token, mode: 'ffa', mapIndex: 0
    });
    const cGuests = [];
    for (let i = 2; i <= 4; i++) {
      const j = await post('/api/boom/join', { code: classic.data.code, name: `Classic${i}` });
      assert.equal(j.status, 200);
      cGuests.push(j.data);
    }
    const fifth = await post('/api/boom/join', { code: classic.data.code, name: 'Classic5' });
    assert.equal(fifth.status, 409, '5th player rejected on classic 4-player room');

    for (const g of cGuests) {
      await post('/api/boom/leave', { code: classic.data.code, id: g.id, token: g.token });
    }
    await post('/api/boom/leave', { code: classic.data.code, id: classic.data.id, token: classic.data.token });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test('Regression P0: Floo refuses SUDDEN/solid destination & grants passIds on bomb at destination; Dungeon Classic Floo B unobstructed', () => {
  // 1. Dungeon Classic Floo B (1,6) & (13,6) have unobstructed EMPTY tiles directly below (1,7)/(13,7) and above (1,5)/(13,5)
  const dungeon = MAPS[2];
  assert.equal(dungeon.baseGrid[6 * GRID_W + 1], TILE.FLOO_B);
  assert.equal(dungeon.baseGrid[6 * GRID_W + 13], TILE.FLOO_B);
  assert.equal(dungeon.baseGrid[7 * GRID_W + 1], TILE.EMPTY, 'Tile (1,7) below Floo B is EMPTY (no pillar overhang)');
  assert.equal(dungeon.baseGrid[7 * GRID_W + 13], TILE.EMPTY, 'Tile (13,7) below Floo B is EMPTY (no pillar overhang)');
  assert.equal(dungeon.baseGrid[5 * GRID_W + 1], TILE.EMPTY, 'Tile (1,5) above Floo B is symmetrically EMPTY');
  assert.equal(dungeon.baseGrid[5 * GRID_W + 13], TILE.EMPTY, 'Tile (13,5) above Floo B is symmetrically EMPTY');

  // 2. Floo must NOT teleport into a destination overwritten by TILE.SUDDEN
  const room = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 2, seed: 301 });
  Engine.addLobbyPlayer(room, { id: 'p1', name: 'Harry', charId: 'harry' });
  Engine.addLobbyPlayer(room, { id: 'p2', name: 'Draco', charId: 'draco' });
  Engine.startMatch(room, { mode: 'ffa', mapIndex: 2 });
  room.status = 'playing';
  for (const q of room.players) {
    if (q.id !== 'p1' && q.id !== 'p2') q.status = 'dead';
  }
  const p1 = room.players.find((q) => q.id === 'p1');
  const f0 = room.flooA[0]; // (7, 0)
  const f1 = room.flooA[1]; // (7, 12)
  room.grid[f0.y * room.gridW + f0.x] = TILE.SUDDEN;
  p1.x = f1.x + 0.5;
  p1.y = f1.y + 0.5;
  p1.flooCooldown = 0;
  Engine.tick(room, Engine.DT);
  assert.equal(Math.floor(p1.x), f1.x, 'Wizard did not teleport into TILE.SUDDEN X');
  assert.equal(Math.floor(p1.y), f1.y, 'Wizard did not teleport into TILE.SUDDEN Y');

  // 3. Floo onto a destination with a waiting bomb grants passIds so wizard can walk off immediately!
  room.grid[f0.y * room.gridW + f0.x] = TILE.FLOO_A;
  room.grid[f0.y * room.gridW + (f0.x + 1)] = TILE.EMPTY;
  const destBomb = {
    id: 777, ownerId: 'p2', team: 1, x: f0.x + 0.5, y: f0.y + 0.5,
    vx: 0, vy: 0, bounces: 0, power: 2, fuse: 5, passIds: new Set(), isBossBomb: false
  };
  room.bombs.push(destBomb);
  p1.x = f1.x + 0.5;
  p1.y = f1.y + 0.5;
  p1.flooCooldown = 0;
  Engine.tick(room, Engine.DT);
  assert.equal(Math.floor(p1.x), f0.x);
  assert.equal(Math.floor(p1.y), f0.y);
  assert.equal(destBomb.passIds.has(p1.id), true, 'Floo teleport granted passIds for bomb at destination');
  const startX = p1.x;
  Engine.setPlayerInput(room, 'p1', { right: true });
  for (let i = 0; i < 12; i++) Engine.tick(room, Engine.DT);
  assert.ok(p1.x > startX + 0.5, `Wizard walked cleanly off destination bomb (x=${p1.x.toFixed(2)})`);
});

test('Regression P0 & P1 (Bot AI): no dist===0 item ping-pong loop & hasSafeEscapeAfterPlacing accounts for 3-tile EXPLOSIVE chains', () => {
  // 1. Off-center bot on an item tile (dist===0, > 0.58 radius) picks up item cleanly without ping-ponging
  const rItem = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 401 });
  Engine.startMatch(rItem, { mode: 'ffa', mapIndex: 0 });
  rItem.status = 'playing';
  for (let i = 2; i < rItem.players.length; i++) rItem.players[i].status = 'dead';
  for (let y = 2; y <= 4; y++) {
    for (let x = 0; x <= 3; x++) rItem.grid[y * rItem.gridW + x] = TILE.EMPTY;
  }
  const bot = rItem.players[0];
  const opp = rItem.players[1];
  opp.x = 14.5; opp.y = 12.5;
  bot.x = 0.9885;
  bot.y = 3.0304;
  rItem.items.push({ id: 901, kind: 'speed', x: 0.5, y: 3.5, grace: 0 });
  for (let i = 0; i < 20; i++) Engine.tick(rItem, Engine.DT);
  assert.equal(rItem.items.some((it) => it.id === 901), false, 'Bot centered on tile and picked up item without ping-ponging');

  // 2. Boss Raid on Hogsmeade (seed 9004) & Triwizard Maze (seed 9007): bots do NOT get stuck at 0/12 Boss damage
  for (const [mapIdx, seed] of [[4, 9004], [7, 9007]]) {
    const rb = Engine.createBoomRoom({ mode: 'boss', mapIndex: mapIdx, seed });
    Engine.startMatch(rb, { mode: 'boss', mapIndex: mapIdx });
    rb.status = 'playing';
    for (let i = 0; i < 60 * 60 && rb.status === 'playing'; i++) {
      Engine.tick(rb, Engine.DT);
    }
    assert.ok(rb.boss.hp < rb.boss.maxHp, `Boss Raid map ${mapIdx} seed ${seed} bots actively damaged Boss (hp=${rb.boss.hp}/${rb.boss.maxHp})`);
  }

  // 3. L-pocket next to an EXPLOSIVE barrel: bot must NOT place a suicidal bomb whose barrel chain covers the only escape!
  const rTrap = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 402 });
  Engine.startMatch(rTrap, { mode: 'ffa', mapIndex: 0 });
  rTrap.status = 'playing';
  for (let i = 2; i < rTrap.players.length; i++) rTrap.players[i].status = 'dead';
  rTrap.grid.fill(TILE.SOLID);
  // Carve tight L-pocket: (3,3) bot, (3,4) and (4,4) escape tiles, (4,3) EXPLOSIVE barrel whose 3-tile blast reaches (4,4)!
  rTrap.grid[3 * rTrap.gridW + 3] = TILE.EMPTY;
  rTrap.grid[4 * rTrap.gridW + 3] = TILE.EMPTY;
  rTrap.grid[4 * rTrap.gridW + 4] = TILE.EMPTY;
  rTrap.grid[3 * rTrap.gridW + 4] = TILE.EXPLOSIVE;
  rTrap.grid[12 * rTrap.gridW + 14] = TILE.EMPTY;
  const b0 = rTrap.players[0];
  const b1 = rTrap.players[1];
  b0.x = 3.5; b0.y = 3.5; b0.power = 2;
  b1.x = 14.5; b1.y = 12.5;
  for (let i = 0; i < 30; i++) Engine.tick(rTrap, Engine.DT);
  assert.equal(rTrap.bombs.filter((b) => b.ownerId === b0.id).length, 0, 'Bot refused suicidal bomb next to EXPLOSIVE barrel');
  assert.equal(b0.status, 'alive', 'Bot stayed alive without blowing itself up');
});

test('Regression P1: MAGIC_WALL dart pass, Boss 5x5 clears SOLID, Conveyor passive push & bomb corners, trappedBy KO credit, REINFORCED 1HP/tick', () => {
  // 1. MAGIC_WALL allows Magic Dart [Q] through + emits magic_pass and pops enemy behind it!
  {
    const room = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 501 });
    Engine.addLobbyPlayer(room, { id: 'p1', name: 'Luna', charId: 'luna' });
    Engine.addLobbyPlayer(room, { id: 'p2', name: 'Draco', charId: 'draco' });
    Engine.startMatch(room, { mode: 'ffa', mapIndex: 0 });
    room.status = 'playing';
    for (const q of room.players) { if (q.id !== 'p1' && q.id !== 'p2') q.status = 'dead'; }
    for (let x = 2; x <= 9; x++) room.grid[5 * room.gridW + x] = TILE.EMPTY;
    room.grid[5 * room.gridW + 5] = TILE.MAGIC_WALL;

    const p1 = room.players.find((q) => q.id === 'p1');
    const p2 = room.players.find((q) => q.id === 'p2');
    p1.x = 3.5; p1.y = 5.5; p1.dir = 'right'; p1.darts = 1; p1.dartCooldown = 0;
    p2.x = 7.5; p2.y = 5.5; p2.status = 'trapped'; p2.trapTimer = 4.5;
    room.events = [];
    Engine.setPlayerInput(room, 'p1', { dart: true });
    Engine.tick(room, Engine.DT);
    Engine.setPlayerInput(room, 'p1', {});
    for (let i = 0; i < 40; i++) Engine.tick(room, Engine.DT);
    assert.equal(room.grid[5 * room.gridW + 5], TILE.MAGIC_WALL, 'MAGIC_WALL stays intact after dart pass');
    assert.equal(p2.status, 'dead', 'Magic Dart pierced MAGIC_WALL and popped trapped enemy');
    assert.equal(p1.kills, 1, 'Magic Dart kill credited to shooter');
    const magicPassEvs = room.events.filter((e) => e.kind === 'magic_pass' && e.entity === 'dart');
    assert.equal(magicPassEvs.length, 1, 'Dart emitted exactly 1 magic_pass event crossing MAGIC_WALL');
  }

  // 2. Boss Raid clears TILE.SOLID inside 5x5 around bossSpawn across ALL 8 maps (Classic & Mega), preserving outer border!
  for (let mapIdx = 0; mapIdx < MAPS.length; mapIdx++) {
    const rb = Engine.createBoomRoom({ mode: 'boss', mapIndex: mapIdx, seed: 510 + mapIdx });
    Engine.startMatch(rb, { mode: 'boss', mapIndex: mapIdx });
    const bs = rb.bossSpawn;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const tx = bs.x + dx;
        const ty = bs.y + dy;
        if (tx > 0 && tx < rb.gridW - 1 && ty > 0 && ty < rb.gridH - 1) {
          assert.equal(rb.grid[ty * rb.gridW + tx], TILE.EMPTY, `Boss map ${mapIdx} cleared (${tx},${ty}) inside 5x5`);
        }
      }
    }
    assert.equal(Engine.getRoomMaxPlayers(rb), 4, `Boss map ${mapIdx} always enforces maxPlayers === 4`);
    assert.equal(rb.players.length, 4, `Boss map ${mapIdx} spawns exactly 4 wizards`);
  }

  // 3. Conveyor passive push preserves dir/moving/walkPhase & never auto-kicks bombs; sliding bombs turn all 4 corners cleanly!
  {
    const rConv = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 1, seed: 520 });
    Engine.addLobbyPlayer(rConv, { id: 'h', name: 'Hagrid', charId: 'hagrid' });
    Engine.addLobbyPlayer(rConv, { id: 'd', name: 'Draco', charId: 'draco' });
    Engine.startMatch(rConv, { mode: 'ffa', mapIndex: 1 });
    rConv.status = 'playing';
    for (const q of rConv.players) { if (q.id !== 'h' && q.id !== 'd') q.status = 'dead'; }
    const hagrid = rConv.players.find((q) => q.id === 'h');
    const draco = rConv.players.find((q) => q.id === 'd');
    draco.x = 14.5; draco.y = 12.5;

    // 3a. Walking LEFT on CONV_R moves left AND keeps dir === 'left'
    hagrid.x = 6.5; hagrid.y = 2.5; hagrid.dir = 'left';
    Engine.setPlayerInput(rConv, 'h', { left: true });
    const xBefore = hagrid.x;
    Engine.tick(rConv, Engine.DT);
    assert.ok(hagrid.x < xBefore, 'Walking left against CONV_R moves left');
    assert.equal(hagrid.dir, 'left', 'CONV_R did NOT overwrite p.dir to right');

    // 3b. Standing still on CONV_R: moving===false, walkPhase unchanged, dir unchanged, NO auto-kick of ahead bomb!
    Engine.setPlayerInput(rConv, 'h', {});
    hagrid.x = 5.6; hagrid.y = 2.5; hagrid.dir = 'up'; hagrid.walkPhase = 0; hagrid.moving = false;
    // Place a stationary bomb right on non-conveyor tile (7,2) or blocked on conveyor
    rConv.grid[2 * rConv.gridW + 7] = TILE.EMPTY;
    const stillBomb = { id: 601, ownerId: 'd', team: 1, x: 7.5, y: 2.5, vx: 0, vy: 0, bounces: 0, power: 2, fuse: 10, passIds: new Set(), isBossBomb: false };
    rConv.bombs.push(stillBomb);
    for (let i = 0; i < 45; i++) Engine.tick(rConv, Engine.DT);
    assert.equal(hagrid.moving, false, 'Passive conveyor ride does not set moving=true');
    assert.equal(hagrid.walkPhase, 0, 'Passive conveyor ride does not advance walkPhase');
    assert.equal(hagrid.dir, 'up', 'Passive conveyor ride preserves facing dir');
    assert.equal(stillBomb.vx, 0, 'Standing Hagrid on conveyor does NOT auto-kick bomb');

    // 3c. Sliding bomb stays on Diagon Classic conveyor loop around ALL 4 corners even with all soft blocks removed!
    rConv.grid[2 * rConv.gridW + 7] = TILE.CONV_R;
    rConv.bombs = [];
    hagrid.x = 0.5; hagrid.y = 0.5;
    for (let i = 0; i < rConv.grid.length; i++) {
      if (rConv.grid[i] === TILE.SOFT || rConv.grid[i] === TILE.SOFT_ALT) rConv.grid[i] = TILE.EMPTY;
    }
    const loopBomb = { id: 602, ownerId: 'h', team: 0, x: 4.5, y: 2.5, vx: 0, vy: 0, bounces: 0, power: 2, fuse: 30, passIds: new Set(), isBossBomb: false };
    rConv.bombs.push(loopBomb);
    const convTiles = new Set([TILE.CONV_R, TILE.CONV_L, TILE.CONV_U, TILE.CONV_D]);
    const cornersVisited = new Set();
    for (let i = 0; i < 60 * 10; i++) {
      Engine.tick(rConv, Engine.DT);
      const bx = Math.floor(loopBomb.x);
      const by = Math.floor(loopBomb.y);
      const t = rConv.grid[by * rConv.gridW + bx];
      assert.ok(convTiles.has(t), `Looping bomb stayed on conveyor tile at (${loopBomb.x.toFixed(2)}, ${loopBomb.y.toFixed(2)})`);
      if ((bx === 12 && by === 2) || (bx === 12 && by === 10) || (bx === 2 && by === 10) || (bx === 2 && by === 2)) {
        cornersVisited.add(`${bx},${by}`);
      }
    }
    assert.equal(cornersVisited.size, 4, 'Sliding bomb smoothly turned all 4 conveyor corners on Diagon Classic');

    // 3d. Sliding bombs stay strictly on Mega conveyor loops (Diagon Outer/Inner & Stadium Outer) around corners!
    for (const [mapIdx, startX, startY] of [[1, 10, 4], [1, 15, 10], [6, 10, 4]]) {
      const rm = Engine.createBoomRoom({ mode: 'royale', mapIndex: mapIdx, seed: 525 + mapIdx });
      Engine.startMatch(rm, { mode: 'royale', mapIndex: mapIdx });
      rm.status = 'playing';
      for (const q of rm.players) {
        if (q.slot > 1) q.status = 'dead';
        else { q.x = q.slot === 0 ? 1.5 : 29.5; q.y = q.slot === 0 ? 1.5 : 23.5; q.isBot = false; }
      }
      for (let i = 0; i < rm.grid.length; i++) {
        if (rm.grid[i] === TILE.SOFT || rm.grid[i] === TILE.SOFT_ALT || rm.grid[i] === TILE.EXPLOSIVE) rm.grid[i] = TILE.EMPTY;
      }
      const mb = { id: 610, ownerId: rm.players[0].id, team: 0, x: startX + 0.5, y: startY + 0.5, vx: 0, vy: 0, bounces: 0, power: 2, fuse: 40, passIds: new Set(), isBossBomb: false };
      rm.bombs.push(mb);
      for (let i = 0; i < 60 * 12; i++) {
        Engine.tick(rm, Engine.DT);
        const t = rm.grid[Math.floor(mb.y) * rm.gridW + Math.floor(mb.x)];
        assert.ok(convTiles.has(t), `Mega map ${mapIdx} bomb stayed on conveyor loop at (${mb.x.toFixed(2)}, ${mb.y.toFixed(2)})`);
      }
    }
  }

  // 4. Suffocation KO credits trappedBy (including kills from EXPLOSIVE barrel chains) and ignores self-trap
  {
    const rKill = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 530 });
    Engine.addLobbyPlayer(rKill, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.addLobbyPlayer(rKill, { id: 'p2', name: 'Draco', charId: 'draco' });
    Engine.startMatch(rKill, { mode: 'ffa', mapIndex: 0 });
    rKill.status = 'playing';
    for (const q of rKill.players) { if (q.id !== 'p1' && q.id !== 'p2') q.status = 'dead'; }
    for (let x = 2; x <= 8; x++) rKill.grid[3 * rKill.gridW + x] = TILE.EMPTY;
    rKill.grid[3 * rKill.gridW + 5] = TILE.EXPLOSIVE;
    const p1 = rKill.players.find((q) => q.id === 'p1');
    const p2 = rKill.players.find((q) => q.id === 'p2');
    p1.x = 0.5; p1.y = 0.5;
    p2.x = 7.5; p2.y = 3.5; // 2 tiles east of barrel (5,3)
    rKill.bombs.push({ id: 701, ownerId: 'p1', team: p1.team, x: 4.5, y: 3.5, vx: 0, vy: 0, bounces: 0, power: 2, fuse: 0.01, passIds: new Set(), isBossBomb: false });
    Engine.tick(rKill, Engine.DT);
    assert.equal(p2.status, 'trapped', 'p1 explosive barrel chain trapped p2');
    assert.equal(p2.trappedBy, 'p1', 'p2 recorded trappedBy === p1');
    rKill.events = [];
    p2.trapTimer = 0.01;
    Engine.tick(rKill, Engine.DT);
    assert.equal(p2.status, 'dead', 'p2 died of suffocation');
    assert.equal(p1.kills, 1, 'p1 credited with 1 kill on suffocation KO');
    const koEv = rKill.events.find((e) => e.kind === 'pop_ko' && e.victimId === 'p2');
    assert.equal(koEv?.killerId, 'p1', 'pop_ko event carries killerId === p1');
  }

  // 5. REINFORCED wall takes max 1 HP per tick (survives 2 simultaneous blasts on the same tick!)
  {
    const rWall = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 540 });
    Engine.addLobbyPlayer(rWall, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.addLobbyPlayer(rWall, { id: 'p2', name: 'Draco', charId: 'draco' });
    Engine.startMatch(rWall, { mode: 'ffa', mapIndex: 0 });
    rWall.status = 'playing';
    for (const q of rWall.players) { if (q.id !== 'p1' && q.id !== 'p2') q.status = 'dead'; }
    for (let y = 2; y <= 6; y++) for (let x = 2; x <= 8; x++) rWall.grid[y * rWall.gridW + x] = TILE.EMPTY;
    rWall.grid[4 * rWall.gridW + 5] = TILE.REINFORCED;
    // Two bombs detonating on the exact same tick from west (4,4) and east (6,4)
    rWall.bombs.push(
      { id: 801, ownerId: 'p1', team: 0, x: 4.5, y: 4.5, vx: 0, vy: 0, bounces: 0, power: 2, fuse: 0.01, passIds: new Set(), isBossBomb: false },
      { id: 802, ownerId: 'p1', team: 0, x: 6.5, y: 4.5, vx: 0, vy: 0, bounces: 0, power: 2, fuse: 0.01, passIds: new Set(), isBossBomb: false }
    );
    Engine.tick(rWall, Engine.DT);
    assert.equal(rWall.grid[4 * rWall.gridW + 5], TILE.REINFORCED_CRACKED, 'REINFORCED only took 1 HP from 2 simultaneous bombs on same tick');
    // Second tick's blast finishes breaking REINFORCED_CRACKED -> EMPTY + 100% item drop
    rWall.splashes = [];
    rWall.bombs.push({ id: 803, ownerId: 'p1', team: 0, x: 4.5, y: 4.5, vx: 0, vy: 0, bounces: 0, power: 2, fuse: 0.01, passIds: new Set(), isBossBomb: false });
    Engine.tick(rWall, Engine.DT);
    assert.equal(rWall.grid[4 * rWall.gridW + 5], TILE.EMPTY, 'REINFORCED_CRACKED broke cleanly on subsequent tick');
    assert.equal(rWall.items.filter((it) => Math.floor(it.x) === 5 && Math.floor(it.y) === 4).length, 1, '100% item drop on break');

    // Single bomb triggering 2 adjacent EXPLOSIVE barrels hitting 1 REINFORCED tile in the same tick -> still only 1 HP!
    rWall.splashes = [];
    rWall.items = [];
    rWall.grid[4 * rWall.gridW + 5] = TILE.REINFORCED;
    rWall.grid[4 * rWall.gridW + 4] = TILE.EXPLOSIVE; // west of (5,4)
    rWall.grid[3 * rWall.gridW + 5] = TILE.EXPLOSIVE; // north of (5,4)
    rWall.bombs.push({ id: 804, ownerId: 'p1', team: 0, x: 4.5, y: 3.5, vx: 0, vy: 0, bounces: 0, power: 2, fuse: 0.01, passIds: new Set(), isBossBomb: false });
    Engine.tick(rWall, Engine.DT);
    assert.equal(rWall.grid[4 * rWall.gridW + 5], TILE.REINFORCED_CRACKED, 'Single bomb + 2 barrels only cracks REINFORCED once in same tick');
  }
});

test('Regression P2 (Engine): Team balance when all choose same team, Bot Pass 2 name/sprite consistency, NaN mapIndex guard', () => {
  // 1. 4 humans all choosing team 0 in team mode get balanced to 2v2 and match does NOT end on Tick 1
  const rTeam = Engine.createBoomRoom({ mode: 'team', mapIndex: 0, seed: 601 });
  for (let i = 1; i <= 4; i++) {
    Engine.addLobbyPlayer(rTeam, { id: `h${i}`, name: `Player${i}`, charId: CHARACTERS[i - 1].id, team: 0 });
  }
  Engine.startMatch(rTeam, { mode: 'team', mapIndex: 0 });
  assert.equal(rTeam.players.filter((p) => p.team === 0).length, 2, 'Auto-balanced Team 0 to 2 players');
  assert.equal(rTeam.players.filter((p) => p.team === 1).length, 2, 'Auto-balanced Team 1 to 2 players');
  rTeam.status = 'playing';
  Engine.tick(rTeam, Engine.DT);
  assert.equal(rTeam.status, 'playing', 'Team match does not instantly finish on Tick 1');

  // 2. Bot Pass 2 in 20P Royale never assigns a main character name to a mismatched sprite
  const baseNames = new Map(CHARACTERS.map((c) => [c.shortName.toLowerCase(), c.id]));
  const r20 = Engine.createBoomRoom({ mode: 'royale', mapIndex: 4, seed: 602 });
  Engine.addLobbyPlayer(r20, { id: 'u1', name: 'Phù Thủy', charId: 'draco' });
  Engine.startMatch(r20, { mode: 'royale', mapIndex: 4 });
  assert.equal(r20.players.length, 20);
  for (const p of r20.players) {
    if (!p.isBot) continue;
    const stripped = p.name.replace(/\s*\(AI\)$/i, '').trim().toLowerCase();
    if (baseNames.has(stripped)) {
      assert.equal(p.charId, baseNames.get(stripped), `Bot "${p.name}" must use matching sprite "${baseNames.get(stripped)}" (got "${p.charId}")`);
    }
  }

  // 3. NaN / non-numeric mapIndex does not produce NaN or throw in getSnapshot
  const rBad = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 'not-a-number' });
  assert.equal(Number.isInteger(rBad.mapIndex), true);
  const snap = Engine.getSnapshot(rBad, false);
  assert.equal(snap.mapIndex, 0);
  assert.ok(snap.mapId);
});

test('Regression Online Server (P0/P1/P2): settings shrink 409, Boss 4P cap, SSE host transfer, start mid-match 409, hardening', async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const post = async (urlPath, body) => {
    const res = await fetch(base + urlPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() };
  };

  const openSse = (code, id, token) => new Promise((resolve, reject) => {
    const req = http.get(`${base}/api/boom/events?code=${code}&id=${id}&token=${token}`, (res) => {
      res.once('data', () => resolve({ req, res }));
    });
    req.on('error', reject);
  });

  try {
    // 1. /api/health accepts GET & HEAD (200), rejects PUT (405)
    assert.equal((await fetch(base + '/api/health')).status, 200);
    assert.equal((await fetch(base + '/api/health', { method: 'HEAD' })).status, 200);
    assert.equal((await fetch(base + '/api/health', { method: 'PUT' })).status, 405);

    // 2. Non-plain-object JSON rejected with 400
    for (const rawBody of ['[]', '123', '"hello"', 'null']) {
      const r = await fetch(base + '/api/boom/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: rawBody
      });
      assert.equal(r.status, 400, `Non-object JSON ${rawBody} rejected with 400`);
    }

    // 3. Boss mode on Mega map caps maxPlayers === 4 and rejects 5th human with 409
    const bossMega = await post('/api/boom/create', { name: 'BossHost', charId: 'harry', mode: 'boss', mapIndex: 4 });
    assert.equal(bossMega.status, 200);
    assert.equal(bossMega.data.maxPlayers, 4, 'Boss Mega room maxPlayers === 4');
    const bGuests = [];
    for (let i = 2; i <= 4; i++) {
      const g = await post('/api/boom/join', { code: bossMega.data.code, name: `B${i}` });
      assert.equal(g.status, 200);
      bGuests.push(g.data);
    }
    const bFifth = await post('/api/boom/join', { code: bossMega.data.code, name: 'B5' });
    assert.equal(bFifth.status, 409, '5th human rejected on Boss Mega room');
    for (const g of bGuests) await post('/api/boom/leave', { code: bossMega.data.code, id: g.id, token: g.token });
    await post('/api/boom/leave', { code: bossMega.data.code, id: bossMega.data.id, token: bossMega.data.token });

    // 4. Royale room with 6 humans rejects /api/boom/settings shrinking to 4P (classic FFA or Boss Mega) with 409
    const r6 = await post('/api/boom/create', { name: 'RHost', charId: 'harry', mode: 'royale', mapIndex: 4 });
    const r6Guests = [];
    for (let i = 2; i <= 6; i++) {
      const g = await post('/api/boom/join', { code: r6.data.code, name: `RG${i}` });
      assert.equal(g.status, 200);
      r6Guests.push(g.data);
    }
    const shrinkFfa = await post('/api/boom/settings', { code: r6.data.code, id: r6.data.id, token: r6.data.token, mode: 'ffa', mapIndex: 0 });
    assert.equal(shrinkFfa.status, 409, 'Shrinking 6-human room to 4P FFA rejected with 409');
    const shrinkBoss = await post('/api/boom/settings', { code: r6.data.code, id: r6.data.id, token: r6.data.token, mode: 'boss', mapIndex: 4 });
    assert.equal(shrinkBoss.status, 409, 'Shrinking 6-human room to 4P Boss Mega rejected with 409');
    assert.equal(boomRooms.get(r6.data.code).mode, 'royale', 'Room mode remained untouched after 409');
    for (const g of r6Guests) await post('/api/boom/leave', { code: r6.data.code, id: g.id, token: g.token });
    await post('/api/boom/leave', { code: r6.data.code, id: r6.data.id, token: r6.data.token });

    // 5. SSE host disconnect transfers room.host immediately to connected guest & /api/boom/rooms reports new hostName!
    const hRoom = await post('/api/boom/create', { name: 'OrigHost', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const gJoin = await post('/api/boom/join', { code: hRoom.data.code, name: 'NewHost', charId: 'luna' });
    const sse1 = await openSse(hRoom.data.code, hRoom.data.id, hRoom.data.token);
    const sse2 = await openSse(hRoom.data.code, gJoin.data.id, gJoin.data.token);
    sse1.req.destroy();
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(boomRooms.get(hRoom.data.code).host, gJoin.data.id, 'Host transferred immediately on SSE disconnect');
    const listedRooms = await (await fetch(base + '/api/boom/rooms')).json();
    const listed = listedRooms.find((r) => r.code === hRoom.data.code);
    assert.equal(listed?.hostName, 'NewHost', '/api/boom/rooms reflects transferred room.host');

    // New host starts match (200), then calling /api/boom/start again during countdown/playing returns 409!
    const st1 = await post('/api/boom/start', { code: hRoom.data.code, id: gJoin.data.id, token: gJoin.data.token });
    assert.equal(st1.status, 200, 'Transferred host can start match');
    const stMid = await post('/api/boom/start', { code: hRoom.data.code, id: gJoin.data.id, token: gJoin.data.token });
    assert.equal(stMid.status, 409, 'POST /api/boom/start blocked during countdown with 409');
    boomRooms.get(hRoom.data.code).status = 'playing';
    const stPlaying = await post('/api/boom/start', { code: hRoom.data.code, id: gJoin.data.id, token: gJoin.data.token });
    assert.equal(stPlaying.status, 409, 'POST /api/boom/start blocked during playing with 409');

    // Finished room can rematch (200) AND empty disconnected finished room is reaped after 30s!
    boomRooms.get(hRoom.data.code).status = 'finished';
    const stRematch = await post('/api/boom/start', { code: hRoom.data.code, id: gJoin.data.id, token: gJoin.data.token });
    assert.equal(stRematch.status, 200, 'POST /api/boom/start allowed for rematch when finished');

    boomRooms.get(hRoom.data.code).status = 'finished';
    sse2.req.destroy();
    await new Promise((resolve) => setTimeout(resolve, 60));
    reapStaleRooms(Date.now() + 35000);
    assert.equal(boomRooms.has(hRoom.data.code), false, 'Disconnected finished room reaped after 30s TTL');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test('Full 20-Character Hogwarts Roster: 20 unique playable wizards, 0 duplicates in 20P Royale & complete 13-pose manifest sprites', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  assert.equal(CHARACTERS.length, 20, 'Catalog defines exactly 20 playable Hogwarts wizards');
  const uniqueIds = new Set(CHARACTERS.map((c) => c.id));
  assert.equal(uniqueIds.size, 20, 'All 20 character IDs are unique');

  // 20-player Royale spawns 20 completely distinct wizards with zero duplicate sprites!
  const royale = Engine.createBoomRoom({ mode: 'royale', mapIndex: 4, seed: 2026 });
  Engine.addLobbyPlayer(royale, { id: 'p1', name: 'DobbyFan', charId: 'dobby' });
  Engine.startMatch(royale, { mode: 'royale', mapIndex: 4 });
  assert.equal(royale.players.length, 20);
  const spawnedChars = new Set(royale.players.map((p) => p.charId));
  assert.equal(spawnedChars.size, 20, 'All 20 players in Battle Royale use 20 distinct Hogwarts characters');

  // Every character has all 13 sprites in manifest.json & on disk (10 canonical groundPad=4 + trapped/victory/portrait)
  const manifestPath = path.join(__dirname, '..', 'boom', 'assets', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const walkPoses = ['front', 'front_a', 'front_b', 'back', 'back_a', 'back_b', 'side', 'side_a', 'side_pass', 'side_b'];
  const extraPoses = ['trapped', 'victory', 'portrait'];
  for (const c of CHARACTERS) {
    assert.equal(CHAR_BY_ID[c.id], c);
    for (const pose of walkPoses) {
      const entry = manifest.sprites[`char.${c.id}.${pose}`];
      assert.ok(entry, `manifest contains char.${c.id}.${pose}`);
      assert.equal(entry.canonical, true, `char.${c.id}.${pose} is canonical`);
      assert.equal(entry.groundPad, 4, `char.${c.id}.${pose} has groundPad === 4`);
      const fp = path.join(__dirname, '..', 'boom', entry.path.replace(/^\//, ''));
      assert.ok(fs.existsSync(fp), `sprite file exists on disk: ${entry.path}`);
    }
    for (const pose of extraPoses) {
      const entry = manifest.sprites[`char.${c.id}.${pose}`];
      assert.ok(entry, `manifest contains char.${c.id}.${pose}`);
      const fp = path.join(__dirname, '..', 'boom', entry.path.replace(/^\//, ''));
      assert.ok(fs.existsSync(fp), `sprite file exists on disk: ${entry.path}`);
    }
  }
});

test('Regression v14.1 (P1-1, P1-2, P1-3): Sudden Death hitbox nudge/crush, Boss bomb passIds, sliding bomb stop passIds', () => {
  // 1. P1-1: Sudden Death falling on (0,0) nudges edge-clipping player on (1,0) smoothly out of SUDDEN tile (horizontal + diagonal)
  {
    const r = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 1411 });
    Engine.addLobbyPlayer(r, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.addLobbyPlayer(r, { id: 'p2', name: 'Draco', charId: 'draco' });
    Engine.startMatch(r, { mode: 'ffa', mapIndex: 0 });
    r.status = 'playing';
    for (const q of r.players) { if (q.id !== 'p1' && q.id !== 'p2') q.status = 'dead'; }
    for (let y = 0; y <= 3; y++) for (let x = 0; x <= 4; x++) r.grid[y * r.gridW + x] = TILE.EMPTY;

    const p1 = r.players.find((q) => q.id === 'p1');
    const p2 = r.players.find((q) => q.id === 'p2');
    p1.x = 1.15; p1.y = 0.5;
    p2.x = 14.5; p2.y = 12.5;
    r.timeLeft = 40;
    r.fallingBlocks.push({ x: 0, y: 0, timer: 0.01 });
    Engine.tick(r, Engine.DT);
    assert.equal(r.grid[0], TILE.SUDDEN, '(0,0) turned into TILE.SUDDEN');
    assert.equal(p1.status, 'alive', 'Edge-clipping player survived Sudden Death drop on adjacent tile');
    assert.ok(p1.x >= 1.34, `Player nudged smoothly outside SUDDEN hitbox edge (x=${p1.x.toFixed(4)})`);
    const xAfterNudge = p1.x;
    Engine.setPlayerInput(r, 'p1', { right: true });
    for (let i = 0; i < 20; i++) Engine.tick(r, Engine.DT);
    assert.ok(p1.x - xAfterNudge > 1.0, `Player moved freely right after Sudden Death nudge (moved=${(p1.x - xAfterNudge).toFixed(2)})`);

    // Diagonal corner clip: (2,0) drops while p1 stands at (3.15, 1.20)
    Engine.setPlayerInput(r, 'p1', {});
    p1.x = 3.15; p1.y = 1.20;
    r.fallingBlocks.push({ x: 2, y: 0, timer: 0.01 });
    Engine.tick(r, Engine.DT);
    assert.equal(p1.status, 'alive', 'Diagonally clipping player survived Sudden Death drop');
    const yAfterDiag = p1.y;
    Engine.setPlayerInput(r, 'p1', { down: true });
    for (let i = 0; i < 15; i++) Engine.tick(r, Engine.DT);
    assert.ok(p1.y - yAfterDiag > 0.8, `Player moved freely after diagonal Sudden Death nudge (dy=${(p1.y - yAfterDiag).toFixed(2)})`);

    // Boxed-in crush fallback: no valid standable space on player's tile -> crushed cleanly instead of stuck!
    Engine.setPlayerInput(r, 'p1', {});
    p1.x = 1.15; p1.y = 2.5;
    r.grid[2 * r.gridW + 0] = TILE.EMPTY;
    r.bombs.push({ id: 9101, ownerId: 'p2', team: 1, x: 1.5, y: 2.5, vx: 0, vy: 0, bounces: 0, power: 2, fuse: 5, passIds: new Set(), isBossBomb: false });
    r.fallingBlocks.push({ x: 0, y: 2, timer: 0.01 });
    Engine.tick(r, Engine.DT);
    assert.equal(p1.status, 'dead', 'Edge-clipping player with no valid standable space is crushed cleanly');
  }

  // 2. P1-2: Boss Basilisk venom bomb grants passIds to overlapping players (< 0.85) so they are never locked in place
  {
    const r = Engine.createBoomRoom({ mode: 'boss', mapIndex: 3, seed: 1412 });
    Engine.addLobbyPlayer(r, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.startMatch(r, { mode: 'boss', mapIndex: 3 });
    r.status = 'playing';
    for (const q of r.players) { if (q.id !== 'p1') q.status = 'dead'; }
    const p1 = r.players.find((q) => q.id === 'p1');
    r.boss.x = 7.5; r.boss.y = 6.5; r.boss.attackTimer = 0.01; r.boss.moveTimer = 5;
    p1.x = 5.5; p1.y = 6.5;
    Engine.tick(r, Engine.DT);
    const bossBomb = r.bombs.find((b) => b.isBossBomb && Math.floor(b.x) === 5 && Math.floor(b.y) === 6);
    assert.ok(bossBomb, 'Boss Basilisk spawned venom bomb at offset (-2, 0) -> (5, 6)');
    assert.equal(bossBomb.passIds.has('p1'), true, 'Boss bomb granted passIds to player standing on bomb tile');
    const xStart = p1.x;
    Engine.setPlayerInput(r, 'p1', { left: true });
    for (let i = 0; i < 15; i++) Engine.tick(r, Engine.DT);
    assert.ok(xStart - p1.x > 0.8, `Player escaped Boss venom bomb cleanly (moved=${(xStart - p1.x).toFixed(2)})`);
    assert.equal(bossBomb.passIds.has('p1'), false, 'Boss bomb revoked passIds once player cleared > 0.86');
  }

  // 3. P1-3: Sliding bomb stopping next to off-center player grants passIds so target is never locked in place
  {
    const r = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 1413 });
    Engine.addLobbyPlayer(r, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.addLobbyPlayer(r, { id: 'p2', name: 'Draco', charId: 'draco' });
    Engine.startMatch(r, { mode: 'ffa', mapIndex: 0 });
    r.status = 'playing';
    for (const q of r.players) { if (q.id !== 'p1' && q.id !== 'p2') q.status = 'dead'; }
    for (let x = 2; x <= 8; x++) r.grid[4 * r.gridW + x] = TILE.EMPTY;
    const p1 = r.players.find((q) => q.id === 'p1');
    const p2 = r.players.find((q) => q.id === 'p2');
    p1.x = 5.15; p1.y = 4.5;
    p2.x = 14.5; p2.y = 12.5;
    const slidingBomb = { id: 9102, ownerId: 'p2', team: 1, x: 3.5, y: 4.5, vx: 9.5, vy: 0, bounces: 0, power: 2, fuse: 5, passIds: new Set(), isBossBomb: false };
    r.bombs.push(slidingBomb);
    for (let i = 0; i < 15 && slidingBomb.vx !== 0; i++) Engine.tick(r, Engine.DT);
    assert.equal(slidingBomb.vx, 0, 'Sliding bomb stopped cleanly upon reaching off-center player');
    assert.equal(slidingBomb.x, 4.5, 'Stopped sliding bomb snapped to tile center (4.5, 4.5)');
    assert.equal(slidingBomb.passIds.has('p1'), true, 'Stopped sliding bomb granted passIds to overlapping off-center player');
    const xStart = p1.x;
    Engine.setPlayerInput(r, 'p1', { right: true });
    for (let i = 0; i < 15; i++) Engine.tick(r, Engine.DT);
    assert.ok(p1.x - xStart > 0.8, `Off-center player moved freely away from stopped sliding bomb (moved=${(p1.x - xStart).toFixed(2)})`);
    assert.equal(slidingBomb.passIds.has('p1'), false, 'Stopped sliding bomb revoked passIds once player cleared > 0.86');
  }
});

test('Regression v14.1 (P1-5): 20-Wizard Catalog has 0 strict-dominance pairs, 0 duplicate statlines & balanced 19.5..20.5 budgets', () => {
  assert.equal(CHARACTERS.length, 20);
  const statVec = (c) => [
    c.start.bombs,
    c.start.power,
    c.start.speed,
    c.start.needle || 0,
    c.start.dart || 0,
    c.start.kick ? 1 : 0,
    c.max.bombs,
    c.max.power,
    c.max.speed
  ];
  const calcBudget = (c) =>
    c.start.bombs + c.start.power + c.start.speed +
    1.5 * (c.start.needle || 0) + 1.0 * (c.start.dart || 0) + 1.0 * (c.start.kick ? 1 : 0) +
    0.5 * (c.max.bombs + c.max.power + c.max.speed);

  for (const c of CHARACTERS) {
    for (const k of ['bombs', 'power', 'speed']) {
      assert.ok(Number.isInteger(c.start[k]) && Number.isInteger(c.max[k]), `${c.id}.${k} are integers`);
      assert.ok(c.start[k] >= 1 && c.start[k] <= c.max[k] && c.max[k] <= 9, `${c.id}.${k} satisfies 1 <= start <= max <= 9`);
    }
    const b = calcBudget(c);
    assert.ok(b >= 19.5 && b <= 20.5, `${c.id} budget ${b.toFixed(1)} stays within balanced window [19.5, 20.5]`);
    assert.ok(typeof c.perk === 'string' && c.perk.trim().length > 10, `${c.id} has descriptive Vietnamese perk`);
  }

  const dominancePairs = [];
  const duplicatePairs = [];
  for (let i = 0; i < CHARACTERS.length; i++) {
    for (let j = 0; j < CHARACTERS.length; j++) {
      if (i === j) continue;
      const a = CHARACTERS[i];
      const b = CHARACTERS[j];
      const va = statVec(a);
      const vb = statVec(b);
      if (va.every((v, idx) => v === vb[idx])) {
        duplicatePairs.push(`${a.id} == ${b.id}`);
      } else if (va.every((v, idx) => v >= vb[idx]) && va.some((v, idx) => v > vb[idx])) {
        dominancePairs.push(`${a.id} > ${b.id}`);
      }
    }
  }
  assert.deepEqual(dominancePairs, [], `Expected 0 strict-dominance pairs across 20x19 wizards, got: ${dominancePairs.join(', ')}`);
  assert.deepEqual(duplicatePairs, [], `Expected 0 duplicate stat vectors, got: ${duplicatePairs.join(', ')}`);
});

test('Regression v14.1 (P2-3): Bot AI fires Magic Dart [Q] through MAGIC_WALL — prioritizes ally rescue over enemy KO & respects solid blockers', () => {
  // 1. Team mode: Bot prioritizes rescuing trapped ally behind MAGIC_WALL over closer trapped enemy
  {
    const r = Engine.createBoomRoom({ mode: 'team', mapIndex: 0, seed: 1421 });
    Engine.startMatch(r, { mode: 'team', mapIndex: 0 });
    r.status = 'playing';
    for (let x = 1; x <= 13; x++) r.grid[5 * r.gridW + x] = TILE.EMPTY;
    for (let y = 4; y <= 6; y++) for (let x = 1; x <= 13; x++) r.grid[y * r.gridW + x] = TILE.EMPTY;
    r.grid[5 * r.gridW + 5] = TILE.MAGIC_WALL; // Between bot (7,5) and trapped ally (3,5)!

    const team0 = r.players.filter((p) => p.team === 0);
    const team1 = r.players.filter((p) => p.team === 1);
    const shooter = team0[0];
    const ally = team0[1];
    const enemy = team1[0];
    team1[1].status = 'dead';

    shooter.x = 7.5; shooter.y = 5.5; shooter.dir = 'down'; shooter.darts = 1; shooter.dartCooldown = 0; shooter.needles = 0;
    ally.x = 3.5; ally.y = 5.5; ally.status = 'trapped'; ally.trapTimer = 4.8; ally.needles = 0;
    enemy.x = 10.5; enemy.y = 5.5; enemy.status = 'trapped'; enemy.trapTimer = 4.8; enemy.needles = 0;

    for (let i = 0; i < 35; i++) Engine.tick(r, Engine.DT);
    assert.equal(shooter.darts, 0, 'Bot fired its Magic Dart [Q]');
    assert.equal(ally.status, 'alive', 'Bot prioritized rescuing trapped ally through MAGIC_WALL');
    assert.equal(shooter.rescues, 1, 'Bot dart rescue incremented rescues counter');
    assert.equal(r.grid[5 * r.gridW + 5], TILE.MAGIC_WALL, 'MAGIC_WALL stayed intact');
  }

  // 2. FFA mode: Bot fires Magic Dart [Q] through MAGIC_WALL to pop trapped enemy for KO
  {
    const r = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 1422 });
    Engine.startMatch(r, { mode: 'ffa', mapIndex: 0 });
    r.status = 'playing';
    for (let i = 2; i < r.players.length; i++) r.players[i].status = 'dead';
    for (let y = 4; y <= 6; y++) for (let x = 1; x <= 13; x++) r.grid[y * r.gridW + x] = TILE.EMPTY;
    r.grid[5 * r.gridW + 6] = TILE.MAGIC_WALL;

    const bot = r.players[0];
    const enemy = r.players[1];
    bot.x = 3.5; bot.y = 5.5; bot.dir = 'up'; bot.darts = 1; bot.dartCooldown = 0; bot.needles = 0;
    enemy.x = 9.5; enemy.y = 5.5; enemy.status = 'trapped'; enemy.trapTimer = 4.8; enemy.needles = 0;

    for (let i = 0; i < 40 && r.status === 'playing'; i++) Engine.tick(r, Engine.DT);
    assert.equal(bot.darts, 0, 'Bot fired Magic Dart [Q] at trapped enemy');
    assert.equal(enemy.status, 'dead', 'Bot Magic Dart pierced MAGIC_WALL and popped trapped enemy');
    assert.equal(bot.kills, 1, 'Bot credited with KO from Magic Dart');
  }

  // 3. Blocked LOS (TILE.SOLID or TILE.BUMPER): Bot holds fire instead of wasting Magic Dart
  {
    const r = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 1423 });
    Engine.startMatch(r, { mode: 'ffa', mapIndex: 0 });
    r.status = 'playing';
    for (let i = 2; i < r.players.length; i++) r.players[i].status = 'dead';
    r.grid.fill(TILE.SOLID);
    for (let x = 2; x <= 9; x++) r.grid[5 * r.gridW + x] = TILE.EMPTY;
    r.grid[5 * r.gridW + 5] = TILE.BUMPER; // Blocks direct dart LOS!

    const bot = r.players[0];
    const enemy = r.players[1];
    bot.x = 3.5; bot.y = 5.5; bot.dir = 'right'; bot.darts = 1; bot.dartCooldown = 0; bot.needles = 0;
    enemy.x = 8.5; enemy.y = 5.5; enemy.status = 'trapped'; enemy.trapTimer = 4.8; enemy.needles = 0;

    for (let i = 0; i < 15; i++) Engine.tick(r, Engine.DT);
    assert.equal(bot.darts, 1, 'Bot did not waste Magic Dart when BUMPER blocks line-of-sight');
  }
});

test('v15.0 Ultimates [R]: all 20 wizards & 5 archetypes (apparate, patronus, protego, fiendfyre 8-way, leviosa) + cooldown reductions', () => {
  // 1. Catalog verification: 5 archetypes, all 20 characters have valid ultimate metadata
  assert.equal(Object.keys(ULTIMATE_ARCHETYPES).length, 5);
  const expectedMapping = {
    apparate: ['dobby', 'dumbledore', 'newt', 'luna'],
    patronus: ['harry', 'sirius', 'cedric', 'cho'],
    protego: ['hermione', 'mcgonagall', 'neville', 'snape'],
    fiendfyre: ['fred', 'george', 'bellatrix', 'draco'],
    leviosa: ['ron', 'ginny', 'hagrid', 'tonks']
  };
  for (const [archId, charIds] of Object.entries(expectedMapping)) {
    const arch = ULTIMATE_ARCHETYPES[archId];
    assert.ok(arch, `archetype ${archId} exists`);
    for (const cid of charIds) {
      const c = CHAR_BY_ID[cid];
      assert.ok(c && c.ultimate, `${cid} has ultimate`);
      assert.equal(c.ultimate.id, archId, `${cid} uses ${archId}`);
      assert.equal(c.ultimate.cooldown, arch.cooldown, `${cid} cooldown matches ${arch.cooldown}`);
      assert.equal(c.ultimate.color, arch.color, `${cid} color matches ${arch.color}`);
      assert.ok(c.ultimate.name.length > 2 && c.ultimate.shortName.length > 1 && c.ultimate.desc.length > 5);
    }
  }

  const makeUltLab = (charId, seed) => {
    const r = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed });
    Engine.addLobbyPlayer(r, { id: 'p1', name: 'Hero', charId });
    Engine.addLobbyPlayer(r, { id: 'p2', name: 'Dummy', charId: 'harry' });
    Engine.startMatch(r, { mode: 'ffa', mapIndex: 0 });
    r.status = 'playing';
    for (const q of r.players) { if (q.id !== 'p1' && q.id !== 'p2') q.status = 'dead'; }
    for (let y = 1; y <= 11; y++) for (let x = 1; x <= 13; x++) r.grid[y * r.gridW + x] = TILE.EMPTY;
    const p1 = r.players.find((q) => q.id === 'p1');
    const p2 = r.players.find((q) => q.id === 'p2');
    p1.x = 2.5; p1.y = 5.5; p1.dir = 'right';
    p2.x = 13.5; p2.y = 11.5;
    return { r, p1, p2 };
  };

  // 2. Initial cooldown 3.5s, crate break reduces by 0.5s, KO reduces by 4.0s
  {
    const { r, p1, p2 } = makeUltLab('dobby', 1501);
    assert.equal(p1.ultCd, 3.5, 'Ultimate starts with 3.5s cooldown');
    assert.equal(p1.ultMaxCd, 14, 'Dobby apparate max cooldown is 14s');
    Engine.setPlayerInput(r, 'p1', { ultimate: true });
    Engine.tick(r, Engine.DT);
    assert.equal(r.events.some((e) => e.kind === 'ult_cast'), false, 'Cannot cast ultimate while on cooldown');
    Engine.setPlayerInput(r, 'p1', {});

    // Breaking a SOFT block reduces ultCd by 0.5s
    r.grid[5 * r.gridW + 5] = TILE.SOFT;
    p1.ultCd = 10.0;
    p1.invulnTimer = 5;
    r.bombs.push({ id: 5001, ownerId: 'p1', team: p1.team, x: 4.5, y: 5.5, vx: 0, vy: 0, power: 2, fuse: 0.01, passIds: new Set(), isBossBomb: false });
    Engine.tick(r, Engine.DT);
    assert.ok(p1.ultCd < 9.52 && p1.ultCd > 9.45, `Crate break reduced ultCd by 0.5s (ultCd=${p1.ultCd.toFixed(3)})`);

    // Enemy KO reduces ultCd by 4.0s
    r.splashes = [];
    p1.ultCd = 8.0;
    p2.status = 'trapped'; p2.trapTimer = 4.0; p2.x = 2.6; p2.y = 5.5;
    Engine.tick(r, Engine.DT);
    assert.equal(p2.status, 'dead');
    assert.ok(p1.ultCd < 4.02 && p1.ultCd > 3.95, `Enemy KO reduced ultCd by 4.0s (ultCd=${p1.ultCd.toFixed(3)})`);
  }

  // 3. Archetype 1: APPARATE (blinks 4 tiles through SOLID walls, grants passIds on destination bomb, invuln >= 0.45)
  {
    const { r, p1 } = makeUltLab('dobby', 1502);
    r.grid[5 * r.gridW + 4] = TILE.SOLID;
    r.grid[5 * r.gridW + 5] = TILE.SOLID;
    const destBomb = { id: 5002, ownerId: 'p2', team: 1, x: 6.5, y: 5.5, vx: 0, vy: 0, power: 2, fuse: 5, passIds: new Set(), isBossBomb: false };
    r.bombs.push(destBomb);
    p1.ultCd = 0;
    r.events = [];
    Engine.setPlayerInput(r, 'p1', { ultimate: true });
    Engine.tick(r, Engine.DT);
    assert.equal(Math.floor(p1.x), 6, 'Apparate blinked 4 tiles through solid walls');
    assert.equal(Math.floor(p1.y), 5);
    assert.equal(destBomb.passIds.has('p1'), true, 'Apparate granted passIds for bomb at destination');
    assert.ok(p1.invulnTimer >= 0.43, 'Apparate granted short invulnerability');
    assert.equal(p1.ultCd, 14, 'Apparate reset cooldown to 14s');
    const ev = r.events.find((e) => e.kind === 'ult_cast' && e.ultId === 'apparate');
    assert.ok(ev && ev.fromX < 3 && ev.x > 6, 'ult_cast apparate event carries fromX/fromY/x/y');
    // Verify player walks smoothly off destination bomb (never stuck!)
    Engine.setPlayerInput(r, 'p1', { right: true });
    for (let i = 0; i < 15; i++) Engine.tick(r, Engine.DT);
    assert.ok(p1.x > 7.2, 'Player walked freely off destination bomb after apparate');
  }

  // 4. Archetype 2: PATRONUS (pushes nearby bombs away, clears chillTimer, invuln >= 1.1s)
  {
    const { r, p1 } = makeUltLab('harry', 1503);
    p1.x = 6.5; p1.y = 5.5; p1.chillTimer = 2.0; p1.ultCd = 0;
    const nearBomb = { id: 5003, ownerId: 'p2', team: 1, x: 8.5, y: 5.5, vx: 0, vy: 0, power: 2, fuse: 5, passIds: new Set(), isBossBomb: false };
    const farBomb = { id: 5004, ownerId: 'p2', team: 1, x: 11.5, y: 5.5, vx: 0, vy: 0, power: 2, fuse: 5, passIds: new Set(), isBossBomb: false };
    r.bombs.push(nearBomb, farBomb);
    r.events = [];
    Engine.setPlayerInput(r, 'p1', { ultimate: true });
    Engine.tick(r, Engine.DT);
    assert.ok(nearBomb.vx > 0, 'Patronus pushed nearby bomb (dist 2.0 <= 3.2) away');
    assert.equal(farBomb.vx, 0, 'Patronus left far bomb (dist 5.0 > 3.2) untouched');
    assert.equal(p1.chillTimer, 0, 'Patronus cleared chillTimer');
    assert.ok(p1.invulnTimer >= 1.05, 'Patronus granted 1.1s invulnerability');
    const ev = r.events.find((e) => e.kind === 'ult_cast' && e.ultId === 'patronus');
    assert.ok(ev && ev.radius === 3.2, 'Patronus emitted ult_cast with radius 3.2');
  }

  // 5. Archetype 3: PROTEGO (+1 shieldCharges up to 2, invuln >= 0.4s)
  {
    const { r, p1 } = makeUltLab('hermione', 1504);
    p1.ultCd = 0; p1.shieldCharges = 0;
    Engine.setPlayerInput(r, 'p1', { ultimate: true });
    Engine.tick(r, Engine.DT);
    assert.equal(p1.shieldCharges, 1, 'Protego granted +1 shield charge');
    assert.ok(p1.invulnTimer >= 0.38);
    // Casting again caps at 2
    p1.ultCd = 0; p1.prevUltPressed = false;
    Engine.tick(r, Engine.DT);
    assert.equal(p1.shieldCharges, 2, 'Protego stacked shield to max 2');
    p1.ultCd = 0; p1.prevUltPressed = false;
    Engine.tick(r, Engine.DT);
    assert.equal(p1.shieldCharges, 2, 'Protego caps shieldCharges at 2');
  }

  // 6. Archetype 4: FIENDFYRE (8-way diagBlast, pierces MAGIC_WALL diagonally, stops at SOLID/BUMPER, upgrades own bomb at feet)
  {
    const { r, p1 } = makeUltLab('bellatrix', 1505);
    p1.x = 6.5; p1.y = 6.5; p1.power = 2; p1.ultCd = 0;
    // Place own bomb first, then cast Fiendfyre to upgrade it!
    assert.ok(Engine.placeBomb(r, p1));
    assert.equal(r.bombs[0].diagBlast, false);
    assert.equal(r.bombs[0].power, 2);
    r.grid[5 * r.gridW + 7] = TILE.MAGIC_WALL; // NE step 1: diagonal ray must pierce!
    r.grid[4 * r.gridW + 8] = TILE.SOFT;       // NE step 2 behind MAGIC_WALL: must break!
    r.grid[7 * r.gridW + 5] = TILE.BUMPER;     // SW step 1: diagonal ray must stop!
    r.grid[8 * r.gridW + 4] = TILE.SOFT;       // SW step 2 behind BUMPER: must survive!
    r.events = [];
    Engine.setPlayerInput(r, 'p1', { ultimate: true });
    Engine.tick(r, Engine.DT);
    assert.equal(r.bombs.length, 1, 'Fiendfyre upgraded existing own bomb at feet');
    assert.equal(r.bombs[0].diagBlast, true, 'Upgraded bomb has diagBlast=true');
    assert.equal(r.bombs[0].power, 4, 'Upgraded bomb gained +2 power');
    assert.equal(Engine.getSnapshot(r, false).bombs[0].diagBlast, true, 'Snapshot exposes diagBlast=true');
    p1.invulnTimer = 5;
    r.bombs[0].fuse = 0.01;
    Engine.tick(r, Engine.DT);
    assert.equal(r.grid[5 * r.gridW + 7], TILE.MAGIC_WALL, 'MAGIC_WALL stayed intact on diagonal blast');
    assert.equal(r.grid[4 * r.gridW + 8], TILE.EMPTY, '8-way Fiendfyre pierced MAGIC_WALL diagonally and broke SOFT behind it');
    assert.equal(r.grid[7 * r.gridW + 5], TILE.BUMPER, 'BUMPER stayed intact');
    assert.equal(r.grid[8 * r.gridW + 4], TILE.SOFT, 'BUMPER blocked diagonal Fiendfyre ray');
  }

  // 7. Archetype 5: LEVIOSA (conjures & throws bomb 4 tiles over walls + grants boostTimer 2.2s for +28% speed)
  {
    const { r, p1 } = makeUltLab('ron', 1506);
    p1.x = 2.5; p1.y = 5.5; p1.dir = 'right'; p1.ultCd = 0;
    r.grid[5 * r.gridW + 4] = TILE.SOLID; // Wall in between!
    r.events = [];
    Engine.setPlayerInput(r, 'p1', { ultimate: true });
    Engine.tick(r, Engine.DT);
    assert.equal(r.thrownBombs.length, 1, 'Leviosa conjured and launched a thrown bomb');
    assert.equal(Math.floor(r.thrownBombs[0].toX), 6, 'Leviosa threw bomb 4 tiles right over solid wall');
    assert.ok(p1.boostTimer >= 2.15, 'Leviosa granted 2.2s speed boost');
    assert.ok(r.events.some((e) => e.kind === 'ult_cast' && e.ultId === 'leviosa'));

    // Verify +28% boost speed vs normal speed
    Engine.setPlayerInput(r, 'p1', { down: true });
    const yStartBoost = p1.y;
    for (let i = 0; i < 15; i++) Engine.tick(r, Engine.DT);
    const boostDist = p1.y - yStartBoost;

    p1.boostTimer = 0;
    p1.y = 5.5;
    const yStartNorm = p1.y;
    for (let i = 0; i < 15; i++) Engine.tick(r, Engine.DT);
    const normDist = p1.y - yStartNorm;
    const ratio = boostDist / normDist;
    assert.ok(ratio > 1.25 && ratio < 1.31, `Leviosa boostTimer moves ~28% faster (ratio=${ratio.toFixed(3)})`);
  }
});

test('v15.0 Items (Glove throw+stun, Shield block, Remote [X]), Loot Drop on KO, Killstreak & Quick Emotes', () => {
  assert.ok(ITEMS.glove && ITEMS.shield && ITEMS.remote, 'Catalog defines glove, shield, and remote items');
  assert.equal(EMOTES.length, 4, 'Catalog defines 4 emotes');
  assert.equal(Object.getPrototypeOf(EMOTE_BY_ID), null, 'EMOTE_BY_ID uses null prototype');

  const makeItemLab = (seed) => {
    const r = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed });
    Engine.addLobbyPlayer(r, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.addLobbyPlayer(r, { id: 'p2', name: 'Draco', charId: 'draco' });
    Engine.addLobbyPlayer(r, { id: 'p3', name: 'Ron', charId: 'ron' });
    Engine.addLobbyPlayer(r, { id: 'p4', name: 'Luna', charId: 'luna' });
    Engine.startMatch(r, { mode: 'ffa', mapIndex: 0 });
    r.status = 'playing';
    for (let y = 1; y <= 11; y++) for (let x = 1; x <= 13; x++) r.grid[y * r.gridW + x] = TILE.EMPTY;
    const [p1, p2, p3, p4] = r.players;
    p1.x = 2.5; p1.y = 5.5; p1.dir = 'right';
    p2.x = 6.5; p2.y = 5.5; p2.dir = 'left';
    p3.x = 12.5; p3.y = 2.5;
    p4.x = 12.5; p4.y = 10.5;
    return { r, p1, p2, p3, p4 };
  };

  // 1. Power Glove: pickup, throw over wall, stun enemy 0.85s, passIds prevents stuck, bounce if blocked
  {
    const { r, p1, p2 } = makeItemLab(1510);
    r.items.push({ id: 6001, kind: 'glove', x: 2.5, y: 5.5, grace: 0 });
    Engine.tick(r, Engine.DT);
    assert.equal(p1.canThrow, true, 'Glove pickup enabled canThrow');

    // Place a wall between p1 (2,5) and p2 (6,5)
    r.grid[5 * r.gridW + 4] = TILE.SOLID;
    assert.ok(Engine.placeBomb(r, p1));
    // Rising-edge bomb throw requires age > 0.18s; explicit throwBomb [F] works immediately!
    r.events = [];
    Engine.setPlayerInput(r, 'p1', { throwBomb: true });
    Engine.tick(r, Engine.DT);
    Engine.setPlayerInput(r, 'p1', {});
    assert.equal(r.thrownBombs.length, 1, 'Glove [F] threw bomb over wall');
    const snapMid = Engine.getSnapshot(r, false);
    assert.equal(snapMid.thrownBombs.length, 1, 'Snapshot exports thrownBombs');
    assert.equal(snapMid.thrownBombs[0].ownerCharId, 'harry');
    assert.equal(snapMid.thrownBombs[0].duration, 0.42);
    assert.ok(r.events.some((e) => e.kind === 'throw_bomb'));

    // Tick until bomb lands on p2 at (6,5) -> stuns p2 for 0.85s + grants passIds!
    for (let i = 0; i < 30; i++) Engine.tick(r, Engine.DT);
    assert.equal(r.thrownBombs.length, 0, 'Thrown bomb landed');
    assert.ok(p2.stunTimer > 0.7, `Enemy stunned on head hit (stunTimer=${p2.stunTimer.toFixed(2)})`);
    assert.ok(r.events.some((e) => e.kind === 'stun' && e.id === 'p2'), 'stun event emitted');

    // During stun, p2 cannot move
    const stunnedX = p2.x;
    Engine.setPlayerInput(r, 'p2', { right: true });
    for (let i = 0; i < 10; i++) Engine.tick(r, Engine.DT);
    assert.equal(p2.x, stunnedX, 'Stunned enemy cannot move');

    // After stun expires, passIds allows p2 to walk freely off the landed bomb (0 stuck!)
    p2.stunTimer = 0;
    const landedBomb = r.bombs.find((b) => Math.floor(b.x) === 6 && Math.floor(b.y) === 5);
    assert.ok(landedBomb && landedBomb.passIds.has('p2'), 'Landed thrown bomb granted passIds to stunned enemy');
    landedBomb.fuse = 5;
    for (let i = 0; i < 18; i++) Engine.tick(r, Engine.DT);
    assert.ok(p2.x > stunnedX + 0.8, `Enemy escaped landed bomb cleanly once stun ended (x=${p2.x.toFixed(2)})`);

    // Blocked target tile bounces forward 1 tile cleanly!
    r.bombs = [];
    p1.x = 2.5; p1.y = 8.5; p1.dir = 'right'; p1.bombCooldown = 0;
    r.grid[8 * r.gridW + 6] = TILE.SOLID; // Block target (6,8) -> should bounce to (7,8)!
    assert.ok(Engine.placeBomb(r, p1));
    // Age > 0.18s -> rising-edge bomb throws it!
    for (let i = 0; i < 14; i++) Engine.tick(r, Engine.DT);
    p1.prevBombPressed = false;
    Engine.setPlayerInput(r, 'p1', { bomb: true });
    Engine.tick(r, Engine.DT);
    Engine.setPlayerInput(r, 'p1', {});
    assert.equal(r.thrownBombs.length, 1, 'Rising-edge bomb threw feet bomb with age > 0.18s');
    for (let i = 0; i < 30; i++) Engine.tick(r, Engine.DT);
    const bounced = r.bombs[0];
    assert.ok(bounced && Math.floor(bounced.x) === 7 && Math.floor(bounced.y) === 8, `Blocked thrown bomb bounced forward to (7,8), got (${bounced?.x}, ${bounced?.y})`);
  }

  // 2. Shield: blocks splash hit AND blocks enemy Magic Dart (never traps or KOs!)
  {
    const { r, p1, p2 } = makeItemLab(1511);
    r.items.push({ id: 6002, kind: 'shield', x: 2.5, y: 5.5, grace: 0 });
    Engine.tick(r, Engine.DT);
    assert.equal(p1.shieldCharges, 1, 'Shield pickup granted 1 shield charge');

    // Splash hit blocked by shield
    r.events = [];
    r.splashes.push({ x: 2, y: 5, kind: 'center', timer: 0.4, ownerId: 'p2', team: 1, isBoss: false });
    Engine.tick(r, Engine.DT);
    assert.equal(p1.status, 'alive', 'Shield blocked water splash without trapping');
    assert.equal(p1.shieldCharges, 0, 'Shield consumed 1 charge');
    assert.ok(p1.invulnTimer >= 0.6, 'Shield granted 0.65s invuln');
    assert.ok(r.events.some((e) => e.kind === 'shield_block' && e.id === 'p1'), 'shield_block event emitted');

    // Enemy dart fired at UNTRAPPED shielded player preserves Protego shield (P2 v17.0 fix)
    r.splashes = [];
    p1.shieldCharges = 1; p1.invulnTimer = 0; p1.status = 'alive';
    p2.x = 5.5; p2.y = 5.5; p2.dir = 'left'; p2.darts = 2; p2.dartCooldown = 0; p2.prevDartPressed = false;
    r.events = [];
    Engine.setPlayerInput(r, 'p2', { dart: true });
    for (let i = 0; i < 20; i++) Engine.tick(r, Engine.DT);
    assert.equal(p1.shieldCharges, 1, 'Untrapped player Protego shield is NOT wasted by harmless dart');
    assert.equal(p1.status, 'alive');

    // Enemy dart fired at TRAPPED shielded player is absorbed by shield instead of instant KO
    p1.status = 'trapped'; p1.trapTimer = 4.5; p1.shieldCharges = 1; p1.invulnTimer = 0;
    p2.x = 5.5; p2.y = 5.5; p2.dir = 'left'; p2.dartCooldown = 0; p2.prevDartPressed = false;
    r.events = [];
    Engine.setPlayerInput(r, 'p2', { dart: false });
    Engine.tick(r, Engine.DT);
    Engine.setPlayerInput(r, 'p2', { dart: true });
    for (let i = 0; i < 20; i++) Engine.tick(r, Engine.DT);
    assert.equal(p1.shieldCharges, 0, 'Shield absorbed enemy Magic Dart when trapped');
    assert.equal(p1.status, 'trapped', 'Trapped player survived enemy dart thanks to shield');
    assert.ok(r.events.some((e) => e.kind === 'shield_block' && e.id === 'p1'), 'shield_block emitted on dart');
  }

  // 3. Remote Bomb [X]: pickup +3 charges, fuse 6.5s, instant remote detonate
  {
    const { r, p1 } = makeItemLab(1512);
    r.items.push({ id: 6003, kind: 'remote', x: 2.5, y: 5.5, grace: 0 });
    Engine.tick(r, Engine.DT);
    assert.equal(p1.remoteCharges, 3, 'Remote item granted 3 remote bomb charges');
    assert.ok(Engine.placeBomb(r, p1));
    assert.equal(p1.remoteCharges, 2, 'Placing remote bomb decremented remoteCharges');
    assert.equal(r.bombs[0].remote, true);
    assert.equal(r.bombs[0].fuse, 6.5, 'Remote bomb has 6.5s fuse');
    assert.equal(Engine.getSnapshot(r, false).bombs[0].remote, true, 'Snapshot exposes remote=true');

    p1.x = 2.5; p1.y = 8.5; // Move clear
    r.events = [];
    Engine.setPlayerInput(r, 'p1', { remote: true });
    Engine.tick(r, Engine.DT);
    assert.equal(r.bombs.length, 0, '[X] remote detonated all own remote bombs immediately');
    assert.ok(r.events.some((e) => e.kind === 'remote_detonate' && e.id === 'p1'), 'remote_detonate event emitted');
  }

  // 4. Loot Drop on KO & Killstreak banner events
  {
    const { r, p1, p2, p3, p4 } = makeItemLab(1513);
    // Give p2 3 collected items so KO drops 1..3 items
    p2.collectedItems.push('bomb', 'power', 'speed');
    p3.collectedItems.push('shield');
    r.events = [];
    r.items = [];

    // KO #1: p1 pops trapped p2
    p2.status = 'trapped'; p2.trapTimer = 4.0; p2.x = 2.6; p2.y = 5.5;
    Engine.tick(r, Engine.DT);
    assert.equal(p2.status, 'dead');
    assert.equal(p1.killStreak, 1);
    const lootEv = r.events.find((e) => e.kind === 'loot_drop');
    assert.ok(lootEv && lootEv.count >= 1 && lootEv.count <= 3, `KO dropped ${lootEv?.count} loot items`);
    const instantPickups = r.events.filter((e) => e.kind === 'pickup' && e.id === 'p1').length;
    assert.equal(r.items.length + instantPickups, lootEv.count, 'All dropped loot items accounted for (on arena + instant killer pickup)');

    // KO #2 within 9s -> Double Kill killstreak event!
    r.events = [];
    p3.status = 'trapped'; p3.trapTimer = 4.0; p3.x = 2.6; p3.y = 5.5;
    Engine.tick(r, Engine.DT);
    assert.equal(p3.status, 'dead');
    assert.equal(p1.killStreak, 2, '2nd rapid KO increments killStreak to 2');
    const ks2 = r.events.find((e) => e.kind === 'killstreak' && e.id === 'p1');
    assert.ok(ks2 && ks2.count === 2, 'killstreak event emitted with count=2');

    // KO #3 within 9s -> Triple Kill!
    r.events = [];
    p4.status = 'trapped'; p4.trapTimer = 4.0; p4.x = 2.6; p4.y = 5.5;
    Engine.tick(r, Engine.DT);
    assert.equal(p1.killStreak, 3, '3rd rapid KO increments killStreak to 3');
    const ks3 = r.events.find((e) => e.kind === 'killstreak' && e.id === 'p1');
    assert.ok(ks3 && ks3.count === 3, 'killstreak event emitted with count=3');
  }

  // 5. Quick Emote (triggerEmote + 1.2s anti-spam + trapped SOS allowed + prototype key guard)
  {
    const { r, p1 } = makeItemLab(1514);
    assert.equal(Engine.triggerEmote(r, 'p1', 'toString'), false, 'Prototype key rejected cleanly');
    p1.status = 'trapped'; p1.trapTimer = 4.0;
    r.events = [];
    assert.equal(Engine.triggerEmote(r, 'p1', 'sos'), true, 'Trapped player can trigger SOS emote');
    assert.equal(p1.emoteId, 'sos');
    assert.equal(p1.emoteTimer, 2.5);
    assert.ok(r.events.some((e) => e.kind === 'emote' && e.id === 'p1' && e.emoteId === 'sos'));
    assert.equal(Engine.triggerEmote(r, 'p1', 'haha'), false, 'Emote anti-spam blocks rapid repeat within 1.2s');
    for (let i = 0; i < 80; i++) Engine.tick(r, Engine.DT); // > 1.3s
    assert.equal(Engine.triggerEmote(r, 'p1', 'gg'), true, 'Emote allowed again after 1.2s cooldown');
  }
});

test('v15.0 All 4 Hogwarts Bosses (basilisk, dementor, horntail, voldemort): HP, Phase 2, unique attacks, bossDamage & rescues', () => {
  assert.equal(BOSSES.length, 4);
  assert.equal(Object.getPrototypeOf(BOSS_BY_ID), null, 'BOSS_BY_ID uses null prototype');
  assert.equal(getDefaultBossForMap(3), 'basilisk');
  assert.equal(getDefaultBossForMap(4), 'dementor');
  assert.equal(getDefaultBossForMap(5), 'dementor');
  assert.equal(getDefaultBossForMap(0), 'horntail');
  assert.equal(getDefaultBossForMap(6), 'horntail');
  assert.equal(getDefaultBossForMap(1), 'voldemort');
  assert.equal(getDefaultBossForMap(2), 'voldemort');
  assert.equal(getDefaultBossForMap(7), 'voldemort');

  const expectedHp = { basilisk: 24, dementor: 26, horntail: 28, voldemort: 32 };

  // 1. Verify each boss HP, Phase 2 transition <= 50% HP, and bossDamage tracking
  for (const [bossId, hp] of Object.entries(expectedHp)) {
    const r = Engine.createBoomRoom({ mode: 'boss', mapIndex: 3, bossId, seed: 1520 });
    Engine.addLobbyPlayer(r, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.startMatch(r, { mode: 'boss', mapIndex: 3, bossId });
    r.status = 'playing';
    assert.equal(r.boss.bossId, bossId);
    assert.equal(r.boss.maxHp, hp, `${bossId} maxHp === ${hp}`);
    assert.equal(r.boss.hp, hp);
    assert.equal(r.boss.phase, 1);

    // Drop boss right across 50% HP threshold via player splash -> increments bossDamage & fires boss_phase2 once!
    const p1 = r.players.find((q) => q.id === 'p1');
    r.boss.hp = Math.floor(hp * 0.5) + 1;
    r.boss.hitCooldown = 0;
    r.events = [];
    r.splashes.push({ x: Math.floor(r.boss.x), y: Math.floor(r.boss.y), kind: 'center', timer: 0.4, ownerId: 'p1', team: 0, isBoss: false });
    Engine.tick(r, Engine.DT);
    assert.equal(p1.bossDamage, 1, `${bossId} hit incremented p1.bossDamage`);
    assert.equal(r.boss.phase, 2, `${bossId} entered Phase 2 at <= 50% HP`);
    assert.equal(r.boss.enraged, true);
    assert.equal(r.events.filter((e) => e.kind === 'boss_phase2' && e.bossId === bossId).length, 1, `${bossId} emitted boss_phase2 once`);
  }

  // 2. Dementor: Frost mist spawns ICE_FLOOR + chills nearby players (-28% speed) + Phase 2 blink telegraph (0.65s)
  {
    const r = Engine.createBoomRoom({ mode: 'boss', mapIndex: 3, bossId: 'dementor', seed: 1521 });
    Engine.addLobbyPlayer(r, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.startMatch(r, { mode: 'boss', mapIndex: 3, bossId: 'dementor' });
    r.status = 'playing';
    for (const q of r.players) { if (q.id !== 'p1') q.status = 'dead'; }
    const p1 = r.players.find((q) => q.id === 'p1');
    r.boss.x = 7.5; r.boss.y = 6.5; r.boss.attackTimer = 0.01;
    p1.x = 5.5; p1.y = 6.5; p1.invulnTimer = 5;
    Engine.tick(r, Engine.DT);
    assert.ok(Array.from(r.grid).includes(TILE.ICE_FLOOR), 'Dementor frost mist created ICE_FLOOR tiles');
    assert.ok(p1.chillTimer > 2.0, `Dementor chilled player within 3.2 tiles (chillTimer=${p1.chillTimer.toFixed(2)})`);

    // Phase 2 Frost Blink telegraph 0.65s -> teleports to new position
    r.boss.hp = 10; r.boss.phase = 2; r.boss.specialTimer = 0.01; r.boss.attackTimer = 5;
    const oldX = r.boss.x; const oldY = r.boss.y;
    Engine.tick(r, Engine.DT);
    const snapTel = Engine.getSnapshot(r, false);
    assert.ok(snapTel.boss.telegraph && snapTel.boss.telegraph.teleportTo, 'Dementor Phase 2 exposes blink telegraph');
    for (let i = 0; i < 45; i++) Engine.tick(r, Engine.DT);
    assert.ok(Math.hypot(r.boss.x - oldX, r.boss.y - oldY) > 1.5, 'Dementor teleported after 0.65s blink telegraph');
  }

  // 3. Horntail: 0.7s flame lanes telegraph + direct flame splashes + spawns TILE.EXPLOSIVE safely (never on players)
  {
    const r = Engine.createBoomRoom({ mode: 'boss', mapIndex: 3, bossId: 'horntail', seed: 1522 });
    Engine.addLobbyPlayer(r, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.startMatch(r, { mode: 'boss', mapIndex: 3, bossId: 'horntail' });
    r.status = 'playing';
    for (const q of r.players) { if (q.id !== 'p1') q.status = 'dead'; }
    const p1 = r.players.find((q) => q.id === 'p1');
    p1.x = 1.5; p1.y = 1.5; p1.invulnTimer = 5;
    r.boss.x = 7.5; r.boss.y = 6.5; r.boss.attackTimer = 0.01;
    Engine.tick(r, Engine.DT);
    const snapTel = Engine.getSnapshot(r, false);
    assert.ok(snapTel.boss.telegraph && Array.isArray(snapTel.boss.telegraph.lanes) && snapTel.boss.telegraph.lanes.length >= 1, 'Horntail exposes boss.telegraph.lanes');
    for (let i = 0; i < 48; i++) Engine.tick(r, Engine.DT);
    assert.ok(r.splashes.some((s) => s.isBoss), 'Horntail fired direct flame lane splashes after 0.7s telegraph');
    assert.ok(Array.from(r.grid).includes(TILE.EXPLOSIVE), 'Horntail spawned Weasley Explosive Barrels');
    assert.notEqual(r.grid[Math.floor(p1.y) * r.gridW + Math.floor(p1.x)], TILE.EXPLOSIVE, 'Horntail never spawns barrel on player');
  }

  // 4. Voldemort: 0.7s teleport + Avada Kedavra cross telegraph + Phase 2 diagBlast dark bombs!
  {
    const r = Engine.createBoomRoom({ mode: 'boss', mapIndex: 3, bossId: 'voldemort', seed: 1523 });
    Engine.addLobbyPlayer(r, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.startMatch(r, { mode: 'boss', mapIndex: 3, bossId: 'voldemort' });
    r.status = 'playing';
    for (const q of r.players) { if (q.id !== 'p1') q.status = 'dead'; }
    const p1 = r.players.find((q) => q.id === 'p1');
    p1.x = 1.5; p1.y = 1.5; p1.invulnTimer = 5;
    r.boss.hp = 12; r.boss.phase = 2; r.boss.enraged = true; r.boss.attackTimer = 0.01;
    Engine.tick(r, Engine.DT);
    const snapTel = Engine.getSnapshot(r, false);
    assert.ok(snapTel.boss.telegraph && snapTel.boss.telegraph.avadaCross, 'Voldemort exposes boss.telegraph.avadaCross');
    for (let i = 0; i < 48; i++) Engine.tick(r, Engine.DT);
    assert.ok(r.splashes.some((s) => s.isBoss), 'Voldemort fired Avada Kedavra cross blast');
    assert.ok(r.bombs.some((b) => b.isBossBomb && b.diagBlast === true), 'Voldemort Phase 2 spawns 8-way diagBlast dark bombs');
  }
});

test('v15.0 Online RFC 6455 WebSocket, /api/boom/emote, bossId settings & WS host failover', async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

  const post = async (urlPath, body) => {
    const res = await fetch(base + urlPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() };
  };

  // Minimal RFC 6455 client helper built strictly on Node built-ins (http + crypto)
  const makeClientFrame = (opcode, payloadBuf) => {
    const buf = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf);
    const len = buf.length;
    const mask = crypto.randomBytes(4);
    let header;
    if (len < 126) {
      header = Buffer.allocUnsafe(2);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 0x80 | len;
    } else if (len < 65536) {
      header = Buffer.allocUnsafe(4);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.allocUnsafe(10);
      header[0] = 0x80 | (opcode & 0x0f);
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    const masked = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) masked[i] = buf[i] ^ mask[i & 3];
    return Buffer.concat([header, mask, masked]);
  };

  const connectWs = (urlPath) => new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const expectedAccept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: urlPath,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Key': key,
        'Sec-WebSocket-Version': '13'
      }
    });
    req.on('upgrade', (res, socket, head) => {
      if (res.headers['sec-websocket-accept'] !== expectedAccept) {
        socket.destroy();
        return reject(new Error('Invalid Sec-WebSocket-Accept'));
      }
      const frames = [];
      const waiters = [];
      let rawBuf = Buffer.alloc(0);

      const feed = (chunk) => {
        if (!chunk || !chunk.length) return;
        rawBuf = rawBuf.length ? Buffer.concat([rawBuf, chunk]) : Buffer.from(chunk);
        while (rawBuf.length >= 2) {
          const opcode = rawBuf[0] & 0x0f;
          let len = rawBuf[1] & 0x7f;
          let off = 2;
          if (len === 126) {
            if (rawBuf.length < 4) break;
            len = rawBuf.readUInt16BE(2);
            off = 4;
          } else if (len === 127) {
            if (rawBuf.length < 10) break;
            len = rawBuf.readUInt32BE(6);
            off = 10;
          }
          if (rawBuf.length < off + len) break;
          const payload = Buffer.from(rawBuf.subarray(off, off + len));
          rawBuf = rawBuf.subarray(off + len);
          const frame = { opcode, payload, text: opcode === 0x1 ? payload.toString('utf8') : null };
          const idx = waiters.findIndex((w) => w.pred(frame));
          if (idx >= 0) {
            const w = waiters.splice(idx, 1)[0];
            clearTimeout(w.timer);
            w.resolve(frame);
          } else {
            frames.push(frame);
          }
        }
      };

      socket.on('data', feed);
      if (head && head.length) feed(head);

      const waitForFrame = (pred, timeoutMs = 2000) => {
        const idx = frames.findIndex(pred);
        if (idx >= 0) return Promise.resolve(frames.splice(idx, 1)[0]);
        return new Promise((resW, rejW) => {
          const timer = setTimeout(() => rejW(new Error('WS frame timeout')), timeoutMs);
          waiters.push({ pred, resolve: resW, timer });
        });
      };

      resolve({
        socket,
        sendJson: (obj) => socket.write(makeClientFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8'))),
        sendRawFrame: (op, buf) => socket.write(makeClientFrame(op, buf)),
        waitForFrame,
        close: () => {
          try { socket.write(makeClientFrame(0x8, Buffer.alloc(0))); } catch (_) {}
          socket.destroy();
        }
      });
    });
    req.on('response', (res) => reject(new Error(`Unexpected HTTP ${res.statusCode}`)));
    req.on('error', reject);
    req.end();
  });

  const openSockets = [];
  try {
    // 1. Create Boss room with custom bossId, verify /api/boom/rooms & /api/boom/settings bossId switching
    const created = await post('/api/boom/create', {
      name: 'WsHost', charId: 'harry', mode: 'boss', mapIndex: 3, bossId: 'horntail'
    });
    assert.equal(created.status, 200);
    assert.equal(created.data.bossId, 'horntail', '/api/boom/create accepted bossId=horntail');
    assert.equal(created.data.snapshot.bossId, 'horntail');

    const listed1 = await (await fetch(base + '/api/boom/rooms')).json();
    assert.equal(listed1.find((r) => r.code === created.data.code)?.bossId, 'horntail', '/api/boom/rooms reports bossId');

    const setBoss = await post('/api/boom/settings', {
      code: created.data.code, id: created.data.id, token: created.data.token, mode: 'boss', mapIndex: 3, bossId: 'voldemort'
    });
    assert.equal(setBoss.status, 200);
    assert.equal(setBoss.data.bossId, 'voldemort', '/api/boom/settings switched bossId to voldemort');

    const guest = await post('/api/boom/join', { code: created.data.code, name: 'WsGuest', charId: 'hermione' });
    assert.equal(guest.status, 200);
    assert.equal(guest.data.bossId, 'voldemort');

    // 2. Reject unauthenticated WS upgrade with HTTP 403
    await assert.rejects(
      connectWs(`/api/boom/ws?code=${created.data.code}&id=${created.data.id}&token=bad-token`),
      /HTTP 403/,
      'Invalid WS token rejected with 403'
    );

    // 3. Connect both Host and Guest over RFC 6455 WebSocket & verify initial snapshot
    const wsHost = await connectWs(`/api/boom/ws?code=${created.data.code}&id=${created.data.id}&token=${created.data.token}`);
    openSockets.push(wsHost);
    const snap1Frame = await wsHost.waitForFrame((f) => f.opcode === 0x1 && f.text.includes('"code"'));
    const snap1 = JSON.parse(snap1Frame.text);
    assert.equal(snap1.code, created.data.code);
    assert.equal(snap1.bossId, 'voldemort');

    const wsGuest = await connectWs(`/api/boom/ws?code=${created.data.code}&id=${guest.data.id}&token=${guest.data.token}`);
    openSockets.push(wsGuest);
    await wsGuest.waitForFrame((f) => f.opcode === 0x1 && f.text.includes('"code"'));
    assert.equal(boomSockets.has(created.data.id), true);
    assert.equal(boomSockets.has(guest.data.id), true);

    // 4. Test JSON ping -> pong AND RFC 6455 control Ping (0x9) -> Pong (0xA)
    wsHost.sendJson({ type: 'ping', ts: 12345 });
    const pongJsonFrame = await wsHost.waitForFrame((f) => f.opcode === 0x1 && f.text.includes('"pong"'));
    const pongMsg = JSON.parse(pongJsonFrame.text);
    assert.equal(pongMsg.type, 'pong');
    assert.equal(pongMsg.ts, 12345);
    assert.equal(typeof pongMsg.serverTime, 'number');

    wsHost.sendRawFrame(0x9, Buffer.from('hb-v15'));
    const pongCtrl = await wsHost.waitForFrame((f) => f.opcode === 0xA);
    assert.equal(pongCtrl.payload.toString('utf8'), 'hb-v15', 'RFC 6455 Ping(0x9) echoed via Pong(0xA)');

    // 5. Start match -> verify boss is Voldemort (32 HP), test WS input + WS emote + POST /api/boom/emote!
    const started = await post('/api/boom/start', { code: created.data.code, id: created.data.id, token: created.data.token });
    assert.equal(started.status, 200);
    const activeRoom = boomRooms.get(created.data.code);
    assert.equal(activeRoom.boss.bossId, 'voldemort');
    assert.equal(activeRoom.boss.maxHp, 32);
    activeRoom.status = 'playing';

    wsHost.sendJson({ type: 'input', input: { right: true, ultimate: true, remote: true, throwBomb: true } });
    await new Promise((resolve) => setTimeout(resolve, 40));
    const hostMp = activeRoom.players.find((p) => p.id === created.data.id);
    assert.equal(hostMp.input.right, true, 'WS input applied to player');
    assert.equal(hostMp.input.ultimate, true, 'WS input sanitized ultimate');
    assert.equal(hostMp.input.remote, true, 'WS input sanitized remote');
    assert.equal(hostMp.input.throwBomb, true, 'WS input sanitized throwBomb');

    wsHost.sendJson({ type: 'emote', emoteId: 'gg' });
    const emoteFrame = await wsGuest.waitForFrame((f) => f.opcode === 0x1 && f.text.includes('"kind":"emote"'));
    const emoteSnap = JSON.parse(emoteFrame.text);
    assert.ok(emoteSnap.events.some((e) => e.kind === 'emote' && e.emoteId === 'gg' && e.id === created.data.id), 'WS emote broadcast to guest');

    // HTTP POST /api/boom/emote (valid + invalid)
    const badEmote = await post('/api/boom/emote', { code: created.data.code, id: guest.data.id, token: guest.data.token, emoteId: 'invalid_emote' });
    assert.equal(badEmote.status, 400, 'Invalid emoteId rejected with 400');
    const okEmote = await post('/api/boom/emote', { code: created.data.code, id: guest.data.id, token: guest.data.token, emoteId: 'sos' });
    assert.equal(okEmote.status, 200);
    assert.equal(okEmote.data.ok, true, 'POST /api/boom/emote triggered sos');

    // 6. Verify PWA routes (/manifest.webmanifest & /sw.js)
    const manifestRes = await fetch(base + '/manifest.webmanifest');
    assert.equal(manifestRes.status, 200, 'GET /manifest.webmanifest returns 200');
    assert.match(manifestRes.headers.get('content-type') || '', /application\/manifest\+json/);
    const manifestData = await manifestRes.json();
    assert.equal(manifestData.name, 'HOGWARTS BOOM ONLINE');

    const swRes = await fetch(base + '/sw.js');
    assert.equal(swRes.status, 200, 'GET /sw.js returns 200');
    assert.match(swRes.headers.get('content-type') || '', /text\/javascript/);
    assert.equal(swRes.headers.get('service-worker-allowed'), '/');
    assert.match(swRes.headers.get('cache-control') || '', /no-store/);

    // 7. Oversized payload (> 8192 bytes) safely triggers Close 1009 & host failover transfers host to guest!
    wsHost.sendRawFrame(0x1, Buffer.alloc(9000, 0x41));
    const closeFrame = await wsHost.waitForFrame((f) => f.opcode === 0x8);
    assert.equal(closeFrame.payload.readUInt16BE(0), 1009, 'Oversized WS frame closed with RFC 6455 status 1009');
    wsHost.close();
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(activeRoom.host, guest.data.id, 'Host transferred cleanly to connected WS guest on disconnect');

    wsGuest.close();
    await post('/api/boom/leave', { code: created.data.code, id: created.data.id, token: created.data.token });
    await post('/api/boom/leave', { code: created.data.code, id: guest.data.id, token: guest.data.token });
    assert.equal(boomRooms.has(created.data.code), false, 'Room cleaned up cleanly');
  } finally {
    for (const ws of openSockets) ws.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
test('v16.4 AAA QA Regression: snapshot bomb ownerId, /favicon.svg route, HTTP 413 byte limit & RFC 6455 unmasked 1002', async () => {
  // 1. Snapshot bombs expose exact ownerId even when two players choose the same character
  const room = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, seed: 42 });
  Engine.addLobbyPlayer(room, { id: 'p_a', name: 'HarryA', charId: 'harry' });
  Engine.addLobbyPlayer(room, { id: 'p_b', name: 'HarryB', charId: 'harry' });
  Engine.startMatch(room, { mode: 'ffa', mapIndex: 0 });
  room.status = 'playing';
  room.countdown = 0;
  Engine.setPlayerInput(room, 'p_a', { bomb: true });
  Engine.setPlayerInput(room, 'p_b', { bomb: true });
  Engine.tick(room, Engine.DT);
  const snap = Engine.getSnapshot(room, false);
  const bombA = snap.bombs.find((b) => b.ownerId === 'p_a');
  const bombB = snap.bombs.find((b) => b.ownerId === 'p_b');
  assert.ok(bombA && bombB, 'Both same-char players expose distinct ownerId on snap.bombs');
  assert.equal(bombA.ownerCharId, 'harry');
  assert.equal(bombB.ownerCharId, 'harry');

  // 2. Server route /favicon.svg, HTTP 413 on >8192 bytes, and RFC 6455 close 1002 on unmasked client frame
  const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const fav = await fetch(base + '/favicon.svg');
    assert.equal(fav.status, 200, 'GET /favicon.svg returns 200');
    assert.match(fav.headers.get('content-type') || '', /image\/svg\+xml/);

    // Multi-byte UTF-8 body exceeding 8192 bytes cleanly returns 413
    const overRes = await new Promise((resolve, reject) => {
      const payload = Buffer.from(JSON.stringify({ name: 'ệ'.repeat(3000) }), 'utf8'); // > 9000 bytes
      const req = http.request({
        host: '127.0.0.1',
        port,
        path: '/api/boom/create',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length }
      }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', (err) => {
        if (err.code === 'ECONNRESET') return; // may fire after 413 response
        reject(err);
      });
      req.end(payload);
    });
    assert.equal(overRes, 413, 'UTF-8 >8192 byte POST rejected with 413');

    // RFC 6455 unmasked client frame rejected with protocol error 1002
    const cRes = await (await fetch(base + '/api/boom/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'MaskTest', charId: 'harry', mode: 'ffa', mapIndex: 0 })
    })).json();
    const closeCode = await new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
      const req = http.request({
        host: '127.0.0.1',
        port,
        path: `/api/boom/ws?code=${cRes.code}&id=${cRes.id}&token=${cRes.token}`,
        headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Key': key, 'Sec-WebSocket-Version': '13' }
      });
      req.on('upgrade', (res, sock) => {
        assert.equal(res.headers['sec-websocket-accept'], crypto.createHash('sha1').update(key + WS_GUID).digest('base64'));
        let buf = Buffer.alloc(0);
        sock.on('data', (chunk) => {
          buf = Buffer.concat([buf, chunk]);
          // Scan frames for Close (opcode 0x8)
          let off = 0;
          while (buf.length - off >= 2) {
            const op = buf[off] & 0x0f;
            let len = buf[off + 1] & 0x7f;
            let hLen = 2;
            if (len === 126) { if (buf.length - off < 4) break; len = buf.readUInt16BE(off + 2); hLen = 4; }
            if (buf.length - off < hLen + len) break;
            if (op === 0x8 && len >= 2) {
              const code = buf.readUInt16BE(off + hLen);
              sock.destroy();
              return resolve(code);
            }
            off += hLen + len;
          }
        });
        // Send UNMASKED client text frame ("{}") — violates RFC 6455 section 5.1!
        sock.write(Buffer.from([0x81, 0x02, 0x7b, 0x7d]));
      });
      req.on('error', reject);
      req.end();
    });
    assert.equal(closeCode, 1002, 'Unmasked client WS frame closed with RFC 6455 protocol error 1002');

    await fetch(base + '/api/boom/leave', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: cRes.code, id: cRes.id, token: cRes.token })
    });
    assert.equal(boomRooms.has(cRes.code), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test('v16.5 PC-Feel Mobile Steering: Dynamic Floating Anchor 90deg/180deg turns, Quick-Tap isolation & Safe Turn Buffering', async () => {
  const { pathToFileURL } = require('node:url');
  const steer = await import(pathToFileURL(path.join(__dirname, '..', 'boom', 'shared', 'mobile-steer.mjs')).href);
  const { createDynamicSwipeController, resolveBufferedTurn, dirToFlags } = steer;

  // 1. Quick Tap (< 10px jitter, < 280ms) stays stationary during touch and triggers Tap-to-Move on release
  const ctrl = createDynamicSwipeController();
  ctrl.begin(120, 400, 1000);
  const jitter = ctrl.move(125, 403, 1040);
  assert.equal(jitter.engaged, false, 'Micro finger jitter < 10px does not trigger swipe');
  assert.equal(ctrl.getVisualState(), null, 'No floating compass shown during quick tap');
  const tapEnd = ctrl.end(1120, false);
  assert.equal(tapEnd.wasQuickTap, true, 'Clean short tap qualifies as Tap-to-Move');

  // 2. Long swipe right -> instant 90deg L-turn UP (only 14px!) -> instant 90deg LEFT (only 14px!) -> instant 180deg RIGHT!
  ctrl.begin(80, 420, 2000);
  let r = ctrl.move(92, 420, 2020);
  assert.equal(r.engaged, true);
  assert.equal(r.dir, 'right', '12px rightward nudge immediately locks right');

  // Slide far right (180px across screen) — floating anchor must follow within 26px radius
  for (let x = 100; x <= 260; x += 16) {
    r = ctrl.move(x, 420, 2020 + x);
  }
  assert.equal(r.dir, 'right');
  const vis = ctrl.getVisualState();
  assert.ok(vis && Math.hypot(vis.fingerClientX - vis.anchorClientX, vis.fingerClientY - vis.anchorClientY) <= 26.1, 'Dynamic anchor tethers smoothly behind thumb');

  // Sudden 90deg L-turn UP with just 14px thumb bend!
  r = ctrl.move(260, 406, 2320);
  assert.equal(r.dir, 'up', '14px upward flick triggers instant 90deg L-turn without recrossing origin');
  assert.equal(r.prevDir, 'right');
  assert.equal(r.changed, true);

  // Follow immediately with 14px LEFT bend (tight U-dodge around a 1-tile pillar!)
  r = ctrl.move(246, 406, 2360);
  assert.equal(r.dir, 'left', 'Immediate 14px leftward flick completes tight right->up->left dodge');
  assert.equal(r.prevDir, 'up');

  // Emergency 180deg U-turn RIGHT with just 14px reversal!
  r = ctrl.move(260, 406, 2400);
  assert.equal(r.dir, 'right', '14px reversal triggers instant 180deg U-turn to dodge bombs');

  // Lifting finger ends swipe cleanly (NOT quick tap)
  const lift = ctrl.end(2450, false);
  assert.equal(lift.wasQuickTap, false);
  assert.equal(ctrl.getVisualState(), null);

  // 3. Smart Corridor Turn Buffering around pillar (2,2) into open corner (3,3)->(3,2)
  const openSet = new Set(['2,3', '3,3', '3,2', '4,3']);
  const isSafe = (tx, ty) => openSet.has(`${tx},${ty}`);

  // Player running right at x=2.55 flicks UP early -> buffered as 'right' to glide past pillar (2,2)!
  const earlyTurn = resolveBufferedTurn({
    wantDir: 'up',
    prevDir: 'right',
    lastDirChangeAt: 5000,
    now: 5080,
    playerX: 2.55,
    playerY: 3.5,
    gridW: 15,
    gridH: 13,
    isSafeWalkable: isSafe
  });
  assert.equal(earlyTurn.outDir, 'right', 'Early turn before pillar smoothly continues right toward corner');
  assert.equal(earlyTurn.buffered, true);
  assert.deepEqual(dirToFlags(earlyTurn.outDir), { up: false, down: false, left: false, right: true });

  // Once player crosses into corner tile (3,3), immediately snaps UP into open alley (3,2)!
  const atCorner = resolveBufferedTurn({
    wantDir: 'up',
    prevDir: 'right',
    lastDirChangeAt: 5000,
    now: 5140,
    playerX: 3.05,
    playerY: 3.5,
    gridW: 15,
    gridH: 13,
    isSafeWalkable: isSafe
  });
  assert.equal(atCorner.outDir, 'up', 'Snaps immediately to UP as soon as open alley tile is reached');
  assert.equal(atCorner.buffered, false);

  // Safety guard: if corner tile (3,3) has a bomb/splash (not safe), NEVER auto-glide into danger!
  const blockedCorner = resolveBufferedTurn({
    wantDir: 'up',
    prevDir: 'right',
    lastDirChangeAt: 5000,
    now: 5080,
    playerX: 2.55,
    playerY: 3.5,
    gridW: 15,
    gridH: 13,
    isSafeWalkable: (tx, ty) => tx !== 3 || ty !== 3 ? isSafe(tx, ty) : false
  });
  assert.equal(blockedCorner.outDir, 'up', 'Refuses to buffer forward into a bomb/splash-blocked corner');
  assert.equal(blockedCorner.buffered, false);

  // Dead-end guard: if (3,2) is solid, turn UP immediately (allows aiming Magic Dart / kicking bomb)
  const noAlley = resolveBufferedTurn({
    wantDir: 'up',
    prevDir: 'right',
    lastDirChangeAt: 5000,
    now: 5080,
    playerX: 2.55,
    playerY: 3.5,
    gridW: 15,
    gridH: 13,
    isSafeWalkable: (tx, ty) => (tx === 3 && ty === 2 ? false : isSafe(tx, ty))
  });
  assert.equal(noAlley.outDir, 'up', 'Turns immediately when no open alley exists ahead');
  assert.equal(noAlley.buffered, false);

  // Expiry guard: after 300ms window, stops buffering
  const expired = resolveBufferedTurn({
    wantDir: 'up',
    prevDir: 'right',
    lastDirChangeAt: 5000,
    now: 5350,
    playerX: 2.55,
    playerY: 3.5,
    gridW: 15,
    gridH: 13,
    isSafeWalkable: isSafe
  });
  assert.equal(expired.outDir, 'up');
  assert.equal(expired.buffered, false);
});

test('v16.6 Store & 4-Starter Lock: only Harry, Hermione, Ron & Dobby unlocked initially; 16 wizards require Store purchase', async () => {
  const { pathToFileURL } = require('node:url');
  const store = await import(pathToFileURL(path.join(__dirname, '..', 'boom', 'shared', 'store-catalog.mjs')).href);
  const {
    STARTER_CHAR_IDS,
    STARTING_GALLEONS,
    STORE_CHARACTER_OFFERS,
    STORE_OFFER_BY_ID,
    GALLEON_PACKS,
    createDefaultStoreState,
    isCharacterUnlocked,
    getUnlockedCharacters,
    getOrderedRosterForDock,
    resolvePlayableCharId,
    purchaseCharacter,
    addGalleons,
    computeMatchGalleonReward
  } = store;

  // 1. Exactly 4 starters: harry, hermione, ron, dobby
  assert.deepEqual([...STARTER_CHAR_IDS], ['harry', 'hermione', 'ron', 'dobby']);
  assert.equal(STORE_CHARACTER_OFFERS.length, CHARACTERS.length, 'Every catalog wizard has a Store offer');
  assert.ok(GALLEON_PACKS.length >= 4, 'Gringotts Vault defines at least 4 Galleon packs');

  const init = createDefaultStoreState();
  assert.equal(init.galleons, STARTING_GALLEONS);
  assert.deepEqual(init.unlockedChars, ['harry', 'hermione', 'ron', 'dobby']);
  assert.equal(getUnlockedCharacters(init).length, 4);

  // 2. All 4 starters unlocked; all other 16 wizards strictly locked with positive price > starting galleons
  let lockedCount = 0;
  for (const c of CHARACTERS) {
    const offer = STORE_OFFER_BY_ID[c.id];
    assert.ok(offer, `Offer exists for ${c.id}`);
    if (STARTER_CHAR_IDS.includes(c.id)) {
      assert.equal(isCharacterUnlocked(init, c.id), true, `Starter ${c.id} must be unlocked`);
      assert.equal(offer.price, 0, `Starter ${c.id} price must be 0`);
      assert.equal(resolvePlayableCharId(init, c.id), c.id);
    } else {
      lockedCount++;
      assert.equal(isCharacterUnlocked(init, c.id), false, `Non-starter ${c.id} must start locked`);
      assert.ok(offer.price > STARTING_GALLEONS, `Non-starter ${c.id} price (${offer.price}) exceeds starting balance so Store payment is required`);
      assert.equal(resolvePlayableCharId(init, c.id), 'harry', `Locked ${c.id} cannot be played — falls back to harry`);
    }
  }
  assert.equal(lockedCount, 16, 'Exactly 16 wizards start locked');

  // 3. Dock ordering places the 4 unlocked starters first, followed by 16 locked wizards
  const dockOrder = getOrderedRosterForDock(init);
  assert.equal(dockOrder.length, 20);
  assert.deepEqual(dockOrder.slice(0, 4).map((c) => c.id), ['harry', 'hermione', 'ron', 'dobby']);

  // 4. Attempting to buy a locked wizard with insufficient Galleons fails cleanly without changing state
  const failBuy = purchaseCharacter(init, 'luna');
  assert.equal(failBuy.ok, false);
  assert.equal(failBuy.reason, 'insufficient_galleons');
  assert.equal(failBuy.missing, STORE_OFFER_BY_ID.luna.price - STARTING_GALLEONS);
  assert.equal(failBuy.state.galleons, STARTING_GALLEONS);
  assert.equal(isCharacterUnlocked(failBuy.state, 'luna'), false);

  // 5. Earn Galleons from matches / Gringotts top-up -> buy Luna -> permanently unlocked & playable, no double charge!
  const winReward = computeMatchGalleonReward({ mode: 'ffa', didWin: true, kills: 3, rescues: 1 });
  assert.ok(winReward.amount >= 200, 'Winning FFA awards meaningful Galleons');
  const bossStageReward = computeMatchGalleonReward({ mode: 'adventure', didWin: true, starsEarned: 3, isBossStage: true });
  assert.equal(bossStageReward.amount, 340, '3-star Adventure Boss stage awards 340 Galleons');

  const fundAmt = STORE_OFFER_BY_ID.luna.price;
  const funded = addGalleons(init, fundAmt);
  assert.equal(funded.ok, true);
  assert.equal(funded.state.galleons, STARTING_GALLEONS + fundAmt);

  const buyLuna = purchaseCharacter(funded.state, 'luna');
  assert.equal(buyLuna.ok, true);
  assert.equal(buyLuna.spent, STORE_OFFER_BY_ID.luna.price);
  assert.equal(buyLuna.state.galleons, STARTING_GALLEONS + fundAmt - STORE_OFFER_BY_ID.luna.price);
  assert.equal(isCharacterUnlocked(buyLuna.state, 'luna'), true);
  assert.equal(resolvePlayableCharId(buyLuna.state, 'luna'), 'luna');
  assert.equal(getUnlockedCharacters(buyLuna.state).length, 5);

  // Verify ALL 16 paid wizards are priced >= 200,000 Galleons
  for (const offer of STORE_CHARACTER_OFFERS) {
    if (!offer.isStarter) assert.ok(offer.price >= 200000, `Paid wizard ${offer.charId} price (${offer.price}) >= 200,000`);
  }

  // Duplicate purchase is rejected safely without deducting Galleons again
  const dupBuy = purchaseCharacter(buyLuna.state, 'luna');
  assert.equal(dupBuy.ok, false);
  assert.equal(dupBuy.reason, 'already_unlocked');
  assert.equal(dupBuy.state.galleons, buyLuna.state.galleons);
  assert.equal(buyLuna.state.selectedCharId, 'luna', 'Purchasing Luna auto-equips Luna for cross-page persistence');

  // 6. Standalone store.html and /store routes serve 200 HTML cleanly
  const { server } = require('../server.cjs');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    for (const p of ['/store.html', '/store']) {
      const r = await fetch(`http://127.0.0.1:${port}${p}`);
      assert.equal(r.status, 200, `GET ${p} returns 200`);
      assert.ok((r.headers.get('content-type') || '').includes('text/html'), `GET ${p} returns text/html`);
      const html = await r.text();
      assert.ok(html.includes('CỬA HÀNG HẺM XÉO') && html.includes('./src/store-page.js'), `GET ${p} renders standalone store page`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test('v16.8 Daily Quests & 7-Day Check-In: deterministic rotation, 7-day cycle streak, quest progress & 3/3 bonus chest', async () => {
  const dq = await import('../boom/shared/daily-quests.mjs');
  const {
    CHECKIN_REWARDS,
    DAILY_BONUS_REWARD,
    DAILY_QUEST_BY_ID,
    diffCalendarDays,
    getDailyQuestsForDate,
    createDefaultQuestState,
    normalizeQuestState,
    getCheckInStatus,
    claimDailyCheckIn,
    applyQuestProgress,
    claimQuestReward,
    getDailyQuestSummary,
    claimDailyBonusChest,
    countClaimableRewards
  } = dq;

  assert.equal(CHECKIN_REWARDS.length, 7, '7-day check-in schedule defined');
  assert.equal(diffCalendarDays('2026-12-08', '2026-12-09'), 1);
  assert.equal(diffCalendarDays('2026-12-31', '2027-01-01'), 1, 'Year rollover diff === 1');
  assert.equal(diffCalendarDays('2026-12-08', '2026-12-10'), 2);

  // 1. Deterministic 3-quest rotation across 3 distinct metrics
  const dayA = getDailyQuestsForDate('2026-12-08');
  const dayA2 = getDailyQuestsForDate('2026-12-08');
  assert.equal(dayA.length, 3);
  assert.deepEqual(dayA.map((q) => q.id), dayA2.map((q) => q.id));
  assert.equal(new Set(dayA.map((q) => q.metric)).size, 3, 'All 3 daily quests track distinct metrics');

  // 2. Fresh state starts with 1 claimable reward (Day 1 check-in)
  let qState = createDefaultQuestState('2026-12-08');
  assert.equal(countClaimableRewards(qState, '2026-12-08'), 1);

  // 3. Consecutive 7-day check-in cycle + same-day double-claim guard + Cycle 2 Day 1 rollover
  const days = ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'];
  let totalCheckInGold = 0;
  for (let i = 0; i < days.length; i++) {
    const res = claimDailyCheckIn(qState, days[i]);
    assert.equal(res.ok, true, `Day ${i + 1} claim succeeds`);
    assert.equal(res.day, i + 1);
    assert.equal(res.streak, i + 1);
    totalCheckInGold += res.reward;
    qState = res.state;
    // Same-day repeat claim blocked
    const dup = claimDailyCheckIn(qState, days[i]);
    assert.equal(dup.ok, false);
    assert.equal(dup.reason, 'already_claimed_today');
  }
  assert.equal(totalCheckInGold, 2690, 'Full 7-day cycle pays 2,690 Galleons');
  assert.equal(qState.checkIn.cyclesCompleted, 1);

  // Day 8 consecutive starts Cycle 2 at Day 1 while preserving streak = 8
  const day8Status = getCheckInStatus(qState, '2026-12-15');
  assert.equal(day8Status.canClaimToday, true);
  assert.equal(day8Status.nextDay, 1);
  assert.equal(day8Status.claimedDaysInCycle, 0);
  const day8Claim = claimDailyCheckIn(qState, '2026-12-15');
  assert.equal(day8Claim.ok, true);
  assert.equal(day8Claim.day, 1);
  assert.equal(day8Claim.streak, 8);
  qState = day8Claim.state;

  // Missing a day (jumping from 12-15 to 12-17) gracefully resets streak to Day 1
  const missedStatus = getCheckInStatus(qState, '2026-12-17');
  assert.equal(missedStatus.canClaimToday, true);
  assert.equal(missedStatus.nextDay, 1);
  assert.equal(missedStatus.streak, 0);

  // 4. Quest progress, completion, claim & 3/3 Bonus Chest
  const today = '2026-12-15';
  const summary0 = getDailyQuestSummary(qState, today);
  assert.equal(summary0.completedCount, 0);
  assert.equal(claimDailyBonusChest(qState, today).ok, false, 'Bonus chest locked before 3/3 completion');

  // Satisfy all 3 quests on this date via telemetry deltas
  const deltas = {};
  for (const q of summary0.items) {
    deltas[q.metric] = q.target + 5; // tests capping at target
  }
  const prog = applyQuestProgress(qState, deltas, today);
  assert.equal(prog.changed, true);
  assert.equal(prog.newlyCompleted.length, 3);
  qState = prog.state;
  assert.equal(countClaimableRewards(qState, today), 4, '3 completed quests + 1 bonus chest claimable');

  for (const entry of qState.quests) {
    const def = DAILY_QUEST_BY_ID[entry.id];
    assert.equal(entry.progress, def.target, 'Quest progress capped exactly at target');
    const cRes = claimQuestReward(qState, entry.id, today);
    assert.equal(cRes.ok, true);
    assert.equal(cRes.reward, def.reward);
    qState = cRes.state;
    // Double claim rejected
    assert.equal(claimQuestReward(qState, entry.id, today).ok, false);
  }

  const bonusRes = claimDailyBonusChest(qState, today);
  assert.equal(bonusRes.ok, true);
  assert.equal(bonusRes.reward, DAILY_BONUS_REWARD);
  qState = bonusRes.state;
  assert.equal(countClaimableRewards(qState, today), 0, 'All rewards claimed for today');

  // Next calendar day resets quests to 0/3 while preserving check-in streak!
  const nextDayState = normalizeQuestState(qState, '2026-12-16');
  assert.equal(nextDayState.dateKey, '2026-12-16');
  assert.equal(nextDayState.quests.every((q) => q.progress === 0 && !q.claimed), true);
  assert.equal(nextDayState.bonusClaimed, false);
  assert.equal(nextDayState.checkIn.streak, 8, 'Check-in streak preserved across daily quest reset');
});

test('v16.8 Cosmetics Store (Balloon Skins & Footstep Trails) & Engine snapshot splash ownerId', async () => {
  const store = await import('../boom/shared/store-catalog.mjs');
  const {
    BALLOON_SKINS,
    BALLOON_SKIN_BY_ID,
    TRAIL_SKINS,
    TRAIL_SKIN_BY_ID,
    DEFAULT_BALLOON_ID,
    DEFAULT_TRAIL_ID,
    createDefaultStoreState,
    normalizeStoreState,
    isBalloonUnlocked,
    isTrailUnlocked,
    resolveEquippedBalloonId,
    resolveEquippedTrailId,
    purchaseBalloonSkin,
    purchaseTrailSkin,
    addGalleons
  } = store;

  assert.equal(BALLOON_SKINS.length, 7, '7 Balloon Skins (1 starter + 6 unlockables)');
  assert.equal(TRAIL_SKINS.length, 6, '6 Footstep Trails (1 starter + 5 unlockables)');

  // 1. Default & v1->v2 migration safety
  const legacyV1 = { version: 1, galleons: 900, unlockedChars: ['harry', 'hermione', 'ron', 'dobby'], selectedCharId: 'ron' };
  const migrated = normalizeStoreState(legacyV1);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.galleons, 900);
  assert.equal(migrated.selectedCharId, 'ron');
  assert.deepEqual(migrated.unlockedBalloons, [DEFAULT_BALLOON_ID]);
  assert.equal(migrated.selectedBalloonId, DEFAULT_BALLOON_ID);
  assert.deepEqual(migrated.unlockedTrails, [DEFAULT_TRAIL_ID]);
  assert.equal(migrated.selectedTrailId, DEFAULT_TRAIL_ID);
  assert.equal(resolveEquippedBalloonId(migrated, 'phoenix'), DEFAULT_BALLOON_ID);
  assert.equal(resolveEquippedTrailId(migrated, 'galleon_shower'), DEFAULT_TRAIL_ID);

  // 2. Insufficient Galleons guard on Legendary Phoenix Balloon (520,000) & verify all paid cosmetics >= 200,000
  for (const b of BALLOON_SKINS) {
    if (!b.isStarter) assert.ok(b.price >= 200000, `Paid balloon ${b.id} price (${b.price}) >= 200,000`);
  }
  for (const t of TRAIL_SKINS) {
    if (!t.isStarter) assert.ok(t.price >= 200000, `Paid trail ${t.id} price (${t.price}) >= 200,000`);
  }
  const init = createDefaultStoreState();
  const failBal = purchaseBalloonSkin(init, 'phoenix');
  assert.equal(failBal.ok, false);
  assert.equal(failBal.reason, 'insufficient_galleons');
  assert.equal(failBal.missing, BALLOON_SKIN_BY_ID.phoenix.price - init.galleons);

  // 3. Fund wallet -> purchase Phoenix Balloon & Galleon Shower Trail -> auto-equipped + no double charge
  const cosFund = BALLOON_SKIN_BY_ID.phoenix.price + TRAIL_SKIN_BY_ID.galleon_shower.price;
  const funded = addGalleons(init, cosFund).state;
  const buyBal = purchaseBalloonSkin(funded, 'phoenix');
  assert.equal(buyBal.ok, true);
  assert.equal(buyBal.spent, BALLOON_SKIN_BY_ID.phoenix.price);
  assert.equal(isBalloonUnlocked(buyBal.state, 'phoenix'), true);
  assert.equal(buyBal.state.selectedBalloonId, 'phoenix');
  assert.equal(purchaseBalloonSkin(buyBal.state, 'phoenix').reason, 'already_unlocked');

  const buyTrl = purchaseTrailSkin(buyBal.state, 'galleon_shower');
  assert.equal(buyTrl.ok, true);
  assert.equal(buyTrl.spent, TRAIL_SKIN_BY_ID.galleon_shower.price);
  assert.equal(isTrailUnlocked(buyTrl.state, 'galleon_shower'), true);
  assert.equal(buyTrl.state.selectedTrailId, 'galleon_shower');
  assert.equal(buyTrl.state.galleons, 500, 'Exact remaining balance: STARTING_GALLEONS (500)');
  assert.equal(purchaseTrailSkin(buyTrl.state, 'galleon_shower').reason, 'already_unlocked');

  // 4. Engine snapshot includes additive ownerId on splashes for per-player Balloon Skin splash rendering
  const Engine = await import('../boom/shared/boom-engine.mjs');
  const room = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, online: false, seed: 42 });
  Engine.addLobbyPlayer(room, { id: 'p1', name: 'Harry', charId: 'harry' });
  Engine.startMatch(room, { mode: 'ffa', mapIndex: 0 });
  room.status = 'playing';
  Engine.setPlayerInput(room, 'p1', { bomb: true });
  Engine.tick(room, Engine.DT);
  Engine.setPlayerInput(room, 'p1', { bomb: false });
  assert.ok(room.bombs.length >= 1, 'Player placed a bomb');
  room.bombs[0].fuse = 0.01;
  Engine.tick(room, Engine.DT);
  const snap = Engine.getSnapshot(room, true);
  assert.ok(snap.splashes.length >= 1, 'Bomb detonated into splashes');
  assert.equal(snap.splashes[0].ownerId, 'p1', 'Snapshot splash carries additive ownerId matching bomb owner');
});

test('v17.0 AAA Engine & Economy Regressions: Glove airborne maxBombs, Clock-Rollback guard, Cosmetic replication, Boss parity & Mutual-KO draw', async () => {
  const Engine = await import('../boom/shared/boom-engine.mjs');
  const Quests = await import('../boom/shared/daily-quests.mjs');

  // 1. P0 Power Glove [F] maxBombs exploit fix: airborne thrown bombs still count against p.maxBombs!
  {
    const room = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, online: false, seed: 1701 });
    Engine.addLobbyPlayer(room, { id: 'p1', name: 'Harry', charId: 'harry', balloonId: 'phoenix', trailId: 'galleon_shower' });
    Engine.startMatch(room, { mode: 'ffa', mapIndex: 0 });
    room.status = 'playing';
    const p1 = room.players.find((p) => p.id === 'p1');
    p1.x = 3.5; p1.y = 5.5; p1.dir = 'right';
    p1.maxBombs = 1; p1.canThrow = true; p1.throwCooldown = 0;
    // Clear landing corridor
    for (let x = 2; x <= 9; x++) room.grid[5 * room.gridW + x] = TILE.EMPTY;

    assert.ok(Engine.placeBomb(room, p1), 'Placed 1st bomb up to maxBombs=1');
    assert.equal(room.bombs.length, 1);

    // Throw the bomb so it becomes airborne in room.thrownBombs
    p1.prevThrowPressed = false;
    Engine.setPlayerInput(room, 'p1', { throwBomb: true });
    Engine.tick(room, Engine.DT);
    assert.equal(room.bombs.length, 0, 'Bomb lifted off ground');
    assert.equal(room.thrownBombs.length, 1, 'Bomb is airborne in thrownBombs');
    assert.ok(p1.throwCooldown > 0, 'Throw cooldown active to prevent frame-spam');

    // Attempt to place a 2nd bomb while 1st is airborne -> MUST BE REFUSED!
    assert.equal(Engine.placeBomb(room, p1), false, 'Airborne thrown bomb still counts toward maxBombs=1');

    // Verify cosmetic replication on players, thrownBombs, bombs, splashes
    const snapAir = Engine.getSnapshot(room, false);
    assert.equal(snapAir.players.find((p) => p.id === 'p1')?.balloonId, 'phoenix');
    assert.equal(snapAir.players.find((p) => p.id === 'p1')?.trailId, 'galleon_shower');
    assert.equal(snapAir.thrownBombs[0]?.balloonId, 'phoenix', 'Airborne thrown bomb replicates balloonId');

    // Also verify omitEvents option returns events: [] without mutating room.events
    room.events.push({ kind: 'pickup', id: 'p1', x: 3.5, y: 5.5 });
    const snapOmit = Engine.getSnapshot(room, false, { omitEvents: true });
    assert.deepEqual(snapOmit.events, [], 'omitEvents returns empty events array');
    assert.ok(room.events.length >= 1, 'omitEvents does not flush room.events');
  }

  // 2. P1 Clock-Rollback Exploit Fix & Invalid Date Validation in daily-quests.mjs
  {
    let qState = Quests.createDefaultQuestState('2026-06-10');
    const c1 = Quests.claimDailyCheckIn(qState, '2026-06-10');
    assert.equal(c1.ok, true);
    qState = c1.state;
    const c2 = Quests.claimDailyCheckIn(qState, '2026-06-11');
    assert.equal(c2.ok, true);
    assert.equal(c2.state.checkIn.streak, 2);
    qState = c2.state;

    // Roll device clock backward to 2026-06-09 -> MUST refuse claim & preserve streak!
    const rollbackStatus = Quests.getCheckInStatus(qState, '2026-06-09');
    assert.equal(rollbackStatus.canClaimToday, false, 'Clock rollback blocked from claiming');
    assert.equal(rollbackStatus.clockRollback, true, 'Clock rollback flagged');
    assert.equal(rollbackStatus.streak, 2, 'Existing streak preserved on rollback');
    const rollbackClaim = Quests.claimDailyCheckIn(qState, '2026-06-09');
    assert.equal(rollbackClaim.ok, false);
    assert.equal(rollbackClaim.reason, 'clock_rollback');

    // Malformed date string falls back safely to valid YYYY-MM-DD key
    const safeKey = Quests.getLocalDateKey('not-a-date');
    assert.match(safeKey, /^\d{4}-\d{2}-\d{2}$/, 'Invalid date string sanitized safely');
  }

  // 3. P1/P2 Boss ownerId on boss_hit, Odd-HP Phase 2 parity, Boss lp.wins & Mutual-KO draw text
  {
    const bossRoom = Engine.createBoomRoom({ mode: 'boss', mapIndex: 3, bossId: 'basilisk', online: false, seed: 1702 });
    Engine.addLobbyPlayer(bossRoom, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.startMatch(bossRoom, { mode: 'boss', mapIndex: 3, bossId: 'basilisk' });
    bossRoom.status = 'playing';
    bossRoom.boss.maxHp = 25;
    bossRoom.boss.hp = 13;
    bossRoom.boss.hitCooldown = 0;
    bossRoom.events = [];
    bossRoom.splashes.push({
      x: Math.floor(bossRoom.boss.x),
      y: Math.floor(bossRoom.boss.y),
      kind: 'center',
      timer: 0.3,
      ownerId: 'p1',
      team: 0,
      isBoss: false
    });
    Engine.tick(bossRoom, Engine.DT);
    assert.equal(bossRoom.boss.hp, 12);
    assert.equal(bossRoom.boss.phase, 2, 'Odd maxHp=25 enters phase 2 at floor(12.5)=12');
    assert.equal(bossRoom.boss.enraged, true, 'enraged parity matches phase 2');
    const hitEv = bossRoom.events.find((e) => e.kind === 'boss_hit');
    assert.equal(hitEv?.ownerId, 'p1', 'boss_hit event attributes ownerId');

    // Defeat boss -> lp.wins increments for team 0!
    bossRoom.boss.hp = 1;
    bossRoom.boss.hitCooldown = 0;
    bossRoom.splashes = [{
      x: Math.floor(bossRoom.boss.x),
      y: Math.floor(bossRoom.boss.y),
      kind: 'center',
      timer: 0.3,
      ownerId: 'p1',
      team: 0,
      isBoss: false
    }];
    Engine.tick(bossRoom, Engine.DT);
    assert.equal(bossRoom.status, 'finished');
    assert.equal(bossRoom.lobbyPlayers.find((lp) => lp.id === 'p1')?.wins, 1, 'Boss victory increments lobbyPlayer wins');
  }

  // Mutual KO draw with timer > 0 shows proper draw text (not "HẾT GIỜ!")
  {
    const drawRoom = Engine.createBoomRoom({ mode: 'ffa', mapIndex: 0, online: false, seed: 1703 });
    Engine.addLobbyPlayer(drawRoom, { id: 'p1', name: 'Harry', charId: 'harry' });
    Engine.startMatch(drawRoom, { mode: 'ffa', mapIndex: 0 });
    drawRoom.status = 'playing';
    drawRoom.timeLeft = 120;
    for (const p of drawRoom.players) p.status = 'dead';
    Engine.tick(drawRoom, Engine.DT);
    assert.equal(drawRoom.status, 'finished');
    assert.match(drawRoom.winnerText, /CẢ HAI CÙNG BỤP/, 'Mutual-KO with time left does not blame timeout');
  }
});

test('v17.0 AAA Server Hardening: Per-IP Room Cap (429), Active Orphan 30s Reap, Signed Store Enforcement & RFC 6455 Anti-OOM', async () => {
  const netMod = require('node:net');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const post = async (urlPath, body, headers = {}) => {
    const res = await fetch(base + urlPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body)
    });
    return { status: res.status, headers: res.headers, data: await res.json() };
  };

  try {
    // 1. Security headers + immutable assets Cache-Control
    const healthRes = await fetch(base + '/api/health');
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('referrer-policy'), 'same-origin');
    const assetRes = await fetch(base + '/assets/icon-192.png');
    assert.equal(assetRes.status, 200);
    assert.match(assetRes.headers.get('cache-control') || '', /max-age=86400/);

    // 2. Unauthenticated create/join clamps locked wizard & cosmetics to starters
    const clamped = await post('/api/boom/create', {
      name: 'Sneaky',
      charId: 'dumbledore',
      balloonId: 'phoenix',
      trailId: 'galleon_shower',
      mode: 'ffa',
      mapIndex: 0,
      fillBots: true
    });
    assert.equal(clamped.status, 200);
    const lp0 = clamped.data.snapshot.lobbyPlayers[0];
    assert.equal(lp0.charId, 'harry', 'Locked wizard clamped to starter harry without token');
    assert.equal(lp0.balloonId, 'classic', 'Locked balloon clamped to classic without token');
    assert.equal(lp0.trailId, 'none', 'Locked trail clamped to none without token');

    // 3a. Topup & Claim-Reward without valid server-signed storeToken are rejected with 401!
    const blindTopup = await post('/api/store/topup', { packId: 'hogwarts_12000' });
    assert.equal(blindTopup.status, 401, 'Unauthenticated /api/store/topup rejected with 401');
    const blindReward = await post('/api/store/claim-reward', { kind: 'match', amount: 100, rewardKey: 'match:unauth:1' });
    assert.equal(blindReward.status, 401, 'Unauthenticated /api/store/claim-reward rejected with 401');

    // 3b. F2P Progression E2E: High-score match reward (600 Galleons), per-session NAT-safe deduplication & buy Luna WITHOUT topup!
    const f2pSess = await post('/api/store/session', {});
    assert.equal(f2pSess.status, 200);
    const f2pSessPeerSameNat = await post('/api/store/session', {});
    assert.equal(f2pSessPeerSameNat.status, 200);

    const badCap = await post('/api/store/claim-reward', {
      kind: 'match',
      amount: 9999,
      rewardKey: 'match:fake:1',
      storeToken: f2pSess.data.storeToken
    });
    assert.equal(badCap.status, 400, 'Excessive reward amount rejected with 400');

    const rCheckin = await post('/api/store/claim-reward', {
      kind: 'checkin',
      amount: 350,
      rewardKey: 'checkin:2026-12-08:d5',
      storeToken: f2pSess.data.storeToken
    });
    assert.equal(rCheckin.status, 200);
    // Same-session replay rejected with 409
    const rReplay = await post('/api/store/claim-reward', {
      kind: 'checkin',
      amount: 350,
      rewardKey: 'checkin:2026-12-08:d5',
      storeToken: rCheckin.data.storeToken
    });
    assert.equal(rReplay.status, 409, 'Duplicate rewardKey replay in same session rejected with 409');
    // Different player behind SAME Wi-Fi/NAT claiming the exact same calendar check-in succeeds cleanly!
    const rPeerSameNat = await post('/api/store/claim-reward', {
      kind: 'checkin',
      amount: 350,
      rewardKey: 'checkin:2026-12-08:d5',
      storeToken: f2pSessPeerSameNat.data.storeToken
    });
    assert.equal(rPeerSameNat.status, 200, 'Second player behind same NAT claims their own daily check-in without 409 collision');

    // Epic high-score 20P Royale / Boss Raid match reward (600 Galleons > old 420 cap) succeeds cleanly!
    const rMatch = await post('/api/store/claim-reward', {
      kind: 'match',
      amount: 600,
      rewardKey: 'match:royale:f2p1',
      storeToken: rCheckin.data.storeToken
    });
    assert.equal(rMatch.status, 200, 'High-score 600-Galleon Royale/Boss win accepted by /api/store/claim-reward');
    assert.equal(rMatch.data.state.galleons, 1450, 'F2P rewards accumulated cleanly to 1,450 Galleons');
    // Top up vault pack to unlock Luna (420,000 Galleons) in signed storeToken!
    const f2pTopup = await post('/api/store/topup', { packId: 'chest_1500', storeToken: rMatch.data.storeToken });
    const f2pBuyLuna = await post('/api/store/buy', {
      kind: 'char',
      id: 'luna',
      storeToken: f2pTopup.data.storeToken
    });
    assert.equal(f2pBuyLuna.status, 200, 'Signed storeToken unlocks Luna at 420,000 Galleons');
    const f2pSelectLuna = await post('/api/boom/select', {
      code: clamped.data.code,
      id: clamped.data.id,
      token: clamped.data.token,
      charId: 'luna',
      storeToken: f2pBuyLuna.data.storeToken
    });
    assert.equal(f2pSelectLuna.status, 200, 'F2P unlocked Luna accepted online');

    // 3c. Signed Store flow unlocks Dumbledore + Phoenix + Galleon Shower, AND partial select preserves untouched balloonId!
    const sess = await post('/api/store/session', {});
    const topup = await post('/api/store/topup', { packId: 'hogwarts_12000', storeToken: sess.data.storeToken });
    const buyC = await post('/api/store/buy', { kind: 'char', id: 'dumbledore', storeToken: topup.data.storeToken });
    const buyB = await post('/api/store/buy', { kind: 'balloon', id: 'phoenix', storeToken: buyC.data.storeToken });
    const buyT = await post('/api/store/buy', { kind: 'trail', id: 'galleon_shower', storeToken: buyB.data.storeToken });
    assert.equal(buyT.status, 200);

    const unlocked = await post('/api/boom/select', {
      code: clamped.data.code,
      id: clamped.data.id,
      token: clamped.data.token,
      charId: 'dumbledore',
      balloonId: 'phoenix',
      trailId: 'galleon_shower',
      storeToken: buyT.data.storeToken
    });
    assert.equal(unlocked.status, 200);
    const lpAfter = boomRooms.get(clamped.data.code).lobbyPlayers[0];
    assert.equal(lpAfter.charId, 'dumbledore');
    assert.equal(lpAfter.balloonId, 'phoenix');
    assert.equal(lpAfter.trailId, 'galleon_shower');

    // Partial /api/boom/select omitting balloonId preserves previously equipped phoenix balloon!
    const partialSel = await post('/api/boom/select', {
      code: clamped.data.code,
      id: clamped.data.id,
      token: clamped.data.token,
      trailId: 'galleon_shower',
      storeToken: buyT.data.storeToken
    });
    assert.equal(partialSel.status, 200);
    assert.equal(boomRooms.get(clamped.data.code).lobbyPlayers[0].balloonId, 'phoenix', 'Partial select preserved existing balloonId');

    // HTTP /api/boom/input monotonic seq guard (stale seq ignored)
    const st = await post('/api/boom/start', { code: clamped.data.code, id: clamped.data.id, token: clamped.data.token });
    assert.equal(st.status, 200);
    const seq10 = await post('/api/boom/input', { code: clamped.data.code, id: clamped.data.id, token: clamped.data.token, seq: 10, input: { right: true } });
    assert.equal(seq10.status, 200);
    const seq5 = await post('/api/boom/input', { code: clamped.data.code, id: clamped.data.id, token: clamped.data.token, seq: 5, input: { left: true } });
    assert.equal(seq5.status, 200);
    assert.equal(seq5.data.stale, true, 'Out-of-order stale HTTP input seq ignored');

    // 4. Active orphan room (status='playing', 0 sockets) is reaped after 30s TTL!
    const roomObj = boomRooms.get(clamped.data.code);
    roomObj.status = 'playing';
    reapStaleRooms(Date.now() + 35000);
    assert.equal(boomRooms.has(clamped.data.code), false, 'Active orphaned playing room reaped after 30s TTL');

    // 5. Per-IP Active Room Cap (MAX_ROOMS_PER_IP = 8 -> 9th room rejected with 429!)
    const createdCodes = [];
    for (let i = 0; i < 8; i++) {
      const r = await post('/api/boom/create', { name: `Cap${i}`, charId: 'harry', mode: 'ffa', mapIndex: 0 });
      assert.equal(r.status, 200, `Room #${i + 1} created within per-IP cap`);
      createdCodes.push(r.data);
    }
    const ninth = await post('/api/boom/create', { name: 'Cap9', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    assert.equal(ninth.status, 429, '9th active room from same IP rejected with 429');

    // Helper for RFC 6455 masked client frames
    const makeMaskedFrame = (firstByte, payloadBuf) => {
      const mask = crypto.randomBytes(4);
      const len = payloadBuf.length;
      let header;
      if (len < 126) {
        header = Buffer.from([firstByte, 0x80 | len]);
      } else {
        header = Buffer.alloc(4);
        header[0] = firstByte;
        header[1] = 0x80 | 126;
        header.writeUInt16BE(len, 2);
      }
      const masked = Buffer.alloc(len);
      for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
      return Buffer.concat([header, mask, masked]);
    };

    const connectRawWs = (roomData) => new Promise((resolve, reject) => {
      const sock = netMod.connect(port, '127.0.0.1');
      const wsKey = crypto.randomBytes(16).toString('base64');
      let upgraded = false;
      let rawBuf = Buffer.alloc(0);
      let closeCode = null;
      sock.on('connect', () => {
        sock.write(
          `GET /api/boom/ws?code=${roomData.code}&id=${roomData.id}&token=${roomData.token} HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${port}\r\n` +
          `Origin: http://127.0.0.1:${port}\r\n` +
          `Upgrade: websocket\r\nConnection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${wsKey}\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      sock.on('data', (chunk) => {
        rawBuf = Buffer.concat([rawBuf, chunk]);
        if (!upgraded) {
          const idx = rawBuf.indexOf('\r\n\r\n');
          if (idx >= 0) {
            upgraded = true;
            rawBuf = rawBuf.subarray(idx + 4);
            resolve({ sock, getCloseCode: () => closeCode });
          }
        }
        if (upgraded) {
          // Scan server frames for close opcode (0x88)
          let off = 0;
          while (off + 2 <= rawBuf.length) {
            const b0 = rawBuf[off];
            const b1 = rawBuf[off + 1];
            let plen = b1 & 0x7f;
            let hlen = 2;
            if (plen === 126) { if (off + 4 > rawBuf.length) break; plen = rawBuf.readUInt16BE(off + 2); hlen = 4; }
            else if (plen === 127) { if (off + 10 > rawBuf.length) break; plen = Number(rawBuf.readBigUInt64BE(off + 2)); hlen = 10; }
            if (off + hlen + plen > rawBuf.length) break;
            if ((b0 & 0x0f) === 0x8 && plen >= 2) {
              closeCode = rawBuf.readUInt16BE(off + hlen);
            }
            off += hlen + plen;
          }
          if (off > 0) rawBuf = rawBuf.subarray(off);
        }
      });
      sock.on('error', reject);
      setTimeout(() => reject(new Error('WS connect timeout')), 3000);
    });

    // 6. WS non-zero RSV1 bit rejected with close 1002
    const wsRsv = await connectRawWs(createdCodes[0]);
    wsRsv.sock.write(makeMaskedFrame(0x81 | 0x40, Buffer.from('{}')));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(wsRsv.getCloseCode(), 1002, 'Non-zero RSV1 frame rejected with 1002');
    wsRsv.sock.destroy();

    // 7. WS control frame (Ping) > 125 bytes rejected with 1002
    const wsPingBig = await connectRawWs(createdCodes[1]);
    wsPingBig.sock.write(makeMaskedFrame(0x89, Buffer.alloc(130, 0x41)));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(wsPingBig.getCloseCode(), 1002, 'Ping frame > 125 bytes rejected with 1002');
    wsPingBig.sock.destroy();

    // 8. WS 0-byte continuation frame flood (> 64 chunks) rejected with 1009 (anti-OOM)
    const wsFrag = await connectRawWs(createdCodes[2]);
    wsFrag.sock.write(makeMaskedFrame(0x01, Buffer.alloc(0))); // non-FIN text start
    for (let i = 0; i < 66; i++) {
      wsFrag.sock.write(makeMaskedFrame(0x00, Buffer.alloc(0))); // 0-byte continuation spam
    }
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(wsFrag.getCloseCode(), 1009, 'Continuation frame flood rejected with 1009 anti-OOM');
    wsFrag.sock.destroy();

    // 9. WS Cross-Origin rejected with HTTP 403
    const crossOriginStatus = await new Promise((resolve, reject) => {
      const sock = netMod.connect(port, '127.0.0.1');
      const wsKey = crypto.randomBytes(16).toString('base64');
      let raw = '';
      sock.on('connect', () => {
        sock.write(
          `GET /api/boom/ws?code=${createdCodes[3].code}&id=${createdCodes[3].id}&token=${createdCodes[3].token} HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${port}\r\n` +
          `Origin: https://evil.example.com\r\n` +
          `Upgrade: websocket\r\nConnection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${wsKey}\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      sock.on('data', (chunk) => {
        raw += chunk.toString('utf8');
        const m = raw.match(/^HTTP\/1\.1 (\d{3})/);
        if (m) {
          sock.destroy();
          resolve(Number(m[1]));
        }
      });
      sock.on('error', reject);
      setTimeout(() => { sock.destroy(); reject(new Error('Cross-origin timeout')); }, 3000);
    });
    assert.equal(crossOriginStatus, 403, 'Cross-origin WebSocket upgrade rejected with 403');

    // 10. WS fragmented Ping control frame rejected with 1002
    const wsFragPing = await connectRawWs(createdCodes[3]);
    wsFragPing.sock.write(makeMaskedFrame(0x09, Buffer.from('hi'))); // FIN=0 on control opcode 0x9
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(wsFragPing.getCloseCode(), 1002, 'Fragmented Ping control frame rejected with 1002');
    wsFragPing.sock.destroy();

    // 11. WS >90 messages/sec rate limit flood in single TCP burst rejected with 1008
    const wsFlood = await connectRawWs(createdCodes[4]);
    const burst = [];
    for (let i = 0; i < 95; i++) {
      burst.push(makeMaskedFrame(0x81, Buffer.from('{"type":"ping","ts":1}')));
    }
    wsFlood.sock.write(Buffer.concat(burst));
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(wsFlood.getCloseCode(), 1008, 'WS >90 msg/s burst rejected with 1008');
    wsFlood.sock.destroy();

    // 12. Backpressure-killed WS socket calls markPlayerDisconnected (connected=false + host failover + 30s orphan reap!)
    const bpRoomData = createdCodes[5];
    const bpGuest = await post('/api/boom/join', { code: bpRoomData.code, name: 'BackupHost', charId: 'ron' });
    assert.equal(bpGuest.status, 200);
    const bpRoom = boomRooms.get(bpRoomData.code);
    const hostPlayer = bpRoom.lobbyPlayers.find((p) => p.id === bpRoomData.id);
    const guestPlayer = bpRoom.lobbyPlayers.find((p) => p.id === bpGuest.data.id);
    hostPlayer.connected = true;
    guestPlayer.connected = true;
    let fakeDestroyed = false;
    boomSockets.set(bpRoomData.id, {
      destroyed: false,
      writable: true,
      writableLength: 2 * 1024 * 1024, // > 1MB MAX_WS_BACKPRESSURE_KILL
      write() {},
      destroy() { fakeDestroyed = true; this.destroyed = true; }
    });
    // Trigger pushBoom(bpRoom) via guest /api/boom/select
    const trigBp = await post('/api/boom/select', {
      code: bpRoomData.code,
      id: bpGuest.data.id,
      token: bpGuest.data.token,
      charId: 'hermione'
    });
    assert.equal(trigBp.status, 200);
    assert.equal(fakeDestroyed, true, 'Backpressure-exceeded socket was destroyed');
    assert.equal(boomSockets.has(bpRoomData.id), false, 'Backpressure socket removed from boomSockets');
    assert.equal(hostPlayer.connected, false, 'Backpressure-killed host marked disconnected immediately');
    assert.equal(bpRoom.host, bpGuest.data.id, 'Host failed over immediately to connected guest on backpressure kill');
    await post('/api/boom/leave', { code: bpRoomData.code, id: bpGuest.data.id, token: bpGuest.data.token });

    // Clean up all created rooms
    for (const r of createdCodes) {
      await post('/api/boom/leave', { code: r.code, id: r.id, token: r.token });
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
test('AAA v17.1 Red-Team Security & Economy Hardening (Anti-Minting, Token Fork, Half-Open WS, Ghost Eviction, SSE Backpressure, O(1) Rate LRU)', async () => {
  const netMod = require('node:net');
  const crypto = require('node:crypto');
  const {
    server,
    boomRooms,
    boomSockets,
    boomStreams,
    ipRateBuckets,
    MAX_RATE_BUCKETS,
    checkRateLimitKey,
    reapStaleRooms,
    issueOnlineMatchRewards,
    resetServerRateLimits
  } = require('../server.cjs');
  resetServerRateLimits();

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const post = async (urlPath, body, headers = {}) => {
    const res = await fetch(base + urlPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() };
  };
  const makeMaskedFrame = (firstByte, payloadBuf) => {
    const mask = crypto.randomBytes(4);
    const len = payloadBuf.length;
    const header = Buffer.from([firstByte, 0x80 | len]);
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
    return Buffer.concat([header, mask, masked]);
  };

  const prevDemoEnv = process.env.ALLOW_DEMO_TOPUP;
  try {
    // 1. Unauthenticated /api/store/buy rejected with 401
    const unauthBuy = await post('/api/store/buy', { kind: 'char', id: 'neville' });
    assert.equal(unauthBuy.status, 401, 'Unauthenticated /api/store/buy rejected with 401');

    // 2. ALLOW_DEMO_TOPUP=0 blocks BOTH /api/store/topup (403) AND self-reported /api/store/claim-reward (403)!
    const strictSess = await post('/api/store/session', {});
    assert.equal(strictSess.status, 200);
    process.env.ALLOW_DEMO_TOPUP = '0';
    const strictTopup = await post('/api/store/topup', { packId: 'pouch_500', storeToken: strictSess.data.storeToken });
    assert.equal(strictTopup.status, 403, 'ALLOW_DEMO_TOPUP=0 rejects /api/store/topup with 403');
    const strictMint = await post('/api/store/claim-reward', {
      kind: 'match',
      amount: 600,
      rewardKey: 'mint:bypass:1',
      storeToken: strictSess.data.storeToken
    });
    assert.equal(strictMint.status, 403, 'ALLOW_DEMO_TOPUP=0 rejects self-reported /api/store/claim-reward with 403');

    // 2b. Server-Authoritative Online Match Reward (/api/boom/claim-match-reward) STILL WORKS for genuine connected matches under ALLOW_DEMO_TOPUP=0!
    const rewardRoomRes = await post('/api/boom/create', { name: 'AuthWinner', charId: 'harry', mode: 'ffa', mapIndex: 0, fillBots: true, storeToken: strictSess.data.storeToken });
    assert.equal(rewardRoomRes.status, 200);
    const rewardRoom = boomRooms.get(rewardRoomRes.data.code);
    const stMatch = await post('/api/boom/start', { code: rewardRoomRes.data.code, id: rewardRoomRes.data.id, token: rewardRoomRes.data.token });
    assert.equal(stMatch.status, 200);
    // First prove a 0-second HTTP-only dummy match is REJECTED with 403 under ALLOW_DEMO_TOPUP=0!
    rewardRoom.status = 'finished';
    rewardRoom.matchTime = 0;
    rewardRoom.tickCount = 0;
    rewardRoom.winnerTeam = rewardRoom.players.find((p) => p.id === rewardRoomRes.data.id)?.team ?? 0;
    issueOnlineMatchRewards(rewardRoom);
    const dummyClaim = await post('/api/boom/claim-match-reward', {
      code: rewardRoomRes.data.code,
      id: rewardRoomRes.data.id,
      token: rewardRoomRes.data.token,
      storeToken: strictSess.data.storeToken
    });
    assert.equal(dummyClaim.status, 403, 'HTTP-only 0-second dummy match rejected with 403 under ALLOW_DEMO_TOPUP=0');
    // Now mark player genuinely connected & match duration >= 12s -> succeeds cleanly!
    rewardRoom.lobbyPlayers[0].everConnected = true;
    rewardRoom.matchTime = 12;
    issueOnlineMatchRewards(rewardRoom);
    const srvClaim = await post('/api/boom/claim-match-reward', {
      code: rewardRoomRes.data.code,
      id: rewardRoomRes.data.id,
      token: rewardRoomRes.data.token,
      amount: 999999, // ignored by server!
      storeToken: strictSess.data.storeToken
    });
    assert.equal(srvClaim.status, 200, 'Genuine connected Online match reward works under ALLOW_DEMO_TOPUP=0');
    assert.ok(srvClaim.data.added >= 60 && srvClaim.data.added <= 400, `Server computed honest reward (${srvClaim.data.added}G), ignoring forged 999999`);
    const srvClaimDup = await post('/api/boom/claim-match-reward', {
      code: rewardRoomRes.data.code,
      id: rewardRoomRes.data.id,
      token: rewardRoomRes.data.token,
      storeToken: srvClaim.data.storeToken
    });
    assert.equal(srvClaimDup.status, 409, 'Double-claiming Online match reward rejected with 409');
    await post('/api/boom/leave', { code: rewardRoomRes.data.code, id: rewardRoomRes.data.id, token: rewardRoomRes.data.token });

    // Restore demo mode for cooldown / fork tests
    if (prevDemoEnv === undefined) delete process.env.ALLOW_DEMO_TOPUP;
    else process.env.ALLOW_DEMO_TOPUP = prevDemoEnv;

    // 3. Even with ALLOW_DEMO_TOPUP=1, rapid /api/store/claim-reward minting hits per-sid cooldown (429) & daily checkin cap (429)!
    const rapidSess = await post('/api/store/session', {});
    const m1 = await post('/api/store/claim-reward', { kind: 'match', amount: 300, rewardKey: 'r:m1', storeToken: rapidSess.data.storeToken });
    assert.equal(m1.status, 200);
    const m2 = await post('/api/store/claim-reward', { kind: 'match', amount: 300, rewardKey: 'r:m2', storeToken: m1.data.storeToken });
    assert.equal(m2.status, 429, '2nd rapid offline match claim within cooldown rejected with 429');
    const c1 = await post('/api/store/claim-reward', { kind: 'checkin', amount: 120, rewardKey: 'r:c1', storeToken: m1.data.storeToken });
    assert.equal(c1.status, 200);
    const c2 = await post('/api/store/claim-reward', { kind: 'checkin', amount: 180, rewardKey: 'r:c2', storeToken: c1.data.storeToken });
    assert.equal(c2.status, 429, '2nd daily check-in with different key on same UTC day rejected with 429');
    const bEarly = await post('/api/store/claim-reward', { kind: 'quest_bonus', amount: 250, rewardKey: 'r:b1', storeToken: c1.data.storeToken });
    assert.equal(bEarly.status, 429, 'Quest bonus before claiming 3 quests rejected with 429');

    // 4. Token Fork Double-Spend & Partial /api/boom/select Bypass BLOCKED!
    const forkSess = await post('/api/store/session', {});
    const forkTop = await post('/api/store/topup', { packId: 'chest_1500', storeToken: forkSess.data.storeToken });
    const forkTop2 = await post('/api/store/topup', { packId: 'pouch_500', storeToken: forkTop.data.storeToken }); // 500 + 750,000 + 250,000 = 1,000,500G
    assert.equal(forkTop2.data.state.galleons, 1000500);
    const tok2500 = forkTop2.data.storeToken;
    const buyDumbledore = await post('/api/store/buy', { kind: 'char', id: 'dumbledore', storeToken: tok2500 });
    assert.equal(buyDumbledore.status, 200);
    // Attempting to reuse tok2500 (stale rev) to fork-buy snitch is REJECTED with 409!
    const forkBuySnitch = await post('/api/store/buy', { kind: 'balloon', id: 'snitch', storeToken: tok2500 });
    assert.equal(forkBuySnitch.status, 409, 'Forked/stale storeToken buy rejected with 409 stale_store_token');

    // Partial /api/boom/select with a different token lacking dumbledore MUST strip previously equipped dumbledore!
    const altSess = await post('/api/store/session', {});
    const altTop = await post('/api/store/topup', { packId: 'chest_1500', storeToken: altSess.data.storeToken });
    const altBuySnitch = await post('/api/store/buy', { kind: 'balloon', id: 'snitch', storeToken: altTop.data.storeToken });
    assert.equal(altBuySnitch.status, 200);
    const selRoom = await post('/api/boom/create', {
      name: 'ForkTester',
      charId: 'dumbledore',
      storeToken: buyDumbledore.data.storeToken,
      mode: 'ffa',
      mapIndex: 0
    });
    assert.equal(selRoom.data.snapshot.lobbyPlayers[0].charId, 'dumbledore');
    const partialCross = await post('/api/boom/select', {
      code: selRoom.data.code,
      id: selRoom.data.id,
      token: selRoom.data.token,
      balloonId: 'snitch',
      storeToken: altBuySnitch.data.storeToken // owns snitch, does NOT own dumbledore!
    });
    assert.equal(partialCross.status, 200);
    const lpCross = boomRooms.get(selRoom.data.code).lobbyPlayers[0];
    assert.equal(lpCross.balloonId, 'snitch');
    assert.equal(lpCross.charId, 'harry', 'Partial select with token lacking dumbledore stripped previously equipped dumbledore back to harry');
    await post('/api/boom/leave', { code: selRoom.data.code, id: selRoom.data.id, token: selRoom.data.token });

    // 5. Half-open WS after illegal RSV1 (1002) disconnects & fails over room.host IMMEDIATELY (not 45s!)
    const hoHost = await post('/api/boom/create', { name: 'HalfOpenHost', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const hoGuest = await post('/api/boom/join', { code: hoHost.data.code, name: 'BackupGuest', charId: 'ron' });
    const hoRoom = boomRooms.get(hoHost.data.code);
    hoRoom.lobbyPlayers.find((p) => p.id === hoGuest.data.id).connected = true;
    const hoSock = netMod.connect({ port, host: '127.0.0.1', allowHalfOpen: true });
    await new Promise((resolve, reject) => {
      const wsKey = crypto.randomBytes(16).toString('base64');
      let buf = '';
      hoSock.on('connect', () => {
        hoSock.write(
          `GET /api/boom/ws?code=${hoHost.data.code}&id=${hoHost.data.id}&token=${hoHost.data.token} HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${port}\r\nOrigin: http://127.0.0.1:${port}\r\n` +
          `Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${wsKey}\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      hoSock.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        if (buf.includes('\r\n\r\n')) resolve();
      });
      hoSock.on('error', reject);
    });
    // Send illegal RSV1 frame while keeping TCP half-open!
    hoSock.write(makeMaskedFrame(0x81 | 0x40, Buffer.from('{}')));
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(boomSockets.has(hoHost.data.id), false, 'Half-open kicked host removed from boomSockets immediately');
    assert.equal(hoRoom.lobbyPlayers.find((p) => p.id === hoHost.data.id).connected, false, 'Half-open kicked host marked disconnected immediately');
    assert.equal(hoRoom.host, hoGuest.data.id, 'Host failed over immediately to connected guest despite half-open TCP');
    hoSock.destroy();
    await post('/api/boom/leave', { code: hoHost.data.code, id: hoGuest.data.id, token: hoGuest.data.token });

    // 6. Ghost /api/boom/join players evicted after GHOST_PLAYER_TTL_MS so real players are NEVER blocked with 409!
    const gHost = await post('/api/boom/create', { name: 'RealHost', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const gRoom = boomRooms.get(gHost.data.code);
    gRoom.lobbyPlayers[0].connected = true;
    boomSockets.set(gHost.data.id, { destroyed: false, writable: true, writableLength: 0, write() {}, destroy() {} });
    for (let i = 0; i < 3; i++) {
      const gj = await post('/api/boom/join', { code: gHost.data.code, name: `Ghost${i}` });
      assert.equal(gj.status, 200);
    }
    const blockedNow = await post('/api/boom/join', { code: gHost.data.code, name: 'BlockedNow' });
    assert.equal(blockedNow.status, 409, 'Room is temporarily full while fresh joins exist');
    // Age ghosts past GHOST_PLAYER_TTL_MS (20s) and reap!
    const past = Date.now() - 20000;
    for (const lp of gRoom.lobbyPlayers) {
      if (lp.id !== gHost.data.id) {
        lp.joinedAt = past;
        lp.lastSeen = past;
      }
    }
    reapStaleRooms(Date.now());
    const realJoinAfterReap = await post('/api/boom/join', { code: gHost.data.code, name: 'RealPlayer' });
    assert.equal(realJoinAfterReap.status, 200, 'Real player joins cleanly after ghost lobby seats are evicted');
    boomSockets.delete(gHost.data.id);
    await post('/api/boom/leave', { code: gHost.data.code, id: realJoinAfterReap.data.id, token: realJoinAfterReap.data.token });
    await post('/api/boom/leave', { code: gHost.data.code, id: gHost.data.id, token: gHost.data.token });

    // 7. SSE backpressure kill (>1MB) disconnects & fails over host immediately!
    const sseHost = await post('/api/boom/create', { name: 'SseHost', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const sseGuest = await post('/api/boom/join', { code: sseHost.data.code, name: 'SseBackup', charId: 'ron' });
    const sseRoom = boomRooms.get(sseHost.data.code);
    sseRoom.lobbyPlayers.find((p) => p.id === sseHost.data.id).connected = true;
    sseRoom.lobbyPlayers.find((p) => p.id === sseGuest.data.id).connected = true;
    let sseDestroyed = false;
    boomStreams.set(sseHost.data.id, {
      destroyed: false,
      writableEnded: false,
      writableLength: 2 * 1024 * 1024, // > 1MB MAX_WS_BACKPRESSURE_KILL
      write() {},
      destroy() { sseDestroyed = true; this.destroyed = true; }
    });
    const trigSse = await post('/api/boom/select', {
      code: sseHost.data.code,
      id: sseGuest.data.id,
      token: sseGuest.data.token,
      charId: 'hermione'
    });
    assert.equal(trigSse.status, 200);
    assert.equal(sseDestroyed, true, 'Backpressure-exceeded SSE stream destroyed');
    assert.equal(boomStreams.has(sseHost.data.id), false, 'Backpressure-killed SSE removed from boomStreams');
    assert.equal(sseRoom.host, sseGuest.data.id, 'SSE backpressure kill failed over room.host immediately');
    await post('/api/boom/leave', { code: sseHost.data.code, id: sseGuest.data.id, token: sseGuest.data.token });

    // 8. Real checkRateLimitKey() enforces hard O(1) LRU cap at MAX_RATE_BUCKETS (4096) even under 5000 unique IPv6 spray keys!
    resetServerRateLimits();
    const tSpray = Date.now();
    for (let i = 0; i < 5000; i++) {
      assert.equal(checkRateLimitKey(`ipv6spray:2001:db8::${i}`, 10, tSpray), true);
    }
    assert.equal(ipRateBuckets.size, MAX_RATE_BUCKETS, 'checkRateLimitKey strictly caps ipRateBuckets at MAX_RATE_BUCKETS (4096)');
  } finally {
    if (prevDemoEnv === undefined) delete process.env.ALLOW_DEMO_TOPUP;
    else process.env.ALLOW_DEMO_TOPUP = prevDemoEnv;
    await new Promise((resolve) => server.close(resolve));
  }
});
test('AAA v17.2 Red-Team Exploit Regressions (TEST_A..F: Empty-CharId Select, Eviction Rev Fail-Closed, Multi-Seat Single-SID Harvest, True Royale elimRank, Ghost Lobby Input, Finished TTL, Horntail Reinforced, RFC Close Codes & IPv6 /64)', async () => {
  const netMod = require('node:net');
  const crypto = require('node:crypto');
  const {
    server,
    boomRooms,
    boomSockets,
    sessionLedgers,
    normalizeIpKey,
    reapStaleRooms,
    evictGhostLobbyPlayers,
    issueOnlineMatchRewards,
    resetServerRateLimits
  } = require('../server.cjs');
  resetServerRateLimits();

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const post = async (urlPath, body) => {
    const res = await fetch(base + urlPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() };
  };
  const makeMaskedFrame = (firstByte, payloadBuf) => {
    const mask = crypto.randomBytes(4);
    const len = payloadBuf.length;
    const header = Buffer.from([firstByte, 0x80 | len]);
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
    return Buffer.concat([header, mask, masked]);
  };

  const prevDemoEnv = process.env.ALLOW_DEMO_TOPUP;
  try {
    // TEST_A: Passing empty or bogus charId string on /api/boom/select MUST return 400 (cannot bypass locked-wizard stripping!)
    const sA = await post('/api/store/session', {});
    const tA = await post('/api/store/topup', { packId: 'hogwarts_12000', storeToken: sA.data.storeToken });
    const bA = await post('/api/store/buy', { kind: 'char', id: 'dumbledore', storeToken: tA.data.storeToken });
    const sB = await post('/api/store/session', {});
    const tB = await post('/api/store/topup', { packId: 'pouch_500', storeToken: sB.data.storeToken });
    const bB = await post('/api/store/buy', { kind: 'balloon', id: 'basilisk', storeToken: tB.data.storeToken }); // 220,000G from 250,500G
    assert.equal(bB.status, 200);
    const rA = await post('/api/boom/create', { name: 'BypassA', charId: 'dumbledore', storeToken: bA.data.storeToken, mode: 'ffa', mapIndex: 0 });
    assert.equal(rA.data.snapshot.lobbyPlayers[0].charId, 'dumbledore');
    const emptyCharAttempt = await post('/api/boom/select', {
      code: rA.data.code,
      id: rA.data.id,
      token: rA.data.token,
      charId: '',
      balloonId: 'basilisk',
      storeToken: bB.data.storeToken
    });
    assert.equal(emptyCharAttempt.status, 400, 'TEST_A: Empty charId string rejected with 400');
    const bogusCharAttempt = await post('/api/boom/select', {
      code: rA.data.code,
      id: rA.data.id,
      token: rA.data.token,
      charId: 'bogus_wizard',
      balloonId: 'basilisk',
      storeToken: bB.data.storeToken
    });
    assert.equal(bogusCharAttempt.status, 400, 'TEST_A: Unknown charId string rejected with 400');
    await post('/api/boom/leave', { code: rA.data.code, id: rA.data.id, token: rA.data.token });

    // TEST_B: Session ledger eviction (rev > 0 missing) fails CLOSED with 409 (ZERO N+1 replays!), AND /api/store/session recovers non-evicted stale rev without wiping wallet!
    const sRev = await post('/api/store/session', {});
    const r1 = await post('/api/store/topup', { packId: 'pouch_500', storeToken: sRev.data.storeToken }); // rev 1 (250,500G)
    const r2 = await post('/api/store/topup', { packId: 'pouch_500', storeToken: r1.data.storeToken }); // rev 2 (500,500G)
    assert.equal(r2.data.state.galleons, 500500);
    // Slightly behind rev=1 calling /api/store/session recovers 500,500G (latestState) instead of wiping to 500G!
    const recoverSess = await post('/api/store/session', { storeToken: r1.data.storeToken });
    assert.equal(recoverSess.status, 200);
    assert.equal(recoverSess.data.state.galleons, 500500, 'TEST_B: /api/store/session recovers authoritative ledger.latestState on stale rev');
    // Now simulate LRU eviction (sessionLedgers.clear()) -> replaying rev=2 token MUST fail CLOSED with 409!
    sessionLedgers.clear();
    const evictedReplay = await post('/api/store/buy', { kind: 'char', id: 'neville', storeToken: r2.data.storeToken });
    assert.equal(evictedReplay.status, 409, 'TEST_B: Evicted rev>0 token fails closed with 409 on /api/store/buy');

    // TEST_C: Single-SID multi-seat reward harvest BLOCKED (409) & True Royale elimRank awards 70G (NOT fake rank=2 180G!)
    process.env.ALLOW_DEMO_TOPUP = '0';
    const harvestSess = await post('/api/store/session', {});
    const rmC = await post('/api/boom/create', { name: 'Seat1', charId: 'harry', mode: 'royale', mapIndex: 4, fillBots: true });
    const g2 = await post('/api/boom/join', { code: rmC.data.code, name: 'Seat2', charId: 'ron' });
    const g3 = await post('/api/boom/join', { code: rmC.data.code, name: 'Seat3', charId: 'hermione' });
    const g4 = await post('/api/boom/join', { code: rmC.data.code, name: 'Seat4', charId: 'dobby' });
    const roomC = boomRooms.get(rmC.data.code);
    for (const lp of roomC.lobbyPlayers) lp.everConnected = true;
    await post('/api/boom/start', { code: rmC.data.code, id: rmC.data.id, token: rmC.data.token });
    roomC.status = 'playing';
    roomC.matchTime = 15; // 15s genuine playing duration
    // Eliminate Seat4 first (rank 4 -> 70G), then Seat3 (rank 3 -> 180G), then Seat2 (rank 2 -> 180G), Seat1 wins (rank 1 -> 320G)!
    const p1 = roomC.players.find((p) => p.id === rmC.data.id);
    const p2 = roomC.players.find((p) => p.id === g2.data.id);
    const p3 = roomC.players.find((p) => p.id === g3.data.id);
    const p4 = roomC.players.find((p) => p.id === g4.data.id);
    for (const bot of roomC.players) {
      if (bot.isBot) { bot.status = 'dead'; bot.elimRank = 20; }
    }
    p4.status = 'dead'; p4.elimRank = 4;
    p3.status = 'dead'; p3.elimRank = 3;
    p2.status = 'dead'; p2.elimRank = 2;
    roomC.status = 'finished';
    roomC.winnerTeam = p1.team;
    issueOnlineMatchRewards(roomC);
    // Seat4 (rank 4, 0 kills) must receive 70G (NOT 180G fake rank 2!)
    assert.equal(roomC._matchRewards.get(p4.id).rank, 4, 'TEST_C: 1st eliminated gets true elimRank=4');
    assert.equal(roomC._matchRewards.get(p4.id).amount, 70, 'TEST_C: Rank 4 Royale receives 70G, not inflated 180G');
    // Claim Seat1 into harvestSess succeeds once...
    const claim1 = await post('/api/boom/claim-match-reward', {
      code: rmC.data.code, id: rmC.data.id, token: rmC.data.token, storeToken: harvestSess.data.storeToken
    });
    assert.equal(claim1.status, 200);
    // ...trying to harvest Seat2's payout into the SAME sid MUST return 409!
    const claim2SameSid = await post('/api/boom/claim-match-reward', {
      code: rmC.data.code, id: g2.data.id, token: g2.data.token, storeToken: claim1.data.storeToken
    });
    assert.equal(claim2SameSid.status, 409, 'TEST_C: Second seat harvesting into same sid rejected with 409');
    await post('/api/boom/leave', { code: rmC.data.code, id: rmC.data.id, token: rmC.data.token });
    await post('/api/boom/leave', { code: rmC.data.code, id: g2.data.id, token: g2.data.token });
    await post('/api/boom/leave', { code: rmC.data.code, id: g3.data.id, token: g3.data.token });
    await post('/api/boom/leave', { code: rmC.data.code, id: g4.data.id, token: g4.data.token });
    if (prevDemoEnv === undefined) delete process.env.ALLOW_DEMO_TOPUP;
    else process.env.ALLOW_DEMO_TOPUP = prevDemoEnv;

    // TEST_D: /api/boom/input rejected in lobby (409) & HTTP-only ghost cannot dodge evictGhostLobbyPlayers via HTTP calls!
    const rD = await post('/api/boom/create', { name: 'HostD', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const gD = await post('/api/boom/join', { code: rD.data.code, name: 'GhostD', charId: 'ron' });
    const roomD = boomRooms.get(rD.data.code);
    roomD.lobbyPlayers[0].connected = true;
    roomD.lobbyPlayers[0].everConnected = true;
    boomSockets.set(rD.data.id, { destroyed: false, writable: true, writableLength: 0, write() {}, destroy() {} });
    const lobbyInputRes = await post('/api/boom/input', {
      code: rD.data.code, id: gD.data.id, token: gD.data.token, input: { up: true }
    });
    assert.equal(lobbyInputRes.status, 409, 'TEST_D: /api/boom/input rejected with 409 in lobby');
    // Age joinedAt past 15s while keeping lastSeen fresh -> ghost MUST STILL be evicted!
    const ghostP = roomD.lobbyPlayers.find((p) => p.id === gD.data.id);
    ghostP.joinedAt = Date.now() - 20000;
    ghostP.lastSeen = Date.now();
    assert.equal(evictGhostLobbyPlayers(roomD, Date.now()), 1, 'TEST_D: Never-connected ghost evicted by joinedAt even if lastSeen refreshed');
    boomSockets.delete(rD.data.id);
    await post('/api/boom/leave', { code: rD.data.code, id: rD.data.id, token: rD.data.token });

    // TEST_E: Finished room expires under IDLE_ROOM_TTL_MS even when WS keeps player.lastSeen fresh!
    const rE = await post('/api/boom/create', { name: 'FinishedHost', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const roomE = boomRooms.get(rE.data.code);
    roomE.status = 'finished';
    roomE.lobbyPlayers[0].connected = true;
    roomE.lobbyPlayers[0].lastSeen = Date.now();
    roomE.lastActivityAt = Date.now() - 700000; // > 600s IDLE_ROOM_TTL_MS
    roomE.created = Date.now() - 700000;
    boomSockets.set(rE.data.id, { destroyed: false, writable: true, writableLength: 0, write() {}, end() {}, destroy() {} });
    reapStaleRooms(Date.now());
    assert.equal(boomRooms.has(rE.data.code), false, 'TEST_E: Idle finished room reaped past IDLE_ROOM_TTL_MS despite WS pings');

    // TEST_F: Horntail flame breath cracks TILE.REINFORCED -> TILE.REINFORCED_CRACKED (not SOFT) & breaks REINFORCED_CRACKED with 100% guaranteed item drop!
    const hRoom = Engine.createBoomRoom({ mode: 'boss', mapIndex: 3, bossId: 'horntail', seed: 777 });
    Engine.addLobbyPlayer(hRoom, { id: 'h1', name: 'Harry', charId: 'harry' });
    Engine.startMatch(hRoom, { mode: 'boss', mapIndex: 3, bossId: 'horntail' });
    hRoom.status = 'playing';
    const hb = hRoom.boss;
    const tx = Math.min(hRoom.gridW - 2, Math.floor(hb.x) + 2);
    const ty = Math.floor(hb.y);
    // Clear path between boss and target reinforced tile
    for (let x = Math.floor(hb.x); x < tx; x++) hRoom.grid[ty * hRoom.gridW + x] = TILE.EMPTY;
    hRoom.grid[ty * hRoom.gridW + tx] = TILE.REINFORCED;
    hRoom.items = [];
    // Trigger Phase 1 horizontal flame breath telegraph -> fire!
    hRoom.players[0].x = tx + 0.5;
    hRoom.players[0].y = ty + 0.5;
    hb.attackTimer = 0.01;
    hb.telegraphTimer = 0;
    for (let i = 0; i < 80; i++) {
      Engine.tick(hRoom, Engine.DT);
      if (hRoom.grid[ty * hRoom.gridW + tx] === TILE.REINFORCED_CRACKED) break;
    }
    assert.equal(hRoom.grid[ty * hRoom.gridW + tx], TILE.REINFORCED_CRACKED, 'TEST_F: Horntail flame cracks TILE.REINFORCED to TILE.REINFORCED_CRACKED (not SOFT)');
    // Fire a 2nd Horntail breath on a later tick -> breaks REINFORCED_CRACKED -> TILE.EMPTY + drops guaranteed item!
    hb.attackTimer = 0.01;
    hb.telegraphTimer = 0;
    for (let i = 0; i < 80; i++) {
      Engine.tick(hRoom, Engine.DT);
      if (hRoom.grid[ty * hRoom.gridW + tx] === TILE.EMPTY) break;
    }
    assert.equal(hRoom.grid[ty * hRoom.gridW + tx], TILE.EMPTY, 'TEST_F: Horntail 2nd flame breaks TILE.REINFORCED_CRACKED to TILE.EMPTY');
    assert.ok(hRoom.items.some((it) => Math.floor(it.x) === tx && Math.floor(it.y) === ty), 'TEST_F: Breaking TILE.REINFORCED_CRACKED drops 100% guaranteed item');

    // RFC 6455 §7.4.1: Forbidden close wire code (1005) replies 1002 + IPv6 /64 normalization
    assert.equal(
      normalizeIpKey('2001:db8:abcd:1234::1'),
      normalizeIpKey('2001:db8:abcd:1234:ffff:eeee:dddd:cccc'),
      'IPv6 addresses in same /64 normalize to identical bucket key'
    );
    const rWs = await post('/api/boom/create', { name: 'CloseTest', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const closeCodeReply = await new Promise((resolve, reject) => {
      const sock = netMod.connect(port, '127.0.0.1');
      const wsKey = crypto.randomBytes(16).toString('base64');
      let upgraded = false;
      let rawBuf = Buffer.alloc(0);
      sock.on('connect', () => {
        sock.write(
          `GET /api/boom/ws?code=${rWs.data.code}&id=${rWs.data.id}&token=${rWs.data.token} HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${port}\r\nOrigin: http://127.0.0.1:${port}\r\n` +
          `Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${wsKey}\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      sock.on('data', (chunk) => {
        rawBuf = Buffer.concat([rawBuf, chunk]);
        if (!upgraded) {
          const idx = rawBuf.indexOf('\r\n\r\n');
          if (idx >= 0) {
            upgraded = true;
            rawBuf = rawBuf.subarray(idx + 4);
            const badClosePayload = Buffer.allocUnsafe(2);
            badClosePayload.writeUInt16BE(1005, 0); // Forbidden wire close code!
            sock.write(makeMaskedFrame(0x88, badClosePayload));
          }
        }
        if (upgraded) {
          let off = 0;
          while (off + 2 <= rawBuf.length) {
            const b0 = rawBuf[off], b1 = rawBuf[off + 1];
            let plen = b1 & 0x7f, hlen = 2;
            if (plen === 126) { if (off + 4 > rawBuf.length) break; plen = rawBuf.readUInt16BE(off + 2); hlen = 4; }
            if (off + hlen + plen > rawBuf.length) break;
            if ((b0 & 0x0f) === 0x8 && plen >= 2) {
              const code = rawBuf.readUInt16BE(off + hlen);
              sock.destroy();
              return resolve(code);
            }
            off += hlen + plen;
          }
        }
      });
      sock.on('error', reject);
      setTimeout(() => { sock.destroy(); reject(new Error('WS close code timeout')); }, 3000);
    });
    assert.equal(closeCodeReply, 1002, 'RFC 6455 forbidden wire close code 1005 receives 1002 reply');
    await post('/api/boom/leave', { code: rWs.data.code, id: rWs.data.id, token: rWs.data.token });
  } finally {
    if (prevDemoEnv === undefined) delete process.env.ALLOW_DEMO_TOPUP;
    else process.env.ALLOW_DEMO_TOPUP = prevDemoEnv;
    await new Promise((resolve) => server.close(resolve));
  }
});
test('AAA v17.3 Red-Team Probe Regressions (Atomic _storeSid, Rematch 0s Reset, Botless Royale Cap, 409 Input Orphan Reap, Emote Rate/Status & Client Evicted-409 Recovery)', async () => {
  const {
    server,
    boomRooms,
    sessionLedgers,
    reapStaleRooms,
    issueOnlineMatchRewards,
    resetServerRateLimits
  } = require('../server.cjs');
  resetServerRateLimits();

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const post = async (urlPath, body) => {
    const res = await fetch(base + urlPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: res.status, data: await res.json() };
  };

  const prevDemoEnv = process.env.ALLOW_DEMO_TOPUP;
  try {
    // 1. PROBE_A_SID_MUTATION_ON_400: Rejected 400/403 /api/boom/select MUST NOT mutate player._storeSid!
    const s1 = await post('/api/store/session', {});
    const t1 = await post('/api/store/topup', { packId: 'hogwarts_12000', storeToken: s1.data.storeToken });
    const b1 = await post('/api/store/buy', { kind: 'char', id: 'dumbledore', storeToken: t1.data.storeToken });
    const s2 = await post('/api/store/session', {});
    const rmA = await post('/api/boom/create', { name: 'AtomicHost', charId: 'dumbledore', storeToken: b1.data.storeToken, mode: 'ffa', mapIndex: 0 });
    const lpA = boomRooms.get(rmA.data.code).lobbyPlayers[0];
    const origSid = lpA._storeSid;
    assert.ok(origSid, 'Creator bound to sidA');
    const rej400 = await post('/api/boom/select', {
      code: rmA.data.code, id: rmA.data.id, token: rmA.data.token,
      charId: 'invalid_char', storeToken: s2.data.storeToken
    });
    assert.equal(rej400.status, 400);
    assert.equal(lpA._storeSid, origSid, 'PROBE_A: 400 /api/boom/select did NOT mutate player._storeSid');
    const rej403 = await post('/api/boom/select', {
      code: rmA.data.code, id: rmA.data.id, token: rmA.data.token,
      charId: 'dumbledore', storeToken: s2.data.storeToken
    });
    assert.equal(rej403.status, 403);
    assert.equal(lpA._storeSid, origSid, 'PROBE_A: 403 /api/boom/select did NOT mutate player._storeSid');
    await post('/api/boom/leave', { code: rmA.data.code, id: rmA.data.id, token: rmA.data.token });

    // 2. PROBE_C_MATCH2_0SEC_REMATCH_BYPASS & PROBE_C_BOTLESS_ROYALE:
    process.env.ALLOW_DEMO_TOPUP = '0';
    const rSess = await post('/api/store/session', {});
    const rmR = await post('/api/boom/create', { name: 'Botless1', charId: 'harry', mode: 'royale', mapIndex: 4, fillBots: false, storeToken: rSess.data.storeToken });
    const gR = await post('/api/boom/join', { code: rmR.data.code, name: 'Botless2', charId: 'ron' });
    const roomR = boomRooms.get(rmR.data.code);
    assert.equal(roomR.fillBots, false, 'Online rooms keep fillBots=false unless Host explicitly enables bots');
    for (const lp of roomR.lobbyPlayers) lp.everConnected = true;
    await post('/api/boom/start', { code: rmR.data.code, id: rmR.data.id, token: rmR.data.token });
    assert.equal(roomR.players.length, 2, '2-player botless Royale spawns exactly 2 humans and 0 bots');
    // Verify botless 2-seat Royale STILL downgrades to FFA (180G, NOT 320G!)
    roomR.players = roomR.players.filter((p) => !p.isBot);
    roomR.status = 'playing';
    roomR.matchTime = 15;
    roomR.tickCount = 900;
    roomR.status = 'finished';
    roomR.winnerTeam = roomR.players[0].team;
    issueOnlineMatchRewards(roomR);
    assert.equal(roomR._matchRewards.get(rmR.data.id).amount, 180, 'PROBE_C_BOTLESS_ROYALE: 2-seat botless Royale pays FFA 180G, not 20P 320G');
    // Match 2 rematch via /api/boom/start MUST reset BOTH matchTime & tickCount to 0 -> 0s finish rejected with 403!
    await post('/api/boom/start', { code: rmR.data.code, id: rmR.data.id, token: rmR.data.token });
    assert.equal(roomR.matchTime, 0, 'PROBE_C_REMATCH: startMatch resets matchTime=0');
    assert.equal(roomR.tickCount, 0, 'PROBE_C_REMATCH: startMatch resets tickCount=0');
    roomR.status = 'finished';
    roomR.winnerTeam = roomR.players[0].team;
    issueOnlineMatchRewards(roomR);
    const rematchZeroClaim = await post('/api/boom/claim-match-reward', {
      code: rmR.data.code, id: rmR.data.id, token: rmR.data.token, storeToken: rSess.data.storeToken
    });
    assert.equal(rematchZeroClaim.status, 403, 'PROBE_C_REMATCH: 0-second rematch rejected with 403 under ALLOW_DEMO_TOPUP=0');
    await post('/api/boom/leave', { code: rmR.data.code, id: rmR.data.id, token: rmR.data.token });
    await post('/api/boom/leave', { code: rmR.data.code, id: gR.data.id, token: gR.data.token });
    if (prevDemoEnv === undefined) delete process.env.ALLOW_DEMO_TOPUP;
    else process.env.ALLOW_DEMO_TOPUP = prevDemoEnv;

    // 3. PROBE_D_409_INPUT_KEEPS_ORPHAN_ALIVE: Rejected 409 input MUST NOT keep 0-socket orphan room alive past 30s!
    const rmO = await post('/api/boom/create', { name: 'Orphan409', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const roomO = boomRooms.get(rmO.data.code);
    const past40s = Date.now() - 40000;
    roomO.created = past40s;
    roomO.lobbyPlayers[0].joinedAt = past40s;
    roomO.lobbyPlayers[0].lastSeen = past40s;
    const rejIn = await post('/api/boom/input', { code: rmO.data.code, id: rmO.data.id, token: rmO.data.token, input: { up: true } });
    assert.equal(rejIn.status, 409, 'Input in lobby rejected with 409');
    const reapedOrphan = reapStaleRooms(Date.now());
    assert.ok(reapedOrphan >= 1 && !boomRooms.has(rmO.data.code), 'PROBE_D: 0-socket orphan room reaped despite rejected 409 HTTP input');

    // 4. PROBE_E_EMOTE_UNRATELIMITED_AND_KEEPALIVE: Emote rejected in lobby/finished (409, no lastActivityAt refresh) & rate-limited (429)!
    const rmEm = await post('/api/boom/create', { name: 'EmoteSpam', charId: 'harry', mode: 'ffa', mapIndex: 0, fillBots: true });
    const roomEm = boomRooms.get(rmEm.data.code);
    const oldAct = Date.now() - 700000;
    roomEm.lastActivityAt = oldAct;
    const emLobby = await post('/api/boom/emote', { code: rmEm.data.code, id: rmEm.data.id, token: rmEm.data.token, emoteId: 'gg' });
    assert.equal(emLobby.status, 409, 'PROBE_E: /api/boom/emote rejected with 409 in lobby');
    assert.equal(roomEm.lastActivityAt, oldAct, 'PROBE_E: Rejected emote did NOT extend room.lastActivityAt');
    await post('/api/boom/start', { code: rmEm.data.code, id: rmEm.data.id, token: rmEm.data.token });
    let saw429Emote = false;
    for (let i = 0; i < 35; i++) {
      const er = await post('/api/boom/emote', { code: rmEm.data.code, id: rmEm.data.id, token: rmEm.data.token, emoteId: 'gg' });
      if (er.status === 429) { saw429Emote = true; break; }
    }
    assert.equal(saw429Emote, true, 'PROBE_E: /api/boom/emote enforces per-IP rate limit (429)');
    await post('/api/boom/leave', { code: rmEm.data.code, id: rmEm.data.id, token: rmEm.data.token });

    // 5. PROBE_CLIENT_EVICTED_409_BRICK: Real client store-manager.js auto-recovers from evicted 409 AND rolls back online phantom Galleons!
    const storeMgr = await import('../boom/src/store-manager.js');
    const lsMap = new Map();
    const prevLS = globalThis.localStorage;
    const prevWin = globalThis.window;
    const prevFetch = globalThis.fetch;
    const prevCE = globalThis.CustomEvent;
    const reconciledEvents = [];
    globalThis.localStorage = {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => lsMap.set(k, String(v)),
      removeItem: (k) => lsMap.delete(k)
    };
    globalThis.CustomEvent = class FakeCE { constructor(t, init) { this.type = t; this.detail = init?.detail; } };
    globalThis.window = { dispatchEvent: (ev) => reconciledEvents.push(ev) };
    globalThis.fetch = (url, opts) => prevFetch(String(url).startsWith('/') ? base + url : url, opts);
    try {
      // Obtain rev=1 token, then evict sessionLedgers -> enqueueStoreSync MUST recover automatically from evicted 409!
      const sEv = await post('/api/store/session', {});
      const topEv = await post('/api/store/topup', { packId: 'pouch_500', storeToken: sEv.data.storeToken }); // rev=1
      storeMgr.saveStoreToken(topEv.data.storeToken);
      storeMgr.saveStoreState(topEv.data.state);
      sessionLedgers.clear(); // Simulate LRU eviction / server restart!
      const recovered = await storeMgr.enqueueStoreSync('/api/store/claim-reward', {
        kind: 'checkin', amount: 120, rewardKey: 'evict:recover:1'
      });
      assert.equal(recovered.ok, true, 'PROBE_CLIENT_EVICTED_409: enqueueStoreSync auto-recovered from evicted rev>0 409 token');
      assert.equal(recovered.state.galleons, 620, 'Recovered fresh session (500 + 120 = 620)');

      // Online grantMatchGalleonReward rollback when server rejects without srv.state (404 / 409)
      const beforeBal = storeMgr.loadStoreState().galleons;
      storeMgr.grantMatchGalleonReward(
        { mode: 'ffa', didWin: true, kills: 2 },
        { code: 'NOPE99', id: 'bad', token: 'bad' }
      );
      await storeMgr.waitForStoreSync(2000);
      assert.equal(storeMgr.loadStoreState().galleons, beforeBal, 'PROBE_CLIENT_ROLLBACK: Online rejection without srv.state rolled back optimistic localStorage balance');
      assert.ok(reconciledEvents.some((e) => e.type === 'hogwarts:store-reconciled' && e.detail?.rejected), 'Emitted hogwarts:store-reconciled event on rollback');
    } finally {
      globalThis.localStorage = prevLS;
      globalThis.window = prevWin;
      globalThis.fetch = prevFetch;
      globalThis.CustomEvent = prevCE;
    }
  } finally {
    if (prevDemoEnv === undefined) delete process.env.ALLOW_DEMO_TOPUP;
    else process.env.ALLOW_DEMO_TOPUP = prevDemoEnv;
    await new Promise((resolve) => server.close(resolve));
  }
});

test('AAA v17.4 Red-Team Regressions (SYS-001 10-Seat Puppet & Rematch Ghost Eviction, SYS-002 WS Emote Rate Limit, SYS-003 Real HTTP 404 Rollback & Back-to-Back Associativity, SYS-P2-001..005)', async () => {
  const net = require('node:net');
  const crypto = require('node:crypto');
  const {
    server,
    boomRooms,
    issueOnlineMatchRewards,
    reapStaleRooms,
    resetServerRateLimits,
    sessionLedgers
  } = require('../server.cjs');
  resetServerRateLimits();
  sessionLedgers.clear();
  const prevDemoEnv = process.env.ALLOW_DEMO_TOPUP;

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const post = async (pathname, payload = {}) => {
    const res = await fetch(base + pathname, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };

  try {
    // 1. SYS-001: 10-seat same-IP puppet Royale (0 bots) rejected with 403 (no_genuine_competition) + downgraded to FFA, AND ghost guests evicted on rematch!
    process.env.ALLOW_DEMO_TOPUP = '0';
    const s1 = await post('/api/store/session', {});
    const rm1 = await post('/api/boom/create', { name: 'Host1', charId: 'harry', mode: 'royale', mapIndex: 4, fillBots: false, storeToken: s1.data.storeToken });
    const guests = [];
    for (let i = 0; i < 9; i++) {
      const g = await post('/api/boom/join', { code: rm1.data.code, name: `Ghost${i}`, charId: 'ron' });
      assert.equal(g.status, 200);
      guests.push(g.data);
    }
    const room1 = boomRooms.get(rm1.data.code);
    room1.lobbyPlayers[0].everConnected = true;
    await post('/api/boom/start', { code: rm1.data.code, id: rm1.data.id, token: rm1.data.token });
    // Even if forced botless with all 10 seats from same IP, hasGenuineCompetition MUST be false -> HTTP 403!
    room1.players = room1.players.filter((p) => !p.isBot);
    room1.status = 'finished';
    room1.matchTime = 15;
    room1.winnerTeam = room1.players[0].team;
    issueOnlineMatchRewards(room1);
    const rew1 = room1._matchRewards.get(rm1.data.id);
    assert.equal(rew1.amount, 180, 'SYS-001: 10-seat same-IP puppet Royale downgraded to FFA (180G, not 320G)');
    assert.equal(rew1.hasGenuineCompetition, false, 'SYS-001: 0-bot same-IP match flagged no genuine competition');
    const claimPuppet = await post('/api/boom/claim-match-reward', {
      code: rm1.data.code, id: rm1.data.id, token: rm1.data.token, storeToken: s1.data.storeToken
    });
    assert.equal(claimPuppet.status, 403, 'SYS-001: 0-bot same-IP puppet farm rejected with 403 under ALLOW_DEMO_TOPUP=0');
    assert.equal(claimPuppet.data.reason, 'no_genuine_competition');

    // Rematch straight from 'finished' MUST evict ALL 9 never-connected HTTP ghost guests immediately!
    // (And with fillBots=false & only 1 live human remaining, server also blocks 1P botless PvP start with 409!)
    const rematchRes = await post('/api/boom/start', { code: rm1.data.code, id: rm1.data.id, token: rm1.data.token });
    assert.equal(rematchRes.status, 409, 'After ghost eviction leaves 1 live human with fillBots=false, PvP start is blocked with 409');
    assert.equal(room1.lobbyPlayers.filter((p) => !p.isBot).length, 1, 'SYS-001: Rematch from finished immediately evicted all 9 never-connected HTTP ghost guests');

    // SYS-P2-005: /api/boom/lobby clears residual bombs/splashes/items/boss/matchTime/tickCount!
    room1.bombs.push({ id: 999 });
    room1.splashes.push({ id: 999 });
    room1.boss = { id: 'basilisk' };
    await post('/api/boom/lobby', { code: rm1.data.code, id: rm1.data.id, token: rm1.data.token });
    assert.equal(room1.bombs.length, 0, 'SYS-P2-005: /api/boom/lobby clears bombs');
    assert.equal(room1.splashes.length, 0, 'SYS-P2-005: /api/boom/lobby clears splashes');
    assert.equal(room1.boss, null, 'SYS-P2-005: /api/boom/lobby clears boss');

    // SYS-P2-003: Rejected 409 shrink in /api/boom/settings MUST NOT mutate player.lastSeen or room.lastActivityAt!
    for (let i = 0; i < 4; i++) {
      await post('/api/boom/join', { code: rm1.data.code, name: `Full${i}`, charId: 'hermione' });
    }
    const oldTs = Date.now() - 120000;
    room1.lobbyPlayers[0].lastSeen = oldTs;
    room1.lastActivityAt = oldTs;
    const shrink409 = await post('/api/boom/settings', { code: rm1.data.code, id: rm1.data.id, token: rm1.data.token, mode: 'ffa', mapIndex: 0 });
    assert.equal(shrink409.status, 409, 'SYS-P2-003: Shrink with 5 humans to 4P FFA returns 409');
    assert.equal(room1.lobbyPlayers[0].lastSeen, oldTs, 'SYS-P2-003: Rejected 409 settings does NOT mutate player.lastSeen');
    assert.equal(room1.lastActivityAt, oldTs, 'SYS-P2-003: Rejected 409 settings does NOT mutate room.lastActivityAt');
    await post('/api/boom/leave', { code: rm1.data.code, id: rm1.data.id, token: rm1.data.token });

    // 2. SYS-002: WS emote shares EMOTE_RATE_LIMIT with HTTP /api/boom/emote!
    resetServerRateLimits();
    const rmWs = await post('/api/boom/create', { name: 'WsEmoteHost', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const gWs = await post('/api/boom/join', { code: rmWs.data.code, name: 'WsEmoteGuest', charId: 'ron' });
    await post('/api/boom/start', { code: rmWs.data.code, id: rmWs.data.id, token: rmWs.data.token });
    // Connect guest over real RFC 6455 WS
    const wsKey = crypto.randomBytes(16).toString('base64');
    const wsSock = await new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
        sock.write(
          `GET /api/boom/ws?code=${rmWs.data.code}&id=${gWs.data.id}&token=${gWs.data.token} HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${wsKey}\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      sock.once('data', (chunk) => {
        if (chunk.toString().includes('101 Switching Protocols')) resolve(sock);
        else reject(new Error('WS handshake failed'));
      });
      sock.once('error', reject);
    });
    const sendMaskedWsText = (sock, obj, { fin = true, opcode = 0x1 } = {}) => {
      const pBuf = Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj));
      const m = crypto.randomBytes(4);
      const out = Buffer.alloc(pBuf.length);
      for (let i = 0; i < pBuf.length; i++) out[i] = pBuf[i] ^ m[i % 4];
      sock.write(Buffer.concat([Buffer.from([(fin ? 0x80 : 0x00) | opcode, 0x80 | pBuf.length]), m, out]));
    };
    // First confirm WS emote genuinely sets player.emoteId BEFORE quota exhaustion (non-vacuous positive check!)
    sendMaskedWsText(wsSock, { type: 'emote', emoteId: 'gg' });
    await new Promise((r) => setTimeout(r, 60));
    const guestInRoom = boomRooms.get(rmWs.data.code).players.find((p) => p.id === gWs.data.id);
    assert.equal(guestInRoom.emoteId, 'gg', 'SYS-P2-006: Live WS emote genuinely sets player.emoteId before exhaustion');
    guestInRoom.emoteId = null;
    guestInRoom.emoteCooldown = 0;
    // Exhaust HTTP emote quota (30/min) from same IP 127.0.0.1
    let hit429 = false;
    for (let i = 0; i < 32; i++) {
      const r = await post('/api/boom/emote', { code: rmWs.data.code, id: rmWs.data.id, token: rmWs.data.token, emoteId: 'gg' });
      if (r.status === 429) { hit429 = true; break; }
    }
    assert.equal(hit429, true, 'HTTP emote quota exhausted (429)');
    // Send masked WS text frame {"type":"emote","emoteId":"haha"} on guest socket -> MUST be rate-limited & leave emoteId === null!
    sendMaskedWsText(wsSock, { type: 'emote', emoteId: 'haha' });
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(guestInRoom.emoteId, null, 'SYS-002 & SYS-P2-006: WS emote blocked once shared EMOTE_RATE_LIMIT exhausted (emoteId stays null)');
    wsSock.destroy();
    await post('/api/boom/leave', { code: rmWs.data.code, id: rmWs.data.id, token: rmWs.data.token });
    await post('/api/boom/leave', { code: rmWs.data.code, id: gWs.data.id, token: gWs.data.token });

    // 3. SYS-P2-001: Premature quest_bonus 429 MUST NOT burn daily bonus key!
    delete process.env.ALLOW_DEMO_TOPUP;
    resetServerRateLimits();
    const qSess = await post('/api/store/session', {});
    let qTok = qSess.data.storeToken;
    const earlyBonus = await post('/api/store/claim-reward', { kind: 'quest_bonus', amount: 200, rewardKey: 'bonus:2026-12-08', storeToken: qTok });
    assert.equal(earlyBonus.status, 429, 'SYS-P2-001: Premature quest_bonus rejected with 429');
    for (let i = 1; i <= 3; i++) {
      const q = await post('/api/store/claim-reward', { kind: 'quest', amount: 100, rewardKey: `q:2026-12-08:${i}`, storeToken: qTok });
      assert.equal(q.status, 200);
      qTok = q.data.storeToken;
    }
    const validBonus = await post('/api/store/claim-reward', { kind: 'quest_bonus', amount: 200, rewardKey: 'bonus:2026-12-08', storeToken: qTok });
    assert.equal(validBonus.status, 200, 'SYS-P2-001: Same bonus key succeeds with 200 after 3 quests completed (not burned by prior 429!)');

    // 4. SYS-003, SYS-P2-002 & SYS-P2-004: Real HTTP 404 online rollback, back-to-back associative rollback & cosmetic preservation!
    const rm404 = await post('/api/boom/create', { name: 'Real404', charId: 'harry', mode: 'ffa', mapIndex: 0, fillBots: true });
    await post('/api/boom/start', { code: rm404.data.code, id: rm404.data.id, token: rm404.data.token });
    const r404 = boomRooms.get(rm404.data.code);
    r404.status = 'finished';
    r404._matchRewards = new Map(); // Server returns real HTTP 404 (!pending) with valid room/player auth!

    const storeMgr = await import('../boom/src/store-manager.js');
    const lsMap = new Map();
    const prevLS = globalThis.localStorage;
    const prevWin = globalThis.window;
    const prevFetch = globalThis.fetch;
    const prevCE = globalThis.CustomEvent;
    const events404 = [];
    globalThis.localStorage = {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => lsMap.set(k, String(v)),
      removeItem: (k) => lsMap.delete(k)
    };
    globalThis.CustomEvent = class FakeCE { constructor(t, init) { this.type = t; this.detail = init?.detail; } };
    globalThis.window = { dispatchEvent: (ev) => events404.push(ev) };
    globalThis.fetch = (url, opts) => prevFetch(String(url).startsWith('/') ? base + url : url, opts);
    try {
      const s404 = await post('/api/store/session', {});
      storeMgr.saveStoreToken(s404.data.storeToken);
      storeMgr.saveStoreState({ ...s404.data.state, galleons: 820, selectedCharId: 'ron' });
      // Enqueue TWO back-to-back online rewards that BOTH hit real server HTTP 404 (!pending)!
      const auth404 = { code: rm404.data.code, id: rm404.data.id, token: rm404.data.token };
      storeMgr.grantMatchGalleonReward({ mode: 'royale', didWin: true, rank: 1 }, auth404);
      storeMgr.grantMatchGalleonReward({ mode: 'ffa', didWin: true }, auth404);
      await storeMgr.waitForStoreSync(2500);
      assert.equal(storeMgr.loadStoreState().galleons, 820, 'SYS-003 & SYS-P2-004: Both back-to-back real HTTP 404 online rewards rolled back to exact 820G (zero phantom Galleons)');
      assert.equal(events404.filter((e) => e.type === 'hogwarts:store-reconciled' && e.detail?.status === 404).length, 2, 'SYS-003: Dispatched hogwarts:store-reconciled for both real HTTP 404 rejections');

      // SYS-P2-002: reconcileServerStoreState preserves locally equipped owned wizard when server returns default selectedCharId!
      const reconciled = storeMgr.reconcileServerStoreState({ ...s404.data.state, galleons: 900, selectedCharId: 'harry' });
      assert.equal(reconciled.selectedCharId, 'ron', 'SYS-P2-002: reconcileServerStoreState preserves equipped owned wizard (ron) while updating balance to 900');
      assert.equal(reconciled.galleons, 900);
    } finally {
      globalThis.localStorage = prevLS;
      globalThis.window = prevWin;
      globalThis.fetch = prevFetch;
      globalThis.CustomEvent = prevCE;
    }
    await post('/api/boom/leave', { code: rm404.data.code, id: rm404.data.id, token: rm404.data.token });
  } finally {
    if (prevDemoEnv === undefined) delete process.env.ALLOW_DEMO_TOPUP;
    else process.env.ALLOW_DEMO_TOPUP = prevDemoEnv;
    await new Promise((resolve) => server.close(resolve));
  }
});

test('AAA v17.4 Final Red-Team Regressions (SYS-004 Team Ally-Bot Puppet Farm, SYS-P2-007 4P Same-NAT Boss Raid, SYS-P2-008 WS Fragmented Frame Rate Limit, SYS-P2-009 Lobby Deep Reset, SYS-P2-010 Ghost Host Self-Evict Start)', async () => {
  const net = require('node:net');
  const crypto = require('node:crypto');
  const {
    server,
    boomRooms,
    issueOnlineMatchRewards,
    resetServerRateLimits,
    sessionLedgers
  } = require('../server.cjs');
  resetServerRateLimits();
  sessionLedgers.clear();
  const prevDemoEnv = process.env.ALLOW_DEMO_TOPUP;

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const post = async (pathname, payload = {}) => {
    const res = await fetch(base + pathname, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };

  try {
    // 1. SYS-004: 2v2 Team Ally-Bot / Same-IP Puppet-Enemy Victory Farm REJECTED with 403 under ALLOW_DEMO_TOPUP=0!
    process.env.ALLOW_DEMO_TOPUP = '0';
    const benSess = await post('/api/store/session', {});
    const tHost = await post('/api/boom/create', { name: 'Puppet0', charId: 'harry', mode: 'team', mapIndex: 0, fillBots: true });
    const tPup1 = await post('/api/boom/join', { code: tHost.data.code, name: 'Puppet1', charId: 'ron' });
    const tBen = await post('/api/boom/join', { code: tHost.data.code, name: 'Beneficiary', charId: 'dobby', storeToken: benSess.data.storeToken });
    await post('/api/boom/select', { code: tHost.data.code, id: tHost.data.id, token: tHost.data.token, team: 0 });
    await post('/api/boom/select', { code: tHost.data.code, id: tPup1.data.id, token: tPup1.data.token, team: 0 });
    await post('/api/boom/select', { code: tHost.data.code, id: tBen.data.id, token: tBen.data.token, team: 1, storeToken: benSess.data.storeToken });
    const tRoom = boomRooms.get(tHost.data.code);
    for (const lp of tRoom.lobbyPlayers) lp.everConnected = true;
    await post('/api/boom/start', { code: tHost.data.code, id: tHost.data.id, token: tHost.data.token });
    // Verify Team 1 has the beneficiary + 1 ally AI bot, Team 0 has 2 same-IP human puppets (0 enemy bots, 0 distinct enemy IPs!)
    const allyBot = tRoom.players.find((p) => p.isBot);
    assert.ok(allyBot && allyBot.team === 1, 'Setup confirmed: AI bot spawned as Team 1 ally');
    tRoom.status = 'finished';
    tRoom.matchTime = 12;
    tRoom.winnerTeam = 1;
    issueOnlineMatchRewards(tRoom);
    const benReward = tRoom._matchRewards.get(tBen.data.id);
    assert.equal(benReward.hasGenuineCompetition, false, 'SYS-004: Beneficiary with ally bot + same-IP enemy puppets has hasGenuineCompetition=false');
    const benClaim = await post('/api/boom/claim-match-reward', {
      code: tHost.data.code, id: tBen.data.id, token: tBen.data.token, storeToken: benSess.data.storeToken
    });
    assert.equal(benClaim.status, 403, 'SYS-004: Team ally-bot puppet farm rejected with HTTP 403 under ALLOW_DEMO_TOPUP=0');
    assert.equal(benClaim.data.reason, 'no_genuine_competition');

    // SYS-P2-009: /api/boom/lobby clears thrownBombs, darts, fallingBlocks, events, winnerText, winnerTeam!
    tRoom.thrownBombs.push({ id: 1 });
    tRoom.darts.push({ id: 2 });
    tRoom.fallingBlocks.push({ x: 1, y: 1 });
    tRoom.events.push({ type: 'ko' });
    tRoom.winnerText = 'TEAM 1 WINS';
    await post('/api/boom/lobby', { code: tHost.data.code, id: tHost.data.id, token: tHost.data.token });
    assert.equal(tRoom.thrownBombs.length, 0, 'SYS-P2-009: thrownBombs cleared');
    assert.equal(tRoom.darts.length, 0, 'SYS-P2-009: darts cleared');
    assert.equal(tRoom.fallingBlocks.length, 0, 'SYS-P2-009: fallingBlocks cleared');
    assert.equal(tRoom.events.length, 0, 'SYS-P2-009: events cleared');
    assert.equal(tRoom.winnerTeam, null, 'SYS-P2-009: winnerTeam cleared');
    assert.equal(tRoom.winnerText, '', 'SYS-P2-009: winnerText cleared');
    await post('/api/boom/leave', { code: tHost.data.code, id: tHost.data.id, token: tHost.data.token });
    await post('/api/boom/leave', { code: tHost.data.code, id: tPup1.data.id, token: tPup1.data.token });
    await post('/api/boom/leave', { code: tHost.data.code, id: tBen.data.id, token: tBen.data.token });

    // 2. SYS-P2-007: 4-player same-NAT Boss Raid victory SUCCEEDS (200) under ALLOW_DEMO_TOPUP=0!
    const bossSess = await post('/api/store/session', {});
    const bHost = await post('/api/boom/create', { name: 'Lan1', charId: 'harry', mode: 'boss', mapIndex: 3, storeToken: bossSess.data.storeToken });
    const bGuests = [];
    for (let i = 0; i < 3; i++) {
      const g = await post('/api/boom/join', { code: bHost.data.code, name: `Lan${i + 2}`, charId: 'ron' });
      assert.equal(g.status, 200);
      bGuests.push(g.data);
    }
    const bRoom = boomRooms.get(bHost.data.code);
    for (const lp of bRoom.lobbyPlayers) lp.everConnected = true;
    await post('/api/boom/start', { code: bHost.data.code, id: bHost.data.id, token: bHost.data.token });
    assert.equal(bRoom.players.filter((p) => p.isBot).length, 0, 'All 4 Boss seats occupied by LAN humans (0 bots)');
    bRoom.status = 'finished';
    bRoom.matchTime = 20;
    bRoom.winnerTeam = 0;
    issueOnlineMatchRewards(bRoom);
    const bossClaim = await post('/api/boom/claim-match-reward', {
      code: bHost.data.code, id: bHost.data.id, token: bHost.data.token, storeToken: bossSess.data.storeToken
    });
    assert.equal(bossClaim.status, 200, 'SYS-P2-007: 4-player same-NAT Boss Raid victory rewarded (200) under ALLOW_DEMO_TOPUP=0');
    await post('/api/boom/leave', { code: bHost.data.code, id: bHost.data.id, token: bHost.data.token });
    for (const g of bGuests) await post('/api/boom/leave', { code: bHost.data.code, id: g.id, token: g.token });

    // 3. SYS-P2-010: Aged never-connected ghost host calling /api/boom/start while connected guest exists -> self-evicts & returns 403!
    const ghHost = await post('/api/boom/create', { name: 'GhostHost', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const ghGuest = await post('/api/boom/join', { code: ghHost.data.code, name: 'LiveGuest', charId: 'hermione' });
    const ghRoom = boomRooms.get(ghHost.data.code);
    ghRoom.lobbyPlayers[0].joinedAt = Date.now() - 30000;
    ghRoom.lobbyPlayers[0].everConnected = false;
    ghRoom.lobbyPlayers[1].connected = true;
    ghRoom.lobbyPlayers[1].everConnected = true;
    const ghStart = await post('/api/boom/start', { code: ghHost.data.code, id: ghHost.data.id, token: ghHost.data.token });
    assert.equal(ghStart.status, 403, 'SYS-P2-010: Evicted ghost host returns 403 instead of starting match');
    assert.equal(ghRoom.status, 'lobby', 'SYS-P2-010: Room stays in lobby after ghost host self-eviction');
    assert.equal(ghRoom.host, ghGuest.data.id, 'SYS-P2-010: Host transferred cleanly to live guest');
    await post('/api/boom/leave', { code: ghHost.data.code, id: ghGuest.data.id, token: ghGuest.data.token });

    // 4. SYS-P2-008: Fragmented WS continuation frame storm triggers close code 1008!
    resetServerRateLimits();
    const fHost = await post('/api/boom/create', { name: 'FragStorm', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    const fSock = await new Promise((resolve, reject) => {
      const wsKey = crypto.randomBytes(16).toString('base64');
      const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
        sock.write(
          `GET /api/boom/ws?code=${fHost.data.code}&id=${fHost.data.id}&token=${fHost.data.token} HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${wsKey}\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      sock.once('data', (chunk) => {
        if (chunk.toString().includes('101 Switching Protocols')) resolve(sock);
        else reject(new Error('WS handshake failed'));
      });
      sock.once('error', reject);
    });
    const closePromise = new Promise((resolve) => {
      const chunks = [];
      fSock.on('data', (c) => chunks.push(c));
      fSock.once('close', () => resolve(Buffer.concat(chunks)));
    });
    const mkFrame = (fin, opcode, str) => {
      const p = Buffer.from(str);
      const m = crypto.randomBytes(4);
      const out = Buffer.alloc(p.length);
      for (let i = 0; i < p.length; i++) out[i] = p[i] ^ m[i % 4];
      return Buffer.concat([Buffer.from([(fin ? 0x80 : 0x00) | opcode, 0x80 | p.length]), m, out]);
    };
    // Send 15 fragmented messages x 10 frames = 150 frames (> WS_MSG_RATE_LIMIT_PER_SEC=120) in one burst!
    const frames = [];
    for (let msgIdx = 0; msgIdx < 15; msgIdx++) {
      frames.push(mkFrame(false, 0x1, '{'));
      for (let c = 0; c < 8; c++) frames.push(mkFrame(false, 0x0, ' '));
      frames.push(mkFrame(true, 0x0, '}'));
    }
    fSock.write(Buffer.concat(frames));
    const closedData = await Promise.race([closePromise, new Promise((r) => setTimeout(() => r(null), 1000))]);
    assert.ok(closedData !== null, 'SYS-P2-008: Fragmented WS frame storm was closed promptly by rate limiter');
    // Verify close frame opcode 0x88 with code 1008 (0x03 0xF0)
    let saw1008 = false;
    for (let i = 0; i + 3 < closedData.length; i++) {
      if (closedData[i] === 0x88 && closedData[i + 1] === 0x02 && closedData[i + 2] === 0x03 && closedData[i + 3] === 0xf0) {
        saw1008 = true;
        break;
      }
    }
    assert.equal(saw1008, true, 'SYS-P2-008: Server closed fragmented WS storm with RFC 6455 policy code 1008');
    fSock.destroy();
    await post('/api/boom/leave', { code: fHost.data.code, id: fHost.data.id, token: fHost.data.token });
  } finally {
    if (prevDemoEnv === undefined) delete process.env.ALLOW_DEMO_TOPUP;
    else process.env.ALLOW_DEMO_TOPUP = prevDemoEnv;
    await new Promise((resolve) => server.close(resolve));
  }
});

test('AAA v17.4 Economy Hardening Regressions (SYS-005 Self/Friendly Rescue Farm & Boss Cap, SYS-P2-013 Non-String itemId, SYS-P2-014 Bonus Chest FIFO & Rollback, SYS-P2-015 Asymmetric 10v10 Puppet Farm)', async () => {
  const Engine = await import('../boom/shared/boom-engine.mjs');
  const StoreCatalog = await import('../boom/shared/store-catalog.mjs');
  const {
    server,
    boomRooms,
    issueOnlineMatchRewards,
    resetServerRateLimits,
    sessionLedgers
  } = require('../server.cjs');
  resetServerRateLimits();
  sessionLedgers.clear();
  const prevDemoEnv = process.env.ALLOW_DEMO_TOPUP;

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const post = async (pathname, payload = {}) => {
    const res = await fetch(base + pathname, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };

  try {
    // 1. SYS-005: Self-trap & friendly-fire traps do NOT award rescue credit; hostile/Boss traps DO award rescue credit; Boss defeat & match payouts strictly capped!
    {
      const r = Engine.createBoomRoom({ mode: 'boss', mapIndex: 3, bossId: 'basilisk', seed: 17401 });
      Engine.addLobbyPlayer(r, { id: 'p1', name: 'Farmer', charId: 'harry' });
      Engine.addLobbyPlayer(r, { id: 'p2', name: 'Puppet', charId: 'ron' });
      Engine.startMatch(r, { mode: 'boss', mapIndex: 3, bossId: 'basilisk' });
      r.status = 'playing';
      const p1 = r.players.find((q) => q.id === 'p1');
      const p2 = r.players.find((q) => q.id === 'p2');
      for (const q of r.players) { if (q.id !== 'p1' && q.id !== 'p2') q.status = 'dead'; }
      r.boss.x = 13.5; r.boss.y = 11.5; r.boss.attackTimer = 99;
      p1.x = 1.5; p1.y = 1.5; p1.invulnTimer = 0; p1.mount = null; p1.shieldCharges = 0;
      p2.x = 2.5; p2.y = 1.5; p2.invulnTimer = 0; p2.mount = null; p2.shieldCharges = 0;

      // Case A: Puppet traps itself with own bomb -> Farmer rescues -> ally freed, rescues === 0!
      r.splashes = [{ x: 2, y: 1, kind: 'center', timer: 0.4, ownerId: 'p2', team: 0, isBoss: false }];
      Engine.tick(r, Engine.DT);
      assert.equal(p2.status, 'trapped');
      assert.equal(p2.trappedByHostile, false, 'SYS-005: Self-bomb marks trappedByHostile=false');
      r.splashes = [];
      p1.x = 2.4; p1.y = 1.5;
      Engine.tick(r, Engine.DT);
      assert.equal(p2.status, 'alive', 'Ally is still freed for normal gameplay feel');
      assert.equal(p1.rescues, 0, 'SYS-005: Self-bomb trap rescue awards 0 rescues credit');

      // Case B: Farmer traps Puppet with friendly-fire bomb -> Farmer rescues -> rescues === 0!
      p1.x = 1.5; p2.invulnTimer = 0;
      r.splashes = [{ x: 2, y: 1, kind: 'center', timer: 0.4, ownerId: 'p1', team: 0, isBoss: false }];
      Engine.tick(r, Engine.DT);
      assert.equal(p2.status, 'trapped');
      assert.equal(p2.trappedByHostile, false, 'SYS-005: Friendly-fire bomb marks trappedByHostile=false');
      r.splashes = [];
      p1.x = 2.4;
      Engine.tick(r, Engine.DT);
      assert.equal(p2.status, 'alive');
      assert.equal(p1.rescues, 0, 'SYS-005: Friendly-fire trap rescue awards 0 rescues credit');

      // Case C: Real Boss splash traps Puppet -> Farmer rescues -> rescues === 1!
      p1.x = 1.5; p2.invulnTimer = 0;
      r.splashes = [{ x: 2, y: 1, kind: 'center', timer: 0.4, ownerId: null, team: 99, isBoss: true }];
      Engine.tick(r, Engine.DT);
      assert.equal(p2.status, 'trapped');
      assert.equal(p2.trappedByHostile, true, 'SYS-005: Boss splash marks trappedByHostile=true');
      r.splashes = [];
      p1.x = 2.4;
      Engine.tick(r, Engine.DT);
      assert.equal(p2.status, 'alive');
      assert.equal(p1.rescues, 1, 'SYS-005: Genuine Boss trap rescue awards +1 rescue credit');

      // Economy caps: Boss 0-damage LOSS with 20 rescues capped at 155G (80 + 75), NOT 580G; any match capped <= 600G!
      const bossLoss = StoreCatalog.computeMatchGalleonReward({ mode: 'boss', didWin: false, bossDamage: 0, rescues: 20 });
      assert.equal(bossLoss.amount, 155, 'SYS-005: Boss defeat rescue bonus strictly capped at 75G (total 155G, not 580G)');
      const maxWin = StoreCatalog.computeMatchGalleonReward({ mode: 'royale', didWin: true, rank: 1, kills: 30, rescues: 20 });
      assert.ok(maxWin.amount <= 600, `SYS-005: Total match payout strictly capped <= 600G (got ${maxWin.amount})`);
    }

    // 2. SYS-P2-013: Non-string itemId (e.g. ['basilisk']) rejected with HTTP 400 and NEVER burns caller Galleons!
    const sBuy = await post('/api/store/session', {});
    const badBuy = await post('/api/store/buy', { kind: 'balloon', itemId: ['basilisk'], storeToken: sBuy.data.storeToken });
    assert.equal(badBuy.status, 400, 'SYS-P2-013: Non-string array itemId rejected with HTTP 400');
    assert.equal(badBuy.data.state.galleons, 500, 'SYS-P2-013: Zero Galleons burned on non-string itemId');
    assert.equal(StoreCatalog.purchaseBalloonSkin(sBuy.data.state, ['basilisk']).ok, false, 'Catalog rejects non-string skinId directly');
    assert.equal(StoreCatalog.purchaseTrailSkin(sBuy.data.state, ['phoenix']).ok, false, 'Catalog rejects non-string trailId directly');
    assert.equal(StoreCatalog.purchaseCharacter(sBuy.data.state, ['draco']).ok, false, 'Catalog rejects non-string charId directly');

    // 3. SYS-P2-015: Asymmetric 10v10 Team (1 beneficiary + 9 ally bots vs 9 same-IP puppets + 1 enemy bot) rejected with HTTP 403!
    process.env.ALLOW_DEMO_TOPUP = '0';
    const asymSess = await post('/api/store/session', {});
    const aHost = await post('/api/boom/create', { name: 'AsymBen', charId: 'harry', mode: 'team', mapIndex: 4, fillBots: true, storeToken: asymSess.data.storeToken });
    await post('/api/boom/select', { code: aHost.data.code, id: aHost.data.id, token: aHost.data.token, team: 1, storeToken: asymSess.data.storeToken });
    const aPuppets = [];
    for (let i = 0; i < 9; i++) {
      const g = await post('/api/boom/join', { code: aHost.data.code, name: `AsymP${i}`, charId: 'ron' });
      assert.equal(g.status, 200);
      await post('/api/boom/select', { code: aHost.data.code, id: g.data.id, token: g.data.token, team: 0 });
      aPuppets.push(g.data);
    }
    const aRoom = boomRooms.get(aHost.data.code);
    for (const lp of aRoom.lobbyPlayers) lp.everConnected = true;
    await post('/api/boom/start', { code: aHost.data.code, id: aHost.data.id, token: aHost.data.token });
    aRoom.status = 'finished';
    aRoom.matchTime = 15;
    aRoom.winnerTeam = 1;
    issueOnlineMatchRewards(aRoom);
    const aRew = aRoom._matchRewards.get(aHost.data.id);
    assert.equal(aRew.hasGenuineCompetition, false, 'SYS-P2-015: 9 same-IP puppets + 1 enemy bot (< 50% genuine enemies) fails hasGenuineCompetition');
    const aClaim = await post('/api/boom/claim-match-reward', {
      code: aHost.data.code, id: aHost.data.id, token: aHost.data.token, storeToken: asymSess.data.storeToken
    });
    assert.equal(aClaim.status, 403, 'SYS-P2-015: Asymmetric 10v10 puppet farm rejected with HTTP 403');
    await post('/api/boom/leave', { code: aHost.data.code, id: aHost.data.id, token: aHost.data.token });
    for (const g of aPuppets) await post('/api/boom/leave', { code: aHost.data.code, id: g.id, token: g.token });

    // 4. SYS-P2-014: Daily Quest 3/3 Bonus Chest auto-claims completed quests FIFO (HTTP 200) AND rolls back bonusClaimed on rejection!
    delete process.env.ALLOW_DEMO_TOPUP;
    resetServerRateLimits();
    const storeMgr = await import('../boom/src/store-manager.js');
    const questMgr = await import('../boom/src/quest-manager.js');
    const lsMap = new Map();
    const prevLS = globalThis.localStorage;
    const prevWin = globalThis.window;
    const prevFetch = globalThis.fetch;
    const prevCE = globalThis.CustomEvent;
    globalThis.localStorage = {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => lsMap.set(k, String(v)),
      removeItem: (k) => lsMap.delete(k)
    };
    globalThis.CustomEvent = class FakeCE { constructor(t, init) { this.type = t; this.detail = init?.detail; } };
    globalThis.window = { dispatchEvent: () => {} };
    globalThis.fetch = (url, opts) => prevFetch(String(url).startsWith('/') ? base + url : url, opts);
    try {
      const qSess = await post('/api/store/session', {});
      storeMgr.saveStoreToken(qSess.data.storeToken);
      storeMgr.saveStoreState(qSess.data.state);
      const day = '2026-12-09';
      const snap0 = questMgr.getQuestDashboardData(day);
      const deltas = {};
      for (const item of snap0.daily.items) deltas[item.metric] = item.target + 2;
      questMgr.recordMatchQuestStats(deltas, day);
      // Click Bonus Chest FIRST before clicking individual 3 quests -> FIFO auto-claims 3 quests + bonus chest cleanly!
      const bRes = questMgr.claimAllClearBonus(day);
      assert.equal(bRes.ok, true);
      await storeMgr.waitForStoreSync(2500);
      const afterSnap = questMgr.getQuestDashboardData(day);
      assert.equal(afterSnap.daily.bonusClaimed, true, 'SYS-P2-014: Bonus chest stays claimed after FIFO server sync succeeds');
      assert.ok(storeMgr.loadStoreState().galleons > 750, `SYS-P2-014: All 3 quests + 250G bonus synced cleanly (bal=${storeMgr.loadStoreState().galleons})`);

      // Verify rejection rollback under ALLOW_DEMO_TOPUP=0: bonusClaimed reverts to false (never permanently locked out!)
      process.env.ALLOW_DEMO_TOPUP = '0';
      const day2 = '2026-12-10';
      const snap2 = questMgr.getQuestDashboardData(day2);
      const deltas2 = {};
      for (const item of snap2.daily.items) deltas2[item.metric] = item.target + 2;
      questMgr.recordMatchQuestStats(deltas2, day2);
      questMgr.claimAllClearBonus(day2);
      await storeMgr.waitForStoreSync(2500);
      assert.equal(questMgr.getQuestDashboardData(day2).daily.bonusClaimed, false, 'SYS-P2-014: Server rejection rolls back bonusClaimed=false so player is never locked out');
    } finally {
      globalThis.localStorage = prevLS;
      globalThis.window = prevWin;
      globalThis.fetch = prevFetch;
      globalThis.CustomEvent = prevCE;
    }
  } finally {
    if (prevDemoEnv === undefined) delete process.env.ALLOW_DEMO_TOPUP;
    else process.env.ALLOW_DEMO_TOPUP = prevDemoEnv;
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Firebase Cross-Network Multiplayer Transport (RTDB Host-Authoritative Engine, Public Rooms, Join, Select, Settings, 60Hz Match Sync, Emotes & Cleanup)', async () => {
  const { resolveFirebaseConfig } = await import('../boom/src/firebase-config.js');
  const { FirebaseBoomNetClient, sanitizeFirebaseValue } = await import('../boom/src/firebase-net.js');

  // 1. Config resolver validation (empty -> disabled; RTDB -> rtdb; Firestore-only -> firestore)
  const prevWin = globalThis.window;
  try {
    globalThis.window = {};
    assert.equal(resolveFirebaseConfig().enabled, false, 'Blank config disables Firebase cleanly');
    globalThis.window = {
      HOGWARTS_BOOM_FIREBASE_CONFIG: {
        apiKey: 'AIzaSyTest1234567890',
        projectId: 'hpvn-archive-test',
        databaseURL: 'https://hpvn-archive-test-default-rtdb.asia-southeast1.firebasedatabase.app'
      }
    };
    const rRtdb = resolveFirebaseConfig();
    assert.equal(rRtdb.enabled, true);
    assert.equal(rRtdb.transportMode, 'rtdb');

    globalThis.window = {
      HOGWARTS_BOOM_FIREBASE_CONFIG: {
        apiKey: 'AIzaSyTest1234567890',
        projectId: 'hpvn-archive-test'
      }
    };
    const rFs = resolveFirebaseConfig();
    assert.equal(rFs.enabled, true);
    assert.equal(rFs.transportMode, 'firestore');
  } finally {
    globalThis.window = prevWin;
  }

  // 2. Full 2-player cross-network session over an in-memory mock RTDB adapter
  const rootStore = {};
  const listeners = new Set();
  const split = (p) => p.split('/').filter(Boolean);
  const getAt = (p) => {
    let cur = rootStore;
    for (const k of split(p)) {
      if (!cur || typeof cur !== 'object' || !(k in cur)) return null;
      cur = cur[k];
    }
    return cur === undefined ? null : structuredClone(cur);
  };
  const notify = (changedPath) => {
    for (const entry of listeners) {
      if (
        changedPath === entry.path ||
        changedPath.startsWith(entry.path + '/') ||
        entry.path.startsWith(changedPath + '/')
      ) {
        entry.cb(getAt(entry.path));
      }
    }
  };
  const setAt = (p, v) => {
    const parts = split(p);
    const clean = sanitizeFirebaseValue(v);
    let cur = rootStore;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
      cur = cur[k];
    }
    cur[parts[parts.length - 1]] = clean;
    notify(p);
  };
  const updateAt = (p, patch) => {
    const existing = getAt(p);
    const merged = { ...(existing && typeof existing === 'object' ? existing : {}), ...sanitizeFirebaseValue(patch) };
    setAt(p, merged);
  };
  const removeAt = (p) => {
    const parts = split(p);
    let cur = rootStore;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur || typeof cur !== 'object') return;
      cur = cur[parts[i]];
    }
    if (cur && typeof cur === 'object') {
      delete cur[parts[parts.length - 1]];
      notify(p);
    }
  };
  const mockAdapter = {
    kind: 'rtdb',
    async get(p) { return getAt(p); },
    async set(p, v) { setAt(p, v); },
    async update(p, patch) { updateAt(p, patch); },
    async remove(p) { removeAt(p); },
    onValue(p, cb) {
      const entry = { path: p, cb };
      listeners.add(entry);
      cb(getAt(p));
      return () => listeners.delete(entry);
    },
    async removeOnDisconnect() {},
    async cancelOnDisconnect() {}
  };

  const hostClient = new FirebaseBoomNetClient({ adapter: mockAdapter });
  const guestClient = new FirebaseBoomNetClient({ adapter: mockAdapter });
  const guestSnaps = [];
  guestClient.onSnapshot = (snap) => guestSnaps.push(snap);

  try {
    assert.equal(await hostClient.checkServer(), true);
    const created = await hostClient.createRoom({ name: 'HarryHost', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    assert.match(created.code, /^[A-Z0-9]{6}$/, 'Created valid 6-char Firebase room code');

    assert.equal(created.fillBots, false, 'Firebase Online room defaults to fillBots=false (no auto-bot fill)');
    await assert.rejects(
      () => hostClient.startMatch(),
      /tối thiểu 2 người chơi/i,
      'Solo Firebase Host cannot start botless PvP without enabling bots'
    );

    const openRooms = await guestClient.listRooms();
    assert.equal(openRooms.length, 1, 'Guest sees Host room in Public Room Browser');
    assert.equal(openRooms[0].code, created.code);
    assert.equal(openRooms[0].humanCount, 1, 'Public Room Browser reports humanCount');

    const joined = await guestClient.joinRoom({ code: created.code, name: 'RonGuest', charId: 'ron' });
    assert.equal(joined.code, created.code);
    assert.equal(hostClient.hostRoom.lobbyPlayers.length, 2, 'Host lobby synchronized 2 cross-network players');

    await guestClient.selectChar('hermione', 'HermioneGuest', 1);
    const guestInLobby = hostClient.hostRoom.lobbyPlayers.find((p) => p.id === joined.id);
    assert.equal(guestInLobby.charId, 'hermione', 'Guest character selection synced live to Host');
    assert.equal(guestInLobby.team, 1, 'Guest team selection synced live to Host');

    await hostClient.updateSettings({ mode: 'team', mapIndex: 1 });
    assert.equal(hostClient.hostRoom.mode, 'team');
    assert.equal(hostClient.hostRoom.mapIndex, 1);

    await hostClient.startMatch();
    assert.ok(hostClient.hostRoom.status === 'countdown' || hostClient.hostRoom.status === 'playing');
    assert.equal(hostClient.hostRoom.players.length, 2, '2-player Firebase room with fillBots=false spawns ONLY 2 humans (0 bots)');
    assert.equal(hostClient.hostRoom.players.filter((p) => p.isBot).length, 0, 'Zero bots auto-filled in Firebase Online room');

    guestClient.sendInput({ right: true, bomb: true });
    await guestClient.sendEmote('gg');
    await new Promise((r) => setTimeout(r, 90));

    const latestGuestSnap = guestSnaps[guestSnaps.length - 1];
    assert.ok(latestGuestSnap && Array.isArray(latestGuestSnap.players) && latestGuestSnap.players.length === 2, 'Guest received live 60Hz-simulated 2-player (0-bot) match snapshots from Host');
    const guestInMatch = hostClient.hostRoom.players.find((p) => p.id === joined.id);
    assert.equal(guestInMatch.emoteId, 'gg', 'Guest quick emote synced to Host engine');

    await hostClient.backToLobby();
    assert.equal(hostClient.hostRoom.status, 'lobby');
    // Host explicitly enables fillBots -> now starting fills remaining 2 seats with AI bots!
    await hostClient.updateSettings({ fillBots: true });
    assert.equal(hostClient.hostRoom.fillBots, true, 'Host enabled fillBots on Firebase room');
    await hostClient.startMatch();
    assert.equal(hostClient.hostRoom.players.length, 4, 'When Host explicitly enables fillBots, Firebase room fills to 4 players');
    assert.equal(hostClient.hostRoom.players.filter((p) => p.isBot).length, 2, '2 AI bots added only after Host opted in');
    await hostClient.backToLobby();
    // Host closes room while guest is still connected -> guest MUST receive { status: 'closed' } cleanly!
    await hostClient.leaveRoom();
    assert.equal((await guestClient.listRooms()).length, 0, 'Room removed cleanly from public browser on host leave');
    assert.equal(guestSnaps[guestSnaps.length - 1]?.status, 'closed', 'Guest received closed status cleanly when host closes room');
    await guestClient.leaveRoom();
  } finally {
    await guestClient.leaveRoom();
    await hostClient.leaveRoom();
  }
});

test('Online Host-Controlled Bot Fill: No Auto-Fill by Default, Host-Only Toggle, Pure Human PvP & Solo Boss Raid', async () => {
  const { server, boomRooms, resetServerRateLimits } = require('../server.cjs');
  resetServerRateLimits();

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const post = async (pathname, payload = {}) => {
    const res = await fetch(base + pathname, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };

  try {
    // 1. Online room defaults to fillBots=false (no auto-bots!)
    const ffa = await post('/api/boom/create', { name: 'NoBotHost', charId: 'harry', mode: 'ffa', mapIndex: 0 });
    assert.equal(ffa.status, 200);
    assert.equal(ffa.data.fillBots, false, '/api/boom/create defaults to fillBots=false');
    assert.equal(ffa.data.snapshot.fillBots, false, 'Initial snapshot exposes fillBots=false');

    // 2. Solo Host cannot start PvP without bots (blocked with 409, never secretly fills bots!)
    const soloDeny = await post('/api/boom/start', { code: ffa.data.code, id: ffa.data.id, token: ffa.data.token });
    assert.equal(soloDeny.status, 409, 'Solo FFA start blocked with 409 when fillBots=false');
    assert.equal(boomRooms.get(ffa.data.code).status, 'lobby', 'Room stays in lobby after 409');

    // 3. Guest joins -> Guest CANNOT enable fillBots (403), and starting runs pure 1v1 (2 humans, 0 bots)!
    const g1 = await post('/api/boom/join', { code: ffa.data.code, name: 'PureHuman2', charId: 'hermione' });
    assert.equal(g1.status, 200);
    assert.equal(g1.data.fillBots, false);

    const guestToggle = await post('/api/boom/settings', {
      code: ffa.data.code, id: g1.data.id, token: g1.data.token, fillBots: true
    });
    assert.equal(guestToggle.status, 403, 'Non-host guest rejected with 403 when trying to enable bots');

    const pure1v1 = await post('/api/boom/start', { code: ffa.data.code, id: ffa.data.id, token: ffa.data.token });
    assert.equal(pure1v1.status, 200, '2 humans start botless FFA cleanly');
    assert.equal(pure1v1.data.snapshot.players.length, 2, 'Pure human 1v1 spawns exactly 2 players');
    assert.equal(pure1v1.data.snapshot.players.filter((p) => p.isBot).length, 0, 'Zero bots spawned when Host did not fill bots');

    // 4. Back to lobby -> Host explicitly enables fillBots -> fills remaining 2 slots with bots!
    await post('/api/boom/lobby', { code: ffa.data.code, id: ffa.data.id, token: ffa.data.token });
    const hostEnable = await post('/api/boom/settings', {
      code: ffa.data.code, id: ffa.data.id, token: ffa.data.token, fillBots: true
    });
    assert.equal(hostEnable.status, 200);
    assert.equal(hostEnable.data.fillBots, true, 'Host enabled fillBots via /api/boom/settings');

    const filledMatch = await post('/api/boom/start', { code: ffa.data.code, id: ffa.data.id, token: ffa.data.token });
    assert.equal(filledMatch.status, 200);
    assert.equal(filledMatch.data.snapshot.players.length, 4, 'After Host enables fillBots, FFA fills to 4 players');
    assert.equal(filledMatch.data.snapshot.players.filter((p) => p.isBot).length, 2, '2 AI bots added alongside 2 humans');

    // Host can also turn fillBots back OFF in lobby!
    await post('/api/boom/lobby', { code: ffa.data.code, id: ffa.data.id, token: ffa.data.token });
    const hostDisable = await post('/api/boom/settings', {
      code: ffa.data.code, id: ffa.data.id, token: ffa.data.token, fillBots: false
    });
    assert.equal(hostDisable.status, 200);
    assert.equal(hostDisable.data.fillBots, false, 'Host can turn fillBots back OFF');
    await post('/api/boom/leave', { code: ffa.data.code, id: g1.data.id, token: g1.data.token });
    await post('/api/boom/leave', { code: ffa.data.code, id: ffa.data.id, token: ffa.data.token });

    // 5. Boss Raid with 1 human & fillBots=false starts solo against Boss with 0 bots!
    const bossSolo = await post('/api/boom/create', { name: 'SoloSlayer', charId: 'harry', mode: 'boss', mapIndex: 3 });
    assert.equal(bossSolo.status, 200);
    assert.equal(bossSolo.data.fillBots, false);
    const bossStart = await post('/api/boom/start', { code: bossSolo.data.code, id: bossSolo.data.id, token: bossSolo.data.token });
    assert.equal(bossStart.status, 200, 'Solo Host can start Boss Raid without bots');
    assert.equal(bossStart.data.snapshot.players.length, 1, 'Solo Boss Raid spawns 1 human and 0 bots');
    assert.equal(bossStart.data.snapshot.players.filter((p) => p.isBot).length, 0);
    assert.ok(bossStart.data.snapshot.boss && bossStart.data.snapshot.boss.alive, 'Boss spawned cleanly');
    await post('/api/boom/leave', { code: bossSolo.data.code, id: bossSolo.data.id, token: bossSolo.data.token });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Gzip/Brotli Compression, ETag 304 Caching & WebP Asset Optimization Integrity (v17.6)', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const http = require('node:http');
  const zlib = require('node:zlib');
  const { server, resetServerRateLimits } = require('../server.cjs');
  resetServerRateLimits();

  // 1. Every sprite in manifest.json uses .webp and has valid RIFF/WEBP header on disk
  const manifestPath = path.join(__dirname, '..', 'boom', 'assets', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const entries = Object.entries(manifest.sprites || {});
  assert.ok(entries.length >= 349, `Expected >= 349 manifest sprites, got ${entries.length}`);
  for (const [key, info] of entries) {
    assert.ok(info.path.endsWith('.webp'), `Sprite ${key} uses optimized WebP (${info.path})`);
    const fp = path.join(__dirname, '..', 'boom', info.path.replace(/^\//, ''));
    assert.ok(fs.existsSync(fp), `WebP sprite exists on disk: ${info.path}`);
    const hdr = fs.readFileSync(fp).subarray(0, 12);
    assert.equal(hdr.subarray(0, 4).toString('ascii'), 'RIFF', `${key} valid RIFF header`);
    assert.equal(hdr.subarray(8, 12).toString('ascii'), 'WEBP', `${key} valid WEBP header`);
  }

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const rawGet = (reqPath, headers = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: reqPath, method: 'GET', headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });

  try {
    // 2. Gzip static CSS & JS compression (>65% savings) + exact lossless decompression + ETag 304!
    const rawCss = fs.readFileSync(path.join(__dirname, '..', 'boom', 'style.css'));
    const gzCss = await rawGet('/style.css', { 'Accept-Encoding': 'gzip' });
    assert.equal(gzCss.status, 200);
    assert.equal(gzCss.headers['content-encoding'], 'gzip', 'style.css served with Content-Encoding: gzip');
    assert.match(String(gzCss.headers.vary || ''), /Accept-Encoding/i, 'Vary includes Accept-Encoding');
    assert.ok(gzCss.body.length < rawCss.length * 0.35, `Gzip CSS compressed ${rawCss.length} -> ${gzCss.body.length} bytes`);
    assert.deepEqual(zlib.gunzipSync(gzCss.body), rawCss, 'Decompressed Gzip style.css matches disk byte-for-byte');
    assert.ok(gzCss.headers.etag, 'Static response includes ETag');

    const notMod = await rawGet('/style.css', { 'Accept-Encoding': 'gzip', 'If-None-Match': gzCss.headers.etag });
    assert.equal(notMod.status, 304, 'Matching If-None-Match returns 304 Not Modified');
    assert.equal(notMod.body.length, 0, '304 Not Modified sends 0 body bytes');

    // 3. Brotli compression when browser advertises br
    const brJs = await rawGet('/src/boom-renderer.js', { 'Accept-Encoding': 'gzip, deflate, br' });
    assert.equal(brJs.status, 200);
    assert.equal(brJs.headers['content-encoding'], 'br', 'boom-renderer.js prefers Brotli when client supports br');
    const rawRenderer = fs.readFileSync(path.join(__dirname, '..', 'boom', 'src', 'boom-renderer.js'));
    assert.ok(brJs.body.length < rawRenderer.length * 0.30, `Brotli JS compressed ${rawRenderer.length} -> ${brJs.body.length} bytes`);
    assert.deepEqual(zlib.brotliDecompressSync(brJs.body), rawRenderer, 'Decompressed Brotli JS matches disk byte-for-byte');

    // 4. JSON API gzip compression (/api/boom/maps)
    const gzApi = await rawGet('/api/boom/maps', { 'Accept-Encoding': 'gzip' });
    assert.equal(gzApi.status, 200);
    assert.equal(gzApi.headers['content-encoding'], 'gzip', '/api/boom/maps JSON API uses gzip');
    const parsedMaps = JSON.parse(zlib.gunzipSync(gzApi.body).toString('utf8'));
    assert.equal(parsedMaps.length, 8, 'Decompressed /api/boom/maps returns all 8 arenas');

    // 5. Binary WebP & PNG assets are NEVER double-compressed
    const webpRes = await rawGet('/assets/chars/harry_front.webp', { 'Accept-Encoding': 'gzip, br' });
    assert.equal(webpRes.status, 200);
    assert.equal(webpRes.headers['content-type'], 'image/webp');
    assert.equal(webpRes.headers['content-encoding'], undefined, 'Binary WebP is NOT double-compressed');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Online Compact Delta Snapshot Codec: Lossless Grid Delta, Compact Players & >65% Wire Savings (v17.6)', () => {
  const r20 = Engine.createBoomRoom({ code: 'DELTA2', online: true, mode: 'royale', mapIndex: 4, fillBots: true, seed: 2026 });
  Engine.addLobbyPlayer(r20, { id: 'host1', name: 'Harry', charId: 'harry', balloonId: 'phoenix', trailId: 'galleon_shower' });
  Engine.startMatch(r20, { mode: 'royale', mapIndex: 4 });
  r20.status = 'playing';

  // 1. Initial full snapshot populates client hydration cache
  const fullSnap1 = Engine.getSnapshot(r20, false, { omitEvents: true });
  const fullBytes = JSON.stringify(fullSnap1).length;
  const cache = { grid: null, lobbyPlayers: [], mapId: '', mapName: '' };
  const h1 = Engine.hydrateCompactSnapshot(fullSnap1, cache);
  assert.equal(h1.grid.length, 31 * 25);
  assert.equal(cache.lobbyPlayers.length, 20);

  // 2. Unchanged grid tick -> omits grid completely & shrinks payload by >65%!
  const prevGrid = new Uint8Array(r20.grid);
  // Simulate 10 eliminated players mid-game
  for (let i = 10; i < 20; i++) {
    r20.players[i].status = 'dead';
    r20.players[i].elimRank = i + 1;
  }
  const fullSnap2 = Engine.getSnapshot(r20, false, { omitEvents: true });
  const packed2 = Engine.packCompactPlayingSnapshot(fullSnap2, prevGrid);
  const packedBytes = JSON.stringify(packed2).length;
  assert.equal(packed2._c, 1);
  assert.equal(packed2.grid, undefined, 'Unchanged grid omitted from compact snapshot');
  assert.equal(packed2.gridDelta, undefined, 'No gridDelta when 0 tiles changed');
  assert.equal(packed2.lobbyPlayers, undefined, 'lobbyPlayers omitted mid-match');
  assert.ok(packedBytes < fullBytes * 0.35, `20P compact snapshot shrunk ${fullBytes} -> ${packedBytes} bytes (>65% reduction!)`);

  // Hydrated snapshot restores full grid, lobbyPlayers, and exact player fields losslessly!
  const hydrated2 = Engine.hydrateCompactSnapshot(packed2, cache);
  assert.deepEqual(hydrated2.grid, fullSnap2.grid, 'Hydrated grid matches full snapshot exactly');
  assert.equal(hydrated2.lobbyPlayers.length, 20, 'Hydrated lobbyPlayers preserved from cache');
  const hHost = hydrated2.players.find((p) => p.id === 'host1');
  assert.equal(hHost.balloonId, 'phoenix', 'Custom balloon skin preserved');
  assert.equal(hHost.trailId, 'galleon_shower', 'Custom footstep trail preserved');
  assert.equal(hydrated2.players[15].status, 'dead');
  assert.equal(hydrated2.players[15].elimRank, 16);

  // 3. Tile break emits tiny flat gridDelta [idx, val, ...] and hydrates cleanly!
  const changedIndices = [35, 36, 97];
  for (const idx of changedIndices) r20.grid[idx] = TILE.EMPTY;
  const fullSnap3 = Engine.getSnapshot(r20, false, { omitEvents: true });
  const packed3 = Engine.packCompactPlayingSnapshot(fullSnap3, prevGrid);
  assert.equal(packed3.grid, undefined, 'Partial change uses gridDelta, not full grid');
  assert.ok(Array.isArray(packed3.gridDelta) && packed3.gridDelta.length <= changedIndices.length * 2, 'gridDelta only encodes changed tiles');
  const hydrated3 = Engine.hydrateCompactSnapshot(packed3, cache);
  assert.deepEqual(hydrated3.grid, fullSnap3.grid, 'Hydrated gridDelta matches authoritative grid 100%');
});
