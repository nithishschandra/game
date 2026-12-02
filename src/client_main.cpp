#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif

#include <windows.h>
#include <windowsx.h>
#include <GL/gl.h>

#include "audio_winmm.hpp"
#include "hud_ui.hpp"
#include "json.hpp"
#include "renderer3d.hpp"
#include "world_data.hpp"
#include "ws_net.hpp"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <unordered_map>
#include <vector>

namespace yorumachi {

namespace {

int64_t nowMs() {
  return std::chrono::duration_cast<std::chrono::milliseconds>(
    std::chrono::system_clock::now().time_since_epoch()
  ).count();
}

ClientEntity parseEntityJson(const JsonValue& j, bool isNpc) {
  ClientEntity e;
  e.isNpc = isNpc;
  e.id = j.get("id").asString();
  e.name = j.get("name").asString();
  e.role = j.get("role").asString();
  e.roleType = j.get("roleType").asString();
  e.botGroup = j.get("botGroup").asString();
  e.gender = j.get("gender").asString("female");
  e.ageGroup = j.get("ageGroup").asString("adult");
  e.vehicle = j.get("vehicle").asString("none");
  e.workAction = j.get("workAction").asString();
  e.sellItem = j.get("sellItem").asString();
  e.outfit = j.get("outfit").asString("hoodie");
  e.hairStyle = j.get("hairStyle").asString("short");
  e.hairColor = j.get("hairColor").asString("#1e293b");
  e.accentColor = j.get("accentColor").asString("#f472b6");
  e.accessory = j.get("accessory").asString("none");
  e.status = j.get("status").asString();
  if (j.get("itemBadge").isString()) e.itemBadge = j.get("itemBadge").asString();
  if (j.get("sittingOn").isString()) e.sittingOn = j.get("sittingOn").asString();
  e.carryingParcel = j.get("carryingParcel").asBool();
  e.typing = j.get("typing").asBool();
  e.moving = j.get("moving").asBool();
  e.x = j.get("x").asDouble();
  e.y = j.get("y").asDouble();
  e.targetX = e.x;
  e.targetY = e.y;
  e.dir = j.get("dir").asString("down");
  return e;
}

struct AppState {
  HWND hwnd = nullptr;
  HDC hdc = nullptr;
  HGLRC hglrc = nullptr;
  int winW = 1280;
  int winH = 780;
  bool running = true;

  std::string host = "127.0.0.1";
  uint16_t port = 3000;
  WsClient ws;
  int64_t nextReconnectMs = 0;

  Renderer3D renderer;
  HudUI hud;
  GameAudio audio;

  std::unordered_map<std::string, ClientEntity> players;
  std::unordered_map<std::string, ClientEntity> npcs;
  std::unordered_map<std::string, std::string> occupiedSeats;
  std::unordered_map<std::string, std::vector<SpeechBubble>> bubbles;
  std::unordered_map<std::string, ActiveEmote> emotes;

  float camX = 800.0f;
  float camZ = 660.0f;
  float camZoom = 1.0f;

  bool hasWalkTarget = false;
  float walkX = 0.0f;
  float walkZ = 0.0f;

  std::string nearestSpotId;
  std::string nearestSpotLabel;
  double nearestSpotX = 0.0;
  double nearestSpotY = 0.0;

  bool keys[256]{};
  int64_t lastMoveNetMs = 0;

  HudCallbacks callbacks;

  void sendJson(const JsonValue& v) {
    if (ws.isConnected()) ws.sendText(v.dump());
  }

  void pushChatEntry(const ChatEntry& ce) {
    hud.chatLog.push_back(ce);
    if (hud.chatLog.size() > 60) hud.chatLog.erase(hud.chatLog.begin());
  }

  void pushBubble(const std::string& senderId, const std::string& text, bool isWhisper, int64_t tMs) {
    auto& list = bubbles[senderId];
    list.push_back({text, tMs, isWhisper});
    if (list.size() > 3) list.erase(list.begin());
  }

