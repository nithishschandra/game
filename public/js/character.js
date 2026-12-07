import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { getOutfitFabricMaterialProps } from './pbr-materials.js';
import { buildRealisticVehicle } from './vehicles.js';

const EMOTE_ICONS = {
  wave: '👋',
  heart: '❤️',
  laugh: '😂',
  ramen: '🍜',
  tea: '🍵',
  sakura: '🌸',
  music: '🎵',
  sparkle: '✨'
};

const MODEL_PATHS = {
  female: '/assets/models/rpm_preview.glb',
  male: '/assets/models/rpm_character.glb',
  alt: '/assets/models/rpm_template.glb'
};

class HumanAssetCache {
  constructor() {
    this.loader = new GLTFLoader();
    this.models = new Map();
    this.clips = new Map();
    this.coreReady = false;
    this.loadingStarted = false;
    this.onReadyCallbacks = [];
  }

  onReady(cb) {
    if (this.coreReady) cb();
    else this.onReadyCallbacks.push(cb);
  }

  ensureLoaded() {
    if (this.loadingStarted) return;
    this.loadingStarted = true;

    const loadModel = (key, url) =>
      this.loader.loadAsync(url).then((gltf) => {
        gltf.scene.traverse((obj) => {
          if (obj.isMesh) {
            obj.frustumCulled = false;
          }
        });
        this.models.set(key, gltf);
      }).catch((err) => {
        console.warn('Model load warning:', key, err);
      });

    // Core high-priority models load first so characters & preview appear immediately
    Promise.all([
      loadModel('female', MODEL_PATHS.female),
      loadModel('male', MODEL_PATHS.male)
    ]).then(() => {
      this.coreReady = true;
      for (const cb of this.onReadyCallbacks) cb();
      this.onReadyCallbacks = [];

      // Lazy-load secondary alt model
      loadModel('alt', MODEL_PATHS.alt);
    });
  }

  getModel(gender, roleKey) {
    if (gender === 'female') {
      return this.models.get('female') || this.models.get('alt') || this.models.get('male');
    }
    if (roleKey === 'alt' && this.models.has('alt')) {
      return this.models.get('alt');
    }
    return this.models.get('male') || this.models.get('female');
  }

  getClip(gender, actionName) {
    const p = gender === 'female' ? 'f_' : 'm_';
    return this.clips.get(p + actionName) || null;
  }
}

export const humanAssets = new HumanAssetCache();

function buildHeadAccessory(accessory, accentColor) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.2 });

  if (accessory === 'police_cap') {
    const navy = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.1 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.065, 16), navy);
    crown.position.set(0, 0.125, -0.01);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.012, 16, 1, false, -0.9, 1.8), darkMat);
    brim.position.set(0, 0.095, 0.03);
    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.008, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.9 })
    );
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, 0.128, 0.098);
    g.add(crown, brim, badge);
  } else if (accessory === 'parcel_cap') {
    const blue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), blue);
    dome.position.set(0, 0.085, -0.005);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.01, 0.08), blue);
    visor.position.set(0, 0.09, 0.095);
    visor.rotation.x = 0.12;
    g.add(dome, visor);
  } else if (accessory === 'hardhat') {
    const yellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.12 });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), yellow);
    shell.position.set(0, 0.085, -0.005);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.01, 18), yellow);
    brim.position.set(0, 0.085, 0.006);
    g.add(shell, brim);
  } else if (accessory === 'headphones') {
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.5 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor || '#38bdf8',
      emissive: accentColor || '#38bdf8',
      emissiveIntensity: 0.35,
      roughness: 0.3
    });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.01, 8, 20, Math.PI), bandMat);
    band.position.set(0, 0.045, -0.005);
    const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.025, 14), accentMat);
    earL.rotation.z = Math.PI / 2;
    earL.position.set(0.098, 0.04, 0.0);
    const earR = earL.clone();
    earR.position.x = -0.098;
    g.add(band, earL, earR);
  } else if (accessory === 'glasses') {
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.35, roughness: 0.05, clearcoat: 1.0 });
    const rimL = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.003, 6, 16), metal);
    rimL.position.set(0.032, 0.058, 0.106);
    const rimR = rimL.clone();
    rimR.position.x = -0.032;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.004, 0.004), metal);
    bridge.position.set(0, 0.058, 0.106);
    const lL = new THREE.Mesh(new THREE.CircleGeometry(0.02, 12), lensMat);
    lL.position.set(0.032, 0.058, 0.105);
    const lR = lL.clone();
    lR.position.x = -0.032;
    g.add(rimL, rimR, bridge, lL, lR);
  } else if (accessory === 'catears') {
    const earMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const innerMat = new THREE.MeshStandardMaterial({ color: accentColor || '#f472b6', roughness: 0.6 });
    for (const side of [-1, 1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.068, 4), earMat);
      cone.position.set(side * 0.068, 0.16, 0.01);
      cone.rotation.z = -side * 0.25;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 4), innerMat);
      inner.position.set(side * 0.068, 0.155, 0.022);
      inner.rotation.z = -side * 0.25;
      g.add(cone, inner);
    }
  } else if (accessory === 'ribbon') {
    const ribMat = new THREE.MeshPhysicalMaterial({ color: accentColor || '#f472b6', roughness: 0.45, sheen: 0.7 });
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.026, 0.014), ribMat);
    wingL.position.set(0.028, 0.145, -0.065);
    wingL.rotation.z = 0.25;
    const wingR = wingL.clone();
    wingR.position.x = -0.028;
    wingR.rotation.z = -0.25;
    g.add(wingL, wingR);
  } else if (accessory === 'headband') {
    const cloth = new THREE.MeshStandardMaterial({ color: accentColor || '#ef4444', roughness: 0.7 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.026, 18, 1, true), cloth);
    band.position.set(0, 0.09, 0.0);
    g.add(band);
  } else if (accessory === 'kitsune') {
    const maskMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.3 });
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), maskMat);
    m.scale.set(1, 0.9, 0.35);
    m.position.set(0.055, 0.12, 0.065);
    m.rotation.set(-0.3, 0.4, 0);
    g.add(m);
  }

  return g;
}

function buildStyledHair(hairStyle, hairColor, gender) {
  if (!hairStyle || hairStyle === 'short') return null;
  const g = new THREE.Group();
  const hMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hairColor || '#1e293b'),
    roughness: 0.48,
    metalness: 0.05,
    sheen: 0.65,
    sheenRoughness: 0.4
  });

  if (hairStyle === 'long') {
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.118, 0.34, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9), hMat);
    back.position.set(0, -0.04, -0.025);
    back.material.side = THREE.DoubleSide;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.104, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hMat);
    cap.position.set(0, 0.078, -0.01);
    g.add(back, cap);
  } else if (hairStyle === 'ponytail') {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.28, 10), hMat);
    tail.position.set(0, 0.02, -0.135);
    tail.rotation.x = 2.65;
    g.add(tail);
  } else if (hairStyle === 'bob') {
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.11, 0.17, 14, 1, true, Math.PI * 0.4, Math.PI * 1.2), hMat);
    bob.position.set(0, 0.035, -0.02);
    bob.material.side = THREE.DoubleSide;
    g.add(bob);
  } else if (hairStyle === 'spiky' && gender !== 'female') {
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.075, 6), hMat);
      const ang = (i - 2.5) * 0.35;
      sp.position.set(Math.sin(ang) * 0.05, 0.16, 0.03 - Math.abs(ang) * 0.04);
      sp.rotation.set(0.25, 0, -ang * 0.6);
      g.add(sp);
    }
  }
  return g.children.length > 0 ? g : null;
}

function buildWorkProp(c) {
  const g = new THREE.Group();
  if (c.workAction === 'sweep') {
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 1.15, 8),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 })
    );
    handle.position.set(0, 0.1, 0.02);
    handle.rotation.x = 0.5;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.09, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.9 })
    );
    head.position.set(0, -0.42, 0.29);
    g.add(handle, head);
  } else if (c.workAction === 'repair') {
    const wrench = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.28, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.25 })
    );
    wrench.position.set(0, 0.12, 0.05);
    wrench.rotation.x = 0.8;
    g.add(wrench);
  } else if (c.carryingParcel) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.22, 0.26),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.82 })
    );
    box.position.set(0, 0.02, 0.16);
    g.add(box);
  }
  return g.children.length > 0 ? g : null;
}

const _pbX = new THREE.Vector3();
const _pbY = new THREE.Vector3();
const _pbZ = new THREE.Vector3();
const _pbTgtZ = new THREE.Vector3();
const _pbMat = new THREE.Matrix4();
const _pbTmq = new THREE.Quaternion();
const _pbRootQ = new THREE.Quaternion();
const _pbParentQ = new THREE.Quaternion();
const _restEuler = new THREE.Euler();
const _restDeltaQ = new THREE.Quaternion();

function poseBoneModelSpace(modelRoot, bone, tyX, tyY, tyZ, tzX, tzY, tzZ) {
  if (!modelRoot || !bone || !bone.parent) return;
  _pbY.set(tyX, tyY, tyZ);
  if (_pbY.lengthSq() < 1e-8) return;
  _pbY.normalize();

  _pbTgtZ.set(tzX, tzY, tzZ);
  _pbX.crossVectors(_pbY, _pbTgtZ);
  if (_pbX.lengthSq() < 1e-6) {
    _pbTgtZ.set(0, 0, 1);
    _pbX.crossVectors(_pbY, _pbTgtZ);
    if (_pbX.lengthSq() < 1e-6) {
      _pbTgtZ.set(1, 0, 0);
      _pbX.crossVectors(_pbY, _pbTgtZ);
    }
  }
  _pbX.normalize();
  _pbZ.crossVectors(_pbX, _pbY).normalize();

  _pbMat.makeBasis(_pbX, _pbY, _pbZ);
  _pbTmq.setFromRotationMatrix(_pbMat);

  modelRoot.getWorldQuaternion(_pbRootQ);
  bone.parent.getWorldQuaternion(_pbParentQ);
  _pbParentQ.premultiply(_pbRootQ.invert());
  bone.quaternion.copy(_pbParentQ.invert().multiply(_pbTmq));
  bone.updateMatrixWorld(true);
}

