(function (root) {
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

  function dirToYaw(dir) {
    if (dir === 'right') return Math.PI / 2;
    if (dir === 'up') return Math.PI;
    if (dir === 'left') return -Math.PI / 2;
    return 0; // down -> +Z toward camera
  }

  function drawCharacter(gl3d, c, timeSec, isSelf, isSelected, opts = {}) {
    const groundY =
      opts.groundY !== undefined
        ? opts.groundY
        : root.WorldRenderer
        ? root.WorldRenderer.getGroundHeight(c.x, c.y)
        : 0;

    const vehicle = !isSitting && c.vehicle && c.vehicle !== 'none' ? c.vehicle : null;
    const isCar = vehicle === 'car' || vehicle === 'police_car';
    const isBike = vehicle === 'bike' || vehicle === 'police_bike';
    const isBicycle = vehicle === 'bicycle';

    const isMoving = Boolean(c.moving) && !isSitting;
    const stride = isMoving && !vehicle ? Math.sin(timeSec * 14) : 0;
    const bob = vehicle
      ? isMoving
        ? Math.sin(timeSec * 16) * 0.45
        : 0
      : isMoving
      ? Math.abs(Math.cos(timeSec * 14)) * 2.2
      : Math.sin(timeSec * 2.5 + (c.x || 0)) * 0.45;
    const seatDrop = isSitting ? 4.5 : vehicle ? (isCar ? -3.5 : -6.5) : 0;

    // Smooth yaw interpolation
    const targetYaw = opts.yawOverride !== undefined ? opts.yawOverride : dirToYaw(c.dir);
    if (opts.yawOverride !== undefined) {
      c._yaw = targetYaw;
    } else if (typeof c._yaw !== 'number') {
      c._yaw = targetYaw;
    } else {
      const diff = Math.atan2(Math.sin(targetYaw - c._yaw), Math.cos(targetYaw - c._yaw));
      c._yaw += diff * 0.22;
    }
    const yaw = c._yaw;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    const cx = opts.worldX !== undefined ? opts.worldX : c.x;
    const cz = opts.worldZ !== undefined ? opts.worldZ : c.y;
    const bodyBaseY = groundY + bob - seatDrop;

    function vPart(mesh, lx, ly, lz, sx, sy, sz, color, extra = {}) {
      const wx = cx + lx * cosY + lz * sinY;
      const wz = cz - lx * sinY + lz * cosY;
      const wy = groundY + ly;
      gl3d.drawMesh(mesh, {
        x: wx,
        y: wy,
        z: wz,
        rx: extra.rx || 0,
        ry: yaw + (extra.ry || 0),
        rz: extra.rz || 0,
        sx,
        sy,
        sz,
        color,
        emissive: extra.emissive,
        emissiveIntensity: extra.emissiveIntensity,
        spec: extra.spec !== undefined ? extra.spec : 0.25,
        alpha: extra.alpha,
        noDepthWrite: extra.noDepthWrite
      });
    }

    const isKid = c.ageGroup === 'kid';
    const isFemale = c.gender === 'female';
    const kY = isKid ? 0.72 : 1.0;
    const kXZ = isKid ? 0.78 : 1.0;

    function part(mesh, lx, ly, lz, sx, sy, sz, color, extra = {}) {
      const sLx = lx * kXZ;
      const sLz = lz * kXZ;
      const wx = cx + sLx * cosY + sLz * sinY;
      const wz = cz - sLx * sinY + sLz * cosY;
      const wy = bodyBaseY + ly * kY;
      gl3d.drawMesh(mesh, {
        x: wx,
        y: wy,
        z: wz,
        rx: extra.rx || 0,
        ry: yaw + (extra.ry || 0),
        rz: extra.rz || 0,
        sx: sx * kXZ,
        sy: sy * kY,
        sz: sz * kXZ,
        color,
        emissive: extra.emissive,
        emissiveIntensity: extra.emissiveIntensity,
        spec: extra.spec !== undefined ? extra.spec : 0.14,
        alpha: extra.alpha,
        noDepthWrite: extra.noDepthWrite
      });
    }

    // Draw 3D Vehicle if riding/driving
    if (isCar) {
      const isPol = vehicle === 'police_car';
      const bodyCol = isPol ? '#0f172a' : c.accentColor || '#38bdf8';
      const topCol = isPol ? '#f8fafc' : bodyCol;
      // 4 Wheels
      for (const wx of [-13.5, 13.5]) {
        for (const wz of [-14, 14]) {
          vPart('cylinder', wx, 5.0, wz, 10, 4.5, 10, '#0f172a', { rz: Math.PI / 2, spec: 0.2 });
          vPart('cylinder', wx + (wx > 0 ? 0.5 : -0.5), 5.0, wz, 5.2, 4.2, 5.2, '#cbd5e1', { rz: Math.PI / 2, spec: 0.6 });
        }
      }
      // Chassis & Hood/Trunk
      vPart('box', 0, 10.5, 0, 26, 9.5, 44, bodyCol, { spec: 0.45 });
      if (isPol) {
        // White Japanese Keisatsucho upper door & hood panel
        vPart('box', 0, 14.5, 1.5, 26.4, 5.5, 28, '#f8fafc', { spec: 0.45 });
      }
      // Cabin & Windshields
      vPart('box', 0, 19.5, -2.0, 22, 9.5, 22, topCol, { alpha: 0.42, spec: 0.6 });
      vPart('box', 0, 24.0, -2.0, 21.5, 1.8, 21.5, topCol, { spec: 0.45 });
      // Headlights & Taillights
      vPart('box', -8.5, 11.0, 22.2, 5.5, 3.2, 1.0, '#fef08a', { emissive: '#fef08a', emissiveIntensity: 0.9 });
      vPart('box', 8.5, 11.0, 22.2, 5.5, 3.2, 1.0, '#fef08a', { emissive: '#fef08a', emissiveIntensity: 0.9 });
      vPart('box', -8.5, 11.0, -22.2, 5.5, 3.0, 1.0, '#ef4444', { emissive: '#ef4444', emissiveIntensity: 0.75 });
      vPart('box', 8.5, 11.0, -22.2, 5.5, 3.0, 1.0, '#ef4444', { emissive: '#ef4444', emissiveIntensity: 0.75 });
      if (isPol) {
        // Flashing Police Lightbar
        const flash = Math.sin(timeSec * 12) > 0;
        vPart('box', -4.2, 26.2, -2.0, 6.5, 3.0, 4.5, '#ef4444', { emissive: '#ef4444', emissiveIntensity: flash ? 1.1 : 0.25 });
        vPart('box', 4.2, 26.2, -2.0, 6.5, 3.0, 4.5, '#3b82f6', { emissive: '#3b82f6', emissiveIntensity: flash ? 0.25 : 1.1 });
      }
    } else if (isBike) {
      const isPol = vehicle === 'police_bike';
      const fairingCol = isPol ? '#f8fafc' : c.accentColor || '#f43f5e';
      // 2 Motorcycle wheels
      vPart('cylinder', 0, 5.5, 13.5, 11, 3.5, 11, '#0f172a', { rz: Math.PI / 2 });
      vPart('cylinder', 0, 5.5, -13.5, 11, 3.5, 11, '#0f172a', { rz: Math.PI / 2 });
      // Frame, engine & fairing
      vPart('box', 0, 10.5, 0, 6.5, 7.5, 24, '#334155', { spec: 0.4 });
      vPart('box', 0, 13.5, 6.5, 8.2, 6.5, 12, fairingCol, { spec: 0.5 });
      vPart('box', 0, 16.5, 11.5, 14, 2.2, 2.5, '#cbd5e1');
      vPart('sphere', 0, 14.5, 13.5, 4.5, 4.5, 3.5, '#fef08a', { emissive: '#fef08a', emissiveIntensity: 0.9 });
      if (isPol) {
        const flash = Math.sin(timeSec * 12) > 0;
        vPart('cylinder', -3.5, 22, -13, 2, 12, 2, '#cbd5e1');
        vPart('sphere', -3.5, 28, -13, 4.5, 4.5, 4.5, '#ef4444', { emissive: '#ef4444', emissiveIntensity: flash ? 1.1 : 0.3 });
      }
    } else if (isBicycle) {
      const frameCol = c.accentColor || '#38bdf8';
      // 2 Bicycle wheels
      vPart('cylinder', 0, 5.2, 11.5, 10.5, 1.8, 10.5, '#0f172a', { rz: Math.PI / 2 });
      vPart('cylinder', 0, 5.2, -11.5, 10.5, 1.8, 10.5, '#0f172a', { rz: Math.PI / 2 });
      // Frame, handlebars & front basket
      vPart('box', 0, 10.2, 0, 2.2, 2.4, 22, frameCol, { spec: 0.4 });
      vPart('box', 0, 14.2, 9.5, 2.2, 9.0, 2.2, frameCol);
      vPart('box', 0, 18.2, 9.5, 13, 1.8, 2.0, '#cbd5e1');
      vPart('box', 0, 14.8, 13.0, 7.5, 5.0, 5.5, '#d97706');
    }

    // Selection or self ground ring
    if (!opts.hideRings) {
      if (isSelected) {
        gl3d.drawMesh('ring', {
          x: cx, y: groundY + 0.45, z: cz,
          sx: 18, sy: 1, sz: 18,
          color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.75,
          alpha: 0.9, noDepthWrite: true
        });
      } else if (isSelf) {
        gl3d.drawMesh('ring', {
          x: cx, y: groundY + 0.42, z: cz,
          sx: 16, sy: 1, sz: 16,
          color: '#f472b6', emissive: '#f472b6', emissiveIntensity: 0.65,
          alpha: 0.7, noDepthWrite: true
        });
      }
    }

    // Soft ground shadow
    gl3d.drawMesh('cylinder', {
      x: cx, y: groundY + 0.3, z: cz,
      sx: 22, sy: 0.3, sz: 22,
      color: '#000000', alpha: 0.34, noDepthWrite: true
    });

    // Legs / feet
    const legColor = c.outfit === 'yukata' || c.outfit === 'shrine' ? '#f8fafc' : '#1e293b';
    if (!isSitting) {
      const legSwing = stride * 0.55;
      part('box', -3.6, 5.5, Math.sin(legSwing) * 2.5, 4.8, 10, 5.5, legColor, { rx: legSwing });
      part('box', 3.6, 5.5, -Math.sin(legSwing) * 2.5, 4.8, 10, 5.5, legColor, { rx: -legSwing });
      // Shoes
      part('box', -3.6, 1.3, Math.sin(legSwing) * 3.5 + 1.0, 5.2, 2.8, 7.2, '#0f172a', { rx: legSwing * 0.5 });
      part('box', 3.6, 1.3, -Math.sin(legSwing) * 3.5 + 1.0, 5.2, 2.8, 7.2, '#0f172a', { rx: -legSwing * 0.5 });
    } else {
      // Bent sitting legs
      part('box', -3.8, 6.2, 4.0, 4.8, 5.0, 9.0, legColor);
      part('box', 3.8, 6.2, 4.0, 4.8, 5.0, 9.0, legColor);
      part('box', -3.8, 3.0, 7.6, 4.8, 5.0, 4.5, '#0f172a');
      part('box', 3.8, 3.0, 7.6, 4.8, 5.0, 4.5, '#0f172a');
    }

    // Torso / Outfit
    const outfitPrimary = {
      hoodie: c.accentColor || '#f472b6',
      seifuku: '#1e3a8a',
      yukata: c.accentColor || '#fb7185',
      techwear: '#0f172a',
      cafe: '#78350f',
      shrine: '#dc2626',
      chef: '#f8fafc',
      police: '#172554',
      doctor: '#f8fafc',
      vendor: '#b45309',
      parcel: '#1e293b',
      ranger: '#065f46',
      worker: '#1e293b'
    }[c.outfit] || c.accentColor || '#f472b6';

    const torsoW = isFemale ? 14.5 : 16.5;

    if (c.outfit === 'shrine') {
      // White top + wide crimson hakama skirt
      part('box', 0, 20.5, 0, 15.5, 9, 10, '#f8fafc');
      part('cylinder', 0, 12.5, 0, 18.5, 11, 13, '#dc2626');
    } else if (c.outfit === 'yukata') {
      part('cylinder', 0, 17, 0, 17, 16, 12, outfitPrimary);
      // Gold obi sash
      part('cylinder', 0, 14.5, 0, 17.8, 4.2, 12.6, '#fbbf24');
      // Collar wrap
      part('box', 0, 22.5, 4.5, 7, 5, 2.5, '#fde68a');
    } else {
      part('box', 0, 17.5, 0, torsoW, 15, 10.5, outfitPrimary);
      if (isFemale && (c.outfit === 'hoodie' || c.outfit === 'cafe' || c.outfit === 'seifuku')) {
        part('cylinder', 0, 10.2, 0, 17.2, 4.5, 12, outfitPrimary);
      }

      // Kid school randoseru backpack
      if (isKid) {
        part('box', 0, 18.5, -7.2, 11.5, 12, 5.2, c.accentColor || '#ef4444', { spec: 0.25 });
      }

      if (c.outfit === 'hoodie') {
        // Hood folded behind neck
        part('sphere', 0, 24.5, -5.2, 12, 6.5, 8, outfitPrimary);
        part('box', 0, 14, 5.4, 9, 5, 1.5, '#f8fafc', { alpha: 0.28 });
      } else if (c.outfit === 'seifuku') {
        part('box', 0, 22.5, 4.6, 12, 4.5, 2.5, '#f8fafc');
        part('box', 0, 19.5, 5.7, 3.2, 6, 1.4, c.accentColor || '#ef4444');
        // Pleated skirt hem
        part('cylinder', 0, 10.5, 0, 17.5, 4.5, 12, '#1e3a8a');
      } else if (c.outfit === 'techwear') {
        part('box', 0, 18.5, 5.4, 15, 2.8, 1.4, c.accentColor || '#38bdf8', {
          emissive: c.accentColor || '#38bdf8', emissiveIntensity: 0.65
        });
        part('cylinder', 0, 25.5, -1, 12.5, 4, 10.5, '#1e293b');
      } else if (c.outfit === 'cafe') {
        // White Kissaten apron
        part('box', 0, 15.5, 5.4, 12.5, 11.5, 1.5, '#f8fafc');
      } else if (c.outfit === 'chef') {
        part('box', 0, 15.5, 5.4, 12.5, 10, 1.5, c.accentColor || '#fb7185');
      } else if (c.outfit === 'police') {
        // Utility belt, chest badge & shoulder radio
        part('box', 0, 11.5, 0, 16.8, 2.5, 11.2, '#0f172a');
        part('box', -4.2, 20.5, 5.5, 3.2, 3.2, 1.0, '#fbbf24', { emissive: '#f59e0b', emissiveIntensity: 0.35, spec: 0.7 });
        part('box', 6.5, 23.5, 2.5, 2.6, 4.0, 2.6, '#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.4 });
      } else if (c.outfit === 'doctor') {
        // Teal scrubs V-neck + red cross badge + stethoscope around neck
        part('box', 0, 21.5, 4.8, 6, 6.5, 2.0, '#0d9488');
        part('box', -4.2, 19.5, 5.5, 3.2, 1.2, 0.8, '#ef4444');
        part('box', -4.2, 19.5, 5.5, 1.2, 3.2, 0.8, '#ef4444');
        part('cylinder', 0, 24.8, 1.2, 11.5, 1.8, 10.8, '#334155', { spec: 0.4 });
      } else if (c.outfit === 'vendor') {
        // Happi coat trim & waist apron
        part('box', 0, 15.0, 5.4, 13.0, 10.5, 1.5, '#fef3c7');
        part('box', 0, 22.5, 5.3, 4.5, 5.5, 1.5, c.accentColor || '#f59e0b');
      } else if (c.outfit === 'parcel') {
        // Courier high-vis amber vest stripe & belt
        part('box', 0, 18.0, 5.4, 16.4, 3.2, 1.4, '#eab308', { emissive: '#ca8a04', emissiveIntensity: 0.25 });
        part('box', 0, 18.0, -5.4, 16.4, 3.2, 1.4, '#eab308');
      } else if (c.outfit === 'ranger') {
        // Park Inspector sash & gold emblem
        part('box', 0, 18.2, 5.4, 16.2, 2.6, 1.4, '#34d399', { emissive: '#10b981', emissiveIntensity: 0.25 });
        part('box', 4.0, 21.0, 5.5, 3.0, 3.0, 1.0, '#fde047');
      } else if (c.outfit === 'worker') {
        // High-visibility safety vest with reflective stripes
        const vestCol = c.accentColor || '#f59e0b';
        part('box', 0, 18.0, 0, torsoW + 0.8, 12.5, 11.2, vestCol);
        part('box', 0, 15.0, 5.8, torsoW + 1.0, 2.0, 0.8, '#e2e8f0', { emissive: '#e2e8f0', emissiveIntensity: 0.25 });
        part('box', 0, 15.0, -5.8, torsoW + 1.0, 2.0, 0.8, '#e2e8f0');
      }
    }

    // Swinging 3D Arms
    const holdingBox = Boolean(c.carryingParcel || c.outfit === 'parcel');
    const armSwing = isSitting ? -0.35 : holdingBox ? -0.55 : -stride * 0.55;
    const armCol = c.outfit === 'shrine' ? '#f8fafc' : outfitPrimary;
    part('box', -10.2, 17.5, Math.sin(armSwing) * 2.5, 4.2, 12, 4.5, armCol, { rx: armSwing, rz: 0.08 });
    part('box', 10.2, 17.5, (holdingBox ? Math.sin(armSwing) : -Math.sin(armSwing)) * 2.5, 4.2, 12, 4.5, armCol, {
      rx: holdingBox ? armSwing : -armSwing,
      rz: -0.08
    });
    // Hands
    part('sphere', -10.5, 11.2, Math.sin(armSwing) * 4.5, 4, 4, 4, '#fde2c8');
    part('sphere', 10.5, 11.2, (holdingBox ? Math.sin(armSwing) : -Math.sin(armSwing)) * 4.5, 4, 4, 4, '#fde2c8');

    // Held 3D parcel box for Parcel Service
    if (holdingBox) {
      part('box', 0, 15.5, 9.8, 12, 9.5, 10, '#d97706', { spec: 0.1 });
      part('box', 0, 15.5, 9.8, 12.3, 1.8, 10.3, '#fef3c7');
    }

    // Animated 3D Worker Tools (Street Sweeper Broom / Technician Wrench)
    if (c.workAction === 'sweep') {
      const sweepAng = Math.sin(timeSec * 8 + (c.x || 0)) * 0.4;
      part('cylinder', 10.5, 11.5, 6.5, 2.0, 26, 2.0, '#b45309', { rx: 0.55, rz: sweepAng });
      part('box', 10.5 + sweepAng * 8, 2.5, 13.5, 10.5, 4.2, 4.2, '#fde047', { ry: sweepAng });
    } else if (c.workAction === 'repair') {
      const workAng = !isMoving ? Math.sin(timeSec * 9 + (c.x || 0)) * 0.45 : 0;
      part('box', 11.2, 13.5, 6.2, 2.2, 11, 2.2, '#cbd5e1', { rx: 1.1 + workAng, spec: 0.7 });
      part('box', 11.2, 15.5, 10.5, 4.8, 3.5, 3.5, '#94a3b8', { rx: workAng, spec: 0.7 });
    }

    // Held vending drink in right hand
    if (c.itemBadge) {
      part('cylinder', 11.5, 12.5, 3.5, 4, 6.5, 4, '#38bdf8', {
        emissive: '#38bdf8', emissiveIntensity: 0.35, spec: 0.5
      });
    }

    // Head
    part('sphere', 0, 32.5, 0, 19.5, 18.5, 18.5, '#fde2c8', { spec: 0.08 });

    // Eyes & Blush on front (+Z) face
    part('sphere', -3.6, 32.2, 8.7, 2.5, 3.1, 1.6, '#0f172a', { spec: 0.5 });
    part('sphere', 3.6, 32.2, 8.7, 2.5, 3.1, 1.6, '#0f172a', { spec: 0.5 });
    part('sphere', -5.7, 29.8, 8.2, 3.2, 1.6, 1.2, '#f472b6', { alpha: 0.65 });
    part('sphere', 5.7, 29.8, 8.2, 3.2, 1.6, 1.2, '#f472b6', { alpha: 0.65 });

    // 3D Hairstyles
    const hairCol = c.hairColor || '#1e293b';
    // Base top hair crown
    part('sphere', 0, 35.8, -1.0, 20.8, 15, 20.5, hairCol, { spec: 0.2 });

    if (c.hairStyle === 'long') {
      // Flowing back hair & side framing locks
      part('box', 0, 26.5, -6.5, 20, 19, 8, hairCol, { spec: 0.2 });
      part('box', -8.8, 29.5, 3.2, 3.6, 12, 4.5, hairCol, { spec: 0.2 });
      part('box', 8.8, 29.5, 3.2, 3.6, 12, 4.5, hairCol, { spec: 0.2 });
    } else if (c.hairStyle === 'bob') {
      part('box', 0, 30.8, -5.8, 20.6, 11, 8.5, hairCol, { spec: 0.2 });
      part('box', -8.8, 30.8, 2.6, 3.8, 10, 5.5, hairCol, { spec: 0.2 });
      part('box', 8.8, 30.8, 2.6, 3.8, 10, 5.5, hairCol, { spec: 0.2 });
    } else if (c.hairStyle === 'spiky') {
      const spikes = [
        { x: 0, y: 44.5, z: 0, rx: 0, rz: 0, s: 7, h: 10 },
        { x: -6.5, y: 42.5, z: 1, rx: 0.2, rz: 0.55, s: 6.5, h: 9.5 },
        { x: 6.5, y: 42.5, z: 1, rx: 0.2, rz: -0.55, s: 6.5, h: 9.5 },
        { x: -4.5, y: 41.5, z: -5.5, rx: -0.5, rz: 0.35, s: 6.5, h: 9 },
        { x: 4.5, y: 41.5, z: -5.5, rx: -0.5, rz: -0.35, s: 6.5, h: 9 },
        { x: 0, y: 40.5, z: 6.5, rx: 0.65, rz: 0, s: 6, h: 8 }
      ];
      for (const sp of spikes) {
        part('cone', sp.x, sp.y, sp.z, sp.s, sp.h, sp.s, hairCol, { rx: sp.rx, rz: sp.rz, spec: 0.2 });
      }
    } else if (c.hairStyle === 'ponytail') {
      // Back hair tie + flowing tail
      part('sphere', 0, 35.5, -10.5, 5, 5, 5, c.accentColor || '#f472b6');
      part('cone', 0, 29.5, -13.5, 7.5, 16, 7.5, hairCol, { rx: 2.75, spec: 0.2 });
    }

    // 3D Accessories
    if (c.accessory === 'headphones') {
      const hpCol = c.accentColor || '#38bdf8';
      part('box', 0, 42.8, 0, 18.5, 2.5, 3.2, hpCol, { emissive: hpCol, emissiveIntensity: 0.35, spec: 0.5 });
      part('box', -10.2, 38.2, 0, 2.5, 9, 3.2, hpCol, { spec: 0.5 });
      part('box', 10.2, 38.2, 0, 2.5, 9, 3.2, hpCol, { spec: 0.5 });
      part('cylinder', -10.8, 33.2, 0, 5.5, 4, 7.2, '#0f172a', { rz: Math.PI / 2, spec: 0.4 });
      part('cylinder', 10.8, 33.2, 0, 5.5, 4, 7.2, '#0f172a', { rz: Math.PI / 2, spec: 0.4 });
    } else if (c.accessory === 'glasses') {
      part('box', -3.8, 32.3, 9.7, 5.8, 3.8, 1.0, '#e2e8f0', { spec: 0.7 });
      part('box', 3.8, 32.3, 9.7, 5.8, 3.8, 1.0, '#e2e8f0', { spec: 0.7 });
      part('box', 0, 32.5, 9.7, 2.4, 1.0, 1.0, '#e2e8f0');
    } else if (c.accessory === 'catears') {
      part('cone', -6.2, 43.2, 1.2, 6.2, 8.2, 5.2, hairCol, { rz: 0.24 });
      part('cone', 6.2, 43.2, 1.2, 6.2, 8.2, 5.2, hairCol, { rz: -0.24 });
      part('cone', -6.0, 42.6, 2.4, 3.4, 5.0, 2.5, '#f472b6', { rz: 0.24 });
      part('cone', 6.0, 42.6, 2.4, 3.4, 5.0, 2.5, '#f472b6', { rz: -0.24 });
    } else if (c.accessory === 'kitsune') {
      part('sphere', 7.2, 39.8, 5.5, 8.5, 7.2, 4.2, '#f8fafc', { ry: 0.45, rz: -0.25, spec: 0.3 });
      part('cone', 5.2, 43.6, 5.5, 3.2, 4.2, 2.8, '#f8fafc', { ry: 0.45, rz: 0.1 });
      part('cone', 9.2, 43.0, 4.2, 3.2, 4.2, 2.8, '#f8fafc', { ry: 0.45, rz: -0.4 });
      part('box', 7.2, 39.8, 7.6, 4.5, 1.5, 0.8, '#ef4444', { ry: 0.45, rz: -0.25 });
    } else if (c.accessory === 'headband') {
      part('cylinder', 0, 36.8, 0.2, 20.6, 2.6, 19.6, '#f8fafc');
    } else if (c.accessory === 'ribbon') {
      part('box', -2.6, 43.2, -1, 5.2, 3.2, 2.4, '#ef4444', { rz: 0.25 });
      part('box', 2.6, 43.2, -1, 5.2, 3.2, 2.4, '#ef4444', { rz: -0.25 });
      part('sphere', 0, 43.2, -0.5, 3.2, 3.2, 3.2, '#dc2626');
    } else if (c.accessory === 'police_cap') {
      // Japanese Koban peaked police cap + gold emblem
      part('cylinder', 0, 41.2, 0, 21.5, 5.2, 21.5, '#172554', { spec: 0.35 });
      part('box', 0, 38.8, 9.2, 15.5, 1.6, 6.2, '#0f172a', { spec: 0.6 });
      part('sphere', 0, 42.2, 10.5, 3.4, 3.4, 1.5, '#fbbf24', { emissive: '#f59e0b', emissiveIntensity: 0.4 });
    } else if (c.accessory === 'parcel_cap') {
      // Courier delivery cap
      part('sphere', 0, 39.2, -0.5, 20.6, 10, 20.6, '#1e293b', { spec: 0.25 });
      part('box', 0, 38.6, 9.2, 14.5, 1.6, 6.5, '#eab308', { spec: 0.3 });
    } else if (c.accessory === 'hardhat') {
      // Yellow safety helmet for sweepers & technicians
      part('sphere', 0, 39.8, -0.2, 21.8, 12, 21.8, '#facc15', { spec: 0.45 });
      part('cylinder', 0, 37.6, 0.8, 22.8, 2.0, 23.6, '#eab308', { spec: 0.4 });
    }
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

  function drawCharacterOverlay(ctx, projFeet, projHead, c, isSelf, bubbles, activeEmote, nowMs) {
    if (!projHead || !projHead.visible) return;

    const cx = projHead.x;
    const footX = projFeet ? projFeet.x : cx;
    const footY = projFeet ? projFeet.y : projHead.y + 44;

    // Nameplate below feet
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

    // Held item emoji badge beside character
    if (c.itemBadge) {
      ctx.font = '15px sans-serif';
      ctx.fillText(c.itemBadge, cx + 22, (projHead.y + footY) * 0.5);
    }
    ctx.restore();

    let baseY = projHead.y - 12;

    // Typing indicator bubble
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

    // Active floating emote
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

    // Stacked floating speech bubbles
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

  root.CharacterRenderer = {
    drawCharacter,
    drawCharacterOverlay,
    EMOTE_ICONS
  };
})(window);
