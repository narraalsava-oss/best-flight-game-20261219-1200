// The living archipelago: sortie spawning, enemy patrols, lock-on and missiles, ground
// targets, the carrier and the raider airship, ring courses, the escort mail plane, scoring
// and mission goals. Pure simulation with a seeded random stream — no DOM, so the same code
// runs in the browser, in the staged screenshots and in a headless Node check.

import { COMBAT } from './config.js';
import { createRandom, randomRange } from './random.js';
import { effectiveStats } from './aircraft.js';
import { ISLANDS, SORTIES, medalForScore } from './missions.js';
import {
  bearingDeg, clamp, createPilotState, distanceM, judgeTouchdown, stepFlightModel, wrapAngleDeg,
} from './flight-model.js';

const DEG = Math.PI / 180;
let nextEntityId = 1;

function makeEntity(kind, name, x, y, altitudeFt, hp, scoreValue) {
  return {
    id: nextEntityId++, kind, name, x, y, altitudeFt,
    headingDeg: 0, speedKt: 0, rollDeg: 0,
    hp, maxHp: hp, alive: true, scoreValue,
    fireCooldown: 0, orbitPhase: 0, smokeTimer: 0,
  };
}

export function createWorld(seed) {
  const random = createRandom(seed);
  const state = {
    seed,
    random,
    time: 0,
    profile: { totalScore: 0, completedSorties: 0, medals: { GOLD: 0, SILVER: 0, BRONZE: 0 }, bestScore: 0 },
    selectedAircraft: 0,
    loadout: { weapon: 0, armor: 1, engine: 0 },
    selectedSortie: 0,
    sortieIndex: 0,
    weather: 'golden',
    stats: effectiveStats(0, { weapon: 0, armor: 1, engine: 0 }),
    pilot: null,
    enemies: [], groundTargets: [], rings: [],
    carrier: null, airship: null, ally: null,
    missiles: [], enemyMissiles: [], tracers: [], particles: [],
    lock: { targetId: null, progress: 0, locked: false },
    score: 0, kills: 0, ringsFlown: 0, sortieTime: 0,
    phase: 'combat', // combat -> return (land to finish) -> done | failed
    message: '', messageUntil: 0,
    warning: '', warningUntil: 0,
    gunCooldown: 0, missileCooldown: 0, gunAmmo: 480,
    result: null,
    decor: buildArchipelagoDecor(random),
    runway: runwayForIsland(0),
  };
  state.pilot = createPilotState(state.stats);
  startSortie(state, 0);
  return state;
}

/** Seeded scenery: cloud banks over the sea, stars, sun glitter and harbor houses. */
function buildArchipelagoDecor(random) {
  const clouds = [];
  for (let i = 0; i < 52; i++) {
    clouds.push({
      x: randomRange(random, 0, 16000), y: randomRange(random, 0, 16000),
      altitudeFt: randomRange(random, 3200, 7600), scale: randomRange(random, 0.7, 1.9),
      puffs: 5 + Math.floor(random() * 4), seed: random() * 100,
    });
  }
  const stars = [];
  for (let i = 0; i < 170; i++) stars.push({ x: random(), y: random() * 0.62, size: randomRange(random, 0.7, 2.1), twinkle: random() * 6.28 });
  const glitter = [];
  for (let i = 0; i < 130; i++) glitter.push({ x: randomRange(random, 0, 16000), y: randomRange(random, 0, 16000), phase: random() * 6.28 });
  const houses = ISLANDS.map((island, islandIndex) => {
    const list = [];
    if (!island.harbor) return list;
    for (let i = 0; i < 16; i++) {
      const angle = random() * Math.PI * 2;
      const dist = island.radius * randomRange(random, 0.34, 0.72);
      list.push({
        x: island.x + Math.cos(angle) * dist, y: island.y + Math.sin(angle) * dist * 0.8,
        w: randomRange(random, 26, 54), h: randomRange(random, 18, 40), lit: random() > 0.35, islandIndex,
      });
    }
    return list;
  });
  return { clouds, stars, glitter, houses };
}

