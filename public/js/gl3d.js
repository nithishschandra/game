(function (root) {
  // Lightweight zero-dependency WebGL 3D engine for YoruMachi

  const VERT_SRC = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec2 aUv;

    uniform mat4 uViewProj;
    uniform mat4 uModel;
    uniform mat4 uNormalMat;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;

    void main() {
      vec4 worldPos = uModel * vec4(aPosition, 1.0);
      vWorldPos = worldPos.xyz;
      vNormal = normalize((uNormalMat * vec4(aNormal, 0.0)).xyz);
      vUv = aUv;
      gl_Position = uViewProj * worldPos;
    }
  `;

  const FRAG_SRC = `
    precision mediump float;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;

    uniform vec4 uColor;
    uniform vec3 uEmissive;
    uniform float uUseTexture;
    uniform sampler2D uTexture;

    uniform vec3 uLightDir;
    uniform vec3 uLightColor;
    uniform vec3 uSkyColor;
    uniform vec3 uGroundAmbient;
    uniform vec3 uFogColor;
    uniform float uFogNear;
    uniform float uFogFar;
    uniform vec3 uCameraPos;
    uniform float uSpecStrength;

    void main() {
      vec4 texSample = uUseTexture > 0.5 ? texture2D(uTexture, vUv) : vec4(1.0);
      vec4 baseColor = vec4(uColor.rgb * texSample.rgb, uColor.a * texSample.a);
      if (baseColor.a < 0.02) discard;

      vec3 N = normalize(vNormal);
      vec3 L = normalize(uLightDir);
      vec3 V = normalize(uCameraPos - vWorldPos);

      float diff = max(dot(N, L), 0.0);
      float hemiFactor = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 ambient = mix(uGroundAmbient, uSkyColor, hemiFactor);

      // Subtle rim/back fill so shadowed 3D edges stay readable
      float backFill = max(dot(N, normalize(vec3(-L.x, 0.4, -L.z))), 0.0) * 0.22;

      vec3 spec = vec3(0.0);
      if (uSpecStrength > 0.001) {
        vec3 H = normalize(L + V);
        float s = pow(max(dot(N, H), 0.0), 28.0);
        spec = uLightColor * (s * uSpecStrength);
      }

      vec3 lit = baseColor.rgb * (ambient + uLightColor * (diff + backFill)) + spec + uEmissive * texSample.rgb;

      float dist = length(uCameraPos - vWorldPos);
      float fogT = clamp((dist - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 1.0);
      vec3 finalColor = mix(lit, uFogColor, fogT * fogT);

      gl_FragColor = vec4(finalColor, baseColor.a);
    }
  `;

  const SKY_VERT_SRC = `
    attribute vec2 aPos;
    varying vec2 vScreenUv;
    void main() {
      vScreenUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.9999, 1.0);
    }
  `;

  const SKY_FRAG_SRC = `
    precision mediump float;
    varying vec2 vScreenUv;
    uniform vec3 uSkyTop;
    uniform vec3 uSkyHorizon;
    void main() {
      float t = smoothstep(0.18, 0.95, vScreenUv.y);
      vec3 col = mix(uSkyHorizon, uSkyTop, t);
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  // --- Math Helpers (Column-Major Mat4) ---
  function mat4Create() {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
  }

  function mat4Multiply(out, a, b) {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

    let b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3];
    out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[4]; b1 = b[5]; b2 = b[6]; b3 = b[7];
    out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[8]; b1 = b[9]; b2 = b[10]; b3 = b[11];
    out[8] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[9] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[12]; b1 = b[13]; b2 = b[14]; b3 = b[15];
    out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    return out;
  }

  function mat4Perspective(out, fovyRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovyRad / 2);
    const nf = 1 / (near - far);
    out[0] = f / aspect;
    out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0;
    out[5] = f;
    out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[12] = 0; out[13] = 0;
    out[14] = 2 * far * near * nf;
    out[15] = 0;
    return out;
  }

  function mat4LookAt(out, eye, target, up) {
    let zx = eye[0] - target[0];
    let zy = eye[1] - target[1];
    let zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  }

  function mat4Invert(out, a) {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;

    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1.0 / det;

    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
  }

  // Rotation order: Ry * Rx * Rz applied to Scale, then Translate
  function mat4FromTRS(out, tx, ty, tz, rx, ry, rz, sx, sy, sz) {
    const cx = Math.cos(rx), sxr = Math.sin(rx);
    const cy = Math.cos(ry), syr = Math.sin(ry);
    const cz = Math.cos(rz), szr = Math.sin(rz);

    // R = Ry * Rx * Rz
    const r00 = cy * cz + syr * sxr * szr;
    const r01 = cx * szr;
    const r02 = -syr * cz + cy * sxr * szr;

    const r10 = -cy * szr + syr * sxr * cz;
    const r11 = cx * cz;
    const r12 = syr * szr + cy * sxr * cz;

    const r20 = syr * cx;
    const r21 = -sxr;
    const r22 = cy * cx;

    out[0] = r00 * sx; out[1] = r01 * sx; out[2] = r02 * sx; out[3] = 0;
    out[4] = r10 * sy; out[5] = r11 * sy; out[6] = r12 * sy; out[7] = 0;
    out[8] = r20 * sz; out[9] = r21 * sz; out[10] = r22 * sz; out[11] = 0;
    out[12] = tx; out[13] = ty; out[14] = tz; out[15] = 1;
    return out;
  }

  function mat4NormalFromTRS(out, rx, ry, rz, sx, sy, sz) {
    const invSx = sx ? 1 / sx : 1;
    const invSy = sy ? 1 / sy : 1;
    const invSz = sz ? 1 / sz : 1;
    mat4FromTRS(out, 0, 0, 0, rx, ry, rz, invSx, invSy, invSz);
    return out;
  }

  function hexToRgb(hex, out = [1, 1, 1]) {
    if (typeof hex !== 'string') return out;
    let h = hex.trim();
    if (h[0] === '#') h = h.slice(1);
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    if (h.length !== 6) return out;
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return out;
    out[0] = ((n >> 16) & 255) / 255;
    out[1] = ((n >> 8) & 255) / 255;
    out[2] = (n & 255) / 255;
    return out;
  }

  // --- Geometry Builders (pos3, norm3, uv2) ---
  function buildBoxGeometry() {
    const faces = [
      // +Z front
      { n: [0, 0, 1], v: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] },
      // -Z back
      { n: [0, 0, -1], v: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]] },
      // +X right
      { n: [1, 0, 0], v: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]] },
      // -X left
      { n: [-1, 0, 0], v: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]] },
      // +Y top
      { n: [0, 1, 0], v: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]] },
      // -Y bottom
      { n: [0, -1, 0], v: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]] }
    ];
    const verts = [];
    const indices = [];
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    let idx = 0;
    for (const f of faces) {
      for (let i = 0; i < 4; i++) {
        verts.push(f.v[i][0], f.v[i][1], f.v[i][2], f.n[0], f.n[1], f.n[2], uvs[i][0], uvs[i][1]);
      }
      indices.push(idx, idx + 1, idx + 2, idx, idx + 2, idx + 3);
      idx += 4;
    }
    return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
  }

  function buildPlaneGeometry() {
    const verts = new Float32Array([
      -0.5, 0,  0.5,  0, 1, 0,  0, 0,
       0.5, 0,  0.5,  0, 1, 0,  1, 0,
       0.5, 0, -0.5,  0, 1, 0,  1, 1,
      -0.5, 0, -0.5,  0, 1, 0,  0, 1
    ]);
    const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
    return { verts, indices };
  }

  function buildCylinderGeometry(segs = 14) {
    const verts = [];
    const indices = [];
    // Sides
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const x = Math.cos(a) * 0.5;
      const z = Math.sin(a) * 0.5;
      const nx = Math.cos(a);
      const nz = Math.sin(a);
      const u = i / segs;
      verts.push(x, -0.5, z, nx, 0, nz, u, 0);
      verts.push(x, 0.5, z, nx, 0, nz, u, 1);
    }
    for (let i = 0; i < segs; i++) {
      const b = i * 2;
      indices.push(b, b + 1, b + 3, b, b + 3, b + 2);
    }
    // Top cap
    const topCenter = verts.length / 8;
    verts.push(0, 0.5, 0, 0, 1, 0, 0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      verts.push(Math.cos(a) * 0.5, 0.5, Math.sin(a) * 0.5, 0, 1, 0, 0.5, 0.5);
    }
    for (let i = 0; i < segs; i++) {
      indices.push(topCenter, topCenter + 1 + i + 1, topCenter + 1 + i);
    }
    // Bottom cap
    const botCenter = verts.length / 8;
    verts.push(0, -0.5, 0, 0, -1, 0, 0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      verts.push(Math.cos(a) * 0.5, -0.5, Math.sin(a) * 0.5, 0, -1, 0, 0.5, 0.5);
    }
    for (let i = 0; i < segs; i++) {
      indices.push(botCenter, botCenter + 1 + i, botCenter + 1 + i + 1);
    }
    return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
  }

  function buildConeGeometry(segs = 14) {
    const verts = [];
    const indices = [];
    const slopeY = 0.5;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const am = (a0 + a1) * 0.5;
      const nx = Math.cos(am);
      const nz = Math.sin(am);
      const nLen = Math.hypot(nx, slopeY, nz);
      const ny = slopeY / nLen;
      const rnx = nx / nLen;
      const rnz = nz / nLen;

      const base = verts.length / 8;
      verts.push(Math.cos(a0) * 0.5, -0.5, Math.sin(a0) * 0.5, rnx, ny, rnz, 0, 0);
      verts.push(Math.cos(a1) * 0.5, -0.5, Math.sin(a1) * 0.5, rnx, ny, rnz, 1, 0);
      verts.push(0, 0.5, 0, rnx, ny, rnz, 0.5, 1);
      indices.push(base, base + 2, base + 1);
    }
    const botCenter = verts.length / 8;
    verts.push(0, -0.5, 0, 0, -1, 0, 0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      verts.push(Math.cos(a) * 0.5, -0.5, Math.sin(a) * 0.5, 0, -1, 0, 0.5, 0.5);
    }
    for (let i = 0; i < segs; i++) {
      indices.push(botCenter, botCenter + 1 + i, botCenter + 1 + i + 1);
    }
    return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
  }

  function buildSphereGeometry(rings = 10, segs = 14) {
    const verts = [];
    const indices = [];
    for (let r = 0; r <= rings; r++) {
      const v = r / rings;
      const phi = v * Math.PI;
      const y = Math.cos(phi) * 0.5;
      const rad = Math.sin(phi) * 0.5;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const theta = u * Math.PI * 2;
        const x = Math.cos(theta) * rad;
        const z = Math.sin(theta) * rad;
        const nx = Math.cos(theta) * Math.sin(phi);
        const ny = Math.cos(phi);
        const nz = Math.sin(theta) * Math.sin(phi);
        verts.push(x, y, z, nx, ny, nz, u, v);
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const a = r * (segs + 1) + s;
        const b = a + segs + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
  }

  function pushTriangle(verts, indices, p0, p1, p2) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const base = verts.length / 8;
    verts.push(p0[0], p0[1], p0[2], nx, ny, nz, 0, 0);
    verts.push(p1[0], p1[1], p1[2], nx, ny, nz, 1, 0);
    verts.push(p2[0], p2[1], p2[2], nx, ny, nz, 0.5, 1);
    indices.push(base, base + 1, base + 2);
  }

  function buildGableRoofGeometry() {
    // Ridge running along X-axis, sloped front (+Z) and back (-Z)
    const verts = [];
    const indices = [];
    const fl = [-0.5, -0.5, 0.5], fr = [0.5, -0.5, 0.5];
    const bl = [-0.5, -0.5, -0.5], br = [0.5, -0.5, -0.5];
    const rl = [-0.5, 0.5, 0], rr = [0.5, 0.5, 0];

    // Front slope
    pushTriangle(verts, indices, fl, fr, rr);
    pushTriangle(verts, indices, fl, rr, rl);
    // Back slope
    pushTriangle(verts, indices, br, bl, rl);
    pushTriangle(verts, indices, br, rl, rr);
    // Left gable
    pushTriangle(verts, indices, bl, fl, rl);
    // Right gable
    pushTriangle(verts, indices, fr, br, rr);
    // Bottom
    pushTriangle(verts, indices, bl, br, fr);
    pushTriangle(verts, indices, bl, fr, fl);
    return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
  }

  function buildHipRoofGeometry() {
    const verts = [];
    const indices = [];
    const fl = [-0.5, -0.5, 0.5], fr = [0.5, -0.5, 0.5];
    const bl = [-0.5, -0.5, -0.5], br = [0.5, -0.5, -0.5];
    const rl = [-0.26, 0.5, 0], rr = [0.26, 0.5, 0];

    // Front
    pushTriangle(verts, indices, fl, fr, rr);
    pushTriangle(verts, indices, fl, rr, rl);
    // Back
    pushTriangle(verts, indices, br, bl, rl);
    pushTriangle(verts, indices, br, rl, rr);
    // Left hip
    pushTriangle(verts, indices, bl, fl, rl);
    // Right hip
    pushTriangle(verts, indices, fr, br, rr);
    // Bottom
    pushTriangle(verts, indices, bl, br, fr);
    pushTriangle(verts, indices, bl, fr, fl);
    return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
  }

  function buildRingGeometry(inner = 0.82, outer = 1.0, segs = 28) {
    const verts = [];
    const indices = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      verts.push(c * inner, 0, s * inner, 0, 1, 0, 0, 0);
      verts.push(c * outer, 0, s * outer, 0, 1, 0, 1, 1);
    }
    for (let i = 0; i < segs; i++) {
      const b = i * 2;
      indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
  }

  function compileShader(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) || 'Shader compile error');
    }
    return s;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) || 'Program link error');
    }
    return p;
  }

  function createEngine(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
      || canvas.getContext('experimental-webgl', { antialias: true, alpha: false });

    if (!gl) {
      return null;
    }

    const prog = createProgram(gl, VERT_SRC, FRAG_SRC);
    const skyProg = createProgram(gl, SKY_VERT_SRC, SKY_FRAG_SRC);

    const locs = {
      aPosition: gl.getAttribLocation(prog, 'aPosition'),
      aNormal: gl.getAttribLocation(prog, 'aNormal'),
      aUv: gl.getAttribLocation(prog, 'aUv'),
      uViewProj: gl.getUniformLocation(prog, 'uViewProj'),
      uModel: gl.getUniformLocation(prog, 'uModel'),
      uNormalMat: gl.getUniformLocation(prog, 'uNormalMat'),
      uColor: gl.getUniformLocation(prog, 'uColor'),
      uEmissive: gl.getUniformLocation(prog, 'uEmissive'),
      uUseTexture: gl.getUniformLocation(prog, 'uUseTexture'),
      uTexture: gl.getUniformLocation(prog, 'uTexture'),
      uLightDir: gl.getUniformLocation(prog, 'uLightDir'),
      uLightColor: gl.getUniformLocation(prog, 'uLightColor'),
      uSkyColor: gl.getUniformLocation(prog, 'uSkyColor'),
      uGroundAmbient: gl.getUniformLocation(prog, 'uGroundAmbient'),
      uFogColor: gl.getUniformLocation(prog, 'uFogColor'),
      uFogNear: gl.getUniformLocation(prog, 'uFogNear'),
      uFogFar: gl.getUniformLocation(prog, 'uFogFar'),
      uCameraPos: gl.getUniformLocation(prog, 'uCameraPos'),
      uSpecStrength: gl.getUniformLocation(prog, 'uSpecStrength')
    };

    const skyLocs = {
      aPos: gl.getAttribLocation(skyProg, 'aPos'),
      uSkyTop: gl.getUniformLocation(skyProg, 'uSkyTop'),
      uSkyHorizon: gl.getUniformLocation(skyProg, 'uSkyHorizon')
    };

    // Fullscreen sky quad
    const skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    function uploadMesh(data) {
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, data.verts, gl.STATIC_DRAW);
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
      return { vbo, ibo, count: data.indices.length };
    }

    const meshes = {
      box: uploadMesh(buildBoxGeometry()),
      plane: uploadMesh(buildPlaneGeometry()),
      cylinder: uploadMesh(buildCylinderGeometry(14)),
      cone: uploadMesh(buildConeGeometry(14)),
      sphere: uploadMesh(buildSphereGeometry(10, 14)),
      gable: uploadMesh(buildGableRoofGeometry()),
      hip: uploadMesh(buildHipRoofGeometry()),
      ring: uploadMesh(buildRingGeometry(0.8, 1.0, 28))
    };

    // 1x1 white fallback texture
    const whiteTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, whiteTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));

    const projMat = mat4Create();
    const viewMat = mat4Create();
    const viewProjMat = mat4Create();
    const invViewProjMat = mat4Create();
    const modelMat = mat4Create();
    const normalMat = mat4Create();
    const cameraPos = [0, 300, 300];
    let viewportW = 1;
    let viewportH = 1;
    let activeMeshName = null;
    let activeTexture = null;

    const rgbTmp = [1, 1, 1];
    const emTmp = [0, 0, 0];

    function bindMesh(meshName) {
      if (activeMeshName === meshName) return;
      activeMeshName = meshName;
      const m = meshes[meshName];
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
      const stride = 32; // 8 floats
      gl.enableVertexAttribArray(locs.aPosition);
      gl.vertexAttribPointer(locs.aPosition, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(locs.aNormal);
      gl.vertexAttribPointer(locs.aNormal, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(locs.aUv);
      gl.vertexAttribPointer(locs.aUv, 2, gl.FLOAT, false, stride, 24);
    }

    function beginFrame(width, height, eye, target, fovDeg, env) {
      viewportW = Math.max(1, width);
      viewportH = Math.max(1, height);
      gl.viewport(0, 0, canvas.width, canvas.height);

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      // Clear & draw sky backdrop
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(skyProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
      gl.enableVertexAttribArray(skyLocs.aPos);
      gl.vertexAttribPointer(skyLocs.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3fv(skyLocs.uSkyTop, env.skyTop);
      gl.uniform3fv(skyLocs.uSkyHorizon, env.skyHorizon);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);

      // Compute matrices
      cameraPos[0] = eye[0];
      cameraPos[1] = eye[1];
      cameraPos[2] = eye[2];
      mat4Perspective(projMat, (fovDeg * Math.PI) / 180, viewportW / viewportH, 10, 4500);
      mat4LookAt(viewMat, eye, target, [0, 1, 0]);
      mat4Multiply(viewProjMat, projMat, viewMat);
      mat4Invert(invViewProjMat, viewProjMat);

      gl.useProgram(prog);
      gl.uniformMatrix4fv(locs.uViewProj, false, viewProjMat);
      gl.uniform3fv(locs.uLightDir, env.lightDir);
      gl.uniform3fv(locs.uLightColor, env.lightColor);
      gl.uniform3fv(locs.uSkyColor, env.skyAmbient);
      gl.uniform3fv(locs.uGroundAmbient, env.groundAmbient);
      gl.uniform3fv(locs.uFogColor, env.fogColor);
      gl.uniform1f(locs.uFogNear, env.fogNear);
      gl.uniform1f(locs.uFogFar, env.fogFar);
      gl.uniform3fv(locs.uCameraPos, cameraPos);

      activeMeshName = null;
      activeTexture = null;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, whiteTex);
      gl.uniform1i(locs.uTexture, 0);
    }

    function drawMesh(meshName, opts) {
      const m = meshes[meshName];
      if (!m) return;
      bindMesh(meshName);

      const tx = opts.x || 0;
      const ty = opts.y || 0;
      const tz = opts.z || 0;
      const rx = opts.rx || 0;
      const ry = opts.ry || 0;
      const rz = opts.rz || 0;
      const sx = opts.sx !== undefined ? opts.sx : 1;
      const sy = opts.sy !== undefined ? opts.sy : 1;
      const sz = opts.sz !== undefined ? opts.sz : 1;

      mat4FromTRS(modelMat, tx, ty, tz, rx, ry, rz, sx, sy, sz);
      mat4NormalFromTRS(normalMat, rx, ry, rz, sx, sy, sz);

      gl.uniformMatrix4fv(locs.uModel, false, modelMat);
      gl.uniformMatrix4fv(locs.uNormalMat, false, normalMat);

      if (typeof opts.color === 'string') {
        hexToRgb(opts.color, rgbTmp);
      } else if (Array.isArray(opts.color)) {
        rgbTmp[0] = opts.color[0];
        rgbTmp[1] = opts.color[1];
        rgbTmp[2] = opts.color[2];
      } else {
        rgbTmp[0] = 1; rgbTmp[1] = 1; rgbTmp[2] = 1;
      }
      const alpha = opts.alpha !== undefined ? opts.alpha : 1.0;
      gl.uniform4f(locs.uColor, rgbTmp[0], rgbTmp[1], rgbTmp[2], alpha);

      if (typeof opts.emissive === 'string') {
        hexToRgb(opts.emissive, emTmp);
        const ei = opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 1.0;
        gl.uniform3f(locs.uEmissive, emTmp[0] * ei, emTmp[1] * ei, emTmp[2] * ei);
      } else if (Array.isArray(opts.emissive)) {
        const ei = opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 1.0;
        gl.uniform3f(locs.uEmissive, opts.emissive[0] * ei, opts.emissive[1] * ei, opts.emissive[2] * ei);
      } else {
        gl.uniform3f(locs.uEmissive, 0, 0, 0);
      }

      gl.uniform1f(locs.uSpecStrength, opts.spec !== undefined ? opts.spec : 0.12);

      if (opts.texture) {
        if (activeTexture !== opts.texture) {
          activeTexture = opts.texture;
          gl.bindTexture(gl.TEXTURE_2D, opts.texture);
        }
        gl.uniform1f(locs.uUseTexture, 1.0);
      } else {
        if (activeTexture !== whiteTex) {
          activeTexture = whiteTex;
          gl.bindTexture(gl.TEXTURE_2D, whiteTex);
        }
        gl.uniform1f(locs.uUseTexture, 0.0);
      }

      if (opts.doubleSided) gl.disable(gl.CULL_FACE);
      if (opts.noDepthWrite) gl.depthMask(false);

      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);

      if (opts.noDepthWrite) gl.depthMask(true);
      if (opts.doubleSided) gl.enable(gl.CULL_FACE);
    }

    function createTextureFromCanvas(srcCanvas, flipY = true) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipY ? 1 : 0);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      activeTexture = tex;
      return tex;
    }

    function project(wx, wy, wz) {
      const m = viewProjMat;
      const cx = m[0] * wx + m[4] * wy + m[8] * wz + m[12];
      const cy = m[1] * wx + m[5] * wy + m[9] * wz + m[13];
      const cz = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
      const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
      if (cw <= 0.001) return { x: -9999, y: -9999, depth: 99999, visible: false };
      const ndcX = cx / cw;
      const ndcY = cy / cw;
      const sx = (ndcX * 0.5 + 0.5) * viewportW;
      const sy = (1.0 - (ndcY * 0.5 + 0.5)) * viewportH;
      return {
        x: sx,
        y: sy,
        depth: cw,
        visible: ndcX >= -1.2 && ndcX <= 1.2 && ndcY >= -1.2 && ndcY <= 1.2
      };
    }

    function raycastGround(clientX, clientY, rect, planeY = 0) {
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
      const inv = invViewProjMat;

      function unproj(zNdc) {
        const x = inv[0] * ndcX + inv[4] * ndcY + inv[8] * zNdc + inv[12];
        const y = inv[1] * ndcX + inv[5] * ndcY + inv[9] * zNdc + inv[13];
        const z = inv[2] * ndcX + inv[6] * ndcY + inv[10] * zNdc + inv[14];
        const w = inv[3] * ndcX + inv[7] * ndcY + inv[11] * zNdc + inv[15];
        return [x / w, y / w, z / w];
      }

      const pNear = unproj(-1);
      const pFar = unproj(1);
      const dy = pFar[1] - pNear[1];
      if (Math.abs(dy) < 0.0001) return null;
      const t = (planeY - pNear[1]) / dy;
      if (t < 0) return null;
      return {
        x: pNear[0] + (pFar[0] - pNear[0]) * t,
        z: pNear[2] + (pFar[2] - pNear[2]) * t
      };
    }

    return {
      gl,
      beginFrame,
      drawMesh,
      createTextureFromCanvas,
      project,
      raycastGround,
      setDepthWrite(flag) {
        gl.depthMask(flag);
      }
    };
  }

  root.GL3D = {
    createEngine,
    hexToRgb
  };
})(window);
