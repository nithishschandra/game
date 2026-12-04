const crypto = require('node:crypto');
const WorldData = require('./world-data');

const CONFIG = WorldData.TRAFFIC_CONFIG;

const POLICE_STATES = {
  PATROLLING: 'PATROLLING',
  OBSERVING: 'OBSERVING',
  DETECTING_VIOLATION: 'DETECTING_VIOLATION',
  APPROACHING_PLAYER: 'APPROACHING_PLAYER',
  ISSUING_WARNING: 'ISSUING_WARNING',
  ISSUING_FINE: 'ISSUING_FINE',
  PURSUING: 'PURSUING',
  INVESTIGATING_ACCIDENT: 'INVESTIGATING_ACCIDENT',
  ARRESTING: 'ARRESTING',
  RETURNING_TO_PATROL: 'RETURNING_TO_PATROL'
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Segment vs AABB intersection test for realistic police line-of-sight (buildings block view)
function segmentIntersectsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const checks = [
    [-dx, x1 - rx],
    [dx, rx + rw - x1],
    [-dy, y1 - ry],
    [dy, ry + rh - y1]
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function hasLineOfSight(ax, ay, bx, by) {
  const minX = Math.min(ax, bx);
  const maxX = Math.max(ax, bx);
  const minY = Math.min(ay, by);
  const maxY = Math.max(ay, by);
  for (const b of WorldData.BUILDINGS) {
    if (b.type === 'pond') continue;
    if (b.x > maxX || b.x + b.w < minX || b.y > maxY || b.y + b.h < minY) continue;
    if (segmentIntersectsRect(ax, ay, bx, by, b.x, b.y, b.w, b.h)) return false;
  }
  return true;
}

function computeWantedLevel(points) {
  const th = CONFIG.wantedThresholds;
  let lvl = 0;
  for (let i = 1; i < th.length; i++) {
    if (points >= th[i]) lvl = i;
  }
  return lvl;
}

function getVehicleSpec(vehicle) {
  return CONFIG.vehicleSpecs[vehicle] || CONFIG.vehicleSpecs.none;
}

function damageSummaryFromHealth(health, maxHealth) {
  const pct = maxHealth > 0 ? health / maxHealth : 1;
  return {
    scratches: pct < 0.92,
    bumperDamaged: pct < 0.72,
    headlightBroken: pct < 0.55,
    windowCracked: pct < 0.38,
    smoke: pct < 0.35,
    sparks: pct < 0.18,
    immobilized: health <= 12
  };
}

class TrafficSystem {
  constructor(deps) {
    this.players = deps.players;
    this.npcs = deps.npcs;
    this.sendTo = deps.sendTo;
    this.broadcast = deps.broadcast;
    this.applyRuleEvent = deps.applyRuleEvent;

    // Database-ready structured event ledger
    this.ledger = {
      violations: [],
      accidents: [],
      policeReports: [],
      fines: [],
      arrests: []
    };

    this.activeAccidents = new Map(); // accidentId -> accidentObj
    this.pairCooldowns = new Map(); // pairKey -> lastCrashMs
    this.emittedEventIds = new Set();

    // Initialize AI metadata on patrolling NPCs & police units
    for (const npc of this.npcs) {
      npc.aiState = npc.roleType === 'police' ? POLICE_STATES.PATROLLING : 'AMBIENT';
      npc.targetPlayerId = null;
      npc.targetAccidentId = null;
      npc.sirensActive = false;
      npc.warningIssuedAt = 0;
      npc.stuckTicks = 0;
      npc.lastCheckX = npc.x;
      npc.lastCheckY = npc.y;
      npc.slowUntil = 0;
      npc.fleeUntil = 0;
      npc.fleeVx = 0;
      npc.fleeVy = 0;
    }
  }

  initPlayerTrafficState(player) {
    player.vehicleId = player.vehicleId || `veh_${player.id}`;
    player.hasLicense = true;
    player.licenseSuspendedUntil = 0;
    player.speedUnitsPerSec = 0;
    player.speedKmh = 0;
    player.vx = 0;
    player.vy = 0;
    player.headingRad = 0;
    player.lastHeadingRad = 0;
    player.headingHistory = []; // { rad, t }
    player.lastSampleAt = Date.now();
    player.speedingSinceMs = 0;
    player.wrongWaySinceMs = 0;
    player.parkedInDangerSinceMs = 0;
    player.violationCooldowns = {};
    player.finesOwed = 0;
    player.walletYen = 60000;
    player.wantedPoints = 0;
    player.wantedLevel = 0;
    player.lastOffenceAt = 0;
    player.lastPursuitSightAt = 0;
    player.offenceHistory = [];
    player.pullOverOrder = null; // { officerId, officerName, issuedAt, reason, deadlineAt }
    player.arrested = false;
    player.arrestUntil = 0;
    player.lastArrestSummary = null;
    player.collisionStreak = [];
    const spec = getVehicleSpec(player.vehicle || 'none');
    player.vehicleHealth = spec.maxHealth;
    player.vehicleMaxHealth = spec.maxHealth;
    player.vehicleDamage = damageSummaryFromHealth(spec.maxHealth, spec.maxHealth);
  }

  onVehicleChanged(player, newVehicle) {
    const spec = getVehicleSpec(newVehicle);
    player.vehicleMaxHealth = spec.maxHealth;
    player.vehicleHealth = spec.maxHealth;
    player.vehicleDamage = damageSummaryFromHealth(spec.maxHealth, spec.maxHealth);
    player.speedUnitsPerSec = 0;
    player.speedKmh = 0;
    player.speedingSinceMs = 0;
    player.wrongWaySinceMs = 0;
    player.parkedInDangerSinceMs = 0;
    this.broadcastVehicleDamage(player);
  }

  publicPoliceUnit(npc) {
    return {
      id: npc.id,
      aiState: npc.aiState || POLICE_STATES.PATROLLING,
      sirensActive: Boolean(npc.sirensActive),
      targetPlayerId: npc.targetPlayerId || null,
      targetAccidentId: npc.targetAccidentId || null
    };
  }

  publicPlayerStatus(player) {
    return {
      id: player.id,
      wantedLevel: player.wantedLevel || 0,
      wantedPoints: player.wantedPoints || 0,
      finesOwed: player.finesOwed || 0,
      walletYen: player.walletYen ?? 60000,
      vehicleHealth: player.vehicleHealth ?? 100,
      vehicleMaxHealth: player.vehicleMaxHealth ?? 100,
      vehicleDamage: player.vehicleDamage || damageSummaryFromHealth(100, 100),
      arrested: Boolean(player.arrested),
      pullOverActive: Boolean(player.pullOverOrder)
    };
  }

  broadcastVehicleDamage(player) {
    this.broadcast({
      type: 'vehicle_damage',
      id: player.id,
      vehicle: player.vehicle,
      health: Math.round(player.vehicleHealth),
      maxHealth: player.vehicleMaxHealth,
      damage: player.vehicleDamage
    });
  }

  syncWantedState(player, reasonText = '') {
    const prevLevel = player.wantedLevel || 0;
    player.wantedLevel = computeWantedLevel(player.wantedPoints || 0);
    if (player.wantedLevel !== prevLevel || reasonText) {
      const payload = {
        type: 'wanted_update',
        id: player.id,
        wantedLevel: player.wantedLevel,
        wantedPoints: Math.round(player.wantedPoints),
        prevLevel,
        reason: reasonText,
        finesOwed: player.finesOwed,
        walletYen: player.walletYen,
        timestamp: Date.now()
      };
      this.broadcast(payload);
    }
  }

  findObservingPolice(x, y, maxRange = CONFIG.policeDetectionRange, requireLos = true) {
    const matches = [];
    for (const npc of this.npcs) {
      if (npc.roleType !== 'police') continue;
      const d = dist(npc.x, npc.y, x, y);
      if (d <= maxRange && (!requireLos || hasLineOfSight(npc.x, npc.y, x, y))) {
        matches.push({ npc, dist: d });
      }
    }
    matches.sort((a, b) => a.dist - b.dist);
    return matches;
  }

  recordViolation(player, {
    category,
    severity,
    road,
    evidence,
    fineAmount = 0,
    wantedDelta = 0,
    requirePoliceSight = false,
    notifyText = null,
    dedupeKey = null
  }) {
    const now = Date.now();
    const cooldownKey = dedupeKey || category;
    const cdMs = severity === 'minor' ? 4500 : CONFIG.violationCooldownMs;
    if (player.violationCooldowns[cooldownKey] && now - player.violationCooldowns[cooldownKey] < cdMs) {
      return null;
    }

    const observers = this.findObservingPolice(player.x, player.y, CONFIG.policeDetectionRange, true);
    if (requirePoliceSight && observers.length === 0) {
      return null;
    }

    player.violationCooldowns[cooldownKey] = now;
    const violationId = `vio_${now}_${crypto.randomUUID().slice(0, 6)}`;
    const witnessedBy = observers.length > 0 ? observers[0].npc.id : null;

    const record = {
      violationId,
      category,
      severity,
      playerId: player.id,
      playerName: player.name,
      vehicleId: player.vehicleId || `veh_${player.id}`,
      vehicleType: player.vehicle || 'none',
      location: { x: Math.round(player.x), y: Math.round(player.y), roadId: road ? road.id : null },
      timestamp: now,
      evidence,
      fineAmount,
      wantedDelta,
      witnessedBy
    };

    this.ledger.violations.push(record);
    if (this.ledger.violations.length > 250) this.ledger.violations.shift();
    player.offenceHistory.push(record);
    if (player.offenceHistory.length > 40) player.offenceHistory.shift();

    if (fineAmount > 0) {
      player.finesOwed = (player.finesOwed || 0) + fineAmount;
      this.ledger.fines.push({
        fineId: `fine_${now}_${crypto.randomUUID().slice(0, 5)}`,
        playerId: player.id,
        violationId,
        amount: fineAmount,
        paid: false,
        timestamp: now
      });
    }

    if (wantedDelta > 0) {
      player.wantedPoints = Math.min(220, (player.wantedPoints || 0) + wantedDelta);
      player.lastOffenceAt = now;
      if (witnessedBy) player.lastPursuitSightAt = now;
    }

    const displayMsg = notifyText || `${category}: ${evidence}`;
    this.sendTo(player.ws, {
      type: 'violation_event',
      violation: record,
      message: displayMsg,
      finesOwed: player.finesOwed,
      wantedPoints: Math.round(player.wantedPoints),
      wantedLevel: computeWantedLevel(player.wantedPoints)
    });

    if (wantedDelta > 0) {
      this.syncWantedState(player, displayMsg);
    }

    // Alert nearest witnessing officer to initiate pull-over / pursuit workflow
    if (observers.length > 0 && (severity === 'offence' || severity === 'serious' || wantedDelta >= 10)) {
      this.assignPoliceResponse(observers[0].npc, player, displayMsg, player.wantedLevel >= 3);
    }

    return record;
  }

  assignPoliceResponse(officer, player, reason, immediatePursuit = false) {
    if (!officer || !player || player.arrested) return;
    const now = Date.now();
    // Avoid overwriting an officer already mid-arrest
    if (officer.aiState === POLICE_STATES.ARRESTING) return;

    officer.targetPlayerId = player.id;
    officer.sirensActive = true;

    if (immediatePursuit || (player.wantedLevel || 0) >= 3) {
      if (officer.aiState !== POLICE_STATES.PURSUING) {
        officer.aiState = POLICE_STATES.PURSUING;
        this.broadcastPoliceAlert(officer, player, 'POLICE PURSUIT ACTIVE.', 'pursuit');
      }
      this.dispatchBackupPolice(player, officer.id);
      return;
    }

    if (!player.pullOverOrder) {
      player.pullOverOrder = {
        officerId: officer.id,
        officerName: officer.name,
        issuedAt: now,
        reason,
        deadlineAt: now + CONFIG.warningPulloverTimeoutMs
      };
      officer.aiState = POLICE_STATES.ISSUING_WARNING;
      officer.warningIssuedAt = now;

      this.sendTo(player.ws, {
        type: 'police_notice',
        kind: 'pull_over',
        officerId: officer.id,
        officerName: officer.name,
        message: `POLICE: Please pull over safely. ${reason}`,
        deadlineMs: CONFIG.warningPulloverTimeoutMs,
        timestamp: now
      });
    } else if (officer.aiState === POLICE_STATES.PATROLLING || officer.aiState === POLICE_STATES.OBSERVING) {
      officer.aiState = POLICE_STATES.APPROACHING_PLAYER;
    }
  }

  broadcastPoliceAlert(officer, player, message, kind = 'alert') {
    const payload = {
      type: 'police_notice',
      kind,
      officerId: officer.id,
      officerName: officer.name,
      targetPlayerId: player.id,
      targetPlayerName: player.name,
      wantedLevel: player.wantedLevel,
      message,
      timestamp: Date.now()
    };
    this.sendTo(player.ws, payload);
    for (const [, other] of this.players) {
      if (other.id !== player.id && dist(other.x, other.y, player.x, player.y) < 700) {
        this.sendTo(other.ws, payload);
      }
    }
  }

  dispatchBackupPolice(player, excludeOfficerId) {
    let assigned = 0;
    for (const npc of this.npcs) {
      if (npc.roleType === 'police' && npc.id !== excludeOfficerId) {
        if (npc.targetPlayerId === player.id && npc.aiState === POLICE_STATES.PURSUING) {
          assigned++;
        }
      }
    }
    const maxBackup = player.wantedLevel >= 4 ? 3 : 2;
    if (assigned >= maxBackup) return;

    const candidates = this.npcs
      .filter(
        (n) =>
          n.roleType === 'police' &&
          n.id !== excludeOfficerId &&
          !n.targetPlayerId &&
          (n.aiState === POLICE_STATES.PATROLLING || n.aiState === POLICE_STATES.OBSERVING)
      )
      .sort((a, b) => dist(a.x, a.y, player.x, player.y) - dist(b.x, b.y, player.x, player.y));

    for (const unit of candidates) {
      if (assigned >= maxBackup) break;
      if (dist(unit.x, unit.y, player.x, player.y) > 1600) break;
      unit.aiState = POLICE_STATES.PURSUING;
      unit.targetPlayerId = player.id;
      unit.sirensActive = true;
      assigned++;
    }
  }

  // Evaluate authoritative speed, lane direction, U-turns, red lights & zone rules on every move packet
  evaluateMovePhysicsAndRules(player, prevX, prevY, newX, newY, dtSec, msg) {
    const now = Date.now();
    const vehicle = player.vehicle || 'none';
    const isEmergency = vehicle === 'police_car' || vehicle === 'police_bike' || vehicle === 'ambulance';
    const isMotor = vehicle === 'car' || vehicle === 'bike' || vehicle === 'bus' || vehicle === 'truck' || vehicle === 'police_car' || vehicle === 'police_bike';

    const dx = newX - prevX;
    const dy = newY - prevY;
    const stepDist = Math.hypot(dx, dy);
    const instUnitsPerSec = dtSec > 0.01 ? stepDist / dtSec : 0;

    // Exponentially smooth velocity to suppress transient network jitter
    const prevUnits = player.speedUnitsPerSec || 0;
    const alpha = 0.48;
    const smoothedUnits = prevUnits + (instUnitsPerSec - prevUnits) * alpha;
    const accel = dtSec > 0.01 ? (smoothedUnits - prevUnits) / dtSec : 0;

    player.speedUnitsPerSec = smoothedUnits;
    player.speedKmh = Math.round(smoothedUnits * CONFIG.unitsPerSecToKmh);
    if (stepDist > 0.5) {
      player.vx = dx / dtSec;
      player.vy = dy / dtSec;
      player.headingRad = Math.atan2(dx, dy);
      player.headingHistory.push({ rad: player.headingRad, t: now });
      player.headingHistory = player.headingHistory.filter((h) => now - h.t < 2000);
    } else {
      player.vx = 0;
      player.vy = 0;
    }

    const road = WorldData.getRoadSegmentAt(newX, newY);
    const speedLimit = road ? road.speedLimitKmh : (WorldData.evaluatePositionRules(newX, newY, false, now, vehicle).onRoad ? 40 : 15);
    const speedKmh = player.speedKmh;

    // Damage-degraded handling cap
    if (player.vehicleDamage && player.vehicleDamage.immobilized && vehicle !== 'none') {
      player.speedKmh = 0;
      player.speedUnitsPerSec = 0;
    }

    // 1. Speeding detection for active vehicles (police/emergency exempt when responding, others enforced)
    if (vehicle !== 'none' && vehicle !== 'bicycle' && !isEmergency && road) {
      const excess = speedKmh - speedLimit;
      if (excess > 0) {
        if (!player.speedingSinceMs) player.speedingSinceMs = now;
        if (now - player.speedingSinceMs >= CONFIG.speedGraceMs) {
          if (excess <= CONFIG.minorExcessMax) {
            this.recordViolation(player, {
              category: 'SPEEDING_MINOR',
              severity: 'minor',
              road,
              evidence: `${speedKmh} km/h in ${speedLimit} km/h zone (+${excess} km/h)`,
              fineAmount: 0,
              wantedDelta: 0,
              notifyText: `TRAFFIC WARNING: Speed limit is ${speedLimit} km/h (currently ${speedKmh} km/h).`
            });
          } else if (excess <= CONFIG.warningExcessMax) {
            this.recordViolation(player, {
              category: 'SPEEDING_WARNING',
              severity: 'warning',
              road,
              evidence: `${speedKmh} km/h in ${speedLimit} km/h zone`,
              fineAmount: 3000,
              wantedDelta: 6,
              notifyText: `TRAFFIC WARNING: Exceeding ${speedLimit} km/h limit (${speedKmh} km/h). Slow down!`
            });
          } else if (excess <= CONFIG.offenceExcessMax) {
            this.recordViolation(player, {
              category: 'SPEEDING_OFFENCE',
              severity: 'offence',
              road,
              evidence: `${speedKmh} km/h in ${speedLimit} km/h ${road.category} road`,
              fineAmount: 12000,
              wantedDelta: 16,
              notifyText: `SPEEDING OFFENCE: ${speedKmh} km/h in ${speedLimit} km/h zone (+₹12,000 fine).`
            });
          } else {
            this.recordViolation(player, {
              category: 'SPEEDING_SERIOUS',
              severity: 'serious',
              road,
              evidence: `Reckless speed ${speedKmh} km/h in ${speedLimit} km/h zone`,
              fineAmount: 25000,
              wantedDelta: 30,
              requirePoliceSight: false,
              notifyText: `SERIOUS OFFENCE: Extreme speeding (${speedKmh} km/h / limit ${speedLimit} km/h)!`
            });
          }
        }
      } else {
        player.speedingSinceMs = 0;
      }
    }

    if (isMotor && !isEmergency && road) {
      // 2. Pedestrian zone vehicle violation
      if (road.restrictedVehicles && road.restrictedVehicles.includes(vehicle)) {
        this.recordViolation(player, {
          category: 'PEDESTRIAN_ZONE_VIOLATION',
          severity: 'offence',
          road,
          evidence: `Drove ${vehicle} in pedestrian area (${road.name})`,
          fineAmount: 10000,
          wantedDelta: 16,
          notifyText: `TRAFFIC OFFENCE: Motor vehicles prohibited in ${road.name}!`
        });
      }

      // 3. Running Red Light in a motor vehicle
      const traffic = WorldData.getTrafficState(now);
      const inNS = WorldData.isInNSCrosswalk(newX, newY);
      const inEW = WorldData.isInEWCrosswalk(newX, newY);
      if (speedKmh > 12 && ((inNS && traffic.ns === 'red') || (inEW && traffic.ew === 'red'))) {
        this.recordViolation(player, {
          category: 'RED_LIGHT_VIOLATION',
          severity: 'offence',
          road,
          evidence: `Crossed ${inNS ? 'N/S' : 'E/W'} intersection on RED at ${speedKmh} km/h`,
          fineAmount: 15000,
          wantedDelta: 18,
          notifyText: 'POLICE NOTICE: You have been detected running a red light.'
        });
      }

      // 4. Wrong-side driving on two-way roads (outside intersections)
      if (road.directionRule === 'two_way_right_hand' && speedKmh > 16 && !inNS && !inEW) {
        let wrongWay = false;
        if (road.orient === 'h') {
          const midY = road.y + road.h * 0.5;
          // Top lane moves left (vx < -20), Bottom lane moves right (vx > 20)
          if (newY < midY - 10 && player.vx > 60) wrongWay = true;
          if (newY > midY + 10 && player.vx < -60) wrongWay = true;
        } else if (road.orient === 'v') {
          const midX = road.x + road.w * 0.5;
          // Left lane moves down (vy > 60), Right lane moves up (vy < -60)
          if (newX < midX - 10 && player.vy < -60) wrongWay = true;
          if (newX > midX + 10 && player.vy > 60) wrongWay = true;
        }
        if (wrongWay) {
          if (!player.wrongWaySinceMs) player.wrongWaySinceMs = now;
          if (now - player.wrongWaySinceMs > 900) {
            this.recordViolation(player, {
              category: 'WRONG_WAY_DRIVING',
              severity: 'offence',
              road,
              evidence: `Driving against traffic flow on ${road.name}`,
              fineAmount: 14000,
              wantedDelta: 18,
              notifyText: `TRAFFIC OFFENCE: Wrong-side driving detected on ${road.name}!`
            });
          }
        } else {
          player.wrongWaySinceMs = 0;
        }
      }

      // 5. Illegal U-Turn on main / highway avenues
      if ((road.category === 'main' || road.category === 'highway') && speedKmh > 20 && player.headingHistory.length >= 2) {
        const oldest = player.headingHistory[0];
        const angDiff = Math.abs(Math.atan2(Math.sin(player.headingRad - oldest.rad), Math.cos(player.headingRad - oldest.rad)));
        if (angDiff > 2.45) {
          this.recordViolation(player, {
            category: 'ILLEGAL_U_TURN',
            severity: 'warning',
            road,
            evidence: `Sudden 180-degree U-turn at ${speedKmh} km/h on ${road.name}`,
            fineAmount: 8000,
            wantedDelta: 10,
            notifyText: `TRAFFIC WARNING: Illegal U-turn on ${road.name}!`
          });
          player.headingHistory = [];
        }
      }

      // 6. Reckless urban acceleration
      if (road.category !== 'highway' && accel > 950 && speedKmh > speedLimit + 10) {
        this.recordViolation(player, {
          category: 'RECKLESS_ACCELERATION',
          severity: 'warning',
          road,
          evidence: `Aggressive throttle surge to ${speedKmh} km/h`,
          fineAmount: 6000,
          wantedDelta: 8,
          notifyText: 'TRAFFIC WARNING: Reckless acceleration in urban district!'
        });
      }

      // 7. Prohibited parking inside scramble crosswalk / intersection
      if (speedKmh < 3 && (inNS || inEW)) {
        if (!player.parkedInDangerSinceMs) player.parkedInDangerSinceMs = now;
        if (now - player.parkedInDangerSinceMs > 4500) {
          this.recordViolation(player, {
            category: 'PROHIBITED_PARKING',
            severity: 'warning',
            road,
            evidence: 'Vehicle stopped inside marked crosswalk / intersection',
            fineAmount: 7000,
            wantedDelta: 8,
            notifyText: 'TRAFFIC NOTICE: Do not park inside crosswalks or intersections!'
          });
        }
      } else {
        player.parkedInDangerSinceMs = 0;
      }

      // 8. Driving with suspended license
      if (!player.hasLicense || now < (player.licenseSuspendedUntil || 0)) {
        this.recordViolation(player, {
          category: 'UNLICENSED_DRIVING',
          severity: 'serious',
          road,
          evidence: 'Operating motor vehicle while license suspended',
          fineAmount: 20000,
          wantedDelta: 25,
          requirePoliceSight: true,
          notifyText: 'POLICE NOTICE: Driving with suspended licence detected!'
        });
      }
    }

    // Send responsive telemetry to driver
    this.sendTo(player.ws, {
      type: 'traffic_telemetry',
      speedKmh: player.speedKmh,
      speedLimitKmh: speedLimit,
      roadName: road ? road.name : 'City Plaza',
      roadCategory: road ? road.category : 'plaza',
      wrongWay: Boolean(player.wrongWaySinceMs && now - player.wrongWaySinceMs > 300),
      wantedLevel: player.wantedLevel || 0,
      wantedPoints: Math.round(player.wantedPoints || 0),
      finesOwed: player.finesOwed || 0,
      walletYen: player.walletYen ?? 60000,
      vehicleHealth: Math.round(player.vehicleHealth ?? 100),
      vehicleMaxHealth: player.vehicleMaxHealth ?? 100,
      vehicleDamage: player.vehicleDamage,
      arrested: Boolean(player.arrested)
    });
  }

  // Called when a building wall absorbs significant kinetic speed
  handleWallCollision(player, preX, preY, resolvedX, resolvedY) {
    const vehicle = player.vehicle || 'none';
    if (vehicle === 'none') return;
    const hitMag = Math.hypot(resolvedX - preX, resolvedY - preY);
    if (hitMag > 4.5 && (player.speedKmh || 0) >= 22) {
      this.processAccidentImpact({
        entityA: player,
        entityB: { id: 'city_structure', isStructure: true, name: 'Building / Structure', x: resolvedX, y: resolvedY, vx: 0, vy: 0, vehicle: 'structure', speedKmh: 0 },
        impactSpeedKmh: player.speedKmh,
        nx: (resolvedX - preX) / hitMag,
        ny: (resolvedY - preY) / hitMag
      });
    }
  }

  // Step real vehicle-to-vehicle and vehicle-to-pedestrian collisions + Police FSM + Wanted decay
  stepSimulation(dtSec) {
    const now = Date.now();
    this.cleanupExpiredAccidents(now);
    this.detectVehicleCollisions(now);
    this.stepPoliceAndWanted(dtSec, now);
  }

  cleanupExpiredAccidents(now) {
    for (const [accId, acc] of this.activeAccidents) {
      if (now >= acc.expiresAt) {
        this.activeAccidents.delete(accId);
        this.broadcast({ type: 'accident_cleared', accidentId: accId });
      }
    }
    for (const [k, t] of this.pairCooldowns) {
      if (now - t > 3500) this.pairCooldowns.delete(k);
    }
  }

  detectVehicleCollisions(now) {
    const playerArr = Array.from(this.players.values());

    // 1. Player-vs-Player collisions (at least one moving vehicle)
    for (let i = 0; i < playerArr.length; i++) {
      const a = playerArr[i];
      for (let j = i + 1; j < playerArr.length; j++) {
        const b = playerArr[j];
        if ((a.vehicle || 'none') === 'none' && (b.vehicle || 'none') === 'none') continue;
        const specA = getVehicleSpec(a.vehicle || 'none');
        const specB = getVehicleSpec(b.vehicle || 'none');
        const d = dist(a.x, a.y, b.x, b.y);
        const minD = specA.radius + specB.radius - 4;
        if (d < minD) {
          const nx = d > 0.01 ? (b.x - a.x) / d : 1;
          const ny = d > 0.01 ? (b.y - a.y) / d : 0;
          const relVx = (a.vx || 0) - (b.vx || 0);
          const relVy = (a.vy || 0) - (b.vy || 0);
          const closingKmh = Math.round(Math.hypot(relVx, relVy) * CONFIG.unitsPerSecToKmh);
          if (closingKmh >= 12) {
            this.processAccidentImpact({
              entityA: a,
              entityB: b,
              impactSpeedKmh: closingKmh,
              nx,
              ny
            });
          }
          // Physics separation push
          const push = (minD - d) * 0.52;
          const aRes = WorldData.resolveCollisions(a.x - nx * push, a.y - ny * push);
          const bRes = WorldData.resolveCollisions(b.x + nx * push, b.y + ny * push);
          a.x = aRes.x; a.y = aRes.y;
          b.x = bRes.x; b.y = bRes.y;
        }
      }
    }

    // 2. Player-Vehicle vs NPC (traffic vehicles & pedestrians)
    for (const p of playerArr) {
      const pVeh = p.vehicle || 'none';
      const pSpec = getVehicleSpec(pVeh);

      for (const npc of this.npcs) {
        const nVeh = npc.vehicle || 'none';
        if (pVeh === 'none' && nVeh === 'none') continue;
        const nSpec = getVehicleSpec(nVeh);
        const d = dist(p.x, p.y, npc.x, npc.y);
        const minD = pSpec.radius + nSpec.radius - 3;
        if (d < minD) {
          const nx = d > 0.01 ? (npc.x - p.x) / d : 1;
          const ny = d > 0.01 ? (npc.y - p.y) / d : 0;
          const npcSpeedKmh = Math.round((npc.moving ? (npc.speed || 70) : 0) * CONFIG.unitsPerSecToKmh);
          const nVx = npc.moving ? (npc.dir === 'right' ? npc.speed : npc.dir === 'left' ? -npc.speed : 0) : 0;
          const nVy = npc.moving ? (npc.dir === 'down' ? npc.speed : npc.dir === 'up' ? -npc.speed : 0) : 0;
          const closingKmh = Math.round(Math.hypot((p.vx || 0) - nVx, (p.vy || 0) - nVy) * CONFIG.unitsPerSecToKmh);

          if (closingKmh >= 12 || (p.speedKmh || 0) >= 14 || npcSpeedKmh >= 20) {
            this.processAccidentImpact({
              entityA: p,
              entityB: { ...npc, isNpc: true, speedKmh: npcSpeedKmh, vx: nVx, vy: nVy, refNpc: npc },
              impactSpeedKmh: Math.max(closingKmh, Math.max(p.speedKmh || 0, npcSpeedKmh)),
              nx,
              ny
            });
          }

          const push = minD - d + 2;
          const pRes = WorldData.resolveCollisions(p.x - nx * push * 0.65, p.y - ny * push * 0.65);
          p.x = pRes.x; p.y = pRes.y;
          npc.x += nx * push * 0.35;
          npc.y += ny * push * 0.35;
        }
      }
    }
  }

  determineResponsibleDriver(a, b, nx, ny) {
    if (b.isStructure) {
      return { responsible: a, victims: [] };
    }

    const aMovingToward = ((a.vx || 0) * nx + (a.vy || 0) * ny) * CONFIG.unitsPerSecToKmh;
    const bMovingToward = -((b.vx || 0) * nx + (b.vy || 0) * ny) * CONFIG.unitsPerSecToKmh;

    let aFaultScore = Math.max(0, aMovingToward);
    let bFaultScore = Math.max(0, bMovingToward);

    if ((a.speedKmh || 0) < 4) aFaultScore = 0; // Stationary victim
    if ((b.speedKmh || 0) < 4) bFaultScore = 0;

    if (a.wrongWaySinceMs) aFaultScore += 35;
    if (b.wrongWaySinceMs) bFaultScore += 35;

    if (aFaultScore === 0 && bFaultScore === 0) {
      return { responsible: null, victims: [a, b] };
    }
    if (aFaultScore >= bFaultScore) {
      return { responsible: a, victims: [b] };
    }
    return { responsible: b, victims: [a] };
  }

  processAccidentImpact({ entityA, entityB, impactSpeedKmh, nx, ny }) {
    const now = Date.now();
    const id1 = entityA.id < entityB.id ? entityA.id : entityB.id;
    const id2 = entityA.id < entityB.id ? entityB.id : entityA.id;
    const pairKey = `${id1}|${id2}`;
    if (this.pairCooldowns.has(pairKey) && now - this.pairCooldowns.get(pairKey) < 2800) {
      return null;
    }
    this.pairCooldowns.set(pairKey, now);

    let severity = 'MINOR';
    let dmgPct = 10;
    let fineAmount = 5000;
    let wantedDelta = 8;
    if (impactSpeedKmh >= 78) {
      severity = 'CRITICAL';
      dmgPct = 58;
      fineAmount = 40000;
      wantedDelta = 42;
    } else if (impactSpeedKmh >= 52) {
      severity = 'MAJOR';
      dmgPct = 36;
      fineAmount = 24000;
      wantedDelta = 26;
    } else if (impactSpeedKmh >= 30) {
      severity = 'MODERATE';
      dmgPct = 20;
      fineAmount = 12000;
      wantedDelta = 14;
    }

    const specA = getVehicleSpec(entityA.vehicle || 'none');
    const specB = getVehicleSpec(entityB.vehicle || 'none');
    const impactForce = Math.round(((specA.mass * (specB.mass || 20)) / (specA.mass + (specB.mass || 20))) * impactSpeedKmh);

    const { responsible } = this.determineResponsibleDriver(entityA, entityB, nx, ny);
    const accX = Math.round((entityA.x + entityB.x) * 0.5);
    const accY = Math.round((entityA.y + entityB.y) * 0.5);
    const accidentId = `acc_${now}_${crypto.randomUUID().slice(0, 6)}`;

    // Apply damage ONLY if vehicle exists
    for (const ent of [entityA, entityB]) {
      if (!ent.isNpc && !ent.isStructure && ent.vehicle && ent.vehicle !== 'none') {
        const maxH = ent.vehicleMaxHealth || 100;
        ent.vehicleHealth = Math.max(0, (ent.vehicleHealth ?? maxH) - dmgPct);
        ent.vehicleDamage = damageSummaryFromHealth(ent.vehicleHealth, maxH);
        this.broadcastVehicleDamage(ent);
      }
    }

    // Check pedestrians within witness/danger radius
    let witnessCount = 0;
    let pedestrianInjured = false;
    for (const npc of this.npcs) {
      const d = dist(npc.x, npc.y, accX, accY);
      if (d < 220) {
        if (npc.id === entityB.id && (!npc.vehicle || npc.vehicle === 'none') && impactSpeedKmh >= 25) {
          pedestrianInjured = true;
          npc.waitUntil = now + 9000;
        } else if (!npc.vehicle || npc.vehicle === 'none') {
          // Move away from danger
          const fdx = npc.x - accX;
          const fdy = npc.y - accY;
          const fd = Math.hypot(fdx, fdy) || 1;
          npc.fleeVx = (fdx / fd) * 95;
          npc.fleeVy = (fdy / fd) * 95;
          npc.fleeUntil = now + 2600;
          witnessCount++;
        } else {
          // Nearby traffic slows down
          npc.slowUntil = now + 6500;
        }
      }
    }
    if (pedestrianInjured && severity === 'MINOR') {
      severity = 'MODERATE';
    }

    const accident = {
      accidentId,
      severity,
      impactSpeedKmh,
      impactForce,
      responsibleId: responsible ? responsible.id : null,
      responsibleName: responsible ? responsible.name : null,
      primaryId: entityA.id,
      secondaryId: entityB.id,
      secondaryName: entityB.name,
      pedestrianInjured,
      witnessCount,
      location: { x: accX, y: accY },
      timestamp: now,
      expiresAt: now + CONFIG.accidentClearMs,
      dispatchedPoliceId: null,
      dispatchedAmbulanceId: null
    };

    this.activeAccidents.set(accidentId, accident);
    this.ledger.accidents.push(accident);
    if (this.ledger.accidents.length > 200) this.ledger.accidents.shift();

    this.broadcast({ type: 'accident_event', accident });

    // Punish ONLY responsible player driver (innocent victims are never auto-punished!)
    if (responsible && !responsible.isNpc && this.players.has(responsible.id)) {
      if (!responsible.collisionStreak) responsible.collisionStreak = [];
      responsible.collisionStreak = responsible.collisionStreak.filter((t) => now - t < 20000);
      responsible.collisionStreak.push(now);

      const extraMult = responsible.collisionStreak.length >= 2 ? 1.5 : 1.0;
      const finalFine = Math.round(fineAmount * extraMult);
      const finalWanted = Math.round(wantedDelta * extraMult) + (pedestrianInjured ? 18 : 0);

      this.recordViolation(responsible, {
        category: severity === 'CRITICAL' || severity === 'MAJOR' ? 'RECKLESS_ACCIDENT' : 'TRAFFIC_ACCIDENT',
        severity: severity === 'MINOR' ? 'warning' : severity === 'MODERATE' ? 'offence' : 'serious',
        road: WorldData.getRoadSegmentAt(accX, accY),
        evidence: `${severity} collision with ${entityB.name} (${impactSpeedKmh} km/h)`,
        fineAmount: finalFine,
        wantedDelta: finalWanted,
        notifyText: `ACCIDENT (${severity}): Responsible for collision (${impactSpeedKmh} km/h).`
      });
    } else if (!entityA.isNpc && responsible && responsible.id !== entityA.id) {
      // Inform innocent victim explicitly
      this.sendTo(entityA.ws, {
        type: 'police_notice',
        kind: 'victim_clear',
        message: `ACCIDENT REPORT (${severity}): Other driver was at fault — you were not penalised.`,
        timestamp: now
      });
    }

    // Dispatch Police Investigation & Emergency Ambulance for MODERATE+ / injured accidents
    if (severity !== 'MINOR' || pedestrianInjured) {
      this.dispatchEmergencyForAccident(accident);
    }

    return accident;
  }

  dispatchEmergencyForAccident(accident) {
    if (accident.dispatchedPoliceId) return; // Idempotent: once per accident

    const policeUnit = this.npcs
      .filter((n) => n.roleType === 'police' && n.aiState !== POLICE_STATES.PURSUING && n.aiState !== POLICE_STATES.ARRESTING)
      .sort((a, b) => dist(a.x, a.y, accident.location.x, accident.location.y) - dist(b.x, b.y, accident.location.x, accident.location.y))[0];

    if (policeUnit) {
      accident.dispatchedPoliceId = policeUnit.id;
      policeUnit.aiState = POLICE_STATES.INVESTIGATING_ACCIDENT;
      policeUnit.targetAccidentId = accident.accidentId;
      policeUnit.sirensActive = true;
    }

    if (accident.severity === 'MAJOR' || accident.severity === 'CRITICAL' || accident.pedestrianInjured) {
      const amb = this.npcs.find((n) => n.id === 'svc_ambulance');
      if (amb && !amb.targetAccidentId) {
        accident.dispatchedAmbulanceId = amb.id;
        amb.targetAccidentId = accident.accidentId;
        amb.sirensActive = true;
        amb.aiState = 'DISPATCHED';
      }
      this.broadcast({
        type: 'emergency_dispatch',
        accidentId: accident.accidentId,
        severity: accident.severity,
        message: `EMERGENCY RESPONSE: Police & Ambulance dispatched to ${accident.severity} accident!`,
        location: accident.location
      });
    }
  }

  stepPoliceAndWanted(dtSec, now) {
    // 1. Update player wanted decay, pull-over compliance & arrest release timers
    for (const [, p] of this.players) {
      // Arrest release check
      if (p.arrested && now >= p.arrestUntil) {
        p.arrested = false;
        p.arrestUntil = 0;
        p.wantedPoints = 0;
        p.wantedLevel = 0;
        p.pullOverOrder = null;
        this.sendTo(p.ws, {
          type: 'arrest_state',
          arrested: false,
          message: 'Detention complete. Drive safely and follow Tamil Nadu traffic laws!'
        });
        this.syncWantedState(p);
      }

      // Check active pull-over compliance
      if (p.pullOverOrder && !p.arrested) {
        if ((p.speedKmh || 0) < 4) {
          // Player complied and stopped! Issue fine via approaching officer
          const off = this.npcs.find((n) => n.id === p.pullOverOrder.officerId);
          if (off && dist(off.x, off.y, p.x, p.y) <= 95) {
            this.resolvePullOverStop(off, p, now);
          }
        } else if (now >= p.pullOverOrder.deadlineAt) {
          // Player ignored police stop instruction -> escalate to PURSUIT!
          const off = this.npcs.find((n) => n.id === p.pullOverOrder.officerId);
          p.pullOverOrder = null;
          this.recordViolation(p, {
            category: 'IGNORING_POLICE',
            severity: 'serious',
            road: WorldData.getRoadSegmentAt(p.x, p.y),
            evidence: 'Failed to pull over after police stop instruction',
            fineAmount: 20000,
            wantedDelta: 35,
            notifyText: 'POLICE PURSUIT ACTIVE: Escaping police pull-over!'
          });
          if (off) {
            off.aiState = POLICE_STATES.PURSUING;
            off.targetPlayerId = p.id;
            off.sirensActive = true;
            this.dispatchBackupPolice(p, off.id);
          }
        }
      }

      // Wanted level cooldown decay when hiding out of police sight
      if (!p.arrested && (p.wantedPoints || 0) > 0) {
        const seen = this.findObservingPolice(p.x, p.y, CONFIG.policePursuitSightRange, true);
        if (seen.length > 0) {
          p.lastPursuitSightAt = now;
        } else if (now - (p.lastPursuitSightAt || 0) > CONFIG.pursuitEscapeTimeoutMs) {
          const prevW = p.wantedLevel;
          p.wantedPoints = Math.max(0, p.wantedPoints - 6 * dtSec);
          p.wantedLevel = computeWantedLevel(p.wantedPoints);
          if (p.wantedPoints === 0) {
            this.sendTo(p.ws, {
              type: 'police_notice',
              kind: 'escaped',
              message: 'PURSUIT ENDED: You evaded police pursuit.',
              timestamp: now
            });
          }
          if (p.wantedLevel !== prevW || p.wantedPoints === 0) {
            this.syncWantedState(p);
          }
        }
      }
    }

    // 2. Step Active Police Units (non-PATROLLING units override static patrol cleanly)
    for (const npc of this.npcs) {
      if (npc.roleType === 'police') {
        this.stepPoliceUnit(npc, dtSec, now);
      } else if (npc.id === 'svc_ambulance' && npc.targetAccidentId) {
        this.stepAmbulanceUnit(npc, dtSec, now);
      }
    }
  }

  resolvePullOverStop(officer, player, now) {
    const order = player.pullOverOrder;
    player.pullOverOrder = null;
    if ((player.wantedLevel || 0) >= 3) {
      this.initiateArrest(officer, player, now);
      return;
    }

    const fine = Math.min(player.finesOwed || 5000, 15000);
    if (fine > 0 && (player.finesOwed || 0) > 0) {
      const paid = Math.min(player.walletYen, fine);
      player.walletYen -= paid;
      player.finesOwed = Math.max(0, player.finesOwed - paid);
    }
    player.wantedPoints = Math.max(0, (player.wantedPoints || 0) - 18);
    this.syncWantedState(player);

    officer.aiState = POLICE_STATES.ISSUING_FINE;
    officer.targetPlayerId = null;
    officer.sirensActive = false;
    officer.waitUntil = now + 2200;

    this.ledger.policeReports.push({
      reportId: `rep_${now}_${officer.id}`,
      officerId: officer.id,
      playerId: player.id,
      action: 'FINE_ISSUED',
      fineAmount: fine,
      reason: order ? order.reason : 'Traffic citation',
      timestamp: now
    });

    this.sendTo(player.ws, {
      type: 'police_notice',
      kind: 'fine_settled',
      officerName: officer.name,
      finePaid: fine,
      finesOwed: player.finesOwed,
      walletYen: player.walletYen,
      message: `${officer.name}: Citation settled (₹${fine.toLocaleString()}). Drive carefully!`,
      timestamp: now
    });

    officer.aiState = POLICE_STATES.RETURNING_TO_PATROL;
  }

  initiateArrest(officer, player, now) {
    if (!player || player.arrested) return;
    if (!player.offenceHistory || player.offenceHistory.length === 0) return; // Never arrest without recorded offence

    player.arrested = true;
    player.arrestUntil = now + CONFIG.arrestDetentionMs;
    player.pullOverOrder = null;
    player.speedKmh = 0;
    player.speedUnitsPerSec = 0;

    const totalFine = Math.min(player.walletYen, Math.max(15000, player.finesOwed || 15000));
    player.walletYen = Math.max(0, (player.walletYen ?? 60000) - totalFine);
    player.finesOwed = 0;
    if ((player.wantedLevel || 0) >= 4) {
      player.licenseSuspendedUntil = now + 20000;
    }

    const offencesSummary = player.offenceHistory.slice(-5).map((o) => `${o.category}: ${o.evidence}`);
    const arrestRec = {
      arrestId: `arr_${now}_${crypto.randomUUID().slice(0, 5)}`,
      playerId: player.id,
      playerName: player.name,
      officerId: officer.id,
      officerName: officer.name,
      wantedLevelAtArrest: player.wantedLevel,
      finePaid: totalFine,
      offences: offencesSummary,
      detentionMs: CONFIG.arrestDetentionMs,
      timestamp: now
    };
    this.ledger.arrests.push(arrestRec);

    player.lastArrestSummary = arrestRec;

    // Release all pursuing police back to patrol
    for (const u of this.npcs) {
      if (u.roleType === 'police' && u.targetPlayerId === player.id) {
        u.targetPlayerId = null;
        u.sirensActive = false;
        u.aiState = POLICE_STATES.RETURNING_TO_PATROL;
        u.waitUntil = now + 1800;
      }
    }

    this.broadcast({
      type: 'arrest_state',
      arrested: true,
      id: player.id,
      playerName: player.name,
      officerName: officer.name,
      detentionMs: CONFIG.arrestDetentionMs,
      finePaid: totalFine,
      walletYen: player.walletYen,
      offences: offencesSummary,
      message: 'YOU HAVE BEEN ARRESTED.',
      timestamp: now
    });
  }

  steerEntityToward(npc, tx, ty, speedUnits, dtSec, now) {
    const dx = tx - npc.x;
    const dy = ty - npc.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      npc.moving = false;
      return d;
    }

    const ux = dx / d;
    const uy = dy / d;
    const step = Math.min(d, speedUnits * dtSec);
    let candX = npc.x + ux * step;
    let candY = npc.y + uy * step;

    // Avoid building AABBs & recover cleanly if blocked
    const resolved = WorldData.resolveCollisions(candX, candY, 18);
    if (Math.hypot(resolved.x - npc.x, resolved.y - npc.y) < step * 0.3) {
      // Slide perpendicularly around obstacle
      const perpX = npc.x + (-uy) * step * (npc.id.charCodeAt(npc.id.length - 1) % 2 === 0 ? 1 : -1);
      const perpY = npc.y + ux * step * (npc.id.charCodeAt(npc.id.length - 1) % 2 === 0 ? 1 : -1);
      const alt = WorldData.resolveCollisions(perpX, perpY, 18);
      npc.x = alt.x;
      npc.y = alt.y;
      npc.stuckTicks = (npc.stuckTicks || 0) + 1;
      if (npc.stuckTicks > 14 && npc.patrol && npc.patrol.length > 0) {
        npc.stuckTicks = 0;
        const wp = npc.patrol[npc.patrolIndex % npc.patrol.length];
        npc.x = wp.x;
        npc.y = wp.y;
      }
    } else {
      npc.x = resolved.x;
      npc.y = resolved.y;
      npc.stuckTicks = 0;
    }

    // Avoid stacking on top of other police units
    for (const other of this.npcs) {
      if (other !== npc && other.roleType === 'police') {
        const od = dist(npc.x, npc.y, other.x, other.y);
        if (od > 0.1 && od < 30) {
          npc.x += ((npc.x - other.x) / od) * (30 - od) * 0.4;
          npc.y += ((npc.y - other.y) / od) * (30 - od) * 0.4;
        }
      }
    }

    npc.moving = true;
    npc.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    return d;
  }

  stepPoliceUnit(npc, dtSec, now) {
    // Check if active target disappeared
    if (npc.targetPlayerId && !this.players.has(npc.targetPlayerId)) {
      npc.targetPlayerId = null;
      npc.sirensActive = false;
      npc.aiState = POLICE_STATES.RETURNING_TO_PATROL;
    }

    // State 1 & 2: PATROLLING / OBSERVING — actively scan nearby vehicles with LOS
    if (npc.aiState === POLICE_STATES.PATROLLING || npc.aiState === POLICE_STATES.OBSERVING) {
      for (const [, p] of this.players) {
        if (p.arrested) continue;
        if ((p.wantedLevel || 0) >= 1 && dist(npc.x, npc.y, p.x, p.y) <= CONFIG.policeDetectionRange && hasLineOfSight(npc.x, npc.y, p.x, p.y)) {
          if (p.wantedLevel >= 3) {
            npc.aiState = POLICE_STATES.PURSUING;
            npc.targetPlayerId = p.id;
            npc.sirensActive = true;
            this.broadcastPoliceAlert(npc, p, `POLICE PURSUIT ACTIVE (Wanted Level ${p.wantedLevel})!`, 'pursuit');
          } else if (!p.pullOverOrder && p.vehicle !== 'none') {
            this.assignPoliceResponse(npc, p, 'Outstanding traffic citation', false);
          }
          break;
        }
      }
      if (npc.aiState === POLICE_STATES.RETURNING_TO_PATROL) {
        npc.aiState = POLICE_STATES.PATROLLING;
      }
      return; // Standard patrol movement runs in server.js simInterval loop
    }

    // RETURNING_TO_PATROL -> transition cleanly back onto patrol route
    if (npc.aiState === POLICE_STATES.RETURNING_TO_PATROL) {
      npc.sirensActive = false;
      if (npc.patrol && npc.patrol.length > 0) {
        const wp = npc.patrol[npc.patrolIndex % npc.patrol.length];
        const d = this.steerEntityToward(npc, wp.x, wp.y, npc.speed || 90, dtSec, now);
        if (d < 22) {
          npc.aiState = POLICE_STATES.PATROLLING;
        }
      } else {
        npc.aiState = POLICE_STATES.PATROLLING;
      }
      return;
    }

    // INVESTIGATING_ACCIDENT -> drive to accident scene
    if (npc.aiState === POLICE_STATES.INVESTIGATING_ACCIDENT) {
      const acc = this.activeAccidents.get(npc.targetAccidentId);
      if (!acc) {
        npc.targetAccidentId = null;
        npc.aiState = POLICE_STATES.RETURNING_TO_PATROL;
        return;
      }
      const d = this.steerEntityToward(npc, acc.location.x - 36, acc.location.y - 20, (npc.speed || 100) * 1.35, dtSec, now);
      if (d < 45) {
        npc.moving = false;
      }
      return;
    }

    // APPROACHING_PLAYER / ISSUING_WARNING / PURSUING / ARRESTING
    const target = this.players.get(npc.targetPlayerId);
    if (!target || target.arrested) {
      npc.targetPlayerId = null;
      npc.sirensActive = false;
      npc.aiState = POLICE_STATES.RETURNING_TO_PATROL;
      return;
    }

    const chaseSpeed = npc.vehicle === 'police_car' ? 385 : npc.vehicle === 'police_bike' ? 360 : 195;
    const d = this.steerEntityToward(npc, target.x, target.y, chaseSpeed, dtSec, now);

    if (npc.aiState === POLICE_STATES.ISSUING_WARNING && d < 88 && (target.speedKmh || 0) < 5) {
      this.resolvePullOverStop(npc, target, now);
      return;
    }

    if (npc.aiState === POLICE_STATES.PURSUING) {
      if (dist(npc.x, npc.y, target.x, target.y) <= CONFIG.policePursuitSightRange && hasLineOfSight(npc.x, npc.y, target.x, target.y)) {
        target.lastPursuitSightAt = now;
      }
      // Apprehend if within arrest range and player is stopped/slow (< 10 km/h) OR boxed in (< 42 units)
      if (d < 52 && ((target.speedKmh || 0) < 12 || (target.vehicleDamage && target.vehicleDamage.immobilized))) {
        npc.aiState = POLICE_STATES.ARRESTING;
        this.initiateArrest(npc, target, now);
      } else if ((target.wantedPoints || 0) === 0 && !target.pullOverOrder) {
        npc.targetPlayerId = null;
        npc.sirensActive = false;
        npc.aiState = POLICE_STATES.RETURNING_TO_PATROL;
      }
    }
  }

  stepAmbulanceUnit(amb, dtSec, now) {
    const acc = this.activeAccidents.get(amb.targetAccidentId);
    if (!acc) {
      amb.targetAccidentId = null;
      amb.sirensActive = false;
      amb.aiState = 'AMBIENT';
      return;
    }
    const d = this.steerEntityToward(amb, acc.location.x + 36, acc.location.y + 20, 290, dtSec, now);
    if (d < 48) {
      amb.moving = false;
    }
  }

  repairPlayerVehicle(player) {
    if (!player) return false;
    const spec = getVehicleSpec(player.vehicle || 'none');
    player.vehicleHealth = spec.maxHealth;
    player.vehicleMaxHealth = spec.maxHealth;
    player.vehicleDamage = damageSummaryFromHealth(spec.maxHealth, spec.maxHealth);
    this.broadcastVehicleDamage(player);
    return true;
  }

  payPlayerFines(player) {
    if (!player || !(player.finesOwed > 0)) return 0;
    const paid = Math.min(player.walletYen ?? 60000, player.finesOwed);
    player.walletYen = (player.walletYen ?? 60000) - paid;
    player.finesOwed -= paid;
    if (player.finesOwed === 0 && (player.wantedLevel || 0) < 3) {
      player.wantedPoints = 0;
      this.syncWantedState(player, 'All fines paid.');
    }
    for (const f of this.ledger.fines) {
      if (f.playerId === player.id) f.paid = true;
    }
    return paid;
  }

  cleanupDisconnectedPlayer(player) {
    if (!player) return;
    for (const npc of this.npcs) {
      if (npc.targetPlayerId === player.id) {
        npc.targetPlayerId = null;
        npc.sirensActive = false;
        npc.aiState = POLICE_STATES.RETURNING_TO_PATROL;
      }
    }
  }
}

module.exports = {
  TrafficSystem,
  POLICE_STATES,
  hasLineOfSight,
  computeWantedLevel,
  getVehicleSpec
};
