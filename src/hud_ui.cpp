#include "hud_ui.hpp"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace yorumachi {

namespace {

thread_local const HudCallbacks* gActiveCb = nullptr;

struct OptionItem {
  const char* id;
  const char* label;
};

constexpr OptionItem kCharTypes[] = {
  {"female_adult", "Female (Adult)"},
  {"male_adult",   "Male (Adult)"},
  {"female_kid",   "Female (Kid)"},
  {"male_kid",     "Male (Kid)"},
};

constexpr OptionItem kOutfits[] = {
  {"hoodie",   "Neon Hoodie"},
  {"seifuku",  "School Seifuku"},
  {"yukata",   "Festival Yukata"},
  {"techwear", "Cyber Techwear"},
  {"cafe",     "Cafe Apron"},
  {"shrine",   "Shrine Miko"},
  {"chef",     "Ramen Chef"},
  {"police",   "Police Uniform"},
  {"doctor",   "Medical Doctor"},
  {"vendor",   "Market Vendor"},
  {"parcel",   "Parcel Courier"},
  {"ranger",   "Park Ranger"},
  {"worker",   "City Worker"},
};

constexpr OptionItem kHairs[] = {
  {"short",    "Short Crop"},
  {"bob",      "Sleek Bob"},
  {"long",     "Long Flow"},
  {"spiky",    "Spiky Punk"},
  {"ponytail", "High Ponytail"},
};

constexpr OptionItem kAccessories[] = {
  {"none",       "None"},
  {"headphones", "Headphones"},
  {"glasses",    "Round Glasses"},
  {"catears",    "Neko Ears"},
  {"kitsune",    "Kitsune Mask"},
  {"headband",   "Chef Bandana"},
  {"ribbon",     "Hair Ribbon"},
  {"police_cap", "Police Cap"},
  {"parcel_cap", "Courier Cap"},
  {"hardhat",    "Safety Helmet"},
};

constexpr const char* kHairColors[] = {
  "#1e293b", "#451a03", "#92400e", "#d97706", "#f472b6", "#38bdf8", "#a855f7", "#e2e8f0"
};

constexpr const char* kAccentColors[] = {
  "#f472b6", "#38bdf8", "#a855f7", "#34d399", "#fbbf24", "#fb7185", "#60a5fa", "#f97316"
};

constexpr OptionItem kVehicles[] = {
  {"none",        "On Foot"},
  {"bicycle",     "Bicycle"},
  {"bike",        "Motorbike"},
  {"car",         "City Car"},
  {"police_car",  "Police Car"},
  {"police_bike", "Police Bike"},
};

constexpr OptionItem kEmotes[] = {
  {"wave",    "Wave"},
  {"heart",   "Heart"},
  {"laugh",   "Laugh"},
  {"ramen",   "Ramen"},
  {"tea",     "Tea"},
  {"sakura",  "Sakura"},
  {"music",   "Music"},
  {"sparkle", "Sparkle"},
};

const char* emoteDisplayLabel(const std::string& e) {
  if (e == "wave") return "*Wave*";
  if (e == "heart") return "<3 Heart";
  if (e == "laugh") return "^o^ Haha";
  if (e == "ramen") return "[Ramen]";
  if (e == "tea") return "[Tea]";
  if (e == "sakura") return "*Sakura*";
  if (e == "music") return "~Music~";
  if (e == "sparkle") return "*Sparkle*";
  return "*";
}

RGBf signalColorRgb(const std::string& state) {
  if (state == "green") return {0.20f, 0.85f, 0.45f};
  if (state == "yellow") return {0.98f, 0.78f, 0.16f};
  return {0.96f, 0.28f, 0.32f};
}

void appendUtf8(std::string& out, uint32_t cp) {
  if (cp < 0x80) {
    out.push_back(static_cast<char>(cp));
  } else if (cp < 0x800) {
    out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
    out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
  } else if (cp < 0x10000) {
    out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
    out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
    out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
  } else {
    out.push_back(static_cast<char>(0xF0 | (cp >> 18)));
    out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
    out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
    out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
  }
}

void popLastUtf8(std::string& s) {
  if (s.empty()) return;
  size_t i = s.size() - 1;
  while (i > 0 && (static_cast<unsigned char>(s[i]) & 0xC0) == 0x80) {
    --i;
  }
  s.erase(i);
}

std::string roleBadgeText(const ClientEntity& e) {
  if (e.roleType == "police") return "POLICE";
  if (e.roleType == "doctor") return "DOCTOR";
  if (e.roleType == "vendor") return "VENDOR";
  if (e.roleType == "parcel") return "PARCEL";
  if (e.roleType == "sweeper") return "SWEEPER";
  if (e.roleType == "technician") return "TECH";
  if (e.roleType == "shopkeeper") return "SHOP";
  if (e.roleType == "market_vendor") return "MARKET";
  if (!e.role.empty() && e.role != "Citizen") return e.role;
  return "";
}

std::string findLabel(const OptionItem* arr, int count, int idx) {
  int i = ((idx % count) + count) % count;
  return arr[i].label;
}

std::string themeLabel(const std::string& t) {
  if (t == "sunset") return "Sunset";
  if (t == "day") return "Daylight";
  return "Night";
}

} // namespace

HudUI::HudUI() {
  syncJoinFromIndices();
}

void HudUI::syncJoinFromIndices() {
  constexpr int nChar = sizeof(kCharTypes) / sizeof(kCharTypes[0]);
  constexpr int nOut = sizeof(kOutfits) / sizeof(kOutfits[0]);
  constexpr int nHair = sizeof(kHairs) / sizeof(kHairs[0]);
  constexpr int nAcc = sizeof(kAccessories) / sizeof(kAccessories[0]);
  constexpr int nHairCol = sizeof(kHairColors) / sizeof(kHairColors[0]);
  constexpr int nAccCol = sizeof(kAccentColors) / sizeof(kAccentColors[0]);
  constexpr int nVeh = sizeof(kVehicles) / sizeof(kVehicles[0]);

  charTypeIdx_ = ((charTypeIdx_ % nChar) + nChar) % nChar;
  outfitIdx_ = ((outfitIdx_ % nOut) + nOut) % nOut;
  hairIdx_ = ((hairIdx_ % nHair) + nHair) % nHair;
  accIdx_ = ((accIdx_ % nAcc) + nAcc) % nAcc;
  hairColIdx_ = ((hairColIdx_ % nHairCol) + nHairCol) % nHairCol;
  accColIdx_ = ((accColIdx_ % nAccCol) + nAccCol) % nAccCol;
  vehicleIdx_ = ((vehicleIdx_ % nVeh) + nVeh) % nVeh;

  std::string ct = kCharTypes[charTypeIdx_].id;
  joinProfile.gender = (ct.rfind("male", 0) == 0) ? "male" : "female";
  joinProfile.ageGroup = (ct.find("kid") != std::string::npos) ? "kid" : "adult";
  joinProfile.outfit = kOutfits[outfitIdx_].id;
  joinProfile.hairStyle = kHairs[hairIdx_].id;
  joinProfile.accessory = kAccessories[accIdx_].id;
  joinProfile.hairColor = kHairColors[hairColIdx_];
  joinProfile.accentColor = kAccentColors[accColIdx_];
}

std::string HudUI::currentVehicle() const {
  constexpr int nVeh = sizeof(kVehicles) / sizeof(kVehicles[0]);
  int i = ((vehicleIdx_ % nVeh) + nVeh) % nVeh;
  return kVehicles[i].id;
}

void HudUI::showToast(const std::string& text, bool violation, int64_t nowMs) {
  toastText = text;
  toastIsViolation = violation;
  toastExpiresAtMs = nowMs + 4800;
}

