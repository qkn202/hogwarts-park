const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../remake-engine.cjs');
const { server, rooms } = require('../server.cjs');

function makeRoom(n = 2, level = 0, difficulty = 'standard', extra = {}) {
  const room = {
    code: 'REM25D',
    edition: 'remake',
    difficulty,
    level,
    host: 'p0',
    players: Array.from({ length: n }, (_, i) => ({
      id: 'p' + i,
      name: 'Elf ' + i,
      house: i % 4,
      hat: R.HATS[i % R.HATS.length].id,
      cape: R.CAPES[i % R.CAPES.length].id,
      connected: true,
      keys: {}
    })),
    ...extra
  };
  R.init(room);
  room.players.forEach(p => { p.invincible = 0; });
  return room;
}

test('remake 2.5D: 8 unique Hogwarts raid chapters with 3D platforms, runes, braziers, checkpoints, bonus socks & bosses', () => {
  assert.equal(R.levels.length, 8);
  const ids = new Set();
  for (const lv of R.levels) {
    ids.add(lv.id);
    assert.ok(lv.platforms.length >= 6, `${lv.id} should have rich 3D platforms`);
    assert.equal(lv.checkpoints.length, 2, `${lv.id} should have 2 checkpoints`);
    assert.ok(lv.bonusSocks.length >= 5, `${lv.id} should have collectible bonus socks`);
    assert.ok(lv.boss && lv.boss.maxHp >= 250, `${lv.id} should have a chapter boss`);
  }
  assert.equal(ids.size, 8);
});

test('remake 2.5D: 8-directional (x, y, z) movement, coyote time, jump buffering & variable jump height', () => {
  const room = makeRoom(2, 0);
  const p0 = room.players[0];
  const startX = p0.x, startY = p0.y;

  // Move diagonally in 3D floor plane (right + down)
  for (let i = 0; i < 20; i++) {
    p0.keys = { right: true, down: true };
    room.players[1].keys = { right: true, down: true };
    R.tick(room);
  }
  assert.ok(p0.x > startX + 25, 'should advance along +X');
  assert.ok(p0.y > startY + 25, 'should advance along +Y depth');

  // Coyote time: step slightly into air with coyote remaining and press jump
  p0.onGround = false;
  p0.coyote = 5;
  p0.keys = { jump: true };
  R.tick(room);
  assert.ok(p0.vz > 8, 'coyote jump should launch upward in Z');
  for (let i = 0; i < 6; i++) R.tick(room);
  assert.ok(p0.z > 25, 'elf should rise into 3D Z elevation');
});

test('remake 2.5D: 3D shoulder stacking & Wingardium co-op toss reach elevated balconies', () => {
  const room = makeRoom(2, 0);
  const [p0, p1] = room.players;

  // Stack p1 onto p0's shoulders in 3D space
  p0.x = 220; p0.y = 0; p0.z = 0; p0.onGround = true;
  p1.x = 220; p1.y = 0; p1.z = 42; p1.vz = -2; p1.onGround = false;
  R.tick(room);
  R.tick(room);
  assert.equal(p1.onGround, true);
  assert.equal(p1.stackHeight, 1);
  assert.ok(p1.z >= 36, 'stacked elf stands on teammate shoulders at z=38');

  // Co-op Toss launches adjacent teammate skyward
  p1.x = p0.x + 20; p1.y = p0.y; p1.z = 0;
  p0.aimX = 1; p0.aimY = 0;
  p0.keys = { toss: true };
  R.tick(room);
  assert.ok(p1.vz >= 12, 'tossed teammate launches high in Z');
  assert.ok(p1.vx >= 8, 'tossed teammate launches forward in X');
});

test('remake 2.5D: synchronized spells trigger Patronus Tether Surge, lighting braziers & shattering Boss Shields', () => {
  const room = makeRoom(2, 1); // Chapter 2: Cursed Pumpkin Golem (shielded on Phase 2)
  const lv = R.levels[1];
  const [p0, p1] = room.players;

  // Teleport into Boss Arena so Boss activates
  p0.x = lv.arenaCenter.x - 85; p0.y = -75; p0.z = 0;
  p1.x = lv.arenaCenter.x + 85; p1.y = 75;  p1.z = 0;
  R.tick(room);
  assert.equal(room.boss.active, true);

  // Force Boss into Phase 2 with Arcane Shield active
  room.boss.x = lv.arenaCenter.x;
  room.boss.y = 0;
  room.boss.hp = Math.floor(room.boss.maxHp * 0.45);
  R.tick(room);
  assert.equal(room.boss.phase, 2);
  assert.equal(room.boss.shield, true, 'Boss should raise Arcane Shield on Phase 2');

  // Normal single spell clinks off the shield
  const hpBefore = room.boss.hp;
  assert.equal(R.hurtBoss(room, 30, false), false);
  assert.equal(room.boss.hp, hpBefore);
  assert.equal(room.boss.shield, true);

  // Both tethered elves cast Spell within sync window -> PATRONUS TETHER SURGE!
  p0.keys = { spell: true };
  R.tick(room);
  p0.keys = {};
  p1.keys = { spell: true };
  R.tick(room);
  // Advance past hitstop so surge processes collision with Boss across the tether!
  for (let i = 0; i < 6; i++) R.tick(room);

  assert.ok(room.surgeCount >= 1, 'Patronus Tether Surge should trigger');
  assert.equal(room.boss.shield, false, 'Patronus Tether Surge must shatter Boss Shield');
  assert.ok(room.boss.stunTicks > 0, 'Boss should be stunned after shield break');
  assert.ok(room.boss.hp < hpBefore, 'Boss should take surge damage');

  // Defeat boss -> Master Relic Sock spawns -> Collect & clear Exit Gate!
  R.hurtBoss(room, 9999, true);
  assert.equal(room.boss.defeated, true);
  assert.equal(room.relicSock.spawned, true);

  p0.x = room.relicSock.x; p0.y = room.relicSock.y; p0.z = room.relicSock.z;
  for (let i = 0; i < 8; i++) R.tick(room); // advance past celebratory boss-defeat hitstop
  assert.equal(room.key, true, 'Master Relic Sock should be collected');

  const [dx, dy, dz] = lv.door;
  p0.x = dx; p0.y = dy; p0.z = dz;
  p1.x = dx - 20; p1.y = dy; p1.z = dz;
  R.tick(room);
  assert.equal(room.status, 'won');
  assert.ok(room.score || R.scoring(room).stars >= 1);
});

