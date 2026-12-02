(function (root) {
  const { WORLD_WIDTH, WORLD_HEIGHT, STREETS, CONNECTOR_STREETS, BUILDINGS, INTERACTABLES, TREES } =
    root.WorldData;

  // Static sakura petals in a camera-local wrapped space so density stays lush across the huge map
  const PETALS = Array.from({ length: 110 }, (_, i) => ({
    x: (i * 197) % 2400,
    y: (i * 313) % 1800,
    h: 18 + ((i * 53) % 95),
    vx: 18 + (i % 5) * 6,
    vy: 14 + (i % 4) * 5,
    vh: 7 + (i % 3) * 3,
    size: 2.8 + (i % 3) * 1.1,
    phase: i * 0.7
  }));

  const KOI_FISH = [
    { offsetX: 80, offsetY: 70, speed: 0.7, color: '#fb7185', phase: 0 },
    { offsetX: 165, offsetY: 115, speed: 0.55, color: '#f97316', phase: 1.9 },
    { offsetX: 230, offsetY: 80, speed: 0.65, color: '#f8fafc', phase: 3.7 },
    { offsetX: 130, offsetY: 165, speed: 0.5, color: '#fbbf24', phase: 5.1 }
  ];

  const THEMES = {
    night: {
      skyTop: [0.03, 0.04, 0.11],
      skyHorizon: [0.09, 0.12, 0.24],
      fogColor: [0.06, 0.08, 0.17],
      fogNear: 700,
      fogFar: 2250,
      lightDir: [0.45, 0.75, 0.48],
      lightColor: [0.52, 0.62, 0.88],
      skyAmbient: [0.22, 0.27, 0.45],
      groundAmbient: [0.12, 0.13, 0.22],
      asphalt: '#161b2e',
      sidewalk: '#27304a',
      curb: '#3b476b',
      alleyStone: '#2c2840',
      parkGrass: '#173832',
      parkPath: '#524e68',
      roadLine: '#cbd5e1',
      glowAlpha: 1.0
    },
    sunset: {
      skyTop: [0.17, 0.11, 0.29],
      skyHorizon: [0.76, 0.36, 0.29],
      fogColor: [0.36, 0.21, 0.29],
      fogNear: 750,
      fogFar: 2350,
      lightDir: [0.68, 0.45, 0.52],
      lightColor: [1.0, 0.66, 0.46],
      skyAmbient: [0.48, 0.32, 0.44],
      groundAmbient: [0.24, 0.17, 0.24],
      asphalt: '#2b233c',
      sidewalk: '#423656',
      curb: '#5c4b75',
      alleyStone: '#49344f',
      parkGrass: '#284a37',
      parkPath: '#745e70',
      roadLine: '#fed7aa',
      glowAlpha: 0.78
    },
    day: {
      skyTop: [0.24, 0.53, 0.88],
      skyHorizon: [0.72, 0.88, 0.98],
      fogColor: [0.65, 0.81, 0.94],
      fogNear: 900,
      fogFar: 2600,
      lightDir: [0.45, 0.85, 0.35],
      lightColor: [1.0, 0.97, 0.9],
      skyAmbient: [0.52, 0.64, 0.82],
      groundAmbient: [0.32, 0.34, 0.36],
      asphalt: '#334155',
      sidewalk: '#64748b',
      curb: '#94a3b8',
      alleyStone: '#78716c',
      parkGrass: '#2d6a4f',
      parkPath: '#cbd5e1',
      roadLine: '#f8fafc',
      glowAlpha: 0.28
    }
  };

  // Cached signboard textures keyed by WebGL context + building id
  const signTextureMap = new WeakMap();

  function getThemeEnv(themeName) {
    return THEMES[themeName] || THEMES.night;
  }

  function getGroundHeight(x, y) {
    // Roads are sunken at 0.0; city block sidewalks/alleys/parks sit at 2.5
    for (const st of STREETS) {
      if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) return 0.0;
    }
    for (const st of CONNECTOR_STREETS) {
      if (x >= st.x && x <= st.x + st.w && y >= st.y && y <= st.y + st.h) return 0.0;
    }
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

  function getSignTexture(gl3d, b) {
    let cache = signTextureMap.get(gl3d.gl);
    if (!cache) {
      cache = new Map();
      signTextureMap.set(gl3d.gl, cache);
    }
    if (cache.has(b.id)) return cache.get(b.id);

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#090f22';
    drawRoundedRect2D(ctx, 4, 4, 504, 120, 20);
    ctx.fill();

    ctx.lineWidth = 8;
    ctx.strokeStyle = b.accent || '#38bdf8';
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 46px "Segoe UI", "Yu Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.jp, 256, 48);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 24px "Segoe UI", sans-serif';
    ctx.fillText(b.label.toUpperCase(), 256, 94);

    const tex = gl3d.createTextureFromCanvas(c, true);
    cache.set(b.id, tex);
    return tex;
  }

  function drawSlab(gl3d, x, y, w, h, height, color, curbColor) {
    const cx = x + w / 2;
    const cz = y + h / 2;
    if (curbColor) {
      gl3d.drawMesh('box', {
        x: cx, y: height * 0.5, z: cz,
        sx: w + 4, sy: height, sz: h + 4,
        color: curbColor, spec: 0.06
      });
    }
    gl3d.drawMesh('box', {
      x: cx, y: height * 0.5 + 0.08, z: cz,
      sx: w, sy: height, sz: h,
      color, spec: 0.08
    });
  }

  // Precomputed expansion sidewalk blocks (between the 20 streets)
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

  function inCullWindow(x, z, w, h, camX, camZ, padX = 1650, padZ = 1450) {
    return (
      x + w >= camX - padX &&
      x <= camX + padX &&
      z + h >= camZ - padZ &&
      z <= camZ + padZ
    );
  }

  function drawGround(gl3d, timeSec, themeName, camX = 580, camZ = 540) {
    const theme = getThemeEnv(themeName);
    const isNight = themeName === 'night';

    // Distant outer city floor so horizon looks seamless
    gl3d.drawMesh('plane', {
      x: WORLD_WIDTH / 2, y: -0.4, z: WORLD_HEIGHT / 2,
      sx: WORLD_WIDTH + 3600, sy: 1, sz: WORLD_HEIGHT + 3600,
      color: theme.asphalt, spec: 0.04
    });

    // Main city asphalt ground
    gl3d.drawMesh('plane', {
      x: WORLD_WIDTH / 2, y: 0, z: WORLD_HEIGHT / 2,
      sx: WORLD_WIDTH, sy: 1, sz: WORLD_HEIGHT,
      color: theme.asphalt, spec: isNight ? 0.32 : 0.08
    });

    // Core 4 district slabs
    if (inCullWindow(24, 24, 1016, 336, camX, camZ)) {
      drawSlab(gl3d, 24, 24, 1016, 336, 2.5, theme.sidewalk, theme.curb); // Station block
    }
    if (inCullWindow(1150, 30, 1070, 635, camX, camZ)) {
      drawSlab(gl3d, 1150, 30, 1070, 635, 2.5, theme.alleyStone, theme.curb); // Omoide Yokocho
    }
    if (inCullWindow(35, 795, 1005, 685, camX, camZ)) {
      drawSlab(gl3d, 35, 795, 1005, 685, 2.5, theme.parkGrass, theme.curb); // Sakura Park
    }
    if (inCullWindow(1150, 795, 1070, 685, camX, camZ)) {
      drawSlab(gl3d, 1150, 795, 1070, 685, 2.5, theme.sidewalk, theme.curb); // Arcade Plaza
    }

    // Expanded 3D city sidewalk blocks (culled to camera window)
    for (let r = 0; r < BLOCK_Y_RANGES.length; r++) {
      const [by, by2] = BLOCK_Y_RANGES[r];
      for (let c = 0; c < BLOCK_X_RANGES.length; c++) {
        // Core 2x2 already drawn with custom district terrain above
        if (r < 2 && c < 2) continue;
        const [bx, bx2] = BLOCK_X_RANGES[c];
        const bw = bx2 - bx;
        const bh = by2 - by;
        if (!inCullWindow(bx, by, bw, bh, camX, camZ)) continue;
        const blockColor = (r + c) % 4 === 0 ? theme.alleyStone : theme.sidewalk;
        drawSlab(gl3d, bx, by, bw, bh, 2.5, blockColor, theme.curb);
      }
    }

    // Stone tile grid accents in Yokocho alley
    if (inCullWindow(1150, 30, 1015, 635, camX, camZ)) {
      for (let gx = 1185; gx < 2140; gx += 96) {
        gl3d.drawMesh('plane', {
          x: gx, y: 2.66, z: 348,
          sx: 1.5, sy: 1, sz: 620,
          color: '#ffffff', alpha: 0.05, spec: 0.02
        });
      }
      for (let gz = 65; gz < 650; gz += 96) {
        gl3d.drawMesh('plane', {
          x: 1658, y: 2.66, z: gz,
          sx: 990, sy: 1, sz: 1.5,
          color: '#ffffff', alpha: 0.05, spec: 0.02
        });
      }
    }

    // Sakura Park stone walkways & stepping stones
    if (inCullWindow(280, 795, 760, 620, camX, camZ)) {
      drawSlab(gl3d, 280, 795, 100, 585, 2.9, theme.parkPath, null);
      drawSlab(gl3d, 290, 1130, 730, 68, 2.9, theme.parkPath, null);
      for (let i = 0; i < 6; i++) {
        gl3d.drawMesh('cylinder', {
          x: 570 + i * 70, y: 1.9, z: 965 + Math.sin(i) * 8,
          sx: 34, sy: 2.6, sz: 22,
          color: theme.parkPath, spec: 0.06
        });
      }
    }

    // Draw lane lines & streetlamps for all 20 streets inside camera window
    const minVisX = Math.max(40, Math.floor((camX - 1500) / 48) * 48);
    const maxVisX = Math.min(WORLD_WIDTH - 40, camX + 1500);
    const minVisZ = Math.max(40, Math.floor((camZ - 1300) / 48) * 48);
    const maxVisZ = Math.min(WORLD_HEIGHT - 40, camZ + 1300);

    for (const st of STREETS) {
      if (st.orient === 'h') {
        const cy = st.y + st.h / 2;
        if (cy < camZ - 1450 || cy > camZ + 1450) continue;
        if (st.isMain) {
          // Double golden boulevard median lines on Main Streets
          gl3d.drawMesh('plane', {
            x: (minVisX + maxVisX) / 2, y: 0.22, z: cy - 3.5,
            sx: Math.max(10, maxVisX - minVisX), sy: 1, sz: 2.5,
            color: '#facc15', alpha: 0.72, spec: 0.05
          });
          gl3d.drawMesh('plane', {
            x: (minVisX + maxVisX) / 2, y: 0.22, z: cy + 3.5,
            sx: Math.max(10, maxVisX - minVisX), sy: 1, sz: 2.5,
            color: '#facc15', alpha: 0.72, spec: 0.05
          });
        }
        for (let lx = minVisX; lx < maxVisX; lx += 48) {
          gl3d.drawMesh('plane', {
            x: lx, y: 0.22, z: st.isMain ? cy - 34 : cy,
            sx: 24, sy: 1, sz: 3.5,
            color: theme.roadLine, alpha: 0.52, spec: 0.05
          });
          if (st.isMain) {
            gl3d.drawMesh('plane', {
              x: lx, y: 0.22, z: cy + 34,
              sx: 24, sy: 1, sz: 3.5,
              color: theme.roadLine, alpha: 0.52, spec: 0.05
            });
          }
        }
      } else {
        const cx = st.x + st.w / 2;
        if (cx < camX - 1650 || cx > camX + 1650) continue;
        if (st.isMain) {
          gl3d.drawMesh('plane', {
            x: cx - 3.5, y: 0.22, z: (minVisZ + maxVisZ) / 2,
            sx: 2.5, sy: 1, sz: Math.max(10, maxVisZ - minVisZ),
            color: '#facc15', alpha: 0.72, spec: 0.05
          });
          gl3d.drawMesh('plane', {
            x: cx + 3.5, y: 0.22, z: (minVisZ + maxVisZ) / 2,
            sx: 2.5, sy: 1, sz: Math.max(10, maxVisZ - minVisZ),
            color: '#facc15', alpha: 0.72, spec: 0.05
          });
        }
        for (let lz = minVisZ; lz < maxVisZ; lz += 48) {
          gl3d.drawMesh('plane', {
            x: cx, y: 0.22, z: lz,
            sx: 3.5, sy: 1, sz: 24,
            color: theme.roadLine, alpha: 0.52, spec: 0.05
          });
        }
      }
    }

    // Shibuya Scramble Crosswalks
    if (inCullWindow(480, 665, 680, 130, camX, camZ)) {
      drawCrosswalk3D(gl3d, 545, 672, 160, 116, 'horizontal');
      drawCrosswalk3D(gl3d, 485, 672, 48, 116, 'vertical');
      drawCrosswalk3D(gl3d, 725, 672, 48, 116, 'vertical');
      drawCrosswalk3D(gl3d, 1046, 672, 98, 116, 'horizontal');
    }

    // 3D Traffic signals & crosswalks at Main Street intersections
    const traffic = root.WorldData.getTrafficState(Date.now());
    const sigColor = (s) => (s === 'green' ? '#22c55e' : s === 'yellow' ? '#facc15' : '#ef4444');
    const nsCol = sigColor(traffic.ns);
    const ewCol = sigColor(traffic.ew);
    const stripGlow = 0.45 + 0.55 * theme.glowAlpha;

    if (inCullWindow(480, 640, 300, 200, camX, camZ)) {
      drawTrafficSignal3D(gl3d, 520, 650, nsCol, theme.glowAlpha);
      drawTrafficSignal3D(gl3d, 730, 650, ewCol, theme.glowAlpha);
      drawTrafficSignal3D(gl3d, 520, 800, ewCol, theme.glowAlpha);
      drawTrafficSignal3D(gl3d, 730, 800, nsCol, theme.glowAlpha);

      gl3d.drawMesh('box', { x: 625, y: 0.45, z: 668, sx: 158, sy: 0.6, sz: 4, color: nsCol, emissive: nsCol, emissiveIntensity: stripGlow });
      gl3d.drawMesh('box', { x: 625, y: 0.45, z: 792, sx: 158, sy: 0.6, sz: 4, color: nsCol, emissive: nsCol, emissiveIntensity: stripGlow });
      gl3d.drawMesh('box', { x: 536, y: 0.45, z: 730, sx: 4, sy: 0.6, sz: 112, color: ewCol, emissive: ewCol, emissiveIntensity: stripGlow });
      gl3d.drawMesh('box', { x: 722, y: 0.45, z: 730, sx: 4, sy: 0.6, sz: 112, color: ewCol, emissive: ewCol, emissiveIntensity: stripGlow });
    }

    // Crosswalks & traffic lights where Horizontal Main Streets meet Vertical Main Streets
    for (const hSt of STREETS) {
      if (hSt.orient !== 'h' || !hSt.isMain) continue;
      for (const vSt of STREETS) {
        if (vSt.orient !== 'v' || !vSt.isMain) continue;
        if (!inCullWindow(vSt.x - 60, hSt.y - 30, vSt.w + 120, hSt.h + 60, camX, camZ)) continue;
        if (!(hSt.id === 'h_main_1' && vSt.id === 'v_main_1')) {
          drawCrosswalk3D(gl3d, vSt.x + 6, hSt.y + 7, vSt.w - 12, hSt.h - 14, 'horizontal');
        }
        drawCrosswalk3D(gl3d, vSt.x - 46, hSt.y + 7, 42, hSt.h - 14, 'vertical');
        drawCrosswalk3D(gl3d, vSt.x + vSt.w + 4, hSt.y + 7, 42, hSt.h - 14, 'vertical');

        drawTrafficSignal3D(gl3d, vSt.x - 10, hSt.y - 10, nsCol, theme.glowAlpha);
        drawTrafficSignal3D(gl3d, vSt.x + vSt.w + 10, hSt.y + hSt.h + 10, ewCol, theme.glowAlpha);

        gl3d.drawMesh('box', { x: vSt.x + vSt.w / 2, y: 0.45, z: hSt.y + 3, sx: vSt.w - 12, sy: 0.6, sz: 4, color: nsCol, emissive: nsCol, emissiveIntensity: stripGlow });
        gl3d.drawMesh('box', { x: vSt.x + vSt.w / 2, y: 0.45, z: hSt.y + hSt.h - 3, sx: vSt.w - 12, sy: 0.6, sz: 4, color: nsCol, emissive: nsCol, emissiveIntensity: stripGlow });
      }
    }

    // 3D Streetlamps along Horizontal Main Streets inside camera window
    for (const hSt of STREETS) {
      if (hSt.orient !== 'h' || !hSt.isMain) continue;
      if (hSt.y < camZ - 1450 || hSt.y > camZ + 1450) continue;
      const startLampX = Math.max(240, Math.floor((camX - 1500) / 520) * 520 + 240);
      for (let lx = startLampX; lx < Math.min(WORLD_WIDTH - 120, camX + 1500); lx += 520) {
        drawStreetLamp3D(gl3d, lx, hSt.y - 10, theme.glowAlpha);
        drawStreetLamp3D(gl3d, lx, hSt.y + hSt.h + 10, theme.glowAlpha);
      }
    }

    // Wet street neon reflection pools at night
    if (isNight && inCullWindow(450, 580, 400, 300, camX, camZ)) {
      gl3d.drawMesh('sphere', {
        x: 625, y: 0.14, z: 730,
        sx: 320, sy: 0.1, sz: 220,
        color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.25,
        alpha: 0.11, noDepthWrite: true
      });
      gl3d.drawMesh('sphere', {
        x: 655, y: 0.16, z: 720,
        sx: 220, sy: 0.1, sz: 150,
        color: '#f472b6', emissive: '#f472b6', emissiveIntensity: 0.25,
        alpha: 0.09, noDepthWrite: true
      });
    }
  }

  function drawCrosswalk3D(gl3d, x, y, w, h, orient) {
    if (orient === 'horizontal') {
      for (let sy = y + 8; sy < y + h - 8; sy += 20) {
        gl3d.drawMesh('plane', {
          x: x + w / 2, y: 0.26, z: sy + 5,
          sx: w, sy: 1, sz: 10,
          color: '#f1f5f9', alpha: 0.72, spec: 0.08
        });
      }
    } else {
      for (let sx = x + 6; sx < x + w - 6; sx += 16) {
        gl3d.drawMesh('plane', {
          x: sx + 4, y: 0.26, z: y + h / 2,
          sx: 8, sy: 1, sz: h,
          color: '#f1f5f9', alpha: 0.72, spec: 0.08
        });
      }
    }
  }

  function drawTrafficSignal3D(gl3d, x, z, color, glowAlpha) {
    const base = getGroundHeight(x, z);
    // Pole
    gl3d.drawMesh('cylinder', {
      x, y: base + 26, z,
      sx: 5, sy: 52, sz: 5,
      color: '#1e293b', spec: 0.35
    });
    // Signal housing
    gl3d.drawMesh('box', {
      x, y: base + 52, z,
      sx: 12, sy: 22, sz: 12,
      color: '#0f172a', spec: 0.25
    });
    // Glowing signal bulb
    gl3d.drawMesh('sphere', {
      x, y: base + 52, z: z + 5,
      sx: 8, sy: 8, sz: 6,
      color, emissive: color, emissiveIntensity: 0.7 + 0.6 * glowAlpha
    });
  }

  function drawStreetLamp3D(gl3d, x, z, glowAlpha) {
    const base = getGroundHeight(x, z);
    gl3d.drawMesh('cylinder', {
      x, y: base + 34, z,
      sx: 4, sy: 68, sz: 4,
      color: '#334155', spec: 0.4
    });
    const armDir = z < 730 ? 1 : -1;
    gl3d.drawMesh('box', {
      x, y: base + 67, z: z + armDir * 9,
      sx: 3.5, sy: 3.5, sz: 18,
      color: '#334155', spec: 0.4
    });
    gl3d.drawMesh('sphere', {
      x, y: base + 64, z: z + armDir * 16,
      sx: 10, sy: 5, sz: 10,
      color: '#fef08a', emissive: '#fde047', emissiveIntensity: 0.5 + 0.8 * glowAlpha
    });
  }

  function drawBuilding(gl3d, b, timeSec, themeName) {
    if (b.type === 'pond') {
      drawKoiPond3D(gl3d, b, timeSec, themeName);
      return;
    }

    const theme = getThemeEnv(themeName);
    const glow = theme.glowAlpha;
    const base = 2.5;
    const cx = b.x + b.w / 2;
    const cz = b.y + b.h / 2;

    const heights = {
      station: 112,
      tower: 188,
      izakaya: 88,
      karaoke: 158,
      stall: 58,
      machiya: 84,
      shrine: 92,
      konbini: 76,
      arcade: 152,
      bookstore: 112,
      vegetable: 72,
      hotel: 186,
      school: 124,
      market: 64
    };
    const wallColors = {
      station: '#1e293b',
      tower: '#1e1b4b',
      izakaya: '#2d1c1b',
      karaoke: '#1f1235',
      stall: '#3b2314',
      machiya: '#1c2a24',
      shrine: '#fef2f2',
      konbini: '#e2e8f0',
      arcade: '#18102b',
      bookstore: '#2c221b',
      vegetable: '#263829',
      hotel: '#1e293b',
      school: '#e2e8f0',
      market: '#33241c'
    };
    const roofColors = {
      station: '#334155',
      tower: '#312e81',
      izakaya: '#4a212e',
      karaoke: '#3b0764',
      stall: '#7c2d12',
      machiya: '#1b4332',
      shrine: '#7f1d1d',
      konbini: '#0e7490',
      arcade: '#4c1d95',
      bookstore: '#453220',
      vegetable: '#166534',
      hotel: '#b45309',
      school: '#0369a1',
      market: '#991b1b'
    };

    const bh = heights[b.type] || 100;
    const wallCol = wallColors[b.type] || '#1e293b';
    const roofCol = roofColors[b.type] || '#334155';

    // Stone / concrete plinth
    gl3d.drawMesh('box', {
      x: cx, y: base + 3, z: cz,
      sx: b.w + 8, sy: 6, sz: b.h + 8,
      color: '#1e293b', spec: 0.1
    });

    if (b.type === 'shrine') {
      drawShrineBuilding3D(gl3d, b, base, bh, wallCol, roofCol, glow);
    } else if (b.type === 'stall') {
      drawYataiStall3D(gl3d, b, base, bh, timeSec, glow);
    } else {
      // Main building body
      gl3d.drawMesh('box', {
        x: cx, y: base + 6 + bh / 2, z: cz,
        sx: b.w, sy: bh, sz: b.h,
        color: wallCol, spec: b.type === 'tower' || b.type === 'station' ? 0.35 : 0.12
      });

      // Roof architectural style
      const roofY = base + 6 + bh;
      if (
        b.type === 'izakaya' ||
        b.type === 'machiya' ||
        b.type === 'bookstore' ||
        b.type === 'vegetable' ||
        b.type === 'market'
      ) {
        // Pitched Kawara Japanese roof + overhang eaves
        gl3d.drawMesh('box', {
          x: cx, y: roofY + 3, z: cz,
          sx: b.w + 18, sy: 6, sz: b.h + 18,
          color: '#0f172a', spec: 0.15
        });
        gl3d.drawMesh('gable', {
          x: cx, y: roofY + 26, z: cz,
          sx: b.w + 14, sy: 42, sz: b.h + 14,
          color: roofCol, spec: 0.18
        });
        // Ridge beam
        gl3d.drawMesh('box', {
          x: cx, y: roofY + 48, z: cz,
          sx: b.w + 18, sy: 6, sz: 8,
          color: '#64748b', spec: 0.25
        });
      } else {
        // Modern flat roof parapet + rooftop AC / neon crown
        gl3d.drawMesh('box', {
          x: cx, y: roofY + 4, z: cz,
          sx: b.w + 8, sy: 8, sz: b.h + 8,
          color: roofCol, spec: 0.25
        });
        // Rooftop AC units / penthouse detail
        gl3d.drawMesh('box', {
          x: cx - b.w * 0.22, y: roofY + 14, z: cz - b.h * 0.15,
          sx: 38, sy: 14, sz: 30,
          color: '#475569', spec: 0.2
        });
        if (b.type === 'tower' || b.type === 'karaoke' || b.type === 'arcade' || b.type === 'hotel') {
          gl3d.drawMesh('box', {
            x: cx, y: roofY + 11, z: cz,
            sx: b.w * 0.72, sy: 8, sz: b.h * 0.72,
            color: b.accent, emissive: b.accent, emissiveIntensity: 0.35 + 0.5 * glow
          });
        }
        // School rooftop clock tower
        if (b.type === 'school') {
          gl3d.drawMesh('box', {
            x: cx, y: roofY + 22, z: cz,
            sx: 46, sy: 34, sz: 46,
            color: '#f8fafc', spec: 0.15
          });
          gl3d.drawMesh('hip', {
            x: cx, y: roofY + 46, z: cz,
            sx: 56, sy: 18, sz: 56,
            color: '#0284c7', spec: 0.25
          });
          gl3d.drawMesh('cylinder', {
            x: cx, y: roofY + 24, z: cz + 23.5, rx: Math.PI / 2,
            sx: 22, sy: 2, sz: 22,
            color: '#fef08a', emissive: '#fde047', emissiveIntensity: 0.35 * glow
          });
        }
      }

      // Multi-floor lit windows on front (+Z) and side faces
      const winColor =
        b.type === 'konbini'
          ? '#bae6fd'
          : b.type === 'arcade'
          ? '#e879f9'
          : b.type === 'station'
          ? '#7dd3fc'
          : '#fed7aa';

      const floors = Math.max(1, Math.floor(bh / 46));
      const winCols = Math.max(2, Math.floor((b.w - 36) / 56));
      const winW = 34;
      const gap = (b.w - 36 - winCols * winW) / Math.max(1, winCols - 1);

      for (let f = 0; f < floors; f++) {
        const wy = base + 24 + f * 44;
        const wh = f === 0 ? 28 : 22;
        for (let i = 0; i < winCols; i++) {
          const wx = b.x + 18 + winW / 2 + i * (winW + gap);
          gl3d.drawMesh('box', {
            x: wx, y: wy, z: b.y + b.h + 0.6,
            sx: winW, sy: wh, sz: 2,
            color: winColor,
            emissive: winColor,
            emissiveIntensity: 0.45 + 0.55 * glow,
            spec: 0.4
          });
        }
      }

      // Station glass canopy overhang
      if (b.type === 'station') {
        gl3d.drawMesh('box', {
          x: cx, y: base + 42, z: b.y + b.h + 18,
          sx: b.w * 0.78, sy: 4, sz: 34,
          color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.25 * glow,
          alpha: 0.85, spec: 0.6
        });
      }

      // Konbini glowing cyan & pink fascia stripes
      if (b.type === 'konbini') {
        gl3d.drawMesh('box', {
          x: cx, y: base + 48, z: b.y + b.h + 1.5,
          sx: b.w + 2, sy: 7, sz: 3,
          color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 0.6 + 0.5 * glow
        });
        gl3d.drawMesh('box', {
          x: cx, y: base + 41, z: b.y + b.h + 1.5,
          sx: b.w + 2, sy: 5, sz: 3,
          color: '#f472b6', emissive: '#f472b6', emissiveIntensity: 0.6 + 0.5 * glow
        });
      }

      // Noren curtains on izakaya & machiya
      if (b.type === 'izakaya' || b.type === 'machiya') {
        const curtainCount = 4;
        const cw = (b.w - 44) / curtainCount;
        for (let i = 0; i < curtainCount; i++) {
          gl3d.drawMesh('box', {
            x: b.x + 22 + cw / 2 + i * cw, y: base + 34, z: b.y + b.h + 4,
            sx: cw - 4, sy: 18, sz: 2.5,
            color: i % 2 === 0 ? b.accent : '#f8fafc',
            emissive: i % 2 === 0 ? b.accent : '#334155',
            emissiveIntensity: 0.2 * glow
          });
        }
      }

      // Vertical neon blade sign on tall city buildings
      if (b.type === 'tower' || b.type === 'karaoke' || b.type === 'arcade' || b.type === 'hotel') {
        gl3d.drawMesh('box', {
          x: b.x + b.w + 9, y: base + bh * 0.56, z: b.y + b.h - 24,
          sx: 12, sy: bh * 0.62, sz: 18,
          color: b.accent, emissive: b.accent, emissiveIntensity: 0.55 + 0.6 * glow
        });
      }

      // Hotel golden entrance canopy
      if (b.type === 'hotel') {
        gl3d.drawMesh('box', {
          x: cx, y: base + 34, z: b.y + b.h + 16,
          sx: b.w * 0.54, sy: 5, sz: 30,
          color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.3 + 0.4 * glow, spec: 0.5
        });
      }

      // Vegetable store awning & 3D produce crates filled with colorful vegetables
      if (b.type === 'vegetable') {
        gl3d.drawMesh('box', {
          x: cx, y: base + 36, z: b.y + b.h + 9,
          sx: b.w - 16, sy: 6, sz: 20,
          color: '#16a34a', spec: 0.15
        });
        const produceColors = ['#ef4444', '#4ade80', '#f97316', '#a855f7'];
        const crateCount = Math.min(4, Math.floor((b.w - 40) / 52));
        for (let ci = 0; ci < crateCount; ci++) {
          const crx = b.x + 38 + ci * ((b.w - 76) / Math.max(1, crateCount - 1));
          gl3d.drawMesh('box', { x: crx, y: base + 9, z: b.y + b.h + 10, sx: 28, sy: 11, sz: 14, color: '#78350f' });
          gl3d.drawMesh('sphere', { x: crx - 6, y: base + 16, z: b.y + b.h + 10, sx: 8, sy: 7, sz: 8, color: produceColors[ci % 4] });
          gl3d.drawMesh('sphere', { x: crx + 5, y: base + 16, z: b.y + b.h + 10, sx: 8, sy: 7, sz: 8, color: produceColors[(ci + 1) % 4] });
        }
      }

      // Grand Market Street open-air stalls: striped canopies & market tables on BOTH sides
      if (b.type === 'market') {
        const stripes = 6;
        const sw = (b.w - 12) / stripes;
        for (let si = 0; si < stripes; si++) {
          const sCol = si % 2 === 0 ? b.accent : '#f8fafc';
          // North awning facing Grand Market Street (h_st_2)
          gl3d.drawMesh('box', {
            x: b.x + 6 + sw / 2 + si * sw, y: base + 38, z: b.y - 10, rx: -0.25,
            sx: sw - 1, sy: 4, sz: 22, color: sCol
          });
          // South awning
          gl3d.drawMesh('box', {
            x: b.x + 6 + sw / 2 + si * sw, y: base + 38, z: b.y + b.h + 10, rx: 0.25,
            sx: sw - 1, sy: 4, sz: 22, color: sCol
          });
        }
        // Market display tables with colorful goods along North street-front
        for (let ti = 0; ti < 3; ti++) {
          const tx = b.x + 48 + ti * ((b.w - 96) / 2);
          gl3d.drawMesh('box', { x: tx, y: base + 11, z: b.y - 11, sx: 38, sy: 12, sz: 16, color: '#92400e' });
          gl3d.drawMesh('sphere', { x: tx - 8, y: base + 19, z: b.y - 11, sx: 9, sy: 7, sz: 9, color: b.accent });
          gl3d.drawMesh('sphere', { x: tx + 8, y: base + 19, z: b.y - 11, sx: 9, sy: 7, sz: 9, color: '#fde047' });
        }
      }
    }

    // Crisp 3D Neon Japanese Signboard on front facade
    const signW = Math.min(b.w - 16, 196);
    const signH = 44;
    const signY = b.type === 'stall' ? base + 56 : base + Math.min(bh - 14, 72);
    const signZ = b.y + b.h + 4.5;
    const signTex = getSignTexture(gl3d, b);

    // Sign backing frame
    gl3d.drawMesh('box', {
      x: cx, y: signY, z: signZ - 2.2,
      sx: signW + 6, sy: signH + 6, sz: 4,
      color: b.accent, emissive: b.accent, emissiveIntensity: 0.4 + 0.55 * glow
    });
    // Textured front face
    gl3d.drawMesh('box', {
      x: cx, y: signY, z: signZ,
      sx: signW, sy: signH, sz: 1.5,
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 0.35 + 0.45 * glow,
      texture: signTex
    });

    // Rising 3D steam puffs above Ramen Shop & Yakitori Stall
    if (b.id === 'ramen_shop' || b.id === 'yakitori_stall') {
      const steamBaseY = base + bh + 18;
      for (let i = 0; i < 4; i++) {
        const t = (timeSec * 0.52 + i * 0.25) % 1;
        const sx = cx + Math.sin(timeSec * 2 + i * 1.7) * 16;
        const sy = steamBaseY + t * 52;
        const sz = b.y + b.h - 20 + Math.cos(timeSec * 1.5 + i) * 8;
        const r = 9 + t * 14;
        gl3d.drawMesh('sphere', {
          x: sx, y: sy, z: sz,
          sx: r, sy: r * 0.85, sz: r,
          color: '#f8fafc', alpha: (1 - t) * 0.34,
          noDepthWrite: true
        });
      }
    }
  }

  function drawShrineBuilding3D(gl3d, b, base, bh, wallCol, roofCol, glow) {
    const cx = b.x + b.w / 2;
    const cz = b.y + b.h / 2;
    // Stepped stone foundation
    gl3d.drawMesh('box', {
      x: cx, y: base + 8, z: cz + 6,
      sx: b.w + 18, sy: 10, sz: b.h + 22,
      color: '#475569', spec: 0.1
    });
    // Main sanctuary hall
    gl3d.drawMesh('box', {
      x: cx, y: base + 12 + (bh - 20) / 2, z: cz - 6,
      sx: b.w - 18, sy: bh - 20, sz: b.h - 26,
      color: wallCol, spec: 0.1
    });
    // Vermilion front pillars
    const pillarPositions = [-0.42, -0.18, 0.18, 0.42];
    for (const px of pillarPositions) {
      gl3d.drawMesh('cylinder', {
        x: cx + b.w * px, y: base + 12 + (bh - 18) / 2, z: b.y + b.h - 4,
        sx: 11, sy: bh - 18, sz: 11,
        color: '#dc2626', spec: 0.25
      });
    }
    // Warm sanctuary glow doorway
    gl3d.drawMesh('box', {
      x: cx, y: base + 34, z: b.y + b.h - 18,
      sx: 78, sy: 44, sz: 4,
      color: '#fde68a', emissive: '#fbbf24', emissiveIntensity: 0.55 + 0.5 * glow
    });
    // Sweeping Japanese hip roof
    const roofY = base + bh - 6;
    gl3d.drawMesh('box', {
      x: cx, y: roofY + 3, z: cz,
      sx: b.w + 34, sy: 7, sz: b.h + 34,
      color: '#450a0a', spec: 0.2
    });
    gl3d.drawMesh('hip', {
      x: cx, y: roofY + 30, z: cz,
      sx: b.w + 26, sy: 48, sz: b.h + 26,
      color: roofCol, spec: 0.22
    });
    // Gold ridge ornament
    gl3d.drawMesh('box', {
      x: cx, y: roofY + 55, z: cz,
      sx: b.w * 0.55, sy: 7, sz: 10,
      color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.25 * glow, spec: 0.6
    });
  }

  function drawYataiStall3D(gl3d, b, base, bh, timeSec, glow) {
    const cx = b.x + b.w / 2;
    const cz = b.y + b.h / 2;
    // Wooden counter base
    gl3d.drawMesh('box', {
      x: cx, y: base + 18, z: cz + 8,
      sx: b.w - 10, sy: 26, sz: b.h - 14,
      color: '#5c2d16', spec: 0.12
    });
    // Warm kitchen glow inside
    gl3d.drawMesh('box', {
      x: cx, y: base + 36, z: cz - 6,
      sx: b.w - 28, sy: 22, sz: b.h - 36,
      color: '#fb923c', emissive: '#f97316', emissiveIntensity: 0.45 + 0.5 * glow
    });
    // Corner wooden posts
    const dx = b.w / 2 - 12;
    const dz = b.h / 2 - 10;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        gl3d.drawMesh('cylinder', {
          x: cx + sx * dx, y: base + 32, z: cz + sz * dz,
          sx: 7, sy: 54, sz: 7,
          color: '#78350f'
        });
      }
    }
    // Pitched awning roof
    gl3d.drawMesh('gable', {
      x: cx, y: base + bh + 12, z: cz,
      sx: b.w + 22, sy: 28, sz: b.h + 22,
      color: '#9a3412', spec: 0.15
    });
    // Hanging Noren curtains
    for (let i = 0; i < 4; i++) {
      const cw = (b.w - 30) / 4;
      gl3d.drawMesh('box', {
        x: b.x + 15 + cw / 2 + i * cw, y: base + 42, z: b.y + b.h - 4,
        sx: cw - 4, sy: 14, sz: 2,
        color: i % 2 === 0 ? '#f59e0b' : '#fef3c7'
      });
    }
  }

  function drawKoiPond3D(gl3d, b, timeSec, themeName) {
    const glow = getThemeEnv(themeName).glowAlpha;
    const cx = b.x + b.w / 2;
    const cz = b.y + b.h / 2;
    const base = 2.5;

    // Raised stone rim walls (4 borders framing recessed water)
    const rim = 14;
    const rimH = 7;
    // Top / Bottom / Left / Right rims
    gl3d.drawMesh('box', { x: cx, y: base + rimH / 2, z: b.y - rim / 2, sx: b.w + rim * 2, sy: rimH, sz: rim, color: '#64748b', spec: 0.15 });
    gl3d.drawMesh('box', { x: cx, y: base + rimH / 2, z: b.y + b.h + rim / 2, sx: b.w + rim * 2, sy: rimH, sz: rim, color: '#64748b', spec: 0.15 });
    gl3d.drawMesh('box', { x: b.x - rim / 2, y: base + rimH / 2, z: cz, sx: rim, sy: rimH, sz: b.h, color: '#475569', spec: 0.15 });
    gl3d.drawMesh('box', { x: b.x + b.w + rim / 2, y: base + rimH / 2, z: cz, sx: rim, sy: rimH, sz: b.h, color: '#475569', spec: 0.15 });

    // Deep pond basin floor
    gl3d.drawMesh('plane', {
      x: cx, y: base + 0.5, z: cz,
      sx: b.w, sy: 1, sz: b.h,
      color: '#06283d', spec: 0.1
    });

    // Swimming 3D Koi Fish
    for (const k of KOI_FISH) {
      const angle = timeSec * k.speed + k.phase;
      const fx = b.x + k.offsetX + Math.cos(angle) * 32;
      const fz = b.y + k.offsetY + Math.sin(angle * 1.3) * 18;
      const vx = -Math.sin(angle) * 32 * k.speed;
      const vz = Math.cos(angle * 1.3) * 18 * 1.3 * k.speed;
      const yaw = Math.atan2(vx, vz);

      // Koi body
      gl3d.drawMesh('sphere', {
        x: fx, y: base + 2.5, z: fz,
        ry: yaw,
        sx: 8, sy: 5, sz: 18,
        color: k.color, emissive: k.color, emissiveIntensity: 0.18 + 0.15 * glow
      });
      // Tail fin
      const wag = Math.sin(timeSec * 9 + k.phase) * 0.35;
      gl3d.drawMesh('cone', {
        x: fx - Math.sin(yaw) * 10, y: base + 2.5, z: fz - Math.cos(yaw) * 10,
        rx: Math.PI / 2, ry: yaw + wag,
        sx: 6, sy: 9, sz: 3,
        color: k.color
      });
    }

    // 3D Lily pads on surface
    const pads = [
      { x: b.x + 55, z: b.y + 48, r: 16 },
      { x: b.x + 76, z: b.y + 62, r: 11 },
      { x: b.x + 265, z: b.y + 165, r: 18 },
      { x: b.x + 240, z: b.y + 180, r: 12 }
    ];
    for (const p of pads) {
      gl3d.drawMesh('cylinder', {
        x: p.x, y: base + 4.4, z: p.z,
        sx: p.r, sy: 0.8, sz: p.r,
        color: '#16a34a', spec: 0.2
      });
    }

    // Translucent water surface
    gl3d.drawMesh('plane', {
      x: cx, y: base + 4.1, z: cz,
      sx: b.w, sy: 1, sz: b.h,
      color: '#0ea5e9', emissive: '#0369a1', emissiveIntensity: 0.22 * glow,
      alpha: 0.56, spec: 0.85, noDepthWrite: true
    });

    // Expanding water ripple rings
    for (let i = 0; i < 3; i++) {
      const r = ((timeSec * 18 + i * 24) % 42) + 8;
      gl3d.drawMesh('ring', {
        x: b.x + 110 + i * 68, y: base + 4.3, z: b.y + 88 + (i % 2) * 44,
        sx: r, sy: 1, sz: r,
        color: '#bae6fd', alpha: (1 - r / 50) * 0.45,
        noDepthWrite: true
      });
    }
  }

  function drawToriiGate(gl3d) {
    const x = 330;
    const z = 1135;
    const base = getGroundHeight(x, z);

    // Stone pillar bases (Kamebara)
    gl3d.drawMesh('box', { x: x - 52, y: base + 7, z, sx: 20, sy: 14, sz: 20, color: '#1e293b', spec: 0.2 });
    gl3d.drawMesh('box', { x: x + 52, y: base + 7, z, sx: 20, sy: 14, sz: 20, color: '#1e293b', spec: 0.2 });

    // Tall vermilion pillars (Hashira)
    gl3d.drawMesh('cylinder', { x: x - 50, y: base + 56, z, rz: -0.03, sx: 13, sy: 92, sz: 13, color: '#dc2626', spec: 0.3 });
    gl3d.drawMesh('cylinder', { x: x + 50, y: base + 56, z, rz: 0.03, sx: 13, sy: 92, sz: 13, color: '#dc2626', spec: 0.3 });

    // Lower tie beam (Nuki)
    gl3d.drawMesh('box', { x, y: base + 76, z, sx: 132, sy: 9, sz: 10, color: '#ef4444', spec: 0.25 });

    // Central plaque (Gakuzuka)
    gl3d.drawMesh('box', { x, y: base + 89, z, sx: 16, sy: 18, sz: 11, color: '#0f172a', spec: 0.25 });
    gl3d.drawMesh('box', { x, y: base + 89, z: z + 5.8, sx: 11, sy: 13, sz: 1, color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.3 });

    // Upper lintel (Shimaki + Kasagi)
    gl3d.drawMesh('box', { x, y: base + 99, z, sx: 154, sy: 10, sz: 16, color: '#b91c1c', spec: 0.3 });
    gl3d.drawMesh('box', { x, y: base + 106, z, sx: 164, sy: 6, sz: 19, color: '#0f172a', spec: 0.35 });
  }

  function drawInteractable(gl3d, spot, isOccupied, isNearby, timeSec, themeName) {
    const glow = getThemeEnv(themeName).glowAlpha;
    const base = getGroundHeight(spot.x, spot.y);

    if (spot.type === 'seat') {
      // Wooden ramen stool
      gl3d.drawMesh('cylinder', {
        x: spot.x, y: base + 9, z: spot.y,
        sx: 7, sy: 18, sz: 7,
        color: '#451a03'
      });
      gl3d.drawMesh('ring', {
        x: spot.x, y: base + 6, z: spot.y,
        sx: 10, sy: 1, sz: 10,
        color: '#78350f'
      });
      gl3d.drawMesh('cylinder', {
        x: spot.x, y: base + 19, z: spot.y,
        sx: 22, sy: 5, sz: 22,
        color: isOccupied ? '#f43f5e' : isNearby ? '#38bdf8' : '#d97706',
        emissive: isNearby ? '#38bdf8' : '#000000',
        emissiveIntensity: isNearby ? 0.35 : 0,
        spec: 0.25
      });
    } else if (spot.type === 'bench') {
      const rotY = spot.dir === 'right' ? Math.PI / 2 : 0;
      const isRight = spot.dir === 'right';
      // Iron legs
      const lx = isRight ? 0 : 18;
      const lz = isRight ? 18 : 0;
      gl3d.drawMesh('box', { x: spot.x - lx, y: base + 7, z: spot.y - lz, ry: rotY, sx: 4, sy: 14, sz: 16, color: '#1e293b' });
      gl3d.drawMesh('box', { x: spot.x + lx, y: base + 7, z: spot.y + lz, ry: rotY, sx: 4, sy: 14, sz: 16, color: '#1e293b' });
      // Seat plank
      gl3d.drawMesh('box', {
        x: spot.x, y: base + 15, z: spot.y, ry: rotY,
        sx: 48, sy: 4, sz: 18,
        color: isNearby ? '#fbbf24' : '#b45309', spec: 0.15
      });
      // Backrest
      const backOffX = isRight ? -7 : 0;
      const backOffZ = isRight ? 0 : -7;
      gl3d.drawMesh('box', {
        x: spot.x + backOffX, y: base + 24, z: spot.y + backOffZ, ry: rotY,
        sx: 48, sy: 12, sz: 3.5,
        color: '#92400e', spec: 0.15
      });
    } else if (spot.type === 'vending') {
      // Glowing Japanese Vending Machine
      gl3d.drawMesh('box', {
        x: spot.x, y: base + 26, z: spot.y,
        sx: 32, sy: 52, sz: 24,
        color: '#0284c7', spec: 0.35
      });
      // Backlit display window
      gl3d.drawMesh('box', {
        x: spot.x, y: base + 33, z: spot.y + 12.2,
        sx: 24, sy: 24, sz: 1.5,
        color: '#e0f2fe', emissive: '#38bdf8', emissiveIntensity: 0.55 + 0.55 * glow,
        spec: 0.6
      });
      // Colorful drink rows
      gl3d.drawMesh('box', { x: spot.x - 7, y: base + 38, z: spot.y + 13.1, sx: 5, sy: 7, sz: 1, color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 0.4 });
      gl3d.drawMesh('box', { x: spot.x, y: base + 38, z: spot.y + 13.1, sx: 5, sy: 7, sz: 1, color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.4 });
      gl3d.drawMesh('box', { x: spot.x + 7, y: base + 38, z: spot.y + 13.1, sx: 5, sy: 7, sz: 1, color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.4 });
      // Dispense slot
      gl3d.drawMesh('box', { x: spot.x, y: base + 10, z: spot.y + 12.2, sx: 22, sy: 8, sz: 1.5, color: '#0f172a' });
    } else if (spot.type === 'shrine') {
      // Wooden offering box (Saisen-bako)
      gl3d.drawMesh('box', {
        x: spot.x, y: base + 13, z: spot.y,
        sx: 38, sy: 24, sz: 26,
        color: '#78350f', spec: 0.15
      });
      // Slatted top
      gl3d.drawMesh('box', {
        x: spot.x, y: base + 26, z: spot.y,
        sx: 40, sy: 3, sz: 28,
        color: '#b45309', spec: 0.15
      });
      // Bell frame & golden suzu bell
      gl3d.drawMesh('cylinder', { x: spot.x, y: base + 42, z: spot.y - 4, sx: 3, sy: 32, sz: 3, color: '#f8fafc' });
      gl3d.drawMesh('sphere', {
        x: spot.x, y: base + 48 + Math.sin(timeSec * 3) * 0.6, z: spot.y,
        sx: 14, sy: 14, sz: 14,
        color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 0.3 + 0.3 * glow, spec: 0.8
      });
    }

    // Nearby highlight pulse ring on ground
    if (isNearby) {
      const pulse = 24 + Math.sin(timeSec * 5) * 3;
      gl3d.drawMesh('ring', {
        x: spot.x, y: base + 0.45, z: spot.y,
        sx: pulse, sy: 1, sz: pulse,
        color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.7,
        alpha: 0.75, noDepthWrite: true
      });
    }
  }

  function drawInteractablePromptOverlay(ctx, proj, spot, timeSec) {
    if (!proj || !proj.visible) return;
    const bob = Math.sin(timeSec * 5) * 3;
    const label = `[E] ${spot.label}`;
    ctx.save();
    ctx.font = '700 11.5px "Segoe UI", sans-serif';
    const w = ctx.measureText(label).width + 18;
    const px = proj.x;
    const py = proj.y - 16 + bob;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    drawRoundedRect2D(ctx, px - w / 2, py - 11, w, 22, 11);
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

  function drawTree(gl3d, t, timeSec) {
    const base = getGroundHeight(t.x, t.y);
    const sway = Math.sin(timeSec * 1.4 + t.x * 0.01) * 0.04;

    // Trunk
    gl3d.drawMesh('cylinder', {
      x: t.x, y: base + 24, z: t.y,
      rz: sway * 0.5,
      sx: 12, sy: 48, sz: 12,
      color: '#451a03', spec: 0.06
    });

    if (t.kind === 'pine') {
      const tiers = [
        { y: 46, s: 56, h: 36, c: '#166534' },
        { y: 68, s: 44, h: 32, c: '#15803d' },
        { y: 88, s: 30, h: 26, c: '#22c55e' }
      ];
      for (const tier of tiers) {
        gl3d.drawMesh('cone', {
          x: t.x + sway * 16, y: base + tier.y, z: t.y,
          rz: sway,
          sx: tier.s, sy: tier.h, sz: tier.s,
          color: tier.c, spec: 0.08
        });
      }
      return;
    }

    const palette =
      t.kind === 'sakura'
        ? ['#f9a8d4', '#f472b6', '#fbcfe8']
        : ['#fb923c', '#ea580c', '#fdba74'];

    const sxOff = sway * 38;
    gl3d.drawMesh('sphere', {
      x: t.x + sxOff, y: base + 58, z: t.y,
      sx: 64, sy: 48, sz: 64,
      color: palette[1], spec: 0.08
    });
    gl3d.drawMesh('sphere', {
      x: t.x - 20 + sxOff, y: base + 50, z: t.y + 10,
      sx: 44, sy: 36, sz: 44,
      color: palette[0], spec: 0.08
    });
    gl3d.drawMesh('sphere', {
      x: t.x + 22 + sxOff, y: base + 52, z: t.y - 8,
      sx: 44, sy: 36, sz: 44,
      color: palette[0], spec: 0.08
    });
    gl3d.drawMesh('sphere', {
      x: t.x + sxOff * 1.2, y: base + 74, z: t.y,
      sx: 38, sy: 28, sz: 38,
      color: palette[2], spec: 0.08
    });
  }

  function drawOverheadLanterns(gl3d, timeSec, themeName) {
    const glow = getThemeEnv(themeName).glowAlpha;
    const strings = [
      { x1: 1180, z1: 270, x2: 1450, z2: 400 },
      { x1: 1460, z1: 270, x2: 1760, z2: 390 },
      { x1: 1450, z1: 420, x2: 1750, z2: 420 }
    ];
    const hangY = 98;

    for (const s of strings) {
      const dx = s.x2 - s.x1;
      const dz = s.z2 - s.z1;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      // Cable
      gl3d.drawMesh('cylinder', {
        x: (s.x1 + s.x2) / 2, y: hangY + 6, z: (s.z1 + s.z2) / 2,
        rx: Math.PI / 2, ry: yaw,
        sx: 1.5, sy: len, sz: 1.5,
        color: '#0f172a'
      });

      const steps = 6;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const lx = s.x1 + dx * t;
        const lz = s.z1 + dz * t;
        const sag = Math.sin(t * Math.PI) * 10;
        const sway = Math.sin(timeSec * 2 + i) * 1.8;
        const col = i % 2 === 0 ? '#f43f5e' : '#f59e0b';

        // Lantern body
        gl3d.drawMesh('sphere', {
          x: lx + sway, y: hangY - sag, z: lz,
          sx: 12, sy: 16, sz: 12,
          color: col, emissive: col, emissiveIntensity: 0.45 + 0.75 * glow
        });
        // Dark top/bottom caps
        gl3d.drawMesh('cylinder', { x: lx + sway, y: hangY - sag + 8, z: lz, sx: 7, sy: 2.5, sz: 7, color: '#0f172a' });
        gl3d.drawMesh('cylinder', { x: lx + sway, y: hangY - sag - 8, z: lz, sx: 7, sy: 2.5, sz: 7, color: '#0f172a' });
      }
    }
  }

  function drawTrainOverpass(gl3d, timeSec, themeName, camX = 580, camZ = 540) {
    if (camZ > 1500) return;
    const glow = getThemeEnv(themeName).glowAlpha;
    const deckY = 74;

    // Viaduct deck along top edge z = 29
    gl3d.drawMesh('box', {
      x: WORLD_WIDTH / 2, y: deckY, z: 29,
      sx: WORLD_WIDTH + 400, sy: 10, sz: 34,
      color: '#1e293b', spec: 0.15
    });
    // Side parapet walls
    gl3d.drawMesh('box', { x: WORLD_WIDTH / 2, y: deckY + 7, z: 13, sx: WORLD_WIDTH + 400, sy: 6, sz: 3, color: '#475569' });
    gl3d.drawMesh('box', { x: WORLD_WIDTH / 2, y: deckY + 7, z: 45, sx: WORLD_WIDTH + 400, sy: 6, sz: 3, color: '#475569' });

    // Concrete bridge piers inside camera window
    const startPierX = Math.max(160, Math.floor((camX - 1500) / 320) * 320 + 160);
    for (let px = startPierX; px <= Math.min(WORLD_WIDTH - 120, camX + 1500); px += 320) {
      gl3d.drawMesh('box', {
        x: px, y: deckY / 2, z: 29,
        sx: 18, sy: deckY, sz: 22,
        color: '#334155', spec: 0.1
      });
    }

    // 4-car 3D Yamanote commuter train every 18s
    const cycle = timeSec % 18;
    if (cycle < 10) {
      const trainX = -520 + (cycle / 10) * (WORLD_WIDTH + 1040);
      for (let car = 0; car < 4; car++) {
        const cx = trainX + car * 126 + 59;
        // Train car body
        gl3d.drawMesh('box', {
          x: cx, y: deckY + 15, z: 29,
          sx: 118, sy: 20, sz: 22,
          color: '#e2e8f0', spec: 0.45
        });
        // Yamanote emerald stripe
        gl3d.drawMesh('box', {
          x: cx, y: deckY + 11, z: 40.3,
          sx: 116, sy: 4, sz: 0.8,
          color: '#10b981', emissive: '#10b981', emissiveIntensity: 0.25 * glow
        });
        // Lit passenger windows
        for (let w = 0; w < 4; w++) {
          gl3d.drawMesh('box', {
            x: cx - 39 + w * 26, y: deckY + 18, z: 40.3,
            sx: 16, sy: 7, sz: 0.8,
            color: '#fef08a', emissive: '#fde047', emissiveIntensity: 0.65 + 0.35 * glow
          });
        }
        // Train front headlight on lead car
        if (car === 3) {
          gl3d.drawMesh('sphere', {
            x: cx + 59, y: deckY + 12, z: 29,
            sx: 4, sy: 5, sz: 8,
            color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 1.0
          });
        }
      }
    }
  }

  function drawSakuraPetals(gl3d, dt, timeSec, camX = 580, camZ = 540) {
    const winW = 2400;
    const winH = 1800;
    const baseOffX = Math.floor((camX - winW * 0.5) / winW) * winW;
    const baseOffZ = Math.floor((camZ - winH * 0.5) / winH) * winH;

    for (const p of PETALS) {
      p.x = (p.x + p.vx * dt + Math.sin(timeSec + p.phase) * 0.4) % winW;
      p.y = (p.y + p.vy * dt) % winH;
      p.h -= p.vh * dt;
      if (p.h < 4) p.h = 105;

      let wx = baseOffX + p.x;
      if (wx < camX - winW * 0.5) wx += winW;
      let wz = baseOffZ + p.y;
      if (wz < camZ - winH * 0.5) wz += winH;

      gl3d.drawMesh('plane', {
        x: wx, y: p.h, z: wz,
        rx: Math.sin(timeSec * 2.2 + p.phase) * 0.8,
        ry: timeSec * 1.5 + p.phase,
        rz: Math.cos(timeSec * 1.7 + p.phase) * 0.6,
        sx: p.size * 1.5, sy: 1, sz: p.size * 0.9,
        color: '#fbcfe8', emissive: '#f9a8d4', emissiveIntensity: 0.25,
        alpha: 0.88, doubleSided: true
      });
    }
  }

  function drawPlayground(gl3d, pg, timeSec) {
    const base = 2.5;
    const cx = pg.x + pg.w / 2;
    const cz = pg.y + pg.h / 2;

    // Soft safety grass mat + wooden sandbox rim
    gl3d.drawMesh('box', {
      x: cx, y: base + 0.6, z: cz,
      sx: pg.w, sy: 1.2, sz: pg.h,
      color: '#15803d', spec: 0.05
    });
    gl3d.drawMesh('box', {
      x: cx + pg.w * 0.24, y: base + 1.5, z: cz + pg.h * 0.16,
      sx: 56, sy: 2.2, sz: 44,
      color: '#fde68a', spec: 0.04
    });

    // Colorful 3D Slide
    const sx = cx - pg.w * 0.26;
    const sz = cz - pg.h * 0.14;
    gl3d.drawMesh('box', { x: sx, y: base + 16, z: sz, sx: 22, sy: 30, sz: 22, color: '#ef4444' });
    gl3d.drawMesh('box', { x: sx + 18, y: base + 14, z: sz + 18, rx: 0.52, ry: -0.78, sx: 14, sy: 4, sz: 38, color: '#facc15', spec: 0.45 });

    // 3D Swing Set with gently swinging seats
    const swX = cx + pg.w * 0.22;
    const swZ = cz - pg.h * 0.2;
    gl3d.drawMesh('cylinder', { x: swX - 24, y: base + 20, z: swZ, rz: 0.12, sx: 3.5, sy: 40, sz: 3.5, color: '#38bdf8' });
    gl3d.drawMesh('cylinder', { x: swX + 24, y: base + 20, z: swZ, rz: -0.12, sx: 3.5, sy: 40, sz: 3.5, color: '#38bdf8' });
    gl3d.drawMesh('cylinder', { x: swX, y: base + 38, z: swZ, rz: Math.PI / 2, sx: 3.5, sy: 52, sz: 3.5, color: '#38bdf8' });
    const swingAng = Math.sin(timeSec * 2.4) * 0.28;
    for (const dx of [-10, 10]) {
      gl3d.drawMesh('box', {
        x: swX + dx, y: base + 15, z: swZ + Math.sin(swingAng) * 8,
        rx: swingAng,
        sx: 10, sy: 2, sz: 7, color: '#f472b6'
      });
    }

    // Rocking 3D Seesaw
    const ssX = cx - pg.w * 0.18;
    const ssZ = cz + pg.h * 0.24;
    gl3d.drawMesh('cone', { x: ssX, y: base + 5, z: ssZ, sx: 10, sy: 10, sz: 10, color: '#f59e0b' });
    gl3d.drawMesh('box', {
      x: ssX, y: base + 10, z: ssZ,
      rz: Math.sin(timeSec * 2.0) * 0.18,
      sx: 46, sy: 3, sz: 8, color: '#22c55e'
    });

    // Rotating 3D Carousel Spinner
    const spX = cx + 4;
    const spZ = cz + 2;
    gl3d.drawMesh('cylinder', {
      x: spX, y: base + 4, z: spZ, ry: timeSec * 1.4,
      sx: 32, sy: 3, sz: 32, color: '#a855f7', spec: 0.35
    });
    gl3d.drawMesh('cylinder', { x: spX, y: base + 12, z: spZ, sx: 4, sy: 16, sz: 4, color: '#e2e8f0' });
  }

  function drawWalkTarget(gl3d, walkTarget, timeSec) {
    if (!walkTarget) return;
    const base = getGroundHeight(walkTarget.x, walkTarget.y);
    const pulse = 13 + Math.sin(timeSec * 8) * 3;
    gl3d.drawMesh('ring', {
      x: walkTarget.x, y: base + 0.45, z: walkTarget.y,
      sx: pulse, sy: 1, sz: pulse,
      color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0.8,
      alpha: 0.78, noDepthWrite: true
    });
  }

  root.WorldRenderer = {
    getThemeEnv,
    getGroundHeight,
    drawGround,
    drawBuilding,
    drawToriiGate,
    drawInteractable,
    drawInteractablePromptOverlay,
    drawTree,
    drawOverheadLanterns,
    drawTrainOverpass,
    drawSakuraPetals,
    drawPlayground,
    drawWalkTarget
  };
})(window);
