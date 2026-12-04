import * as THREE from 'three';

const vehicleTexCache = new Map();
const sharedGeoCache = new Map();

function getCachedGeo(key, builder) {
  if (!sharedGeoCache.has(key)) {
    sharedGeoCache.set(key, builder());
  }
  return sharedGeoCache.get(key);
}

function makeCanvasTexture(key, w, h, painter) {
  if (vehicleTexCache.has(key)) return vehicleTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  painter(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  vehicleTexCache.set(key, tex);
  return tex;
}

function getLicensePlateTex(isCommercial = false) {
  const key = isCommercial ? 'plate_comm' : 'plate_priv';
  return makeCanvasTexture(key, 128, 64, (ctx, w, h) => {
    ctx.fillStyle = isCommercial ? '#facc15' : '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isCommercial ? 'IND • TN 09' : 'IND • TN 01', w * 0.5, 22);
    ctx.font = 'bold 23px monospace';
    ctx.fillText(isCommercial ? 'N 2408' : 'AP 4821', w * 0.5, 50);
  });
}

function getGrilleTex() {
  return makeCanvasTexture('car_grille', 128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    for (let y = 6; y < h; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = 8; x < w; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });
}

function getPoliceDecalTex() {
  return makeCanvasTexture('police_decal', 256, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('தமிழ்நாடு காவல்  POLICE', w * 0.5, h * 0.5);
  });
}

function getBusRouteTex() {
  return makeCanvasTexture('bus_route', 256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('21G  சென்னை  MTC', w * 0.5, h * 0.5);
  });
}

function getTruckDecalTex() {
  return makeCanvasTexture('truck_decal', 256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 62, w, 14);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('தமிழ்நாடு விரைவு', w * 0.5, 42);
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText('TAMIL NADU EXPRESS LOGISTICS', w * 0.5, 88);
  });
}

function getAmbulanceDecalTex() {
  return makeCanvasTexture('amb_decal', 256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 42, w, 14);
    ctx.fillRect(26, 12, 10, 26);
    ctx.fillRect(18, 20, 26, 10);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('TN 108 அவசர உதவி', 58, 32);
  });
}

function createMaterials() {
  return {
    tire: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.06 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.9 }),
    brakeRotor: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.85 }),
    brakeCaliper: new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.4 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.14, metalness: 0.96 }),
    darkTrim: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.52, metalness: 0.25 }),
    matteMetal: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.72, metalness: 0.08 }),
    grille: new THREE.MeshStandardMaterial({ map: getGrilleTex(), roughness: 0.45, metalness: 0.75 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.52
    }),
    tintedGlass: new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.78
    }),
    tailLight: new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0xef4444,
      emissiveIntensity: 1.45,
      roughness: 0.18
    }),
    amberSignal: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.2
    })
  };
}

function buildAutoWheel(radius, width, mats, isHeavy = false, spokeCount = 5) {
  const wheelGroup = new THREE.Group();

  const tireGeo = getCachedGeo(`tire_${radius}_${width}`, () => {
    const pts = [
      new THREE.Vector2(radius * 0.62, -width * 0.46),
      new THREE.Vector2(radius * 0.96, -width * 0.48),
      new THREE.Vector2(radius, -width * 0.34),
      new THREE.Vector2(radius, width * 0.34),
      new THREE.Vector2(radius * 0.96, width * 0.48),
      new THREE.Vector2(radius * 0.62, width * 0.46)
    ];
    const g = new THREE.LatheGeometry(pts, 24);
    g.rotateZ(Math.PI / 2);
    return g;
  });

  const tire = new THREE.Mesh(tireGeo, mats.tire);
  tire.castShadow = true;
  wheelGroup.add(tire);

  const rimR = radius * 0.63;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, width * 0.76, 20, 1, true), mats.rim);
  barrel.rotation.z = Math.PI / 2;
  wheelGroup.add(barrel);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.28, rimR * 0.32, width * 0.82, 12), mats.matteMetal);
  hub.rotation.z = Math.PI / 2;
  wheelGroup.add(hub);

  const spokeGeo = new THREE.BoxGeometry(width * 0.14, rimR * 1.86, rimR * 0.16);
  for (let i = 0; i < spokeCount; i++) {
    const sp = new THREE.Mesh(spokeGeo, mats.rim);
    sp.rotation.x = (i * Math.PI) / spokeCount;
    sp.position.x = width * 0.24;
    wheelGroup.add(sp);
  }

  if (!isHeavy) {
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.76, rimR * 0.76, width * 0.14, 16), mats.brakeRotor);
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = width * 0.08;
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.24, rimR * 0.38, rimR * 0.26), mats.brakeCaliper);
    caliper.position.set(width * 0.12, rimR * 0.45, -rimR * 0.35);
    wheelGroup.add(rotor, caliper);
  }

  return wheelGroup;
}