  void updateNearestInteractable() {
    nearestSpotId.clear();
    nearestSpotLabel.clear();
    auto sit = players.find(hud.selfId);
    if (sit == players.end()) return;
    const ClientEntity& self = sit->second;

    double bestDist = 92.0;
    for (const auto& sp : WorldData::instance().interactables()) {
      double d = std::hypot(sp.x - self.x, sp.y - self.y);
      if (d < bestDist) {
        bestDist = d;
        nearestSpotId = sp.id;
        nearestSpotLabel = (self.sittingOn == sp.id) ? "Stand Up" : sp.label;
        nearestSpotX = sp.x;
        nearestSpotY = sp.y;
      }
    }

    // Service NPCs & Market sellers take priority if closer or within 85 units
    for (const auto& [id, npc] : npcs) {
      if (npc.botGroup != "service" && npc.botGroup != "market") continue;
      double d = std::hypot(npc.x - self.x, npc.y - self.y);
      if (d < 85.0 && d <= bestDist) {
        bestDist = d;
        nearestSpotId = npc.id;
        nearestSpotLabel = "Talk to " + npc.name;
        nearestSpotX = npc.x;
        nearestSpotY = npc.y;
      }
    }
  }

  void handleInteractKey() {
    if (!hud.joined || nearestSpotId.empty()) return;
    JsonValue p = JsonValue::object();
    p["type"] = "interact";
    p["targetId"] = nearestSpotId;
    sendJson(p);
  }

  void setupCallbacks() {
    callbacks.onJoin = [this](const JoinProfile& prof) {
      if (!ws.isConnected()) {
        ws.connect(host, port, "/");
      }
      JsonValue j = JsonValue::object();
      j["type"] = "join";
      j["name"] = prof.name;
      j["gender"] = prof.gender;
      j["ageGroup"] = prof.ageGroup;
      j["outfit"] = prof.outfit;
      j["hairStyle"] = prof.hairStyle;
      j["hairColor"] = prof.hairColor;
      j["accentColor"] = prof.accentColor;
      j["accessory"] = prof.accessory;
      j["status"] = prof.status;
      j["vehicle"] = hud.currentVehicle();
      sendJson(j);
      hud.activeInput = 0;
    };

    callbacks.onSendChat = [this](const std::string& channel, const std::string& targetId, const std::string& text) {
      JsonValue c = JsonValue::object();
      c["type"] = "chat";
      c["channel"] = channel;
      if (!targetId.empty()) c["targetId"] = targetId;
      c["text"] = text;
      sendJson(c);
    };

    callbacks.onTypingChanged = [this](bool typing) {
      JsonValue t = JsonValue::object();
      t["type"] = "typing";
      t["typing"] = typing;
      sendJson(t);
    };

    callbacks.onEmote = [this](const std::string& emote) {
      JsonValue e = JsonValue::object();
      e["type"] = "emote";
      e["emote"] = emote;
      sendJson(e);
    };

    callbacks.onVehicleChanged = [this](const std::string& veh) {
      JsonValue v = JsonValue::object();
      v["type"] = "vehicle";
      v["vehicle"] = veh;
      sendJson(v);
      auto it = players.find(hud.selfId);
      if (it != players.end()) {
        it->second.vehicle = veh;
        it->second.sittingOn.clear();
      }
    };

    callbacks.onTeleport = [this](const std::string& district) {
      // Check if server landmark shortcut exists, else resolve district center + walk/move
      hasWalkTarget = false;
      if (district == "station" || district == "yokocho" || district == "shrine" || district == "arcade") {
        JsonValue tp = JsonValue::object();
        tp["type"] = "teleport";
        tp["district"] = district;
        sendJson(tp);
      } else {
        for (const auto& z : WorldData::instance().zones()) {
          if (z.id == district) {
            Vec2 pos = WorldData::instance().resolveCollisions(z.x + z.w * 0.5, z.y + z.h * 0.5);
            auto it = players.find(hud.selfId);
            if (it != players.end()) {
              it->second.x = pos.x;
              it->second.y = pos.y;
              it->second.sittingOn.clear();
              JsonValue mv = JsonValue::object();
              mv["type"] = "move";
              mv["x"] = pos.x;
              mv["y"] = pos.y;
              mv["dir"] = it->second.dir;
              mv["moving"] = false;
              mv["sprinting"] = false;
              sendJson(mv);
            }
            break;
          }
        }
      }
    };

    callbacks.onToggleTheme = [this]() {
      if (hud.themeName == "night") hud.themeName = "sunset";
      else if (hud.themeName == "sunset") hud.themeName = "day";
      else hud.themeName = "night";
    };

    callbacks.onToggleSound = [this]() {
      hud.soundEnabled = !hud.soundEnabled;
      audio.setEnabled(hud.soundEnabled);
    };

    callbacks.onWalkTo = [this](double x, double y) {
      hasWalkTarget = true;
      walkX = static_cast<float>(x);
      walkZ = static_cast<float>(y);
    };

    callbacks.onSelectPlayer = [this](const std::string& id) {
      hud.selectedPlayerId = id;
    };
  }