void HudUI::drawWorldOverlays(Renderer3D& r, int winW, int winH, float timeSec, int64_t nowMs,
                              const std::unordered_map<std::string, ClientEntity>& players,
                              const std::unordered_map<std::string, ClientEntity>& npcs,
                              const std::unordered_map<std::string, std::vector<SpeechBubble>>& bubbles,
                              const std::unordered_map<std::string, ActiveEmote>& emotes,
                              const std::string& nearestSpotId, const std::string& nearestSpotLabel,
                              double nearestSpotX, double nearestSpotY, float camX, float camZ) {
  const auto& wd = WorldData::instance();

  struct ProjectedEntity {
    const ClientEntity* e = nullptr;
    ProjectedPoint pt;
    bool isSelf = false;
    bool isSelected = false;
  };
  std::vector<ProjectedEntity> visibleList;
  visibleList.reserve(players.size() + 48);

  for (const auto& [id, p] : players) {
    float headH = (p.ageGroup == "kid") ? 54.0f : 68.0f;
    if (p.vehicle == "car" || p.vehicle == "police_car") headH += 10.0f;
    float baseY = static_cast<float>(wd.getGroundHeight(p.x, p.y));
    ProjectedPoint pt = r.project(static_cast<float>(p.x), baseY + headH, static_cast<float>(p.y));
    if (pt.visible && pt.x > -80 && pt.x < winW + 80 && pt.y > -40 && pt.y < winH + 40) {
      visibleList.push_back({&p, pt, id == selfId, id == selectedPlayerId});
    }
  }

  for (const auto& [id, npc] : npcs) {
    double dx = npc.x - camX;
    double dz = npc.y - camZ;
    double distSq = dx * dx + dz * dz;
    bool important = (npc.botGroup == "service" || npc.botGroup == "traffic" || npc.id == selectedPlayerId ||
                      emotes.count(id) || bubbles.count(id));
    if (!important && distSq > 680.0 * 680.0) continue;
    float headH = (npc.ageGroup == "kid") ? 54.0f : 68.0f;
    if (npc.vehicle == "car" || npc.vehicle == "police_car") headH += 10.0f;
    float baseY = static_cast<float>(wd.getGroundHeight(npc.x, npc.y));
    ProjectedPoint pt = r.project(static_cast<float>(npc.x), baseY + headH, static_cast<float>(npc.y));
    if (pt.visible && pt.x > -80 && pt.x < winW + 80 && pt.y > -40 && pt.y < winH + 40) {
      visibleList.push_back({&npc, pt, false, id == selectedPlayerId});
    }
  }

  std::sort(visibleList.begin(), visibleList.end(), [](const ProjectedEntity& a, const ProjectedEntity& b) {
    return a.pt.depth > b.pt.depth;
  });

  ProjectedPoint spotPt;
  bool showSpot = false;
  if (joined && !nearestSpotId.empty() && !nearestSpotLabel.empty()) {
    float groundY = static_cast<float>(wd.getGroundHeight(nearestSpotX, nearestSpotY));
    spotPt = r.project(static_cast<float>(nearestSpotX), groundY + 46.0f, static_cast<float>(nearestSpotY));
    showSpot = spotPt.visible;
  }

  r.begin2DOverlay(winW, winH);

  // [E] Interact Prompt
  if (showSpot) {
    std::string prompt = "[E] " + nearestSpotLabel;
    TextTexture tt = r.getTextTexture(prompt, 13, RGBf{1.0f, 0.96f, 0.85f}, true);
    float pw = static_cast<float>(tt.w) + 22.0f;
    float ph = 26.0f;
    float px = spotPt.x - pw * 0.5f;
    float py = spotPt.y - ph - 6.0f + std::sin(timeSec * 4.5f) * 3.0f;
    r.drawRect2D(px, py, pw, ph, RGBf{0.07f, 0.09f, 0.16f}, 0.88f);
    r.drawRectOutline2D(px, py, pw, ph, RGBf{0.98f, 0.78f, 0.24f}, 0.95f, 1.5f);
    r.drawText2D(prompt, spotPt.x, py + 5.0f, 13, RGBf{1.0f, 0.96f, 0.85f}, 1.0f, true, 1);
  }

  for (const auto& item : visibleList) {
    const ClientEntity& e = *item.e;
    float sx = item.pt.x;
    float sy = item.pt.y;

    std::string badge = roleBadgeText(e);
    std::string tag = badge.empty() ? e.name : (e.name + " [" + badge + "]");
    RGBf nameCol = item.isSelf ? RGBf{0.99f, 0.88f, 0.45f}
                               : (e.isNpc ? RGBf{0.84f, 0.91f, 0.99f} : RGBf{1.0f, 1.0f, 1.0f});

    TextTexture nt = r.getTextTexture(tag, 12, nameCol, true);
    float pillW = static_cast<float>(nt.w) + 14.0f;
    float pillH = 20.0f;
    float pillX = sx - pillW * 0.5f;
    float pillY = sy - pillH;

    RGBf bgCol = item.isSelected ? RGBf{0.16f, 0.24f, 0.42f} : RGBf{0.05f, 0.07f, 0.13f};
    r.drawRect2D(pillX, pillY, pillW, pillH, bgCol, item.isSelf ? 0.84f : 0.72f);
    RGBf accent = Renderer3D::hexToRgb(e.accentColor);
    if (item.isSelf || item.isSelected || !badge.empty()) {
      r.drawRectOutline2D(pillX, pillY, pillW, pillH, accent, 0.85f, item.isSelected ? 2.0f : 1.0f);
    }
    r.drawText2D(tag, sx, pillY + 2.0f, 12, nameCol, 1.0f, true, 1);

    float topY = pillY - 4.0f;

    if (e.isNpc && !e.workAction.empty() && e.botGroup != "civilian" && item.pt.depth < 700.0f) {
      std::string sub;
      if (e.workAction == "sweep") sub = "Sweeping street";
      else if (e.workAction == "repair") sub = "Inspecting lamp";
      else if (!e.sellItem.empty()) sub = "Selling: " + e.sellItem;
      if (!sub.empty()) {
        r.drawText2D(sub, sx, pillY + pillH + 1.0f, 10, RGBf{0.65f, 0.88f, 0.96f}, 0.90f, false, 1);
      }
    }

    if (e.typing) {
      int dots = static_cast<int>(timeSec * 3.0f) % 4;
      std::string tStr = "typing" + std::string(dots, '.');
      r.drawRect2D(sx - 28, topY - 18, 56, 16, RGBf{0.10f, 0.14f, 0.24f}, 0.85f);
      r.drawText2D(tStr, sx, topY - 17, 11, RGBf{0.72f, 0.90f, 1.0f}, 1.0f, false, 1);
      topY -= 20.0f;
    }

    auto emIt = emotes.find(e.id);
    if (emIt != emotes.end() && nowMs - emIt->second.startedAtMs < 3200) {
      float age = static_cast<float>(nowMs - emIt->second.startedAtMs) * 0.001f;
      float bob = std::sin(age * 6.0f) * 3.0f;
      std::string lbl = emoteDisplayLabel(emIt->second.emote);
      TextTexture et = r.getTextTexture(lbl, 13, RGBf{1.0f, 0.95f, 0.72f}, true);
      float ew = static_cast<float>(et.w) + 14.0f;
      r.drawRect2D(sx - ew * 0.5f, topY - 22.0f + bob, ew, 20.0f, RGBf{0.20f, 0.10f, 0.30f}, 0.90f);
      r.drawRectOutline2D(sx - ew * 0.5f, topY - 22.0f + bob, ew, 20.0f, RGBf{0.96f, 0.52f, 0.80f}, 0.95f, 1.2f);
      r.drawText2D(lbl, sx, topY - 20.0f + bob, 13, RGBf{1.0f, 0.95f, 0.72f}, 1.0f, true, 1);
      topY -= 24.0f;
    }

    auto bIt = bubbles.find(e.id);
    if (bIt != bubbles.end()) {
      for (auto it = bIt->second.rbegin(); it != bIt->second.rend(); ++it) {
        if (nowMs - it->createdAtMs > 6500) continue;
        RGBf txtC = it->isWhisper ? RGBf{0.96f, 0.86f, 1.0f} : RGBf{0.96f, 0.98f, 1.0f};
        TextTexture bt = r.getTextTexture(it->text, 12, txtC, false, 210);
        float bw = static_cast<float>(std::max(44, bt.w + 18));
        float bh = static_cast<float>(std::max(22, bt.h + 10));
        RGBf bg = it->isWhisper ? RGBf{0.24f, 0.10f, 0.34f} : RGBf{0.08f, 0.11f, 0.19f};
        RGBf bd = it->isWhisper ? RGBf{0.76f, 0.45f, 0.96f} : RGBf{0.35f, 0.75f, 0.95f};
        r.drawRect2D(sx - bw * 0.5f, topY - bh, bw, bh, bg, 0.90f);
        r.drawRectOutline2D(sx - bw * 0.5f, topY - bh, bw, bh, bd, 0.85f, 1.2f);
        r.drawText2D(it->text, sx, topY - bh + 5.0f, 12, txtC, 1.0f, false, 1, 210);
        topY -= (bh + 5.0f);
      }
    }
  }

  r.end2DOverlay();
}

