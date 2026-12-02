#pragma once

#include "json.hpp"
#include "renderer3d.hpp"
#include "world_data.hpp"

#include <cstdint>
#include <functional>
#include <string>
#include <unordered_map>
#include <vector>

namespace yorumachi {

struct SpeechBubble {
  std::string text;
  int64_t createdAtMs = 0;
  bool isWhisper = false;
};

struct ActiveEmote {
  std::string emote;
  int64_t startedAtMs = 0;
};

struct ChatEntry {
  bool isSystem = false;
  std::string channel; // nearby, all, whisper
  std::string senderId;
  std::string senderName;
  std::string senderAccent = "#f472b6";
  std::string targetId;
  std::string targetName;
  std::string text;
};

struct JoinProfile {
  std::string name = "Traveler";
  std::string gender = "female";
  std::string ageGroup = "adult";
  std::string outfit = "hoodie";
  std::string hairStyle = "short";
  std::string accessory = "headphones";
  std::string status = "Chilling in Tokyo";
  std::string hairColor = "#1e293b";
  std::string accentColor = "#f472b6";
};

struct HudCallbacks {
  std::function<void(const JoinProfile&)> onJoin;
  std::function<void(const std::string& channel, const std::string& targetId, const std::string& text)> onSendChat;
  std::function<void(bool typing)> onTypingChanged;
  std::function<void(const std::string& emote)> onEmote;
  std::function<void(const std::string& vehicle)> onVehicleChanged;
  std::function<void(const std::string& district)> onTeleport;
  std::function<void()> onToggleTheme;
  std::function<void()> onToggleSound;
  std::function<void(double x, double y)> onWalkTo;
  std::function<void(const std::string& playerId)> onSelectPlayer;
};

struct HitRect {
  float x = 0, y = 0, w = 0, h = 0;
  bool contains(float mx, float my) const { return mx >= x && mx <= x + w && my >= y && my <= y + h; }
};

class HudUI {
public:
  HudUI();

  bool joined = false;
  std::string themeName = "night";
  bool soundEnabled = false;
  int civicScore = 100;
  std::string selfId;
  std::string selectedPlayerId;
  std::string activeChannel = "nearby";
  std::string whisperTargetId;
  std::string whisperTargetName;

  // Drawers & Dropdowns
  bool citizensOpen = false;
  bool rulesOpen = false;
  bool vehicleMenuOpen = false;
  bool districtMenuOpen = false;

  // Toast
  std::string toastText;
  bool toastIsViolation = false;
  int64_t toastExpiresAtMs = 0;

  // Text input focus: 0 = none, 1 = joinName, 2 = joinStatus, 3 = chatInput
  int activeInput = 1;
  JoinProfile joinProfile;
  std::string chatInputText;
  std::vector<ChatEntry> chatLog;

  void showToast(const std::string& text, bool violation, int64_t nowMs);
  void drawWorldOverlays(Renderer3D& r, int winW, int winH, float timeSec, int64_t nowMs,
                         const std::unordered_map<std::string, ClientEntity>& players,
                         const std::unordered_map<std::string, ClientEntity>& npcs,
                         const std::unordered_map<std::string, std::vector<SpeechBubble>>& bubbles,
                         const std::unordered_map<std::string, ActiveEmote>& emotes,
                         const std::string& nearestSpotId, const std::string& nearestSpotLabel,
                         double nearestSpotX, double nearestSpotY, float camX, float camZ);

  void drawHUD(Renderer3D& r, int winW, int winH, float timeSec, int64_t nowMs,
               const std::unordered_map<std::string, ClientEntity>& players,
               const std::unordered_map<std::string, ClientEntity>& npcs,
               float camX, float camZ, float camZoom);

  // Returns true if UI consumed the click
  bool handleClick(float mx, float my, int winW, int winH,
                   const std::unordered_map<std::string, ClientEntity>& players,
                   const std::unordered_map<std::string, ClientEntity>& npcs,
                   const HudCallbacks& cb);

  bool handleChar(uint32_t codepoint, const HudCallbacks& cb);
  bool handleKeyDown(int vk, const HudCallbacks& cb);

  std::string currentVehicle() const;

private:
  struct ClickTarget {
    HitRect rect;
    std::function<void()> action;
  };
  std::vector<ClickTarget> clickTargets_;

  int charTypeIdx_ = 0;
  int outfitIdx_ = 0;
  int hairIdx_ = 0;
  int accIdx_ = 0;
  int hairColIdx_ = 0;
  int accColIdx_ = 0;
  int vehicleIdx_ = 0;

  void syncJoinFromIndices();
  void drawJoinOverlay(Renderer3D& r, int winW, int winH, float timeSec);
  void drawMinimap(Renderer3D& r, float x, float y, float w, float h,
                   const std::unordered_map<std::string, ClientEntity>& players,
                   const std::unordered_map<std::string, ClientEntity>& npcs,
                   float camX, float camZ, float camZoom, int winW, int winH);
};

} // namespace yorumachi
