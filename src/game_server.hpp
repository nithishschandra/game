#pragma once

#include "json.hpp"
#include "world_data.hpp"
#include "ws_net.hpp"

#include <atomic>
#include <cstdint>
#include <mutex>
#include <string>
#include <thread>
#include <unordered_map>
#include <vector>

namespace yorumachi {

struct PlayerState {
  uint64_t connId = 0;
  std::string id;
  std::string name;
  std::string outfit = "hoodie";
  std::string hairStyle = "short";
  std::string hairColor = "#1e293b";
  std::string accentColor = "#f472b6";
  std::string accessory = "none";
  std::string vehicle = "none";
  std::string gender = "female";
  std::string ageGroup = "adult";
  double x = 480.0;
  double y = 520.0;
  std::string dir = "down";
  std::string sittingOn;
  bool typing = false;
  std::string itemBadge;
  std::string status;
  int civicScore = 100;
  bool sprinting = false;
  int64_t lastMovedAt = 0;
  std::unordered_map<std::string, int64_t> lastRuleTimes;
  std::vector<int64_t> chatTimestamps;
};

struct NpcRuntime {
  NpcDef def;
  double x = 0;
  double y = 0;
  std::string dir = "down";
  bool moving = false;
  size_t patrolIndex = 0;
  int64_t waitUntil = 0;
  size_t lineIndex = 0;
  int64_t lastSpokeAt = 0;
};

class GameServer {
public:
  static constexpr double PROXIMITY_RADIUS = 520.0;

  GameServer();
  ~GameServer();

  bool start(uint16_t port = 3000, const std::string& bindIp = "0.0.0.0");
  void stop();
  uint16_t port() const { return ws_.actualPort(); }

  size_t playerCount() const;
  bool teleportPlayerForTest(const std::string& playerId, double x, double y);

private:
  void onOpen(uint64_t connId);
  void onMessage(uint64_t connId, const std::string& raw);
  void onClose(uint64_t connId);

  void handleJoin(uint64_t connId, const JsonValue& msg);
  void handleMove(PlayerState& p, const JsonValue& msg);
  void handleTeleport(PlayerState& p, const JsonValue& msg);
  void handleChat(PlayerState& p, const JsonValue& msg);
  void handleTyping(PlayerState& p, const JsonValue& msg);
  void handleEmote(PlayerState& p, const JsonValue& msg);
  void handleInteract(PlayerState& p, const JsonValue& msg);
  void handleStatus(PlayerState& p, const JsonValue& msg);
  void handleVehicle(PlayerState& p, const JsonValue& msg);

  void maybeTriggerNpcReply(PlayerState& p, const std::string& text);
  bool applyRuleEvent(PlayerState& p, const std::string& ruleId, const std::string& severity, int delta, const std::string& message);
  void simLoop();

  void sendTo(uint64_t connId, const JsonValue& payload);
  void broadcast(const JsonValue& payload, const std::string& excludeId = "");
  void pushHistory(const JsonValue& entry);

  JsonValue publicPlayer(const PlayerState& p) const;
  JsonValue publicNpc(const NpcRuntime& n) const;

  WsServer ws_;
  mutable std::mutex mtx_;
  std::unordered_map<std::string, PlayerState> players_;
  std::unordered_map<uint64_t, std::string> connToPlayer_;
  std::unordered_map<std::string, std::string> occupiedSeats_;
  std::vector<NpcRuntime> npcs_;
  std::vector<JsonValue> chatHistory_;
  int64_t startTimeMs_ = 0;

  std::atomic<bool> running_{false};
  std::thread simThread_;
  std::atomic<uint64_t> idSeq_{1};
};

} // namespace yorumachi