function poseArmChain(modelRoot, armBone, foreBone, handBone, sideSign, armDir, foreDir) {
  // sideSign: +1 = Left (+X), -1 = Right (-X)
  const ax = armDir[0], ay = armDir[1], az = armDir[2];
  const armLen = Math.hypot(ax, ay, az) || 1;
  const nx = ax / armLen;
  const lat = Math.max(0, Math.min(1, (Math.abs(nx) - 0.55) / 0.4));
  const pzX = -sideSign * (1 - lat);
  const pzY = -lat * 0.95;
  const pzZ = lat * 0.25;

  if (armBone) {
    poseBoneModelSpace(modelRoot, armBone, ax, ay, az, pzX, pzY, pzZ);
  }

  const fx = foreDir[0], fy = foreDir[1], fz = foreDir[2];
  const fLen = Math.hypot(fx, fy, fz) || 1;
  const fnx = fx / fLen;
  const flat = Math.max(0, Math.min(1, (Math.abs(fnx) - 0.55) / 0.4));
  const fpzX = -sideSign * (1 - flat);
  const fpzY = -flat * 0.95;
  const fpzZ = flat * 0.25;

  if (foreBone) {
    poseBoneModelSpace(modelRoot, foreBone, fx, fy, fz, fpzX, fpzY, fpzZ);
  }
  if (handBone) {
    poseBoneModelSpace(modelRoot, handBone, fx, fy, fz, fpzX, fpzY, fpzZ);
  }
}

function poseLegChain(modelRoot, upLegBone, legBone, footBone, upDir, shinDir, footPitch = 0) {
  const uz = upDir[2];
  const uLen = Math.hypot(upDir[0], upDir[1], uz) || 1;
  const nuz = uz / uLen;
  const uFwd = Math.max(0, Math.min(1, (nuz - 0.55) / 0.4));
  const uPoleY = uFwd;
  const uPoleZ = 1 - uFwd * 0.85;

  if (upLegBone) {
    poseBoneModelSpace(modelRoot, upLegBone, upDir[0], upDir[1], uz, 0, uPoleY, uPoleZ);
  }

  const sz = shinDir[2];
  const sLen = Math.hypot(shinDir[0], shinDir[1], sz) || 1;
  const nsz = sz / sLen;
  const sBack = Math.max(0, Math.min(1, (-nsz - 0.55) / 0.4));
  const sFwd = Math.max(0, Math.min(1, (nsz - 0.55) / 0.4));
  const sPoleY = sFwd - sBack;
  const sPoleZ = Math.max(0.15, 1 - Math.max(sFwd, sBack) * 0.85);

  if (legBone) {
    poseBoneModelSpace(modelRoot, legBone, shinDir[0], shinDir[1], sz, 0, sPoleY, sPoleZ);
  }
  if (footBone) {
    const fy = -0.57 + footPitch * 0.55;
    const fz = 0.82;
    poseBoneModelSpace(modelRoot, footBone, shinDir[0] * 0.3, fy, fz, 0, 0.82, 0.57);
  }
}

function setBoneRestEuler(bone, restQuat, rx, ry, rz) {
  if (!bone || !restQuat) return;
  _restEuler.set(rx, ry, rz, 'YXZ');
  _restDeltaQ.setFromEuler(_restEuler);
  bone.quaternion.copy(restQuat).multiply(_restDeltaQ);
}