void HudUI::drawJoinOverlay(Renderer3D& r, int winW, int winH, float timeSec) {
  r.begin2DOverlay(winW, winH);
  r.drawRect2D(0, 0, static_cast<float>(winW), static_cast<float>(winH), RGBf{0.02f, 0.03f, 0.07f}, 0.62f);

  float cardW = std::min(900.0f, static_cast<float>(winW) - 40.0f);
  float cardH = std::min(580.0f, static_cast<float>(winH) - 40.0f);
  float cardX = (winW - cardW) * 0.5f;
  float cardY = (winH - cardH) * 0.5f;

  r.drawRect2D(cardX, cardY, cardW, cardH, RGBf{0.06f, 0.08f, 0.15f}, 0.94f);
  r.drawRectOutline2D(cardX, cardY, cardW, cardH, Renderer3D::hexToRgb(joinProfile.accentColor), 0.80f, 1.8f);

  // Header
  r.drawText2D("YoruMachi 3D", cardX + 28, cardY + 18, 24, RGBf{0.98f, 0.98f, 1.0f}, 1.0f, true);
  r.drawText2D("112 Buildings  |  20 Streets  |  110 Citizens & Police  |  C++20 Native 3D",
               cardX + 28, cardY + 50, 12, RGBf{0.62f, 0.78f, 0.96f}, 0.95f);

  // Left preview box coordinates
  float pvX = cardX + 26;
  float pvY = cardY + 82;
  float pvW = std::min(270.0f, cardW * 0.32f);
  float pvH = cardH - 135.0f;
  r.drawRect2D(pvX, pvY, pvW, pvH, RGBf{0.03f, 0.05f, 0.10f}, 0.95f);
  r.drawRectOutline2D(pvX, pvY, pvW, pvH, RGBf{0.25f, 0.35f, 0.55f}, 0.7f, 1.2f);

  // Right form panel
  float formX = pvX + pvW + 26;
  float formW = cardX + cardW - 26 - formX;
  float fy = cardY + 80;

  auto drawInputBox = [&](const char* label, const std::string& val, int inputId, float x, float y, float w) {
    r.drawText2D(label, x, y, 11, RGBf{0.70f, 0.80f, 0.94f}, 1.0f, true);
    HitRect box{x, y + 18, w, 30};
    bool focused = (activeInput == inputId);
    r.drawRect2D(box.x, box.y, box.w, box.h, RGBf{0.03f, 0.05f, 0.10f}, 0.98f);
    r.drawRectOutline2D(box.x, box.y, box.w, box.h,
                       focused ? RGBf{0.96f, 0.45f, 0.72f} : RGBf{0.26f, 0.34f, 0.50f}, 0.95f, focused ? 1.8f : 1.0f);
    std::string disp = val + ((focused && static_cast<int>(timeSec * 2.0f) % 2 == 0) ? "|" : "");
    r.drawText2D(disp, box.x + 10, box.y + 6, 13, RGBf{1, 1, 1}, 1.0f);
    clickTargets_.push_back({box, [this, inputId]() { activeInput = inputId; }});
  };

  float halfW = (formW - 14) * 0.5f;
  drawInputBox("Citizen Name", joinProfile.name, 1, formX, fy, halfW);
  drawInputBox("Roleplay Status", joinProfile.status, 2, formX + halfW + 14, fy, halfW);
  fy += 60;

  auto drawSelector = [&](const char* label, const std::string& curVal, int& idx, int count, float x, float y, float w) {
    r.drawText2D(label, x, y, 11, RGBf{0.70f, 0.80f, 0.94f}, 1.0f, true);
    float by = y + 18;
    HitRect prevR{x, by, 28, 28};
    HitRect midR{x + 32, by, w - 64, 28};
    HitRect nextR{x + w - 28, by, 28, 28};

    r.drawRect2D(prevR.x, prevR.y, prevR.w, prevR.h, RGBf{0.12f, 0.16f, 0.28f}, 0.95f);
    r.drawText2D("<", prevR.x + 14, prevR.y + 5, 13, RGBf{1, 1, 1}, 1.0f, true, 1);
    r.drawRect2D(midR.x, midR.y, midR.w, midR.h, RGBf{0.05f, 0.08f, 0.14f}, 0.95f);
    r.drawRectOutline2D(midR.x, midR.y, midR.w, midR.h, RGBf{0.26f, 0.34f, 0.50f}, 0.8f, 1.0f);
    r.drawText2D(curVal, midR.x + midR.w * 0.5f, midR.y + 6, 12, RGBf{0.96f, 0.98f, 1.0f}, 1.0f, false, 1);
    r.drawRect2D(nextR.x, nextR.y, nextR.w, nextR.h, RGBf{0.12f, 0.16f, 0.28f}, 0.95f);
    r.drawText2D(">", nextR.x + 14, nextR.y + 5, 13, RGBf{1, 1, 1}, 1.0f, true, 1);

    clickTargets_.push_back({prevR, [this, &idx, count]() {
      idx = (idx - 1 + count) % count;
      syncJoinFromIndices();
    }});
    auto adv = [this, &idx, count]() {
      idx = (idx + 1) % count;
      syncJoinFromIndices();
    };
    clickTargets_.push_back({midR, adv});
    clickTargets_.push_back({nextR, adv});
  };

  constexpr int nChar = sizeof(kCharTypes) / sizeof(kCharTypes[0]);
  constexpr int nOut = sizeof(kOutfits) / sizeof(kOutfits[0]);
  constexpr int nHair = sizeof(kHairs) / sizeof(kHairs[0]);
  constexpr int nAcc = sizeof(kAccessories) / sizeof(kAccessories[0]);
  constexpr int nVeh = sizeof(kVehicles) / sizeof(kVehicles[0]);

  drawSelector("Character Type (Male/Female/Kid)", findLabel(kCharTypes, nChar, charTypeIdx_), charTypeIdx_, nChar, formX, fy, halfW);
  drawSelector("Outfit / Service Role", findLabel(kOutfits, nOut, outfitIdx_), outfitIdx_, nOut, formX + halfW + 14, fy, halfW);
  fy += 58;

  drawSelector("Hairstyle", findLabel(kHairs, nHair, hairIdx_), hairIdx_, nHair, formX, fy, halfW);
  drawSelector("Accessory / Headgear", findLabel(kAccessories, nAcc, accIdx_), accIdx_, nAcc, formX + halfW + 14, fy, halfW);
  fy += 58;

  // Swatches: Hair Color & Accent Color
  auto drawSwatches = [&](const char* label, const char* const* colors, int count, int& selIdx, float x, float y) {
    r.drawText2D(label, x, y, 11, RGBf{0.70f, 0.80f, 0.94f}, 1.0f, true);
    float sx = x;
    float sy = y + 20;
    for (int i = 0; i < count; ++i) {
      HitRect sr{sx, sy, 24, 24};
      r.drawRect2D(sr.x, sr.y, sr.w, sr.h, Renderer3D::hexToRgb(colors[i]), 1.0f);
      if (i == selIdx) {
        r.drawRectOutline2D(sr.x - 2, sr.y - 2, sr.w + 4, sr.h + 4, RGBf{1, 1, 1}, 1.0f, 2.0f);
      }
      clickTargets_.push_back({sr, [this, &selIdx, i]() {
        selIdx = i;
        syncJoinFromIndices();
      }});
      sx += 30;
    }
  };

  constexpr int nHairCol = sizeof(kHairColors) / sizeof(kHairColors[0]);
  constexpr int nAccCol = sizeof(kAccentColors) / sizeof(kAccentColors[0]);
  drawSwatches("Hair Color", kHairColors, nHairCol, hairColIdx_, formX, fy);
  drawSwatches("Accent / Neon", kAccentColors, nAccCol, accColIdx_, formX + halfW + 14, fy);
  fy += 56;

  drawSelector("Starting Vehicle", findLabel(kVehicles, nVeh, vehicleIdx_), vehicleIdx_, nVeh, formX, fy, formW);
  fy += 60;

  // Enter Button
  HitRect enterBtn{formX, cardY + cardH - 64, formW, 40};
  RGBf btnCol = Renderer3D::hexToRgb(joinProfile.accentColor);
  r.drawRect2D(enterBtn.x, enterBtn.y, enterBtn.w, enterBtn.h, btnCol, 0.92f);
  r.drawText2D("Enter YoruMachi 3D World", enterBtn.x + enterBtn.w * 0.5f, enterBtn.y + 10, 15,
               RGBf{0.04f, 0.05f, 0.10f}, 1.0f, true, 1);
  clickTargets_.push_back({enterBtn, [this]() {
    if (joinProfile.name.empty()) joinProfile.name = "Traveler";
    if (gActiveCb && gActiveCb->onJoin) gActiveCb->onJoin(joinProfile);
  }});

  r.drawText2D("Live 3D Preview", pvX + pvW * 0.5f, pvY + pvH + 8, 12, RGBf{0.70f, 0.82f, 0.96f}, 0.9f, true, 1);
  r.end2DOverlay();

  // Render 3D Rotating Avatar Preview inside pvX, pvY, pvW, pvH
  int vpX = static_cast<int>(pvX + 2);
  int vpW = std::max(10, static_cast<int>(pvW - 4));
  int vpH = std::max(10, static_cast<int>(pvH - 4));
  int vpY = std::max(0, winH - static_cast<int>(pvY + pvH - 2));

  glEnable(GL_SCISSOR_TEST);
  glScissor(vpX, vpY, vpW, vpH);
  glClear(GL_DEPTH_BUFFER_BIT);
  glDisable(GL_SCISSOR_TEST);

  r.beginFrame3D(vpX, vpY, vpW, vpH, winW, winH, 0.0f, 64.0f, 165.0f, 0.0f, 34.0f, 0.0f, 36.0f, themeName, false);
  r.drawPedestal(joinProfile.accentColor);

  ClientEntity preview;
  preview.id = "preview";
  preview.name = joinProfile.name;
  preview.gender = joinProfile.gender;
  preview.ageGroup = joinProfile.ageGroup;
  preview.outfit = joinProfile.outfit;
  preview.hairStyle = joinProfile.hairStyle;
  preview.hairColor = joinProfile.hairColor;
  preview.accentColor = joinProfile.accentColor;
  preview.accessory = joinProfile.accessory;
  preview.vehicle = currentVehicle();
  preview.moving = true;
  preview.x = 0;
  preview.y = 0;
  r.drawCharacter(preview, timeSec, false, false, true, 0.0f, true, timeSec * 0.9f, true);
}

