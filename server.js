const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createWebSocketServer } = require('./lib/ws-server');
const WorldData = require('./lib/world-data');

const PUBLIC_DIR = path.join(__dirname, 'public');
const LIB_DIR = path.join(__dirname, 'lib');
const PROXIMITY_RADIUS = 520;
const MAX_CHAT_LEN = 240;
const MAX_NAME_LEN = 18;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const VALID_OUTFITS = new Set(['hoodie', 'seifuku', 'yukata', 'techwear', 'cafe', 'shrine', 'chef']);
const VALID_HAIR = new Set(['short', 'bob', 'long', 'spiky', 'ponytail']);
const VALID_ACCESSORIES = new Set(['none', 'headphones', 'glasses', 'catears', 'kitsune', 'headband', 'ribbon']);
const VALID_DIRS = new Set(['up', 'down', 'left', 'right']);
const VALID_EMOTES = new Set(['wave', 'heart', 'laugh', 'ramen', 'tea', 'sakura', 'music', 'sparkle']);

const VENDING_ITEMS = [
  { name: 'Melon Soda', jp: 'メロンソーダ', emoji: '🍈' },
  { name: 'Boss Canned Coffee', jp: '缶コーヒー', emoji: '☕' },
  { name: 'Matcha Latte', jp: '抹茶ラテ', emoji: '🍵' },
  { name: 'Ramune Soda', jp: 'ラムネ', emoji: '🫧' },
  { name: 'Yuzu Honey Drink', jp: 'ゆず茶', emoji: '🍋' }
];

