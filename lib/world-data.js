(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WorldData = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const ORIG_WIDTH = 5600;
  const ORIG_HEIGHT = 4560;
  const WORLD_WIDTH = 7400;
  const WORLD_HEIGHT = 6000;

  // Player collision radius
  const PLAYER_RADIUS = 16;

  // District zones for UI location badge & minimap
  const ZONES = [
    { id: 'station', name: 'Chennai Central Crossing', jp: 'சென்னை சென்ட்ரல் சந்திப்பு', x: 0, y: 0, w: 1100, h: 780 },
    { id: 'yokocho', name: 'Mylapore Food Street', jp: 'மயிலாப்பூர் உணவுத் தெரு', x: 1100, y: 0, w: 1100, h: 780 },
    { id: 'shrine', name: 'Kapaleeshwarar Temple & Park', jp: 'கபாலீஸ்வரர் கோவில் & பூங்கா', x: 0, y: 780, w: 1150, h: 720 },
    { id: 'arcade', name: 'T. Nagar Ranganathan Plaza', jp: 'தி.நகர் ரங்கநாதன் வீதி', x: 1150, y: 780, w: 1050, h: 720 },
    { id: 'shinjuku', name: 'Anna Nagar Neon Ward', jp: 'அண்ணா நகர் பகுதி', x: 2200, y: 0, w: 1700, h: 1500 },
    { id: 'asakusa', name: 'Madurai Heritage Old Town', jp: 'மதுரை பழமை நகர்', x: 3900, y: 0, w: 1700, h: 1500 },
    { id: 'chuo', name: 'Guindy IT & Business District', jp: 'கிண்டி வணிக மையம்', x: 0, y: 1500, w: 2200, h: 1500 },
    { id: 'roppongi', name: 'OMR & Marina Promenade', jp: 'மெரினா கடற்கரை சாலை', x: 2200, y: 1500, w: 3400, h: 1500 },
    { id: 'bay', name: 'Marina & Thoothukudi Harbor', jp: 'மெரினா துறைமுகப் பகுதி', x: 0, y: 3000, w: 5600, h: 1560 },
    { id: 'anna_extension', name: 'Anna Arch & Tower Nagar', jp: 'அண்ணா வளைவு & கோபுரம்', x: 5600, y: 0, w: 1800, h: 4560 },
    { id: 'airport_zone', name: 'Chennai International Airport', jp: 'சென்னை பன்னாட்டு விமான நிலையம்', x: 0, y: 4560, w: 7400, h: 1440 }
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

  // 20 City Streets (10 East-West + 10 North-South, including 5 Main Streets — unchanged core footprint)
  const STREETS = [
    // 10 Horizontal Streets
    makeRoad('h_main_1', 'Anna Salai Main Rd', 'அண்ணா சாலை', 'h', 0, 665, ORIG_WIDTH, 130, true, 'main'),
    makeRoad('h_st_2', 'Pondy Bazaar Market St', 'பாண்டி பஜார் தெரு', 'h', 0, 1480, ORIG_WIDTH, 80, false, 'commercial'),
    makeRoad('h_st_3', 'Adyar Garden St', 'அடையாறு தெரு', 'h', 0, 1840, ORIG_WIDTH, 80, false, 'residential'),
    makeRoad('h_main_2', 'Mount Road Grand Ave', 'மவுண்ட் ரோடு நெடுஞ்சாலை', 'h', 0, 2200, ORIG_WIDTH, 126, true, 'main'),
    makeRoad('h_st_5', 'Nungambakkam High Rd', 'நுங்கம்பாக்கம் சாலை', 'h', 0, 2600, ORIG_WIDTH, 80, false, 'commercial'),
    makeRoad('h_st_6', 'T. Nagar Usman St', 'உஸ்மான் சாலை', 'h', 0, 2960, ORIG_WIDTH, 80, false, 'commercial'),
    makeRoad('h_st_7', 'Madurai Meenakshi St', 'மதுரை மீனாட்சி தெரு', 'h', 0, 3320, ORIG_WIDTH, 80, false, 'residential'),
    makeRoad('h_main_3', 'ECR Coastal Highway', 'கிழக்கு கடற்கரை சாலை', 'h', 0, 3680, ORIG_WIDTH, 126, true, 'highway'),
    makeRoad('h_st_9', 'Marina Beach Expressway', 'மெரினா கடற்கரை நெடுஞ்சாலை', 'h', 0, 4060, ORIG_WIDTH, 80, false, 'highway'),
    makeRoad('h_st_10', 'Besant Promenade Walk', 'பெசன்ட் நகர் நடைபாதை', 'h', 0, 4420, ORIG_WIDTH, 80, false, 'pedestrian', ['car', 'bike', 'bus', 'truck']),

    // 10 Vertical Streets
    makeRoad('v_main_1', 'Kamarajar Salai', 'காமராஜர் சாலை', 'v', 1040, 0, 110, ORIG_HEIGHT, true, 'main'),
    makeRoad('v_st_2', 'Ritchie Tech Street', 'ரிச்சி எலக்ட்ரானிக் தெரு', 'v', 2220, 0, 80, ORIG_HEIGHT, false, 'commercial'),
    makeRoad('v_st_3', 'Velachery Temple St', 'வேளச்சேரி தெரு', 'v', 2620, 0, 80, ORIG_HEIGHT, false, 'residential'),
    makeRoad('v_st_4', 'Ranganathan Bazaar Walk', 'ரங்கநாதன் நடைபாதை', 'v', 3020, 0, 80, ORIG_HEIGHT, false, 'pedestrian', ['car', 'bike', 'bus', 'truck']),
    makeRoad('v_main_2', 'OMR Tech Corridor Ave', 'ஓ.எம்.ஆர் தொழில்நுட்ப சாலை', 'v', 3420, 0, 126, ORIG_HEIGHT, true, 'main'),
    makeRoad('v_st_6', 'Anna Nagar 2nd Ave', 'அண்ணா நகர் 2வது சாலை', 'v', 3860, 0, 80, ORIG_HEIGHT, false, 'commercial'),
    makeRoad('v_st_7', 'Kumbakonam Temple St', 'கும்பகோணம் கோவில் தெரு', 'v', 4260, 0, 80, ORIG_HEIGHT, false, 'residential'),
    makeRoad('v_st_8', 'Vaigai Riverfront Rd', 'வைகை நதிக்கரை சாலை', 'v', 4660, 0, 80, ORIG_HEIGHT, false, 'residential'),
    makeRoad('v_st_9', 'Koyambedu Market Rd', 'கோயம்பேடு சந்தை சாலை', 'v', 5060, 0, 80, ORIG_HEIGHT, false, 'commercial'),
    makeRoad('v_st_10', 'Ennore Port Highway', 'எண்ணூர் துறைமுக சாலை', 'v', 5460, 0, 80, ORIG_HEIGHT, false, 'highway')
  ];

  // Core scramble crossing spur connecting Station Plaza to Anna Salai
  const CONNECTOR_STREETS = [
    makeRoad('v_station_spur', 'Central Station Junction Spur', 'சென்ட்ரல் சந்திப்பு சாலை', 'v', 540, 360, 170, 440, false, 'commercial')
  ];

  // Extended Water Canals, Driveable Bridges, Extension Roads, and Iconic Landmarks (Anna Arch, Anna Nagar Tower, Airport)
  const WATER_CHANNELS = [
    { id: 'canal_east', name: 'Buckingham Canal', x: 5600, y: 0, w: 160, h: 4560 },
    { id: 'river_adyar', name: 'Adyar River', x: 0, y: 4560, w: 7400, h: 180 }
  ];

  const BRIDGES = [
    { id: 'br_anna_canal', name: 'Anna Salai Canal Bridge', jp: 'அண்ணா சாலை பாலம்', orient: 'h', style: 'arch', x: 5580, y: 665, w: 200, h: 130, speedLimitKmh: 50, deckHeight: 7.5 },
    { id: 'br_mount_canal', name: 'Mount Road Bridge', jp: 'மவுண்ட் ரோடு பாலம்', orient: 'h', style: 'girder', x: 5580, y: 2200, w: 200, h: 126, speedLimitKmh: 50, deckHeight: 7.0 },
    { id: 'br_ecr_canal', name: 'ECR Suspension Bridge', jp: 'கடற்கரை தொங்கு பாலம்', orient: 'h', style: 'cable', x: 5580, y: 3680, w: 200, h: 126, speedLimitKmh: 80, deckHeight: 8.0 },
    { id: 'br_napier', name: 'Napier Heritage Arch Bridge', jp: 'நேப்பியர் பாலம்', orient: 'v', style: 'arch', x: 1040, y: 4540, w: 110, h: 220, speedLimitKmh: 50, deckHeight: 8.0 },
    { id: 'br_kathipara', name: 'Kathipara Cable Bridge', jp: 'கத்திப்பாரா பாலம்', orient: 'v', style: 'cable', x: 3420, y: 4540, w: 126, h: 220, speedLimitKmh: 80, deckHeight: 8.5 },
    { id: 'br_ennore', name: 'Ennore Coastal Bridge', jp: 'எண்ணூர் பாலம்', orient: 'v', style: 'girder', x: 5460, y: 4540, w: 80, h: 220, speedLimitKmh: 80, deckHeight: 7.5 }
  ];

  const EXTENSION_ROADS = [
    makeRoad('ext_anna_ave', 'Anna Arch Parkway', 'அண்ணா வளைவு சாலை', 'h', 5760, 665, 1520, 130, true, 'main'),
    makeRoad('ext_mount_ave', 'Mount East Highway', 'மவுண்ட் கிழக்கு சாலை', 'h', 5760, 2200, 1520, 126, true, 'main'),
    makeRoad('ext_ecr_ave', 'ECR Extension Highway', 'கிழக்கு கடற்கரை நெடுஞ்சாலை', 'h', 5760, 3680, 1520, 126, true, 'highway'),
    makeRoad('ext_tower_rd', 'Anna Nagar Tower Ave', 'அண்ணா நகர் கோபுர சாலை', 'v', 6040, 120, 96, 4380, false, 'commercial'),
    makeRoad('ext_airport_blvd', 'GST Airport Expressway', 'விமான நிலைய நெடுஞ்சாலை', 'h', 960, 4780, 4660, 110, true, 'highway'),
    makeRoad('ext_airport_w', 'Airport West Spur', 'விமான நிலைய மேற்கு சாலை', 'v', 1040, 4760, 110, 1100, false, 'commercial'),
    makeRoad('ext_airport_e', 'Airport Terminal Approach', 'விமான முனைய சாலை', 'v', 3420, 4760, 126, 160, true, 'highway')
  ];

  const LANDMARKS = [
    { id: 'anna_arch_n', kind: 'anna_arch_pillar', label: 'Anna Arch North Pillar', x: 5885, y: 615, w: 42, h: 48 },
    { id: 'anna_arch_s', kind: 'anna_arch_pillar', label: 'Anna Arch South Pillar', x: 5885, y: 797, w: 42, h: 48 },
    { id: 'anna_nagar_tower', kind: 'anna_tower', label: 'Anna Nagar Tower', jp: 'அண்ணா நகர் கோபுரம்', x: 6420, y: 350, w: 68, h: 68 },
    { id: 'airport_terminal', kind: 'airport_terminal', label: 'Chennai International Airport', jp: 'சென்னை பன்னாட்டு விமான நிலையம்', x: 2420, y: 4930, w: 1180, h: 250 },
    { id: 'airport_atc', kind: 'airport_atc', label: 'Airport ATC Control Tower', jp: 'விமான கட்டுப்பாட்டு கோபுரம்', x: 3780, y: 5000, w: 92, h: 92 },
    { id: 'airport_hangar', kind: 'airport_hangar', label: 'Airbus Maintenance Hangar', jp: 'விமான பராமரிப்பு கூடம்', x: 1750, y: 4970, w: 420, h: 200 },
    { id: 'airport_jet_1', kind: 'parked_jet', label: 'Chennai Express Jet #1', x: 2640, y: 5255, w: 150, h: 110 },
    { id: 'airport_jet_2', kind: 'parked_jet', label: 'Chennai Express Jet #2', x: 3260, y: 5255, w: 150, h: 110 }
  ];

  // Solid obstacles / buildings (12 original + 100 expansion buildings = 112 total)
  const CORE_BUILDINGS = [
    // Top-left Station Building
    { id: 'station_bldg', x: 80, y: 60, w: 460, h: 210, type: 'station', label: 'Chennai Central Station', jp: 'சென்னை சென்ட்ரல்', accent: '#38bdf8' },
    // Top-mid Department Store
    { id: 'dept_bldg', x: 640, y: 60, w: 340, h: 210, type: 'tower', label: 'Saravana Stores Silks', jp: 'சரவணா ஸ்டோர்ஸ்', accent: '#f472b6' },

    // Mylapore Food Street Buildings (top-right)
    { id: 'ramen_shop', x: 1180, y: 90, w: 280, h: 170, type: 'izakaya', label: 'Saravana Bhavan Tiffin', jp: 'சரவண பவன் டிபன்', accent: '#fb7185' },
    { id: 'izakaya_shop', x: 1520, y: 90, w: 270, h: 170, type: 'izakaya', label: 'Madurai Muniyandi Mess', jp: 'மதுரை முனியாண்டி', accent: '#fb923c' },
    { id: 'karaoke_shop', x: 1850, y: 90, w: 260, h: 220, type: 'karaoke', label: 'Isai Carnatic & Cinema Hall', jp: 'இசை அரங்கம்', accent: '#c084fc' },

    // Mid-alley stalls / buildings
    { id: 'yakitori_stall', x: 1220, y: 410, w: 210, h: 115, type: 'stall', label: 'Kari Dosa & Sundal Stall', jp: 'சுண்டல் கரி தோசை', accent: '#f59e0b' },
    { id: 'tea_house', x: 1760, y: 400, w: 310, h: 175, type: 'machiya', label: 'Kumbakonam Filter Kaapi', jp: 'கும்பகோணம் டிகிரி காபி', accent: '#34d399' },

    // Bottom-left Temple & Park
    { id: 'shrine_main', x: 170, y: 880, w: 320, h: 185, type: 'shrine', label: 'Kapaleeshwarar Temple', jp: 'கபாலீஸ்வரர் கோவில்', accent: '#ef4444' },
    // Temple Teppakulam Tank (water obstacle)
    { id: 'koi_pond', x: 640, y: 1020, w: 330, h: 220, type: 'pond', label: 'Temple Teppakulam Tank', jp: 'தெப்பக்குளம்', accent: '#0ea5e9' },

    // Bottom-right Supermart & Plaza
    { id: 'konbini', x: 1230, y: 900, w: 340, h: 190, type: 'konbini', label: 'Nilgiris Mart 24h', jp: 'நீலகிரிஸ் கடை', accent: '#22d3ee' },
    { id: 'arcade', x: 1680, y: 890, w: 370, h: 220, type: 'arcade', label: 'Express Avenue Arcade', jp: 'எக்ஸ்பிரஸ் கேம் மால்', accent: '#a855f7' },
    { id: 'bookstore', x: 1680, y: 1230, w: 350, h: 170, type: 'bookstore', label: 'Higginbothams Books & Music', jp: 'புத்தக நிலையம்', accent: '#facc15' }
  ];

  const EXPANSION_CATALOG = [
    { type: 'tower', label: 'TIDEL Park IT Tower', jp: 'டைடல் பார்க்', accent: '#38bdf8' },
    { type: 'izakaya', label: 'Chettinad Karaikudi Mess', jp: 'செட்டிநாடு உணவகம்', accent: '#fb923c' },
    { type: 'konbini', label: 'Annam Supermart 24h', jp: 'அன்னம் சூப்பர்மார்ட்', accent: '#22d3ee' },
    { type: 'arcade', label: 'Spencer Plaza Gaming', jp: 'ஸ்பென்சர் பிளாசா', accent: '#c084fc' },
    { type: 'karaoke', label: 'Kollywood Studio Beats', jp: 'தமிழ் இசை அரங்கம்', accent: '#f472b6' },
    { type: 'machiya', label: 'Chettinad Heritage Bungalow', jp: 'செட்டிநாடு இல்லம்', accent: '#34d399' },
    { type: 'bookstore', label: 'Connemara Books & Vinyl', jp: 'தமிழ் நூலகம்', accent: '#facc15' },
    { type: 'station', label: 'Chennai Metro Hub', jp: 'சென்னை மெட்ரோ', accent: '#60a5fa' },
    { type: 'shrine', label: 'Murugan Hill Shrine', jp: 'முருகன் சந்நிதி', accent: '#ef4444' },
    { type: 'stall', label: 'Madurai Jigarthanda Corner', jp: 'ஜிகர்தண்டா கடை', accent: '#f59e0b' }
  ];

  const MARKET_STREET_SHOPS = [
    { label: 'Koyambedu Vegetable Market', jp: 'கோயம்பேடு காய்கறி சந்தை', accent: '#22c55e', kind: 'veg' },
    { label: 'Kasimedu Fish Market', jp: 'காசிமேடு மீன் சந்தை', accent: '#0ea5e9', kind: 'fish' },
    { label: 'Madurai Mango & Fruit Mart', jp: 'பழக்கடை சந்தை', accent: '#fb7185', kind: 'fruit' },
    { label: 'Tirunelveli Halwa Sweets', jp: 'திருநெல்வேலி அல்வா', accent: '#f472b6', kind: 'sweets' },
    { label: 'Madurai Malli Flower Market', jp: 'மதுரை மல்லிப் பூச்சந்தை', accent: '#ec4899', kind: 'flower' },
    { label: 'Pondicherry Artisan Bakery', jp: 'பேக்கரி & பஃப்ஸ்', accent: '#f59e0b', kind: 'bakery' },
    { label: 'Nilgiri Tea & Chettinad Spice', jp: 'நீலகிரி தேயிலை மசாலா', accent: '#10b981', kind: 'tea' },
    { label: 'Kanchipuram Silk Sarees', jp: 'காஞ்சிபுரம் பட்டு', accent: '#8b5cf6', kind: 'cloth' },
    { label: 'Kumbakonam Brass & Terracotta', jp: 'மண்பாண்டம் & பித்தளை', accent: '#d97706', kind: 'craft' },
    { label: 'Ilaiyaraaja Classic Vinyls', jp: 'இசைத் தட்டு கடை', accent: '#eab308', kind: 'vinyl' },
    { label: 'Dindigul Thalappakatti Grill', jp: 'திண்டுக்கல் பிரியாணி', accent: '#ef4444', kind: 'grill' },
    { label: 'Erode Organic Farmers Mart', jp: 'இயற்கை உழவர் சந்தை', accent: '#4ade80', kind: 'organic' }
  ];

  const PLAYGROUNDS = [
    { id: 'pg_sakura', name: 'Nageswara Park Playground', jp: 'நாகேஸ்வரா பூங்கா', x: 220, y: 1315, w: 185, h: 120 },
    { id: 'pg_shinjuku', name: 'Anna Nagar Tower Playground', jp: 'அண்ணா நகர் பூங்கா', x: 2740, y: 1968, w: 240, h: 180 },
    { id: 'pg_chuo', name: 'Semmozhi Kids Park', jp: 'செம்மொழி பூங்கா', x: 2340, y: 3088, w: 240, h: 180 },
    { id: 'pg_bay', name: 'Marina Beach Kids Zone', jp: 'மெரினா விளையாட்டு மைதானம்', x: 3980, y: 3848, w: 240, h: 168 }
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
        pushBuilding(bx, 90, bw, 215, { type: 'vegetable', label: `Uzhavar Fresh Veg #${c + 1}`, jp: 'உழவர் காய்கறி கடை', accent: '#22c55e' });
        pushBuilding(bx, 375, bw, 215);
        pushBuilding(bx, 865, bw, 220, { type: 'hotel', label: `Grand Chola Hotel #${c + 1}`, jp: 'சோழா கிராண்ட் ஹோட்டல்', accent: '#f59e0b' });
        pushBuilding(bx, 1165, bw, 220);
      } else {
        pushBuilding(bx, 90, bw, 215, { type: 'hotel', label: `Marina Bay Residency #${c + 1}`, jp: 'மெரினா பே ஹோட்டல்', accent: '#fbbf24' });
        if (c === 1) {
          pushBuilding(bx, 375, bw, 215, { type: 'school', label: 'Anna Nagar High School', jp: 'அண்ணா நகர் பள்ளி', accent: '#38bdf8' });
        } else {
          pushBuilding(bx, 375, bw, 215);
        }
        pushBuilding(bx, 865, bw, 220, { type: 'vegetable', label: `Pasumai Veg Mart #${c + 1}`, jp: 'பசுமை காய்கறி சந்தை', accent: '#16a34a' });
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
        pushBuilding(95, row.y, 405, row.h, { type: 'school', label: 'Bharathiyar Vidyalaya', jp: 'பாரதியார் பள்ளி', accent: '#38bdf8' });
      } else {
        pushBuilding(
          95,
          row.y,
          405,
          row.h,
          r % 2 === 0
            ? { type: 'vegetable', label: `Guindy Veg Store #${r}`, jp: 'கிண்டி காய்கறி கடை', accent: '#22c55e' }
            : null
        );
      }
      pushBuilding(
        565,
        row.y,
        405,
        row.h,
        r % 2 === 1
          ? { type: 'hotel', label: `Pandian Palace Hotel #${r}`, jp: 'பாண்டியன் ஹோட்டல்', accent: '#fbbf24' }
          : { type: 'vegetable', label: `Adyar Fresh Veg #${r}`, jp: 'அடையாறு பழம் & காய்', accent: '#16a34a' }
      );

      // Central Col 1 (1210, 1715)
      pushBuilding(
        1210,
        row.y,
        435,
        row.h,
        r % 2 === 0
          ? { type: 'hotel', label: `Connemara Grand Hotel #${r}`, jp: 'கன்னிமாரா ஹோட்டல்', accent: '#f59e0b' }
          : { type: 'vegetable', label: `Mylapore Veg Mart #${r}`, jp: 'மயிலாப்பூர் அங்காடி', accent: '#22c55e' }
      );
      if (r === 3) {
        pushBuilding(1715, row.y, 435, row.h, { type: 'school', label: 'Madras Presidency Academy', jp: 'சென்னை கல்வி நிலையம்', accent: '#60a5fa' });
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
          pushBuilding(cStart + 36, row.y, bw, row.h, { type: 'school', label: 'Anna Tech University', jp: 'அண்ணா பல்கலைக்கழகம்', accent: '#38bdf8' });
        } else if (ei === 0) {
          pushBuilding(cStart + 36, row.y, bw, row.h, { type: 'vegetable', label: `Fresh Garden Veg #${r}-${colIdx}`, jp: 'புதிய காய்கறி கடை', accent: '#22c55e' });
        } else if (ei === 1) {
          pushBuilding(cStart + 36, row.y, bw, row.h, { type: 'hotel', label: `Chettinad Inn #${r}-${colIdx}`, jp: 'செட்டிநாடு விடுதி', accent: '#fbbf24' });
        } else {
          pushBuilding(cStart + 36, row.y, bw, row.h);
        }
      }
    }

    return list;
  }

  const BUILDINGS = [...CORE_BUILDINGS, ...buildExpansionBuildings()];

  // Interactive spots: seats, vending machines, temple bell
  const INTERACTABLES = [
    // Tiffin / Dosa counter stools
    { id: 'stool_1', type: 'seat', x: 1245, y: 286, dir: 'up', label: 'Tiffin Stool' },
    { id: 'stool_2', type: 'seat', x: 1300, y: 286, dir: 'up', label: 'Tiffin Stool' },
    { id: 'stool_3', type: 'seat', x: 1355, y: 286, dir: 'up', label: 'Tiffin Stool' },
    // Sundal / Chaat stall stools
    { id: 'stool_4', type: 'seat', x: 1280, y: 552, dir: 'up', label: 'Stall Stool' },
    { id: 'stool_5', type: 'seat', x: 1345, y: 552, dir: 'up', label: 'Stall Stool' },
    // Park benches
    { id: 'bench_1', type: 'bench', x: 690, y: 970, dir: 'down', label: 'Teppakulam Bench' },
    { id: 'bench_2', type: 'bench', x: 830, y: 970, dir: 'down', label: 'Teppakulam Bench' },
    { id: 'bench_3', type: 'bench', x: 460, y: 1260, dir: 'right', label: 'Banyan Park Bench' },
    // Station plaza bench
    { id: 'bench_4', type: 'bench', x: 300, y: 315, dir: 'down', label: 'Chennai Central Bench' },
    // Supermart bench
    { id: 'bench_5', type: 'bench', x: 1360, y: 1135, dir: 'down', label: 'Nilgiris Bench' },

    // Cool Drink / Filter Kaapi kiosks
    { id: 'vending_1', type: 'vending', x: 565, y: 240, label: 'Kaapi & Tender Coconut Kiosk (குளிர்பானம்)' },
    { id: 'vending_2', type: 'vending', x: 1190, y: 1050, label: 'Jigarthanda & Drink Kiosk' },
    { id: 'vending_3', type: 'vending', x: 1640, y: 1050, label: 'Sarbath & Beverage Kiosk' },

    // Temple Bell & Thirukkural Blessing
    { id: 'shrine_bell', type: 'shrine', x: 330, y: 1095, label: 'Ring Temple Bell & Draw Thirukkural (திருக்குறள்)' },

    // Vehicle Repair & Fine Stations
    { id: 'repair_station_1', type: 'repair', x: 970, y: 635, label: 'TN Auto Service & Fine Pay [E]' },
    { id: 'repair_station_2', type: 'repair', x: 2185, y: 1455, label: 'TN Auto Service & E-Challan Pay [E]' }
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
      jp: 'போக்குவரத்து சிக்னல்',
      penalty: -5,
      description: 'Wait at the curb when the crosswalk signal is RED. Cross only on GREEN.'
    },
    {
      id: 'JAYWALKING',
      code: 'Art. 2',
      title: 'Use Marked Crosswalks',
      jp: 'பாதசாரி கோடுகள்',
      penalty: -5,
      description: 'Do not walk across open avenue asphalt outside the striped Anna Salai crosswalks.'
    },
    {
      id: 'NO_RUNNING',
      code: 'Art. 3',
      title: 'Quiet & Walk-Only Zones',
      jp: 'அமைதி மண்டலம்',
      penalty: -3,
      description: 'No sprinting (Shift) inside Kapaleeshwarar Temple Park or Mylapore Food Street.'
    },
    {
      id: 'ROAD_LOITER',
      code: 'Art. 4',
      title: 'Keep Roadways Clear',
      jp: 'சாலை பாதுகாப்பு',
      penalty: -4,
      description: 'Do not stand idle in active avenue lanes for more than 4 seconds.'
    },
    {
      id: 'CIVIC_CONDUCT',
      code: 'Art. 5',
      title: 'Respectful City Conduct',
      jp: 'நல் ஒழுக்கம்',
      penalty: -5,
      description: 'Avoid chat spam or profanity. Earn +Civic pts from checkups, temple blessings, & green crossings.'
    }
  ];

  // Ambient NPC definitions + autonomous real-time city service users
  const NPCS = [
    {
      id: 'npc_taro',
      name: 'Master Murugan',
      role: 'Tiffin Master',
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
        'Vanakkam! Crisp Ghee Roast Dosa & piping hot sambar ready!',
        'Have a seat on a stool and chat with fellow Chennai travelers!',
        'Nothing beats Mylapore Food Street at dusk with hot chutney.'
      ]
    },
    {
      id: 'npc_miko',
      name: 'Meenakshi',
      role: 'Temple Caretaker',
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
        'Vanakkam to Kapaleeshwarar Temple! Ring the bell for a Thirukkural blessing.',
        'Please walk respectfully inside temple grounds (no sprinting!).',
        'May wisdom and prosperity fill Namma Nadu today!'
      ]
    },
    {
      id: 'npc_kenji',
      name: 'DJ Karthik',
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
        'Just set a new high score inside Express Avenue Arcade!',
        'Grab an ice-cold Nannari Sarbath from the kiosk if you are thirsty.',
        'Use /w @name to whisper privately to another player!'
      ]
    },
    {
      id: 'svc_police',
      name: 'Inspector Senthil',
      role: 'TN Traffic Police',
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
        'Keeping Chennai Central Crossing safe! Please cross only on GREEN.',
        'Remember: No running inside Kapaleeshwarar Temple or Mylapore Food Street.',
        'Stay on sidewalks and marked crosswalks to keep 100 Civic Points!'
      ]
    },
    {
      id: 'svc_doctor',
      name: 'Dr. Kavya',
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
        'Vanakkam citizen! Press [E] near me for a quick health checkup.',
        'Stay cool—grab fresh tender coconut or filter kaapi from the kiosks!',
        'Take peaceful walks near the Teppakulam tank if you feel tired.'
      ]
    },
    {
      id: 'svc_vendor',
      name: 'Kumar Annachi',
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
        'Hot Marina Beach Sundal, Medu Vada & Kothu Parotta! Press [E] to order!',
        'Please enjoy your tiffin seated at a bench or stall stool.',
        'Mylapore Food Street smells amazing tonight, doesn’t it?'
      ]
    },
    {
      id: 'svc_parcel',
      name: 'Selvam Courier',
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
        'Namma Nadu Express parcel delivery! Always stopping for red lights!',
        'Delivering Tamil books and Nilgiri tea tins across all districts.',
        'Press [E] to sign for a neighborhood delivery package!'
      ]
    },
    {
      id: 'svc_ranger',
      name: 'Valli',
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
        'Welcome to Temple Park! Please walk calmly and keep the Teppakulam tank clean.',
        'Quiet visitors keep the temple gardens serene for everyone!',
        'Press [E] to check park & environmental guidelines.'
      ]
    },
    // Police Patrol Cruiser & Police Motorcycle + City Cars, Bikes & Bicycles
    {
      id: 'svc_police_car',
      name: 'Inspector Selvaraj',
      role: 'TN Police Cruiser',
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
        'Tamil Nadu Highway Patrol Unit 1! Yield to crosswalks & obey traffic lights.',
        'You can also drive a Car, Bike, Bicycle, or Police Cruiser from the Vehicle menu!'
      ]
    },
    {
      id: 'svc_police_bike',
      name: 'SI Arjun',
      role: 'Police Patrol Bike',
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
        'TN Traffic Interceptor Bike patrolling Pondy Bazaar & Anna Salai!',
        'Drive safely and watch for pedestrians on the zebra crosswalks.'
      ]
    },
    {
      id: 'veh_taxi_1',
      name: 'Chennai Fast Track Taxi',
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
        'Chennai City Taxi! Need a ride to Anna Nagar or Pondy Bazaar?',
        'Always stopping smoothly on RED signals!'
      ]
    },
    {
      id: 'veh_bike_1',
      name: 'Vikram',
      role: 'Bullet Rider',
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
        'Cruising past Anna Salai & Pondy Bazaar on my bike!',
        'Try picking Motorbike or Bicycle from the top Vehicle selector.'
      ]
    },
    {
      id: 'veh_bicycle_1',
      name: 'Divya',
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
        'Cycling beside Nageswara Park! Bicycles are peaceful and eco-friendly.'
      ]
    },
    {
      id: 'veh_bus_1',
      name: 'MTC City Bus #21G',
      role: 'MTC City Bus',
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
        'Chennai MTC Bus 21G running on Anna Salai & Mount Road! Give buses right-of-way!'
      ]
    },
    {
      id: 'veh_truck_1',
      name: 'Cauvery Express Freight',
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
        'Freight delivery bound for Koyambedu & Pondy Bazaar! Watch wide turns!'
      ]
    },
    {
      id: 'svc_ambulance',
      name: 'TN 108 EMS #01',
      role: '108 Emergency Ambulance',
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
        'Tamil Nadu 108 Emergency Ambulance standby! Responding to severe traffic accidents.'
      ]
    },
    // 12 Live Market Street Vendors along h_st_2 (Pondy Bazaar, y: 1480..1560) selling at each market
    ...[
      { name: 'Lakshmi-akka', item: '🥬', goods: 'Fresh Drumstick & Greens', x: 295, outfit: 'vendor', accent: '#22c55e' },
      { name: 'Velan-anna', item: '🐟', goods: 'Kasimedu Seer & Pomfret', x: 765, outfit: 'chef', accent: '#0ea5e9' },
      { name: 'Anitha', item: '🥭', goods: 'Salem Alphonso Mangoes', x: 1425, outfit: 'yukata', accent: '#fb7185' },
      { name: 'Sundari', item: '🍮', goods: 'Tirunelveli Wheat Halwa', x: 1930, outfit: 'cafe', accent: '#f472b6' },
      { name: 'Malar', item: '💐', goods: 'Madurai Jasmine & Marigold Garlands', x: 2460, outfit: 'yukata', accent: '#ec4899' },
      { name: 'Prakash', item: '🥐', goods: 'Warm Masala Bun & Egg Puffs', x: 2860, outfit: 'cafe', accent: '#f59e0b' },
      { name: 'Saravanan', item: '🫖', goods: 'Filter Kaapi Powder & Spices', x: 3260, outfit: 'vendor', accent: '#10b981' },
      { name: 'Gayathri', item: '👘', goods: 'Kanchipuram Silk Sarees', x: 3700, outfit: 'yukata', accent: '#8b5cf6' },
      { name: 'Manikandan', item: '🏺', goods: 'Kumbakonam Brass & Clay Pots', x: 4100, outfit: 'machiya', accent: '#d97706' },
      { name: 'Nandhini', item: '💿', goods: 'Tamil Classic Vinyls & Brass Toys', x: 4500, outfit: 'hoodie', accent: '#eab308' },
      { name: 'Bala', item: '🍗', goods: 'Dindigul Biryani & Kari Dosa', x: 4900, outfit: 'vendor', accent: '#ef4444' },
      { name: 'Kaveri', item: '🥥', goods: 'Pollachi Honey & Coconut Oil', x: 5300, outfit: 'vendor', accent: '#4ade80' }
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
        `Vanakkam! Fresh ${m.goods} (${m.item}) at Pondy Bazaar Market Street!`,
        `Welcome to Grand Bazaar Street — explore all 12 Tamil Nadu markets!`
      ]
    })),
    ...buildCityBots()
  ];

  function buildCityBots() {
    const bots = [];
    const maleNames = ['Arun', 'Prabhu', 'Vignesh', 'Surya', 'Murali', 'Dinesh', 'Naveen', 'Ashwin', 'Ganesh', 'Rajesh', 'Harish', 'Deepak', 'Tharun', 'Madhan'];
    const femaleNames = ['Priya', 'Deepika', 'Swathi', 'Keerthana', 'Janani', 'Nithya', 'Pavithra', 'Ramya', 'Shruti', 'Aishwarya', 'Varsha', 'Harini', 'Sangeetha', 'Revathi'];
    const kidNames = ['Kutti Arun', 'Iniya', 'Kavin', 'Nila', 'Aadhav', 'Yazhini', 'Vihaan', 'Diya', 'Siddharth', 'Ananya', 'Rohan', 'Meera'];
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
          'Patrolling district streets — obey signals and keep Namma Nadu safe!',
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
          ? ['Yay! The swings and slide at the playground are so fun!', 'I love riding around Nageswara Park!']
          : ['Shopping along Pondy Bazaar Street tonight!', 'Love the bright lights in Namma Nadu Tamil City!']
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
      if (st.orient === 'h' && x >= st.x && x <= st.x + st.w && y >= st.y + 6 && y <= st.y + st.h - 6) return true;
    }
    for (const st of EXTENSION_ROADS) {
      if (st.orient === 'h' && x >= st.x && x <= st.x + st.w && y >= st.y + 6 && y <= st.y + st.h - 6) return true;
    }
    for (const br of BRIDGES) {
      if (br.orient === 'h' && x >= br.x && x <= br.x + br.w && y >= br.y + 6 && y <= br.y + br.h - 6) return true;
    }
    return false;
  }

  function isOnVerticalRoad(x, y) {
    for (const st of STREETS) {
      if (st.orient === 'v' && y >= st.y && y <= st.y + st.h && x >= st.x + 6 && x <= st.x + st.w - 6) return true;
    }
    for (const st of CONNECTOR_STREETS) {
      if (x >= st.x + 6 && x <= st.x + st.w - 6 && y >= st.y + 6 && y <= st.y + st.h - 6) return true;
    }
    for (const st of EXTENSION_ROADS) {
      if (st.orient === 'v' && y >= st.y && y <= st.y + st.h && x >= st.x + 6 && x <= st.x + st.w - 6) return true;
    }
    for (const br of BRIDGES) {
      if (br.orient === 'v' && y >= br.y && y <= br.y + br.h && x >= br.x + 6 && x <= br.x + br.w - 6) return true;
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
    for (const st of EXTENSION_ROADS) {
      if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) {
        return st;
      }
    }
    for (const br of BRIDGES) {
      if (x >= br.x && x <= br.x + br.w && y >= br.y && y <= br.y + br.h) {
        return {
          id: br.id,
          name: br.name,
          jp: br.jp,
          orient: br.orient,
          x: br.x,
          y: br.y,
          w: br.w,
          h: br.h,
          isMain: true,
          districtId: 'airport_zone',
          category: br.speedLimitKmh >= 80 ? 'highway' : 'main',
          speedLimitKmh: br.speedLimitKmh,
          directionRule: 'two_way_right_hand',
          restrictedVehicles: [],
          rules: ['OBEY_SPEED_LIMIT', 'KEEP_RIGHT_LANE']
        };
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

    // Resolve against AABB buildings & map extension landmarks
    const resolveBoxList = (boxes) => {
      for (const b of boxes) {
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
    };
    resolveBoxList(BUILDINGS);
    resolveBoxList(LANDMARKS);

    // Keep characters out of River/Canal water unless crossing on a Bridge
    let onAnyBridge = false;
    for (const br of BRIDGES) {
      if (nx >= br.x - 4 && nx <= br.x + br.w + 4 && ny >= br.y - 4 && ny <= br.y + br.h + 4) {
        onAnyBridge = true;
        // Gently keep inside bridge side rails when over water
        if (br.orient === 'v' && (ny > 4562 && ny < 4738)) {
          nx = Math.max(br.x + radius, Math.min(br.x + br.w - radius, nx));
        } else if (br.orient === 'h' && (nx > 5602 && nx < 5758)) {
          ny = Math.max(br.y + radius, Math.min(br.y + br.h - radius, ny));
        }
        break;
      }
    }
    if (!onAnyBridge) {
      for (const wc of WATER_CHANNELS) {
        if (nx > wc.x - radius && nx < wc.x + wc.w + radius && ny > wc.y - radius && ny < wc.y + wc.h + radius) {
          const dL = nx - (wc.x - radius);
          const dR = (wc.x + wc.w + radius) - nx;
          const dT = ny - (wc.y - radius);
          const dB = (wc.y + wc.h + radius) - ny;
          const m = Math.min(dL, dR, dT, dB);
          if (m === dL) nx = wc.x - radius;
          else if (m === dR) nx = wc.x + wc.w + radius;
          else if (m === dT) ny = wc.y - radius;
          else ny = wc.y + wc.h + radius;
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
    ORIG_WIDTH,
    ORIG_HEIGHT,
    WORLD_WIDTH,
    WORLD_HEIGHT,
    PLAYER_RADIUS,
    TRAFFIC_CYCLE_SEC,
    TRAFFIC_CONFIG,
    CITY_RULES,
    ZONES,
    STREETS,
    CONNECTOR_STREETS,
    EXTENSION_ROADS,
    WATER_CHANNELS,
    BRIDGES,
    LANDMARKS,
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
