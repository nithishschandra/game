#include "renderer3d.hpp"

#include <algorithm>
#include <cctype>
#include <chrono>
#include <cmath>
#include <cstring>

namespace yorumachi {

namespace {

constexpr double kPi = 3.14159265358979323846;

int64_t currentEpochMs() {
  return std::chrono::duration_cast<std::chrono::milliseconds>(
    std::chrono::system_clock::now().time_since_epoch()
  ).count();
}

std::wstring utf8ToWide(const std::string& s) {
  if (s.empty()) return L"";
  int len = MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), nullptr, 0);
  if (len <= 0) return L"";
  std::wstring w(static_cast<size_t>(len), L'\0');
  MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), w.data(), len);
  return w;
}

struct ThemeColors {
  RGBf skyTop, skyHorizon, fogColor;
  float fogNear, fogFar;
  float lightDir[3];
  RGBf lightColor, skyAmbient, groundAmbient;
  RGBf asphalt, sidewalk, curb, alleyStone, parkGrass, parkPath, roadLine;
  float glowAlpha;
};

ThemeColors getTheme(const std::string& name) {
  if (name == "sunset") {
    return {
      {0.17f, 0.11f, 0.29f}, {0.76f, 0.36f, 0.29f}, {0.36f, 0.21f, 0.29f},
      750.0f, 2350.0f,
      {0.68f, 0.45f, 0.52f},
      {1.0f, 0.66f, 0.46f}, {0.48f, 0.32f, 0.44f}, {0.24f, 0.17f, 0.24f},
      Renderer3D::hexToRgb("#2b233c"), Renderer3D::hexToRgb("#423656"), Renderer3D::hexToRgb("#5c4b75"),
      Renderer3D::hexToRgb("#49344f"), Renderer3D::hexToRgb("#284a37"), Renderer3D::hexToRgb("#745e70"),
      Renderer3D::hexToRgb("#fed7aa"), 0.78f
    };
  }
  if (name == "day") {
    return {
      {0.24f, 0.53f, 0.88f}, {0.72f, 0.88f, 0.98f}, {0.65f, 0.81f, 0.94f},
      900.0f, 2600.0f,
      {0.45f, 0.85f, 0.35f},
      {1.0f, 0.97f, 0.90f}, {0.52f, 0.64f, 0.82f}, {0.32f, 0.34f, 0.36f},
      Renderer3D::hexToRgb("#334155"), Renderer3D::hexToRgb("#64748b"), Renderer3D::hexToRgb("#94a3b8"),
      Renderer3D::hexToRgb("#78716c"), Renderer3D::hexToRgb("#2d6a4f"), Renderer3D::hexToRgb("#cbd5e1"),
      Renderer3D::hexToRgb("#f8fafc"), 0.28f
    };
  }
  return {
    {0.03f, 0.04f, 0.11f}, {0.09f, 0.12f, 0.24f}, {0.06f, 0.08f, 0.17f},
    700.0f, 2250.0f,
    {0.45f, 0.75f, 0.48f},
    {0.52f, 0.62f, 0.88f}, {0.26f, 0.31f, 0.48f}, {0.14f, 0.16f, 0.26f},
    Renderer3D::hexToRgb("#161b2e"), Renderer3D::hexToRgb("#27304a"), Renderer3D::hexToRgb("#3b476b"),
    Renderer3D::hexToRgb("#2c2840"), Renderer3D::hexToRgb("#173832"), Renderer3D::hexToRgb("#524e68"),
    Renderer3D::hexToRgb("#cbd5e1"), 1.0f
  };
}

void buildPerspectiveMat(double out[16], double fovyDeg, double aspect, double zNear, double zFar) {
  std::memset(out, 0, sizeof(double) * 16);
  double f = 1.0 / std::tan(fovyDeg * kPi / 360.0);
  double nf = 1.0 / (zNear - zFar);
  out[0] = f / std::max(0.01, aspect);
  out[5] = f;
  out[10] = (zFar + zNear) * nf;
  out[11] = -1.0;
  out[14] = 2.0 * zFar * zNear * nf;
}

void buildLookAtMat(double out[16], double ex, double ey, double ez, double tx, double ty, double tz) {
  double zx = ex - tx, zy = ey - ty, zz = ez - tz;
  double zl = std::sqrt(zx * zx + zy * zy + zz * zz);
  if (zl < 1e-6) zl = 1.0;
  zx /= zl; zy /= zl; zz /= zl;

  double ux = 0, uy = 1, uz = 0;
  double xx = uy * zz - uz * zy;
  double xy = uz * zx - ux * zz;
  double xz = ux * zy - uy * zx;
  double xl = std::sqrt(xx * xx + xy * xy + xz * xz);
  if (xl < 1e-6) xl = 1.0;
  xx /= xl; xy /= xl; xz /= xl;

  double yx = zy * xz - zz * xy;
  double yy = zz * xx - zx * xz;
  double yz = zx * xy - zy * xx;

  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1.0;
}