function addPlateMesh(parent, x, y, z, rotY, isCommercial = false) {
  const mat = new THREE.MeshStandardMaterial({
    map: getLicensePlateTex(isCommercial),
    roughness: 0.35,
    metalness: 0.15
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), mat);
  plate.position.set(x, y, z);
  plate.rotation.y = rotY;
  parent.add(plate);
}

function buildSedanExtrudedHull(paintMat, width) {
  // Side silhouette in (Z-forward -> Shape X, Y-height -> Shape Y), extruded centered on Z then rotated to align with +Z forward
  const geo = getCachedGeo(`sedan_hull_${width}`, () => {
    const s = new THREE.Shape();
    s.moveTo(-21.2, 4.2);
    s.lineTo(-21.6, 8.6);
    s.lineTo(-20.4, 12.0); // Rear deck edge
    s.lineTo(-14.6, 12.6); // Trunk top
    s.lineTo(-8.8, 17.8);  // Fastback C-pillar slope
    s.lineTo(3.6, 18.0);   // Sleek roofline
    s.lineTo(10.8, 12.6);  // Raked windshield A-pillar
    s.lineTo(20.2, 10.6);  // Sculpted hood slope
    s.lineTo(21.6, 7.6);   // Nose tip
    s.lineTo(21.0, 4.2);   // Lower valence
    s.lineTo(17.8, 4.2);
    s.absarc(13.6, 4.4, 5.2, 0.05, Math.PI - 0.05, false); // Front wheel arch
    s.lineTo(-9.2, 4.2);
    s.absarc(-13.6, 4.4, 5.2, 0.05, Math.PI - 0.05, false); // Rear wheel arch
    s.closePath();

    const g = new THREE.ExtrudeGeometry(s, {
      depth: width - 2.0,
      bevelEnabled: true,
      bevelThickness: 1.0,
      bevelSize: 0.85,
      bevelSegments: 3,
      curveSegments: 14
    });
    g.translate(0, 0, -(width - 2.0) * 0.5);
    g.rotateY(-Math.PI / 2); // Shape +X becomes +Z forward
    return g;
  });

  const mesh = new THREE.Mesh(geo, paintMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildInteriorCabin(parent, mats, seatZ, includePassenger = true) {
  const dash = new THREE.Mesh(new THREE.BoxGeometry(16.5, 2.6, 4.2), mats.darkTrim);
  dash.position.set(0, 9.6, seatZ + 6.5);
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.24, 8, 16), mats.leather);
  wheelRim.position.set(0, 11.4, seatZ + 4.4);
  wheelRim.rotation.x = 0.55;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 3.2, 8), mats.matteMetal);
  col.rotation.x = 1.0;
  col.position.set(0, 10.4, seatZ + 5.6);
  parent.add(dash, wheelRim, col);

  const seatGeo = new THREE.BoxGeometry(5.2, 1.4, 4.6);
  const backGeo = new THREE.BoxGeometry(5.0, 5.8, 1.4);
  const dSeat = new THREE.Mesh(seatGeo, mats.leather);
  dSeat.position.set(0, 6.2, seatZ);
  const dBack = new THREE.Mesh(backGeo, mats.leather);
  dBack.position.set(0, 9.2, seatZ - 2.1);
  dBack.rotation.x = -0.16;
  parent.add(dSeat, dBack);

  if (includePassenger) {
    const rSeat = dSeat.clone();
    rSeat.position.set(0, 6.2, seatZ - 7.5);
    const rBack = dBack.clone();
    rBack.position.set(0, 9.2, seatZ - 9.6);
    parent.add(rSeat, rBack);
  }
}

function buildDamageVisuals(g, vehW, vehL, bumperMesh, windshieldMesh, headLights) {
  const scratchGroup = new THREE.Group();
  const scuffMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.72 });
  for (let i = 0; i < 4; i++) {
    const sc = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.75, 11), scuffMat);
    sc.position.set((i % 2 === 0 ? vehW * 0.5 + 0.1 : -vehW * 0.5 - 0.1), 7.5 + i * 0.8, (i - 1.5) * 6);
    sc.rotation.x = 0.18;
    scratchGroup.add(sc);
  }
  scratchGroup.visible = false;
  g.add(scratchGroup);

  const smokeGroup = new THREE.Group();
  const smokeMat = new THREE.MeshStandardMaterial({ color: 0x475569, transparent: true, opacity: 0.65, roughness: 0.95 });
  const smokePuffs = [];
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(2.6, 8, 6), smokeMat);
    puff.position.set((i - 1.5) * 2.0, 14 + i * 3.2, vehL * 0.36);
    smokeGroup.add(puff);
    smokePuffs.push(puff);
  }
  smokeGroup.visible = false;
  g.add(smokeGroup);

  const sparkMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.4, 0),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  sparkMesh.position.set(0, 10, vehL * 0.44);
  sparkMesh.visible = false;
  g.add(sparkMesh);

  g.userData.damageVisuals = {
    bumperMesh,
    windshieldMesh,
    headLights,
    scratchGroup,
    smokeGroup,
    smokePuffs,
    sparkMesh
  };
}