const OMIKUJI_FORTUNES = [
  { rank: 'Daikichi (大吉)', text: 'Great Blessing! A wonderful conversation awaits you tonight.' },
  { rank: 'Chūkichi (中吉)', text: 'Middle Blessing! Share a bowl of ramen with someone nearby.' },
  { rank: 'Shōkichi (小吉)', text: 'Small Blessing! Luck smiles upon your next walk under the sakura.' },
  { rank: 'Kichi (吉)', text: 'Blessing! Calm vibes and friendly faces fill YoruMachi.' }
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
  const chatHistory = []; // last 40 global/system events for newly joined players
  const startTime = Date.now();

  // Initialize NPC state
  const npcs = WorldData.NPCS.map((n, idx) => ({
    ...n,
    isNpc: true,
    lineIndex: idx % n.lines.length,
    lastSpokeAt: 0
  }));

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
      typing: Boolean(p.typing),
      itemBadge: p.itemBadge || null,
      status: p.status || ''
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
      typing: false,
      itemBadge: null,
      status: sanitizeText(msg.status, 36),
      lastMoveAt: 0,
      lastChatAt: 0
    };

    ws.playerId = id;
    players.set(id, player);

    sendTo(ws, {
      type: 'welcome',
      selfId: id,
      serverTime: Date.now(),
      worldTimeOffset: Date.now() - startTime,
      players: Array.from(players.values()).map(publicPlayer),
      npcs: npcs.map((n) => ({
        id: n.id,
        name: n.name,
        role: n.role,
        x: n.x,
        y: n.y,
        dir: n.dir,
        outfit: n.outfit,
        hairStyle: n.hairStyle,
        hairColor: n.hairColor,
        accentColor: n.accentColor,
        accessory: n.accessory,
        isNpc: true
      })),
      occupiedSeats: Object.fromEntries(occupiedSeats),
      history: chatHistory.slice(-20)
    });

    const joinNotice = {
      type: 'system',
      id: 'sys_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      text: `${player.name} arrived in YoruMachi.`,
      timestamp: Date.now()
    };
    pushHistory(joinNotice);

    broadcast({ type: 'player_joined', player: publicPlayer(player) }, id);
    broadcast(joinNotice, id);
  }

  function handleMove(player, msg) {
    if (typeof msg.x !== 'number' || typeof msg.y !== 'number') return;
    if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;

    // If moving, stand up from seat automatically
    if (player.sittingOn && (Math.abs(msg.x - player.x) > 4 || Math.abs(msg.y - player.y) > 4)) {
      if (occupiedSeats.get(player.sittingOn) === player.id) {
        occupiedSeats.delete(player.sittingOn);
        broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
      }
      player.sittingOn = null;
    }

    // Clamp step distance slightly to prevent teleport exploits while allowing smooth sync
    const dx = msg.x - player.x;
    const dy = msg.y - player.y;
    const dist = Math.hypot(dx, dy);
    let targetX = msg.x;
    let targetY = msg.y;
    if (dist > 140) {
      const scale = 140 / dist;
      targetX = player.x + dx * scale;
      targetY = player.y + dy * scale;
    }

    const resolved = WorldData.resolveCollisions(targetX, targetY);
    player.x = resolved.x;
    player.y = resolved.y;
    if (VALID_DIRS.has(msg.dir)) {
      player.dir = msg.dir;
    }

    broadcast(
      {
        type: 'player_moved',
        id: player.id,
        x: Math.round(player.x * 10) / 10,
        y: Math.round(player.y * 10) / 10,
        dir: player.dir,
        moving: Boolean(msg.moving),
        sittingOn: player.sittingOn
      },
      player.id
    );
  }

  function handleTeleport(player, msg) {
    const LANDMARKS = {
      station: { x: 520, y: 520 },
      yokocho: { x: 1320, y: 340 },
      shrine: { x: 330, y: 1185 },
      arcade: { x: 1450, y: 1170 }
    };
    const dest = LANDMARKS[msg.district];
    if (!dest) return;

    if (player.sittingOn && occupiedSeats.get(player.sittingOn) === player.id) {
      occupiedSeats.delete(player.sittingOn);
      broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
      player.sittingOn = null;
    }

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
      sittingOn: null
    });
  }

  function handleChat(player, msg) {
    const now = Date.now();
    if (!player.chatTimestamps) player.chatTimestamps = [];
    player.chatTimestamps = player.chatTimestamps.filter((t) => now - t < 2000);
    if (player.chatTimestamps.length >= 5) return; // anti-spam: max 5 msgs per 2s
    const text = sanitizeText(msg.text, MAX_CHAT_LEN);
    if (!text) return;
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
    const isGreeting = /\b(hi|hello|hey|yo|konnichiwa|konbanwa|ramen|fortune|help|tea|soda|arcade)\b/.test(lower);
    if (!isGreeting) return;

    for (const npc of npcs) {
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
        text: `⛩️ ${player.name} rang the shrine bell and drew ${fortune.rank}: "${fortune.text}"`,
        timestamp: Date.now()
      });
      broadcast({
        type: 'player_emote',
        id: player.id,
        emote: 'sparkle',
        timestamp: Date.now()
      });
    }
  }

  function handleUpdateStatus(player, msg) {
    player.status = sanitizeText(msg.status, 36);
    broadcast({ type: 'player_status', id: player.id, status: player.status });
  }

  function removePlayer(ws) {
    const id = ws.playerId;
    if (!id || !players.has(id)) return;
    const player = players.get(id);
    players.delete(id);

    if (player.sittingOn && occupiedSeats.get(player.sittingOn) === id) {
      occupiedSeats.delete(player.sittingOn);
      broadcast({ type: 'seat_update', seatId: player.sittingOn, playerId: null });
    }

    const leaveNotice = {
      type: 'system',
      id: 'sys_' + Date.now() + '_' + id,
      text: `${player.name} left YoruMachi.`,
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

    // Serve shared world data cleanly at /js/world-data.js
    if (urlPath === '/js/world-data.js') {
      const worldPath = path.join(LIB_DIR, 'world-data.js');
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
      }
    });

    ws.on('close', () => removePlayer(ws));
    ws.on('error', () => removePlayer(ws));
  });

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
    occupiedSeats,
    PROXIMITY_RADIUS,
    close: () => {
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
    console.log(`YoruMachi Japanese City Chat Game running at http://localhost:${port}`);
  });
}

module.exports = {
  createGameServer,
  PROXIMITY_RADIUS
};