export function runwayForIsland(islandIndex) {
  const island = ISLANDS[islandIndex];
  return {
    islandIndex, x: island.x, y: island.y + island.radius * 0.18,
    headingDeg: island.runwayHeading, lengthM: 900, name: `${island.name} STRIP`,
  };
}

/** Spawn a sortie: pilot climbing out of Ember Cay, hostiles around the target island. */
export function startSortie(state, sortieIndex) {
  const sortie = SORTIES[sortieIndex];
  const island = ISLANDS[sortie.islandIndex];
  state.sortieIndex = sortieIndex;
  state.selectedSortie = sortieIndex;
  state.weather = sortie.weather;
  state.stats = effectiveStats(state.selectedAircraft, state.loadout);
  state.pilot = createPilotState(state.stats);
  state.pilot.headingDeg = bearingDeg(state.pilot.x, state.pilot.y, island.x, island.y);
  state.enemies = []; state.groundTargets = []; state.rings = [];
  state.carrier = null; state.airship = null; state.ally = null;
  state.missiles = []; state.enemyMissiles = []; state.tracers = []; state.particles = [];
  state.lock = { targetId: null, progress: 0, locked: false };
  state.score = 0; state.kills = 0; state.ringsFlown = 0; state.sortieTime = 0;
  state.phase = 'combat'; state.result = null;
  state.gunAmmo = 360 + state.stats.fire * 30;
  state.runway = runwayForIsland(0);
  const random = state.random;

  for (let i = 0; i < sortie.enemies; i++) {
    const angle = (i / Math.max(1, sortie.enemies)) * Math.PI * 2 + randomRange(random, -0.4, 0.4);
    const enemy = makeEntity('enemy', `RAIDER ${i + 1}`,
      island.x + Math.cos(angle) * randomRange(random, 900, 1900),
      island.y + Math.sin(angle) * randomRange(random, 900, 1900),
      randomRange(random, 2600, 5200), 70, 1500);
    enemy.speedKt = randomRange(random, 190, 250);
    enemy.headingDeg = randomRange(random, 0, 360);
    enemy.orbitPhase = random() * Math.PI * 2;
    enemy.fireCooldown = randomRange(random, 1.5, 4);
    state.enemies.push(enemy);
  }

  if (sortie.kind === 'carrier') {
    state.carrier = makeEntity('carrier', 'RAIDER CARRIER', island.x + 1500, island.y + 1150, 0, 340, 6000);
    state.carrier.headingDeg = 250; state.carrier.speedKt = 28;
  }
  if (sortie.kind === 'boss') {
    state.airship = makeEntity('airship', 'RAIDER AIRSHIP', island.x, island.y - 600, 4200, 560, 8000);
    state.airship.headingDeg = 90; state.airship.speedKt = 62;
  }
  if (sortie.kind === 'strike') {
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2 + 0.5;
      const target = makeEntity(i % 2 ? 'ground' : 'ground', i % 2 ? 'AA GUN' : 'FUEL DEPOT',
        island.x + Math.cos(angle) * island.radius * 0.52,
        island.y + Math.sin(angle) * island.radius * 0.42, 0, i % 2 ? 60 : 95, 1000);
      state.groundTargets.push(target);
    }
  }
  if (sortie.kind === 'rings') {
    let x = state.pilot.x; let y = state.pilot.y;
    let heading = state.pilot.headingDeg;
    for (let i = 0; i < 8; i++) {
      heading += [0, -24, 18, 30, -28, 12, -16, 0][i];
      x += Math.sin(heading * DEG) * 1500;
      y -= Math.cos(heading * DEG) * 1500;
      state.rings.push({
        id: nextEntityId++, kind: 'ring', name: `RING ${i + 1}`, x, y,
        altitudeFt: 2200 + (i % 3) * 900, headingDeg: heading, passed: false, alive: true,
      });
    }
  }
  if (sortie.kind === 'escort') {
    const ally = makeEntity('ally', 'MAIL PLANE', state.pilot.x + 500, state.pilot.y - 700, 3000, 150, 0);
    ally.speedKt = 165;
    ally.headingDeg = bearingDeg(ally.x, ally.y, island.x, island.y);
    ally.destination = { x: island.x, y: island.y };
    state.ally = ally;
  }
  setMessage(state, `SORTIE ${sortieIndex + 1} — ${sortie.goal}`, 4);
  return state;
}

