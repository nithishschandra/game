const test = require('node:test');
const assert = require('node:assert/strict');
const { createGameServer } = require('../server');
const WorldData = require('../lib/world-data');

function connectClient(port) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    const queue = [];
    const waiters = [];

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (waiters.length > 0) {
        const idx = waiters.findIndex((w) => w.predicate(msg));
        if (idx !== -1) {
          const [waiter] = waiters.splice(idx, 1);
          clearTimeout(waiter.timer);
          waiter.resolve(msg);
          return;
        }
      }
      queue.push(msg);
    });

    ws.addEventListener('open', () => {
      resolve({
        ws,
        send(obj) {
          ws.send(JSON.stringify(obj));
        },
        waitFor(predicate, timeoutMs = 2000, label = 'WebSocket message') {
          const queuedIdx = queue.findIndex(predicate);
          if (queuedIdx !== -1) {
            return Promise.resolve(queue.splice(queuedIdx, 1)[0]);
          }
          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              const i = waiters.findIndex((w) => w.resolve === res);
              if (i !== -1) waiters.splice(i, 1);
              rej(new Error(`Timed out waiting for: ${label}`));
            }, timeoutMs);
            waiters.push({ predicate, resolve: res, timer });
          });
        },
        collectDuring(ms) {
          queue.length = 0;
          return new Promise((res) => {
            setTimeout(() => res(queue.splice(0)), ms);
          });
        },
        close() {
          ws.close();
        }
      });
    });

    ws.addEventListener('error', (err) => reject(err));
  });
}

test('HTTP endpoints serve game shell, world-data, and health', async () => {
  const game = createGameServer();
  await new Promise((resolve) => game.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = game.httpServer.address();

  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.playersOnline, 0);

    const indexRes = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(indexRes.status, 200);
    const html = await indexRes.text();
    assert.match(html, /Namma Nadu/);

    const worldRes = await fetch(`http://127.0.0.1:${port}/js/world-data.js`);
    assert.equal(worldRes.status, 200);
    const js = await worldRes.text();
    assert.match(js, /WORLD_WIDTH/);
  } finally {
    await game.close();
  }
});