  void processPackets(int64_t tMs) {
    if (!ws.isConnected()) {
      if (tMs >= nextReconnectMs) {
        nextReconnectMs = tMs + 2500;
        if (ws.connect(host, port, "/")) {
          if (hud.joined && callbacks.onJoin) {
            // Re-join cleanly if disconnected while playing
            callbacks.onJoin(hud.joinProfile);
          }
        }
      }
      return;
    }

    auto msgs = ws.pollMessages();
    for (const auto& raw : msgs) {
      JsonValue j;
      if (!JsonValue::parse(raw, j) || !j.isObject()) continue;
      std::string type = j.get("type").asString();

      if (type == "welcome") {
        hud.joined = true;
        hud.selfId = j.get("selfId").asString();
        hud.civicScore = j.get("civicScore").asInt(100);

        players.clear();
        for (const auto& pj : j.get("players").asArray()) {
          ClientEntity p = parseEntityJson(pj, false);
          players[p.id] = p;
        }
        npcs.clear();
        for (const auto& nj : j.get("npcs").asArray()) {
          ClientEntity n = parseEntityJson(nj, true);
          npcs[n.id] = n;
        }
        occupiedSeats.clear();
        for (const auto& [sid, pid] : j.get("occupiedSeats").asObject()) {
          if (pid.isString()) occupiedSeats[sid] = pid.asString();
        }
        hud.chatLog.clear();
        for (const auto& hj : j.get("history").asArray()) {
          ChatEntry ce;
          if (hj.get("type").asString() == "system") {
            ce.isSystem = true;
            ce.text = hj.get("text").asString();
          } else {
            ce.channel = hj.get("channel").asString("nearby");
            ce.senderId = hj.get("senderId").asString();
            ce.senderName = hj.get("senderName").asString();
            ce.senderAccent = hj.get("senderAccent").asString("#f472b6");
            ce.targetId = hj.get("targetId").asString();
            ce.targetName = hj.get("targetName").asString();
            ce.text = hj.get("text").asString();
          }
          pushChatEntry(ce);
        }
        if (auto sit = players.find(hud.selfId); sit != players.end()) {
          camX = static_cast<float>(sit->second.x);
          camZ = static_cast<float>(sit->second.y);
        }
        hud.showToast("Connected to YoruMachi C++20 Server!", false, tMs);
      } else if (type == "player_joined") {
        ClientEntity p = parseEntityJson(j.get("player"), false);
        players[p.id] = p;
      } else if (type == "player_left") {
        players.erase(j.get("id").asString());
      } else if (type == "player_moved") {
        std::string id = j.get("id").asString();
        auto it = players.find(id);
        if (it != players.end()) {
          if (id == hud.selfId && !j.get("sittingOn").isString() && hasWalkTarget) {
            // Keep own client prediction except for teleports / seats
          }
          it->second.targetX = j.get("x").asDouble();
          it->second.targetY = j.get("y").asDouble();
          if (id == hud.selfId && std::hypot(it->second.x - it->second.targetX, it->second.y - it->second.targetY) > 120.0) {
            it->second.x = it->second.targetX;
            it->second.y = it->second.targetY;
          }
          it->second.dir = j.get("dir").asString("down");
          it->second.moving = j.get("moving").asBool();
          it->second.sittingOn = j.get("sittingOn").isString() ? j.get("sittingOn").asString() : "";
          if (!it->second.sittingOn.empty() && id == hud.selfId) {
            it->second.x = it->second.targetX;
            it->second.y = it->second.targetY;
            hasWalkTarget = false;
          }
        }
      } else if (type == "player_typing") {
        auto it = players.find(j.get("id").asString());
        if (it != players.end()) it->second.typing = j.get("typing").asBool();
      } else if (type == "player_emote") {
        std::string id = j.get("id").asString();
        emotes[id] = {j.get("emote").asString(), tMs};
      } else if (type == "player_item") {
        auto it = players.find(j.get("id").asString());
        if (it != players.end()) it->second.itemBadge = j.get("itemBadge").asString();
        audio.playVending();
      } else if (type == "player_status") {
        auto it = players.find(j.get("id").asString());
        if (it != players.end()) it->second.status = j.get("status").asString();
      } else if (type == "player_vehicle") {
        auto it = players.find(j.get("id").asString());
        if (it != players.end()) it->second.vehicle = j.get("vehicle").asString("none");
      } else if (type == "seat_update") {
        std::string sid = j.get("seatId").asString();
        if (j.get("playerId").isString()) occupiedSeats[sid] = j.get("playerId").asString();
        else occupiedSeats.erase(sid);
      } else if (type == "npcs_sync") {
        for (const auto& u : j.get("npcs").asArray()) {
          auto it = npcs.find(u.get("id").asString());
          if (it != npcs.end()) {
            it->second.targetX = u.get("x").asDouble();
            it->second.targetY = u.get("y").asDouble();
            it->second.dir = u.get("dir").asString("down");
            it->second.moving = u.get("moving").asBool();
          }
        }
      } else if (type == "chat") {
        ChatEntry ce;
        ce.channel = j.get("channel").asString("nearby");
        ce.senderId = j.get("senderId").asString();
        ce.senderName = j.get("senderName").asString();
        ce.senderAccent = j.get("senderAccent").asString("#f472b6");
        ce.targetId = j.get("targetId").asString();
        ce.targetName = j.get("targetName").asString();
        ce.text = j.get("text").asString();
        pushChatEntry(ce);
        pushBubble(ce.senderId, ce.text, ce.channel == "whisper", tMs);
        audio.playChatPop(ce.channel == "whisper");
      } else if (type == "system") {
        ChatEntry ce;
        ce.isSystem = true;
        ce.text = j.get("text").asString();
        pushChatEntry(ce);
        if (ce.text.find("shrine bell") != std::string::npos) audio.playShrineBell();
      } else if (type == "rule_event") {
        hud.civicScore = j.get("civicScore").asInt(hud.civicScore);
        bool viol = (j.get("severity").asString() == "violation");
        hud.showToast(j.get("title").asString() + ": " + j.get("message").asString(), viol, tMs);
      }
    }
  }