export function setMessage(state, text, seconds) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

export function setWarning(state, text, seconds) {
  state.warning = text;
  state.warningUntil = state.time + seconds;
}

/** Every hostile the lock and guns can engage, big ships included. */
export function hostileTargets(state) {
  const list = state.enemies.filter((e) => e.alive);
  list.push(...state.groundTargets.filter((e) => e.alive));
  if (state.carrier && state.carrier.alive) list.push(state.carrier);
  if (state.airship && state.airship.alive) list.push(state.airship);
  return list;
}

export function findTargetById(state, id) {
  return hostileTargets(state).find((t) => t.id === id) || null;
}

/** The objective line the HUD banner shows for the current phase. */
export function currentObjectiveText(state) {
  const sortie = SORTIES[state.sortieIndex];
  if (state.phase === 'return') return 'OBJECTIVE COMPLETE — RETURN & LAND';
  if (state.phase === 'done') return 'SORTIE COMPLETE';
  if (state.phase === 'failed') return 'SORTIE FAILED';
  if (sortie.kind === 'rings') return `FLY THE RING COURSE  ${state.ringsFlown}/8 RINGS`;
  if (sortie.kind === 'escort' && state.ally) return `ESCORT THE MAIL PLANE  HULL ${Math.max(0, Math.ceil(state.ally.hp / state.ally.maxHp * 100))}%`;
  const left = hostileTargets(state).length;
  return `${sortie.goal}  ·  ${left} TARGET${left === 1 ? '' : 'S'} LEFT`;
}

/** Advance the whole sortie one fixed step under the pilot's controls. */
export function stepWorld(state, controls, dt) {
  state.time += dt;
  if (state.phase === 'done' || state.phase === 'failed') {
    stepParticles(state, dt);
    return;
  }
  state.sortieTime += dt;
  const pilot = state.pilot;

  if (!pilot.landed) {
    const flightEvents = stepFlightModel(pilot, state.stats, controls, dt);
    if (flightEvents.stalled) setWarning(state, 'STALL — NOSE DOWN, GAIN SPEED', 1.6);
    if (flightEvents.fuelEmpty) setWarning(state, 'FUEL EMPTY — GLIDE HOME', 3);
    checkGroundContact(state);
  }

  stepEnemies(state, dt);
  stepAlly(state, dt);
  stepShips(state, dt);
  stepLockOn(state, dt);
  state.gunCooldown = Math.max(0, state.gunCooldown - dt);
  state.missileCooldown = Math.max(0, state.missileCooldown - dt);
  if (controls.fireGuns && !pilot.landed) firePlayerGuns(state);
  if (controls.fireMissile && !pilot.landed) firePlayerMissile(state);
  stepMissiles(state, dt);
  stepEnemyMissiles(state, dt);
  stepTracers(state, dt);
  stepParticles(state, dt);
  checkRings(state);
  checkMissionProgress(state);
}