function stylizedWave(phase, sharpness = 1.75) {
  return Math.tanh(Math.sin(phase) * sharpness) / Math.tanh(sharpness);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function getSeatPoseProfile(seatId, ageRatio = 1.0) {
  const id = String(seatId || '');
  // Outdoor stools (world.js:1271) cushion top is base + 21.5
  if (id.startsWith('stool') || id.includes('stool')) {
    return { pelvisY: 21.4 * (0.9 + 0.1 * ageRatio), forwardOff: 0.6, approachOff: 5.5 };
  }
  // Outdoor benches (world.js:1278) seat top is base + 17.0
  if (id.startsWith('bench')) {
    return { pelvisY: 17.6 * (0.9 + 0.1 * ageRatio), forwardOff: 1.8, approachOff: 6.5 };
  }
  // Interior sofas/chairs/rooftop benches (world.js:1745-1750) top is sy + 7.5..8.0
  if (id.includes('roof_bench') || id.endsWith('_seat') || id.startsWith('seat')) {
    return { pelvisY: 8.8 * (0.88 + 0.12 * ageRatio), forwardOff: 0.9, approachOff: 5.5 };
  }
  return { pelvisY: 12.2 * (0.88 + 0.12 * ageRatio), forwardOff: 1.2, approachOff: 5.5 };
}

function smoothStep01(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

const SHARED_VOXEL_PUFF_GEO = new THREE.BoxGeometry(1.9, 1.9, 1.9);
const SHARED_CHAR_RING_GEO = new THREE.RingGeometry(11.5, 14.0, 24);
const SHARED_CHAR_AO_GEO = new THREE.CircleGeometry(10.5, 14);
const SHARED_CHAR_AO_MAT = new THREE.MeshBasicMaterial({ color: 0x040711, transparent: true, opacity: 0.42, depthWrite: false });
const avatarTopMatCache = new Map();
const avatarBottomMatCache = new Map();
const avatarHairMatCache = new Map();

let avatarBuildStampMs = 0;
let avatarBuildsThisFrame = 0;
const MAX_AVATAR_BUILDS_PER_FRAME = 2;

function canBuildAvatarNow(priorityImmediate) {
  if (priorityImmediate) return true;
  const now = performance.now();
  if (now - avatarBuildStampMs > 12) {
    avatarBuildStampMs = now;
    avatarBuildsThisFrame = 0;
  }
  if (avatarBuildsThisFrame >= MAX_AVATAR_BUILDS_PER_FRAME) return false;
  avatarBuildsThisFrame++;
  return true;
}

class CharacterRigInstance {
  constructor(id, c, engine) {
    this.id = id;
    this.engine = engine;
    this.root = new THREE.Group();
    this.avatarHolder = new THREE.Group();
    this.root.add(this.avatarHolder);

    // Selection / self ground indicator halo (subtle high-tech ring, zero blocky avatar!)
    this.ringMesh = new THREE.Mesh(
      SHARED_CHAR_RING_GEO,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(c.accentColor || '#f472b6'),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72
      })
    );
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.position.y = 0.35;
    this.ringMesh.visible = false;
    this.root.add(this.ringMesh);

    // Soft ambient-occlusion shadow disk directly beneath feet
    this.aoShadow = new THREE.Mesh(SHARED_CHAR_AO_GEO, SHARED_CHAR_AO_MAT);
    this.aoShadow.rotation.x = -Math.PI / 2;
    this.aoShadow.position.y = 0.2;
    this.root.add(this.aoShadow);

    this.vehicleMesh = null;
    this.vehicleType = 'none';
    this.mixer = null;
    this.actions = {};
    this.currentActionKey = '';
    this.modelGroup = null;
    this.bones = {};
    this.restQuats = {};
    this.restPos = {};
    this.morphMeshes = [];
    this.shadowMeshes = [];
    this.lastCastShadow = true;
    this.builtSig = '';
    this.yaw = dirToYaw(c.dir);
    this.roleSeed = (c.id || 'p').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    this.animState = 'idle';
    this.moveBlend = 0;
    this.sprintBlend = 0;
    this.airBlend = 0;
    this.emoteBlend = 0;
    this.sitPhase = 'none'; // 'none' | 'approach' | 'sit_down' | 'seated' | 'stand_up'
    this.sitProgress = 0;
    this.sitBlend = 0;
    this.prevSittingOn = null;
    this.activeSeatId = null;
    this.visX = c.x || 0;
    this.visZ = c.y || 0;
    this.visInitialized = false;
    this.blinkTimer = 1.5 + Math.random() * 3.5;
    this.idleLookTimer = 1.6 + (this.roleSeed % 5) * 0.45;
    this.lookHoldUntil = 0;
    this.lookTargetYaw = 0;
    this.lookTargetPitch = 0;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.stepPhase = Math.random() * Math.PI * 2;
    this.prevJumpY = 0;
    this.wasAirborne = false;
    this.landingSquash = 0;
    this.lastPuffPhase = 0;
    this.voxelPuffs = [];
    const puffColor = new THREE.Color(c.accentColor || '#fde047');
    for (let i = 0; i < 8; i++) {
      const pMat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xf1f5f9 : puffColor,
        emissive: i % 2 === 0 ? 0x000000 : puffColor,
        emissiveIntensity: i % 2 === 0 ? 0 : 0.65,
        transparent: true,
        opacity: 0,
        roughness: 0.7
      });
      const pm = new THREE.Mesh(SHARED_VOXEL_PUFF_GEO, pMat);
      pm.visible = false;
      this.root.add(pm);
      this.voxelPuffs.push({ mesh: pm, mat: pMat, life: 0, maxLife: 0.45, vx: 0, vy: 0, vz: 0, spin: 0 });
    }
    this.puffIdx = 0;
    this.lookAroundUntil = 0;
    this.gestureUntil = 0;
    this.gestureType = 'wave';
    this.lodAccumulator = 0;
    this.lastSeenMs = 0;

    engine.charactersRoot.add(this.root);
  }

  triggerGesture(kind, durationSec = 2.0, nowSec = 0) {
    this.gestureType = kind;
    this.gestureUntil = nowSec + durationSec;
  }

  spawnVoxelPuff(px, py, pz, vx, vy, vz, maxLife = 0.48) {
    const p = this.voxelPuffs[this.puffIdx % this.voxelPuffs.length];
    this.puffIdx++;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.spin = (Math.random() - 0.5) * 10;
    p.mesh.position.set(px, py, pz);
    p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    p.mesh.scale.setScalar(1.0);
    p.mesh.visible = true;
    p.mat.opacity = 0.92;
  }

  tryBuildAvatar(c, priorityImmediate = false) {
    const gender = c.gender === 'male' ? 'male' : 'female';
    const roleVariant = (c.botGroup === 'civilian' && c.id && c.id.charCodeAt(c.id.length - 1) % 3 === 0) ? 'alt' : 'std';
    const sig = `${gender}|${c.ageGroup}|${c.outfit}|${c.hairStyle}|${c.hairColor}|${c.accentColor}|${c.accessory}|${c.workAction}|${c.carryingParcel}|${roleVariant}`;

    if (this.builtSig === sig && this.modelGroup) return;

    const baseGltf = humanAssets.getModel(gender, roleVariant);
    if (!baseGltf) return; // Still streaming GLB
    if (!canBuildAvatarNow(priorityImmediate)) return;

    // Dispose old avatar instance cleanly
    if (this.modelGroup) {
      if (this.mixer) this.mixer.stopAllAction();
      this.avatarHolder.remove(this.modelGroup);
      this.modelGroup = null;
      this.mixer = null;
      this.actions = {};
      this.currentActionKey = '';
      this.bones = {};
      this.restQuats = {};
      this.restPos = {};
      this.morphMeshes = [];
      this.shadowMeshes = [];
    }

    this.builtSig = sig;
    this.lastCastShadow = true;
    const model = SkeletonUtils.clone(baseGltf.scene);
    const scale = c.ageGroup === 'kid' ? 18.0 : 23.5;
    model.scale.setScalar(scale);

    const fabric = getOutfitFabricMaterialProps(c.outfit || 'hoodie', c.accentColor || '#f472b6');

    model.traverse((obj) => {
      if (obj.isBone) {
        this.bones[obj.name] = obj;
        this.restQuats[obj.name] = obj.quaternion.clone();
        this.restPos[obj.name] = obj.position.clone();
      }
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      this.shadowMeshes.push(obj);

      if (obj.morphTargetDictionary && obj.morphTargetInfluences) {
        this.morphMeshes.push(obj);
      }

      // Toggle built-in RPM headwear/beard to fit user customization & roles
      if (obj.name === 'Wolf3D_Beard') {
        const showBeard = gender === 'male' && c.ageGroup !== 'kid' && (c.outfit === 'worker' || c.outfit === 'chef' || c.outfit === 'vendor');
        obj.visible = showBeard;
      }
      if (obj.name === 'Mesh' && obj.material && obj.material.name === 'Wolf3D_Headwear') {
        // Hide built-in cap when wearing custom accessory cap/hardhat or specific hair
        obj.visible = (c.accessory === 'none' && gender === 'male' && (c.hairStyle === 'short' || c.outfit === 'hoodie' || c.outfit === 'techwear'));
      }

      // Apply cached PBR fabric textures & realistic shading per body surface
      if (obj.material) {
        const mName = obj.material.name || obj.name || '';
        if (mName.includes('Outfit_Top') || mName.includes('Wolf3D_Outfit_Top')) {
          const topKey = `${c.outfit || 'hoodie'}:${c.accentColor || '#f472b6'}`;
          let topMat = avatarTopMatCache.get(topKey);
          if (!topMat) {
            topMat = new THREE.MeshPhysicalMaterial({
              map: fabric.map,
              normalMap: fabric.normalMap,
              normalScale: new THREE.Vector2(0.7, 0.7),
              roughness: fabric.roughness,
              metalness: 0.04,
              sheen: fabric.sheen,
              sheenColor: new THREE.Color(c.accentColor || '#ffffff'),
              sheenRoughness: 0.55
            });
            avatarTopMatCache.set(topKey, topMat);
          }
          obj.material = topMat;
        } else if (mName.includes('Outfit_Bottom')) {
          const botKey = `${c.outfit || 'hoodie'}`;
          let botMat = avatarBottomMatCache.get(botKey);
          if (!botMat) {
            botMat = obj.material.clone();
            botMat.color = new THREE.Color(
              c.outfit === 'police' ? '#0f172a' :
              c.outfit === 'doctor' ? '#334155' :
              c.outfit === 'yukata' ? '#1e1b4b' :
              c.outfit === 'shrine' ? '#dc2626' : '#1e293b'
            );
            botMat.roughness = 0.78;
            botMat.normalMap = fabric.normalMap;
            avatarBottomMatCache.set(botKey, botMat);
          }
          obj.material = botMat;
        } else if (mName.includes('Hair')) {
          const hairKey = `${obj.material.uuid}:${c.hairColor || '#1e293b'}`;
          let hairMat = avatarHairMatCache.get(hairKey);
          if (!hairMat) {
            hairMat = obj.material.clone();
            hairMat.color = new THREE.Color(c.hairColor || '#1e293b');
            hairMat.roughness = 0.45;
            avatarHairMatCache.set(hairKey, hairMat);
          }
          obj.material = hairMat;
        }
      }
    });

    // Attach hair style variation & head accessories directly to skeletal Head bone
    const headBone = this.bones.Head;
    if (headBone) {
      const accMesh = buildHeadAccessory(c.accessory, c.accentColor);
      if (accMesh.children.length > 0) headBone.add(accMesh);

      const extraHair = buildStyledHair(c.hairStyle, c.hairColor, gender);
      if (extraHair) headBone.add(extraHair);
    }

    // Attach worker prop (broom, wrench, express parcel) to RightHand bone
    const handBone = this.bones.RightHand;
    if (handBone) {
      const prop = buildWorkProp(c);
      if (prop) handBone.add(prop);
    }

    this.avatarHolder.add(model);
    this.modelGroup = model;
    this.mixer = null;
  }

  resetSkeletonToRest() {
    for (const name of [
      'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
      'LeftShoulder', 'RightShoulder',
      'LeftArm', 'LeftForeArm', 'LeftHand',
      'RightArm', 'RightForeArm', 'RightHand',
      'LeftUpLeg', 'LeftLeg', 'LeftFoot',
      'RightUpLeg', 'RightLeg', 'RightFoot'
    ]) {
      const b = this.bones[name];
      if (!b) continue;
      if (this.restQuats[name]) b.quaternion.copy(this.restQuats[name]);
      if (this.restPos[name]) b.position.copy(this.restPos[name]);
    }
  }

  syncActions() {
    // Procedural animation state machine drives skeleton directly without GLB clip fighting.
  }

  fadeTo() {
    return false;
  }

  update(c, dt, timeSec, isSelf, isSelected, distToCam, groundY, activeEmote, opts = {}) {
    this.lastSeenMs = performance.now();
    const isPreview = Boolean(opts.isPreview);

    // LOD distance visibility culling
    if (!isPreview && !isSelf && distToCam > 1180) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;

    this.tryBuildAvatar(c, isSelf || isPreview);
    const gender = c.gender === 'male' ? 'male' : 'female';
    this.syncActions(gender);

    // Logical target position + smooth visual bench approach / sit-down / stand-up transition
    const wx = opts.worldX !== undefined ? opts.worldX : (c.x || 0);
    const wz = opts.worldZ !== undefined ? opts.worldZ : (c.y || 0);
    const baseWy = opts.groundY !== undefined ? opts.groundY : groundY;
    const isSittingTarget = Boolean(c.sittingOn);
    const desiredVehicle = !isSittingTarget && c.vehicle && c.vehicle !== 'none' ? c.vehicle : 'none';
    const ageRatio = c.ageGroup === 'kid' ? 18.0 / 23.5 : 1.0;
    const standingPelvisY = 23.95 * ageRatio;
    const targetYaw = opts.yawOverride !== undefined ? opts.yawOverride : dirToYaw(c.dir);

    if (!this.visInitialized || isPreview || Math.hypot(wx - this.visX, wz - this.visZ) > 150) {
      this.visX = wx;
      this.visZ = wz;
      this.visInitialized = true;
      this.sitPhase = isSittingTarget ? 'seated' : 'none';
      this.sitBlend = isSittingTarget ? 1.0 : 0.0;
      this.sitProgress = 1.0;
      this.activeSeatId = c.sittingOn || null;
    } else if (!this.prevSittingOn && isSittingTarget) {
      this.activeSeatId = c.sittingOn;
      this.sitProgress = 0;
      const dToSeat = Math.hypot(wx - this.visX, wz - this.visZ);
      this.sitPhase = dToSeat > 3.0 ? 'approach' : 'sit_down';
    } else if (this.prevSittingOn && !isSittingTarget) {
      if (desiredVehicle !== 'none') {
        this.sitPhase = 'none';
        this.sitBlend = 0.0;
        this.visX = wx;
        this.visZ = wz;
      } else {
        this.sitPhase = 'stand_up';
        this.sitProgress = 0;
      }
    }
    this.prevSittingOn = c.sittingOn || null;

    const seatProf = getSeatPoseProfile(this.activeSeatId || c.sittingOn, ageRatio);
    const seatFwdX = Math.sin(targetYaw);
    const seatFwdZ = Math.cos(targetYaw);
    let desiredYaw = targetYaw;

    if (this.sitPhase === 'approach') {
      const frontX = wx + seatFwdX * seatProf.approachOff;
      const frontZ = wz + seatFwdZ * seatProf.approachOff;
      const dx = frontX - this.visX;
      const dz = frontZ - this.visZ;
      const rem = Math.hypot(dx, dz);
      this.sitProgress += dt;
      if (rem > 1.8 && this.sitProgress < 0.70) {
        const step = Math.min(rem, dt * 195);
        this.visX += (dx / rem) * step;
        this.visZ += (dz / rem) * step;
        desiredYaw = Math.atan2(dx, dz);
      } else {
        this.sitPhase = 'sit_down';
        this.sitProgress = 0;
      }
      this.sitBlend = 0.0;
    } else if (this.sitPhase === 'sit_down') {
      this.sitProgress = Math.min(1, this.sitProgress + dt / 0.36);
      const e = smoothStep01(this.sitProgress);
      const seatX = wx + seatFwdX * seatProf.forwardOff;
      const seatZ = wz + seatFwdZ * seatProf.forwardOff;
      const lerpRate = Math.min(1, dt * 14);
      this.visX += (seatX - this.visX) * lerpRate;
      this.visZ += (seatZ - this.visZ) * lerpRate;
      this.sitBlend = e;
      if (this.sitProgress >= 1) {
        this.sitPhase = 'seated';
        this.sitBlend = 1.0;
      }
    } else if (this.sitPhase === 'seated') {
      const seatX = wx + seatFwdX * seatProf.forwardOff;
      const seatZ = wz + seatFwdZ * seatProf.forwardOff;
      const lerpRate = Math.min(1, dt * 16);
      this.visX += (seatX - this.visX) * lerpRate;
      this.visZ += (seatZ - this.visZ) * lerpRate;
      this.sitBlend = 1.0;
    } else if (this.sitPhase === 'stand_up') {
      const dur = c.moving ? 0.18 : 0.34;
      this.sitProgress = Math.min(1, this.sitProgress + dt / dur);
      const e = smoothStep01(this.sitProgress);
      const lerpRate = Math.min(1, dt * 14);
      this.visX += (wx - this.visX) * lerpRate;
      this.visZ += (wz - this.visZ) * lerpRate;
      this.sitBlend = 1.0 - e;
      if (this.sitProgress >= 1) {
        this.sitPhase = 'none';
        this.sitBlend = 0.0;
        this.activeSeatId = null;
      }
    } else {
      this.visX = wx;
      this.visZ = wz;
      this.sitBlend = 0.0;
    }

    const wy = baseWy + (c.jumpY || 0);
    this.root.position.set(this.visX, wy, this.visZ);

    if (opts.yawOverride !== undefined) {
      this.yaw = desiredYaw;
    } else {
      const diff = Math.atan2(Math.sin(desiredYaw - this.yaw), Math.cos(desiredYaw - this.yaw));
      this.yaw += diff * Math.min(1, dt * (this.sitPhase === 'sit_down' ? 16 : 12));
    }
    this.root.rotation.y = this.yaw;

    // Selection / self ground indicator ring
    if (opts.hideRings) {
      this.ringMesh.visible = false;
      this.aoShadow.visible = false;
    } else {
      this.aoShadow.visible = true;
      this.aoShadow.position.y = -(c.jumpY || 0) + 0.2;
      this.ringMesh.visible = isSelf || isSelected;
      if (this.ringMesh.visible) {
        this.ringMesh.material.color.set(isSelected ? '#fde047' : (c.accentColor || '#f472b6'));
        this.ringMesh.material.opacity = isSelected ? 0.92 : 0.65;
      }
    }

    // Vehicle attachment
    const isSitting = isSittingTarget;
    if (this.vehicleType !== desiredVehicle) {
      if (this.vehicleMesh) {
        this.root.remove(this.vehicleMesh);
        this.vehicleMesh = null;
      }
      this.vehicleType = desiredVehicle;
      if (desiredVehicle !== 'none') {
        this.vehicleMesh = buildRealisticVehicle(desiredVehicle, c.accentColor);
        this.root.add(this.vehicleMesh);
      }
    }

    if (this.vehicleMesh) {
      // Spin tires smoothly while moving
      const wheels = this.vehicleMesh.userData.wheels;
      if (wheels && c.moving) {
        const spin = dt * (c.sprinting ? 14 : 9);
        for (const w of wheels) {
          const sideSign = w.rotation.y > 1.5 ? -1 : 1;
          w.rotation.x += spin * sideSign;
        }
      }

      // Flashing red/blue siren beacons (faster & brighter during active police AI dispatch/pursuit)
      const rb = this.vehicleMesh.userData.redBeacon;
      const bb = this.vehicleMesh.userData.blueBeacon;
      if (rb && bb) {
        const activeSiren = Boolean(c.sirensActive) || c.aiState === 'PURSUING' || c.aiState === 'ISSUING_WARNING' || c.aiState === 'INVESTIGATING_ACCIDENT' || c.vehicle === 'ambulance';
        const rate = activeSiren ? 22 : 10;
        const flashRed = Math.sin(timeSec * rate) > 0;
        const peak = activeSiren ? 4.2 : 1.8;
        rb.material.emissiveIntensity = flashRed ? peak : 0.2;
        bb.material.emissiveIntensity = flashRed ? 0.2 : peak;
      }

      // Live Vehicle Damage Rendering
      const dv = this.vehicleMesh.userData.damageVisuals;
      const dmg = c.vehicleDamage;
      if (dv) {
        if (dv.scratchGroup) dv.scratchGroup.visible = Boolean(dmg && dmg.scratches);
        if (dv.bumperMesh) {
          dv.bumperMesh.rotation.z = dmg && dmg.bumperDamaged ? 0.14 : 0;
          dv.bumperMesh.rotation.y = dmg && dmg.bumperDamaged ? -0.1 : 0;
        }
        if (dv.windshieldMesh) {
          dv.windshieldMesh.material.opacity = dmg && dmg.windowCracked ? 0.88 : 0.52;
          dv.windshieldMesh.material.color.set(dmg && dmg.windowCracked ? '#64748b' : '#7dd3fc');
        }
        if (dv.headLights) {
          const broken = Boolean(dmg && dmg.headlightBroken);
          dv.headLights.forEach((hl, i) => {
            if (!broken) hl.material.emissiveIntensity = 1.65;
            else hl.material.emissiveIntensity = i === 0 ? 0.0 : (Math.sin(timeSec * 24) > 0.3 ? 1.2 : 0.05);
          });
        }
        if (dv.smokeGroup) {
          dv.smokeGroup.visible = Boolean(dmg && dmg.smoke);
          if (dv.smokeGroup.visible) {
            dv.smokePuffs.forEach((puff, idx) => {
              const phase = (timeSec * 1.4 + idx * 0.25) % 1;
              puff.position.y = 14 + phase * 14;
              puff.scale.setScalar(0.8 + phase * 1.2);
            });
          }
        }
        if (dv.sparkMesh) {
          dv.sparkMesh.visible = Boolean(dmg && dmg.sparks) && Math.sin(timeSec * 28) > 0.35;
        }
      }
    }

    // Determine human avatar elevation & animation clip
    const isCar = desiredVehicle === 'car' || desiredVehicle === 'police_car' || desiredVehicle === 'bus' || desiredVehicle === 'truck' || desiredVehicle === 'ambulance';
    const isBike = desiredVehicle === 'bike' || desiredVehicle === 'police_bike' || desiredVehicle === 'bicycle';

    if (desiredVehicle === 'bus') {
      const s = 0.85;
      this.avatarHolder.scale.setScalar(s);
      this.avatarHolder.position.set(0, 11.2 - standingPelvisY * s, 19.5);
    } else if (desiredVehicle === 'truck') {
      const s = 0.72;
      this.avatarHolder.scale.setScalar(s);
      this.avatarHolder.position.set(0, 10.6 - standingPelvisY * s, 14.5);
    } else if (desiredVehicle === 'ambulance') {
      const s = 0.78;
      this.avatarHolder.scale.setScalar(s);
      this.avatarHolder.position.set(0, 8.6 - standingPelvisY * s, 10.5);
    } else if (isCar) {
      const s = 0.72;
      this.avatarHolder.scale.setScalar(s);
      this.avatarHolder.position.set(0, 7.2 - standingPelvisY * s, -2.5);
    } else if (isBike) {
      this.avatarHolder.scale.setScalar(1.0);
      const seatTopY = desiredVehicle === 'bicycle' ? 12.2 : 13.0;
      const seatZ = desiredVehicle === 'bicycle' ? -3.0 : -2.5;
      this.avatarHolder.position.set(0, seatTopY - standingPelvisY, seatZ);
    } else {
      this.avatarHolder.scale.setScalar(1.0);
      this.avatarHolder.position.set(0, 0, 0);
      this.avatarHolder.rotation.set(0, 0, 0);
    }
    if (isCar || isBike) {
      this.avatarHolder.rotation.set(0, 0, 0);
    }

    // Shadow LOD
    const wantShadow = !isPreview && (isSelf || distToCam < 480);
    if (this.lastCastShadow !== wantShadow) {
      this.lastCastShadow = wantShadow;
      for (const m of this.shadowMeshes) m.castShadow = wantShadow;
    }

    // Update 3D Voxel Particle Puffs (footstep dust, jump bursts & emote sparkles)
    for (const p of this.voxelPuffs) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
        } else {
          const u = p.life / p.maxLife;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          p.vy -= 18 * dt;
          p.mesh.rotation.x += p.spin * dt;
          p.mesh.rotation.y += p.spin * 0.8 * dt;
          p.mesh.scale.setScalar(0.35 + u * 0.75);
          p.mat.opacity = u * 0.85;
        }
      }
    }

    // State Machine Evaluation
    const isApproachingSeat = this.sitPhase === 'approach';
    const effMoving = !isCar && !isBike && ((Boolean(c.moving) && this.sitBlend < 0.25) || isApproachingSeat);
    const curJumpY = c.jumpY || 0;
    const isAirborne = curJumpY > 1.0 && !isSitting && desiredVehicle === 'none';
    const rawJumpVel = typeof c.jumpVel === 'number'
      ? c.jumpVel
      : (curJumpY - this.prevJumpY) / Math.max(dt, 0.008);
    this.prevJumpY = curJumpY;

    if (!isAirborne && this.wasAirborne) {
      this.landingSquash = 1.0;
    }
    this.wasAirborne = isAirborne;
    this.landingSquash = Math.max(0, this.landingSquash - dt * 3.8);

    const nowMs = performance.now();
    const nowSec = nowMs / 1000;
    const emoteStartMs = activeEmote ? (activeEmote.startedAt ?? activeEmote.startedAtMs ?? 0) : 0;
    const emoteActive = Boolean(activeEmote && (nowMs - emoteStartMs < 2400));
    const isEmotingDance = emoteActive && (activeEmote.emote === 'music' || activeEmote.emote === 'sakura' || activeEmote.emote === 'laugh');
    const isEmotingCheer = emoteActive && (activeEmote.emote === 'heart' || activeEmote.emote === 'sparkle');
    const isEmotingSnack = emoteActive && (activeEmote.emote === 'ramen' || activeEmote.emote === 'tea');
    const isEmotingWave = emoteActive && activeEmote.emote === 'wave';

    const isGestureActive = nowSec < this.gestureUntil;
    const isGestureSalute = isGestureActive && this.gestureType === 'salute';
    const isGestureServe = isGestureActive && this.gestureType === 'serve';
    const isGestureWave = isGestureActive && this.gestureType === 'wave';
    const isGestureDance = isGestureActive && this.gestureType === 'dance';
    const isTalking = Boolean(c.typing) || (isGestureActive && this.gestureType === 'talk');

    const anyEmoteOrGesture = !effMoving && !isAirborne && (
      isEmotingDance || isEmotingCheer || isEmotingSnack || isEmotingWave ||
      isGestureSalute || isGestureServe || isGestureWave || isGestureDance || isTalking
    );

    // Smooth crossfade weights
    this.moveBlend += ((effMoving ? 1 : 0) - this.moveBlend) * Math.min(1, dt * 12);
    this.sprintBlend += ((effMoving && c.sprinting ? 1 : 0) - this.sprintBlend) * Math.min(1, dt * 10);
    this.airBlend += ((isAirborne ? 1 : 0) - this.airBlend) * Math.min(1, dt * (isAirborne ? 18 : 14));
    this.emoteBlend += ((anyEmoteOrGesture ? 1 : 0) - this.emoteBlend) * Math.min(1, dt * 11);

    if (isCar) this.animState = 'drive_car';
    else if (isBike) this.animState = 'ride_bike';
    else if (this.sitPhase !== 'none') this.animState = this.sitPhase;
    else if (isAirborne) this.animState = rawJumpVel >= 0 ? 'jump_ascend' : 'jump_fall';
    else if (this.landingSquash > 0.15) this.animState = 'land';
    else if (effMoving) this.animState = c.sprinting ? 'run' : 'walk';
    else if (isEmotingDance || isGestureDance) this.animState = 'dance';
    else if (isEmotingWave || isGestureWave) this.animState = 'wave';
    else if (isEmotingCheer) this.animState = 'cheer';
    else if (isEmotingSnack) this.animState = 'snack';
    else if (isGestureSalute) this.animState = 'salute';
    else if (isGestureServe) this.animState = 'serve';
    else if (isTalking) this.animState = 'talk';
    else this.animState = 'idle';

    // Advance stride phase consistently regardless of LOD
    if (effMoving) {
      const rate = 8.2 + this.sprintBlend * 4.8 + (c.ageGroup === 'kid' ? 1.2 : 0);
      this.stepPhase += dt * rate;
      if (isPreview || isSelf || distToCam < 600) {
        const curStepBucket = Math.floor(this.stepPhase / Math.PI);
        if (curStepBucket !== this.lastPuffPhase && this.sitBlend < 0.2 && !isAirborne) {
          this.lastPuffPhase = curStepBucket;
          const sideOff = curStepBucket % 2 === 0 ? 3.8 : -3.8;
          this.spawnVoxelPuff(sideOff, 1.8, -4.0, (Math.random() - 0.5) * 12, 12 + Math.random() * 8, -14, 0.36);
        }
      }
    } else if (this.moveBlend < 0.03) {
      this.stepPhase = 0;
    }

    // Throttle pose updates for very distant characters (>= 820) instead of freezing them
    let skipPoseForLod = false;
    if (!isPreview && !isSelf && distToCam >= 820) {
      this.lodAccumulator += dt;
      if (this.lodAccumulator < 0.066) {
        skipPoseForLod = true;
      } else {
        this.lodAccumulator = 0;
      }
    }

    if (!skipPoseForLod && this.modelGroup) {
      this.resetSkeletonToRest();

      const hasLegs = Boolean(this.bones.LeftUpLeg && this.bones.LeftLeg && this.bones.RightUpLeg && this.bones.RightLeg);
      const hasArms = Boolean(this.bones.LeftArm && this.bones.LeftForeArm && this.bones.RightArm && this.bones.RightForeArm);
      const phaseOffset = (this.roleSeed % 17) * 0.37;
      const tLocal = timeSec + phaseOffset;

      if (!isCar && !isBike) {
        // Snappy Minecraft-style curiosity head-turns when Idle or Seated
        if (!effMoving && !isEmotingDance && !isGestureDance && !isAirborne && !isGestureSalute) {
          this.idleLookTimer -= dt;
          if (this.idleLookTimer <= 0) {
            this.lookHoldUntil = timeSec + 1.3;
            this.idleLookTimer = 1.65 + Math.random() * 1.6;
            const maxYaw = this.sitBlend > 0.5 ? 0.52 : 0.68;
            this.lookTargetYaw = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * maxYaw * 0.62);
            this.lookTargetPitch = (Math.random() - 0.5) * 0.24;
          }
          if (timeSec > this.lookHoldUntil) {
            this.lookTargetYaw = 0;
            this.lookTargetPitch = 0;
          }
        } else {
          this.lookTargetYaw = 0;
          this.lookTargetPitch = 0;
        }
        const headSnapRate = Math.min(1, dt * 15);
        this.lookYaw += (this.lookTargetYaw - this.lookYaw) * headSnapRate;
        this.lookPitch += (this.lookTargetPitch - this.lookPitch) * headSnapRate;

        // Role & age personality parameters for Idle
        const isKid = c.ageGroup === 'kid';
        const isVendor = c.roleType === 'market_vendor' || c.roleType === 'vendor' || c.roleType === 'chef';
        const isPolice = c.roleType === 'police';
        const isSweeping = Boolean(c.isNpc && !effMoving && c.workAction === 'sweep');
        const isRepairing = Boolean(c.isNpc && !effMoving && c.workAction === 'repair');

        const idleFreq = isKid ? 4.2 : 3.1;
        const idleWave = stylizedWave(tLocal * idleFreq, 1.55);
        const weightShift = Math.sin(tLocal * 1.35);
        const armFlare = isPolice ? 0.28 : isKid ? 0.44 : 0.36;
        const idleForeFwd = isVendor ? 0.62 : isPolice ? 0.36 : 0.48;

        // 1. Base Idle Pose
        let lUpLeg = [0.09, -0.99, 0.06];
        let lShin = [0.07, -0.99, -0.03];
        let lFootPitch = 0;
        let rUpLeg = [-0.09, -0.99, -0.05];
        let rShin = [-0.07, -0.99, -0.04];
        let rFootPitch = 0;

        let lArm = [armFlare + Math.sin(tLocal * idleFreq) * 0.07, -0.89, 0.14 + idleWave * 0.14];
        let lFore = [armFlare * 0.55, -0.74, idleForeFwd + idleWave * 0.16];
        let rArm = [-armFlare - Math.sin(tLocal * idleFreq) * 0.07, -0.88, 0.16 - idleWave * 0.14];
        let rFore = [-armFlare * 0.52, -0.72, idleForeFwd - idleWave * 0.16];

        let bodyBounceY = Math.abs(Math.sin(tLocal * idleFreq)) * (isKid ? 1.5 : 0.95);
        let bodyPitchX = Math.sin(tLocal * idleFreq) * 0.03;
        let bodyRollZ = weightShift * 0.038;
        let torsoTwistY = idleWave * 0.08;
        let sideShiftX = weightShift * 0.55 * (1 - this.sitBlend) * (1 - this.moveBlend);
        let shoulderLift = Math.sin(tLocal * idleFreq) * 0.035;
        let headExtraRx = 0;
        let headExtraRz = 0;

        // 2. NPC Work Actions (clean model-space poses for sweeping & wrench repair)
        if (isSweeping) {
          const sw = stylizedWave(tLocal * 4.4, 1.65);
          lArm = [0.16 + sw * 0.22, -0.68, 0.70 + sw * 0.15];
          lFore = [0.04 + sw * 0.25, -0.35, 0.90];
          rArm = [-0.18 + sw * 0.26, -0.64, 0.72 - sw * 0.12];
          rFore = [-0.08 + sw * 0.28, -0.32, 0.92];
          bodyPitchX = 0.14 + Math.abs(sw) * 0.05;
          torsoTwistY = sw * 0.24;
          bodyBounceY = Math.abs(Math.sin(tLocal * 4.4)) * 0.8;
        } else if (isRepairing) {
          const wr = Math.sin(tLocal * 7.2);
          lUpLeg = [0.14, -0.84, 0.52];
          lShin = [0.10, -0.88, -0.45];
          rUpLeg = [-0.14, -0.84, 0.52];
          rShin = [-0.10, -0.88, -0.45];
          lArm = [0.22, -0.62, 0.75];
          lFore = [0.05, -0.25, 0.96];
          rArm = [-0.22, -0.52 + wr * 0.22, 0.80];
          rFore = [-0.08, -0.15 + wr * 0.34, 0.94];
          bodyBounceY = -2.2;
          bodyPitchX = 0.26;
        }

        // 3. Smooth Stylized Walk & Energetic Run
        if (this.moveBlend > 0.01) {
          const sp = this.sprintBlend;
          const stepWave = stylizedWave(this.stepPhase, 1.75 + sp * 0.25);
          const legAmp = 0.68 + sp * 0.28;
          const armAmp = 0.88 + sp * 0.36;
          const legAng = stepWave * legAmp;
          const armAng = -stepWave * armAmp;

          // Smooth continuous knee bend (peaks on recovery swing, zero discontinuous snap)
          const lSwingUp = 0.5 + 0.5 * Math.sin(this.stepPhase - 0.55);
          const rSwingUp = 0.5 + 0.5 * Math.sin(this.stepPhase + Math.PI - 0.55);
          const lKneeLag = -0.10 - (0.32 + sp * 0.36) * lSwingUp;
          const rKneeLag = -0.10 - (0.32 + sp * 0.36) * rSwingUp;

          // Forearms always flex forward (never hyperextend backward)
          const lElbowBend = 0.24 + sp * 0.38 + Math.max(0, armAng) * (0.38 + sp * 0.22);
          const rElbowBend = 0.24 + sp * 0.38 + Math.max(0, -armAng) * (0.38 + sp * 0.22);
          const flare = 0.26 + sp * 0.08;

          const mvLUpLeg = [0.09, -Math.cos(legAng), Math.sin(legAng)];
          const mvLShin = [0.08, -Math.cos(legAng + lKneeLag), Math.sin(legAng + lKneeLag)];
          const mvRUpLeg = [-0.09, -Math.cos(-legAng), Math.sin(-legAng)];
          const mvRShin = [-0.08, -Math.cos(-legAng + rKneeLag), Math.sin(-legAng + rKneeLag)];

          const mvLArm = [flare, -Math.cos(armAng), Math.sin(armAng)];
          const mvLFore = [flare * 0.72, -Math.cos(armAng + lElbowBend), Math.sin(armAng + lElbowBend)];
          const mvRArm = [-flare, -Math.cos(-armAng), Math.sin(-armAng)];
          const mvRFore = [-flare * 0.72, -Math.cos(-armAng + rElbowBend), Math.sin(-armAng + rElbowBend)];

          const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
          const mb = this.moveBlend;
          lUpLeg = mix(lUpLeg, mvLUpLeg, mb);
          lShin = mix(lShin, mvLShin, mb);
          rUpLeg = mix(rUpLeg, mvRUpLeg, mb);
          rShin = mix(rShin, mvRShin, mb);
          lArm = mix(lArm, mvLArm, mb);
          lFore = mix(lFore, mvLFore, mb);
          rArm = mix(rArm, mvRArm, mb);
          rFore = mix(rFore, mvRFore, mb);

          lFootPitch = stepWave * (0.38 + sp * 0.16) * mb;
          rFootPitch = -stepWave * (0.38 + sp * 0.16) * mb;

          const strideHop = Math.abs(stepWave) * (2.1 + sp * 1.8);
          bodyBounceY = bodyBounceY * (1 - mb) + strideHop * mb;
          bodyPitchX = bodyPitchX * (1 - mb) + (0.08 + sp * 0.16) * mb;
          bodyRollZ = bodyRollZ * (1 - mb) + stepWave * (0.055 + sp * 0.04) * mb;
          torsoTwistY = torsoTwistY * (1 - mb) + (-stepWave * (0.14 + sp * 0.10)) * mb;
          shoulderLift = shoulderLift * (1 - mb) + Math.abs(stepWave) * (0.04 + sp * 0.05) * mb;
        }

        // 4. Emotes & NPC Interaction Gestures (blended cleanly when standing/idle)
        const eb = this.emoteBlend * (1 - this.moveBlend);
        if (eb > 0.01) {
          let emLArm = lArm, emLFore = lFore, emRArm = rArm, emRFore = rFore;
          let emLUpLeg = lUpLeg, emLShin = lShin, emRUpLeg = rUpLeg, emRShin = rShin;
          let emBounce = bodyBounceY, emPitch = bodyPitchX, emRoll = bodyRollZ, emTwist = torsoTwistY;

          if (isEmotingDance || isGestureDance) {
            const beat = stylizedWave(timeSec * 8.4, 1.85);
            emBounce = Math.abs(Math.sin(timeSec * 8.4)) * 3.1;
            emRoll = beat * 0.12;
            emTwist = beat * 0.22;
            headExtraRz = -beat * 0.20 * eb;
            headExtraRx = Math.sin(timeSec * 16.8) * 0.12 * eb;
            if (Math.random() < dt * 6 && distToCam < 600) {
              this.spawnVoxelPuff((Math.random() - 0.5) * 16, 18, (Math.random() - 0.5) * 16, 0, 22, 0, 0.46);
            }
            emLArm = [0.42, 0.38 + beat * 0.48, 0.42];
            emLFore = [0.28, 0.70 + beat * 0.36, 0.36];
            emRArm = [-0.42, 0.38 - beat * 0.48, 0.42];
            emRFore = [-0.28, 0.70 - beat * 0.36, 0.36];
            emLUpLeg = [0.12, -0.88, Math.max(0, beat) * 0.46];
            emLShin = [0.08, -0.94, -Math.max(0, beat) * 0.34];
            emRUpLeg = [-0.12, -0.88, Math.max(0, -beat) * 0.46];
            emRShin = [-0.08, -0.94, -Math.max(0, -beat) * 0.34];
          } else if (isEmotingWave || isGestureWave) {
            const chop = stylizedWave(timeSec * 12.2, 1.8);
            emBounce = Math.abs(Math.sin(timeSec * 6.1)) * 1.4;
            emRoll = 0.05;
            if (Math.random() < dt * 4 && distToCam < 600) {
              this.spawnVoxelPuff(-10, 32, 4, (Math.random() - 0.5) * 8, 16, 4, 0.4);
            }
            emRArm = [-0.45 - chop * 0.26, 0.58 + chop * 0.25, 0.52];
            emRFore = [-0.36 - chop * 0.34, 0.78 + chop * 0.18, 0.44];
          } else if (isEmotingCheer) {
            const pulse = stylizedWave(timeSec * 9.0, 1.6);
            emBounce = Math.abs(Math.sin(timeSec * 9.0)) * 2.2;
            emLArm = [0.46, 0.58 + pulse * 0.20, 0.48];
            emLFore = [0.18, 0.88, 0.40];
            emRArm = [-0.46, 0.58 + pulse * 0.20, 0.48];
            emRFore = [-0.18, 0.88, 0.40];
          } else if (isEmotingSnack) {
            const sip = stylizedWave(timeSec * 5.5, 1.5);
            emRArm = [-0.22, -0.35 + sip * 0.15, 0.88];
            emRFore = [0.10, 0.65 + sip * 0.25, 0.68];
            headExtraRx = (-0.12 + sip * 0.10) * eb;
          } else if (isGestureSalute) {
            emRArm = [-0.62, 0.32, 0.58];
            emRFore = [0.58, 0.58, 0.48];
            emLArm = [0.18, -0.96, 0.06];
            emLFore = [0.12, -0.94, 0.22];
            emPitch = -0.04;
          } else if (isGestureServe) {
            const bow = Math.sin(Math.min(1, (this.gestureUntil - nowSec) / 1.5) * Math.PI);
            emLArm = [0.28, -0.45, 0.84];
            emLFore = [0.12, -0.10, 0.98];
            emRArm = [-0.28, -0.45, 0.84];
            emRFore = [-0.12, -0.10, 0.98];
            emPitch = 0.16 * bow;
            headExtraRx = 0.14 * bow * eb;
          } else if (isTalking || (isVendor && Math.sin(tLocal * 0.9) > 0.25)) {
            const chatBeat = stylizedWave(tLocal * 8.4, 1.65);
            headExtraRx = Math.sin(tLocal * 9.5) * 0.11 * eb;
            emLArm = [0.26, -0.58 + chatBeat * 0.20, 0.72];
            emLFore = [0.10, -0.20 + chatBeat * 0.32, 0.94];
            emRArm = [-0.26, -0.58 - chatBeat * 0.20, 0.72];
            emRFore = [-0.10, -0.20 - chatBeat * 0.32, 0.94];
          }

          const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
          lArm = mix(lArm, emLArm, eb);
          lFore = mix(lFore, emLFore, eb);
          rArm = mix(rArm, emRArm, eb);
          rFore = mix(rFore, emRFore, eb);
          lUpLeg = mix(lUpLeg, emLUpLeg, eb);
          lShin = mix(lShin, emLShin, eb);
          rUpLeg = mix(rUpLeg, emRUpLeg, eb);
          rShin = mix(rShin, emRShin, eb);
          bodyBounceY = bodyBounceY * (1 - eb) + emBounce * eb;
          bodyPitchX = bodyPitchX * (1 - eb) + emPitch * eb;
          bodyRollZ = bodyRollZ * (1 - eb) + emRoll * eb;
          torsoTwistY = torsoTwistY * (1 - eb) + emTwist * eb;
        }

        // 5. Parcel Carry Override
        if (c.carryingParcel && !isEmotingWave && !isGestureWave) {
          lArm = [0.12, -0.26, 0.95];
          lFore = [-0.12, 0.04, 0.98];
          rArm = [-0.12, -0.26, 0.95];
          rFore = [0.12, 0.04, 0.98];
        }

        // 6. Jump (Ascend -> Fall) & Landing Squash Absorption
        if (this.airBlend > 0.01) {
          const ascendT = smoothStep01(clamp01(rawJumpVel / 70 + 0.5));
          const jumpLUpLeg = [0.14, -0.58 - (1 - ascendT) * 0.16, 0.78];
          const jumpLShin = [0.10, -0.82, -0.52];
          const jumpRUpLeg = [-0.14, -0.86 + (1 - ascendT) * 0.12, -0.45 * ascendT + 0.32 * (1 - ascendT)];
          const jumpRShin = [-0.10, -0.86, -0.48];
          const jumpLArm = [0.68, 0.35 + ascendT * 0.25, 0.48];
          const jumpLFore = [0.55, 0.58, 0.54];
          const jumpRArm = [-0.68, 0.35 + ascendT * 0.25, 0.48];
          const jumpRFore = [-0.55, 0.58, 0.54];

          const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
          const ab = this.airBlend;
          lUpLeg = mix(lUpLeg, jumpLUpLeg, ab);
          lShin = mix(lShin, jumpLShin, ab);
          rUpLeg = mix(rUpLeg, jumpRUpLeg, ab);
          rShin = mix(rShin, jumpRShin, ab);
          lArm = mix(lArm, jumpLArm, ab);
          lFore = mix(lFore, jumpLFore, ab);
          rArm = mix(rArm, jumpRArm, ab);
          rFore = mix(rFore, jumpRFore, ab);
          lFootPitch = lFootPitch * (1 - ab) - 0.35 * ab;
          rFootPitch = rFootPitch * (1 - ab) - 0.35 * ab;
          bodyBounceY *= (1 - ab);
          bodyPitchX = bodyPitchX * (1 - ab) + (-0.08 * ascendT + 0.08 * (1 - ascendT)) * ab;
          torsoTwistY *= (1 - ab);
          shoulderLift += 0.09 * ab;
          headExtraRx += (-0.12 * ascendT + 0.10 * (1 - ascendT)) * ab;
        } else {
          if (this.landingSquash > 0.90 && distToCam < 600) {
            for (let b = 0; b < 5; b++) {
              const ang = (b / 5) * Math.PI * 2 + Math.random() * 0.4;
              this.spawnVoxelPuff(Math.cos(ang) * 6, 1.4, Math.sin(ang) * 6, Math.cos(ang) * 28, 16, Math.sin(ang) * 28, 0.42);
            }
          }
          if (this.landingSquash > 0.02 && this.sitBlend < 0.2) {
            const sq = smoothStep01(this.landingSquash);
            const crouchT = sq * (1 - this.moveBlend * 0.55);
            const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
            lUpLeg = mix(lUpLeg, [0.16, -0.78, 0.60], crouchT);
            lShin = mix(lShin, [0.12, -0.82, -0.55], crouchT);
            rUpLeg = mix(rUpLeg, [-0.16, -0.78, 0.60], crouchT);
            rShin = mix(rShin, [-0.12, -0.82, -0.55], crouchT);
            lArm = mix(lArm, [armFlare + 0.25, -0.68, 0.46], crouchT);
            rArm = mix(rArm, [-armFlare - 0.25, -0.68, 0.46], crouchT);
            bodyBounceY -= 3.0 * crouchT;
            bodyPitchX += 0.22 * crouchT;
            headExtraRx += 0.14 * crouchT;
          }
        }

        // 7. Seated & Sit-Down / Stand-Up Transitions
        const sb = this.sitBlend;
        if (sb > 0.001) {
          const sitAnkleSway = Math.sin(tLocal * 1.8) * 0.05;
          const sitHandShift = Math.sin(tLocal * 1.15) * 0.07;
          const sitLUpLeg = [0.09, -0.06, 0.99];
          const sitLShin = [0.05, -0.97, 0.15 + sitAnkleSway];
          const sitRUpLeg = [-0.09, -0.06, 0.99];
          const sitRShin = [-0.05, -0.97, 0.15 - sitAnkleSway];

          let sitLArm = [0.15, -0.68, 0.72 + sitHandShift];
          let sitLFore = [-0.06, -0.28, 0.95];
          let sitRArm = [-0.15, -0.68, 0.72 - sitHandShift];
          let sitRFore = [0.06, -0.28, 0.95];

          if (isEmotingWave || isGestureWave) {
            const chop = stylizedWave(timeSec * 12.2, 1.8);
            sitRArm = [-0.42 - chop * 0.24, 0.56 + chop * 0.22, 0.54];
            sitRFore = [-0.34 - chop * 0.30, 0.76 + chop * 0.18, 0.44];
          } else if (isTalking) {
            const cb = stylizedWave(timeSec * 8.4, 1.6);
            sitRArm = [-0.20, -0.45 - cb * 0.18, 0.84];
            sitRFore = [0.04, -0.10 - cb * 0.28, 0.96];
          }

          const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
          lUpLeg = mix(lUpLeg, sitLUpLeg, sb);
          lShin = mix(lShin, sitLShin, sb);
          rUpLeg = mix(rUpLeg, sitRUpLeg, sb);
          rShin = mix(rShin, sitRShin, sb);
          lArm = mix(lArm, sitLArm, sb);
          lFore = mix(lFore, sitLFore, sb);
          rArm = mix(rArm, sitRArm, sb);
          rFore = mix(rFore, sitRFore, sb);
          lFootPitch *= (1 - sb);
          rFootPitch *= (1 - sb);

          const sitPelvisOffset = seatProf.pelvisY - standingPelvisY;
          bodyBounceY = bodyBounceY * (1 - sb) + (sitPelvisOffset + Math.sin(tLocal * 2.0) * 0.22) * sb;
          const transitionLean = (this.sitPhase === 'sit_down' || this.sitPhase === 'stand_up')
            ? Math.sin(this.sitProgress * Math.PI) * 0.22
            : 0;
          bodyPitchX = bodyPitchX * (1 - sb) + (0.04 * sb) + transitionLean;
          bodyRollZ = bodyRollZ * (1 - sb) + Math.sin(tLocal * 1.4) * 0.02 * sb;
        }

        // Apply Torso, Shoulders & Head first, update matrices, then solve limb chains cleanly
        setBoneRestEuler(this.bones.Spine, this.restQuats.Spine, bodyPitchX * 0.38, torsoTwistY * 0.55 * (1 - sb), bodyRollZ * 0.45);
        setBoneRestEuler(this.bones.Spine2, this.restQuats.Spine2, bodyPitchX * 0.24, torsoTwistY * 0.45 * (1 - sb), bodyRollZ * 0.35);
        setBoneRestEuler(this.bones.LeftShoulder, this.restQuats.LeftShoulder, 0, 0, shoulderLift);
        setBoneRestEuler(this.bones.RightShoulder, this.restQuats.RightShoulder, 0, 0, -shoulderLift);
        setBoneRestEuler(this.bones.Neck, this.restQuats.Neck, this.lookPitch * 0.4 + headExtraRx * 0.35, this.lookYaw * 0.45 - torsoTwistY * 0.35, headExtraRz * 0.3);
        setBoneRestEuler(this.bones.Head, this.restQuats.Head, this.lookPitch * 0.6 + headExtraRx * 0.65, this.lookYaw * 0.65 - torsoTwistY * 0.45, headExtraRz * 0.7);

        this.modelGroup.updateMatrixWorld(true);

        if (hasLegs) {
          poseLegChain(this.modelGroup, this.bones.LeftUpLeg, this.bones.LeftLeg, this.bones.LeftFoot, lUpLeg, lShin, lFootPitch);
          poseLegChain(this.modelGroup, this.bones.RightUpLeg, this.bones.RightLeg, this.bones.RightFoot, rUpLeg, rShin, rFootPitch);
        }
        if (hasArms && !c.arrested) {
          poseArmChain(this.modelGroup, this.bones.LeftArm, this.bones.LeftForeArm, this.bones.LeftHand, 1, lArm, lFore);
          poseArmChain(this.modelGroup, this.bones.RightArm, this.bones.RightForeArm, this.bones.RightHand, -1, rArm, rFore);
        }

        this.avatarHolder.position.x = sideShiftX;
        this.avatarHolder.position.y += bodyBounceY;
        this.avatarHolder.rotation.x = bodyPitchX * 0.45;
        this.avatarHolder.rotation.z = bodyRollZ * 0.45;

        if (this.airBlend > 0.05) {
          const st = 1 + 0.09 * this.airBlend;
          const sq = 1 - 0.055 * this.airBlend;
          this.avatarHolder.scale.set(sq, st, sq);
        } else {
          const breathY = sb > 0.5
            ? Math.sin(tLocal * 2.0) * 0.018
            : (!effMoving && !isEmotingDance)
            ? Math.sin(tLocal * 3.1) * 0.032
            : (effMoving ? Math.sin(this.stepPhase * 2) * 0.032 : 0);
          const sq = this.landingSquash * (1 - sb);
          const scaleY = 1.0 + breathY - sq * 0.14;
          const scaleXZ = 1.0 - breathY * 0.45 + sq * 0.10;
          this.avatarHolder.scale.set(scaleXZ, scaleY, scaleXZ);
        }
      } else {
        // Vehicle seating postures (cars, buses, trucks & bikes)
        if (isBike && this.bones.Spine) {
          setBoneRestEuler(this.bones.Spine, this.restQuats.Spine, 0.20, 0, 0);
        }
        this.modelGroup.updateMatrixWorld(true);

        if (hasLegs) {
          if (isBike) {
            poseLegChain(this.modelGroup, this.bones.LeftUpLeg, this.bones.LeftLeg, this.bones.LeftFoot, [0.30, -0.22, 0.93], [0.03, -0.88, -0.47], 0);
            poseLegChain(this.modelGroup, this.bones.RightUpLeg, this.bones.RightLeg, this.bones.RightFoot, [-0.30, -0.22, 0.93], [-0.03, -0.88, -0.47], 0);
          } else {
            poseLegChain(this.modelGroup, this.bones.LeftUpLeg, this.bones.LeftLeg, this.bones.LeftFoot, [0.10, -0.08, 0.99], [0.0, -0.68, 0.73], 0);
            poseLegChain(this.modelGroup, this.bones.RightUpLeg, this.bones.RightLeg, this.bones.RightFoot, [-0.10, -0.08, 0.99], [0.0, -0.68, 0.73], 0);
          }
        }
        if (hasArms && !c.arrested) {
          if (isBike) {
            poseArmChain(this.modelGroup, this.bones.LeftArm, this.bones.LeftForeArm, this.bones.LeftHand, 1, [-0.08, -0.68, 0.73], [-0.06, -0.46, 0.88]);
            poseArmChain(this.modelGroup, this.bones.RightArm, this.bones.RightForeArm, this.bones.RightHand, -1, [0.08, -0.68, 0.73], [0.06, -0.46, 0.88]);
          } else {
            poseArmChain(this.modelGroup, this.bones.LeftArm, this.bones.LeftForeArm, this.bones.LeftHand, 1, [-0.14, -0.35, 0.93], [-0.22, -0.05, 0.97]);
            poseArmChain(this.modelGroup, this.bones.RightArm, this.bones.RightForeArm, this.bones.RightHand, -1, [0.14, -0.35, 0.93], [0.22, -0.05, 0.97]);
          }
        }
      }

      if (c.arrested && hasArms) {
        // Hands raised in arrest surrender pose
        poseArmChain(this.modelGroup, this.bones.LeftArm, this.bones.LeftForeArm, this.bones.LeftHand, 1, [0.55, 0.75, 0.35], [0.25, 0.92, 0.25]);
        poseArmChain(this.modelGroup, this.bones.RightArm, this.bones.RightForeArm, this.bones.RightHand, -1, [-0.55, 0.75, 0.35], [-0.25, 0.92, 0.25]);
      }
    }

    // Subtle upper-body look-around / turn anticipation + natural eye blinking & smile morphs
    if (this.morphMeshes.length > 0 && (isPreview || isSelf || distToCam < 480)) {
      this.blinkTimer -= dt;
      let blinkVal = 0.0;
      if (this.blinkTimer <= 0) {
        blinkVal = 1.0 - Math.abs(this.blinkTimer + 0.08) / 0.08;
        blinkVal = Math.max(0, Math.min(1, blinkVal));
        if (this.blinkTimer < -0.16) {
          this.blinkTimer = 3.2 + Math.random() * 3.8;
        }
      }

      const smileTarget = (activeEmote && (activeEmote.emote === 'heart' || activeEmote.emote === 'laugh')) ? 0.72 : 0.22;
      const mouthTalk = c.typing ? (Math.sin(timeSec * 12) * 0.25 + 0.25) : 0.0;

      for (const m of this.morphMeshes) {
        const dict = m.morphTargetDictionary;
        const inf = m.morphTargetInfluences;
        if (dict.eyesClosed !== undefined) inf[dict.eyesClosed] = blinkVal;
        if (dict.mouthSmile !== undefined) inf[dict.mouthSmile] = smileTarget;
        if (dict.mouthOpen !== undefined) inf[dict.mouthOpen] = mouthTalk;
      }
    }
  }

  dispose() {
    if (this.mixer) this.mixer.stopAllAction();
    this.engine.charactersRoot.remove(this.root);
  }
}

