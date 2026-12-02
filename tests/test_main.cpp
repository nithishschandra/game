#include "../src/game_server.hpp"
#include "../src/json.hpp"
#include "../src/world_data.hpp"
#include "../src/ws_net.hpp"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <functional>
#include <iostream>
#include <set>
#include <sstream>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

using namespace yorumachi;

namespace {

void require(bool cond, const std::string& msg) {
  if (!cond) throw std::runtime_error("Assertion failed: " + msg);
}

class TestClient {
public:
  bool connect(uint16_t port) {
    return ws_.connect("127.0.0.1", port, "/");
  }

  void sendJson(const JsonValue& v) {
    require(ws_.sendText(v.dump()), "Failed to send WebSocket text");
  }

  JsonValue waitFor(const std::function<bool(const JsonValue&)>& pred, int timeoutMs = 3000,
                    const std::string& label = "message") {
    auto start = std::chrono::steady_clock::now();
    while (true) {
      for (auto it = queue_.begin(); it != queue_.end(); ++it) {
        if (pred(*it)) {
          JsonValue hit = *it;
          queue_.erase(it);
          return hit;
        }
      }

      auto incoming = ws_.pollMessages();
      for (const auto& raw : incoming) {
        JsonValue parsed;
        if (JsonValue::parse(raw, parsed) && parsed.isObject()) {
          queue_.push_back(std::move(parsed));
        }
      }

      for (auto it = queue_.begin(); it != queue_.end(); ++it) {
        if (pred(*it)) {
          JsonValue hit = *it;
          queue_.erase(it);
          return hit;
        }
      }

      auto elapsed = std::chrono::duration_cast<std::chrono::milliseconds>(
        std::chrono::steady_clock::now() - start
      ).count();
      if (elapsed >= timeoutMs) {
        throw std::runtime_error("Timed out waiting for: " + label);
      }
      std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }
  }

  std::vector<JsonValue> collectDuring(int durationMs) {
    queue_.clear();
    auto start = std::chrono::steady_clock::now();
    while (true) {
      auto incoming = ws_.pollMessages();
      for (const auto& raw : incoming) {
        JsonValue parsed;
        if (JsonValue::parse(raw, parsed) && parsed.isObject()) {
          queue_.push_back(std::move(parsed));
        }
      }
      auto elapsed = std::chrono::duration_cast<std::chrono::milliseconds>(
        std::chrono::steady_clock::now() - start
      ).count();
      if (elapsed >= durationMs) break;
      std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }
    std::vector<JsonValue> out = std::move(queue_);
    queue_.clear();
    return out;
  }

