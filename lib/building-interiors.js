(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./saravana-stores'));
  } else {
    root.BuildingInteriors = factory(root.SaravanaStores || null);
  }
}(typeof self !== 'undefined' ? self : this, function (SaravanaStoresRef) {
  const getSaravanaStores = () => SaravanaStoresRef || (typeof self !== 'undefined' ? self.SaravanaStores : null);
  const FLOOR_HEIGHT = 34;
  const BASE_GROUND_Y = 2.6;
  const layoutCache = new Map();

  const FLOOR_CONFIG = {
    station:   { interiorFloors: 2, hasRoof: true,  theme: 'public_station' },
    tower:     { interiorFloors: 3, hasRoof: true,  theme: 'commercial_tower' },
    izakaya:   { interiorFloors: 2, hasRoof: true,  theme: 'commercial_restaurant' },
    karaoke:   { interiorFloors: 3, hasRoof: true,  theme: 'commercial_lounge' },
    stall:     { interiorFloors: 1, hasRoof: false, theme: 'commercial_retail' },
    machiya:   { interiorFloors: 2, hasRoof: true,  theme: 'residential_house' },
    shrine:    { interiorFloors: 1, hasRoof: false, theme: 'public_shrine' },
    konbini:   { interiorFloors: 1, hasRoof: true,  theme: 'commercial_retail' },
    arcade:    { interiorFloors: 3, hasRoof: true,  theme: 'commercial_arcade' },
    bookstore: { interiorFloors: 2, hasRoof: true,  theme: 'commercial_retail' },
    vegetable: { interiorFloors: 1, hasRoof: true,  theme: 'commercial_retail' },
    hotel:     { interiorFloors: 3, hasRoof: true,  theme: 'residential_hotel' },
    school:    { interiorFloors: 2, hasRoof: true,  theme: 'public_school' },
    market:    { interiorFloors: 1, hasRoof: true,  theme: 'commercial_retail' }
  };

  function getFloorLabel(layout, floorIdx) {
    if (layout && layout.id === 'dept_bldg') {
      const ss = getSaravanaStores();
      if (ss && ss.FLOOR_NAMES && ss.FLOOR_NAMES[floorIdx]) {
        return ss.FLOOR_NAMES[floorIdx];
      }
    }
    if (layout.hasRoof && floorIdx >= layout.interiorFloors) {
      return 'Rooftop Terrace';
    }
    if (floorIdx === 0) return 'Ground Floor';
    return `Floor ${floorIdx}`;
  }

  function resolveRoomSpecsForFloor(b, fl, cfg) {
    if (b.id === 'dept_bldg') {
      if (fl === 0) {
        return {
          lobby: { name: 'Main Retail Atrium', type: 'retail' },
          left:  { name: 'Boutique & Cafe', type: 'cafe', locked: false, role: 'none' },
          right: { name: 'Store Stockroom', type: 'storage', locked: true, role: 'worker' }
        };
      }
      if (fl === 1) {
        return {
          lobby: { name: 'Hospital Reception Hall', type: 'hospital_lobby' },
          left:  { name: 'Medical Ward', type: 'hospital', locked: false, role: 'none' },
          right: { name: 'Surgery & Pharmacy', type: 'hospital_restricted', locked: true, role: 'doctor' }
        };
      }
      return {
        lobby: { name: 'Civic Police Precinct', type: 'police_lobby' },
        left:  { name: 'Public Records Office', type: 'government_office', locked: false, role: 'none' },
        right: { name: 'Police Command Room', type: 'police_station', locked: true, role: 'police' }
      };
    }

    if (b.type === 'station') {
      return fl === 0
        ? {
            lobby: { name: 'Chennai Central Concourse', type: 'station' },
            left:  { name: 'Filter Kaapi & Tiffin Cafe', type: 'cafe', locked: false, role: 'none' },
            right: { name: 'Station Master Control', type: 'government_office', locked: true, role: 'worker' }
          }
        : {
            lobby: { name: 'Upper Heritage Hall', type: 'office' },
            left:  { name: 'Passenger AC Lounge', type: 'living', locked: false, role: 'none' },
            right: { name: 'Railway Security Room', type: 'police_station', locked: true, role: 'police' }
          };
    }

    if (b.type === 'school') {
      return fl === 0
        ? {
            lobby: { name: 'School Mandapam Foyer', type: 'community' },
            left:  { name: 'Class 1-A Tamil & Math', type: 'classroom', locked: false, role: 'none' },
            right: { name: 'Principal Chamber', type: 'government_office', locked: true, role: 'worker' }
          }
        : {
            lobby: { name: '1F Study Veranda', type: 'office' },
            left:  { name: 'Tamil Library & Reading Hall', type: 'bookstore', locked: false, role: 'none' },
            right: { name: 'Science Lab', type: 'hospital', locked: false, role: 'none' }
          };
    }

    if (b.type === 'hotel' || b.type === 'machiya') {
      if (fl === 0) {
        return {
          lobby: { name: b.type === 'hotel' ? 'Chettinad Hotel Lobby' : 'Athangudi Courtyard Hall', type: 'living' },
          left:  { name: 'Kitchen & Banana-Leaf Dining', type: 'kitchen', locked: false, role: 'none' },
          right: { name: 'Silk & Pantry Room', type: 'storage', locked: true, role: 'worker' }
        };
      }
      if (fl === 1) {
        return {
          lobby: { name: 'Pillar Courtyard Corridor', type: 'corridor' },
          left:  { name: 'Bedroom Suite', type: 'bedroom', locked: false, role: 'none' },
          right: { name: 'Bathroom & Spa', type: 'bathroom', locked: false, role: 'none' }
        };
      }
      return {
        lobby: { name: 'Chennai Terrace Balcony', type: 'balcony' },
        left:  { name: 'Penthouse Living Room', type: 'living', locked: false, role: 'none' },
        right: { name: 'Private Banquet Dining', type: 'dining', locked: false, role: 'none' }
      };
    }

    if (b.type === 'izakaya') {
      return fl === 0
        ? {
            lobby: { name: 'Tiffin & Banana-Leaf Hall', type: 'restaurant' },
            left:  { name: 'Family Dining Booths', type: 'dining', locked: false, role: 'none' },
            right: { name: 'Kitchen & Spice Store', type: 'storage', locked: true, role: 'worker' }
          }
        : {
            lobby: { name: 'Upper AC Dining Hall', type: 'dining' },
            left:  { name: 'Chettinad Family Lounge', type: 'living', locked: false, role: 'none' },
            right: { name: 'Manager Office', type: 'office', locked: false, role: 'none' }
          };
    }

    if (b.type === 'shrine') {
      return {
        lobby: { name: 'Garbhagriha Mandapam Hall', type: 'community' },
        left:  { name: 'Dhyana Meditation Hall', type: 'living', locked: false, role: 'none' },
        right: { name: 'Temple Vahanam Treasury', type: 'storage', locked: true, role: 'police' }
      };
    }

    // Commercial defaults (konbini, arcade, karaoke, bookstore, market, tower, vegetable, stall)
    if (fl === 0) {
      return {
        lobby: { name: `${b.label} Main Floor`, type: b.type === 'karaoke' ? 'cafe' : 'retail' },
        left:  { name: b.type === 'arcade' ? 'Game Cabinet Zone' : 'Cafe & Seating Corner', type: b.type === 'arcade' ? 'arcade' : 'cafe', locked: false, role: 'none' },
        right: { name: 'Staff Storage Room', type: 'storage', locked: true, role: 'worker' }
      };
    }
    return {
      lobby: { name: `${getFloorLabel({ hasRoof: false, interiorFloors: cfg.interiorFloors }, fl)} Corridor`, type: 'office' },
      left:  { name: b.type === 'karaoke' ? 'VIP Karaoke Room' : 'Executive Office', type: b.type === 'karaoke' ? 'karaoke' : 'office', locked: false, role: 'none' },
      right: { name: 'Lounge & Restroom', type: 'bathroom', locked: false, role: 'none' }
    };
  }

  function addSegmentedWall(walls, doors, b, fl, x1, y1, x2, y2, doorSpecs = []) {
    const wallT = 8;
    if (Math.abs(y1 - y2) < 1) {
      // Horizontal partition wall across x1..x2 at y = y1
      const sorted = [...doorSpecs].sort((a, c) => a.pos - c.pos);
      let cursor = x1;
      for (const ds of sorted) {
        const dLeft = ds.pos - ds.width * 0.5;
        const dRight = ds.pos + ds.width * 0.5;
        if (dLeft > cursor + 2) {
          walls.push({ id: `${b.id}_w_h_${fl}_${Math.round(cursor)}_${Math.round(y1)}`, floor: fl, x: cursor, y: y1 - wallT * 0.5, w: dLeft - cursor, h: wallT });
        }
        doors.push({
          id: ds.id,
          floor: fl,
          x: ds.pos,
          y: y1,
          width: ds.width,
          orient: 'h',
          roomId: ds.roomId,
          label: ds.label,
          locked: Boolean(ds.locked),
          requiredRole: ds.requiredRole || 'none'
        });
        cursor = dRight;
      }
      if (x2 > cursor + 2) {
        walls.push({ id: `${b.id}_w_h_${fl}_${Math.round(cursor)}_${Math.round(y1)}`, floor: fl, x: cursor, y: y1 - wallT * 0.5, w: x2 - cursor, h: wallT });
      }
    } else {
      // Vertical partition wall at x = x1 spanning y1..y2
      walls.push({ id: `${b.id}_w_v_${fl}_${Math.round(x1)}_${Math.round(y1)}`, floor: fl, x: x1 - wallT * 0.5, y: y1, w: wallT, h: y2 - y1 });
    }
  }

  function buildFloorsAndRooms(b, cfg, layout) {
    const rooms = [];
    const walls = [];
    const doors = [];
    const furnitureColliders = [];
    const stations = [];
    const totalFloors = cfg.interiorFloors + (cfg.hasRoof ? 1 : 0);

    const hasWestStair = layout.topFloor >= 2;
    const stairBandW = hasWestStair ? 42 : 42;
    const roomLeft = hasWestStair ? b.x + stairBandW : b.x + 12;
    const roomRight = b.x + b.w - stairBandW;
    const roomTop = b.y + 12;
    const roomBot = b.y + b.h - 12;
    const midX = Math.round((roomLeft + roomRight) * 0.5);
    const splitY = Math.round(b.y + b.h * 0.48);
    const doorW = Math.min(28, Math.max(20, (roomRight - roomLeft) * 0.16));

    for (let fl = 0; fl < totalFloors; fl++) {
      const isRoof = cfg.hasRoof && fl >= cfg.interiorFloors;
      if (isRoof) {
        rooms.push({
          id: `${b.id}_f${fl}_roof`,
          floor: fl,
          name: 'Rooftop Observation Terrace',
          type: 'rooftop',
          bounds: { minX: b.x + 8, maxX: b.x + b.w - 8, minY: b.y + 8, maxY: b.y + b.h - 8 }
        });
        stations.push({
          id: `${b.id}_roof_scope`,
          floor: fl,
          x: Math.round((roomLeft + roomRight) * 0.5),
          y: Math.round(b.y + b.h * 0.42),
          dir: 'down',
          kind: 'activity',
          action: 'rooftop_view',
          icon: '🌃',
          label: 'City Skyline Observation Deck'
        });
        stations.push({
          id: `${b.id}_roof_bench`,
          floor: fl,
          x: Math.round(roomLeft + (roomRight - roomLeft) * 0.25),
          y: Math.round(b.y + b.h * 0.68),
          dir: 'down',
          kind: 'seat',
          icon: '🪑',
          label: 'Rooftop Terrace Bench'
        });
        continue;
      }

      const specs = resolveRoomSpecsForFloor(b, fl, cfg);
      const leftRoomId = `${b.id}_f${fl}_left`;
      const rightRoomId = `${b.id}_f${fl}_right`;
      const lobbyRoomId = `${b.id}_f${fl}_lobby`;

      rooms.push(
        { id: lobbyRoomId, floor: fl, name: specs.lobby.name, type: specs.lobby.type, bounds: { minX: b.x + 8, maxX: b.x + b.w - 8, minY: splitY, maxY: roomBot } },
        { id: leftRoomId, floor: fl, name: specs.left.name, type: specs.left.type, bounds: { minX: roomLeft, maxX: midX, minY: roomTop, maxY: splitY } },
        { id: rightRoomId, floor: fl, name: specs.right.name, type: specs.right.type, bounds: { minX: midX, maxX: roomRight, minY: roomTop, maxY: splitY } }
      );

      // North dividing partition between Left/Right Rooms and South Corridor (keeps stair entries clear!)
      const leftDoorX = Math.round((roomLeft + midX) * 0.5);
      const rightDoorX = Math.round((midX + roomRight) * 0.5);

      addSegmentedWall(walls, doors, b, fl, roomLeft, splitY, roomRight, splitY, [
        {
          id: `${b.id}_door_f${fl}_L`,
          pos: leftDoorX,
          width: doorW,
          roomId: leftRoomId,
          label: specs.left.name,
          locked: specs.left.locked,
          requiredRole: specs.left.role
        },
        {
          id: `${b.id}_door_f${fl}_R`,
          pos: rightDoorX,
          width: doorW,
          roomId: rightRoomId,
          label: specs.right.name,
          locked: specs.right.locked,
          requiredRole: specs.right.role
        }
      ]);

      // Central vertical partition dividing Left Room from Right Room
      addSegmentedWall(walls, doors, b, fl, midX, roomTop, midX, splitY, []);

      // Ground-floor Reception Pass / Activity Desk + Left/Right Room Furnishings + Colliders
      if (fl === 0) {
        const lobbyDeskX = Math.min(roomRight - 22, Math.max(roomLeft + 24, layout.door.x - 42));
        const lobbyDeskY = Math.round(splitY + 24);
        stations.push({
          id: `${b.id}_pass_desk`,
          floor: 0,
          x: lobbyDeskX,
          y: lobbyDeskY,
          dir: 'down',
          kind: 'activity',
          action: 'collect_keycard',
          icon: '🪪',
          label: `Reception Desk & Staff Pass (${b.label})`
        });
        furnitureColliders.push({ floor: 0, x: lobbyDeskX - 11, y: lobbyDeskY - 12, w: 22, h: 10, prop: 'desk' });
      } else {
        const hallSeatX = Math.round(roomLeft + 22);
        const hallSeatY = Math.round(splitY + 24);
        stations.push({
          id: `${b.id}_f${fl}_seat`,
          floor: fl,
          x: hallSeatX,
          y: hallSeatY,
          dir: 'right',
          kind: 'seat',
          icon: '🛋️',
          label: `${specs.lobby.name} Sofa`
        });
      }

      // Left Room interactive activity & furniture
      const lCenterY = Math.round(roomTop + (splitY - roomTop) * 0.42);
      const lAction =
        specs.left.type === 'bedroom' ? 'hotel_rest' :
        specs.left.type === 'classroom' || specs.left.type === 'bookstore' ? 'school_study' :
        specs.left.type === 'arcade' ? 'play_arcade' :
        specs.left.type === 'karaoke' ? 'sing_karaoke' :
        specs.left.type === 'kitchen' || specs.left.type === 'dining' ? 'eat_ramen' :
        specs.left.type === 'cafe' ? 'brew_matcha' :
        specs.left.type === 'hospital' ? 'doctor_heal' : 'buy_market';

      stations.push({
        id: `${b.id}_f${fl}_left_act`,
        floor: fl,
        x: leftDoorX,
        y: lCenterY + 6,
        dir: 'up',
        kind: 'activity',
        action: lAction,
        icon: lAction === 'hotel_rest' ? '🛏️' : lAction === 'play_arcade' ? '🕹️' : lAction === 'sing_karaoke' ? '🎤' : lAction === 'doctor_heal' ? '🩺' : lAction === 'eat_ramen' ? '🍜' : '✨',
        label: specs.left.name
      });
      furnitureColliders.push({
        floor: fl,
        x: leftDoorX - 12,
        y: Math.max(roomTop + 3, lCenterY - 14),
        w: 24,
        h: 11,
        prop: specs.left.type
      });

      // Right Room interactive station & furniture
      const rCenterY = Math.round(roomTop + (splitY - roomTop) * 0.42);
      const rAction =
        specs.right.type === 'police_station' ? 'police_terminal' :
        specs.right.type === 'hospital_restricted' ? 'doctor_heal' :
        specs.right.type === 'bathroom' ? 'wash_freshen' :
        specs.right.type === 'storage' ? 'inspect_storage' : 'upper_view';

      stations.push({
        id: `${b.id}_f${fl}_right_act`,
        floor: fl,
        x: rightDoorX,
        y: rCenterY + 6,
        dir: 'up',
        kind: 'activity',
        action: rAction,
        icon: specs.right.type === 'bathroom' ? '🛁' : specs.right.type === 'police_station' ? '🚓' : specs.right.type === 'storage' ? '📦' : '💼',
        label: specs.right.name
      });
      furnitureColliders.push({
        floor: fl,
        x: rightDoorX - 12,
        y: Math.max(roomTop + 3, rCenterY - 14),
        w: 24,
        h: 11,
        prop: specs.right.type
      });
    }

    return { rooms, walls, doors, furnitureColliders, stations };
  }

  function getBuildingLayout(b) {
    if (!b || b.type === 'pond') return null;
    if (layoutCache.has(b.id)) return layoutCache.get(b.id);

    const cfg = b.id === 'dept_bldg'
      ? { interiorFloors: 4, hasRoof: true, theme: 'saravana_megamall' }
      : (FLOOR_CONFIG[b.type] || { interiorFloors: 2, hasRoof: true, theme: 'commercial_retail' });
    const cx = b.x + b.w * 0.5;
    const stairW = Math.min(26, Math.max(18, b.w * 0.16));
    const marginY = Math.min(34, Math.max(20, b.h * 0.24));
    const yNorth = b.y + marginY;
    const ySouth = b.y + b.h - marginY;
    const eastX = b.x + b.w - stairW * 0.5 - 10;
    const westX = b.x + stairW * 0.5 + 10;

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
        width: Math.min(46, Math.max(28, b.w * 0.34))
      },
      walkBounds: {
        minX: b.x + 12,
        maxX: b.x + b.w - 12,
        minY: b.y + 12,
        maxY: b.y + b.h - 12
      },
      stairs,
      rooms: [],
      walls: [],
      doors: [],
      furnitureColliders: [],
      stations: []
    };

    const ss = b.id === 'dept_bldg' ? getSaravanaStores() : null;
    const built = ss
      ? ss.buildSaravanaInteriorLayout(b, layout)
      : buildFloorsAndRooms(b, cfg, layout);
    layout.rooms = built.rooms;
    layout.walls = built.walls;
    layout.doors = built.doors;
    layout.furnitureColliders = built.furnitureColliders;
    layout.stations = built.stations;
    if (built.signs) layout.signs = built.signs;

    layoutCache.set(b.id, layout);
    return layout;
  }

  function isAtExteriorDoor(b, x, y, maxDist = 36) {
    const layout = getBuildingLayout(b);
    if (!layout) return false;
    const dx = Math.abs(x - layout.door.x);
    const dy = y - layout.door.y;
    return dx <= layout.door.width * 0.65 + 10 && dy >= -16 && dy <= maxDist;
  }

  function findDoorwayBuilding(buildings, x, y, maxDist = 36) {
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

  function getRoomAt(layout, floor, x, y) {
    if (!layout) return null;
    for (const r of layout.rooms) {
      if (r.floor !== floor) continue;
      if (x >= r.bounds.minX && x <= r.bounds.maxX && y >= r.bounds.minY && y <= r.bounds.maxY) {
        return r;
      }
    }
    return layout.rooms.find((r) => r.floor === floor) || null;
  }

  function findNearestDoor(layout, floor, x, y, maxDist = 42) {
    if (!layout) return null;
    let best = null;
    let bestDist = maxDist;
    for (const d of layout.doors) {
      if (d.floor !== floor) continue;
      const dist = Math.hypot(x - d.x, y - d.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  }

  function canUnlockDoor(door, player, buildingId) {
    if (!door || !door.locked) return true;
    if (!player) return false;
    if (player.buildingPasses && player.buildingPasses[buildingId]) return true;
    const req = door.requiredRole || 'none';
    if (req === 'none') return true;
    if (req === 'police' && (player.outfit === 'police' || player.accessory === 'police_cap')) return true;
    if (req === 'doctor' && player.outfit === 'doctor') return true;
    if (req === 'worker' && ['worker', 'vendor', 'chef', 'parcel', 'police', 'doctor'].includes(player.outfit)) return true;
    return false;
  }

  function pushOutOfRect(nx, ny, radius, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(nx, rx + rw));
    const closestY = Math.max(ry, Math.min(ny, ry + rh));
    const dx = nx - closestX;
    const dy = ny - closestY;
    const dSq = dx * dx + dy * dy;
    if (dSq >= radius * radius) return { x: nx, y: ny };
    if (dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      const push = radius - d;
      return { x: nx + (dx / d) * push, y: ny + (dy / d) * push };
    }
    const left = nx - rx;
    const right = rx + rw - nx;
    const top = ny - ry;
    const bottom = ry + rh - ny;
    const m = Math.min(left, right, top, bottom);
    if (m === left) return { x: rx - radius, y: ny };
    if (m === right) return { x: rx + rw + radius, y: ny };
    if (m === top) return { x: nx, y: ry - radius };
    return { x: nx, y: ry + rh + radius };
  }

  function computeBuildingElevationAndFloor(b, x, y, currentFloor = 0, currentElevation = BASE_GROUND_Y) {
    const layout = getBuildingLayout(b);
    if (!layout) return { floor: 0, elevation: BASE_GROUND_Y, activeStair: null };

    const curFl = Math.max(0, Math.min(layout.topFloor, currentFloor || 0));
    const floorElev = getFloorElevation(layout, curFl);
    let nextFloor = curFl;
    let nextElev = floorElev;
    let activeStair = null;

    for (const st of layout.stairs) {
      if (st.fromFloor !== curFl && st.toFloor !== curFl) continue;
      const inX = Math.abs(x - st.x) <= st.width * 0.56 + 4;
      const minY = Math.min(st.yBottom, st.yTop) - 10;
      const maxY = Math.max(st.yBottom, st.yTop) + 10;
      if (!inX || y < minY || y > maxY) continue;

      const t = stairProgress(st, y);
      const lowY = getFloorElevation(layout, st.fromFloor);
      const stairY = lowY + t * layout.floorHeight;

      const nearBottomEntry = curFl === st.fromFloor && t <= 0.38 && Math.abs(currentElevation - lowY) <= 10;
      const nearTopEntry = curFl === st.toFloor && t >= 0.62 && Math.abs(currentElevation - getFloorElevation(layout, st.toFloor)) <= 10;
      if (nearBottomEntry || nearTopEntry || Math.abs(currentElevation - stairY) <= 15 || Math.abs(floorElev - stairY) <= 10) {
        nextElev = stairY;
        activeStair = st;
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
      elevation: Math.round(nextElev * 100) / 100,
      activeStair
    };
  }

  function resolveInteriorMove(b, targetX, targetY, currentFloor = 0, currentElevation = BASE_GROUND_Y, doorStates = null, radius = 10, prevPos = null) {
    const layout = getBuildingLayout(b);
    if (!layout) return { exited: true, x: targetX, y: targetY, floor: 0, elevation: BASE_GROUND_Y };

    // On Ground Floor (0F), walking south through front entrance exits cleanly back onto street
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

    const curFl = Math.max(0, Math.min(layout.topFloor, currentFloor || 0));
    const wb = layout.walkBounds;
    const floorElev = getFloorElevation(layout, curFl);
    const onStairMid = Math.abs((currentElevation ?? floorElev) - floorElev) > 4.5;

    const startX = prevPos ? prevPos.x : targetX;
    const startY = prevPos ? prevPos.y : targetY;
    const totalMove = Math.hypot(targetX - startX, targetY - startY);
    const subSteps = prevPos && totalMove > 5 ? Math.min(8, Math.ceil(totalMove / 5)) : 1;

    let nx = Math.max(wb.minX, Math.min(wb.maxX, startX));
    let ny = Math.max(wb.minY, Math.min(wb.maxY, startY));
    const endX = Math.max(wb.minX, Math.min(wb.maxX, targetX));
    const endY = Math.max(wb.minY, Math.min(wb.maxY, targetY));
    const stepX = (endX - nx) / subSteps;
    const stepY = (endY - ny) / subSteps;

    for (let s = 0; s < subSteps; s++) {
      nx += stepX;
      ny += stepY;

      if (onStairMid) {
        const stCheck = computeBuildingElevationAndFloor(b, nx, ny, curFl, currentElevation);
        if (stCheck.activeStair) {
          const st = stCheck.activeStair;
          const pad = Math.max(3, st.width * 0.5 - 4);
          nx = Math.max(st.x - pad, Math.min(st.x + pad, nx));
        }
      }

      for (let iter = 0; iter < 2; iter++) {
        for (const w of layout.walls) {
          if (w.floor !== curFl) continue;
          const p = pushOutOfRect(nx, ny, radius, w.x, w.y, w.w, w.h);
          nx = p.x;
          ny = p.y;
        }
        for (const d of layout.doors) {
          if (d.floor !== curFl) continue;
          if (doorStates && doorStates[d.id]) continue;
          const p = pushOutOfRect(nx, ny, radius, d.x - d.width * 0.5, d.y - 4, d.width, 8);
          nx = p.x;
          ny = p.y;
        }
        for (const f of layout.furnitureColliders) {
          if (f.floor !== curFl) continue;
          const p = pushOutOfRect(nx, ny, radius, f.x, f.y, f.w, f.h);
          nx = p.x;
          ny = p.y;
        }
        nx = Math.max(wb.minX, Math.min(wb.maxX, nx));
        ny = Math.max(wb.minY, Math.min(wb.maxY, ny));
      }
    }

    const { floor, elevation } = computeBuildingElevationAndFloor(b, nx, ny, curFl, currentElevation);
    return { exited: false, x: nx, y: ny, floor, elevation };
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
    getRoomAt,
    findNearestDoor,
    canUnlockDoor,
    isAtExteriorDoor,
    findDoorwayBuilding,
    computeBuildingElevationAndFloor,
    resolveInteriorMove,
    findInteriorSpot
  };
}));