void HudUI::drawMinimap(Renderer3D& r, float x, float y, float w, float h,
                        const std::unordered_map<std::string, ClientEntity>& players,
                        const std::unordered_map<std::string, ClientEntity>& npcs,
                        float camX, float camZ, float camZoom, int winW, int winH) {
  const auto& wd = WorldData::instance();
  r.drawRect2D(x, y, w, h, RGBf{0.04f, 0.06f, 0.11f}, 0.90f);
  r.drawRectOutline2D(x, y, w, h, RGBf{0.34f, 0.64f, 0.92f}, 0.72f, 1.3f);

  float sx = w / static_cast<float>(WorldData::WORLD_WIDTH);
  float sy = h / static_cast<float>(WorldData::WORLD_HEIGHT);

  // Streets
  for (const auto& s : wd.streets()) {
    RGBf col = s.isMain ? RGBf{0.26f, 0.30f, 0.42f} : RGBf{0.18f, 0.21f, 0.30f};
    r.drawRect2D(x + static_cast<float>(s.x) * sx, y + static_cast<float>(s.y) * sy,
                 std::max(1.5f, static_cast<float>(s.w) * sx),
                 std::max(1.5f, static_cast<float>(s.h) * sy), col, 0.95f);
  }

  // Playgrounds
  for (const auto& pg : wd.playgrounds()) {
    r.drawRect2D(x + static_cast<float>(pg.x) * sx, y + static_cast<float>(pg.y) * sy,
                 std::max(2.0f, static_cast<float>(pg.w) * sx),
                 std::max(2.0f, static_cast<float>(pg.h) * sy), RGBf{0.16f, 0.56f, 0.34f}, 0.85f);
  }

  // Buildings
  for (const auto& b : wd.buildings()) {
    RGBf bc = Renderer3D::hexToRgb(b.accent);
    if (b.type == "pond") bc = {0.16f, 0.50f, 0.85f};
    else if (b.type == "shrine") bc = {0.86f, 0.26f, 0.26f};
    else if (b.type == "school") bc = {0.20f, 0.76f, 0.72f};
    else if (b.type == "market") bc = {0.95f, 0.68f, 0.22f};
    r.drawRect2D(x + static_cast<float>(b.x) * sx, y + static_cast<float>(b.y) * sy,
                 std::max(1.5f, static_cast<float>(b.w) * sx),
                 std::max(1.5f, static_cast<float>(b.h) * sy), bc, 0.78f);
  }

  // NPCs / Bots
  for (const auto& [id, n] : npcs) {
    RGBf dc{0.62f, 0.68f, 0.78f};
    if (n.botGroup == "police" || n.roleType == "police") dc = {0.25f, 0.60f, 1.0f};
    else if (n.botGroup == "worker") dc = {0.96f, 0.75f, 0.22f};
    else if (n.botGroup == "shopkeeper" || n.botGroup == "market") dc = {0.24f, 0.86f, 0.52f};
    else if (n.botGroup == "service") dc = {0.98f, 0.38f, 0.68f};
    r.drawRect2D(x + static_cast<float>(n.x) * sx - 1.0f, y + static_cast<float>(n.y) * sy - 1.0f, 2.2f, 2.2f, dc, 0.88f);
  }

  // Players
  for (const auto& [id, p] : players) {
    bool isSelf = (id == selfId);
    r.drawCircle2D(x + static_cast<float>(p.x) * sx, y + static_cast<float>(p.y) * sy,
                   isSelf ? 4.0f : 2.8f,
                   isSelf ? RGBf{1.0f, 0.90f, 0.25f} : RGBf{0.96f, 0.45f, 0.82f}, 1.0f);
  }

  // Camera footprint box
  float viewW = (static_cast<float>(winW) / std::max(0.4f, camZoom)) * sx;
  float viewH = (static_cast<float>(winH) / std::max(0.4f, camZoom)) * sy;
  r.drawRectOutline2D(x + camX * sx - viewW * 0.5f, y + camZ * sy - viewH * 0.5f, viewW, viewH,
                      RGBf{1, 1, 1}, 0.55f, 1.0f);

  // Note: Minimap click-to-walk is handled directly in handleClick using minimap bounds.
  r.drawText2D("MAP (click to walk)", x + 6, y + h - 15, 10, RGBf{0.75f, 0.86f, 0.98f}, 0.85f);
}

