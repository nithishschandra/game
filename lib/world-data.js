(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WorldData = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const WORLD_WIDTH = 5600;
  const WORLD_HEIGHT = 4560;

  // Player collision radius
  const PLAYER_RADIUS = 16;

  // District zones for UI location badge & minimap
  const ZONES = [
    { id: 'station', name: 'YoruMachi Station Crossing', jp: '夜街駅前交差点', x: 0, y: 0, w: 1100, h: 780 },
    { id: 'yokocho', name: 'Omoide Lantern Alley', jp: '思い出横丁', x: 1100, y: 0, w: 1100, h: 780 },
    { id: 'shrine', name: 'Sakura Shrine & Koi Park', jp: '桜神社・公園', x: 0, y: 780, w: 1150, h: 720 },
    { id: 'arcade', name: 'Akiba Arcade & Konbini Plaza', jp: '電気街・コンビニ広場', x: 1150, y: 780, w: 1050, h: 720 },
    { id: 'shinjuku', name: 'Shinjuku Neon Ward', jp: '新宿ネオン街', x: 2200, y: 0, w: 1700, h: 1500 },
    { id: 'asakusa', name: 'Asakusa & Sumida Old Town', jp: '浅草・隅田下町', x: 3900, y: 0, w: 1700, h: 1500 },
    { id: 'chuo', name: 'Chuo Grand Business District', jp: '中央大通りビジネス街', x: 0, y: 1500, w: 2200, h: 1500 },
    { id: 'roppongi', name: 'Roppongi & Ginza Promenade', jp: '六本木・銀座プロムナード', x: 2200, y: 1500, w: 3400, h: 1500 },
    { id: 'bay', name: 'Shinagawa & Tokyo Bay Harbor', jp: '品川・東京ベイエリア', x: 0, y: 3000, w: 5600, h: 1560 }
  ];

  // Central configurable traffic & law enforcement parameters
  const TRAFFIC_CONFIG = {
    speedLimitsKmh: {
      residential: 30,
      commercial: 40,
      main: 50,
      highway: 80,
      pedestrian: 10
    },
    unitsPerSecToKmh: 0.12,
    speedGraceMs: 1100,
    violationCooldownMs: 6000,
    minorExcessMax: 5,
    warningExcessMax: 15,
    offenceExcessMax: 30,
    policeDetectionRange: 340,
    policePursuitSightRange: 540,
    pursuitEscapeTimeoutMs: 14000,
    warningPulloverTimeoutMs: 6500,
    arrestDetentionMs: 6000,
    accidentClearMs: 16000,
    vehicleSpecs: {
      none:        { radius: 14, mass: 1,   maxHealth: 100, cruiseUnits: 185, turboUnits: 265, width: 14, length: 14 },
      bicycle:     { radius: 16, mass: 1.5, maxHealth: 100, cruiseUnits: 210, turboUnits: 260, width: 10, length: 24 },
      bike:        { radius: 19, mass: 3.5, maxHealth: 100, cruiseUnits: 340, turboUnits: 640, width: 14, length: 28 },
      car:         { radius: 26, mass: 10,  maxHealth: 100, cruiseUnits: 375, turboUnits: 730, width: 24, length: 44 },
      bus:         { radius: 34, mass: 26,  maxHealth: 160, cruiseUnits: 300, turboUnits: 520, width: 28, length: 64 },
      truck:       { radius: 32, mass: 22,  maxHealth: 150, cruiseUnits: 315, turboUnits: 560, width: 26, length: 56 },
      police_car:  { radius: 26, mass: 12,  maxHealth: 130, cruiseUnits: 390, turboUnits: 780, width: 24, length: 44 },
      police_bike: { radius: 19, mass: 4.0, maxHealth: 110, cruiseUnits: 360, turboUnits: 700, width: 14, length: 28 },
      ambulance:   { radius: 30, mass: 18,  maxHealth: 150, cruiseUnits: 380, turboUnits: 700, width: 26, length: 50 }
    },
    wantedThresholds: [0, 15, 35, 65, 105, 155] // points required for Wanted Levels 0..5
  };

  function makeRoad(id, name, jp, orient, x, y, w, h, isMain, category, restrictedVehicles = []) {
    const z = ZONES.find((zn) => x + w * 0.5 >= zn.x && x + w * 0.5 < zn.x + zn.w && y + h * 0.5 >= zn.y && y + h * 0.5 < zn.y + zn.h) || ZONES[0];
    return {
      id,
      name,
      jp,
      orient,
      x,
      y,
      w,
      h,
      isMain,
      districtId: z.id,
      category,
      speedLimitKmh: TRAFFIC_CONFIG.speedLimitsKmh[category] ?? 40,
      directionRule: 'two_way_right_hand',
      restrictedVehicles,
      rules: category === 'pedestrian' ? ['PEDESTRIAN_PRIORITY', 'NO_MOTOR_VEHICLES'] : ['OBEY_SPEED_LIMIT', 'OBEY_SIGNALS', 'KEEP_RIGHT_LANE']
    };
  }

  // 20 City Streets (10 East-West + 10 North-South, including 5 Main Streets)
  const STREETS = [
    // 10 Horizontal Streets
    makeRoad('h_main_1', 'Shibuya Main Dori', '渋谷メイン通り', 'h', 0, 665, WORLD_WIDTH, 130, true, 'main'),
    makeRoad('h_st_2', 'Shinagawa South St', '品川南通り', 'h', 0, 1480, WORLD_WIDTH, 80, false, 'commercial'),
    makeRoad('h_st_3', 'Ebisu Garden St', '恵比寿通り', 'h', 0, 1840, WORLD_WIDTH, 80, false, 'residential'),
    makeRoad('h_main_2', 'Chuo Grand Ave', '中央大通り', 'h', 0, 2200, WORLD_WIDTH, 126, true, 'main'),
    makeRoad('h_st_5', 'Roppongi Hills St', '六本木通り', 'h', 0, 2600, WORLD_WIDTH, 80, false, 'commercial'),
    makeRoad('h_st_6', 'Ginza Matsuri St', '銀座まつり通り', 'h', 0, 2960, WORLD_WIDTH, 80, false, 'commercial'),
    makeRoad('h_st_7', 'Asakusa Lantern St', '浅草提灯通り', 'h', 0, 3320, WORLD_WIDTH, 80, false, 'residential'),
    makeRoad('h_main_3', 'Tokyo Bay Boulevard', '東京ベイ大通り', 'h', 0, 3680, WORLD_WIDTH, 126, true, 'highway'),
    makeRoad('h_st_9', 'Odaiba Pier St', 'お台場埠頭通り', 'h', 0, 4060, WORLD_WIDTH, 80, false, 'highway'),
    makeRoad('h_st_10', 'Harbor Promenade St', 'ハーバー遊歩道通り', 'h', 0, 4420, WORLD_WIDTH, 80, false, 'pedestrian', ['car', 'bike', 'bus', 'truck']),

    // 10 Vertical Streets
    makeRoad('v_main_1', 'Central Station Dori', '中央駅メイン通り', 'v', 1040, 0, 110, WORLD_HEIGHT, true, 'main'),
    makeRoad('v_st_2', 'Akiba East St', '秋葉原東通り', 'v', 2220, 0, 80, WORLD_HEIGHT, false, 'commercial'),
    makeRoad('v_st_3', 'Kichijoji St', '吉祥寺通り', 'v', 2620, 0, 80, WORLD_HEIGHT, false, 'residential'),
    makeRoad('v_st_4', 'Shimokita Alley St', '下北沢通り', 'v', 3020, 0, 80, WORLD_HEIGHT, false, 'pedestrian', ['car', 'bike', 'bus', 'truck']),
    makeRoad('v_main_2', 'Shinjuku Grand Ave', '新宿大通り', 'v', 3420, 0, 126, WORLD_HEIGHT, true, 'main'),
    makeRoad('v_st_6', 'Ikebukuro West St', '池袋西通り', 'v', 3860, 0, 80, WORLD_HEIGHT, false, 'commercial'),
    makeRoad('v_st_7', 'Yanaka Temple St', '谷中寺町通り', 'v', 4260, 0, 80, WORLD_HEIGHT, false, 'residential'),
    makeRoad('v_st_8', 'Sumida River St', '隅田川通り', 'v', 4660, 0, 80, WORLD_HEIGHT, false, 'residential'),
    makeRoad('v_st_9', 'Tsukiji Market St', '築地市場通り', 'v', 5060, 0, 80, WORLD_HEIGHT, false, 'commercial'),
    makeRoad('v_st_10', 'Toyosu Bay St', '豊洲ベイ通り', 'v', 5460, 0, 80, WORLD_HEIGHT, false, 'highway')
  ];

  // Core scramble crossing spur connecting Station Plaza to Shibuya Main Dori
  const CONNECTOR_STREETS = [
    makeRoad('v_station_spur', 'Station Scramble Spur', '駅前スクランブル支線', 'v', 540, 360, 170, 440, false, 'commercial')
  ];

  // Solid obstacles / buildings (12 original + 100 expansion buildings = 112 total)
  const CORE_BUILDINGS = [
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

  const EXPANSION_CATALOG = [
    { type: 'tower', label: 'Shinjuku Sky Tower', jp: '新宿スカイタワー', accent: '#38bdf8' },
    { type: 'izakaya', label: 'Golden Gai Tavern', jp: 'ゴールデン街酒場', accent: '#fb923c' },
    { type: 'konbini', label: 'Lawson Night Mart', jp: '夜街ローソン', accent: '#22d3ee' },
    { type: 'arcade', label: 'Taito Station', jp: 'タイトーステーション', accent: '#c084fc' },
    { type: 'karaoke', label: 'Big Echo Karaoke', jp: 'ビッグエコー', accent: '#f472b6' },
    { type: 'machiya', label: 'Kyoto Wagashi House', jp: '京和菓子舗', accent: '#34d399' },
    { type: 'bookstore', label: 'Tsutaya Books & Vinyl', jp: '蔦屋書店', accent: '#facc15' },
    { type: 'station', label: 'Tokyo Metro Hub', jp: 'メトロ連絡口', accent: '#60a5fa' },
    { type: 'shrine', label: 'Hachiko Inari Temple', jp: '稲荷分社', accent: '#ef4444' },
    { type: 'stall', label: 'Takoyaki Corner', jp: 'たこ焼き屋台', accent: '#f59e0b' }
  ];

  const MARKET_STREET_SHOPS = [
    { label: 'Fresh Vegetable Market', jp: '新鮮八百屋市場', accent: '#22c55e', kind: 'veg' },
    { label: 'Tsukiji Fish Market', jp: '築地鮮魚市場', accent: '#0ea5e9', kind: 'fish' },
    { label: 'Orchard Fruit Market', jp: '果物フルーツ市場', accent: '#fb7185', kind: 'fruit' },
    { label: 'Wagashi Sweets Market', jp: '和菓子・団子市場', accent: '#f472b6', kind: 'sweets' },
    { label: 'Ikebana Flower Market', jp: '生花フラワー市場', accent: '#ec4899', kind: 'flower' },
    { label: 'Artisan Bakery Market', jp: '焼きたてパン市場', accent: '#f59e0b', kind: 'bakery' },
    { label: 'Spice & Tea Market', jp: '茶葉・スパイス市場', accent: '#10b981', kind: 'tea' },
    { label: 'Kimono Textile Market', jp: '着物・織物市場', accent: '#8b5cf6', kind: 'cloth' },
    { label: 'Pottery & Crafts Market', jp: '陶芸・民芸市場', accent: '#d97706', kind: 'craft' },
    { label: 'Retro Vinyl Market', jp: 'レトロ玩具・音盤市場', accent: '#eab308', kind: 'vinyl' },
    { label: 'Street Grill Market', jp: '串焼き屋台市場', accent: '#ef4444', kind: 'grill' },
    { label: 'Organic Farmers Market', jp: '有機農家マーケット', accent: '#4ade80', kind: 'organic' }
  ];

  const PLAYGROUNDS = [
    { id: 'pg_sakura', name: 'Sakura Park Playground', jp: '桜公園遊び場', x: 220, y: 1315, w: 185, h: 120 },
    { id: 'pg_shinjuku', name: 'Shinjuku Kids Playground', jp: '新宿キッズ公園', x: 2740, y: 1968, w: 240, h: 180 },
    { id: 'pg_chuo', name: 'Chuo Family Playground', jp: '中央ファミリー公園', x: 2340, y: 3088, w: 240, h: 180 },
    { id: 'pg_bay', name: 'Tokyo Bay Playground', jp: '東京ベイ遊び場', x: 3980, y: 3848, w: 240, h: 168 }
  ];

  const EAST_COLS = [
    [2300, 2620],
    [2700, 3020],
    [3100, 3420],
    [3546, 3860],
    [3940, 4260],
    [4340, 4660],
    [4740, 5060],
    [5140, 5460]
  ];

  const SOUTH_ROWS = [
    { y: 1598, h: 200 },
    { y: 1958, h: 200 },
    { y: 2364, h: 196 },
    { y: 2718, h: 200 },
    { y: 3078, h: 200 },
    { y: 3438, h: 200 },
    { y: 3842, h: 180 },
    { y: 4178, h: 200 }
  ];

  function buildExpansionBuildings() {
    const list = [];
    let idx = 0;

    function pushBuilding(x, y, w, h, override = null) {
      const tpl = override || EXPANSION_CATALOG[idx % EXPANSION_CATALOG.length];
      idx++;
      list.push({
        id: `city_bldg_${idx}`,
        x,
        y,
        w,
        h,
        type: tpl.type,
        label: override ? tpl.label : `${tpl.label} #${idx}`,
        jp: tpl.jp,
        accent: tpl.accent,
        marketKind: tpl.kind || null
      });
    }

    // 1. Eastern Expansion Blocks (8 columns x 4 sub-rows = 32 buildings)
    // Guarantees Vegetable Stores & Hotels on every East Wing street + Shinjuku High School
    for (let c = 0; c < EAST_COLS.length; c++) {
      const [cStart, cEnd] = EAST_COLS[c];
      const bw = cEnd - cStart - 72;
      const bx = cStart + 36;

      if (c % 2 === 0) {
        pushBuilding(bx, 90, bw, 215, { type: 'vegetable', label: `Yaoya Fresh Veg #${c + 1}`, jp: '八百屋新鮮野菜', accent: '#22c55e' });
        pushBuilding(bx, 375, bw, 215);
        pushBuilding(bx, 865, bw, 220, { type: 'hotel', label: `Grand Sakura Hotel #${c + 1}`, jp: 'グランド桜ホテル', accent: '#f59e0b' });
        pushBuilding(bx, 1165, bw, 220);
      } else {
        pushBuilding(bx, 90, bw, 215, { type: 'hotel', label: `Tokyo Bay Hotel #${c + 1}`, jp: '東京ベイホテル', accent: '#fbbf24' });
        if (c === 1) {
          pushBuilding(bx, 375, bw, 215, { type: 'school', label: 'Shinjuku High School', jp: '新宿高等学校', accent: '#38bdf8' });
        } else {
          pushBuilding(bx, 375, bw, 215);
        }
        pushBuilding(bx, 865, bw, 220, { type: 'vegetable', label: `Midori Veg Market #${c + 1}`, jp: 'みどり八百屋', accent: '#16a34a' });
        pushBuilding(bx, 1165, bw, 220);
      }
    }

    // 2. Row 0 of South (y: 1598, right along h_st_2 Grand Market Street) = 12 distinct Markets!
    const mRow = SOUTH_ROWS[0];
    const marketSlots = [
      { x: 95, w: 405 },
      { x: 565, w: 405 },
      { x: 1210, w: 435 },
      { x: 1715, w: 435 },
      ...EAST_COLS.map(([cStart, cEnd]) => ({ x: cStart + 36, w: cEnd - cStart - 72 }))
    ];
    for (let m = 0; m < marketSlots.length; m++) {
      const mDef = MARKET_STREET_SHOPS[m % MARKET_STREET_SHOPS.length];
      pushBuilding(marketSlots[m].x, mRow.y, marketSlots[m].w, mRow.h, {
        type: 'market',
        label: mDef.label,
        jp: mDef.jp,
        accent: mDef.accent,
        kind: mDef.kind
      });
    }

    // 3. Southern Expansion Rows 1..7 (7 rows x 8 buildings = 56 buildings; total new = 32 + 12 + 56 = 100!)
    // Ensures every street has Vegetable Stores & Hotels + 3 more Schools
    for (let r = 1; r < SOUTH_ROWS.length; r++) {
      const row = SOUTH_ROWS[r];
      // West Col 0 (95, 565)
      if (r === 1) {
        pushBuilding(95, row.y, 405, row.h, { type: 'school', label: 'Sakura Elementary School', jp: '桜小学校', accent: '#38bdf8' });
      } else {
        pushBuilding(
          95,
          row.y,
          405,
          row.h,
          r % 2 === 0
            ? { type: 'vegetable', label: `Marche Veg Store #${r}`, jp: '八百屋マルシェ', accent: '#22c55e' }
            : null
        );
      }
      pushBuilding(
        565,
        row.y,
        405,
        row.h,
        r % 2 === 1
          ? { type: 'hotel', label: `Shibuya Palace Hotel #${r}`, jp: '渋谷パレスホテル', accent: '#fbbf24' }
          : { type: 'vegetable', label: `Kanda Fresh Veg #${r}`, jp: '神田青果店', accent: '#16a34a' }
      );

      // Central Col 1 (1210, 1715)
      pushBuilding(
        1210,
        row.y,
        435,
        row.h,
        r % 2 === 0
          ? { type: 'hotel', label: `Chuo Grand Hotel #${r}`, jp: '中央グランドホテル', accent: '#f59e0b' }
          : { type: 'vegetable', label: `Shinagawa Veg Mart #${r}`, jp: '品川野菜市場', accent: '#22c55e' }
      );
      if (r === 3) {
        pushBuilding(1715, row.y, 435, row.h, { type: 'school', label: 'Chuo International School', jp: '中央国際学園', accent: '#60a5fa' });
      } else {
        pushBuilding(1715, row.y, 435, row.h);
      }

      // East Cols (4 buildings per row, leaving open pocket blocks for Playgrounds)
      const eastIndices = r % 2 === 1 ? [0, 2, 4, 6] : [1, 3, 5, 7];
      for (let ei = 0; ei < eastIndices.length; ei++) {
        const colIdx = eastIndices[ei];
        const [cStart, cEnd] = EAST_COLS[colIdx];
        const bw = cEnd - cStart - 72;
        if (r === 5 && colIdx === 6) {
          pushBuilding(cStart + 36, row.y, bw, row.h, { type: 'school', label: 'Tokyo Bay Tech Academy', jp: '東京湾工専', accent: '#38bdf8' });
        } else if (ei === 0) {
          pushBuilding(cStart + 36, row.y, bw, row.h, { type: 'vegetable', label: `Fresh Produce #${r}-${colIdx}`, jp: '新鮮八百屋', accent: '#22c55e' });
        } else if (ei === 1) {
          pushBuilding(cStart + 36, row.y, bw, row.h, { type: 'hotel', label: `City Stay Hotel #${r}-${colIdx}`, jp: 'シティホテル', accent: '#fbbf24' });
        } else {
          pushBuilding(cStart + 36, row.y, bw, row.h);
        }
      }
    }

    return list;
  }

  const BUILDINGS = [...CORE_BUILDINGS, ...buildExpansionBuildings()];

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
    { id: 'shrine_bell', type: 'shrine', x: 330, y: 1095, label: 'Draw Omikuji Fortune (おみくじ)' },

    // Vehicle Repair & Service Stations
    { id: 'repair_station_1', type: 'repair', x: 970, y: 635, label: 'Repair & Fine Terminal [E]' },
    { id: 'repair_station_2', type: 'repair', x: 2185, y: 1455, label: 'Auto Service & Fine Pay [E]' }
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
    },
    // Police Patrol Cruiser & Police Motorcycle + City Cars, Bikes & Bicycles
    {
      id: 'svc_police_car',
      name: 'Officer Tanaka',
      role: 'Police Cruiser',
      roleType: 'police',
      vehicle: 'police_car',
      x: 820,
      y: 745,
      dir: 'right',
      outfit: 'police',
      hairStyle: 'short',
      hairColor: '#0f172a',
      accentColor: '#38bdf8',
      accessory: 'police_cap',
      speed: 195,
      patrol: [
        { x: 180, y: 745 },
        { x: 3480, y: 745 },
        { x: 3480, y: 2260 },
        { x: 1095, y: 2260 },
        { x: 1095, y: 745 }
      ],
      lines: [
        'Keisatsucho Patrol Unit 1! Yield to crosswalks & obey traffic lights.',
        'You can also drive a Car, Bike, Bicycle, or Police Cruiser from the Vehicle menu!'
      ]
    },
    {
      id: 'svc_police_bike',
      name: 'Officer Ken',
      role: 'Police Bike',
      roleType: 'police',
      vehicle: 'police_bike',
      x: 1095,
      y: 1200,
      dir: 'down',
      outfit: 'police',
      hairStyle: 'spiky',
      hairColor: '#1e293b',
      accentColor: '#60a5fa',
      accessory: 'police_cap',
      speed: 175,
      patrol: [
        { x: 1095, y: 220 },
        { x: 1095, y: 1520 },
        { x: 2260, y: 1520 },
        { x: 2260, y: 730 },
        { x: 1095, y: 730 }
      ],
      lines: [
        'Shirobai Police Motorcycle Unit patrolling Market Street & Central Dori!',
        'Drive safely and watch for pedestrians on the scramble crosswalks.'
      ]
    },
    {
      id: 'veh_taxi_1',
      name: 'Sakura Taxi',
      role: 'City Taxi',
      roleType: 'driver',
      vehicle: 'car',
      x: 1500,
      y: 710,
      dir: 'left',
      outfit: 'cafe',
      hairStyle: 'short',
      hairColor: '#334155',
      accentColor: '#facc15',
      accessory: 'none',
      speed: 165,
      patrol: [
        { x: 260, y: 710 },
        { x: 2660, y: 710 },
        { x: 2660, y: 2260 },
        { x: 260, y: 2260 }
      ],
      lines: [
        'Tokyo City Taxi! Need a ride to Shinjuku or Grand Market Street?',
        'Always stopping smoothly on RED signals!'
      ]
    },
    {
      id: 'veh_bike_1',
      name: 'Haruto',
      role: 'Street Rider',
      roleType: 'rider',
      vehicle: 'bike',
      x: 1900,
      y: 755,
      dir: 'right',
      outfit: 'techwear',
      hairStyle: 'spiky',
      hairColor: '#1e293b',
      accentColor: '#f43f5e',
      accessory: 'none',
      speed: 160,
      patrol: [
        { x: 760, y: 755 },
        { x: 3480, y: 755 },
        { x: 3480, y: 1520 },
        { x: 1095, y: 1520 }
      ],
      lines: [
        'Cruising past Market Street on my sport bike!',
        'Try picking Motorbike or Bicycle from the top Vehicle selector.'
      ]
    },
    {
      id: 'veh_bicycle_1',
      name: 'Nana-chan',
      role: 'City Cyclist',
      roleType: 'cyclist',
      vehicle: 'bicycle',
      x: 880,
      y: 825,
      dir: 'right',
      outfit: 'seifuku',
      hairStyle: 'ponytail',
      hairColor: '#451a03',
      accentColor: '#f472b6',
      accessory: 'ribbon',
      speed: 112,
      patrol: [
        { x: 480, y: 825 },
        { x: 1020, y: 825 },
        { x: 1020, y: 1440 },
        { x: 480, y: 1440 }
      ],
      lines: [
        'Cycling along Sakura Park! Bicycles are peaceful and eco-friendly.'
      ]
    },
    {
      id: 'veh_bus_1',
      name: 'Toei City Bus #12',
      role: 'City Bus',
      roleType: 'driver',
      vehicle: 'bus',
      x: 1320,
      y: 755,
      dir: 'right',
      outfit: 'worker',
      hairStyle: 'short',
      hairColor: '#1e293b',
      accentColor: '#10b981',
      accessory: 'none',
      speed: 145,
      patrol: [
        { x: 240, y: 755 },
        { x: 3490, y: 755 },
        { x: 3490, y: 2290 },
        { x: 1095, y: 2290 },
        { x: 1095, y: 755 }
      ],
      lines: [
        'Toei City Bus stopping at Shibuya & Chuo Ave! Give buses right-of-way!'
      ]
    },
    {
      id: 'veh_truck_1',
      name: 'KuroNeko Freight',
      role: 'Delivery Truck',
      roleType: 'driver',
      vehicle: 'truck',
      x: 2400,
      y: 2230,
      dir: 'left',
      outfit: 'parcel',
      hairStyle: 'short',
      hairColor: '#451a03',
      accentColor: '#f59e0b',
      accessory: 'parcel_cap',
      speed: 150,
      patrol: [
        { x: 340, y: 2230 },
        { x: 4280, y: 2230 },
        { x: 4280, y: 1510 },
        { x: 340, y: 1510 }
      ],
      lines: [
        'Freight delivery bound for Grand Market Street! Watch wide turns!'
      ]
    },
    {
      id: 'svc_ambulance',
      name: 'Tokyo EMS #01',
      role: 'Emergency Ambulance',
      roleType: 'ambulance',
      vehicle: 'ambulance',
      x: 990,
      y: 830,
      dir: 'up',
      outfit: 'doctor',
      hairStyle: 'short',
      hairColor: '#0f172a',
      accentColor: '#ef4444',
      accessory: 'none',
      speed: 240,
      patrol: [
        { x: 990, y: 830 },
        { x: 990, y: 745 },
        { x: 520, y: 745 },
        { x: 520, y: 635 },
        { x: 990, y: 635 }
      ],
      lines: [
        'Tokyo Fire Dept EMS standby! Responding to severe traffic accidents.'
      ]
    },
    // 12 Live Market Street Vendors along h_st_2 (y: 1480..1560) selling at each market
    ...[
      { name: 'Yumi-san', item: '🥬', goods: 'Fresh Daikon & Cabbage', x: 295, outfit: 'vendor', accent: '#22c55e' },
      { name: 'Goro-san', item: '🐟', goods: 'Tsukiji Salmon & Tuna', x: 765, outfit: 'chef', accent: '#0ea5e9' },
      { name: 'Hana-chan', item: '🍓', goods: 'Sweet Melon & Strawberries', x: 1425, outfit: 'yukata', accent: '#fb7185' },
      { name: 'Chiyo-san', item: '🍡', goods: 'Matcha & Sakura Dango', x: 1930, outfit: 'cafe', accent: '#f472b6' },
      { name: 'Aoi-san', item: '💐', goods: 'Sakura & Ikebana Bouquets', x: 2460, outfit: 'yukata', accent: '#ec4899' },
      { name: 'Kenta-kun', item: '🥐', goods: 'Warm Melonpan & Croissants', x: 2860, outfit: 'cafe', accent: '#f59e0b' },
      { name: 'Ren-san', item: '🫖', goods: 'Uji Hojicha & Spices', x: 3260, outfit: 'vendor', accent: '#10b981' },
      { name: 'Sora-san', item: '👘', goods: 'Handwoven Silk Yukata', x: 3700, outfit: 'yukata', accent: '#8b5cf6' },
      { name: 'Takumi-san', item: '🏺', goods: 'Handcrafted Ceramic Bowls', x: 4100, outfit: 'machiya', accent: '#d97706' },
      { name: 'Mina-chan', item: '💿', goods: 'City Pop Vinyls & Retro Toys', x: 4500, outfit: 'hoodie', accent: '#eab308' },
      { name: 'Ryo-san', item: '🍢', goods: 'Charcoal Yakitori & Oden', x: 4900, outfit: 'vendor', accent: '#ef4444' },
      { name: 'Daichi-san', item: '🍯', goods: 'Organic Honey & Onigiri', x: 5300, outfit: 'vendor', accent: '#4ade80' }
    ].map((m, idx) => ({
      id: `mkt_vendor_${idx + 1}`,
      name: m.name,
      role: 'Market Seller',
      roleType: 'market_vendor',
      sellItem: m.item,
      sellGoods: m.goods,
      x: m.x,
      y: 1580,
      dir: 'up',
      outfit: m.outfit === 'machiya' ? 'cafe' : m.outfit,
      hairStyle: idx % 2 === 0 ? 'bob' : 'short',
      hairColor: '#1e293b',
      accentColor: m.accent,
      accessory: idx % 2 === 0 ? 'headband' : 'ribbon',
      lines: [
        `Irasshaimase! Fresh ${m.goods} (${m.item}) on sale at Market Street!`,
        `Welcome to Grand Market Street — explore all 12 specialty markets!`
      ]
    })),
    ...buildCityBots()
  ];

  function buildCityBots() {
    const bots = [];
    const maleNames = ['Ren', 'Haruto', 'Sota', 'Yuto', 'Kaito', 'Riku', 'Takumi', 'Sho', 'Daiki', 'Koji', 'Ryota', 'Shin', 'Naoki', 'Kazuki'];
    const femaleNames = ['Yui', 'Aoi', 'Hina', 'Sakura', 'Mei', 'Rin', 'Mio', 'Koharu', 'Akari', 'Emi', 'Natsuki', 'Yuna', 'Saki', 'Kana'];
    const kidNames = ['Taro-kun', 'Momo-chan', 'Pochi-kun', 'Hana-chan', 'Leo-kun', 'Kiko-chan', 'Sora-kun', 'Miyu-chan', 'Ryo-kun', 'Nana-chan', 'Kai-kun', 'Mei-chan'];
    const hairPalette = ['#0f172a', '#1e293b', '#451a03', '#78350f', '#312e81', '#831843', '#1e3a8a'];
    const accentPalette = ['#f472b6', '#38bdf8', '#34d399', '#fbbf24', '#fb7185', '#a855f7', '#22d3ee'];

    const hStreets = STREETS.filter((s) => s.orient === 'h');
    const vStreets = STREETS.filter((s) => s.orient === 'v');

    // 1. 20 Police Bots (10 foot patrol, 5 police cars, 5 police bikes; male & female)
    for (let i = 0; i < 20; i++) {
      const gender = i % 2 === 0 ? 'male' : 'female';
      const name = (gender === 'male' ? maleNames : femaleNames)[i % 14];
      const vehicle = i < 10 ? 'none' : i < 15 ? 'police_car' : 'police_bike';
      const hSt = hStreets[i % hStreets.length];
      const vSt = vStreets[(i * 3) % vStreets.length];
      const baseX = Math.max(120, Math.min(WORLD_WIDTH - 240, vSt.x + (vehicle === 'none' ? -18 : vSt.w * 0.5)));
      const baseY = Math.max(120, Math.min(WORLD_HEIGHT - 240, hSt.y + (vehicle === 'none' ? -18 : hSt.h * 0.5)));
      const span = vehicle === 'none' ? 180 : 520;
      const nx = Math.min(WORLD_WIDTH - 120, baseX + span);
      const ny = Math.min(WORLD_HEIGHT - 120, baseY + span);

      bots.push({
        id: `bot_police_${i + 1}`,
        name: `Ofc. ${name}`,
        role: vehicle === 'police_car' ? 'Police Car' : vehicle === 'police_bike' ? 'Police Bike' : 'Police Patrol',
        roleType: 'police',
        botGroup: 'police',
        gender,
        ageGroup: 'adult',
        vehicle,
        x: baseX,
        y: baseY,
        dir: 'down',
        outfit: 'police',
        hairStyle: gender === 'female' ? 'bob' : 'short',
        hairColor: hairPalette[i % hairPalette.length],
        accentColor: '#38bdf8',
        accessory: 'police_cap',
        speed: vehicle === 'police_car' ? 190 : vehicle === 'police_bike' ? 165 : 74,
        workAction: 'patrol',
        workPauseMs: vehicle === 'none' ? 2200 : 1200,
        patrol: [
          { x: baseX, y: baseY },
          { x: nx, y: baseY },
          { x: nx, y: ny },
          { x: baseX, y: ny }
        ],
        lines: [
          'Patrolling district streets — obey signals and keep YoruMachi safe!',
          'Need assistance? Keep your Civic Score at 100!'
        ]
      });
    }

    // 2. 20 Worker Bots (10 Street Sweepers + 10 Technicians; male & female)
    for (let i = 0; i < 20; i++) {
      const gender = i % 2 === 0 ? 'male' : 'female';
      const isSweeper = i < 10;
      const name = (gender === 'male' ? maleNames : femaleNames)[(i + 3) % 14];
      const hSt = hStreets[(i * 2) % hStreets.length];
      const vSt = vStreets[i % vStreets.length];
      const sx = Math.max(80, Math.min(WORLD_WIDTH - 320, vSt.x - 22));
      const sy = Math.max(80, Math.min(WORLD_HEIGHT - 180, hSt.y - 20));
      const dx = sx + (i % 2 === 0 ? 220 : -220);
      const clampedDx = Math.max(80, Math.min(WORLD_WIDTH - 80, dx));

      bots.push({
        id: `bot_worker_${i + 1}`,
        name: `${name}`,
        role: isSweeper ? 'Street Sweeper' : 'City Technician',
        roleType: isSweeper ? 'sweeper' : 'technician',
        botGroup: 'worker',
        gender,
        ageGroup: 'adult',
        vehicle: 'none',
        x: sx,
        y: sy,
        dir: 'right',
        outfit: 'worker',
        hairStyle: gender === 'female' ? 'ponytail' : 'short',
        hairColor: hairPalette[(i + 2) % hairPalette.length],
        accentColor: isSweeper ? '#22c55e' : '#f59e0b',
        accessory: 'hardhat',
        speed: 62,
        workAction: isSweeper ? 'sweep' : 'repair',
        workPauseMs: 2600,
        patrol: [
          { x: sx, y: sy },
          { x: (sx + clampedDx) * 0.5, y: sy },
          { x: clampedDx, y: sy },
          { x: (sx + clampedDx) * 0.5, y: sy }
        ],
        lines: isSweeper
          ? ['Keeping the sidewalks and streets spotless!', 'Please use trash bins and keep our city clean!']
          : ['Inspecting city streetlamps, traffic signals, and vending machines!', 'All power lines and neon signs running smoothly.']
      });
    }

    // 3. 30 Shopkeeper Bots (stationed outside 30 buildings across streets; male & female)
    const shopCandidates = BUILDINGS.filter((b) => b.type !== 'pond' && b.type !== 'market').slice(0, 30);
    for (let i = 0; i < 30; i++) {
      const b = shopCandidates[i % shopCandidates.length];
      const gender = i % 2 === 0 ? 'female' : 'male';
      const name = (gender === 'female' ? femaleNames : maleNames)[(i + 5) % 14];
      const sx = b.x + b.w * 0.5;
      const sy = Math.min(WORLD_HEIGHT - 36, b.y + b.h + 22);
      const outfit =
        b.type === 'vegetable' || b.type === 'stall'
          ? 'vendor'
          : b.type === 'hotel'
          ? 'cafe'
          : b.type === 'izakaya'
          ? 'chef'
          : b.type === 'shrine'
          ? 'shrine'
          : 'cafe';
      const sellItem =
        b.type === 'vegetable'
          ? '🥬'
          : b.type === 'hotel'
          ? '🛎️'
          : b.type === 'school'
          ? '📚'
          : b.type === 'izakaya'
          ? '🍜'
          : b.type === 'konbini'
          ? '🍙'
          : '🛍️';

      bots.push({
        id: `bot_shop_${i + 1}`,
        name,
        role: `${b.type === 'hotel' ? 'Hotel Clerk' : b.type === 'vegetable' ? 'Veg Seller' : 'Shopkeeper'}`,
        roleType: 'market_vendor',
        botGroup: 'shopkeeper',
        gender,
        ageGroup: 'adult',
        vehicle: 'none',
        sellItem,
        sellGoods: b.label,
        x: sx,
        y: sy,
        dir: 'down',
        outfit,
        hairStyle: gender === 'female' ? 'bob' : 'short',
        hairColor: hairPalette[(i + 4) % hairPalette.length],
        accentColor: b.accent || '#f59e0b',
        accessory: b.type === 'vegetable' ? 'headband' : 'none',
        speed: 38,
        workAction: 'tending',
        workPauseMs: 3200,
        patrol: [
          { x: sx - 28, y: sy },
          { x: sx + 28, y: sy }
        ],
        lines: [
          `Welcome to ${b.label}! Press [E] to browse or pick up ${sellItem}!`,
          `Fresh stock ready at ${b.label} — stop by anytime!`
        ]
      });
    }

    // 4. 40 Civilian Bots (14 Male, 14 Female, 12 Kids; pedestrians + bicycles + bikes + cars)
    for (let i = 0; i < 40; i++) {
      const isKid = i >= 28; // 12 kids (28..39), 14 males (0..13), 14 females (14..27)
      const gender = isKid ? (i % 2 === 0 ? 'male' : 'female') : i < 14 ? 'male' : 'female';
      const ageGroup = isKid ? 'kid' : 'adult';
      const name = isKid
        ? kidNames[i - 28]
        : (gender === 'male' ? maleNames : femaleNames)[i % 14];

      let vehicle = 'none';
      if (isKid && i % 3 === 0) vehicle = 'bicycle';
      else if (!isKid && i % 6 === 1) vehicle = 'bicycle';
      else if (!isKid && i % 6 === 2) vehicle = 'bike';
      else if (!isKid && i % 6 === 3) vehicle = 'car';

      let patrol;
      if (isKid) {
        const pg = PLAYGROUNDS[i % PLAYGROUNDS.length];
        patrol = [
          { x: pg.x + 25, y: pg.y + 25 },
          { x: pg.x + pg.w - 25, y: pg.y + 25 },
          { x: pg.x + pg.w - 25, y: pg.y + pg.h - 25 },
          { x: pg.x + 25, y: pg.y + pg.h - 25 }
        ];
      } else if (vehicle === 'car' || vehicle === 'bike') {
        const hSt = hStreets[i % hStreets.length];
        const vSt = vStreets[(i * 2) % vStreets.length];
        const x1 = Math.max(160, Math.min(WORLD_WIDTH - 480, vSt.x + vSt.w * 0.5));
        const y1 = Math.max(160, Math.min(WORLD_HEIGHT - 480, hSt.y + hSt.h * 0.5));
        const x2 = Math.min(WORLD_WIDTH - 160, x1 + 420);
        const y2 = Math.min(WORLD_HEIGHT - 160, y1 + 420);
        patrol = [
          { x: x1, y: y1 },
          { x: x2, y: y1 },
          { x: x2, y: y2 },
          { x: x1, y: y2 }
        ];
      } else {
        const hSt = hStreets[(i + 1) % hStreets.length];
        const vSt = vStreets[(i + 2) % vStreets.length];
        const px = Math.max(90, Math.min(WORLD_WIDTH - 280, vSt.x - 24));
        const py = Math.max(90, Math.min(WORLD_HEIGHT - 280, hSt.y - 24));
        patrol = [
          { x: px, y: py },
          { x: px + 200, y: py },
          { x: px + 200, y: py - 140 },
          { x: px, y: py - 140 }
        ];
      }

      const outfitsAdultM = ['hoodie', 'techwear', 'cafe'];
      const outfitsAdultF = ['hoodie', 'yukata', 'seifuku', 'cafe'];
      const outfitsKid = ['seifuku', 'hoodie', 'yukata'];
      const outfit = isKid
        ? outfitsKid[i % outfitsKid.length]
        : gender === 'male'
        ? outfitsAdultM[i % outfitsAdultM.length]
        : outfitsAdultF[i % outfitsAdultF.length];

      const hairStyle = isKid
        ? gender === 'female'
          ? 'ponytail'
          : 'spiky'
        : gender === 'female'
        ? ['long', 'bob', 'ponytail'][i % 3]
        : ['short', 'spiky'][i % 2];

      bots.push({
        id: `bot_civ_${i + 1}`,
        name,
        role: isKid ? 'Kid' : vehicle === 'car' ? 'Driver' : vehicle === 'bike' ? 'Rider' : vehicle === 'bicycle' ? 'Cyclist' : 'Citizen',
        roleType: isKid ? 'kid' : vehicle === 'car' ? 'driver' : vehicle === 'bike' ? 'rider' : vehicle === 'bicycle' ? 'cyclist' : 'civilian',
        botGroup: 'civilian',
        gender,
        ageGroup,
        vehicle,
        x: patrol[0].x,
        y: patrol[0].y,
        dir: 'down',
        outfit,
        hairStyle,
        hairColor: hairPalette[i % hairPalette.length],
        accentColor: accentPalette[i % accentPalette.length],
        accessory: isKid ? (gender === 'female' ? 'ribbon' : 'none') : i % 4 === 0 ? 'glasses' : 'none',
        speed: vehicle === 'car' ? 155 : vehicle === 'bike' ? 135 : vehicle === 'bicycle' ? 102 : isKid ? 78 : 66,
        workAction: isKid ? 'playing' : 'commute',
        workPauseMs: isKid ? 1100 : 1600,
        patrol,
        lines: isKid
          ? ['Yay! The swings and slide at the playground are so fun!', 'I love riding around Sakura Park!']
          : ['Shopping along Grand Market Street tonight!', 'Love the 3D neon lights in YoruMachi!']
      });
    }

    return bots;
  }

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
    for (const st of STREETS) {
      if (st.orient === 'h' && y >= st.y + 6 && y <= st.y + st.h - 6) return true;
    }
    return false;
  }

  function isOnVerticalRoad(x, y) {
    for (const st of STREETS) {
      if (st.orient === 'v' && x >= st.x + 6 && x <= st.x + st.w - 6) return true;
    }
    for (const st of CONNECTOR_STREETS) {
      if (x >= st.x + 6 && x <= st.x + st.w - 6 && y >= st.y + 6 && y <= st.y + st.h - 6) return true;
    }
    return false;
  }

  function isInNSCrosswalk(x, y) {
    // Crossing horizontal Main Streets inside vertical street corridors (or scramble spur)
    for (const hSt of STREETS) {
      if (hSt.orient !== 'h' || !hSt.isMain) continue;
      if (y < hSt.y + 7 || y > hSt.y + hSt.h - 7) continue;
      if (hSt.id === 'h_main_1' && x >= 545 && x <= 705) return true;
      for (const vSt of STREETS) {
        if (vSt.orient === 'v' && x >= vSt.x + 4 && x <= vSt.x + vSt.w - 4) return true;
      }
    }
    return false;
  }

  function isInEWCrosswalk(x, y) {
    // Crossing Shibuya Scramble EW crosswalks & vertical Main Street intersections
    if (y >= 672 && y <= 788 && ((x >= 485 && x <= 533) || (x >= 725 && x <= 773))) {
      return true;
    }
    for (const vSt of STREETS) {
      if (vSt.orient !== 'v' || !vSt.isMain) continue;
      for (const hSt of STREETS) {
        if (hSt.orient !== 'h') continue;
        if (y >= hSt.y + 6 && y <= hSt.y + hSt.h - 6) {
          if (
            (x >= vSt.x - 48 && x <= vSt.x - 4) ||
            (x >= vSt.x + vSt.w + 4 && x <= vSt.x + vSt.w + 48)
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function isInQuietZone(x, y) {
    // Sakura Shrine & Park OR Omoide Lantern Alley
    const inPark = x >= 35 && x <= 1040 && y >= 795 && y <= 1460;
    const inAlley = x >= 1150 && x <= 2165 && y >= 30 && y <= 665;
    return inPark || inAlley;
  }

  function evaluatePositionRules(x, y, isSprinting, nowMs = Date.now(), vehicle = 'none') {
    const traffic = getTrafficState(nowMs);
    const inNS = isInNSCrosswalk(x, y);
    const inEW = isInEWCrosswalk(x, y);
    const onRoad = isOnHorizontalRoad(x, y) || isOnVerticalRoad(x, y);
    const isPoliceVehicle = vehicle === 'police_car' || vehicle === 'police_bike' || vehicle === 'ambulance';
    const isMotorVehicle = vehicle === 'car' || vehicle === 'bike' || vehicle === 'bus' || vehicle === 'truck';

    if (isPoliceVehicle) {
      return { violation: null, onRoad, inCrosswalk: inNS || inEW, crosswalkGreen: false, traffic };
    }

    if (inNS && traffic.ns === 'red') {
      return { violation: 'RED_LIGHT', onRoad: true, inCrosswalk: true, traffic };
    }
    if (inEW && traffic.ew === 'red') {
      return { violation: 'RED_LIGHT', onRoad: true, inCrosswalk: true, traffic };
    }
    if (vehicle === 'none' && onRoad && !inNS && !inEW) {
      return { violation: 'JAYWALKING', onRoad: true, inCrosswalk: false, traffic };
    }
    if ((isSprinting || isMotorVehicle) && isInQuietZone(x, y)) {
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

  function getRoadSegmentAt(x, y) {
    for (const st of STREETS) {
      if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) {
        return st;
      }
    }
    for (const st of CONNECTOR_STREETS) {
      if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) {
        return st;
      }
    }
    if (isInQuietZone(x, y)) {
      const z = getZoneAt(x, y);
      return {
        id: `ped_${z.id}`,
        name: `${z.name} Walkway`,
        jp: z.jp,
        districtId: z.id,
        category: 'pedestrian',
        speedLimitKmh: TRAFFIC_CONFIG.speedLimitsKmh.pedestrian,
        directionRule: 'pedestrian_only',
        restrictedVehicles: ['car', 'bike', 'bus', 'truck'],
        rules: ['PEDESTRIAN_ONLY', 'NO_MOTOR_VEHICLES']
      };
    }
    return null;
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
    TRAFFIC_CONFIG,
    CITY_RULES,
    ZONES,
    STREETS,
    CONNECTOR_STREETS,
    BUILDINGS,
    PLAYGROUNDS,
    INTERACTABLES,
    TREES,
    SPAWN_POINTS,
    NPCS,
    getRoadSegmentAt,
    getZoneAt,
    getTrafficState,
    isInNSCrosswalk,
    isInEWCrosswalk,
    isInQuietZone,
    evaluatePositionRules,
    resolveCollisions
  };
}));