void mulMat4(double out[16], const double a[16], const double b[16]) {
  double r[16];
  for (int col = 0; col < 4; ++col) {
    for (int row = 0; row < 4; ++row) {
      r[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  std::memcpy(out, r, sizeof(r));
}

bool invertMat4(double out[16], const double m[16]) {
  double inv[16];
  inv[0] = m[5]*m[10]*m[15] - m[5]*m[11]*m[14] - m[9]*m[6]*m[15] + m[9]*m[7]*m[14] + m[13]*m[6]*m[11] - m[13]*m[7]*m[10];
  inv[4] = -m[4]*m[10]*m[15] + m[4]*m[11]*m[14] + m[8]*m[6]*m[15] - m[8]*m[7]*m[14] - m[12]*m[6]*m[11] + m[12]*m[7]*m[10];
  inv[8] = m[4]*m[9]*m[15] - m[4]*m[11]*m[13] - m[8]*m[5]*m[15] + m[8]*m[7]*m[13] + m[12]*m[5]*m[11] - m[12]*m[7]*m[9];
  inv[12] = -m[4]*m[9]*m[14] + m[4]*m[10]*m[13] + m[8]*m[5]*m[14] - m[8]*m[6]*m[13] - m[12]*m[5]*m[10] + m[12]*m[6]*m[9];
  inv[1] = -m[1]*m[10]*m[15] + m[1]*m[11]*m[14] + m[9]*m[2]*m[15] - m[9]*m[3]*m[14] - m[13]*m[2]*m[11] + m[13]*m[3]*m[10];
  inv[5] = m[0]*m[10]*m[15] - m[0]*m[11]*m[14] - m[8]*m[2]*m[15] + m[8]*m[3]*m[14] + m[12]*m[2]*m[11] - m[12]*m[3]*m[10];
  inv[9] = -m[0]*m[9]*m[15] + m[0]*m[11]*m[13] + m[8]*m[1]*m[15] - m[8]*m[3]*m[13] - m[12]*m[1]*m[11] + m[12]*m[3]*m[9];
  inv[13] = m[0]*m[9]*m[14] - m[0]*m[10]*m[13] - m[8]*m[1]*m[14] + m[8]*m[2]*m[13] + m[12]*m[1]*m[10] - m[12]*m[2]*m[9];
  inv[2] = m[1]*m[6]*m[15] - m[1]*m[7]*m[14] - m[5]*m[2]*m[15] + m[5]*m[3]*m[14] + m[13]*m[2]*m[7] - m[13]*m[3]*m[6];
  inv[6] = -m[0]*m[6]*m[15] + m[0]*m[7]*m[14] + m[4]*m[2]*m[15] - m[4]*m[3]*m[14] - m[12]*m[2]*m[7] + m[12]*m[3]*m[6];
  inv[10] = m[0]*m[5]*m[15] - m[0]*m[7]*m[13] - m[4]*m[1]*m[15] + m[4]*m[3]*m[13] + m[12]*m[1]*m[7] - m[12]*m[3]*m[5];
  inv[14] = -m[0]*m[5]*m[14] + m[0]*m[6]*m[13] + m[4]*m[1]*m[14] - m[4]*m[2]*m[13] - m[12]*m[1]*m[6] + m[12]*m[2]*m[5];
  inv[3] = -m[1]*m[6]*m[11] + m[1]*m[7]*m[10] + m[5]*m[2]*m[11] - m[5]*m[3]*m[10] - m[9]*m[2]*m[7] + m[9]*m[3]*m[6];
  inv[7] = m[0]*m[6]*m[11] - m[0]*m[7]*m[10] - m[4]*m[2]*m[11] + m[4]*m[3]*m[10] + m[8]*m[2]*m[7] - m[8]*m[3]*m[6];
  inv[11] = -m[0]*m[5]*m[11] + m[0]*m[7]*m[9] + m[4]*m[1]*m[11] - m[4]*m[3]*m[9] - m[8]*m[1]*m[7] + m[8]*m[3]*m[5];
  inv[15] = m[0]*m[5]*m[10] - m[0]*m[6]*m[9] - m[4]*m[1]*m[10] + m[4]*m[2]*m[9] + m[8]*m[1]*m[6] - m[8]*m[2]*m[5];

  double det = m[0]*inv[0] + m[1]*inv[4] + m[2]*inv[8] + m[3]*inv[12];
  if (std::abs(det) < 1e-12) return false;
  det = 1.0 / det;
  for (int i = 0; i < 16; ++i) out[i] = inv[i] * det;
  return true;
}

void triNorm(float ax, float ay, float az, float bx, float by, float bz, float cx, float cy, float cz) {
  float ux = bx - ax, uy = by - ay, uz = bz - az;
  float vx = cx - ax, vy = cy - ay, vz = cz - az;
  float nx = uy * vz - uz * vy;
  float ny = uz * vx - ux * vz;
  float nz = ux * vy - uy * vx;
  float l = std::sqrt(nx * nx + ny * ny + nz * nz);
  if (l < 1e-5f) l = 1.0f;
  glNormal3f(nx / l, ny / l, nz / l);
  glTexCoord2f(0, 0); glVertex3f(ax, ay, az);
  glTexCoord2f(1, 0); glVertex3f(bx, by, bz);
  glTexCoord2f(0.5f, 1); glVertex3f(cx, cy, cz);
}

bool inCullWindow(double x, double z, double w, double h, float camX, float camZ, double padX = 1650.0, double padZ = 1450.0) {
  return (x + w >= camX - padX) && (x <= camX + padX) && (z + h >= camZ - padZ) && (z <= camZ + padZ);
}

float dirToYaw(const std::string& d) {
  if (d == "right") return static_cast<float>(kPi * 0.5);
  if (d == "up") return static_cast<float>(kPi);
  if (d == "left") return static_cast<float>(-kPi * 0.5);
  return 0.0f;
}

} // namespace

RGBf Renderer3D::hexToRgb(const std::string& hex) {
  if (hex.empty()) return {1, 1, 1};
  std::string h = hex[0] == '#' ? hex.substr(1) : hex;
  if (h.size() != 6) return {1, 1, 1};
  unsigned long v = std::strtoul(h.c_str(), nullptr, 16);
  return {
    static_cast<float>((v >> 16) & 0xFF) / 255.0f,
    static_cast<float>((v >> 8) & 0xFF) / 255.0f,
    static_cast<float>(v & 0xFF) / 255.0f
  };
}

Renderer3D::Renderer3D() {
  petals_.reserve(110);
  for (int i = 0; i < 110; ++i) {
    petals_.push_back({
      static_cast<float>((i * 197) % 2400),
      static_cast<float>((i * 313) % 1800),
      static_cast<float>(18 + ((i * 53) % 95)),
      static_cast<float>(18 + (i % 5) * 6),
      static_cast<float>(14 + (i % 4) * 5),
      static_cast<float>(7 + (i % 3) * 3),
      static_cast<float>(2.8 + (i % 3) * 1.1),
      static_cast<float>(i * 0.7)
    });
  }
}

Renderer3D::~Renderer3D() {
  cleanup();
}

void Renderer3D::initGL() {
  if (glInited_) return;
  buildDisplayLists();
  glInited_ = true;
}

void Renderer3D::cleanup() {
  if (!glInited_) return;
  if (dlBox_) glDeleteLists(dlBox_, 1);
  if (dlPlane_) glDeleteLists(dlPlane_, 1);
  if (dlCyl_) glDeleteLists(dlCyl_, 1);
  if (dlCone_) glDeleteLists(dlCone_, 1);
  if (dlSphere_) glDeleteLists(dlSphere_, 1);
  if (dlGable_) glDeleteLists(dlGable_, 1);
  if (dlHip_) glDeleteLists(dlHip_, 1);
  if (dlRing_) glDeleteLists(dlRing_, 1);
  for (auto& [_, t] : signTexCache_) glDeleteTextures(1, &t);
  for (auto& [_, t] : textCache_) if (t.tex) glDeleteTextures(1, &t.tex);
  signTexCache_.clear();
  textCache_.clear();
  glInited_ = false;
}

void Renderer3D::buildDisplayLists() {
  // Box
  dlBox_ = glGenLists(1);
  glNewList(dlBox_, GL_COMPILE);
  glBegin(GL_QUADS);
  // +Z front (bottom-left -> bottom-right -> top-right -> top-left)
  glNormal3f(0, 0, 1);
  glTexCoord2f(0, 0); glVertex3f(-0.5f, -0.5f, 0.5f);
  glTexCoord2f(1, 0); glVertex3f(0.5f, -0.5f, 0.5f);
  glTexCoord2f(1, 1); glVertex3f(0.5f, 0.5f, 0.5f);
  glTexCoord2f(0, 1); glVertex3f(-0.5f, 0.5f, 0.5f);
  // -Z back
  glNormal3f(0, 0, -1);
  glTexCoord2f(0, 0); glVertex3f(0.5f, -0.5f, -0.5f);
  glTexCoord2f(1, 0); glVertex3f(-0.5f, -0.5f, -0.5f);
  glTexCoord2f(1, 1); glVertex3f(-0.5f, 0.5f, -0.5f);
  glTexCoord2f(0, 1); glVertex3f(0.5f, 0.5f, -0.5f);
  // +X right
  glNormal3f(1, 0, 0);
  glTexCoord2f(0, 0); glVertex3f(0.5f, -0.5f, 0.5f);
  glTexCoord2f(1, 0); glVertex3f(0.5f, -0.5f, -0.5f);
  glTexCoord2f(1, 1); glVertex3f(0.5f, 0.5f, -0.5f);
  glTexCoord2f(0, 1); glVertex3f(0.5f, 0.5f, 0.5f);
  // -X left
  glNormal3f(-1, 0, 0);
  glTexCoord2f(0, 0); glVertex3f(-0.5f, -0.5f, -0.5f);
  glTexCoord2f(1, 0); glVertex3f(-0.5f, -0.5f, 0.5f);
  glTexCoord2f(1, 1); glVertex3f(-0.5f, 0.5f, 0.5f);
  glTexCoord2f(0, 1); glVertex3f(-0.5f, 0.5f, -0.5f);
  // +Y top
  glNormal3f(0, 1, 0);
  glTexCoord2f(0, 0); glVertex3f(-0.5f, 0.5f, 0.5f);
  glTexCoord2f(1, 0); glVertex3f(0.5f, 0.5f, 0.5f);
  glTexCoord2f(1, 1); glVertex3f(0.5f, 0.5f, -0.5f);
  glTexCoord2f(0, 1); glVertex3f(-0.5f, 0.5f, -0.5f);
  // -Y bottom
  glNormal3f(0, -1, 0);
  glTexCoord2f(0, 0); glVertex3f(-0.5f, -0.5f, -0.5f);
  glTexCoord2f(1, 0); glVertex3f(0.5f, -0.5f, -0.5f);
  glTexCoord2f(1, 1); glVertex3f(0.5f, -0.5f, 0.5f);
  glTexCoord2f(0, 1); glVertex3f(-0.5f, -0.5f, 0.5f);
  glEnd();
  glEndList();

  // Plane
  dlPlane_ = glGenLists(1);
  glNewList(dlPlane_, GL_COMPILE);
  glBegin(GL_QUADS);
  glNormal3f(0, 1, 0);
  glTexCoord2f(0, 0); glVertex3f(-0.5f, 0, 0.5f);
  glTexCoord2f(1, 0); glVertex3f(0.5f, 0, 0.5f);
  glTexCoord2f(1, 1); glVertex3f(0.5f, 0, -0.5f);
  glTexCoord2f(0, 1); glVertex3f(-0.5f, 0, -0.5f);
  glEnd();
  glEndList();

  // Cylinder
  dlCyl_ = glGenLists(1);
  glNewList(dlCyl_, GL_COMPILE);
  constexpr int segs = 14;
  glBegin(GL_QUAD_STRIP);
  for (int i = 0; i <= segs; ++i) {
    float a = static_cast<float>(i) / segs * static_cast<float>(2.0 * kPi);
    float c = std::cos(a), s = std::sin(a);
    glNormal3f(c, 0, s);
    glVertex3f(c * 0.5f, 0.5f, s * 0.5f);
    glVertex3f(c * 0.5f, -0.5f, s * 0.5f);
  }
  glEnd();
  glBegin(GL_TRIANGLE_FAN);
  glNormal3f(0, 1, 0);
  glVertex3f(0, 0.5f, 0);
  for (int i = 0; i <= segs; ++i) {
    float a = -static_cast<float>(i) / segs * static_cast<float>(2.0 * kPi);
    glVertex3f(std::cos(a) * 0.5f, 0.5f, std::sin(a) * 0.5f);
  }
  glEnd();
  glBegin(GL_TRIANGLE_FAN);
  glNormal3f(0, -1, 0);
  glVertex3f(0, -0.5f, 0);
  for (int i = 0; i <= segs; ++i) {
    float a = static_cast<float>(i) / segs * static_cast<float>(2.0 * kPi);
    glVertex3f(std::cos(a) * 0.5f, -0.5f, std::sin(a) * 0.5f);
  }
  glEnd();
  glEndList();

  // Cone
  dlCone_ = glGenLists(1);
  glNewList(dlCone_, GL_COMPILE);
  glBegin(GL_TRIANGLES);
  for (int i = 0; i < segs; ++i) {
    float a0 = static_cast<float>(i) / segs * static_cast<float>(2.0 * kPi);
    float a1 = static_cast<float>(i + 1) / segs * static_cast<float>(2.0 * kPi);
    triNorm(std::cos(a1) * 0.5f, -0.5f, std::sin(a1) * 0.5f,
            std::cos(a0) * 0.5f, -0.5f, std::sin(a0) * 0.5f,
            0.0f, 0.5f, 0.0f);
  }
  glEnd();
  glBegin(GL_TRIANGLE_FAN);
  glNormal3f(0, -1, 0);
  glVertex3f(0, -0.5f, 0);
  for (int i = 0; i <= segs; ++i) {
    float a = static_cast<float>(i) / segs * static_cast<float>(2.0 * kPi);
    glVertex3f(std::cos(a) * 0.5f, -0.5f, std::sin(a) * 0.5f);
  }
  glEnd();
  glEndList();

  // Sphere
  dlSphere_ = glGenLists(1);
  glNewList(dlSphere_, GL_COMPILE);
  constexpr int rings = 10, sSegs = 14;
  for (int r = 0; r < rings; ++r) {
    float p0 = static_cast<float>(r) / rings * static_cast<float>(kPi);
    float p1 = static_cast<float>(r + 1) / rings * static_cast<float>(kPi);
    glBegin(GL_QUAD_STRIP);
    for (int s = 0; s <= sSegs; ++s) {
      float th = static_cast<float>(s) / sSegs * static_cast<float>(2.0 * kPi);
      float x0 = std::cos(th) * std::sin(p0), y0 = std::cos(p0), z0 = std::sin(th) * std::sin(p0);
      float x1 = std::cos(th) * std::sin(p1), y1 = std::cos(p1), z1 = std::sin(th) * std::sin(p1);
      glNormal3f(x0, y0, z0); glVertex3f(x0 * 0.5f, y0 * 0.5f, z0 * 0.5f);
      glNormal3f(x1, y1, z1); glVertex3f(x1 * 0.5f, y1 * 0.5f, z1 * 0.5f);
    }
    glEnd();
  }
  glEndList();

  // Gable Roof
  dlGable_ = glGenLists(1);
  glNewList(dlGable_, GL_COMPILE);
  glBegin(GL_TRIANGLES);
  triNorm(-0.5f, -0.5f, 0.5f, 0.5f, -0.5f, 0.5f, 0.5f, 0.5f, 0);
  triNorm(-0.5f, -0.5f, 0.5f, 0.5f, 0.5f, 0, -0.5f, 0.5f, 0);
  triNorm(0.5f, -0.5f, -0.5f, -0.5f, -0.5f, -0.5f, -0.5f, 0.5f, 0);
  triNorm(0.5f, -0.5f, -0.5f, -0.5f, 0.5f, 0, 0.5f, 0.5f, 0);
  triNorm(-0.5f, -0.5f, -0.5f, -0.5f, -0.5f, 0.5f, -0.5f, 0.5f, 0);
  triNorm(0.5f, -0.5f, 0.5f, 0.5f, -0.5f, -0.5f, 0.5f, 0.5f, 0);
  glEnd();
  glEndList();

  // Hip Roof
  dlHip_ = glGenLists(1);
  glNewList(dlHip_, GL_COMPILE);
  glBegin(GL_TRIANGLES);
  triNorm(-0.5f, -0.5f, 0.5f, 0.5f, -0.5f, 0.5f, 0.26f, 0.5f, 0);
  triNorm(-0.5f, -0.5f, 0.5f, 0.26f, 0.5f, 0, -0.26f, 0.5f, 0);
  triNorm(0.5f, -0.5f, -0.5f, -0.5f, -0.5f, -0.5f, -0.26f, 0.5f, 0);
  triNorm(0.5f, -0.5f, -0.5f, -0.26f, 0.5f, 0, 0.26f, 0.5f, 0);
  triNorm(-0.5f, -0.5f, -0.5f, -0.5f, -0.5f, 0.5f, -0.26f, 0.5f, 0);
  triNorm(0.5f, -0.5f, 0.5f, 0.5f, -0.5f, -0.5f, 0.26f, 0.5f, 0);
  glEnd();
  glEndList();

  // Ring
  dlRing_ = glGenLists(1);
  glNewList(dlRing_, GL_COMPILE);
  constexpr int rSegs = 28;
  glBegin(GL_QUAD_STRIP);
  glNormal3f(0, 1, 0);
  for (int i = 0; i <= rSegs; ++i) {
    float a = -static_cast<float>(i) / rSegs * static_cast<float>(2.0 * kPi);
    float c = std::cos(a), s = std::sin(a);
    glVertex3f(c * 0.8f, 0, s * 0.8f);
    glVertex3f(c * 1.0f, 0, s * 1.0f);
  }
  glEnd();
  glEndList();
}

void Renderer3D::beginFrame3D(int vpX, int vpY, int vpW, int vpH, int winW, int winH,
                              float eyeX, float eyeY, float eyeZ,
                              float targetX, float targetY, float targetZ,
                              float fovDeg, const std::string& themeName, bool clearScreen) {
  initGL();
  vpW_ = std::max(1, vpW);
  vpH_ = std::max(1, vpH);

  ThemeColors env = getTheme(themeName);

  if (clearScreen) {
    glViewport(0, 0, std::max(1, winW), std::max(1, winH));
    glClearColor(env.skyHorizon.r, env.skyHorizon.g, env.skyHorizon.b, 1.0f);
    glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
  }

  glViewport(vpX, vpY, vpW_, vpH_);

  // Sky gradient backdrop inside viewport
  glMatrixMode(GL_PROJECTION);
  glLoadIdentity();
  glMatrixMode(GL_MODELVIEW);
  glLoadIdentity();
  glDisable(GL_DEPTH_TEST);
  glDisable(GL_LIGHTING);
  glDisable(GL_FOG);
  glDisable(GL_TEXTURE_2D);
  glDisable(GL_CULL_FACE);
  glBegin(GL_QUADS);
  glColor3f(env.skyHorizon.r, env.skyHorizon.g, env.skyHorizon.b);
  glVertex2f(-1, -1); glVertex2f(1, -1);
  glColor3f(env.skyTop.r, env.skyTop.g, env.skyTop.b);
  glVertex2f(1, 1); glVertex2f(-1, 1);
  glEnd();

  // Setup 3D Perspective + LookAt
  buildPerspectiveMat(projMat_, fovDeg, static_cast<double>(vpW_) / vpH_, 10.0, 4500.0);
  buildLookAtMat(viewMat_, eyeX, eyeY, eyeZ, targetX, targetY, targetZ);

  double vp[16];
  mulMat4(vp, projMat_, viewMat_);
  invertMat4(invViewProj_, vp);

  glMatrixMode(GL_PROJECTION);
  glLoadMatrixd(projMat_);
  glMatrixMode(GL_MODELVIEW);
  glLoadMatrixd(viewMat_);

  glEnable(GL_DEPTH_TEST);
  glDepthFunc(GL_LEQUAL);
  glEnable(GL_CULL_FACE);
  glCullFace(GL_BACK);
  glEnable(GL_BLEND);
  glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);
  glEnable(GL_NORMALIZE);

  // Lighting
  glEnable(GL_LIGHTING);
  glEnable(GL_LIGHT0);
  glEnable(GL_LIGHT1);
  glEnable(GL_COLOR_MATERIAL);
  glColorMaterial(GL_FRONT_AND_BACK, GL_AMBIENT_AND_DIFFUSE);

  float amb[4] = {env.skyAmbient.r, env.skyAmbient.g, env.skyAmbient.b, 1.0f};
  glLightModelfv(GL_LIGHT_MODEL_AMBIENT, amb);

  float l0Pos[4] = {env.lightDir[0], env.lightDir[1], env.lightDir[2], 0.0f};
  float l0Diff[4] = {env.lightColor.r, env.lightColor.g, env.lightColor.b, 1.0f};
  float l0Spec[4] = {0.4f, 0.4f, 0.4f, 1.0f};
  glLightfv(GL_LIGHT0, GL_POSITION, l0Pos);
  glLightfv(GL_LIGHT0, GL_DIFFUSE, l0Diff);
  glLightfv(GL_LIGHT0, GL_SPECULAR, l0Spec);

  float l1Pos[4] = {-env.lightDir[0], 0.45f, -env.lightDir[2], 0.0f};
  float l1Diff[4] = {env.groundAmbient.r * 0.9f, env.groundAmbient.g * 0.9f, env.groundAmbient.b * 0.9f, 1.0f};
  glLightfv(GL_LIGHT1, GL_POSITION, l1Pos);
  glLightfv(GL_LIGHT1, GL_DIFFUSE, l1Diff);

  // Distance Fog
  glEnable(GL_FOG);
  glFogi(GL_FOG_MODE, GL_LINEAR);
  float fogCol[4] = {env.fogColor.r, env.fogColor.g, env.fogColor.b, 1.0f};
  glFogfv(GL_FOG_COLOR, fogCol);
  glFogf(GL_FOG_START, env.fogNear);
  glFogf(GL_FOG_END, env.fogFar);
}

void Renderer3D::begin2DOverlay(int winW, int winH) {
  glViewport(0, 0, std::max(1, winW), std::max(1, winH));
  glMatrixMode(GL_PROJECTION);
  glLoadIdentity();
  glOrtho(0, std::max(1, winW), std::max(1, winH), 0, -1, 1);
  glMatrixMode(GL_MODELVIEW);
  glLoadIdentity();
  glDisable(GL_DEPTH_TEST);
  glDisable(GL_LIGHTING);
  glDisable(GL_FOG);
  glDisable(GL_CULL_FACE);
  glEnable(GL_BLEND);
  glBlendFunc(GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA);
}

void Renderer3D::end2DOverlay() {
  glEnable(GL_DEPTH_TEST);
}

ProjectedPoint Renderer3D::project(float wx, float wy, float wz) const {
  double vx = viewMat_[0] * wx + viewMat_[4] * wy + viewMat_[8] * wz + viewMat_[12];
  double vy = viewMat_[1] * wx + viewMat_[5] * wy + viewMat_[9] * wz + viewMat_[13];
  double vz = viewMat_[2] * wx + viewMat_[6] * wy + viewMat_[10] * wz + viewMat_[14];
  double vw = viewMat_[3] * wx + viewMat_[7] * wy + viewMat_[11] * wz + viewMat_[15];

  double cx = projMat_[0] * vx + projMat_[4] * vy + projMat_[8] * vz + projMat_[12] * vw;
  double cy = projMat_[1] * vx + projMat_[5] * vy + projMat_[9] * vz + projMat_[13] * vw;
  double cw = projMat_[3] * vx + projMat_[7] * vy + projMat_[11] * vz + projMat_[15] * vw;

  if (cw <= 0.001) return {};
  double ndcX = cx / cw;
  double ndcY = cy / cw;
  float sx = static_cast<float>((ndcX * 0.5 + 0.5) * vpW_);
  float sy = static_cast<float>((1.0 - (ndcY * 0.5 + 0.5)) * vpH_);
  return {sx, sy, static_cast<float>(cw), ndcX >= -1.2 && ndcX <= 1.2 && ndcY >= -1.2 && ndcY <= 1.2};
}

bool Renderer3D::raycastGround(int mouseX, int mouseY, int winW, int winH, float planeY, float& outX, float& outZ) const {
  double ndcX = (static_cast<double>(mouseX) / std::max(1, winW)) * 2.0 - 1.0;
  double ndcY = 1.0 - (static_cast<double>(mouseY) / std::max(1, winH)) * 2.0;

  auto unproj = [&](double zNdc, double& rx, double& ry, double& rz) {
    double x = invViewProj_[0] * ndcX + invViewProj_[4] * ndcY + invViewProj_[8] * zNdc + invViewProj_[12];
    double y = invViewProj_[1] * ndcX + invViewProj_[5] * ndcY + invViewProj_[9] * zNdc + invViewProj_[13];
    double z = invViewProj_[2] * ndcX + invViewProj_[6] * ndcY + invViewProj_[10] * zNdc + invViewProj_[14];
    double w = invViewProj_[3] * ndcX + invViewProj_[7] * ndcY + invViewProj_[11] * zNdc + invViewProj_[15];
    if (std::abs(w) < 1e-8) w = 1.0;
    rx = x / w; ry = y / w; rz = z / w;
  };

  double nx, ny, nz, fx, fy, fz;
  unproj(-1.0, nx, ny, nz);
  unproj(1.0, fx, fy, fz);
  double dy = fy - ny;
  if (std::abs(dy) < 1e-5) return false;
  double t = (planeY - ny) / dy;
  if (t < 0.0) return false;
  outX = static_cast<float>(nx + (fx - nx) * t);
  outZ = static_cast<float>(nz + (fz - nz) * t);
  return true;
}

void Renderer3D::drawMesh(GLuint dl, const DrawOpts& o) {
  glPushMatrix();
  glTranslatef(o.x, o.y, o.z);
  if (o.ry != 0.0f) glRotatef(o.ry * 180.0f / static_cast<float>(kPi), 0, 1, 0);
  if (o.rx != 0.0f) glRotatef(o.rx * 180.0f / static_cast<float>(kPi), 1, 0, 0);
  if (o.rz != 0.0f) glRotatef(o.rz * 180.0f / static_cast<float>(kPi), 0, 0, 1);
  glScalef(o.sx, o.sy, o.sz);

  if (o.doubleSided) glDisable(GL_CULL_FACE);
  if (o.noDepthWrite) glDepthMask(GL_FALSE);

  if (o.texture) {
    glEnable(GL_TEXTURE_2D);
    glBindTexture(GL_TEXTURE_2D, o.texture);
  } else {
    glDisable(GL_TEXTURE_2D);
  }

  float em[4] = {o.emissive.r * o.emissiveIntensity, o.emissive.g * o.emissiveIntensity, o.emissive.b * o.emissiveIntensity, 1.0f};
  glMaterialfv(GL_FRONT_AND_BACK, GL_EMISSION, em);
  float sp[4] = {o.spec, o.spec, o.spec, 1.0f};
  glMaterialfv(GL_FRONT_AND_BACK, GL_SPECULAR, sp);
  glMaterialf(GL_FRONT_AND_BACK, GL_SHININESS, 24.0f);

  glColor4f(o.color.r, o.color.g, o.color.b, o.alpha);
  glCallList(dl);

  if (o.emissiveIntensity > 0.0f) {
    float zero[4] = {0, 0, 0, 1};
    glMaterialfv(GL_FRONT_AND_BACK, GL_EMISSION, zero);
  }
  if (o.texture) glDisable(GL_TEXTURE_2D);
  if (o.noDepthWrite) glDepthMask(GL_TRUE);
  if (o.doubleSided) glEnable(GL_CULL_FACE);
  glPopMatrix();
}

GLuint Renderer3D::getSignTexture(const Building& b) {
  auto it = signTexCache_.find(b.id);
  if (it != signTexCache_.end()) return it->second;

  constexpr int W = 512, H = 128;
  BITMAPINFO bmi{};
  bmi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
  bmi.bmiHeader.biWidth = W;
  bmi.bmiHeader.biHeight = H; // bottom-up DIB matches OpenGL texture V=0 at bottom!
  bmi.bmiHeader.biPlanes = 1;
  bmi.bmiHeader.biBitCount = 32;
  bmi.bmiHeader.biCompression = BI_RGB;

  void* bits = nullptr;
  HDC memDC = CreateCompatibleDC(nullptr);
  HBITMAP bmp = CreateDIBSection(memDC, &bmi, DIB_RGB_COLORS, &bits, nullptr, 0);
  HGDIOBJ oldBmp = SelectObject(memDC, bmp);

  RGBf acc = hexToRgb(b.accent);
  HBRUSH bgBrush = CreateSolidBrush(RGB(9, 15, 34));
  RECT fullRc{0, 0, W, H};
  FillRect(memDC, &fullRc, bgBrush);
  DeleteObject(bgBrush);

  HPEN borderPen = CreatePen(PS_SOLID, 6, RGB(static_cast<int>(acc.r * 255), static_cast<int>(acc.g * 255), static_cast<int>(acc.b * 255)));
  HGDIOBJ oldPen = SelectObject(memDC, borderPen);
  HGDIOBJ oldBr = SelectObject(memDC, GetStockObject(NULL_BRUSH));
  RoundRect(memDC, 4, 4, W - 4, H - 4, 18, 18);
  SelectObject(memDC, oldBr);
  SelectObject(memDC, oldPen);
  DeleteObject(borderPen);

  SetBkMode(memDC, TRANSPARENT);
  HFONT fJp = CreateFontW(42, 0, 0, 0, FW_BOLD, FALSE, FALSE, FALSE, DEFAULT_CHARSET, 0, 0, ANTIALIASED_QUALITY, 0, L"Yu Gothic UI");
  HFONT fEn = CreateFontW(22, 0, 0, 0, FW_BOLD, FALSE, FALSE, FALSE, DEFAULT_CHARSET, 0, 0, ANTIALIASED_QUALITY, 0, L"Segoe UI");

  SelectObject(memDC, fJp);
  SetTextColor(memDC, RGB(248, 250, 252));
  RECT rJp{10, 12, W - 10, 68};
  std::wstring wJp = utf8ToWide(b.jp);
  DrawTextW(memDC, wJp.c_str(), -1, &rJp, DT_CENTER | DT_VCENTER | DT_SINGLELINE);

  std::string upperLbl = b.label;
  for (char& ch : upperLbl) ch = static_cast<char>(std::toupper(static_cast<unsigned char>(ch)));
  SelectObject(memDC, fEn);
  SetTextColor(memDC, RGB(203, 213, 225));
  RECT rEn{10, 68, W - 10, 114};
  std::wstring wEn = utf8ToWide(upperLbl);
  DrawTextW(memDC, wEn.c_str(), -1, &rEn, DT_CENTER | DT_VCENTER | DT_SINGLELINE);

  GdiFlush();

  // Fix alpha channel to 255 and swap B/R -> RGBA
  uint8_t* px = static_cast<uint8_t*>(bits);
  for (int i = 0; i < W * H; ++i) {
    uint8_t b0 = px[i * 4 + 0];
    uint8_t g0 = px[i * 4 + 1];
    uint8_t r0 = px[i * 4 + 2];
    px[i * 4 + 0] = r0;
    px[i * 4 + 1] = g0;
    px[i * 4 + 2] = b0;
    px[i * 4 + 3] = 255;
  }

  GLuint tex = 0;
  glGenTextures(1, &tex);
  glBindTexture(GL_TEXTURE_2D, tex);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
  glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, W, H, 0, GL_RGBA, GL_UNSIGNED_BYTE, px);

  DeleteObject(fJp);
  DeleteObject(fEn);
  SelectObject(memDC, oldBmp);
  DeleteObject(bmp);
  DeleteDC(memDC);

  signTexCache_[b.id] = tex;
  return tex;
}