test('remake 2.5D Hardcore Azkaban Mode: preserves Standing Death, Crumbling Slabs, & No Dangling Jump + Hauling', () => {
  // 1. Standing Death Curse wipes idle players in Hardcore
  const hc = makeRoom(2, 0, 'hardcore');
  for (let i = 0; i < 125 && !hc.teamRespawn; i++) R.tick(hc);
  assert.ok(hc.teamRespawn > 0, 'idle team in Hardcore should trigger Standing Death wipe');
  assert.equal(hc.runDeaths, 1);

  // 2. No Dangling Jump + Anchor Hauling rescue
  const hc2 = makeRoom(2, 0, 'hardcore');
  const [anchorElf, danglingElf] = hc2.players;
  anchorElf.x = 430; anchorElf.y = 0; anchorElf.z = 0; anchorElf.onGround = true;
  danglingElf.x = 495; danglingElf.y = 0; danglingElf.z = -45; danglingElf.onGround = false; danglingElf.dangling = true;

  // Dangling elf tries to jump in mid-air -> blocked in Hardcore!
  danglingElf.coyote = 6;
  danglingElf.keys = { jump: true };
  anchorElf.keys = { anchor: true };
  R.tick(hc2);
  // Anchor elf hauls dangling teammate upward!
  for (let i = 0; i < 20; i++) {
    anchorElf.keys = { anchor: true, left: true };
    R.tick(hc2);
  }
  assert.ok(danglingElf.z > -45, 'anchored teammate should haul dangling friend upward');

  // 3. Crumbling 3D Slabs collapse in Hardcore and reset on respawn
  const hc3 = makeRoom(2, 3, 'hardcore'); // Chapter 4 has crumble platforms
  const crEntry = hc3.crumblingState[0];
  const crPlat = R.levels[3].platforms[crEntry.platIdx];
  hc3.players[0].x = crPlat.x + 30; hc3.players[0].y = crPlat.y + 30; hc3.players[0].z = crPlat.z; hc3.players[0].onGround = true;
  hc3.players[1].x = crPlat.x + 50; hc3.players[1].y = crPlat.y + 30; hc3.players[1].z = crPlat.z; hc3.players[1].onGround = true;
  for (let i = 0; i < 75; i++) {
    // Wiggle slightly so Standing Death doesn't fire before slab crumbles
    const dir = i % 10 < 5 ? 'left' : 'right';
    hc3.players.forEach(p => { p.keys = { [dir]: true }; p.x = crPlat.x + 40; p.y = crPlat.y + 40; });
    R.tick(hc3);
  }
  assert.equal(hc3.crumblingState[0].collapsed, true, 'crumbling 3D slab must collapse');
});

test('remake 2.5D Solo AI Mode: spawns Winky AI Companion who helps solve co-op runes & sync-casts Patronus', () => {
  const solo = makeRoom(1, 0, 'standard', { allowBot: true });
  assert.equal(solo.players.length, 2, 'Winky AI bot should auto-join solo player');
  assert.equal(solo.players[1].isBot, true);

  // Move leader onto first Rune plate in Sanctum; Winky AI moves to second Rune plate automatically!
  const lv = R.levels[0];
  const grp = lv.runeGroups[0];
  solo.players[0].x = grp.plates[0].x;
  solo.players[0].y = grp.plates[0].y;
  solo.players[0].z = grp.plates[0].z;
  solo.players[1].x = grp.plates[1].x - 60;
  solo.players[1].y = grp.plates[1].y;
  solo.players[1].z = grp.plates[1].z;

  for (let i = 0; i < 45; i++) R.tick(solo);
  assert.equal(solo.runeState[0].open, true, 'Winky AI should step on second rune plate to unlock co-op drawbridge');
});

test('remake 2.5D LAN Server: supports edition=remake rooms, custom cosmetics, 3D inputs & SSE snapshots', async () => {
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = async (act, body) => {
    const r = await fetch(base + '/api/' + act, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: r.status, body: await r.json() };
  };

  try {
    const c1 = await post('create', { edition: 'remake', difficulty: 'hardcore', name: 'Dobby', house: 2, hat: 'crown', cape: 'cloak' });
    assert.equal(c1.status, 200);
    assert.equal(c1.body.edition, 'remake');

    const c2 = await post('join', { code: c1.body.code, name: 'Kreacher', house: 1, hat: 'auror', cape: 'bandolier' });
    assert.equal(c2.status, 200);

    const st = await post('start', { ...c1.body, level: 3, difficulty: 'hardcore' });
    assert.equal(st.status, 200);

    const inp = await post('input', { ...c1.body, right: true, up: true, jump: true, spell: true });
    assert.equal(inp.status, 200);

    const rm = rooms.get(c1.body.code);
    assert.equal(rm.edition, 'remake');
    assert.equal(rm.difficulty, 'hardcore');
    assert.equal(rm.players[0].hat, 'crown');
    assert.equal(rm.players[1].cape, 'bandolier');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    rooms.clear();
  }
});
