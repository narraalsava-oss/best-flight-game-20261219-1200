// The flight model: throttle, pitch and roll discipline. Speed is bought with throttle and
// spent in climbs and hard turns; fly too slow and the wing stalls, nose dropping until speed
// returns. Fuel burns with throttle, so every sortie is a decision about when to come home.

import { FLIGHT, WORLD_SIZE } from './config.js';

const DEG = Math.PI / 180;

/** A fresh pilot state on the runway heading of the home island, ready to climb out. */
export function createPilotState(stats) {
  return {
    x: 3200, y: 12400,
    headingDeg: 90,
    altitudeFt: 2400,
    speedKt: 210,
    pitchDeg: 4,
    rollDeg: 0,
    throttle: 0.62,
    fuel: stats.fuelCapacity,
    hull: stats.hull,
    stalled: false,
    landed: false,
    crashed: false,
    crashReason: '',
    verticalSpeedFtPerSec: 0,
  };
}

/** Wrap an angle difference into -180..180 degrees. */
export function wrapAngleDeg(angle) {
  let wrapped = angle % 360;
  if (wrapped > 180) wrapped -= 360;
  if (wrapped < -180) wrapped += 360;
  return wrapped;
}

/** Bearing from one map point to another, in compass degrees (0 north, 90 east). */
export function bearingDeg(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = fromY - toY; // map y grows southward, compass north is -y
  return (Math.atan2(dx, dy) / DEG + 360) % 360;
}

export function distanceM(fromX, fromY, toX, toY) {
  return Math.hypot(toX - fromX, toY - fromY);
}

/**
 * Advance the pilot one fixed step. `controls` is { throttleDelta, pitchInput, rollInput }
 * each in -1..1. Returns events the world reacts to: stalled, fuelEmpty, hitSea.
 */
export function stepFlightModel(pilot, stats, controls, dt) {
  const events = { stalled: false, fuelEmpty: false, hitSea: false };
  if (pilot.crashed || pilot.landed) return events;

  pilot.throttle = clamp(pilot.throttle + controls.throttleDelta * FLIGHT.throttleRatePerSec * dt, 0, 1);
  const engineAlive = pilot.fuel > 0;
  if (engineAlive) {
    pilot.fuel = Math.max(0, pilot.fuel - FLIGHT.fuelBurnPerSecAtFull * pilot.throttle * pilot.throttle * dt * 3.2);
    if (pilot.fuel === 0) events.fuelEmpty = true;
  }

  // Roll answers at every speed but goes mushy in a stall; pitch follows the stick.
  const authority = pilot.stalled ? 0.35 : clamp(pilot.speedKt / 220, 0.45, 1.15);
  const targetRoll = controls.rollInput * FLIGHT.maxRollDeg;
  pilot.rollDeg += clamp(targetRoll - pilot.rollDeg, -FLIGHT.rollRateDegPerSec * authority * dt, FLIGHT.rollRateDegPerSec * authority * dt);
  pilot.pitchDeg = clamp(
    pilot.pitchDeg + controls.pitchInput * FLIGHT.pitchRateDegPerSec * authority * dt,
    -FLIGHT.maxPitchDeg, FLIGHT.maxPitchDeg,
  );
  if (controls.pitchInput === 0) pilot.pitchDeg *= Math.pow(0.35, dt); // the nose settles level

  // A banked wing turns the nose; a harder bank at speed turns faster and bleeds speed.
  const turnRate = Math.sin(pilot.rollDeg * DEG) * FLIGHT.turnRateDegPerSec * (stats.turn / 8) * authority;
  pilot.headingDeg = (pilot.headingDeg + turnRate * dt + 360) % 360;

  // Energy: throttle pushes toward the airframe's top speed, climbing and turning spend it.
  const thrustSpeed = engineAlive ? FLIGHT.minSpeedKt + pilot.throttle * (stats.maxSpeedKt - FLIGHT.minSpeedKt) : 0;
  const climbCost = Math.sin(pilot.pitchDeg * DEG) * 190;
  const turnCost = Math.abs(Math.sin(pilot.rollDeg * DEG)) * 34;
  const targetSpeed = clamp(thrustSpeed - climbCost - turnCost, 0, stats.maxSpeedKt + 40);
  pilot.speedKt += clamp(targetSpeed - pilot.speedKt, -95 * dt, 62 * dt);

  // Stall: below the wing's speed the nose drops and the plane sinks until speed returns.
  const wasStalled = pilot.stalled;
  pilot.stalled = pilot.speedKt < stats.stallSpeedKt;
  if (pilot.stalled && !wasStalled) events.stalled = true;
  if (pilot.stalled) pilot.pitchDeg = Math.max(-26, pilot.pitchDeg - 42 * dt);

  const climbFtPerSec = Math.sin(pilot.pitchDeg * DEG) * pilot.speedKt * 1.35
    - (pilot.stalled ? 55 : 0)
    - (engineAlive ? 0 : 14);
  pilot.verticalSpeedFtPerSec = climbFtPerSec;
  pilot.altitudeFt = clamp(pilot.altitudeFt + climbFtPerSec * dt, 0, FLIGHT.ceilingFt);

  const speedMps = pilot.speedKt * 0.514444;
  pilot.x = wrapWorld(pilot.x + Math.sin(pilot.headingDeg * DEG) * speedMps * dt);
  pilot.y = wrapWorld(pilot.y - Math.cos(pilot.headingDeg * DEG) * speedMps * dt);

  if (pilot.altitudeFt <= 2 && pilot.speedKt > 40) events.hitSea = true;
  return events;
}

/**
 * Judge a touchdown on a runway strip: aligned, slow and gentle is a landing that refuels
 * and repairs; anything else at ground level is a crash that reads as what happened.
 */
export function judgeTouchdown(pilot, runway) {
  const headingError = Math.abs(wrapAngleDeg(pilot.headingDeg - runway.headingDeg));
  const aligned = headingError < 28 || headingError > 152;
  if (!aligned) return { landed: false, reason: 'TOUCHED DOWN ACROSS THE STRIP' };
  if (pilot.speedKt > FLIGHT.landingMaxSpeedKt) return { landed: false, reason: 'TOO FAST — RAN OFF THE STRIP' };
  if (pilot.verticalSpeedFtPerSec < -FLIGHT.landingMaxSinkFtPerSec) return { landed: false, reason: 'SLAMMED INTO THE RUNWAY' };
  return { landed: true, reason: 'CLEAN LANDING' };
}

function wrapWorld(value) {
  return ((value % WORLD_SIZE) + WORLD_SIZE) % WORLD_SIZE;
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}
