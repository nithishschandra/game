(function (root) {
  const { WORLD_WIDTH, WORLD_HEIGHT, BUILDINGS, INTERACTABLES, TREES } = root.WorldData;

  // Generate static sakura petals & koi fish once
  const PETALS = Array.from({ length: 85 }, (_, i) => ({
    x: (i * 197) % WORLD_WIDTH,
    y: (i * 313) % WORLD_HEIGHT,
    vx: 18 + (i % 5) * 6,
    vy: 14 + (i % 4) * 5,
    size: 3 + (i % 3) * 1.4,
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
      asphalt: '#161b2e',
      sidewalk: '#232a42',
      alleyStone: '#262338',
      parkGrass: '#172e2b',
      parkPath: '#474359',
      roadLine: 'rgba(226, 232, 240, 0.25)',
      ambientTint: 'rgba(10, 14, 35, 0.26)',
      glowAlpha: 1
    },
    sunset: {
      asphalt: '#2a223a',
      sidewalk: '#3c314e',
      alleyStone: '#433049',
      parkGrass: '#284232',
      parkPath: '#6b5768',
      roadLine: 'rgba(254, 215, 170, 0.36)',
      ambientTint: 'rgba(249, 115, 22, 0.12)',
      glowAlpha: 0.75
    },
    day: {
      asphalt: '#334155',
      sidewalk: '#64748b',
      alleyStone: '#78716c',
      parkGrass: '#2d6a4f',
      parkPath: '#cbd5e1',
      roadLine: 'rgba(255, 255, 255, 0.55)',
      ambientTint: 'rgba(255, 255, 255, 0.0)',
      glowAlpha: 0.28
    }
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

  function drawGround(ctx, timeSec, themeName) {
    const theme = THEMES[themeName] || THEMES.night;

    // Base city asphalt
    ctx.fillStyle = theme.asphalt;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Sidewalks around top station block
    ctx.fillStyle = theme.sidewalk;
    drawRoundedRect(ctx, 24, 24, 1020, 340, 18);
    ctx.fill();

    // Omoide Yokocho stone-paved alley (top-right)
    ctx.fillStyle = theme.alleyStone;
    drawRoundedRect(ctx, 1120, 30, 1045, 650, 16);
    ctx.fill();

    // Stone tile grid in Yokocho
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let x = 1140; x < 2150; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 40);
      ctx.lineTo(x, 670);
      ctx.stroke();
    }
    for (let y = 40; y < 670; y += 48) {
      ctx.beginPath();
      ctx.moveTo(1140, y);
      ctx.lineTo(2150, y);
      ctx.stroke();
    }

    // Sakura Shrine & Park grass (bottom-left)
    ctx.fillStyle = theme.parkGrass;
    drawRoundedRect(ctx, 35, 810, 1060, 650, 28);
    ctx.fill();

    // Stone park walkways
    ctx.fillStyle = theme.parkPath;
    drawRoundedRect(ctx, 280, 760, 100, 620, 14);
    ctx.fill();
    drawRoundedRect(ctx, 290, 1130, 740, 68, 14);
    ctx.fill();

    // Stepping stones near pond
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(570 + i * 70, 965 + Math.sin(i) * 8, 18, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Konbini & Arcade Plaza pavement (bottom-right)
    ctx.fillStyle = theme.sidewalk;
    drawRoundedRect(ctx, 1150, 810, 1010, 645, 22);
    ctx.fill();

    // Main avenues: horizontal road (y: 660..790) & vertical road (x: 520..680 & 1050..1140)
    ctx.fillStyle = theme.asphalt;
    ctx.fillRect(0, 665, WORLD_WIDTH, 130);
    ctx.fillRect(540, 360, 170, 440);
    ctx.fillRect(1040, 0, 110, WORLD_HEIGHT);

    // Road lane dashes
    ctx.strokeStyle = theme.roadLine;
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 18]);
    ctx.beginPath();
    ctx.moveTo(20, 730);
    ctx.lineTo(2180, 730);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(1095, 20);
    ctx.lineTo(1095, 1480);
    ctx.stroke();
    ctx.setLineDash([]);

    // Shibuya Scramble Crosswalks at (540..710, 665..795) and (1040..1150, 665..795)
    drawCrosswalk(ctx, 545, 672, 160, 116, 'horizontal');
    drawCrosswalk(ctx, 485, 672, 48, 116, 'vertical');
    drawCrosswalk(ctx, 725, 672, 48, 116, 'vertical');
    drawCrosswalk(ctx, 1046, 672, 98, 116, 'horizontal');

    // Traffic signal indicators at scramble crossing
    const cycle = timeSec % 14;
    const nsGreen = cycle < 6;
    const ewGreen = cycle >= 7 && cycle < 13;
    drawTrafficSignal(ctx, 520, 650, nsGreen ? '#22c55e' : '#ef4444');
    drawTrafficSignal(ctx, 730, 650, ewGreen ? '#22c55e' : '#ef4444');
    drawTrafficSignal(ctx, 520, 800, ewGreen ? '#22c55e' : '#ef4444');
    drawTrafficSignal(ctx, 730, 800, nsGreen ? '#22c55e' : '#ef4444');

    // Wet street neon reflection pools at night
    if (themeName === 'night') {
      const grad = ctx.createRadialGradient(625, 730, 15, 625, 730, 190);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
      grad.addColorStop(0.5, 'rgba(244, 114, 182, 0.08)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(420, 560, 410, 340);
    }
  }

  function drawCrosswalk(ctx, x, y, w, h, orient) {
    ctx.fillStyle = 'rgba(241, 245, 249, 0.68)';
    if (orient === 'horizontal') {
      for (let sy = y + 8; sy < y + h - 8; sy += 20) {
        ctx.fillRect(x, sy, w, 10);
      }
    } else {
      for (let sx = x + 6; sx < x + w - 6; sx += 16) {
        ctx.fillRect(sx, y, 8, h);
      }
    }
  }

  function drawTrafficSignal(ctx, x, y, color) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function drawBuilding(ctx, b, timeSec, themeName) {
    const theme = THEMES[themeName] || THEMES.night;
    if (b.type === 'pond') {
      drawKoiPond(ctx, b, timeSec);
      return;
    }

    // Soft drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    drawRoundedRect(ctx, b.x + 8, b.y + 12, b.w, b.h, 12);
    ctx.fill();

    // Building body
    const wallH = Math.min(54, Math.floor(b.h * 0.32));
    const roofH = b.h - wallH;

    // Roof
    const roofColors = {
      station: '#1e293b',
      tower: '#312e81',
      izakaya: '#3b1d2a',
      karaoke: '#2e1065',
      stall: '#451a03',
      machiya: '#1b3a2f',
      shrine: '#7f1d1d',
      konbini: '#164e63',
      arcade: '#3b0764',
      bookstore: '#3f2e1d'
    };

    ctx.fillStyle = roofColors[b.type] || '#1e293b';
    drawRoundedRect(ctx, b.x, b.y, b.w, roofH + 14, 10);
    ctx.fill();

    // Roof ridge / Japanese tile lines
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    for (let rx = b.x + 20; rx < b.x + b.w - 15; rx += 26) {
      ctx.beginPath();
      ctx.moveTo(rx, b.y + 6);
      ctx.lineTo(rx, b.y + roofH);
      ctx.stroke();
    }

    // Front facade
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(b.x + 4, b.y + roofH, b.w - 8, wallH);

    // Glowing storefront windows
    const winColor =
      b.type === 'konbini'
        ? '#bae6fd'
        : b.type === 'arcade'
        ? '#e879f9'
        : b.type === 'shrine'
        ? '#fde68a'
        : '#fed7aa';

    ctx.fillStyle = winColor;
    ctx.globalAlpha = 0.72 + 0.1 * theme.glowAlpha;
    const winCount = Math.max(2, Math.floor((b.w - 40) / 58));
    const winW = 36;
    const gap = (b.w - 32 - winCount * winW) / Math.max(1, winCount - 1);
    for (let i = 0; i < winCount; i++) {
      const wx = b.x + 16 + i * (winW + gap);
      const wy = b.y + roofH + 10;
      drawRoundedRect(ctx, wx, wy, winW, wallH - 18, 4);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Noren curtains for ramen / izakaya / tea house
    if (b.type === 'izakaya' || b.type === 'stall' || b.type === 'machiya') {
      const curtainCount = 4;
      const cw = (b.w - 36) / curtainCount;
      for (let i = 0; i < curtainCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? b.accent : '#f8fafc';
        drawRoundedRect(ctx, b.x + 18 + i * cw, b.y + roofH - 2, cw - 4, 18, 3);
        ctx.fill();
      }
    }

    // Konbini stripe
    if (b.type === 'konbini') {
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(b.x + 4, b.y + roofH - 6, b.w - 8, 5);
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(b.x + 4, b.y + roofH - 1, b.w - 8, 4);
    }

    // Neon / wooden Japanese signboard
    const signW = Math.min(b.w - 24, 196);
    const signH = 34;
    const signX = b.x + (b.w - signW) / 2;
    const signY = b.y + roofH - 36;

    ctx.save();
    if (theme.glowAlpha > 0.4) {
      ctx.shadowColor = b.accent;
      ctx.shadowBlur = 16 * theme.glowAlpha;
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    drawRoundedRect(ctx, signX, signY, signW, signH, 8);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = b.accent;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 13px "Segoe UI", "Yu Gothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.jp, signX + signW / 2, signY + 12);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 9.5px "Segoe UI", sans-serif';
    ctx.fillText(b.label.toUpperCase(), signX + signW / 2, signY + 25);

    // Steam animation above Ramen / Yakitori
    if (b.id === 'ramen_shop' || b.id === 'yakitori_stall') {
      for (let i = 0; i < 3; i++) {
        const t = (timeSec * 0.6 + i * 0.33) % 1;
        const sx = b.x + b.w * 0.5 + Math.sin(timeSec * 2 + i * 2) * 14;
        const sy = b.y + b.h - t * 44;
        ctx.fillStyle = `rgba(248, 250, 252, ${(1 - t) * 0.25})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 6 + t * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawKoiPond(ctx, b, timeSec) {
    // Stone rim
    ctx.fillStyle = '#475569';
    drawRoundedRect(ctx, b.x - 8, b.y - 8, b.w + 16, b.h + 16, 48);
    ctx.fill();

    // Water gradient
    const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    grad.addColorStop(0, '#0c4a6e');
    grad.addColorStop(1, '#082f49');
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 40);
    ctx.fill();

    // Swimming koi fish
    for (const k of KOI_FISH) {
      const angle = timeSec * k.speed + k.phase;
      const fx = b.x + k.offsetX + Math.cos(angle) * 32;
      const fy = b.y + k.offsetY + Math.sin(angle * 1.3) * 18;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(Math.atan2(Math.cos(angle * 1.3) * 18, -Math.sin(angle) * 32));
      ctx.fillStyle = k.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(-14, -4 + Math.sin(timeSec * 8 + k.phase) * 2);
      ctx.lineTo(-14, 4 + Math.sin(timeSec * 8 + k.phase) * 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Water shimmer ripples
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const r = ((timeSec * 18 + i * 24) % 40) + 6;
      ctx.globalAlpha = 1 - r / 48;
      ctx.beginPath();
      ctx.ellipse(b.x + 110 + i * 70, b.y + 90 + (i % 2) * 45, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawToriiGate(ctx) {
    const x = 330;
    const y = 1135;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x - 62, y + 6, 124, 12);

    // Pillars
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x - 52, y - 75, 14, 82);
    ctx.fillRect(x + 38, y - 75, 14, 82);
    // Stone bases
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 55, y - 4, 20, 12);
    ctx.fillRect(x + 35, y - 4, 20, 12);
    // Lower beam (Nuki)
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x - 64, y - 56, 128, 10);
    // Top beam (Kasagi)
    ctx.fillStyle = '#b91c1c';
    drawRoundedRect(ctx, x - 78, y - 82, 156, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 80, y - 86, 160, 5);
    ctx.restore();
  }

  function drawInteractable(ctx, spot, isOccupied, isNearby, timeSec) {
    ctx.save();
    if (spot.type === 'seat') {
      // Wooden ramen stool
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(spot.x, spot.y + 8, 13, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isOccupied ? '#f43f5e' : '#d97706';
      ctx.beginPath();
      ctx.arc(spot.x, spot.y - 2, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (spot.type === 'bench') {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      drawRoundedRect(ctx, spot.x - 24, spot.y - 6, 48, 22, 5);
      ctx.fill();
      ctx.fillStyle = '#92400e';
      drawRoundedRect(ctx, spot.x - 24, spot.y - 12, 48, 18, 4);
      ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.fillRect(spot.x - 22, spot.y - 10, 44, 5);
    } else if (spot.type === 'vending') {
      // Glowing Japanese vending machine
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      drawRoundedRect(ctx, spot.x - 16, spot.y - 20, 34, 44, 5);
      ctx.fill();
      ctx.fillStyle = '#0284c7';
      drawRoundedRect(ctx, spot.x - 16, spot.y - 26, 32, 44, 5);
      ctx.fill();
      // Backlit display window
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#e0f2fe';
      drawRoundedRect(ctx, spot.x - 12, spot.y - 21, 24, 22, 3);
      ctx.fill();
      ctx.shadowBlur = 0;
      // Drink rows
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(spot.x - 9, spot.y - 17, 5, 6);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(spot.x - 2, spot.y - 17, 5, 6);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(spot.x + 5, spot.y - 17, 5, 6);
    } else if (spot.type === 'shrine') {
      // Omikuji / Bell box
      ctx.fillStyle = '#78350f';
      drawRoundedRect(ctx, spot.x - 18, spot.y - 14, 36, 24, 4);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(spot.x, spot.y - 16, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isNearby) {
      const bob = Math.sin(timeSec * 5) * 3;
      const label = `[E] ${spot.label}`;
      ctx.font = '700 11px "Segoe UI", sans-serif';
      const w = ctx.measureText(label).width + 16;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      drawRoundedRect(ctx, spot.x - w / 2, spot.y - 48 + bob, w, 22, 11);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, spot.x, spot.y - 37 + bob);
    }
    ctx.restore();
  }

  function drawTree(ctx, t, timeSec) {
    const sway = Math.sin(timeSec * 1.4 + t.x * 0.01) * 2.5;
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(t.x + 6, t.y + 14, 34, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.fillStyle = '#451a03';
    ctx.fillRect(t.x - 7, t.y - 26, 14, 38);

    // Canopy
    const palette =
      t.kind === 'sakura'
        ? ['#f9a8d4', '#f472b6', '#fbcfe8']
        : t.kind === 'maple'
        ? ['#fb923c', '#ea580c', '#fdba74']
        : ['#15803d', '#166534', '#22c55e'];

    ctx.fillStyle = palette[1];
    ctx.beginPath();
    ctx.arc(t.x + sway, t.y - 42, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette[0];
    ctx.beginPath();
    ctx.arc(t.x - 16 + sway, t.y - 34, 24, 0, Math.PI * 2);
    ctx.arc(t.x + 18 + sway, t.y - 34, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette[2];
    ctx.beginPath();
    ctx.arc(t.x + sway * 1.2, t.y - 52, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawOverheadLanterns(ctx, timeSec, themeName) {
    const glow = (THEMES[themeName] || THEMES.night).glowAlpha;
    const strings = [
      { x1: 1180, y1: 270, x2: 1450, y2: 400 },
      { x1: 1460, y1: 270, x2: 1760, y2: 390 },
      { x1: 1450, y1: 420, x2: 1750, y2: 420 }
    ];

    for (const s of strings) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();

      const steps = 6;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const lx = s.x1 + (s.x2 - s.x1) * t;
        const ly = s.y1 + (s.y2 - s.y1) * t + Math.sin(timeSec * 2 + i) * 1.5;

        ctx.save();
        if (glow > 0.35) {
          ctx.shadowColor = i % 2 === 0 ? '#fb7185' : '#fbbf24';
          ctx.shadowBlur = 16 * glow;
        }
        ctx.fillStyle = i % 2 === 0 ? '#f43f5e' : '#f59e0b';
        ctx.beginPath();
        ctx.ellipse(lx, ly + 8, 6, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawTrainOverpass(ctx, timeSec) {
    // Elevated viaduct near top edge y=18..48
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 14, WORLD_WIDTH, 30);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 14, WORLD_WIDTH, 4);
    ctx.fillRect(0, 40, WORLD_WIDTH, 4);

    // Commuter train passing every 18 seconds
    const cycle = timeSec % 18;
    if (cycle < 7) {
      const trainX = -520 + (cycle / 7) * (WORLD_WIDTH + 1040);
      for (let car = 0; car < 4; car++) {
        const cx = trainX + car * 124;
        ctx.fillStyle = '#e2e8f0';
        drawRoundedRect(ctx, cx, 17, 118, 22, 5);
        ctx.fill();
        // Yamanote-inspired green/cyan accent stripe
        ctx.fillStyle = '#10b981';
        ctx.fillRect(cx + 2, 27, 114, 4);
        // Lit windows
        ctx.fillStyle = '#fef08a';
        for (let w = 0; w < 4; w++) {
          ctx.fillRect(cx + 12 + w * 26, 20, 16, 6);
        }
      }
    }
  }

  function drawSakuraPetals(ctx, dt, timeSec) {
    ctx.fillStyle = 'rgba(251, 207, 232, 0.85)';
    for (const p of PETALS) {
      p.x = (p.x + p.vx * dt + Math.sin(timeSec + p.phase) * 0.4) % WORLD_WIDTH;
      p.y = (p.y + p.vy * dt) % WORLD_HEIGHT;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(timeSec * 1.5 + p.phase);
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawAmbientTint(ctx, themeName) {
    const theme = THEMES[themeName] || THEMES.night;
    if (theme.ambientTint !== 'rgba(255, 255, 255, 0.0)') {
      ctx.fillStyle = theme.ambientTint;
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }
  }

  root.WorldRenderer = {
    drawGround,
    drawBuilding,
    drawToriiGate,
    drawInteractable,
    drawTree,
    drawOverheadLanterns,
    drawTrainOverpass,
    drawSakuraPetals,
    drawAmbientTint,
    drawRoundedRect
  };
})(window);