  void close() { ws_.close(); }

private:
  WsClient ws_;
  std::vector<JsonValue> queue_;
};

void testHttpEndpoints() {
  GameServer srv;
  require(srv.start(0, "127.0.0.1"), "GameServer start failed");
  uint16_t port = srv.port();

  int status = 0;
  std::string healthRaw = httpGet("127.0.0.1", port, "/health", status);
  require(status == 200, "GET /health status 200");
  JsonValue health;
  require(JsonValue::parse(healthRaw, health), "Parse /health JSON");
  require(health.get("ok").asBool() == true, "/health ok == true");
  require(health.get("playersOnline").asInt(-1) == 0, "/health playersOnline == 0");

  std::string rootRaw = httpGet("127.0.0.1", port, "/", status);
  require(status == 200, "GET / status 200");
  require(rootRaw.find("YoruMachi") != std::string::npos, "GET / contains YoruMachi");

  srv.stop();
}

void testMultiplayerChatWhisperEmotesSeats() {
  GameServer srv;
  require(srv.start(0, "127.0.0.1"), "GameServer start failed");
  uint16_t port = srv.port();

  TestClient alice, bob, ken;
  require(alice.connect(port), "Alice connect");
  require(bob.connect(port), "Bob connect");
  require(ken.connect(port), "Ken connect");

  // 1. Join three users (Alice, Bob, duplicate Alice -> Alice#2)
  {
    JsonValue j = JsonValue::object();
    j["type"] = "join"; j["name"] = "Alice"; j["outfit"] = "hoodie"; j["accentColor"] = "#f472b6";
    alice.sendJson(j);
  }
  JsonValue wAlice = alice.waitFor([](const JsonValue& m) { return m.get("type").asString() == "welcome"; }, 3000, "wAlice");
  std::string aliceId = wAlice.get("selfId").asString();
  require(!aliceId.empty(), "wAlice.selfId");
  require(wAlice.get("players").asArray().size() == 1, "wAlice players == 1");

  {
    JsonValue j = JsonValue::object();
    j["type"] = "join"; j["name"] = "Bob"; j["outfit"] = "yukata"; j["accentColor"] = "#38bdf8";
    bob.sendJson(j);
  }
  JsonValue wBob = bob.waitFor([](const JsonValue& m) { return m.get("type").asString() == "welcome"; }, 3000, "wBob");
  std::string bobId = wBob.get("selfId").asString();
  require(wBob.get("players").asArray().size() == 2, "wBob players == 2");
  alice.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "player_joined" && m.get("player").get("name").asString() == "Bob";
  }, 3000, "alice sees Bob");

  {
    JsonValue j = JsonValue::object();
    j["type"] = "join"; j["name"] = "Alice"; j["outfit"] = "techwear";
    ken.sendJson(j);
  }
  JsonValue wKen = ken.waitFor([](const JsonValue& m) { return m.get("type").asString() == "welcome"; }, 3000, "wKen");
  std::string kenId = wKen.get("selfId").asString();
  std::string kenName;
  for (const auto& p : wKen.get("players").asArray()) {
    if (p.get("id").asString() == kenId) kenName = p.get("name").asString();
  }
  require(kenName == "Alice#2", "Duplicate name became Alice#2, got " + kenName);

  // 2. Teleport Alice & Bob to Station Crossing, Ken to Arcade Plaza
  auto sendTp = [](TestClient& c, const std::string& d) {
    JsonValue tp = JsonValue::object();
    tp["type"] = "teleport";
    tp["district"] = d;
    c.sendJson(tp);
  };
  sendTp(alice, "station");
  sendTp(bob, "station");
  sendTp(ken, "arcade");

  bob.waitFor([&](const JsonValue& m) {
    return m.get("type").asString() == "player_moved" && m.get("id").asString() == aliceId && m.get("x").asDouble() == 520.0;
  }, 3000, "bob sees alice tp");
  alice.waitFor([&](const JsonValue& m) {
    return m.get("type").asString() == "player_moved" && m.get("id").asString() == bobId && m.get("x").asDouble() == 520.0;
  }, 3000, "alice sees bob tp");
  alice.waitFor([&](const JsonValue& m) {
    return m.get("type").asString() == "player_moved" && m.get("id").asString() == kenId && m.get("x").asDouble() == 1450.0;
  }, 3000, "alice sees ken tp");

  // 3. Nearby chat: Alice -> Bob gets it, Ken does not
  {
    JsonValue c = JsonValue::object();
    c["type"] = "chat"; c["channel"] = "nearby"; c["text"] = "Konnichiwa Bob!";
    alice.sendJson(c);
  }
  JsonValue bobRx = bob.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "chat" && m.get("text").asString() == "Konnichiwa Bob!";
  }, 3000, "bob nearby chat");
  require(bobRx.get("senderName").asString() == "Alice", "senderName == Alice");
  require(bobRx.get("channel").asString() == "nearby", "channel == nearby");

  auto kenInbox = ken.collectDuring(180);
  for (const auto& m : kenInbox) {
    require(!(m.get("type").asString() == "chat" && m.get("text").asString() == "Konnichiwa Bob!"),
            "Ken must not receive distant nearby chat");
  }

  // 4. District ('all') chat: Ken receives it
  {
    JsonValue c = JsonValue::object();
    c["type"] = "chat"; c["channel"] = "all"; c["text"] = "Ramen party in Yokocho!";
    bob.sendJson(c);
  }
  JsonValue kenAll = ken.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "chat" && m.get("text").asString() == "Ramen party in Yokocho!";
  }, 3000, "ken district chat");
  require(kenAll.get("channel").asString() == "all", "channel == all");

  // 5. Private whisper via /w @Bob
  {
    JsonValue c = JsonValue::object();
    c["type"] = "chat"; c["channel"] = "nearby"; c["text"] = "/w @Bob Secret shrine meet?";
    alice.sendJson(c);
  }
  JsonValue bobW = bob.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "chat" && m.get("channel").asString() == "whisper";
  }, 3000, "bob whisper");
  require(bobW.get("text").asString() == "Secret shrine meet?", "whisper text");
  require(bobW.get("targetId").asString() == bobId, "whisper targetId");

  auto kenWInbox = ken.collectDuring(180);
  for (const auto& m : kenWInbox) {
    require(!(m.get("type").asString() == "chat" && m.get("channel").asString() == "whisper"),
            "Ken must not receive whisper");
  }

  // 6. Emote & Typing
  {
    JsonValue t = JsonValue::object();
    t["type"] = "typing"; t["typing"] = true;
    alice.sendJson(t);
  }
  JsonValue bobTyp = bob.waitFor([&](const JsonValue& m) {
    return m.get("type").asString() == "player_typing" && m.get("id").asString() == aliceId;
  }, 3000, "bob typing");
  require(bobTyp.get("typing").asBool() == true, "typing == true");

  {
    JsonValue e = JsonValue::object();
    e["type"] = "emote"; e["emote"] = "ramen";
    alice.sendJson(e);
  }
  JsonValue bobEm = bob.waitFor([&](const JsonValue& m) {
    return m.get("type").asString() == "player_emote" && m.get("id").asString() == aliceId;
  }, 3000, "bob emote");
  require(bobEm.get("emote").asString() == "ramen", "emote == ramen");

  // 7. Seat occupancy & disconnect cleanup
  sendTp(alice, "yokocho");
  alice.waitFor([&](const JsonValue& m) {
    return m.get("type").asString() == "player_moved" && m.get("id").asString() == aliceId && m.get("x").asDouble() == 1320.0;
  }, 3000, "alice tp yokocho");

  {
    JsonValue sit = JsonValue::object();
    sit["type"] = "interact"; sit["targetId"] = "stool_1";
    alice.sendJson(sit);
  }
  JsonValue seatTaken = bob.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "seat_update" && m.get("seatId").asString() == "stool_1";
  }, 3000, "seat_update taken");
  require(seatTaken.get("playerId").asString() == aliceId, "stool_1 occupied by Alice");

  alice.close();
  JsonValue seatFreed = bob.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "seat_update" && m.get("seatId").asString() == "stool_1" && m.get("playerId").isNull();
  }, 3000, "seat_update freed");
  require(seatFreed.get("playerId").isNull(), "stool_1 freed on disconnect");

  bob.waitFor([&](const JsonValue& m) {
    return m.get("type").asString() == "player_left" && m.get("id").asString() == aliceId;
  }, 3000, "bob sees alice left");

  bob.close();
  ken.close();
  srv.stop();
}