void HudUI::drawHUD(Renderer3D& r, int winW, int winH, float timeSec, int64_t nowMs,
                    const std::unordered_map<std::string, ClientEntity>& players,
                    const std::unordered_map<std::string, ClientEntity>& npcs,
                    float camX, float camZ, float camZoom) {
  clickTargets_.clear();

  if (!joined) {
    drawJoinOverlay(r, winW, winH, timeSec);
    return;
  }

  const auto& wd = WorldData::instance();
  r.begin2DOverlay(winW, winH);

  auto selfIt = players.find(selfId);
  double px = (selfIt != players.end()) ? selfIt->second.x : camX;
  double py = (selfIt != players.end()) ? selfIt->second.y : camZ;
  const Zone& zone = wd.getZoneAt(px, py);
  TrafficState traffic = wd.getTrafficState(nowMs);

  // 1. Top-Left District Badge
  {
    float x = 14, y = 14, w = 236, h = 54;
    r.drawRect2D(x, y, w, h, RGBf{0.06f, 0.09f, 0.16f}, 0.86f);
    r.drawRectOutline2D(x, y, w, h, RGBf{0.32f, 0.65f, 0.95f}, 0.60f, 1.2f);
    r.drawText2D(zone.name, x + 12, y + 7, 15, RGBf{0.96f, 0.98f, 1.0f}, 1.0f, true);
    char sub[96];
    std::snprintf(sub, sizeof(sub), "%s  |  (%d, %d)", zone.jp.c_str(), static_cast<int>(px), static_cast<int>(py));
    r.drawText2D(sub, x + 12, y + 29, 11, RGBf{0.62f, 0.80f, 0.96f}, 0.95f);
  }

  // 2. Top-Center Traffic & Civic Pill
  float centerPillY = 14.0f;
  float centerPillW = 412.0f;
  float centerPillX = std::max(260.0f, (winW - centerPillW) * 0.5f);
  {
    float h = 44.0f;
    r.drawRect2D(centerPillX, centerPillY, centerPillW, h, RGBf{0.06f, 0.09f, 0.16f}, 0.88f);
    RGBf civicCol = (civicScore >= 80) ? RGBf{0.25f, 0.88f, 0.56f}
                                       : (civicScore >= 50 ? RGBf{0.98f, 0.76f, 0.22f} : RGBf{0.96f, 0.30f, 0.34f});
    r.drawRectOutline2D(centerPillX, centerPillY, centerPillW, h, civicCol, 0.70f, 1.3f);

    r.drawCircle2D(centerPillX + 18, centerPillY + 22, 6, signalColorRgb(traffic.ns), 1.0f);
    r.drawText2D("N/S", centerPillX + 28, centerPillY + 14, 11, RGBf{0.85f, 0.90f, 0.98f}, 1.0f, true);
    r.drawCircle2D(centerPillX + 68, centerPillY + 22, 6, signalColorRgb(traffic.ew), 1.0f);
    r.drawText2D("E/W", centerPillX + 78, centerPillY + 14, 11, RGBf{0.85f, 0.90f, 0.98f}, 1.0f, true);
    char rem[16];
    std::snprintf(rem, sizeof(rem), "%ds", traffic.phaseRemaining);
    r.drawText2D(rem, centerPillX + 112, centerPillY + 14, 11, RGBf{0.98f, 0.88f, 0.48f}, 1.0f, true);

    char cv[32];
    std::snprintf(cv, sizeof(cv), "Civic: %d", civicScore);
    r.drawText2D(cv, centerPillX + 148, centerPillY + 13, 13, civicCol, 1.0f, true);

    HitRect rulesBtn{centerPillX + 232, centerPillY + 8, 76, 28};
    r.drawRect2D(rulesBtn.x, rulesBtn.y, rulesBtn.w, rulesBtn.h,
                 rulesOpen ? RGBf{0.28f, 0.45f, 0.82f} : RGBf{0.12f, 0.17f, 0.28f}, 0.95f);
    r.drawText2D("Rules", rulesBtn.x + rulesBtn.w * 0.5f, rulesBtn.y + 6, 12, RGBf{1, 1, 1}, 1.0f, true, 1);
    clickTargets_.push_back({rulesBtn, [this]() {
      rulesOpen = !rulesOpen;
      if (rulesOpen) citizensOpen = false;
      vehicleMenuOpen = false;
      districtMenuOpen = false;
    }});

    HitRect citBtn{centerPillX + 314, centerPillY + 8, 88, 28};
    r.drawRect2D(citBtn.x, citBtn.y, citBtn.w, citBtn.h,
                 citizensOpen ? RGBf{0.28f, 0.45f, 0.82f} : RGBf{0.12f, 0.17f, 0.28f}, 0.95f);
    char citTxt[32];
    std::snprintf(citTxt, sizeof(citTxt), "City (%zu)", players.size() + npcs.size());
    r.drawText2D(citTxt, citBtn.x + citBtn.w * 0.5f, citBtn.y + 6, 12, RGBf{1, 1, 1}, 1.0f, true, 1);
    clickTargets_.push_back({citBtn, [this]() {
      citizensOpen = !citizensOpen;
      if (citizensOpen) rulesOpen = false;
      vehicleMenuOpen = false;
      districtMenuOpen = false;
    }});
  }

  // 3. Top-Right Controls
  float rightX = static_cast<float>(winW) - 14.0f;
  float topY = 14.0f;
  {
    // Sound Button
    HitRect sfxBtn{rightX - 64, topY, 64, 36};
    r.drawRect2D(sfxBtn.x, sfxBtn.y, sfxBtn.w, sfxBtn.h,
                 soundEnabled ? RGBf{0.12f, 0.36f, 0.28f} : RGBf{0.08f, 0.11f, 0.18f}, 0.88f);
    r.drawRectOutline2D(sfxBtn.x, sfxBtn.y, sfxBtn.w, sfxBtn.h, RGBf{0.38f, 0.72f, 0.92f}, 0.6f, 1.0f);
    r.drawText2D(soundEnabled ? "SFX On" : "Muted", sfxBtn.x + 32, sfxBtn.y + 10, 11, RGBf{1, 1, 1}, 1.0f, true, 1);
    clickTargets_.push_back({sfxBtn, []() {
      if (gActiveCb && gActiveCb->onToggleSound) gActiveCb->onToggleSound();
    }});

    // Theme Button
    HitRect thmBtn{sfxBtn.x - 82, topY, 74, 36};
    r.drawRect2D(thmBtn.x, thmBtn.y, thmBtn.w, thmBtn.h, RGBf{0.09f, 0.12f, 0.20f}, 0.88f);
    r.drawRectOutline2D(thmBtn.x, thmBtn.y, thmBtn.w, thmBtn.h, RGBf{0.62f, 0.48f, 0.94f}, 0.6f, 1.0f);
    r.drawText2D(themeLabel(themeName), thmBtn.x + 37, thmBtn.y + 10, 11, RGBf{1, 1, 1}, 1.0f, true, 1);
    clickTargets_.push_back({thmBtn, []() {
      if (gActiveCb && gActiveCb->onToggleTheme) gActiveCb->onToggleTheme();
    }});

    // Travel Dropdown Button
    HitRect distBtn{thmBtn.x - 98, topY, 90, 36};
    r.drawRect2D(distBtn.x, distBtn.y, distBtn.w, distBtn.h,
                 districtMenuOpen ? RGBf{0.22f, 0.34f, 0.60f} : RGBf{0.09f, 0.12f, 0.20f}, 0.88f);
    r.drawRectOutline2D(distBtn.x, distBtn.y, distBtn.w, distBtn.h, RGBf{0.34f, 0.78f, 0.68f}, 0.6f, 1.0f);
    r.drawText2D("Travel v", distBtn.x + 45, distBtn.y + 10, 11, RGBf{1, 1, 1}, 1.0f, true, 1);
    clickTargets_.push_back({distBtn, [this]() {
      districtMenuOpen = !districtMenuOpen;
      if (districtMenuOpen) vehicleMenuOpen = false;
    }});

    // Vehicle Dropdown Button
    constexpr int nVeh = sizeof(kVehicles) / sizeof(kVehicles[0]);
    HitRect vehBtn{distBtn.x - 116, topY, 108, 36};
    r.drawRect2D(vehBtn.x, vehBtn.y, vehBtn.w, vehBtn.h,
                 vehicleMenuOpen ? RGBf{0.22f, 0.34f, 0.60f} : RGBf{0.09f, 0.12f, 0.20f}, 0.88f);
    r.drawRectOutline2D(vehBtn.x, vehBtn.y, vehBtn.w, vehBtn.h, RGBf{0.96f, 0.62f, 0.26f}, 0.7f, 1.0f);
    r.drawText2D(findLabel(kVehicles, nVeh, vehicleIdx_) + " v", vehBtn.x + 54, vehBtn.y + 10, 11,
                 RGBf{1, 1, 1}, 1.0f, true, 1);
    clickTargets_.push_back({vehBtn, [this]() {
      vehicleMenuOpen = !vehicleMenuOpen;
      if (vehicleMenuOpen) districtMenuOpen = false;
    }});

    if (vehicleMenuOpen) {
      float mx = vehBtn.x;
      float my = vehBtn.y + 40;
      float mw = 148;
      float mh = nVeh * 30.0f + 8.0f;
      r.drawRect2D(mx, my, mw, mh, RGBf{0.06f, 0.08f, 0.14f}, 0.96f);
      r.drawRectOutline2D(mx, my, mw, mh, RGBf{0.96f, 0.62f, 0.26f}, 0.8f, 1.2f);
      for (int i = 0; i < nVeh; ++i) {
        HitRect itemR{mx + 4, my + 4 + i * 30.0f, mw - 8, 28};
        if (i == vehicleIdx_) r.drawRect2D(itemR.x, itemR.y, itemR.w, itemR.h, RGBf{0.24f, 0.36f, 0.62f}, 0.9f);
        r.drawText2D(kVehicles[i].label, itemR.x + 10, itemR.y + 6, 12, RGBf{1, 1, 1}, 1.0f);
        clickTargets_.push_back({itemR, [this, i]() {
          vehicleIdx_ = i;
          vehicleMenuOpen = false;
          if (gActiveCb && gActiveCb->onVehicleChanged) gActiveCb->onVehicleChanged(kVehicles[i].id);
        }});
      }
    }

    if (districtMenuOpen) {
      const auto& zs = wd.zones();
      float mx = distBtn.x - 40;
      float my = distBtn.y + 40;
      float mw = 190;
      float mh = static_cast<float>(zs.size()) * 28.0f + 8.0f;
      r.drawRect2D(mx, my, mw, mh, RGBf{0.06f, 0.08f, 0.14f}, 0.96f);
      r.drawRectOutline2D(mx, my, mw, mh, RGBf{0.34f, 0.78f, 0.68f}, 0.8f, 1.2f);
      for (size_t i = 0; i < zs.size(); ++i) {
        HitRect itemR{mx + 4, my + 4 + static_cast<float>(i) * 28.0f, mw - 8, 26};
        r.drawText2D(zs[i].name, itemR.x + 10, itemR.y + 5, 11, RGBf{0.95f, 0.98f, 1.0f}, 1.0f);
        std::string zid = zs[i].id;
        clickTargets_.push_back({itemR, [this, zid]() {
          districtMenuOpen = false;
          if (gActiveCb && gActiveCb->onTeleport) gActiveCb->onTeleport(zid);
        }});
      }
    }
  }

  // 4. Rules Drawer
  if (rulesOpen) {
    float dx = centerPillX;
    float dy = 66.0f;
    float dw = 420.0f;
    const auto& rules = wd.cityRules();
    float dh = 48.0f + static_cast<float>(rules.size()) * 58.0f;
    r.drawRect2D(dx, dy, dw, dh, RGBf{0.05f, 0.08f, 0.14f}, 0.94f);
    r.drawRectOutline2D(dx, dy, dw, dh, RGBf{0.35f, 0.68f, 0.96f}, 0.85f, 1.4f);
    r.drawText2D("Municipal Rules & Civic Conduct", dx + 14, dy + 12, 14, RGBf{1, 1, 1}, 1.0f, true);
    HitRect closeR{dx + dw - 30, dy + 10, 20, 20};
    r.drawText2D("X", closeR.x + 10, closeR.y + 2, 13, RGBf{0.9f, 0.5f, 0.5f}, 1.0f, true, 1);
    clickTargets_.push_back({closeR, [this]() { rulesOpen = false; }});

    float ry = dy + 42.0f;
    for (const auto& rule : rules) {
      r.drawRect2D(dx + 12, ry, dw - 24, 50, RGBf{0.09f, 0.13f, 0.22f}, 0.90f);
      char hdr[96];
      std::snprintf(hdr, sizeof(hdr), "%s  (%d pts)", rule.title.c_str(), rule.penalty);
      r.drawText2D(hdr, dx + 20, ry + 6, 12,
                   rule.penalty < 0 ? RGBf{0.98f, 0.62f, 0.52f} : RGBf{0.42f, 0.92f, 0.68f}, 1.0f, true);
      r.drawText2D(rule.description, dx + 20, ry + 26, 11, RGBf{0.78f, 0.86f, 0.95f}, 0.95f, false, 0,
                   static_cast<int>(dw - 40));
      ry += 56.0f;
    }
  }

  // 5. Citizens & Services Drawer
  if (citizensOpen) {
    float dx = centerPillX;
    float dy = 66.0f;
    float dw = 420.0f;
    std::vector<const ClientEntity*> featured;
    int cntPolice = 0, cntWorker = 0, cntShop = 0, cntCiv = 0;
    for (const auto& [id, p] : players) featured.push_back(&p);
    for (const auto& [id, n] : npcs) {
      if (n.botGroup == "service") featured.push_back(&n);
      if (n.botGroup == "police") cntPolice++;
      else if (n.botGroup == "worker") cntWorker++;
      else if (n.botGroup == "shopkeeper" || n.botGroup == "market") cntShop++;
      else if (n.botGroup == "civilian") cntCiv++;
    }
    int maxShow = std::min(static_cast<int>(featured.size()), 9);
    float dh = 84.0f + maxShow * 34.0f;
    r.drawRect2D(dx, dy, dw, dh, RGBf{0.05f, 0.08f, 0.14f}, 0.94f);
    r.drawRectOutline2D(dx, dy, dw, dh, RGBf{0.35f, 0.68f, 0.96f}, 0.85f, 1.4f);
    r.drawText2D("Online Citizens & Municipal Services", dx + 14, dy + 12, 14, RGBf{1, 1, 1}, 1.0f, true);

    char counts[128];
    std::snprintf(counts, sizeof(counts), "Bots: %d Police | %d Workers | %d Shops | %d Civilians",
                  cntPolice, cntWorker, cntShop, cntCiv);
    r.drawText2D(counts, dx + 14, dy + 34, 11, RGBf{0.62f, 0.86f, 0.96f}, 0.95f);

    HitRect closeR{dx + dw - 30, dy + 10, 20, 20};
    r.drawText2D("X", closeR.x + 10, closeR.y + 2, 13, RGBf{0.9f, 0.5f, 0.5f}, 1.0f, true, 1);
    clickTargets_.push_back({closeR, [this]() { citizensOpen = false; }});

    float ry = dy + 58.0f;
    for (int i = 0; i < maxShow; ++i) {
      const ClientEntity* ce = featured[i];
      r.drawRect2D(dx + 12, ry, dw - 24, 30, RGBf{0.09f, 0.13f, 0.22f}, 0.90f);
      std::string b = roleBadgeText(*ce);
      std::string lbl = ce->name + (b.empty() ? "" : (" [" + b + "]"));
      r.drawText2D(lbl, dx + 20, ry + 7, 12, RGBf{1, 1, 1}, 1.0f);

      HitRect goBtn{dx + dw - 86, ry + 4, 64, 22};
      r.drawRect2D(goBtn.x, goBtn.y, goBtn.w, goBtn.h, RGBf{0.18f, 0.36f, 0.64f}, 0.95f);
      r.drawText2D("Go To", goBtn.x + 32, goBtn.y + 4, 11, RGBf{1, 1, 1}, 1.0f, true, 1);
      double tx = ce->x, ty = ce->y;
      std::string tid = ce->id;
      clickTargets_.push_back({goBtn, [this, tx, ty, tid]() {
        selectedPlayerId = tid;
        citizensOpen = false;
        if (gActiveCb && gActiveCb->onSelectPlayer) gActiveCb->onSelectPlayer(tid);
        if (gActiveCb && gActiveCb->onWalkTo) gActiveCb->onWalkTo(tx, ty);
      }});
      ry += 34.0f;
    }
  }

  // 6. Selected Player / Citizen Quick Card
  if (!selectedPlayerId.empty()) {
    const ClientEntity* sel = nullptr;
    auto pit = players.find(selectedPlayerId);
    if (pit != players.end()) sel = &pit->second;
    else {
      auto nit = npcs.find(selectedPlayerId);
      if (nit != npcs.end()) sel = &nit->second;
    }
    if (sel) {
      float cx = 14, cy = 80, cw = 248, ch = 122;
      r.drawRect2D(cx, cy, cw, ch, RGBf{0.06f, 0.09f, 0.16f}, 0.92f);
      r.drawRectOutline2D(cx, cy, cw, ch, Renderer3D::hexToRgb(sel->accentColor), 0.9f, 1.4f);
      r.drawText2D(sel->name, cx + 12, cy + 10, 14, RGBf{1, 1, 1}, 1.0f, true);
      std::string roleLine = (sel->role.empty() ? "Citizen" : sel->role) + "  |  " + sel->gender + " " + sel->ageGroup;
      r.drawText2D(roleLine, cx + 12, cy + 32, 11, RGBf{0.66f, 0.84f, 0.98f}, 1.0f);
      r.drawText2D(sel->status.empty() ? sel->sellItem : sel->status, cx + 12, cy + 52, 11,
                   RGBf{0.82f, 0.88f, 0.96f}, 0.92f, false, 0, static_cast<int>(cw - 24));

      HitRect closeCard{cx + cw - 24, cy + 8, 18, 18};
      r.drawText2D("X", closeCard.x + 9, closeCard.y, 12, RGBf{0.9f, 0.5f, 0.5f}, 1.0f, true, 1);
      clickTargets_.push_back({closeCard, [this]() { selectedPlayerId.clear(); }});

      if (!sel->isNpc && sel->id != selfId) {
        HitRect wBtn{cx + 12, cy + 86, 98, 24};
        r.drawRect2D(wBtn.x, wBtn.y, wBtn.w, wBtn.h, RGBf{0.34f, 0.20f, 0.56f}, 0.95f);
        r.drawText2D("Whisper", wBtn.x + 49, wBtn.y + 4, 11, RGBf{1, 1, 1}, 1.0f, true, 1);
        std::string wid = sel->id, wname = sel->name;
        clickTargets_.push_back({wBtn, [this, wid, wname]() {
          activeChannel = "whisper";
          whisperTargetId = wid;
          whisperTargetName = wname;
          activeInput = 3;
        }});
      }
      HitRect gBtn{cx + 120, cy + 86, 98, 24};
      r.drawRect2D(gBtn.x, gBtn.y, gBtn.w, gBtn.h, RGBf{0.18f, 0.36f, 0.64f}, 0.95f);
      r.drawText2D("Walk To", gBtn.x + 49, gBtn.y + 4, 11, RGBf{1, 1, 1}, 1.0f, true, 1);
      double gx = sel->x, gy = sel->y;
      clickTargets_.push_back({gBtn, [gx, gy]() {
        if (gActiveCb && gActiveCb->onWalkTo) gActiveCb->onWalkTo(gx, gy);
      }});
    }
  }

  // 7. Rule / Civic Toast
  if (!toastText.empty() && nowMs < toastExpiresAtMs) {
    TextTexture tt = r.getTextTexture(toastText, 13, RGBf{1, 1, 1}, true);
    float tw = std::min(static_cast<float>(winW - 80), static_cast<float>(tt.w) + 32.0f);
    float tx = (winW - tw) * 0.5f;
    float ty = 66.0f;
    RGBf bg = toastIsViolation ? RGBf{0.42f, 0.10f, 0.14f} : RGBf{0.08f, 0.26f, 0.24f};
    RGBf bd = toastIsViolation ? RGBf{0.98f, 0.34f, 0.38f} : RGBf{0.28f, 0.88f, 0.65f};
    r.drawRect2D(tx, ty, tw, 32, bg, 0.94f);
    r.drawRectOutline2D(tx, ty, tw, 32, bd, 0.95f, 1.5f);
    r.drawText2D(toastText, winW * 0.5f, ty + 7, 13, RGBf{1, 1, 1}, 1.0f, true, 1);
  }

  // 8. Bottom-Left Chat Box
  {
    float cw = std::min(370.0f, winW * 0.34f);
    float ch = 220.0f;
    float cx = 14.0f;
    float cy = static_cast<float>(winH) - ch - 14.0f;
    r.drawRect2D(cx, cy, cw, ch, RGBf{0.05f, 0.08f, 0.14f}, 0.86f);
    r.drawRectOutline2D(cx, cy, cw, ch, RGBf{0.28f, 0.42f, 0.66f}, 0.65f, 1.2f);

    // Channel tabs
    const char* chIds[3] = {"nearby", "all", "whisper"};
    const char* chLbl[3] = {"Nearby", "District", "Whisper"};
    for (int i = 0; i < 3; ++i) {
      HitRect tab{cx + 8 + i * 76.0f, cy + 6, 70, 22};
      bool act = (activeChannel == chIds[i]);
      r.drawRect2D(tab.x, tab.y, tab.w, tab.h, act ? RGBf{0.24f, 0.40f, 0.72f} : RGBf{0.10f, 0.14f, 0.22f}, 0.95f);
      r.drawText2D(chLbl[i], tab.x + 35, tab.y + 4, 11, RGBf{1, 1, 1}, 1.0f, act, 1);
      std::string cid = chIds[i];
      clickTargets_.push_back({tab, [this, cid]() { activeChannel = cid; }});
    }
    if (activeChannel == "whisper" && !whisperTargetName.empty()) {
      r.drawText2D("@" + whisperTargetName, cx + 242, cy + 9, 11, RGBf{0.82f, 0.62f, 1.0f}, 1.0f, true);
    }

    // Chat messages (last 6 lines from bottom up)
    float msgY = cy + ch - 46.0f;
    int shown = 0;
    for (auto it = chatLog.rbegin(); it != chatLog.rend() && shown < 7 && msgY > cy + 32.0f; ++it) {
      std::string line;
      RGBf col{0.92f, 0.95f, 0.99f};
      if (it->isSystem) {
        line = "* " + it->text;
        col = RGBf{0.62f, 0.86f, 0.98f};
      } else if (it->channel == "whisper") {
        line = "[W " + it->senderName + "->" + it->targetName + "] " + it->text;
        col = RGBf{0.90f, 0.72f, 1.0f};
      } else {
        line = it->senderName + ": " + it->text;
      }
      r.drawText2D(line, cx + 10, msgY - 16, 11, col, 0.95f, false, 0, static_cast<int>(cw - 20));
      msgY -= 20.0f;
      ++shown;
    }

    // Input bar
    HitRect inp{cx + 8, cy + ch - 34, cw - 72, 26};
    bool focused = (activeInput == 3);
    r.drawRect2D(inp.x, inp.y, inp.w, inp.h, RGBf{0.03f, 0.05f, 0.09f}, 0.96f);
    r.drawRectOutline2D(inp.x, inp.y, inp.w, inp.h,
                       focused ? RGBf{0.96f, 0.45f, 0.72f} : RGBf{0.26f, 0.34f, 0.50f}, 0.9f, focused ? 1.5f : 1.0f);
    std::string inpDisp = chatInputText.empty() && !focused
                              ? "Press Enter to chat (/w @name msg)..."
                              : (chatInputText + ((focused && static_cast<int>(timeSec * 2.0f) % 2 == 0) ? "|" : ""));
    r.drawText2D(inpDisp, inp.x + 8, inp.y + 5, 11,
                 chatInputText.empty() && !focused ? RGBf{0.50f, 0.58f, 0.72f} : RGBf{1, 1, 1}, 1.0f);
    clickTargets_.push_back({inp, [this]() { activeInput = 3; }});

    HitRect sendBtn{cx + cw - 58, cy + ch - 34, 50, 26};
    r.drawRect2D(sendBtn.x, sendBtn.y, sendBtn.w, sendBtn.h, RGBf{0.24f, 0.46f, 0.86f}, 0.95f);
    r.drawText2D("Send", sendBtn.x + 25, sendBtn.y + 5, 11, RGBf{1, 1, 1}, 1.0f, true, 1);
    clickTargets_.push_back({sendBtn, [this]() {
      if (!chatInputText.empty() && gActiveCb && gActiveCb->onSendChat) {
        gActiveCb->onSendChat(activeChannel, whisperTargetId, chatInputText);
        chatInputText.clear();
        if (gActiveCb->onTypingChanged) gActiveCb->onTypingChanged(false);
      }
    }});
  }

  // 9. Bottom-Center Emote Bar
  if (winW > 760) {
    constexpr int nEm = sizeof(kEmotes) / sizeof(kEmotes[0]);
    float bw = 54.0f;
    float totalW = nEm * (bw + 4.0f) + 8.0f;
    float bx = (winW - totalW) * 0.5f;
    if (bx > 390.0f && bx + totalW < winW - 245.0f) {
      float by = static_cast<float>(winH) - 46.0f;
      r.drawRect2D(bx, by, totalW, 34, RGBf{0.05f, 0.08f, 0.14f}, 0.86f);
      for (int i = 0; i < nEm; ++i) {
        HitRect er{bx + 6 + i * (bw + 4.0f), by + 4, bw, 26};
        r.drawRect2D(er.x, er.y, er.w, er.h, RGBf{0.12f, 0.16f, 0.28f}, 0.92f);
        r.drawText2D(kEmotes[i].label, er.x + bw * 0.5f, er.y + 5, 11, RGBf{0.96f, 0.98f, 1.0f}, 1.0f, false, 1);
        std::string eid = kEmotes[i].id;
        clickTargets_.push_back({er, [eid]() {
          if (gActiveCb && gActiveCb->onEmote) gActiveCb->onEmote(eid);
        }});
      }
    }
  }

  // 10. Bottom-Right Minimap
  {
    float mw = 224.0f;
    float mh = 182.0f;
    float mx = static_cast<float>(winW) - mw - 14.0f;
    float my = static_cast<float>(winH) - mh - 14.0f;
    drawMinimap(r, mx, my, mw, mh, players, npcs, camX, camZ, camZoom, winW, winH);
  }

  r.end2DOverlay();
}