TextTexture Renderer3D::getTextTexture(const std::string& utf8Text, int fontPx, RGBf col, bool bold, int maxWidth) {
  std::string key = utf8Text + "|" + std::to_string(fontPx) + "|" + std::to_string(bold ? 1 : 0) + "|" +
                    std::to_string(static_cast<int>(col.r * 255)) + "_" + std::to_string(static_cast<int>(col.g * 255)) + "_" + std::to_string(static_cast<int>(col.b * 255)) +
                    "|" + std::to_string(maxWidth);
  auto it = textCache_.find(key);
  if (it != textCache_.end()) return it->second;

  if (textCache_.size() > 600) {
    for (auto& [_, t] : textCache_) if (t.tex) glDeleteTextures(1, &t.tex);
    textCache_.clear();
  }

  std::wstring wText = utf8ToWide(utf8Text);
  if (wText.empty()) return {};

  HDC memDC = CreateCompatibleDC(nullptr);
  HFONT font = CreateFontW(-fontPx, 0, 0, 0, bold ? FW_BOLD : FW_MEDIUM, FALSE, FALSE, FALSE,
                           DEFAULT_CHARSET, 0, 0, ANTIALIASED_QUALITY, 0, L"Segoe UI");
  HGDIOBJ oldFont = SelectObject(memDC, font);

  RECT calcRc{0, 0, maxWidth > 0 ? maxWidth : 1024, 512};
  UINT fmt = (maxWidth > 0 ? (DT_WORDBREAK) : DT_SINGLELINE);
  DrawTextW(memDC, wText.c_str(), -1, &calcRc, fmt | DT_CALCRECT | DT_NOPREFIX);
  int W = std::max(4, static_cast<int>(calcRc.right - calcRc.left) + 6);
  int H = std::max(4, static_cast<int>(calcRc.bottom - calcRc.top) + 4);

  BITMAPINFO bmi{};
  bmi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
  bmi.bmiHeader.biWidth = W;
  bmi.bmiHeader.biHeight = -H; // top-down DIB matches 2D ortho top-down quads!
  bmi.bmiHeader.biPlanes = 1;
  bmi.bmiHeader.biBitCount = 32;
  bmi.bmiHeader.biCompression = BI_RGB;

  void* bits = nullptr;
  HBITMAP bmp = CreateDIBSection(memDC, &bmi, DIB_RGB_COLORS, &bits, nullptr, 0);
  HGDIOBJ oldBmp = SelectObject(memDC, bmp);

  std::memset(bits, 0, static_cast<size_t>(W) * H * 4);
  SetBkMode(memDC, TRANSPARENT);
  SetTextColor(memDC, RGB(255, 255, 255));
  RECT drawRc{3, 2, W - 3, H - 2};
  DrawTextW(memDC, wText.c_str(), -1, &drawRc, fmt | DT_NOPREFIX);
  GdiFlush();

  uint8_t* px = static_cast<uint8_t*>(bits);
  uint8_t cr = static_cast<uint8_t>(std::clamp(col.r, 0.0f, 1.0f) * 255.0f);
  uint8_t cg = static_cast<uint8_t>(std::clamp(col.g, 0.0f, 1.0f) * 255.0f);
  uint8_t cb = static_cast<uint8_t>(std::clamp(col.b, 0.0f, 1.0f) * 255.0f);
  for (int i = 0; i < W * H; ++i) {
    uint8_t b0 = px[i * 4 + 0];
    uint8_t g0 = px[i * 4 + 1];
    uint8_t r0 = px[i * 4 + 2];
    uint8_t a = std::max({r0, g0, b0});
    px[i * 4 + 0] = cr;
    px[i * 4 + 1] = cg;
    px[i * 4 + 2] = cb;
    px[i * 4 + 3] = a;
  }

  GLuint tex = 0;
  glGenTextures(1, &tex);
  glBindTexture(GL_TEXTURE_2D, tex);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
  glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, W, H, 0, GL_RGBA, GL_UNSIGNED_BYTE, px);

  SelectObject(memDC, oldBmp);
  DeleteObject(bmp);
  SelectObject(memDC, oldFont);
  DeleteObject(font);
  DeleteDC(memDC);

  TextTexture tt{tex, W, H};
  textCache_[key] = tt;
  return tt;
}

void Renderer3D::drawRect2D(float x, float y, float w, float h, RGBf col, float alpha) {
  glDisable(GL_TEXTURE_2D);
  glColor4f(col.r, col.g, col.b, alpha);
  glBegin(GL_QUADS);
  glVertex2f(x, y); glVertex2f(x + w, y);
  glVertex2f(x + w, y + h); glVertex2f(x, y + h);
  glEnd();
}

void Renderer3D::drawRectOutline2D(float x, float y, float w, float h, RGBf col, float alpha, float lineW) {
  glDisable(GL_TEXTURE_2D);
  glLineWidth(lineW);
  glColor4f(col.r, col.g, col.b, alpha);
  glBegin(GL_LINE_LOOP);
  glVertex2f(x, y); glVertex2f(x + w, y);
  glVertex2f(x + w, y + h); glVertex2f(x, y + h);
  glEnd();
}

void Renderer3D::drawCircle2D(float cx, float cy, float r, RGBf col, float alpha) {
  glDisable(GL_TEXTURE_2D);
  glColor4f(col.r, col.g, col.b, alpha);
  glBegin(GL_TRIANGLE_FAN);
  glVertex2f(cx, cy);
  for (int i = 0; i <= 20; ++i) {
    float a = static_cast<float>(i) / 20.0f * static_cast<float>(2.0 * kPi);
    glVertex2f(cx + std::cos(a) * r, cy + std::sin(a) * r);
  }
  glEnd();
}

void Renderer3D::drawText2D(const std::string& utf8Text, float x, float y, int fontPx, RGBf col, float alpha, bool bold, int align, int maxWidth) {
  if (utf8Text.empty()) return;
  TextTexture tt = getTextTexture(utf8Text, fontPx, col, bold, maxWidth);
  if (!tt.tex) return;
  float dx = x;
  if (align == 1) dx -= tt.w * 0.5f;
  else if (align == 2) dx -= tt.w;

  glEnable(GL_TEXTURE_2D);
  glBindTexture(GL_TEXTURE_2D, tt.tex);
  glColor4f(1.0f, 1.0f, 1.0f, alpha);
  glBegin(GL_QUADS);
  glTexCoord2f(0, 0); glVertex2f(dx, y);
  glTexCoord2f(1, 0); glVertex2f(dx + tt.w, y);
  glTexCoord2f(1, 1); glVertex2f(dx + tt.w, y + tt.h);
  glTexCoord2f(0, 1); glVertex2f(dx, y + tt.h);
  glEnd();
  glDisable(GL_TEXTURE_2D);
}

