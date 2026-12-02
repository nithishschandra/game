#pragma once

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif

#include <windows.h>
#include <GL/gl.h>

#include "world_data.hpp"

#include <cstdint>
#include <string>
#include <unordered_map>
#include <vector>

namespace yorumachi {

struct RGBf {
  float r = 1.0f, g = 1.0f, b = 1.0f;
};

struct ProjectedPoint {
  float x = -9999.0f;
  float y = -9999.0f;
  float depth = 99999.0f;
  bool visible = false;
};

struct ClientEntity {
  std::string id;
  std::string name;
  std::string role;
  std::string roleType;
  std::string botGroup;
  std::string gender = "female";
  std::string ageGroup = "adult";
  std::string vehicle = "none";
  std::string workAction;
  std::string sellItem;
  std::string outfit = "hoodie";
  std::string hairStyle = "short";
  std::string hairColor = "#1e293b";
  std::string accentColor = "#f472b6";
  std::string accessory = "none";
  std::string status;
  std::string itemBadge;
  std::string sittingOn;
  bool carryingParcel = false;
  bool isNpc = false;
  bool typing = false;
  bool moving = false;
  double x = 0;
  double y = 0;
  double targetX = 0;
  double targetY = 0;
  std::string dir = "down";
  float renderYaw = 0.0f;
  bool yawInit = false;
};

struct TextTexture {
  GLuint tex = 0;
  int w = 0;
  int h = 0;
};

class Renderer3D {
public:
  Renderer3D();
  ~Renderer3D();

  void initGL();
  void cleanup();

  void beginFrame3D(int vpX, int vpY, int vpW, int vpH, int winW, int winH,
                    float eyeX, float eyeY, float eyeZ,
                    float targetX, float targetY, float targetZ,
                    float fovDeg, const std::string& themeName, bool clearScreen = true);

  void begin2DOverlay(int winW, int winH);
  void end2DOverlay();

  ProjectedPoint project(float wx, float wy, float wz) const;
  bool raycastGround(int mouseX, int mouseY, int winW, int winH, float planeY, float& outX, float& outZ) const;

  void drawWorld(float dt, float timeSec, const std::string& themeName, float camX, float camZ,
                 const std::unordered_map<std::string, std::string>& occupiedSeats,
                 const std::string& nearestSpotId, bool hasWalkTarget, float walkX, float walkZ);

  void drawCharacter(ClientEntity& c, float timeSec, bool isSelf, bool isSelected,
                     bool overrideGround = false, float groundOverride = 0.0f,
                     bool overrideYaw = false, float yawOverride = 0.0f, bool hideRings = false);

  void drawPedestal(const std::string& accentHex);

  // Crisp 2D UI & Text Drawing Helpers
  void drawRect2D(float x, float y, float w, float h, RGBf col, float alpha = 1.0f);
  void drawRectOutline2D(float x, float y, float w, float h, RGBf col, float alpha = 1.0f, float lineW = 1.5f);
  void drawCircle2D(float cx, float cy, float r, RGBf col, float alpha = 1.0f);
  TextTexture getTextTexture(const std::string& utf8Text, int fontPx, RGBf col, bool bold = false, int maxWidth = 0);
  void drawText2D(const std::string& utf8Text, float x, float y, int fontPx, RGBf col, float alpha = 1.0f, bool bold = false, int align = 0 /*0=left,1=center,2=right*/, int maxWidth = 0);

  static RGBf hexToRgb(const std::string& hex);

private:
  struct DrawOpts {
    float x = 0, y = 0, z = 0;
    float rx = 0, ry = 0, rz = 0;
    float sx = 1, sy = 1, sz = 1;
    RGBf color{1, 1, 1};
    float alpha = 1.0f;
    RGBf emissive{0, 0, 0};
    float emissiveIntensity = 0.0f;
    float spec = 0.12f;
    GLuint texture = 0;
    bool doubleSided = false;
    bool noDepthWrite = false;
  };

  struct Petal { float x, y, h, vx, vy, vh, size, phase; };
  std::vector<Petal> petals_;

  GLuint dlBox_ = 0;
  GLuint dlPlane_ = 0;
  GLuint dlCyl_ = 0;
  GLuint dlCone_ = 0;
  GLuint dlSphere_ = 0;
  GLuint dlGable_ = 0;
  GLuint dlHip_ = 0;
  GLuint dlRing_ = 0;
  bool glInited_ = false;

  double viewMat_[16]{};
  double projMat_[16]{};
  double invViewProj_[16]{};
  int vpW_ = 1, vpH_ = 1;

  std::unordered_map<std::string, GLuint> signTexCache_;
  std::unordered_map<std::string, TextTexture> textCache_;

  void buildDisplayLists();
  void drawMesh(GLuint dl, const DrawOpts& o);
  GLuint getSignTexture(const Building& b);
  void drawSlab(double x, double y, double w, double h, float height, RGBf col, bool hasCurb, RGBf curbCol);
  void drawCrosswalk(double x, double y, double w, double h, bool horiz);
  void drawTrafficSignal(double x, double z, RGBf col, float glowAlpha);
  void drawStreetLamp(double x, double z, float glowAlpha);
  void drawBuilding(const Building& b, float timeSec, float glowAlpha);
  void drawKoiPond(const Building& b, float timeSec, float glowAlpha);
  void drawPlayground(const Playground& pg, float timeSec);
  void drawToriiGate();
  void drawInteractable(const Interactable& spot, bool occupied, bool nearby, float timeSec, float glowAlpha);
  void drawTree(const Tree& t, float timeSec);
  void drawOverheadLanterns(float timeSec, float glowAlpha);
  void drawTrainOverpass(float timeSec, float glowAlpha, float camX, float camZ);
};

} // namespace yorumachi
