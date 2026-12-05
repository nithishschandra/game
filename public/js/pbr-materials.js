import * as THREE from 'three';

function hash2D(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function buildNormalFromHeight(heightData, size, strength = 2.2) {
  const normCanvas = makeCanvas(size, size);
  const ctx = normCanvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const sample = (x, y) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightData[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(normCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeTexturePair(size, repeatX, repeatY, painter) {
  const colorCanvas = makeCanvas(size, size);
  const roughCanvas = makeCanvas(size, size);
  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const heightData = new Float32Array(size * size);

  painter(cCtx, rCtx, heightData, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;

  const normalMap = buildNormalFromHeight(heightData, size, 2.4);
  normalMap.repeat.set(repeatX, repeatY);

  return { map, roughnessMap, normalMap };
}

const cachedMaps = new Map();
const cachedMaterials = new Map();

export function getCityPBRSet(key) {
  if (cachedMaps.has(key)) return cachedMaps.get(key);

  let set;
  if (key === 'asphalt') {
    set = makeTexturePair(128, 24, 20, (cCtx, rCtx, h, s) => {
      const cImg = cCtx.createImageData(s, s);
      const rImg = rCtx.createImageData(s, s);
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const fine =
            Math.sin(x * 0.9 + hash2D(x >> 1, y >> 1) * 0.8) * 0.5 +
            Math.cos(y * 0.9 + hash2D(y >> 1, x >> 1) * 0.8) * 0.5;
          const patch =
            Math.sin(x * 0.098) * Math.cos(y * 0.098) * 0.5 +
            Math.sin((x + y) * 0.049) * 0.5;
          const damp = patch > 0.35 ? (patch - 0.35) * 0.8 : 0.0;
          const base = 38 + fine * 4 - damp * 6;
          const idx = (y * s + x) * 4;
          cImg.data[idx] = base * 0.94;
          cImg.data[idx + 1] = base * 0.98;
          cImg.data[idx + 2] = base * 1.12;
          cImg.data[idx + 3] = 255;

          const rough = Math.max(135, Math.min(232, 204 - damp * 62 + fine * 10));
          rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
          rImg.data[idx + 3] = 255;

          h[y * s + x] = fine * 0.12 - damp * 0.04;
        }
      }
      cCtx.putImageData(cImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);
    });
  } else if (key === 'sidewalk') {
    set = makeTexturePair(128, 12, 12, (cCtx, rCtx, h, s) => {
      cCtx.fillStyle = '#475569';
      cCtx.fillRect(0, 0, s, s);
      rCtx.fillStyle = '#c8c8c8';
      rCtx.fillRect(0, 0, s, s);

      const tile = 32;
      for (let ty = 0; ty < s; ty += tile) {
        for (let tx = 0; tx < s; tx += tile) {
          const jitter = (hash2D(tx, ty) - 0.5) * 14;
          const v = Math.round(78 + jitter);
          cCtx.fillStyle = `rgb(${v}, ${v + 6}, ${v + 18})`;
          cCtx.fillRect(tx + 1, ty + 1, tile - 2, tile - 2);
          rCtx.fillStyle = `rgb(${175 + jitter}, ${175 + jitter}, ${175 + jitter})`;
          rCtx.fillRect(tx + 1, ty + 1, tile - 2, tile - 2);
        }
      }
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const seam = x % tile <= 1 || y % tile <= 1;
          h[y * s + x] = seam ? 0.1 : 0.72 + hash2D(x, y) * 0.14;
        }
      }
    });
  } else if (key === 'alley') {
    set = makeTexturePair(128, 10, 10, (cCtx, rCtx, h, s) => {
      cCtx.fillStyle = '#262235';
      cCtx.fillRect(0, 0, s, s);
      rCtx.fillStyle = '#a0a0a0';
      rCtx.fillRect(0, 0, s, s);
      const rw = 32, rh = 16;
      for (let row = 0; row * rh < s + rh; row++) {
        const off = (row % 2) * (rw * 0.5);
        for (let col = -1; col * rw < s + rw; col++) {
          const bx = col * rw + off;
          const by = row * rh;
          const v = 56 + Math.round(hash2D(col, row) * 20);
          cCtx.fillStyle = `rgb(${v + 4}, ${v}, ${v + 14})`;
          cCtx.fillRect(bx + 2, by + 2, rw - 4, rh - 4);
        }
      }
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const row = Math.floor(y / rh);
          const bx = (x + (row % 2) * (rw * 0.5)) % rw;
          const by = y % rh;
          const seam = bx < 2 || by < 2;
          h[y * s + x] = seam ? 0.08 : 0.75 + hash2D(x, y) * 0.18;
        }
      }
    });
  } else if (key === 'grass') {
    set = makeTexturePair(128, 10, 10, (cCtx, rCtx, h, s) => {
      const cImg = cCtx.createImageData(s, s);
      const rImg = rCtx.createImageData(s, s);
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const n = hash2D(x, y);
          const n2 = Math.sin(x * 0.16) * Math.cos(y * 0.16) * 0.5 + 0.5;
          const idx = (y * s + x) * 4;
          cImg.data[idx] = 32 + n * 18 + n2 * 10;
          cImg.data[idx + 1] = 88 + n * 34 + n2 * 18;
          cImg.data[idx + 2] = 52 + n * 18;
          cImg.data[idx + 3] = 255;
          rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 210 + n * 30;
          rImg.data[idx + 3] = 255;
          h[y * s + x] = n * 0.65 + n2 * 0.25;
        }
      }
      cCtx.putImageData(cImg, 0, 0);
      rCtx.putImageData(rImg, 0, 0);
    });
  } else if (key === 'wood') {
    set = makeTexturePair(128, 2, 2, (cCtx, rCtx, h, s) => {
      cCtx.fillStyle = '#4a3222';
      cCtx.fillRect(0, 0, s, s);
      rCtx.fillStyle = '#c8c8c8';
      rCtx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x++) {
        const plank = Math.floor(x / 16);
        const seam = x % 16 <= 1;
        const shade = (hash2D(plank, 3) - 0.5) * 18;
        cCtx.fillStyle = seam
          ? '#24160e'
          : `rgb(${Math.round(86 + shade)}, ${Math.round(58 + shade * 0.7)}, ${Math.round(40 + shade * 0.5)})`;
        cCtx.fillRect(x, 0, 1, s);
        for (let y = 0; y < s; y++) {
          const grain = Math.sin(y * 0.22 + hash2D(x, 1) * 3.0) * 0.15;
          h[y * s + x] = seam ? 0.1 : 0.7 + grain + hash2D(x, y) * 0.08;
        }
      }
    });
  } else if (key === 'concrete') {
    set = makeTexturePair(128, 2, 2, (cCtx, rCtx, h, s) => {
      cCtx.fillStyle = '#cbd5e1';
      cCtx.fillRect(0, 0, s, s);
      rCtx.fillStyle = '#b4b4b4';
      rCtx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const seam = x % 32 <= 1 || y % 32 <= 1;
          const n = hash2D(x, y);
          h[y * s + x] = seam ? 0.15 : 0.65 + n * 0.12;
        }
      }
      cCtx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      cCtx.lineWidth = 1.5;
      for (let p = 0; p < s; p += 32) {
        cCtx.beginPath(); cCtx.moveTo(p, 0); cCtx.lineTo(p, s); cCtx.stroke();
        cCtx.beginPath(); cCtx.moveTo(0, p); cCtx.lineTo(s, p); cCtx.stroke();
      }
    });
  } else if (key === 'kawara') {
    set = makeTexturePair(128, 3, 2, (cCtx, rCtx, h, s) => {
      cCtx.fillStyle = '#1e293b';
      cCtx.fillRect(0, 0, s, s);
      rCtx.fillStyle = '#888888';
      rCtx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y++) {
        const row = y % 16;
        for (let x = 0; x < s; x++) {
          const colWave = Math.cos((x / 16) * Math.PI * 2) * 0.5 + 0.5;
          const rowStep = row / 16;
          h[y * s + x] = colWave * 0.5 + rowStep * 0.5;
        }
      }
      cCtx.fillStyle = '#334155';
      for (let y = 0; y < s; y += 16) {
        cCtx.fillRect(0, y, s, 2);
      }
    });
  } else {
    // Water dual ripple normal map
    const normData = new Float32Array(128 * 128);
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        normData[y * 128 + x] =
          Math.sin(x * 0.196 + Math.cos(y * 0.146) * 2.0) * 0.5 +
          Math.cos(y * 0.244 + Math.sin(x * 0.098) * 2.0) * 0.5;
      }
    }
    const normalMap = buildNormalFromHeight(normData, 128, 1.4);
    normalMap.repeat.set(3, 3);
    set = { map: null, roughnessMap: null, normalMap };
  }

  cachedMaps.set(key, set);
  return set;
}