function buildSedanOrPolice(g, mats, accentColor, isPoliceCar) {
  const vehW = 22.8;
  const vehL = 44.0;
  const paintHex = isPoliceCar ? '#f8fafc' : (accentColor || '#2563eb');
  const bodyPaint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintHex),
    roughness: 0.18,
    metalness: 0.62,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04
  });

  const hull = buildSedanExtrudedHull(bodyPaint, vehW);
  g.add(hull);

  if (isPoliceCar) {
    // Authentic Tokyo Metropolitan Police two-tone black lower doors & fenders
    const lowerBlack = new THREE.Mesh(new THREE.BoxGeometry(vehW + 0.15, 5.4, 41.2), mats.darkTrim);
    lowerBlack.position.set(0, 6.7, 0);
    g.add(lowerBlack);

    const decalMat = new THREE.MeshBasicMaterial({ map: getPoliceDecalTex(), transparent: true });
    for (const side of [-1, 1]) {
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(18, 4.2), decalMat);
      dec.position.set(side * (vehW * 0.5 + 0.18), 8.2, -1);
      dec.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(dec);
    }
  }

  // Interior cabin & curved glass greenhouse
  buildInteriorCabin(g, mats, -2.5, true);

  const windshieldMesh = new THREE.Mesh(new THREE.PlaneGeometry(18.6, 8.8), mats.glass);
  windshieldMesh.position.set(0, 15.3, 7.2);
  windshieldMesh.rotation.x = -0.82;
  g.add(windshieldMesh);

  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(18.4, 8.2), mats.tintedGlass);
  rearGlass.position.set(0, 15.2, -11.6);
  rearGlass.rotation.x = 0.82;
  g.add(rearGlass);

  const sideWinGeo = getCachedGeo('sedan_side_win', () => {
    const s = new THREE.Shape();
    s.moveTo(-12.6, 12.6);
    s.lineTo(-8.2, 17.3);
    s.lineTo(3.2, 17.4);
    s.lineTo(8.8, 12.6);
    s.closePath();
    return new THREE.ShapeGeometry(s);
  });
  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(sideWinGeo, mats.tintedGlass);
    sw.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    sw.position.x = side * (vehW * 0.5 - 0.1);
    g.add(sw);

    // Side wing mirrors
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.0), bodyPaint);
    mirror.position.set(side * (vehW * 0.5 + 1.0), 12.8, 7.6);
    g.add(mirror);

    // Door seams & handles
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 2.2), mats.chrome);
    handle.position.set(side * (vehW * 0.5 + 0.06), 10.6, -1.2);
    g.add(handle);
  }

  // Front grille, sculpted bumper & splitter
  const grille = new THREE.Mesh(new THREE.BoxGeometry(11.5, 3.0, 1.0), mats.grille);
  grille.position.set(0, 7.8, 21.5);
  const grilleTrim = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.4, 0.6), mats.chrome);
  grilleTrim.position.set(0, 7.8, 21.3);
  const bumperMesh = new THREE.Mesh(new THREE.BoxGeometry(vehW + 0.6, 2.6, 2.6), mats.darkTrim);
  bumperMesh.position.set(0, 5.2, 21.4);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(vehW + 0.6, 2.8, 2.4), mats.darkTrim);
  rearBumper.position.set(0, 5.2, -21.2);
  g.add(grilleTrim, grille, bumperMesh, rearBumper);

  // Exhaust tips
  for (const sx of [-6.8, 6.8]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.0, 10), mats.chrome);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(sx, 4.3, -21.9);
    g.add(ex);
  }

  addPlateMesh(g, 0, 5.3, 22.8, 0, false);
  addPlateMesh(g, 0, 7.2, -22.5, Math.PI, false);

  // LED projector headlights & taillight bar
  const headLights = [];
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.7, roughness: 0.1 });
  for (const sx of [-7.8, 7.8]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.5, 1.2), hlMat.clone());
    hl.position.set(sx, 9.2, 20.9);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.5, 1.0), mats.tailLight);
    tl.position.set(sx, 9.8, -21.3);
    g.add(hl, tl);
    headLights.push(hl);
  }

  // Wheels + Brake Rotors
  const wheelW = 3.0;
  const wheelR = 4.6;
  const wheels = [];
  for (const sx of [-vehW * 0.45, vehW * 0.45]) {
    for (const sz of [-13.6, 13.6]) {
      const w = buildAutoWheel(wheelR, wheelW, mats, false, 5);
      w.position.set(sx, wheelR, sz);
      if (sx < 0) w.rotation.y = Math.PI;
      g.add(w);
      wheels.push(w);
    }
  }
  g.userData.wheels = wheels;

  if (isPoliceCar) {
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(12.6, 1.0, 2.8), mats.darkTrim);
    barBase.position.set(0, 18.8, -2.5);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.0 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 2.0 });
    const redBeacon = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.6, 2.5), redMat);
    redBeacon.position.set(-3.3, 19.6, -2.5);
    const blueBeacon = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.6, 2.5), blueMat);
    blueBeacon.position.set(3.3, 19.6, -2.5);
    g.add(barBase, redBeacon, blueBeacon);
    g.userData.redBeacon = redBeacon;
    g.userData.blueBeacon = blueBeacon;
  }

  buildDamageVisuals(g, vehW, vehL, bumperMesh, windshieldMesh, headLights);
}