test('Multi-user join, nearby chat, district chat, whisper, emotes, and seat interaction', async () => {
  const game = createGameServer();
  await new Promise((resolve) => game.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = game.httpServer.address();

  const alice = await connectClient(port);
  const bob = await connectClient(port);
  const ken = await connectClient(port);

  try {
    // 1. Join three users (Alice, Bob, and duplicate name Alice -> Alice#2)
    alice.send({ type: 'join', name: 'Alice', outfit: 'hoodie', accentColor: '#f472b6' });
    const wAlice = await alice.waitFor((m) => m.type === 'welcome');
    assert.ok(wAlice.selfId);
    assert.equal(wAlice.players.length, 1);

    bob.send({ type: 'join', name: 'Bob', outfit: 'yukata', accentColor: '#38bdf8' });
    const wBob = await bob.waitFor((m) => m.type === 'welcome');
    assert.equal(wBob.players.length, 2);
    await alice.waitFor((m) => m.type === 'player_joined' && m.player.name === 'Bob');

    ken.send({ type: 'join', name: 'Alice', outfit: 'techwear' });
    const wKen = await ken.waitFor((m) => m.type === 'welcome');
    const kenSelf = wKen.players.find((p) => p.id === wKen.selfId);
    assert.equal(kenSelf.name, 'Alice#2');

    // 2. Teleport Alice and Bob to Station Crossing, Ken to Arcade Plaza (far away)
    alice.send({ type: 'teleport', district: 'station' });
    bob.send({ type: 'teleport', district: 'station' });
    ken.send({ type: 'teleport', district: 'arcade' });

    await bob.waitFor((m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.x === 520);
    await alice.waitFor((m) => m.type === 'player_moved' && m.id === wBob.selfId && m.x === 520);
    await alice.waitFor((m) => m.type === 'player_moved' && m.id === wKen.selfId && m.x === 1450);

    // 3. Nearby chat: Alice -> Bob receives it, Ken (far away) does not
    const kenInboxPromise = ken.collectDuring(180);
    alice.send({ type: 'chat', channel: 'nearby', text: 'Konnichiwa Bob!' });

    const bobReceived = await bob.waitFor((m) => m.type === 'chat' && m.text === 'Konnichiwa Bob!');
    assert.equal(bobReceived.senderName, 'Alice');
    assert.equal(bobReceived.channel, 'nearby');

    const kenMessages = await kenInboxPromise;
    assert.equal(
      kenMessages.some((m) => m.type === 'chat' && m.text === 'Konnichiwa Bob!'),
      false
    );

    // 4. District ('all') chat: everyone including Ken receives it
    bob.send({ type: 'chat', channel: 'all', text: 'Ramen party in Yokocho!' });
    const kenAll = await ken.waitFor((m) => m.type === 'chat' && m.text === 'Ramen party in Yokocho!');
    assert.equal(kenAll.channel, 'all');

    // 5. Private whisper via /w @Bob: Alice & Bob receive, Ken does not
    const kenWhisperCheck = ken.collectDuring(180);
    alice.send({ type: 'chat', channel: 'nearby', text: '/w @Bob Secret shrine meet?' });

    const bobWhisper = await bob.waitFor((m) => m.type === 'chat' && m.channel === 'whisper');
    assert.equal(bobWhisper.text, 'Secret shrine meet?');
    assert.equal(bobWhisper.targetId, wBob.selfId);

    const kenWhisperInbox = await kenWhisperCheck;
    assert.equal(
      kenWhisperInbox.some((m) => m.type === 'chat' && m.channel === 'whisper'),
      false
    );

    // 6. Emote & typing broadcast
    alice.send({ type: 'typing', typing: true });
    const bobSeesTyping = await bob.waitFor((m) => m.type === 'player_typing' && m.id === wAlice.selfId);
    assert.equal(bobSeesTyping.typing, true);

    alice.send({ type: 'emote', emote: 'ramen' });
    const bobSeesEmote = await bob.waitFor((m) => m.type === 'player_emote' && m.id === wAlice.selfId);
    assert.equal(bobSeesEmote.emote, 'ramen');

    // 7. Seat occupancy & disconnect cleanup
    alice.send({ type: 'teleport', district: 'yokocho' });
    await alice.waitFor((m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.x === 1320);

    alice.send({ type: 'interact', targetId: 'stool_1' });
    const seatTaken = await bob.waitFor((m) => m.type === 'seat_update' && m.seatId === 'stool_1');
    assert.equal(seatTaken.playerId, wAlice.selfId);

    // Disconnecting Alice frees stool_1 and notifies Bob
    alice.close();
    const seatFreed = await bob.waitFor((m) => m.type === 'seat_update' && m.seatId === 'stool_1' && m.playerId === null);
    assert.equal(seatFreed.playerId, null);
    await bob.waitFor((m) => m.type === 'player_left' && m.id === wAlice.selfId);
  } finally {
    alice.close();
    bob.close();
    ken.close();
    await game.close();
  }
});

test('WorldData collision resolution keeps characters out of buildings', () => {
  // Inside station building (x: 80..540, y: 60..270)
  const resolved = WorldData.resolveCollisions(300, 260);
  assert.ok(resolved.y >= 270 + WorldData.PLAYER_RADIUS - 0.01);
});

test('Service users patrol and real-time city rules enforce civic score', async () => {
  const game = createGameServer();
  await new Promise((resolve) => game.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = game.httpServer.address();

  const alice = await connectClient(port);
  try {
    alice.send({ type: 'join', name: 'RuleTester', outfit: 'police', accessory: 'police_cap' });
    const welcome = await alice.waitFor((m) => m.type === 'welcome');
    assert.equal(welcome.civicScore, 100);
    assert.ok(Array.isArray(welcome.rules) && welcome.rules.length >= 5);

    const npcIds = new Set(welcome.npcs.map((n) => n.id));
    for (const reqId of ['svc_police', 'svc_doctor', 'svc_vendor', 'svc_parcel', 'svc_ranger']) {
      assert.ok(npcIds.has(reqId), `Missing service user ${reqId}`);
    }

    // Walk onto open avenue asphalt outside crosswalks (step within 140-unit anti-cheat clamp)
    alice.send({ type: 'teleport', district: 'station' });
    await alice.waitFor((m) => m.type === 'player_moved' && m.x === 520);
    alice.send({ type: 'move', x: 420, y: 610, dir: 'down', moving: true, sprinting: false });
    alice.send({ type: 'move', x: 360, y: 710, dir: 'down', moving: true, sprinting: false });
    const jaywalkEvt = await alice.waitFor((m) => m.type === 'rule_event' && m.ruleId === 'JAYWALKING');
    assert.equal(jaywalkEvt.severity, 'violation');
    assert.equal(jaywalkEvt.civicScore, 95);

    // Sprinting in Sakura Shrine quiet zone triggers NO_RUNNING rule_event
    alice.send({ type: 'teleport', district: 'shrine' });
    await alice.waitFor((m) => m.type === 'player_moved' && m.x === 330);
    alice.send({ type: 'move', x: 350, y: 1185, dir: 'right', moving: true, sprinting: true });
    const sprintEvt = await alice.waitFor((m) => m.type === 'rule_event' && m.ruleId === 'NO_RUNNING');
    assert.equal(sprintEvt.civicScore, 92);

    // Interacting with nearby Park Inspector Mei-san (or walking to Dr. Yuki) restores civic points
    const dr = welcome.npcs.find((n) => n.id === 'svc_doctor');
    const p = game.players.get(welcome.selfId);
    p.x = dr.x;
    p.y = dr.y;
    alice.send({ type: 'interact', targetId: 'svc_doctor' });
    const checkupEvt = await alice.waitFor((m) => m.type === 'rule_event' && m.ruleId === 'DOCTOR_CHECKUP');
    assert.equal(checkupEvt.severity, 'reward');
    assert.equal(checkupEvt.civicScore, 95);
  } finally {
    alice.close();
    await game.close();
  }
});

test('Expanded map has 112 buildings, 20 streets with Main Streets, and zero overlaps', () => {
  assert.equal(WorldData.BUILDINGS.length, 112);
  assert.equal(WorldData.STREETS.length, 20);
  const mainStreets = WorldData.STREETS.filter((s) => s.isMain);
  assert.ok(mainStreets.length >= 4, 'Expected Main Streets in STREETS');

  const boxesOverlap = (a, b) =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  const allRoads = [...WorldData.STREETS, ...WorldData.CONNECTOR_STREETS];
  for (let i = 0; i < WorldData.BUILDINGS.length; i++) {
    const b1 = WorldData.BUILDINGS[i];
    for (const road of allRoads) {
      assert.equal(
        boxesOverlap(b1, road),
        false,
        `Building ${b1.id} overlaps road ${road.id}`
      );
    }
    for (let j = i + 1; j < WorldData.BUILDINGS.length; j++) {
      const b2 = WorldData.BUILDINGS[j];
      assert.equal(
        boxesOverlap(b1, b2),
        false,
        `Building ${b1.id} overlaps ${b2.id}`
      );
    }
  }

  // Verify vegetable stores, hotels, schools, whole Market Street, and playgrounds
  const vegCount = WorldData.BUILDINGS.filter((b) => b.type === 'vegetable').length;
  const hotelCount = WorldData.BUILDINGS.filter((b) => b.type === 'hotel').length;
  const schoolCount = WorldData.BUILDINGS.filter((b) => b.type === 'school').length;
  const marketCount = WorldData.BUILDINGS.filter((b) => b.type === 'market').length;
  assert.ok(vegCount >= 10, `Expected >= 10 vegetable stores, got ${vegCount}`);
  assert.ok(hotelCount >= 10, `Expected >= 10 hotels, got ${hotelCount}`);
  assert.ok(schoolCount >= 4, `Expected >= 4 schools, got ${schoolCount}`);
  assert.equal(marketCount, 12, 'Expected 12 distinct markets along Market Street');
  assert.ok(WorldData.PLAYGROUNDS.length >= 4, 'Expected >= 4 playgrounds');

  // Verify Police vehicles & 12 Market Street vendors exist in NPCS
  const npcIds = new Set(WorldData.NPCS.map((n) => n.id));
  assert.ok(npcIds.has('svc_police_car'));
  assert.ok(npcIds.has('svc_police_bike'));
  for (let m = 1; m <= 12; m++) {
    assert.ok(npcIds.has(`mkt_vendor_${m}`), `Missing mkt_vendor_${m}`);
  }
});

test('Users and Police can switch between cars, bikes, bicycles, and police vehicles', async () => {
  const game = createGameServer();
  await new Promise((resolve) => game.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = game.httpServer.address();

  const alice = await connectClient(port);
  const bob = await connectClient(port);
  try {
    alice.send({ type: 'join', name: 'Driver', outfit: 'police', accessory: 'police_cap' });
    const wAlice = await alice.waitFor((m) => m.type === 'welcome');
    bob.send({ type: 'join', name: 'Observer', outfit: 'hoodie' });
    await bob.waitFor((m) => m.type === 'welcome');

    for (const v of ['bicycle', 'bike', 'car', 'bus', 'truck', 'police_car', 'police_bike', 'none']) {
      alice.send({ type: 'vehicle', vehicle: v });
      const upd = await bob.waitFor((m) => m.type === 'player_vehicle' && m.id === wAlice.selfId);
      assert.equal(upd.vehicle, v);
    }
  } finally {
    alice.close();
    bob.close();
    await game.close();
  }
});

test('Road speed limits across categories, grace tolerance, and violation cooldown', async () => {
  assert.equal(WorldData.TRAFFIC_CONFIG.speedLimitsKmh.residential, 30);
  assert.equal(WorldData.TRAFFIC_CONFIG.speedLimitsKmh.commercial, 40);
  assert.equal(WorldData.TRAFFIC_CONFIG.speedLimitsKmh.main, 50);
  assert.equal(WorldData.TRAFFIC_CONFIG.speedLimitsKmh.highway, 80);
  assert.equal(WorldData.TRAFFIC_CONFIG.speedLimitsKmh.pedestrian, 10);

  // Verify road segment lookup returns distinct limits
  const mainRoad = WorldData.getRoadSegmentAt(1000, 720); // Shibuya Main Dori
  const pedRoad = WorldData.getRoadSegmentAt(1320, 390); // Omoide Alley
  assert.ok(mainRoad && mainRoad.speedLimitKmh === 50);
  assert.ok(pedRoad && pedRoad.speedLimitKmh === 10);

  const game = createGameServer();
  await new Promise((resolve) => game.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = game.httpServer.address();
  const alice = await connectClient(port);

  try {
    alice.send({ type: 'join', name: 'Speedy', outfit: 'jacket' });
    const welcome = await alice.waitFor((m) => m.type === 'welcome');
    assert.ok(welcome.trafficConfig);
    alice.send({ type: 'vehicle', vehicle: 'car' });
    await alice.waitFor((m) => m.type === 'player_vehicle');

    const p = game.players.get(welcome.selfId);
    // Position on main street (Shibuya Main Dori y=720)
    p.x = 600;
    p.y = 720;

    // 1. Brief 1-step speed fluctuation (< speedGraceMs) should NOT trigger a speeding violation
    const eventsBrief = [];
    game.trafficSystem.evaluateMovePhysicsAndRules(p, 600, 720, 680, 720, 0.1, {
      onRecordViolation: (v) => eventsBrief.push(v)
    });
    // Also check ledger directly
    assert.equal(game.trafficSystem.ledger.violations.filter((v) => v.playerId === p.id && v.category.startsWith('SPEEDING')).length, 0);

    // 2. Sustained speeding (> 85 km/h on 50 km/h road) past grace period triggers SPEEDING_SERIOUS once (cooldown prevents spam)
    p.speedingSinceMs = Date.now() - 1500;
    p.speedUnitsPerSec = 750; // ~90 km/h
    for (let step = 0; step < 5; step++) {
      p.prevX = p.x;
      p.prevY = p.y;
      game.trafficSystem.evaluateMovePhysicsAndRules(p, p.x, p.y, p.x + 75, p.y, 0.1);
      p.x += 75;
    }

    const vioMsg = await alice.waitFor((m) => m.type === 'violation_event' && m.violation.category === 'SPEEDING_SERIOUS');
    assert.ok(vioMsg.violation.violationId.startsWith('vio_'));
    assert.equal(vioMsg.violation.fineAmount, 25000);
    const countAfterBurst = game.trafficSystem.ledger.violations.filter(
      (v) => v.playerId === p.id && v.category === 'SPEEDING_SERIOUS'
    ).length;
    assert.equal(countAfterBurst, 1, 'Violation cooldown must prevent per-frame duplicate fines');
  } finally {
    alice.close();
    await game.close();
  }
});

test('Pedestrian-zone motor ban, wrong-way driving, and collision fault vs innocent victim', async () => {
  const game = createGameServer();
  await new Promise((resolve) => game.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = game.httpServer.address();

  const reckless = await connectClient(port);
  const victim = await connectClient(port);

  try {
    reckless.send({ type: 'join', name: 'RecklessBob', outfit: 'hoodie' });
    const wR = await reckless.waitFor((m) => m.type === 'welcome');
    victim.send({ type: 'join', name: 'InnocentMei', outfit: 'casual' });
    const wV = await victim.waitFor((m) => m.type === 'welcome');

    reckless.send({ type: 'vehicle', vehicle: 'truck' });
    await reckless.waitFor((m) => m.type === 'player_vehicle' && m.vehicle === 'truck');
    victim.send({ type: 'vehicle', vehicle: 'car' });
    await victim.waitFor((m) => m.type === 'player_vehicle' && m.vehicle === 'car');

    const pR = game.players.get(wR.selfId);
    const pV = game.players.get(wV.selfId);

    // 1. Pedestrian zone check (Omoide Alley y=390 forbids trucks)
    pR.x = 1300;
    pR.y = 390;
    pR.speedUnitsPerSec = 180;
    game.trafficSystem.evaluateMovePhysicsAndRules(pR, 1290, 390, 1310, 390, 0.1);
    const pedVio = await reckless.waitFor((m) => m.type === 'violation_event' && m.violation.category === 'PEDESTRIAN_ZONE_VIOLATION');
    assert.equal(pedVio.violation.fineAmount, 10000);

    // 2. Wrong-way driving on top lane of Shibuya Main Dori (east of Scramble Spur, moving right +vx)
    pR.x = 840;
    pR.y = 690; // top half (road y=665..795, midY=730)
    pR.wrongWaySinceMs = Date.now() - 1200;
    game.trafficSystem.evaluateMovePhysicsAndRules(pR, 840, 690, 900, 690, 0.1);
    const wwVio = await reckless.waitFor((m) => m.type === 'violation_event' && m.violation.category === 'WRONG_WAY_DRIVING');
    assert.equal(wwVio.violation.fineAmount, 14000);

    // 3. Collision: stationary victim car at (820, 720) hit at high closing speed by reckless truck
    pV.x = 820;
    pV.y = 720;
    pV.vx = 0;
    pV.vy = 0;
    pV.speedKmh = 0;
    const victimInitialWanted = pV.wantedLevel || 0;
    const victimInitialFines = pV.finesOwed || 0;

    pR.x = 795;
    pR.y = 720;
    pR.vx = 720; // moving right fast toward victim
    pR.vy = 0;
    pR.speedKmh = 86;

    game.trafficSystem.stepSimulation(0.1);

    const accEvt = await victim.waitFor((m) => m.type === 'accident_event');
    assert.ok(['MAJOR', 'CRITICAL'].includes(accEvt.accident.severity));
    assert.equal(accEvt.accident.responsibleId, pR.id);
    assert.equal(pV.wantedLevel, victimInitialWanted, 'Stationary victim must NOT gain wanted level');
    assert.equal(pV.finesOwed, victimInitialFines, 'Stationary victim must NOT receive fines');
    assert.ok(pV.vehicleHealth < pV.vehicleMaxHealth, 'Victim vehicle still shows realistic collision damage');

    // 4. Victim repairs vehicle via repair_vehicle message
    victim.send({ type: 'repair_vehicle' });
    const repaired = await victim.waitFor((m) => m.type === 'vehicle_damage' && m.id === pV.id && m.health === m.maxHealth);
    assert.equal(repaired.damage.immobilized, false);
  } finally {
    reckless.close();
    victim.close();
    await game.close();
  }
});

test('Police AI LOS, pull-over vs pursuit escalation, arrest, release, and disconnect cleanup', async () => {
  const { hasLineOfSight } = require('../lib/traffic-system');
  // Station building occupies x: 80..540, y: 60..270 -> blocks LOS across it, open road has LOS
  assert.equal(hasLineOfSight(300, 40, 300, 320), false);
  assert.equal(hasLineOfSight(500, 720, 620, 720), true);

  const game = createGameServer();
  await new Promise((resolve) => game.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = game.httpServer.address();

  const playerClient = await connectClient(port);
  try {
    playerClient.send({ type: 'join', name: 'RunnerKen', outfit: 'street' });
    const welcome = await playerClient.waitFor((m) => m.type === 'welcome');
    playerClient.send({ type: 'vehicle', vehicle: 'car' });
    await playerClient.waitFor((m) => m.type === 'player_vehicle' && m.vehicle === 'car');

    const p = game.players.get(welcome.selfId);
    const officer = game.npcs.find((n) => n.id === 'svc_police_car');
    assert.ok(officer);

    // Put player on Shibuya Main Dori (open view) and officer within 150 units
    p.x = 580;
    p.y = 720;
    officer.x = 500;
    officer.y = 720;
    officer.aiState = 'PATROLLING';
    officer.targetPlayerId = null;

    // Record real serious speeding offences to escalate to Wanted Level 3+
    game.trafficSystem.recordViolation(p, {
      category: 'SPEEDING_SERIOUS',
      severity: 'serious',
      road: WorldData.getRoadSegmentAt(580, 720),
      evidence: '92 km/h in 50 km/h zone',
      fineAmount: 25000,
      wantedDelta: 75,
      notifyText: 'Serious speeding!'
    });
    assert.ok(p.wantedLevel >= 3);
    game.trafficSystem.assignPoliceResponse(officer, p, 'High speed evasion', true);

    assert.equal(officer.aiState, 'PURSUING');
    assert.equal(officer.sirensActive, true);
    const pursuitMsg = await playerClient.waitFor((m) => m.type === 'police_notice' && m.kind === 'pursuit');
    assert.equal(pursuitMsg.wantedLevel >= 3, true);

    // Move officer within arrest radius (< 52 units) and keep speed slow so arrest executes on stepSimulation
    officer.x = p.x - 30;
    officer.y = p.y;
    p.speedKmh = 4;
    game.trafficSystem.stepSimulation(0.1);

    const arrestEvt = await playerClient.waitFor((m) => m.type === 'arrest_state' && m.arrested === true);
    assert.equal(p.arrested, true);
    assert.equal(arrestEvt.id, p.id);

    // While arrested, simulate detention expiry
    p.arrestUntil = Date.now() - 10;
    game.trafficSystem.stepSimulation(0.1);
    const releaseEvt = await playerClient.waitFor((m) => m.type === 'arrest_state' && m.arrested === false);
    assert.equal(p.arrested, false);
    assert.equal(p.wantedLevel, 0);
    assert.equal(releaseEvt.arrested, false);

    // Disconnect cleanup frees any targeting police AI
    game.trafficSystem.assignPoliceResponse(officer, p, 'Test re-engage', true);
    assert.equal(officer.targetPlayerId, p.id);
    playerClient.close();
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(officer.targetPlayerId, null);
  } finally {
    playerClient.close();
    await game.close();
  }
});

test('110 autonomous bots include 20 police, 20 workers, 30 shopkeepers, 40 civilians (male, female, kids)', () => {
  const policeBots = WorldData.NPCS.filter((n) => n.botGroup === 'police');
  const workerBots = WorldData.NPCS.filter((n) => n.botGroup === 'worker');
  const shopBots = WorldData.NPCS.filter((n) => n.botGroup === 'shopkeeper');
  const civBots = WorldData.NPCS.filter((n) => n.botGroup === 'civilian');

  assert.equal(policeBots.length, 20);
  assert.equal(workerBots.length, 20);
  assert.equal(shopBots.length, 30);
  assert.equal(civBots.length, 40);

  const sweepers = workerBots.filter((b) => b.workAction === 'sweep');
  const techs = workerBots.filter((b) => b.workAction === 'repair');
  assert.equal(sweepers.length, 10);
  assert.equal(techs.length, 10);

  const males = WorldData.NPCS.filter((n) => n.gender === 'male');
  const females = WorldData.NPCS.filter((n) => n.gender === 'female');
  const kids = WorldData.NPCS.filter((n) => n.ageGroup === 'kid');
  assert.ok(males.length >= 20, 'Expected male characters');
  assert.ok(females.length >= 20, 'Expected female characters');
  assert.equal(kids.length, 12, 'Expected 12 kid characters');
});

test('Players enter buildings, open/close doors, respect locked rooms & wall collisions, climb/descend stairs, and sync in MP', async () => {
  const BuildingInteriors = require('../lib/building-interiors');
  const station = WorldData.BUILDINGS.find((b) => b.id === 'station_bldg');
  const layout = BuildingInteriors.getBuildingLayout(station);
  assert.ok(layout && layout.stairs.length === 2 && layout.topFloor === 2);
  assert.ok(layout.rooms.length >= 7 && layout.walls.length >= 4 && layout.doors.length >= 4);

  const game = createGameServer();
  await new Promise((resolve) => game.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = game.httpServer.address();

  const alice = await connectClient(port);
  const bob = await connectClient(port);
  try {
    const jsRes = await fetch(`http://127.0.0.1:${port}/js/building-interiors.js`);
    assert.equal(jsRes.status, 200);

    alice.send({ type: 'join', name: 'Explorer', outfit: 'hoodie' });
    const wAlice = await alice.waitFor((m) => m.type === 'welcome');
    assert.ok(wAlice.doorStates && typeof wAlice.doorStates === 'object');
    bob.send({ type: 'join', name: 'Watcher', outfit: 'casual' });
    const wBob = await bob.waitFor((m) => m.type === 'welcome');

    const pA = game.players.get(wAlice.selfId);
    const pB = game.players.get(wBob.selfId);

    // 1. Approach Station front doorway and enter via [E]
    pA.x = layout.door.x;
    pA.y = layout.door.y + 20;
    alice.send({ type: 'interact', targetId: 'door_enter:station_bldg' });

    const enteredMsg = await bob.waitFor((m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.buildingId === 'station_bldg');
    assert.equal(enteredMsg.floor, 0);
    assert.equal(pA.buildingId, 'station_bldg');

    // 2. Closed/Locked doors & partition walls block walking through
    const lockedDoor = layout.doors.find((d) => d.floor === 0 && d.locked);
    const unlockedDoor = layout.doors.find((d) => d.floor === 0 && !d.locked);
    assert.ok(lockedDoor && unlockedDoor);

    // Try walking straight north across closed unlockedDoor -> swept collision stops south of door
    const blockedRes = BuildingInteriors.resolveInteriorMove(station, unlockedDoor.x, unlockedDoor.y - 12, 0, layout.baseY, {}, 10, { x: unlockedDoor.x, y: unlockedDoor.y + 18 });
    assert.ok(blockedRes.y >= unlockedDoor.y + 4, 'Closed door must block player movement');

    // Attempt restricted door without pass -> denied
    pA.x = lockedDoor.x;
    pA.y = lockedDoor.y + 18;
    alice.send({ type: 'interact', targetId: `room_door:${lockedDoor.id}` });
    const denied = await alice.waitFor((m) => m.type === 'door_denied', 1000, 'door_denied');
    assert.match(denied.message, /Access Denied/i);

    // Collect Reception Staff Pass on Ground Floor -> unlocks restricted room
    const passDesk = layout.stations.find((s) => s.action === 'collect_keycard');
    pA.x = passDesk.x;
    pA.y = passDesk.y;
    alice.send({ type: 'interact', targetId: passDesk.id });
    const passGranted = await alice.waitFor((m) => m.type === 'building_pass' && m.buildingId === 'station_bldg', 1000, 'building_pass');
    assert.equal(passGranted.buildingId, 'station_bldg');

    // Open restricted door -> broadcasts door_state to multiplayer & allows entry
    pA.x = lockedDoor.x;
    pA.y = lockedDoor.y + 18;
    alice.send({ type: 'interact', targetId: `room_door:${lockedDoor.id}` });
    const doorSync = await bob.waitFor((m) => m.type === 'door_state' && m.doorId === lockedDoor.id, 1000, 'door_state open');
    assert.equal(doorSync.open, true);

    const openRes = BuildingInteriors.resolveInteriorMove(station, lockedDoor.x, lockedDoor.y - 14, 0, layout.baseY, game.doorStatesObj);
    assert.ok(openRes.y < lockedDoor.y, 'Opened door must allow player to enter room');

    // 3. Climb East Staircase step-by-step (0F -> 1F -> 2F Rooftop) & descend back (2F -> 1F -> 0F)
    const stair0 = layout.stairs[0];
    pA.x = stair0.x;
    pA.y = stair0.yBottom;
    for (const frac of [0.25, 0.5]) {
      const sy = stair0.yBottom + (stair0.yTop - stair0.yBottom) * frac;
      alice.send({ type: 'move', x: stair0.x, y: sy, dir: 'up', moving: true });
    }
    const midStair = await bob.waitFor((m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.elevation > layout.baseY + 5, 1000, 'midStair');
    assert.ok(midStair.elevation > layout.baseY + 5);

    for (const frac of [0.75, 1.0]) {
      const sy = stair0.yBottom + (stair0.yTop - stair0.yBottom) * frac;
      alice.send({ type: 'move', x: stair0.x, y: sy, dir: 'up', moving: true });
    }
    const reached1F = await bob.waitFor((m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.floor === 1, 1000, 'reached1F');
    assert.equal(reached1F.floor, 1);

    // Confirm Bob (watcher outside) remained untouched on street (floor 0, buildingId null)
    assert.equal(pB.buildingId, null);

    const stair1 = layout.stairs[1];
    pA.x = stair1.x;
    pA.y = stair1.yBottom;
    for (const frac of [0.25, 0.55, 0.8, 1.0]) {
      const sy = stair1.yBottom + (stair1.yTop - stair1.yBottom) * frac;
      alice.send({ type: 'move', x: stair1.x, y: sy, dir: 'down', moving: true });
    }
    const reachedRoof = await bob.waitFor(
      (m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.floor === 2 && Math.abs(m.y - stair1.yTop) < 2,
      1000,
      'reachedRoof'
    );
    assert.equal(reachedRoof.floor, 2);

    // Descend stair1 back down to Floor 1
    for (const frac of [0.75, 0.45, 0.15, 0.0]) {
      const sy = stair1.yBottom + (stair1.yTop - stair1.yBottom) * frac;
      alice.send({ type: 'move', x: stair1.x, y: sy, dir: 'up', moving: true });
    }
    const backTo1F = await bob.waitFor(
      (m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.floor === 1 && Math.abs(m.y - stair1.yBottom) < 2,
      1000,
      'backTo1F'
    );
    assert.equal(backTo1F.floor, 1);

    // 4. Test Rooftop activity on Roof, exit via door_exit, plus teleport clears building state
    pA.floor = 2;
    const roofScope = layout.stations.find((s) => s.floor === 2 && s.kind === 'activity');
    pA.x = roofScope.x;
    pA.y = roofScope.y;
    alice.send({ type: 'interact', targetId: roofScope.id });
    const roofItem = await bob.waitFor((m) => m.type === 'player_item' && m.id === wAlice.selfId && m.itemBadge === '🌃', 1000, 'roofItem');
    assert.equal(roofItem.itemBadge, '🌃');

    pA.floor = 0;
    pA.elevation = layout.baseY;
    pA.x = layout.door.x;
    pA.y = layout.door.y - 6;
    alice.send({ type: 'interact', targetId: 'door_exit' });
    const exited = await bob.waitFor((m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.buildingId === null, 1000, 'door_exit');
    assert.equal(exited.buildingId, null);

    // 5. Re-enter and disconnect cleanly inside building (frees seat, cleans up)
    pA.x = layout.door.x;
    pA.y = layout.door.y + 20;
    alice.send({ type: 'interact', targetId: 'door_enter:station_bldg' });
    await bob.waitFor((m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.buildingId === 'station_bldg', 1000, 'reenter');
    alice.close();
    await bob.waitFor((m) => m.type === 'player_left' && m.id === wAlice.selfId, 1000, 'disconnect cleanup');
  } finally {
    alice.close();
    bob.close();
    await game.close();
  }
});

test('Saravana Stores: 5 floors, Naveen guide, independent baskets & validated billing checkout', async () => {
  const BuildingInteriors = require('../lib/building-interiors.js');
  const deptBldg = WorldData.BUILDINGS.find((b) => b.id === 'dept_bldg');
  assert.ok(deptBldg, 'Saravana Stores (dept_bldg) must exist');
  assert.deepEqual(
    { x: deptBldg.x, y: deptBldg.y, w: deptBldg.w, h: deptBldg.h },
    { x: 640, y: 60, w: 340, h: 210 },
    'Exterior footprint of Saravana Stores must remain untouched'
  );
  const layout = BuildingInteriors.getBuildingLayout(deptBldg);
  assert.equal(layout.interiorFloors, 4);
  assert.equal(layout.topFloor, 4);
  assert.equal(layout.stairs.length, 4);
  assert.ok(BuildingInteriors.getFloorLabel(layout, 4).includes('Rooftop'));

  const game = createGameServer();
  await new Promise((resolve) => game.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = game.httpServer.address();
  const alice = await connectClient(port);
  const bob = await connectClient(port);
  try {
    const ssRes = await fetch(`http://127.0.0.1:${port}/js/saravana-stores.js`);
    assert.equal(ssRes.status, 200);

    alice.send({ type: 'join', name: 'Meena', gender: 'female', ageGroup: 'adult' });
    const wAlice = await alice.waitFor((m) => m.type === 'welcome');
    bob.send({ type: 'join', name: 'Karthik', gender: 'male', ageGroup: 'adult' });
    const wBob = await bob.waitFor((m) => m.type === 'welcome');
    const pA = game.players.get(wAlice.selfId);
    const pB = game.players.get(wBob.selfId);

    // 1. Verify store NPCs exist inside dept_bldg without breaking 110 outdoor bots
    const priya = wAlice.npcs.find((n) => n.id === 'saravana_cashier_0');
    assert.ok(priya && priya.buildingId === 'dept_bldg' && priya.floor === 0);

    // 2. Naveen outside dept_bldg greets about Saravana Stores 5 floors
    const naveen = wAlice.npcs.find((n) => n.id === 'bot_shop_2');
    assert.ok(naveen && naveen.name === 'Naveen');
    pA.x = naveen.x;
    pA.y = naveen.y + 18;
    alice.send({ type: 'interact', targetId: 'bot_shop_2' });
    const naveenReply = await alice.waitFor((m) => m.type === 'chat' && m.senderId === 'bot_shop_2', 1200, 'Naveen greeting');
    assert.ok(naveenReply.text.includes('Saravana Stores'));

    // 3. Enter dept_bldg and climb staircases step-by-step all the way to Floor 4 (Rooftop Restaurant)
    pA.x = layout.door.x;
    pA.y = layout.door.y + 20;
    alice.send({ type: 'interact', targetId: 'door_enter:dept_bldg' });
    await bob.waitFor((m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.buildingId === 'dept_bldg', 1200, 'enter dept_bldg');
    assert.equal(pA.buildingId, 'dept_bldg');

    for (let fl = 0; fl < 4; fl++) {
      const stair = layout.stairs.find((s) => s.fromFloor === fl && s.toFloor === fl + 1);
      assert.ok(stair, `stair from floor ${fl} to ${fl + 1} must exist`);
      pA.x = stair.x;
      pA.y = stair.yBottom;
      for (const frac of [0.25, 0.55, 0.85, 1.0]) {
        const sy = stair.yBottom + (stair.yTop - stair.yBottom) * frac;
        alice.send({ type: 'move', x: stair.x, y: sy, dir: 'up', moving: true });
      }
      const climbed = await bob.waitFor(
        (m) => m.type === 'player_moved' && m.id === wAlice.selfId && m.floor === fl + 1,
        1200,
        `climb floor ${fl + 1}`
      );
      assert.equal(climbed.floor, fl + 1);
    }

    // 4. Add expensive Jewellery exceeding ₹25,000, verify insufficient-balance guard at Floor 0 Billing
    const startWallet = wAlice.walletYen ?? 60000;
    alice.send({ type: 'store_basket_add', productId: 'f1_muhurtham_red', qty: 4 }); // ₹98,000 > startWallet
    const syncHigh = await alice.waitFor((m) => m.type === 'store_basket_sync' && m.storeBasket.length === 1, 1200, 'basket high item');
    assert.equal(syncHigh.storeBasket[0].productId, 'f1_muhurtham_red');

    pA.floor = 0;
    pA.elevation = layout.baseY;
    const gfBill = layout.stations.find((s) => s.floor === 0 && s.action === 'billing_counter');
    pA.x = gfBill.x;
    pA.y = gfBill.y;

    alice.send({ type: 'store_checkout' });
    const failPay = await alice.waitFor((m) => m.type === 'store_checkout_result', 1200, 'insufficient funds checkout');
    assert.equal(failPay.ok, false);
    assert.equal(pA.walletYen, startWallet);

    // 5. Swap to Cotton Saree (₹1,850) + Ghee Roast (₹280) while Karthik keeps his own independent basket
    alice.send({ type: 'store_basket_update', productId: 'f1_muhurtham_red', qty: 0 });
    alice.send({ type: 'store_basket_add', productId: 'gf_cotton_saree', qty: 1 });
    alice.send({ type: 'store_basket_add', productId: 'f4_ghee_roast', qty: 1 });
    pB.buildingId = 'dept_bldg';
    pB.floor = 0;
    pB.x = layout.door.x;
    pB.y = layout.door.y - 12;
    bob.send({ type: 'store_basket_add', productId: 'gf_linen_veshti', qty: 1 });

    const aliceBasketSync = await alice.waitFor(
      (m) => m.type === 'store_basket_sync' && m.storeBasket.length === 2,
      1200,
      'alice 2-item basket'
    );
    const bobBasketSync = await bob.waitFor(
      (m) => m.type === 'store_basket_sync' && m.storeBasket.length === 1 && m.storeBasket[0].productId === 'gf_linen_veshti',
      1200,
      'bob independent basket'
    );
    assert.equal(aliceBasketSync.storeBasket.length, 2);
    assert.equal(bobBasketSync.storeBasket[0].productId, 'gf_linen_veshti');

    alice.send({ type: 'store_checkout' });
    const paid = await alice.waitFor((m) => m.type === 'store_checkout_result', 1200, 'valid billing checkout');
    assert.equal(paid.ok, true);
    assert.equal(paid.receipt.total, 2130);
    assert.equal(paid.walletYen, startWallet - 2130);
    assert.equal(paid.storeBasket.length, 0);
    assert.equal(pB.storeBasket.length, 1);
  } finally {
    alice.close();
    bob.close();
    await game.close();
  }
});
