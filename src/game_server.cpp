#include "game_server.hpp"

#include <algorithm>
#include <cctype>
#include <chrono>
#include <cmath>
#include <random>
#include <unordered_set>

namespace yorumachi {

namespace {

int64_t nowEpochMs() {
  return std::chrono::duration_cast<std::chrono::milliseconds>(
    std::chrono::system_clock::now().time_since_epoch()
  ).count();
}

std::string toLowerAscii(std::string s) {
  for (char& c : s) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
  return s;
}

std::string sanitizeText(const std::string& val, size_t maxLen) {
  std::string out;
  for (unsigned char c : val) {
    if (c >= 0x20 && c != 0x7F) out.push_back(static_cast<char>(c));
  }
  size_t b = 0;
  while (b < out.size() && out[b] == ' ') ++b;
  size_t e = out.size();
  while (e > b && out[e - 1] == ' ') --e;
  out = out.substr(b, e - b);
  if (out.size() > maxLen) out.resize(maxLen);
  return out;
}

std::string sanitizeColor(const std::string& val, const std::string& fallback) {
  if (val.size() == 7 && val[0] == '#') {
    bool ok = true;
    for (size_t i = 1; i < 7; ++i) {
      if (!std::isxdigit(static_cast<unsigned char>(val[i]))) { ok = false; break; }
    }
    if (ok) return val;
  }
  return fallback;
}

double dist2D(double x1, double y1, double x2, double y2) {
  return std::hypot(x1 - x2, y1 - y2);
}

bool containsWordCaseInsensitive(const std::string& haystack, const std::vector<std::string>& words) {
  std::string lower = toLowerAscii(haystack);
  for (const auto& w : words) {
    size_t pos = lower.find(w);
    while (pos != std::string::npos) {
      bool leftOk = (pos == 0) || !std::isalnum(static_cast<unsigned char>(lower[pos - 1]));
      bool rightOk = (pos + w.size() >= lower.size()) || !std::isalnum(static_cast<unsigned char>(lower[pos + w.size()]));
      if (leftOk && rightOk) return true;
      pos = lower.find(w, pos + 1);
    }
  }
  return false;
}

const std::unordered_set<std::string> VALID_OUTFITS = {
  "hoodie", "seifuku", "yukata", "techwear", "cafe", "shrine", "chef",
  "police", "doctor", "vendor", "parcel", "ranger", "worker"
};
const std::unordered_set<std::string> VALID_HAIR = {"short", "bob", "long", "spiky", "ponytail"};
const std::unordered_set<std::string> VALID_ACCESSORIES = {
  "none", "headphones", "glasses", "catears", "kitsune", "headband", "ribbon", "police_cap", "parcel_cap", "hardhat"
};
const std::unordered_set<std::string> VALID_DIRS = {"up", "down", "left", "right"};
const std::unordered_set<std::string> VALID_EMOTES = {"wave", "heart", "laugh", "ramen", "tea", "sakura", "music", "sparkle"};
const std::unordered_set<std::string> VALID_VEHICLES = {"none", "bicycle", "bike", "car", "police_car", "police_bike"};
const std::unordered_set<std::string> VALID_GENDERS = {"male", "female"};
const std::unordered_set<std::string> VALID_AGES = {"adult", "kid"};

struct ItemChoice { const char* name; const char* jp; const char* emoji; };
const std::vector<ItemChoice> VENDING_ITEMS = {
  {"Melon Soda", "メロンソーダ", "🍈"},
  {"Boss Canned Coffee", "缶コーヒー", "☕"},
  {"Matcha Latte", "抹茶ラテ", "🍵"},
  {"Ramune Soda", "ラムネ", "🫧"},
  {"Yuzu Honey Drink", "ゆず茶", "🍋"}
};

struct FortuneChoice { const char* rank; const char* text; };
const std::vector<FortuneChoice> OMIKUJI_FORTUNES = {
  {"Daikichi (大吉)", "Great Blessing! A wonderful conversation awaits you tonight."},
  {"Chūkichi (中吉)", "Middle Blessing! Share a bowl of ramen with someone nearby."},
  {"Shōkichi (小吉)", "Small Blessing! Luck smiles upon your next walk under the sakura."},
  {"Kichi (吉)", "Blessing! Calm vibes and friendly faces fill YoruMachi."}
};

bool shouldNpcWaitForTraffic(const NpcRuntime& npc, double nextX, double nextY, const TrafficState& traffic) {
  bool crossingH = (npc.y <= 665.0 && nextY > 665.0) || (npc.y >= 795.0 && nextY < 795.0);
  if (crossingH && traffic.ns != "green") return true;
  bool crossingV1 = (npc.x <= 540.0 && nextX > 540.0) || (npc.x >= 710.0 && nextX < 710.0);
  bool crossingV2 = (npc.x <= 1040.0 && nextX > 1040.0) || (npc.x >= 1150.0 && nextX < 1150.0);
  if ((crossingV1 || crossingV2) && traffic.ew != "green") return true;
  return false;
}

} // namespace

GameServer::GameServer() {
  const auto& defs = WorldData::instance().npcs();
  npcs_.reserve(defs.size());
  for (size_t i = 0; i < defs.size(); ++i) {
    NpcRuntime rt;
    rt.def = defs[i];
    rt.x = defs[i].x;
    rt.y = defs[i].y;
    rt.dir = defs[i].dir;
    rt.lineIndex = defs[i].lines.empty() ? 0 : (i % defs[i].lines.size());
    npcs_.push_back(std::move(rt));
  }
}

GameServer::~GameServer() {
  stop();
}

bool GameServer::start(uint16_t port, const std::string& bindIp) {
  startTimeMs_ = nowEpochMs();
  ws_.setHttpHandler([this](const std::string& /*method*/, const std::string& path) -> HttpResponse {
    std::string cleanPath = path.substr(0, path.find('?'));
    if (cleanPath == "/health") {
      JsonValue body = JsonValue::object();
      body["ok"] = true;
      body["playersOnline"] = static_cast<int>(playerCount());
      body["uptimeMs"] = static_cast<double>(nowEpochMs() - startTimeMs_);
      return {200, "application/json; charset=utf-8", body.dump()};
    }
    return {200, "text/plain; charset=utf-8", "YoruMachi C++20 Server Running (Use native client or WebSocket)."};
  });

  ws_.setOpenHandler([this](uint64_t cid) { onOpen(cid); });
  ws_.setMessageHandler([this](uint64_t cid, const std::string& raw) { onMessage(cid, raw); });
  ws_.setCloseHandler([this](uint64_t cid) { onClose(cid); });

  if (!ws_.start(port, bindIp)) return false;
  running_.store(true);
  simThread_ = std::thread(&GameServer::simLoop, this);
  return true;
}

void GameServer::stop() {
  if (!running_.exchange(false)) {
    ws_.stop();
    return;
  }
  if (simThread_.joinable()) simThread_.join();
  ws_.stop();
}

size_t GameServer::playerCount() const {
  std::lock_guard<std::mutex> lk(mtx_);
  return players_.size();
}

bool GameServer::teleportPlayerForTest(const std::string& playerId, double x, double y) {
  std::lock_guard<std::mutex> lk(mtx_);
  auto it = players_.find(playerId);
  if (it == players_.end()) return false;
  it->second.x = x;
  it->second.y = y;
  return true;
}

void GameServer::onOpen(uint64_t /*connId*/) {}

void GameServer::onMessage(uint64_t connId, const std::string& raw) {
  JsonValue msg;
  if (!JsonValue::parse(raw, msg) || !msg.isObject()) return;
  std::string type = msg.get("type").asString();
  if (type.empty()) return;

  std::lock_guard<std::mutex> lk(mtx_);
  if (type == "join") {
    handleJoin(connId, msg);
    return;
  }

  auto cit = connToPlayer_.find(connId);
  if (cit == connToPlayer_.end()) return;
  auto pit = players_.find(cit->second);
  if (pit == players_.end()) return;
  PlayerState& p = pit->second;

  if (type == "move") handleMove(p, msg);
  else if (type == "teleport") handleTeleport(p, msg);
  else if (type == "chat") handleChat(p, msg);
  else if (type == "typing") handleTyping(p, msg);
  else if (type == "emote") handleEmote(p, msg);
  else if (type == "interact") handleInteract(p, msg);
  else if (type == "status") handleStatus(p, msg);
  else if (type == "vehicle") handleVehicle(p, msg);
}

void GameServer::onClose(uint64_t connId) {
  std::lock_guard<std::mutex> lk(mtx_);
  auto cit = connToPlayer_.find(connId);
  if (cit == connToPlayer_.end()) return;
  std::string pid = cit->second;
  connToPlayer_.erase(cit);

  auto pit = players_.find(pid);
  if (pit == players_.end()) return;
  PlayerState left = std::move(pit->second);
  players_.erase(pit);

  if (!left.sittingOn.empty()) {
    auto sitIt = occupiedSeats_.find(left.sittingOn);
    if (sitIt != occupiedSeats_.end() && sitIt->second == pid) {
      occupiedSeats_.erase(sitIt);
      JsonValue su = JsonValue::object();
      su["type"] = "seat_update";
      su["seatId"] = left.sittingOn;
      su["playerId"] = JsonValue(nullptr);
      broadcast(su);
    }
  }

  int64_t now = nowEpochMs();
  JsonValue notice = JsonValue::object();
  notice["type"] = "system";
  notice["id"] = "sys_" + std::to_string(now) + "_" + pid;
  notice["text"] = left.name + " left YoruMachi.";
  notice["timestamp"] = static_cast<double>(now);
  pushHistory(notice);

  JsonValue pl = JsonValue::object();
  pl["type"] = "player_left";
  pl["id"] = pid;
  broadcast(pl);
  broadcast(notice);
}

void GameServer::sendTo(uint64_t connId, const JsonValue& payload) {
  ws_.sendText(connId, payload.dump());
}

void GameServer::broadcast(const JsonValue& payload, const std::string& excludeId) {
  std::string raw = payload.dump();
  for (const auto& [id, p] : players_) {
    if (id != excludeId) ws_.sendText(p.connId, raw);
  }
}

void GameServer::pushHistory(const JsonValue& entry) {
  chatHistory_.push_back(entry);
  if (chatHistory_.size() > 40) chatHistory_.erase(chatHistory_.begin());
}

JsonValue GameServer::publicPlayer(const PlayerState& p) const {
  JsonValue o = JsonValue::object();
  o["id"] = p.id;
  o["name"] = p.name;
  o["outfit"] = p.outfit;
  o["hairStyle"] = p.hairStyle;
  o["hairColor"] = p.hairColor;
  o["accentColor"] = p.accentColor;
  o["accessory"] = p.accessory;
  o["x"] = std::round(p.x * 10.0) / 10.0;
  o["y"] = std::round(p.y * 10.0) / 10.0;
  o["dir"] = p.dir;
  o["sittingOn"] = p.sittingOn.empty() ? JsonValue(nullptr) : JsonValue(p.sittingOn);
  o["typing"] = p.typing;
  o["itemBadge"] = p.itemBadge.empty() ? JsonValue(nullptr) : JsonValue(p.itemBadge);
  o["status"] = p.status;
  o["civicScore"] = p.civicScore;
  o["vehicle"] = p.vehicle;
  o["gender"] = p.gender;
  o["ageGroup"] = p.ageGroup;
  return o;
}

JsonValue GameServer::publicNpc(const NpcRuntime& n) const {
  JsonValue o = JsonValue::object();
  o["id"] = n.def.id;
  o["name"] = n.def.name;
  o["role"] = n.def.role;
  o["roleType"] = n.def.roleType;
  o["botGroup"] = n.def.botGroup;
  o["gender"] = n.def.gender;
  o["ageGroup"] = n.def.ageGroup;
  o["workAction"] = n.def.workAction;
  o["x"] = std::round(n.x * 10.0) / 10.0;
  o["y"] = std::round(n.y * 10.0) / 10.0;
  o["dir"] = n.dir;
  o["moving"] = n.moving;
  o["outfit"] = n.def.outfit;
  o["hairStyle"] = n.def.hairStyle;
  o["hairColor"] = n.def.hairColor;
  o["accentColor"] = n.def.accentColor;
  o["accessory"] = n.def.accessory;
  o["carryingParcel"] = n.def.carryingParcel;
  o["vehicle"] = n.def.vehicle;
  o["sellItem"] = n.def.sellItem.empty() ? JsonValue(nullptr) : JsonValue(n.def.sellItem);
  o["sellGoods"] = n.def.sellGoods.empty() ? JsonValue(nullptr) : JsonValue(n.def.sellGoods);
  o["isNpc"] = true;
  return o;
}

void GameServer::handleJoin(uint64_t connId, const JsonValue& msg) {
  if (connToPlayer_.count(connId)) return;

  std::string id = "p_" + std::to_string(idSeq_.fetch_add(1));
  std::string baseName = sanitizeText(msg.get("name").asString(), 18);
  if (baseName.empty()) baseName = "Traveler";

  std::unordered_set<std::string> existingNames;
  for (const auto& [_, pl] : players_) existingNames.insert(toLowerAscii(pl.name));
  std::string finalName = baseName;
  int suffix = 2;
  while (existingNames.count(toLowerAscii(finalName))) {
    finalName = baseName.substr(0, std::min<size_t>(baseName.size(), 15)) + "#" + std::to_string(suffix++);
  }

  const auto& wd = WorldData::instance();
  const auto& spawns = wd.spawnPoints();
  Vec2 sp = spawns[players_.size() % spawns.size()];
  std::mt19937 rng(static_cast<unsigned int>(nowEpochMs() ^ idSeq_.load()));
  std::uniform_real_distribution<double> jit(-20.0, 20.0);
  Vec2 pos = wd.resolveCollisions(sp.x + jit(rng), sp.y + jit(rng));

  PlayerState p;
  p.connId = connId;
  p.id = id;
  p.name = finalName;
  std::string outfit = msg.get("outfit").asString();
  p.outfit = VALID_OUTFITS.count(outfit) ? outfit : "hoodie";
  std::string hair = msg.get("hairStyle").asString();
  p.hairStyle = VALID_HAIR.count(hair) ? hair : "short";
  p.hairColor = sanitizeColor(msg.get("hairColor").asString(), "#1e293b");
  p.accentColor = sanitizeColor(msg.get("accentColor").asString(), "#f472b6");
  std::string acc = msg.get("accessory").asString();
  p.accessory = VALID_ACCESSORIES.count(acc) ? acc : "none";
  std::string veh = msg.get("vehicle").asString();
  p.vehicle = VALID_VEHICLES.count(veh) ? veh : "none";
  std::string gen = msg.get("gender").asString();
  p.gender = VALID_GENDERS.count(gen) ? gen : "female";
  std::string age = msg.get("ageGroup").asString();
  p.ageGroup = VALID_AGES.count(age) ? age : "adult";
  p.status = sanitizeText(msg.get("status").asString(), 36);
  p.x = pos.x;
  p.y = pos.y;
  p.lastMovedAt = nowEpochMs();

  connToPlayer_[connId] = id;
  players_[id] = p;

  JsonValue welcome = JsonValue::object();
  welcome["type"] = "welcome";
  welcome["selfId"] = id;
  welcome["serverTime"] = static_cast<double>(nowEpochMs());
  welcome["civicScore"] = p.civicScore;

  JsonValue rulesArr = JsonValue::array();
  for (const auto& r : wd.cityRules()) {
    JsonValue ro = JsonValue::object();
    ro["id"] = r.id;
    ro["code"] = r.code;
    ro["title"] = r.title;
    ro["jp"] = r.jp;
    ro["penalty"] = r.penalty;
    ro["description"] = r.description;
    rulesArr.push(std::move(ro));
  }
  welcome["rules"] = std::move(rulesArr);

  JsonValue pArr = JsonValue::array();
  for (const auto& [_, pl] : players_) pArr.push(publicPlayer(pl));
  welcome["players"] = std::move(pArr);

  JsonValue nArr = JsonValue::array();
  for (const auto& n : npcs_) nArr.push(publicNpc(n));
  welcome["npcs"] = std::move(nArr);

  JsonValue seatsObj = JsonValue::object();
  for (const auto& [sid, pid] : occupiedSeats_) seatsObj[sid] = pid;
  welcome["occupiedSeats"] = std::move(seatsObj);

  JsonValue histArr = JsonValue::array();
  size_t hStart = chatHistory_.size() > 20 ? chatHistory_.size() - 20 : 0;
  for (size_t i = hStart; i < chatHistory_.size(); ++i) histArr.push(chatHistory_[i]);
  welcome["history"] = std::move(histArr);

  sendTo(connId, welcome);

  int64_t now = nowEpochMs();
  JsonValue joinNotice = JsonValue::object();
  joinNotice["type"] = "system";
  joinNotice["id"] = "sys_" + std::to_string(now) + "_" + id;
  joinNotice["text"] = p.name + " arrived in YoruMachi.";
  joinNotice["timestamp"] = static_cast<double>(now);
  pushHistory(joinNotice);

  JsonValue pj = JsonValue::object();
  pj["type"] = "player_joined";
  pj["player"] = publicPlayer(p);
  broadcast(pj, id);
  broadcast(joinNotice, id);
}

bool GameServer::applyRuleEvent(PlayerState& p, const std::string& ruleId, const std::string& severity, int delta, const std::string& message) {
  int64_t now = nowEpochMs();
  int64_t cooldownMs = (severity == "violation") ? 5000 : 8000;
  auto it = p.lastRuleTimes.find(ruleId);
  if (it != p.lastRuleTimes.end() && (now - it->second) < cooldownMs) return false;
  p.lastRuleTimes[ruleId] = now;
  p.civicScore = std::max(0, std::min(100, p.civicScore + delta));

  std::string title = "City Regulation";
  for (const auto& r : WorldData::instance().cityRules()) {
    if (r.id == ruleId) { title = r.title; break; }
  }

  NpcRuntime* enforcer = nullptr;
  if (ruleId == "NO_RUNNING" && p.x < 1040.0 && p.y > 795.0) {
    for (auto& n : npcs_) if (n.def.id == "svc_ranger") { enforcer = &n; break; }
  }
  if (!enforcer) {
    for (auto& n : npcs_) if (n.def.id == "svc_police") { enforcer = &n; break; }
  }

  JsonValue evt = JsonValue::object();
  evt["type"] = "rule_event";
  evt["ruleId"] = ruleId;
  evt["severity"] = severity;
  evt["title"] = title;
  evt["message"] = message;
  evt["delta"] = delta;
  evt["civicScore"] = p.civicScore;
  evt["officerName"] = enforcer ? enforcer->def.name : "City Patrol";
  evt["timestamp"] = static_cast<double>(now);
  sendTo(p.connId, evt);

  if (severity == "violation" && enforcer && (now - enforcer->lastSpokeAt) > 3500) {
    enforcer->lastSpokeAt = now;
    JsonValue callout = JsonValue::object();
    callout["type"] = "chat";
    callout["id"] = "npcmsg_" + std::to_string(now) + "_" + enforcer->def.id;
    callout["senderId"] = enforcer->def.id;
    callout["senderName"] = enforcer->def.name + " [" + enforcer->def.role + "]";
    callout["senderAccent"] = enforcer->def.accentColor;
    callout["channel"] = "nearby";
    callout["isNpc"] = true;
    callout["text"] = "@" + p.name + ": " + message;
    callout["x"] = enforcer->x;
    callout["y"] = enforcer->y;
    callout["timestamp"] = static_cast<double>(now);
    for (const auto& [_, other] : players_) {
      if (other.id == p.id || dist2D(enforcer->x, enforcer->y, other.x, other.y) <= PROXIMITY_RADIUS) {
        sendTo(other.connId, callout);
      }
    }
  }
  return true;
}

void GameServer::handleMove(PlayerState& p, const JsonValue& msg) {
  if (!msg.get("x").isNumber() || !msg.get("y").isNumber()) return;
  double mx = msg.get("x").asDouble();
  double my = msg.get("y").asDouble();
  if (!std::isfinite(mx) || !std::isfinite(my)) return;

  if (!p.sittingOn.empty() && (std::abs(mx - p.x) > 4.0 || std::abs(my - p.y) > 4.0)) {
    auto sitIt = occupiedSeats_.find(p.sittingOn);
    if (sitIt != occupiedSeats_.end() && sitIt->second == p.id) {
      occupiedSeats_.erase(sitIt);
      JsonValue su = JsonValue::object();
      su["type"] = "seat_update";
      su["seatId"] = p.sittingOn;
      su["playerId"] = JsonValue(nullptr);
      broadcast(su);
    }
    p.sittingOn.clear();
  }

  double maxStep = (p.vehicle == "car" || p.vehicle == "police_car") ? 240.0 : 140.0;
  double dx = mx - p.x;
  double dy = my - p.y;
  double dist = std::hypot(dx, dy);
  double tx = mx, ty = my;
  if (dist > maxStep) {
    double scale = maxStep / dist;
    tx = p.x + dx * scale;
    ty = p.y + dy * scale;
  }

  Vec2 resolved = WorldData::instance().resolveCollisions(tx, ty);
  p.x = resolved.x;
  p.y = resolved.y;
  p.sprinting = msg.get("sprinting").asBool();
  if (dist > 0.5) p.lastMovedAt = nowEpochMs();
  std::string dir = msg.get("dir").asString();
  if (VALID_DIRS.count(dir)) p.dir = dir;

  bool moving = msg.get("moving").asBool();
  RuleEvaluation rc = WorldData::instance().evaluatePositionRules(p.x, p.y, p.sprinting && moving, nowEpochMs(), p.vehicle);
  if (rc.violation == "RED_LIGHT") {
    applyRuleEvent(p, "RED_LIGHT", "violation", -5, "Stop! Crosswalk signal is RED — wait for GREEN!");
  } else if (rc.violation == "JAYWALKING") {
    applyRuleEvent(p, "JAYWALKING", "violation", -5, "Please use the striped scramble crosswalks instead of open lanes!");
  } else if (rc.violation == "NO_RUNNING") {
    applyRuleEvent(p, "NO_RUNNING", "violation", -3, "Quiet Zone! Please walk calmly without sprinting here.");
  } else if (rc.crosswalkGreen && p.civicScore < 100) {
    applyRuleEvent(p, "GREEN_CROSS", "reward", 1, "Thank you for crossing safely on GREEN!");
  }

  JsonValue pm = JsonValue::object();
  pm["type"] = "player_moved";
  pm["id"] = p.id;
  pm["x"] = std::round(p.x * 10.0) / 10.0;
  pm["y"] = std::round(p.y * 10.0) / 10.0;
  pm["dir"] = p.dir;
  pm["moving"] = moving;
  pm["sittingOn"] = p.sittingOn.empty() ? JsonValue(nullptr) : JsonValue(p.sittingOn);
  broadcast(pm, p.id);
}

void GameServer::handleTeleport(PlayerState& p, const JsonValue& msg) {
  static const std::unordered_map<std::string, Vec2> LANDMARKS = {
    {"station", {520, 520}},
    {"yokocho", {1320, 340}},
    {"shrine", {330, 1185}},
    {"arcade", {1450, 1170}}
  };
  auto it = LANDMARKS.find(msg.get("district").asString());
  if (it == LANDMARKS.end()) return;

  if (!p.sittingOn.empty()) {
    auto sitIt = occupiedSeats_.find(p.sittingOn);
    if (sitIt != occupiedSeats_.end() && sitIt->second == p.id) {
      occupiedSeats_.erase(sitIt);
      JsonValue su = JsonValue::object();
      su["type"] = "seat_update";
      su["seatId"] = p.sittingOn;
      su["playerId"] = JsonValue(nullptr);
      broadcast(su);
    }
    p.sittingOn.clear();
  }

  Vec2 resolved = WorldData::instance().resolveCollisions(it->second.x, it->second.y);
  p.x = resolved.x;
  p.y = resolved.y;

  JsonValue pm = JsonValue::object();
  pm["type"] = "player_moved";
  pm["id"] = p.id;
  pm["x"] = std::round(p.x * 10.0) / 10.0;
  pm["y"] = std::round(p.y * 10.0) / 10.0;
  pm["dir"] = p.dir;
  pm["moving"] = false;
  pm["sittingOn"] = JsonValue(nullptr);
  broadcast(pm);
}

void GameServer::handleChat(PlayerState& p, const JsonValue& msg) {
  int64_t now = nowEpochMs();
  p.chatTimestamps.erase(
    std::remove_if(p.chatTimestamps.begin(), p.chatTimestamps.end(), [now](int64_t t) { return now - t >= 2000; }),
    p.chatTimestamps.end()
  );
  if (p.chatTimestamps.size() >= 5) {
    applyRuleEvent(p, "CIVIC_CONDUCT", "violation", -5, "Slow down! Chat spam violates YoruMachi Civic Conduct.");
    return;
  }

  std::string text = sanitizeText(msg.get("text").asString(), 240);
  if (text.empty()) return;
  p.chatTimestamps.push_back(now);
  p.typing = false;

  if (containsWordCaseInsensitive(text, {"spam", "scam", "idiot", "stupid"})) {
    applyRuleEvent(p, "CIVIC_CONDUCT", "violation", -5, "Please keep YoruMachi chat polite and respectful!");
  }

  std::string reqChan = msg.get("channel").asString();
  std::string channel = (reqChan == "all") ? "all" : (reqChan == "whisper" ? "whisper" : "nearby");
  std::string targetId = msg.get("targetId").asString();
  std::string cleanText = text;

  // Parse /w @name msg, /whisper @name msg, /dm @name msg
  if (text.size() > 3 && text[0] == '/') {
    size_t sp1 = text.find(' ');
    if (sp1 != std::string::npos) {
      std::string cmd = toLowerAscii(text.substr(1, sp1 - 1));
      if (cmd == "w" || cmd == "whisper" || cmd == "dm") {
        size_t tStart = text.find_first_not_of(' ', sp1 + 1);
        if (tStart != std::string::npos) {
          size_t sp2 = text.find(' ', tStart);
          if (sp2 != std::string::npos) {
            std::string rawTarget = text.substr(tStart, sp2 - tStart);
            if (!rawTarget.empty() && rawTarget[0] == '@') rawTarget = rawTarget.substr(1);
            std::string rest = sanitizeText(text.substr(sp2 + 1), 240);
            if (!rawTarget.empty() && !rest.empty()) {
              channel = "whisper";
              cleanText = rest;
              std::string targetLower = toLowerAscii(rawTarget);
              std::string foundId;
              for (const auto& [pid, pl] : players_) {
                if (toLowerAscii(pl.name) == targetLower || pl.id == rawTarget) {
                  foundId = pid;
                  break;
                }
              }
              if (foundId.empty()) {
                JsonValue sys = JsonValue::object();
                sys["type"] = "system";
                sys["id"] = "sys_" + std::to_string(now);
                sys["text"] = "Could not find citizen \"" + rawTarget + "\" to whisper.";
                sys["timestamp"] = static_cast<double>(now);
                sendTo(p.connId, sys);
                return;
              }
              targetId = foundId;
            }
          }
        }
      }
    }
  }

  if (channel == "whisper") {
    auto recIt = players_.find(targetId);
    if (recIt == players_.end()) {
      JsonValue sys = JsonValue::object();
      sys["type"] = "system";
      sys["id"] = "sys_" + std::to_string(now);
      sys["text"] = "Whisper recipient is no longer online.";
      sys["timestamp"] = static_cast<double>(now);
      sendTo(p.connId, sys);
      return;
    }
    const PlayerState& rec = recIt->second;
    JsonValue wm = JsonValue::object();
    wm["type"] = "chat";
    wm["id"] = "msg_" + std::to_string(idSeq_.fetch_add(1));
    wm["senderId"] = p.id;
    wm["senderName"] = p.name;
    wm["senderAccent"] = p.accentColor;
    wm["channel"] = "whisper";
    wm["targetId"] = rec.id;
    wm["targetName"] = rec.name;
    wm["text"] = cleanText;
    wm["x"] = p.x;
    wm["y"] = p.y;
    wm["timestamp"] = static_cast<double>(now);
    sendTo(p.connId, wm);
    if (rec.id != p.id) sendTo(rec.connId, wm);
    return;
  }

  const Zone& z = WorldData::instance().getZoneAt(p.x, p.y);
  JsonValue cm = JsonValue::object();
  cm["type"] = "chat";
  cm["id"] = "msg_" + std::to_string(idSeq_.fetch_add(1));
  cm["senderId"] = p.id;
  cm["senderName"] = p.name;
  cm["senderAccent"] = p.accentColor;
  cm["channel"] = channel;
  cm["zoneName"] = z.name;
  cm["text"] = cleanText;
  cm["x"] = p.x;
  cm["y"] = p.y;
  cm["timestamp"] = static_cast<double>(now);

  if (channel == "all") {
    pushHistory(cm);
    broadcast(cm);
  } else {
    for (const auto& [_, other] : players_) {
      if (other.id == p.id || dist2D(p.x, p.y, other.x, other.y) <= PROXIMITY_RADIUS) {
        sendTo(other.connId, cm);
      }
    }
  }

  maybeTriggerNpcReply(p, cleanText);
}

void GameServer::maybeTriggerNpcReply(PlayerState& p, const std::string& text) {
  if (!containsWordCaseInsensitive(text, {"hi", "hello", "hey", "yo", "konnichiwa", "konbanwa", "ramen", "fortune", "help", "tea", "soda", "arcade"})) {
    return;
  }
  int64_t now = nowEpochMs();
  for (auto& npc : npcs_) {
    if (!npc.def.lines.empty() && dist2D(p.x, p.y, npc.x, npc.y) <= 220.0 && (now - npc.lastSpokeAt) > 4000) {
      npc.lastSpokeAt = now;
      std::string reply = npc.def.lines[npc.lineIndex % npc.def.lines.size()];
      npc.lineIndex++;
      JsonValue nc = JsonValue::object();
      nc["type"] = "chat";
      nc["id"] = "npcmsg_" + std::to_string(now) + "_" + npc.def.id;
      nc["senderId"] = npc.def.id;
      nc["senderName"] = npc.def.name + " [NPC]";
      nc["senderAccent"] = npc.def.accentColor;
      nc["channel"] = "nearby";
      nc["isNpc"] = true;
      nc["text"] = reply;
      nc["x"] = npc.x;
      nc["y"] = npc.y;
      nc["timestamp"] = static_cast<double>(now);
      for (const auto& [_, other] : players_) {
        if (dist2D(npc.x, npc.y, other.x, other.y) <= PROXIMITY_RADIUS) {
          sendTo(other.connId, nc);
        }
      }
      break;
    }
  }
}

void GameServer::handleTyping(PlayerState& p, const JsonValue& msg) {
  bool t = msg.get("typing").asBool();
  if (p.typing == t) return;
  p.typing = t;
  JsonValue pt = JsonValue::object();
  pt["type"] = "player_typing";
  pt["id"] = p.id;
  pt["typing"] = t;
  broadcast(pt, p.id);
}

void GameServer::handleEmote(PlayerState& p, const JsonValue& msg) {
  std::string em = msg.get("emote").asString();
  if (!VALID_EMOTES.count(em)) return;
  JsonValue pe = JsonValue::object();
  pe["type"] = "player_emote";
  pe["id"] = p.id;
  pe["emote"] = em;
  pe["timestamp"] = static_cast<double>(nowEpochMs());
  broadcast(pe);
}

void GameServer::handleInteract(PlayerState& p, const JsonValue& msg) {
  std::string targetId = msg.get("targetId").asString();
  int64_t now = nowEpochMs();

  for (auto& npc : npcs_) {
    if (npc.def.id == targetId) {
      if (dist2D(p.x, p.y, npc.x, npc.y) > 110.0) return;
      npc.lastSpokeAt = now;

      if (npc.def.roleType == "police") {
        std::string tier = p.civicScore >= 90 ? "Model Citizen" : (p.civicScore >= 70 ? "Good Standing" : "Under Caution");
        applyRuleEvent(p, "POLICE_CHECK", "reward", p.civicScore < 100 ? 2 : 0,
          "Civic Report: " + std::to_string(p.civicScore) + "/100 (" + tier + "). Cross on GREEN & walk calmly in Quiet Zones!");
      } else if (npc.def.roleType == "doctor") {
        p.itemBadge = "💊";
        JsonValue pi = JsonValue::object();
        pi["type"] = "player_item"; pi["id"] = p.id; pi["itemBadge"] = "💊";
        broadcast(pi);
        applyRuleEvent(p, "DOCTOR_CHECKUP", "reward", 3,
          "Dr. Yuki completed your health checkup & gave you a vitamin tonic (+3 Civic pts)!");
      } else if (npc.def.roleType == "vendor") {
        static const std::vector<std::pair<std::string, std::string>> snacks = {
          {"Hot Takoyaki", "🐙"}, {"Mitarashi Dango", "🍡"}, {"Warm Oden", "🍢"}
        };
        const auto& sn = snacks[static_cast<size_t>(now) % snacks.size()];
        p.itemBadge = sn.second;
        JsonValue pi = JsonValue::object();
        pi["type"] = "player_item"; pi["id"] = p.id; pi["itemBadge"] = sn.second;
        broadcast(pi);
        JsonValue sys = JsonValue::object();
        sys["type"] = "system"; sys["id"] = "sys_" + std::to_string(now) + "_" + p.id;
        sys["text"] = p.name + " bought " + sn.second + " " + sn.first + " from Vendor " + npc.def.name + "!";
        sys["timestamp"] = static_cast<double>(now);
        broadcast(sys);
      } else if (npc.def.roleType == "parcel") {
        p.itemBadge = "📦";
        JsonValue pi = JsonValue::object();
        pi["type"] = "player_item"; pi["id"] = p.id; pi["itemBadge"] = "📦";
        broadcast(pi);
        applyRuleEvent(p, "PARCEL_SIGN", "reward", 2,
          "Signed for an express parcel from " + npc.def.name + "! (+2 Civic pts)");
      } else if (npc.def.roleType == "ranger") {
        applyRuleEvent(p, "PARK_STEWARD", "reward", 2,
          "Mei-san thanked you for keeping Sakura Park & Koi Pond peaceful (+2 Civic pts)!");
      } else if (npc.def.roleType == "market_vendor") {
        std::string badge = npc.def.sellItem.empty() ? "🛍️" : npc.def.sellItem;
        p.itemBadge = badge;
        JsonValue pi = JsonValue::object();
        pi["type"] = "player_item"; pi["id"] = p.id; pi["itemBadge"] = badge;
        broadcast(pi);
        JsonValue sys = JsonValue::object();
        sys["type"] = "system"; sys["id"] = "sys_" + std::to_string(now) + "_" + p.id;
        sys["text"] = p.name + " bought " + badge + " " + (npc.def.sellGoods.empty() ? "Market Goods" : npc.def.sellGoods) + " from " + npc.def.name + "!";
        sys["timestamp"] = static_cast<double>(now);
        broadcast(sys);
      }

      if (!npc.def.lines.empty()) {
        std::string line = npc.def.lines[npc.lineIndex % npc.def.lines.size()];
        npc.lineIndex++;
        JsonValue nc = JsonValue::object();
        nc["type"] = "chat";
        nc["id"] = "npcmsg_" + std::to_string(now) + "_" + npc.def.id;
        nc["senderId"] = npc.def.id;
        nc["senderName"] = npc.def.name + " [" + npc.def.role + "]";
        nc["senderAccent"] = npc.def.accentColor;
        nc["channel"] = "nearby";
        nc["isNpc"] = true;
        nc["text"] = line;
        nc["x"] = npc.x;
        nc["y"] = npc.y;
        nc["timestamp"] = static_cast<double>(now);
        for (const auto& [_, other] : players_) {
          if (other.id == p.id || dist2D(npc.x, npc.y, other.x, other.y) <= PROXIMITY_RADIUS) {
            sendTo(other.connId, nc);
          }
        }
      }
      return;
    }
  }

  const Interactable* spot = nullptr;
  for (const auto& s : WorldData::instance().interactables()) {
    if (s.id == targetId) { spot = &s; break; }
  }
  if (!spot || dist2D(p.x, p.y, spot->x, spot->y) > 95.0) return;

  if (spot->type == "seat" || spot->type == "bench") {
    if (p.sittingOn == spot->id) {
      occupiedSeats_.erase(spot->id);
      p.sittingOn.clear();
      JsonValue su = JsonValue::object();
      su["type"] = "seat_update"; su["seatId"] = spot->id; su["playerId"] = JsonValue(nullptr);
      broadcast(su);
      JsonValue pm = JsonValue::object();
      pm["type"] = "player_moved"; pm["id"] = p.id; pm["x"] = p.x; pm["y"] = p.y;
      pm["dir"] = p.dir; pm["moving"] = false; pm["sittingOn"] = JsonValue(nullptr);
      broadcast(pm);
      return;
    }

    auto occIt = occupiedSeats_.find(spot->id);
    if (occIt != occupiedSeats_.end() && occIt->second != p.id) {
      JsonValue sys = JsonValue::object();
      sys["type"] = "system"; sys["id"] = "sys_" + std::to_string(now);
      sys["text"] = "That seat is currently taken."; sys["timestamp"] = static_cast<double>(now);
      sendTo(p.connId, sys);
      return;
    }

    if (!p.sittingOn.empty()) {
      auto prevIt = occupiedSeats_.find(p.sittingOn);
      if (prevIt != occupiedSeats_.end() && prevIt->second == p.id) {
        occupiedSeats_.erase(prevIt);
        JsonValue su = JsonValue::object();
        su["type"] = "seat_update"; su["seatId"] = p.sittingOn; su["playerId"] = JsonValue(nullptr);
        broadcast(su);
      }
    }

    occupiedSeats_[spot->id] = p.id;
    p.sittingOn = spot->id;
    if (p.vehicle != "none") {
      p.vehicle = "none";
      JsonValue pv = JsonValue::object();
      pv["type"] = "player_vehicle"; pv["id"] = p.id; pv["vehicle"] = "none";
      broadcast(pv);
    }
    p.x = spot->x;
    p.y = spot->y;
    p.dir = spot->dir.empty() ? "down" : spot->dir;

    JsonValue su = JsonValue::object();
    su["type"] = "seat_update"; su["seatId"] = spot->id; su["playerId"] = p.id;
    broadcast(su);

    JsonValue pm = JsonValue::object();
    pm["type"] = "player_moved"; pm["id"] = p.id; pm["x"] = p.x; pm["y"] = p.y;
    pm["dir"] = p.dir; pm["moving"] = false; pm["sittingOn"] = p.sittingOn;
    broadcast(pm);
    return;
  }

  if (spot->type == "vending") {
    const auto& drink = VENDING_ITEMS[static_cast<size_t>(now) % VENDING_ITEMS.size()];
    p.itemBadge = drink.emoji;
    JsonValue pi = JsonValue::object();
    pi["type"] = "player_item"; pi["id"] = p.id; pi["itemBadge"] = drink.emoji;
    broadcast(pi);

    JsonValue sys = JsonValue::object();
    sys["type"] = "system"; sys["id"] = "sys_" + std::to_string(now) + "_" + p.id;
    sys["text"] = p.name + " bought " + drink.emoji + " " + drink.name + " (" + drink.jp + ") from the vending machine!";
    sys["timestamp"] = static_cast<double>(now);
    broadcast(sys);
    return;
  }

  if (spot->type == "shrine") {
    const auto& fort = OMIKUJI_FORTUNES[static_cast<size_t>(now) % OMIKUJI_FORTUNES.size()];
    JsonValue sys = JsonValue::object();
    sys["type"] = "system"; sys["id"] = "sys_" + std::to_string(now) + "_" + p.id;
    sys["text"] = std::string("⛩️ ") + p.name + " rang the shrine bell and drew " + fort.rank + ": \"" + fort.text + "\"";
    sys["timestamp"] = static_cast<double>(now);
    broadcast(sys);

    JsonValue pe = JsonValue::object();
    pe["type"] = "player_emote"; pe["id"] = p.id; pe["emote"] = "sparkle";
    pe["timestamp"] = static_cast<double>(now);
    broadcast(pe);
  }
}

void GameServer::handleStatus(PlayerState& p, const JsonValue& msg) {
  p.status = sanitizeText(msg.get("status").asString(), 36);
  JsonValue ps = JsonValue::object();
  ps["type"] = "player_status"; ps["id"] = p.id; ps["status"] = p.status;
  broadcast(ps);
}

void GameServer::handleVehicle(PlayerState& p, const JsonValue& msg) {
  std::string v = msg.get("vehicle").asString();
  std::string nextV = VALID_VEHICLES.count(v) ? v : "none";
  if (!p.sittingOn.empty() && nextV != "none") {
    auto sitIt = occupiedSeats_.find(p.sittingOn);
    if (sitIt != occupiedSeats_.end() && sitIt->second == p.id) {
      occupiedSeats_.erase(sitIt);
      JsonValue su = JsonValue::object();
      su["type"] = "seat_update"; su["seatId"] = p.sittingOn; su["playerId"] = JsonValue(nullptr);
      broadcast(su);
    }
    p.sittingOn.clear();
  }
  p.vehicle = nextV;
  JsonValue pv = JsonValue::object();
  pv["type"] = "player_vehicle"; pv["id"] = p.id; pv["vehicle"] = p.vehicle;
  broadcast(pv);
}

void GameServer::simLoop() {
  constexpr double SIM_DT = 0.18;
  int64_t lastPing = nowEpochMs();

  while (running_.load()) {
    std::this_thread::sleep_for(std::chrono::milliseconds(180));
    if (!running_.load()) break;

    int64_t now = nowEpochMs();
    TrafficState traffic = WorldData::instance().getTrafficState(now);

    std::lock_guard<std::mutex> lk(mtx_);
    JsonValue synced = JsonValue::array();

    for (auto& npc : npcs_) {
      if (npc.def.patrol.empty()) continue;
      if (now < npc.waitUntil) {
        if (npc.moving) {
          npc.moving = false;
          JsonValue u = JsonValue::object();
          u["id"] = npc.def.id;
          u["x"] = std::round(npc.x * 10.0) / 10.0;
          u["y"] = std::round(npc.y * 10.0) / 10.0;
          u["dir"] = npc.dir;
          u["moving"] = false;
          synced.push(std::move(u));
        }
        continue;
      }

      Vec2 target = npc.def.patrol[npc.patrolIndex % npc.def.patrol.size()];
      double dx = target.x - npc.x;
      double dy = target.y - npc.y;
      double dist = std::hypot(dx, dy);

      if (dist < 6.0) {
        npc.patrolIndex = (npc.patrolIndex + 1) % npc.def.patrol.size();
        npc.moving = false;
        npc.waitUntil = now + (npc.def.workPauseMs > 0 ? npc.def.workPauseMs : 1400);
        JsonValue u = JsonValue::object();
        u["id"] = npc.def.id;
        u["x"] = std::round(npc.x * 10.0) / 10.0;
        u["y"] = std::round(npc.y * 10.0) / 10.0;
        u["dir"] = npc.dir;
        u["moving"] = false;
        synced.push(std::move(u));
        continue;
      }

      double step = (npc.def.speed > 0 ? npc.def.speed : 70.0) * SIM_DT;
      double nx = npc.x + (dx / dist) * std::min(step, dist);
      double ny = npc.y + (dy / dist) * std::min(step, dist);

      if (shouldNpcWaitForTraffic(npc, nx, ny, traffic)) {
        if (npc.moving) {
          npc.moving = false;
          JsonValue u = JsonValue::object();
          u["id"] = npc.def.id;
          u["x"] = std::round(npc.x * 10.0) / 10.0;
          u["y"] = std::round(npc.y * 10.0) / 10.0;
          u["dir"] = npc.dir;
          u["moving"] = false;
          synced.push(std::move(u));
        }
        continue;
      }

      npc.x = nx;
      npc.y = ny;
      npc.moving = true;
      npc.dir = (std::abs(dx) > std::abs(dy)) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");

      JsonValue u = JsonValue::object();
      u["id"] = npc.def.id;
      u["x"] = std::round(npc.x * 10.0) / 10.0;
      u["y"] = std::round(npc.y * 10.0) / 10.0;
      u["dir"] = npc.dir;
      u["moving"] = true;
      synced.push(std::move(u));
    }

    if (!players_.empty()) {
      if (!synced.asArray().empty()) {
        JsonValue pkt = JsonValue::object();
        pkt["type"] = "npcs_sync";
        pkt["npcs"] = std::move(synced);
        broadcast(pkt);
      }

      for (auto& [_, p] : players_) {
        if (!p.sittingOn.empty() || p.vehicle != "none") continue;
        if ((now - p.lastMovedAt) > 4000) {
          RuleEvaluation chk = WorldData::instance().evaluatePositionRules(p.x, p.y, false, now, p.vehicle);
          if (chk.onRoad && chk.violation.empty()) {
            applyRuleEvent(p, "ROAD_LOITER", "violation", -4, "Please do not stand idle in active avenue lanes!");
          }
        }
      }
    }

    if (now - lastPing > 25000) {
      lastPing = now;
      ws_.pingAll();
    }
  }
}

} // namespace yorumachi
