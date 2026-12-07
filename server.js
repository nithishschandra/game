const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createWebSocketServer } = require('./lib/ws-server');
const WorldData = require('./lib/world-data');
const BuildingInteriors = require('./lib/building-interiors');
const SaravanaStores = require('./lib/saravana-stores');
const { TrafficSystem, POLICE_STATES, getVehicleSpec } = require('./lib/traffic-system');

const PUBLIC_DIR = path.join(__dirname, 'public');
const LIB_DIR = path.join(__dirname, 'lib');
const THREE_DIR = path.join(__dirname, 'node_modules', 'three');
const PROXIMITY_RADIUS = 520;
const MAX_CHAT_LEN = 240;
const MAX_NAME_LEN = 18;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon'
};

const VALID_OUTFITS = new Set([
  'hoodie',
  'seifuku',
  'yukata',
  'techwear',
  'cafe',
  'shrine',
  'chef',
  'police',
  'doctor',
  'vendor',
  'parcel',
  'ranger',
  'worker'
]);
const VALID_HAIR = new Set(['short', 'bob', 'long', 'spiky', 'ponytail']);
const VALID_ACCESSORIES = new Set([
  'none',
  'headphones',
  'glasses',
  'catears',
  'kitsune',
  'headband',
  'ribbon',
  'police_cap',
  'parcel_cap',
  'hardhat'
]);
const VALID_GENDERS = new Set(['male', 'female']);
const VALID_AGE_GROUPS = new Set(['adult', 'kid']);
const VALID_DIRS = new Set(['up', 'down', 'left', 'right']);
const VALID_EMOTES = new Set(['wave', 'heart', 'laugh', 'ramen', 'tea', 'sakura', 'music', 'sparkle']);
const VALID_VEHICLES = new Set(['none', 'bicycle', 'bike', 'car', 'bus', 'truck', 'police_car', 'police_bike']);

const VENDING_ITEMS = [
  { name: 'Tender Coconut (இளநீர்)', jp: 'இளநீர்', emoji: '🥥' },
  { name: 'Madras Filter Kaapi (பில்டர் காபி)', jp: 'பில்டர் காபி', emoji: '☕' },
  { name: 'Chilled Rose Milk (ரோஸ் மில்க்)', jp: 'ரோஸ் மில்க்', emoji: '🥛' },
  { name: 'Madurai Jigarthanda (ஜிகர்தண்டா)', jp: 'ஜிகர்தண்டா', emoji: '🍨' },
  { name: 'Nannari Sarbath (நன்னாரி சர்பத்)', jp: 'நன்னாரி சர்பத்', emoji: '🍋' }
];

const OMIKUJI_FORTUNES = [
  { rank: 'Thirukkural 391 (திருக்குறள்)', text: 'கற்க கசடறக் கற்பவை — Learn flawlessly & walk the path of wisdom tonight.' },
  { rank: 'Thirukkural 92 (அறம்)', text: 'Sweet words & warm hospitality bring lifelong friendships in Namma Nadu.' },
  { rank: 'Thirukkural 396 (அறிவு)', text: 'The deeper you explore & learn, the brighter your fortune shines!' },
  { rank: 'Thirukkural 731 (நாடு)', text: 'Goodness, harmony & joyful faces fill Namma Nadu Tamil City.' }
];

function sanitizeText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

function sanitizeColor(value, fallback) {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)) {
    return value;
  }
  return fallback;
}