function buildBus(g, mats) {
  const vehW = 26.0;
  const vehL = 62.0;
  const lowerGreen = new THREE.MeshPhysicalMaterial({ color: 0x059669, roughness: 0.28, metalness: 0.28, clearcoat: 0.9 });
  const upperCream = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.15, clearcoat: 0.85 });

  // Lower skirt & upper coach body
  const lower = new THREE.Mesh(new THREE.BoxGeometry(vehW, 10.5, vehL), lowerGreen);
  lower.position.set(0, 9.8, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;
  const upper = new THREE.Mesh(new THREE.BoxGeometry(vehW - 0.6, 11.5, vehL - 1.2), upperCream);
  upper.position.set(0, 20.6, -0.3);
  upper.castShadow = true;
  g.add(lower, upper);

  // Roof HVAC pods
  for (const pz of [-12, 8]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(14, 2.4, 12), mats.matteMetal);
    ac.position.set(0, 27.3, pz);
    g.add(ac);
  }

  // Interior driver area
  buildInteriorCabin(g, mats, 19.5, false);

  // Wrap-around passenger tinted glass & structural pillars
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(vehW - 0.2, 7.6, vehL - 6.0), mats.tintedGlass);
  sideWin.position.set(0, 19.8, -1.0);
  g.add(sideWin);
  for (let pz = -26; pz <= 22; pz += 12) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(vehW + 0.1, 8.0, 1.4), mats.darkTrim);
    pillar.position.set(0, 19.8, pz);
    g.add(pillar);
  }

  // Panoramic front windshield + LED Route sign
  const windshieldMesh = new THREE.Mesh(new THREE.PlaneGeometry(vehW - 3.0, 10.2), mats.glass);
  windshieldMesh.position.set(0, 19.2, vehL * 0.5 - 0.1);
  windshieldMesh.rotation.x = -0.08;
  g.add(windshieldMesh);

  const ledSign = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 3.2),
    new THREE.MeshStandardMaterial({ map: getBusRouteTex(), emissive: 0xfb923c, emissiveMap: getBusRouteTex(), emissiveIntensity: 0.7 })
  );
  ledSign.position.set(0, 25.0, vehL * 0.5 - 0.4);
  g.add(ledSign);

  // Bumpers, grill, mirrors & plates
  const bumperMesh = new THREE.Mesh(new THREE.BoxGeometry(vehW + 0.8, 3.2, 2.6), mats.darkTrim);
  bumperMesh.position.set(0, 5.2, vehL * 0.5 + 0.4);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(vehW + 0.8, 3.2, 2.4), mats.darkTrim);
  rearBumper.position.set(0, 5.2, -vehL * 0.5 - 0.3);
  g.add(bumperMesh, rearBumper);

  for (const sx of [-vehW * 0.5 - 1.2, vehW * 0.5 + 1.2]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.2, 2.0), mats.darkTrim);
    m.position.set(sx, 17.5, vehL * 0.5 + 1.0);
    g.add(m);
  }

  addPlateMesh(g, 0, 5.4, vehL * 0.5 + 1.8, 0, true);
  addPlateMesh(g, 0, 8.2, -vehL * 0.5 - 1.5, Math.PI, true);

  const headLights = [];
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.6 });
  for (const sx of [-9.2, 9.2]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.0, 1.0), hlMat.clone());
    hl.position.set(sx, 9.2, vehL * 0.5 + 0.2);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.6, 1.0), mats.tailLight);
    tl.position.set(sx, 10.2, -vehL * 0.5 - 0.2);
    g.add(hl, tl);
    headLights.push(hl);
  }

  const wheels = [];
  for (const sx of [-vehW * 0.46, vehW * 0.46]) {
    for (const sz of [-19.5, 19.5]) {
      const w = buildAutoWheel(5.0, 3.4, mats, true, 6);
      w.position.set(sx, 5.0, sz);
      if (sx < 0) w.rotation.y = Math.PI;
      g.add(w);
      wheels.push(w);
    }
  }
  g.userData.wheels = wheels;
  buildDamageVisuals(g, vehW, vehL, bumperMesh, windshieldMesh, headLights);
}