void Renderer3D::drawSlab(double x, double y, double w, double h, float height, RGBf col, bool hasCurb, RGBf curbCol) {
  float cx = static_cast<float>(x + w * 0.5);
  float cz = static_cast<float>(y + h * 0.5);
  if (hasCurb) {
    drawMesh(dlBox_, {cx, height * 0.5f, cz, 0, 0, 0, static_cast<float>(w + 4), height, static_cast<float>(h + 4), curbCol, 1.0f, {}, 0, 0.06f});
  }
  drawMesh(dlBox_, {cx, height * 0.5f + 0.08f, cz, 0, 0, 0, static_cast<float>(w), height, static_cast<float>(h), col, 1.0f, {}, 0, 0.08f});
}

void Renderer3D::drawCrosswalk(double x, double y, double w, double h, bool horiz) {
  if (horiz) {
    for (double sy = y + 8.0; sy < y + h - 8.0; sy += 20.0) {
      drawMesh(dlPlane_, {static_cast<float>(x + w * 0.5), 0.26f, static_cast<float>(sy + 5.0), 0, 0, 0, static_cast<float>(w), 1, 10, {0.95f, 0.96f, 0.98f}, 0.75f});
    }
  } else {
    for (double sx = x + 6.0; sx < x + w - 6.0; sx += 16.0) {
      drawMesh(dlPlane_, {static_cast<float>(sx + 4.0), 0.26f, static_cast<float>(y + h * 0.5), 0, 0, 0, 8, 1, static_cast<float>(h), {0.95f, 0.96f, 0.98f}, 0.75f});
    }
  }
}

void Renderer3D::drawTrafficSignal(double x, double z, RGBf col, float glowAlpha) {
  float base = static_cast<float>(WorldData::instance().getGroundHeight(x, z));
  float fx = static_cast<float>(x), fz = static_cast<float>(z);
  drawMesh(dlCyl_, {fx, base + 26, fz, 0, 0, 0, 5, 52, 5, hexToRgb("#1e293b"), 1, {}, 0, 0.3f});
  drawMesh(dlBox_, {fx, base + 52, fz, 0, 0, 0, 12, 22, 12, hexToRgb("#0f172a"), 1, {}, 0, 0.25f});
  drawMesh(dlSphere_, {fx, base + 52, fz + 5, 0, 0, 0, 8, 8, 6, col, 1, col, 0.7f + 0.6f * glowAlpha});
}

void Renderer3D::drawStreetLamp(double x, double z, float glowAlpha) {
  float base = static_cast<float>(WorldData::instance().getGroundHeight(x, z));
  float fx = static_cast<float>(x), fz = static_cast<float>(z);
  drawMesh(dlCyl_, {fx, base + 34, fz, 0, 0, 0, 4, 68, 4, hexToRgb("#334155"), 1, {}, 0, 0.35f});
  float armDir = (z < 730.0) ? 1.0f : -1.0f;
  drawMesh(dlBox_, {fx, base + 67, fz + armDir * 9.0f, 0, 0, 0, 3.5f, 3.5f, 18, hexToRgb("#334155"), 1, {}, 0, 0.35f});
  RGBf bulb = hexToRgb("#fef08a");
  drawMesh(dlSphere_, {fx, base + 64, fz + armDir * 16.0f, 0, 0, 0, 10, 5, 10, bulb, 1, hexToRgb("#fde047"), 0.5f + 0.8f * glowAlpha});
}

void Renderer3D::drawKoiPond(const Building& b, float timeSec, float glowAlpha) {
  float cx = static_cast<float>(b.x + b.w * 0.5);
  float cz = static_cast<float>(b.y + b.h * 0.5);
  float bw = static_cast<float>(b.w), bh = static_cast<float>(b.h);
  float base = 2.5f, rim = 14.0f, rimH = 7.0f;
  RGBf rim1 = hexToRgb("#64748b"), rim2 = hexToRgb("#475569");
  drawMesh(dlBox_, {cx, base + rimH * 0.5f, static_cast<float>(b.y - rim * 0.5), 0, 0, 0, bw + rim * 2, rimH, rim, rim1});
  drawMesh(dlBox_, {cx, base + rimH * 0.5f, static_cast<float>(b.y + b.h + rim * 0.5), 0, 0, 0, bw + rim * 2, rimH, rim, rim1});
  drawMesh(dlBox_, {static_cast<float>(b.x - rim * 0.5), base + rimH * 0.5f, cz, 0, 0, 0, rim, rimH, bh, rim2});
  drawMesh(dlBox_, {static_cast<float>(b.x + b.w + rim * 0.5), base + rimH * 0.5f, cz, 0, 0, 0, rim, rimH, bh, rim2});
  drawMesh(dlPlane_, {cx, base + 0.5f, cz, 0, 0, 0, bw, 1, bh, hexToRgb("#06283d")});

  struct Koi { float ox, oy, spd, ph; const char* col; };
  static const Koi kois[] = {
    {80, 70, 0.7f, 0.0f, "#fb7185"}, {165, 115, 0.55f, 1.9f, "#f97316"},
    {230, 80, 0.65f, 3.7f, "#f8fafc"}, {130, 165, 0.5f, 5.1f, "#fbbf24"}
  };
  for (const auto& k : kois) {
    float ang = timeSec * k.spd + k.ph;
    float fx = static_cast<float>(b.x) + k.ox + std::cos(ang) * 32.0f;
    float fz = static_cast<float>(b.y) + k.oy + std::sin(ang * 1.3f) * 18.0f;
    float vx = -std::sin(ang) * 32.0f * k.spd;
    float vz = std::cos(ang * 1.3f) * 18.0f * 1.3f * k.spd;
    float yaw = std::atan2(vx, vz);
    RGBf kc = hexToRgb(k.col);
    drawMesh(dlSphere_, {fx, base + 2.5f, fz, 0, yaw, 0, 8, 5, 18, kc, 1, kc, 0.18f + 0.15f * glowAlpha});
  }

  drawMesh(dlPlane_, {cx, base + 4.1f, cz, 0, 0, 0, bw, 1, bh, hexToRgb("#0ea5e9"), 0.56f, hexToRgb("#0369a1"), 0.22f * glowAlpha, 0.7f, 0, false, true});
  for (int i = 0; i < 3; ++i) {
    float r = std::fmod(timeSec * 18.0f + i * 24.0f, 42.0f) + 8.0f;
    drawMesh(dlRing_, {static_cast<float>(b.x) + 110 + i * 68, base + 4.3f, static_cast<float>(b.y) + 88 + (i % 2) * 44,
      0, 0, 0, r, 1, r, hexToRgb("#bae6fd"), (1.0f - r / 50.0f) * 0.45f, {}, 0, 0, 0, false, true});
  }
}

void Renderer3D::drawBuilding(const Building& b, float timeSec, float glowAlpha) {
  if (b.type == "pond") {
    drawKoiPond(b, timeSec, glowAlpha);
    return;
  }

  float base = 2.5f;
  float cx = static_cast<float>(b.x + b.w * 0.5);
  float cz = static_cast<float>(b.y + b.h * 0.5);
  float bw = static_cast<float>(b.w), bz = static_cast<float>(b.h);

  float bh = 100.0f;
  std::string wallHex = "#1e293b", roofHex = "#334155";
  if (b.type == "station") { bh = 112; wallHex = "#1e293b"; roofHex = "#334155"; }
  else if (b.type == "tower") { bh = 188; wallHex = "#1e1b4b"; roofHex = "#312e81"; }
  else if (b.type == "izakaya") { bh = 88; wallHex = "#2d1c1b"; roofHex = "#4a212e"; }
  else if (b.type == "karaoke") { bh = 158; wallHex = "#1f1235"; roofHex = "#3b0764"; }
  else if (b.type == "stall") { bh = 58; wallHex = "#3b2314"; roofHex = "#7c2d12"; }
  else if (b.type == "machiya") { bh = 84; wallHex = "#1c2a24"; roofHex = "#1b4332"; }
  else if (b.type == "shrine") { bh = 92; wallHex = "#fef2f2"; roofHex = "#7f1d1d"; }
  else if (b.type == "konbini") { bh = 76; wallHex = "#e2e8f0"; roofHex = "#0e7490"; }
  else if (b.type == "arcade") { bh = 152; wallHex = "#18102b"; roofHex = "#4c1d95"; }
  else if (b.type == "bookstore") { bh = 112; wallHex = "#2c221b"; roofHex = "#453220"; }
  else if (b.type == "vegetable") { bh = 72; wallHex = "#263829"; roofHex = "#166534"; }
  else if (b.type == "hotel") { bh = 186; wallHex = "#1e293b"; roofHex = "#b45309"; }
  else if (b.type == "school") { bh = 124; wallHex = "#e2e8f0"; roofHex = "#0369a1"; }
  else if (b.type == "market") { bh = 64; wallHex = "#33241c"; roofHex = "#991b1b"; }

  RGBf wallCol = hexToRgb(wallHex), roofCol = hexToRgb(roofHex), accCol = hexToRgb(b.accent);

  drawMesh(dlBox_, {cx, base + 3, cz, 0, 0, 0, bw + 8, 6, bz + 8, hexToRgb("#1e293b")});

  if (b.type == "shrine") {
    drawMesh(dlBox_, {cx, base + 8, cz + 6, 0, 0, 0, bw + 18, 10, bz + 22, hexToRgb("#475569")});
    drawMesh(dlBox_, {cx, base + 12 + (bh - 20) * 0.5f, cz - 6, 0, 0, 0, bw - 18, bh - 20, bz - 26, wallCol});
    for (float px : {-0.42f, -0.18f, 0.18f, 0.42f}) {
      drawMesh(dlCyl_, {cx + bw * px, base + 12 + (bh - 18) * 0.5f, static_cast<float>(b.y + b.h - 4), 0, 0, 0, 11, bh - 18, 11, hexToRgb("#dc2626")});
    }
    drawMesh(dlBox_, {cx, base + 34, static_cast<float>(b.y + b.h - 18), 0, 0, 0, 78, 44, 4, hexToRgb("#fde68a"), 1, hexToRgb("#fbbf24"), 0.55f + 0.5f * glowAlpha});
    float ry = base + bh - 6;
    drawMesh(dlBox_, {cx, ry + 3, cz, 0, 0, 0, bw + 34, 7, bz + 34, hexToRgb("#450a0a")});
    drawMesh(dlHip_, {cx, ry + 30, cz, 0, 0, 0, bw + 26, 48, bz + 26, roofCol});
    drawMesh(dlBox_, {cx, ry + 55, cz, 0, 0, 0, bw * 0.55f, 7, 10, hexToRgb("#fbbf24"), 1, hexToRgb("#f59e0b"), 0.25f * glowAlpha});
  } else {
    drawMesh(dlBox_, {cx, base + 6 + bh * 0.5f, cz, 0, 0, 0, bw, bh, bz, wallCol, 1, {}, 0, 0.2f});
    float roofY = base + 6 + bh;
    if (b.type == "izakaya" || b.type == "machiya" || b.type == "bookstore" || b.type == "vegetable" || b.type == "market") {
      drawMesh(dlBox_, {cx, roofY + 3, cz, 0, 0, 0, bw + 18, 6, bz + 18, hexToRgb("#0f172a")});
      drawMesh(dlGable_, {cx, roofY + 26, cz, 0, 0, 0, bw + 14, 42, bz + 14, roofCol});
      drawMesh(dlBox_, {cx, roofY + 48, cz, 0, 0, 0, bw + 18, 6, 8, hexToRgb("#64748b")});
    } else {
      drawMesh(dlBox_, {cx, roofY + 4, cz, 0, 0, 0, bw + 8, 8, bz + 8, roofCol});
      drawMesh(dlBox_, {cx - bw * 0.22f, roofY + 14, cz - bz * 0.15f, 0, 0, 0, 38, 14, 30, hexToRgb("#475569")});
      if (b.type == "tower" || b.type == "karaoke" || b.type == "arcade" || b.type == "hotel") {
        drawMesh(dlBox_, {cx, roofY + 11, cz, 0, 0, 0, bw * 0.72f, 8, bz * 0.72f, accCol, 1, accCol, 0.35f + 0.5f * glowAlpha});
      }
      if (b.type == "school") {
        drawMesh(dlBox_, {cx, roofY + 22, cz, 0, 0, 0, 46, 34, 46, hexToRgb("#f8fafc")});
        drawMesh(dlHip_, {cx, roofY + 46, cz, 0, 0, 0, 56, 18, 56, hexToRgb("#0284c7")});
        drawMesh(dlCyl_, {cx, roofY + 24, cz + 23.5f, static_cast<float>(kPi * 0.5), 0, 0, 22, 2, 22, hexToRgb("#fef08a"), 1, hexToRgb("#fde047"), 0.35f * glowAlpha});
      }
    }

    RGBf winCol = hexToRgb(b.type == "konbini" ? "#bae6fd" : (b.type == "arcade" ? "#e879f9" : (b.type == "station" ? "#7dd3fc" : "#fed7aa")));
    int floors = std::max(1, static_cast<int>(bh / 46.0f));
    int winCols = std::max(2, static_cast<int>((bw - 36.0f) / 56.0f));
    float winW = 34.0f;
    float gap = (bw - 36.0f - winCols * winW) / std::max(1, winCols - 1);
    for (int f = 0; f < floors; ++f) {
      float wy = base + 24.0f + f * 44.0f;
      float wh = (f == 0) ? 28.0f : 22.0f;
      for (int i = 0; i < winCols; ++i) {
        float wx = static_cast<float>(b.x) + 18.0f + winW * 0.5f + i * (winW + gap);
        drawMesh(dlBox_, {wx, wy, static_cast<float>(b.y + b.h + 0.6), 0, 0, 0, winW, wh, 2, winCol, 1, winCol, 0.45f + 0.55f * glowAlpha});
      }
    }

    if (b.type == "hotel") {
      drawMesh(dlBox_, {cx, base + 34, static_cast<float>(b.y + b.h + 16), 0, 0, 0, bw * 0.54f, 5, 30, hexToRgb("#fbbf24"), 1, hexToRgb("#f59e0b"), 0.3f + 0.4f * glowAlpha});
    } else if (b.type == "vegetable") {
      drawMesh(dlBox_, {cx, base + 36, static_cast<float>(b.y + b.h + 9), 0, 0, 0, bw - 16, 6, 20, hexToRgb("#16a34a")});
      const char* prodCols[] = {"#ef4444", "#4ade80", "#f97316", "#a855f7"};
      for (int ci = 0; ci < 3; ++ci) {
        float crx = static_cast<float>(b.x) + 48.0f + ci * ((bw - 96.0f) / 2.0f);
        drawMesh(dlBox_, {crx, base + 9, static_cast<float>(b.y + b.h + 10), 0, 0, 0, 28, 11, 14, hexToRgb("#78350f")});
        drawMesh(dlSphere_, {crx - 6, base + 16, static_cast<float>(b.y + b.h + 10), 0, 0, 0, 8, 7, 8, hexToRgb(prodCols[ci % 4])});
        drawMesh(dlSphere_, {crx + 5, base + 16, static_cast<float>(b.y + b.h + 10), 0, 0, 0, 8, 7, 8, hexToRgb(prodCols[(ci + 1) % 4])});
      }
    } else if (b.type == "market") {
      float sw = (bw - 12.0f) / 6.0f;
      for (int si = 0; si < 6; ++si) {
        RGBf sCol = (si % 2 == 0) ? accCol : hexToRgb("#f8fafc");
        drawMesh(dlBox_, {static_cast<float>(b.x) + 6 + sw * 0.5f + si * sw, base + 38, static_cast<float>(b.y - 10), -0.25f, 0, 0, sw - 1, 4, 22, sCol});
        drawMesh(dlBox_, {static_cast<float>(b.x) + 6 + sw * 0.5f + si * sw, base + 38, static_cast<float>(b.y + b.h + 10), 0.25f, 0, 0, sw - 1, 4, 22, sCol});
      }
      for (int ti = 0; ti < 3; ++ti) {
        float tx = static_cast<float>(b.x) + 48.0f + ti * ((bw - 96.0f) / 2.0f);
        drawMesh(dlBox_, {tx, base + 11, static_cast<float>(b.y - 11), 0, 0, 0, 38, 12, 16, hexToRgb("#92400e")});
        drawMesh(dlSphere_, {tx - 8, base + 19, static_cast<float>(b.y - 11), 0, 0, 0, 9, 7, 9, accCol});
        drawMesh(dlSphere_, {tx + 8, base + 19, static_cast<float>(b.y - 11), 0, 0, 0, 9, 7, 9, hexToRgb("#fde047")});
      }
    }
  }

  // Crisp 3D Neon Signboard
  float signW = std::min(bw - 16.0f, 196.0f);
  float signH = 44.0f;
  float signY = (b.type == "stall") ? base + 56.0f : base + std::min(bh - 14.0f, 72.0f);
  float signZ = static_cast<float>(b.y + b.h + 4.5);
  GLuint signTex = getSignTexture(b);
  drawMesh(dlBox_, {cx, signY, signZ - 2.2f, 0, 0, 0, signW + 6, signH + 6, 4, accCol, 1, accCol, 0.4f + 0.55f * glowAlpha});
  drawMesh(dlBox_, {cx, signY, signZ, 0, 0, 0, signW, signH, 1.5f, {1, 1, 1}, 1, {1, 1, 1}, 0.35f + 0.45f * glowAlpha, 0.1f, signTex});

  if (b.id == "ramen_shop" || b.id == "yakitori_stall") {
    float sBaseY = base + bh + 18.0f;
    for (int i = 0; i < 4; ++i) {
      float t = std::fmod(timeSec * 0.52f + i * 0.25f, 1.0f);
      float sx = cx + std::sin(timeSec * 2.0f + i * 1.7f) * 16.0f;
      float sy = sBaseY + t * 52.0f;
      float sz = static_cast<float>(b.y + b.h) - 20.0f + std::cos(timeSec * 1.5f + i) * 8.0f;
      float r = 9.0f + t * 14.0f;
      drawMesh(dlSphere_, {sx, sy, sz, 0, 0, 0, r, r * 0.85f, r, hexToRgb("#f8fafc"), (1.0f - t) * 0.34f, {}, 0, 0, 0, false, true});
    }
  }
}

