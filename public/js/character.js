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

const CLIP_PATHS = {
  m_idle: '/assets/animations/M_Standing_Idle_001.glb',
  m_idle_look: '/assets/animations/M_Standing_Idle_Variations_001.glb',
  m_walk: '/assets/animations/M_Walk_001.glb',
  m_run: '/assets/animations/M_Run_001.glb',
  m_jump: '/assets/animations/M_Walk_Jump_001.glb',
  m_talk: '/assets/animations/M_Talking_Variations_001.glb',
  m_wave: '/assets/animations/M_Standing_Expressions_001.glb',
  m_dance: '/assets/animations/M_Dances_001.glb',

  f_idle: '/assets/animations/F_Standing_Idle_001.glb',
  f_idle_look: '/assets/animations/F_Standing_Idle_Variations_001.glb',
  f_walk: '/assets/animations/F_Walk_002.glb',
  f_run: '/assets/animations/F_Run_001.glb',
  f_jump: '/assets/animations/F_Walk_Jump_001.glb',
  f_talk: '/assets/animations/F_Talking_Variations_001.glb',
  f_dance: '/assets/animations/F_Dances_001.glb'
};

function normalizeClipInPlace(clip) {
  if (!clip) return null;
  const cloned = clip.clone();
  for (const track of cloned.tracks) {
    // Keep vertical hip bob (Y) while stripping horizontal root translation (X/Z)
    if (track.name === 'Hips.position' || track.name.endsWith('.Hips.position')) {
      const vals = track.values;
      if (vals.length >= 3) {
        const baseX = vals[0];
        const baseZ = vals[2];
        for (let i = 0; i < vals.length; i += 3) {
          vals[i] = baseX;
          vals[i + 2] = baseZ;
        }
      }
    }
  }
  return cloned;
}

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

    const loadClip = (key, url) =>
      this.loader.loadAsync(url).then((gltf) => {
        if (gltf.animations && gltf.animations[0]) {
          this.clips.set(key, normalizeClipInPlace(gltf.animations[0]));
        }
      }).catch((err) => {
        console.warn('Animation load warning:', key, err);
      });

    // Core high-priority assets load first so characters & preview appear quickly
    Promise.all([
      loadModel('female', MODEL_PATHS.female),
      loadModel('male', MODEL_PATHS.male),
      loadClip('f_idle', CLIP_PATHS.f_idle),
      loadClip('m_idle', CLIP_PATHS.m_idle),
      loadClip('f_walk', CLIP_PATHS.f_walk),
      loadClip('m_walk', CLIP_PATHS.m_walk),
      loadClip('f_run', CLIP_PATHS.f_run),
      loadClip('m_run', CLIP_PATHS.m_run)
    ]).then(() => {
      this.coreReady = true;
      for (const cb of this.onReadyCallbacks) cb();
      this.onReadyCallbacks = [];

      // Lazy-load secondary models, look-around idles, jump, talking & dance clips
      Promise.all([
        loadModel('alt', MODEL_PATHS.alt),
        loadClip('f_idle_look', CLIP_PATHS.f_idle_look),
        loadClip('m_idle_look', CLIP_PATHS.m_idle_look),
        loadClip('f_jump', CLIP_PATHS.f_jump),
        loadClip('m_jump', CLIP_PATHS.m_jump),
        loadClip('f_talk', CLIP_PATHS.f_talk),
        loadClip('m_talk', CLIP_PATHS.m_talk),
        loadClip('m_wave', CLIP_PATHS.m_wave),
        loadClip('f_dance', CLIP_PATHS.f_dance),
        loadClip('m_dance', CLIP_PATHS.m_dance)
      ]);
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
    if (actionName === 'wave' && gender === 'female') {
      return this.clips.get('f_talk') || this.clips.get('m_wave');
    }
    return this.clips.get(p + actionName) || this.clips.get((gender === 'female' ? 'm_' : 'f_') + actionName) || null;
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

const _aimPosA = new THREE.Vector3();
const _aimPosB = new THREE.Vector3();
const _aimCurDir = new THREE.Vector3();
const _aimTargetDir = new THREE.Vector3();
const _aimRootQuat = new THREE.Quaternion();
const _aimBoneQuat = new THREE.Quaternion();
const _aimParentQuat = new THREE.Quaternion();
const _aimDeltaQuat = new THREE.Quaternion();

function aimBoneToward(modelRoot, bone, childBone, dx, dy, dz) {
  if (!modelRoot || !bone || !childBone) return;
  modelRoot.updateMatrixWorld(true);
  bone.getWorldPosition(_aimPosA);
  childBone.getWorldPosition(_aimPosB);
  _aimCurDir.subVectors(_aimPosB, _aimPosA);
  if (_aimCurDir.lengthSq() < 1e-8) return;
  _aimCurDir.normalize();

  _aimTargetDir.set(dx, dy, dz).normalize();
  modelRoot.getWorldQuaternion(_aimRootQuat);
  _aimTargetDir.applyQuaternion(_aimRootQuat);

  _aimDeltaQuat.setFromUnitVectors(_aimCurDir, _aimTargetDir);
  bone.getWorldQuaternion(_aimBoneQuat);
  bone.parent.getWorldQuaternion(_aimParentQuat);
  _aimBoneQuat.premultiply(_aimDeltaQuat);
  bone.quaternion.copy(_aimParentQuat.invert().multiply(_aimBoneQuat));
  modelRoot.updateMatrixWorld(true);
}

function voxelBeatWave(phase, stepsPerHalf = 5) {
  const stepUnit = Math.PI / stepsPerHalf;
  const qPhase = Math.round(phase / stepUnit) * stepUnit;
  const blended = phase * 0.24 + qPhase * 0.76;
  return Math.tanh(Math.sin(blended) * 2.2) / Math.tanh(2.2);
}

function getSeatPoseProfile(seatId, ageRatio = 1.0) {
  const id = String(seatId || '');
  // Bench seat top surface is base + 17.0 (world.js:1278); stool cushion top is base + 21.5
  if (id.startsWith('bench')) {
    return { pelvisY: 17.6 * (0.9 + 0.1 * ageRatio), forwardOff: 1.8, approachOff: 6.5 };
  }
  if (id.startsWith('seat')) {
    return { pelvisY: 21.4 * (0.9 + 0.1 * ageRatio), forwardOff: 0.6, approachOff: 5.5 };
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
    this.morphMeshes = [];
    this.shadowMeshes = [];
    this.lastCastShadow = true;
    this.builtSig = '';
    this.yaw = dirToYaw(c.dir);
    this.roleSeed = (c.id || 'p').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    this.animState = 'idle';
    this.moveBlend = 0;
    this.sprintBlend = 0;
    this.sitPhase = 'none'; // 'none' | 'approach' | 'sit_down' | 'seated' | 'stand_up'
    this.sitProgress = 0;
    this.sitBlend = 0;
    this.prevSittingOn = null;
    this.activeSeatId = null;
    this.visX = c.x || 0;
    this.visZ = c.y || 0;
    this.visInitialized = false;
    this.blinkTimer = 1.5 + Math.random() * 3.5;
    this.idleLookTimer = 1.8 + (this.roleSeed % 5) * 0.5;
    this.lookHoldUntil = 0;
    this.lookTargetYaw = 0;
    this.lookTargetPitch = 0;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.stepPhase = Math.random() * Math.PI * 2;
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
    this.mixer = new THREE.AnimationMixer(model);

    // Pre-bind available clips
    this.syncActions(gender);
  }

  syncActions(gender) {
    if (!this.mixer) return;
    for (const key of ['idle', 'idle_look', 'walk', 'run', 'jump', 'talk', 'wave', 'dance']) {
      if (!this.actions[key]) {
        const clip = humanAssets.getClip(gender, key);
        if (clip) {
          this.actions[key] = this.mixer.clipAction(clip);
        }
      }
    }
  }

  fadeTo(key, fadeDur = 0.22, timeScale = 1.0, loopOnce = false) {
    const next = this.actions[key];
    if (!next) return false;
    if (this.currentActionKey === key) {
      next.setEffectiveTimeScale(timeScale);
      return true;
    }

    const prev = this.actions[this.currentActionKey];
    next.enabled = true;
    next.setEffectiveTimeScale(timeScale);
    next.setEffectiveWeight(1.0);
    if (loopOnce) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    next.reset().play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fadeDur, true);
    }
    this.currentActionKey = key;
    return true;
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

    // Keep clean neutral standing clip on mixer so our Animation State Machine drives crisp deterministic poses
    const isApproachingSeat = this.sitPhase === 'approach';
    const effMoving = !isCar && !isBike && ((Boolean(c.moving) && this.sitBlend < 0.2) || isApproachingSeat);
    const isAirborne = (c.jumpY || 0) > 1.0 && !isSitting && desiredVehicle === 'none';
    if (!isAirborne && this.wasAirborne) {
      this.landingSquash = 1.0;
    }
    this.wasAirborne = isAirborne;
    this.landingSquash = Math.max(0, this.landingSquash - dt * 6.0);

    const isEmotingDance = activeEmote && (timeSec * 1000 - activeEmote.startedAtMs < 2400) &&
      (activeEmote.emote === 'music' || activeEmote.emote === 'sakura' || activeEmote.emote === 'laugh');
    const isEmotingWave = !isEmotingDance && activeEmote && (timeSec * 1000 - activeEmote.startedAtMs < 2400);
    const isGestureActive = timeSec < this.gestureUntil;
    const isTalking = Boolean(c.typing) || (isGestureActive && this.gestureType === 'talk');

    this.fadeTo('idle', 0.16, 1.0, false);

    // LOD Mixer Update
    if (this.mixer) {
      const wantShadow = !isPreview && (isSelf || distToCam < 480);
      if (this.lastCastShadow !== wantShadow) {
        this.lastCastShadow = wantShadow;
        for (const m of this.shadowMeshes) m.castShadow = wantShadow;
      }
      if (isPreview || isSelf || distToCam < 820) {
        this.mixer.update(dt);
      } else {
        this.lodAccumulator += dt;
        if (this.lodAccumulator >= 0.05) {
          this.mixer.update(this.lodAccumulator);
          this.lodAccumulator = 0;
        }
      }
    }

    // Update 3D Voxel Particle Puffs (subtle footstep dust, jump bursts & emote sparkles)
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

    // Smooth transition weights between Idle <-> Walk <-> Run
    this.moveBlend += ((effMoving ? 1 : 0) - this.moveBlend) * Math.min(1, dt * 11);
    this.sprintBlend += ((effMoving && c.sprinting ? 1 : 0) - this.sprintBlend) * Math.min(1, dt * 9);

    if (isCar) this.animState = 'drive_car';
    else if (isBike) this.animState = 'ride_bike';
    else if (this.sitPhase !== 'none') this.animState = this.sitPhase;
    else if (isAirborne) this.animState = 'jump_air';
    else if (effMoving) this.animState = c.sprinting ? 'run' : 'walk';
    else if (isEmotingDance) this.animState = 'dance';
    else if (isEmotingWave || (isGestureActive && this.gestureType === 'wave')) this.animState = 'wave';
    else if (isTalking) this.animState = 'talk';
    else this.animState = 'idle';

    // Animation State Execution (Minecraft-inspired Stylized Kinetic Identity with smooth Sit/Stand/Move/Jump blending)
    if (!isCar && !isBike && this.modelGroup && (isPreview || isSelf || distToCam < 820)) {
      const hasLegs = Boolean(this.bones.LeftUpLeg && this.bones.LeftLeg && this.bones.RightUpLeg && this.bones.RightLeg);
      const hasArms = Boolean(this.bones.LeftArm && this.bones.LeftForeArm && this.bones.RightArm && this.bones.RightForeArm);
      const phaseOffset = (this.roleSeed % 17) * 0.37;
      const tLocal = timeSec + phaseOffset;

      if (effMoving) {
        const rate = 8.4 + this.sprintBlend * 4.8 + (c.ageGroup === 'kid' ? 1.4 : 0);
        this.stepPhase += dt * rate;
        const curStepBucket = Math.floor(this.stepPhase / Math.PI);
        if (curStepBucket !== this.lastPuffPhase && this.sitBlend < 0.2) {
          this.lastPuffPhase = curStepBucket;
          const sideOff = curStepBucket % 2 === 0 ? 3.8 : -3.8;
          this.spawnVoxelPuff(sideOff, 1.8, -4.0, (Math.random() - 0.5) * 12, 12 + Math.random() * 8, -14, 0.38);
        }
      } else if (this.moveBlend < 0.04) {
        this.stepPhase = 0;
      }

      // Curious Head-Snap Look-Around (both when Idle and gently when Seated)
      if (!effMoving && !isEmotingDance && !isEmotingWave && !isAirborne) {
        this.idleLookTimer -= dt;
        if (this.idleLookTimer <= 0) {
          this.lookHoldUntil = timeSec + 1.35;
          this.idleLookTimer = 1.65 + Math.random() * 1.5;
          const maxYaw = this.sitBlend > 0.5 ? 0.55 : 0.72;
          this.lookTargetYaw = (Math.random() > 0.5 ? 1 : -1) * (0.32 + Math.random() * maxYaw * 0.58);
          this.lookTargetPitch = (Math.random() - 0.5) * 0.28;
        }
        if (timeSec > this.lookHoldUntil) {
          this.lookTargetYaw = 0;
          this.lookTargetPitch = 0;
        }
      } else {
        this.lookTargetYaw = 0;
        this.lookTargetPitch = 0;
      }
      const headSnapRate = Math.min(1, dt * 16);
      this.lookYaw += (this.lookTargetYaw - this.lookYaw) * headSnapRate;
      this.lookPitch += (this.lookTargetPitch - this.lookPitch) * headSnapRate;
      if (this.bones.Neck) {
        this.bones.Neck.rotation.y += this.lookYaw * 0.45;
        this.bones.Neck.rotation.x += this.lookPitch * 0.4;
      }
      if (this.bones.Head) {
        this.bones.Head.rotation.y += this.lookYaw * 0.65;
        this.bones.Head.rotation.x += this.lookPitch * 0.6;
      }

      // Default standing/idle vectors with bold Minecraft-inspired stance & role variations
      const isKid = c.ageGroup === 'kid';
      const isVendor = c.roleType === 'market_vendor' || c.roleType === 'vendor' || c.roleType === 'chef';
      const isPolice = c.roleType === 'police';
      const idleWave = voxelBeatWave(tLocal * (isKid ? 4.6 : 3.6), 6);
      const weightShift = Math.sin(tLocal * 1.45);
      const armSpread = isPolice ? 0.44 : isKid ? 0.62 : 0.54;
      const idleForeZ = isVendor ? 0.88 : isPolice ? 0.68 : 0.82;

      let lUpLeg = [0.15, -0.97, 0.14];
      let lShin = [0.14, -0.99, 0.04];
      let rUpLeg = [-0.15, -0.97, -0.10];
      let rShin = [-0.14, -0.99, -0.05];

      let lArm = [armSpread + Math.sin(tLocal * 3.6) * 0.10, -0.78, 0.24 + idleWave * 0.24];
      let lFore = [armSpread * 0.62, -0.44, idleForeZ + idleWave * 0.26];
      let rArm = [-armSpread - Math.sin(tLocal * 3.6) * 0.10, -0.76, 0.28 - idleWave * 0.24];
      let rFore = [-armSpread * 0.58, -0.38, idleForeZ - idleWave * 0.26];

      let bodyBounceY = Math.abs(Math.sin(tLocal * (isKid ? 4.6 : 3.6))) * (isKid ? 2.4 : 1.9);
      let bodyPitchX = Math.sin(tLocal * 3.6) * 0.045;
      let bodyRollZ = weightShift * 0.065;
      let torsoTwistY = idleWave * 0.14;
      let sideShiftX = weightShift * 0.85 * (1 - this.sitBlend) * (1 - this.moveBlend);

      if (isAirborne) {
        lUpLeg = [0.16, -0.74, 0.72];
        lShin = [0.14, -0.88, 0.24];
        rUpLeg = [-0.16, -0.82, -0.56];
        rShin = [-0.14, -0.90, -0.38];
        lArm = [0.72, 0.46, 0.50];
        lFore = [0.62, 0.54, 0.56];
        rArm = [-0.72, 0.46, 0.50];
        rFore = [-0.62, 0.54, 0.56];
        bodyBounceY = 0;
        bodyPitchX = -0.10;
        torsoTwistY = 0;
      } else {
        if (this.landingSquash > 0.90) {
          for (let b = 0; b < 5; b++) {
            const ang = (b / 5) * Math.PI * 2 + Math.random() * 0.4;
            this.spawnVoxelPuff(Math.cos(ang) * 6, 1.4, Math.sin(ang) * 6, Math.cos(ang) * 28, 16, Math.sin(ang) * 28, 0.45);
          }
        }

        // Physical landing knee-bend crouch absorption when returning to ground
        if (this.landingSquash > 0.02 && this.moveBlend < 0.4) {
          const sq = this.landingSquash;
          lUpLeg = [0.18, -0.84, 0.50 * sq];
          lShin = [0.14, -0.86, -0.52 * sq];
          rUpLeg = [-0.18, -0.84, 0.50 * sq];
          rShin = [-0.14, -0.86, -0.52 * sq];
          lArm = [armSpread + 0.22 * sq, -0.68, 0.45];
          rArm = [-armSpread - 0.22 * sq, -0.68, 0.45];
          bodyBounceY -= 3.2 * sq;
          bodyPitchX += 0.24 * sq;
        }

        if (this.moveBlend > 0.01) {
          // Bold Minecraft-inspired Walk <-> Run cycle via sprintBlend and idle <-> move via moveBlend
          const stepWave = voxelBeatWave(this.stepPhase, c.sprinting ? 4 : 5);
          const legAmp = 0.72 + this.sprintBlend * 0.24;
          const armAmp = 0.96 + this.sprintBlend * 0.28;
          const legAng = stepWave * legAmp;
          const armAng = -stepWave * armAmp;
          const lKneeLift = legAng > 0 ? 0.22 : -0.26;
          const rKneeLift = -legAng > 0 ? 0.22 : -0.26;
          const flare = 0.34 + this.sprintBlend * 0.08;

          const mvLUpLeg = [0.11, -Math.cos(legAng), Math.sin(legAng)];
          const mvLShin = [0.10, -Math.cos(legAng + lKneeLift), Math.sin(legAng + lKneeLift)];
          const mvRUpLeg = [-0.11, -Math.cos(-legAng), Math.sin(-legAng)];
          const mvRShin = [-0.10, -Math.cos(-legAng + rKneeLift), Math.sin(-legAng + rKneeLift)];

          const mvLArm = [flare, -Math.cos(armAng), Math.sin(armAng)];
          const mvLFore = [flare * 0.78, -Math.cos(armAng + 0.22), Math.sin(armAng + 0.22)];
          const mvRArm = [-flare, -Math.cos(-armAng), Math.sin(-armAng)];
          const mvRFore = [-flare * 0.78, -Math.cos(-armAng + 0.22), Math.sin(-armAng + 0.22)];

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

          const strideHop = Math.abs(stepWave) * (2.6 + this.sprintBlend * 1.7);
          bodyBounceY = bodyBounceY * (1 - mb) + strideHop * mb;
          bodyPitchX = bodyPitchX * (1 - mb) + (0.10 + this.sprintBlend * 0.18) * mb;
          bodyRollZ = bodyRollZ * (1 - mb) + stepWave * (0.08 + this.sprintBlend * 0.05) * mb;
          torsoTwistY = torsoTwistY * (1 - mb) + stepWave * (0.20 + this.sprintBlend * 0.10) * mb;
        } else if (isEmotingDance) {
          const beat = voxelBeatWave(timeSec * 8.6, 8);
          bodyBounceY = Math.abs(Math.sin(timeSec * 8.6)) * 3.2;
          bodyRollZ = beat * 0.14;
          if (Math.random() < dt * 6) {
            this.spawnVoxelPuff((Math.random() - 0.5) * 16, 18, (Math.random() - 0.5) * 16, 0, 22, 0, 0.5);
          }
          if (this.bones.Head) {
            this.bones.Head.rotation.z += -beat * 0.24;
            this.bones.Head.rotation.x += Math.sin(timeSec * 17.2) * 0.15;
          }
          lArm = [0.44, 0.35 + beat * 0.45, 0.42];
          lFore = [0.34, 0.65 + beat * 0.40, 0.35];
          rArm = [-0.44, 0.35 - beat * 0.45, 0.42];
          rFore = [-0.34, 0.65 - beat * 0.40, 0.35];
          lUpLeg = [0.14, -0.90, Math.max(0, beat) * 0.48];
          rUpLeg = [-0.14, -0.90, Math.max(0, -beat) * 0.48];
        } else if (isEmotingWave || (isGestureActive && this.gestureType === 'wave')) {
          const chop = voxelBeatWave(timeSec * 13.0, 7);
          bodyBounceY = Math.abs(Math.sin(timeSec * 6.5)) * 1.5;
          if (Math.random() < dt * 5) {
            this.spawnVoxelPuff(-10, 32, 4, (Math.random() - 0.5) * 8, 16, 4, 0.42);
          }
          rArm = [-0.38 - chop * 0.28, 0.62 + chop * 0.25, 0.56];
          rFore = [-0.34 - chop * 0.34, 0.78 + chop * 0.20, 0.48];
        } else if (isTalking || (isVendor && !effMoving && Math.sin(tLocal * 0.9) > 0.25)) {
          const chatBeat = voxelBeatWave(tLocal * 9.0, 8);
          if (this.bones.Head) {
            this.bones.Head.rotation.x += Math.sin(tLocal * 10) * 0.15;
          }
          lArm = [0.28, -0.58 + chatBeat * 0.22, 0.72];
          lFore = [0.12, -0.20 + chatBeat * 0.34, 0.94];
          rArm = [-0.28, -0.58 - chatBeat * 0.22, 0.72];
          rFore = [-0.12, -0.20 - chatBeat * 0.34, 0.94];
        }

        if (c.carryingParcel && !isEmotingWave) {
          lArm = [0.10, -0.22, 0.96];
          lFore = [-0.10, 0.02, 0.98];
          rArm = [-0.10, -0.22, 0.96];
          rFore = [0.10, 0.02, 0.98];
        }
      }

      // Blend cleanly into Seated Pose during approach -> sit_down -> seated -> stand_up
      const sb = this.sitBlend;
      if (sb > 0.001) {
        const sitAnkleSway = Math.sin(tLocal * 1.8) * 0.06;
        const sitHandShift = Math.sin(tLocal * 1.15) * 0.08;
        const sitLUpLeg = [0.10, -0.06, 0.99];
        const sitLShin = [0.06, -0.97, 0.16 + sitAnkleSway];
        const sitRUpLeg = [-0.10, -0.06, 0.99];
        const sitRShin = [-0.06, -0.97, 0.16 - sitAnkleSway];

        let sitLArm = [0.16, -0.68, 0.72 + sitHandShift];
        let sitLFore = [-0.08, -0.28, 0.95];
        let sitRArm = [-0.16, -0.68, 0.72 - sitHandShift];
        let sitRFore = [0.08, -0.28, 0.95];

        if (isEmotingWave || (isGestureActive && this.gestureType === 'wave')) {
          const chop = voxelBeatWave(timeSec * 12.5, 7);
          sitRArm = [-0.38 - chop * 0.26, 0.58 + chop * 0.22, 0.58];
          sitRFore = [-0.32 - chop * 0.32, 0.76 + chop * 0.18, 0.48];
        } else if (isTalking) {
          const cb = voxelBeatWave(timeSec * 8.5, 8);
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

        const sitPelvisOffset = seatProf.pelvisY - standingPelvisY;
        bodyBounceY = bodyBounceY * (1 - sb) + (sitPelvisOffset + Math.sin(tLocal * 2.0) * 0.25) * sb;
        const transitionLean = (this.sitPhase === 'sit_down' || this.sitPhase === 'stand_up')
          ? Math.sin(this.sitProgress * Math.PI) * 0.19
          : 0;
        bodyPitchX = bodyPitchX * (1 - sb) + (0.04 * sb) + transitionLean;
        bodyRollZ = bodyRollZ * (1 - sb) + Math.sin(tLocal * 1.4) * 0.02 * sb;
      }

      if (hasLegs) {
        aimBoneToward(this.modelGroup, this.bones.LeftUpLeg, this.bones.LeftLeg, lUpLeg[0], lUpLeg[1], lUpLeg[2]);
        aimBoneToward(this.modelGroup, this.bones.LeftLeg, this.bones.LeftFoot, lShin[0], lShin[1], lShin[2]);
        aimBoneToward(this.modelGroup, this.bones.RightUpLeg, this.bones.RightLeg, rUpLeg[0], rUpLeg[1], rUpLeg[2]);
        aimBoneToward(this.modelGroup, this.bones.RightLeg, this.bones.RightFoot, rShin[0], rShin[1], rShin[2]);
      }
      if (hasArms && !c.arrested) {
        aimBoneToward(this.modelGroup, this.bones.LeftArm, this.bones.LeftForeArm, lArm[0], lArm[1], lArm[2]);
        aimBoneToward(this.modelGroup, this.bones.LeftForeArm, this.bones.LeftHand, lFore[0], lFore[1], lFore[2]);
        aimBoneToward(this.modelGroup, this.bones.RightArm, this.bones.RightForeArm, rArm[0], rArm[1], rArm[2]);
        aimBoneToward(this.modelGroup, this.bones.RightForeArm, this.bones.RightHand, rFore[0], rFore[1], rFore[2]);
      }

      if (this.bones.Spine) {
        this.bones.Spine.rotation.y += torsoTwistY * 0.55 * (1 - sb);
      }
      if (this.bones.Spine2) {
        this.bones.Spine2.rotation.y += torsoTwistY * 0.45 * (1 - sb);
      }

      this.avatarHolder.position.x = sideShiftX;
      this.avatarHolder.position.y += bodyBounceY;
      this.avatarHolder.rotation.x = bodyPitchX;
      this.avatarHolder.rotation.z = bodyRollZ;

      // Landing knee-absorption squash & stretch + subtle breathing
      if (isAirborne) {
        this.avatarHolder.scale.set(0.92, 1.11, 0.92);
      } else {
        const breathY = sb > 0.5
          ? Math.sin(tLocal * 2.0) * 0.022
          : (!effMoving && !isEmotingDance)
          ? Math.sin(tLocal * 3.6) * 0.048
          : (effMoving ? Math.sin(this.stepPhase * 2) * 0.040 : 0);
        const sq = this.landingSquash * (1 - sb);
        const scaleY = 1.0 + breathY - sq * 0.16;
        const scaleXZ = 1.0 - breathY * 0.45 + sq * 0.12;
        this.avatarHolder.scale.set(scaleXZ, scaleY, scaleXZ);
      }
    }

    // Vehicle posture overrides (preserved intact for cars, buses, trucks & bikes)
    if ((isCar || isBike) && this.modelGroup && this.bones.LeftUpLeg && this.bones.RightUpLeg) {
      if (isBike && this.bones.Spine) {
        this.bones.Spine.rotation.x += 0.20;
      }

      if (isBike) {
        aimBoneToward(this.modelGroup, this.bones.LeftUpLeg, this.bones.LeftLeg, 0.30, -0.22, 0.93);
        aimBoneToward(this.modelGroup, this.bones.LeftLeg, this.bones.LeftFoot, 0.03, -0.88, -0.47);
        aimBoneToward(this.modelGroup, this.bones.RightUpLeg, this.bones.RightLeg, -0.30, -0.22, 0.93);
        aimBoneToward(this.modelGroup, this.bones.RightLeg, this.bones.RightFoot, -0.03, -0.88, -0.47);

        aimBoneToward(this.modelGroup, this.bones.LeftArm, this.bones.LeftForeArm, -0.08, -0.68, 0.73);
        aimBoneToward(this.modelGroup, this.bones.LeftForeArm, this.bones.LeftHand, -0.06, -0.46, 0.88);
        aimBoneToward(this.modelGroup, this.bones.RightArm, this.bones.RightForeArm, 0.08, -0.68, 0.73);
        aimBoneToward(this.modelGroup, this.bones.RightForeArm, this.bones.RightHand, 0.06, -0.46, 0.88);
      } else {
        aimBoneToward(this.modelGroup, this.bones.LeftUpLeg, this.bones.LeftLeg, 0.10, -0.08, 0.99);
        aimBoneToward(this.modelGroup, this.bones.LeftLeg, this.bones.LeftFoot, 0.0, -0.68, 0.73);
        aimBoneToward(this.modelGroup, this.bones.RightUpLeg, this.bones.RightLeg, -0.10, -0.08, 0.99);
        aimBoneToward(this.modelGroup, this.bones.RightLeg, this.bones.RightFoot, 0.0, -0.68, 0.73);

        aimBoneToward(this.modelGroup, this.bones.LeftArm, this.bones.LeftForeArm, -0.14, -0.35, 0.93);
        aimBoneToward(this.modelGroup, this.bones.LeftForeArm, this.bones.LeftHand, -0.22, -0.05, 0.97);
        aimBoneToward(this.modelGroup, this.bones.RightArm, this.bones.RightForeArm, 0.14, -0.35, 0.93);
        aimBoneToward(this.modelGroup, this.bones.RightForeArm, this.bones.RightHand, 0.22, -0.05, 0.97);
      }
    }

    if (c.arrested && this.bones.LeftArm && this.bones.RightArm) {
      // Hands raised in arrest surrender pose
      this.bones.LeftArm.rotation.z = 1.15;
      this.bones.RightArm.rotation.z = -1.15;
      if (this.bones.LeftForeArm) this.bones.LeftForeArm.rotation.z = 1.05;
      if (this.bones.RightForeArm) this.bones.RightForeArm.rotation.z = -1.05;
    }

    if (c.isNpc && !c.moving && (c.workAction === 'sweep' || c.workAction === 'repair') && this.bones.RightArm) {
      this.bones.RightArm.rotation.x = -0.65 + Math.sin(timeSec * 5.0) * 0.35;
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
