(function () {
  const {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    ZONES,
    BUILDINGS,
    INTERACTABLES,
    TREES,
    getZoneAt,
    resolveCollisions
  } = window.WorldData;

  const {
    drawGround,
    drawBuilding,
    drawToriiGate,
    drawInteractable,
    drawTree,
    drawOverheadLanterns,
    drawTrainOverpass,
    drawSakuraPetals,
    drawAmbientTint
  } = window.WorldRenderer;

  const { drawCharacter, drawSpeechAndEmotes } = window.CharacterRenderer;

  // DOM Elements
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const previewCanvas = document.getElementById('previewCanvas');
  const previewCtx = previewCanvas.getContext('2d');
  const minimapCanvas = document.getElementById('minimapCanvas');
  const minimapCtx = minimapCanvas.getContext('2d');

  const joinOverlay = document.getElementById('joinOverlay');
  const joinForm = document.getElementById('joinForm');
  const nameInput = document.getElementById('nameInput');
  const outfitSelect = document.getElementById('outfitSelect');
  const hairSelect = document.getElementById('hairSelect');
  const accessorySelect = document.getElementById('accessorySelect');
  const statusInput = document.getElementById('statusInput');
  const hairColorInput = document.getElementById('hairColorInput');
  const accentColorInput = document.getElementById('accentColorInput');

  const topHud = document.getElementById('topHud');
  const bottomLeft = document.getElementById('bottomLeft');
  const minimapWrap = document.getElementById('minimapWrap');
  const chatPanel = document.getElementById('chatPanel');
  const zoneJpEl = document.getElementById('zoneJp');
  const zoneEnEl = document.getElementById('zoneEn');
  const onlineCountEl = document.getElementById('onlineCount');
  const landmarkSelect = document.getElementById('landmarkSelect');
  const themeToggle = document.getElementById('themeToggle');
  const soundToggle = document.getElementById('soundToggle');
  const citizensToggle = document.getElementById('citizensToggle');
  const citizensDrawer = document.getElementById('citizensDrawer');
  const closeCitizens = document.getElementById('closeCitizens');
  const citizensList = document.getElementById('citizensList');

  const playerCard = document.getElementById('playerCard');
  const cardPlayerName = document.getElementById('cardPlayerName');
  const cardPlayerMeta = document.getElementById('cardPlayerMeta');
  const closeCard = document.getElementById('closeCard');
  const cardWhisperBtn = document.getElementById('cardWhisperBtn');
  const cardWalkBtn = document.getElementById('cardWalkBtn');
  const cardWaveBtn = document.getElementById('cardWaveBtn');

  const chatMessages = document.getElementById('chatMessages');
  const chatForm = document.getElementById('chatForm');
  const chatInput = document.getElementById('chatInput');
  const whisperBanner = document.getElementById('whisperBanner');
  const whisperTargetName = document.getElementById('whisperTargetName');
  const clearWhisper = document.getElementById('clearWhisper');

  // Game State
  let ws = null;
  let selfId = null;
  let joined = false;
  let themeName = 'night';
  const themesOrder = ['night', 'sunset', 'day'];
  const themeLabels = { night: '🌙 Night', sunset: '🌇 Sunset', day: '🌸 Day' };

  const players = new Map(); // id -> player state
  const npcs = new Map(); // id -> npc state
  const occupiedSeats = new Map(); // seatId -> playerId
  const speechBubbles = new Map(); // entityId -> Array<{ text, createdAt, isWhisper }>
  const activeEmotes = new Map(); // entityId -> { emote, startedAt }
  const chatLog = []; // stored chat entries

  let activeChannel = 'nearby';
  let whisperTargetId = null;
  let selectedPlayerId = null;
  let walkTarget = null;
  let keys = new Set();
  let lastNetMoveSent = 0;
  let typingTimeout = null;
  let isTyping = false;

  const camera = { x: 0, y: 0 };

  const LANDMARK_COORDS = {
    station: { x: 520, y: 520 },
    yokocho: { x: 1320, y: 340 },
    shrine: { x: 330, y: 1185 },
    arcade: { x: 1450, y: 1170 }
  };

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Live preview rendering in join modal
  function renderPreview(now) {
    if (!joined) {
      previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
      // Subtle night backdrop
      const grad = previewCtx.createLinearGradient(0, 0, 0, previewCanvas.height);
      grad.addColorStop(0, '#1e1b4b');
      grad.addColorStop(1, '#0f172a');
      previewCtx.fillStyle = grad;
      previewCtx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);

      const previewChar = {
        id: 'preview',
        name: nameInput.value.trim() || 'Traveler',
        outfit: outfitSelect.value,
        hairStyle: hairSelect.value,
        hairColor: hairColorInput.value,
        accentColor: accentColorInput.value,
        accessory: accessorySelect.value,
        status: statusInput.value.trim(),
        x: previewCanvas.width / 2,
        y: previewCanvas.height / 2 + 12,
        dir: 'down',
        moving: true
      };
      drawCharacter(previewCtx, previewChar, now / 1000, true, false);
    }
    requestAnimationFrame(renderPreview);
  }
  requestAnimationFrame(renderPreview);

  function connectAndJoin(profile) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}`;
    ws = new WebSocket(wsUrl);

    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({ type: 'join', ...profile }));
    });

    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      handleServerMessage(msg);
    });

    ws.addEventListener('close', () => {
      if (joined) {
        appendSystemMessage('Disconnected from YoruMachi server. Refresh to reconnect.');
      }
    });
  }

  function sendPacket(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function handleServerMessage(msg) {
    switch (msg.type) {
      case 'welcome': {
        selfId = msg.selfId;
        players.clear();
        npcs.clear();
        occupiedSeats.clear();

        for (const p of msg.players) {
          players.set(p.id, {
            ...p,
            targetX: p.x,
            targetY: p.y,
            moving: false
          });
        }
        for (const n of msg.npcs || []) {
          npcs.set(n.id, n);
        }
        for (const [seatId, pid] of Object.entries(msg.occupiedSeats || {})) {
          occupiedSeats.set(seatId, pid);
        }

        joined = true;
        joinOverlay.classList.add('hidden');
        topHud.classList.remove('hidden');
        bottomLeft.classList.remove('hidden');
        minimapWrap.classList.remove('hidden');
        chatPanel.classList.remove('hidden');

        // Snap camera immediately to self
        const me = players.get(selfId);
        if (me) {
          camera.x =
            window.innerWidth >= WORLD_WIDTH
              ? -(window.innerWidth - WORLD_WIDTH) / 2
              : Math.max(0, Math.min(WORLD_WIDTH - window.innerWidth, me.x - window.innerWidth / 2));
          camera.y =
            window.innerHeight >= WORLD_HEIGHT
              ? -(window.innerHeight - WORLD_HEIGHT) / 2
              : Math.max(0, Math.min(WORLD_HEIGHT - window.innerHeight, me.y - window.innerHeight / 2));
        }

        if (Array.isArray(msg.history)) {
          for (const entry of msg.history) {
            if (entry.type === 'system') appendSystemMessage(entry.text, entry.timestamp);
            else if (entry.type === 'chat') recordChatMessage(entry, false);
          }
        }
        appendSystemMessage('Welcome to YoruMachi! Walk with WASD or click, and press Enter to chat.');
        refreshCitizensUI();
        break;
      }

      case 'player_joined': {
        const p = msg.player;
        players.set(p.id, { ...p, targetX: p.x, targetY: p.y, moving: false });
        refreshCitizensUI();
        break;
      }

      case 'player_left': {
        players.delete(msg.id);
        speechBubbles.delete(msg.id);
        activeEmotes.delete(msg.id);
        if (selectedPlayerId === msg.id) {
          selectedPlayerId = null;
          playerCard.classList.add('hidden');
        }
        if (whisperTargetId === msg.id) {
          clearWhisperTarget();
        }
        refreshCitizensUI();
        break;
      }

      case 'player_moved': {
        const p = players.get(msg.id);
        if (!p) return;
        p.targetX = msg.x;
        p.targetY = msg.y;
        p.dir = msg.dir;
        p.moving = Boolean(msg.moving);
        p.sittingOn = msg.sittingOn || null;
        if (p.sittingOn) {
          p.x = msg.x;
          p.y = msg.y;
        }
        break;
      }

      case 'player_typing': {
        const p = players.get(msg.id);
        if (p) p.typing = Boolean(msg.typing);
        break;
      }

      case 'player_emote': {
        activeEmotes.set(msg.id, { emote: msg.emote, startedAt: performance.now() });
        break;
      }

      case 'player_item': {
        const p = players.get(msg.id);
        if (p) p.itemBadge = msg.itemBadge;
        break;
      }

      case 'player_status': {
        const p = players.get(msg.id);
        if (p) p.status = msg.status;
        break;
      }

      case 'seat_update': {
        if (msg.playerId) occupiedSeats.set(msg.seatId, msg.playerId);
        else occupiedSeats.delete(msg.seatId);
        break;
      }

      case 'chat': {
        recordChatMessage(msg, true);
        break;
      }

      case 'system': {
        appendSystemMessage(msg.text, msg.timestamp);
        if (msg.text.includes('Omikuji')) window.GameAudio.playShrineBell();
        else if (msg.text.includes('vending machine')) window.GameAudio.playVending();
        break;
      }
    }
  }

  function addSpeechBubble(entityId, text, isWhisper) {
    const arr = speechBubbles.get(entityId) || [];
    arr.push({ text, createdAt: performance.now(), isWhisper });
    if (arr.length > 3) arr.shift();
    speechBubbles.set(entityId, arr);
  }

  function recordChatMessage(msg, withEffects) {
    chatLog.push(msg);
    if (chatLog.length > 100) chatLog.shift();

    if (withEffects) {
      addSpeechBubble(msg.senderId, msg.text, msg.channel === 'whisper');
      if (msg.senderId !== selfId) {
        window.GameAudio.playChatPop(msg.channel === 'whisper');
      }
    }
    renderChatMessages();
  }

  function appendSystemMessage(text, timestamp = Date.now()) {
    chatLog.push({ type: 'system', text, timestamp });
    if (chatLog.length > 100) chatLog.shift();
    renderChatMessages();
  }

  function renderChatMessages() {
    chatMessages.innerHTML = '';
    const filtered = chatLog.filter((m) => {
      if (m.type === 'system') return true;
      if (activeChannel === 'whisper') return m.channel === 'whisper';
      if (activeChannel === 'all') return m.channel === 'all' || m.channel === 'whisper';
      return m.channel === 'nearby' || m.channel === 'whisper';
    });

    for (const m of filtered) {
      const div = document.createElement('div');
      if (m.type === 'system') {
        div.className = 'chat-msg system';
        div.textContent = m.text;
      } else if (m.channel === 'whisper') {
        div.className = 'chat-msg whisper';
        const label = document.createElement('span');
        label.className = 'chat-sender';
        label.style.color = '#d8b4fe';
        const direction =
          m.senderId === selfId ? `To ${m.targetName}` : `From ${m.senderName}`;
        label.textContent = `[Whisper ${direction}]: `;
        label.addEventListener('click', () => {
          const target = m.senderId === selfId ? m.targetId : m.senderId;
          if (target && target !== selfId) openWhisperWith(target);
        });
        div.appendChild(label);
        div.appendChild(document.createTextNode(m.text));
      } else {
        div.className = 'chat-msg';
        const sender = document.createElement('span');
        sender.className = 'chat-sender';
        sender.style.color = m.senderAccent || '#f472b6';
        sender.textContent = m.senderName;
        if (m.senderId !== selfId && !m.isNpc) {
          sender.addEventListener('click', () => selectPlayer(m.senderId));
        }
        div.appendChild(sender);

        const tag = document.createElement('span');
        tag.className = 'chat-tag';
        tag.textContent = m.channel === 'all' ? ' [District]' : '';
        div.appendChild(tag);

        div.appendChild(document.createTextNode(': ' + m.text));
      }
      chatMessages.appendChild(div);
    }
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function refreshCitizensUI() {
    onlineCountEl.textContent = String(players.size);
    citizensList.innerHTML = '';

    const sorted = Array.from(players.values()).sort((a, b) => {
      if (a.id === selfId) return -1;
      if (b.id === selfId) return 1;
      return a.name.localeCompare(b.name);
    });

    for (const p of sorted) {
      const item = document.createElement('div');
      item.className = 'citizen-item';

      const left = document.createElement('span');
      const swatch = document.createElement('span');
      swatch.className = 'citizen-swatch';
      swatch.style.background = p.accentColor || '#f472b6';
      left.appendChild(swatch);
      left.appendChild(document.createTextNode(p.id === selfId ? `${p.name} (You)` : p.name));

      const right = document.createElement('span');
      right.style.fontSize = '11px';
      right.style.color = '#94a3b8';
      right.textContent = getZoneAt(p.x, p.y).name.split(' ')[0];

      item.appendChild(left);
      item.appendChild(right);

      if (p.id !== selfId) {
        item.addEventListener('click', () => {
          selectPlayer(p.id);
          citizensDrawer.classList.add('hidden');
        });
      }
      citizensList.appendChild(item);
    }
  }

  function selectPlayer(id) {
    const p = players.get(id);
    if (!p || id === selfId) return;
    selectedPlayerId = id;
    cardPlayerName.textContent = p.name;
    const zone = getZoneAt(p.x, p.y);
    cardPlayerMeta.textContent = `${zone.name}${p.status ? ' • ' + p.status : ''}`;
    playerCard.classList.remove('hidden');
  }

  function openWhisperWith(id) {
    const p = players.get(id);
    if (!p) return;
    whisperTargetId = id;
    activeChannel = 'whisper';
    updateChannelTabs();
    whisperTargetName.textContent = p.name;
    whisperBanner.classList.remove('hidden');
    chatInput.placeholder = `Whisper privately to ${p.name}...`;
    chatInput.focus();
  }

  function clearWhisperTarget() {
    whisperTargetId = null;
    whisperBanner.classList.add('hidden');
    if (activeChannel === 'whisper') {
      activeChannel = 'nearby';
      updateChannelTabs();
    }
    chatInput.placeholder = 'Say hi nearby... (or /w @name msg)';
  }

  function updateChannelTabs() {
    document.querySelectorAll('.chat-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.channel === activeChannel);
    });
    renderChatMessages();
  }

  function getNearestInteractable(me) {
    if (!me) return null;
    let best = null;
    let bestDist = 80;
    for (const spot of INTERACTABLES) {
      const d = Math.hypot(me.x - spot.x, me.y - spot.y);
      if (d < bestDist) {
        bestDist = d;
        best = spot;
      }
    }
    return best;
  }

  // Event Listeners
  joinForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const profile = {
      name: nameInput.value.trim() || 'Traveler',
      outfit: outfitSelect.value,
      hairStyle: hairSelect.value,
      hairColor: hairColorInput.value,
      accentColor: accentColorInput.value,
      accessory: accessorySelect.value,
      status: statusInput.value.trim()
    };
    connectAndJoin(profile);
  });

  document.querySelectorAll('.chat-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      activeChannel = tab.dataset.channel;
      if (activeChannel === 'whisper' && !whisperTargetId) {
        const firstOther = Array.from(players.values()).find((p) => p.id !== selfId);
        if (firstOther) {
          openWhisperWith(firstOther.id);
          return;
        }
      }
      if (activeChannel !== 'whisper') {
        whisperBanner.classList.add('hidden');
        chatInput.placeholder =
          activeChannel === 'all'
            ? 'Chat with everyone in YoruMachi...'
            : 'Say hi nearby... (or /w @name msg)';
      }
      updateChannelTabs();
    });
  });

  clearWhisper.addEventListener('click', clearWhisperTarget);

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;

    sendPacket({
      type: 'chat',
      channel: activeChannel,
      targetId: activeChannel === 'whisper' ? whisperTargetId : null,
      text
    });

    chatInput.value = '';
    if (isTyping) {
      isTyping = false;
      sendPacket({ type: 'typing', typing: false });
    }
  });

  chatInput.addEventListener('input', () => {
    const hasText = chatInput.value.trim().length > 0;
    if (hasText && !isTyping) {
      isTyping = true;
      sendPacket({ type: 'typing', typing: true });
    }
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      if (isTyping) {
        isTyping = false;
        sendPacket({ type: 'typing', typing: false });
      }
    }, 1500);
  });

  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sendPacket({ type: 'emote', emote: btn.dataset.emote });
    });
  });

  themeToggle.addEventListener('click', () => {
    const idx = themesOrder.indexOf(themeName);
    themeName = themesOrder[(idx + 1) % themesOrder.length];
    themeToggle.textContent = themeLabels[themeName];
  });

  soundToggle.addEventListener('click', () => {
    const next = !window.GameAudio.isEnabled();
    window.GameAudio.setEnabled(next);
    soundToggle.textContent = next ? '🔊 Sound' : '🔇 Sound';
  });

  citizensToggle.addEventListener('click', () => {
    citizensDrawer.classList.toggle('hidden');
  });

  closeCitizens.addEventListener('click', () => {
    citizensDrawer.classList.add('hidden');
  });

  closeCard.addEventListener('click', () => {
    selectedPlayerId = null;
    playerCard.classList.add('hidden');
  });

  cardWhisperBtn.addEventListener('click', () => {
    if (selectedPlayerId) openWhisperWith(selectedPlayerId);
  });

  cardWalkBtn.addEventListener('click', () => {
    const p = players.get(selectedPlayerId);
    if (p) {
      walkTarget = { x: p.x + 36, y: p.y + 10 };
    }
  });

  cardWaveBtn.addEventListener('click', () => {
    sendPacket({ type: 'emote', emote: 'wave' });
  });

  landmarkSelect.addEventListener('change', () => {
    const district = landmarkSelect.value;
    const dest = LANDMARK_COORDS[district];
    const me = players.get(selfId);
    if (dest && me) {
      const resolved = resolveCollisions(dest.x, dest.y);
      me.x = resolved.x;
      me.y = resolved.y;
      me.sittingOn = null;
      walkTarget = null;
      sendPacket({ type: 'teleport', district });
    }
    landmarkSelect.value = '';
  });

  window.addEventListener('keydown', (e) => {
    if (!joined) return;
    const activeEl = document.activeElement;
    const typingInInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT');

    if (e.key === 'Enter' && !typingInInput) {
      e.preventDefault();
      chatInput.focus();
      return;
    }

    if (e.key === 'Escape') {
      if (typingInInput) activeEl.blur();
      citizensDrawer.classList.add('hidden');
      playerCard.classList.add('hidden');
      return;
    }

    if (typingInInput) return;

    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      keys.add(k);
      walkTarget = null;
    }

    if (k === 'e') {
      const me = players.get(selfId);
      const spot = getNearestInteractable(me);
      if (spot) {
        sendPacket({ type: 'interact', targetId: spot.id });
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
  });

  canvas.addEventListener('click', (e) => {
    if (!joined) return;
    const rect = canvas.getBoundingClientRect();
    const worldX = e.clientX - rect.left + camera.x;
    const worldY = e.clientY - rect.top + camera.y;

    // Check if clicked another player
    for (const [id, p] of players) {
      if (id === selfId) continue;
      if (Math.hypot(worldX - p.x, worldY - (p.y - 10)) < 26) {
        selectPlayer(id);
        return;
      }
    }

    // Check if clicked near an interactable while close enough
    const me = players.get(selfId);
    for (const spot of INTERACTABLES) {
      if (Math.hypot(worldX - spot.x, worldY - spot.y) < 26) {
        if (me && Math.hypot(me.x - spot.x, me.y - spot.y) < 90) {
          sendPacket({ type: 'interact', targetId: spot.id });
          return;
        }
      }
    }

    // Otherwise walk to clicked world coordinate
    walkTarget = resolveCollisions(worldX, worldY);
  });

  // Main Game Loop
  let lastFrame = performance.now();

  function update(dt, nowMs) {
    if (!joined) return;
    const me = players.get(selfId);
    if (!me) return;

    let vx = 0;
    let vy = 0;
    if (keys.has('w') || keys.has('arrowup')) vy -= 1;
    if (keys.has('s') || keys.has('arrowdown')) vy += 1;
    if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
    if (keys.has('d') || keys.has('arrowright')) vx += 1;

    const sprinting = keys.has('shift');
    const speed = sprinting ? 265 : 185;
    let isMoving = false;

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
      isMoving = true;
    } else if (walkTarget) {
      const dx = walkTarget.x - me.x;
      const dy = walkTarget.y - me.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        vx = dx / dist;
        vy = dy / dist;
        isMoving = true;
      } else {
        walkTarget = null;
      }
    }

    if (isMoving) {
      me.sittingOn = null;
      const next = resolveCollisions(me.x + vx * speed * dt, me.y + vy * speed * dt);
      me.x = next.x;
      me.y = next.y;

      if (Math.abs(vx) > Math.abs(vy)) {
        me.dir = vx > 0 ? 'right' : 'left';
      } else {
        me.dir = vy > 0 ? 'down' : 'up';
      }
      me.moving = true;

      if (nowMs - lastNetMoveSent > 48) {
        lastNetMoveSent = nowMs;
        sendPacket({ type: 'move', x: me.x, y: me.y, dir: me.dir, moving: true });
      }
    } else if (me.moving) {
      me.moving = false;
      sendPacket({ type: 'move', x: me.x, y: me.y, dir: me.dir, moving: false });
    }

    // Interpolate remote players
    for (const [id, p] of players) {
      if (id === selfId) continue;
      const lerp = Math.min(1, dt * 14);
      p.x += (p.targetX - p.x) * lerp;
      p.y += (p.targetY - p.y) * lerp;
      if (Math.hypot(p.targetX - p.x, p.targetY - p.y) < 1.2) {
        p.moving = false;
      }
    }

    // Smooth camera
    const targetCamX =
      window.innerWidth >= WORLD_WIDTH
        ? -(window.innerWidth - WORLD_WIDTH) / 2
        : Math.max(0, Math.min(WORLD_WIDTH - window.innerWidth, me.x - window.innerWidth / 2));
    const targetCamY =
      window.innerHeight >= WORLD_HEIGHT
        ? -(window.innerHeight - WORLD_HEIGHT) / 2
        : Math.max(0, Math.min(WORLD_HEIGHT - window.innerHeight, me.y - window.innerHeight / 2));
    camera.x += (targetCamX - camera.x) * Math.min(1, dt * 8);
    camera.y += (targetCamY - camera.y) * Math.min(1, dt * 8);

    // Update HUD zone badge
    const zone = getZoneAt(me.x, me.y);
    zoneJpEl.textContent = zone.jp;
    zoneEnEl.textContent = zone.name;
  }

  function render(dt, nowMs) {
    const timeSec = nowMs / 1000;
    const w = window.innerWidth;
    const h = window.innerHeight;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(-camera.x, -camera.y);

    drawGround(ctx, timeSec, themeName);

    // Walk target pulse indicator
    if (walkTarget) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(walkTarget.x, walkTarget.y, 12 + Math.sin(timeSec * 8) * 3, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    const me = players.get(selfId);
    const nearestSpot = getNearestInteractable(me);

    // Collect Y-sorted renderables
    const renderList = [];

    for (const b of BUILDINGS) {
      renderList.push({
        sortY: b.type === 'pond' ? b.y : b.y + b.h,
        draw: () => drawBuilding(ctx, b, timeSec, themeName)
      });
    }

    renderList.push({
      sortY: 1140,
      draw: () => drawToriiGate(ctx)
    });

    for (const spot of INTERACTABLES) {
      renderList.push({
        sortY: spot.y,
        draw: () =>
          drawInteractable(
            ctx,
            spot,
            occupiedSeats.has(spot.id),
            nearestSpot && nearestSpot.id === spot.id,
            timeSec
          )
      });
    }

    for (const t of TREES) {
      renderList.push({
        sortY: t.y + 12,
        draw: () => drawTree(ctx, t, timeSec)
      });
    }

    for (const [, npc] of npcs) {
      renderList.push({
        sortY: npc.y + 12,
        draw: () => drawCharacter(ctx, npc, timeSec, false, false)
      });
    }

    for (const [id, p] of players) {
      renderList.push({
        sortY: p.y + 12,
        draw: () => drawCharacter(ctx, p, timeSec, id === selfId, id === selectedPlayerId)
      });
    }

    renderList.sort((a, b) => a.sortY - b.sortY);
    for (const item of renderList) {
      item.draw();
    }

    drawOverheadLanterns(ctx, timeSec, themeName);
    drawTrainOverpass(ctx, timeSec);
    drawSakuraPetals(ctx, dt, timeSec);
    drawAmbientTint(ctx, themeName);

    // Draw speech bubbles and emotes above everything
    for (const [, npc] of npcs) {
      drawSpeechAndEmotes(ctx, npc, speechBubbles.get(npc.id), activeEmotes.get(npc.id), nowMs);
    }
    for (const [id, p] of players) {
      drawSpeechAndEmotes(ctx, p, speechBubbles.get(id), activeEmotes.get(id), nowMs);
    }

    ctx.restore();

    if (joined) {
      renderMinimap();
    }
  }

  function renderMinimap() {
    const mw = minimapCanvas.width;
    const mh = minimapCanvas.height;
    const sx = mw / WORLD_WIDTH;
    const sy = mh / WORLD_HEIGHT;

    minimapCtx.fillStyle = '#0f172a';
    minimapCtx.fillRect(0, 0, mw, mh);

    // Zone tints
    const zoneColors = [
      'rgba(56, 189, 248, 0.12)',
      'rgba(251, 113, 133, 0.12)',
      'rgba(52, 211, 153, 0.12)',
      'rgba(168, 85, 247, 0.12)'
    ];
    ZONES.forEach((z, idx) => {
      minimapCtx.fillStyle = zoneColors[idx % zoneColors.length];
      minimapCtx.fillRect(z.x * sx, z.y * sy, z.w * sx, z.h * sy);
    });

    // Buildings
    minimapCtx.fillStyle = 'rgba(148, 163, 184, 0.45)';
    for (const b of BUILDINGS) {
      minimapCtx.fillRect(b.x * sx, b.y * sy, b.w * sx, b.h * sy);
    }

    // NPCs
    minimapCtx.fillStyle = '#fbbf24';
    for (const [, npc] of npcs) {
      minimapCtx.fillRect(npc.x * sx - 1.5, npc.y * sy - 1.5, 3, 3);
    }

    // Players
    for (const [id, p] of players) {
      minimapCtx.fillStyle = id === selfId ? '#f472b6' : '#38bdf8';
      minimapCtx.beginPath();
      minimapCtx.arc(p.x * sx, p.y * sy, id === selfId ? 3.5 : 2.5, 0, Math.PI * 2);
      minimapCtx.fill();
    }

    // Viewport box
    minimapCtx.strokeStyle = 'rgba(255,255,255,0.4)';
    minimapCtx.lineWidth = 1;
    minimapCtx.strokeRect(
      camera.x * sx,
      camera.y * sy,
      window.innerWidth * sx,
      window.innerHeight * sy
    );
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    update(dt, now);
    render(dt, now);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