void testCollisionResolution() {
  Vec2 resolved = WorldData::instance().resolveCollisions(300.0, 260.0);
  require(resolved.y >= 270.0 + WorldData::PLAYER_RADIUS - 0.01, "Character pushed outside station building");
}

void testServiceUsersAndCityRules() {
  GameServer srv;
  require(srv.start(0, "127.0.0.1"), "GameServer start failed");
  uint16_t port = srv.port();

  TestClient alice;
  require(alice.connect(port), "RuleTester connect");

  {
    JsonValue j = JsonValue::object();
    j["type"] = "join"; j["name"] = "RuleTester"; j["outfit"] = "police"; j["accessory"] = "police_cap";
    alice.sendJson(j);
  }
  JsonValue welcome = alice.waitFor([](const JsonValue& m) { return m.get("type").asString() == "welcome"; }, 3000, "welcome");
  require(welcome.get("civicScore").asInt() == 100, "Initial civicScore == 100");
  require(welcome.get("rules").asArray().size() >= 5, "Expected >= 5 city rules");

  std::string selfId = welcome.get("selfId").asString();
  std::set<std::string> npcIds;
  double drX = 0, drY = 0;
  for (const auto& n : welcome.get("npcs").asArray()) {
    std::string nid = n.get("id").asString();
    npcIds.insert(nid);
    if (nid == "svc_doctor") {
      drX = n.get("x").asDouble();
      drY = n.get("y").asDouble();
    }
  }
  for (const char* reqId : {"svc_police", "svc_doctor", "svc_vendor", "svc_parcel", "svc_ranger"}) {
    require(npcIds.count(reqId) > 0, std::string("Missing service user ") + reqId);
  }

  // Jaywalking on open avenue outside crosswalks
  {
    JsonValue tp = JsonValue::object();
    tp["type"] = "teleport"; tp["district"] = "station";
    alice.sendJson(tp);
  }
  alice.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "player_moved" && m.get("x").asDouble() == 520.0;
  }, 3000, "tp station");

  auto sendMove = [&](double x, double y, const std::string& dir, bool sprinting) {
    JsonValue mv = JsonValue::object();
    mv["type"] = "move"; mv["x"] = x; mv["y"] = y; mv["dir"] = dir;
    mv["moving"] = true; mv["sprinting"] = sprinting;
    alice.sendJson(mv);
  };
  sendMove(420, 610, "down", false);
  sendMove(360, 710, "down", false);
  JsonValue jaywalk = alice.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "rule_event" && m.get("ruleId").asString() == "JAYWALKING";
  }, 3000, "JAYWALKING");
  require(jaywalk.get("severity").asString() == "violation", "JAYWALKING severity");
  require(jaywalk.get("civicScore").asInt() == 95, "JAYWALKING civicScore == 95");

  // Sprinting in Sakura Shrine Quiet Zone
  {
    JsonValue tp = JsonValue::object();
    tp["type"] = "teleport"; tp["district"] = "shrine";
    alice.sendJson(tp);
  }
  alice.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "player_moved" && m.get("x").asDouble() == 330.0;
  }, 3000, "tp shrine");

  sendMove(350, 1185, "right", true);
  JsonValue noRun = alice.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "rule_event" && m.get("ruleId").asString() == "NO_RUNNING";
  }, 3000, "NO_RUNNING");
  require(noRun.get("civicScore").asInt() == 92, "NO_RUNNING civicScore == 92");

  // Interact with Dr. Yuki for checkup reward
  require(srv.teleportPlayerForTest(selfId, drX, drY), "teleportPlayerForTest to Dr. Yuki");
  {
    JsonValue act = JsonValue::object();
    act["type"] = "interact"; act["targetId"] = "svc_doctor";
    alice.sendJson(act);
  }
  JsonValue doc = alice.waitFor([](const JsonValue& m) {
    return m.get("type").asString() == "rule_event" && m.get("ruleId").asString() == "DOCTOR_CHECKUP";
  }, 3000, "DOCTOR_CHECKUP");
  require(doc.get("severity").asString() == "reward", "DOCTOR_CHECKUP severity");
  require(doc.get("civicScore").asInt() == 95, "DOCTOR_CHECKUP civicScore == 95");

  alice.close();
  srv.stop();
}