  void updateSimulation(float dt, int64_t tMs) {
    // Interpolate NPCs and remote players
    float alpha = std::min(1.0f, dt * 10.0f);
    for (auto& [id, npc] : npcs) {
      npc.x += (npc.targetX - npc.x) * alpha;
      npc.y += (npc.targetY - npc.y) * alpha;
    }
    for (auto& [id, p] : players) {
      if (id == hud.selfId) continue;
      p.x += (p.targetX - p.x) * alpha;
      p.y += (p.targetY - p.y) * alpha;
    }

    if (!hud.joined) {
      // Gentle cinematic pan before joining
      camX = 820.0f + std::sin(static_cast<float>(tMs % 60000) * 0.00025f) * 180.0f;
      camZ = 660.0f + std::cos(static_cast<float>(tMs % 60000) * 0.00020f) * 140.0f;
      return;
    }

    auto sit = players.find(hud.selfId);
    if (sit == players.end()) return;
    ClientEntity& self = sit->second;

    double dx = 0.0, dy = 0.0;
    bool typingInUi = (hud.activeInput != 0);
    bool sprinting = false;
    if (!typingInUi) {
      if (keys['W'] || keys[VK_UP]) dy -= 1.0;
      if (keys['S'] || keys[VK_DOWN]) dy += 1.0;
      if (keys['A'] || keys[VK_LEFT]) dx -= 1.0;
      if (keys['D'] || keys[VK_RIGHT]) dx += 1.0;
      sprinting = (keys[VK_SHIFT] != 0);
    }

    bool manualMove = (dx != 0.0 || dy != 0.0);
    if (manualMove) {
      hasWalkTarget = false;
    } else if (hasWalkTarget) {
      double wdx = walkX - self.x;
      double wdy = walkZ - self.y;
      double wd = std::hypot(wdx, wdy);
      if (wd < 10.0) {
        hasWalkTarget = false;
      } else {
        dx = wdx / wd;
        dy = wdy / wd;
      }
    }

    bool wasMoving = self.moving;
    if (dx != 0.0 || dy != 0.0) {
      double len = std::hypot(dx, dy);
      dx /= len;
      dy /= len;

      double baseSpeed = 175.0;
      if (self.vehicle == "bicycle") baseSpeed = 235.0;
      else if (self.vehicle == "bike") baseSpeed = 320.0;
      else if (self.vehicle == "car" || self.vehicle == "police_car") baseSpeed = 365.0;
      else if (self.vehicle == "police_bike") baseSpeed = 345.0;
      if (sprinting) baseSpeed *= 1.38;

      Vec2 resolved = WorldData::instance().resolveCollisions(
        self.x + dx * baseSpeed * dt,
        self.y + dy * baseSpeed * dt
      );
      self.x = resolved.x;
      self.y = resolved.y;
      self.sittingOn.clear();
      self.moving = true;
      self.dir = (std::abs(dx) > std::abs(dy)) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");

      if (tMs - lastMoveNetMs >= 55) {
        lastMoveNetMs = tMs;
        JsonValue mv = JsonValue::object();
        mv["type"] = "move";
        mv["x"] = self.x;
        mv["y"] = self.y;
        mv["dir"] = self.dir;
        mv["moving"] = true;
        mv["sprinting"] = sprinting;
        sendJson(mv);
      }
    } else {
      self.moving = false;
      if (wasMoving) {
        JsonValue mv = JsonValue::object();
        mv["type"] = "move";
        mv["x"] = self.x;
        mv["y"] = self.y;
        mv["dir"] = self.dir;
        mv["moving"] = false;
        mv["sprinting"] = false;
        sendJson(mv);
      }
    }

    camX += (static_cast<float>(self.x) - camX) * std::min(1.0f, dt * 8.0f);
    camZ += (static_cast<float>(self.y) - camZ) * std::min(1.0f, dt * 8.0f);
    updateNearestInteractable();
  }

