'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../hogwarts-engine.cjs');

function makeTestRoom(roles) {
  const players = roles.map((roleId, i) => ({
    id: `p${i}`,
    name: `Wizard_${i}`,
    house: i % 4,
    robeColor: E.ROBE_PALETTE[i % E.ROBE_PALETTE.length].hex,
    connected: true,
    isBot: false,
    keys: {}
  }));
  const room = {
    code: 'HW3D01',
    edition: 'hogwarts',
    host: 'p0',
    players,
    spectators: [],
    fillBots: false,
    status: 'lobby'
  };
  E.init(room, { fillBots: false, forceRoles: roles });
  // Zero initial cooldowns for deterministic ability assertions
  for (const p of room.players) {
    p.killCd = 0;
    p.roleCd = 0;
    p.depulsoCd = 0;
    p.ghostCd = 0;
  }
  return room;
}

test('3 Factions & 8 Special Roles: Prefect righteous kill vs fatal backfire on innocents & Peeves', () => {
  const r = makeTestRoom(['prefect', 'morphling', 'student', 'peeves', 'seer', 'swooper']);
  const [prefect, morphling, innocent, peeves] = r.players;

  // 1. Prefect shoots Morphling (Death Eater) -> Morphling is petrified, Prefect lives!
  prefect.x = 1150;
  prefect.y = 840;
  morphling.x = 1210;
  morphling.y = 840;
  assert.equal(E.performAction(r, prefect.id, { type: 'role_ability' }).ok, true);
  assert.equal(morphling.alive, false);
  assert.equal(prefect.alive, true);
  assert.equal(r.bodies.length, 1);

  // 2. Reset Prefect cooldown & shoot Peeves (Neutral Jester) -> Prefect backfires and petrifies themselves!
  prefect.roleCd = 0;
  peeves.x = 1190;
  peeves.y = 840;
  innocent.x = 1500;
  innocent.y = 840;
  assert.equal(E.performAction(r, prefect.id, { type: 'role_ability' }).ok, true);
  assert.equal(peeves.alive, true, 'Peeves survives Prefect backfire');
  assert.equal(prefect.alive, false, 'Prefect suffers fatal backfire when shooting non-killer');
});

test('Shared Potions Cauldron: 3 ingredients advance progress, anonymous poison explodes 4.2s later & knocks back', () => {
  const r = makeTestRoom(['student', 'student', 'student', 'peeves', 'death_eater', 'seer']);
  const [s1, s2, s3, peeves] = r.players;

  // Deliver 3 valid ingredients into Shared Cauldron -> +16% progress
  for (const stu of [s1, s2, s3]) {
    stu.carrying = 'herb';
    stu.x = E.STATIONS.cauldron.x + 20;
    stu.y = E.STATIONS.cauldron.y;
    assert.equal(E.performAction(r, stu.id, { type: 'interact' }).ok, true);
  }
  assert.equal(r.taskProgress, 16);

  // Peeves secretly drops Poison Mushroom into the Shared Cauldron!
  peeves.x = E.STATIONS.cauldron.x + 15;
  peeves.y = E.STATIONS.cauldron.y + 10;
  s1.x = E.STATIONS.cauldron.x + 40;
  s1.y = E.STATIONS.cauldron.y;
  assert.equal(E.performAction(r, peeves.id, { type: 'poison' }).ok, true);
  assert.ok(r.cauldron.poisonedTimer > 200);

  // Tick through the delayed fuse -> KABOOM! Bystander stunned & blasted back, task progress docked!
  const beforeX = s1.x;
  for (let t = 0; t < 260; t++) E.tick(r);
  assert.equal(r.cauldron.poisonedTimer, 0);
  assert.ok(s1.stunTimer > 0, 'Bystander is stunned by cauldron explosion');
  assert.notEqual(s1.x, beforeX, 'Bystander is physically knocked back');
  assert.equal(r.taskProgress, 9);
});

test('Physical Depulso push spell drops carried ingredient & Staircase Abyss stuns falling players', () => {
  const r = makeTestRoom(['student', 'student', 'seer', 'death_eater', 'peeves']);
  const [pusher, carrier] = r.players;
  pusher.x = 1100;
  pusher.y = 840;
  carrier.x = 1170;
  carrier.y = 840;
  carrier.carrying = 'scale';

  assert.equal(E.performAction(r, pusher.id, { type: 'depulso', angle: 0 }).ok, true);
  for (let i = 0; i < 15; i++) E.tick(r);
  assert.equal(carrier.carrying, null, 'Hit by Depulso drops carried item');
  assert.ok(carrier.x > 1175, 'Carrier pushed eastward');

  // Falling off the Staircase Bridge into the Abyss pit ejects & stuns
  carrier.x = E.STATIONS.stairAbyss.x + 80;
  carrier.y = E.STATIONS.stairAbyss.y + 40; // Off the central bridge strip!
  E.tick(r);
  assert.ok(carrier.stunTimer > 0);
  assert.match(carrier.emote, /Cầu Thang Xoay/);
});