void testExpandedMapLayout() {
  const auto& wd = WorldData::instance();
  require(wd.buildings().size() == 112, "Expected 112 buildings");
  require(wd.streets().size() == 20, "Expected 20 streets");

  int mainCount = 0;
  for (const auto& s : wd.streets()) if (s.isMain) mainCount++;
  require(mainCount >= 4, "Expected >= 4 Main Streets");

  auto overlap = [](double ax, double ay, double aw, double ah,
                    double bx, double by, double bw, double bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  };

  const auto& bld = wd.buildings();
  for (size_t i = 0; i < bld.size(); ++i) {
    for (const auto& r : wd.streets()) {
      require(!overlap(bld[i].x, bld[i].y, bld[i].w, bld[i].h, r.x, r.y, r.w, r.h),
              "Building " + bld[i].id + " overlaps street " + r.id);
    }
    for (const auto& r : wd.connectorStreets()) {
      require(!overlap(bld[i].x, bld[i].y, bld[i].w, bld[i].h, r.x, r.y, r.w, r.h),
              "Building " + bld[i].id + " overlaps connector " + r.id);
    }
    for (size_t j = i + 1; j < bld.size(); ++j) {
      require(!overlap(bld[i].x, bld[i].y, bld[i].w, bld[i].h,
                       bld[j].x, bld[j].y, bld[j].w, bld[j].h),
              "Building " + bld[i].id + " overlaps " + bld[j].id);
    }
  }

  int veg = 0, hotel = 0, school = 0, market = 0;
  for (const auto& b : bld) {
    if (b.type == "vegetable") veg++;
    else if (b.type == "hotel") hotel++;
    else if (b.type == "school") school++;
    else if (b.type == "market") market++;
  }
  require(veg >= 10, "Expected >= 10 vegetable stores");
  require(hotel >= 10, "Expected >= 10 hotels");
  require(school >= 4, "Expected >= 4 schools");
  require(market == 12, "Expected 12 distinct markets along Market Street");
  require(wd.playgrounds().size() >= 4, "Expected >= 4 playgrounds");

  std::set<std::string> npcIds;
  for (const auto& n : wd.npcs()) npcIds.insert(n.id);
  require(npcIds.count("svc_police_car") > 0, "Missing svc_police_car");
  require(npcIds.count("svc_police_bike") > 0, "Missing svc_police_bike");
  for (int m = 1; m <= 12; ++m) {
    require(npcIds.count("mkt_vendor_" + std::to_string(m)) > 0, "Missing mkt_vendor_" + std::to_string(m));
  }
}

