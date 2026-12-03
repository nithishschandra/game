import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function hexToThreeColor(hex) {
  return new THREE.Color(hex || '#ffffff');
}

function createSkyDome() {
  const geo = new THREE.SphereGeometry(4800, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSkyTop: { value: new THREE.Color(0.03, 0.04, 0.11) },
      uSkyHorizon: { value: new THREE.Color(0.11, 0.15, 0.30) }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      void main() {
        float h = normalize(vWorldPos).y;
        float t = smoothstep(-0.04, 0.58, h);
        gl_FragColor = vec4(mix(uSkyHorizon, uSkyTop, t), 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

export function createEngine(canvas, opts = {}) {
  const isPreview = Boolean(opts.isPreview);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = isPreview ? 1.15 : 1.08;
  renderer.shadowMap.enabled = !isPreview;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const maxDpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(maxDpr);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0f152b, 700, 2300);

  // Environment IBL for realistic skin speculars, glass, cars & wet roads
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = isPreview ? 0.85 : 0.65;
  roomEnv.dispose();
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(44, 1, isPreview ? 0.1 : 6.0, isPreview ? 250 : 6500);

  const skyDome = createSkyDome();
  if (!isPreview) {
    scene.add(skyDome);
  } else {
    scene.background = new THREE.Color(0x13182e);
  }

  // Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0x8fb8ff, 0x20263a, isPreview ? 1.1 : 0.72);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xfff1dd, isPreview ? 2.1 : 1.65);
  dirLight.position.set(180, 320, 210);
  if (!isPreview) {
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    const d = 480;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.camera.near = 20;
    dirLight.shadow.camera.far = 1400;
    dirLight.shadow.bias = -0.0004;
    dirLight.shadow.normalBias = 0.025;
    dirLight.shadow.radius = 2.5;
  }
  scene.add(dirLight);
  scene.add(dirLight.target);

  // Subtle cool rim/fill light for cinematic depth on human silhouettes
  const fillLight = new THREE.DirectionalLight(isPreview ? 0x99ccff : 0x7aa2f7, isPreview ? 0.95 : 0.45);
  fillLight.position.set(-160, 140, -180);
  scene.add(fillLight);

  // Local atmospheric streetlamp point lights that follow camera
  const localLights = [];
  if (!isPreview) {
    for (let i = 0; i < 4; i++) {
      const pl = new THREE.PointLight(0xffcb77, 0.0, 280, 1.6);
      scene.add(pl);
      localLights.push(pl);
    }
  }

  // Retained Scene Hierarchy
  const worldRoot = new THREE.Group();
  const dynamicWorldRoot = new THREE.Group();
  const charactersRoot = new THREE.Group();
  scene.add(worldRoot);
  scene.add(dynamicWorldRoot);
  scene.add(charactersRoot);

  // Occlusion tracker: building groups & materials that fade if blocking camera->player ray
  const occludables = [];
  const raycaster = new THREE.Raycaster();
  const tempVec = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  const projVec = new THREE.Vector3();
  let viewportW = 0;
  let viewportH = 0;

  function setSize(w, h) {
    const cssW = Math.max(1, Math.round(w));
    const cssH = Math.max(1, Math.round(h));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetBufW = Math.max(1, Math.round(cssW * dpr));
    const targetBufH = Math.max(1, Math.round(cssH * dpr));
    if (viewportW !== cssW || viewportH !== cssH || canvas.width !== targetBufW || canvas.height !== targetBufH) {
      viewportW = cssW;
      viewportH = cssH;
      renderer.setPixelRatio(dpr);
      renderer.setSize(cssW, cssH, false);
      camera.aspect = cssW / cssH;
      camera.updateProjectionMatrix();
    }
  }
  setSize(canvas.clientWidth || canvas.width || 1, canvas.clientHeight || canvas.height || 1);

  function registerOccludable(group, materials) {
    occludables.push({ group, materials, currentOpacity: 1.0 });
  }

  function updateOcclusion(camEye, targetPos) {
    if (isPreview || !targetPos || occludables.length === 0) return;

    const pVec = new THREE.Vector3(targetPos.x, (targetPos.y || 0) + 22, targetPos.z);
    const eVec = new THREE.Vector3(camEye[0], camEye[1], camEye[2]);
    camDir.subVectors(pVec, eVec);
    const dist = camDir.length();
    if (dist < 10) return;
    camDir.normalize();

    const occludedSet = new Set();
    // Check intersection between camera and player (leave small buffer around player)
    for (const item of occludables) {
      const box = item.group.userData.worldBox;
      if (!box) continue;
      // Bounding proximity check around camera-to-player ray before intersecting child meshes
      const minX = Math.min(eVec.x, pVec.x) - 45;
      const maxX = Math.max(eVec.x, pVec.x) + 45;
      const minZ = Math.min(eVec.z, pVec.z) - 45;
      const maxZ = Math.max(eVec.z, pVec.z) + 45;
      if (box.max.x >= minX && box.min.x <= maxX && box.max.z >= minZ && box.min.z <= maxZ) {
        raycaster.set(eVec, camDir);
        raycaster.far = dist - 10;
        const hits = raycaster.intersectObject(item.group, true);
        if (hits.length > 0) {
          occludedSet.add(item);
        }
      }
    }

    for (const item of occludables) {
      const want = occludedSet.has(item) ? 0.26 : 1.0;
      if (Math.abs(item.currentOpacity - want) > 0.01) {
        item.currentOpacity += (want - item.currentOpacity) * 0.22;
        const isTrans = item.currentOpacity < 0.99;
        for (const m of item.materials) {
          m.transparent = isTrans || Boolean(m.userData.baseTransparent);
          m.opacity = isTrans ? item.currentOpacity * (m.userData.baseOpacity ?? 1.0) : (m.userData.baseOpacity ?? 1.0);
          m.depthWrite = !isTrans && (m.userData.baseDepthWrite !== false);
        }
      }
    }
  }

  function beginFrame(w, h, eye, look, fovDeg, env, playerFocusPos = null) {
    setSize(w, h);
    if (Math.abs(camera.fov - fovDeg) > 0.05) {
      camera.fov = fovDeg;
      camera.updateProjectionMatrix();
    }
    camera.position.set(eye[0], eye[1], eye[2]);
    camera.lookAt(look[0], look[1], look[2]);
    camera.updateMatrixWorld(true);

    if (env) {
      if (!isPreview) {
        skyDome.position.set(eye[0], 0, eye[2]);
        skyDome.material.uniforms.uSkyTop.value.setRGB(env.skyTop[0], env.skyTop[1], env.skyTop[2]);
        skyDome.material.uniforms.uSkyHorizon.value.setRGB(env.skyHorizon[0], env.skyHorizon[1], env.skyHorizon[2]);

        scene.fog.color.setRGB(env.fogColor[0], env.fogColor[1], env.fogColor[2]);
        scene.fog.near = env.fogNear;
        scene.fog.far = env.fogFar;

        scene.environmentIntensity = env.envIntensity ?? 0.65;
        renderer.toneMappingExposure = env.exposure ?? 1.08;
      }

      hemiLight.color.setRGB(env.skyAmbient[0], env.skyAmbient[1], env.skyAmbient[2]);
      hemiLight.groundColor.setRGB(env.groundAmbient[0], env.groundAmbient[1], env.groundAmbient[2]);
      hemiLight.intensity = env.hemiIntensity ?? (isPreview ? 1.15 : 1.35);

      dirLight.color.setRGB(env.lightColor[0], env.lightColor[1], env.lightColor[2]);
      dirLight.intensity = env.dirIntensity ?? (isPreview ? 2.1 : 1.75);

      const lx = env.lightDir[0], ly = env.lightDir[1], lz = env.lightDir[2];
      dirLight.position.set(look[0] + lx * 420, ly * 480, look[2] + lz * 420);
      dirLight.target.position.set(look[0], 0, look[2]);
      dirLight.target.updateMatrixWorld();

      if (!isPreview && env.glowAlpha !== undefined) {
        const lampStrength = env.glowAlpha > 0.5 ? 240.0 * env.glowAlpha : 0.0;
        for (let i = 0; i < localLights.length; i++) {
          const pl = localLights[i];
          pl.intensity = lampStrength;
          const ang = (i / localLights.length) * Math.PI * 2;
          pl.position.set(look[0] + Math.cos(ang) * 140, 68, look[2] + Math.sin(ang) * 140);
        }
      }
    }

    if (playerFocusPos) {
      updateOcclusion(eye, playerFocusPos);
    }
  }

  function render() {
    renderer.render(scene, camera);
  }

  function project(wx, wy, wz) {
    projVec.set(wx, wy, wz).project(camera);
    if (projVec.z > 1.0 || projVec.z < -1.0) {
      return { x: -9999, y: -9999, depth: 99999, visible: false };
    }
    const sx = (projVec.x * 0.5 + 0.5) * viewportW;
    const sy = (-projVec.y * 0.5 + 0.5) * viewportH;
    const dist = camera.position.distanceTo(tempVec.set(wx, wy, wz));
    return {
      x: sx,
      y: sy,
      depth: dist,
      visible: projVec.x >= -1.25 && projVec.x <= 1.25 && projVec.y >= -1.25 && projVec.y <= 1.25
    };
  }

  function raycastGround(clientX, clientY, rect, planeY = 0) {
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);
    const out = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, out)) return null;
    return { x: out.x, z: out.z };
  }

  function createTextureFromCanvas(srcCanvas, flipY = true) {
    const tex = new THREE.CanvasTexture(srcCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = flipY;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  }

  return {
    THREE,
    renderer,
    scene,
    camera,
    worldRoot,
    dynamicWorldRoot,
    charactersRoot,
    beginFrame,
    render,
    project,
    raycastGround,
    createTextureFromCanvas,
    registerOccludable,
    get viewportWidth() { return viewportW; },
    get viewportHeight() { return viewportH; }
  };
}

window.THREE = THREE;
window.GL3D = {
  createEngine,
  hexToThreeColor
};