void Renderer3D::drawPlayground(const Playground& pg, float timeSec) {
  float base = 2.5f;
  float cx = static_cast<float>(pg.x + pg.w * 0.5), cz = static_cast<float>(pg.y + pg.h * 0.5);
  float pw = static_cast<float>(pg.w), ph = static_cast<float>(pg.h);
  drawMesh(dlBox_, {cx, base + 0.6f, cz, 0, 0, 0, pw, 1.2f, ph, hexToRgb("#15803d")});
  drawMesh(dlBox_, {cx + pw * 0.24f, base + 1.5f, cz + ph * 0.16f, 0, 0, 0, 56, 2.2f, 44, hexToRgb("#fde68a")});

  float sx = cx - pw * 0.26f, sz = cz - ph * 0.14f;
  drawMesh(dlBox_, {sx, base + 16, sz, 0, 0, 0, 22, 30, 22, hexToRgb("#ef4444")});
  drawMesh(dlBox_, {sx + 18, base + 14, sz + 18, 0.52f, -0.78f, 0, 14, 4, 38, hexToRgb("#facc15"), 1, {}, 0, 0.45f});

  float swX = cx + pw * 0.22f, swZ = cz - ph * 0.2f;
  drawMesh(dlCyl_, {swX - 24, base + 20, swZ, 0, 0, 0.12f, 3.5f, 40, 3.5f, hexToRgb("#38bdf8")});
  drawMesh(dlCyl_, {swX + 24, base + 20, swZ, 0, 0, -0.12f, 3.5f, 40, 3.5f, hexToRgb("#38bdf8")});
  drawMesh(dlCyl_, {swX, base + 38, swZ, 0, 0, static_cast<float>(kPi * 0.5), 3.5f, 52, 3.5f, hexToRgb("#38bdf8")});
  float swingAng = std::sin(timeSec * 2.4f) * 0.28f;
  for (float dx : {-10.0f, 10.0f}) {
    drawMesh(dlBox_, {swX + dx, base + 15, swZ + std::sin(swingAng) * 8.0f, swingAng, 0, 0, 10, 2, 7, hexToRgb("#f472b6")});
  }

  float ssX = cx - pw * 0.18f, ssZ = cz + ph * 0.24f;
  drawMesh(dlCone_, {ssX, base + 5, ssZ, 0, 0, 0, 10, 10, 10, hexToRgb("#f59e0b")});
  drawMesh(dlBox_, {ssX, base + 10, ssZ, 0, 0, std::sin(timeSec * 2.0f) * 0.18f, 46, 3, 8, hexToRgb("#22c55e")});

  drawMesh(dlCyl_, {cx + 4, base + 4, cz + 2, 0, timeSec * 1.4f, 0, 32, 3, 32, hexToRgb("#a855f7")});
  drawMesh(dlCyl_, {cx + 4, base + 12, cz + 2, 0, 0, 0, 4, 16, 4, hexToRgb("#e2e8f0")});
}

void Renderer3D::drawToriiGate() {
  float x = 330.0f, z = 1135.0f;
  float base = static_cast<float>(WorldData::instance().getGroundHeight(x, z));
  drawMesh(dlBox_, {x - 52, base + 7, z, 0, 0, 0, 20, 14, 20, hexToRgb("#1e293b")});
  drawMesh(dlBox_, {x + 52, base + 7, z, 0, 0, 0, 20, 14, 20, hexToRgb("#1e293b")});
  drawMesh(dlCyl_, {x - 50, base + 56, z, 0, 0, -0.03f, 13, 92, 13, hexToRgb("#dc2626")});
  drawMesh(dlCyl_, {x + 50, base + 56, z, 0, 0, 0.03f, 13, 92, 13, hexToRgb("#dc2626")});
  drawMesh(dlBox_, {x, base + 76, z, 0, 0, 0, 132, 9, 10, hexToRgb("#ef4444")});
  drawMesh(dlBox_, {x, base + 89, z, 0, 0, 0, 16, 18, 11, hexToRgb("#0f172a")});
  drawMesh(dlBox_, {x, base + 89, z + 5.8f, 0, 0, 0, 11, 13, 1, hexToRgb("#fbbf24"), 1, hexToRgb("#f59e0b"), 0.3f});
  drawMesh(dlBox_, {x, base + 99, z, 0, 0, 0, 154, 10, 16, hexToRgb("#b91c1c")});
  drawMesh(dlBox_, {x, base + 106, z, 0, 0, 0, 164, 6, 19, hexToRgb("#0f172a")});
}

void Renderer3D::drawInteractable(const Interactable& spot, bool occupied, bool nearby, float timeSec, float glowAlpha) {
  float base = static_cast<float>(WorldData::instance().getGroundHeight(spot.x, spot.y));
  float fx = static_cast<float>(spot.x), fz = static_cast<float>(spot.y);
  if (spot.type == "seat") {
    drawMesh(dlCyl_, {fx, base + 9, fz, 0, 0, 0, 7, 18, 7, hexToRgb("#451a03")});
    drawMesh(dlRing_, {fx, base + 6, fz, 0, 0, 0, 10, 1, 10, hexToRgb("#78350f")});
    RGBf col = hexToRgb(occupied ? "#f43f5e" : (nearby ? "#38bdf8" : "#d97706"));
    drawMesh(dlCyl_, {fx, base + 19, fz, 0, 0, 0, 22, 5, 22, col, 1, nearby ? col : RGBf{}, nearby ? 0.35f : 0});
  } else if (spot.type == "bench") {
    bool isRight = (spot.dir == "right");
    float rotY = isRight ? static_cast<float>(kPi * 0.5) : 0.0f;
    float lx = isRight ? 0.0f : 18.0f, lz = isRight ? 18.0f : 0.0f;
    drawMesh(dlBox_, {fx - lx, base + 7, fz - lz, 0, rotY, 0, 4, 14, 16, hexToRgb("#1e293b")});
    drawMesh(dlBox_, {fx + lx, base + 7, fz + lz, 0, rotY, 0, 4, 14, 16, hexToRgb("#1e293b")});
    drawMesh(dlBox_, {fx, base + 15, fz, 0, rotY, 0, 48, 4, 18, hexToRgb(nearby ? "#fbbf24" : "#b45309")});
    drawMesh(dlBox_, {fx + (isRight ? -7.0f : 0.0f), base + 24, fz + (isRight ? 0.0f : -7.0f), 0, rotY, 0, 48, 12, 3.5f, hexToRgb("#92400e")});
  } else if (spot.type == "vending") {
    drawMesh(dlBox_, {fx, base + 26, fz, 0, 0, 0, 32, 52, 24, hexToRgb("#0284c7")});
    drawMesh(dlBox_, {fx, base + 33, fz + 12.2f, 0, 0, 0, 24, 24, 1.5f, hexToRgb("#e0f2fe"), 1, hexToRgb("#38bdf8"), 0.55f + 0.55f * glowAlpha});
    drawMesh(dlBox_, {fx - 7, base + 38, fz + 13.1f, 0, 0, 0, 5, 7, 1, hexToRgb("#22c55e"), 1, hexToRgb("#22c55e"), 0.4f});
    drawMesh(dlBox_, {fx, base + 38, fz + 13.1f, 0, 0, 0, 5, 7, 1, hexToRgb("#ef4444"), 1, hexToRgb("#ef4444"), 0.4f});
    drawMesh(dlBox_, {fx + 7, base + 38, fz + 13.1f, 0, 0, 0, 5, 7, 1, hexToRgb("#f59e0b"), 1, hexToRgb("#f59e0b"), 0.4f});
    drawMesh(dlBox_, {fx, base + 10, fz + 12.2f, 0, 0, 0, 22, 8, 1.5f, hexToRgb("#0f172a")});
  } else if (spot.type == "shrine") {
    drawMesh(dlBox_, {fx, base + 13, fz, 0, 0, 0, 38, 24, 26, hexToRgb("#78350f")});
    drawMesh(dlBox_, {fx, base + 26, fz, 0, 0, 0, 40, 3, 28, hexToRgb("#b45309")});
    drawMesh(dlCyl_, {fx, base + 42, fz - 4, 0, 0, 0, 3, 32, 3, hexToRgb("#f8fafc")});
    drawMesh(dlSphere_, {fx, base + 48 + std::sin(timeSec * 3.0f) * 0.6f, fz, 0, 0, 0, 14, 14, 14, hexToRgb("#fbbf24"), 1, hexToRgb("#f59e0b"), 0.3f + 0.3f * glowAlpha});
  }
  if (nearby) {
    float p = 24.0f + std::sin(timeSec * 5.0f) * 3.0f;
    drawMesh(dlRing_, {fx, base + 0.45f, fz, 0, 0, 0, p, 1, p, hexToRgb("#38bdf8"), 0.75f, hexToRgb("#38bdf8"), 0.7f, 0, 0, false, true});
  }
}

void Renderer3D::drawTree(const Tree& t, float timeSec) {
  float base = static_cast<float>(WorldData::instance().getGroundHeight(t.x, t.y));
  float fx = static_cast<float>(t.x), fz = static_cast<float>(t.y);
  float sway = std::sin(timeSec * 1.4f + fx * 0.01f) * 0.04f;
  drawMesh(dlCyl_, {fx, base + 24, fz, 0, 0, sway * 0.5f, 12, 48, 12, hexToRgb("#451a03")});
  if (t.kind == "pine") {
    drawMesh(dlCone_, {fx + sway * 16, base + 46, fz, 0, 0, sway, 56, 36, 56, hexToRgb("#166534")});
    drawMesh(dlCone_, {fx + sway * 16, base + 68, fz, 0, 0, sway, 44, 32, 44, hexToRgb("#15803d")});
    drawMesh(dlCone_, {fx + sway * 16, base + 88, fz, 0, 0, sway, 30, 26, 30, hexToRgb("#22c55e")});
    return;
  }
  RGBf c0 = hexToRgb(t.kind == "sakura" ? "#f9a8d4" : "#fb923c");
  RGBf c1 = hexToRgb(t.kind == "sakura" ? "#f472b6" : "#ea580c");
  RGBf c2 = hexToRgb(t.kind == "sakura" ? "#fbcfe8" : "#fdba74");
  float sxOff = sway * 38.0f;
  drawMesh(dlSphere_, {fx + sxOff, base + 58, fz, 0, 0, 0, 64, 48, 64, c1});
  drawMesh(dlSphere_, {fx - 20 + sxOff, base + 50, fz + 10, 0, 0, 0, 44, 36, 44, c0});
  drawMesh(dlSphere_, {fx + 22 + sxOff, base + 52, fz - 8, 0, 0, 0, 44, 36, 44, c0});
  drawMesh(dlSphere_, {fx + sxOff * 1.2f, base + 74, fz, 0, 0, 0, 38, 28, 38, c2});
}