bool HudUI::handleClick(float mx, float my, int winW, int winH,
                        const std::unordered_map<std::string, ClientEntity>& players,
                        const std::unordered_map<std::string, ClientEntity>& npcs,
                        const HudCallbacks& cb) {
  (void)players;
  (void)npcs;

  // Check recorded UI click targets in reverse draw order (topmost first)
  gActiveCb = &cb;
  for (auto it = clickTargets_.rbegin(); it != clickTargets_.rend(); ++it) {
    if (it->rect.contains(mx, my)) {
      it->action();
      gActiveCb = nullptr;
      return true;
    }
  }
  gActiveCb = nullptr;

  if (!joined) {
    return true; // Modal overlay eats remaining clicks
  }

  // Check Minimap click-to-walk
  float mw = 224.0f;
  float mh = 182.0f;
  float mmX = static_cast<float>(winW) - mw - 14.0f;
  float mmY = static_cast<float>(winH) - mh - 14.0f;
  if (mx >= mmX && mx <= mmX + mw && my >= mmY && my <= mmY + mh) {
    double wx = ((mx - mmX) / mw) * WorldData::WORLD_WIDTH;
    double wy = ((my - mmY) / mh) * WorldData::WORLD_HEIGHT;
    if (cb.onWalkTo) cb.onWalkTo(wx, wy);
    return true;
  }

  // Clicking on the 3D world defocuses chat input
  if (activeInput == 3) {
    activeInput = 0;
    if (cb.onTypingChanged) cb.onTypingChanged(false);
  }
  vehicleMenuOpen = false;
  districtMenuOpen = false;
  return false;
}

