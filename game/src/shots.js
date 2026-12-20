// The screenshot scenes behind ?shot=cover|hud|hangar|campaign. Each one starts a real
// sortie, places the pilot and hostiles at composed bearings, then plays the real rules
// forward (lock-on, a missile launch, tracers, explosions) so the frame is what the game
// really renders and the same seed always gives the same frame.

import { STEP } from './config.js';
import { firePlayerGuns, firePlayerMissile, startSortie, stepWorld } from './world.js';

const DEG = Math.PI / 180;

/** Put an entity at a bearing offset and distance from the pilot, at an altitude. */
function placeAtBearing(state, entity, bearingOffsetDeg, distM, altitudeFt) {
  const bearing = (state.pilot.headingDeg + bearingOffsetDeg) * DEG;
  entity.x = state.pilot.x + Math.sin(bearing) * distM;
  entity.y = state.pilot.y - Math.cos(bearing) * distM;
  entity.altitudeFt = altitudeFt;
  return entity;
}

function posePilot(state, pose) {
  Object.assign(state.pilot, pose);
}

function stepSeconds(state, seconds, controls) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) stepWorld(state, controls, STEP);
}

const NEUTRAL = { throttleDelta: 0, pitchInput: 0, rollInput: 0, fireGuns: false, fireMissile: false };

/** Cover: golden-hour carrier strike, banking hero, missile away, ring ahead, compact HUD. */
function stageCover(state) {
  startSortie(state, 5); // Gullhaven carrier, golden hour
  state.time = 12.5;
  posePilot(state, {
    x: 4200, y: 9400, headingDeg: 90, altitudeFt: 4850, speedKt: 342,
    pitchDeg: 5, rollDeg: -34, throttle: 0.78,
  });
  const [lockedEnemy, wingmanEnemy, farEnemy] = state.enemies;
  // Locked raider clear of the sun and clouds, carrier whole on the right-hand sea:
  // neither label sits under the title prompt or behind the HDG panel.
  placeAtBearing(state, lockedEnemy, 17, 1850, 5500);
  lockedEnemy.headingDeg = 250; lockedEnemy.rollDeg = 24;
  placeAtBearing(state, wingmanEnemy, -24, 2400, 5600); // below the title chips, clear of the hero
  wingmanEnemy.headingDeg = 210; wingmanEnemy.rollDeg = -18;
  if (farEnemy) {
    placeAtBearing(state, farEnemy, 72, 3000, 4700);
    farEnemy.headingDeg = 265;
  }
  placeAtBearing(state, state.carrier, 30, 8400, 0); // whole side profile on open sea, clear of island and strip
  state.carrier.headingDeg = 180;
  state.rings = [{
    id: 9001, kind: 'ring', name: 'RING 1',
    x: state.pilot.x + Math.sin(92 * DEG) * 1700,
    y: state.pilot.y - Math.cos(92 * DEG) * 1700,
    altitudeFt: 5120, headingDeg: 92, passed: false, alive: true,
  }];
  state.lock = { targetId: lockedEnemy.id, progress: 1, locked: true };
  firePlayerMissile(state);
  stepSeconds(state, 0.85, NEUTRAL); // straight run: the bank is posed at the end, so the missile arc stays on the lock
  // A second missile away on the same lock: twin smoke arcs stitching hero to lock box.
  state.lock = { targetId: lockedEnemy.id, progress: 1, locked: true };
  firePlayerMissile(state);
  stepSeconds(state, 1.15, NEUTRAL);
  // No stray raider missile streaking in from the frame edge in the composed cover.
  state.enemyMissiles = [];
  posePilot(state, { headingDeg: 90, altitudeFt: 4850, speedKt: 342, pitchDeg: 5, rollDeg: -34, throttle: 0.78 });
  state.lock = { targetId: lockedEnemy.id, progress: 1, locked: true };
  state.score = 48250;
  state.kills = 3;
  state.message = '';
  state.warning = '';
  state.pilot.fuel = state.stats.fuelCapacity * 0.71;
  state.pilot.hull = state.stats.hull * 0.86;
  return 'title';
}