function buildTruck(g, mats) {
  const vehW = 24.4;
  const vehL = 56.0;
  const cabBlue = new THREE.MeshPhysicalMaterial({ color: 0x1e3a8a, roughness: 0.24, metalness: 0.52, clearcoat: 0.95 });
  const cargoAlum = new THREE.MeshStandardMaterial({ map: getTruckDecalTex(), roughness: 0.42, metalness: 0.48 });

  // Steel chassis frame rails
  const frame = new THREE.Mesh(new THREE.BoxGeometry(16.0, 2.8, vehL - 4), mats.darkTrim);
  frame.position.set(0, 6.2, -1);
  g.add(frame);

  // Cab-over-engine forward cabin (z = +9 .. +26.5)
  const cabLower = new THREE.Mesh(new THREE.BoxGeometry(vehW - 0.8, 7.5, 17.5), cabBlue);
  cabLower.position.set(0, 10.5, 17.5);
  cabLower.castShadow = true;
  const cabUpper = new THREE.Mesh(new THREE.BoxGeometry(vehW - 1.4, 7.6, 15.8), cabBlue);
  cabUpper.position.set(0, 17.8, 16.5);
  cabUpper.castShadow = true;
  g.add(cabLower, cabUpper);

  // Roof aerodynamic wind deflector fairing
  const fairingGeo = getCachedGeo('truck_fairing', () => {
    const s = new THREE.Shape();
    s.moveTo(-7.5, 0);
    s.lineTo(7.5, 0);
    s.lineTo(7.5, 5.4);
    s.quadraticCurveTo(0, 4.0, -7.5, 0);
    const ex = new THREE.ExtrudeGeometry(s, { depth: vehW - 2.4, bevelEnabled: false });
    ex.translate(0, 0, -(vehW - 2.4) * 0.5);
    ex.rotateY(-Math.PI / 2);
    return ex;
  });
  const fairing = new THREE.Mesh(fairingGeo, cabBlue);
  fairing.position.set(0, 21.5, 16.2);
  g.add(fairing);

  buildInteriorCabin(g, mats, 14.5, false);

  const windshieldMesh = new THREE.Mesh(new THREE.PlaneGeometry(vehW - 3.6, 6.8), mats.glass);
  windshieldMesh.position.set(0, 17.8, 24.5);
  windshieldMesh.rotation.x = -0.14;
  g.add(windshieldMesh);

  for (const side of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 5.6), mats.tintedGlass);
    sw.position.set(side * (vehW * 0.5 - 0.65), 17.8, 16.5);
    sw.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(sw);

    const mir = new THREE.Mesh(new THREE.BoxGeometry(1.2, 3.6, 1.8), mats.darkTrim);
    mir.position.set(side * (vehW * 0.5 + 1.4), 17.2, 23.8);
    g.add(mir);

    // Side underrun safety rails
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 22), mats.chrome);
    rail.position.set(side * (vehW * 0.48), 5.6, -5.5);
    g.add(rail);
  }

  // Refrigerated cargo box
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(vehW, 18.8, 35.5), cargoAlum);
  cargo.position.set(0, 17.2, -9.8);
  cargo.castShadow = true;
  cargo.receiveShadow = true;
  g.add(cargo);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(16.5, 4.2, 1.0), mats.grille);
  grille.position.set(0, 11.4, 26.2);
  const bumperMesh = new THREE.Mesh(new THREE.BoxGeometry(vehW + 0.6, 3.0, 2.8), mats.darkTrim);
  bumperMesh.position.set(0, 5.6, 26.6);
  g.add(grille, bumperMesh);

  addPlateMesh(g, 0, 5.6, 28.1, 0, true);
  addPlateMesh(g, 0, 7.2, -27.5, Math.PI, true);

  const headLights = [];
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.65 });
  for (const sx of [-8.8, 8.8]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 1.0), hlMat.clone());
    hl.position.set(sx, 8.6, 26.4);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.0, 1.0), mats.tailLight);
    tl.position.set(sx, 7.6, -27.2);
    g.add(hl, tl);
    headLights.push(hl);
  }

  const wheels = [];
  for (const sx of [-vehW * 0.45, vehW * 0.45]) {
    for (const sz of [-18.5, 18.0]) {
      const w = buildAutoWheel(5.0, 3.4, mats, true, 6);
      w.position.set(sx, 5.0, sz);
      if (sx < 0) w.rotation.y = Math.PI;
      g.add(w);
      wheels.push(w);
    }
  }
  g.userData.wheels = wheels;
  buildDamageVisuals(g, vehW, vehL, bumperMesh, windshieldMesh, headLights);
}