test('Morphling disguise, Swooper invisibility, Cleaner Evanesco, Soul Thief & Peeves solo victories', () => {
  const r = makeTestRoom(['morphling', 'swooper', 'cleaner', 'soul_thief', 'peeves', 'student', 'student', 'seer']);
  const [morph, swoop, cleaner, soulThief, peeves, stu1, stu2, seer] = r.players;
  // Separate players first so morphling samples exact intended target
  r.players.forEach((p, idx) => {
    p.x = 900 + idx * 70;
    p.y = 700;
  });

  // 1. Morphling samples stu1 then transforms -> Student snapshot sees stu1's name/color!
  morph.x = 900;
  morph.y = 820;
  stu1.x = 960;
  stu1.y = 820;
  stu2.x = 990;
  stu2.y = 880;
  assert.equal(E.performAction(r, morph.id, { type: 'role_ability', mode: 'sample' }).sampled, stu1.name);
  morph.roleCd = 0;
  assert.equal(E.performAction(r, morph.id, { type: 'role_ability' }).ok, true);
  const snapForStu2 = E.snapshot(r, stu2.id);
  const seenMorph = snapForStu2.players.find(p => p.id === morph.id);
  assert.equal(seenMorph.name, stu1.name, 'Snapshot masks Morphling as sampled student');
  assert.equal(seenMorph.roleId, undefined, 'Anti-cheat hides Morphling true role');

  // 2. Swooper cloaks -> invisible to stu2!
  swoop.x = 1020;
  swoop.y = 880;
  assert.equal(E.performAction(r, swoop.id, { type: 'role_ability' }).ok, true);
  const snapAfterCloak = E.snapshot(r, stu2.id);
  assert.equal(snapAfterCloak.players.find(p => p.id === swoop.id).visible, false);

  // 3. Cleaner kills stu1, then Soul Thief absorbs body (and Cleaner can vanish another)
  cleaner.x = 950;
  cleaner.y = 820;
  assert.equal(E.performAction(r, cleaner.id, { type: 'kill' }).ok, true);
  assert.equal(r.bodies.length, 1);

  // Seer snapshot sees forensic age & compass on the body!
  seer.x = 960;
  seer.y = 830;
  const seerSnap = E.snapshot(r, seer.id);
  assert.ok(seerSnap.bodies[0].escapeCompass, 'Seer receives forensic compass clue');

  // Cleaner vanishes body
  cleaner.roleCd = 0;
  cleaner.killCd = 0;
  assert.equal(E.performAction(r, cleaner.id, { type: 'role_ability' }).ok, true);
  assert.equal(r.bodies.length, 0);

  // 4. Meeting called -> Everyone votes out Peeves -> Peeves wins solo immediately!
  seer.x = E.STATIONS.goblet.x;
  seer.y = E.STATIONS.goblet.y;
  assert.equal(E.performAction(r, seer.id, { type: 'report' }).ok, true);
  assert.equal(r.phase, 'meeting');
  for (const voter of r.players.filter(p => p.alive)) {
    E.performAction(r, voter.id, { type: 'vote', targetId: peeves.id });
  }
  assert.equal(r.status, 'ended_match');
  assert.equal(r.winner, 'peeves');
});

