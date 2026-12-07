import * as THREE from 'three';
import {
  getCityPBRSet,
  getEnvGroundPBR,
  buildShopInteriorTexture
} from './pbr-materials.js';

const {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  STREETS,
  CONNECTOR_STREETS,
  EXTENSION_ROADS = [],
  WATER_CHANNELS = [],
  BRIDGES = [],
  LANDMARKS = [],
  BUILDINGS,
  PLAYGROUNDS,
  INTERACTABLES,
  TREES
} = window.WorldData;

const THEMES = {
  night: {
    skyTop: [0.02, 0.03, 0.09],
    skyHorizon: [0.09, 0.13, 0.26],
    fogColor: [0.05, 0.08, 0.17],
    fogNear: 760,
    fogFar: 2350,
    lightDir: [0.45, 0.72, 0.48],
    lightColor: [0.58, 0.68, 0.94],
    skyAmbient: [0.34, 0.42, 0.64],
    groundAmbient: [0.16, 0.18, 0.28],
    hemiIntensity: 1.25,
    dirIntensity: 1.35,
    envIntensity: 0.72,
    exposure: 1.12,
    asphalt: '#1a2238',
    sidewalk: '#384562',
    curb: '#526184',
    alleyStone: '#37304f',
    parkGrass: '#1c473e',
    parkPath: '#635e7c',
    roadLine: '#cbd5e1',
    glowAlpha: 1.0
  },
  sunset: {
    skyTop: [0.18, 0.11, 0.30],
    skyHorizon: [0.85, 0.40, 0.30],
    fogColor: [0.40, 0.23, 0.31],
    fogNear: 780,
    fogFar: 2450,
    lightDir: [0.70, 0.42, 0.50],
    lightColor: [1.0, 0.68, 0.46],
    skyAmbient: [0.58, 0.40, 0.52],
    groundAmbient: [0.28, 0.20, 0.26],
    hemiIntensity: 1.35,
    dirIntensity: 1.85,
    envIntensity: 0.78,
    exposure: 1.08,
    asphalt: '#332a46',
    sidewalk: '#52446a',
    curb: '#6e5b8b',
    alleyStone: '#583f5f',
    parkGrass: '#2c583f',
    parkPath: '#80697b',
    roadLine: '#fed7aa',
    glowAlpha: 0.78
  },
  day: {
    skyTop: [0.24, 0.54, 0.90],
    skyHorizon: [0.76, 0.90, 0.99],
    fogColor: [0.68, 0.83, 0.95],
    fogNear: 950,
    fogFar: 2800,
    lightDir: [0.45, 0.85, 0.35],
    lightColor: [1.0, 0.97, 0.91],
    skyAmbient: [0.64, 0.76, 0.94],
    groundAmbient: [0.38, 0.40, 0.42],
    hemiIntensity: 1.45,
    dirIntensity: 2.15,
    envIntensity: 0.85,
    exposure: 1.02,
    asphalt: '#3c495e',
    sidewalk: '#75859b',
    curb: '#94a3b8',
    alleyStone: '#867e78',
    parkGrass: '#327858',
    parkPath: '#d1d5db',
    roadLine: '#f8fafc',
    glowAlpha: 0.25
  }
};

const BLOCK_X_RANGES = [
  [24, 1040],
  [1150, 2220],
  [2300, 2620],
  [2700, 3020],
  [3100, 3420],
  [3546, 3860],
  [3940, 4260],
  [4340, 4660],
  [4740, 5060],
  [5140, 5460]
];
const BLOCK_Y_RANGES = [
  [24, 665],
  [795, 1480],
  [1560, 1840],
  [1920, 2200],
  [2326, 2600],
  [2680, 2960],
  [3040, 3320],
  [3400, 3680],
  [3806, 4060],
  [4140, 4420]
];

export function getThemeEnv(themeName) {
  return THEMES[themeName] || THEMES.night;
}

export function getGroundHeight(x, y) {
  for (const br of BRIDGES) {
    if (x >= br.x && x <= br.x + br.w && y >= br.y && y <= br.y + br.h) {
      const t = br.orient === 'h' ? (x - br.x) / br.w : (y - br.y) / br.h;
      return Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * (br.deckHeight || 7.5);
    }
  }
  for (const st of STREETS) {
    if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) return 0.0;
  }
  for (const st of CONNECTOR_STREETS) {
    if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) return 0.0;
  }
  for (const st of EXTENSION_ROADS) {
    if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) return 0.0;
  }
  if (x >= 1280 && x <= 5250 && y >= 5200 && y <= 5760) return 0.0; // Airport apron & runway
  if (x >= 24 && x <= WORLD_WIDTH - 24 && y >= 24 && y <= WORLD_HEIGHT - 24) return 2.5;
  return 0.0;
}