const engineRigMaps = new WeakMap();

function getRigMap(engine) {
  let map = engineRigMaps.get(engine);
  if (!map) {
    map = new Map();
    engineRigMaps.set(engine, map);
  }
  return map;
}

function dirToYaw(dir) {
  if (dir === 'right') return Math.PI / 2;
  if (dir === 'up') return Math.PI;
  if (dir === 'left') return -Math.PI / 2;
  return 0;
}

export function drawCharacter(engine, c, timeSec, isSelf, isSelected, opts = {}) {
  humanAssets.ensureLoaded();
  const map = getRigMap(engine);
  const key = c.id || 'preview';
  let inst = map.get(key);
  const distToCam = opts.distToCam !== undefined ? opts.distToCam : 0;

  if (!opts.isPreview && !isSelf && distToCam > 1180) {
    if (inst) {
      inst.lastSeenMs = performance.now();
      inst.root.visible = false;
    }
    return;
  }

  if (!inst) {
    inst = new CharacterRigInstance(key, c, engine);
    map.set(key, inst);
  }

  const dt = opts.dt !== undefined ? opts.dt : 0.016;
  const groundY = opts.groundY !== undefined
    ? opts.groundY
    : (window.WorldRenderer ? window.WorldRenderer.getGroundHeight(c.x, c.y) : 0);

  const activeEmote = opts.activeEmote || null;
  inst.update(c, dt, timeSec, isSelf, isSelected, distToCam, groundY, activeEmote, opts);
}