function buildAmbulance(g, mats) {
  const vehW = 23.6;
  const vehL = 48.0;
  const whitePaint = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.25, clearcoat: 1.0 });
  const emsLivery = new THREE.MeshStandardMaterial({ map: getAmbulanceDecalTex(), roughness: 0.35 });

  // High-roof van box + sloped hood nose
  const medicalBay = new THREE.Mesh(new THREE.BoxGeometry(vehW, 15.2, 34.0), emsLivery);
  medicalBay.position.set(0, 13.8, -6.5);
  medicalBay.castShadow = true;
  const frontCab = new THREE.Mesh(new THREE.BoxGeometry(vehW - 0.8, 9.2, 14.5), whitePaint);
  frontCab.position.set(0, 9.8, 16.5);
  frontCab.castShadow = true;
  g.add(medicalBay, frontCab);

  buildInteriorCabin(g, mats, 10.5, false);

  const windshieldMesh = new THREE.Mesh(new THREE.PlaneGeometry(vehW - 3.0, 8.0), mats.glass);
  windshieldMesh.position.set(0, 16.5, 14.8);
  windshieldMesh.rotation.x = -0.62;
  g.add(windshieldMesh);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(12.0, 3.4, 1.0), mats.grille);
  grille.position.set(0, 9.0, 23.8);
  const bumperMesh = new THREE.Mesh(new THREE.BoxGeometry(vehW + 0.6, 2.8, 2.6), mats.darkTrim);
  bumperMesh.position.set(0, 5.2, 23.8);
  g.add(grille, bumperMesh);

  addPlateMesh(g, 0, 5.2, 25.2, 0, false);

  const headLights = [];
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.7 });
  for (const sx of [-8.2, 8.2]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.0, 1.0), hlMat.clone());
    hl.position.set(sx, 9.6, 23.8);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5.2, 1.0), mats.tailLight);
    tl.position.set(sx, 11.2, -23.6);
    g.add(hl, tl);
    headLights.push(hl);
  }

  const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.0 });
  const whiteLight = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf8fafc, emissiveIntensity: 2.0 });
  const redBeacon = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.8, 2.8), redMat);
  redBeacon.position.set(-4.2, 22.3, 6.5);
  const blueBeacon = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.8, 2.8), whiteLight);
  blueBeacon.position.set(4.2, 22.3, 6.5);
  g.add(redBeacon, blueBeacon);
  g.userData.redBeacon = redBeacon;
  g.userData.blueBeacon = blueBeacon;

  const wheels = [];
  for (const sx of [-vehW * 0.45, vehW * 0.45]) {
    for (const sz of [-14.5, 14.5]) {
      const w = buildAutoWheel(4.8, 3.0, mats, false, 6);
      w.position.set(sx, 4.8, sz);
      if (sx < 0) w.rotation.y = Math.PI;
      g.add(w);
      wheels.push(w);
    }
  }
  g.userData.wheels = wheels;
  buildDamageVisuals(g, vehW, vehL, bumperMesh, windshieldMesh, headLights);
}