void testVehicleSwitching() {
  GameServer srv;
  require(srv.start(0, "127.0.0.1"), "GameServer start failed");
  uint16_t port = srv.port();

  TestClient alice, bob;
  require(alice.connect(port), "Alice connect");
  require(bob.connect(port), "Bob connect");

  {
    JsonValue j = JsonValue::object();
    j["type"] = "join"; j["name"] = "Driver"; j["outfit"] = "police"; j["accessory"] = "police_cap";
    alice.sendJson(j);
  }
  JsonValue wAlice = alice.waitFor([](const JsonValue& m) { return m.get("type").asString() == "welcome"; });
  std::string aliceId = wAlice.get("selfId").asString();

  {
    JsonValue j = JsonValue::object();
    j["type"] = "join"; j["name"] = "Observer"; j["outfit"] = "hoodie";
    bob.sendJson(j);
  }
  bob.waitFor([](const JsonValue& m) { return m.get("type").asString() == "welcome"; });

  for (const char* v : {"bicycle", "bike", "car", "police_car", "police_bike", "none"}) {
    JsonValue pkt = JsonValue::object();
    pkt["type"] = "vehicle"; pkt["vehicle"] = v;
    alice.sendJson(pkt);

    JsonValue upd = bob.waitFor([&](const JsonValue& m) {
      return m.get("type").asString() == "player_vehicle" && m.get("id").asString() == aliceId;
    }, 3000, std::string("vehicle ") + v);
    require(upd.get("vehicle").asString() == v, std::string("Vehicle update mismatch for ") + v);
  }

  alice.close();
  bob.close();
  srv.stop();
}

void test110AutonomousBots() {
  const auto& npcs = WorldData::instance().npcs();
  int police = 0, workers = 0, shops = 0, civs = 0;
  int sweepers = 0, techs = 0;
  int males = 0, females = 0, kids = 0;

  for (const auto& n : npcs) {
    if (n.botGroup == "police") police++;
    else if (n.botGroup == "worker") {
      workers++;
      if (n.workAction == "sweep") sweepers++;
      else if (n.workAction == "repair") techs++;
    }
    else if (n.botGroup == "shopkeeper") shops++;
    else if (n.botGroup == "civilian") civs++;

    if (n.gender == "male") males++;
    else if (n.gender == "female") females++;
    if (n.ageGroup == "kid") kids++;
  }

  require(police == 20, "Expected 20 police bots");
  require(workers == 20, "Expected 20 worker bots");
  require(shops == 30, "Expected 30 shopkeeper bots");
  require(civs == 40, "Expected 40 civilian bots");
  require(sweepers == 10, "Expected 10 sweepers");
  require(techs == 10, "Expected 10 technicians");
  require(males >= 20, "Expected >= 20 male characters");
  require(females >= 20, "Expected >= 20 female characters");
  require(kids == 12, "Expected 12 kid characters");
}

} // namespace

int main() {
  struct TestCase {
    const char* name;
    void (*fn)();
  };

  const TestCase tests[] = {
    {"HTTP endpoints serve health and server status", testHttpEndpoints},
    {"Multi-user join, nearby chat, district chat, whisper, emotes, and seat interaction", testMultiplayerChatWhisperEmotesSeats},
    {"WorldData collision resolution keeps characters out of buildings", testCollisionResolution},
    {"Service users patrol and real-time city rules enforce civic score", testServiceUsersAndCityRules},
    {"Expanded map has 112 buildings, 20 streets with Main Streets, and zero overlaps", testExpandedMapLayout},
    {"Users and Police can switch between cars, bikes, bicycles, and police vehicles", testVehicleSwitching},
    {"110 autonomous bots include 20 police, 20 workers, 30 shopkeepers, 40 civilians (male, female, kids)", test110AutonomousBots},
  };

  int passed = 0;
  for (const auto& t : tests) {
    try {
      t.fn();
      std::cout << "[PASS] " << t.name << "\n";
      passed++;
    } catch (const std::exception& ex) {
      std::cerr << "[FAIL] " << t.name << " -> " << ex.what() << "\n";
      return 1;
    }
  }
  std::cout << "\nAll " << passed << "/" << (sizeof(tests) / sizeof(tests[0])) << " C++ tests passed!\n";
  return 0;
}