export function getEnvGroundPBR(key, baseHex, roughness = 0.78, metalness = 0.06) {
  const cacheKey = `${key}:${baseHex}:${roughness}:${metalness}`;
  if (cachedMaterials.has(cacheKey)) return cachedMaterials.get(cacheKey);
  const maps = getCityPBRSet(key);
  const nScale = key === 'asphalt' ? 0.25 : 0.55;
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseHex),
    map: maps.map,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(nScale, nScale),
    roughnessMap: maps.roughnessMap,
    roughness,
    metalness
  });
  cachedMaterials.set(cacheKey, mat);
  return mat;
}

const outfitTexCache = new Map();

export function getOutfitFabricMaterialProps(outfit, accentColor = '#f472b6') {
  const key = `${outfit}:${accentColor}`;
  if (outfitTexCache.has(key)) return outfitTexCache.get(key);

  const size = 256;
  const cCanvas = makeCanvas(size, size);
  const ctx = cCanvas.getContext('2d');

  const palettes = {
    hoodie:   { top: '#273549', sub: accentColor, pattern: 'weave', rough: 0.78, sheen: 0.35 },
    seifuku:  { top: '#1e293b', sub: '#f8fafc',   pattern: 'twill', rough: 0.68, sheen: 0.25 },
    yukata:   { top: '#4c1d95', sub: '#facc15',   pattern: 'sakura', rough: 0.46, sheen: 0.72 },
    techwear: { top: '#18181b', sub: '#06b6d4',   pattern: 'ripstop', rough: 0.42, sheen: 0.45 },
    cafe:     { top: '#451a03', sub: '#fef3c7',   pattern: 'linen', rough: 0.82, sheen: 0.20 },
    shrine:   { top: '#f8fafc', sub: '#dc2626',   pattern: 'silk', rough: 0.48, sheen: 0.55 },
    chef:     { top: '#f8fafc', sub: '#1f2937',   pattern: 'twill', rough: 0.74, sheen: 0.20 },
    police:   { top: '#0f172a', sub: '#eab308',   pattern: 'police', rough: 0.56, sheen: 0.30 },
    doctor:   { top: '#f1f5f9', sub: '#0284c7',   pattern: 'cotton', rough: 0.72, sheen: 0.18 },
    vendor:   { top: '#78350f', sub: '#fb923c',   pattern: 'linen', rough: 0.82, sheen: 0.20 },
    parcel:   { top: '#1e3a8a', sub: '#facc15',   pattern: 'ripstop', rough: 0.62, sheen: 0.35 },
    ranger:   { top: '#14532d', sub: '#a3e635',   pattern: 'twill', rough: 0.74, sheen: 0.25 },
    worker:   { top: '#1e293b', sub: '#f97316',   pattern: 'hivis', rough: 0.66, sheen: 0.40 }
  };

  const cfg = palettes[outfit] || palettes.hoodie;
  ctx.fillStyle = cfg.top;
  ctx.fillRect(0, 0, size, size);

  // Subtle woven fabric threads
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < size; y += 4) {
    ctx.fillRect(0, y, size, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let x = 0; x < size; x += 4) {
    ctx.fillRect(x, 0, 1, size);
  }

  // Role/style fabric motifs
  if (cfg.pattern === 'sakura') {
    ctx.fillStyle = cfg.sub;
    for (let i = 0; i < 28; i++) {
      const px = (hash2D(i, 1) * size) | 0;
      const py = (hash2D(i, 2) * size) | 0;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (cfg.pattern === 'police' || cfg.pattern === 'hivis' || cfg.pattern === 'ripstop') {
    ctx.fillStyle = cfg.sub;
    ctx.fillRect(0, size * 0.46, size, 14);
    ctx.fillRect(0, size * 0.62, size, 8);
  } else if (cfg.pattern === 'seifuku' || cfg.pattern === 'doctor') {
    ctx.fillStyle = cfg.sub;
    ctx.fillRect(0, 0, size, 26);
  } else {
    ctx.fillStyle = cfg.sub;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(0, size * 0.35, size, size * 0.22);
    ctx.globalAlpha = 1.0;
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  // Fabric micro-weave normal map shared once
  if (!cachedMaps.has('fabricNormal')) {
    const fn = new Float32Array(128 * 128);
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        fn[y * 128 + x] = ((x + y) % 4 < 2 ? 0.6 : 0.35) + hash2D(x, y) * 0.1;
      }
    }
    const nTex = buildNormalFromHeight(fn, 128, 1.3);
    nTex.repeat.set(4, 4);
    cachedMaps.set('fabricNormal', { normalMap: nTex });
  }

  const res = {
    map,
    normalMap: cachedMaps.get('fabricNormal').normalMap,
    roughness: cfg.rough,
    sheen: cfg.sheen,
    subColor: cfg.sub
  };
  outfitTexCache.set(key, res);
  return res;
}

export function buildShopInteriorTexture(building) {
  const key = `interior:${building.type}:${building.accent || '#38bdf8'}`;
  if (outfitTexCache.has(key)) return outfitTexCache.get(key);

  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  const warmBg = building.type === 'arcade' ? '#1e1b4b' : '#2b1e16';
  ctx.fillStyle = warmBg;
  ctx.fillRect(0, 0, 256, 128);

  // Warm interior ceiling glow
  const grd = ctx.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, building.type === 'arcade' ? 'rgba(217, 70, 239, 0.65)' : 'rgba(253, 224, 71, 0.55)');
  grd.addColorStop(0.55, 'rgba(251, 146, 60, 0.18)');
  grd.addColorStop(1, 'rgba(15, 23, 42, 0.85)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 256, 128);

  // Shop shelves / display racks / arcade cabinets silhouette
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(14, 58, 228, 12);
  ctx.fillRect(14, 92, 228, 12);

  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 3 === 0 ? (building.accent || '#38bdf8') : (i % 2 === 0 ? '#fde68a' : '#fb7185');
    ctx.fillRect(20 + i * 16, 42, 10, 16);
    ctx.fillRect(22 + i * 16, 76, 9, 16);
  }

  // Shopkeeper silhouette behind counter
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.arc(128, 68, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(114, 80, 28, 44);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  outfitTexCache.set(key, tex);
  return tex;
}

window.PBRMaterials = {
  getCityPBRSet,
  getEnvGroundPBR,
  getOutfitFabricMaterialProps,
  buildShopInteriorTexture
};