function checkGroundContact(state) {
  const pilot = state.pilot;
  if (pilot.altitudeFt > 90 || pilot.verticalSpeedFtPerSec > 6) return;
  const runway = state.runway;
  const distToRunway = distanceM(pilot.x, pilot.y, runway.x, runway.y);
  const overIsland = ISLANDS.some((island) => distanceM(pilot.x, pilot.y, island.x, island.y) < island.radius * 0.92);
  if (pilot.altitudeFt > 6) return;
  if (distToRunway < runway.lengthM * 0.62) {
    const verdict = judgeTouchdown(pilot, runway);
    if (verdict.landed) {
      pilot.landed = true;
      pilot.altitudeFt = 0;
      pilot.speedKt = 0;
      state.score += 1000;
      if (state.phase === 'return') finishSortie(state, true, 'CLEAN LANDING — SORTIE COMPLETE');
      else {
        pilot.fuel = state.stats.fuelCapacity;
        pilot.hull = state.stats.hull;
        setMessage(state, 'LANDED — REFUELED & REPAIRED · ENTER TO TAKE OFF', 5);
      }
    } else {
      crashPilot(state, verdict.reason);
    }
  } else if (overIsland) {
    crashPilot(state, 'CRASHED INTO THE ISLAND');
  } else if (pilot.speedKt > 130 || pilot.verticalSpeedFtPerSec < -30) {
    crashPilot(state, 'DITCHED HARD IN THE SEA');
  } else {
    crashPilot(state, 'DITCHED IN THE SEA — RESCUE BOAT SENT');
  }
}

export function crashPilot(state, reason) {
  state.pilot.crashed = true;
  state.pilot.hull = 0;
  spawnExplosion(state, state.pilot.x, state.pilot.y, Math.max(60, state.pilot.altitudeFt), 42);
  finishSortie(state, false, reason);
}

/** Take off again after a refuel landing, back into the same sortie. */
export function takeOffFromRunway(state) {
  const pilot = state.pilot;
  if (!pilot.landed || state.phase === 'done' || state.phase === 'failed') return false;
  pilot.landed = false;
  pilot.altitudeFt = 420;
  pilot.speedKt = 175;
  pilot.throttle = 0.85;
  pilot.pitchDeg = 9;
  pilot.headingDeg = state.runway.headingDeg;
  setMessage(state, 'AIRBORNE — BACK TO THE FIGHT', 2.5);
  return true;
}

function stepEnemies(state, dt) {
  const pilot = state.pilot;
  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    // Raiders orbit their island, then turn in on the pilot (or the mail plane) when close.
    const prey = state.ally && state.ally.alive && distanceM(enemy.x, enemy.y, state.ally.x, state.ally.y) < 2600
      ? state.ally : pilot;
    const distToPrey = distanceM(enemy.x, enemy.y, prey.x, prey.y);
    enemy.orbitPhase += dt * 0.22;
    let desiredHeading;
    if (distToPrey < 3200 && !pilot.landed) {
      desiredHeading = bearingDeg(enemy.x, enemy.y, prey.x, prey.y);
    } else {
      const island = ISLANDS[SORTIES[state.sortieIndex].islandIndex];
      desiredHeading = bearingDeg(enemy.x, enemy.y,
        island.x + Math.cos(enemy.orbitPhase) * 1500, island.y + Math.sin(enemy.orbitPhase) * 1500);
    }
    const turn = clamp(wrapAngleDeg(desiredHeading - enemy.headingDeg), -34 * dt, 34 * dt);
    enemy.headingDeg = (enemy.headingDeg + turn + 360) % 360;
    enemy.rollDeg = clamp(turn / Math.max(dt, 0.001) * 1.6, -52, 52);
    const speedMps = enemy.speedKt * 0.514444;
    enemy.x += Math.sin(enemy.headingDeg * DEG) * speedMps * dt;
    enemy.y -= Math.cos(enemy.headingDeg * DEG) * speedMps * dt;
    const preyAlt = prey === pilot ? pilot.altitudeFt : prey.altitudeFt;
    enemy.altitudeFt += clamp(preyAlt - enemy.altitudeFt, -260 * dt, 260 * dt);

    enemy.fireCooldown -= dt;
    if (!pilot.landed && distToPrey < COMBAT.enemyFireRangeM && enemy.fireCooldown <= 0) {
      enemy.fireCooldown = randomRange(state.random, 0.55, 1.15);
      const aimedAtAlly = prey === state.ally;
      state.tracers.push({
        fromX: enemy.x, fromY: enemy.y, fromAltFt: enemy.altitudeFt,
        toX: prey.x, toY: prey.y, toAltFt: preyAlt, life: 0.16, hostile: true,
      });
      if (state.random() < 0.62) {
        if (aimedAtAlly) damageAlly(state, 4.5);
        else damagePilot(state, COMBAT.enemyDamagePerSec * 0.8);
      }
    }
    // Occasional raider missile: the WARNING banner, dodgeable with a hard bank.
    if (!pilot.landed && distToPrey > 900 && distToPrey < 2400 && state.random() < dt * 0.045) {
      state.enemyMissiles.push({
        x: enemy.x, y: enemy.y, altitudeFt: enemy.altitudeFt,
        headingDeg: bearingDeg(enemy.x, enemy.y, pilot.x, pilot.y), life: 7, trail: [],
      });
      setWarning(state, 'WARNING — MISSILE INBOUND · BANK HARD', 2.6);
    }
    if (enemy.hp < enemy.maxHp * 0.45) {
      enemy.smokeTimer -= dt;
      if (enemy.smokeTimer <= 0) {
        enemy.smokeTimer = 0.05;
        state.particles.push({
          kind: 'smoke', x: enemy.x, y: enemy.y, altitudeFt: enemy.altitudeFt,
          vx: 0, vy: 0, vz: 26, life: 1.1, maxLife: 1.1, size: 16,
        });
      }
    }
  }
}