function createGameServer(options = {}) {
  const players = new Map(); // id -> { id, ws, name, outfit, hairStyle, hairColor, accentColor, accessory, x, y, dir, sittingOn, typing, itemBadge, status }
  const occupiedSeats = new Map(); // interactableId -> playerId
  const doorStatesObj = Object.create(null); // doorId -> boolean (true = open)
  const chatHistory = []; // last 40 global/system events for newly joined players
  const startTime = Date.now();

  // Initialize NPC & autonomous service user state (preserve Naveen + append isolated Saravana Stores interior staff/customers)
  const naveenLines = [
    'Welcome to Saravana Stores! What are you looking for today?',
    'We have a beautiful collection of silk sarees & jewellery upstairs on Floor 1!',
    'Please visit our second floor for men’s, women’s & kids fashion, or 3F for Home & Electronics.',
    'Head up to the Rooftop Restaurant after shopping, and settle your basket at any Billing Counter!'
  ];
  const npcs = [
    ...WorldData.NPCS.map((n, idx) => {
      const isNaveen = n.id === 'bot_shop_2' && n.name === 'Naveen';
      return {
        ...n,
        role: isNaveen ? 'Saravana Stores Guide' : n.role,
        lines: isNaveen ? naveenLines : n.lines,
        isNpc: true,
        moving: false,
        patrolIndex: 0,
        waitUntil: 0,
        lineIndex: isNaveen ? 0 : idx % n.lines.length,
        lastSpokeAt: 0
      };
    }),
    ...SaravanaStores.createSaravanaNPCs().map((n, idx) => ({
      ...n,
      isNpc: true,
      moving: false,
      patrolIndex: 0,
      waitUntil: 0,
      lineIndex: idx % n.lines.length,
      lastSpokeAt: 0
    }))
  ];

  const trafficSystem = new TrafficSystem({
    players,
    npcs,
    sendTo,
    broadcast,
    applyRuleEvent: (...args) => applyRuleEvent(...args)
  });

  function publicNpc(n) {
    return {
      id: n.id,
      name: n.name,
      role: n.role,
      roleType: n.roleType || 'npc',
      botGroup: n.botGroup || 'service',
      gender: n.gender || 'male',
      ageGroup: n.ageGroup || 'adult',
      workAction: n.workAction || null,
      x: Math.round(n.x * 10) / 10,
      y: Math.round(n.y * 10) / 10,
      dir: n.dir,
      moving: Boolean(n.moving),
      buildingId: n.buildingId || null,
      floor: n.floor || 0,
      elevation: n.elevation ?? 2.5,
      storeBldgId: n.storeBldgId || null,
      outfit: n.outfit,
      hairStyle: n.hairStyle,
      hairColor: n.hairColor,
      accentColor: n.accentColor,
      accessory: n.accessory,
      carryingParcel: Boolean(n.carryingParcel),
      vehicle: n.vehicle || 'none',
      sellItem: n.sellItem || null,
      sellGoods: n.sellGoods || null,
      aiState: n.aiState || null,
      sirensActive: Boolean(n.sirensActive),
      isNpc: true
    };
  }

  function pushHistory(entry) {
    chatHistory.push(entry);
    if (chatHistory.length > 40) {
      chatHistory.shift();
    }
  }

  function publicPlayer(p) {
    return {
      id: p.id,
      name: p.name,
      outfit: p.outfit,
      hairStyle: p.hairStyle,
      hairColor: p.hairColor,
      accentColor: p.accentColor,
      accessory: p.accessory,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      dir: p.dir,
      sittingOn: p.sittingOn,
      buildingId: p.buildingId || null,
      floor: p.floor || 0,
      roomId: p.roomId || null,
      elevation: p.elevation ?? 2.5,
      typing: Boolean(p.typing),
      itemBadge: p.itemBadge || null,
      status: p.status || '',
      civicScore: p.civicScore,
      vehicle: p.vehicle || 'none',
      gender: p.gender || 'female',
      ageGroup: p.ageGroup || 'adult',
      wantedLevel: p.wantedLevel || 0,
      finesOwed: p.finesOwed || 0,
      walletYen: p.walletYen ?? 60000,
      vehicleHealth: p.vehicleHealth ?? 100,
      vehicleMaxHealth: p.vehicleMaxHealth ?? 100,
      vehicleDamage: p.vehicleDamage || null,
      arrested: Boolean(p.arrested)
    };
  }

  function sendTo(ws, payload) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcast(payload, excludeId = null) {
    const raw = JSON.stringify(payload);
    for (const [id, p] of players) {
      if (id !== excludeId && p.ws.readyState === 1) {
        p.ws.send(raw);
      }
    }
  }

  function distance(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function handleJoin(ws, msg) {
    // Prevent duplicate join on same socket
    if (ws.playerId && players.has(ws.playerId)) return;

    const id = 'p_' + crypto.randomUUID().slice(0, 8);
    let baseName = sanitizeText(msg.name, MAX_NAME_LEN) || 'Traveler';
    // Ensure unique display name if duplicate
    const existingNames = new Set(Array.from(players.values()).map((p) => p.name.toLowerCase()));
    let finalName = baseName;
    let suffix = 2;
    while (existingNames.has(finalName.toLowerCase())) {
      finalName = `${baseName.slice(0, MAX_NAME_LEN - 3)}#${suffix++}`;
    }

    const spawn = WorldData.SPAWN_POINTS[players.size % WorldData.SPAWN_POINTS.length];
    const jitterX = (Math.random() - 0.5) * 40;
    const jitterY = (Math.random() - 0.5) * 40;
    const pos = WorldData.resolveCollisions(spawn.x + jitterX, spawn.y + jitterY);

    const player = {
      id,
      ws,
      name: finalName,
      outfit: VALID_OUTFITS.has(msg.outfit) ? msg.outfit : 'hoodie',
      hairStyle: VALID_HAIR.has(msg.hairStyle) ? msg.hairStyle : 'short',
      hairColor: sanitizeColor(msg.hairColor, '#1e293b'),
      accentColor: sanitizeColor(msg.accentColor, '#f472b6'),
      accessory: VALID_ACCESSORIES.has(msg.accessory) ? msg.accessory : 'none',
      x: pos.x,
      y: pos.y,
      dir: 'down',
      sittingOn: null,
      buildingId: null,
      floor: 0,
      roomId: null,
      buildingPasses: {},
      storeBasket: [],
      storeOrders: [],
      checkoutLock: false,
      elevation: 2.5,
      typing: false,
      itemBadge: null,
      status: sanitizeText(msg.status, 36),
      vehicle: VALID_VEHICLES.has(msg.vehicle) ? msg.vehicle : 'none',
      gender: VALID_GENDERS.has(msg.gender) ? msg.gender : 'female',
      ageGroup: VALID_AGE_GROUPS.has(msg.ageGroup) ? msg.ageGroup : 'adult',
      civicScore: 100,
      sprinting: false,
      lastMovedAt: Date.now(),
      lastRuleTimes: {},
      lastMoveAt: 0,
      lastChatAt: 0
    };

    ws.playerId = id;
    trafficSystem.initPlayerTrafficState(player);
    players.set(id, player);

    sendTo(ws, {
      type: 'welcome',
      selfId: id,
      serverTime: Date.now(),
      worldTimeOffset: Date.now() - startTime,
      civicScore: player.civicScore,
      walletYen: player.walletYen ?? 60000,
      storeBasket: player.storeBasket || [],
      rules: WorldData.CITY_RULES,
      trafficConfig: WorldData.TRAFFIC_CONFIG,
      players: Array.from(players.values()).map(publicPlayer),
      npcs: npcs.map(publicNpc),
      occupiedSeats: Object.fromEntries(occupiedSeats),
      doorStates: { ...doorStatesObj },
      history: chatHistory.slice(-20)
    });

    const joinNotice = {
      type: 'system',
      id: 'sys_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      text: `${player.name} arrived in Namma Nadu.`,
      timestamp: Date.now()
    };
    pushHistory(joinNotice);

    broadcast({ type: 'player_joined', player: publicPlayer(player) }, id);
    broadcast(joinNotice, id);
  }

  function getEnforcerForRule(ruleId, x, y) {
    if (ruleId === 'NO_RUNNING' && x < 1040 && y > 795) {
      return npcs.find((n) => n.id === 'svc_ranger') || npcs.find((n) => n.id === 'svc_police');
    }
    return npcs.find((n) => n.id === 'svc_police') || npcs[0];
  }

  function applyRuleEvent(player, ruleId, severity, delta, message) {
    const now = Date.now();
    const cooldownMs = severity === 'violation' ? 5000 : 8000;
    if (player.lastRuleTimes[ruleId] && now - player.lastRuleTimes[ruleId] < cooldownMs) {
      return false;
    }
    player.lastRuleTimes[ruleId] = now;
    player.civicScore = Math.max(0, Math.min(100, (player.civicScore ?? 100) + delta));

    const ruleDef = WorldData.CITY_RULES.find((r) => r.id === ruleId);
    const enforcer = getEnforcerForRule(ruleId, player.x, player.y);

    sendTo(player.ws, {
      type: 'rule_event',
      ruleId,
      severity,
      title: ruleDef ? ruleDef.title : 'City Regulation',
      message,
      delta,
      civicScore: player.civicScore,
      officerName: enforcer ? enforcer.name : 'City Patrol',
      timestamp: now
    });

    if (severity === 'violation' && enforcer && now - enforcer.lastSpokeAt > 3500) {
      enforcer.lastSpokeAt = now;
      const callout = {
        type: 'chat',
        id: 'npcmsg_' + now + '_' + enforcer.id,
        senderId: enforcer.id,
        senderName: `${enforcer.name} [${enforcer.role}]`,
        senderAccent: enforcer.accentColor,
        channel: 'nearby',
        isNpc: true,
        text: `@${player.name}: ${message}`,
        x: enforcer.x,
        y: enforcer.y,
        timestamp: now
      };
      for (const [, other] of players) {
        if (other.id === player.id || distance(enforcer, other) <= PROXIMITY_RADIUS) {
          sendTo(other.ws, callout);
        }
      }
    }
    return true;
  }

  function handleMove(player, msg) {
    if (typeof msg.x !== 'number' || typeof msg.y !== 'number') return;
    if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;
    if (player.arrested) return;
    if (player.vehicle && player.vehicle !== 'none' && player.vehicleDamage && player.vehicleDamage.immobilized) {
      return;
    }

    const now = Date.now();
    const dtSec = Math.max(0.03, Math.min(0.45, (now - (player.lastSampleAt || now - 50)) / 1000));
    player.lastSampleAt = now;

    // If moving, stand up from seat automatically
    if (player.sittingOn && (Math.abs(msg.x - player.x) > 4 || Math.abs(msg.y - player.y) > 4)) {
      if (occupiedSeats.get(player.sittingOn) === player.id) {
        occupiedSeats.delete(player.sittingOn);
        broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
      }
      player.sittingOn = null;
    }

    const prevX = player.x;
    const prevY = player.y;

    // Clamp step distance proportional to authoritative vehicle spec
    const spec = getVehicleSpec(player.vehicle || 'none');
    const maxStep = Math.max(140, spec.turboUnits * 0.35);
    const dx = msg.x - player.x;
    const dy = msg.y - player.y;
    const dist = Math.hypot(dx, dy);
    let targetX = msg.x;
    let targetY = msg.y;
    if (dist > maxStep) {
      const scale = maxStep / dist;
      targetX = player.x + dx * scale;
      targetY = player.y + dy * scale;
    }

    let hitWall = false;
    if (player.buildingId && (!player.vehicle || player.vehicle === 'none')) {
      const bldg = WorldData.BUILDINGS.find((b) => b.id === player.buildingId);
      if (bldg) {
        const res = BuildingInteriors.resolveInteriorMove(bldg, targetX, targetY, player.floor || 0, player.elevation ?? 2.6, doorStatesObj, 10, { x: prevX, y: prevY });
        player.x = res.x;
        player.y = res.y;
        if (res.exited) {
          player.buildingId = null;
          player.floor = 0;
          player.roomId = null;
          player.elevation = 2.5;
        } else {
          player.floor = res.floor;
          player.elevation = res.elevation;
          const rm = BuildingInteriors.getRoomAt(BuildingInteriors.getBuildingLayout(bldg), player.floor, player.x, player.y);
          player.roomId = rm ? rm.id : null;
        }
      } else {
        player.buildingId = null;
        player.floor = 0;
        player.roomId = null;
        player.elevation = 2.5;
      }
    } else {
      // Allow seamless walk-in through building front doorways when on foot
      const doorBldg = (!player.vehicle || player.vehicle === 'none')
        ? BuildingInteriors.findDoorwayBuilding(WorldData.BUILDINGS, targetX, targetY, 22)
        : null;
      if (doorBldg && targetY <= doorBldg.y + doorBldg.h + 2 && prevY >= doorBldg.y + doorBldg.h - 6) {
        const layout = BuildingInteriors.getBuildingLayout(doorBldg);
        player.buildingId = doorBldg.id;
        player.floor = 0;
        player.elevation = layout.baseY;
        player.x = Math.max(layout.walkBounds.minX, Math.min(layout.walkBounds.maxX, targetX));
        player.y = Math.min(layout.walkBounds.maxY, doorBldg.y + doorBldg.h - 14);
        const rm = BuildingInteriors.getRoomAt(layout, 0, player.x, player.y);
        player.roomId = rm ? rm.id : null;
      } else {
        const resolved = WorldData.resolveCollisions(targetX, targetY, Math.max(16, spec.radius * 0.72));
        player.x = resolved.x;
        player.y = resolved.y;
        player.roomId = null;
        hitWall = true;
      }
    }

    player.sprinting = Boolean(msg.sprinting);
    if (dist > 0.5) {
      player.lastMovedAt = now;
    }
    if (VALID_DIRS.has(msg.dir)) {
      player.dir = msg.dir;
    }

    if (!player.buildingId && hitWall) {
      trafficSystem.evaluateMovePhysicsAndRules(player, prevX, prevY, player.x, player.y, dtSec, msg);
      trafficSystem.handleWallCollision(player, targetX, targetY, player.x, player.y);

      // Evaluate real-time municipal rules on movement
      const ruleCheck = WorldData.evaluatePositionRules(
        player.x,
        player.y,
        player.sprinting && Boolean(msg.moving),
        Date.now(),
        player.vehicle || 'none'
      );
      if (ruleCheck.violation === 'RED_LIGHT') {
        applyRuleEvent(
          player,
          'RED_LIGHT',
          'violation',
          -5,
          'Stop! Crosswalk signal is RED — wait for GREEN!'
        );
      } else if (ruleCheck.violation === 'JAYWALKING') {
        applyRuleEvent(
          player,
          'JAYWALKING',
          'violation',
          -5,
          'Please use the striped scramble crosswalks instead of open lanes!'
        );
      } else if (ruleCheck.violation === 'NO_RUNNING') {
        applyRuleEvent(
          player,
          'NO_RUNNING',
          'violation',
          -3,
          'Quiet Zone! Please walk calmly without sprinting here.'
        );
      } else if (ruleCheck.crosswalkGreen && player.civicScore < 100) {
        applyRuleEvent(
          player,
          'GREEN_CROSS',
          'reward',
          1,
          'Thank you for crossing safely on GREEN!'
        );
      }
    }

    const jumpY = typeof msg.jumpY === 'number' && Number.isFinite(msg.jumpY)
      ? Math.max(0, Math.min(80, Math.round(msg.jumpY * 10) / 10))
      : 0;
    const jumpVel = typeof msg.jumpVel === 'number' && Number.isFinite(msg.jumpVel)
      ? Math.max(-320, Math.min(200, Math.round(msg.jumpVel)))
      : 0;

    broadcast(
      {
        type: 'player_moved',
        id: player.id,
        x: Math.round(player.x * 10) / 10,
        y: Math.round(player.y * 10) / 10,
        dir: player.dir,
        moving: Boolean(msg.moving),
        sprinting: Boolean(msg.sprinting),
        jumpY,
        jumpVel,
        sittingOn: player.sittingOn,
        buildingId: player.buildingId || null,
        floor: player.floor || 0,
        roomId: player.roomId || null,
        elevation: player.elevation ?? 2.5
      },
      player.id
    );
  }

  function handleTeleport(player, msg) {
    const LANDMARKS = {
      station: { x: 520, y: 520 },
      yokocho: { x: 1320, y: 340 },
      shrine: { x: 330, y: 1185 },
      arcade: { x: 1450, y: 1170 },
      anna_arch: { x: 5840, y: 730 },
      anna_tower: { x: 6454, y: 515 },
      napier_bridge: { x: 1095, y: 4650 },
      airport: { x: 3000, y: 4840 }
    };
    const dest = LANDMARKS[msg.district];
    if (!dest) return;

    if (player.sittingOn && occupiedSeats.get(player.sittingOn) === player.id) {
      occupiedSeats.delete(player.sittingOn);
      broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
      player.sittingOn = null;
    }
    player.buildingId = null;
    player.floor = 0;
    player.roomId = null;
    player.elevation = 2.5;

    const resolved = WorldData.resolveCollisions(dest.x, dest.y);
    player.x = resolved.x;
    player.y = resolved.y;

    broadcast({
      type: 'player_moved',
      id: player.id,
      x: Math.round(player.x * 10) / 10,
      y: Math.round(player.y * 10) / 10,
      dir: player.dir,
      moving: false,
      sittingOn: null,
      buildingId: null,
      floor: 0,
      roomId: null,
      elevation: 2.5
    });
  }

  function handleChat(player, msg) {
    const now = Date.now();
    if (!player.chatTimestamps) player.chatTimestamps = [];
    player.chatTimestamps = player.chatTimestamps.filter((t) => now - t < 2000);
    if (player.chatTimestamps.length >= 5) {
      applyRuleEvent(
        player,
        'CIVIC_CONDUCT',
        'violation',
        -5,
        'Slow down! Chat spam violates Namma Nadu Civic Conduct.'
      );
      return; // anti-spam: max 5 msgs per 2s
    }
    const text = sanitizeText(msg.text, MAX_CHAT_LEN);
    if (!text) return;
    if (/\b(spam|scam|idiot|stupid)\b/i.test(text)) {
      applyRuleEvent(
        player,
        'CIVIC_CONDUCT',
        'violation',
        -5,
        'Please keep Namma Nadu chat polite and respectful!'
      );
    }
    player.chatTimestamps.push(now);
    player.typing = false;

    // Support /w @name message or channel === 'whisper'
    let channel = msg.channel === 'all' ? 'all' : msg.channel === 'whisper' ? 'whisper' : 'nearby';
    let targetId = typeof msg.targetId === 'string' ? msg.targetId : null;
    let cleanText = text;

    const whisperMatch = text.match(/^\/(?:w|whisper|dm)\s+@?(\S+)\s+(.+)$/i);
    if (whisperMatch) {
      channel = 'whisper';
      const targetName = whisperMatch[1].toLowerCase();
      cleanText = whisperMatch[2].trim();
      const targetPlayer = Array.from(players.values()).find(
        (p) => p.name.toLowerCase() === targetName || p.id === whisperMatch[1]
      );
      if (!targetPlayer) {
        sendTo(player.ws, {
          type: 'system',
          id: 'sys_' + now,
          text: `Could not find citizen "${whisperMatch[1]}" to whisper.`,
          timestamp: now
        });
        return;
      }
      targetId = targetPlayer.id;
    }

    if (channel === 'whisper') {
      const recipient = players.get(targetId);
      if (!recipient) {
        sendTo(player.ws, {
          type: 'system',
          id: 'sys_' + now,
          text: 'Whisper recipient is no longer online.',
          timestamp: now
        });
        return;
      }
      const whisperMsg = {
        type: 'chat',
        id: 'msg_' + crypto.randomUUID().slice(0, 8),
        senderId: player.id,
        senderName: player.name,
        senderAccent: player.accentColor,
        channel: 'whisper',
        targetId: recipient.id,
        targetName: recipient.name,
        text: cleanText,
        x: player.x,
        y: player.y,
        timestamp: now
      };
      sendTo(player.ws, whisperMsg);
      if (recipient.id !== player.id) {
        sendTo(recipient.ws, whisperMsg);
      }
      return;
    }

    const zone = WorldData.getZoneAt(player.x, player.y);
    const chatMsg = {
      type: 'chat',
      id: 'msg_' + crypto.randomUUID().slice(0, 8),
      senderId: player.id,
      senderName: player.name,
      senderAccent: player.accentColor,
      channel,
      zoneName: zone.name,
      text: cleanText,
      x: player.x,
      y: player.y,
      timestamp: now
    };

    if (channel === 'all') {
      pushHistory(chatMsg);
      broadcast(chatMsg);
    } else {
      // Nearby channel: deliver to sender + players within PROXIMITY_RADIUS
      for (const [, other] of players) {
        if (other.id === player.id || distance(player, other) <= PROXIMITY_RADIUS) {
          sendTo(other.ws, chatMsg);
        }
      }
    }

    // Check if player chatted near an NPC with a greeting or question
    maybeTriggerNpcReply(player, cleanText);
  }

  function maybeTriggerNpcReply(player, text) {
    const lower = text.toLowerCase();
    const isGreeting = /\b(hi|hello|hey|yo|vanakkam|dosa|kaapi|fortune|help|tea|biryani|arcade)\b/.test(lower);
    if (!isGreeting) return;

    for (const npc of npcs) {
      if ((npc.buildingId || null) !== (player.buildingId || null)) continue;
      if (npc.buildingId && (npc.floor || 0) !== (player.floor || 0)) continue;
      if (distance(player, npc) <= 220 && Date.now() - npc.lastSpokeAt > 4000) {
        npc.lastSpokeAt = Date.now();
        const reply = npc.lines[npc.lineIndex % npc.lines.length];
        npc.lineIndex++;
        setTimeout(() => {
          const npcChat = {
            type: 'chat',
            id: 'npcmsg_' + Date.now() + '_' + npc.id,
            senderId: npc.id,
            senderName: `${npc.name} [NPC]`,
            senderAccent: npc.accentColor,
            channel: 'nearby',
            isNpc: true,
            text: reply,
            x: npc.x,
            y: npc.y,
            timestamp: Date.now()
          };
          for (const [, other] of players) {
            if (distance(npc, other) <= PROXIMITY_RADIUS) {
              sendTo(other.ws, npcChat);
            }
          }
        }, 450);
        break;
      }
    }
  }

  function handleTyping(player, msg) {
    const typing = Boolean(msg.typing);
    if (player.typing === typing) return;
    player.typing = typing;
    broadcast({ type: 'player_typing', id: player.id, typing }, player.id);
  }

  function handleEmote(player, msg) {
    if (!VALID_EMOTES.has(msg.emote)) return;
    broadcast({
      type: 'player_emote',
      id: player.id,
      emote: msg.emote,
      timestamp: Date.now()
    });
  }

  function handleInteract(player, msg) {
    if (handleBuildingInteract(player, msg.targetId)) return;

    // Check interactive City Service Users & NPCs first
    const npc = npcs.find((n) => n.id === msg.targetId);
    if (npc) {
      if ((npc.buildingId || null) !== (player.buildingId || null)) return;
      if (npc.buildingId && (npc.floor || 0) !== (player.floor || 0)) return;
      if (distance(player, npc) > 110) return;
      const now = Date.now();
      npc.lastSpokeAt = now;

      if (npc.id === 'bot_shop_2' && npc.name === 'Naveen') {
        const bCount = (player.storeBasket || []).reduce((acc, it) => acc + it.qty, 0);
        const guideLine = bCount > 0
          ? `Your selected products (${bCount} item${bCount > 1 ? 's' : ''}) are ready for billing inside Saravana Stores!`
          : npc.lines[npc.lineIndex % npc.lines.length];
        npc.lineIndex++;
        sendTo(player.ws, {
          type: 'system',
          id: 'sys_' + now + '_' + player.id,
          text: `🛍️ ${npc.name}: "${guideLine}"`,
          timestamp: now
        });
        const npcChat = {
          type: 'chat',
          id: 'npcmsg_' + now + '_' + npc.id,
          senderId: npc.id,
          senderName: `${npc.name} [${npc.role}]`,
          senderAccent: npc.accentColor,
          channel: 'nearby',
          isNpc: true,
          text: guideLine,
          x: npc.x,
          y: npc.y,
          timestamp: now
        };
        for (const [, other] of players) {
          if (other.id === player.id || distance(npc, other) <= PROXIMITY_RADIUS) {
            sendTo(other.ws, npcChat);
          }
        }
        return;
      }

      if (npc.roleType === 'police') {
        const tier =
          player.civicScore >= 90
            ? 'Model Citizen'
            : player.civicScore >= 70
            ? 'Good Standing'
            : 'Under Caution';
        applyRuleEvent(
          player,
          'POLICE_CHECK',
          'reward',
          player.civicScore < 100 ? 2 : 0,
          `Civic Report: ${player.civicScore}/100 (${tier}). Cross on GREEN & walk calmly in Quiet Zones!`
        );
      } else if (npc.roleType === 'doctor') {
        player.itemBadge = '💊';
        broadcast({ type: 'player_item', id: player.id, itemBadge: '💊' });
        applyRuleEvent(
          player,
          'DOCTOR_CHECKUP',
          'reward',
          3,
          'Dr. Kavya completed your health checkup & gave you a herbal tonic (+3 Civic pts)!'
        );
      } else if (npc.roleType === 'vendor') {
        const snacks = [
          { name: 'Crispy Medu Vada', emoji: '🥯' },
          { name: 'Marina Beach Sundal', emoji: '🫘' },
          { name: 'Madurai Kari Dosa', emoji: '🥞' }
        ];
        const snack = snacks[Math.floor(Math.random() * snacks.length)];
        player.itemBadge = snack.emoji;
        broadcast({ type: 'player_item', id: player.id, itemBadge: snack.emoji });
        broadcast({
          type: 'system',
          id: 'sys_' + now + '_' + player.id,
          text: `${player.name} bought ${snack.emoji} ${snack.name} from Vendor ${npc.name}!`,
          timestamp: now
        });
      } else if (npc.roleType === 'parcel') {
        player.itemBadge = '📦';
        broadcast({ type: 'player_item', id: player.id, itemBadge: '📦' });
        applyRuleEvent(
          player,
          'PARCEL_SIGN',
          'reward',
          2,
          `Signed for an express parcel from ${npc.name}! (+2 Civic pts)`
        );
      } else if (npc.roleType === 'ranger') {
        applyRuleEvent(
          player,
          'PARK_STEWARD',
          'reward',
          2,
          'Valli thanked you for keeping Temple Park & Teppakulam Tank peaceful (+2 Civic pts)!'
        );
      } else if (npc.roleType === 'market_vendor') {
        const badge = npc.sellItem || '🛍️';
        player.itemBadge = badge;
        broadcast({ type: 'player_item', id: player.id, itemBadge: badge });
        broadcast({
          type: 'system',
          id: 'sys_' + now + '_' + player.id,
          text: `${player.name} bought ${badge} ${npc.sellGoods || 'Market Goods'} from ${npc.name} at Market Street!`,
          timestamp: now
        });
      }

      const line = npc.lines[npc.lineIndex % npc.lines.length];
      npc.lineIndex++;
      const npcChat = {
        type: 'chat',
        id: 'npcmsg_' + now + '_' + npc.id,
        senderId: npc.id,
        senderName: `${npc.name} [${npc.role}]`,
        senderAccent: npc.accentColor,
        channel: 'nearby',
        isNpc: true,
        text: line,
        x: npc.x,
        y: npc.y,
        timestamp: now
      };
      for (const [, other] of players) {
        if (other.id === player.id || distance(npc, other) <= PROXIMITY_RADIUS) {
          sendTo(other.ws, npcChat);
        }
      }
      return;
    }

    const spot = WorldData.INTERACTABLES.find((i) => i.id === msg.targetId);
    if (!spot) return;
    if (distance(player, spot) > 95) return;

    if (spot.type === 'seat' || spot.type === 'bench') {
      if (player.sittingOn === spot.id) {
        // Stand up
        occupiedSeats.delete(spot.id);
        player.sittingOn = null;
        broadcast({ type: 'seat_update', seatId: spot.id, playerId: null });
        broadcast({
          type: 'player_moved',
          id: player.id,
          x: player.x,
          y: player.y,
          dir: player.dir,
          moving: false,
          sittingOn: null
        });
        return;
      }

      const currentOccupant = occupiedSeats.get(spot.id);
      if (currentOccupant && currentOccupant !== player.id) {
        sendTo(player.ws, {
          type: 'system',
          id: 'sys_' + Date.now(),
          text: 'That seat is currently taken.',
          timestamp: Date.now()
        });
        return;
      }

      // Free previous seat if any
      if (player.sittingOn && occupiedSeats.get(player.sittingOn) === player.id) {
        occupiedSeats.delete(player.sittingOn);
        broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
      }

      occupiedSeats.set(spot.id, player.id);
      player.sittingOn = spot.id;
      if (player.vehicle && player.vehicle !== 'none') {
        player.vehicle = 'none';
        broadcast({ type: 'player_vehicle', id: player.id, vehicle: 'none' });
      }
      player.x = spot.x;
      player.y = spot.y;
      player.dir = spot.dir || 'down';
      broadcast({ type: 'seat_update', seatId: spot.id, playerId: player.id });
      broadcast({
        type: 'player_moved',
        id: player.id,
        x: player.x,
        y: player.y,
        dir: player.dir,
        moving: false,
        sittingOn: player.sittingOn
      });
      return;
    }

    if (spot.type === 'vending') {
      const drink = VENDING_ITEMS[Math.floor(Math.random() * VENDING_ITEMS.length)];
      player.itemBadge = drink.emoji;
      broadcast({
        type: 'player_item',
        id: player.id,
        itemBadge: drink.emoji
      });
      broadcast({
        type: 'system',
        id: 'sys_' + Date.now() + '_' + player.id,
        text: `${player.name} bought ${drink.emoji} ${drink.name} (${drink.jp}) from the vending machine!`,
        timestamp: Date.now()
      });
      return;
    }

    if (spot.type === 'shrine') {
      const fortune = OMIKUJI_FORTUNES[Math.floor(Math.random() * OMIKUJI_FORTUNES.length)];
      broadcast({
        type: 'system',
        id: 'sys_' + Date.now() + '_' + player.id,
        text: `🛕 ${player.name} rang the temple bell and drew ${fortune.rank}: "${fortune.text}"`,
        timestamp: Date.now()
      });
      broadcast({
        type: 'player_emote',
        id: player.id,
        emote: 'sparkle',
        timestamp: Date.now()
      });
      return;
    }

    if (spot.type === 'repair') {
      trafficSystem.repairPlayerVehicle(player);
      const paid = trafficSystem.payPlayerFines(player);
      sendTo(player.ws, {
        type: 'police_notice',
        kind: 'service_complete',
        message: paid > 0
          ? `Vehicle repaired to 100% & ₹${paid.toLocaleString()} in E-Challan fines settled!`
          : 'TN Auto Service: Your vehicle has been restored to 100% health!',
        walletYen: player.walletYen,
        finesOwed: player.finesOwed,
        timestamp: Date.now()
      });
    }
  }

  function handleBuildingInteract(player, targetId) {
    if (typeof targetId !== 'string') return false;
    const now = Date.now();

    if (targetId.startsWith('door_enter:')) {
      const bId = targetId.slice('door_enter:'.length);
      const b = WorldData.BUILDINGS.find((bld) => bld.id === bId);
      if (!b || !BuildingInteriors.isAtExteriorDoor(b, player.x, player.y, 72)) return false;
      const layout = BuildingInteriors.getBuildingLayout(b);
      if (player.vehicle && player.vehicle !== 'none') {
        player.vehicle = 'none';
        trafficSystem.onVehicleChanged(player, 'none');
        broadcast({ type: 'player_vehicle', id: player.id, vehicle: 'none' });
      }
      if (player.sittingOn && occupiedSeats.get(player.sittingOn) === player.id) {
        occupiedSeats.delete(player.sittingOn);
        broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
        player.sittingOn = null;
      }
      player.buildingId = b.id;
      player.floor = 0;
      player.elevation = layout.baseY;
      player.x = layout.door.x;
      player.y = Math.max(layout.walkBounds.minY, layout.door.y - 24);
      player.dir = 'up';
      const rm = BuildingInteriors.getRoomAt(layout, 0, player.x, player.y);
      player.roomId = rm ? rm.id : null;
      broadcast({ type: 'door_state', doorId: `ext:${b.id}`, open: true, buildingId: b.id, floor: 0, byPlayerId: player.id });
      broadcast({
        type: 'player_moved',
        id: player.id,
        x: player.x,
        y: player.y,
        dir: player.dir,
        moving: false,
        sittingOn: null,
        buildingId: player.buildingId,
        floor: 0,
        roomId: player.roomId,
        elevation: player.elevation
      });
      sendTo(player.ws, {
        type: 'system',
        id: 'sys_' + now,
        text: `🚪 Entered ${b.label} (${b.jp}) — explore ${layout.interiorFloors}F${layout.hasRoof ? ' + Rooftop' : ''} via the side staircase!`,
        timestamp: now
      });
      return true;
    }

    if (targetId === 'door_exit' && player.buildingId) {
      const b = WorldData.BUILDINGS.find((bld) => bld.id === player.buildingId);
      const layout = b ? BuildingInteriors.getBuildingLayout(b) : null;
      if (player.sittingOn && occupiedSeats.get(player.sittingOn) === player.id) {
        occupiedSeats.delete(player.sittingOn);
        broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
        player.sittingOn = null;
      }
      const prevBId = player.buildingId;
      player.buildingId = null;
      player.floor = 0;
      player.roomId = null;
      player.elevation = 2.5;
      if (layout) {
        player.x = layout.door.x;
        player.y = layout.door.y + 24;
      }
      player.dir = 'down';
      broadcast({ type: 'door_state', doorId: `ext:${prevBId}`, open: true, buildingId: prevBId, floor: 0, byPlayerId: player.id });
      broadcast({
        type: 'player_moved',
        id: player.id,
        x: player.x,
        y: player.y,
        dir: player.dir,
        moving: false,
        sittingOn: null,
        buildingId: null,
        floor: 0,
        roomId: null,
        elevation: 2.5
      });
      return true;
    }

    if (targetId.startsWith('room_door:') && player.buildingId) {
      const doorId = targetId.slice('room_door:'.length);
      const b = WorldData.BUILDINGS.find((bld) => bld.id === player.buildingId);
      const layout = b ? BuildingInteriors.getBuildingLayout(b) : null;
      const door = layout ? layout.doors.find((d) => d.id === doorId) : null;
      if (!door || (player.floor || 0) !== door.floor) return false;
      if (distance(player, door) > 68) return false;

      if (!BuildingInteriors.canUnlockDoor(door, player, b.id)) {
        sendTo(player.ws, {
          type: 'system',
          id: 'sys_' + now,
          text: `🔒 Access Denied: This room (${door.label}) is restricted. Collect a Staff Pass at Reception or wear a ${door.requiredRole} uniform!`,
          timestamp: now
        });
        sendTo(player.ws, {
          type: 'door_denied',
          doorId: door.id,
          buildingId: b.id,
          message: 'Access Denied: This room is restricted.'
        });
        return true;
      }

      const nextOpen = !doorStatesObj[door.id];
      doorStatesObj[door.id] = nextOpen;
      broadcast({
        type: 'door_state',
        doorId: door.id,
        open: nextOpen,
        buildingId: b.id,
        floor: door.floor,
        label: door.label,
        byPlayerId: player.id
      });
      return true;
    }

    const found = BuildingInteriors.findInteriorSpot(WorldData.BUILDINGS, targetId);
    if (!found) return false;
    const { building: b, layout, station: st } = found;
    if (player.buildingId !== b.id || (player.floor || 0) !== st.floor) return false;
    if (distance(player, st) > 95) return false;

    if (st.kind === 'seat') {
      if (player.sittingOn === st.id) {
        occupiedSeats.delete(st.id);
        player.sittingOn = null;
        broadcast({ type: 'seat_update', seatId: st.id, playerId: null });
        broadcast({
          type: 'player_moved',
          id: player.id,
          x: player.x,
          y: player.y,
          dir: player.dir,
          moving: false,
          sittingOn: null,
          buildingId: player.buildingId,
          floor: player.floor || 0,
          elevation: player.elevation ?? layout.baseY
        });
        return true;
      }
      const occ = occupiedSeats.get(st.id);
      if (occ && occ !== player.id) {
        sendTo(player.ws, { type: 'system', id: 'sys_' + now, text: 'That interior seat is occupied.', timestamp: now });
        return true;
      }
      if (player.sittingOn && occupiedSeats.get(player.sittingOn) === player.id) {
        occupiedSeats.delete(player.sittingOn);
        broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
      }
      occupiedSeats.set(st.id, player.id);
      player.sittingOn = st.id;
      player.x = st.x;
      player.y = st.y;
      player.dir = st.dir || 'down';
      player.elevation = BuildingInteriors.getFloorElevation(layout, st.floor);
      broadcast({ type: 'seat_update', seatId: st.id, playerId: player.id });
      broadcast({
        type: 'player_moved',
        id: player.id,
        x: player.x,
        y: player.y,
        dir: player.dir,
        moving: false,
        sittingOn: player.sittingOn,
        buildingId: player.buildingId,
        floor: player.floor || 0,
        elevation: player.elevation
      });
      return true;
    }

    // Interior Activity Rewards
    if (st.action === 'collect_keycard') {
      player.buildingPasses = player.buildingPasses || {};
      player.buildingPasses[b.id] = true;
      player.itemBadge = '🪪';
      broadcast({ type: 'player_item', id: player.id, itemBadge: '🪪' });
      sendTo(player.ws, {
        type: 'building_pass',
        buildingId: b.id,
        message: `🪪 Collected Staff & Security Access Pass for ${b.label}! Restricted rooms are now unlocked.`
      });
      sendTo(player.ws, {
        type: 'system',
        id: 'sys_' + now + '_' + player.id,
        text: `🪪 Collected Staff & Security Access Pass for ${b.label}! You can now unlock restricted rooms inside.`,
        timestamp: now
      });
      return true;
    }

    // Saravana Stores interactive showroom stations (displays, billing, basket, security, fitting mirrors)
    if (b.id === SaravanaStores.BUILDING_ID) {
      if (st.action === 'browse_dept' || st.action === 'rooftop_restaurant') {
        const deptKey = st.action === 'rooftop_restaurant' ? 'f4_restaurant' : st.deptKey;
        sendTo(player.ws, {
          type: 'store_open_panel',
          mode: st.action === 'rooftop_restaurant' ? 'restaurant' : 'dept',
          deptKey,
          canCheckout: st.action === 'rooftop_restaurant',
          stationId: st.id,
          floor: st.floor,
          storeBasket: player.storeBasket || [],
          walletYen: player.walletYen ?? 60000
        });
        return true;
      }
      if (st.action === 'billing_counter') {
        sendTo(player.ws, {
          type: 'store_open_panel',
          mode: 'billing',
          canCheckout: true,
          stationId: st.id,
          floor: st.floor,
          storeBasket: player.storeBasket || [],
          walletYen: player.walletYen ?? 60000
        });
        return true;
      }
      if (st.action === 'basket_pickup') {
        player.itemBadge = '🧺';
        broadcast({ type: 'player_item', id: player.id, itemBadge: '🧺' });
        sendTo(player.ws, {
          type: 'store_open_panel',
          mode: 'basket',
          stationId: st.id,
          floor: st.floor,
          storeBasket: player.storeBasket || [],
          walletYen: player.walletYen ?? 60000
        });
        sendTo(player.ws, {
          type: 'system',
          id: 'sys_' + now + '_' + player.id,
          text: '🧺 Picked up a Saravana Stores shopping basket! Browse displays across floors 0F–3F and pay at any Billing Counter.',
          timestamp: now
        });
        return true;
      }
      if (st.action === 'security_check') {
        sendTo(player.ws, {
          type: 'system',
          id: 'sys_' + now + '_' + player.id,
          text: '🛡️ Security Officer Muthu: Baggage scan clear — enjoy shopping at Saravana Stores!',
          timestamp: now
        });
        return true;
      }
      if (st.action === 'fitting_mirror') {
        broadcast({ type: 'player_emote', id: player.id, emote: 'sparkle', timestamp: now });
        sendTo(player.ws, {
          type: 'system',
          id: 'sys_' + now + '_' + player.id,
          text: `🪞 ${player.name} checked outfits in the 2F Changing Rooms & Full-Length Trial Mirrors!`,
          timestamp: now
        });
        return true;
      }
    }

    const actionMap = {
      station_ticket:  { badge: '🎫', civic: 1, emote: 'sparkle', msg: `${player.name} picked up a Chennai Metro & Southern Railway Pass inside ${b.label}!` },
      eat_ramen:       { badge: '🍽️', civic: 0, emote: 'ramen',   msg: `${player.name} enjoyed a hot Ghee Roast Dosa & Sambar meal inside ${b.label}!` },
      sing_karaoke:    { badge: '🎤', civic: 0, emote: 'music',   msg: `🎶 ${player.name} sang a hit Tamil Kollywood melody inside ${b.label}!` },
      brew_matcha:     { badge: '☕', civic: 1, emote: 'tea',     msg: `${player.name} sipped frothy Kumbakonam Degree Filter Kaapi inside ${b.label}.` },
      buy_konbini:     { badge: '🥥', civic: 0, emote: 'sparkle', msg: `${player.name} picked up fresh snacks & Tender Coconut inside ${b.label}!` },
      play_arcade:     { badge: '🕹️', civic: 0, emote: 'laugh',   msg: `${player.name} set a high score on the gaming arcade inside ${b.label}!` },
      read_manga:      { badge: '📚', civic: 1, emote: 'tea',     msg: `${player.name} read Ponniyin Selvan & classic Tamil literature inside ${b.label}.` },
      shrine_prayer:   { badge: '🛕', civic: 3, emote: 'sakura',  msg: `🛕 ${player.name} offered a respectful prayer inside ${b.label} (+3 Civic pts).` },
      hotel_checkin:   { badge: '🛎️', civic: 1, emote: 'sparkle', msg: `${player.name} checked into ${b.label} reception desk.` },
      hotel_rest:      { badge: '🛏️', civic: 3, emote: 'heart',   msg: `${player.name} rested in a Chettinad luxury suite inside ${b.label} (+3 Civic pts)!` },
      school_study:    { badge: '📝', civic: 2, emote: 'sparkle', msg: `${player.name} studied Tamil literature & science notes at ${b.label} (+2 Civic pts)!` },
      tower_espresso:  { badge: '☕', civic: 0, emote: 'tea',     msg: `${player.name} ordered a fresh Madras Filter Kaapi inside ${b.label}.` },
      buy_market:      { badge: '🧺', civic: 1, emote: 'heart',   msg: `${player.name} shopped fresh Tamil Nadu produce inside ${b.label}!` },
      doctor_heal:     { badge: '🩺', civic: 3, emote: 'heart',   msg: `🩺 ${player.name} completed a medical checkup inside ${b.label} (+3 Civic pts)!` },
      police_terminal: { badge: '🚓', civic: 2, emote: 'sparkle', msg: `🚓 ${player.name} reviewed TN traffic patrol dispatch logs inside ${b.label} (+2 Civic pts).` },
      wash_freshen:    { badge: '🛁', civic: 1, emote: 'sparkle', msg: `${player.name} freshened up inside the ${b.label} restroom.` },
      inspect_storage: { badge: '📦', civic: 1, emote: 'sparkle', msg: `${player.name} inspected inventory crates in the ${b.label} Storage Room.` },
      upper_view:      { badge: '☕', civic: 1, emote: 'tea',     msg: `${player.name} relaxed at the ${BuildingInteriors.getFloorLabel(layout, st.floor)} lounge in ${b.label}.` },
      rooftop_view:    { badge: '🌃', civic: 2, emote: 'sparkle', msg: `🌃 ${player.name} admired the Chennai & Marina skyline from the ${b.label} Rooftop Terrace (+2 Civic pts)!` }
    };
    const cfg = actionMap[st.action] || { badge: st.icon || '✨', civic: 0, emote: 'sparkle', msg: `${player.name} interacted inside ${b.label}.` };
    player.itemBadge = cfg.badge;
    broadcast({ type: 'player_item', id: player.id, itemBadge: cfg.badge });
    broadcast({ type: 'player_emote', id: player.id, emote: cfg.emote, timestamp: now });
    broadcast({ type: 'system', id: 'sys_' + now + '_' + player.id, text: cfg.msg, timestamp: now });
    if (cfg.civic > 0 && player.civicScore < 100) {
      applyRuleEvent(player, `BUILDING_${st.action.toUpperCase()}`, 'reward', cfg.civic, cfg.msg);
    }
    return true;
  }

  function handleUpdateStatus(player, msg) {
    player.status = sanitizeText(msg.status, 36);
    broadcast({ type: 'player_status', id: player.id, status: player.status });
  }

  function handleVehicle(player, msg) {
    if (player.arrested) return;
    const nextVehicle = VALID_VEHICLES.has(msg.vehicle) ? msg.vehicle : 'none';
    if (player.sittingOn && nextVehicle !== 'none' && occupiedSeats.get(player.sittingOn) === player.id) {
      occupiedSeats.delete(player.sittingOn);
      broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
      player.sittingOn = null;
    }
    if (nextVehicle !== 'none' && player.buildingId) {
      const b = WorldData.BUILDINGS.find((bld) => bld.id === player.buildingId);
      const layout = b ? BuildingInteriors.getBuildingLayout(b) : null;
      player.buildingId = null;
      player.floor = 0;
      player.elevation = 2.5;
      if (layout) {
        player.x = layout.door.x;
        player.y = layout.door.y + 30;
      }
      broadcast({
        type: 'player_moved',
        id: player.id,
        x: player.x,
        y: player.y,
        dir: 'down',
        moving: false,
        sittingOn: null,
        buildingId: null,
        floor: 0,
        elevation: 2.5
      });
    }
    player.vehicle = nextVehicle;
    trafficSystem.onVehicleChanged(player, nextVehicle);
    broadcast({ type: 'player_vehicle', id: player.id, vehicle: player.vehicle });
  }

  function removePlayer(ws) {
    const id = ws.playerId;
    if (!id || !players.has(id)) return;
    const player = players.get(id);
    players.delete(id);
    trafficSystem.cleanupDisconnectedPlayer(player);

    if (player.sittingOn && occupiedSeats.get(player.sittingOn) === id) {
      occupiedSeats.delete(player.sittingOn);
      broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
    }

    const leaveNotice = {
      type: 'system',
      id: 'sys_' + Date.now() + '_' + id,
      text: `${player.name} left Namma Nadu.`,
      timestamp: Date.now()
    };
    pushHistory(leaveNotice);
    broadcast({ type: 'player_left', id });
    broadcast(leaveNotice);
  }

  const httpServer = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          playersOnline: players.size,
          uptimeMs: Date.now() - startTime
        })
      );
      return;
    }

    // Serve shared world data, building interior layouts & Saravana Stores catalog cleanly
    if (urlPath === '/js/world-data.js' || urlPath === '/js/building-interiors.js' || urlPath === '/js/saravana-stores.js') {
      const targetFile =
        urlPath === '/js/world-data.js'
          ? 'world-data.js'
          : urlPath === '/js/building-interiors.js'
          ? 'building-interiors.js'
          : 'saravana-stores.js';
      const worldPath = path.join(LIB_DIR, targetFile);
      fs.readFile(worldPath, (err, content) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(content);
      });
      return;
    }

    // Serve local Three.js & addons modules cleanly without external CDN dependency
    if (urlPath.startsWith('/vendor/three/')) {
      const relThree = urlPath.slice('/vendor/three/'.length);
      const resolvedThree = path.resolve(THREE_DIR, relThree);
      if (!resolvedThree.startsWith(THREE_DIR)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.readFile(resolvedThree, (err, content) => {
        if (err) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }
        const ext = path.extname(resolvedThree).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        res.end(content);
      });
      return;
    }

    const safeRel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const resolvedPath = path.resolve(PUBLIC_DIR, safeRel);
    if (!resolvedPath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.readFile(resolvedPath, (err, content) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(resolvedPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      res.end(content);
    });
  });

  createWebSocketServer(httpServer, (ws) => {
    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'join') {
        handleJoin(ws, msg);
        return;
      }

      const player = ws.playerId ? players.get(ws.playerId) : null;
      if (!player) return;

      switch (msg.type) {
        case 'move':
          handleMove(player, msg);
          break;
        case 'teleport':
          handleTeleport(player, msg);
          break;
        case 'chat':
          handleChat(player, msg);
          break;
        case 'typing':
          handleTyping(player, msg);
          break;
        case 'emote':
          handleEmote(player, msg);
          break;
        case 'interact':
          handleInteract(player, msg);
          break;
        case 'status':
          handleUpdateStatus(player, msg);
          break;
        case 'vehicle':
          handleVehicle(player, msg);
          break;
        case 'repair_vehicle':
          if (!player.arrested && player.vehicle !== 'none' && (player.speedKmh || 0) < 4) {
            trafficSystem.repairPlayerVehicle(player);
          }
          break;
        case 'pay_fines':
          trafficSystem.payPlayerFines(player);
          break;
        case 'store_basket_add': {
          if (player.buildingId !== SaravanaStores.BUILDING_ID) return;
          const reqId = msg.productId || msg.itemId;
          const prod = SaravanaStores.PRODUCT_BY_ID.get(reqId);
          if (!prod) return;
          const addQty = Math.max(1, Math.min(10, Math.floor(Number(msg.qty) || 1)));
          player.storeBasket = player.storeBasket || [];
          const existing = player.storeBasket.find((it) => it.productId === prod.id);
          if (existing) {
            existing.qty = Math.min(20, existing.qty + addQty);
          } else if (player.storeBasket.length < 25) {
            player.storeBasket.push({
              productId: prod.id,
              name: prod.name,
              price: prod.price,
              category: prod.category,
              icon: prod.icon,
              floor: prod.floor,
              qty: addQty
            });
          }
          sendTo(player.ws, {
            type: 'store_basket_sync',
            action: 'added',
            productName: prod.name,
            storeBasket: player.storeBasket,
            walletYen: player.walletYen ?? 60000
          });
          break;
        }
        case 'store_basket_update': {
          if (player.buildingId !== SaravanaStores.BUILDING_ID) return;
          player.storeBasket = player.storeBasket || [];
          const reqId = msg.productId || msg.itemId;
          const idx = player.storeBasket.findIndex((it) => it.productId === reqId);
          if (idx === -1) return;
          const nextQty = typeof msg.qty === 'number'
            ? Math.floor(msg.qty)
            : player.storeBasket[idx].qty + Math.floor(Number(msg.delta) || 0);
          if (nextQty <= 0) {
            player.storeBasket.splice(idx, 1);
          } else {
            player.storeBasket[idx].qty = Math.min(20, nextQty);
          }
          sendTo(player.ws, {
            type: 'store_basket_sync',
            action: 'updated',
            storeBasket: player.storeBasket,
            walletYen: player.walletYen ?? 60000
          });
          break;
        }
        case 'store_checkout': {
          if (player.buildingId !== SaravanaStores.BUILDING_ID) return;
          if (player.checkoutLock) return;
          player.checkoutLock = true;
          try {
            const basket = player.storeBasket || [];
            if (basket.length === 0) {
              sendTo(player.ws, {
                type: 'store_checkout_result',
                ok: false,
                reason: 'Your shopping basket is empty! Browse displays with [E] first.',
                storeBasket: basket,
                walletYen: player.walletYen ?? 60000
              });
              return;
            }
            const layout = BuildingInteriors.getBuildingLayout(
              WorldData.BUILDINGS.find((b) => b.id === SaravanaStores.BUILDING_ID)
            );
            const curFl = player.floor || 0;
            const validCounter = layout && layout.stations.find(
              (s) => s.floor === curFl && (s.action === 'billing_counter' || s.action === 'rooftop_restaurant') && distance(player, s) <= 105
            );
            if (!validCounter) {
              sendTo(player.ws, {
                type: 'store_checkout_result',
                ok: false,
                reason: 'Stand near a Billing Counter or Rooftop Food Counter on your current floor to pay.',
                storeBasket: basket,
                walletYen: player.walletYen ?? 60000
              });
              return;
            }
            let total = 0;
            let hasFood = false;
            const purchasedItems = [];
            for (const entry of basket) {
              const catalogItem = SaravanaStores.PRODUCT_BY_ID.get(entry.productId);
              if (!catalogItem) continue;
              const q = Math.max(1, Math.min(20, entry.qty || 1));
              total += catalogItem.price * q;
              if (catalogItem.isRestaurant) hasFood = true;
              purchasedItems.push({ ...catalogItem, qty: q, subtotal: catalogItem.price * q });
            }
            const bal = player.walletYen ?? 60000;
            if (bal < total) {
              sendTo(player.ws, {
                type: 'store_checkout_result',
                ok: false,
                reason: `Insufficient balance: need ₹${total.toLocaleString()}, available ₹${bal.toLocaleString()}.`,
                storeBasket: basket,
                walletYen: bal
              });
              return;
            }
            player.walletYen = bal - total;
            const receipt = {
              orderId: `SS-${Date.now().toString(36).toUpperCase()}`,
              counterLabel: validCounter.label,
              floor: curFl,
              items: purchasedItems,
              total,
              timestamp: Date.now()
            };
            player.storeOrders.push(receipt);
            player.storeBasket = [];
            player.itemBadge = hasFood ? '🍛' : '🛍️';
            broadcast({ type: 'player_item', id: player.id, itemBadge: player.itemBadge });
            broadcast({ type: 'player_emote', id: player.id, emote: hasFood ? 'ramen' : 'sparkle', timestamp: Date.now() });
            sendTo(player.ws, {
              type: 'store_checkout_result',
              ok: true,
              receipt,
              storeBasket: [],
              walletYen: player.walletYen
            });
            broadcast({
              type: 'system',
              id: 'sys_' + Date.now() + '_' + player.id,
              text: `${hasFood ? '🍛' : '🛍️'} ${player.name} completed Saravana Stores checkout (${purchasedItems.length} item type${purchasedItems.length > 1 ? 's' : ''}, ₹${total.toLocaleString()}) at ${validCounter.label}!`,
              timestamp: Date.now()
            });
          } finally {
            player.checkoutLock = false;
          }
          break;
        }
      }
    });

    ws.on('close', () => removePlayer(ws));
    ws.on('error', () => removePlayer(ws));
  });

  function shouldNpcWaitForTraffic(npc, nextX, nextY, traffic) {
    // Entering horizontal road (y: 665..795) -> obey NS pedestrian light
    const crossingHorizontal =
      (npc.y <= 665 && nextY > 665) || (npc.y >= 795 && nextY < 795);
    if (crossingHorizontal && traffic.ns !== 'green') {
      return true;
    }
    // Entering vertical roads (x: 540..710 or x: 1040..1150) -> obey EW pedestrian light
    const crossingVert1 = (npc.x <= 540 && nextX > 540) || (npc.x >= 710 && nextX < 710);
    const crossingVert2 = (npc.x <= 1040 && nextX > 1040) || (npc.x >= 1150 && nextX < 1150);
    if ((crossingVert1 || crossingVert2) && traffic.ew !== 'green') {
      return true;
    }
    return false;
  }

  const SIM_DT = 0.18;
  const simInterval = setInterval(() => {
    const now = Date.now();
    const traffic = WorldData.getTrafficState(now);
    const syncedNpcs = [];

    // Step collisions, accident attribution, wanted levels & Police / EMS AI FSM
    trafficSystem.stepSimulation(SIM_DT);

    for (const npc of npcs) {
      // Handle pedestrians fleeing nearby accidents
      if (now < (npc.fleeUntil || 0)) {
        const nextPos = WorldData.resolveCollisions(npc.x + (npc.fleeVx || 0) * SIM_DT, npc.y + (npc.fleeVy || 0) * SIM_DT);
        npc.x = nextPos.x;
        npc.y = nextPos.y;
        npc.moving = true;
        syncedNpcs.push({
          id: npc.id,
          x: Math.round(npc.x * 10) / 10,
          y: Math.round(npc.y * 10) / 10,
          dir: npc.dir,
          moving: true,
          aiState: npc.aiState,
          sirensActive: Boolean(npc.sirensActive)
        });
        continue;
      }

      // Skip standard patrol loop for police/ambulance actively executing FSM tasks
      if (
        (npc.roleType === 'police' && npc.aiState && npc.aiState !== POLICE_STATES.PATROLLING) ||
        (npc.id === 'svc_ambulance' && npc.targetAccidentId)
      ) {
        syncedNpcs.push({
          id: npc.id,
          x: Math.round(npc.x * 10) / 10,
          y: Math.round(npc.y * 10) / 10,
          dir: npc.dir,
          moving: Boolean(npc.moving),
          aiState: npc.aiState,
          sirensActive: Boolean(npc.sirensActive)
        });
        continue;
      }

      if (!npc.patrol || npc.patrol.length === 0) continue;
      if (now < npc.waitUntil) {
        if (npc.moving) {
          npc.moving = false;
          syncedNpcs.push({
            id: npc.id,
            x: Math.round(npc.x * 10) / 10,
            y: Math.round(npc.y * 10) / 10,
            dir: npc.dir,
            moving: false,
            aiState: npc.aiState,
            sirensActive: Boolean(npc.sirensActive)
          });
        }
        continue;
      }

      const target = npc.patrol[npc.patrolIndex % npc.patrol.length];
      const dx = target.x - npc.x;
      const dy = target.y - npc.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 6) {
        npc.patrolIndex = (npc.patrolIndex + 1) % npc.patrol.length;
        npc.moving = false;
        npc.waitUntil = now + (npc.workPauseMs || 1400);
        syncedNpcs.push({
          id: npc.id,
          x: Math.round(npc.x * 10) / 10,
          y: Math.round(npc.y * 10) / 10,
          dir: npc.dir,
          moving: false,
          aiState: npc.aiState,
          sirensActive: Boolean(npc.sirensActive)
        });
        continue;
      }

      const slowFactor = now < (npc.slowUntil || 0) ? 0.42 : 1.0;
      const step = (npc.speed || 70) * slowFactor * SIM_DT;
      const nx = npc.x + (dx / dist) * Math.min(step, dist);
      const ny = npc.y + (dy / dist) * Math.min(step, dist);

      if (!npc.buildingId && shouldNpcWaitForTraffic(npc, nx, ny, traffic)) {
        if (npc.moving) {
          npc.moving = false;
          syncedNpcs.push({
            id: npc.id,
            x: Math.round(npc.x * 10) / 10,
            y: Math.round(npc.y * 10) / 10,
            dir: npc.dir,
            moving: false,
            aiState: npc.aiState,
            sirensActive: Boolean(npc.sirensActive)
          });
        }
        continue;
      }

      npc.x = nx;
      npc.y = ny;
      npc.moving = true;
      npc.dir =
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      syncedNpcs.push({
        id: npc.id,
        x: Math.round(npc.x * 10) / 10,
        y: Math.round(npc.y * 10) / 10,
        dir: npc.dir,
        moving: true,
        aiState: npc.aiState,
        sirensActive: Boolean(npc.sirensActive)
      });
    }

    if (players.size > 0) {
      if (syncedNpcs.length > 0) {
        broadcast({
          type: 'npcs_sync',
          npcs: syncedNpcs
        });
      }

      // Check idle roadway loitering rule (> 4 seconds stationary on road for pedestrians)
      for (const [, p] of players) {
        if (p.sittingOn || (p.vehicle && p.vehicle !== 'none')) continue;
        if (now - p.lastMovedAt > 4000) {
          const check = WorldData.evaluatePositionRules(p.x, p.y, false, now, p.vehicle || 'none');
          if (check.onRoad && !check.violation) {
            applyRuleEvent(
              p,
              'ROAD_LOITER',
              'violation',
              -4,
              'Please do not stand idle in active avenue lanes!'
            );
          }
        }
      }
    }
  }, 180);
  simInterval.unref();

  // Periodic keepalive ping
  const pingInterval = setInterval(() => {
    for (const [, p] of players) {
      if (p.ws.readyState === 1) {
        p.ws.ping();
      }
    }
  }, 25000);
  pingInterval.unref();

  return {
    httpServer,
    players,
    npcs,
    occupiedSeats,
    doorStatesObj,
    trafficSystem,
    PROXIMITY_RADIUS,
    close: () => {
      clearInterval(simInterval);
      clearInterval(pingInterval);
      for (const [, p] of players) {
        p.ws.close(1001, 'Server shutting down');
      }
      if (typeof httpServer.closeAllConnections === 'function') {
        httpServer.closeAllConnections();
      }
      return new Promise((resolve) => httpServer.close(resolve));
    }
  };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const game = createGameServer();
  game.httpServer.listen(port, () => {
    console.log(`Namma Nadu Tamil Nadu 3D City Game running at http://localhost:${port}`);
  });
}

module.exports = {
  createGameServer,
  PROXIMITY_RADIUS
};