bool HudUI::handleChar(uint32_t codepoint, const HudCallbacks& cb) {
  if (activeInput == 0) return false;
  if (codepoint < 32 || codepoint == 127) return false;

  if (!joined) {
    if (activeInput == 1 && joinProfile.name.size() < 20) {
      appendUtf8(joinProfile.name, codepoint);
      return true;
    }
    if (activeInput == 2 && joinProfile.status.size() < 36) {
      appendUtf8(joinProfile.status, codepoint);
      return true;
    }
    return false;
  }

  if (activeInput == 3 && chatInputText.size() < 160) {
    bool wasEmpty = chatInputText.empty();
    appendUtf8(chatInputText, codepoint);
    if (wasEmpty && cb.onTypingChanged) cb.onTypingChanged(true);
    return true;
  }
  return false;
}

bool HudUI::handleKeyDown(int vk, const HudCallbacks& cb) {
  if (!joined) {
    if (vk == VK_BACK) {
      if (activeInput == 1) popLastUtf8(joinProfile.name);
      else if (activeInput == 2) popLastUtf8(joinProfile.status);
      return true;
    }
    if (vk == VK_TAB) {
      activeInput = (activeInput == 1) ? 2 : 1;
      return true;
    }
    if (vk == VK_RETURN) {
      if (joinProfile.name.empty()) joinProfile.name = "Traveler";
      if (cb.onJoin) cb.onJoin(joinProfile);
      return true;
    }
    return true;
  }

  if (activeInput == 3) {
    if (vk == VK_BACK) {
      popLastUtf8(chatInputText);
      if (chatInputText.empty() && cb.onTypingChanged) cb.onTypingChanged(false);
      return true;
    }
    if (vk == VK_RETURN) {
      if (!chatInputText.empty() && cb.onSendChat) {
        cb.onSendChat(activeChannel, whisperTargetId, chatInputText);
        chatInputText.clear();
        if (cb.onTypingChanged) cb.onTypingChanged(false);
      }
      activeInput = 0;
      return true;
    }
    if (vk == VK_ESCAPE) {
      activeInput = 0;
      if (cb.onTypingChanged) cb.onTypingChanged(false);
      return true;
    }
    return true;
  }

  // World shortcuts when not typing in chat
  if (vk == VK_RETURN || vk == 'T') {
    activeInput = 3;
    return true;
  }
  if (vk == VK_ESCAPE) {
    rulesOpen = false;
    citizensOpen = false;
    vehicleMenuOpen = false;
    districtMenuOpen = false;
    selectedPlayerId.clear();
    return true;
  }
  if (vk >= '1' && vk <= '8') {
    int idx = vk - '1';
    if (cb.onEmote) cb.onEmote(kEmotes[idx].id);
    return true;
  }
  return false;
}

} // namespace yorumachi