function stepAlly(state, dt) {
  const ally = state.ally;
  if (!ally || !ally.alive) return;
  const desired = bearingDeg(ally.x, ally.y, ally.destination.x, ally.destination.y);
  ally.headingDeg = (ally.headingDeg + clamp(wrapAngleDeg(desired - ally.headingDeg), -16 * dt, 16 * dt) + 360) % 360;
  ally.rollDeg = clamp(wrapAngleDeg(desired - ally.headingDeg) * 1.4, -34, 34);
  const speedMps = ally.speedKt * 0.514444;
  ally.x += Math.sin(ally.headingDeg * DEG) * speedMps * dt;
  ally.y -= Math.cos(ally.headingDeg * DEG) * speedMps * dt;
}

function stepShips(state, dt) {
  const pilot = state.pilot;
  if (state.carrier && state.carrier.alive) {
    const carrier = state.carrier;
    const speedMps = carrier.speedKt * 0.514444;
    carrier.x += Math.sin(carrier.headingDeg * DEG) * speedMps * dt;
    carrier.y -= Math.cos(carrier.headingDeg * DEG) * speedMps * dt;
    antiAircraftFire(state, carrier, 1700, 2.6, dt);
  }
  if (state.airship && state.airship.alive) {
    const airship = state.airship;
    const island = ISLANDS[SORTIES[state.sortieIndex].islandIndex];
    airship.orbitPhase += dt * 0.05;
    const desired = bearingDeg(airship.x, airship.y,
      island.x + Math.cos(airship.orbitPhase) * 1700, island.y + Math.sin(airship.orbitPhase) * 1700);
    airship.headingDeg = (airship.headingDeg + clamp(wrapAngleDeg(desired - airship.headingDeg), -7 * dt, 7 * dt) + 360) % 360;
    const speedMps = airship.speedKt * 0.514444;
    airship.x += Math.sin(airship.headingDeg * DEG) * speedMps * dt;
    airship.y -= Math.cos(airship.headingDeg * DEG) * speedMps * dt;
    antiAircraftFire(state, airship, 1500, 3.4, dt);
  }
  for (const target of state.groundTargets) {
    if (target.alive && target.name === 'AA GUN') antiAircraftFire(state, target, 1250, 2.0, dt);
  }
  void pilot;
}