export function triggerCharacterGesture(engine, entityId, gesture = 'wave', durationSec = 2.0) {
  const inst = getRigMap(engine).get(entityId);
  if (inst) {
    inst.triggerGesture(gesture, durationSec, performance.now() / 1000);
  }
}

export function pruneStaleCharacters(engine, activeIdsSet) {
  const map = getRigMap(engine);
  for (const [id, inst] of map) {
    if (id !== 'preview' && !activeIdsSet.has(id)) {
      inst.dispose();
      map.delete(id);
    }
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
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

function formatNpcBadge(c) {
  if (!c.isNpc) return c.name;
  const icons = {
    police: c.vehicle && c.vehicle !== 'none' ? '🚓' : '👮',
    doctor: '🩺',
    vendor: '🍢',
    market_vendor: c.sellItem || '🛒',
    parcel: '📦',
    ranger: '🌿',
    sweeper: '🧹',
    technician: '🔧',
    kid: '🧒',
    civilian: '🧑',
    chef: '🍜',
    shrine: '⛩️',
    arcade: '🎮',
    driver: '🚕',
    rider: '🏍️',
    cyclist: '🚲'
  };
  const icon = icons[c.roleType] || '';
  const tag = c.role || 'NPC';
  return `${icon ? icon + ' ' : ''}${c.name} [${tag}]`;
}

export function drawCharacterOverlay(ctx, projFeet, projHead, c, isSelf, bubbles, activeEmote, nowMs) {
  if (!projHead || !projHead.visible) return;

  const cx = projHead.x;
  const footX = projFeet ? projFeet.x : cx;
  const footY = projFeet ? projFeet.y : projHead.y + 44;

  const displayName = formatNpcBadge(c);
  ctx.save();
  ctx.font = '600 11px "Segoe UI", sans-serif';
  const nameW = ctx.measureText(displayName).width + 14;
  const ny = footY + 14;
  const npcPillColors = {
    police: 'rgba(14, 116, 144, 0.92)',
    doctor: 'rgba(5, 150, 105, 0.92)',
    vendor: 'rgba(217, 119, 6, 0.92)',
    parcel: 'rgba(202, 138, 4, 0.92)',
    ranger: 'rgba(16, 185, 129, 0.9)'
  };
  ctx.fillStyle = isSelf
    ? 'rgba(244, 114, 182, 0.92)'
    : c.isNpc
    ? npcPillColors[c.roleType] || 'rgba(245, 158, 11, 0.88)'
    : 'rgba(15, 23, 42, 0.82)';
  drawRoundedRect(ctx, footX - nameW / 2, ny - 9, nameW, 18, 9);
  ctx.fill();
  ctx.fillStyle = isSelf ? '#0f172a' : '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayName, footX, ny);

  if (c.status) {
    ctx.font = '500 9.5px "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(203, 213, 225, 0.95)';
    ctx.fillText(c.status, footX, ny + 15);
  }

  if (c.itemBadge) {
    ctx.font = '15px sans-serif';
    ctx.fillText(c.itemBadge, cx + 22, (projHead.y + footY) * 0.5);
  }
  ctx.restore();

  let baseY = projHead.y - 12;

  if (c.typing) {
    ctx.save();
    ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
    drawRoundedRect(ctx, cx - 20, baseY - 24, 40, 22, 11);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const pulse = Math.sin(nowMs / 160 - i * 0.9) * 2;
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(cx - 8 + i * 8, baseY - 13 + pulse, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    baseY -= 28;
  }

  if (activeEmote && nowMs - activeEmote.startedAt < 2400) {
    const t = (nowMs - activeEmote.startedAt) / 2400;
    const lift = t * 28;
    const alpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(EMOTE_ICONS[activeEmote.emote] || '✨', cx, baseY - 8 - lift);
    ctx.restore();
  }

  if (!bubbles || bubbles.length === 0) return;

  ctx.save();
  ctx.font = '500 12px "Segoe UI", "Yu Gothic", sans-serif';
  let offsetY = baseY;

  for (let idx = bubbles.length - 1; idx >= 0; idx--) {
    const b = bubbles[idx];
    const age = nowMs - b.createdAt;
    if (age > 7500) continue;
    const alpha = age > 6200 ? Math.max(0, 1 - (age - 6200) / 1300) : 1;

    const lines = wrapText(ctx, b.text, 175);
    const lineH = 16;
    const boxW = Math.min(200, Math.max(54, ...lines.map((l) => ctx.measureText(l).width)) + 20);
    const boxH = lines.length * lineH + 12;

    ctx.globalAlpha = alpha;
    const bx = cx - boxW / 2;
    const by = offsetY - boxH;

    ctx.fillStyle = b.isWhisper ? 'rgba(109, 40, 217, 0.94)' : 'rgba(255, 255, 255, 0.96)';
    drawRoundedRect(ctx, bx, by, boxW, boxH, 10);
    ctx.fill();

    ctx.strokeStyle = b.isWhisper ? '#c4b5fd' : 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (idx === bubbles.length - 1) {
      ctx.fillStyle = b.isWhisper ? 'rgba(109, 40, 217, 0.94)' : 'rgba(255, 255, 255, 0.96)';
      ctx.beginPath();
      ctx.moveTo(cx - 5, offsetY);
      ctx.lineTo(cx + 5, offsetY);
      ctx.lineTo(cx, offsetY + 6);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = b.isWhisper ? '#f5f3ff' : '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let li = 0; li < lines.length; li++) {
      ctx.fillText(lines[li], cx, by + 8 + li * lineH + lineH / 2 - 2);
    }

    offsetY = by - 6;
  }
  ctx.restore();
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const test = current ? current + ' ' + word : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        let slice = '';
        for (const ch of word) {
          if (ctx.measureText(slice + ch).width > maxWidth) {
            lines.push(slice);
            slice = ch;
          } else {
            slice += ch;
          }
        }
        current = slice;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

window.CharacterRenderer = {
  drawCharacter,
  drawCharacterOverlay,
  triggerCharacterGesture,
  pruneStaleCharacters,
  humanAssets,
  EMOTE_ICONS
};