void Renderer3D::drawOverheadLanterns(float timeSec, float glowAlpha) {
  struct Str { float x1, z1, x2, z2; };
  static const Str strings[] = {{1180, 270, 1450, 400}, {1460, 270, 1760, 390}, {1450, 420, 1750, 420}};
  float hangY = 98.0f;
  for (const auto& s : strings) {
    float dx = s.x2 - s.x1, dz = s.z2 - s.z1;
    float len = std::hypot(dx, dz), yaw = std::atan2(dx, dz);
    drawMesh(dlCyl_, {(s.x1 + s.x2) * 0.5f, hangY + 6, (s.z1 + s.z2) * 0.5f, static_cast<float>(kPi * 0.5), yaw, 0, 1.5f, len, 1.5f, hexToRgb("#0f172a")});
    for (int i = 1; i < 6; ++i) {
      float t = i / 6.0f;
      float lx = s.x1 + dx * t, lz = s.z1 + dz * t;
      float sag = std::sin(t * static_cast<float>(kPi)) * 10.0f;
      float sway = std::sin(timeSec * 2.0f + i) * 1.8f;
      RGBf col = hexToRgb((i % 2 == 0) ? "#f43f5e" : "#f59e0b");
      drawMesh(dlSphere_, {lx + sway, hangY - sag, lz, 0, 0, 0, 12, 16, 12, col, 1, col, 0.45f + 0.75f * glowAlpha});
      drawMesh(dlCyl_, {lx + sway, hangY - sag + 8, lz, 0, 0, 0, 7, 2.5f, 7, hexToRgb("#0f172a")});
      drawMesh(dlCyl_, {lx + sway, hangY - sag - 8, lz, 0, 0, 0, 7, 2.5f, 7, hexToRgb("#0f172a")});
    }
  }
}

void Renderer3D::drawTrainOverpass(float timeSec, float glowAlpha, float camX, float camZ) {
  if (camZ > 1500.0f) return;
  float deckY = 74.0f;
  float ww = static_cast<float>(WorldData::WORLD_WIDTH);
  drawMesh(dlBox_, {ww * 0.5f, deckY, 29, 0, 0, 0, ww + 400, 10, 34, hexToRgb("#1e293b")});
  drawMesh(dlBox_, {ww * 0.5f, deckY + 7, 13, 0, 0, 0, ww + 400, 6, 3, hexToRgb("#475569")});
  drawMesh(dlBox_, {ww * 0.5f, deckY + 7, 45, 0, 0, 0, ww + 400, 6, 3, hexToRgb("#475569")});
  int startPier = std::max(160, static_cast<int>(std::floor((camX - 1500.0f) / 320.0f) * 320 + 160));
  for (int px = startPier; px <= std::min(static_cast<int>(ww) - 120, static_cast<int>(camX + 1500)); px += 320) {
    drawMesh(dlBox_, {static_cast<float>(px), deckY * 0.5f, 29, 0, 0, 0, 18, deckY, 22, hexToRgb("#334155")});
  }
  float cycle = std::fmod(timeSec, 18.0f);
  if (cycle < 10.0f) {
    float trainX = -520.0f + (cycle / 10.0f) * (ww + 1040.0f);
    for (int car = 0; car < 4; ++car) {
      float cx = trainX + car * 126.0f + 59.0f;
      drawMesh(dlBox_, {cx, deckY + 15, 29, 0, 0, 0, 118, 20, 22, hexToRgb("#e2e8f0"), 1, {}, 0, 0.45f});
      drawMesh(dlBox_, {cx, deckY + 11, 40.3f, 0, 0, 0, 116, 4, 0.8f, hexToRgb("#10b981"), 1, hexToRgb("#10b981"), 0.25f * glowAlpha});
      for (int w = 0; w < 4; ++w) {
        drawMesh(dlBox_, {cx - 39 + w * 26, deckY + 18, 40.3f, 0, 0, 0, 16, 7, 0.8f, hexToRgb("#fef08a"), 1, hexToRgb("#fde047"), 0.65f + 0.35f * glowAlpha});
      }
      if (car == 3) {
        drawMesh(dlSphere_, {cx + 59, deckY + 12, 29, 0, 0, 0, 4, 5, 8, hexToRgb("#fef9c3"), 1, hexToRgb("#fef08a"), 1.0f});
      }
    }
  }
}

void Renderer3D::drawWorld(float dt, float timeSec, const std::string& themeName, float camX, float camZ,
                           const std::unordered_map<std::string, std::string>& occupiedSeats,
                           const std::string& nearestSpotId, bool hasWalkTarget, float walkX, float walkZ) {
  const auto& wd = WorldData::instance();
  ThemeColors env = getTheme(themeName);
  float ww = static_cast<float>(WorldData::WORLD_WIDTH);
  float wh = static_cast<float>(WorldData::WORLD_HEIGHT);

  // Outer backdrop & main asphalt
  drawMesh(dlPlane_, {ww * 0.5f, -0.4f, wh * 0.5f, 0, 0, 0, ww + 3600, 1, wh + 3600, env.asphalt});
  drawMesh(dlPlane_, {ww * 0.5f, 0.0f, wh * 0.5f, 0, 0, 0, ww, 1, wh, env.asphalt, 1, {}, 0, (themeName == "night") ? 0.32f : 0.08f});

  // Core 4 district slabs
  if (inCullWindow(24, 24, 1016, 336, camX, camZ)) drawSlab(24, 24, 1016, 336, 2.5f, env.sidewalk, true, env.curb);
  if (inCullWindow(1150, 30, 1070, 635, camX, camZ)) drawSlab(1150, 30, 1070, 635, 2.5f, env.alleyStone, true, env.curb);
  if (inCullWindow(35, 795, 1005, 685, camX, camZ)) drawSlab(35, 795, 1005, 685, 2.5f, env.parkGrass, true, env.curb);
  if (inCullWindow(1150, 795, 1070, 685, camX, camZ)) drawSlab(1150, 795, 1070, 685, 2.5f, env.sidewalk, true, env.curb);

  static const std::pair<double, double> bxR[] = {{24,1040},{1150,2220},{2300,2620},{2700,3020},{3100,3420},{3546,3860},{3940,4260},{4340,4660},{4740,5060},{5140,5460}};
  static const std::pair<double, double> byR[] = {{24,665},{795,1480},{1560,1840},{1920,2200},{2326,2600},{2680,2960},{3040,3320},{3400,3680},{3806,4060},{4140,4420}};
  for (int r = 0; r < 10; ++r) {
    for (int c = 0; c < 10; ++c) {
      if (r < 2 && c < 2) continue;
      double bw = bxR[c].second - bxR[c].first, bh = byR[r].second - byR[r].first;
      if (!inCullWindow(bxR[c].first, byR[r].first, bw, bh, camX, camZ)) continue;
      drawSlab(bxR[c].first, byR[r].first, bw, bh, 2.5f, ((r + c) % 4 == 0) ? env.alleyStone : env.sidewalk, true, env.curb);
    }
  }

  if (inCullWindow(280, 795, 760, 620, camX, camZ)) {
    drawSlab(280, 795, 100, 585, 2.9f, env.parkPath, false, {});
    drawSlab(290, 1130, 730, 68, 2.9f, env.parkPath, false, {});
    for (int i = 0; i < 6; ++i) {
      drawMesh(dlCyl_, {570.0f + i * 70.0f, 1.9f, 965.0f + std::sin(static_cast<float>(i)) * 8.0f, 0, 0, 0, 34, 2.6f, 22, env.parkPath});
    }
  }

  // Streets lane markings
  float minVisX = std::max(40.0f, std::floor((camX - 1500.0f) / 48.0f) * 48.0f);
  float maxVisX = std::min(ww - 40.0f, camX + 1500.0f);
  float minVisZ = std::max(40.0f, std::floor((camZ - 1300.0f) / 48.0f) * 48.0f);
  float maxVisZ = std::min(wh - 40.0f, camZ + 1300.0f);
  for (const auto& st : wd.streets()) {
    if (st.orient == 'h') {
      float cy = static_cast<float>(st.y + st.h * 0.5);
      if (cy < camZ - 1450.0f || cy > camZ + 1450.0f) continue;
      if (st.isMain) {
        float span = std::max(10.0f, maxVisX - minVisX);
        drawMesh(dlPlane_, {(minVisX + maxVisX) * 0.5f, 0.22f, cy - 3.5f, 0, 0, 0, span, 1, 2.5f, hexToRgb("#facc15"), 0.72f});
        drawMesh(dlPlane_, {(minVisX + maxVisX) * 0.5f, 0.22f, cy + 3.5f, 0, 0, 0, span, 1, 2.5f, hexToRgb("#facc15"), 0.72f});
      }
      for (float lx = minVisX; lx < maxVisX; lx += 48.0f) {
        drawMesh(dlPlane_, {lx, 0.22f, st.isMain ? (cy - 34) : cy, 0, 0, 0, 24, 1, 3.5f, env.roadLine, 0.52f});
        if (st.isMain) drawMesh(dlPlane_, {lx, 0.22f, cy + 34, 0, 0, 0, 24, 1, 3.5f, env.roadLine, 0.52f});
      }
    } else {
      float cx = static_cast<float>(st.x + st.w * 0.5);
      if (cx < camX - 1650.0f || cx > camX + 1650.0f) continue;
      if (st.isMain) {
        float span = std::max(10.0f, maxVisZ - minVisZ);
        drawMesh(dlPlane_, {cx - 3.5f, 0.22f, (minVisZ + maxVisZ) * 0.5f, 0, 0, 0, 2.5f, 1, span, hexToRgb("#facc15"), 0.72f});
        drawMesh(dlPlane_, {cx + 3.5f, 0.22f, (minVisZ + maxVisZ) * 0.5f, 0, 0, 0, 2.5f, 1, span, hexToRgb("#facc15"), 0.72f});
      }
      for (float lz = minVisZ; lz < maxVisZ; lz += 48.0f) {
        drawMesh(dlPlane_, {cx, 0.22f, lz, 0, 0, 0, 3.5f, 1, 24, env.roadLine, 0.52f});
      }
    }
  }

  if (inCullWindow(480, 665, 680, 130, camX, camZ)) {
    drawCrosswalk(545, 672, 160, 116, true);
    drawCrosswalk(485, 672, 48, 116, false);
    drawCrosswalk(725, 672, 48, 116, false);
    drawCrosswalk(1046, 672, 98, 116, true);
  }

  TrafficState tr = wd.getTrafficState(currentEpochMs());
  auto sigCol = [](const std::string& s) { return hexToRgb(s == "green" ? "#22c55e" : (s == "yellow" ? "#facc15" : "#ef4444")); };
  RGBf nsCol = sigCol(tr.ns), ewCol = sigCol(tr.ew);
  float stripGlow = 0.45f + 0.55f * env.glowAlpha;

  if (inCullWindow(480, 640, 300, 200, camX, camZ)) {
    drawTrafficSignal(520, 650, nsCol, env.glowAlpha);
    drawTrafficSignal(730, 650, ewCol, env.glowAlpha);
    drawTrafficSignal(520, 800, ewCol, env.glowAlpha);
    drawTrafficSignal(730, 800, nsCol, env.glowAlpha);
    drawMesh(dlBox_, {625, 0.45f, 668, 0, 0, 0, 158, 0.6f, 4, nsCol, 1, nsCol, stripGlow});
    drawMesh(dlBox_, {625, 0.45f, 792, 0, 0, 0, 158, 0.6f, 4, nsCol, 1, nsCol, stripGlow});
    drawMesh(dlBox_, {536, 0.45f, 730, 0, 0, 0, 4, 0.6f, 112, ewCol, 1, ewCol, stripGlow});
    drawMesh(dlBox_, {722, 0.45f, 730, 0, 0, 0, 4, 0.6f, 112, ewCol, 1, ewCol, stripGlow});
  }

  for (const auto& hSt : wd.streets()) {
    if (hSt.orient != 'h' || !hSt.isMain) continue;
    for (const auto& vSt : wd.streets()) {
      if (vSt.orient != 'v' || !vSt.isMain) continue;
      if (!inCullWindow(vSt.x - 60, hSt.y - 30, vSt.w + 120, hSt.h + 60, camX, camZ)) continue;
      if (!(hSt.id == "h_main_1" && vSt.id == "v_main_1")) drawCrosswalk(vSt.x + 6, hSt.y + 7, vSt.w - 12, hSt.h - 14, true);
      drawCrosswalk(vSt.x - 46, hSt.y + 7, 42, hSt.h - 14, false);
      drawCrosswalk(vSt.x + vSt.w + 4, hSt.y + 7, 42, hSt.h - 14, false);
      drawTrafficSignal(vSt.x - 10, hSt.y - 10, nsCol, env.glowAlpha);
      drawTrafficSignal(vSt.x + vSt.w + 10, hSt.y + hSt.h + 10, ewCol, env.glowAlpha);
    }
    if (hSt.y >= camZ - 1450.0f && hSt.y <= camZ + 1450.0f) {
      int startLX = std::max(240, static_cast<int>(std::floor((camX - 1500.0f) / 520.0f) * 520 + 240));
      for (int lx = startLX; lx < std::min(static_cast<int>(ww) - 120, static_cast<int>(camX + 1500)); lx += 520) {
        drawStreetLamp(lx, hSt.y - 10, env.glowAlpha);
        drawStreetLamp(lx, hSt.y + hSt.h + 10, env.glowAlpha);
      }
    }
  }

  // Opaque buildings first, pond after
  for (const auto& b : wd.buildings()) {
    if (b.type == "pond") continue;
    if (!inCullWindow(b.x, b.y, b.w, b.h, camX, camZ, 1800, 1600)) continue;
    drawBuilding(b, timeSec, env.glowAlpha);
  }
  for (const auto& b : wd.buildings()) {
    if (b.type != "pond") continue;
    if (!inCullWindow(b.x, b.y, b.w, b.h, camX, camZ, 1800, 1600)) continue;
    drawBuilding(b, timeSec, env.glowAlpha);
  }

  if (inCullWindow(240, 1050, 180, 160, camX, camZ)) drawToriiGate();

  for (const auto& pg : wd.playgrounds()) {
    if (inCullWindow(pg.x, pg.y, pg.w, pg.h, camX, camZ)) drawPlayground(pg, timeSec);
  }

  for (const auto& sp : wd.interactables()) {
    if (!inCullWindow(sp.x - 40, sp.y - 40, 80, 80, camX, camZ)) continue;
    drawInteractable(sp, occupiedSeats.count(sp.id) > 0, sp.id == nearestSpotId, timeSec, env.glowAlpha);
  }

  for (const auto& trNode : wd.trees()) {
    if (inCullWindow(trNode.x - 60, trNode.y - 60, 120, 120, camX, camZ)) drawTree(trNode, timeSec);
  }

  if (inCullWindow(1150, 240, 620, 220, camX, camZ)) drawOverheadLanterns(timeSec, env.glowAlpha);
  drawTrainOverpass(timeSec, env.glowAlpha, camX, camZ);

  if (hasWalkTarget) {
    float wg = static_cast<float>(wd.getGroundHeight(walkX, walkZ));
    float pulse = 13.0f + std::sin(timeSec * 8.0f) * 3.0f;
    drawMesh(dlRing_, {walkX, wg + 0.45f, walkZ, 0, 0, 0, pulse, 1, pulse, hexToRgb("#38bdf8"), 0.78f, hexToRgb("#38bdf8"), 0.8f, 0, 0, false, true});
  }

  // Drifting 3D sakura petals
  float winW = 2400.0f, winH = 1800.0f;
  float baseOffX = std::floor((camX - winW * 0.5f) / winW) * winW;
  float baseOffZ = std::floor((camZ - winH * 0.5f) / winH) * winH;
  for (auto& p : petals_) {
    p.x = std::fmod(p.x + p.vx * dt + std::sin(timeSec + p.phase) * 0.4f, winW);
    if (p.x < 0) p.x += winW;
    p.y = std::fmod(p.y + p.vy * dt, winH);
    p.h -= p.vh * dt;
    if (p.h < 4.0f) p.h = 105.0f;
    float wx = baseOffX + p.x; if (wx < camX - winW * 0.5f) wx += winW;
    float wz = baseOffZ + p.y; if (wz < camZ - winH * 0.5f) wz += winH;
    drawMesh(dlPlane_, {wx, p.h, wz, std::sin(timeSec * 2.2f + p.phase) * 0.8f, timeSec * 1.5f + p.phase, std::cos(timeSec * 1.7f + p.phase) * 0.6f,
      p.size * 1.5f, 1, p.size * 0.9f, hexToRgb("#fbcfe8"), 0.88f, hexToRgb("#f9a8d4"), 0.25f, 0, 0, true});
  }
}