/** Flak from a ship or AA gun: tracer bursts that punish low, slow, straight flying. */
function antiAircraftFire(state, source, rangeM, damage, dt) {
  const pilot = state.pilot;
  if (pilot.landed) return;
  source.fireCooldown -= dt;
  const dist = distanceM(source.x, source.y, pilot.x, pilot.y);
  if (dist > rangeM || source.fireCooldown > 0) return;
  source.fireCooldown = randomRange(state.random, 0.7, 1.3);
  state.tracers.push({
    fromX: source.x, fromY: source.y, fromAltFt: source.altitudeFt + 120,
    toX: pilot.x, toY: pilot.y, toAltFt: pilot.altitudeFt, life: 0.2, hostile: true,
  });
  const dodgeFactor = Math.abs(pilot.rollDeg) > 38 ? 0.35 : 1;
  if (state.random() < 0.5 * dodgeFactor) damagePilot(state, damage);
}

export function damagePilot(state, amount) {
  const pilot = state.pilot;
  if (pilot.crashed) return;
  pilot.hull = Math.max(0, pilot.hull - amount * (10 / (state.stats.armor + 4)));
  if (pilot.hull <= 0) crashPilot(state, 'SHOT DOWN OVER THE ARCHIPELAGO');
  else if (pilot.hull < state.stats.hull * 0.3) setWarning(state, 'HULL CRITICAL — LAND AND REPAIR', 2);
}

function damageAlly(state, amount) {
  const ally = state.ally;
  if (!ally || !ally.alive) return;
  ally.hp = Math.max(0, ally.hp - amount);
  if (ally.hp <= 0) {
    ally.alive = false;
    spawnExplosion(state, ally.x, ally.y, ally.altitudeFt, 36);
    finishSortie(state, false, 'THE MAIL PLANE WENT DOWN');
  }
}

/** Lock-on: keep a hostile inside the nose cone and the box turns from green to red. */
function stepLockOn(state, dt) {
  const pilot = state.pilot;
  let best = null;
  let bestScore = Infinity;
  for (const target of hostileTargets(state)) {
    const dist = distanceM(pilot.x, pilot.y, target.x, target.y);
    if (dist > COMBAT.lockRangeM) continue;
    const bearing = bearingDeg(pilot.x, pilot.y, target.x, target.y);
    const offNose = Math.abs(wrapAngleDeg(bearing - pilot.headingDeg));
    if (offNose > COMBAT.lockConeDeg) continue;
    const score = offNose * 60 + dist;
    if (score < bestScore) { bestScore = score; best = target; }
  }
  if (!best) {
    state.lock = { targetId: null, progress: 0, locked: false };
    return;
  }
  if (state.lock.targetId !== best.id) state.lock = { targetId: best.id, progress: 0, locked: false };
  state.lock.progress = Math.min(1, state.lock.progress + dt / COMBAT.lockSeconds);
  state.lock.locked = state.lock.progress >= 1;
}

export function firePlayerMissile(state) {
  const pilot = state.pilot;
  if (state.missileCooldown > 0 || state.stats.missiles <= 0) return false;
  const target = state.lock.locked ? findTargetById(state, state.lock.targetId) : null;
  if (!target) {
    setMessage(state, 'NO LOCK — HOLD A TARGET IN THE CONE', 1.6);
    state.missileCooldown = 0.35;
    return false;
  }
  state.stats.missiles -= 1;
  state.missileCooldown = 0.8;
  state.missiles.push({
    x: pilot.x, y: pilot.y, altitudeFt: pilot.altitudeFt,
    headingDeg: pilot.headingDeg, targetId: target.id, life: 9, trail: [],
  });
  setMessage(state, `MISSILE AWAY — ${target.name}`, 1.8);
  return true;
}