function drawRoundedRect2D(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const signTextureCache = new Map();

function makeSignTexture(engine, b) {
  const cacheKey = `${b.jp || ''}|${b.label || ''}|${b.accent || '#38bdf8'}`;
  if (signTextureCache.has(cacheKey)) return signTextureCache.get(cacheKey);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#090f22';
  drawRoundedRect2D(ctx, 2, 2, 252, 60, 10);
  ctx.fill();

  ctx.lineWidth = 4;
  ctx.strokeStyle = b.accent || '#38bdf8';
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 21px "Segoe UI", "Nirmala UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.jp, 128, 24);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 12px "Segoe UI", sans-serif';
  ctx.fillText(b.label.toUpperCase(), 128, 47);

  const tex = engine.createTextureFromCanvas(c, true);
  signTextureCache.set(cacheKey, tex);
  return tex;
}

class CitySceneController {
  constructor(engine) {
    this.engine = engine;
    this.lastTheme = '';
    this.themeTargets = []; // { mat, kind }
    this.glowMaterials = []; // { mat, baseIntensity }
    this.nsSignalMats = [];
    this.ewSignalMats = [];
    this.interactMeshes = new Map();
    this.koiEntries = [];
    this.waterNormalMap = null;
    this.playgroundAnimations = [];
    this.lanternEntries = [];
    this.treeCanopies = [];
    this.trainCars = [];
    this.petals = [];
    this.petalInstanced = null;
    this.walkRing = null;
    this.accidentZones = new Map();
    this.buildingGroups = new Map();
    this.activeInteriorGroup = null;
    this.activeInteriorKey = '';
    this.interiorStationRings = new Map();
    this.interiorDoorPivots = new Map();
    this.interiorTrain = null;
    this.exteriorDoorPivots = new Map();
    this.wildlifeDogs = [];
    this.wildlifeCats = [];
    this.wildlifePigeons = [];
    this.wildlifeInsects = [];

    this.buildStaticWorld();
  }

  addBox(parent, x, y, z, sx, sy, sz, mat, castShadow = true, receiveShadow = true) {
    const mesh = new THREE.Mesh(UNIT_BOX_GEO, mat);
    mesh.scale.set(sx, sy, sz);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  }

  buildStaticWorld() {
    const root = this.engine.worldRoot;
    const theme = getThemeEnv('night');

    // 1. PBR Asphalt & City Blocks
    const asphaltMat = getEnvGroundPBR('asphalt', theme.asphalt, 0.55, 0.08);
    this.themeTargets.push({ mat: asphaltMat, key: 'asphalt' });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_WIDTH + 3600, WORLD_HEIGHT + 3600), asphaltMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(WORLD_WIDTH / 2, -0.05, WORLD_HEIGHT / 2);
    ground.receiveShadow = true;
    root.add(ground);

    const sidewalkMat = getEnvGroundPBR('sidewalk', theme.sidewalk, 0.80, 0.04);
    const curbMat = getEnvGroundPBR('sidewalk', theme.curb, 0.78, 0.05);
    const alleyMat = getEnvGroundPBR('alley', theme.alleyStone, 0.72, 0.05);
    const grassMat = getEnvGroundPBR('grass', theme.parkGrass, 0.92, 0.0);
    const parkPathMat = getEnvGroundPBR('sidewalk', theme.parkPath, 0.85, 0.02);

    this.themeTargets.push(
      { mat: sidewalkMat, key: 'sidewalk' },
      { mat: curbMat, key: 'curb' },
      { mat: alleyMat, key: 'alleyStone' },
      { mat: grassMat, key: 'parkGrass' },
      { mat: parkPathMat, key: 'parkPath' }
    );

    const addSlab = (x, y, w, h, height, mat, withCurb) => {
      const cx = x + w / 2;
      const cz = y + h / 2;
      if (withCurb) {
        this.addBox(root, cx, height * 0.5, cz, w + 4, height, h + 4, curbMat, false, true);
      }
      this.addBox(root, cx, height * 0.5 + 0.08, cz, w, height, h, mat, false, true);
    };

    // Core 4 district slabs
    addSlab(24, 24, 1016, 336, 2.5, sidewalkMat, true);
    addSlab(1150, 30, 1070, 635, 2.5, alleyMat, true);
    addSlab(35, 795, 1005, 685, 2.5, grassMat, true);
    addSlab(1150, 795, 1070, 685, 2.5, sidewalkMat, true);

    // Expanded blocks
    for (let r = 0; r < BLOCK_Y_RANGES.length; r++) {
      const [by, by2] = BLOCK_Y_RANGES[r];
      for (let c = 0; c < BLOCK_X_RANGES.length; c++) {
        if (r < 2 && c < 2) continue;
        const [bx, bx2] = BLOCK_X_RANGES[c];
        addSlab(bx, by, bx2 - bx, by2 - by, 2.5, (r + c) % 4 === 0 ? alleyMat : sidewalkMat, true);
      }
    }

    // Sakura Park stone walkways & stepping stones
    addSlab(280, 795, 100, 585, 2.9, parkPathMat, false);
    addSlab(290, 1130, 730, 68, 2.9, parkPathMat, false);
    for (let i = 0; i < 6; i++) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(16, 17, 2.6, 14), parkPathMat);
      stone.position.set(570 + i * 70, 1.9, 965 + Math.sin(i) * 8);
      stone.receiveShadow = true;
      root.add(stone);
    }

    // 2. Lane lines & double gold medians along all 20 streets
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55, metalness: 0.1 });
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const zebraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.58 });
    this.themeTargets.push({ mat: lineMat, key: 'roadLine' });

    const laneDashGeoH = new THREE.PlaneGeometry(24, 3.5);
    const laneDashGeoV = new THREE.PlaneGeometry(3.5, 24);
    const dashTransforms = [];

    for (const st of [...STREETS, ...EXTENSION_ROADS]) {
      if (st.orient === 'h') {
        const cy = st.y + st.h / 2;
        if (st.isMain) {
          for (const off of [-3.5, 3.5]) {
            const med = new THREE.Mesh(new THREE.PlaneGeometry(st.w - 40, 2.5), goldMat);
            med.rotation.x = -Math.PI / 2;
            med.position.set(st.x + st.w / 2, 0.14, cy + off);
            med.receiveShadow = true;
            root.add(med);
          }
        }
        for (let lx = st.x + 60; lx < st.x + st.w - 60; lx += 56) {
          if (st.isMain) {
            dashTransforms.push({ x: lx, z: cy - 34, horiz: true });
            dashTransforms.push({ x: lx, z: cy + 34, horiz: true });
          } else {
            dashTransforms.push({ x: lx, z: cy, horiz: true });
          }
        }
      } else {
        const cx = st.x + st.w / 2;
        if (st.isMain) {
          for (const off of [-3.5, 3.5]) {
            const med = new THREE.Mesh(new THREE.PlaneGeometry(2.5, st.h - 40), goldMat);
            med.rotation.x = -Math.PI / 2;
            med.position.set(cx + off, 0.14, st.y + st.h / 2);
            med.receiveShadow = true;
            root.add(med);
          }
        }
        for (let lz = st.y + 60; lz < st.y + st.h - 60; lz += 56) {
          dashTransforms.push({ x: cx, z: lz, horiz: false });
        }
      }
    }

    // Batch lane dashes via InstancedMesh for 1 draw call
    const hDashes = dashTransforms.filter((d) => d.horiz);
    const vDashes = dashTransforms.filter((d) => !d.horiz);
    const mat4Tmp = new THREE.Matrix4();
    const qRotX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const sOne = new THREE.Vector3(1, 1, 1);

    if (hDashes.length) {
      const im = new THREE.InstancedMesh(laneDashGeoH, lineMat, hDashes.length);
      im.receiveShadow = true;
      hDashes.forEach((d, i) => {
        mat4Tmp.compose(new THREE.Vector3(d.x, 0.12, d.z), qRotX, sOne);
        im.setMatrixAt(i, mat4Tmp);
      });
      root.add(im);
    }
    if (vDashes.length) {
      const im = new THREE.InstancedMesh(laneDashGeoV, lineMat, vDashes.length);
      im.receiveShadow = true;
      vDashes.forEach((d, i) => {
        mat4Tmp.compose(new THREE.Vector3(d.x, 0.12, d.z), qRotX, sOne);
        im.setMatrixAt(i, mat4Tmp);
      });
      root.add(im);
    }

    // Crosswalks & Traffic Signals (batched via InstancedMesh -> 1 draw call)
    const zebraTransforms = [];
    const addCrosswalk = (x, y, w, h, orient) => {
      if (orient === 'horizontal') {
        for (let sy = y + 8; sy < y + h - 8; sy += 20) {
          zebraTransforms.push({ x: x + w / 2, z: sy + 5, sx: w, sz: 10 });
        }
      } else {
        for (let sx = x + 6; sx < x + w - 6; sx += 16) {
          zebraTransforms.push({ x: sx + 4, z: y + h / 2, sx: 8, sz: h });
        }
      }
    };

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
    const poleGeo = new THREE.CylinderGeometry(2.5, 2.5, 52, 8);
    const bulbGeo = new THREE.SphereGeometry(4.2, 8, 6);
    const addSignal = (x, z, list) => {
      const base = getGroundHeight(x, z);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(x, base + 26, z);
      pole.castShadow = true;
      root.add(pole);
      this.addBox(root, x, base + 52, z, 12, 22, 12, poleMat, false, true);
      const bulbMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(x, base + 52, z + 5.5);
      root.add(bulb);
      list.push(bulbMat);
    };

    addCrosswalk(545, 672, 160, 116, 'horizontal');
    addCrosswalk(485, 672, 48, 116, 'vertical');
    addCrosswalk(725, 672, 48, 116, 'vertical');
    addCrosswalk(1046, 672, 98, 116, 'horizontal');

    addSignal(520, 650, this.nsSignalMats);
    addSignal(730, 650, this.ewSignalMats);
    addSignal(520, 800, this.ewSignalMats);
    addSignal(730, 800, this.nsSignalMats);

    for (const hSt of STREETS) {
      if (hSt.orient !== 'h' || !hSt.isMain) continue;
      for (const vSt of STREETS) {
        if (vSt.orient !== 'v' || !vSt.isMain) continue;
        if (!(hSt.id === 'h_main_1' && vSt.id === 'v_main_1')) {
          addCrosswalk(vSt.x + 6, hSt.y + 7, vSt.w - 12, hSt.h - 14, 'horizontal');
        }
        addCrosswalk(vSt.x - 46, hSt.y + 7, 42, hSt.h - 14, 'vertical');
        addCrosswalk(vSt.x + vSt.w + 4, hSt.y + 7, 42, hSt.h - 14, 'vertical');
        addSignal(vSt.x - 10, hSt.y - 10, this.nsSignalMats);
        addSignal(vSt.x + vSt.w + 10, hSt.y + hSt.h + 10, this.ewSignalMats);
      }
    }

    if (zebraTransforms.length) {
      const zebraGeo = new THREE.PlaneGeometry(1, 1);
      const zebraIm = new THREE.InstancedMesh(zebraGeo, zebraMat, zebraTransforms.length);
      zebraIm.receiveShadow = true;
      const zScale = new THREE.Vector3();
      const zPos = new THREE.Vector3();
      zebraTransforms.forEach((z, idx) => {
        zPos.set(z.x, 0.16, z.z);
        zScale.set(z.sx, z.sz, 1);
        mat4Tmp.compose(zPos, qRotX, zScale);
        zebraIm.setMatrixAt(idx, mat4Tmp);
      });
      zebraIm.instanceMatrix.needsUpdate = true;
      root.add(zebraIm);
    }

    // Elite Vintage Meiji/Taisho Cast-Iron & Brass Heritage Streetlamps along Main Streets
    const lampIronMat = new THREE.MeshPhysicalMaterial({
      color: 0x161c24,
      roughness: 0.34,
      metalness: 0.84,
      clearcoat: 0.35
    });
    const lampBrassMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.24,
      metalness: 0.92
    });
    const lampCoreMat = new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffb703,
      emissiveIntensity: 2.1,
      roughness: 0.1
    });
    const lanternGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.62,
      roughness: 0.12,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.8
    });
    const lampHaloMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.lampHaloMat = lampHaloMat;
    this.glowMaterials.push(
      { mat: lampCoreMat, base: 2.1, minDay: 0.18 },
      { mat: lanternGlassMat, base: 0.62, minDay: 0.12 }
    );

    // Shared sculptural lathe/tube geometries for crisp silhouettes & fast rendering
    const pedPts = [
      new THREE.Vector2(5.6, 0.0),
      new THREE.Vector2(5.6, 2.2),
      new THREE.Vector2(4.4, 3.6),
      new THREE.Vector2(4.1, 9.0),
      new THREE.Vector2(4.7, 10.6),
      new THREE.Vector2(3.1, 13.0),
      new THREE.Vector2(2.4, 17.5),
      new THREE.Vector2(1.9, 18.0)
    ];
    const pedGeo = new THREE.LatheGeometry(pedPts, 8);
    const shaftGeo = new THREE.CylinderGeometry(1.35, 1.85, 44, 10);
    const collarGeo = new THREE.TorusGeometry(1.95, 0.48, 8, 14);
    const finialGeo = new THREE.ConeGeometry(1.15, 4.6, 8);
    const capBallGeo = new THREE.SphereGeometry(1.4, 10, 8);

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 61.0, 0),
      new THREE.Vector3(0, 69.5, 4.5),
      new THREE.Vector3(0, 72.5, 11.5),
      new THREE.Vector3(0, 68.5, 16.5),
      new THREE.Vector3(0, 64.5, 16.8)
    ]);
    const armGeo = new THREE.TubeGeometry(armCurve, 16, 0.85, 8, false);
    const scrollRingGeo = new THREE.TorusGeometry(3.2, 0.45, 8, 16);

    const hoodPts = [
      new THREE.Vector2(0.1, 6.2),
      new THREE.Vector2(1.1, 5.0),
      new THREE.Vector2(2.6, 3.4),
      new THREE.Vector2(5.8, 1.4),
      new THREE.Vector2(6.4, 0.8),
      new THREE.Vector2(4.8, 0.4)
    ];
    const hoodGeo = new THREE.LatheGeometry(hoodPts, 6);
    const cageGlassGeo = new THREE.CylinderGeometry(4.4, 2.9, 6.6, 6);
    const cageCapBottomGeo = new THREE.ConeGeometry(3.0, 2.6, 6);
    const mantleGeo = new THREE.SphereGeometry(1.75, 10, 8);
    const groundHaloGeo = new THREE.CircleGeometry(24, 20);
    const ribGeo = new THREE.BoxGeometry(0.45, 6.8, 0.45);

    const isInsideCrossStreet = (x) => {
      if (x >= 525 && x <= 725) return true;
      for (const st of STREETS) {
        if (st.orient === 'v' && x >= st.x - 16 && x <= st.x + st.w + 16) return true;
      }
      return false;
    };

    const lampSpots = [];
    for (const hSt of STREETS) {
      if (hSt.orient !== 'h' || !hSt.isMain) continue;
      const roadMidY = hSt.y + hSt.h * 0.5;
      for (let lx = 240; lx < WORLD_WIDTH - 120; lx += 440) {
        if (isInsideCrossStreet(lx)) continue;
        for (const lz of [hSt.y - 9, hSt.y + hSt.h + 9]) {
          lampSpots.push([lx, lz, lz < roadMidY ? 1 : -1]);
        }
      }
    }
    // Heritage plaza & district lamps clearly visible from Station Crossing & Mylapore
    for (const [plx, plz, pdir] of [
      [140, 342, 1],
      [602, 342, 1],
      [985, 342, 1],
      [1210, 315, 1],
      [1725, 315, 1]
    ]) {
      lampSpots.push([plx, plz, pdir]);
    }

    // Batch all vintage lamps via InstancedMeshes (~13 draw calls total instead of ~1,200+)
    const lampCount = lampSpots.length;
    if (lampCount > 0) {
      const lHeadY = 58.6;
      const lHeadZ = 16.8;
      const lampParts = [
        { key: 'ped', geo: pedGeo, mat: lampIronMat, mult: 1, cast: true, recv: true },
        { key: 'shaft', geo: shaftGeo, mat: lampIronMat, mult: 1, cast: true, recv: false },
        { key: 'collar', geo: collarGeo, mat: lampBrassMat, mult: 3, cast: false, recv: false },
        { key: 'capBall', geo: capBallGeo, mat: lampBrassMat, mult: 2, cast: false, recv: false },
        { key: 'finial', geo: finialGeo, mat: lampBrassMat, mult: 2, cast: false, recv: false },
        { key: 'arm', geo: armGeo, mat: lampIronMat, mult: 1, cast: true, recv: false },
        { key: 'scroll', geo: scrollRingGeo, mat: lampBrassMat, mult: 1, cast: false, recv: false },
        { key: 'hood', geo: hoodGeo, mat: lampIronMat, mult: 1, cast: false, recv: false },
        { key: 'glass', geo: cageGlassGeo, mat: lanternGlassMat, mult: 1, cast: false, recv: false },
        { key: 'mantle', geo: mantleGeo, mat: lampCoreMat, mult: 1, cast: false, recv: false },
        { key: 'baseCap', geo: cageCapBottomGeo, mat: lampIronMat, mult: 1, cast: false, recv: false },
        { key: 'rib', geo: ribGeo, mat: lampIronMat, mult: 6, cast: false, recv: false },
        { key: 'halo', geo: groundHaloGeo, mat: lampHaloMat, mult: 1, cast: false, recv: false }
      ];
      const partIms = {};
      for (const p of lampParts) {
        const im = new THREE.InstancedMesh(p.geo, p.mat, lampCount * p.mult);
        im.castShadow = p.cast;
        im.receiveShadow = p.recv;
        partIms[p.key] = { im, idx: 0 };
        root.add(im);
      }

      const grpM = new THREE.Matrix4();
      const locM = new THREE.Matrix4();
      const finM = new THREE.Matrix4();
      const lPos = new THREE.Vector3();
      const lQuat = new THREE.Quaternion();
      const lEuler = new THREE.Euler();
      const lScale = new THREE.Vector3();
      const pushInst = (key, px, py, pz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
        lPos.set(px, py, pz);
        lEuler.set(rx, ry, rz);
        lQuat.setFromEuler(lEuler);
        lScale.set(sx, sy, sz);
        locM.compose(lPos, lQuat, lScale);
        finM.multiplyMatrices(grpM, locM);
        const slot = partIms[key];
        slot.im.setMatrixAt(slot.idx++, finM);
      };

      for (const [lx, lz, armDir] of lampSpots) {
        const base = getGroundHeight(lx, lz);
        lPos.set(lx, base, lz);
        lEuler.set(0, armDir < 0 ? Math.PI : 0, 0);
        lQuat.setFromEuler(lEuler);
        lScale.set(1, 1, 1);
        grpM.compose(lPos, lQuat, lScale);

        pushInst('ped', 0, 0, 0);
        pushInst('shaft', 0, 39.5, 0);
        for (const cy of [18.0, 42.0, 59.5]) pushInst('collar', 0, cy, 0, Math.PI / 2, 0, 0);
        pushInst('capBall', 0, 62.0, 0);
        pushInst('finial', 0, 65.2, 0);
        pushInst('arm', 0, 0, 0);
        pushInst('scroll', 0, 62.6, 5.2, 0, Math.PI / 2, 0);
        pushInst('hood', 0, lHeadY + 3.2, lHeadZ);
        pushInst('finial', 0, lHeadY + 9.2, lHeadZ, 0, 0, 0, 0.75, 0.75, 0.75);
        pushInst('glass', 0, lHeadY, lHeadZ);
        pushInst('mantle', 0, lHeadY, lHeadZ, 0, 0, 0, 0.95, 1.35, 0.95);
        pushInst('baseCap', 0, lHeadY - 4.4, lHeadZ, Math.PI, 0, 0);
        pushInst('capBall', 0, lHeadY - 6.0, lHeadZ, 0, 0, 0, 0.65, 0.65, 0.65);
        for (let r = 0; r < 6; r++) {
          const ang = (r * Math.PI) / 3;
          pushInst('rib', Math.sin(ang) * 3.7, lHeadY, lHeadZ + Math.cos(ang) * 3.7, -Math.cos(ang) * 0.21, 0, Math.sin(ang) * 0.21);
        }
        pushInst('halo', 0, 0.24, lHeadZ, -Math.PI / 2, 0, 0);
      }

      for (const k in partIms) {
        partIms[k].im.instanceMatrix.needsUpdate = true;
      }
    }

    // 3. 112 Buildings with PBR Concrete / Wood / Kawara Roofs / Shop Interiors & Reflection Glass
    this.buildAllBuildings(root);

    // 4. Vermilion Torii Gate, 4 Playgrounds, 14 Interactables, Trees, Lanterns, Overpass & Extended Tamil Nadu Landmarks
    this.buildToriiGate(root);
    this.buildPlaygrounds(root);
    this.buildInteractables(root);
    this.buildTrees(root);
    this.buildOverheadLanterns(root);
    this.buildTrainOverpass(root);
    this.buildMapExtensions(root, sidewalkMat, grassMat, parkPathMat, asphaltMat);

    // 5. Drifting Sakura Petals InstancedMesh + Walk Target Ring + Living City Wildlife
    this.buildPetalsAndWalkRing();
    this.buildCityWildlife(root);
  }

  buildAllBuildings(root) {
    const woodSet = getCityPBRSet('wood');
    const concSet = getCityPBRSet('concrete');
    const kawaraSet = getCityPBRSet('kawara');
    const waterSet = getCityPBRSet('water');
    this.waterNormalMap = waterSet.normalMap;

    const heights = {
      station: 152, tower: 235, izakaya: 94, karaoke: 168, stall: 62,
      machiya: 90, shrine: 98, konbini: 82, arcade: 172, bookstore: 118,
      vegetable: 76, hotel: 220, school: 136, market: 68
    };
    const wallColors = {
      station: '#991b1b', tower: '#232056', izakaya: '#3a2520', karaoke: '#261742',
      stall: '#4b2d1b', machiya: '#24352e', shrine: '#fef2f2', konbini: '#e2e8f0',
      arcade: '#1f1636', bookstore: '#382c23', vegetable: '#2c4130', hotel: '#273549',
      school: '#e2e8f0', market: '#3f2e24'
    };
    const roofColors = {
      station: '#7f1d1d', tower: '#3730a3', izakaya: '#4a212e', karaoke: '#4c1d95',
      stall: '#9a3412', machiya: '#1e4635', shrine: '#991b1b', konbini: '#0e7490',
      arcade: '#5b21b6', bookstore: '#4f3a26', vegetable: '#166534', hotel: '#b45309',
      school: '#0284c7', market: '#991b1b'
    };

    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.1 });
    const eaveMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72, metalness: 0.15 });
    const glassReflectiveMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.42
    });
    glassReflectiveMat.userData = { baseTransparent: true, baseOpacity: 0.42, baseDepthWrite: true };

    const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 });
    doorFrameMat.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
    const doorMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.42,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.72
    });
    doorMat.userData = { baseTransparent: true, baseOpacity: 0.72, baseDepthWrite: true };
    this.glowMaterials.push({ mat: doorMat, base: 0.42, minDay: 0.18 });

    // Pooled material caches by type/accent so 112 buildings reuse ~45 materials instead of ~900+
    const wallMatPool = new Map();
    const roofMatPool = new Map();
    const interiorMatPool = new Map();
    const awnMatPool = new Map();
    const matMatPool = new Map();
    const winMatPool = new Map();
    const signMatPool = new Map();
    const tmpM4 = new THREE.Matrix4();
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();

    for (const b of BUILDINGS) {
      if (b.type === 'pond') {
        this.buildKoiPond(root, b);
        continue;
      }

      const bGroup = new THREE.Group();
      const occludeMats = [];
      const base = 2.5;
      const cx = b.x + b.w / 2;
      const cz = b.y + b.h / 2;
      const bh = heights[b.type] || 100;
      const isWood = b.type === 'izakaya' || b.type === 'machiya' || b.type === 'bookstore' || b.type === 'vegetable' || b.type === 'market' || b.type === 'stall';
      const pbrSet = isWood ? woodSet : concSet;

      let wallMat = wallMatPool.get(b.type);
      if (!wallMat) {
        wallMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(wallColors[b.type] || '#1e293b'),
          map: pbrSet.map,
          normalMap: pbrSet.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: pbrSet.roughnessMap,
          roughness: isWood ? 0.78 : 0.62,
          metalness: isWood ? 0.04 : 0.14
        });
        wallMat.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
        wallMatPool.set(b.type, wallMat);
      }
      occludeMats.push(wallMat);

      let roofMat = roofMatPool.get(b.type);
      if (!roofMat) {
        roofMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(roofColors[b.type] || '#334155'),
          map: isWood ? kawaraSet.map : null,
          normalMap: isWood ? kawaraSet.normalMap : null,
          roughness: isWood ? 0.55 : 0.42,
          metalness: isWood ? 0.1 : 0.25
        });
        roofMat.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
        roofMatPool.set(b.type, roofMat);
      }
      occludeMats.push(roofMat);

      // Plinth
      this.addBox(bGroup, cx, base + 3, cz, b.w + 8, 6, b.h + 8, plinthMat, false, true);

      // Main Body
      this.addBox(bGroup, cx, base + 6 + bh / 2, cz, b.w, bh, b.h, wallMat, true, true);

      // Roof Architecture
      const roofY = base + 6 + bh;
      if (b.type === 'station') {
        this.buildStationExterior(bGroup, b, base, cx, cz, bh, roofY, roofMat, glassReflectiveMat, occludeMats);
      } else if (b.type === 'shrine') {
        // Tiered Tamil Nadu Dravidian Temple Gopuram Roof + Golden Kalasams
        const gopGold = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.25, metalness: 0.72, roughness: 0.25 });
        const gopCoral = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 });
        const gopSaffron = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 });
        [gopGold, gopCoral, gopSaffron].forEach((m) => {
          m.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
          occludeMats.push(m);
        });
        this.addBox(bGroup, cx, roofY + 3, cz, b.w + 16, 6, b.h + 16, eaveMat, true, true);
        const tiers = [
          { w: b.w * 0.86, h: b.h * 0.82, dy: 12, th: 14, mat: gopCoral },
          { w: b.w * 0.64, h: b.h * 0.60, dy: 26, th: 14, mat: gopSaffron },
          { w: b.w * 0.42, h: b.h * 0.38, dy: 40, th: 14, mat: gopCoral },
          { w: b.w * 0.24, h: b.h * 0.22, dy: 52, th: 10, mat: gopSaffron }
        ];
        for (const t of tiers) {
          this.addBox(bGroup, cx, roofY + t.dy, cz, t.w, t.th, t.h, t.mat, true, true);
        }
        // Golden Kalasam spires across the Gopuram ridge
        for (const kx of [-24, 0, 24]) {
          const spire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 14, 10), gopGold);
          spire.position.set(cx + kx, roofY + 64, cz);
          spire.castShadow = true;
          bGroup.add(spire);
        }
      } else if (isWood) {
        this.addBox(bGroup, cx, roofY + 3, cz, b.w + 18, 6, b.h + 18, eaveMat, true, true);
        // Pitched gable prism via 4-sided cylinder rotated or scaled triangular prism
        const gableGeo = new THREE.ConeGeometry(Math.max(b.w, b.h) * 0.72, b.type === 'stall' ? 28 : 42, 4);
        const gable = new THREE.Mesh(gableGeo, roofMat);
        gable.position.set(cx, roofY + (b.type === 'stall' ? 16 : 24), cz);
        gable.rotation.y = Math.PI / 4;
        gable.scale.set((b.w + 14) / Math.max(b.w, b.h), 1, (b.h + 14) / Math.max(b.w, b.h));
        gable.castShadow = true;
        bGroup.add(gable);
      } else {
        this.addBox(bGroup, cx, roofY + 4, cz, b.w + 8, 8, b.h + 8, roofMat, true, true);
        if (b.type === 'tower' || b.type === 'karaoke' || b.type === 'arcade' || b.type === 'hotel') {
          const crownMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(b.accent || '#38bdf8'),
            emissive: new THREE.Color(b.accent || '#38bdf8'),
            emissiveIntensity: 0.9,
            roughness: 0.25
          });
          crownMat.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
          occludeMats.push(crownMat);
          this.glowMaterials.push({ mat: crownMat, base: 0.9, minDay: 0.15 });
          // Monumental metropolitan setback penthouse & illuminated spire crown
          this.addBox(bGroup, cx, roofY + 18, cz, b.w * 0.72, 22, b.h * 0.72, wallMat, true, true);
          this.addBox(bGroup, cx, roofY + 31, cz, b.w * 0.74, 5, b.h * 0.74, crownMat, false, false);
          if (b.type === 'tower' || b.type === 'hotel') {
            this.addBox(bGroup, cx, roofY + 44, cz, b.w * 0.42, 20, b.h * 0.42, wallMat, true, true);
            const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 34, 8), crownMat);
            mast.position.set(cx, roofY + 70, cz);
            bGroup.add(mast);
          }
        }
        if (b.type === 'school') {
          const towerWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
          this.addBox(bGroup, cx, roofY + 22, cz, 46, 34, 46, towerWhite, true, true);
          const spire = new THREE.Mesh(new THREE.ConeGeometry(34, 22, 4), roofMat);
          spire.position.set(cx, roofY + 48, cz);
          spire.rotation.y = Math.PI / 4;
          bGroup.add(spire);
          const clockMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.8 });
          this.glowMaterials.push({ mat: clockMat, base: 0.8, minDay: 0.15 });
          const clock = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 2, 16), clockMat);
          clock.rotation.x = Math.PI / 2;
          clock.position.set(cx, roofY + 24, cz + 23.5);
          bGroup.add(clock);
        }
      }

      // Ground-floor glass storefront + glowing interior shop showcase (pooled by type:accent)
      const intKey = `${b.type}:${b.accent || '#38bdf8'}`;
      let interiorMat = interiorMatPool.get(intKey);
      if (!interiorMat) {
        const interiorTex = buildShopInteriorTexture(b);
        interiorMat = new THREE.MeshStandardMaterial({
          map: interiorTex,
          emissiveMap: interiorTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.85,
          roughness: 0.5
        });
        interiorMat.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
        interiorMatPool.set(intKey, interiorMat);
        this.glowMaterials.push({ mat: interiorMat, base: 0.85, minDay: 0.3 });
      }
      occludeMats.push(interiorMat);

      const shopFrontW = Math.min(b.w * 0.74, b.w - 20);
      if (shopFrontW > 24) {
        this.addBox(bGroup, cx, base + 20, b.y + b.h + 0.35, shopFrontW, 24, 0.8, interiorMat, false, false);
        this.addBox(bGroup, cx, base + 20, b.y + b.h + 1.1, shopFrontW, 24, 0.6, glassReflectiveMat, false, false);
        // Entrance canopy awning
        const accentKey = b.accent || '#38bdf8';
        let awnMat = awnMatPool.get(accentKey);
        if (!awnMat) {
          awnMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(accentKey),
            roughness: 0.55,
            metalness: 0.15
          });
          awnMat.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
          awnMatPool.set(accentKey, awnMat);
        }
        occludeMats.push(awnMat);
        const awn = this.addBox(bGroup, cx, base + 34, b.y + b.h + 8, shopFrontW + 10, 3, 14, awnMat, false, false);
        awn.rotation.x = 0.22;
      }

      // Inviting Front Glass Double-Door Entrance & Welcome Mat
      const doorLayout = window.BuildingInteriors ? window.BuildingInteriors.getBuildingLayout(b) : null;
      const doorX = doorLayout ? doorLayout.door.x : cx;
      const doorW = Math.min(34, Math.max(22, b.w * 0.26));
      occludeMats.push(doorMat, doorFrameMat);
      this.addBox(bGroup, doorX, base + 13, b.y + b.h + 1.45, doorW + 4, 26, 1.4, doorFrameMat, false, false);
      const leafW = (doorW - 1.2) * 0.5;
      const leftDoorPivot = new THREE.Group();
      leftDoorPivot.position.set(doorX - doorW * 0.5, base + 12, b.y + b.h + 1.8);
      this.addBox(leftDoorPivot, leafW * 0.5, 0, 0, leafW, 23, 0.8, doorMat, false, false);
      const rightDoorPivot = new THREE.Group();
      rightDoorPivot.position.set(doorX + doorW * 0.5, base + 12, b.y + b.h + 1.8);
      this.addBox(rightDoorPivot, -leafW * 0.5, 0, 0, leafW, 23, 0.8, doorMat, false, false);
      bGroup.add(leftDoorPivot, rightDoorPivot);
      this.exteriorDoorPivots.set(b.id, { leftPivot: leftDoorPivot, rightPivot: rightDoorPivot, openUntilMs: 0 });
      const accentKey2 = b.accent || '#38bdf8';
      let matMat = matMatPool.get(accentKey2);
      if (!matMat) {
        matMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(accentKey2),
          emissive: new THREE.Color(accentKey2),
          emissiveIntensity: 0.55,
          roughness: 0.8
        });
        matMatPool.set(accentKey2, matMat);
      }
      this.addBox(bGroup, doorX, base + 0.5, b.y + b.h + 8.5, doorW + 4, 0.7, 11, matMat, false, true);

      // Upper floor reflective lit windows (batched as 1 InstancedMesh per building)
      const floors = Math.max(1, Math.floor((bh - 34) / 42));
      const winCols = Math.max(2, Math.floor((b.w - 32) / 48));
      const winKind = b.type === 'konbini' ? 'konbini' : b.type === 'arcade' ? 'arcade' : 'warm';
      let winMat = winMatPool.get(winKind);
      if (!winMat) {
        winMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(winKind === 'konbini' ? '#bae6fd' : winKind === 'arcade' ? '#e879f9' : '#fed7aa'),
          emissive: new THREE.Color(winKind === 'arcade' ? '#c084fc' : '#fde68a'),
          emissiveIntensity: 0.72,
          roughness: 0.15,
          metalness: 0.35
        });
        winMat.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
        winMatPool.set(winKind, winMat);
        this.glowMaterials.push({ mat: winMat, base: 0.72, minDay: 0.12 });
      }
      occludeMats.push(winMat);

      const totalWin = floors * winCols;
      if (totalWin > 0) {
        const winIm = new THREE.InstancedMesh(UNIT_BOX_GEO, winMat, totalWin);
        let wi = 0;
        const winW = 24;
        const step = (b.w - 24) / winCols;
        tmpScale.set(winW, 18, 0.8);
        for (let f = 1; f <= floors; f++) {
          const wy = base + 22 + f * 40;
          for (let col = 0; col < winCols; col++) {
            const wx = b.x + 12 + step * (col + 0.5);
            tmpPos.set(wx, wy, b.y + b.h + 0.4);
            tmpM4.compose(tmpPos, tmpQuat, tmpScale);
            winIm.setMatrixAt(wi++, tmpM4);
          }
        }
        winIm.instanceMatrix.needsUpdate = true;
        bGroup.add(winIm);
      }

      // Tamil & English Neon Signboard on front facade
      const signKey = `${b.jp || ''}|${b.label || ''}|${b.accent || '#38bdf8'}`;
      let signMat = signMatPool.get(signKey);
      if (!signMat) {
        const signTex = makeSignTexture(this.engine, b);
        signMat = new THREE.MeshStandardMaterial({
          map: signTex,
          emissiveMap: signTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.82,
          roughness: 0.22
        });
        signMat.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
        signMatPool.set(signKey, signMat);
        this.glowMaterials.push({ mat: signMat, base: 0.82, minDay: 0.3 });
      }
      occludeMats.push(signMat);

      const signW = Math.min(b.w - 14, 150);
      const signH = signW * 0.27;
      this.addBox(bGroup, cx, base + Math.min(bh - 12, 62), b.y + b.h + 2.5, signW, signH, 3.2, signMat, false, false);

      bGroup.userData.worldBox = new THREE.Box3(
        new THREE.Vector3(b.x, 0, b.y),
        new THREE.Vector3(b.x + b.w, roofY + (b.type === 'station' ? 135 : 55), b.y + b.h)
      );
      this.buildingGroups.set(b.id, bGroup);
      root.add(bGroup);
      this.engine.registerOccludable(bGroup, occludeMats);
    }
  }

  buildStationExterior(bGroup, b, base, cx, cz, bh, roofY, roofMat, glassReflectiveMat, occludeMats) {
    // Authentic Indo-Saracenic Chennai Central Red-Brick & Cream Sandstone Architecture
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.68, metalness: 0.06 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf5e6c8, roughness: 0.55, metalness: 0.08 });
    const domeCopperMat = new THREE.MeshPhysicalMaterial({ color: 0x0f766e, roughness: 0.35, metalness: 0.55, clearcoat: 0.4 });
    const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.22, metalness: 0.8, roughness: 0.22 });
    const clockFaceMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.1, roughness: 0.2 });
    const steelTrussMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.38 });
    const clockHandsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });

    [brickMat, creamMat, domeCopperMat, goldMat, clockFaceMat, steelTrussMat].forEach((m) => {
      m.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
      occludeMats.push(m);
    });
    this.glowMaterials.push({ mat: clockFaceMat, base: 1.1, minDay: 0.2 });

    // Cream sandstone horizontal belt cornices across front & side facades
    for (const bandY of [base + 40, base + 84, roofY - 4, roofY + 3]) {
      this.addBox(bGroup, cx, bandY, cz, b.w + 10, 5, b.h + 10, creamMat, true, true);
    }

    // Grand Front Arched Veranda Portico along south plaza entrance
    const porticoW = Math.min(b.w * 0.82, b.w - 30);
    const porticoD = 26;
    const porticoZ = b.y + b.h + porticoD * 0.5;
    this.addBox(bGroup, cx, base + 42, porticoZ, porticoW, 8, porticoD, creamMat, true, true);
    this.addBox(bGroup, cx, base + 48, porticoZ, porticoW + 6, 6, porticoD + 4, roofMat, true, true);
    const colCount = Math.max(4, Math.floor(porticoW / 54));
    for (let i = 0; i <= colCount; i++) {
      const px = cx - porticoW * 0.46 + (porticoW * 0.92 * i) / colCount;
      this.addBox(bGroup, px, base + 20, b.y + b.h + porticoD - 4, 8, 40, 8, creamMat, true, true);
      this.addBox(bGroup, px, base + 4, b.y + b.h + porticoD - 4, 12, 8, 12, brickMat, false, true);
    }

    // Grand Central Heritage Clock Tower rising over Chennai Central
    const tw = Math.min(82, b.w * 0.24);
    const towerZ = b.y + b.h * 0.56;
    this.addBox(bGroup, cx, roofY + 38, towerZ, tw, 72, tw, brickMat, true, true);
    this.addBox(bGroup, cx, roofY + 12, towerZ, tw + 8, 7, tw + 8, creamMat, true, true);
    this.addBox(bGroup, cx, roofY + 72, towerZ, tw + 10, 8, tw + 10, creamMat, true, true);

    // Corner turret buttresses on central clock tower
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        this.addBox(bGroup, cx + sx * tw * 0.48, roofY + 46, towerZ + sz * tw * 0.48, 10, 86, 10, creamMat, true, true);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(6.5, 14, 8), domeCopperMat);
        cap.position.set(cx + sx * tw * 0.48, roofY + 95, towerZ + sz * tw * 0.48);
        bGroup.add(cap);
      }
    }

    // Illuminated Circular Station Clock Faces (Front & Back of Clock Tower)
    for (const faceDir of [1, -1]) {
      const fz = towerZ + faceDir * (tw * 0.5 + 1.4);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 3, 24), creamMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(cx, roofY + 42, fz);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 3.6, 24), clockFaceMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(cx, roofY + 42, fz);
      bGroup.add(rim, dial);
      this.addBox(bGroup, cx, roofY + 47, fz + faceDir * 2.0, 1.8, 10, 1.0, clockHandsMat, false, false);
      this.addBox(bGroup, cx + 4.5, roofY + 42, fz + faceDir * 2.0, 9, 1.8, 1.0, clockHandsMat, false, false);
    }

    // Indo-Saracenic Octagonal Dome + Golden Finial on Top of Clock Tower
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(tw * 0.34, tw * 0.38, 16, 8), creamMat);
    neck.position.set(cx, roofY + 84, towerZ);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(tw * 0.36, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), domeCopperMat);
    dome.position.set(cx, roofY + 90, towerZ);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 22, 10), goldMat);
    spire.position.set(cx, roofY + 90 + tw * 0.38 + 8, towerZ);
    bGroup.add(neck, dome, spire);

    // Twin Flanking Chhatri Dome Towers at West & East ends of facade
    for (const side of [-1, 1]) {
      const fx = cx + side * (b.w * 0.38);
      const fw = Math.min(48, b.w * 0.14);
      this.addBox(bGroup, fx, roofY + 24, towerZ, fw, 42, fw, brickMat, true, true);
      this.addBox(bGroup, fx, roofY + 46, towerZ, fw + 6, 5, fw + 6, creamMat, true, true);
      const sDome = new THREE.Mesh(new THREE.SphereGeometry(fw * 0.42, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), domeCopperMat);
      sDome.position.set(fx, roofY + 48, towerZ);
      const sPin = new THREE.Mesh(new THREE.ConeGeometry(2.2, 12, 8), goldMat);
      sPin.position.set(fx, roofY + 48 + fw * 0.42 + 4, towerZ);
      bGroup.add(sDome, sPin);
    }

    // Rear Barrel-Vaulted Glass & Steel Railway Train Shed Vault (houses trains running inside)
    const shedZ = b.y + b.h * 0.25;
    const shedSpan = b.w - 22;
    const vaultR = Math.min(38, b.h * 0.22);
    const vaultGeo = new THREE.CylinderGeometry(vaultR, vaultR, shedSpan, 16, 1, false, 0, Math.PI);
    const vault = new THREE.Mesh(vaultGeo, glassReflectiveMat);
    vault.rotation.z = Math.PI / 2;
    vault.rotation.y = Math.PI / 2;
    vault.position.set(cx, roofY + 4, shedZ);
    bGroup.add(vault);
    for (let ax = -shedSpan * 0.44; ax <= shedSpan * 0.44; ax += shedSpan * 0.22) {
      const archRib = new THREE.Mesh(new THREE.TorusGeometry(vaultR + 1.2, 1.8, 6, 16, Math.PI), steelTrussMat);
      archRib.rotation.y = Math.PI / 2;
      archRib.position.set(cx + ax, roofY + 4, shedZ);
      bGroup.add(archRib);
    }
  }

  buildKoiPond(root, b) {
    const cx = b.x + b.w / 2;
    const cz = b.y + b.h / 2;
    const base = 2.5;
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 });
    this.addBox(root, cx, base + 3.5, b.y - 7, b.w + 28, 7, 14, stoneMat, true, true);
    this.addBox(root, cx, base + 3.5, b.y + b.h + 7, b.w + 28, 7, 14, stoneMat, true, true);
    this.addBox(root, b.x - 7, base + 3.5, cz, 14, 7, b.h, stoneMat, true, true);
    this.addBox(root, b.x + b.w + 7, base + 3.5, cz, 14, 7, b.h, stoneMat, true, true);

    const basin = new THREE.Mesh(
      new THREE.PlaneGeometry(b.w, b.h),
      new THREE.MeshStandardMaterial({ color: 0x05283d, roughness: 0.9 })
    );
    basin.rotation.x = -Math.PI / 2;
    basin.position.set(cx, base + 0.5, cz);
    root.add(basin);

    const koiDefs = [
      { offsetX: 80, offsetY: 70, speed: 0.7, color: '#fb7185', phase: 0 },
      { offsetX: 165, offsetY: 115, speed: 0.55, color: '#f97316', phase: 1.9 },
      { offsetX: 230, offsetY: 80, speed: 0.65, color: '#f8fafc', phase: 3.7 },
      { offsetX: 130, offsetY: 165, speed: 0.5, color: '#fbbf24', phase: 5.1 }
    ];
    for (const k of koiDefs) {
      const fish = new THREE.Mesh(
        new THREE.SphereGeometry(4, 10, 8),
        new THREE.MeshStandardMaterial({ color: k.color, emissive: k.color, emissiveIntensity: 0.22, roughness: 0.3 })
      );
      fish.scale.set(1, 0.65, 2.2);
      root.add(fish);
      this.koiEntries.push({ mesh: fish, b, ...k });
    }

    const lilyMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 });
    for (const p of [
      { x: b.x + 55, z: b.y + 48, r: 9 },
      { x: b.x + 76, z: b.y + 62, r: 6 },
      { x: b.x + 265, z: b.y + 165, r: 10 },
      { x: b.x + 240, z: b.y + 180, r: 7 }
    ]) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, 0.8, 14), lilyMat);
      pad.position.set(p.x, base + 4.3, p.z);
      root.add(pad);
    }

    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      normalMap: this.waterNormalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.68
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.h), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, base + 4.1, cz);
    root.add(water);
  }

  buildToriiGate(root) {
    // Dravidian Temple Gopuram Entrance Mandapam Archway
    const x = 330, z = 1135, base = getGroundHeight(x, z);
    const tg = new THREE.Group();
    const terracotta = new THREE.MeshPhysicalMaterial({ color: 0xea580c, roughness: 0.42, clearcoat: 0.25 });
    const stone = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.68 });
    const saffron = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.45 });
    const indigo = new THREE.MeshStandardMaterial({ color: 0x3730a3, roughness: 0.45 });
    [terracotta, stone, saffron, indigo].forEach((m) => {
      m.userData = { baseTransparent: false, baseOpacity: 1.0, baseDepthWrite: true };
    });

    // Carved granite base plinths
    this.addBox(tg, x - 54, base + 8, z, 24, 16, 24, stone, true, true);
    this.addBox(tg, x + 54, base + 8, z, 24, 16, 24, stone, true, true);
    // Mandapam stone pillars
    for (const dx of [-52, 52]) {
      this.addBox(tg, x + dx, base + 44, z, 15, 62, 16, stone, true, true);
    }
    // Lower Mandapam beam & multi-tiered colorful Gopuram tower crown
    this.addBox(tg, x, base + 76, z, 144, 12, 22, terracotta, true, true);
    this.addBox(tg, x, base + 89, z, 126, 13, 19, indigo, true, true);
    this.addBox(tg, x, base + 101, z, 102, 12, 16, terracotta, true, true);
    this.addBox(tg, x, base + 112, z, 74, 10, 14, saffron, true, true);
    // Golden Kalasams on top
    for (const kx of [-20, 0, 20]) {
      const kalasam = new THREE.Mesh(new THREE.ConeGeometry(4, 14, 10), saffron);
      kalasam.position.set(x + kx, base + 124, z);
      kalasam.castShadow = true;
      tg.add(kalasam);
    }
    // Brass Temple Bell under the central arch
    const bell = new THREE.Mesh(new THREE.ConeGeometry(6.5, 11, 14), saffron);
    bell.position.set(x, base + 64, z);
    tg.add(bell);

    tg.userData.worldBox = new THREE.Box3(
      new THREE.Vector3(240, 0, 1110),
      new THREE.Vector3(420, 136, 1165)
    );
    root.add(tg);
    this.engine.registerOccludable(tg, [terracotta, stone, saffron, indigo]);
  }

  buildPlaygrounds(root) {
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 });
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.95 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
    const yellowMat = new THREE.MeshPhysicalMaterial({ color: 0xfacc15, roughness: 0.25, clearcoat: 0.8 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.5 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.45 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.4 });
    const purpleMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.35 });

    for (const pg of PLAYGROUNDS) {
      const base = 2.5;
      const cx = pg.x + pg.w / 2;
      const cz = pg.y + pg.h / 2;
      this.addBox(root, cx, base + 0.6, cz, pg.w, 1.2, pg.h, grassMat, false, true);
      this.addBox(root, cx + pg.w * 0.24, base + 1.5, cz + pg.h * 0.16, 56, 2.2, 44, sandMat, false, true);

      const sx = cx - pg.w * 0.26, sz = cz - pg.h * 0.14;
      this.addBox(root, sx, base + 16, sz, 22, 30, 22, redMat, true, true);
      const chute = this.addBox(root, sx + 18, base + 14, sz + 18, 14, 4, 38, yellowMat, true, false);
      chute.rotation.set(0.52, -0.78, 0);

      const swX = cx + pg.w * 0.22, swZ = cz - pg.h * 0.2;
      for (const dx of [-24, 24]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 40, 8), blueMat);
        p.position.set(swX + dx, base + 20, swZ);
        p.rotation.z = dx < 0 ? 0.12 : -0.12;
        p.castShadow = true;
        root.add(p);
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 52, 8), blueMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(swX, base + 38, swZ);
      root.add(bar);

      const seats = [];
      for (const dx of [-10, 10]) {
        const seat = this.addBox(root, swX + dx, base + 15, swZ, 10, 2, 7, pinkMat, true, false);
        seats.push({ mesh: seat, baseZ: swZ });
      }

      const ssX = cx - pg.w * 0.18, ssZ = cz + pg.h * 0.24;
      const fulc = new THREE.Mesh(new THREE.ConeGeometry(6, 10, 10), yellowMat);
      fulc.position.set(ssX, base + 5, ssZ);
      root.add(fulc);
      const plank = this.addBox(root, ssX, base + 10, ssZ, 46, 3, 8, greenMat, true, false);

      const spX = cx + 4, spZ = cz + 2;
      const spinner = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 3, 18), purpleMat);
      spinner.position.set(spX, base + 4, spZ);
      spinner.castShadow = true;
      root.add(spinner);

      this.playgroundAnimations.push({ seats, plank, spinner, phase: cx * 0.01 });
    }
  }

  buildInteractables(root) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
    const vendMat = new THREE.MeshPhysicalMaterial({ color: 0x1d4ed8, roughness: 0.28, metalness: 0.35, clearcoat: 0.7 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.9 });
    this.glowMaterials.push({ mat: screenMat, base: 0.9, minDay: 0.35 });

    for (const spot of INTERACTABLES) {
      const base = getGroundHeight(spot.x, spot.y);
      const g = new THREE.Group();
      if (spot.type === 'seat') {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 18, 10), legMat);
        ped.position.set(spot.x, base + 9, spot.y);
        const cushionMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 });
        const top = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 5, 16), cushionMat);
        top.position.set(spot.x, base + 19, spot.y);
        top.castShadow = true;
        g.add(ped, top);
        this.interactMeshes.set(spot.id, { highlightMat: cushionMat, defaultHex: '#d97706' });
      } else if (spot.type === 'bench') {
        const rotY = spot.dir === 'right' ? Math.PI / 2 : 0;
        const benchMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 });
        const seat = new THREE.Mesh(new THREE.BoxGeometry(48, 4, 18), benchMat);
        seat.position.set(spot.x, base + 15, spot.y);
        seat.rotation.y = rotY;
        seat.castShadow = true;
        const back = new THREE.Mesh(new THREE.BoxGeometry(48, 12, 3), benchMat);
        back.position.set(spot.x + (spot.dir === 'right' ? -7 : 0), base + 22, spot.y + (spot.dir === 'right' ? 0 : -7));
        back.rotation.y = rotY;
        back.castShadow = true;
        g.add(seat, back);
        this.interactMeshes.set(spot.id, { highlightMat: benchMat, defaultHex: '#b45309' });
      } else if (spot.type === 'vending') {
        this.addBox(g, spot.x, base + 22, spot.y, 26, 44, 18, vendMat, true, true);
        this.addBox(g, spot.x, base + 26, spot.y + 9.4, 20, 22, 1.2, screenMat, false, false);
        this.interactMeshes.set(spot.id, { highlightMat: screenMat, defaultHex: '#e0f2fe' });
      } else if (spot.type === 'shrine') {
        this.addBox(g, spot.x, base + 12, spot.y, 28, 24, 20, woodMat, true, true);
        const bellMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 });
        const bell = new THREE.Mesh(new THREE.SphereGeometry(6.5, 14, 12), bellMat);
        bell.position.set(spot.x, base + 34, spot.y);
        g.add(bell);
        this.interactMeshes.set(spot.id, { highlightMat: bellMat, defaultHex: '#facc15' });
      } else if (spot.type === 'repair') {
        const bayMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.7 });
        const padMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.55, roughness: 0.35 });
        this.glowMaterials.push({ mat: padMat, base: 0.55, minDay: 0.28 });
        this.addBox(g, spot.x, base + 1.5, spot.y, 58, 3, 46, padMat, false, true);
        this.addBox(g, spot.x - 24, base + 18, spot.y - 18, 12, 36, 12, bayMat, true, true);
        this.addBox(g, spot.x - 24, base + 24, spot.y - 11.4, 8, 14, 1.2, screenMat, false, false);
        const archTop = this.addBox(g, spot.x, base + 37, spot.y - 18, 56, 5, 10, bayMat, true, true);
        archTop.castShadow = true;
        this.interactMeshes.set(spot.id, { highlightMat: padMat, defaultHex: '#10b981' });
      }
      root.add(g);
    }
  }

  buildTrees(root) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.92 });
    const pineMats = [
      new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.82 })
    ];
    const sakuraMats = [
      new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.78 }),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 }),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.75 })
    ];
    const mapleMats = [
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.82 }),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.82 }),
      new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.8 })
    ];

    for (const t of TREES) {
      const base = getGroundHeight(t.x, t.y);
      const tg = new THREE.Group();
      tg.position.set(t.x, base, t.y);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 48, 10), trunkMat);
      trunk.position.y = 24;
      trunk.castShadow = true;
      tg.add(trunk);

      const canopy = new THREE.Group();
      if (t.kind === 'pine') {
        [
          { y: 46, r: 28, h: 36, m: pineMats[0] },
          { y: 68, r: 22, h: 32, m: pineMats[1] },
          { y: 88, r: 15, h: 26, m: pineMats[2] }
        ].forEach((tier) => {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 10), tier.m);
          cone.position.y = tier.y;
          cone.castShadow = true;
          canopy.add(cone);
        });
      } else {
        const pal = t.kind === 'sakura' ? sakuraMats : mapleMats;
        [
          { x: 0, y: 58, z: 0, sx: 32, sy: 24, m: pal[1] },
          { x: -18, y: 50, z: 10, sx: 22, sy: 18, m: pal[0] },
          { x: 18, y: 52, z: -8, sx: 22, sy: 18, m: pal[0] },
          { x: 0, y: 74, z: 0, sx: 20, sy: 15, m: pal[2] }
        ].forEach((b) => {
          const s = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), b.m);
          s.position.set(b.x, b.y, b.z);
          s.scale.set(b.sx, b.sy, b.sx);
          s.castShadow = true;
          canopy.add(s);
        });
      }
      tg.add(canopy);
      root.add(tg);
      this.treeCanopies.push({ group: canopy, phase: t.x * 0.01 });
    }
  }

  buildOverheadLanterns(root) {
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    const strings = [
      { x1: 1180, z1: 270, x2: 1450, z2: 400 },
      { x1: 1460, z1: 270, x2: 1760, z2: 390 },
      { x1: 1450, z1: 420, x2: 1750, z2: 420 }
    ];
    const hangY = 98;
    for (const s of strings) {
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1;
      const len = Math.hypot(dx, dz);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, len, 6), cableMat);
      cable.position.set((s.x1 + s.x2) / 2, hangY + 6, (s.z1 + s.z2) / 2);
      cable.rotation.x = Math.PI / 2;
      cable.rotation.z = -Math.atan2(dx, dz);
      root.add(cable);

      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        const lx = s.x1 + dx * t;
        const lz = s.z1 + dz * t;
        const sag = Math.sin(t * Math.PI) * 10;
        const col = i % 2 === 0 ? 0xf43f5e : 0xf59e0b;
        const lMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.25 });
        this.glowMaterials.push({ mat: lMat, base: 1.25, minDay: 0.25 });
        const body = new THREE.Mesh(new THREE.SphereGeometry(6.5, 10, 8), lMat);
        body.scale.set(1, 1.35, 1);
        body.position.set(lx, hangY - sag, lz);
        root.add(body);
        this.lanternEntries.push({ mesh: body, baseX: lx, phase: i });
      }
    }
  }

  buildTrainOverpass(root) {
    const deckY = 74;
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
    this.addBox(root, WORLD_WIDTH / 2, deckY, 29, WORLD_WIDTH + 400, 10, 34, deckMat, true, true);
    this.addBox(root, WORLD_WIDTH / 2, deckY + 7, 13, WORLD_WIDTH + 400, 6, 3, railMat, false, false);
    this.addBox(root, WORLD_WIDTH / 2, deckY + 7, 45, WORLD_WIDTH + 400, 6, 3, railMat, false, false);

    for (let px = 160; px <= WORLD_WIDTH - 120; px += 320) {
      this.addBox(root, px, deckY / 2, 29, 18, deckY, 22, railMat, true, true);
    }

    // 4-car Yamanote Express
    const carBodyMat = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, roughness: 0.25, clearcoat: 0.8 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.35 });
    const winMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.9 });
    this.glowMaterials.push({ mat: winMat, base: 0.9, minDay: 0.3 });

    for (let c = 0; c < 4; c++) {
      const cg = new THREE.Group();
      this.addBox(cg, 0, deckY + 15, 29, 118, 20, 22, carBodyMat, true, false);
      this.addBox(cg, 0, deckY + 11, 40.3, 116, 4, 0.8, stripeMat, false, false);
      for (let w = 0; w < 4; w++) {
        this.addBox(cg, -39 + w * 26, deckY + 18, 40.3, 16, 7, 0.8, winMat, false, false);
      }
      this.engine.dynamicWorldRoot.add(cg);
      this.trainCars.push(cg);
    }
  }

  buildPetalsAndWalkRing() {
    const dyn = this.engine.dynamicWorldRoot;
    for (let i = 0; i < 110; i++) {
      this.petals.push({
        x: (i * 197) % 2400,
        y: (i * 313) % 1800,
        h: 18 + ((i * 53) % 95),
        vx: 18 + (i % 5) * 6,
        vy: 14 + (i % 4) * 5,
        vh: 7 + (i % 3) * 3,
        phase: i * 0.7
      });
    }
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde047,
      emissiveIntensity: 0.35,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.86
    });
    this.petalInstanced = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.8, 2.2), petalMat, this.petals.length);
    dyn.add(this.petalInstanced);

    this.walkRing = new THREE.Mesh(
      new THREE.RingGeometry(9, 13, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    this.walkRing.rotation.x = -Math.PI / 2;
    this.walkRing.visible = false;
    dyn.add(this.walkRing);
  }

  syncAccidentZones(timeSec, accidents) {
    const dyn = this.engine.dynamicWorldRoot;
    const activeIds = new Set();
    if (accidents && typeof accidents.forEach === 'function') {
      accidents.forEach((acc, id) => {
        if (!acc || !acc.location) return;
        activeIds.add(id);
        let entry = this.accidentZones.get(id);
        if (!entry) {
          const g = new THREE.Group();
          const gy = getGroundHeight(acc.location.x, acc.location.y);
          const ringMat = new THREE.MeshBasicMaterial({
            color: acc.severity === 'CRITICAL' ? 0xef4444 : 0xf59e0b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.65
          });
          const ring = new THREE.Mesh(new THREE.RingGeometry(24, 32, 24), ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.55;
          g.add(ring);
          const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.55, roughness: 0.4 });
          const stripMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 0.4 });
          for (let i = 0; i < 4; i++) {
            const ang = (i * Math.PI) / 2 + 0.4;
            const cx = Math.cos(ang) * 24;
            const cz = Math.sin(ang) * 24;
            const cone = new THREE.Mesh(new THREE.ConeGeometry(3.6, 11, 8), coneMat);
            cone.position.set(cx, 5.5, cz);
            const band = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.7, 2.2, 8), stripMat);
            band.position.set(cx, 6.2, cz);
            g.add(cone, band);
          }
          g.position.set(acc.location.x, gy, acc.location.y);
          dyn.add(g);
          entry = { group: g, ring, ringMat };
          this.accidentZones.set(id, entry);
        }
        const pulse = 1 + Math.sin(timeSec * 7.5) * 0.14;
        entry.ring.scale.set(pulse, pulse, 1);
        entry.ringMat.opacity = 0.45 + 0.35 * Math.abs(Math.sin(timeSec * 6));
      });
    }
    for (const [id, entry] of this.accidentZones.entries()) {
      if (!activeIds.has(id)) {
        dyn.remove(entry.group);
        this.accidentZones.delete(id);
      }
    }
  }

  triggerExteriorDoorSwing(buildingId, durationMs = 1500) {
    const entry = this.exteriorDoorPivots.get(buildingId);
    if (entry) {
      entry.openUntilMs = performance.now() + durationMs;
    }
  }

  syncActiveBuildingInterior(buildingId, floorIdx, nearestSpotId, occupiedSeats, doorStates, dt) {
    const dyn = this.engine.dynamicWorldRoot;
    const key = buildingId ? `${buildingId}|${floorIdx}` : '';

    if (this.activeInteriorKey !== key) {
      if (this.activeInteriorGroup) {
        dyn.remove(this.activeInteriorGroup);
        this.activeInteriorGroup = null;
      }
      this.interiorTrain = null;
      this.interiorStationRings.clear();
      this.interiorDoorPivots.clear();

      // Restore visibility on all building outer shells first
      for (const [, grp] of this.buildingGroups) {
        grp.visible = true;
      }
      this.activeInteriorKey = key;

      if (buildingId && window.BuildingInteriors) {
        const b = BUILDINGS.find((bld) => bld.id === buildingId);
        const layout = b ? window.BuildingInteriors.getBuildingLayout(b) : null;
        if (b && layout) {
          const shell = this.buildingGroups.get(b.id);
          if (shell) shell.visible = false;

          const g = new THREE.Group();
          const fl = Math.max(0, Math.min(layout.topFloor, floorIdx || 0));
          const flH = layout.floorHeight;
          const cx = b.x + b.w * 0.5;
          const cz = b.y + b.h * 0.5;

          const isStation = b.type === 'station';
          const isSaravana = b.id === 'dept_bldg';
          const isWarmWood = ['izakaya', 'machiya', 'bookstore', 'shrine', 'hotel', 'stall', 'market', 'vegetable'].includes(b.type);
          const floorColor = fl >= layout.interiorFloors
            ? (isSaravana ? 0x64748b : 0x475569)
            : isSaravana
            ? 0xf5efe6
            : isStation
            ? 0xdbe2ea
            : b.type === 'machiya'
            ? 0x4d7c4f
            : isWarmWood
            ? 0x6b4423
            : 0x334155;
          const floorMat = new THREE.MeshStandardMaterial({
            color: floorColor,
            roughness: isSaravana ? 0.18 : isStation ? 0.38 : 0.68,
            metalness: isSaravana ? 0.14 : isStation ? 0.14 : 0.08
          });
          const wallMat = new THREE.MeshStandardMaterial({
            color: isSaravana ? 0x4c1030 : isStation ? 0x7f1d1d : isWarmWood ? 0x3b261d : 0x1e293b,
            roughness: 0.65
          });
          const partWallMat = new THREE.MeshStandardMaterial({
            color: isSaravana ? 0xfdf4e7 : isStation ? 0xf5e6c8 : isWarmWood ? 0x5c3d2e : 0x334155,
            roughness: 0.62
          });
          const trimMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(isSaravana || isStation ? '#fbbf24' : (b.accent || '#38bdf8')),
            emissive: new THREE.Color(isSaravana || isStation ? '#f59e0b' : (b.accent || '#38bdf8')),
            emissiveIntensity: isSaravana ? 0.5 : 0.35
          });
          const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.86, roughness: 0.22 });
          const treadMat = new THREE.MeshStandardMaterial({ color: isWarmWood ? 0x92400e : 0x64748b, roughness: 0.6 });
          const treadGlowMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 0.5 });
          const ceilingLightMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfef08a, emissiveIntensity: 1.25 });

          // Warm interior point lighting centered on the active floor
          const curFloorY = layout.baseY + fl * flH;
          const roomLight = new THREE.PointLight(0xffedd5, 250, Math.max(b.w, b.h) * 1.45, 1.35);
          roomLight.position.set(cx, curFloorY + 28, cz);
          g.add(roomLight);

          // Render floors 0..fl so upper floors cleanly open up in cutaway view
          for (let f = 0; f <= fl; f++) {
            const fy = layout.baseY + f * flH;
            this.addBox(g, cx, fy - 0.8, cz, b.w, 1.6, b.h, floorMat, false, true);

            const wallH = f >= layout.interiorFloors ? 11 : flH;
            if (f >= layout.interiorFloors) {
              // Glass safety parapet around Rooftop Observation Terrace
              const glassRailMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.42, roughness: 0.1, clearcoat: 1.0 });
              this.addBox(g, cx, fy + 5.5, b.y + 2, b.w, 11, 2, glassRailMat, false, false);
              this.addBox(g, b.x + 2, fy + 5.5, cz, 2, 11, b.h, glassRailMat, false, false);
              this.addBox(g, b.x + b.w - 2, fy + 5.5, cz, 2, 11, b.h, glassRailMat, false, false);
              this.addBox(g, cx, fy + 5.5, b.y + b.h - 2, b.w, 11, 2, glassRailMat, false, false);
              this.addBox(g, cx, fy + 11.2, b.y + 2, b.w, 1.2, 2.6, railMat, false, false);
              this.addBox(g, b.x + 2, fy + 11.2, cz, 2.6, 1.2, b.h, railMat, false, false);
              this.addBox(g, b.x + b.w - 2, fy + 11.2, cz, 2.6, 1.2, b.h, railMat, false, false);
              this.addBox(g, cx, fy + 11.2, b.y + b.h - 2, b.w, 1.2, 2.6, railMat, false, false);
            } else {
              // North, West, East cutaway walls + Ceiling cornice beam & ceiling light strips
              this.addBox(g, cx, fy + wallH * 0.5, b.y + 3, b.w, wallH, 6, wallMat, true, true);
              this.addBox(g, b.x + 3, fy + wallH * 0.5, cz, 6, wallH, b.h, wallMat, true, true);
              this.addBox(g, b.x + b.w - 3, fy + wallH * 0.5, cz, 6, wallH, b.h, wallMat, true, true);
              this.addBox(g, cx, fy + wallH - 1, b.y + 6.4, b.w - 14, 1.6, 1.2, trimMat, false, false);
              this.addBox(g, cx, fy + wallH - 0.5, b.y + 12, b.w - 16, 1.0, 12, wallMat, false, false);
              this.addBox(g, cx, fy + wallH - 1.2, b.y + 14, Math.min(80, b.w * 0.35), 0.7, 3.5, ceilingLightMat, false, false);

              // Low front doorway curb/frame on 1F + green EXIT threshold mat
              if (f === 0) {
                const doorW = layout.door.width;
                const leftSegW = Math.max(4, layout.door.x - doorW * 0.5 - b.x);
                const rightSegW = Math.max(4, b.x + b.w - (layout.door.x + doorW * 0.5));
                this.addBox(g, b.x + leftSegW * 0.5, fy + 3.5, b.y + b.h - 2, leftSegW, 7, 4, wallMat, false, true);
                this.addBox(g, b.x + b.w - rightSegW * 0.5, fy + 3.5, b.y + b.h - 2, rightSegW, 7, 4, wallMat, false, true);
                const exitMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.75 });
                this.addBox(g, layout.door.x, fy + 0.35, layout.door.y - 6, doorW - 4, 0.7, 9, exitMat, false, false);
              }
            }
          }

          // Interior partition walls (carved cleanly with doorway openings; glazed heritage concourse arches inside stations)
          const partH = flH * 0.72;
          const glassBarrierMat = isStation
            ? new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.34, roughness: 0.1, clearcoat: 0.9 })
            : null;
          for (const w of layout.walls) {
            if (w.floor > fl) continue;
            const fyWall = layout.baseY + w.floor * flH;
            if (isStation && w.floor === 0) {
              // Low sandstone concourse counter + clear glass acoustic barrier so Platform 1 & Express Train are visible!
              const baseH = 9.5;
              this.addBox(g, w.x + w.w * 0.5, fyWall + baseH * 0.5, w.y + w.h * 0.5, w.w, baseH, w.h, partWallMat, true, true);
              this.addBox(g, w.x + w.w * 0.5, fyWall + baseH + (partH - baseH) * 0.5, w.y + w.h * 0.5, w.w, partH - baseH, Math.max(1.2, w.h * 0.28), glassBarrierMat, false, false);
              this.addBox(g, w.x + w.w * 0.5, fyWall + partH + 0.5, w.y + w.h * 0.5, w.w, 1.4, w.h + 1.0, trimMat, false, false);
            } else {
              const wy = fyWall + partH * 0.5;
              this.addBox(g, w.x + w.w * 0.5, wy, w.y + w.h * 0.5, w.w, partH, w.h, partWallMat, true, true);
              this.addBox(g, w.x + w.w * 0.5, fyWall + partH + 0.5, w.y + w.h * 0.5, w.w, 1.0, w.h + 0.6, trimMat, false, false);
            }
          }

          // Hinged functional interior doors (open/close animation + restricted lock LED indicator)
          const doorWoodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.5, metalness: 0.12 });
          const doorSecMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 });
          const lockLedRed = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 });
          const lockLedGreen = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.2 });

          for (const d of layout.doors) {
            if (d.floor > fl) continue;
            const dy = layout.baseY + d.floor * flH;
            const doorH = partH - 2;
            const pivot = new THREE.Group();
            pivot.position.set(d.x - d.width * 0.5, dy + doorH * 0.5, d.y);
            const panelMat = d.locked ? doorSecMat : doorWoodMat;
            this.addBox(pivot, d.width * 0.5, 0, 0, d.width - 1.5, doorH, 2.2, panelMat, true, true);
            this.addBox(pivot, d.width - 5, -1, 1.4, 2.2, 1.0, 0.8, railMat, false, false);
            this.addBox(pivot, d.width * 0.5, doorH * 0.32, 1.35, d.width * 0.35, 1.2, 0.6, d.locked ? lockLedRed : lockLedGreen, false, false);
            const isOpen = Boolean(doorStates && doorStates[d.id]);
            pivot.rotation.y = isOpen ? -1.42 : 0;
            g.add(pivot);
            this.interiorDoorPivots.set(d.id, { pivot, locked: d.locked });
          }

          // Build all physical 3D staircases visible up to fl + 1 so user sees next ascent clearly!
          for (const st of layout.stairs) {
            if (st.fromFloor > fl) continue;
            const y0 = layout.baseY + st.fromFloor * flH;
            const y1 = layout.baseY + st.toFloor * flH;
            const dy = y1 - y0;
            const dz = st.yTop - st.yBottom;
            const steps = st.steps || 12;
            const stepH = dy / steps;
            const stepLen = Math.abs(dz) / steps;

            for (let s = 0; s < steps; s++) {
              const t = (s + 0.5) / steps;
              const sy = y0 + s * stepH + stepH * 0.5;
              const sz = st.yBottom + dz * t;
              this.addBox(g, st.x, sy, sz, st.width, Math.max(1.8, stepH), stepLen + 1.2, treadMat, true, true);
              this.addBox(g, st.x, sy + stepH * 0.45, sz + Math.sign(dz) * stepLen * 0.35, st.width - 2, 0.5, 1.0, treadGlowMat, false, false);
            }

            // Brushed steel handrails on left & right sides of staircase
            const railLen = Math.hypot(dy, dz);
            const railDir = new THREE.Vector3(0, dy, dz).normalize();
            const railQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), railDir);
            for (const side of [-1, 1]) {
              const rx = st.x + side * (st.width * 0.5 - 1.0);
              const rail = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, railLen), railMat);
              rail.position.set(rx, (y0 + y1) * 0.5 + 11, (st.yBottom + st.yTop) * 0.5);
              rail.quaternion.copy(railQuat);
              g.add(rail);
              for (const endP of [0.05, 0.5, 0.95]) {
                this.addBox(g, rx, y0 + dy * endP + 5.5, st.yBottom + dz * endP, 1.0, 11, 1.0, railMat, false, false);
              }
            }
          }

          // Furnish interactive stations & themed interior props on visible floors (0..fl)
          const furWood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 });
          const furCushion = new THREE.MeshStandardMaterial({ color: new THREE.Color(b.accent || '#f472b6'), roughness: 0.55 });
          const cabScreen = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.95 });
          const chalkboardMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });
          const bedWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
          const porcelainMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.14, clearcoat: 0.9 });
          const crateMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });

          for (const st of layout.stations) {
            if (st.floor > fl) continue;
            const sy = layout.baseY + st.floor * flH;

            // Highlight floor marker disc
            const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
            const ring = new THREE.Mesh(new THREE.RingGeometry(7.2, 9.6, 20), ringMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.set(st.x, sy + 0.35, st.y);
            g.add(ring);
            this.interiorStationRings.set(st.id, { mat: ringMat, kind: st.kind });

            if (st.kind === 'seat') {
              if (b.type === 'karaoke' || b.type === 'hotel' || b.type === 'tower' || st.label.includes('Sofa')) {
                this.addBox(g, st.x, sy + 4.5, st.y, 24, 7, 14, furCushion, true, true);
                this.addBox(g, st.x, sy + 10.5, st.y - 5.5, 24, 9, 3.5, furCushion, true, false);
              } else {
                this.addBox(g, st.x, sy + 5.5, st.y, 16, 4, 14, furWood, true, true);
                this.addBox(g, st.x, sy + 9.0, st.y - 5.5, 16, 7, 2.5, furWood, true, false);
              }
            } else if (st.action === 'play_arcade') {
              this.addBox(g, st.x, sy + 13, st.y - 14, 18, 26, 10, wallMat, true, true);
              this.addBox(g, st.x, sy + 17, st.y - 8.5, 14, 10, 1.0, cabScreen, false, false);
            } else if (st.action === 'hotel_rest' || st.action === 'doctor_heal') {
              const blanketMat = st.action === 'doctor_heal' ? cabScreen : furCushion;
              this.addBox(g, st.x, sy + 4.5, st.y - 13, 22, 6.5, 11, bedWhite, true, true);
              this.addBox(g, st.x, sy + 5.2, st.y - 12, 20, 5.5, 8, blanketMat, true, true);
            } else if (st.action === 'wash_freshen') {
              this.addBox(g, st.x, sy + 5, st.y - 13, 22, 9, 10, porcelainMat, true, true);
              this.addBox(g, st.x, sy + 15, st.y - 17, 16, 8, 1.0, cabScreen, false, false);
            } else if (st.action === 'police_terminal') {
              this.addBox(g, st.x, sy + 6, st.y - 13, 24, 11, 10, wallMat, true, true);
              this.addBox(g, st.x - 5, sy + 14.5, st.y - 13, 8, 6, 1.0, cabScreen, false, false);
              this.addBox(g, st.x + 5, sy + 14.5, st.y - 13, 8, 6, 1.0, cabScreen, false, false);
            } else if (st.action === 'inspect_storage') {
              this.addBox(g, st.x - 5, sy + 5, st.y - 13, 10, 10, 10, crateMat, true, true);
              this.addBox(g, st.x + 6, sy + 4, st.y - 13, 9, 8, 9, crateMat, true, true);
            } else if (st.action === 'school_study') {
              this.addBox(g, st.x, sy + 15, st.y - 16, 36, 14, 2, chalkboardMat, false, false);
              this.addBox(g, st.x, sy + 5.5, st.y - 11, 22, 9, 9, furWood, true, true);
            } else if (st.action === 'rooftop_view') {
              const post = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 16, 10), railMat);
              post.position.set(st.x, sy + 8, st.y - 4);
              const scope = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.4, 9, 10), railMat);
              scope.rotation.x = Math.PI / 2 - 0.15;
              scope.position.set(st.x, sy + 17, st.y - 4);
              g.add(post, scope);
            } else if (st.action === 'sing_karaoke') {
              this.addBox(g, st.x, sy + 2.5, st.y - 12, 24, 5, 11, furCushion, true, true);
              const micStand = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 18, 8), railMat);
              micStand.position.set(st.x, sy + 12, st.y - 9);
              g.add(micStand);
            } else if (st.action === 'collect_keycard' && isStation) {
              // Authentic UTS Ticket Booking Counter Booth with glass partition & illuminated canopy
              this.addBox(g, st.x, sy + 5.5, st.y - 13, 38, 11, 10, partWallMat, true, true);
              this.addBox(g, st.x, sy + 11.4, st.y - 13, 40, 1.2, 11, railMat, false, true);
              this.addBox(g, st.x, sy + 17.5, st.y - 13, 36, 11, 1.2, new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.42 }), false, false);
              this.addBox(g, st.x, sy + 23.5, st.y - 12, 40, 3.2, 11, wallMat, true, false);
              this.addBox(g, st.x, sy + 23.5, st.y - 6.3, 34, 2.2, 0.8, cabScreen, false, false);
            } else if (st.action === 'station_ticket') {
              // Concourse Ticket Window & Automated Smart Card Kiosk
              this.addBox(g, st.x, sy + 7.5, st.y - 13, 28, 15, 10, wallMat, true, true);
              this.addBox(g, st.x, sy + 11.5, st.y - 7.8, 22, 6, 0.8, cabScreen, false, false);
            } else if (st.action === 'brew_matcha' && isStation) {
              // IRCTC Filter Kaapi & Breakfast Refreshment Counter with Brass Boiler
              this.addBox(g, st.x, sy + 5.5, st.y - 13, 32, 11, 10, furWood, true, true);
              this.addBox(g, st.x, sy + 11.4, st.y - 13, 34, 1.2, 11, railMat, false, true);
              const boiler = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 7, 12), trimMat);
              boiler.position.set(st.x + 8, sy + 15.5, st.y - 13);
              g.add(boiler);
            } else if (isSaravana) {
              // Custom high-detail fixtures rendered by buildSaravanaStoresInteriorDetails
              if (st.action === 'collect_keycard') {
                // Ground Floor Customer Service & Staff Badge Desk
                this.addBox(g, st.x, sy + 5.8, st.y - 14, 30, 11.6, 10, wallMat, true, true);
                this.addBox(g, st.x, sy + 12.0, st.y - 14, 32, 1.2, 11.2, trimMat, false, true);
                this.addBox(g, st.x, sy + 16.0, st.y - 14, 10, 6.2, 1.0, cabScreen, false, false);
              }
            } else {
              // Counter bar / reception desk
              this.addBox(g, st.x, sy + 6, st.y - 13, 22, 11, 9, furWood, true, true);
              this.addBox(g, st.x, sy + 11.8, st.y - 13, 24, 1.2, 10, railMat, false, true);
            }
          }

          if (isStation) {
            this.buildStationInteriorDetails(g, b, layout, fl, flH, partH, wallMat, partWallMat, railMat, trimMat);
          }
          if (isSaravana) {
            this.buildSaravanaStoresInteriorDetails(g, b, layout, fl, flH, partH, wallMat, partWallMat, railMat, trimMat);
          }

          dyn.add(g);
          this.activeInteriorGroup = g;
        }
      }
    }

    // Smoothly animate interior door leaves
    if (this.interiorDoorPivots.size > 0) {
      const step = Math.min(1, (dt || 0.016) * 10);
      for (const [dId, entry] of this.interiorDoorPivots) {
        const want = Boolean(doorStates && doorStates[dId]) ? -1.42 : 0;
        entry.pivot.rotation.y += (want - entry.pivot.rotation.y) * step;
      }
    }

    // Update live ring colors for interior interactive stations
    for (const [id, entry] of this.interiorStationRings) {
      if (occupiedSeats && occupiedSeats.has(id)) {
        entry.mat.color.set('#f43f5e');
      } else if (nearestSpotId === id) {
        entry.mat.color.set('#fde047');
      } else {
        entry.mat.color.set(entry.kind === 'seat' ? '#10b981' : '#38bdf8');
      }
    }
  }

  update(dt, timeSec, themeName, camX, camZ, occupiedSeats, nearestSpotId, walkTarget, accidents, insideState) {
    const theme = getThemeEnv(themeName);

    if (this.lastTheme !== themeName) {
      this.lastTheme = themeName;
      for (const item of this.themeTargets) {
        if (theme[item.key]) item.mat.color.set(theme[item.key]);
      }
      for (const g of this.glowMaterials) {
        g.mat.emissiveIntensity = g.base * Math.max(g.minDay || 0.2, theme.glowAlpha);
      }
      if (this.lampHaloMat) {
        this.lampHaloMat.opacity = theme.glowAlpha > 0.35 ? 0.16 * theme.glowAlpha : 0.0;
      }
    }

    // Real-time synced traffic light colors
    const traffic = window.WorldData.getTrafficState(Date.now());
    const sigHex = (s) => (s === 'green' ? 0x22c55e : s === 'yellow' ? 0xfacc15 : 0xef4444);
    const nsCol = sigHex(traffic.ns);
    const ewCol = sigHex(traffic.ew);
    for (const m of this.nsSignalMats) {
      m.color.setHex(nsCol);
      m.emissive.setHex(nsCol);
    }
    for (const m of this.ewSignalMats) {
      m.color.setHex(ewCol);
      m.emissive.setHex(ewCol);
    }

    // Swimming Koi
    for (const k of this.koiEntries) {
      const ang = timeSec * k.speed + k.phase;
      const fx = k.b.x + k.offsetX + Math.cos(ang) * 32;
      const fz = k.b.y + k.offsetY + Math.sin(ang * 1.3) * 18;
      const vx = -Math.sin(ang) * 32 * k.speed;
      const vz = Math.cos(ang * 1.3) * 18 * 1.3 * k.speed;
      k.mesh.position.set(fx, 5.0, fz);
      k.mesh.rotation.y = Math.atan2(vx, vz);
    }
    if (this.waterNormalMap) {
      this.waterNormalMap.offset.set(timeSec * 0.03, timeSec * 0.02);
    }

    // Playgrounds & Trees & Lanterns
    for (const p of this.playgroundAnimations) {
      const sw = Math.sin(timeSec * 2.4 + p.phase) * 0.28;
      for (const s of p.seats) {
        s.mesh.rotation.x = sw;
        s.mesh.position.z = s.baseZ + Math.sin(sw) * 8;
      }
      p.plank.rotation.z = Math.sin(timeSec * 2.0 + p.phase) * 0.18;
      p.spinner.rotation.y = timeSec * 1.4;
    }

    for (const t of this.treeCanopies) {
      t.group.rotation.z = Math.sin(timeSec * 1.4 + t.phase) * 0.025;
    }

    for (const l of this.lanternEntries) {
      l.mesh.position.x = l.baseX + Math.sin(timeSec * 2.0 + l.phase) * 1.8;
    }

    // Express Train
    const cycle = timeSec % 18;
    const trainActive = cycle < 10;
    const trainX = -520 + (cycle / 10) * (WORLD_WIDTH + 1040);
    for (let c = 0; c < this.trainCars.length; c++) {
      this.trainCars[c].visible = trainActive;
      if (trainActive) {
        this.trainCars[c].position.x = trainX + c * 126 + 59;
      }
    }

    // Nearest Interactable Highlight
    for (const [id, entry] of this.interactMeshes) {
      const isNear = nearestSpotId === id;
      const isOcc = occupiedSeats.has(id);
      if (isOcc) entry.highlightMat.color.set('#f43f5e');
      else if (isNear) entry.highlightMat.color.set('#38bdf8');
      else entry.highlightMat.color.set(entry.defaultHex);
    }

    // Walk target ring
    if (walkTarget) {
      this.walkRing.visible = true;
      const gy = insideState && insideState.buildingId
        ? (insideState.elevation ?? 2.6)
        : getGroundHeight(walkTarget.x, walkTarget.y);
      this.walkRing.position.set(walkTarget.x, gy + 0.45, walkTarget.y);
      const sc = 1 + Math.sin(timeSec * 8) * 0.18;
      this.walkRing.scale.set(sc, sc, 1);
    } else {
      this.walkRing.visible = false;
    }

    // Smoothly animate exterior swinging entrance double doors
    const nowPerf = performance.now();
    const doorStep = Math.min(1, dt * 10);
    for (const [, ed] of this.exteriorDoorPivots) {
      const wantOpen = nowPerf < ed.openUntilMs ? 1.35 : 0;
      if (Math.abs(ed.leftPivot.rotation.y - (-wantOpen)) > 0.005 || wantOpen > 0) {
        ed.leftPivot.rotation.y += (-wantOpen - ed.leftPivot.rotation.y) * doorStep;
        ed.rightPivot.rotation.y += (wantOpen - ed.rightPivot.rotation.y) * doorStep;
      }
    }

    // Dynamic building interiors & multi-floor cutaway view
    this.syncActiveBuildingInterior(
      insideState && insideState.buildingId ? insideState.buildingId : null,
      insideState ? (insideState.floor || 0) : 0,
      nearestSpotId,
      occupiedSeats,
      insideState ? insideState.doorStates : null,
      dt
    );

    // Drifting Jasmine & Marigold Petals wrapped around camera window (zero per-frame alloc)
    const winW = 2400, winH = 1800;
    const baseOffX = Math.floor((camX - winW * 0.5) / winW) * winW;
    const baseOffZ = Math.floor((camZ - winH * 0.5) / winH) * winH;
    const m4 = this._pM4 || (this._pM4 = new THREE.Matrix4());
    const euler = this._pEuler || (this._pEuler = new THREE.Euler());
    const quat = this._pQuat || (this._pQuat = new THREE.Quaternion());
    const pos = this._pPos || (this._pPos = new THREE.Vector3());
    const scale = this._pScale || (this._pScale = new THREE.Vector3(1, 1, 1));

    for (let i = 0; i < this.petals.length; i++) {
      const p = this.petals[i];
      p.x = (p.x + p.vx * dt + Math.sin(timeSec + p.phase) * 0.4) % winW;
      p.y = (p.y + p.vy * dt) % winH;
      p.h -= p.vh * dt;
      if (p.h < 4) p.h = 105;

      let wx = baseOffX + p.x;
      if (wx < camX - winW * 0.5) wx += winW;
      let wz = baseOffZ + p.y;
      if (wz < camZ - winH * 0.5) wz += winH;

      euler.set(Math.sin(timeSec * 2.2 + p.phase) * 0.8, timeSec * 1.5 + p.phase, Math.cos(timeSec * 1.7 + p.phase) * 0.6);
      quat.setFromEuler(euler);
      pos.set(wx, p.h, wz);
      m4.compose(pos, quat, scale);
      this.petalInstanced.setMatrixAt(i, m4);
    }
    this.petalInstanced.instanceMatrix.needsUpdate = true;

    // Dynamic accident hazard markers
    this.syncAccidentZones(timeSec, accidents);

    // Living Dogs, Cats, Pigeons & Insects across plazas, parks & water
    this.updateCityWildlife(dt, timeSec, camX, camZ, themeName, insideState);

    // Live Express Train gliding inside Chennai Central Station Platform 1
    if (this.interiorTrain) {
      const it = this.interiorTrain;
      // 18-second station cycle: arrive (0..5s) -> stop & board at Platform 1 (5..12s) -> depart (12..17s) -> reset (17..18s)
      const cyc = timeSec % 18;
      let trainCenter;
      if (cyc < 5) {
        const u = cyc / 5;
        const ease = 1 - Math.pow(1 - u, 3); // smooth braking into platform
        trainCenter = it.westPortalX - 110 + (it.platformCenterX - (it.westPortalX - 110)) * ease;
      } else if (cyc < 12) {
        trainCenter = it.platformCenterX;
      } else if (cyc < 17) {
        const u = (cyc - 12) / 5;
        const ease = u * u * u; // smooth departure acceleration
        trainCenter = it.platformCenterX + (it.eastPortalX + 130 - it.platformCenterX) * ease;
      } else {
        trainCenter = it.westPortalX - 140;
      }
      for (const car of it.cars) {
        const cxCar = trainCenter + car.offsetX;
        car.group.position.x = cxCar;
        car.group.visible = cxCar >= it.westClipX && cxCar <= it.eastClipX;
      }
    }

    // Rotate Airport ATC Surveillance Radar & Animate Live Jet Takeoff/Flyover/Landing
    if (this.atcRadar) {
      this.atcRadar.rotation.y = timeSec * 1.6;
    }
    if (this.airportPlane) {
      const cyc = timeSec % 32;
      const p = this.airportPlane;
      if (cyc < 10) {
        const u = cyc / 10;
        const accel = u * u;
        p.position.set(1500 + accel * 2900, 1.0 + Math.max(0, (u - 0.65) * 48), 5555);
        p.rotation.set(0, 0, u > 0.65 ? (u - 0.65) * 0.55 : 0);
      } else if (cyc < 19) {
        const u = (cyc - 10) / 9;
        p.position.set(4400 + u * 2200, 17 + u * 260, 5555 - Math.sin(u * Math.PI) * 140);
        p.rotation.set(0.05, 0.12, 0.22);
      } else if (cyc < 24) {
        const u = (cyc - 19) / 5;
        p.position.set(800 + u * 350, 220 - u * 110, 5555);
        p.rotation.set(0, 0, -0.1);
      } else {
        const u = (cyc - 24) / 8;
        const easeOut = 1 - Math.pow(1 - u, 2);
        p.position.set(1150 + easeOut * 350, Math.max(1.0, (1 - easeOut) * 110), 5555);
        p.rotation.set(0, 0, u < 0.85 ? -0.1 : 0);
      }
    }
  }

  buildStationInteriorDetails(g, b, layout, fl, flH, partH, wallMat, partWallMat, railMat, trimMat) {
    const baseY = layout.baseY;
    const cx = b.x + b.w * 0.5;
    const slateTileMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.12 });
    const safetyYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.35, roughness: 0.5 });
    const ballastMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95 });
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });
    const trackSteelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.2 });

    // Ground Floor: Checkered Concourse Granite Floor, Waiting Benches, Ticket Boards & LIVE Track 1 + Express Train!
    const tileW = 46;
    for (let tx = b.x + 28; tx < b.x + b.w - 42; tx += tileW) {
      for (let tz = b.y + 48; tz < b.y + b.h - 14; tz += 38) {
        if ((Math.floor(tx / tileW) + Math.floor(tz / 38)) % 2 === 0) {
          this.addBox(g, tx, baseY + 0.06, tz, 20, 0.12, 18, slateTileMat, false, true);
        }
      }
    }

    // Stainless Steel Waiting Benches in Main South Concourse
    const benchSeatMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.82, roughness: 0.25 });
    for (const bx of [b.x + 88, b.x + 150, b.x + b.w - 95]) {
      if (Math.abs(bx - layout.door.x) < 42) continue;
      const bz = b.y + b.h - 20;
      this.addBox(g, bx, baseY + 3.2, bz, 36, 1.4, 9, benchSeatMat, true, true);
      this.addBox(g, bx, baseY + 7.2, bz + 3.8, 36, 6.2, 1.4, benchSeatMat, true, false);
      this.addBox(g, bx - 14, baseY + 1.5, bz, 2, 3, 7, wallMat, false, true);
      this.addBox(g, bx + 14, baseY + 1.5, bz, 2, 3, 7, wallMat, false, true);
    }

    // Glowing LED Train Arrival / Departure Display Board in Main Concourse
    if (!this._depBoardTex) {
      const dc = document.createElement('canvas');
      dc.width = 256;
      dc.height = 96;
      const dctx = dc.getContext('2d');
      dctx.fillStyle = '#020617';
      dctx.fillRect(0, 0, 256, 96);
      dctx.strokeStyle = '#f59e0b';
      dctx.lineWidth = 4;
      dctx.strokeRect(2, 2, 252, 92);
      dctx.fillStyle = '#facc15';
      dctx.font = 'bold 14px monospace';
      dctx.fillText('CHENNAI CENTRAL • MAS', 14, 22);
      dctx.fillStyle = '#38bdf8';
      dctx.font = 'bold 12px monospace';
      dctx.fillText('12621 TAMIL NADU EXP  PF1  ARR', 14, 44);
      dctx.fillStyle = '#4ade80';
      dctx.fillText('20607 VANDE BHARAT    PF1  ON TIME', 14, 64);
      dctx.fillStyle = '#fb923c';
      dctx.fillText('12675 KOVAI EXPRESS   PF2  14:40', 14, 84);
      this._depBoardTex = this.engine.createTextureFromCanvas(dc, true);
    }
    const ledMat = new THREE.MeshStandardMaterial({
      map: this._depBoardTex,
      emissiveMap: this._depBoardTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.95
    });
    const boardZ = Math.round(b.y + 12 + (b.h - 24) * 0.56);
    this.addBox(g, cx, baseY + partH + 6.5, boardZ, 68, 12, 2.2, wallMat, false, false);
    this.addBox(g, cx, baseY + partH + 6.5, boardZ + 1.3, 64, 10, 0.5, ledMat, false, false);

    // Classic Yellow Indian Railways Platform Nameboard ("CHENNAI CENTRAL • சென்னை சென்ட்ரல்")
    if (!this._pfBoardTex) {
      const pc = document.createElement('canvas');
      pc.width = 256;
      pc.height = 64;
      const pctx = pc.getContext('2d');
      pctx.fillStyle = '#facc15';
      pctx.fillRect(0, 0, 256, 64);
      pctx.strokeStyle = '#0f172a';
      pctx.lineWidth = 4;
      pctx.strokeRect(3, 3, 250, 58);
      pctx.fillStyle = '#0f172a';
      pctx.font = 'bold 18px "Segoe UI", "Nirmala UI", sans-serif';
      pctx.textAlign = 'center';
      pctx.fillText('சென்னை சென்ட்ரல் • PF 1', 128, 28);
      pctx.font = 'bold 14px "Segoe UI", sans-serif';
      pctx.fillText('MGR CHENNAI CENTRAL', 128, 50);
      this._pfBoardTex = this.engine.createTextureFromCanvas(pc, true);
    }
    const pfMat = new THREE.MeshStandardMaterial({
      map: this._pfBoardTex,
      emissiveMap: this._pfBoardTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.45
    });
    const trackZ = b.y + 22;
    const trackLeftX = b.x + 16;
    const trackRightX = b.x + b.w - 46;
    const trackLen = trackRightX - trackLeftX;
    const trackMidX = (trackLeftX + trackRightX) * 0.5;

    // Platform 1 Yellow Safety Tactile Strip & Hanging Signboards
    this.addBox(g, trackMidX, baseY + 0.14, trackZ + 13.5, trackLen, 0.25, 3.0, safetyYellowMat, false, false);
    for (const sx of [trackLeftX + trackLen * 0.28, trackLeftX + trackLen * 0.72]) {
      this.addBox(g, sx, baseY + 25, trackZ + 14.5, 42, 9.5, 1.4, pfMat, false, false);
      this.addBox(g, sx - 16, baseY + 30.5, trackZ + 14.5, 1.0, 4, 1.0, railMat, false, false);
      this.addBox(g, sx + 16, baseY + 30.5, trackZ + 14.5, 1.0, 4, 1.0, railMat, false, false);
    }

    // Recessed Railway Track Ballast Bed, Wooden Cross-Ties & Twin Steel Rails
    this.addBox(g, trackMidX, baseY + 0.12, trackZ, trackLen, 0.25, 19, ballastMat, false, true);
    for (let rx = trackLeftX + 6; rx < trackRightX - 6; rx += 9) {
      this.addBox(g, rx, baseY + 0.35, trackZ, 2.4, 0.45, 13.5, sleeperMat, false, true);
    }
    this.addBox(g, trackMidX, baseY + 0.75, trackZ - 4.4, trackLen, 0.65, 1.1, trackSteelMat, false, false);
    this.addBox(g, trackMidX, baseY + 0.75, trackZ + 4.4, trackLen, 0.65, 1.1, trackSteelMat, false, false);

    // Overhead Electric Traction Catenary Gantry & Copper Contact Wire
    const catY = baseY + 26.5;
    this.addBox(g, trackMidX, catY, trackZ, trackLen, 0.35, 0.35, trackSteelMat, false, false);
    for (let gx = trackLeftX + 40; gx < trackRightX - 25; gx += 110) {
      this.addBox(g, gx, baseY + 13.5, trackZ - 9.5, 2.0, 27, 2.0, railMat, false, false);
      this.addBox(g, gx, catY + 1.2, trackZ, 2.0, 1.5, 21, railMat, false, false);
    }

    // Brick Railway Tunnel Portals at West & East ends of Platform 1
    for (const px of [trackLeftX + 6, trackRightX - 6]) {
      this.addBox(g, px, baseY + 13, trackZ - 11, 14, 26, 4, wallMat, true, true);
      this.addBox(g, px, baseY + 13, trackZ + 11, 14, 26, 4, wallMat, true, true);
      this.addBox(g, px, baseY + 24.5, trackZ, 14, 5, 26, wallMat, true, true);
      this.addBox(g, px, baseY + 27.2, trackZ, 15, 1.4, 27, partWallMat, false, false);
    }

    // Detailed 4-Car Vande Bharat / Chennai Express Passenger Train inside Platform 1!
    const coachBodyMat = new THREE.MeshPhysicalMaterial({ color: 0xf1f5f9, roughness: 0.22, clearcoat: 0.8 });
    const coachBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.32, metalness: 0.25 });
    const coachSaffronMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.35 });
    const coachWinMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.88 });
    const headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef9c3, emissiveIntensity: 2.2 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.35 });

    const cars = [];
    const carLen = 54;
    const carGap = 4;
    const numCars = 4;
    for (let c = 0; c < numCars; c++) {
      const cg = new THREE.Group();
      const isLeadLoco = c === numCars - 1;
      const isTailLoco = c === 0;
      cg.position.set(trackMidX, baseY + 1.0, trackZ);

      // Steel undercarriage & bogie wheelsets sitting directly on rails
      this.addBox(cg, 0, 1.8, 0, carLen - 2, 1.6, 10.6, wheelMat, true, false);
      for (const wx of [-17, -11, 11, 17]) {
        for (const wz of [-4.4, 4.4]) {
          const wMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 1.0, 10), trackSteelMat);
          wMesh.rotation.x = Math.PI / 2;
          wMesh.position.set(wx, 1.2, wz);
          cg.add(wMesh);
        }
      }

      // Sleek passenger coach body with Royal Blue & Saffron Express livery
      this.addBox(cg, 0, 8.6, 0, carLen, 12.2, 11.4, coachBodyMat, true, false);
      this.addBox(cg, 0, 5.2, 0, carLen + 0.3, 2.2, 11.6, coachBlueMat, false, false);
      this.addBox(cg, 0, 13.6, 0, carLen + 0.2, 1.6, 11.6, coachSaffronMat, false, false);

      // Glowing coach windows facing Platform 1 & opposite side
      for (let w = 0; w < 5; w++) {
        const wx = -18 + w * 9;
        this.addBox(cg, wx, 9.6, 5.8, 5.8, 4.4, 0.4, coachWinMat, false, false);
        this.addBox(cg, wx, 9.6, -5.8, 5.8, 4.4, 0.4, coachWinMat, false, false);
      }

      // Aerodynamic sloped nose & glowing twin headlights on leading cab
      if (isLeadLoco) {
        this.addBox(cg, carLen * 0.5 + 3.2, 6.2, 0, 7.5, 7.6, 10.8, coachBlueMat, true, false);
        this.addBox(cg, carLen * 0.5 + 1.8, 10.5, 0, 4.2, 4.4, 9.6, coachWinMat, false, false);
        this.addBox(cg, carLen * 0.5 + 7.1, 4.4, -3.1, 0.7, 1.8, 2.0, headlightMat, false, false);
        this.addBox(cg, carLen * 0.5 + 7.1, 4.4, 3.1, 0.7, 1.8, 2.0, headlightMat, false, false);
        // Roof Pantograph reaching up to overhead catenary
        this.addBox(cg, -6, 16.5, 0, 9, 3.6, 5.5, railMat, false, false);
        this.addBox(cg, -6, 18.8, 0, 2.0, 0.7, 8.5, trackSteelMat, false, false);
      } else if (isTailLoco) {
        this.addBox(cg, -carLen * 0.5 - 3.2, 6.2, 0, 7.5, 7.6, 10.8, coachBlueMat, true, false);
      }

      g.add(cg);
      const offsetX = (c - (numCars - 1) * 0.5) * (carLen + carGap);
      cars.push({ group: cg, offsetX });
    }

    this.interiorTrain = {
      cars,
      platformCenterX: trackMidX,
      westPortalX: trackLeftX + 12,
      eastPortalX: trackRightX - 12,
      westClipX: trackLeftX + 34,
      eastClipX: trackRightX - 34
    };

    // Floor 1 Upper Heritage Hallway Archways & Observation Balustrades (when climbing to Floor 1)
    if (fl >= 1) {
      const fy1 = baseY + flH;
      for (const sx of [b.x + 95, cx, b.x + b.w - 95]) {
        this.addBox(g, sx, fy1 + partH * 0.5, b.y + 12, 10, partH, 8, wallMat, true, true);
      }
    }
  }

  buildMapExtensions(root, sidewalkMat, grassMat, parkPathMat, asphaltMat) {
    // 1. Land Base Slabs for Extended Anna Nagar East & Southern Airport Zone (leaving Water Channels clear!)
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x526184, roughness: 0.78 });
    const addExtSlab = (x, y, w, h, mat) => {
      this.addBox(root, x + w * 0.5, 1.25, y + h * 0.5, w + 4, 2.5, h + 4, curbMat, false, true);
      this.addBox(root, x + w * 0.5, 1.33, y + h * 0.5, w, 2.5, h, mat, false, true);
    };
    addExtSlab(5760, 24, 1600, 641, sidewalkMat);
    addExtSlab(5760, 795, 1600, 1405, sidewalkMat);
    addExtSlab(5760, 2326, 1600, 1354, sidewalkMat);
    addExtSlab(5760, 3806, 1600, 754, sidewalkMat);
    addExtSlab(24, 4740, 1016, 1220, grassMat);
    addExtSlab(1150, 4740, 2270, 460, sidewalkMat);
    addExtSlab(3546, 4740, 1914, 460, sidewalkMat);
    addExtSlab(5540, 4740, 1820, 1220, grassMat);

    // 2. Buckingham Canal & Adyar River Shimmering Animated Water Channels + Embankments
    const riverWaterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0369a1,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.22,
      roughness: 0.08,
      metalness: 0.16,
      clearcoat: 1.0,
      normalMap: this.waterNormalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      transparent: true,
      opacity: 0.88
    });
    const bankMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.82 });
    for (const wc of WATER_CHANNELS) {
      const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(wc.w, wc.h), riverWaterMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(wc.x + wc.w * 0.5, -0.02, wc.y + wc.h * 0.5);
      rMesh.receiveShadow = true;
      root.add(rMesh);
      if (wc.w > wc.h) {
        this.addBox(root, wc.x + wc.w * 0.5, 1.2, wc.y, wc.w, 2.6, 8, bankMat, false, true);
        this.addBox(root, wc.x + wc.w * 0.5, 1.2, wc.y + wc.h, wc.w, 2.6, 8, bankMat, false, true);
      } else {
        this.addBox(root, wc.x, 1.2, wc.y + wc.h * 0.5, 8, 2.6, wc.h, bankMat, false, true);
        this.addBox(root, wc.x + wc.w, 1.2, wc.y + wc.h * 0.5, 8, 2.6, wc.h, bankMat, false, true);
      }
    }

    // 3. 6 Architectural 3D Bridges crossing Buckingham Canal & Adyar River
    const brDeckMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
    const brArchMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.35, clearcoat: 0.35 });
    const brSteelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.25 });
    const brGlowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 1.25 });
    this.glowMaterials.push({ mat: brGlowMat, base: 1.25, minDay: 0.2 });

    for (const br of BRIDGES) {
      const isH = br.orient === 'h';
      const span = isH ? br.w : br.h;
      const width = isH ? br.h : br.w;
      const cx = br.x + br.w * 0.5;
      const cz = br.y + br.h * 0.5;
      const segs = 12;

      const bg = new THREE.Group();
      bg.position.set(cx, 0, cz);
      if (!isH) bg.rotation.y = Math.PI / 2;

      for (let i = 0; i < segs; i++) {
        const t0 = i / segs;
        const t1 = (i + 1) / segs;
        const tm = (t0 + t1) * 0.5;
        const h0 = Math.sin(t0 * Math.PI) * br.deckHeight;
        const h1 = Math.sin(t1 * Math.PI) * br.deckHeight;
        const hm = (h0 + h1) * 0.5;
        const segLen = span / segs + 1.5;
        const pitch = Math.atan2(h1 - h0, span / segs);
        const segMesh = new THREE.Mesh(UNIT_BOX_GEO, brDeckMat);
        segMesh.scale.set(segLen, 3.2, width);
        segMesh.position.set(-span * 0.5 + tm * span, hm - 1.4, 0);
        segMesh.rotation.z = pitch;
        segMesh.receiveShadow = true;
        bg.add(segMesh);
        for (const gz of [-width * 0.48, width * 0.48]) {
          const rail = new THREE.Mesh(UNIT_BOX_GEO, brSteelMat);
          rail.scale.set(segLen, 4.2, 2.2);
          rail.position.set(-span * 0.5 + tm * span, hm + 2.2, gz);
          rail.rotation.z = pitch;
          bg.add(rail);
        }
      }

      for (const px of [-span * 0.28, span * 0.28]) {
        for (const pz of [-width * 0.42, width * 0.42]) {
          this.addBox(bg, px, -2, pz, 12, 16, 12, brArchMat, true, true);
        }
      }

      if (br.style === 'arch') {
        const archR = span * 0.36;
        for (const az of [-width * 0.47, width * 0.47]) {
          const arch = new THREE.Mesh(new THREE.TorusGeometry(archR, 3.2, 8, 20, Math.PI), brArchMat);
          arch.position.set(0, br.deckHeight * 0.65, az);
          bg.add(arch);
          const neonRib = new THREE.Mesh(new THREE.TorusGeometry(archR - 3.2, 0.9, 6, 18, Math.PI), brGlowMat);
          neonRib.position.set(0, br.deckHeight * 0.65, az);
          bg.add(neonRib);
        }
      } else if (br.style === 'cable') {
        for (const px of [-span * 0.22, span * 0.22]) {
          for (const pz of [-width * 0.48, width * 0.48]) {
            this.addBox(bg, px, 56, pz, 7, 112, 7, brArchMat, true, true);
            this.addBox(bg, px, 112, pz, 9, 4, 9, brGlowMat, false, false);
            for (const tx of [-64, -36, 36, 64]) {
              const dx = tx;
              const dy = -102;
              const cLen = Math.hypot(dx, dy);
              const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, cLen, 6), brSteelMat);
              cable.position.set(px + dx * 0.5, 58, pz);
              cable.rotation.z = Math.atan2(dx, dy);
              bg.add(cable);
            }
          }
          this.addBox(bg, px, 88, 0, 5, 6, width, brArchMat, true, false);
        }
      }
      root.add(bg);
    }

    // 4. Anna Arch Monument (அண்ணா வளைவு — Spanning over Anna Arch Parkway at x: 5906)
    const aaX = 5906;
    const aaZ = 730;
    const aaMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.35, clearcoat: 0.4 });
    const aaGoldMat = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, metalness: 0.78, roughness: 0.25 });
    const aaGroup = new THREE.Group();
    for (const pz of [639, 821]) {
      this.addBox(aaGroup, aaX, 16, pz, 34, 32, 40, aaMat, true, true);
      this.addBox(aaGroup, aaX, 33, pz, 38, 4, 44, aaGoldMat, false, false);
    }
    for (const ax of [aaX - 10, aaX + 10]) {
      const twinArch = new THREE.Mesh(new THREE.TorusGeometry(91, 5.2, 10, 28, Math.PI), aaMat);
      twinArch.rotation.y = Math.PI / 2;
      twinArch.position.set(ax, 28, aaZ);
      twinArch.castShadow = true;
      aaGroup.add(twinArch);
    }
    const aaSignTex = makeSignTexture(this.engine, { jp: 'அண்ணா வளைவு', label: 'ANNA ARCH GATEWAY', accent: '#f59e0b' });
    const aaSignMat = new THREE.MeshStandardMaterial({ map: aaSignTex, emissiveMap: aaSignTex, emissive: 0xffffff, emissiveIntensity: 0.9 });
    this.glowMaterials.push({ mat: aaSignMat, base: 0.9, minDay: 0.25 });
    this.addBox(aaGroup, aaX, 118, aaZ, 26, 22, 116, aaMat, true, false);
    this.addBox(aaGroup, aaX - 13.5, 118, aaZ, 0.8, 19, 108, aaSignMat, false, false);
    this.addBox(aaGroup, aaX + 13.5, 118, aaZ, 0.8, 19, 108, aaSignMat, false, false);
    const crownSpire = new THREE.Mesh(new THREE.ConeGeometry(8, 22, 8), aaGoldMat);
    crownSpire.position.set(aaX, 140, aaZ);
    aaGroup.add(crownSpire);
    root.add(aaGroup);

    // 5. Anna Nagar Tower & Lush Octagonal Tower Park (x: 6180..6720, y: 160..630)
    const tx = 6454, tz = 384;
    addExtSlab(6180, 160, 540, 470, grassMat);
    const radialDisc = new THREE.Mesh(new THREE.CylinderGeometry(165, 168, 2.9, 24), parkPathMat);
    radialDisc.position.set(tx, 1.8, tz);
    radialDisc.receiveShadow = true;
    root.add(radialDisc);

    const twMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });
    const twTealMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.38 });
    const twGlowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0x38bdf8, emissiveIntensity: 0.85 });
    this.glowMaterials.push({ mat: twGlowMat, base: 0.85, minDay: 0.2 });

    const twBase = new THREE.Mesh(new THREE.CylinderGeometry(36, 42, 14, 16), twMat);
    twBase.position.set(tx, 10, tz);
    twBase.castShadow = true;
    const twCore = new THREE.Mesh(new THREE.CylinderGeometry(14, 24, 165, 16), twMat);
    twCore.position.set(tx, 96, tz);
    twCore.castShadow = true;
    root.add(twBase, twCore);
    for (let h = 24; h <= 162; h += 16) {
      const rRing = new THREE.Mesh(new THREE.TorusGeometry(24 - (h - 24) * 0.055, 2.2, 8, 20), twTealMat);
      rRing.rotation.x = Math.PI / 2 + 0.14;
      rRing.rotation.y = h * 0.18;
      rRing.position.set(tx, h, tz);
      root.add(rRing);
    }
    const obsDeck = new THREE.Mesh(new THREE.CylinderGeometry(36, 20, 18, 20), twMat);
    obsDeck.position.set(tx, 184, tz);
    const obsGlass = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 12, 20), twGlowMat);
    obsGlass.position.set(tx, 198, tz);
    const obsCap = new THREE.Mesh(new THREE.ConeGeometry(38, 22, 12), twTealMat);
    obsCap.position.set(tx, 215, tz);
    root.add(obsDeck, obsGlass, obsCap);

    // 6. Chennai International Airport (Runway 07/25, Terminal, Aerobridges, ATC Tower, Hangar, Jets!)
    const tarmacMat = asphaltMat;
    const concreteApronMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 });
    const termGlassMat = new THREE.MeshPhysicalMaterial({ color: 0x7dd3fc, roughness: 0.08, metalness: 0.25, clearcoat: 1.0, transparent: true, opacity: 0.66 });
    const termRoofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.45, roughness: 0.35 });
    const rwWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    const rwBlueMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.6 });
    const rwAmberMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.3 });
    this.glowMaterials.push({ mat: rwBlueMat, base: 1.6, minDay: 0.25 }, { mat: rwAmberMat, base: 1.3, minDay: 0.25 });

    const apron = new THREE.Mesh(new THREE.PlaneGeometry(3950, 210), concreteApronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(3250, 0.04, 5305);
    apron.receiveShadow = true;
    const runway = new THREE.Mesh(new THREE.PlaneGeometry(3900, 300), tarmacMat);
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(3250, 0.06, 5560);
    runway.receiveShadow = true;
    root.add(apron, runway);

    const rwIm = new THREE.InstancedMesh(new THREE.PlaneGeometry(54, 7), rwWhiteMat, 38);
    const rwM = new THREE.Matrix4();
    const rwQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const rwS = new THREE.Vector3(1, 1, 1);
    const rwP = new THREE.Vector3();
    for (let i = 0; i < 38; i++) {
      rwP.set(1450 + i * 96, 0.14, 5560);
      rwM.compose(rwP, rwQ, rwS);
      rwIm.setMatrixAt(i, rwM);
    }
    rwIm.instanceMatrix.needsUpdate = true;
    root.add(rwIm);
    for (const endX of [1360, 5140]) {
      for (let kz = -110; kz <= 110; kz += 28) {
        this.addBox(root, endX, 0.16, 5560 + kz, 70, 0.2, 12, rwWhiteMat, false, false);
      }
    }
    for (let lx = 1360; lx <= 5140; lx += 220) {
      this.addBox(root, lx, 1.4, 5412, 4, 2.8, 4, rwBlueMat, false, false);
      this.addBox(root, lx, 1.4, 5708, 4, 2.8, 4, rwBlueMat, false, false);
    }

    const txMid = 3010, tzMid = 5055;
    this.addBox(root, txMid, 36, tzMid, 1180, 72, 230, termGlassMat, true, true);
    this.addBox(root, txMid, 4, tzMid, 1196, 8, 246, concreteApronMat, false, true);
    for (const wingX of [txMid - 300, txMid, txMid + 300]) {
      const wingRoof = new THREE.Mesh(new THREE.CylinderGeometry(165, 165, 380, 14, 1, false, 0, Math.PI), termRoofMat);
      wingRoof.rotation.z = Math.PI / 2;
      wingRoof.scale.set(0.32, 1, 0.92);
      wingRoof.position.set(wingX, 72, tzMid);
      wingRoof.castShadow = true;
      root.add(wingRoof);
    }
    const apSignTex = makeSignTexture(this.engine, { jp: 'சென்னை பன்னாட்டு விமான நிலையம்', label: 'CHENNAI INTERNATIONAL AIRPORT (MAA)', accent: '#38bdf8' });
    const apSignMat = new THREE.MeshStandardMaterial({ map: apSignTex, emissiveMap: apSignTex, emissive: 0xffffff, emissiveIntensity: 0.95 });
    this.glowMaterials.push({ mat: apSignMat, base: 0.95, minDay: 0.25 });
    this.addBox(root, txMid, 82, 4938, 360, 44, 6, apSignMat, false, false);
    this.addBox(root, txMid, 82, 5172, 360, 44, 6, apSignMat, false, false);

    for (const jx of [2715, 3010, 3335]) {
      this.addBox(root, jx, 26, 5212, 18, 14, 72, termRoofMat, true, false);
      this.addBox(root, jx, 13, 5240, 10, 26, 10, concreteApronMat, true, true);
    }

    const atcX = 3826, atcZ = 5046;
    const atcShaft = new THREE.Mesh(new THREE.CylinderGeometry(18, 30, 210, 14), twMat);
    atcShaft.position.set(atcX, 108, atcZ);
    atcShaft.castShadow = true;
    const atcCab = new THREE.Mesh(new THREE.CylinderGeometry(36, 22, 26, 14), termGlassMat);
    atcCab.position.set(atcX, 224, atcZ);
    const atcCap = new THREE.Mesh(new THREE.CylinderGeometry(38, 36, 8, 14), termRoofMat);
    atcCap.position.set(atcX, 240, atcZ);
    root.add(atcShaft, atcCab, atcCap);
    this.atcRadar = new THREE.Group();
    this.atcRadar.position.set(atcX, 254, atcZ);
    this.addBox(this.atcRadar, 0, -4, 0, 4, 12, 4, brSteelMat, false, false);
    this.addBox(this.atcRadar, 0, 4, 0, 26, 7, 3, rwAmberMat, false, false);
    root.add(this.atcRadar);

    this.addBox(root, 1960, 2, 5070, 420, 4, 160, concreteApronMat, false, true);
    const hgVault = new THREE.Mesh(new THREE.CylinderGeometry(100, 100, 420, 16, 1, false, 0, Math.PI), termRoofMat);
    hgVault.rotation.z = Math.PI / 2;
    hgVault.rotation.y = Math.PI / 2;
    hgVault.scale.set(1, 1, 0.72);
    hgVault.position.set(1960, 4, 5070);
    hgVault.castShadow = true;
    root.add(hgVault);

    const buildJetAirliner = () => {
      const jet = new THREE.Group();
      const fuseMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.22, clearcoat: 0.85 });
      const tailMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.32 });
      const wingMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.45, roughness: 0.35 });
      const engMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.3 });

      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 118, 16), fuseMat);
      fuse.rotation.z = Math.PI / 2;
      fuse.position.set(0, 18, 0);
      fuse.castShadow = true;
      const nose = new THREE.Mesh(new THREE.SphereGeometry(11, 14, 12), fuseMat);
      nose.scale.set(1.9, 1, 1);
      nose.position.set(58, 17, 0);
      const tailCone = new THREE.Mesh(new THREE.ConeGeometry(10.8, 28, 14), tailMat);
      tailCone.rotation.z = Math.PI / 2;
      tailCone.position.set(-68, 18, 0);
      const wingL = new THREE.Mesh(UNIT_BOX_GEO, wingMat);
      wingL.scale.set(28, 2.2, 62);
      wingL.position.set(-4, 15, -36);
      wingL.rotation.y = -0.34;
      const wingR = new THREE.Mesh(UNIT_BOX_GEO, wingMat);
      wingR.scale.set(28, 2.2, 62);
      wingR.position.set(-4, 15, 36);
      wingR.rotation.y = 0.34;
      const vFin = new THREE.Mesh(UNIT_BOX_GEO, tailMat);
      vFin.scale.set(22, 26, 2.6);
      vFin.position.set(-54, 34, 0);
      vFin.rotation.z = 0.28;
      jet.add(fuse, nose, tailCone, wingL, wingR, vFin);
      for (const ez of [-28, 28]) {
        const eng = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.4, 16, 12), engMat);
        eng.rotation.z = Math.PI / 2;
        eng.position.set(4, 11, ez);
        jet.add(eng);
      }
      this.addBox(jet, 42, 6, 0, 3, 12, 3, engMat, false, false);
      this.addBox(jet, -12, 6, -16, 3, 12, 3, engMat, false, false);
      this.addBox(jet, -12, 6, 16, 3, 12, 3, engMat, false, false);
      return jet;
    };

    for (const jx of [2715, 3335]) {
      const parked = buildJetAirliner();
      parked.position.set(jx, 0, 5310);
      parked.rotation.y = Math.PI / 2;
      root.add(parked);
    }
    this.airportPlane = buildJetAirliner();
    this.airportPlane.position.set(1500, 1, 5555);
    this.engine.dynamicWorldRoot.add(this.airportPlane);
  }

  buildSaravanaStoresInteriorDetails(g, b, layout, fl, flH, partH, wallMat, partWallMat, railMat, trimMat) {
    const bx = b.x;
    const by = b.y;
    const midX = bx + b.w * 0.5;
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.42, metalness: 0.85, roughness: 0.22 });
    const roseWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c2418, roughness: 0.52, metalness: 0.08 });
    const darkWalnutMat = new THREE.MeshStandardMaterial({ color: 0x3b1812, roughness: 0.58 });
    const marbleAccentMat = new THREE.MeshStandardMaterial({ color: 0xfdf7ee, roughness: 0.14, metalness: 0.12 });
    const glassShowcaseMat = new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.44, roughness: 0.06, clearcoat: 1.0 });
    const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.96, roughness: 0.08 });
    const ledWarmMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 1.3 });
    const ledCoolMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.0 });
    const posScreenMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 });
    const carpetRedMat = new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.86 });
    const carpetTealMat = new THREE.MeshStandardMaterial({ color: 0x115e59, roughness: 0.85 });
    const fabricSwatches = [0xdc2626, 0x059669, 0x2563eb, 0xd97706, 0x9333ea, 0xdb2777, 0x0d9488, 0xea580c]
      .map((hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.62 }));
    const mannequinSkinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.48 });

    const addOverheadSign = (fx, fy, fz, jp, label, accent = '#fbbf24', width = 66) => {
      const signTex = makeSignTexture(this.engine, { jp, label, accent });
      const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: new THREE.Color('#ffffff'), emissiveMap: signTex, emissiveIntensity: 0.72, roughness: 0.35 });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(width, 9.5), signMat);
      face.position.set(fx, fy + 25.5, fz);
      g.add(face);
      this.addBox(g, fx, fy + 25.5, fz - 0.8, width + 3, 10.6, 1.2, darkWalnutMat, false, false);
    };

    const addBillingCounter = (fx, fy, fz) => {
      this.addBox(g, fx, fy + 5.8, fz, 34, 11.6, 11, roseWoodMat, true, true);
      this.addBox(g, fx, fy + 11.9, fz, 36, 1.0, 12.2, marbleAccentMat, false, true);
      this.addBox(g, fx, fy + 3.2, fz + 5.7, 30, 1.2, 0.8, goldMat, false, false);
      for (const ox of [-9, 9]) {
        this.addBox(g, fx + ox, fy + 15.2, fz, 7.5, 5.2, 1.4, darkWalnutMat, false, false);
        this.addBox(g, fx + ox, fy + 15.3, fz + 0.8, 6.2, 4.0, 0.4, posScreenMat, false, false);
      }
      this.addBox(g, fx, fy + 13.8, fz - 1, 5.5, 3.2, 4.0, fabricSwatches[5], false, false);
    };

    const addMannequin = (fx, fy, fz, dressIdx, crown = false) => {
      this.addBox(g, fx, fy + 1.4, fz, 8, 2.8, 8, marbleAccentMat, true, true);
      this.addBox(g, fx, fy + 1.4, fz, 8.4, 0.8, 8.4, goldMat, false, false);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 8, 8), railMat);
      stand.position.set(fx, fy + 6.8, fz);
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.35, 8.2, 10), fabricSwatches[dressIdx % fabricSwatches.length]);
      torso.position.set(fx, fy + 13.8, fz);
      const skirt = new THREE.Mesh(new THREE.ConeGeometry(2.8, 7.5, 10), fabricSwatches[(dressIdx + 2) % fabricSwatches.length]);
      skirt.position.set(fx, fy + 8.5, fz);
      const head = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 10), mannequinSkinMat);
      head.position.set(fx, fy + 19.8, fz);
      g.add(stand, torso, skirt, head);
      if (crown) {
        const ti = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 1.2, 8), goldMat);
        ti.position.set(fx, fy + 21.4, fz);
        g.add(ti);
      }
    };

    // Ceiling cove LED runners on enclosed retail floors (0..3)
    for (let f = 0; f <= Math.min(3, fl); f++) {
      const fy = layout.baseY + f * flH;
      for (const lz of [by + 58, by + 114, by + 168]) {
        this.addBox(g, midX, fy + flH - 1.4, lz, b.w - 92, 0.7, 2.6, ledWarmMat, false, false);
      }
      // Subtle floor terrazzo border inlays keeping central walking aisles clear
      this.addBox(g, midX, fy + 0.14, by + b.h * 0.5, 44, 0.12, b.h - 32, f === 1 ? carpetRedMat : f === 2 ? carpetTealMat : marbleAccentMat, false, true);
    }

    // ---- 0F GROUND FLOOR: ENTRANCE, SECURITY, BASKETS, SAREES, FABRICS, STOCKROOM, BILLING ----
    if (fl >= 0) {
      const fy = layout.baseY;
      // Glass double-leaf main entry showcase & brass canopy trim inside door
      this.addBox(g, layout.door.x - 16, fy + 11, by + b.h - 4, 2.0, 22, 3.0, goldMat, false, false);
      this.addBox(g, layout.door.x + 16, fy + 11, by + b.h - 4, 2.0, 22, 3.0, goldMat, false, false);
      // Carpet welcome runner leading in from entrance
      this.addBox(g, layout.door.x, fy + 0.25, by + 164, 34, 0.18, 56, carpetRedMat, false, true);

      // Shopping Basket Collection Rack (bx + 136, by + 164)
      this.addBox(g, bx + 136, fy + 5.2, by + 164, 22, 10.4, 10, railMat, true, true);
      for (let i = 0; i < 4; i++) {
        this.addBox(g, bx + 130 + (i % 2) * 10, fy + 11 + Math.floor(i / 2) * 2.2, by + 164, 8, 2.2, 6, fabricSwatches[i + 4], false, false);
      }

      // Security Metal-Detector Arch & Bag Scanner Table (bx + 213, by + 164)
      this.addBox(g, bx + 206, fy + 11, by + 164, 2.0, 22, 8, railMat, true, true);
      this.addBox(g, bx + 220, fy + 11, by + 164, 2.0, 22, 8, railMat, true, true);
      this.addBox(g, bx + 213, fy + 22, by + 164, 16, 2.6, 8, ledCoolMat, false, false);

      // Saree Display Counters (bx + 112, by + 30) & Fabric Bolt Shelves (bx + 190, by + 30)
      this.addBox(g, bx + 112, fy + 5.5, by + 30, 32, 11, 11, roseWoodMat, true, true);
      this.addBox(g, bx + 112, fy + 11.4, by + 30, 34, 1.0, 12, goldMat, false, true);
      for (let i = 0; i < 5; i++) {
        this.addBox(g, bx + 100 + i * 6, fy + 12.6, by + 30, 4.8, 1.8, 7.5, fabricSwatches[i], false, true);
      }
      this.addBox(g, bx + 190, fy + 11, by + 28, 32, 22, 10, darkWalnutMat, true, true);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          this.addBox(g, bx + 179 + c * 7.2, fy + 7.5 + r * 7.5, by + 31.5, 5.4, 4.8, 4.0, fabricSwatches[(r * 4 + c) % fabricSwatches.length], false, false);
        }
      }

      // Staff-Only Storage Crates (bx + 266, by + 30)
      this.addBox(g, bx + 258, fy + 5.5, by + 30, 12, 11, 10, partWallMat, true, true);
      this.addBox(g, bx + 273, fy + 8.0, by + 30, 12, 16, 10, roseWoodMat, true, true);

      // Ground Floor Billing Counter (bx + 266, by + 114)
      addBillingCounter(bx + 266, fy, by + 114);
      addOverheadSign(bx + 150, fy, by + 88, 'வருக வருக • GROUND FLOOR', 'MAIN TEXTILE & SAREE SHOWROOM', '#fbbf24', 76);
      addOverheadSign(bx + 266, fy, by + 108, 'பில் கவுண்டர்', 'BILLING & CASHIER', '#f472b6', 50);
    }

    // ---- 1F FIRST FLOOR: KANCHIPURAM SILK SAREES, BRIDAL JEWELLERY & COSMETICS ----
    if (fl >= 1) {
      const fy = layout.baseY + flH;
      // Three silk showcase & bridal podium counters + temple jewellery glass display cases
      for (const [idx, sx] of [[0, bx + 92], [1, bx + 152]]) {
        this.addBox(g, sx, fy + 5.5, by + 30, 30, 11, 11, roseWoodMat, true, true);
        this.addBox(g, sx, fy + 11.4, by + 30, 32, 1.0, 12, goldMat, false, true);
        for (let i = 0; i < 4; i++) {
          this.addBox(g, sx - 10 + i * 6.6, fy + 12.6, by + 30, 5.0, 2.0, 7.0, fabricSwatches[(idx * 3 + i) % fabricSwatches.length], false, true);
        }
      }
      addMannequin(bx + 122, fy, by + 34, 0, true);
      addMannequin(bx + 180, fy, by + 34, 5, true);

      // Illuminated Glass Jewellery Showcase (bx + 210, by + 30) & Cosmetics Counter (bx + 258, by + 116)
      this.addBox(g, bx + 210, fy + 5.0, by + 30, 30, 10, 11, darkWalnutMat, true, true);
      this.addBox(g, bx + 210, fy + 13.0, by + 30, 29, 6.0, 10, glassShowcaseMat, false, true);
      for (let gIdx = -1; gIdx <= 1; gIdx++) {
        this.addBox(g, bx + 210 + gIdx * 8, fy + 11.0, by + 30, 4.2, 2.2, 4.2, goldMat, false, false);
      }
      this.addBox(g, bx + 258, fy + 5.2, by + 116, 28, 10.4, 11, marbleAccentMat, true, true);
      this.addBox(g, bx + 258, fy + 12.6, by + 116, 26, 4.4, 9.5, glassShowcaseMat, false, false);

      // 1F Silk Billing Counter (bx + 186, by + 146)
      addBillingCounter(bx + 186, fy, by + 146);
      addOverheadSign(bx + 122, fy, by + 16, 'காஞ்சிபுரம் பட்டுப் புடவைகள்', 'KANCHIPURAM & BRIDAL SILKS', '#fbbf24', 66);
      addOverheadSign(bx + 228, fy, by + 16, 'நகை & அழகுசாதனப் பிரிவு', 'TEMPLE JEWELLERY & COSMETICS', '#38bdf8', 68);
    }

    // ---- 2F SECOND FLOOR: MEN'S / WOMEN'S / KIDS APPAREL, FOOTWEAR & CHANGING MIRRORS ----
    if (fl >= 2) {
      const fy = layout.baseY + 2 * flH;
      const racks = [
        [bx + 88, 2],
        [bx + 150, 5],
        [bx + 212, 3],
        [bx + 266, 6]
      ];
      for (const [rx, cStart] of racks) {
        this.addBox(g, rx, fy + 4.8, by + 32, 30, 9.6, 11, darkWalnutMat, true, true);
        this.addBox(g, rx - 13, fy + 13, by + 32, 1.4, 15, 1.4, railMat, false, false);
        this.addBox(g, rx + 13, fy + 13, by + 32, 1.4, 15, 1.4, railMat, false, false);
        this.addBox(g, rx, fy + 20, by + 32, 27, 1.2, 1.4, railMat, false, false);
        for (let i = 0; i < 5; i++) {
          this.addBox(g, rx - 9 + i * 4.5, fy + 15.2, by + 32, 2.2, 7.6, 5.2, fabricSwatches[(cStart + i) % fabricSwatches.length], false, true);
        }
      }
      addMannequin(bx + 118, fy, by + 36, 2, false);
      addMannequin(bx + 182, fy, by + 36, 6, false);

      // Changing Room Stalls & Reflective Chrome Trial Mirrors (bx + 102, by + 144)
      for (const mx of [bx + 88, bx + 102, bx + 116]) {
        this.addBox(g, mx, fy + 11, by + 138, 1.6, 22, 12, roseWoodMat, true, true);
      }
      this.addBox(g, bx + 102, fy + 11, by + 133, 30, 22, 2.0, darkWalnutMat, true, true);
      this.addBox(g, bx + 95, fy + 12, by + 144, 7.5, 16, 0.8, mirrorMat, false, false);
      this.addBox(g, bx + 109, fy + 12, by + 144, 7.5, 16, 0.8, mirrorMat, false, false);

      addBillingCounter(bx + 246, fy, by + 140);
      addOverheadSign(bx + 120, fy, by + 16, 'ஆண்கள் & பெண்கள் ஆடையகம்', "MEN'S & WOMEN'S FASHION", '#f472b6', 68);
      addOverheadSign(bx + 240, fy, by + 16, 'குழந்தைகள் & காலணிகள்', 'KIDS • FOOTWEAR • HANDBAGS', '#34d399', 68);
    }

    // ---- 3F THIRD FLOOR: KITCHEN APPLIANCES, DECOR, SMART TVS & FURNITURE ----
    if (fl >= 3) {
      const fy = layout.baseY + 3 * flH;
      // Kitchen Appliances & Cookware Counter (bx + 92, by + 32)
      this.addBox(g, bx + 92, fy + 5.5, by + 32, 30, 11, 10, marbleAccentMat, true, true);
      for (const kx of [-8, 0, 8]) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.4, 4.4, 12), railMat);
        pot.position.set(bx + 92 + kx, fy + 13.4, by + 32);
        g.add(pot);
      }
      // Home Decor & Brass Lamps (bx + 154, by + 32)
      this.addBox(g, bx + 154, fy + 5.5, by + 32, 30, 11, 10, roseWoodMat, true, true);
      for (const dx of [-8, 0, 8]) {
        const shade = new THREE.Mesh(new THREE.ConeGeometry(3.0, 4.2, 10), ledWarmMat);
        shade.position.set(bx + 154 + dx, fy + 15.6, by + 32);
        const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.3, 3.6, 8), goldMat);
        lampBase.position.set(bx + 154 + dx, fy + 12.4, by + 32);
        g.add(shade, lampBase);
      }
      // Smart TVs & Electronics Wall (bx + 216, by + 32)
      this.addBox(g, bx + 216, fy + 5.5, by + 32, 32, 11, 10, darkWalnutMat, true, true);
      for (const tx of [-9, 9]) {
        this.addBox(g, bx + 216 + tx, fy + 17.5, by + 29, 13, 8.2, 1.2, darkWalnutMat, false, false);
        this.addBox(g, bx + 216 + tx, fy + 17.5, by + 29.8, 11.4, 6.8, 0.5, posScreenMat, false, false);
      }
      // Furniture & Bedding Podium (bx + 266, by + 32)
      this.addBox(g, bx + 266, fy + 4.0, by + 32, 30, 8, 12, marbleAccentMat, true, true);
      this.addBox(g, bx + 266, fy + 8.8, by + 32, 24, 2.2, 9.5, fabricSwatches[6], false, true);
      this.addBox(g, bx + 258, fy + 10.6, by + 32, 4.5, 1.8, 7.5, fabricSwatches[7], false, false);

      addBillingCounter(bx + 246, fy, by + 140);
      addOverheadSign(bx + 122, fy, by + 16, 'சமையல் & வீட்டு அலங்காரம்', 'KITCHENWARE & HOME DECOR', '#fbbf24', 66);
      addOverheadSign(bx + 240, fy, by + 16, 'மின்னணு & பர்னிச்சர்', 'ELECTRONICS & FURNITURE', '#38bdf8', 66);
    }

    // ---- 4F ROOFTOP: SARAVANA TERRACE TIFFIN & RESTAURANT LOUNGE ----
    if (fl >= 4) {
      const fy = layout.baseY + 4 * flH;
      // Rooftop South Indian Tiffin & Biryani Kitchen Counter (bx + 116, by + 32)
      this.addBox(g, bx + 116, fy + 5.8, by + 32, 46, 11.6, 11, roseWoodMat, true, true);
      this.addBox(g, bx + 116, fy + 12.0, by + 32, 48, 1.0, 12.2, railMat, false, true);
      this.addBox(g, bx + 116, fy + 22, by + 27, 46, 8, 2, darkWalnutMat, false, false);
      for (const px of [-14, -4, 6, 15]) {
        const vessel = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.7, 4.2, 12), px === 15 ? goldMat : railMat);
        vessel.position.set(bx + 116 + px, fy + 14.5, by + 32);
        g.add(vessel);
      }

      // Three Terrace Dining Tables + Overhead Warm String Pergolas (aligned to dining colliders)
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.5 });
      const potMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.72 });
      const foilageMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
      for (const tx of [bx + 106, bx + 178, bx + 248]) {
        this.addBox(g, tx, fy + 4.8, by + 108, 18, 9.6, 12, roseWoodMat, true, true);
        this.addBox(g, tx, fy + 9.9, by + 108, 19.5, 0.8, 13.5, marbleAccentMat, false, true);
        // Banana leaf meals + brass water tumblers
        this.addBox(g, tx - 4.5, fy + 10.5, by + 108, 5.2, 0.3, 3.6, leafMat, false, false);
        this.addBox(g, tx + 4.5, fy + 10.5, by + 108, 5.2, 0.3, 3.6, leafMat, false, false);
        const centerLantern = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 2.8, 8), ledWarmMat);
        centerLantern.position.set(tx, fy + 11.7, by + 108);
        g.add(centerLantern);
      }

      // Decorative Terrace String-Light Pergola Beams & Potted Planters
      for (const px of [bx + 92, bx + 262]) {
        this.addBox(g, px, fy + 14, by + 94, 1.8, 28, 1.8, darkWalnutMat, false, false);
        this.addBox(g, px, fy + 14, by + 136, 1.8, 28, 1.8, darkWalnutMat, false, false);
      }
      this.addBox(g, midX, fy + 27.5, by + 94, 174, 1.6, 2.0, darkWalnutMat, false, false);
      this.addBox(g, midX, fy + 27.5, by + 136, 174, 1.6, 2.0, darkWalnutMat, false, false);
      for (let bxGlow = bx + 104; bxGlow <= bx + 250; bxGlow += 24) {
        const bulb1 = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 8), ledWarmMat);
        bulb1.position.set(bxGlow, fy + 26.2, by + 94);
        const bulb2 = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 8), ledWarmMat);
        bulb2.position.set(bxGlow, fy + 26.2, by + 136);
        g.add(bulb1, bulb2);
      }
      for (const plx of [bx + 68, bx + 288]) {
        this.addBox(g, plx, fy + 4.5, by + 186, 10, 9, 10, potMat, false, true);
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(6.2, 1), foilageMat);
        bush.position.set(plx, fy + 11.5, by + 186);
        g.add(bush);
      }

      addOverheadSign(midX, fy, by + 18, 'சரவணா மொட்டை மாடி உணவகம்', 'SARAVANA TERRACE RESTAURANT & LOUNGE', '#fbbf24', 86);
    }
  }

  buildCityWildlife(root) {
    const dyn = this.engine.dynamicWorldRoot || root;
    const isSpotClear = (wx, wz) => {
      for (const b of BUILDINGS) {
        if (wx >= b.x - 10 && wx <= b.x + b.w + 10 && wz >= b.y - 10 && wz <= b.y + b.h + 10) return false;
      }
      return true;
    };

    const aoGeo = new THREE.CircleGeometry(6.5, 10);
    const aoMat = new THREE.MeshBasicMaterial({ color: 0x040711, transparent: true, opacity: 0.36, depthWrite: false });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.2 });
    const pinkNoseMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.35 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });

    const dogVariants = [
      { coat: 0xd97706, belly: 0xfef3c7, ear: 0x78350f, collar: 0xef4444 },
      { coat: 0xf5e6c8, belly: 0xffffff, ear: 0xb45309, collar: 0x38bdf8 },
      { coat: 0x92400e, belly: 0xfde68a, ear: 0x451a03, collar: 0xf472b6 },
      { coat: 0x1e293b, belly: 0xd97706, ear: 0x0f172a, collar: 0x22c55e }
    ];

    const createQuadruped = (kind, palette) => {
      const grp = new THREE.Group();
      const shadow = new THREE.Mesh(aoGeo, aoMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.18;
      if (kind === 'cat') shadow.scale.setScalar(0.75);
      grp.add(shadow);

      const coatMat = new THREE.MeshStandardMaterial({ color: palette.coat, roughness: 0.72 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: palette.belly, roughness: 0.76 });
      const earMat = new THREE.MeshStandardMaterial({ color: palette.ear, roughness: 0.68 });
      const bodyPivot = new THREE.Group();
      grp.add(bodyPivot);

      const isDog = kind === 'dog';
      const torsoW = isDog ? 6.6 : 4.8;
      const torsoH = isDog ? 5.2 : 4.2;
      const torsoL = isDog ? 12.0 : 10.6;
      const legH = isDog ? 5.2 : 4.2;
      const bodyBaseY = legH + torsoH * 0.5;

      // Voxel-crafted torso & belly stripe
      this.addBox(bodyPivot, 0, bodyBaseY, 0, torsoW, torsoH, torsoL, coatMat, true, true);
      this.addBox(bodyPivot, 0, bodyBaseY - torsoH * 0.34, 0, torsoW * 0.76, torsoH * 0.36, torsoL * 0.86, bellyMat, false, false);

      if (isDog) {
        const colMat = new THREE.MeshStandardMaterial({ color: palette.collar, roughness: 0.4 });
        this.addBox(bodyPivot, 0, bodyBaseY + 0.5, torsoL * 0.38, torsoW + 0.7, torsoH + 0.5, 1.5, colMat, false, false);
      }

      // Head pivot at neck
      const headPivot = new THREE.Group();
      headPivot.position.set(0, bodyBaseY + torsoH * 0.42, torsoL * 0.46);
      bodyPivot.add(headPivot);

      const headS = isDog ? 5.4 : 4.6;
      this.addBox(headPivot, 0, headS * 0.35, headS * 0.25, headS, headS * 0.9, headS * 0.95, coatMat, true, true);
      if (isDog) {
        this.addBox(headPivot, 0, headS * 0.14, headS * 0.78, 3.2, 2.4, 2.8, bellyMat, false, false);
        this.addBox(headPivot, 0, headS * 0.28, headS * 1.06, 1.4, 1.0, 0.8, noseMat, false, false);
        for (const sx of [-1, 1]) {
          this.addBox(headPivot, sx * (headS * 0.52), headS * 0.34, headS * 0.1, 1.1, 3.2, 1.8, earMat, false, false);
          this.addBox(headPivot, sx * 1.45, headS * 0.48, headS * 0.72, 0.8, 0.9, 0.4, eyeMat, false, false);
        }
      } else {
        // Cat triangular pointed ears & sleek whiskers nose
        this.addBox(headPivot, 0, headS * 0.16, headS * 0.72, 2.4, 1.5, 1.4, bellyMat, false, false);
        this.addBox(headPivot, 0, headS * 0.24, headS * 0.86, 0.9, 0.65, 0.5, pinkNoseMat, false, false);
        for (const sx of [-1, 1]) {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.4, 4), earMat);
          ear.position.set(sx * 1.55, headS * 0.92, headS * 0.15);
          ear.rotation.y = Math.PI / 4;
          ear.rotation.z = -sx * 0.15;
          headPivot.add(ear);
          this.addBox(headPivot, sx * 1.2, headS * 0.44, headS * 0.72, 0.8, 0.75, 0.35, eyeMat, false, false);
        }
      }

      // Tail pivot
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, bodyBaseY + torsoH * 0.25, -torsoL * 0.48);
      bodyPivot.add(tailPivot);
      if (isDog) {
        const tailSeg = this.addBox(tailPivot, 0, 1.8, -1.6, 1.4, 4.2, 1.4, coatMat, false, false);
        tailSeg.rotation.x = -0.55;
      } else {
        const tailLow = this.addBox(tailPivot, 0, 2.2, -1.2, 1.0, 4.6, 1.0, coatMat, false, false);
        tailLow.rotation.x = -0.35;
        const tailTip = this.addBox(tailPivot, 0, 5.1, -2.0, 0.9, 3.2, 0.9, bellyMat, false, false);
        tailTip.rotation.x = 0.28;
      }

      // 4 shoulder/hip-pivoted voxel legs
      const makeLeg = (lx, lz) => {
        const lp = new THREE.Group();
        lp.position.set(lx, legH, lz);
        const legMesh = this.addBox(lp, 0, -legH * 0.5, 0, isDog ? 1.7 : 1.25, legH, isDog ? 1.7 : 1.25, coatMat, true, false);
        this.addBox(lp, 0, -legH + 0.55, 0.2, isDog ? 1.75 : 1.3, 1.1, isDog ? 2.0 : 1.5, bellyMat, false, false);
        legMesh.castShadow = false;
        grp.add(lp);
        return lp;
      };
      const legs = {
        fl: makeLeg(torsoW * 0.34, torsoL * 0.34),
        fr: makeLeg(-torsoW * 0.34, torsoL * 0.34),
        bl: makeLeg(torsoW * 0.34, -torsoL * 0.34),
        br: makeLeg(-torsoW * 0.34, -torsoL * 0.34)
      };

      dyn.add(grp);
      return { grp, bodyPivot, headPivot, tailPivot, legs, bodyBaseY };
    };

    // 1. Place 12 Friendly Dogs across Plazas, Parks, Central Crossing & Residential Sidewalks
    const dogRoutes = [
      { cx: 295, cz: 312, rx: 68, rz: 16, speed: 0.52, sitter: false },
      { cx: 745, cz: 306, rx: 48, rz: 12, speed: 0.48, sitter: true },
      { cx: 905, cz: 318, rx: 52, rz: 14, speed: 0.55, sitter: false },
      { cx: 430, cz: 1185, rx: 85, rz: 32, speed: 0.58, sitter: false },
      { cx: 315, cz: 1165, rx: 45, rz: 20, speed: 0.52, sitter: false },
      { cx: 615, cz: 1255, rx: 62, rz: 36, speed: 0.50, sitter: false },
      { cx: 590, cz: 940, rx: 54, rz: 28, speed: 0.44, sitter: true },
      { cx: 1350, cz: 332, rx: 85, rz: 24, speed: 0.52, sitter: false },
      { cx: 1680, cz: 615, rx: 72, rz: 18, speed: 0.48, sitter: false },
      { cx: 1245, cz: 865, rx: 64, rz: 20, speed: 0.54, sitter: false },
      { cx: 1625, cz: 865, rx: 74, rz: 22, speed: 0.50, sitter: false },
      { cx: 6365, cz: 345, rx: 95, rz: 48, speed: 0.56, sitter: false },
      { cx: 6540, cz: 465, rx: 75, rz: 42, speed: 0.46, sitter: true }
    ];
    dogRoutes.forEach((rt, idx) => {
      if (!isSpotClear(rt.cx, rt.cz)) return;
      const rig = createQuadruped('dog', dogVariants[idx % dogVariants.length]);
      this.wildlifeDogs.push({ ...rig, ...rt, phase: idx * 1.37, prevX: rt.cx, prevZ: rt.cz, sitBlend: rt.sitter ? 1 : 0 });
    });

    // 2. Place 12 Sleek Cats along Temple Courtyard, Shop Sidewalks, Alleys & Park
    const catVariants = [
      { coat: 0xea580c, belly: 0xffedd5, ear: 0xc2410c },
      { coat: 0x0f172a, belly: 0xf8fafc, ear: 0x1e293b },
      { coat: 0xfef3c7, belly: 0xffffff, ear: 0x92400e },
      { coat: 0x64748b, belly: 0xe2e8f0, ear: 0x334155 }
    ];
    const catRoutes = [
      { cx: 145, cz: 302, rx: 28, rz: 10, speed: 0.38, loaf: true },
      { cx: 622, cz: 298, rx: 32, rz: 10, speed: 0.42, loaf: false },
      { cx: 995, cz: 295, rx: 30, rz: 12, speed: 0.40, loaf: true },
      { cx: 340, cz: 1095, rx: 45, rz: 16, speed: 0.44, loaf: false },
      { cx: 385, cz: 1125, rx: 32, rz: 14, speed: 0.42, loaf: false },
      { cx: 525, cz: 1065, rx: 42, rz: 18, speed: 0.36, loaf: true },
      { cx: 1215, cz: 330, rx: 44, rz: 14, speed: 0.45, loaf: false },
      { cx: 1525, cz: 330, rx: 52, rz: 16, speed: 0.39, loaf: false },
      { cx: 1820, cz: 615, rx: 48, rz: 14, speed: 0.41, loaf: true },
      { cx: 1425, cz: 865, rx: 46, rz: 14, speed: 0.43, loaf: false },
      { cx: 1920, cz: 865, rx: 40, rz: 16, speed: 0.37, loaf: true },
      { cx: 895, cz: 965, rx: 32, rz: 14, speed: 0.44, loaf: false },
      { cx: 485, cz: 1255, rx: 28, rz: 16, speed: 0.38, loaf: true },
      { cx: 6320, cz: 520, rx: 55, rz: 28, speed: 0.42, loaf: false },
      { cx: 6450, cz: 265, rx: 40, rz: 18, speed: 0.35, loaf: true }
    ];
    catRoutes.forEach((rt, idx) => {
      if (!isSpotClear(rt.cx, rt.cz)) return;
      const rig = createQuadruped('cat', catVariants[idx % catVariants.length]);
      this.wildlifeCats.push({ ...rig, ...rt, phase: idx * 1.91, prevX: rt.cx, prevZ: rt.cz });
    });

    // 3. Build 26 City Pigeons & Temple Doves (Walk/Peck + Reactive Flight Flocks)
    const pigeonBodyMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72 });
    const pigeonWingMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.68 });
    const pigeonNeckMat = new THREE.MeshStandardMaterial({ color: 0x14b8a6, metalness: 0.35, roughness: 0.4 });
    const doveMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    const pigeonFlocks = [
      { cx: 260, cz: 314, count: 6 },
      { cx: 455, cz: 314, count: 4 },
      { cx: 810, cz: 312, count: 6 },
      { cx: 635, cz: 970, count: 5 },
      { cx: 910, cz: 965, count: 5 },
      { cx: 380, cz: 1165, count: 5 },
      { cx: 6390, cz: 390, count: 5 }
    ];
    let pIdx = 0;
    for (const flock of pigeonFlocks) {
      for (let i = 0; i < flock.count; i++) {
        const homeX = flock.cx + Math.cos(i * 1.45) * (18 + (i % 3) * 14);
        const homeZ = flock.cz + Math.sin(i * 1.75) * (12 + (i % 2) * 10);
        if (!isSpotClear(homeX, homeZ)) continue;

        const isDove = pIdx % 4 === 0;
        const pGrp = new THREE.Group();
        pGrp.scale.setScalar(1.48);
        const shadow = new THREE.Mesh(aoGeo, aoMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.scale.setScalar(0.38);
        shadow.position.y = 0.14;
        pGrp.add(shadow);

        const bodyPivot = new THREE.Group();
        pGrp.add(bodyPivot);
        const bMat = isDove ? doveMat : pigeonBodyMat;
        const wMat = isDove ? doveMat : pigeonWingMat;
        this.addBox(bodyPivot, 0, 2.5, 0, 2.5, 2.3, 4.2, bMat, true, false);
        this.addBox(bodyPivot, 0, 3.0, -2.5, 1.8, 0.6, 2.0, wMat, false, false);
        if (!isDove) {
          this.addBox(bodyPivot, 0, 3.6, 1.35, 2.2, 1.0, 1.4, pigeonNeckMat, false, false);
        }

        const headPivot = new THREE.Group();
        headPivot.position.set(0, 3.8, 1.7);
        bodyPivot.add(headPivot);
        this.addBox(headPivot, 0, 0.7, 0.25, 1.7, 1.6, 1.7, bMat, false, false);
        this.addBox(headPivot, 0, 0.6, 1.45, 0.55, 0.45, 1.1, beakMat, false, false);

        const leftWing = new THREE.Group();
        leftWing.position.set(1.3, 3.2, 0.2);
        this.addBox(leftWing, 1.5, 0, -0.3, 3.0, 0.35, 2.8, wMat, false, false);
        bodyPivot.add(leftWing);

        const rightWing = new THREE.Group();
        rightWing.position.set(-1.3, 3.2, 0.2);
        this.addBox(rightWing, -1.5, 0, -0.3, 3.0, 0.35, 2.8, wMat, false, false);
        bodyPivot.add(rightWing);

        dyn.add(pGrp);
        this.wildlifePigeons.push({
          grp: pGrp,
          shadow,
          bodyPivot,
          headPivot,
          leftWing,
          rightWing,
          homeX,
          homeZ,
          x: homeX,
          z: homeZ,
          flyHeight: 0,
          flyUntil: 0,
          peckTimer: 1.5 + (pIdx % 5) * 0.7,
          phase: pIdx * 1.13
        });
        pIdx++;
      }
    }

    // 4. Insects: 24 Vivid Butterflies, 14 Iridescent Dragonflies over Water & 32 Fireflies
    const bflyColors = [0xfacc15, 0xf97316, 0x38bdf8, 0xf472b6, 0xa855f7];
    const bflyMats = bflyColors.map((hex) =>
      new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.72, side: THREE.DoubleSide, roughness: 0.3 })
    );
    const wingPlaneGeo = new THREE.PlaneGeometry(3.2, 2.5);
    const bflySpots = [
      [340, 1120], [560, 1220], [620, 960], [760, 955], [900, 960],
      [720, 1060], [920, 1280], [280, 305], [760, 305], [1350, 330],
      [1680, 615], [6360, 360], [6520, 440], [6410, 260], [450, 1290],
      [640, 1340], [1260, 860], [1580, 860], [6290, 470], [6600, 320],
      [220, 315], [910, 325], [840, 995], [685, 995]
    ];
    bflySpots.forEach(([bx, bz], i) => {
      const grp = new THREE.Group();
      const mat = bflyMats[i % bflyMats.length];
      const lw = new THREE.Group();
      const lwMesh = new THREE.Mesh(wingPlaneGeo, mat);
      lwMesh.rotation.x = -Math.PI / 2;
      lwMesh.position.x = 1.6;
      lw.add(lwMesh);
      const rw = new THREE.Group();
      const rwMesh = new THREE.Mesh(wingPlaneGeo, mat);
      rwMesh.rotation.x = -Math.PI / 2;
      rwMesh.position.x = -1.6;
      rw.add(rwMesh);
      grp.add(lw, rw);
      dyn.add(grp);
      this.wildlifeInsects.push({ kind: 'butterfly', grp, lw, rw, cx: bx, cz: bz, phase: i * 1.42 });
    });

    const dfBodyMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x22d3ee, emissiveIntensity: 0.65, metalness: 0.5 });
    const dfWingMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.78, side: THREE.DoubleSide });
    const dfWingGeo = new THREE.PlaneGeometry(3.8, 0.95);
    const dfSpots = [
      [700, 1090], [790, 1130], [870, 1085], [740, 1180], [840, 1185], [910, 1140],
      [600, 4690], [1150, 4700], [1800, 4680], [2350, 4710], [2950, 4690], [3600, 4700],
      [755, 1060], [815, 1150]
    ];
    dfSpots.forEach(([dx, dz], i) => {
      const grp = new THREE.Group();
      this.addBox(grp, 0, 0, 0, 0.75, 0.75, 6.0, dfBodyMat, false, false);
      const lw = new THREE.Group();
      lw.position.set(0, 0.45, 0.5);
      const lwMesh = new THREE.Mesh(dfWingGeo, dfWingMat);
      lwMesh.rotation.x = -Math.PI / 2;
      lwMesh.position.x = 1.9;
      lw.add(lwMesh);
      const rw = new THREE.Group();
      rw.position.set(0, 0.45, 0.5);
      const rwMesh = new THREE.Mesh(dfWingGeo, dfWingMat);
      rwMesh.rotation.x = -Math.PI / 2;
      rwMesh.position.x = -1.9;
      rw.add(rwMesh);
      grp.add(lw, rw);
      dyn.add(grp);
      this.wildlifeInsects.push({ kind: 'dragonfly', grp, lw, rw, cx: dx, cz: dz, phase: i * 1.83 });
    });

    const ffGeo = new THREE.SphereGeometry(1.15, 8, 8);
    this.fireflySharedMat = new THREE.MeshBasicMaterial({ color: 0xd9f99d, transparent: true, opacity: 0.9 });
    const ffSpots = [
      [330, 1140], [490, 1220], [630, 960], [740, 975], [845, 975], [925, 980],
      [660, 1280], [760, 1130], [860, 1260], [210, 315], [440, 315], [760, 310],
      [930, 320], [1260, 860], [1560, 860], [1350, 340], [1680, 620], [6340, 350],
      [6480, 420], [6560, 300], [6290, 510], [900, 4680], [1400, 4700], [2100, 4685],
      [2750, 4695], [520, 1360], [790, 990], [410, 960], [1840, 865], [1490, 330],
      [6420, 540], [580, 1020]
    ];
    ffSpots.forEach(([fx, fz], i) => {
      const m = new THREE.Mesh(ffGeo, this.fireflySharedMat);
      dyn.add(m);
      this.wildlifeInsects.push({ kind: 'firefly', grp: m, cx: fx, cz: fz, phase: i * 1.19 });
    });
  }

  updateCityWildlife(dt, timeSec, camX, camZ, themeName, insideState) {
    const insideOpaqueFloor = Boolean(insideState && insideState.buildingId && (insideState.floor || 0) < 4);

    // Animate Dogs
    for (const d of this.wildlifeDogs) {
      const dist = Math.hypot(d.cx - camX, d.cz - camZ);
      if (insideOpaqueFloor || dist > 1050) {
        d.grp.visible = false;
        continue;
      }
      d.grp.visible = true;

      const tCycle = (timeSec * 0.42 + d.phase) % 9.0;
      const isSittingPause = d.sitter || tCycle > 6.6;
      d.sitBlend += ((isSittingPause ? 1 : 0) - d.sitBlend) * Math.min(1, dt * 6);

      if (!isSittingPause) {
        const ang = timeSec * d.speed + d.phase;
        const nx = d.cx + Math.cos(ang) * d.rx;
        const nz = d.cz + Math.sin(ang * 1.2) * d.rz;
        const vx = nx - d.prevX;
        const vz = nz - d.prevZ;
        if (Math.hypot(vx, vz) > 0.01) {
          d.grp.rotation.y = Math.atan2(vx, vz);
        }
        d.prevX = nx;
        d.prevZ = nz;
        const gy = getGroundHeight(nx, nz);
        const hop = Math.abs(Math.sin(timeSec * 10.5 + d.phase)) * 0.65;
        d.grp.position.set(nx, gy, nz);
        d.bodyPivot.position.y = hop;
        d.bodyPivot.rotation.x = 0;

        // Crisp Minecraft-style 4-legged diagonal trot
        const trot = Math.sin(timeSec * 10.5 + d.phase) * 0.65;
        d.legs.fl.rotation.x = trot;
        d.legs.br.rotation.x = trot;
        d.legs.fr.rotation.x = -trot;
        d.legs.bl.rotation.x = -trot;
      } else {
        const gy = getGroundHeight(d.prevX, d.prevZ);
        d.grp.position.set(d.prevX, gy, d.prevZ);
        d.bodyPivot.position.y = -d.sitBlend * 1.1;
        d.bodyPivot.rotation.x = -d.sitBlend * 0.34;
        d.legs.fl.rotation.x = 0;
        d.legs.fr.rotation.x = 0;
        d.legs.bl.rotation.x = d.sitBlend * 0.85;
        d.legs.br.rotation.x = d.sitBlend * 0.85;
      }

      // Friendly head curiosity + excited wag when camera/player is nearby!
      const nearBonus = dist < 130 ? 2.2 : 1.0;
      d.tailPivot.rotation.z = Math.sin(timeSec * 12.0 * nearBonus + d.phase) * 0.62;
      d.headPivot.rotation.y = Math.sin(timeSec * 1.8 + d.phase) * 0.28;
      d.headPivot.rotation.z = Math.sin(timeSec * 1.1 + d.phase) * 0.10;
    }

    // Animate Cats
    for (const c of this.wildlifeCats) {
      const dist = Math.hypot(c.cx - camX, c.cz - camZ);
      if (insideOpaqueFloor || dist > 1020) {
        c.grp.visible = false;
        continue;
      }
      c.grp.visible = true;

      if (c.loaf) {
        const gy = getGroundHeight(c.cx, c.cz);
        c.grp.position.set(c.cx, gy, c.cz);
        c.bodyPivot.position.y = -2.2;
        for (const k of ['fl', 'fr', 'bl', 'br']) c.legs[k].rotation.x = 1.25;
      } else {
        const ang = timeSec * c.speed + c.phase;
        const nx = c.cx + Math.cos(ang) * c.rx;
        const nz = c.cz + Math.sin(ang) * c.rz;
        const vx = nx - c.prevX;
        const vz = nz - c.prevZ;
        if (Math.hypot(vx, vz) > 0.01) {
          c.grp.rotation.y = Math.atan2(vx, vz);
        }
        c.prevX = nx;
        c.prevZ = nz;
        const gy = getGroundHeight(nx, nz);
        c.grp.position.set(nx, gy, nz);
        c.bodyPivot.position.y = Math.abs(Math.sin(timeSec * 6.5 + c.phase)) * 0.35;
        const prowl = Math.sin(timeSec * 6.5 + c.phase) * 0.52;
        c.legs.fl.rotation.x = prowl;
        c.legs.br.rotation.x = prowl;
        c.legs.fr.rotation.x = -prowl;
        c.legs.bl.rotation.x = -prowl;
      }
      // Graceful slow S-tail sway & curious head tilt
      c.tailPivot.rotation.z = Math.sin(timeSec * 3.1 + c.phase) * 0.42;
      c.headPivot.rotation.y = Math.sin(timeSec * 1.4 + c.phase) * 0.32;
    }

    // Animate Pigeons (Ground Strut + Peck ↔ Startle Takeoff Flight!)
    for (const p of this.wildlifePigeons) {
      const dist = Math.hypot(p.x - camX, p.z - camZ);
      if (insideOpaqueFloor || dist > 980) {
        p.grp.visible = false;
        continue;
      }
      p.grp.visible = true;

      // Startle into air when player/camera walks close or periodic flutter
      if (p.flyUntil < timeSec && dist < 85 && Math.sin(timeSec * 3 + p.phase) > 0.4) {
        p.flyUntil = timeSec + 4.2 + (p.phase % 1.8);
      }

      if (timeSec < p.flyUntil) {
        const rem = p.flyUntil - timeSec;
        const arc = Math.sin(Math.min(1, rem / 4.2) * Math.PI);
        p.flyHeight = 8 + arc * 52;
        const flyAng = timeSec * 1.9 + p.phase;
        const nx = p.homeX + Math.cos(flyAng) * 58;
        const nz = p.homeZ + Math.sin(flyAng) * 44;
        p.grp.rotation.y = Math.atan2(nx - p.x, nz - p.z);
        p.x = nx;
        p.z = nz;
        const gy = getGroundHeight(nx, nz);
        p.grp.position.set(nx, gy + p.flyHeight, nz);
        p.shadow.position.y = -p.flyHeight + 0.14;
        p.bodyPivot.rotation.x = -0.18;
        const flap = Math.sin(timeSec * 30.0 + p.phase) * 0.92;
        p.leftWing.rotation.z = flap;
        p.rightWing.rotation.z = -flap;
        p.headPivot.position.z = 1.7;
      } else {
        const walkAng = timeSec * 0.55 + p.phase;
        const nx = p.homeX + Math.cos(walkAng) * 14;
        const nz = p.homeZ + Math.sin(walkAng * 1.3) * 10;
        p.grp.rotation.y = Math.atan2(nx - p.x, nz - p.z);
        p.x = nx;
        p.z = nz;
        const gy = getGroundHeight(nx, nz);
        p.grp.position.set(nx, gy, nz);
        p.shadow.position.y = 0.14;
        p.leftWing.rotation.z = -0.08;
        p.rightWing.rotation.z = 0.08;

        // Characteristic pigeon head-bobbing + rapid seed-peck dip every few seconds
        const peckMod = (timeSec * 1.1 + p.phase) % 5.0;
        if (peckMod > 4.2) {
          p.bodyPivot.rotation.x = 0.48 + Math.sin(timeSec * 22) * 0.22;
        } else {
          p.bodyPivot.rotation.x = 0;
          p.headPivot.position.z = 1.7 + Math.sin(timeSec * 12 + p.phase) * 0.45;
        }
      }
    }

    // Animate Insects: Butterflies, Dragonflies & Fireflies
    const isNightish = themeName === 'night' || themeName === 'sunset';
    if (this.fireflySharedMat) {
      this.fireflySharedMat.opacity = themeName === 'night' ? 0.92 : themeName === 'sunset' ? 0.65 : 0.15;
    }

    for (const ins of this.wildlifeInsects) {
      const dist = Math.hypot(ins.cx - camX, ins.cz - camZ);
      if (insideOpaqueFloor || dist > 860) {
        ins.grp.visible = false;
        continue;
      }
      if (ins.kind === 'firefly' && !isNightish && Math.sin(timeSec + ins.phase) < 0.2) {
        ins.grp.visible = false;
        continue;
      }
      ins.grp.visible = true;
      const baseG = getGroundHeight(ins.cx, ins.cz);

      if (ins.kind === 'butterfly') {
        const bx = ins.cx + Math.sin(timeSec * 1.4 + ins.phase) * 24;
        const bz = ins.cz + Math.sin(timeSec * 2.1 + ins.phase) * 18;
        const by = baseG + 14 + Math.sin(timeSec * 3.2 + ins.phase) * 6;
        ins.grp.position.set(bx, by, bz);
        ins.grp.rotation.y = Math.atan2(Math.cos(timeSec * 1.4 + ins.phase) * 24, Math.cos(timeSec * 2.1 + ins.phase) * 36);
        const flap = Math.sin(timeSec * 24.0 + ins.phase) * 0.95;
        ins.lw.rotation.z = flap;
        ins.rw.rotation.z = -flap;
      } else if (ins.kind === 'dragonfly') {
        const dx = ins.cx + Math.cos(timeSec * 2.4 + ins.phase) * 34;
        const dz = ins.cz + Math.sin(timeSec * 3.6 + ins.phase) * 22;
        const dy = Math.max(baseG, 4.5) + 7.5 + Math.sin(timeSec * 4.2 + ins.phase) * 2.5;
        ins.grp.position.set(dx, dy, dz);
        ins.grp.rotation.y = Math.atan2(-Math.sin(timeSec * 2.4 + ins.phase) * 34, Math.cos(timeSec * 3.6 + ins.phase) * 33);
        const buzz = Math.sin(timeSec * 42.0 + ins.phase) * 0.45;
        ins.lw.rotation.z = buzz;
        ins.rw.rotation.z = -buzz;
      } else {
        const fx = ins.cx + Math.sin(timeSec * 0.8 + ins.phase) * 28;
        const fz = ins.cz + Math.cos(timeSec * 0.95 + ins.phase) * 24;
        const fy = baseG + 11 + Math.sin(timeSec * 1.7 + ins.phase) * 5;
        ins.grp.position.set(fx, fy, fz);
        const pulse = (isNightish ? 0.9 : 0.45) * (0.55 + 0.45 * Math.sin(timeSec * 3.8 + ins.phase));
        ins.grp.scale.setScalar(pulse);
      }
    }
  }
}