function buildMotorbike(g, mats, accentColor, isPoliceBike) {
  const paintHex = isPoliceBike ? '#f8fafc' : (accentColor || '#e11d48');
  const tankPaint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintHex),
    roughness: 0.16,
    metalness: 0.55,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04
  });

  // Wheels + Brake Rotors (front & rear)
  const wheels = [];
  for (const wz of [-10.5, 11.2]) {
    const w = buildAutoWheel(5.4, 2.5, mats, false, 6);
    w.position.set(0, 5.4, wz);
    g.add(w);
    wheels.push(w);
  }
  g.userData.wheels = wheels;

  // Rear swingarm + angled monoshock + rear fender
  for (const sx of [-1.7, 1.7]) {
    const swing = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 10.5), mats.matteMetal);
    swing.position.set(sx, 6.0, -5.6);
    swing.rotation.x = 0.12;
    g.add(swing);
  }
  const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 5.2, 8), mats.brakeCaliper);
  shock.position.set(0, 8.6, -4.6);
  shock.rotation.x = 0.55;
  g.add(shock);

  // Cooling-finned Twin Engine Block + Swept Chrome Exhaust Headers & Muffler
  const engine = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.6, 5.8), mats.matteMetal);
  engine.position.set(0, 6.6, 0.6);
  engine.castShadow = true;
  const crankcase = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 5.0, 12), mats.darkTrim);
  crankcase.rotation.z = Math.PI / 2;
  crankcase.position.set(0, 5.8, 0.2);
  g.add(engine, crankcase);

  const exhaustCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.0, 7.6, 3.2),
    new THREE.Vector3(2.4, 4.2, 2.2),
    new THREE.Vector3(2.5, 4.2, -3.5),
    new THREE.Vector3(2.8, 6.4, -10.5)
  ]);
  const exhaustPipe = new THREE.Mesh(new THREE.TubeGeometry(exhaustCurve, 14, 0.45, 8, false), mats.chrome);
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.65, 5.8, 12), mats.chrome);
  muffler.rotation.x = Math.PI / 2 - 0.28;
  muffler.position.set(2.8, 6.5, -10.4);
  g.add(exhaustPipe, muffler);

  // Trellis chassis & sculpted Lathe teardrop fuel tank
  const trellis = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 13.5), mats.matteMetal);
  trellis.position.set(0, 10.6, 0.4);
  trellis.rotation.x = -0.15;
  g.add(trellis);

  const tankGeo = getCachedGeo('moto_tank', () => {
    const pts = [
      new THREE.Vector2(0.01, -4.2),
      new THREE.Vector2(2.3, -3.4),
      new THREE.Vector2(3.1, -0.5),
      new THREE.Vector2(2.8, 2.8),
      new THREE.Vector2(1.4, 4.2),
      new THREE.Vector2(0.01, 4.4)
    ];
    const tg = new THREE.LatheGeometry(pts, 18);
    tg.rotateX(Math.PI / 2);
    tg.scale(0.95, 0.72, 1.0);
    return tg;
  });
  const fuelTank = new THREE.Mesh(tankGeo, tankPaint);
  fuelTank.position.set(0, 12.8, 3.0);
  fuelTank.rotation.x = -0.22;
  fuelTank.castShadow = true;
  g.add(fuelTank);

  // Contoured rider & pillion leather saddle
  const riderSeat = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.6, 6.2), mats.leather);
  riderSeat.position.set(0, 11.4, -2.5);
  const pillionSeat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.5, 4.8), mats.leather);
  pillionSeat.position.set(0, 12.2, -7.2);
  pillionSeat.rotation.x = 0.14;
  const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.8, 6.2), tankPaint);
  tailCowl.position.set(0, 11.6, -8.5);
  tailCowl.rotation.x = 0.2;
  g.add(riderSeat, pillionSeat, tailCowl);

  // Inverted Front Telescopic Forks + Fender + Handlebars + Mirrors + Footpegs
  for (const sx of [-1.45, 1.45]) {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 12.0, 10), mats.chrome);
    fork.position.set(sx, 10.2, 9.0);
    fork.rotation.x = 0.42;
    g.add(fork);

    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.2, 6), mats.matteMetal);
    peg.rotation.z = Math.PI / 2;
    peg.position.set(sx * 2.5, 4.4, -0.8);
    g.add(peg);
  }

  const fender = new THREE.Mesh(new THREE.CylinderGeometry(5.9, 5.9, 2.6, 12, 1, true, -0.7, 1.5), tankPaint);
  fender.rotation.z = Math.PI / 2;
  fender.position.set(0, 5.5, 11.2);
  g.add(fender);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 10.6, 8), mats.chrome);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 15.6, 6.8);
  const gripMat = mats.leather;
  for (const sx of [-4.6, 4.6]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 2.0, 8), gripMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx, 15.6, 6.8);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.4), mats.darkTrim);
    mir.position.set(sx * 0.85, 17.5, 7.2);
    g.add(grip, mir);
  }
  g.add(handlebar);

  // Sculpted Front Headlight Nacelle + Windshield Visor
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.7 });
  const headLight = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.25, 1.6, 14), hlMat);
  headLight.rotation.x = Math.PI / 2;
  headLight.position.set(0, 13.4, 9.6);
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.8), mats.tailLight);
  tailLight.position.set(0, 12.1, -11.4);
  const windshieldMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.0, 3.6, 12, 1, true, -0.9, 1.8), mats.glass);
  windshieldMesh.position.set(0, 16.0, 7.6);
  windshieldMesh.rotation.x = -0.35;
  g.add(headLight, tailLight, windshieldMesh);

  addPlateMesh(g, 0, 9.2, -12.0, Math.PI, false);

  if (isPoliceBike) {
    for (const sx of [-2.9, 2.9]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.2, 5.2), tankPaint);
      box.position.set(sx, 9.2, -8.2);
      g.add(box);
    }
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.0 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 2.0 });
    const rb = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 1.6, 10), redMat);
    rb.position.set(-2.3, 15.2, 8.8);
    const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 1.6, 10), blueMat);
    bb.position.set(2.3, 15.2, 8.8);
    g.add(rb, bb);
    g.userData.redBeacon = rb;
    g.userData.blueBeacon = bb;
  }

  buildDamageVisuals(g, 7.0, 22.0, fender, windshieldMesh, [headLight]);
}