export function firePlayerGuns(state) {
  const pilot = state.pilot;
  if (state.gunCooldown > 0 || state.gunAmmo <= 0) return false;
  state.gunCooldown = 1 / COMBAT.gunRoundsPerSec;
  state.gunAmmo -= 1;
  let best = null;
  let bestScore = Infinity;
  for (const target of hostileTargets(state)) {
    const dist = distanceM(pilot.x, pilot.y, target.x, target.y);
    if (dist > COMBAT.gunRangeM) continue;
    const offNose = Math.abs(wrapAngleDeg(bearingDeg(pilot.x, pilot.y, target.x, target.y) - pilot.headingDeg));
    if (offNose > 15) continue;
    const altGap = Math.abs(target.altitudeFt - pilot.altitudeFt);
    if (target.kind === 'enemy' && altGap > 1400) continue;
    const score = offNose * 80 + dist;
    if (score < bestScore) { bestScore = score; best = target; }
  }
  const endX = best ? best.x : pilot.x + Math.sin(pilot.headingDeg * DEG) * 1200;
  const endY = best ? best.y : pilot.y - Math.cos(pilot.headingDeg * DEG) * 1200;
  state.tracers.push({
    fromX: pilot.x, fromY: pilot.y, fromAltFt: pilot.altitudeFt,
    toX: endX, toY: endY, toAltFt: best ? best.altitudeFt : pilot.altitudeFt,
    life: 0.13, hostile: false,
  });
  if (best && state.random() < 0.72) {
    damageTarget(state, best, COMBAT.gunDamagePerHit * (state.stats.fire / 8));
  }
  return true;
}

export function damageTarget(state, target, amount) {
  if (!target.alive) return;
  target.hp -= amount;
  if (target.hp > 0) return;
  target.alive = false;
  state.kills += 1;
  state.score += target.scoreValue;
  spawnExplosion(state, target.x, target.y, Math.max(80, target.altitudeFt), target.kind === 'enemy' ? 30 : 52);
  setMessage(state, `${target.name} DESTROYED  +${target.scoreValue.toLocaleString('en-US')}`, 2.6);
  if (state.lock.targetId === target.id) state.lock = { targetId: null, progress: 0, locked: false };
}

function stepMissiles(state, dt) {
  for (const missile of state.missiles) {
    missile.life -= dt;
    const target = findTargetById(state, missile.targetId);
    if (target) {
      const desired = bearingDeg(missile.x, missile.y, target.x, target.y);
      missile.headingDeg = (missile.headingDeg + clamp(wrapAngleDeg(desired - missile.headingDeg), -95 * dt, 95 * dt) + 360) % 360;
      missile.altitudeFt += clamp(target.altitudeFt - missile.altitudeFt, -900 * dt, 900 * dt);
      if (distanceM(missile.x, missile.y, target.x, target.y) < 130
        && Math.abs(missile.altitudeFt - target.altitudeFt) < 700) {
        damageTarget(state, target, COMBAT.missileDamage * (state.stats.fire / 8));
        missile.life = 0;
      }
    }
    missile.x += Math.sin(missile.headingDeg * DEG) * COMBAT.missileSpeedMps * dt;
    missile.y -= Math.cos(missile.headingDeg * DEG) * COMBAT.missileSpeedMps * dt;
    missile.trail.push({ x: missile.x, y: missile.y, altitudeFt: missile.altitudeFt });
    if (missile.trail.length > 96) missile.trail.shift();
  }
  state.missiles = state.missiles.filter((m) => m.life > 0);
}

function stepEnemyMissiles(state, dt) {
  const pilot = state.pilot;
  for (const missile of state.enemyMissiles) {
    missile.life -= dt;
    const desired = bearingDeg(missile.x, missile.y, pilot.x, pilot.y);
    const turnLimit = Math.abs(pilot.rollDeg) > 42 ? 34 : 68; // a hard bank shakes the seeker
    missile.headingDeg = (missile.headingDeg + clamp(wrapAngleDeg(desired - missile.headingDeg), -turnLimit * dt, turnLimit * dt) + 360) % 360;
    missile.altitudeFt += clamp(pilot.altitudeFt - missile.altitudeFt, -800 * dt, 800 * dt);
    missile.x += Math.sin(missile.headingDeg * DEG) * 300 * dt;
    missile.y -= Math.cos(missile.headingDeg * DEG) * 300 * dt;
    missile.trail.push({ x: missile.x, y: missile.y, altitudeFt: missile.altitudeFt });
    if (missile.trail.length > 72) missile.trail.shift();
    if (distanceM(missile.x, missile.y, pilot.x, pilot.y) < 95) {
      missile.life = 0;
      spawnExplosion(state, pilot.x, pilot.y, pilot.altitudeFt, 20);
      damagePilot(state, 13);
      setWarning(state, 'MISSILE HIT — HULL DAMAGED', 2.2);
    }
  }
  state.enemyMissiles = state.enemyMissiles.filter((m) => m.life > 0);
}