  void handleWorldClick(float mx, float my) {
    float wx = 0, wz = 0;
    if (!renderer.raycastGround(static_cast<int>(mx), static_cast<int>(my), winW, winH, 0.0f, wx, wz)) return;

    // Check if user clicked on a player or NPC/service citizen first
    double bestD = 32.0;
    std::string hitId;
    for (const auto& [id, p] : players) {
      double d = std::hypot(p.x - wx, p.y - wz);
      if (d < bestD) { bestD = d; hitId = id; }
    }
    for (const auto& [id, n] : npcs) {
      double d = std::hypot(n.x - wx, n.y - wz);
      if (d < bestD) { bestD = d; hitId = id; }
    }
    if (!hitId.empty()) {
      hud.selectedPlayerId = hitId;
      return;
    }

    hasWalkTarget = true;
    walkX = std::clamp(wx, 20.0f, static_cast<float>(WorldData::WORLD_WIDTH - 20.0));
    walkZ = std::clamp(wz, 20.0f, static_cast<float>(WorldData::WORLD_HEIGHT - 20.0));
  }

  void renderFrame(float dt, float timeSec, int64_t tMs) {
    float eyeDistY = 470.0f / camZoom;
    float eyeDistZ = 450.0f / camZoom;
    renderer.beginFrame3D(0, 0, winW, winH, winW, winH,
                          camX, eyeDistY, camZ + eyeDistZ,
                          camX, 22.0f, camZ,
                          42.0f, hud.themeName, true);

    renderer.drawWorld(dt, timeSec, hud.themeName, camX, camZ, occupiedSeats,
                       nearestSpotId, hasWalkTarget, walkX, walkZ);

    // Draw NPCs within view range + Players
    for (auto& [id, npc] : npcs) {
      if (std::abs(npc.x - camX) > 1550.0 || std::abs(npc.y - camZ) > 1350.0) continue;
      renderer.drawCharacter(npc, timeSec, false, id == hud.selectedPlayerId);
    }
    for (auto& [id, p] : players) {
      renderer.drawCharacter(p, timeSec, id == hud.selfId, id == hud.selectedPlayerId);
    }

    // 2D World-Projected Overlays & Full HUD
    hud.drawWorldOverlays(renderer, winW, winH, timeSec, tMs, players, npcs, bubbles, emotes,
                          nearestSpotId, nearestSpotLabel, nearestSpotX, nearestSpotY, camX, camZ);

    hud.drawHUD(renderer, winW, winH, timeSec, tMs, players, npcs, camX, camZ, camZoom);

    SwapBuffers(hdc);
  }
};

AppState* gApp = nullptr;

LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
  switch (msg) {
    case WM_SIZE: {
      if (gApp) {
        gApp->winW = std::max(1, static_cast<int>(LOWORD(lParam)));
        gApp->winH = std::max(1, static_cast<int>(HIWORD(lParam)));
      }
      return 0;
    }
    case WM_KEYDOWN: {
      if (gApp) {
        int vk = static_cast<int>(wParam);
        if (vk >= 0 && vk < 256) gApp->keys[vk] = true;
        if (gApp->hud.joined && gApp->hud.activeInput == 0 && vk == 'E') {
          gApp->handleInteractKey();
          return 0;
        }
        gApp->hud.handleKeyDown(vk, gApp->callbacks);
      }
      return 0;
    }
    case WM_KEYUP: {
      if (gApp) {
        int vk = static_cast<int>(wParam);
        if (vk >= 0 && vk < 256) gApp->keys[vk] = false;
      }
      return 0;
    }
    case WM_CHAR: {
      if (gApp) {
        gApp->hud.handleChar(static_cast<uint32_t>(wParam), gApp->callbacks);
      }
      return 0;
    }
    case WM_LBUTTONDOWN: {
      if (gApp) {
        float mx = static_cast<float>(GET_X_LPARAM(lParam));
        float my = static_cast<float>(GET_Y_LPARAM(lParam));
        if (!gApp->hud.handleClick(mx, my, gApp->winW, gApp->winH, gApp->players, gApp->npcs, gApp->callbacks)) {
          gApp->handleWorldClick(mx, my);
        }
      }
      return 0;
    }
    case WM_MOUSEWHEEL: {
      if (gApp && gApp->hud.joined) {
        int delta = GET_WHEEL_DELTA_WPARAM(wParam);
        gApp->camZoom = std::clamp(gApp->camZoom + (delta > 0 ? 0.12f : -0.12f), 0.55f, 1.85f);
      }
      return 0;
    }
    case WM_KILLFOCUS: {
      if (gApp) std::fill(std::begin(gApp->keys), std::end(gApp->keys), false);
      return 0;
    }
    case WM_CLOSE:
    case WM_DESTROY: {
      if (gApp) gApp->running = false;
      PostQuitMessage(0);
      return 0;
    }
  }
  return DefWindowProcW(hwnd, msg, wParam, lParam);
}

bool initWindowAndGL(AppState& app) {
  HINSTANCE hInst = GetModuleHandleW(nullptr);
  WNDCLASSEXW wc{};
  wc.cbSize = sizeof(wc);
  wc.style = CS_HREDRAW | CS_VREDRAW | CS_OWNDC;
  wc.lpfnWndProc = WndProc;
  wc.hInstance = hInst;
  wc.hCursor = LoadCursor(nullptr, IDC_ARROW);
  wc.lpszClassName = L"YoruMachi3DClient";
  if (!RegisterClassExW(&wc)) return false;

  app.hwnd = CreateWindowExW(
    0, wc.lpszClassName, L"YoruMachi 3D - C++20 Native Client",
    WS_OVERLAPPEDWINDOW | WS_VISIBLE,
    CW_USEDEFAULT, CW_USEDEFAULT, app.winW, app.winH,
    nullptr, nullptr, hInst, nullptr
  );
  if (!app.hwnd) return false;

  app.hdc = GetDC(app.hwnd);
  PIXELFORMATDESCRIPTOR pfd{};
  pfd.nSize = sizeof(pfd);
  pfd.nVersion = 1;
  pfd.dwFlags = PFD_DRAW_TO_WINDOW | PFD_SUPPORT_OPENGL | PFD_DOUBLEBUFFER;
  pfd.iPixelType = PFD_TYPE_RGBA;
  pfd.cColorBits = 32;
  pfd.cDepthBits = 24;
  pfd.cStencilBits = 8;
  pfd.iLayerType = PFD_MAIN_PLANE;

  int pf = ChoosePixelFormat(app.hdc, &pfd);
  if (!pf || !SetPixelFormat(app.hdc, pf, &pfd)) return false;

  app.hglrc = wglCreateContext(app.hdc);
  if (!app.hglrc || !wglMakeCurrent(app.hdc, app.hglrc)) return false;

  app.renderer.initGL();
  return true;
}

} // namespace
} // namespace yorumachi