function buildBicycle(g, mats, accentColor) {
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentColor || '#0284c7'),
    roughness: 0.22,
    metalness: 0.72,
    clearcoat: 0.9
  });

  const wheels = [];
  for (const wz of [-9.5, 9.8]) {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.52, 8, 22), mats.tire);
    tire.rotation.y = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.25, 6, 20), mats.rim);
    rim.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 8), mats.chrome);
    hub.rotation.z = Math.PI / 2;
    wg.add(tire, rim, hub);
    const spGeo = new THREE.BoxGeometry(0.1, 8.4, 0.12);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(spGeo, mats.chrome);
      sp.rotation.x = (i * Math.PI) / 6;
      wg.add(sp);
    }
    wg.position.set(0, 5.2, wz);
    g.add(wg);
    wheels.push(wg);
  }
  g.userData.wheels = wheels;

  const tube = (p1, p2, r = 0.34, mat = frameMat) => {
    const v1 = new THREE.Vector3(...p1), v2 = new THREE.Vector3(...p2);
    const d = v1.distanceTo(v2);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 8), mat);
    m.position.copy(v1).add(v2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v2.clone().sub(v1).normalize());
    m.castShadow = true;
    g.add(m);
  };

  // Authentic Diamond Frame Geometry
  tube([0, 5.2, -9.5], [0, 5.6, -1.6], 0.26); // Chainstay
  tube([0, 5.2, -9.5], [0, 10.6, -2.8], 0.26); // Seatstay
  tube([0, 5.6, -1.6], [0, 11.4, -3.0], 0.34); // Seat tube
  tube([0, 5.6, -1.6], [0, 11.4, 6.2], 0.36);  // Down tube
  tube([0, 10.6, -2.8], [0, 11.4, 6.2], 0.32); // Top tube
  tube([0, 5.2, 9.8], [0, 12.4, 6.0], 0.30);   // Front fork
  tube([0, 12.4, 6.0], [0, 14.8, 5.6], 0.26, mats.chrome); // Stem

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 3.8), mats.leather);
  saddle.position.set(0, 11.8, -3.0);
  const hbar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 8.8, 8), mats.chrome);
  hbar.rotation.z = Math.PI / 2;
  hbar.position.set(0, 14.8, 5.6);
  const crank = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.4, 12), mats.chrome);
  crank.rotation.z = Math.PI / 2;
  crank.position.set(0.6, 5.6, -1.6);
  g.add(saddle, hbar, crank);

  // Wire front basket
  const basket = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.4, 3.2), mats.matteMetal);
  basket.position.set(0, 13.0, 8.2);
  g.add(basket);
}

export function buildRealisticVehicle(vehicleType, accentColor) {
  const g = new THREE.Group();
  const mats = createMaterials();

  if (vehicleType === 'car' || vehicleType === 'police_car') {
    buildSedanOrPolice(g, mats, accentColor, vehicleType === 'police_car');
  } else if (vehicleType === 'bus') {
    buildBus(g, mats);
  } else if (vehicleType === 'truck') {
    buildTruck(g, mats);
  } else if (vehicleType === 'ambulance') {
    buildAmbulance(g, mats);
  } else if (vehicleType === 'bike' || vehicleType === 'police_bike') {
    buildMotorbike(g, mats, accentColor, vehicleType === 'police_bike');
  } else if (vehicleType === 'bicycle') {
    buildBicycle(g, mats, accentColor);
  }

  return g;
}
