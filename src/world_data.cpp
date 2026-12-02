#include "world_data.hpp"

#include <algorithm>
#include <cmath>

namespace yorumachi {

const WorldData& WorldData::instance() {
  static const WorldData inst;
  return inst;
}

WorldData::WorldData() {
  zones_ = {
    {"station", "YoruMachi Station Crossing", "夜街駅前交差点", 0, 0, 1100, 780},
    {"yokocho", "Omoide Lantern Alley", "思い出横丁", 1100, 0, 1100, 780},
    {"shrine", "Sakura Shrine & Koi Park", "桜神社・公園", 0, 780, 1150, 720},
    {"arcade", "Akiba Arcade & Konbini Plaza", "電気街・コンビニ広場", 1150, 780, 1050, 720},
    {"shinjuku", "Shinjuku Neon Ward", "新宿ネオン街", 2200, 0, 1700, 1500},
    {"asakusa", "Asakusa & Sumida Old Town", "浅草・隅田下町", 3900, 0, 1700, 1500},
    {"chuo", "Chuo Grand Business District", "中央大通りビジネス街", 0, 1500, 2200, 1500},
    {"roppongi", "Roppongi & Ginza Promenade", "六本木・銀座プロムナード", 2200, 1500, 3400, 1500},
    {"bay", "Shinagawa & Tokyo Bay Harbor", "品川・東京ベイエリア", 0, 3000, 5600, 1560}
  };

  streets_ = {
    // 10 Horizontal Streets
    {"h_main_1", "Shibuya Main Dori", "渋谷メイン通り", 'h', 0, 665, WORLD_WIDTH, 130, true},
    {"h_st_2", "Shinagawa South Market St", "アメ横市場通り", 'h', 0, 1480, WORLD_WIDTH, 80, false},
    {"h_st_3", "Ebisu Garden St", "恵比寿通り", 'h', 0, 1840, WORLD_WIDTH, 80, false},
    {"h_main_2", "Chuo Grand Ave", "中央大通り", 'h', 0, 2200, WORLD_WIDTH, 126, true},
    {"h_st_5", "Roppongi Hills St", "六本木通り", 'h', 0, 2600, WORLD_WIDTH, 80, false},
    {"h_st_6", "Ginza Matsuri St", "銀座まつり通り", 'h', 0, 2960, WORLD_WIDTH, 80, false},
    {"h_st_7", "Asakusa Lantern St", "浅草提灯通り", 'h', 0, 3320, WORLD_WIDTH, 80, false},
    {"h_main_3", "Tokyo Bay Boulevard", "東京ベイ大通り", 'h', 0, 3680, WORLD_WIDTH, 126, true},
    {"h_st_9", "Odaiba Pier St", "お台場埠頭通り", 'h', 0, 4060, WORLD_WIDTH, 80, false},
    {"h_st_10", "Harbor Promenade St", "ハーバー遊歩道通り", 'h', 0, 4420, WORLD_WIDTH, 80, false},

    // 10 Vertical Streets
    {"v_main_1", "Central Station Dori", "中央駅メイン通り", 'v', 1040, 0, 110, WORLD_HEIGHT, true},
    {"v_st_2", "Akiba East St", "秋葉原東通り", 'v', 2220, 0, 80, WORLD_HEIGHT, false},
    {"v_st_3", "Kichijoji St", "吉祥寺通り", 'v', 2620, 0, 80, WORLD_HEIGHT, false},
    {"v_st_4", "Shimokita Alley St", "下北沢通り", 'v', 3020, 0, 80, WORLD_HEIGHT, false},
    {"v_main_2", "Shinjuku Grand Ave", "新宿大通り", 'v', 3420, 0, 126, WORLD_HEIGHT, true},
    {"v_st_6", "Ikebukuro West St", "池袋西通り", 'v', 3860, 0, 80, WORLD_HEIGHT, false},
    {"v_st_7", "Yanaka Temple St", "谷中寺町通り", 'v', 4260, 0, 80, WORLD_HEIGHT, false},
    {"v_st_8", "Sumida River St", "隅田川通り", 'v', 4660, 0, 80, WORLD_HEIGHT, false},
    {"v_st_9", "Tsukiji Market St", "築地市場通り", 'v', 5060, 0, 80, WORLD_HEIGHT, false},
    {"v_st_10", "Toyosu Bay St", "豊洲ベイ通り", 'v', 5460, 0, 80, WORLD_HEIGHT, false}
  };

  connectorStreets_ = {
    {"v_station_spur", "Station Scramble Spur", "駅前スクランブル", 'v', 540, 360, 170, 440, false}
  };

  // Core 12 buildings
  buildings_ = {
    {"station_bldg", 80, 60, 460, 210, "station", "YoruMachi Station", "夜街駅", "#38bdf8", ""},
    {"dept_bldg", 640, 60, 340, 210, "tower", "Shibuya 109", "渋谷ビル", "#f472b6", ""},
    {"ramen_shop", 1180, 90, 280, 170, "izakaya", "Ichiraku Ramen", "一楽ラーメン", "#fb7185", ""},
    {"izakaya_shop", 1520, 90, 270, 170, "izakaya", "Kitsune Izakaya", "狐居酒屋", "#fb923c", ""},
    {"karaoke_shop", 1850, 90, 260, 220, "karaoke", "Neon Karaoke", "カラオケ館", "#c084fc", ""},
    {"yakitori_stall", 1220, 410, 210, 115, "stall", "Yakitori Yatai", "やきとり屋台", "#f59e0b", ""},
    {"tea_house", 1760, 400, 310, 175, "machiya", "Matcha Tea House", "宇治茶房", "#34d399", ""},
    {"shrine_main", 170, 880, 320, 185, "shrine", "Sakura Inari Shrine", "桜稲荷神社", "#ef4444", ""},
    {"koi_pond", 640, 1020, 330, 220, "pond", "Koi Pond", "鯉の池", "#0ea5e9", ""},
    {"konbini", 1230, 900, 340, 190, "konbini", "Sakura Mart 24h", "さくらマート", "#22d3ee", ""},
    {"arcade", 1680, 890, 370, 220, "arcade", "Gigo Arcade", "ゲームセンター", "#a855f7", ""},
    {"bookstore", 1680, 1230, 350, 170, "bookstore", "Manga & Vinyl", "漫画・レコード", "#facc15", ""}
  };

  struct Template { std::string type, label, jp, accent, kind; };
  const std::vector<Template> catalog = {
    {"tower", "Shinjuku Sky Tower", "新宿スカイタワー", "#38bdf8", ""},
    {"izakaya", "Golden Gai Tavern", "ゴールデン街酒場", "#fb923c", ""},
    {"konbini", "Lawson Night Mart", "夜街ローソン", "#22d3ee", ""},
    {"arcade", "Taito Station", "タイトーステーション", "#c084fc", ""},
    {"karaoke", "Big Echo Karaoke", "ビッグエコー", "#f472b6", ""},
    {"machiya", "Kyoto Wagashi House", "京和菓子舗", "#34d399", ""},
    {"bookstore", "Tsutaya Books & Vinyl", "蔦屋書店", "#facc15", ""},
    {"station", "Tokyo Metro Hub", "メトロ連絡口", "#60a5fa", ""},
    {"shrine", "Hachiko Inari Temple", "稲荷分社", "#ef4444", ""},
    {"stall", "Takoyaki Corner", "たこ焼き屋台", "#f59e0b", ""}
  };

  const std::vector<Template> marketShops = {
    {"market", "Fresh Vegetable Market", "新鮮八百屋市場", "#22c55e", "veg"},
    {"market", "Tsukiji Fish Market", "築地鮮魚市場", "#0ea5e9", "fish"},
    {"market", "Orchard Fruit Market", "果物フルーツ市場", "#fb7185", "fruit"},
    {"market", "Wagashi Sweets Market", "和菓子・団子市場", "#f472b6", "sweets"},
    {"market", "Ikebana Flower Market", "生花フラワー市場", "#ec4899", "flower"},
    {"market", "Artisan Bakery Market", "焼きたてパン市場", "#f59e0b", "bakery"},
    {"market", "Spice & Tea Market", "茶葉・スパイス市場", "#10b981", "tea"},
    {"market", "Kimono Textile Market", "着物・織物市場", "#8b5cf6", "cloth"},
    {"market", "Pottery & Crafts Market", "陶芸・民芸市場", "#d97706", "craft"},
    {"market", "Retro Vinyl Market", "レトロ玩具・音盤市場", "#eab308", "vinyl"},
    {"market", "Street Grill Market", "串焼き屋台市場", "#ef4444", "grill"},
    {"market", "Organic Farmers Market", "有機農家マーケット", "#4ade80", "organic"}
  };

  playgrounds_ = {
    {"pg_sakura", "Sakura Park Playground", "桜公園遊び場", 220, 1315, 185, 120},
    {"pg_shinjuku", "Shinjuku Kids Playground", "新宿キッズ公園", 2740, 1968, 240, 180},
    {"pg_chuo", "Chuo Family Playground", "中央ファミリー公園", 2340, 3088, 240, 180},
    {"pg_bay", "Tokyo Bay Playground", "東京ベイ遊び場", 3980, 3848, 240, 168}
  };

  const std::vector<std::pair<double, double>> eastCols = {
    {2300, 2620}, {2700, 3020}, {3100, 3420}, {3546, 3860},
    {3940, 4260}, {4340, 4660}, {4740, 5060}, {5140, 5460}
  };
  const std::vector<std::pair<double, double>> southRows = {
    {1598, 200}, {1958, 200}, {2364, 196}, {2718, 200},
    {3078, 200}, {3438, 200}, {3842, 180}, {4178, 200}
  };

  int idx = 0;
  auto pushBldg = [&](double x, double y, double w, double h, const Template* ov = nullptr) {
    const Template& tpl = ov ? *ov : catalog[idx % catalog.size()];
    ++idx;
    buildings_.push_back({
      "city_bldg_" + std::to_string(idx),
      x, y, w, h,
      tpl.type,
      ov ? tpl.label : (tpl.label + " #" + std::to_string(idx)),
      tpl.jp,
      tpl.accent,
      tpl.kind
    });
  };

  // 1. East Wing (32 buildings)
  for (size_t c = 0; c < eastCols.size(); ++c) {
    double bw = eastCols[c].second - eastCols[c].first - 72.0;
    double bx = eastCols[c].first + 36.0;
    if (c % 2 == 0) {
      Template veg{"vegetable", "Yaoya Fresh Veg #" + std::to_string(c + 1), "八百屋新鮮野菜", "#22c55e", ""};
      Template htl{"hotel", "Grand Sakura Hotel #" + std::to_string(c + 1), "グランド桜ホテル", "#f59e0b", ""};
      pushBldg(bx, 90, bw, 215, &veg);
      pushBldg(bx, 375, bw, 215);
      pushBldg(bx, 865, bw, 220, &htl);
      pushBldg(bx, 1165, bw, 220);
    } else {
      Template htl{"hotel", "Tokyo Bay Hotel #" + std::to_string(c + 1), "東京ベイホテル", "#fbbf24", ""};
      Template veg{"vegetable", "Midori Veg Market #" + std::to_string(c + 1), "みどり八百屋", "#16a34a", ""};
      pushBldg(bx, 90, bw, 215, &htl);
      if (c == 1) {
        Template sch{"school", "Shinjuku High School", "新宿高等学校", "#38bdf8", ""};
        pushBldg(bx, 375, bw, 215, &sch);
      } else {
        pushBldg(bx, 375, bw, 215);
      }
      pushBldg(bx, 865, bw, 220, &veg);
      pushBldg(bx, 1165, bw, 220);
    }
  }

  // 2. Market Street Row 0 (12 distinct markets along h_st_2)
  {
    const auto& mRow = southRows[0];
    std::vector<std::pair<double, double>> slots = {
      {95, 405}, {565, 405}, {1210, 435}, {1715, 435}
    };
    for (const auto& ec : eastCols) {
      slots.push_back({ec.first + 36.0, ec.second - ec.first - 72.0});
    }
    for (size_t m = 0; m < slots.size(); ++m) {
      pushBldg(slots[m].first, mRow.first, slots[m].second, mRow.second, &marketShops[m % marketShops.size()]);
    }
  }

  // 3. Southern Rows 1..7 (56 buildings => total 12 + 100 = 112 buildings)
  for (size_t r = 1; r < southRows.size(); ++r) {
    double ry = southRows[r].first;
    double rh = southRows[r].second;
    if (r == 1) {
      Template sch{"school", "Sakura Elementary School", "桜小学校", "#38bdf8", ""};
      pushBldg(95, ry, 405, rh, &sch);
    } else if (r % 2 == 0) {
      Template veg{"vegetable", "Marche Veg Store #" + std::to_string(r), "八百屋マルシェ", "#22c55e", ""};
      pushBldg(95, ry, 405, rh, &veg);
    } else {
      pushBldg(95, ry, 405, rh);
    }

    if (r % 2 == 1) {
      Template htl{"hotel", "Shibuya Palace Hotel #" + std::to_string(r), "渋谷パレスホテル", "#fbbf24", ""};
      pushBldg(565, ry, 405, rh, &htl);
    } else {
      Template veg{"vegetable", "Kanda Fresh Veg #" + std::to_string(r), "神田青果店", "#16a34a", ""};
      pushBldg(565, ry, 405, rh, &veg);
    }

    if (r % 2 == 0) {
      Template htl{"hotel", "Chuo Grand Hotel #" + std::to_string(r), "中央グランドホテル", "#f59e0b", ""};
      pushBldg(1210, ry, 435, rh, &htl);
    } else {
      Template veg{"vegetable", "Shinagawa Veg Mart #" + std::to_string(r), "品川野菜市場", "#22c55e", ""};
      pushBldg(1210, ry, 435, rh, &veg);
    }

    if (r == 3) {
      Template sch{"school", "Chuo International School", "中央国際学園", "#60a5fa", ""};
      pushBldg(1715, ry, 435, rh, &sch);
    } else {
      pushBldg(1715, ry, 435, rh);
    }

    std::vector<size_t> eastIdx = (r % 2 == 1) ? std::vector<size_t>{0, 2, 4, 6} : std::vector<size_t>{1, 3, 5, 7};
    for (size_t ei = 0; ei < eastIdx.size(); ++ei) {
      size_t colIdx = eastIdx[ei];
      double bx = eastCols[colIdx].first + 36.0;
      double bw = eastCols[colIdx].second - eastCols[colIdx].first - 72.0;
      if (r == 5 && colIdx == 6) {
        Template sch{"school", "Tokyo Bay Tech Academy", "東京湾工専", "#38bdf8", ""};
        pushBldg(bx, ry, bw, rh, &sch);
      } else if (ei == 0) {
        Template veg{"vegetable", "Fresh Produce #" + std::to_string(r) + "-" + std::to_string(colIdx), "新鮮八百屋", "#22c55e", ""};
        pushBldg(bx, ry, bw, rh, &veg);
      } else if (ei == 1) {
        Template htl{"hotel", "City Stay Hotel #" + std::to_string(r) + "-" + std::to_string(colIdx), "シティホテル", "#fbbf24", ""};
        pushBldg(bx, ry, bw, rh, &htl);
      } else {
        pushBldg(bx, ry, bw, rh);
      }
    }
  }

  interactables_ = {
    {"stool_1", "seat", 1245, 286, "up", "Ramen Stool"},
    {"stool_2", "seat", 1300, 286, "up", "Ramen Stool"},
    {"stool_3", "seat", 1355, 286, "up", "Ramen Stool"},
    {"stool_4", "seat", 1280, 552, "up", "Yatai Stool"},
    {"stool_5", "seat", 1345, 552, "up", "Yatai Stool"},
    {"bench_1", "bench", 690, 970, "down", "Park Bench"},
    {"bench_2", "bench", 830, 970, "down", "Park Bench"},
    {"bench_3", "bench", 460, 1260, "right", "Sakura Bench"},
    {"bench_4", "bench", 300, 315, "down", "Station Bench"},
    {"bench_5", "bench", 1360, 1135, "down", "Konbini Bench"},
    {"vending_1", "vending", 565, 240, "down", "Drink Machine (自販機)"},
    {"vending_2", "vending", 1190, 1050, "down", "Konbini Drink Machine"},
    {"vending_3", "vending", 1640, 1050, "down", "Arcade Energy Machine"},
    {"shrine_bell", "shrine", 330, 1095, "down", "Draw Omikuji Fortune (おみくじ)"}
  };

  trees_ = {
    {120, 850, "sakura"}, {540, 860, "sakura"}, {1010, 920, "sakura"},
    {140, 1290, "sakura"}, {560, 1340, "sakura"}, {1020, 1320, "sakura"},
    {1140, 690, "maple"}, {1580, 740, "sakura"}, {2050, 740, "sakura"},
    {1520, 1340, "pine"}
  };

  spawnPoints_ = {
    {480, 520}, {540, 560}, {640, 490},
    {1320, 340}, {760, 900}, {1390, 1220}
  };

  cityRules_ = {
    {"RED_LIGHT", "Art. 1", "Obey Crosswalk Signals", "信号遵守", -5, "Wait at the curb when the crosswalk signal is RED. Cross only on GREEN."},
    {"JAYWALKING", "Art. 2", "Use Marked Crosswalks", "横断歩道利用", -5, "Do not walk across open avenue asphalt outside the striped scramble crosswalks."},
    {"NO_RUNNING", "Art. 3", "Quiet & Walk-Only Zones", "静粛歩行区域", -3, "No sprinting (Shift) inside Sakura Shrine & Park or Omoide Lantern Alley."},
    {"ROAD_LOITER", "Art. 4", "Keep Roadways Clear", "道路占有禁止", -4, "Do not stand idle in active avenue lanes for more than 4 seconds."},
    {"CIVIC_CONDUCT", "Art. 5", "Respectful City Conduct", "治安・マナー", -5, "Avoid chat spam or profanity. Earn +Civic pts from checkups, shrines, & green crossings."}
  };

  // Ambient NPCs & Core Service Users
  npcs_.push_back({
    "npc_taro", "Master Taro", "Ramen Chef", "chef", "ambient", "male", "adult", "none", "", "", "tending", 2000, false,
    1320, 265, "down", "chef", "short", "#334155", "#fb7185", "headband", 0, {},
    {"Irasshaimase! Hot tonkotsu ramen is ready!", "Have a seat on a stool and chat with travelers!", "Nothing beats YoruMachi at night with warm broth."}
  });
  npcs_.push_back({
    "npc_miko", "Miko-chan", "Shrine Keeper", "shrine", "ambient", "female", "adult", "none", "", "", "tending", 2000, false,
    375, 1105, "left", "shrine", "long", "#1e1b4b", "#ef4444", "ribbon", 0, {},
    {"Welcome to Sakura Inari Shrine! Ring the bell for an Omikuji.", "Please walk calmly inside the shrine grounds (no sprinting!).", "May good fortune find everyone in YoruMachi!"}
  });
  npcs_.push_back({
    "npc_kenji", "DJ Kenji", "Arcade Regular", "arcade", "ambient", "male", "adult", "none", "", "", "tending", 2000, false,
    1750, 1145, "down", "techwear", "spiky", "#38bdf8", "#a855f7", "headphones", 0, {},
    {"Just set a new high score inside Gigo Arcade!", "Grab a melon soda from the vending machine if you are thirsty.", "Use /w @name to whisper privately to another player!"}
  });

  // 5 Core Service Users
  npcs_.push_back({
    "svc_police", "Officer Sato", "City Police", "police", "service", "male", "adult", "none", "", "", "patrol", 1600, false,
    520, 642, "down", "police", "short", "#0f172a", "#38bdf8", "police_cap", 78,
    {{520, 642}, {745, 642}, {745, 815}, {520, 815}},
    {"Keeping Shibuya Crossing safe! Please cross only on GREEN.", "Remember: No running inside Sakura Shrine or Omoide Alley."}
  });
  npcs_.push_back({
    "svc_doctor", "Dr. Yuki", "Medical Doctor", "doctor", "service", "female", "adult", "none", "", "", "patrol", 1600, false,
    455, 520, "down", "doctor", "bob", "#312e81", "#10b981", "glasses", 68,
    {{455, 420}, {455, 640}, {455, 830}, {740, 845}, {455, 830}, {455, 640}},
    {"Hello citizen! Press [E] near me for a quick health checkup.", "Stay hydrated—grab matcha or water from the vending machines!"}
  });
  npcs_.push_back({
    "svc_vendor", "Ken-san", "Street Vendor", "vendor", "service", "male", "adult", "none", "", "", "tending", 1600, false,
    1460, 350, "down", "vendor", "short", "#451a03", "#f59e0b", "headband", 64,
    {{1460, 340}, {1460, 635}, {1460, 845}, {1320, 845}, {1460, 845}, {1460, 635}},
    {"Fresh hot Takoyaki & Mitarashi Dango! Press [E] to order!", "Please enjoy your snacks seated at a bench or yatai stool."}
  });
  npcs_.push_back({
    "svc_parcel", "Yamato-kun", "Parcel Service", "parcel", "service", "male", "adult", "none", "", "", "patrol", 1400, true,
    410, 340, "right", "parcel", "spiky", "#1e293b", "#eab308", "parcel_cap", 92,
    {{410, 340}, {520, 640}, {520, 820}, {1020, 820}, {1200, 820}, {1620, 1180}, {1200, 820}, {1020, 820}, {520, 820}, {520, 640}},
    {"Express city parcel delivery! Always stopping for red lights!", "Press [E] to sign for a neighborhood delivery package!"}
  });
  npcs_.push_back({
    "svc_ranger", "Mei-san", "Park Inspector", "ranger", "service", "female", "adult", "none", "", "", "patrol", 1600, false,
    560, 960, "down", "ranger", "ponytail", "#14532d", "#34d399", "ribbon", 62,
    {{560, 960}, {880, 960}, {960, 1220}, {440, 1220}},
    {"Welcome to Sakura Park! Please walk calmly and keep the pond clean.", "Press [E] to check park & environmental guidelines."}
  });

  // Patrol Police Vehicles + City Traffic Vehicles
  npcs_.push_back({
    "svc_police_car", "Officer Tanaka", "Police Cruiser", "police", "service", "male", "adult", "police_car", "", "", "patrol", 900, false,
    820, 745, "right", "police", "short", "#0f172a", "#38bdf8", "police_cap", 195,
    {{180, 745}, {3480, 745}, {3480, 2260}, {1095, 2260}, {1095, 745}},
    {"Keisatsucho Patrol Unit 1! Yield to crosswalks & obey traffic lights."}
  });
  npcs_.push_back({
    "svc_police_bike", "Officer Ken", "Police Bike", "police", "service", "male", "adult", "police_bike", "", "", "patrol", 900, false,
    1095, 1200, "down", "police", "spiky", "#1e293b", "#60a5fa", "police_cap", 175,
    {{1095, 220}, {1095, 1520}, {2260, 1520}, {2260, 730}, {1095, 730}},
    {"Shirobai Police Motorcycle Unit patrolling Market Street & Central Dori!"}
  });
  npcs_.push_back({
    "veh_taxi_1", "Sakura Taxi", "City Taxi", "driver", "traffic", "male", "adult", "car", "", "", "commute", 900, false,
    1500, 710, "left", "cafe", "short", "#334155", "#facc15", "none", 165,
    {{260, 710}, {2660, 710}, {2660, 2260}, {260, 2260}},
    {"Tokyo City Taxi! Need a ride to Shinjuku or Grand Market Street?"}
  });
  npcs_.push_back({
    "veh_bike_1", "Haruto", "Street Rider", "rider", "traffic", "male", "adult", "bike", "", "", "commute", 900, false,
    1900, 755, "right", "techwear", "spiky", "#1e293b", "#f43f5e", "none", 160,
    {{760, 755}, {3480, 755}, {3480, 1520}, {1095, 1520}},
    {"Cruising past Market Street on my sport bike!"}
  });
  npcs_.push_back({
    "veh_bicycle_1", "Nana-chan", "City Cyclist", "cyclist", "traffic", "female", "adult", "bicycle", "", "", "commute", 900, false,
    880, 825, "right", "seifuku", "ponytail", "#451a03", "#f472b6", "ribbon", 112,
    {{480, 825}, {1020, 825}, {1020, 1440}, {480, 1440}},
    {"Cycling along Sakura Park! Bicycles are peaceful and eco-friendly."}
  });

  // 12 Market Street Sellers along h_st_2 (y = 1580)
  struct MarketVendorDef { std::string name, item, goods, outfit, accent; double x; };
  const std::vector<MarketVendorDef> mVendors = {
    {"Yumi-san", "🥬", "Fresh Daikon & Cabbage", "vendor", "#22c55e", 295},
    {"Goro-san", "🐟", "Tsukiji Salmon & Tuna", "chef", "#0ea5e9", 765},
    {"Hana-chan", "🍓", "Sweet Melon & Strawberries", "yukata", "#fb7185", 1425},
    {"Chiyo-san", "🍡", "Matcha & Sakura Dango", "cafe", "#f472b6", 1930},
    {"Aoi-san", "💐", "Sakura & Ikebana Bouquets", "yukata", "#ec4899", 2460},
    {"Kenta-kun", "🥐", "Warm Melonpan & Croissants", "cafe", "#f59e0b", 2860},
    {"Ren-san", "🫖", "Uji Hojicha & Spices", "vendor", "#10b981", 3260},
    {"Sora-san", "👘", "Handwoven Silk Yukata", "yukata", "#8b5cf6", 3700},
    {"Takumi-san", "🏺", "Handcrafted Ceramic Bowls", "cafe", "#d97706", 4100},
    {"Mina-chan", "💿", "City Pop Vinyls & Retro Toys", "hoodie", "#eab308", 4500},
    {"Ryo-san", "🍢", "Charcoal Yakitori & Oden", "vendor", "#ef4444", 4900},
    {"Daichi-san", "🍯", "Organic Honey & Onigiri", "vendor", "#4ade80", 5300}
  };
  for (size_t i = 0; i < mVendors.size(); ++i) {
    const auto& mv = mVendors[i];
    npcs_.push_back({
      "mkt_vendor_" + std::to_string(i + 1), mv.name, "Market Seller", "market_vendor", "market",
      (i % 2 == 0 ? "female" : "male"), "adult", "none", mv.item, mv.goods, "tending", 2400, false,
      mv.x, 1580, "up", mv.outfit, (i % 2 == 0 ? "bob" : "short"), "#1e293b", mv.accent,
      (i % 2 == 0 ? "headband" : "ribbon"), 0, {},
      {"Irasshaimase! Fresh " + mv.goods + " (" + mv.item + ") on sale at Market Street!",
       "Welcome to Grand Market Street — explore all 12 specialty markets!"}
    });
  }

  // 110 Autonomous Bots: 20 Police, 20 Workers (10 Sweepers + 10 Technicians), 30 Shopkeepers, 40 Civilians (Male/Female/Kids)
  const std::vector<std::string> maleNames = {"Ren", "Haruto", "Sota", "Yuto", "Kaito", "Riku", "Takumi", "Sho", "Daiki", "Koji", "Ryota", "Shin", "Naoki", "Kazuki"};
  const std::vector<std::string> femaleNames = {"Yui", "Aoi", "Hina", "Sakura", "Mei", "Rin", "Mio", "Koharu", "Akari", "Emi", "Natsuki", "Yuna", "Saki", "Kana"};
  const std::vector<std::string> kidNames = {"Taro-kun", "Momo-chan", "Pochi-kun", "Hana-chan", "Leo-kun", "Kiko-chan", "Sora-kun", "Miyu-chan", "Ryo-kun", "Nana-chan", "Kai-kun", "Mei-chan"};
  const std::vector<std::string> hairPalette = {"#0f172a", "#1e293b", "#451a03", "#78350f", "#312e81", "#831843", "#1e3a8a"};
  const std::vector<std::string> accentPalette = {"#f472b6", "#38bdf8", "#34d399", "#fbbf24", "#fb7185", "#a855f7", "#22d3ee"};

  std::vector<const Street*> hStreets, vStreets;
  for (const auto& s : streets_) {
    if (s.orient == 'h') hStreets.push_back(&s);
    else vStreets.push_back(&s);
  }

  // 1) 20 Police Bots
  for (int i = 0; i < 20; ++i) {
    std::string gender = (i % 2 == 0) ? "male" : "female";
    std::string name = (gender == "male" ? maleNames : femaleNames)[i % 14];
    std::string vehicle = (i < 10) ? "none" : (i < 15 ? "police_car" : "police_bike");
    const Street* hSt = hStreets[i % hStreets.size()];
    const Street* vSt = vStreets[(i * 3) % vStreets.size()];
    double baseX = std::max(120.0, std::min(WORLD_WIDTH - 240.0, vSt->x + (vehicle == "none" ? -18.0 : vSt->w * 0.5)));
    double baseY = std::max(120.0, std::min(WORLD_HEIGHT - 240.0, hSt->y + (vehicle == "none" ? -18.0 : hSt->h * 0.5)));
    double span = (vehicle == "none") ? 180.0 : 520.0;
    double nx = std::min(WORLD_WIDTH - 120.0, baseX + span);
    double ny = std::min(WORLD_HEIGHT - 120.0, baseY + span);

    npcs_.push_back({
      "bot_police_" + std::to_string(i + 1),
      "Ofc. " + name,
      vehicle == "police_car" ? "Police Car" : (vehicle == "police_bike" ? "Police Bike" : "Police Patrol"),
      "police", "police", gender, "adult", vehicle, "", "", "patrol",
      (vehicle == "none" ? 2200 : 1200), false,
      baseX, baseY, "down", "police", (gender == "female" ? "bob" : "short"),
      hairPalette[i % hairPalette.size()], "#38bdf8", "police_cap",
      (vehicle == "police_car" ? 190.0 : (vehicle == "police_bike" ? 165.0 : 74.0)),
      {{baseX, baseY}, {nx, baseY}, {nx, ny}, {baseX, ny}},
      {"Patrolling district streets — obey signals and keep YoruMachi safe!", "Keep your Civic Score at 100!"}
    });
  }

  // 2) 20 Worker Bots (10 Sweepers + 10 Technicians)
  for (int i = 0; i < 20; ++i) {
    std::string gender = (i % 2 == 0) ? "male" : "female";
    bool isSweeper = i < 10;
    std::string name = (gender == "male" ? maleNames : femaleNames)[(i + 3) % 14];
    const Street* hSt = hStreets[(i * 2) % hStreets.size()];
    const Street* vSt = vStreets[i % vStreets.size()];
    double sx = std::max(80.0, std::min(WORLD_WIDTH - 320.0, vSt->x - 22.0));
    double sy = std::max(80.0, std::min(WORLD_HEIGHT - 180.0, hSt->y - 20.0));
    double dx = std::max(80.0, std::min(WORLD_WIDTH - 80.0, sx + (i % 2 == 0 ? 220.0 : -220.0)));

    npcs_.push_back({
      "bot_worker_" + std::to_string(i + 1),
      name,
      isSweeper ? "Street Sweeper" : "City Technician",
      isSweeper ? "sweeper" : "technician",
      "worker", gender, "adult", "none", "", "",
      isSweeper ? "sweep" : "repair",
      2600, false,
      sx, sy, "right", "worker", (gender == "female" ? "ponytail" : "short"),
      hairPalette[(i + 2) % hairPalette.size()], isSweeper ? "#22c55e" : "#f59e0b", "hardhat",
      62.0,
      {{sx, sy}, {(sx + dx) * 0.5, sy}, {dx, sy}, {(sx + dx) * 0.5, sy}},
      isSweeper
        ? std::vector<std::string>{"Keeping the sidewalks and streets spotless!", "Please keep our city clean!"}
        : std::vector<std::string>{"Inspecting streetlamps, traffic signals, and vending machines!", "All neon signs running smoothly."}
    });
  }

  // 3) 30 Shopkeeper Bots
  std::vector<const Building*> shopCandidates;
  for (const auto& b : buildings_) {
    if (b.type != "pond" && b.type != "market") {
      shopCandidates.push_back(&b);
      if (shopCandidates.size() == 30) break;
    }
  }
  for (int i = 0; i < 30; ++i) {
    const Building* b = shopCandidates[i % shopCandidates.size()];
    std::string gender = (i % 2 == 0) ? "female" : "male";
    std::string name = (gender == "female" ? femaleNames : maleNames)[(i + 5) % 14];
    double sx = b->x + b->w * 0.5;
    double sy = std::min(WORLD_HEIGHT - 36.0, b->y + b->h + 22.0);
    std::string outfit = (b->type == "vegetable" || b->type == "stall") ? "vendor"
                       : (b->type == "izakaya") ? "chef"
                       : (b->type == "shrine") ? "shrine" : "cafe";
    std::string sellItem = (b->type == "vegetable") ? "🥬"
                         : (b->type == "hotel") ? "🛎️"
                         : (b->type == "school") ? "📚"
                         : (b->type == "izakaya") ? "🍜"
                         : (b->type == "konbini") ? "🍙" : "🛍️";
    std::string role = (b->type == "hotel") ? "Hotel Clerk" : (b->type == "vegetable" ? "Veg Seller" : "Shopkeeper");

    npcs_.push_back({
      "bot_shop_" + std::to_string(i + 1),
      name, role, "market_vendor", "shopkeeper", gender, "adult", "none",
      sellItem, b->label, "tending", 3200, false,
      sx, sy, "down", outfit, (gender == "female" ? "bob" : "short"),
      hairPalette[(i + 4) % hairPalette.size()], b->accent, (b->type == "vegetable" ? "headband" : "none"),
      38.0,
      {{sx - 28.0, sy}, {sx + 28.0, sy}},
      {"Welcome to " + b->label + "! Press [E] to pick up " + sellItem + "!", "Fresh stock ready at " + b->label + "!"}
    });
  }

  // 4) 40 Civilian Bots (14 Male, 14 Female, 12 Kids)
  for (int i = 0; i < 40; ++i) {
    bool isKid = i >= 28;
    std::string gender = isKid ? ((i % 2 == 0) ? "male" : "female") : (i < 14 ? "male" : "female");
    std::string ageGroup = isKid ? "kid" : "adult";
    std::string name = isKid ? kidNames[i - 28] : (gender == "male" ? maleNames : femaleNames)[i % 14];

    std::string vehicle = "none";
    if (isKid && i % 3 == 0) vehicle = "bicycle";
    else if (!isKid && i % 6 == 1) vehicle = "bicycle";
    else if (!isKid && i % 6 == 2) vehicle = "bike";
    else if (!isKid && i % 6 == 3) vehicle = "car";

    std::vector<Vec2> patrol;
    if (isKid) {
      const auto& pg = playgrounds_[i % playgrounds_.size()];
      patrol = {
        {pg.x + 25.0, pg.y + 25.0},
        {pg.x + pg.w - 25.0, pg.y + 25.0},
        {pg.x + pg.w - 25.0, pg.y + pg.h - 25.0},
        {pg.x + 25.0, pg.y + pg.h - 25.0}
      };
    } else if (vehicle == "car" || vehicle == "bike") {
      const Street* hSt = hStreets[i % hStreets.size()];
      const Street* vSt = vStreets[(i * 2) % vStreets.size()];
      double x1 = std::max(160.0, std::min(WORLD_WIDTH - 480.0, vSt->x + vSt->w * 0.5));
      double y1 = std::max(160.0, std::min(WORLD_HEIGHT - 480.0, hSt->y + hSt->h * 0.5));
      double x2 = std::min(WORLD_WIDTH - 160.0, x1 + 420.0);
      double y2 = std::min(WORLD_HEIGHT - 160.0, y1 + 420.0);
      patrol = {{x1, y1}, {x2, y1}, {x2, y2}, {x1, y2}};
    } else {
      const Street* hSt = hStreets[(i + 1) % hStreets.size()];
      const Street* vSt = vStreets[(i + 2) % vStreets.size()];
      double px = std::max(90.0, std::min(WORLD_WIDTH - 280.0, vSt->x - 24.0));
      double py = std::max(90.0, std::min(WORLD_HEIGHT - 280.0, hSt->y - 24.0));
      patrol = {{px, py}, {px + 200.0, py}, {px + 200.0, py - 140.0}, {px, py - 140.0}};
    }

    const std::vector<std::string> outfitsM = {"hoodie", "techwear", "cafe"};
    const std::vector<std::string> outfitsF = {"hoodie", "yukata", "seifuku", "cafe"};
    const std::vector<std::string> outfitsK = {"seifuku", "hoodie", "yukata"};
    std::string outfit = isKid ? outfitsK[i % 3] : (gender == "male" ? outfitsM[i % 3] : outfitsF[i % 4]);
    std::string hairStyle = isKid ? (gender == "female" ? "ponytail" : "spiky")
                                  : (gender == "female" ? std::vector<std::string>{"long", "bob", "ponytail"}[i % 3]
                                                        : std::vector<std::string>{"short", "spiky"}[i % 2]);
    std::string role = isKid ? "Kid" : (vehicle == "car" ? "Driver" : (vehicle == "bike" ? "Rider" : (vehicle == "bicycle" ? "Cyclist" : "Citizen")));
    std::string roleType = isKid ? "kid" : (vehicle == "car" ? "driver" : (vehicle == "bike" ? "rider" : (vehicle == "bicycle" ? "cyclist" : "civilian")));
    std::string acc = isKid ? (gender == "female" ? "ribbon" : "none") : (i % 4 == 0 ? "glasses" : "none");
    double spd = vehicle == "car" ? 155.0 : (vehicle == "bike" ? 135.0 : (vehicle == "bicycle" ? 102.0 : (isKid ? 78.0 : 66.0)));

    npcs_.push_back({
      "bot_civ_" + std::to_string(i + 1),
      name, role, roleType, "civilian", gender, ageGroup, vehicle, "", "",
      isKid ? "playing" : "commute", isKid ? 1100 : 1600, false,
      patrol[0].x, patrol[0].y, "down", outfit, hairStyle,
      hairPalette[i % hairPalette.size()], accentPalette[i % accentPalette.size()], acc,
      spd, patrol,
      isKid ? std::vector<std::string>{"Yay! The swings and slide at the playground are so fun!"}
            : std::vector<std::string>{"Shopping along Grand Market Street tonight!", "Love YoruMachi in 3D!"}
    });
  }
}

const Zone& WorldData::getZoneAt(double x, double y) const {
  for (const auto& z : zones_) {
    if (x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) {
      return z;
    }
  }
  return zones_[0];
}

TrafficState WorldData::getTrafficState(int64_t nowMs) const {
  double t = std::fmod(static_cast<double>(nowMs) / 1000.0, TRAFFIC_CYCLE_SEC);
  if (t < 0) t += TRAFFIC_CYCLE_SEC;
  if (t < 5.5) return {"green", "red", static_cast<int>(std::ceil(5.5 - t))};
  if (t < 7.0) return {"yellow", "red", static_cast<int>(std::ceil(7.0 - t))};
  if (t < 12.5) return {"red", "green", static_cast<int>(std::ceil(12.5 - t))};
  return {"red", "yellow", static_cast<int>(std::ceil(14.0 - t))};
}

bool WorldData::isOnHorizontalRoad(double /*x*/, double y) const {
  for (const auto& st : streets_) {
    if (st.orient == 'h' && y >= st.y + 6.0 && y <= st.y + st.h - 6.0) return true;
  }
  return false;
}

bool WorldData::isOnVerticalRoad(double x, double y) const {
  for (const auto& st : streets_) {
    if (st.orient == 'v' && x >= st.x + 6.0 && x <= st.x + st.w - 6.0) return true;
  }
  for (const auto& st : connectorStreets_) {
    if (x >= st.x + 6.0 && x <= st.x + st.w - 6.0 && y >= st.y + 6.0 && y <= st.y + st.h - 6.0) return true;
  }
  return false;
}

bool WorldData::isInNSCrosswalk(double x, double y) const {
  for (const auto& hSt : streets_) {
    if (hSt.orient != 'h' || !hSt.isMain) continue;
    if (y < hSt.y + 7.0 || y > hSt.y + hSt.h - 7.0) continue;
    if (hSt.id == "h_main_1" && x >= 545.0 && x <= 705.0) return true;
    for (const auto& vSt : streets_) {
      if (vSt.orient == 'v' && x >= vSt.x + 4.0 && x <= vSt.x + vSt.w - 4.0) return true;
    }
  }
  return false;
}

bool WorldData::isInEWCrosswalk(double x, double y) const {
  if (y >= 672.0 && y <= 788.0 && ((x >= 485.0 && x <= 533.0) || (x >= 725.0 && x <= 773.0))) {
    return true;
  }
  for (const auto& vSt : streets_) {
    if (vSt.orient != 'v' || !vSt.isMain) continue;
    for (const auto& hSt : streets_) {
      if (hSt.orient != 'h') continue;
      if (y >= hSt.y + 6.0 && y <= hSt.y + hSt.h - 6.0) {
        if ((x >= vSt.x - 48.0 && x <= vSt.x - 4.0) || (x >= vSt.x + vSt.w + 4.0 && x <= vSt.x + vSt.w + 48.0)) {
          return true;
        }
      }
    }
  }
  return false;
}

bool WorldData::isInQuietZone(double x, double y) const {
  bool inPark = x >= 35.0 && x <= 1040.0 && y >= 795.0 && y <= 1460.0;
  bool inAlley = x >= 1150.0 && x <= 2165.0 && y >= 30.0 && y <= 665.0;
  return inPark || inAlley;
}

RuleEvaluation WorldData::evaluatePositionRules(double x, double y, bool isSprinting, int64_t nowMs, const std::string& vehicle) const {
  TrafficState traffic = getTrafficState(nowMs);
  bool inNS = isInNSCrosswalk(x, y);
  bool inEW = isInEWCrosswalk(x, y);
  bool onRoad = isOnHorizontalRoad(x, y) || isOnVerticalRoad(x, y);
  bool isPol = (vehicle == "police_car" || vehicle == "police_bike");
  bool isMotor = (vehicle == "car" || vehicle == "bike");

  if (isPol) {
    return {"", onRoad, inNS || inEW, false, traffic};
  }
  if (inNS && traffic.ns == "red") {
    return {"RED_LIGHT", true, true, false, traffic};
  }
  if (inEW && traffic.ew == "red") {
    return {"RED_LIGHT", true, true, false, traffic};
  }
  if (vehicle == "none" && onRoad && !inNS && !inEW) {
    return {"JAYWALKING", true, false, false, traffic};
  }
  if ((isSprinting || isMotor) && isInQuietZone(x, y)) {
    return {"NO_RUNNING", false, false, false, traffic};
  }
  bool greenCross = (inNS && traffic.ns == "green") || (inEW && traffic.ew == "green");
  return {"", onRoad, inNS || inEW, greenCross, traffic};
}

Vec2 WorldData::resolveCollisions(double x, double y, double radius) const {
  double nx = std::max(radius + 16.0, std::min(WORLD_WIDTH - radius - 16.0, x));
  double ny = std::max(radius + 16.0, std::min(WORLD_HEIGHT - radius - 16.0, y));

  for (const auto& b : buildings_) {
    double closestX = std::max(b.x, std::min(nx, b.x + b.w));
    double closestY = std::max(b.y, std::min(ny, b.y + b.h));
    double dx = nx - closestX;
    double dy = ny - closestY;
    double distSq = dx * dx + dy * dy;

    if (distSq < radius * radius) {
      double dist = std::sqrt(distSq);
      if (dist > 0.0001) {
        double push = radius - dist;
        nx += (dx / dist) * push;
        ny += (dy / dist) * push;
      } else {
        double left = nx - b.x;
        double right = (b.x + b.w) - nx;
        double top = ny - b.y;
        double bottom = (b.y + b.h) - ny;
        double minEdge = std::min({left, right, top, bottom});
        if (minEdge == left) nx = b.x - radius;
        else if (minEdge == right) nx = b.x + b.w + radius;
        else if (minEdge == top) ny = b.y - radius;
        else ny = b.y + b.h + radius;
      }
    }
  }

  for (const auto& t : trees_) {
    double trunkR = 14.0;
    double dx = nx - t.x;
    double dy = ny - (t.y + 8.0);
    double minD = radius + trunkR;
    double distSq = dx * dx + dy * dy;
    if (distSq < minD * minD && distSq > 0.0001) {
      double dist = std::sqrt(distSq);
      double push = minD - dist;
      nx += (dx / dist) * push;
      ny += (dy / dist) * push;
    }
  }

  return {nx, ny};
}

double WorldData::getGroundHeight(double x, double y) const {
  for (const auto& st : streets_) {
    if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) return 0.0;
  }
  for (const auto& st : connectorStreets_) {
    if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) return 0.0;
  }
  if (x >= 24.0 && x <= WORLD_WIDTH - 24.0 && y >= 24.0 && y <= WORLD_HEIGHT - 24.0) return 2.5;
  return 0.0;
}

} // namespace yorumachi