int main(int argc, char** argv) {
  yorumachi::AppState app;
  if (argc >= 2) app.host = argv[1];
  if (argc >= 3) app.port = static_cast<uint16_t>(std::atoi(argv[2]));

  yorumachi::gApp = &app;
  if (!yorumachi::initWindowAndGL(app)) {
    MessageBoxW(nullptr, L"Failed to initialize OpenGL window.", L"YoruMachi Error", MB_ICONERROR);
    return 1;
  }

  app.setupCallbacks();
  app.ws.connect(app.host, app.port, "/");

  auto t0 = std::chrono::steady_clock::now();
  auto prev = t0;

  MSG msg{};
  while (app.running) {
    while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) {
      if (msg.message == WM_QUIT) {
        app.running = false;
        break;
      }
      TranslateMessage(&msg);
      DispatchMessageW(&msg);
    }
    if (!app.running) break;

    auto cur = std::chrono::steady_clock::now();
    float dt = std::min(0.05f, std::chrono::duration<float>(cur - prev).count());
    float timeSec = std::chrono::duration<float>(cur - t0).count();
    prev = cur;

    int64_t tMs = yorumachi::nowMs();
    app.processPackets(tMs);
    app.updateSimulation(dt, tMs);
    app.renderFrame(dt, timeSec, tMs);

    Sleep(4); // Yield CPU gently (~60-120fps)
  }

  app.ws.close();
  app.renderer.cleanup();
  wglMakeCurrent(nullptr, nullptr);
  if (app.hglrc) wglDeleteContext(app.hglrc);
  if (app.hdc && app.hwnd) ReleaseDC(app.hwnd, app.hdc);
  return 0;
}
