#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace yorumachi {

struct Vec2 {
  double x = 0.0;
  double y = 0.0;
};

struct Zone {
  std::string id;
  std::string name;
  std::string jp;
  double x = 0;
  double y = 0;
  double w = 0;
  double h = 0;
};

struct Street {
  std::string id;
  std::string name;
  std::string jp;
  char orient = 'h'; // 'h' or 'v'
  double x = 0;
  double y = 0;
  double w = 0;
  double h = 0;
  bool isMain = false;
};

struct Building {
  std::string id;
  double x = 0;
  double y = 0;
  double w = 0;
  double h = 0;
  std::string type;
  std::string label;
  std::string jp;
  std::string accent;
  std::string marketKind;
};

struct Playground {
  std::string id;
  std::string name;
  std::string jp;
  double x = 0;
  double y = 0;
  double w = 0;
  double h = 0;
};

struct Interactable {
  std::string id;
  std::string type; // seat, bench, vending, shrine
  double x = 0;
  double y = 0;
  std::string dir;
  std::string label;
};

struct Tree {
  double x = 0;
  double y = 0;
  std::string kind; // sakura, maple, pine
};

struct CityRule {
  std::string id;
  std::string code;
  std::string title;
  std::string jp;
  int penalty = 0;
  std::string description;
};

struct NpcDef {
  std::string id;
  std::string name;
  std::string role;
  std::string roleType;
  std::string botGroup;   // service, police, worker, shopkeeper, civilian, market, traffic
  std::string gender;     // male, female
  std::string ageGroup;   // adult, kid
  std::string vehicle;    // none, bicycle, bike, car, police_car, police_bike
  std::string sellItem;
  std::string sellGoods;
  std::string workAction; // patrol, sweep, repair, tending, playing, commute
  int workPauseMs = 1400;
  bool carryingParcel = false;
  double x = 0;
  double y = 0;
  std::string dir = "down";
  std::string outfit;
  std::string hairStyle;
  std::string hairColor;
  std::string accentColor;
  std::string accessory;
  double speed = 70.0;
  std::vector<Vec2> patrol;
  std::vector<std::string> lines;
};

struct TrafficState {
  std::string ns = "green"; // green, yellow, red
  std::string ew = "red";
  int phaseRemaining = 6;
};

struct RuleEvaluation {
  std::string violation; // empty if none
  bool onRoad = false;
  bool inCrosswalk = false;
  bool crosswalkGreen = false;
  TrafficState traffic;
};

class WorldData {
public:
  static constexpr double WORLD_WIDTH = 5600.0;
  static constexpr double WORLD_HEIGHT = 4560.0;
  static constexpr double PLAYER_RADIUS = 16.0;
  static constexpr double TRAFFIC_CYCLE_SEC = 14.0;

  static const WorldData& instance();

  const std::vector<Zone>& zones() const { return zones_; }
  const std::vector<Street>& streets() const { return streets_; }
  const std::vector<Street>& connectorStreets() const { return connectorStreets_; }
  const std::vector<Building>& buildings() const { return buildings_; }
  const std::vector<Playground>& playgrounds() const { return playgrounds_; }
  const std::vector<Interactable>& interactables() const { return interactables_; }
  const std::vector<Tree>& trees() const { return trees_; }
  const std::vector<Vec2>& spawnPoints() const { return spawnPoints_; }
  const std::vector<CityRule>& cityRules() const { return cityRules_; }
  const std::vector<NpcDef>& npcs() const { return npcs_; }

  const Zone& getZoneAt(double x, double y) const;
  TrafficState getTrafficState(int64_t nowMs) const;
  bool isOnHorizontalRoad(double x, double y) const;
  bool isOnVerticalRoad(double x, double y) const;
  bool isInNSCrosswalk(double x, double y) const;
  bool isInEWCrosswalk(double x, double y) const;
  bool isInQuietZone(double x, double y) const;
  RuleEvaluation evaluatePositionRules(double x, double y, bool isSprinting, int64_t nowMs, const std::string& vehicle = "none") const;
  Vec2 resolveCollisions(double x, double y, double radius = PLAYER_RADIUS) const;
  double getGroundHeight(double x, double y) const;

private:
  WorldData();

  std::vector<Zone> zones_;
  std::vector<Street> streets_;
  std::vector<Street> connectorStreets_;
  std::vector<Building> buildings_;
  std::vector<Playground> playgrounds_;
  std::vector<Interactable> interactables_;
  std::vector<Tree> trees_;
  std::vector<Vec2> spawnPoints_;
  std::vector<CityRule> cityRules_;
  std::vector<NpcDef> npcs_;
};

} // namespace yorumachi
