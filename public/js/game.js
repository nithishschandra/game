(function () {
  const {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    CITY_RULES,
    ZONES,
    STREETS,
    BUILDINGS,
    PLAYGROUNDS,
    INTERACTABLES,
    TREES,
    getZoneAt,
    getTrafficState,
    resolveCollisions
  } = window.WorldData;

  const {
    getThemeEnv,
    getGroundHeight,
    drawWorld,
    triggerExteriorDoorSwing,
    drawInteractablePromptOverlay
  } = window.WorldRenderer;

  const {
    drawCharacter,
    drawCharacterOverlay,
    triggerCharacterGesture,
    pruneStaleCharacters
  } = window.CharacterRenderer;

  // DOM Elements
  const canvas = document.getElementById('gameCanvas');
  const gl3d = window.GL3D.createEngine(canvas);
  const overlayCanvas = document.getElementById('overlayCanvas');
  const overlayCtx = overlayCanvas.getContext('2d');
  const previewCanvas = document.getElementById('previewCanvas');
  const previewGL = window.GL3D.createEngine(previewCanvas, { isPreview: true });
  const minimapCanvas = document.getElementById('minimapCanvas');
  const minimapCtx = minimapCanvas.getContext('2d');

  const joinOverlay = document.getElementById('joinOverlay');
  const joinForm = document.getElementById('joinForm');
  const nameInput = document.getElementById('nameInput');
  const characterTypeSelect = document.getElementById('characterTypeSelect');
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
  const vehicleSelect = document.getElementById('vehicleSelect');
  const landmarkSelect = document.getElementById('landmarkSelect');
  const themeToggle = document.getElementById('themeToggle');
  const soundToggle = document.getElementById('soundToggle');
  const citizensToggle = document.getElementById('citizensToggle');
  const citizensDrawer = document.getElementById('citizensDrawer');
  const closeCitizens = document.getElementById('closeCitizens');
  const citizensList = document.getElementById('citizensList');
  const rulesToggle = document.getElementById('rulesToggle');
  const rulesDrawer = document.getElementById('rulesDrawer');
  const closeRules = document.getElementById('closeRules');
  const rulesContent = document.getElementById('rulesContent');
  const ruleToast = document.getElementById('ruleToast');
  const signalBadge = document.getElementById('signalBadge');
  const civicScoreBadge = document.getElementById('civicScoreBadge');
  const speedBadge = document.getElementById('speedBadge');
  const roadLimitBadge = document.getElementById('roadLimitBadge');
  const wantedStarsBadge = document.getElementById('wantedStarsBadge');
  const finesBadge = document.getElementById('finesBadge');
  const vehHpBadge = document.getElementById('vehHpBadge');
  const payFinesBtn = document.getElementById('payFinesBtn');
  const repairVehBtn = document.getElementById('repairVehBtn');
  const policeNoticeBanner = document.getElementById('policeNoticeBanner');
  const policeNoticeTitle = document.getElementById('policeNoticeTitle');
  const policeNoticeMsg = document.getElementById('policeNoticeMsg');
  const arrestModal = document.getElementById('arrestModal');
  const storeBasketBtn = document.getElementById('storeBasketBtn');
  const storeBasketCount = document.getElementById('storeBasketCount');
  const storeModal = document.getElementById('storeModal');
  const storeModalTitle = document.getElementById('storeModalTitle');
  const storeModalSubtitle = document.getElementById('storeModalSubtitle');
  const storeWalletBadge = document.getElementById('storeWalletBadge');
  const closeStoreModal = document.getElementById('closeStoreModal');
  const storeCatalogLabel = document.getElementById('storeCatalogLabel');
  const storeCatalogList = document.getElementById('storeCatalogList');
  const storeBasketList = document.getElementById('storeBasketList');
  const storeReceiptBox = document.getElementById('storeReceiptBox');
  const storeStatusNote = document.getElementById('storeStatusNote');
  const storeBasketTotal = document.getElementById('storeBasketTotal');
  const storePayBtn = document.getElementById('storePayBtn');
  const arrestOfficerTitle = document.getElementById('arrestOfficerTitle');
  const arrestDetails = document.getElementById('arrestDetails');
  const arrestTimerEl = document.getElementById('arrestTimer');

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
  const accidents = new Map(); // accidentId -> accident payload
  const doorStates = Object.create(null); // doorId -> boolean
  const chatLog = []; // stored chat entries
  let storeBasket = [];
  let activeStoreDeptKey = 'gf_sarees';
  let storeCanCheckout = false;
  let storeCheckoutBusy = false;

  let activeChannel = 'nearby';
  let whisperTargetId = null;
  let selectedPlayerId = null;
  let walkTarget = null;
  let keys = new Set();
  let lastNetMoveSent = 0;
  let typingTimeout = null;
  let isTyping = false;
  let civicScore = 100;
  let cityRules = CITY_RULES || [];
  let trafficConfig = window.WorldData.TRAFFIC_CONFIG || null;
  let ruleToastTimer = null;
  let policeNoticeTimer = null;
  let arrestUntilMs = 0;
  let lastTelemetry = {
    speedKmh: 0,
    speedLimitKmh: 50,
    wantedLevel: 0,
    finesOwed: 0,
    walletYen: 25000,
    vehicleHealth: 100,
    vehicleMaxHealth: 100,
    vehicleDamage: {}
  };

  const camera = { x: 580, y: 540, elev: 2.5, zoom: 1.0, orbitYaw: 0.0, orbitPitch: 0.0 };
  let isDraggingOrbit = false;
  let lastDragX = 0;
  let lastDragY = 0;

  const LANDMARK_COORDS = {
    station: { x: 520, y: 520 },
    yokocho: { x: 1320, y: 340 },
    shrine: { x: 330, y: 1185 },
    arcade: { x: 1450, y: 1170 },
    anna_arch: { x: 5840, y: 730 },
    anna_tower: { x: 6454, y: 515 },
    napier_bridge: { x: 1095, y: 4650 },
    airport: { x: 3000, y: 4840 }
  };

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    overlayCanvas.width = Math.floor(window.innerWidth * dpr);
    overlayCanvas.height = Math.floor(window.innerHeight * dpr);
    overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Live 3D preview studio pedestal
  let previewPedestalRing = null;
  if (previewGL && previewGL.THREE) {
    const T = previewGL.THREE;
    const ped = new T.Mesh(
      new T.CylinderGeometry(18, 19, 4, 24),
      new T.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.45 })
    );
    ped.position.set(0, -2, 0);
    previewGL.worldRoot.add(ped);

    previewPedestalRing = new T.Mesh(
      new T.RingGeometry(16, 18.2, 32),
      new T.MeshBasicMaterial({ color: 0xf472b6, side: T.DoubleSide })
    );
    previewPedestalRing.rotation.x = -Math.PI / 2;
    previewPedestalRing.position.set(0, 0.15, 0);
    previewGL.worldRoot.add(previewPedestalRing);
  }

  let lastPreviewNow = performance.now();
  let lastPreviewDraw = 0;
  function renderPreview(now) {
    if (joined) return; // Stop preview render loop once entered city
    if (now - lastPreviewDraw >= 32) {
      const dt = Math.min(0.05, (now - lastPreviewNow) / 1000);
      lastPreviewNow = now;
      lastPreviewDraw = now;
      if (previewGL) {
        const timeSec = now / 1000;
        const previewEnv = {
          skyTop: [0.09, 0.08, 0.22],
          skyHorizon: [0.16, 0.14, 0.34],
          fogColor: [0.12, 0.11, 0.27],
          fogNear: 200,
          fogFar: 600,
          lightDir: [0.45, 0.78, 0.55],
          lightColor: [0.95, 0.92, 1.0],
          skyAmbient: [0.55, 0.52, 0.75],
          groundAmbient: [0.28, 0.25, 0.40],
          hemiIntensity: 1.25,
          dirIntensity: 2.0
        };
        previewGL.beginFrame(
          previewCanvas.clientWidth || previewCanvas.width,
          previewCanvas.clientHeight || previewCanvas.height,
          [0, 27, 74],
          [0, 21, 0],
          38,
          previewEnv
        );

        if (previewPedestalRing) {
          previewPedestalRing.material.color.set(accentColorInput.value || '#f472b6');
        }

        const [selGender, selAge] = (characterTypeSelect ? characterTypeSelect.value : 'female_adult').split('_');
        const previewChar = {
          id: 'preview',
          name: nameInput.value.trim() || 'Traveler',
          gender: selGender || 'female',
          ageGroup: selAge || 'adult',
          outfit: outfitSelect.value,
          hairStyle: hairSelect.value,
          hairColor: hairColorInput.value,
          accentColor: accentColorInput.value,
          accessory: accessorySelect.value,
          status: statusInput.value.trim(),
          x: 0,
          y: 0,
          dir: 'down',
          moving: false
        };
        drawCharacter(previewGL, previewChar, timeSec, false, false, {
          dt,
          isPreview: true,
          groundY: 0,
          worldX: 0,
          worldZ: 0,
          yawOverride: Math.sin(timeSec * 0.75) * 0.52,
          hideRings: true
        });
        previewGL.render();
      }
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
        appendSystemMessage('Disconnected from Namma Nadu server. Refresh to reconnect.');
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
          npcs.set(n.id, {
            ...n,
            targetX: n.x,
            targetY: n.y
          });
        }
        if (typeof msg.civicScore === 'number') {
          civicScore = msg.civicScore;
        }
        if (Array.isArray(msg.rules)) {
          cityRules = msg.rules;
        }
        if (msg.trafficConfig) {
          trafficConfig = msg.trafficConfig;
        }
        accidents.clear();
        for (const k of Object.keys(doorStates)) delete doorStates[k];
        for (const [dId, isOpen] of Object.entries(msg.doorStates || {})) {
          doorStates[dId] = Boolean(isOpen);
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

        // Snap 3D camera immediately to self
        const me = players.get(selfId);
        if (me) {
          camera.x = me.x;
          camera.y = me.y;
          lastTelemetry.wantedLevel = me.wantedLevel || 0;
          lastTelemetry.finesOwed = me.finesOwed || 0;
          lastTelemetry.walletYen = typeof me.walletYen === 'number' ? me.walletYen : 25000;
          lastTelemetry.vehicleHealth = typeof me.vehicleHealth === 'number' ? me.vehicleHealth : 100;
          lastTelemetry.vehicleMaxHealth = me.vehicleMaxHealth || 100;
          lastTelemetry.vehicleDamage = me.vehicleDamage || {};
        }
        storeBasket = Array.isArray(msg.storeBasket) ? msg.storeBasket : [];
        if (typeof msg.walletYen === 'number') lastTelemetry.walletYen = msg.walletYen;
        syncStoreBasketHud();

        if (Array.isArray(msg.history)) {
          for (const entry of msg.history) {
            if (entry.type === 'system') appendSystemMessage(entry.text, entry.timestamp);
            else if (entry.type === 'chat') recordChatMessage(entry, false);
          }
        }
        appendSystemMessage('Vanakkam! Welcome to Namma Nadu Tamil City. Walk with WASD or click, obey signals, and press [E] near doors & service users.');
        refreshCitizensUI();
        refreshRulesUI();
        updateTrafficHud();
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
        if (msg.id === selfId) {
          p.x = msg.x;
          p.y = msg.y;
          p.dir = msg.dir;
          p.sittingOn = msg.sittingOn || null;
          p.buildingId = msg.buildingId || null;
          p.floor = msg.floor || 0;
          p.roomId = msg.roomId || null;
          p.elevation = typeof msg.elevation === 'number' ? msg.elevation : 2.5;
          walkTarget = null;
          break;
        }
        p.targetX = msg.x;
        p.targetY = msg.y;
        p.dir = msg.dir;
        p.netMoving = Boolean(msg.moving);
        p.netSprinting = Boolean(msg.sprinting);
        p.moving = p.netMoving;
        p.sprinting = p.netSprinting;
        if (typeof msg.jumpY === 'number') p.jumpY = msg.jumpY;
        if (typeof msg.jumpVel === 'number') p.jumpVel = msg.jumpVel;
        p.sittingOn = msg.sittingOn || null;
        p.buildingId = msg.buildingId || null;
        p.floor = msg.floor || 0;
        p.roomId = msg.roomId || null;
        p.targetElevation = typeof msg.elevation === 'number' ? msg.elevation : 2.5;
        if (p.sittingOn) {
          p.x = msg.x;
          p.y = msg.y;
          p.elevation = p.targetElevation;
          p.jumpY = 0;
          p.jumpVel = 0;
        }
        break;
      }

      case 'door_state': {
        if (msg.doorId && msg.doorId.startsWith('ext:')) {
          triggerExteriorDoorSwing(gl3d, msg.buildingId);
        } else if (msg.doorId) {
          doorStates[msg.doorId] = Boolean(msg.open);
        }
        window.GameAudio.playChatPop(true);
        break;
      }

      case 'door_denied': {
        showRuleToast(`🔒 ${msg.message || 'Access Denied: This room is restricted.'}`, 'violation');
        window.GameAudio.playVending();
        break;
      }

      case 'building_pass': {
        const me = players.get(selfId);
        if (me && msg.buildingId) {
          me.buildingPasses = me.buildingPasses || {};
          me.buildingPasses[msg.buildingId] = true;
        }
        if (msg.message) showRuleToast(msg.message, 'reward');
        window.GameAudio.playChatPop(true);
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

      case 'player_vehicle': {
        const p = players.get(msg.id);
        if (p) {
          p.vehicle = msg.vehicle || 'none';
          if (msg.id === selfId && vehicleSelect) {
            vehicleSelect.value = p.vehicle;
          }
        }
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
        if (msg.text.includes('Thirukkural') || msg.text.includes('Omikuji')) window.GameAudio.playShrineBell();
        else if (msg.text.includes('vending machine') || msg.text.includes('kiosk')) window.GameAudio.playVending();
        break;
      }

      case 'npcs_sync': {
        for (const nUpdate of msg.npcs || []) {
          const npc = npcs.get(nUpdate.id);
          if (!npc) continue;
          npc.targetX = nUpdate.x;
          npc.targetY = nUpdate.y;
          npc.dir = nUpdate.dir;
          npc.moving = Boolean(nUpdate.moving);
          npc.aiState = nUpdate.aiState || npc.aiState;
          npc.sirensActive = Boolean(nUpdate.sirensActive);
          if (typeof nUpdate.floor === 'number') npc.floor = nUpdate.floor;
          if (typeof nUpdate.elevation === 'number') npc.elevation = nUpdate.elevation;
        }
        break;
      }

      case 'traffic_telemetry': {
        lastTelemetry = { ...lastTelemetry, ...msg };
        const me = players.get(selfId);
        if (me) {
          me.wantedLevel = msg.wantedLevel || 0;
          me.finesOwed = msg.finesOwed || 0;
          me.walletYen = msg.walletYen;
          me.vehicleHealth = msg.vehicleHealth;
          me.vehicleMaxHealth = msg.vehicleMaxHealth;
          me.vehicleDamage = msg.vehicleDamage || {};
          me.arrested = Boolean(msg.arrested);
        }
        updateTrafficHud();
        break;
      }

      case 'violation_event': {
        if (typeof msg.wantedLevel === 'number') lastTelemetry.wantedLevel = msg.wantedLevel;
        if (typeof msg.finesOwed === 'number') lastTelemetry.finesOwed = msg.finesOwed;
        const v = msg.violation || {};
        const fineText = v.fineAmount ? ` (₹${v.fineAmount})` : '';
        showRuleToast(`⚠️ ${msg.message}${fineText}`, 'violation');
        appendSystemMessage(`⚠️ TRAFFIC VIOLATION [${v.category || 'TRAFFIC'}]: ${msg.message}${fineText}`, msg.timestamp);
        window.GameAudio.playVending();
        updateTrafficHud();
        break;
      }

      case 'wanted_update': {
        const target = players.get(msg.id);
        if (target) {
          target.wantedLevel = msg.wantedLevel || 0;
        }
        if (msg.id === selfId) {
          lastTelemetry.wantedLevel = msg.wantedLevel || 0;
          if (typeof msg.finesOwed === 'number') lastTelemetry.finesOwed = msg.finesOwed;
          if (typeof msg.walletYen === 'number') lastTelemetry.walletYen = msg.walletYen;
          updateTrafficHud();
          if (msg.wantedLevel > (msg.prevLevel || 0)) {
            showPoliceNotice(`Wanted Level ★${msg.wantedLevel}`, `City Police alerted: ${msg.reason || 'Traffic offence'}`);
          } else if (msg.wantedLevel === 0 && (msg.prevLevel || 0) > 0) {
            showPoliceNotice('Wanted Cleared', msg.reason || 'No longer pursued by police', 3200);
          }
        }
        break;
      }

      case 'police_notice': {
        if (typeof msg.wantedLevel === 'number') lastTelemetry.wantedLevel = msg.wantedLevel;
        if (typeof msg.finesOwed === 'number') lastTelemetry.finesOwed = msg.finesOwed;
        if (typeof msg.walletYen === 'number') lastTelemetry.walletYen = msg.walletYen;
        const titleMap = {
          pull_over: `🚓 ${msg.officerName || 'City Police'} — PULL OVER`,
          pursuit: `🚨 POLICE PURSUIT — ${msg.officerName || 'Officer'}`,
          victim_clear: `🛡️ ${msg.officerName || 'Police Officer'}`,
          fine_settled: `💳 Fines Settled`,
          escaped: `🚓 Pursuit Evaded`,
          service_complete: `🔧 Auto Service Complete`
        };
        showPoliceNotice(titleMap[msg.kind] || '🚨 Police Notice', msg.message, 5200);
        appendSystemMessage(`[Police] ${msg.message}`, msg.timestamp);
        updateTrafficHud();
        break;
      }

      case 'accident_event': {
        const acc = msg.accident;
        if (acc && acc.accidentId) {
          accidents.set(acc.accidentId, acc);
          appendSystemMessage(
            `💥 ${acc.severity} ACCIDENT (${acc.impactSpeedKmh} km/h)${acc.responsibleName ? ` — Fault: ${acc.responsibleName}` : ''}`,
            acc.timestamp
          );
          showRuleToast(`💥 ${acc.severity} Vehicle Collision (${acc.impactSpeedKmh} km/h)`, 'violation');
        }
        break;
      }

      case 'accident_cleared': {
        if (msg.accidentId) accidents.delete(msg.accidentId);
        break;
      }

      case 'emergency_dispatch': {
        appendSystemMessage(`🚑 DISPATCH: ${msg.message}`, Date.now());
        showPoliceNotice('🚑 Emergency Medical Dispatch', msg.message, 4600);
        break;
      }

      case 'vehicle_damage': {
        const target = players.get(msg.id);
        if (target) {
          target.vehicleHealth = msg.health;
          target.vehicleMaxHealth = msg.maxHealth;
          target.vehicleDamage = msg.damage || {};
        }
        if (msg.id === selfId) {
          lastTelemetry.vehicleHealth = msg.health;
          lastTelemetry.vehicleMaxHealth = msg.maxHealth;
          lastTelemetry.vehicleDamage = msg.damage || {};
          updateTrafficHud();
        }
        break;
      }

      case 'arrest_state': {
        const targetId = msg.id || selfId;
        const target = players.get(targetId);
        if (target) target.arrested = Boolean(msg.arrested);
        if (targetId === selfId) {
          const me = players.get(selfId);
          if (me) me.arrested = Boolean(msg.arrested);
          if (typeof msg.walletYen === 'number') lastTelemetry.walletYen = msg.walletYen;
          if (msg.arrested) {
            walkTarget = null;
            arrestUntilMs = performance.now() + (msg.detentionMs || 5500);
            if (arrestOfficerTitle) arrestOfficerTitle.textContent = `Arrested by ${msg.officerName || 'City Police'}`;
            if (arrestDetails) arrestDetails.textContent = msg.message || 'Serving detention & clearing offences.';
            if (arrestModal) arrestModal.classList.remove('hidden');
            appendSystemMessage(`⛓️ ARRESTED: ${msg.message}`, Date.now());
          } else {
            arrestUntilMs = 0;
            if (arrestModal) arrestModal.classList.add('hidden');
            showPoliceNotice('Released from Custody', msg.message || 'Drive responsibly!', 4200);
            appendSystemMessage(`🔓 RELEASED: ${msg.message}`, Date.now());
          }
          updateTrafficHud();
        }
        break;
      }

      case 'rule_event': {
        if (typeof msg.civicScore === 'number') {
          civicScore = msg.civicScore;
        }
        const deltaText =
          msg.delta > 0 ? `+${msg.delta} pts` : msg.delta < 0 ? `${msg.delta} pts` : '';
        const prefix = msg.severity === 'violation' ? '🚨 REGULATION' : '✅ CIVIC BONUS';
        const fullText = `${prefix}: ${msg.message}${deltaText ? ` (${deltaText})` : ''}`;
        showRuleToast(fullText, msg.severity === 'violation' ? 'violation' : 'reward');
        appendSystemMessage(`${fullText} — ${msg.officerName || 'City Patrol'}`, msg.timestamp);
        if (msg.severity === 'violation') {
          window.GameAudio.playVending();
        } else {
          window.GameAudio.playChatPop(true);
        }
        refreshRulesUI();
        break;
      }

      case 'store_open_panel': {
        const nextBasket = msg.storeBasket || msg.basket;
        if (Array.isArray(nextBasket)) storeBasket = nextBasket;
        if (typeof msg.walletYen === 'number') lastTelemetry.walletYen = msg.walletYen;
        if (msg.deptKey) activeStoreDeptKey = msg.deptKey;
        storeCanCheckout = Boolean(msg.canCheckout);
        storeCheckoutBusy = false;
        if (storeReceiptBox) storeReceiptBox.classList.add('hidden');
        if (storeStatusNote) storeStatusNote.classList.add('hidden');
        window.GameAudio.playStoreChime();
        openStoreModal();
        break;
      }

      case 'store_basket_sync': {
        const nextBasket = msg.storeBasket || msg.basket;
        storeBasket = Array.isArray(nextBasket) ? nextBasket : [];
        if (typeof msg.walletYen === 'number') lastTelemetry.walletYen = msg.walletYen;
        syncStoreBasketHud();
        if (storeModal && !storeModal.classList.contains('hidden')) {
          renderStoreModal();
        }
        break;
      }

      case 'store_checkout_result': {
        storeCheckoutBusy = false;
        const nextBasket = msg.storeBasket || msg.basket;
        if (Array.isArray(nextBasket)) storeBasket = nextBasket;
        if (typeof msg.walletYen === 'number') lastTelemetry.walletYen = msg.walletYen;
        syncStoreBasketHud();
        updateTrafficHud();
        if (msg.ok) {
          window.GameAudio.playCashRegister();
          if (storeStatusNote) storeStatusNote.classList.add('hidden');
          const paidTotal = Number((msg.receipt && (msg.receipt.total ?? msg.receipt.totalYen)) || 0);
          if (storeReceiptBox) {
            const itemsSummary = (msg.receipt && Array.isArray(msg.receipt.items) ? msg.receipt.items : [])
              .map((it) => `${it.name} ×${it.qty} (₹${Number(it.subtotal ?? it.lineTotal ?? 0).toLocaleString('en-IN')})`)
              .join('<br>');
            storeReceiptBox.innerHTML =
              `<strong>✅ Paid ₹${paidTotal.toLocaleString('en-IN')} (${msg.receipt.orderId})</strong><br>` +
              itemsSummary +
              `<br><em>Remaining Wallet: ₹${Number(msg.walletYen || 0).toLocaleString('en-IN')}</em>`;
            storeReceiptBox.classList.remove('hidden');
          }
          showRuleToast(`🧾 Receipt ${msg.receipt.orderId}: Paid ₹${paidTotal.toLocaleString('en-IN')}`, 'reward');
        } else {
          window.GameAudio.playVending();
          if (storeStatusNote) {
            storeStatusNote.textContent = msg.reason || 'Could not process billing payment.';
            storeStatusNote.classList.remove('hidden');
          }
        }
        if (storeModal && !storeModal.classList.contains('hidden')) {
          renderStoreModal();
        }
        break;
      }
    }
  }

  function syncStoreBasketHud() {
    const count = storeBasket.reduce((sum, it) => sum + Number(it.qty || 1), 0);
    if (storeBasketCount) storeBasketCount.textContent = String(count);
    if (storeWalletBadge) {
      storeWalletBadge.textContent = `Wallet: ₹${Number(lastTelemetry.walletYen || 0).toLocaleString('en-IN')}`;
    }
  }

  function openStoreModal() {
    if (!storeModal) return;
    renderStoreModal();
    storeModal.classList.remove('hidden');
    walkTarget = null;
  }

  function renderStoreModal() {
    syncStoreBasketHud();
    const SS = window.SaravanaStores;
    if (!SS || !storeCatalogList || !storeBasketList) return;
    const me = players.get(selfId);
    const curFloor = me ? (me.floor || 0) : 0;

    let dept = SS.DEPARTMENTS[activeStoreDeptKey];
    if (!dept) {
      dept = Object.values(SS.DEPARTMENTS).find((d) => d.floor === curFloor) || SS.DEPARTMENTS.gf_sarees;
    }
    if (storeModalTitle) {
      storeModalTitle.textContent = storeCanCheckout
        ? 'Saravana Stores • Billing & Checkout Counter'
        : dept.title;
    }
    if (storeModalSubtitle) {
      storeModalSubtitle.textContent = storeCanCheckout
        ? 'Review your basket items and pay safely with your ₹ wallet'
        : dept.subtitle;
    }
    if (storeCatalogLabel) storeCatalogLabel.textContent = dept.title;

    storeCatalogList.innerHTML = '';
    for (const item of dept.items) {
      const card = document.createElement('div');
      card.className = 'store-item-card';
      const info = document.createElement('div');
      info.innerHTML = `<div class="store-item-name">${item.icon} ${item.name}</div><div class="store-item-desc">${item.desc}</div>`;
      const right = document.createElement('div');
      right.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;gap:5px;';
      const priceEl = document.createElement('div');
      priceEl.className = 'store-item-price';
      priceEl.textContent = `₹${item.price.toLocaleString('en-IN')}`;
      const addBtn = document.createElement('button');
      addBtn.className = 'mini-btn primary';
      addBtn.textContent = dept.isRestaurant ? '+ Order Dish' : '+ Add Basket';
      addBtn.addEventListener('click', () => {
        window.GameAudio.playBasketAdd();
        sendPacket({ type: 'store_basket_add', productId: item.id, qty: 1 });
      });
      right.append(priceEl, addBtn);
      card.append(info, right);
      storeCatalogList.appendChild(card);
    }

    storeBasketList.innerHTML = '';
    let total = 0;
    if (storeBasket.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'color:#94a3b8;font-size:12px;padding:8px 0;';
      empty.textContent = 'Your shopping basket is empty. Add items from any showroom department.';
      storeBasketList.appendChild(empty);
    } else {
      for (const entry of storeBasket) {
        const pId = entry.productId || entry.itemId;
        const lineTotal = Number(entry.price || 0) * Number(entry.qty || 1);
        total += lineTotal;
        const row = document.createElement('div');
        row.className = 'store-basket-row';
        const left = document.createElement('div');
        left.innerHTML = `<strong>${entry.name}</strong><div style="color:#94a3b8;font-size:11px;">₹${Number(entry.price || 0).toLocaleString('en-IN')} × ${entry.qty} = ₹${lineTotal.toLocaleString('en-IN')}</div>`;
        const ctrls = document.createElement('div');
        ctrls.className = 'store-qty-ctrl';
        const minus = document.createElement('button');
        minus.className = 'store-qty-btn';
        minus.textContent = '−';
        minus.addEventListener('click', () => sendPacket({ type: 'store_basket_update', productId: pId, qty: Number(entry.qty || 1) - 1 }));
        const qtySpan = document.createElement('span');
        qtySpan.textContent = String(entry.qty);
        const plus = document.createElement('button');
        plus.className = 'store-qty-btn';
        plus.textContent = '+';
        plus.addEventListener('click', () => sendPacket({ type: 'store_basket_update', productId: pId, qty: Number(entry.qty || 1) + 1 }));
        ctrls.append(minus, qtySpan, plus);
        row.append(left, ctrls);
        storeBasketList.appendChild(row);
      }
    }

    if (storeBasketTotal) storeBasketTotal.textContent = `₹${total.toLocaleString('en-IN')}`;
    if (storePayBtn) {
      storePayBtn.disabled = storeCheckoutBusy || storeBasket.length === 0 || !storeCanCheckout;
      storePayBtn.textContent = storeCheckoutBusy
        ? 'Processing Bill...'
        : storeBasket.length === 0
        ? 'Basket Empty'
        : !storeCanCheckout
        ? 'Walk to 💳 Billing Counter to Pay'
        : `Pay ₹${total.toLocaleString('en-IN')}`;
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
      const npcSender = msg.isNpc ? npcs.get(msg.senderId) : null;
      const gestureKind = npcSender
        ? (npcSender.roleType === 'police'
            ? 'salute'
            : (npcSender.roleType === 'vendor' || npcSender.roleType === 'market_vendor' || npcSender.roleType === 'chef')
            ? 'serve'
            : 'wave')
        : 'talk';
      triggerCharacterGesture(gl3d, msg.senderId, gestureKind, 2.2);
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

  function showRuleToast(text, kind) {
    ruleToast.textContent = text;
    ruleToast.className = `glass-panel ${kind}`;
    clearTimeout(ruleToastTimer);
    ruleToastTimer = setTimeout(() => {
      ruleToast.classList.add('hidden');
    }, 3800);
  }

  function refreshRulesUI() {
    if (!rulesContent) return;
    rulesContent.innerHTML = '';

    const statusCard = document.createElement('div');
    statusCard.className = 'rule-card';
    const tier = civicScore >= 90 ? 'Model Citizen' : civicScore >= 70 ? 'Good Standing' : 'Under Caution';
    statusCard.innerHTML = `<div class="rule-card-head"><span>Civic Standing</span><span>${civicScore}/100 (${tier})</span></div><div class="rule-desc">Follow traffic signals, use crosswalks, and walk calmly in Quiet Zones.</div>`;
    rulesContent.appendChild(statusCard);

    for (const r of cityRules) {
      const card = document.createElement('div');
      card.className = 'rule-card';
      card.innerHTML = `<div class="rule-card-head"><span>${r.code}: ${r.title} (${r.jp})</span><span class="rule-penalty">${r.penalty} pts</span></div><div class="rule-desc">${r.description}</div>`;
      rulesContent.appendChild(card);
    }

    const svcHeader = document.createElement('div');
    svcHeader.className = 'service-section-title';
    svcHeader.textContent = 'City Service Users On Duty';
    rulesContent.appendChild(svcHeader);

    for (const [, npc] of npcs) {
      if (!npc.id.startsWith('svc_')) continue;
      const row = document.createElement('div');
      row.className = 'service-item';
      const label = document.createElement('span');
      label.textContent = `${npc.name} • ${npc.role}`;
      const btn = document.createElement('button');
      btn.className = 'service-go-btn';
      btn.textContent = 'Walk To';
      btn.addEventListener('click', () => {
        walkTarget = resolveCollisions(npc.x + 28, npc.y + 24);
        rulesDrawer.classList.add('hidden');
      });
      row.appendChild(label);
      row.appendChild(btn);
      rulesContent.appendChild(row);
    }
  }

  function updateCivicHud() {
    if (!signalBadge || !civicScoreBadge) return;
    const traffic = getTrafficState(Date.now());
    const nsLabel = traffic.ns === 'green' ? 'WALK' : traffic.ns === 'yellow' ? 'WAIT' : 'STOP';
    signalBadge.textContent = `🚦 NS: ${nsLabel} (${traffic.phaseRemaining}s)`;
    signalBadge.className = `signal-badge ${traffic.ns}`;
    civicScoreBadge.textContent = `⚖️ ${civicScore} pts`;
  }

  function showPoliceNotice(title, message, durationMs = 4600) {
    if (!policeNoticeBanner || !policeNoticeTitle || !policeNoticeMsg) return;
    policeNoticeTitle.textContent = title;
    policeNoticeMsg.textContent = message;
    policeNoticeBanner.classList.remove('hidden');
    clearTimeout(policeNoticeTimer);
    policeNoticeTimer = setTimeout(() => {
      policeNoticeBanner.classList.add('hidden');
    }, durationMs);
  }

  function updateTrafficHud() {
    const me = players.get(selfId);
    const spd = Math.round(lastTelemetry.speedKmh || 0);
    const lim = Math.round(lastTelemetry.speedLimitKmh || 50);
    if (speedBadge) {
      speedBadge.innerHTML = `${spd} <small>km/h</small>`;
      if (spd > lim + 15) speedBadge.className = 'speed-badge over-limit';
      else if (spd > lim) speedBadge.className = 'speed-badge warning-limit';
      else speedBadge.className = 'speed-badge';
    }
    if (roadLimitBadge) {
      roadLimitBadge.textContent = String(lim);
    }
    const wanted = Number(lastTelemetry.wantedLevel || (me && me.wantedLevel) || 0);
    if (wantedStarsBadge) {
      wantedStarsBadge.textContent = '★'.repeat(wanted) + '☆'.repeat(Math.max(0, 5 - wanted));
      wantedStarsBadge.className = `wanted-badge ${wanted >= 3 ? 'high' : wanted > 0 ? 'active' : 'level-0'}`;
    }
    const fines = Number(lastTelemetry.finesOwed || (me && me.finesOwed) || 0);
    if (finesBadge && payFinesBtn) {
      finesBadge.textContent = `₹${fines.toLocaleString()}`;
      finesBadge.classList.toggle('hidden', fines <= 0);
      payFinesBtn.classList.toggle('hidden', fines <= 0);
    }
    const inVeh = me && me.vehicle && me.vehicle !== 'none';
    const maxHp = Math.max(1, Number(lastTelemetry.vehicleMaxHealth || (me && me.vehicleMaxHealth) || 100));
    const curHp = Math.max(0, Number(lastTelemetry.vehicleHealth ?? (me && me.vehicleHealth) ?? maxHp));
    const hpPct = Math.round((curHp / maxHp) * 100);
    if (vehHpBadge && repairVehBtn) {
      vehHpBadge.textContent = `🔧 ${hpPct}%`;
      vehHpBadge.className = `veh-hp-badge ${hpPct <= 25 ? 'critical' : hpPct <= 60 ? 'damaged' : ''}`;
      vehHpBadge.classList.toggle('hidden', !inVeh);
      repairVehBtn.classList.toggle('hidden', !inVeh || hpPct >= 100);
    }
    if (me && me.arrested && arrestTimerEl && arrestUntilMs > 0) {
      const rem = Math.max(0, Math.ceil((arrestUntilMs - performance.now()) / 1000));
      arrestTimerEl.textContent = `Detention remaining: ${rem}s`;
    }
  }

  function getNearestInteractable(me) {
    if (!me) return null;
    const BI = window.BuildingInteriors;
    if (me.buildingId && BI) {
      const b = BUILDINGS.find((bld) => bld.id === me.buildingId);
      const layout = b ? BI.getBuildingLayout(b) : null;
      if (layout) {
        let best = null;
        let bestDist = 72;
        const curFl = me.floor || 0;
        if (curFl === 0) {
          const doorDist = Math.hypot(me.x - layout.door.x, me.y - (layout.door.y - 6));
          if (doorDist < 48) {
            bestDist = doorDist;
            best = {
              id: 'door_exit',
              x: layout.door.x,
              y: layout.door.y - 6,
              elevation: layout.baseY,
              rawLabel: `Press E to Exit (${b.label})`,
              label: `Exit ${b.label}`
            };
          }
        }
        const nearDoor = BI.findNearestDoor(layout, curFl, me.x, me.y, 44);
        if (nearDoor) {
          const dd = Math.hypot(me.x - nearDoor.x, me.y - nearDoor.y);
          if (dd < bestDist) {
            bestDist = dd;
            const isOpen = Boolean(doorStates[nearDoor.id]);
            const actionText = isOpen ? 'Press E to Close Door' : (nearDoor.locked ? 'Press E to Open Door (Restricted)' : 'Press E to Open Door');
            best = {
              id: `room_door:${nearDoor.id}`,
              x: nearDoor.x,
              y: nearDoor.y,
              elevation: BI.getFloorElevation(layout, nearDoor.floor),
              rawLabel: actionText,
              label: actionText
            };
          }
        }
        for (const st of layout.stations) {
          if (st.floor !== curFl) continue;
          const d = Math.hypot(me.x - st.x, me.y - st.y);
          if (d < bestDist) {
            bestDist = d;
            best = {
              ...st,
              elevation: BI.getFloorElevation(layout, st.floor),
              label: `${st.icon} ${st.label}`
            };
          }
        }
        for (const [, npc] of npcs) {
          if (npc.buildingId !== me.buildingId || (npc.floor || 0) !== curFl) continue;
          const d = Math.hypot(me.x - npc.x, me.y - npc.y);
          if (d < bestDist) {
            bestDist = d;
            best = {
              id: npc.id,
              x: npc.x,
              y: npc.y,
              elevation: npc.elevation ?? BI.getFloorElevation(layout, curFl),
              label: `${npc.role}: ${npc.name}`
            };
          }
        }
        return best;
      }
    }

    if (BI && (!me.vehicle || me.vehicle === 'none')) {
      const doorBldg = BI.findDoorwayBuilding(BUILDINGS, me.x, me.y, 64);
      if (doorBldg) {
        const layout = BI.getBuildingLayout(doorBldg);
        return {
          id: `door_enter:${doorBldg.id}`,
          x: layout.door.x,
          y: layout.door.y,
          rawLabel: `Press E to Enter Building (${doorBldg.label})`,
          label: `Enter ${doorBldg.label}`
        };
      }
    }
    let best = null;
    let bestDist = 80;
    for (const spot of INTERACTABLES) {
      const d = Math.hypot(me.x - spot.x, me.y - spot.y);
      if (d < bestDist) {
        bestDist = d;
        best = spot;
      }
    }
    for (const [, npc] of npcs) {
      if (npc.buildingId) continue;
      const d = Math.hypot(me.x - npc.x, me.y - npc.y);
      if (d < bestDist) {
        bestDist = d;
        best = {
          id: npc.id,
          x: npc.x,
          y: npc.y,
          label: `${npc.role}: ${npc.name}`
        };
      }
    }
    return best;
  }

  // Event Listeners
  joinForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const [selGender, selAge] = (characterTypeSelect ? characterTypeSelect.value : 'female_adult').split('_');
    const profile = {
      name: nameInput.value.trim() || 'Traveler',
      gender: selGender || 'female',
      ageGroup: selAge || 'adult',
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
            ? 'Chat with everyone in Namma Nadu...'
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
    rulesDrawer.classList.add('hidden');
    citizensDrawer.classList.toggle('hidden');
  });

  closeCitizens.addEventListener('click', () => {
    citizensDrawer.classList.add('hidden');
  });

  rulesToggle.addEventListener('click', () => {
    citizensDrawer.classList.add('hidden');
    refreshRulesUI();
    rulesDrawer.classList.toggle('hidden');
  });

  closeRules.addEventListener('click', () => {
    rulesDrawer.classList.add('hidden');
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

  if (vehicleSelect) {
    vehicleSelect.addEventListener('change', () => {
      const nextVehicle = vehicleSelect.value;
      const me = players.get(selfId);
      if (me && me.arrested) {
        vehicleSelect.value = me.vehicle || 'none';
        return;
      }
      if (me) {
        me.vehicle = nextVehicle;
        if (nextVehicle !== 'none') {
          me.sittingOn = null;
          if (me.buildingId) {
            const BI = window.BuildingInteriors;
            const b = BUILDINGS.find((bld) => bld.id === me.buildingId);
            const layout = b && BI ? BI.getBuildingLayout(b) : null;
            me.buildingId = null;
            me.floor = 0;
            me.elevation = 2.5;
            if (layout) {
              me.x = layout.door.x;
              me.y = layout.door.y + 30;
            }
          }
        }
      }
      sendPacket({ type: 'vehicle', vehicle: nextVehicle });
      vehicleSelect.blur();
      updateTrafficHud();
    });
  }

  if (payFinesBtn) {
    payFinesBtn.addEventListener('click', () => {
      sendPacket({ type: 'pay_fines' });
    });
  }

  if (repairVehBtn) {
    repairVehBtn.addEventListener('click', () => {
      sendPacket({ type: 'repair_vehicle' });
    });
  }

  if (storeBasketBtn) {
    storeBasketBtn.addEventListener('click', () => {
      const me = players.get(selfId);
      const BI = window.BuildingInteriors;
      let nearBilling = false;
      if (me && me.buildingId === 'dept_bldg' && BI) {
        const b = BUILDINGS.find((bld) => bld.id === 'dept_bldg');
        const layout = b ? BI.getBuildingLayout(b) : null;
        if (layout) {
          nearBilling = layout.stations.some((st) => (st.action === 'billing_counter' || st.action === 'rooftop_restaurant') && st.floor === (me.floor || 0) && Math.hypot(me.x - st.x, me.y - st.y) <= 95);
        }
      }
      storeCanCheckout = nearBilling;
      storeCheckoutBusy = false;
      if (storeModal && !storeModal.classList.contains('hidden')) {
        storeModal.classList.add('hidden');
      } else {
        openStoreModal();
      }
    });
  }

  if (closeStoreModal) {
    closeStoreModal.addEventListener('click', () => {
      if (storeModal) storeModal.classList.add('hidden');
    });
  }

  if (storePayBtn) {
    storePayBtn.addEventListener('click', () => {
      if (storeCheckoutBusy || storeBasket.length === 0 || !storeCanCheckout) return;
      storeCheckoutBusy = true;
      renderStoreModal();
      sendPacket({ type: 'store_checkout' });
    });
  }

  landmarkSelect.addEventListener('change', () => {
    const district = landmarkSelect.value;
    const dest = LANDMARK_COORDS[district];
    const me = players.get(selfId);
    if (dest && me) {
      me.buildingId = null;
      me.floor = 0;
      me.elevation = 2.5;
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
      rulesDrawer.classList.add('hidden');
      playerCard.classList.add('hidden');
      if (storeModal) storeModal.classList.add('hidden');
      return;
    }

    if (typingInInput) return;

    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      keys.add(k);
      walkTarget = null;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      const me = players.get(selfId);
      if (me && !me.sittingOn && (me.vehicle || 'none') === 'none' && !(me.jumpY > 0.5)) {
        me.jumpVel = 98;
        me.jumpY = Math.max(me.jumpY || 0, 1.5);
        sendPacket({
          type: 'move',
          x: me.x,
          y: me.y,
          dir: me.dir,
          moving: Boolean(me.moving),
          sprinting: Boolean(me.sprinting),
          jumpY: me.jumpY,
          jumpVel: me.jumpVel
        });
      }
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

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) {
      isDraggingOrbit = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    }
  });
  window.addEventListener('mousemove', (e) => {
    if (!isDraggingOrbit) return;
    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    camera.orbitYaw -= dx * 0.006;
    camera.orbitPitch = Math.max(-0.35, Math.min(0.45, camera.orbitPitch + dy * 0.004));
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) isDraggingOrbit = false;
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!joined) return;
      e.preventDefault();
      camera.zoom = Math.max(0.55, Math.min(1.65, camera.zoom + e.deltaY * 0.0008));
    },
    { passive: false }
  );

  canvas.addEventListener('click', (e) => {
    if (!joined || !gl3d) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // Check if clicked another player's 3D projected hitbox
    const me = players.get(selfId);
    for (const [id, p] of players) {
      if (id === selfId) continue;
      if ((p.buildingId || null) !== (me ? me.buildingId || null : null)) continue;
      if (p.buildingId && (p.floor || 0) !== (me ? me.floor || 0 : 0)) continue;
      const gY = p.buildingId ? (p.elevation ?? 2.6) : getGroundHeight(p.x, p.y);
      const pFeet = gl3d.project(p.x, gY, p.y);
      const pHead = gl3d.project(p.x, gY + 44, p.y);
      if (!pHead.visible) continue;
      const cx = (pFeet.x + pHead.x) * 0.5;
      const cy = (pFeet.y + pHead.y) * 0.5;
      const hitW = Math.max(24, Math.abs(pFeet.y - pHead.y) * 0.55);
      const hitH = Math.max(36, Math.abs(pFeet.y - pHead.y) * 0.68);
      if (Math.abs(clickX - cx) < hitW && Math.abs(clickY - cy) < hitH) {
        selectPlayer(id);
        return;
      }
    }

    // Check if clicked an NPC or City Service User in 3D
    for (const [, npc] of npcs) {
      if ((npc.buildingId || null) !== (me ? me.buildingId || null : null)) continue;
      if (npc.buildingId && (npc.floor || 0) !== (me ? me.floor || 0 : 0)) continue;
      const gY = npc.buildingId ? (npc.elevation ?? 2.6) : getGroundHeight(npc.x, npc.y);
      const pFeet = gl3d.project(npc.x, gY, npc.y);
      const pHead = gl3d.project(npc.x, gY + 44, npc.y);
      if (!pHead.visible) continue;
      const cx = (pFeet.x + pHead.x) * 0.5;
      const cy = (pFeet.y + pHead.y) * 0.5;
      const hitW = Math.max(24, Math.abs(pFeet.y - pHead.y) * 0.55);
      const hitH = Math.max(36, Math.abs(pFeet.y - pHead.y) * 0.68);
      if (Math.abs(clickX - cx) < hitW && Math.abs(clickY - cy) < hitH) {
        if (me && Math.hypot(me.x - npc.x, me.y - npc.y) <= 105) {
          sendPacket({ type: 'interact', targetId: npc.id });
        } else {
          walkTarget = me && me.buildingId ? { x: npc.x, y: npc.y } : resolveCollisions(npc.x + 28, npc.y + 24);
        }
        return;
      }
    }

    // Check if clicked near an interactable in 3D while close enough
    if (me && me.buildingId && window.BuildingInteriors) {
      const b = BUILDINGS.find((bld) => bld.id === me.buildingId);
      const layout = b ? window.BuildingInteriors.getBuildingLayout(b) : null;
      if (layout) {
        const curFl = me.floor || 0;
        const flElev = window.BuildingInteriors.getFloorElevation(layout, curFl);
        for (const st of layout.stations) {
          if (st.floor !== curFl) continue;
          const pSpot = gl3d.project(st.x, flElev + 16, st.y);
          if (pSpot.visible && Math.hypot(clickX - pSpot.x, clickY - pSpot.y) < 34) {
            if (Math.hypot(me.x - st.x, me.y - st.y) < 95) {
              sendPacket({ type: 'interact', targetId: st.id });
              return;
            }
          }
        }
        const hit = gl3d.raycastGround(e.clientX, e.clientY, rect, me.elevation ?? flElev);
        if (hit) {
          walkTarget = {
            x: Math.max(layout.walkBounds.minX, Math.min(layout.walkBounds.maxX, hit.x)),
            y: Math.max(layout.walkBounds.minY, Math.min(layout.walkBounds.maxY, hit.z))
          };
        }
        return;
      }
    }

    for (const spot of INTERACTABLES) {
      const gY = getGroundHeight(spot.x, spot.y);
      const pSpot = gl3d.project(spot.x, gY + 18, spot.y);
      if (pSpot.visible && Math.hypot(clickX - pSpot.x, clickY - pSpot.y) < 32) {
        if (me && Math.hypot(me.x - spot.x, me.y - spot.y) < 90) {
          sendPacket({ type: 'interact', targetId: spot.id });
          return;
        }
      }
    }

    // Check if clicked on an exterior building glass door directly in 3D view
    const BI = window.BuildingInteriors;
    if (BI && (!me || !me.buildingId) && (!me || (me.vehicle || 'none') === 'none')) {
      for (const b of BUILDINGS) {
        const dl = BI.getBuildingLayout(b);
        if (!dl) continue;
        if (Math.hypot(dl.door.x - camera.x, dl.door.y - camera.y) > 900) continue;
        const pDoor = gl3d.project(dl.door.x, 14, dl.door.y + 1.5);
        if (pDoor.visible && Math.hypot(clickX - pDoor.x, clickY - pDoor.y) < 34) {
          if (me && Math.hypot(me.x - dl.door.x, me.y - dl.door.y) <= 68) {
            sendPacket({ type: 'interact', targetId: `door_enter:${b.id}` });
            return;
          }
          walkTarget = { x: dl.door.x, y: dl.door.y - 10 };
          return;
        }
      }
    }

    // Otherwise raycast onto 3D ground plane and walk to clicked coordinate
    const hit = gl3d.raycastGround(e.clientX, e.clientY, rect, 1.5);
    if (hit) {
      const clampedX = Math.max(16, Math.min(WORLD_WIDTH - 16, hit.x));
      const clampedY = Math.max(16, Math.min(WORLD_HEIGHT - 16, hit.z));
      let doorClickBldg = null;
      if (BI && (!me || (me.vehicle || 'none') === 'none')) {
        for (const b of BUILDINGS) {
          const dl = BI.getBuildingLayout(b);
          if (!dl) continue;
          if (
            Math.abs(clampedX - dl.door.x) <= dl.door.width * 0.9 &&
            clampedY >= dl.door.y - 52 &&
            clampedY <= dl.door.y + 44
          ) {
            doorClickBldg = b;
            break;
          }
        }
      }
      if (doorClickBldg) {
        const dl = BI.getBuildingLayout(doorClickBldg);
        if (me && Math.hypot(me.x - dl.door.x, me.y - dl.door.y) <= 68) {
          sendPacket({ type: 'interact', targetId: `door_enter:${doorClickBldg.id}` });
          return;
        }
        walkTarget = { x: dl.door.x, y: dl.door.y - 10 };
      } else {
        walkTarget = resolveCollisions(clampedX, clampedY);
      }
    }
  });

  // Main Game Loop
  let lastFrame = performance.now();

  function update(dt, nowMs) {
    if (!joined) return;
    const me = players.get(selfId);
    if (!me) return;

    let vx = 0;
    let vy = 0;
    const isArrested = Boolean(me.arrested);
    const isImmobilized = Boolean(me.vehicle && me.vehicle !== 'none' && me.vehicleDamage && me.vehicleDamage.immobilized);

    if (!isArrested && !isImmobilized) {
      if (keys.has('w') || keys.has('arrowup')) vy -= 1;
      if (keys.has('s') || keys.has('arrowdown')) vy += 1;
      if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
      if (keys.has('d') || keys.has('arrowright')) vx += 1;
    }

    const sprinting = !isArrested && keys.has('shift');
    const specs = (trafficConfig && trafficConfig.vehicleSpecs) || {};
    const vehType = me.vehicle || 'none';
    const vehSpec = specs[vehType] || null;
    let speed = vehSpec
      ? (sprinting ? vehSpec.turboUnits : vehSpec.cruiseUnits)
      : (sprinting ? 265 : 185);
    if (me.vehicleDamage && me.vehicleDamage.windowCracked && vehType !== 'none') {
      speed *= 0.65;
    }
    let isMoving = false;

    if (!isArrested && !isImmobilized && (vx !== 0 || vy !== 0)) {
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
      isMoving = true;
    } else if (!isArrested && !isImmobilized && walkTarget) {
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
      const prevBldg = me.buildingId || null;
      const prevFloor = me.floor || 0;
      const candX = me.x + vx * speed * dt;
      const candY = me.y + vy * speed * dt;
      const BI = window.BuildingInteriors;

      if (me.buildingId && BI && vehType === 'none') {
        const bldg = BUILDINGS.find((b) => b.id === me.buildingId);
        if (bldg) {
          const res = BI.resolveInteriorMove(bldg, candX, candY, me.floor || 0, me.elevation ?? 2.6, doorStates, 10, { x: me.x, y: me.y });
          me.x = res.x;
          me.y = res.y;
          if (res.exited) {
            triggerExteriorDoorSwing(gl3d, bldg.id);
            me.buildingId = null;
            me.floor = 0;
            me.roomId = null;
            me.elevation = 2.5;
          } else {
            me.floor = res.floor;
            me.elevation = res.elevation;
            const rm = BI.getRoomAt(BI.getBuildingLayout(bldg), me.floor, me.x, me.y);
            me.roomId = rm ? rm.id : null;
          }
        }
      } else {
        const doorBldg = BI && vehType === 'none'
          ? BI.findDoorwayBuilding(BUILDINGS, candX, candY, 22)
          : null;
        if (doorBldg && candY <= doorBldg.y + doorBldg.h + 2 && me.y >= doorBldg.y + doorBldg.h - 6) {
          const layout = BI.getBuildingLayout(doorBldg);
          triggerExteriorDoorSwing(gl3d, doorBldg.id);
          me.buildingId = doorBldg.id;
          me.floor = 0;
          me.elevation = layout.baseY;
          me.x = Math.max(layout.walkBounds.minX, Math.min(layout.walkBounds.maxX, candX));
          me.y = Math.min(layout.walkBounds.maxY, doorBldg.y + doorBldg.h - 14);
          const rm = BI.getRoomAt(layout, 0, me.x, me.y);
          me.roomId = rm ? rm.id : null;
        } else {
          const next = resolveCollisions(candX, candY);
          me.x = next.x;
          me.y = next.y;
          me.roomId = null;
          me.elevation = getGroundHeight(me.x, me.y);
        }
      }

      if (Math.abs(vx) > Math.abs(vy)) {
        me.dir = vx > 0 ? 'right' : 'left';
      } else {
        me.dir = vy > 0 ? 'down' : 'up';
      }
      me.moving = true;
      me.sprinting = sprinting;

      const transitioned = prevBldg !== (me.buildingId || null) || prevFloor !== (me.floor || 0);
      if (transitioned || nowMs - lastNetMoveSent > 48) {
        lastNetMoveSent = nowMs;
        sendPacket({
          type: 'move',
          x: me.x,
          y: me.y,
          dir: me.dir,
          moving: true,
          sprinting,
          jumpY: me.jumpY || 0,
          jumpVel: me.jumpVel || 0
        });
      }
    } else if (me.moving) {
      me.moving = false;
      me.sprinting = false;
      sendPacket({
        type: 'move',
        x: me.x,
        y: me.y,
        dir: me.dir,
        moving: false,
        sprinting: false,
        jumpY: me.jumpY || 0,
        jumpVel: me.jumpVel || 0
      });
    }

    if (isArrested) {
      updateTrafficHud();
    }

    // Jump vertical arc physics
    const wasSelfAirborne = (me.jumpY || 0) > 0.5 || (me.jumpVel || 0) > 0;
    if (wasSelfAirborne) {
      me.jumpY = (me.jumpY || 0) + (me.jumpVel || 0) * dt;
      me.jumpVel = (me.jumpVel || 0) - 295 * dt;
      if (me.jumpY <= 0) {
        me.jumpY = 0;
        me.jumpVel = 0;
        if (!isMoving) {
          sendPacket({
            type: 'move',
            x: me.x,
            y: me.y,
            dir: me.dir,
            moving: false,
            sprinting: false,
            jumpY: 0,
            jumpVel: 0
          });
        }
      }
    }

    // Interpolate remote players
    for (const [id, p] of players) {
      if (id === selfId) continue;
      const lerp = Math.min(1, dt * 14);
      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const remDist = Math.hypot(dx, dy);
      p.moving = Boolean(p.netMoving) || remDist > 2.0;
      p.sprinting = p.moving && (Boolean(p.netSprinting) || remDist > 26);
      p.x += dx * lerp;
      p.y += dy * lerp;
      if (typeof p.targetElevation === 'number') {
        p.elevation = (p.elevation ?? p.targetElevation) + (p.targetElevation - (p.elevation ?? p.targetElevation)) * lerp;
      }
      if ((p.jumpY || 0) > 0 || (p.jumpVel || 0) > 0) {
        p.jumpY = (p.jumpY || 0) + (p.jumpVel || 0) * dt;
        p.jumpVel = (p.jumpVel || 0) - 295 * dt;
        if (p.jumpY <= 0) {
          p.jumpY = 0;
          p.jumpVel = 0;
        }
      }
      if (!p.netMoving && remDist < 1.2) {
        p.moving = false;
        p.sprinting = false;
      }
    }

    // Interpolate autonomous service users
    for (const [, npc] of npcs) {
      if (typeof npc.targetX !== 'number') continue;
      const lerp = Math.min(1, dt * 10);
      npc.x += (npc.targetX - npc.x) * lerp;
      npc.y += (npc.targetY - npc.y) * lerp;
    }

    // Smooth 3D camera target follow (including staircase vertical elevation!)
    camera.x += (me.x - camera.x) * Math.min(1, dt * 8);
    camera.y += (me.y - camera.y) * Math.min(1, dt * 8);
    const desiredElev = me.buildingId ? (me.elevation ?? 2.6) : getGroundHeight(me.x, me.y);
    camera.elev += (desiredElev - camera.elev) * Math.min(1, dt * 8);

    // Update HUD zone badge & location breadcrumb
    const BI = window.BuildingInteriors;
    const zone = getZoneAt(me.x, me.y);
    if (me.buildingId && BI) {
      const b = BUILDINGS.find((bld) => bld.id === me.buildingId);
      const layout = b ? BI.getBuildingLayout(b) : null;
      if (b && layout) {
        const flLabel = BI.getFloorLabel(layout, me.floor || 0);
        const rm = BI.getRoomAt(layout, me.floor || 0, me.x, me.y);
        const rmName = rm ? rm.name : flLabel;
        zoneJpEl.textContent = `${b.jp} • ${flLabel}`;
        zoneEnEl.textContent = `${zone.name.split(' ')[0]} > ${b.label} > ${rmName} (${flLabel})`;
      }
    } else {
      zoneJpEl.textContent = zone.jp;
      zoneEnEl.textContent = zone.name;
    }
    const inSaravana = me.buildingId === 'dept_bldg';
    if (storeBasketBtn) storeBasketBtn.classList.toggle('hidden', !inSaravana);
    if (!inSaravana && storeModal && !storeModal.classList.contains('hidden')) {
      storeModal.classList.add('hidden');
    }
    window.GameAudio.syncStoreAmbience(me.buildingId || null, me.floor || 0);
    updateCivicHud();
  }

  function render(dt, nowMs) {
    if (!gl3d) return;
    const timeSec = nowMs / 1000;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const env = getThemeEnv(themeName);
    const me = players.get(selfId);

    // Scenic camera orbit behind join screen, or smooth 3rd-person follow with interior anti-clipping
    let camTargetX = camera.x;
    let camTargetZ = camera.y;
    let camEye;
    let camLook;
    let focusPos = null;
    if (!joined) {
      camTargetX = 640 + Math.sin(timeSec * 0.14) * 180;
      camTargetZ = 560 + Math.cos(timeSec * 0.11) * 140;
      camEye = [camTargetX + Math.sin(timeSec * 0.18) * 120, 240, camTargetZ + 330];
      camLook = [camTargetX, 32, camTargetZ - 40];
    } else {
      const zScale = camera.zoom;
      const inBldg = Boolean(me && me.buildingId);
      const bldg = inBldg ? BUILDINGS.find((bld) => bld.id === me.buildingId) : null;
      const narrowRoom = bldg && Math.min(bldg.w, bldg.h) < 160;
      const rad = (inBldg ? (narrowRoom ? 128 : 162) : 225) * zScale;
      const height = Math.max(64, ((inBldg ? 118 : 165) + camera.orbitPitch * 180) * zScale);
      const yaw = camera.orbitYaw;
      const baseElev = camera.elev || 0;
      let eyeX = camTargetX + Math.sin(yaw) * rad;
      let eyeY = baseElev + height;
      let eyeZ = camTargetZ + Math.cos(yaw) * rad;

      // Clamp indoor camera away from north/west/east partition/exterior walls so camera never clips
      if (bldg) {
        eyeX = Math.max(bldg.x - 45, Math.min(bldg.x + bldg.w + 45, eyeX));
        eyeY = Math.max(baseElev + 74, eyeY);
        if (eyeZ < bldg.y + 8) eyeZ = bldg.y + 8;
      }

      camEye = [eyeX, eyeY, eyeZ];
      camLook = [camTargetX, baseElev + 24, camTargetZ - 6];
      if (me) {
        focusPos = {
          x: me.x,
          y: (me.buildingId ? (me.elevation ?? 2.6) : getGroundHeight(me.x, me.y)) + (me.jumpY || 0),
          z: me.y
        };
      }
    }

    gl3d.beginFrame(w, h, camEye, camLook, 44, env, focusPos);

    const nearestSpot = getNearestInteractable(me);
    const insideState = me && me.buildingId
      ? { buildingId: me.buildingId, floor: me.floor || 0, elevation: me.elevation ?? 2.6, doorStates }
      : null;
    drawWorld(gl3d, dt, timeSec, themeName, camTargetX, camTargetZ, occupiedSeats, nearestSpot ? nearestSpot.id : null, walkTarget, accidents, insideState);

    const activeIds = new Set();
    const inView = (x, y, padX = 1450, padZ = 1250) =>
      Math.abs(x - camTargetX) <= padX && Math.abs(y - camTargetZ) <= padZ;

    const isPlayerVisibleToMe = (p) => {
      if (p.id === selfId) return true;
      if (p.buildingId) {
        if (me && me.buildingId === p.buildingId) {
          return (p.floor || 0) <= (me.floor || 0);
        }
        const BI2 = window.BuildingInteriors;
        const b2 = BI2 ? BUILDINGS.find((b) => b.id === p.buildingId) : null;
        const l2 = b2 ? BI2.getBuildingLayout(b2) : null;
        return Boolean(l2 && l2.hasRoof && (p.floor || 0) >= l2.interiorFloors);
      }
      return true;
    };

    for (const [id, npc] of npcs) {
      if (!isPlayerVisibleToMe(npc)) continue;
      activeIds.add(id);
      const distToCam = Math.hypot(npc.x - camTargetX, npc.y - camTargetZ);
      const npcGroundY = npc.buildingId ? (npc.elevation ?? 2.6) : undefined;
      drawCharacter(gl3d, npc, timeSec, false, false, {
        dt,
        distToCam,
        groundY: npcGroundY,
        activeEmote: activeEmotes.get(id)
      });
    }

    for (const [id, p] of players) {
      if (!isPlayerVisibleToMe(p)) continue;
      activeIds.add(id);
      const distToCam = Math.hypot(p.x - camTargetX, p.y - camTargetZ);
      const pGroundY = p.buildingId ? (p.elevation ?? 2.6) : undefined;
      drawCharacter(gl3d, p, timeSec, id === selfId, id === selectedPlayerId, {
        dt,
        distToCam,
        groundY: pGroundY,
        activeEmote: activeEmotes.get(id)
      });
    }
    pruneStaleCharacters(gl3d, activeIds);

    gl3d.render();

    // Crisp 2D HUD overlay for projected nameplates, speech bubbles, emotes & [E] prompts
    overlayCtx.clearRect(0, 0, w, h);

    if (joined) {
      if (nearestSpot) {
        const spotG = typeof nearestSpot.elevation === 'number'
          ? nearestSpot.elevation
          : getGroundHeight(nearestSpot.x, nearestSpot.y);
        const spotProj = gl3d.project(nearestSpot.x, spotG + 46, nearestSpot.y);
        drawInteractablePromptOverlay(overlayCtx, spotProj, nearestSpot, timeSec);
      }

      const overlayItems = [];
      for (const [, npc] of npcs) {
        if (!inView(npc.x, npc.y, 750, 680) || !isPlayerVisibleToMe(npc)) continue;
        const gY = npc.buildingId ? (npc.elevation ?? 2.6) : getGroundHeight(npc.x, npc.y);
        const projFeet = gl3d.project(npc.x, gY, npc.y);
        const projHead = gl3d.project(npc.x, gY + 46, npc.y);
        overlayItems.push({ entity: npc, isSelf: false, projFeet, projHead });
      }
      for (const [id, p] of players) {
        if (!inView(p.x, p.y) || !isPlayerVisibleToMe(p)) continue;
        const baseGY = p.buildingId ? (p.elevation ?? 2.6) : getGroundHeight(p.x, p.y);
        const gY = baseGY + (p.jumpY || 0);
        const seatOff = p.sittingOn ? 4.5 : 0;
        const projFeet = gl3d.project(p.x, gY - seatOff, p.y);
        const projHead = gl3d.project(p.x, gY + 46 - seatOff, p.y);
        overlayItems.push({ entity: p, isSelf: id === selfId, projFeet, projHead });
      }

      // Painter's sort back-to-front by camera depth so nearer bubbles draw on top
      overlayItems.sort((a, b) => b.projHead.depth - a.projHead.depth);
      for (const item of overlayItems) {
        const ent = item.entity;
        drawCharacterOverlay(
          overlayCtx,
          item.projFeet,
          item.projHead,
          ent,
          item.isSelf,
          speechBubbles.get(ent.id),
          activeEmotes.get(ent.id),
          nowMs
        );
      }

      renderMinimap(nowMs);
    }
  }

  let minimapBgCanvas = null;
  let lastMinimapAt = 0;

  function ensureMinimapBg(mw, mh) {
    if (minimapBgCanvas && minimapBgCanvas.width === mw && minimapBgCanvas.height === mh) {
      return minimapBgCanvas;
    }
    const bg = document.createElement('canvas');
    bg.width = mw;
    bg.height = mh;
    const bctx = bg.getContext('2d');
    const sx = mw / WORLD_WIDTH;
    const sy = mh / WORLD_HEIGHT;

    bctx.fillStyle = '#0f172a';
    bctx.fillRect(0, 0, mw, mh);

    const zoneColors = [
      'rgba(56, 189, 248, 0.12)',
      'rgba(251, 113, 133, 0.12)',
      'rgba(52, 211, 153, 0.12)',
      'rgba(168, 85, 247, 0.12)'
    ];
    ZONES.forEach((z, idx) => {
      bctx.fillStyle = zoneColors[idx % zoneColors.length];
      bctx.fillRect(z.x * sx, z.y * sy, z.w * sx, z.h * sy);
    });

    for (const st of STREETS) {
      bctx.fillStyle = st.isMain ? 'rgba(250, 204, 21, 0.35)' : 'rgba(15, 23, 42, 0.72)';
      bctx.fillRect(st.x * sx, st.y * sy, Math.max(1, st.w * sx), Math.max(1, st.h * sy));
    }

    bctx.fillStyle = 'rgba(148, 163, 184, 0.52)';
    for (const b of BUILDINGS) {
      bctx.fillRect(b.x * sx, b.y * sy, Math.max(1.5, b.w * sx), Math.max(1.5, b.h * sy));
    }

    bctx.fillStyle = 'rgba(34, 197, 94, 0.65)';
    for (const pg of PLAYGROUNDS) {
      bctx.fillRect(pg.x * sx, pg.y * sy, Math.max(2, pg.w * sx), Math.max(2, pg.h * sy));
    }

    // Extended Water Canals, Bridges, Extension Roads, Airport Runway & Landmarks
    const WD = window.WorldData;
    bctx.fillStyle = 'rgba(14, 165, 233, 0.62)';
    for (const wc of WD.WATER_CHANNELS || []) {
      bctx.fillRect(wc.x * sx, wc.y * sy, Math.max(2, wc.w * sx), Math.max(2, wc.h * sy));
    }
    for (const st of WD.EXTENSION_ROADS || []) {
      bctx.fillStyle = st.isMain ? 'rgba(250, 204, 21, 0.35)' : 'rgba(51, 65, 85, 0.85)';
      bctx.fillRect(st.x * sx, st.y * sy, Math.max(1.5, st.w * sx), Math.max(1.5, st.h * sy));
    }
    bctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
    for (const br of WD.BRIDGES || []) {
      bctx.fillRect(br.x * sx, br.y * sy, Math.max(2, br.w * sx), Math.max(2, br.h * sy));
    }
    // Airport Runway & Anna Nagar Tower Park on minimap
    bctx.fillStyle = 'rgba(34, 197, 94, 0.55)';
    bctx.fillRect(6180 * sx, 160 * sy, 540 * sx, 470 * sy);
    bctx.fillStyle = 'rgba(71, 85, 105, 0.9)';
    bctx.fillRect(1300 * sx, 5400 * sy, 3900 * sx, 310 * sy);
    bctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    bctx.fillRect(1340 * sx, 5545 * sy, 3820 * sx, Math.max(1, 16 * sy));
    bctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
    for (const lm of WD.LANDMARKS || []) {
      bctx.fillRect(lm.x * sx, lm.y * sy, Math.max(2, lm.w * sx), Math.max(2, lm.h * sy));
    }

    minimapBgCanvas = bg;
    return bg;
  }

  function renderMinimap(nowMs) {
    if (nowMs - lastMinimapAt < 66) return;
    lastMinimapAt = nowMs;

    const mw = minimapCanvas.width;
    const mh = minimapCanvas.height;
    const me = players.get(selfId);
    const BI = window.BuildingInteriors;

    if (me && me.buildingId && BI) {
      const b = BUILDINGS.find((bld) => bld.id === me.buildingId);
      const layout = b ? BI.getBuildingLayout(b) : null;
      if (b && layout) {
        const curFl = me.floor || 0;
        minimapCtx.fillStyle = '#090f22';
        minimapCtx.fillRect(0, 0, mw, mh);

        const pad = 12;
        const scale = Math.min((mw - pad * 2) / b.w, (mh - pad * 2) / b.h);
        const ox = (mw - b.w * scale) * 0.5;
        const oy = (mh - b.h * scale) * 0.5;
        const px = (wx) => ox + (wx - b.x) * scale;
        const py = (wy) => oy + (wy - b.y) * scale;

        minimapCtx.fillStyle = '#1e293b';
        minimapCtx.fillRect(ox, oy, b.w * scale, b.h * scale);
        minimapCtx.strokeStyle = '#38bdf8';
        minimapCtx.lineWidth = 1.5;
        minimapCtx.strokeRect(ox, oy, b.w * scale, b.h * scale);

        minimapCtx.fillStyle = '#94a3b8';
        for (const w of layout.walls) {
          if (w.floor !== curFl) continue;
          minimapCtx.fillRect(px(w.x), py(w.y), Math.max(1, w.w * scale), Math.max(1, w.h * scale));
        }

        for (const st of layout.stairs) {
          if (st.fromFloor !== curFl && st.toFloor !== curFl) continue;
          const syMin = Math.min(st.yBottom, st.yTop);
          const syH = Math.abs(st.yTop - st.yBottom);
          minimapCtx.fillStyle = st.fromFloor === curFl ? 'rgba(251, 191, 36, 0.55)' : 'rgba(56, 189, 248, 0.45)';
          minimapCtx.fillRect(px(st.x - st.width * 0.5), py(syMin), Math.max(3, st.width * scale), Math.max(4, syH * scale));
        }

        for (const d of layout.doors) {
          if (d.floor !== curFl) continue;
          const isOpen = Boolean(doorStates[d.id]);
          minimapCtx.fillStyle = isOpen ? '#22c55e' : d.locked ? '#ef4444' : '#facc15';
          minimapCtx.fillRect(px(d.x - d.width * 0.5), py(d.y - 3), Math.max(3, d.width * scale), 3);
        }

        if (curFl === 0) {
          minimapCtx.fillStyle = '#10b981';
          minimapCtx.fillRect(px(layout.door.x - layout.door.width * 0.5), py(layout.door.y - 3), Math.max(6, layout.door.width * scale), 4);
        }

        minimapCtx.fillStyle = '#e2e8f0';
        minimapCtx.font = 'bold 10px sans-serif';
        minimapCtx.fillText(`${BI.getFloorLabel(layout, curFl)}`, 6, 12);

        if (b.id === 'dept_bldg') {
          for (const st of layout.stations) {
            if (st.floor !== curFl) continue;
            minimapCtx.fillStyle = st.action === 'billing_counter'
              ? '#fbbf24'
              : st.action === 'browse_dept'
              ? '#38bdf8'
              : '#10b981';
            minimapCtx.fillRect(px(st.x) - 2, py(st.y) - 2, 4, 4);
          }
          for (const [, npc] of npcs) {
            if (npc.buildingId !== b.id || (npc.floor || 0) !== curFl) continue;
            minimapCtx.fillStyle = npc.id.startsWith('saravana_cust_') ? '#cbd5e1' : '#f59e0b';
            minimapCtx.beginPath();
            minimapCtx.arc(px(npc.x), py(npc.y), 2.3, 0, Math.PI * 2);
            minimapCtx.fill();
          }
        }

        for (const [id, p] of players) {
          if (p.buildingId !== me.buildingId || (p.floor || 0) !== curFl) continue;
          minimapCtx.fillStyle = id === selfId ? '#f472b6' : '#38bdf8';
          minimapCtx.beginPath();
          minimapCtx.arc(px(p.x), py(p.y), id === selfId ? 3.8 : 2.8, 0, Math.PI * 2);
          minimapCtx.fill();
        }
        return;
      }
    }

    const sx = mw / WORLD_WIDTH;
    const sy = mh / WORLD_HEIGHT;

    minimapCtx.drawImage(ensureMinimapBg(mw, mh), 0, 0);

    // Active Accidents
    for (const [, acc] of accidents) {
      if (!acc || !acc.location) continue;
      minimapCtx.fillStyle = acc.severity === 'CRITICAL' ? '#ef4444' : '#f97316';
      minimapCtx.beginPath();
      minimapCtx.arc(acc.location.x * sx, acc.location.y * sy, 3.6, 0, Math.PI * 2);
      minimapCtx.fill();
    }

    // NPCs
    for (const [, npc] of npcs) {
      if (npc.buildingId) continue;
      if (npc.sirensActive) {
        minimapCtx.fillStyle = Math.floor(nowMs / 220) % 2 === 0 ? '#ef4444' : '#3b82f6';
        minimapCtx.fillRect(npc.x * sx - 2, npc.y * sy - 2, 4, 4);
      } else {
        minimapCtx.fillStyle = '#fbbf24';
        minimapCtx.fillRect(npc.x * sx - 1.5, npc.y * sy - 1.5, 3, 3);
      }
    }

    // Players
    for (const [id, p] of players) {
      minimapCtx.fillStyle = id === selfId ? '#f472b6' : '#38bdf8';
      minimapCtx.beginPath();
      minimapCtx.arc(p.x * sx, p.y * sy, id === selfId ? 3.5 : 2.5, 0, Math.PI * 2);
      minimapCtx.fill();
    }

    // Viewport box centered on camera target
    const viewW = Math.min(WORLD_WIDTH, window.innerWidth * 0.72 * camera.zoom);
    const viewH = Math.min(WORLD_HEIGHT, window.innerHeight * 0.72 * camera.zoom);
    minimapCtx.strokeStyle = 'rgba(255,255,255,0.4)';
    minimapCtx.lineWidth = 1;
    minimapCtx.strokeRect(
      (camera.x - viewW / 2) * sx,
      (camera.y - viewH / 2) * sy,
      viewW * sx,
      viewH * sy
    );
  }

  let lastJoinBgDraw = 0;
  function loop(now) {
    if (!joined && now - lastJoinBgDraw < 48) {
      requestAnimationFrame(loop);
      return;
    }
    lastJoinBgDraw = now;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    update(dt, now);
    render(dt, now);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