/** Gameplay HUD: storm light over the harbor, full instruments, lock and warning. */
function stageHud(state) {
  startSortie(state, 9); // Brass Shoal carrier, storm light
  state.time = 21.25;
  posePilot(state, {
    x: 2600, y: 5600, headingDeg: 135, altitudeFt: 3850, speedKt: 298,
    pitchDeg: -2, rollDeg: 18, throttle: 0.66,
  });
  const bearings = [[-17, 1600, 4300], [-26, 3000, 5100], [20, 2400, 3650], [28, 3600, 4900]];
  state.enemies.forEach((enemy, i) => {
    const [offset, dist, alt] = bearings[i % bearings.length];
    placeAtBearing(state, enemy, offset, dist, alt);
    enemy.headingDeg = 300 + i * 22;
    enemy.rollDeg = i % 2 ? -26 : 20;
  });
  placeAtBearing(state, state.carrier, 17, 4600, 0);
  state.carrier.headingDeg = 262;
  state.groundTargets = [
    { id: 9101, kind: 'ground', name: 'AA GUN', hp: 60, maxHp: 60, alive: true, scoreValue: 1000, headingDeg: 0, speedKt: 0, rollDeg: 0, fireCooldown: 9, orbitPhase: 0, smokeTimer: 0 },
    { id: 9102, kind: 'ground', name: 'FUEL DEPOT', hp: 95, maxHp: 95, alive: true, scoreValue: 1000, headingDeg: 0, speedKt: 0, rollDeg: 0, fireCooldown: 9, orbitPhase: 0, smokeTimer: 0 },
  ];
  placeAtBearing(state, state.groundTargets[0], -24, 4200, 0); // clear of the strip name pill
  placeAtBearing(state, state.groundTargets[1], 9, 5600, 0);
  state.lock = { targetId: state.enemies[0].id, progress: 1, locked: true };
  state.enemies[0].hp = 38;
  firePlayerGuns(state);
  stepSeconds(state, 0.5, { ...NEUTRAL, rollInput: 0.3 });
  posePilot(state, { headingDeg: 135, altitudeFt: 3850, speedKt: 298, pitchDeg: -2, rollDeg: 18, throttle: 0.66 });
  state.lock = { targetId: state.enemies[0].id, progress: 1, locked: true };
  state.score = 48250;
  state.kills = 3;
  state.sortieTime = 214;
  state.stats.missiles = 5;
  state.gunAmmo = 412;
  state.pilot.fuel = state.stats.fuelCapacity * 0.62;
  state.pilot.hull = state.stats.hull * 0.74;
  state.message = '';
  state.warning = 'WARNING — MISSILE INBOUND';
  state.warningUntil = state.time + 30;
  return 'flight';
}

/** Hangar: 8 of 12 aircraft unlocked, crimson ace selected, loadout fitted. */
function stageHangar(state) {
  startSortie(state, 0);
  state.time = 8.75;
  state.profile = {
    totalScore: 9840, completedSorties: 11, bestScore: 14250,
    medals: { GOLD: 3, SILVER: 4, BRONZE: 2 },
  };
  state.selectedAircraft = 0;
  state.loadout = { weapon: 3, armor: 1, engine: 2 };
  return 'hangar';
}

/** Campaign: 11 of 18 sorties flown, sortie 12 current, airship boss vignette. */
function stageCampaign(state) {
  startSortie(state, 11);
  state.time = 16.4;
  state.profile = {
    totalScore: 68420, completedSorties: 11, bestScore: 22150,
    medals: { GOLD: 5, SILVER: 4, BRONZE: 2 },
  };
  state.selectedSortie = 11;
  state.selectedAircraft = 0;
  state.loadout = { weapon: 3, armor: 1, engine: 2 }; // same fit as the hangar frame
  return 'campaign';
}

/** Set `state` to the named scene and return the screen main.js should draw. */
export function stageShot(name, state) {
  if (name === 'hud') return stageHud(state);
  if (name === 'hangar') return stageHangar(state);
  if (name === 'campaign') return stageCampaign(state);
  return stageCover(state);
}