function stepTracers(state, dt) {
  for (const tracer of state.tracers) tracer.life -= dt;
  state.tracers = state.tracers.filter((t) => t.life > 0);
}

export function spawnExplosion(state, x, y, altitudeFt, count) {
  for (let i = 0; i < count; i++) {
    const angle = state.random() * Math.PI * 2;
    const speed = randomRange(state.random, 24, 130);
    state.particles.push({
      kind: i % 3 === 0 ? 'smoke' : 'fire',
      x, y, altitudeFt,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      vz: randomRange(state.random, -30, 90),
      life: randomRange(state.random, 0.5, 1.6), maxLife: 1.6,
      size: randomRange(state.random, 10, 30),
    });
  }
}

function stepParticles(state, dt) {
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.altitudeFt += particle.vz * dt;
    particle.vz -= 22 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0).slice(-420);
}

function checkRings(state) {
  const pilot = state.pilot;
  const next = state.rings.find((ring) => !ring.passed);
  if (!next || pilot.landed) return;
  const dist = distanceM(pilot.x, pilot.y, next.x, next.y);
  if (dist < 260 && Math.abs(pilot.altitudeFt - next.altitudeFt) < 620) {
    next.passed = true;
    state.ringsFlown += 1;
    state.score += 800;
    setMessage(state, `RING ${state.ringsFlown}/8  +800`, 2);
  }
}

function checkMissionProgress(state) {
  if (state.phase !== 'combat') return;
  const sortie = SORTIES[state.sortieIndex];
  let complete = false;
  if (sortie.kind === 'patrol' || sortie.kind === 'strike') complete = hostileTargets(state).length === 0;
  else if (sortie.kind === 'carrier') complete = Boolean(state.carrier && !state.carrier.alive);
  else if (sortie.kind === 'boss') complete = Boolean(state.airship && !state.airship.alive);
  else if (sortie.kind === 'rings') complete = state.ringsFlown >= 8;
  else if (sortie.kind === 'escort' && state.ally && state.ally.alive) {
    complete = distanceM(state.ally.x, state.ally.y, state.ally.destination.x, state.ally.destination.y) < 700;
  }
  if (complete) {
    state.phase = 'return';
    state.score += 2000;
    setMessage(state, 'OBJECTIVE COMPLETE — RETURN TO EMBER CAY & LAND', 5);
  }
}

function finishSortie(state, success, reason) {
  if (state.phase === 'done' || state.phase === 'failed') return;
  const sortie = SORTIES[state.sortieIndex];
  let bonus = 0;
  if (success) {
    bonus = Math.round(state.pilot.hull * 12 + state.pilot.fuel * 18 + Math.max(0, 900 - state.sortieTime) * 2);
    state.score += bonus;
  }
  const medal = success ? medalForScore(state.score, sortie.parScore) : 'NONE';
  state.phase = success ? 'done' : 'failed';
  state.result = {
    success, reason, score: state.score, bonus, medal,
    kills: state.kills, ringsFlown: state.ringsFlown, timeSec: state.sortieTime,
    sortieIndex: state.sortieIndex,
  };
  if (success) {
    state.profile.totalScore += state.score;
    state.profile.bestScore = Math.max(state.profile.bestScore, state.score);
    if (medal !== 'NONE') state.profile.medals[medal] += 1;
    state.profile.completedSorties = Math.max(state.profile.completedSorties, state.sortieIndex + 1);
  }
}
