'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Pico = require('../pico-engine.cjs');

function makeRoom(n = 4, level = 0, difficulty = 'standard') {
  const room = {
    code: 'PICO01',
    host: 'p0',
    level,
    difficulty,
    players: Array.from({ length: n }, (_, i) => ({
      id: 'p' + i,
      name: Pico.CAST[i % Pico.CAST.length].name,
      elfModel: Pico.CAST[i % Pico.CAST.length].id,
      house: i % 4,
      connected: true,
      keys: {}
    }))
  };
  Pico.init(room);
  return room;
}

test('Harry Potter House-Elf Cast includes Dobby, Winky, Kreacher, and Hokey with iconic traits', () => {
  const ids = Pico.CAST.map(c => c.id);
  assert.ok(ids.includes('dobby'));
  assert.ok(ids.includes('winky'));
  assert.ok(ids.includes('kreacher'));
  assert.ok(ids.includes('hokey'));

  const dobby = Pico.CAST.find(c => c.id === 'dobby');
  const kreacher = Pico.CAST.find(c => c.id === 'kreacher');
  const hokey = Pico.CAST.find(c => c.id === 'hokey');
  assert.equal(dobby.prop, 'sock');
  assert.equal(kreacher.earStyle, 'tuft');
  assert.equal(kreacher.prop, 'locket');
  assert.equal(hokey.prop, 'glasses');
});

test('All 12 Pico Park × Monument Valley stages initialize cleanly for 2, 4, and 8 House-Elves', () => {
  assert.equal(Pico.levels.length, 12);
  for (const n of [2, 4, 8]) {
    for (let lv = 0; lv < Pico.levels.length; lv++) {
      const r = makeRoom(n, lv);
      Pico.tick(r);
      const snap = Pico.snapshot(r);
      assert.equal(snap.edition, 'pico');
      assert.equal(snap.level, lv);
      assert.equal(snap.players.length, n);
      snap.players.forEach(p => {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
      });
    }
  }
});

test('N-Tier Rigid Stacking: 4 House-Elves stack vertically and inherit bottom carrier movement', () => {
  const r = makeRoom(4, 0);
  // Stack Dobby, Winky, Kreacher, Hokey into a 4-high tower at x = 260
  r.players.forEach((p, idx) => {
    p.x = 260;
    p.y = 80 + idx * Pico.PH;
    p.vx = 0;
    p.vy = 0;
  });
  Pico.tick(r);
  assert.equal(r.players[1].carrierId, 'p0');
  assert.equal(r.players[2].carrierId, 'p1');
  assert.equal(r.players[3].carrierId, 'p2');
  assert.equal(r.players[3].stackDepth, 3);

  const startTopX = r.players[3].x;
  for (let i = 0; i < 18; i++) {
    r.players[0].keys = { right: true };
    Pico.tick(r);
  }
  assert.ok(r.players[3].x > startTopX + 25, 'Top stacked elf should ride smoothly with bottom carrier');
});

test('Mass-Threshold Heavy Block [4]: 2/4 pushers cannot budge it, 4/4 pushers slide it into chasm bridge', () => {
  const r = makeRoom(4, 1);
  const blk = r.blocks[0];
  assert.equal(blk.req, 4);
  const initialX = blk.x;

  // Position only 2 elves pushing right against block
  r.players[0].x = blk.x - Pico.PW * 0.5;
  r.players[1].x = blk.x - Pico.PW * 1.4;
  r.players[2].x = 90;
  r.players[3].x = 130;
  for (let i = 0; i < 15; i++) {
    r.players[0].keys = { right: true };
    r.players[1].keys = { right: true };
    Pico.tick(r);
  }
  assert.equal(blk.x, initialX, 'Block [4] must remain locked under static friction with only 2 pushers');

  // Bring all 4 House-Elves into continuous chain push!
  for (let idx = 0; idx < 4; idx++) {
    r.players[idx].x = blk.x - Pico.PW * 0.5 - idx * (Pico.PW * 0.88);
    r.players[idx].y = 80;
  }
  for (let i = 0; i < 120 && !blk.bridged; i++) {
    r.players.forEach(p => { p.keys = { right: true }; });
    Pico.tick(r);
  }
  assert.ok(blk.x > initialX + 60, 'All 4/4 elves pushing together unlock and slide the heavy block');
  assert.equal(blk.bridged, true, 'Heavy block drops into chasm and locks as a walkable bridge');
});

test('Rotational Torque Seesaw tilts dynamically from House-Elf weight distribution', () => {
  const r = makeRoom(3, 3);
  const see = r.seesaws[0];
  // Place 2 elves on the left side of the seesaw plank
  r.players[0].x = see.x - 110;
  r.players[0].y = see.y + 12;
  r.players[1].x = see.x - 80;
  r.players[1].y = see.y + 12;
  for (let i = 0; i < 25; i++) Pico.tick(r);
  assert.ok(see.angle > 0.08, `Expected positive torque tilt raising right tip, got ${see.angle}`);
});

test('Sync-Jump Harmony: simultaneous jumps within grace window toggle blocks only once', () => {
  const r = makeRoom(3, 10);
  assert.equal(r.toggleParity, 0);
  r.players[0].keys = { jump: true };
  r.players[1].keys = { jump: true };
  Pico.tick(r);
  // Third player jumps 3 ticks later (inside 8-tick simultaneous grace window)
  r.players[0].keys = {};
  r.players[1].keys = {};
  Pico.tick(r);
  r.players[2].keys = { jump: true };
  Pico.tick(r);
  assert.equal(r.toggleParity, 1, 'Team jumping together flips toggle parity once instead of cancelling out');
});

test('Crystal Volley Orb bounces upward off House-Elf head and Co-op Exit requires all N/N elves', () => {
  const r = makeRoom(2, 4);
  r.players[0].x = 250;
  r.players[0].y = 80;
  r.orb.x = 250;
  r.orb.y = 128;
  r.orb.vy = -2.0;
  Pico.tick(r);
  assert.ok(r.orb.bounces >= 1, 'Crystal orb should bounce off Dobby head');
  assert.ok(r.orb.vy > 5, 'Crystal orb gains upward impulse');

  // Deliver Golden Sock and verify 1/2 at door does NOT clear until 2/2 enter
  r.key.spawned = true;
  r.players[0].x = r.key.x;
  r.players[0].y = r.key.y - 10;
  Pico.tick(r);
  assert.equal(r.key.taken, true);

  r.players[0].x = r.door.x + 20;
  r.players[0].y = r.door.y;
  Pico.tick(r);
  assert.equal(r.status, 'playing', 'Stage stays playing while Winky is still outside the door');

  r.players[1].x = r.door.x + 20;
  r.players[1].y = r.door.y;
  Pico.tick(r);
  assert.equal(r.status, 'won', 'Stage clears once all N/N House-Elves enter the Exit Door');
  assert.equal(Pico.scoring(r).stars, 3);
});