const controllers = new WeakMap();

export function ensureCityScene(engine) {
  let ctrl = controllers.get(engine);
  if (!ctrl) {
    ctrl = new CitySceneController(engine);
    controllers.set(engine, ctrl);
  }
  return ctrl;
}

export function drawWorld(engine, dt, timeSec, themeName, camX, camZ, occupiedSeats, nearestSpotId, walkTarget, accidents, insideState) {
  const ctrl = ensureCityScene(engine);
  ctrl.update(dt, timeSec, themeName, camX, camZ, occupiedSeats, nearestSpotId, walkTarget, accidents, insideState);
}

export function triggerExteriorDoorSwing(engine, buildingId) {
  const ctrl = controllers.get(engine);
  if (ctrl) ctrl.triggerExteriorDoorSwing(buildingId);
}

export function drawInteractablePromptOverlay(ctx, proj, spot, timeSec) {
  if (!proj || !proj.visible || !spot) return;
  const bob = Math.sin(timeSec * 5) * 3;
  const px = proj.x;
  const py = proj.y - 24 + bob;
  const label = spot.rawLabel ? spot.rawLabel : `[E] ${spot.label}`;
  ctx.save();
  ctx.font = '600 12px "Segoe UI", sans-serif';
  const w = ctx.measureText(label).width + 20;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.roundRect(px - w / 2, py - 14, w, 28, 8);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px, py);
  ctx.restore();
}

window.WorldRenderer = {
  getThemeEnv,
  getGroundHeight,
  drawWorld,
  triggerExteriorDoorSwing,
  drawInteractablePromptOverlay
};