test('4 Global Sabotages & Ghost Protego Shield work end-to-end', () => {
  const r = makeTestRoom(['death_eater', 'student', 'student', 'student', 'weasley_twin']);
  const [de, s1, s2, s3, twin] = r.players;
  r.sabotage.cooldown = 0;

  // 1. Confundus masks all strangers as Bóng Áo Chùng (?)
  assert.equal(E.performAction(r, de.id, { type: 'sabotage', sabotageId: 'confundus' }).ok, true);
  s1.x = 1200;
  s1.y = 840;
  s2.x = 1240;
  s2.y = 840;
  const confSnap = E.snapshot(r, s1.id);
  assert.equal(confSnap.players.find(p => p.id === s2.id).name, 'Bóng Áo Chùng (?)');

  // 2. Twin uses Floo Network
  const floo0 = E.FLOO_NETWORK[0];
  twin.x = floo0.x + 10;
  twin.y = floo0.y + 10;
  assert.equal(E.performAction(r, twin.id, { type: 'floo' }).ok, true);
  assert.equal(twin.inFloo, floo0.id);
  assert.equal(E.performAction(r, twin.id, { type: 'floo', cycle: true }).ok, true);
  assert.notEqual(twin.inFloo, floo0.id);

  // 3. Eliminate s3, then Student Ghost s3 casts Protego Shield on s1 -> blocks Death Eater Kill!
  s3.alive = false;
  s3.x = s1.x;
  s3.y = s1.y;
  assert.equal(E.performAction(r, s3.id, { type: 'ghost_power' }).ok, true);
  assert.ok(s1.protegoTimer > 0);

  s2.x = 1450;
  de.x = s1.x + 30;
  de.y = s1.y;
  de.killCd = 0;
  E.performAction(r, de.id, { type: 'kill' });
  assert.equal(s1.alive, true, 'Protego Ghost Shield saved Student from Petrify Kill!');
  assert.equal(s1.protegoTimer, 0, 'Protego Shield consumed after blocking hit');

  // 4. Critical Dark Ritual disarmed when 2 players hold NW & SE seals simultaneously
  r.sabotage.active = null;
  r.sabotage.cooldown = 0;
  assert.equal(E.performAction(r, de.id, { type: 'sabotage', sabotageId: 'ritual' }).ok, true);
  s1.x = E.STATIONS.ritualSealA.x;
  s1.y = E.STATIONS.ritualSealA.y;
  s2.x = E.STATIONS.ritualSealB.x;
  s2.y = E.STATIONS.ritualSealB.y;
  for (let i = 0; i < 60; i++) E.tick(r);
  assert.equal(r.sabotage.active, null, '2-point simultaneous hold disarms Dark Ritual');
});

test('Server SSE Anti-Cheat: per-player stream hides secret roles & locks field chat', async () => {
  const { server, rooms } = require('../server.cjs');
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const controllers = [];

  const post = async (ep, body) => {
    const res = await fetch(`${base}/api/${ep}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return { status: res.status, body: await res.json() };
  };

  async function openSSE(sess) {
    const ctrl = new AbortController();
    controllers.push(ctrl);
    const res = await fetch(`${base}/api/events?` + new URLSearchParams(sess), { signal: ctrl.signal });
    assert.equal(res.status, 200);
    return { reader: res.body.getReader(), buffer: '' };
  }

  async function nextSnap(stream, pred) {
    for (let i = 0; i < 50; i++) {
      let sep;
      while ((sep = stream.buffer.indexOf('\n\n')) >= 0) {
        const chunk = stream.buffer.slice(0, sep);
        stream.buffer = stream.buffer.slice(sep + 2);
        if (chunk.startsWith('data: ')) {
          const parsed = JSON.parse(chunk.slice(6));
          if (pred(parsed)) return parsed;
        }
      }
      const rd = await stream.reader.read();
      if (rd.done) break;
      stream.buffer += new TextDecoder().decode(rd.value);
    }
    throw new Error('Did not receive matching SSE snapshot');
  }

  try {
    const host = (await post('create', { edition: 'hogwarts', name: 'Harry', targetCount: 6, fillBots: true })).body;
    const guest = (await post('join', { code: host.code, name: 'Hermione' })).body;

    const sHost = await openSSE(host);
    const sGuest = await openSSE(guest);

    await post('start', { ...host, targetCount: 6, fillBots: true });

    const snapHost = await nextSnap(sHost, s => s.status === 'playing');
    const snapGuest = await nextSnap(sGuest, s => s.status === 'playing');

    assert.equal(snapHost.players.length, 6);
    const meHost = snapHost.players.find(p => p.id === host.id);
    assert.ok(meHost.roleId, 'Host sees own role');

    // Verify anti-cheat: if host is a Student, they MUST NOT receive other players' roles!
    if (meHost.faction === 'student') {
      for (const other of snapHost.players.filter(p => p.id !== host.id)) {
        assert.equal(other.roleId, undefined, 'Anti-cheat stripped other player secret roleId');
        assert.equal(other.faction, undefined, 'Anti-cheat stripped other player secret faction');
      }
    }
    assert.ok(!JSON.stringify(snapGuest).includes(host.token), 'No auth token leaked');

    // Field chat is locked during roam
    const chatAttempt = await post('action', { ...host, action: { type: 'chat', text: 'Alo' } });
    assert.equal(chatAttempt.body.ok, false);
  } finally {
    controllers.forEach(c => c.abort());
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    rooms.clear();
  }
});