void Renderer3D::drawPedestal(const std::string& accentHex) {
  drawMesh(dlCyl_, {0, -2.2f, 0, 0, 0, 0, 38, 4.4f, 38, hexToRgb("#1e293b"), 1, {}, 0, 0.35f});
  RGBf acc = hexToRgb(accentHex);
  drawMesh(dlRing_, {0, 0.2f, 0, 0, 0, 0, 20, 1, 20, acc, 0.9f, acc, 0.75f});
}

void Renderer3D::drawCharacter(ClientEntity& c, float timeSec, bool isSelf, bool isSelected,
                               bool overrideGround, float groundOverride,
                               bool overrideYaw, float yawOverride, bool hideRings) {
  float groundY = overrideGround ? groundOverride : static_cast<float>(WorldData::instance().getGroundHeight(c.x, c.y));
  bool isSitting = !c.sittingOn.empty();
  std::string veh = (!isSitting && !c.vehicle.empty() && c.vehicle != "none") ? c.vehicle : "";
  bool isCar = (veh == "car" || veh == "police_car");
  bool isBike = (veh == "bike" || veh == "police_bike");
  bool isBicycle = (veh == "bicycle");
  bool isMoving = c.moving && !isSitting;

  float stride = (isMoving && veh.empty()) ? std::sin(timeSec * 14.0f) : 0.0f;
  float bob = !veh.empty()
    ? (isMoving ? std::sin(timeSec * 16.0f) * 0.45f : 0.0f)
    : (isMoving ? std::abs(std::cos(timeSec * 14.0f)) * 2.2f : std::sin(timeSec * 2.5f + static_cast<float>(c.x)) * 0.45f);
  float seatDrop = isSitting ? 4.5f : (!veh.empty() ? (isCar ? -3.5f : -6.5f) : 0.0f);

  float targetYaw = overrideYaw ? yawOverride : dirToYaw(c.dir);
  if (overrideYaw || !c.yawInit) {
    c.renderYaw = targetYaw;
    c.yawInit = true;
  } else {
    float diff = std::atan2(std::sin(targetYaw - c.renderYaw), std::cos(targetYaw - c.renderYaw));
    c.renderYaw += diff * 0.22f;
  }
  float yaw = c.renderYaw;
  float cosY = std::cos(yaw), sinY = std::sin(yaw);
  float cx = static_cast<float>(c.x), cz = static_cast<float>(c.y);
  float bodyBaseY = groundY + bob - seatDrop;

  bool isKid = (c.ageGroup == "kid");
  bool isFemale = (c.gender == "female");
  float kY = isKid ? 0.72f : 1.0f;
  float kXZ = isKid ? 0.78f : 1.0f;

  auto vPart = [&](GLuint dl, float lx, float ly, float lz, float sx, float sy, float sz, RGBf col, float rx = 0, float ry = 0, float rz = 0, RGBf em = {}, float emI = 0, float alpha = 1.0f) {
    float wx = cx + lx * cosY + lz * sinY;
    float wz = cz - lx * sinY + lz * cosY;
    drawMesh(dl, {wx, groundY + ly, wz, rx, yaw + ry, rz, sx, sy, sz, col, alpha, em, emI, 0.25f});
  };

  auto part = [&](GLuint dl, float lx, float ly, float lz, float sx, float sy, float sz, RGBf col, float rx = 0, float ry = 0, float rz = 0, RGBf em = {}, float emI = 0, float alpha = 1.0f) {
    float sLx = lx * kXZ, sLz = lz * kXZ;
    float wx = cx + sLx * cosY + sLz * sinY;
    float wz = cz - sLx * sinY + sLz * cosY;
    drawMesh(dl, {wx, bodyBaseY + ly * kY, wz, rx, yaw + ry, rz, sx * kXZ, sy * kY, sz * kXZ, col, alpha, em, emI, 0.14f});
  };

  RGBf accCol = hexToRgb(c.accentColor.empty() ? "#f472b6" : c.accentColor);
  RGBf hairCol = hexToRgb(c.hairColor.empty() ? "#1e293b" : c.hairColor);

  // Draw 3D Vehicle if active
  if (isCar) {
    bool isPol = (veh == "police_car");
    RGBf bodyCol = isPol ? hexToRgb("#0f172a") : accCol;
    RGBf topCol = isPol ? hexToRgb("#f8fafc") : bodyCol;
    for (float wx : {-13.5f, 13.5f}) {
      for (float wz : {-14.0f, 14.0f}) {
        vPart(dlCyl_, wx, 5.0f, wz, 10, 4.5f, 10, hexToRgb("#0f172a"), 0, 0, static_cast<float>(kPi * 0.5));
        vPart(dlCyl_, wx + (wx > 0 ? 0.5f : -0.5f), 5.0f, wz, 5.2f, 4.2f, 5.2f, hexToRgb("#cbd5e1"), 0, 0, static_cast<float>(kPi * 0.5));
      }
    }
    vPart(dlBox_, 0, 10.5f, 0, 26, 9.5f, 44, bodyCol);
    if (isPol) vPart(dlBox_, 0, 14.5f, 1.5f, 26.4f, 5.5f, 28, hexToRgb("#f8fafc"));
    vPart(dlBox_, 0, 19.5f, -2.0f, 22, 9.5f, 22, topCol, 0, 0, 0, {}, 0, 0.45f);
    vPart(dlBox_, 0, 24.0f, -2.0f, 21.5f, 1.8f, 21.5f, topCol);
    vPart(dlBox_, -8.5f, 11, 22.2f, 5.5f, 3.2f, 1, hexToRgb("#fef08a"), 0, 0, 0, hexToRgb("#fef08a"), 0.9f);
    vPart(dlBox_, 8.5f, 11, 22.2f, 5.5f, 3.2f, 1, hexToRgb("#fef08a"), 0, 0, 0, hexToRgb("#fef08a"), 0.9f);
    vPart(dlBox_, -8.5f, 11, -22.2f, 5.5f, 3.0f, 1, hexToRgb("#ef4444"), 0, 0, 0, hexToRgb("#ef4444"), 0.75f);
    vPart(dlBox_, 8.5f, 11, -22.2f, 5.5f, 3.0f, 1, hexToRgb("#ef4444"), 0, 0, 0, hexToRgb("#ef4444"), 0.75f);
    if (isPol) {
      bool flash = std::sin(timeSec * 12.0f) > 0;
      vPart(dlBox_, -4.2f, 26.2f, -2.0f, 6.5f, 3.0f, 4.5f, hexToRgb("#ef4444"), 0, 0, 0, hexToRgb("#ef4444"), flash ? 1.1f : 0.25f);
      vPart(dlBox_, 4.2f, 26.2f, -2.0f, 6.5f, 3.0f, 4.5f, hexToRgb("#3b82f6"), 0, 0, 0, hexToRgb("#3b82f6"), flash ? 0.25f : 1.1f);
    }
  } else if (isBike) {
    bool isPol = (veh == "police_bike");
    RGBf fairing = isPol ? hexToRgb("#f8fafc") : accCol;
    vPart(dlCyl_, 0, 5.5f, 13.5f, 11, 3.5f, 11, hexToRgb("#0f172a"), 0, 0, static_cast<float>(kPi * 0.5));
    vPart(dlCyl_, 0, 5.5f, -13.5f, 11, 3.5f, 11, hexToRgb("#0f172a"), 0, 0, static_cast<float>(kPi * 0.5));
    vPart(dlBox_, 0, 10.5f, 0, 6.5f, 7.5f, 24, hexToRgb("#334155"));
    vPart(dlBox_, 0, 13.5f, 6.5f, 8.2f, 6.5f, 12, fairing);
    vPart(dlBox_, 0, 16.5f, 11.5f, 14, 2.2f, 2.5f, hexToRgb("#cbd5e1"));
    vPart(dlSphere_, 0, 14.5f, 13.5f, 4.5f, 4.5f, 3.5f, hexToRgb("#fef08a"), 0, 0, 0, hexToRgb("#fef08a"), 0.9f);
    if (isPol) {
      bool flash = std::sin(timeSec * 12.0f) > 0;
      vPart(dlCyl_, -3.5f, 22, -13, 2, 12, 2, hexToRgb("#cbd5e1"));
      vPart(dlSphere_, -3.5f, 28, -13, 4.5f, 4.5f, 4.5f, hexToRgb("#ef4444"), 0, 0, 0, hexToRgb("#ef4444"), flash ? 1.1f : 0.3f);
    }
  } else if (isBicycle) {
    vPart(dlCyl_, 0, 5.2f, 11.5f, 10.5f, 1.8f, 10.5f, hexToRgb("#0f172a"), 0, 0, static_cast<float>(kPi * 0.5));
    vPart(dlCyl_, 0, 5.2f, -11.5f, 10.5f, 1.8f, 10.5f, hexToRgb("#0f172a"), 0, 0, static_cast<float>(kPi * 0.5));
    vPart(dlBox_, 0, 10.2f, 0, 2.2f, 2.4f, 22, accCol);
    vPart(dlBox_, 0, 14.2f, 9.5f, 2.2f, 9.0f, 2.2f, accCol);
    vPart(dlBox_, 0, 18.2f, 9.5f, 13, 1.8f, 2.0f, hexToRgb("#cbd5e1"));
    vPart(dlBox_, 0, 14.8f, 13.0f, 7.5f, 5.0f, 5.5f, hexToRgb("#d97706"));
  }

  if (!hideRings) {
    if (isSelected) {
      drawMesh(dlRing_, {cx, groundY + 0.45f, cz, 0, 0, 0, 18, 1, 18, hexToRgb("#38bdf8"), 0.9f, hexToRgb("#38bdf8"), 0.75f, 0, 0, false, true});
    } else if (isSelf) {
      drawMesh(dlRing_, {cx, groundY + 0.42f, cz, 0, 0, 0, 16, 1, 16, hexToRgb("#f472b6"), 0.7f, hexToRgb("#f472b6"), 0.65f, 0, 0, false, true});
    }
  }

  drawMesh(dlCyl_, {cx, groundY + 0.3f, cz, 0, 0, 0, 22, 0.3f, 22, {0, 0, 0}, 0.34f, {}, 0, 0, 0, false, true});

  // Legs
  RGBf legCol = hexToRgb((c.outfit == "yukata" || c.outfit == "shrine") ? "#f8fafc" : "#1e293b");
  if (!isSitting) {
    float legSw = stride * 0.55f;
    part(dlBox_, -3.6f, 5.5f, std::sin(legSw) * 2.5f, 4.8f, 10, 5.5f, legCol, legSw);
    part(dlBox_, 3.6f, 5.5f, -std::sin(legSw) * 2.5f, 4.8f, 10, 5.5f, legCol, -legSw);
    part(dlBox_, -3.6f, 1.3f, std::sin(legSw) * 3.5f + 1.0f, 5.2f, 2.8f, 7.2f, hexToRgb("#0f172a"), legSw * 0.5f);
    part(dlBox_, 3.6f, 1.3f, -std::sin(legSw) * 3.5f + 1.0f, 5.2f, 2.8f, 7.2f, hexToRgb("#0f172a"), -legSw * 0.5f);
  } else {
    part(dlBox_, -3.8f, 6.2f, 4.0f, 4.8f, 5.0f, 9.0f, legCol);
    part(dlBox_, 3.8f, 6.2f, 4.0f, 4.8f, 5.0f, 9.0f, legCol);
    part(dlBox_, -3.8f, 3.0f, 7.6f, 4.8f, 5.0f, 4.5f, hexToRgb("#0f172a"));
    part(dlBox_, 3.8f, 3.0f, 7.6f, 4.8f, 5.0f, 4.5f, hexToRgb("#0f172a"));
  }

  RGBf outfitPrimary = accCol;
  if (c.outfit == "seifuku") outfitPrimary = hexToRgb("#1e3a8a");
  else if (c.outfit == "techwear") outfitPrimary = hexToRgb("#0f172a");
  else if (c.outfit == "cafe") outfitPrimary = hexToRgb("#78350f");
  else if (c.outfit == "shrine") outfitPrimary = hexToRgb("#dc2626");
  else if (c.outfit == "chef" || c.outfit == "doctor") outfitPrimary = hexToRgb("#f8fafc");
  else if (c.outfit == "police") outfitPrimary = hexToRgb("#172554");
  else if (c.outfit == "vendor") outfitPrimary = hexToRgb("#b45309");
  else if (c.outfit == "parcel" || c.outfit == "worker") outfitPrimary = hexToRgb("#1e293b");
  else if (c.outfit == "ranger") outfitPrimary = hexToRgb("#065f46");

  float torsoW = isFemale ? 14.5f : 16.5f;
  if (c.outfit == "shrine") {
    part(dlBox_, 0, 20.5f, 0, 15.5f, 9, 10, hexToRgb("#f8fafc"));
    part(dlCyl_, 0, 12.5f, 0, 18.5f, 11, 13, hexToRgb("#dc2626"));
  } else if (c.outfit == "yukata") {
    part(dlCyl_, 0, 17, 0, 17, 16, 12, outfitPrimary);
    part(dlCyl_, 0, 14.5f, 0, 17.8f, 4.2f, 12.6f, hexToRgb("#fbbf24"));
    part(dlBox_, 0, 22.5f, 4.5f, 7, 5, 2.5f, hexToRgb("#fde68a"));
  } else {
    part(dlBox_, 0, 17.5f, 0, torsoW, 15, 10.5f, outfitPrimary);
    if (isFemale && (c.outfit == "hoodie" || c.outfit == "cafe" || c.outfit == "seifuku")) {
      part(dlCyl_, 0, 10.2f, 0, 17.2f, 4.5f, 12, outfitPrimary);
    }
    if (isKid) part(dlBox_, 0, 18.5f, -7.2f, 11.5f, 12, 5.2f, accCol);

    if (c.outfit == "hoodie") {
      part(dlSphere_, 0, 24.5f, -5.2f, 12, 6.5f, 8, outfitPrimary);
    } else if (c.outfit == "seifuku") {
      part(dlBox_, 0, 22.5f, 4.6f, 12, 4.5f, 2.5f, hexToRgb("#f8fafc"));
      part(dlBox_, 0, 19.5f, 5.7f, 3.2f, 6, 1.4f, accCol);
    } else if (c.outfit == "techwear") {
      part(dlBox_, 0, 18.5f, 5.4f, 15, 2.8f, 1.4f, accCol, 0, 0, 0, accCol, 0.65f);
    } else if (c.outfit == "cafe") {
      part(dlBox_, 0, 15.5f, 5.4f, 12.5f, 11.5f, 1.5f, hexToRgb("#f8fafc"));
    } else if (c.outfit == "chef") {
      part(dlBox_, 0, 15.5f, 5.4f, 12.5f, 10, 1.5f, accCol);
    } else if (c.outfit == "police") {
      part(dlBox_, 0, 11.5f, 0, 16.8f, 2.5f, 11.2f, hexToRgb("#0f172a"));
      part(dlBox_, -4.2f, 20.5f, 5.5f, 3.2f, 3.2f, 1.0f, hexToRgb("#fbbf24"), 0, 0, 0, hexToRgb("#f59e0b"), 0.35f);
      part(dlBox_, 6.5f, 23.5f, 2.5f, 2.6f, 4.0f, 2.6f, hexToRgb("#38bdf8"), 0, 0, 0, hexToRgb("#38bdf8"), 0.4f);
    } else if (c.outfit == "doctor") {
      part(dlBox_, 0, 21.5f, 4.8f, 6, 6.5f, 2.0f, hexToRgb("#0d9488"));
      part(dlBox_, -4.2f, 19.5f, 5.5f, 3.2f, 1.2f, 0.8f, hexToRgb("#ef4444"));
      part(dlBox_, -4.2f, 19.5f, 5.5f, 1.2f, 3.2f, 0.8f, hexToRgb("#ef4444"));
      part(dlCyl_, 0, 24.8f, 1.2f, 11.5f, 1.8f, 10.8f, hexToRgb("#334155"));
    } else if (c.outfit == "vendor") {
      part(dlBox_, 0, 15, 5.4f, 13, 10.5f, 1.5f, hexToRgb("#fef3c7"));
      part(dlBox_, 0, 22.5f, 5.3f, 4.5f, 5.5f, 1.5f, accCol);
    } else if (c.outfit == "parcel") {
      part(dlBox_, 0, 18, 5.4f, 16.4f, 3.2f, 1.4f, hexToRgb("#eab308"), 0, 0, 0, hexToRgb("#ca8a04"), 0.25f);
    } else if (c.outfit == "ranger") {
      part(dlBox_, 0, 18.2f, 5.4f, 16.2f, 2.6f, 1.4f, hexToRgb("#34d399"), 0, 0, 0, hexToRgb("#10b981"), 0.25f);
    } else if (c.outfit == "worker") {
      part(dlBox_, 0, 18.0f, 0, torsoW + 0.8f, 12.5f, 11.2f, accCol);
      part(dlBox_, 0, 15.0f, 5.8f, torsoW + 1.0f, 2.0f, 0.8f, hexToRgb("#e2e8f0"), 0, 0, 0, hexToRgb("#e2e8f0"), 0.25f);
    }
  }

  // Arms & tools
  bool holdingBox = (c.carryingParcel || c.outfit == "parcel");
  float armSw = isSitting ? -0.35f : (holdingBox ? -0.55f : -stride * 0.55f);
  RGBf armCol = (c.outfit == "shrine") ? hexToRgb("#f8fafc") : outfitPrimary;
  part(dlBox_, -10.2f, 17.5f, std::sin(armSw) * 2.5f, 4.2f, 12, 4.5f, armCol, armSw, 0, 0.08f);
  part(dlBox_, 10.2f, 17.5f, (holdingBox ? std::sin(armSw) : -std::sin(armSw)) * 2.5f, 4.2f, 12, 4.5f, armCol, holdingBox ? armSw : -armSw, 0, -0.08f);
  RGBf skin = hexToRgb("#fde2c8");
  part(dlSphere_, -10.5f, 11.2f, std::sin(armSw) * 4.5f, 4, 4, 4, skin);
  part(dlSphere_, 10.5f, 11.2f, (holdingBox ? std::sin(armSw) : -std::sin(armSw)) * 4.5f, 4, 4, 4, skin);

  if (holdingBox) {
    part(dlBox_, 0, 15.5f, 9.8f, 12, 9.5f, 10, hexToRgb("#d97706"));
    part(dlBox_, 0, 15.5f, 9.8f, 12.3f, 1.8f, 10.3f, hexToRgb("#fef3c7"));
  }
  if (c.workAction == "sweep") {
    float sweepAng = std::sin(timeSec * 8.0f + cx) * 0.4f;
    part(dlCyl_, 10.5f, 11.5f, 6.5f, 2.0f, 26, 2.0f, hexToRgb("#b45309"), 0.55f, 0, sweepAng);
    part(dlBox_, 10.5f + sweepAng * 8.0f, 2.5f, 13.5f, 10.5f, 4.2f, 4.2f, hexToRgb("#fde047"), 0, sweepAng, 0);
  } else if (c.workAction == "repair") {
    float wAng = !isMoving ? std::sin(timeSec * 9.0f + cx) * 0.45f : 0.0f;
    part(dlBox_, 11.2f, 13.5f, 6.2f, 2.2f, 11, 2.2f, hexToRgb("#cbd5e1"), 1.1f + wAng);
    part(dlBox_, 11.2f, 15.5f, 10.5f, 4.8f, 3.5f, 3.5f, hexToRgb("#94a3b8"), wAng);
  }

  // Head & Face
  part(dlSphere_, 0, 32.5f, 0, 19.5f, 18.5f, 18.5f, skin);
  part(dlSphere_, -3.6f, 32.2f, 8.7f, 2.5f, 3.1f, 1.6f, hexToRgb("#0f172a"));
  part(dlSphere_, 3.6f, 32.2f, 8.7f, 2.5f, 3.1f, 1.6f, hexToRgb("#0f172a"));
  part(dlSphere_, -5.7f, 29.8f, 8.2f, 3.2f, 1.6f, 1.2f, hexToRgb("#f472b6"), 0, 0, 0, {}, 0, 0.65f);
  part(dlSphere_, 5.7f, 29.8f, 8.2f, 3.2f, 1.6f, 1.2f, hexToRgb("#f472b6"), 0, 0, 0, {}, 0, 0.65f);

  // Hair
  part(dlSphere_, 0, 35.8f, -1.0f, 20.8f, 15, 20.5f, hairCol);
  if (c.hairStyle == "long") {
    part(dlBox_, 0, 26.5f, -6.5f, 20, 19, 8, hairCol);
    part(dlBox_, -8.8f, 29.5f, 3.2f, 3.6f, 12, 4.5f, hairCol);
    part(dlBox_, 8.8f, 29.5f, 3.2f, 3.6f, 12, 4.5f, hairCol);
  } else if (c.hairStyle == "bob") {
    part(dlBox_, 0, 30.8f, -5.8f, 20.6f, 11, 8.5f, hairCol);
    part(dlBox_, -8.8f, 30.8f, 2.6f, 3.8f, 10, 5.5f, hairCol);
    part(dlBox_, 8.8f, 30.8f, 2.6f, 3.8f, 10, 5.5f, hairCol);
  } else if (c.hairStyle == "spiky") {
    part(dlCone_, 0, 44.5f, 0, 7, 10, 7, hairCol);
    part(dlCone_, -6.5f, 42.5f, 1, 6.5f, 9.5f, 6.5f, hairCol, 0.2f, 0, 0.55f);
    part(dlCone_, 6.5f, 42.5f, 1, 6.5f, 9.5f, 6.5f, hairCol, 0.2f, 0, -0.55f);
    part(dlCone_, -4.5f, 41.5f, -5.5f, 6.5f, 9, 6.5f, hairCol, -0.5f, 0, 0.35f);
    part(dlCone_, 4.5f, 41.5f, -5.5f, 6.5f, 9, 6.5f, hairCol, -0.5f, 0, -0.35f);
  } else if (c.hairStyle == "ponytail") {
    part(dlSphere_, 0, 35.5f, -10.5f, 5, 5, 5, accCol);
    part(dlCone_, 0, 29.5f, -13.5f, 7.5f, 16, 7.5f, hairCol, 2.75f);
  }

  // Accessories
  if (c.accessory == "headphones") {
    part(dlBox_, 0, 42.8f, 0, 18.5f, 2.5f, 3.2f, accCol, 0, 0, 0, accCol, 0.35f);
    part(dlCyl_, -10.8f, 33.2f, 0, 5.5f, 4, 7.2f, hexToRgb("#0f172a"), 0, 0, static_cast<float>(kPi * 0.5));
    part(dlCyl_, 10.8f, 33.2f, 0, 5.5f, 4, 7.2f, hexToRgb("#0f172a"), 0, 0, static_cast<float>(kPi * 0.5));
  } else if (c.accessory == "glasses") {
    part(dlBox_, -3.8f, 32.3f, 9.7f, 5.8f, 3.8f, 1, hexToRgb("#e2e8f0"));
    part(dlBox_, 3.8f, 32.3f, 9.7f, 5.8f, 3.8f, 1, hexToRgb("#e2e8f0"));
    part(dlBox_, 0, 32.5f, 9.7f, 2.4f, 1, 1, hexToRgb("#e2e8f0"));
  } else if (c.accessory == "catears") {
    part(dlCone_, -6.2f, 43.2f, 1.2f, 6.2f, 8.2f, 5.2f, hairCol, 0, 0, 0.24f);
    part(dlCone_, 6.2f, 43.2f, 1.2f, 6.2f, 8.2f, 5.2f, hairCol, 0, 0, -0.24f);
  } else if (c.accessory == "kitsune") {
    part(dlSphere_, 7.2f, 39.8f, 5.5f, 8.5f, 7.2f, 4.2f, hexToRgb("#f8fafc"), 0, 0.45f, -0.25f);
    part(dlBox_, 7.2f, 39.8f, 7.6f, 4.5f, 1.5f, 0.8f, hexToRgb("#ef4444"), 0, 0.45f, -0.25f);
  } else if (c.accessory == "headband") {
    part(dlCyl_, 0, 36.8f, 0.2f, 20.6f, 2.6f, 19.6f, hexToRgb("#f8fafc"));
  } else if (c.accessory == "ribbon") {
    part(dlBox_, -2.6f, 43.2f, -1, 5.2f, 3.2f, 2.4f, hexToRgb("#ef4444"), 0, 0, 0.25f);
    part(dlBox_, 2.6f, 43.2f, -1, 5.2f, 3.2f, 2.4f, hexToRgb("#ef4444"), 0, 0, -0.25f);
  } else if (c.accessory == "police_cap") {
    part(dlCyl_, 0, 41.2f, 0, 21.5f, 5.2f, 21.5f, hexToRgb("#172554"));
    part(dlBox_, 0, 38.8f, 9.2f, 15.5f, 1.6f, 6.2f, hexToRgb("#0f172a"));
    part(dlSphere_, 0, 42.2f, 10.5f, 3.4f, 3.4f, 1.5f, hexToRgb("#fbbf24"), 0, 0, 0, hexToRgb("#f59e0b"), 0.4f);
  } else if (c.accessory == "parcel_cap") {
    part(dlSphere_, 0, 39.2f, -0.5f, 20.6f, 10, 20.6f, hexToRgb("#1e293b"));
    part(dlBox_, 0, 38.6f, 9.2f, 14.5f, 1.6f, 6.5f, hexToRgb("#eab308"));
  } else if (c.accessory == "hardhat") {
    part(dlSphere_, 0, 39.8f, -0.2f, 21.8f, 12, 21.8f, hexToRgb("#facc15"));
    part(dlCyl_, 0, 37.6f, 0.8f, 22.8f, 2.0f, 23.6f, hexToRgb("#eab308"));
  }
}

} // namespace yorumachi
