(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BuildingInteriors = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const FLOOR_HEIGHT = 34;
  const BASE_GROUND_Y = 2.6;
  const layoutCache = new Map();

  const FLOOR_CONFIG = {
    station:   { interiorFloors: 2, hasRoof: true,  theme: 'station' },
    tower:     { interiorFloors: 3, hasRoof: true,  theme: 'department' },
    izakaya:   { interiorFloors: 2, hasRoof: true,  theme: 'izakaya' },
    karaoke:   { interiorFloors: 3, hasRoof: true,  theme: 'karaoke' },
    stall:     { interiorFloors: 1, hasRoof: false, theme: 'stall' },
    machiya:   { interiorFloors: 2, hasRoof: true,  theme: 'tea' },
    shrine:    { interiorFloors: 1, hasRoof: false, theme: 'shrine' },
    konbini:   { interiorFloors: 1, hasRoof: true,  theme: 'konbini' },
    arcade:    { interiorFloors: 3, hasRoof: true,  theme: 'arcade' },
    bookstore: { interiorFloors: 2, hasRoof: true,  theme: 'bookstore' },
    vegetable: { interiorFloors: 1, hasRoof: true,  theme: 'market' },
    hotel:     { interiorFloors: 3, hasRoof: true,  theme: 'hotel' },
    school:    { interiorFloors: 2, hasRoof: true,  theme: 'school' },
    market:    { interiorFloors: 1, hasRoof: true,  theme: 'market' }
  };

  function getFloorLabel(layout, floorIdx) {
    if (layout.hasRoof && floorIdx >= layout.interiorFloors) {
      return 'Rooftop Terrace';
    }
    return `${floorIdx + 1}F`;
  }

  function makeStationsForBuilding(b, cfg, stairs) {
    const cx = b.x + b.w * 0.5;
    const cy = b.y + b.h * 0.5;
    const midLeftX = Math.max(b.x + 28, cx - b.w * 0.2);
    const midCenterX = cx;
    const stations = [];
    const totalFloors = cfg.interiorFloors + (cfg.hasRoof ? 1 : 0);

    // 1F Primary Service / Activity + Seating
    if (b.type === 'station') {
      stations.push({ id: `${b.id}_ticket`, floor: 0, x: midCenterX, y: b.y + 34, dir: 'down', kind: 'activity', action: 'station_ticket', icon: '🎫', label: 'Buy Metro Pass & Bento' });
      stations.push({ id: `${b.id}_bench1`, floor: 0, x: midLeftX, y: cy + 12, dir: 'right', kind: 'seat', icon: '🪑', label: 'Station Waiting Bench' });
    } else if (b.type === 'izakaya') {
      stations.push({ id: `${b.id}_ramen`, floor: 0, x: midCenterX, y: b.y + 36, dir: 'down', kind: 'activity', action: 'eat_ramen', icon: '🍜', label: 'Order Hot Ramen Bowl' });
      stations.push({ id: `${b.id}_booth1`, floor: 0, x: midLeftX, y: cy + 10, dir: 'up', kind: 'seat', icon: '🪑', label: 'Counter Stool' });
    } else if (b.type === 'karaoke') {
      stations.push({ id: `${b.id}_mic`, floor: 0, x: midCenterX, y: b.y + 38, dir: 'down', kind: 'activity', action: 'sing_karaoke', icon: '🎤', label: 'Sing Karaoke Song' });
      stations.push({ id: `${b.id}_sofa1`, floor: 0, x: midLeftX, y: cy + 12, dir: 'right', kind: 'seat', icon: '🛋️', label: 'VIP Velvet Sofa' });
    } else if (b.type === 'machiya') {
      stations.push({ id: `${b.id}_tea`, floor: 0, x: midCenterX, y: b.y + 36, dir: 'down', kind: 'activity', action: 'brew_matcha', icon: '🍵', label: 'Ceremonial Matcha Bar' });
      stations.push({ id: `${b.id}_tatami1`, floor: 0, x: midLeftX, y: cy + 10, dir: 'down', kind: 'seat', icon: '🎍', label: 'Tatami Cushion' });
    } else if (b.type === 'konbini') {
      stations.push({ id: `${b.id}_checkout`, floor: 0, x: midCenterX, y: b.y + 34, dir: 'down', kind: 'activity', action: 'buy_konbini', icon: '🍙', label: 'Buy Onigiri & Coffee' });
      stations.push({ id: `${b.id}_eat`, floor: 0, x: midLeftX, y: cy + 16, dir: 'up', kind: 'seat', icon: '🪑', label: 'Window Eat-In Seat' });
    } else if (b.type === 'arcade') {
      stations.push({ id: `${b.id}_cab1`, floor: 0, x: midCenterX, y: b.y + 38, dir: 'down', kind: 'activity', action: 'play_arcade', icon: '🕹️', label: 'Play Neon Rhythm Arcade' });
      stations.push({ id: `${b.id}_lounge`, floor: 0, x: midLeftX, y: cy + 14, dir: 'right', kind: 'seat', icon: '🪑', label: 'Gamer Bench' });
    } else if (b.type === 'bookstore') {
      stations.push({ id: `${b.id}_manga`, floor: 0, x: midCenterX, y: b.y + 38, dir: 'down', kind: 'activity', action: 'read_manga', icon: '📚', label: 'Browse Manga Shelves' });
      stations.push({ id: `${b.id}_read`, floor: 0, x: midLeftX, y: cy + 14, dir: 'down', kind: 'seat', icon: '🪑', label: 'Reading Chair' });
    } else if (b.type === 'shrine') {
      stations.push({ id: `${b.id}_altar`, floor: 0, x: midCenterX, y: b.y + 36, dir: 'down', kind: 'activity', action: 'shrine_prayer', icon: '⛩️', label: 'Offer Shrine Prayer (+Civic)' });
      stations.push({ id: `${b.id}_mat`, floor: 0, x: midLeftX, y: cy + 12, dir: 'up', kind: 'seat', icon: '🙏', label: 'Prayer Cushion' });
    } else if (b.type === 'hotel') {
      stations.push({ id: `${b.id}_desk`, floor: 0, x: midCenterX, y: b.y + 36, dir: 'down', kind: 'activity', action: 'hotel_checkin', icon: '🛎️', label: 'Hotel Check-In & Refresh' });
      stations.push({ id: `${b.id}_lobby`, floor: 0, x: midLeftX, y: cy + 14, dir: 'right', kind: 'seat', icon: '🛋️', label: 'Lobby Lounge Sofa' });
    } else if (b.type === 'school') {
      stations.push({ id: `${b.id}_board`, floor: 0, x: midCenterX, y: b.y + 36, dir: 'down', kind: 'activity', action: 'school_study', icon: '📝', label: 'Study at Chalkboard (+Civic)' });
      stations.push({ id: `${b.id}_desk1`, floor: 0, x: midLeftX, y: cy + 14, dir: 'up', kind: 'seat', icon: '🪑', label: 'Student Desk' });
    } else if (b.type === 'tower') {
      stations.push({ id: `${b.id}_cafe`, floor: 0, x: midCenterX, y: b.y + 38, dir: 'down', kind: 'activity', action: 'tower_espresso', icon: '☕', label: 'Shibuya Sky Cafe Bar' });
      stations.push({ id: `${b.id}_sofa`, floor: 0, x: midLeftX, y: cy + 14, dir: 'right', kind: 'seat', icon: '🛋️', label: 'Atrium Lounge' });
    } else {
      stations.push({ id: `${b.id}_counter`, floor: 0, x: midCenterX, y: b.y + Math.min(34, b.h * 0.3), dir: 'down', kind: 'activity', action: 'buy_market', icon: '🧺', label: `Browse ${b.label}` });
      if (b.w >= 110) {
        stations.push({ id: `${b.id}_stool`, floor: 0, x: midLeftX, y: cy + 10, dir: 'up', kind: 'seat', icon: '🪑', label: 'Shop Stool' });
      }
    }

    // Upper interior floors (2F, 3F)
    for (let fl = 1; fl < cfg.interiorFloors; fl++) {
      const floorNum = fl + 1;
      stations.push({
        id: `${b.id}_f${floorNum}_seat`,
        floor: fl,
        x: midLeftX,
        y: cy,
        dir: 'down',
        kind: 'seat',
        icon: '🛋️',
        label: `${floorNum}F Lounge Seat`
      });
      if (b.type === 'hotel') {
        stations.push({ id: `${b.id}_f${floorNum}_rest`, floor: fl, x: midCenterX, y: b.y + 42, dir: 'down', kind: 'activity', action: 'hotel_rest', icon: '🛏️', label: `${floorNum}F Suite Rest (+Civic)` });
      } else if (b.type === 'arcade') {
        stations.push({ id: `${b.id}_f${floorNum}_pro`, floor: fl, x: midCenterX, y: b.y + 42, dir: 'down', kind: 'activity', action: 'play_arcade', icon: '🎮', label: `${floorNum}F Pro Cabinets` });
      } else if (b.type === 'karaoke') {
        stations.push({ id: `${b.id}_f${floorNum}_vip`, floor: fl, x: midCenterX, y: b.y + 42, dir: 'down', kind: 'activity', action: 'sing_karaoke', icon: '🎵', label: `${floorNum}F VIP Karaoke Room` });
      } else if (b.type === 'school') {
        stations.push({ id: `${b.id}_f${floorNum}_lab`, floor: fl, x: midCenterX, y: b.y + 42, dir: 'down', kind: 'activity', action: 'school_study', icon: '📖', label: `${floorNum}F Library Desk` });
      } else {
        stations.push({ id: `${b.id}_f${floorNum}_kiosk`, floor: fl, x: midCenterX, y: b.y + 42, dir: 'down', kind: 'activity', action: 'upper_view', icon: '🍵', label: `${floorNum}F Refreshment Counter` });
      }
    }

    // Rooftop Observation Terrace (when building has flat accessible roof)
    if (cfg.hasRoof && totalFloors > cfg.interiorFloors) {
      const rf = cfg.interiorFloors;
      stations.push({
        id: `${b.id}_roof_scope`,
        floor: rf,
        x: midCenterX,
        y: cy - 12,
        dir: 'down',
        kind: 'activity',
        action: 'rooftop_view',
        icon: '🌃',
        label: 'City Skyline Observation Deck'
      });
      if (b.w >= 120) {
        stations.push({
          id: `${b.id}_roof_bench`,
          floor: rf,
          x: midLeftX,
          y: cy + 16,
          dir: 'down',
          kind: 'seat',
          icon: '🪑',
          label: 'Rooftop Terrace Bench'
        });
      }
    }

    return stations;
  }

  function getBuildingLayout(b) {
    if (!b || b.type === 'pond') return null;
    if (layoutCache.has(b.id)) return layoutCache.get(b.id);

    const cfg = FLOOR_CONFIG[b.type] || { interiorFloors: 2, hasRoof: true, theme: 'default' };
    const cx = b.x + b.w * 0.5;
    const stairW = Math.min(28, Math.max(18, b.w * 0.22));
    const marginY = Math.min(34, Math.max(20, b.h * 0.24));
    const yNorth = b.y + marginY;
    const ySouth = b.y + b.h - marginY;
    const eastX = b.x + b.w - stairW * 0.5 - 10;
    const westX = b.x + stairW * 0.5 + 10;

    // Alternating switchback flights so every floor's UP and DOWN stairs never overlap!
    const topAccessibleFloor = cfg.hasRoof ? cfg.interiorFloors : cfg.interiorFloors - 1;
    const stairs = [];
    for (let fl = 0; fl < topAccessibleFloor; fl++) {
      const onEast = fl % 2 === 0;
      stairs.push({
        id: `${b.id}_stair_${fl}`,
        fromFloor: fl,
        toFloor: fl + 1,
        side: onEast ? 'east' : 'west',
        x: onEast ? eastX : westX,
        width: stairW,
        // Even flights start South and climb North; odd flights start North and climb South
        yBottom: onEast ? ySouth : yNorth,
        yTop: onEast ? yNorth : ySouth,
        steps: 12
      });
    }

    const layout = {
      id: b.id,
      building: b,
      interiorFloors: cfg.interiorFloors,
      hasRoof: cfg.hasRoof,
      topFloor: topAccessibleFloor,
      theme: cfg.theme,
      floorHeight: FLOOR_HEIGHT,
      baseY: BASE_GROUND_Y,
      door: {
        x: b.id === 'station_bldg' ? 420 : cx,
        y: b.y + b.h,
        width: Math.min(46, Math.max(28, b.w * 0.38))
      },
      walkBounds: {
        minX: b.x + 14,
        maxX: b.x + b.w - 14,
        minY: b.y + 14,
        maxY: b.y + b.h - 14
      },
      stairs,
      stations: []
    };
    layout.stations = makeStationsForBuilding(b, cfg, stairs);

    layoutCache.set(b.id, layout);
    return layout;
  }

  function isAtExteriorDoor(b, x, y, maxDist = 34) {
    const layout = getBuildingLayout(b);
    if (!layout) return false;
    const dx = Math.abs(x - layout.door.x);
    const dy = y - layout.door.y;
    return dx <= layout.door.width * 0.65 + 10 && dy >= -14 && dy <= maxDist;
  }

  function findDoorwayBuilding(buildings, x, y, maxDist = 34) {
    for (const b of buildings) {
      if (isAtExteriorDoor(b, x, y, maxDist)) return b;
    }
    return null;
  }

  function getFloorElevation(layout, floorIdx) {
    return layout.baseY + Math.max(0, floorIdx) * layout.floorHeight;
  }

  function stairProgress(st, y) {
    const span = st.yTop - st.yBottom;
    if (Math.abs(span) < 1) return 0;
    return Math.max(0, Math.min(1, (y - st.yBottom) / span));
  }

  function computeBuildingElevationAndFloor(b, x, y, currentFloor = 0, currentElevation = BASE_GROUND_Y) {
    const layout = getBuildingLayout(b);
    if (!layout) return { floor: 0, elevation: BASE_GROUND_Y };

    const curFl = Math.max(0, Math.min(layout.topFloor, currentFloor || 0));
    const floorElev = getFloorElevation(layout, curFl);
    let nextFloor = curFl;
    let nextElev = floorElev;

    for (const st of layout.stairs) {
      if (st.fromFloor !== curFl && st.toFloor !== curFl) continue;
      const inX = Math.abs(x - st.x) <= st.width * 0.56 + 4;
      const minY = Math.min(st.yBottom, st.yTop) - 10;
      const maxY = Math.max(st.yBottom, st.yTop) + 10;
      if (!inX || y < minY || y > maxY) continue;

      const t = stairProgress(st, y);
      const lowY = getFloorElevation(layout, st.fromFloor);
      const stairY = lowY + t * layout.floorHeight;

      // Engage stair smoothly when entering from either landing or already climbing along steps
      const nearBottomEntry = curFl === st.fromFloor && t <= 0.38 && Math.abs(currentElevation - lowY) <= 10;
      const nearTopEntry = curFl === st.toFloor && t >= 0.62 && Math.abs(currentElevation - getFloorElevation(layout, st.toFloor)) <= 10;
      if (nearBottomEntry || nearTopEntry || Math.abs(currentElevation - stairY) <= 15 || Math.abs(floorElev - stairY) <= 10) {
        nextElev = stairY;
        if (curFl === st.fromFloor && t >= 0.92) {
          nextFloor = st.toFloor;
          nextElev = getFloorElevation(layout, st.toFloor);
        } else if (curFl === st.toFloor && t <= 0.08) {
          nextFloor = st.fromFloor;
          nextElev = getFloorElevation(layout, st.fromFloor);
        }
        break;
      }
    }

    return {
      floor: nextFloor,
      elevation: Math.round(nextElev * 100) / 100
    };
  }

  function resolveInteriorMove(b, targetX, targetY, currentFloor = 0, currentElevation = BASE_GROUND_Y) {
    const layout = getBuildingLayout(b);
    if (!layout) return { exited: true, x: targetX, y: targetY, floor: 0, elevation: BASE_GROUND_Y };

    // On Ground Floor (0F), walking south through the glass doorway exits back onto sidewalk
    if ((currentFloor || 0) === 0 && currentElevation <= BASE_GROUND_Y + 6) {
      const inDoorX = Math.abs(targetX - layout.door.x) <= layout.door.width * 0.52;
      if (inDoorX && targetY >= layout.door.y - 2) {
        return {
          exited: true,
          x: Math.max(layout.door.x - layout.door.width * 0.45, Math.min(layout.door.x + layout.door.width * 0.45, targetX)),
          y: layout.door.y + 18,
          floor: 0,
          elevation: BASE_GROUND_Y
        };
      }
    }

    const wb = layout.walkBounds;
    const x = Math.max(wb.minX, Math.min(wb.maxX, targetX));
    const y = Math.max(wb.minY, Math.min(wb.maxY, targetY));
    const { floor, elevation } = computeBuildingElevationAndFloor(b, x, y, currentFloor, currentElevation);
    return { exited: false, x, y, floor, elevation };
  }

  function findInteriorSpot(buildings, spotId) {
    if (!spotId || typeof spotId !== 'string') return null;
    for (const b of buildings) {
      const layout = getBuildingLayout(b);
      if (!layout) continue;
      const st = layout.stations.find((s) => s.id === spotId);
      if (st) return { building: b, layout, station: st };
    }
    return null;
  }

  return {
    FLOOR_HEIGHT,
    BASE_GROUND_Y,
    getBuildingLayout,
    getFloorLabel,
    getFloorElevation,
    isAtExteriorDoor,
    findDoorwayBuilding,
    computeBuildingElevationAndFloor,
    resolveInteriorMove,
    findInteriorSpot
  };
}));
