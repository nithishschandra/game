(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WorldData = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const WORLD_WIDTH = 2200;
  const WORLD_HEIGHT = 1500;

  // Player collision radius
  const PLAYER_RADIUS = 16;

  // District zones for UI location badge & minimap
  const ZONES = [
    { id: 'station', name: 'YoruMachi Station Crossing', jp: '夜街駅前交差点', x: 0, y: 0, w: 1100, h: 780 },
    { id: 'yokocho', name: 'Omoide Lantern Alley', jp: '思い出横丁', x: 1100, y: 0, w: 1100, h: 780 },
    { id: 'shrine', name: 'Sakura Shrine & Koi Park', jp: '桜神社・公園', x: 0, y: 780, w: 1150, h: 720 },
    { id: 'arcade', name: 'Akiba Arcade & Konbini Plaza', jp: '電気街・コンビニ広場', x: 1150, y: 780, w: 1050, h: 720 }
  ];

  // Solid obstacles / buildings (x, y, w, h, type, label, jpLabel, color)
  const BUILDINGS = [
    // Top-left Station Building
    { id: 'station_bldg', x: 80, y: 60, w: 460, h: 210, type: 'station', label: 'YoruMachi Station', jp: '夜街駅', accent: '#38bdf8' },
    // Top-mid Department Store
    { id: 'dept_bldg', x: 640, y: 60, w: 340, h: 210, type: 'tower', label: 'Shibuya 109', jp: '渋谷ビル', accent: '#f472b6' },

    // Yokocho Alley Buildings (top-right)
    { id: 'ramen_shop', x: 1180, y: 90, w: 280, h: 170, type: 'izakaya', label: 'Ichiraku Ramen', jp: '一楽ラーメン', accent: '#fb7185' },
    { id: 'izakaya_shop', x: 1520, y: 90, w: 270, h: 170, type: 'izakaya', label: 'Kitsune Izakaya', jp: '狐居酒屋', accent: '#fb923c' },
    { id: 'karaoke_shop', x: 1850, y: 90, w: 260, h: 220, type: 'karaoke', label: 'Neon Karaoke', jp: 'カラオケ館', accent: '#c084fc' },

    // Mid-alley stalls / buildings
    { id: 'yakitori_stall', x: 1220, y: 410, w: 210, h: 115, type: 'stall', label: 'Yakitori Yatai', jp: 'やきとり屋台', accent: '#f59e0b' },
    { id: 'tea_house', x: 1760, y: 400, w: 310, h: 175, type: 'machiya', label: 'Matcha Tea House', jp: '宇治茶房', accent: '#34d399' },

    // Bottom-left Shrine & Park
    { id: 'shrine_main', x: 170, y: 880, w: 320, h: 185, type: 'shrine', label: 'Sakura Inari Shrine', jp: '桜稲荷神社', accent: '#ef4444' },
    // Koi Pond (water obstacle)
    { id: 'koi_pond', x: 640, y: 1020, w: 330, h: 220, type: 'pond', label: 'Koi Pond', jp: '鯉の池', accent: '#0ea5e9' },

    // Bottom-right Konbini & Arcade
    { id: 'konbini', x: 1230, y: 900, w: 340, h: 190, type: 'konbini', label: 'Sakura Mart 24h', jp: 'さくらマート', accent: '#22d3ee' },
    { id: 'arcade', x: 1680, y: 890, w: 370, h: 220, type: 'arcade', label: 'Gigo Arcade', jp: 'ゲームセンター', accent: '#a855f7' },
    { id: 'bookstore', x: 1680, y: 1230, w: 350, h: 170, type: 'bookstore', label: 'Manga & Vinyl', jp: '漫画・レコード', accent: '#facc15' }
  ];

  // Interactive spots: seats, vending machines, shrine bell
  const INTERACTABLES = [
    // Ramen counter stools
    { id: 'stool_1', type: 'seat', x: 1245, y: 286, dir: 'up', label: 'Ramen Stool' },
    { id: 'stool_2', type: 'seat', x: 1300, y: 286, dir: 'up', label: 'Ramen Stool' },
    { id: 'stool_3', type: 'seat', x: 1355, y: 286, dir: 'up', label: 'Ramen Stool' },
    // Yakitori stools
    { id: 'stool_4', type: 'seat', x: 1280, y: 552, dir: 'up', label: 'Yatai Stool' },
    { id: 'stool_5', type: 'seat', x: 1345, y: 552, dir: 'up', label: 'Yatai Stool' },
    // Park benches
    { id: 'bench_1', type: 'bench', x: 690, y: 970, dir: 'down', label: 'Park Bench' },
    { id: 'bench_2', type: 'bench', x: 830, y: 970, dir: 'down', label: 'Park Bench' },
    { id: 'bench_3', type: 'bench', x: 460, y: 1260, dir: 'right', label: 'Sakura Bench' },
    // Station plaza bench
    { id: 'bench_4', type: 'bench', x: 300, y: 315, dir: 'down', label: 'Station Bench' },
    // Konbini bench
    { id: 'bench_5', type: 'bench', x: 1360, y: 1135, dir: 'down', label: 'Konbini Bench' },

    // Vending machines
    { id: 'vending_1', type: 'vending', x: 565, y: 240, label: 'Drink Machine (自販機)' },
    { id: 'vending_2', type: 'vending', x: 1190, y: 1050, label: 'Konbini Drink Machine' },
    { id: 'vending_3', type: 'vending', x: 1640, y: 1050, label: 'Arcade Energy Machine' },

    // Shrine Bell / Omikuji
    { id: 'shrine_bell', type: 'shrine', x: 330, y: 1095, label: 'Draw Omikuji Fortune (おみくじ)' }
  ];

  // Decorative trees (small trunk collision at base)
  const TREES = [
    { x: 120, y: 850, kind: 'sakura' },
    { x: 540, y: 860, kind: 'sakura' },
    { x: 1010, y: 920, kind: 'sakura' },
    { x: 140, y: 1290, kind: 'sakura' },
    { x: 560, y: 1340, kind: 'sakura' },
    { x: 1020, y: 1320, kind: 'sakura' },
    { x: 1140, y: 690, kind: 'maple' },
    { x: 1580, y: 740, kind: 'sakura' },
    { x: 2050, y: 740, kind: 'sakura' },
    { x: 1520, y: 1340, kind: 'pine' }
  ];

  const SPAWN_POINTS = [
    { x: 480, y: 520 },
    { x: 540, y: 560 },
    { x: 640, y: 490 },
    { x: 1320, y: 340 },
    { x: 760, y: 900 },
    { x: 1390, y: 1220 }
  ];

  const TRAFFIC_CYCLE_SEC = 14;

  const CITY_RULES = [
    {
      id: 'RED_LIGHT',
      code: 'Art. 1',
      title: 'Obey Crosswalk Signals',
      jp: '信号遵守',
      penalty: -5,
      description: 'Wait at the curb when the crosswalk signal is RED. Cross only on GREEN.'
    },
    {
      id: 'JAYWALKING',
      code: 'Art. 2',
      title: 'Use Marked Crosswalks',
      jp: '横断歩道利用',
      penalty: -5,
      description: 'Do not walk across open avenue asphalt outside the striped scramble crosswalks.'
    },
    {
      id: 'NO_RUNNING',
      code: 'Art. 3',
      title: 'Quiet & Walk-Only Zones',
      jp: '静粛歩行区域',
      penalty: -3,
      description: 'No sprinting (Shift) inside Sakura Shrine & Park or Omoide Lantern Alley.'
    },
    {
      id: 'ROAD_LOITER',
      code: 'Art. 4',
      title: 'Keep Roadways Clear',
      jp: '道路占有禁止',
      penalty: -4,
      description: 'Do not stand idle in active avenue lanes for more than 4 seconds.'
    },
    {
      id: 'CIVIC_CONDUCT',
      code: 'Art. 5',
      title: 'Respectful City Conduct',
      jp: '治安・マナー',
      penalty: -5,
      description: 'Avoid chat spam or profanity. Earn +Civic pts from checkups, shrines, & green crossings.'
    }
  ];

  // Ambient NPC definitions + autonomous real-time city service users
  const NPCS = [
    {
      id: 'npc_taro',
      name: 'Master Taro',
      role: 'Ramen Chef',
      roleType: 'chef',
      x: 1320,
      y: 265,
      dir: 'down',
      outfit: 'chef',
      hairStyle: 'short',
      hairColor: '#334155',
      accentColor: '#fb7185',
      accessory: 'headband',
      lines: [
        'Irasshaimase! Hot tonkotsu ramen is ready!',
        'Have a seat on a stool and chat with travelers!',
        'Nothing beats YoruMachi at night with warm broth.'
      ]
    },
    {
      id: 'npc_miko',
      name: 'Miko-chan',
      role: 'Shrine Keeper',
      roleType: 'shrine',
      x: 375,
      y: 1105,
      dir: 'left',
      outfit: 'shrine',
      hairStyle: 'long',
      hairColor: '#1e1b4b',
      accentColor: '#ef4444',
      accessory: 'ribbon',
      lines: [
        'Welcome to Sakura Inari Shrine! Ring the bell for an Omikuji.',
        'Please walk calmly inside the shrine grounds (no sprinting!).',
        'May good fortune find everyone in YoruMachi!'
      ]
    },
    {
      id: 'npc_kenji',
      name: 'DJ Kenji',
      role: 'Arcade Regular',
      roleType: 'arcade',
      x: 1750,
      y: 1145,
      dir: 'down',
      outfit: 'techwear',
      hairStyle: 'spiky',
      hairColor: '#38bdf8',
      accentColor: '#a855f7',
      accessory: 'headphones',
      lines: [
        'Just set a new high score inside Gigo Arcade!',
        'Grab a melon soda from the vending machine if you are thirsty.',
        'Use /w @name to whisper privately to another player!'
      ]
    },
    {
      id: 'svc_police',
      name: 'Officer Sato',
      role: 'City Police',
      roleType: 'police',
      x: 520,
      y: 642,
      dir: 'down',
      outfit: 'police',
      hairStyle: 'short',
      hairColor: '#0f172a',
      accentColor: '#38bdf8',
      accessory: 'police_cap',
      speed: 78,
      patrol: [
        { x: 520, y: 642 },
        { x: 745, y: 642 },
        { x: 745, y: 815 },
        { x: 520, y: 815 }
      ],
      lines: [
        'Keeping Shibuya Crossing safe! Please cross only on GREEN.',
        'Remember: No running inside Sakura Shrine or Omoide Alley.',
        'Stay on sidewalks and marked crosswalks to keep 100 Civic Points!'
      ]
    },
    {
      id: 'svc_doctor',
      name: 'Dr. Yuki',
      role: 'Medical Doctor',
      roleType: 'doctor',
      x: 455,
      y: 520,
      dir: 'down',
      outfit: 'doctor',
      hairStyle: 'bob',
      hairColor: '#312e81',
      accentColor: '#10b981',
      accessory: 'glasses',
      speed: 68,
      patrol: [
        { x: 455, y: 420 },
        { x: 455, y: 640 },
        { x: 455, y: 830 },
        { x: 740, y: 845 },
        { x: 455, y: 830 },
        { x: 455, y: 640 }
      ],
      lines: [
        'Hello citizen! Press [E] near me for a quick health checkup.',
        'Stay hydrated—grab matcha or water from the vending machines!',
        'Take deep breaths under the sakura trees if you feel tired.'
      ]
    },
    {
      id: 'svc_vendor',
      name: 'Ken-san',
      role: 'Street Vendor',
      roleType: 'vendor',
      x: 1460,
      y: 350,
      dir: 'down',
      outfit: 'vendor',
      hairStyle: 'short',
      hairColor: '#451a03',
      accentColor: '#f59e0b',
      accessory: 'headband',
      speed: 64,
      patrol: [
        { x: 1460, y: 340 },
        { x: 1460, y: 635 },
        { x: 1460, y: 845 },
        { x: 1320, y: 845 },
        { x: 1460, y: 845 },
        { x: 1460, y: 635 }
      ],
      lines: [
        'Fresh hot Takoyaki & Mitarashi Dango! Press [E] to order!',
        'Please enjoy your snacks seated at a bench or yatai stool.',
        'Omoide Alley smells amazing tonight, doesn’t it?'
      ]
    },
    {
      id: 'svc_parcel',
      name: 'Yamato-kun',
      role: 'Parcel Service',
      roleType: 'parcel',
      x: 410,
      y: 340,
      dir: 'right',
      outfit: 'parcel',
      hairStyle: 'spiky',
      hairColor: '#1e293b',
      accentColor: '#eab308',
      accessory: 'parcel_cap',
      carryingParcel: true,
      speed: 92,
      patrol: [
        { x: 410, y: 340 },
        { x: 520, y: 640 },
        { x: 520, y: 820 },
        { x: 1020, y: 820 },
        { x: 1200, y: 820 },
        { x: 1620, y: 1180 },
        { x: 1200, y: 820 },
        { x: 1020, y: 820 },
        { x: 520, y: 820 },
        { x: 520, y: 640 }
      ],
      lines: [
        'Express city parcel delivery! Always stopping for red lights!',
        'Delivering manga crates and matcha tins across all 4 districts.',
        'Press [E] to sign for a neighborhood delivery package!'
      ]
    },
    {
      id: 'svc_ranger',
      name: 'Mei-san',
      role: 'Park Inspector',
      roleType: 'ranger',
      x: 560,
      y: 960,
      dir: 'down',
      outfit: 'ranger',
      hairStyle: 'ponytail',
      hairColor: '#14532d',
      accentColor: '#34d399',
      accessory: 'ribbon',
      speed: 62,
      patrol: [
        { x: 560, y: 960 },
        { x: 880, y: 960 },
        { x: 960, y: 1220 },
        { x: 440, y: 1220 }
      ],
      lines: [
        'Welcome to Sakura Park! Please walk calmly and keep the pond clean.',
        'The koi fish love quiet visitors—no sprinting near the shrine!',
        'Press [E] to check park & environmental guidelines.'
      ]
    }
  ];

  function getTrafficState(nowMs = Date.now()) {
    const t = ((nowMs / 1000) % TRAFFIC_CYCLE_SEC + TRAFFIC_CYCLE_SEC) % TRAFFIC_CYCLE_SEC;
    if (t < 5.5) {
      return { ns: 'green', ew: 'red', phaseRemaining: Math.ceil(5.5 - t) };
    }
    if (t < 7.0) {
      return { ns: 'yellow', ew: 'red', phaseRemaining: Math.ceil(7.0 - t) };
    }
    if (t < 12.5) {
      return { ns: 'red', ew: 'green', phaseRemaining: Math.ceil(12.5 - t) };
    }
    return { ns: 'red', ew: 'yellow', phaseRemaining: Math.ceil(14.0 - t) };
  }

  function isOnHorizontalRoad(x, y) {
    return y >= 672 && y <= 788;
  }

  function isOnVerticalRoad(x, y) {
    return (x >= 546 && x <= 704 && y >= 366 && y <= 794) || (x >= 1046 && x <= 1144);
  }

  function isInNSCrosswalk(x, y) {
    return (
      y >= 672 &&
      y <= 788 &&
      ((x >= 545 && x <= 705) || (x >= 1046 && x <= 1144))
    );
  }

  function isInEWCrosswalk(x, y) {
    return (
      y >= 672 &&
      y <= 788 &&
      ((x >= 485 && x <= 533) || (x >= 725 && x <= 773))
    );
  }

  function isInQuietZone(x, y) {
    // Sakura Shrine & Park OR Omoide Lantern Alley
    const inPark = x >= 35 && x <= 1040 && y >= 795 && y <= 1460;
    const inAlley = x >= 1150 && x <= 2165 && y >= 30 && y <= 665;
    return inPark || inAlley;
  }

  function evaluatePositionRules(x, y, isSprinting, nowMs = Date.now()) {
    const traffic = getTrafficState(nowMs);
    const inNS = isInNSCrosswalk(x, y);
    const inEW = isInEWCrosswalk(x, y);
    const onRoad = isOnHorizontalRoad(x, y) || isOnVerticalRoad(x, y);

    if (inNS && traffic.ns === 'red') {
      return { violation: 'RED_LIGHT', onRoad: true, inCrosswalk: true, traffic };
    }
    if (inEW && traffic.ew === 'red') {
      return { violation: 'RED_LIGHT', onRoad: true, inCrosswalk: true, traffic };
    }
    if (onRoad && !inNS && !inEW) {
      return { violation: 'JAYWALKING', onRoad: true, inCrosswalk: false, traffic };
    }
    if (isSprinting && isInQuietZone(x, y)) {
      return { violation: 'NO_RUNNING', onRoad: false, inCrosswalk: false, traffic };
    }
    return {
      violation: null,
      onRoad,
      inCrosswalk: inNS || inEW,
      crosswalkGreen: (inNS && traffic.ns === 'green') || (inEW && traffic.ew === 'green'),
      traffic
    };
  }

  function getZoneAt(x, y) {
    for (const z of ZONES) {
      if (x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) {
        return z;
      }
    }
    return ZONES[0];
  }

  function resolveCollisions(x, y, radius = PLAYER_RADIUS) {
    let nx = Math.max(radius + 16, Math.min(WORLD_WIDTH - radius - 16, x));
    let ny = Math.max(radius + 16, Math.min(WORLD_HEIGHT - radius - 16, y));

    // Resolve against AABB buildings
    for (const b of BUILDINGS) {
      const closestX = Math.max(b.x, Math.min(nx, b.x + b.w));
      const closestY = Math.max(b.y, Math.min(ny, b.y + b.h));
      const dx = nx - closestX;
      const dy = ny - closestY;
      const distSq = dx * dx + dy * dy;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          nx += (dx / dist) * push;
          ny += (dy / dist) * push;
        } else {
          // Inside box: push out toward nearest edge
          const left = nx - b.x;
          const right = (b.x + b.w) - nx;
          const top = ny - b.y;
          const bottom = (b.y + b.h) - ny;
          const minEdge = Math.min(left, right, top, bottom);
          if (minEdge === left) nx = b.x - radius;
          else if (minEdge === right) nx = b.x + b.w + radius;
          else if (minEdge === top) ny = b.y - radius;
          else ny = b.y + b.h + radius;
        }
      }
    }

    // Resolve against tree trunks
    for (const t of TREES) {
      const trunkR = 14;
      const dx = nx - t.x;
      const dy = ny - (t.y + 8);
      const minD = radius + trunkR;
      const distSq = dx * dx + dy * dy;
      if (distSq < minD * minD && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = minD - dist;
        nx += (dx / dist) * push;
        ny += (dy / dist) * push;
      }
    }

    return { x: nx, y: ny };
  }

  return {
    WORLD_WIDTH,
    WORLD_HEIGHT,
    PLAYER_RADIUS,
    TRAFFIC_CYCLE_SEC,
    CITY_RULES,
    ZONES,
    BUILDINGS,
    INTERACTABLES,
    TREES,
    SPAWN_POINTS,
    NPCS,
    getZoneAt,
    getTrafficState,
    evaluatePositionRules,
    resolveCollisions
  };
}));
