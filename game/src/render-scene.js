// The illustrated archipelago: layered sky, sun, cloud banks, glittering sea, six islands
// with harbors and runways, the raider carrier and airship, enemy fighters, missile trails
// and the crimson hero aircraft, all drawn as rich flat illustration on canvas 2D. The world
// is projected from the pilot's heading, pitch and roll, so the chase view banks and climbs
// like a real flight while every frame stays composed.

import { FIELD, WEATHERS } from './config.js';
import { ISLANDS } from './missions.js';
import { AIRCRAFT } from './aircraft.js';
import { bearingDeg, clamp, distanceM, wrapAngleDeg } from './flight-model.js';

const DEG = Math.PI / 180;
const FOCAL_X = 820;
const FOCAL_Y = 540;

/** Where the horizon sits this frame: pitch the nose up and the horizon drops. */
export function horizonYFor(state) {
  return 452 - state.pilot.pitchDeg * 3.1;
}

/**
 * Project a world point (map metres, altitude feet) into screen space from the pilot's
 * chase camera. Returns null when the point is behind the wing.
 */
export function projectWorldPoint(state, x, y, altitudeFt) {
  const pilot = state.pilot;
  const dist = Math.max(30, distanceM(pilot.x, pilot.y, x, y));
  const bearing = bearingDeg(pilot.x, pilot.y, x, y);
  const offNoseDeg = wrapAngleDeg(bearing - pilot.headingDeg);
  if (Math.abs(offNoseDeg) > 82) return null;
  const screenX = FIELD.width / 2 + Math.tan(offNoseDeg * DEG) * FOCAL_X;
  const heightGapM = (altitudeFt - pilot.altitudeFt) * 0.3048;
  const screenY = horizonYFor(state) - (heightGapM / dist) * FOCAL_Y;
  return { x: screenX, y: screenY, dist, offNoseDeg, scale: FOCAL_X / dist };
}

function roundedPanel(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export { roundedPanel };

/** One cumulus cluster: purple-shadow bellies under warm-lit tops, layered ellipses. */
export function drawCloudCluster(ctx, x, y, scale, weather, alpha = 1) {
  const puffs = [
    [-1.15, 0.16, 0.62], [-0.62, -0.08, 0.85], [0, -0.26, 1.05], [0.62, -0.1, 0.88], [1.15, 0.14, 0.6],
    [-0.35, 0.2, 0.78], [0.38, 0.22, 0.8],
  ];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = weather.cloudDark;
  for (const [px, py, pr] of puffs) {
    ctx.beginPath();
    ctx.ellipse(x + px * scale, y + (py + 0.2) * scale, pr * scale, pr * scale * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = weather.cloudShade;
  for (const [px, py, pr] of puffs) {
    ctx.beginPath();
    ctx.ellipse(x + px * scale, y + (py + 0.08) * scale, pr * scale, pr * scale * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = weather.cloudLit;
  for (const [px, py, pr] of puffs) {
    ctx.beginPath();
    ctx.ellipse(x + px * scale, y + py * scale, pr * scale * 0.94, pr * scale * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** The full flight scene behind the HUD. opts can move the hero for the title composition. */
export function drawFlightScene(ctx, state, opts = {}) {
  const weather = WEATHERS[state.weather];
  const pilot = state.pilot;
  const horizonY = horizonYFor(state);
  ctx.save();
  // The world banks against the wing, gently, so the camera never fights the pilot.
  ctx.translate(FIELD.width / 2, 400);
  ctx.rotate(-pilot.rollDeg * 0.26 * DEG);
  ctx.translate(-FIELD.width / 2, -400);

  drawSkyAndSun(ctx, state, weather, horizonY);
  drawDistantCloudBand(ctx, state, weather, horizonY);
  drawSea(ctx, state, weather, horizonY);
  drawIslandsFarToNear(ctx, state, weather);
  drawWorldClouds(ctx, state, weather);
  if (state.carrier && state.carrier.alive) drawCarrierInWorld(ctx, state, weather);
  drawGroundTargets(ctx, state, weather);
  drawRingCourse(ctx, state);
  if (state.airship && state.airship.alive) drawAirshipInWorld(ctx, state, weather);
  if (state.ally && state.ally.alive) drawAllyPlane(ctx, state);
  drawEnemyFighters(ctx, state);
  drawMissileTrails(ctx, state);
  drawTracers(ctx, state);
  drawParticles(ctx, state);
  ctx.restore();

  drawForegroundCloudWisps(ctx, state, weather);
  if (opts.showHero !== false) {
    const heroX = opts.heroX ?? 640;
    const heroY = opts.heroY ?? 512;
    const heroScale = opts.heroScale ?? 215;
    drawContrails(ctx, state, heroX, heroY, heroScale, pilot.rollDeg);
    drawHeroAircraft(ctx, heroX, heroY, heroScale, pilot.rollDeg, AIRCRAFT[state.selectedAircraft], state.time);
  }
  if (weather.rain) drawRainStreaks(ctx, state);
  drawVignette(ctx, state.weather);
}

function drawSkyAndSun(ctx, state, weather, horizonY) {
  const gradient = ctx.createLinearGradient(0, -260, 0, horizonY + 40);
  gradient.addColorStop(0, weather.skyTop);
  gradient.addColorStop(0.45, weather.skyMid);
  gradient.addColorStop(0.78, weather.skyLow);
  gradient.addColorStop(1, weather.horizonGlow);
  ctx.fillStyle = gradient;
  ctx.fillRect(-420, -300, FIELD.width + 840, horizonY + 340);

  if (weather.stars) {
    for (const star of state.decor.stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(state.time * 2 + star.twinkle);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#e8f0ff';
      ctx.beginPath();
      ctx.arc(star.x * FIELD.width, star.y * horizonY, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The sun (or moon) sits at a fixed azimuth, so turning the plane swings it across the sky.
  const sunAzimuth = state.weather === 'night' ? 150 : 128;
  const offNose = wrapAngleDeg(sunAzimuth - state.pilot.headingDeg);
  if (Math.abs(offNose) < 78) {
    const sunX = FIELD.width / 2 + Math.tan(offNose * DEG) * 620;
    const sunY = horizonY - (1 - weather.sunHeight) * 330 - 26;
    const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 210);
    halo.addColorStop(0, weather.sunHalo);
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 220, sunY - 220, 440, 440);
    ctx.save();
    if (state.weather === 'storm') ctx.globalAlpha = 0.5;
    ctx.fillStyle = weather.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, state.weather === 'night' ? 30 : state.weather === 'storm' ? 30 : 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (state.weather === 'night') {
      ctx.fillStyle = weather.skyMid;
      ctx.beginPath();
      ctx.arc(sunX + 16, sunY - 8, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    state.sunScreenX = sunX;
  } else {
    state.sunScreenX = null;
  }
}

/** A permanent cumulus band on the horizon so no quadrant of sky is ever empty. */
function drawDistantCloudBand(ctx, state, weather, horizonY) {
  const drift = (state.pilot.headingDeg * 4.2) % 360;
  for (let i = -1; i < 6; i++) {
    const x = i * 300 - drift + 90;
    const y = horizonY - 86 - ((i * 37 + 20) % 40);
    drawCloudCluster(ctx, x, y, 62 + ((i * 53) % 30), weather, 0.9);
  }
  for (let i = -1; i < 5; i++) {
    const x = i * 360 - (drift * 1.6 % 360) + 200;
    drawCloudCluster(ctx, x, horizonY - 196 - ((i * 29) % 46), 42 + ((i * 41) % 22), weather, 0.62);
  }
}

function drawSea(ctx, state, weather, horizonY) {
  const gradient = ctx.createLinearGradient(0, horizonY, 0, FIELD.height + 260);
  gradient.addColorStop(0, weather.seaFar);
  gradient.addColorStop(0.35, weather.seaNear);
  gradient.addColorStop(1, shadeColor(weather.seaNear, -26));
  ctx.fillStyle = gradient;
  ctx.fillRect(-420, horizonY, FIELD.width + 840, FIELD.height - horizonY + 300);

  // Sun glitter path under the sun, plus seeded sparkles across the water.
  if (state.sunScreenX !== null && state.sunScreenX !== undefined) {
    ctx.fillStyle = weather.glitter;
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const y = horizonY + 12 + t * t * 300;
      const w = 26 + t * 190;
      const wobble = Math.sin(state.time * 1.7 + i * 2.39) * (8 + t * 34);
      ctx.globalAlpha = 0.16 + 0.5 * (1 - t) * (0.6 + 0.4 * Math.sin(state.time * 3 + i));
      ctx.fillRect(state.sunScreenX + wobble - w / 2, y, w, 2.6 + t * 2.4);
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = weather.glitter;
  for (const sparkle of state.decor.glitter) {
    const point = projectWorldPoint(state, sparkle.x, sparkle.y, 0);
    if (!point || point.dist > 9500 || point.y < horizonY + 4 || point.y > FIELD.height + 60) continue;
    ctx.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(state.time * 1.4 + sparkle.phase));
    const w = clamp(2600 / point.dist, 3, 26);
    ctx.fillRect(point.x - w / 2, point.y, w, 2.2);
  }
  ctx.globalAlpha = 1;
}

function drawIslandsFarToNear(ctx, state, weather) {
  const pilot = state.pilot;
  const sorted = ISLANDS.map((island, index) => ({
    island, index, dist: distanceM(pilot.x, pilot.y, island.x, island.y),
  })).sort((a, b) => b.dist - a.dist);
  for (const { island, index, dist } of sorted) {
    const point = projectWorldPoint(state, island.x, island.y, 0);
    if (!point || dist > 15000) continue;
    drawIsland(ctx, state, weather, island, index, point, dist);
  }
}

/** One island: beach ring, layered green slopes, a peak, harbor houses, lighthouse, strip. */
function drawIsland(ctx, state, weather, island, index, point, dist) {
  const radiusPx = clamp(island.radius / dist * FOCAL_X, 14, 780);
  const peakPx = radiusPx * 0.42 * island.peak + 8;
  const baseY = point.y + radiusPx * 0.1;
  const far = dist > 6500;
  ctx.save();
  // Surf ring and beach.
  ctx.fillStyle = 'rgba(240,250,248,0.5)';
  ctx.beginPath();
  ctx.ellipse(point.x, baseY, radiusPx * 1.06, radiusPx * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = weather.beach;
  ctx.beginPath();
  ctx.ellipse(point.x, baseY - 2, radiusPx, radiusPx * 0.27, 0, 0, Math.PI * 2);
  ctx.fill();
  // Layered slopes: far islands pale, near islands deep green with a lit ridge.
  const slope = (widthScale, heightScale, color, offsetX) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(point.x - radiusPx * widthScale + offsetX, baseY);
    ctx.quadraticCurveTo(point.x - radiusPx * widthScale * 0.42 + offsetX, baseY - peakPx * heightScale, point.x + offsetX, baseY - peakPx * heightScale * 1.12);
    ctx.quadraticCurveTo(point.x + radiusPx * widthScale * 0.5 + offsetX, baseY - peakPx * heightScale * 0.92, point.x + radiusPx * widthScale + offsetX, baseY);
    ctx.closePath();
    ctx.fill();
  };
  slope(0.96, 0.72, far ? weather.islandFar : weather.islandDark, 0);
  slope(0.8, 0.92, far ? weather.islandFar : weather.islandNear, -radiusPx * 0.06);
  slope(0.52, 1.08, far ? weather.islandFar : shadeColor(weather.islandNear, 22), radiusPx * 0.1);
  if (!far && radiusPx > 90) {
    // Tree speckle on the slopes, seeded by island so it never shimmers.
    ctx.fillStyle = shadeColor(weather.islandDark, -8);
    for (let i = 0; i < 42; i++) {
      const a = ((i * 137 + index * 61) % 100) / 100;
      const b = ((i * 89 + index * 37) % 100) / 100;
      const tx = point.x + (a - 0.5) * radiusPx * 1.35;
      const ty = baseY - b * peakPx * 0.72 - 4;
      const size = clamp(radiusPx * 0.028, 2.4, 9);
      ctx.beginPath();
      ctx.moveTo(tx, ty - size * 1.7);
      ctx.lineTo(tx - size, ty);
      ctx.lineTo(tx + size, ty);
      ctx.closePath();
      ctx.fill();
    }
    drawHarborHouses(ctx, state, index, dist);
    drawLighthouse(ctx, state, island, point, radiusPx, baseY);
    if (index === 0) drawRunwayStrip(ctx, state);
  }
  ctx.restore();
}

function drawHarborHouses(ctx, state, islandIndex, islandDist) {
  const night = state.weather === 'night';
  for (const house of state.decor.houses[islandIndex]) {
    const point = projectWorldPoint(state, house.x, house.y, 0);
    if (!point || point.dist > 9000) continue;
    const w = clamp(house.w / point.dist * FOCAL_X, 2, 46);
    const h = clamp(house.h / point.dist * FOCAL_X, 2, 38);
    ctx.fillStyle = night ? '#2c3448' : '#e8dcc4';
    ctx.fillRect(point.x - w / 2, point.y - h, w, h);
    ctx.fillStyle = night ? '#1c2233' : '#a34a3a';
    ctx.beginPath();
    ctx.moveTo(point.x - w * 0.62, point.y - h);
    ctx.lineTo(point.x, point.y - h - h * 0.55);
    ctx.lineTo(point.x + w * 0.62, point.y - h);
    ctx.closePath();
    ctx.fill();
    if (house.lit && w > 7) {
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(point.x - w * 0.22, point.y - h * 0.62, Math.max(2, w * 0.16), Math.max(2, h * 0.24));
      ctx.fillRect(point.x + w * 0.1, point.y - h * 0.62, Math.max(2, w * 0.16), Math.max(2, h * 0.24));
    }
  }
  void islandDist;
}

function drawLighthouse(ctx, state, island, point, radiusPx, baseY) {
  const x = point.x + radiusPx * 0.78;
  const h = clamp(radiusPx * 0.3, 14, 92);
  ctx.fillStyle = '#f0e8d8';
  ctx.beginPath();
  ctx.moveTo(x - h * 0.13, baseY);
  ctx.lineTo(x - h * 0.09, baseY - h);
  ctx.lineTo(x + h * 0.09, baseY - h);
  ctx.lineTo(x + h * 0.13, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b3232e';
  ctx.fillRect(x - h * 0.115, baseY - h * 0.68, h * 0.23, h * 0.18);
  ctx.fillRect(x - h * 0.1, baseY - h * 0.34, h * 0.2, h * 0.16);
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(x, baseY - h - 3, Math.max(2.4, h * 0.07), 0, Math.PI * 2);
  ctx.fill();
  if (state.weather === 'night' || state.weather === 'storm') {
    const sweep = Math.sin(state.time * 0.7 + island.x) * 0.5;
    ctx.fillStyle = 'rgba(255,224,150,0.16)';
    ctx.beginPath();
    ctx.moveTo(x, baseY - h - 3);
    ctx.lineTo(x + Math.cos(sweep) * h * 4.4, baseY - h + Math.sin(sweep) * h * 1.6);
    ctx.lineTo(x + Math.cos(sweep + 0.16) * h * 4.4, baseY - h + Math.sin(sweep + 0.16) * h * 1.6);
    ctx.closePath();
    ctx.fill();
  }
}

/** The home runway as a perspective strip with threshold stripes and edge lights. */
function drawRunwayStrip(ctx, state) {
  const runway = state.runway;
  const half = runway.lengthM / 2;
  const dirX = Math.sin(runway.headingDeg * DEG);
  const dirY = -Math.cos(runway.headingDeg * DEG);
  const sideX = Math.cos(runway.headingDeg * DEG);
  const sideY = Math.sin(runway.headingDeg * DEG);
  const corner = (along, side) => projectWorldPoint(state,
    runway.x + dirX * along + sideX * side, runway.y + dirY * along + sideY * side, 0);
  const a = corner(-half, -42); const b = corner(-half, 42);
  const c = corner(half, 42); const d = corner(half, -42);
  if (!a || !b || !c || !d) return;
  ctx.fillStyle = '#3c4149';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,247,250,0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  const midA = corner(-half, 0); const midB = corner(half, 0);
  if (midA && midB) { ctx.moveTo(midA.x, midA.y); ctx.lineTo(midB.x, midB.y); ctx.stroke(); }
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd98a';
  for (let i = 0; i <= 8; i++) {
    const along = -half + (i / 8) * runway.lengthM;
    for (const side of [-46, 46]) {
      const light = corner(along, side);
      if (light) {
        ctx.beginPath();
        ctx.arc(light.x, light.y, clamp(2400 / light.dist, 1.6, 4.4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawWorldClouds(ctx, state, weather) {
  const sorted = state.decor.clouds
    .map((cloud) => ({ cloud, point: projectWorldPoint(state, cloud.x, cloud.y, cloud.altitudeFt) }))
    .filter((entry) => entry.point && entry.point.dist < 11000 && entry.point.dist > 420)
    .sort((a, b) => b.point.dist - a.point.dist);
  for (const { cloud, point } of sorted.slice(0, 12)) {
    const scale = clamp(cloud.scale * 30000 / point.dist, 14, 138);
    drawCloudCluster(ctx, point.x, point.y, scale, weather, clamp(1.15 - point.dist / 12000, 0.35, 0.96));
  }
}

function drawCarrierInWorld(ctx, state, weather) {
  const carrier = state.carrier;
  const point = projectWorldPoint(state, carrier.x, carrier.y, 0);
  if (!point) return;
  const scale = clamp(380000 / point.dist, 30, 380);
  drawCarrier(ctx, point.x, point.y, scale, carrier.headingDeg - state.pilot.headingDeg, weather, state.time);
}

/** The raider carrier: long deck, island tower, parked planes, foam wake. */
export function drawCarrier(ctx, x, y, scale, relativeHeadingDeg, weather, time) {
  const foreshorten = 0.35 + 0.65 * Math.abs(Math.sin(relativeHeadingDeg * DEG));
  const length = scale * 1.9 * foreshorten;
  const deckH = scale * 0.16;
  ctx.save();
  ctx.translate(x, y);
  // Wake.
  ctx.strokeStyle = 'rgba(240,250,248,0.55)';
  ctx.lineWidth = Math.max(1.6, scale * 0.03);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * length * 0.42, deckH * 0.6);
    ctx.quadraticCurveTo(side * length * 0.85, deckH * 1.7, side * length * 1.5, deckH * 3.1);
    ctx.stroke();
  }
  // Hull.
  ctx.fillStyle = '#2c3542';
  ctx.beginPath();
  ctx.moveTo(-length / 2, 0);
  ctx.lineTo(length / 2, 0);
  ctx.lineTo(length * 0.4, deckH * 1.5);
  ctx.lineTo(-length * 0.38, deckH * 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b3232e';
  ctx.fillRect(-length * 0.42, deckH * 1.18, length * 0.8, deckH * 0.2);
  // Flight deck with stripe and bow number.
  ctx.fillStyle = '#4a5260';
  ctx.beginPath();
  ctx.moveTo(-length * 0.56, -deckH * 0.32);
  ctx.lineTo(length * 0.52, -deckH * 0.32);
  ctx.lineTo(length / 2, 0);
  ctx.lineTo(-length / 2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f2e3c2';
  ctx.lineWidth = Math.max(1.4, scale * 0.022);
  ctx.setLineDash([scale * 0.09, scale * 0.06]);
  ctx.beginPath();
  ctx.moveTo(-length * 0.5, -deckH * 0.16);
  ctx.lineTo(length * 0.46, -deckH * 0.16);
  ctx.stroke();
  ctx.setLineDash([]);
  if (scale > 70) {
    ctx.fillStyle = '#f4f7fa';
    ctx.font = `700 ${Math.round(scale * 0.17)}px "Arial Narrow", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('07', length * 0.34, -deckH * 0.42);
  }
  // Island tower and mast.
  const towerX = length * 0.16;
  ctx.fillStyle = '#39424f';
  ctx.fillRect(towerX, -deckH * 2.5, scale * 0.17, deckH * 2.2);
  ctx.fillStyle = '#ffd98a';
  for (let i = 0; i < 3; i++) ctx.fillRect(towerX + scale * 0.025, -deckH * (2.28 - i * 0.55), scale * 0.12, deckH * 0.24);
  ctx.strokeStyle = '#222a36';
  ctx.lineWidth = Math.max(1.4, scale * 0.02);
  ctx.beginPath();
  ctx.moveTo(towerX + scale * 0.085, -deckH * 2.5);
  ctx.lineTo(towerX + scale * 0.085, -deckH * 3.7);
  ctx.stroke();
  ctx.fillStyle = '#ff5348';
  ctx.beginPath();
  ctx.arc(towerX + scale * 0.085, -deckH * 3.75, Math.max(1.8, scale * 0.028), 0, Math.PI * 2);
  ctx.fill();
  // Parked raider planes on deck.
  if (scale > 60) {
    for (let i = 0; i < 3; i++) {
      drawMiniPlaneSilhouette(ctx, -length * 0.34 + i * scale * 0.24, -deckH * 0.52, scale * 0.11, '#5d7183');
    }
  }
  void weather; void time;
  ctx.restore();
}

function drawMiniPlaneSilhouette(ctx, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, size * 0.32, size * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x - size * 0.08, y - size * 0.62, size * 0.16, size * 1.24);
}

function drawAirshipInWorld(ctx, state, weather) {
  const airship = state.airship;
  const point = projectWorldPoint(state, airship.x, airship.y, airship.altitudeFt);
  if (!point) return;
  const scale = clamp(330000 / point.dist, 40, 430);
  drawAirship(ctx, point.x, point.y, scale, state.weather === 'night', state.time);
}

/** The raider airship boss: striped envelope, fins, lit gondola, turrets, searchlights. */
export function drawAirship(ctx, x, y, scale, night, time) {
  ctx.save();
  ctx.translate(x, y);
  const length = scale * 2.1;
  const height = scale * 0.62;
  if (night) {
    for (const offset of [-0.28, 0.05, 0.34]) {
      const sway = Math.sin(time * 0.6 + offset * 9) * 0.32;
      const cone = ctx.createLinearGradient(length * offset, height * 0.5, length * offset + Math.sin(sway) * scale * 2.4, scale * 2.6);
      cone.addColorStop(0, 'rgba(255,240,190,0.34)');
      cone.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(length * offset, height * 0.52);
      ctx.lineTo(length * offset + Math.sin(sway) * scale * 2.4 - scale * 0.34, scale * 2.6);
      ctx.lineTo(length * offset + Math.sin(sway) * scale * 2.4 + scale * 0.34, scale * 2.6);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Fins.
  ctx.fillStyle = '#5d2e35';
  for (const flip of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-length * 0.4, 0);
    ctx.lineTo(-length * 0.58, flip * height * 0.78);
    ctx.lineTo(-length * 0.5, flip * height * 0.1);
    ctx.closePath();
    ctx.fill();
  }
  // Envelope with panel stripes and a lit belly.
  const envelope = ctx.createLinearGradient(0, -height / 2, 0, height / 2);
  envelope.addColorStop(0, night ? '#6e7d99' : '#a8b4c2');
  envelope.addColorStop(0.45, night ? '#46587a' : '#7d8b9c');
  envelope.addColorStop(1, night ? '#232f49' : '#4d5a6e');
  ctx.fillStyle = envelope;
  ctx.beginPath();
  ctx.ellipse(0, 0, length / 2, height / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, length / 2, height / 2, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(179,35,46,0.85)';
  ctx.fillRect(length * 0.08, -height / 2, length * 0.09, height);
  ctx.fillRect(-length * 0.34, -height / 2, length * 0.05, height);
  ctx.strokeStyle = 'rgba(20,28,42,0.35)';
  ctx.lineWidth = Math.max(1.2, scale * 0.014);
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.ellipse(i * length * 0.11, 0, length * 0.055, height / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // Nose cap and raider roundel.
  ctx.fillStyle = '#b3232e';
  ctx.beginPath();
  ctx.arc(length * 0.24, -height * 0.08, height * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2e3c2';
  ctx.beginPath();
  ctx.arc(length * 0.24, -height * 0.08, height * 0.11, 0, Math.PI * 2);
  ctx.fill();
  // Gondola with lit windows and turrets.
  const gondolaW = length * 0.42;
  const gondolaY = height * 0.46;
  ctx.fillStyle = '#2c3542';
  roundedPanel(ctx, -gondolaW / 2, gondolaY, gondolaW, height * 0.3, height * 0.1);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  const windows = 7;
  for (let i = 0; i < windows; i++) {
    ctx.fillRect(-gondolaW / 2 + (i + 0.6) * gondolaW / windows, gondolaY + height * 0.09, gondolaW / windows * 0.52, height * 0.11);
  }
  for (const offset of [-0.34, 0, 0.34]) {
    ctx.fillStyle = '#1c232e';
    ctx.beginPath();
    ctx.arc(length * offset, gondolaY + height * 0.3, height * 0.11, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#1c232e';
    ctx.lineWidth = Math.max(1.6, scale * 0.024);
    ctx.beginPath();
    ctx.moveTo(length * offset, gondolaY + height * 0.34);
    ctx.lineTo(length * offset + scale * 0.16, gondolaY + height * 0.5);
    ctx.stroke();
  }
  // Propeller pods.
  for (const offset of [-0.3, 0.3]) {
    ctx.strokeStyle = 'rgba(230,238,248,0.5)';
    ctx.lineWidth = Math.max(1.4, scale * 0.02);
    ctx.beginPath();
    ctx.ellipse(length * offset, gondolaY + height * 0.16, scale * 0.035, height * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGroundTargets(ctx, state, weather) {
  for (const target of state.groundTargets) {
    if (!target.alive) continue;
    const point = projectWorldPoint(state, target.x, target.y, 0);
    if (!point) continue;
    const size = clamp(52000 / point.dist, 8, 92);
    ctx.save();
    ctx.translate(point.x, point.y);
    if (target.name === 'AA GUN') {
      ctx.fillStyle = '#4d5548';
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.72, size * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#39423a';
      ctx.fillRect(-size * 0.3, -size * 0.42, size * 0.6, size * 0.42);
      ctx.strokeStyle = '#222a24';
      ctx.lineWidth = Math.max(2, size * 0.09);
      for (const side of [-0.16, 0.16]) {
        ctx.beginPath();
        ctx.moveTo(side * size, -size * 0.4);
        ctx.lineTo(side * size + size * 0.34, -size * 1.05);
        ctx.stroke();
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const tx = (i - 1) * size * 0.62;
        ctx.fillStyle = i === 1 ? '#8a4a3a' : '#6e5a44';
        roundedPanel(ctx, tx - size * 0.3, -size * 0.78, size * 0.6, size * 0.78, size * 0.16);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(tx - size * 0.3, -size * 0.78, size * 0.6, size * 0.14);
      }
    }
    ctx.restore();
    void weather;
  }
}

function drawRingCourse(ctx, state) {
  const next = state.rings.find((ring) => !ring.passed);
  const sorted = [...state.rings].sort((a, b) =>
    distanceM(state.pilot.x, state.pilot.y, b.x, b.y) - distanceM(state.pilot.x, state.pilot.y, a.x, a.y));
  for (const ring of sorted) {
    const point = projectWorldPoint(state, ring.x, ring.y, ring.altitudeFt);
    if (!point) continue;
    const radius = clamp(150000 / point.dist, 12, 210);
    const isNext = ring === next;
    ctx.save();
    ctx.globalAlpha = ring.passed ? 0.28 : 1;
    ctx.strokeStyle = isNext ? '#ffc95e' : 'rgba(255,201,94,0.55)';
    ctx.lineWidth = clamp(radius * 0.09, 2.4, 13);
    ctx.shadowColor = 'rgba(255,180,60,0.8)';
    ctx.shadowBlur = isNext ? 18 : 6;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, radius * 0.82, radius, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,243,196,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 9]);
    ctx.lineDashOffset = -state.time * 26;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, radius * 0.82, radius, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (radius > 34) {
      // Chevrons on the rim point the way through; a pill names the ring above it.
      ctx.fillStyle = isNext ? '#ffc95e' : 'rgba(255,201,94,0.6)';
      for (const side of [-1, 1]) {
        const cx = point.x + side * radius * 0.82;
        ctx.beginPath();
        ctx.moveTo(cx - side * 7, point.y - 11);
        ctx.lineTo(cx + side * 9, point.y);
        ctx.lineTo(cx - side * 7, point.y + 11);
        ctx.lineTo(cx - side * 2, point.y);
        ctx.closePath();
        ctx.fill();
      }
      const label = state.rings.length > 1
        ? `RING ${state.rings.indexOf(ring) + 1}/${state.rings.length}`
        : `RING ${state.rings.indexOf(ring) + 1}`;
      ctx.font = '700 15px "Arial Narrow", Arial, sans-serif';
      const w = ctx.measureText(label).width + 24;
      const labelY = point.y - radius - 20;
      ctx.fillStyle = 'rgba(8,14,24,0.78)';
      roundedPanel(ctx, point.x - w / 2, labelY - 13, w, 26, 13);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,201,94,0.8)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#ffd98a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, point.x, labelY + 0.5);
    }
    ctx.restore();
  }
}

function drawEnemyFighters(ctx, state) {
  const sorted = state.enemies.filter((e) => e.alive).sort((a, b) =>
    distanceM(state.pilot.x, state.pilot.y, b.x, b.y) - distanceM(state.pilot.x, state.pilot.y, a.x, a.y));
  for (const enemy of sorted) {
    const point = projectWorldPoint(state, enemy.x, enemy.y, enemy.altitudeFt);
    if (!point) continue;
    const scale = clamp(118000 / point.dist, 13, 150);
    drawFighterPlane(ctx, point.x, point.y, scale, enemy.rollDeg,
      { body: '#3d5a66', accent: '#e8875a', trim: '#1d3038', silhouette: 2 }, state.time, false);
  }
}

function drawAllyPlane(ctx, state) {
  const ally = state.ally;
  const point = projectWorldPoint(state, ally.x, ally.y, ally.altitudeFt);
  if (!point) return;
  const scale = clamp(118000 / point.dist, 13, 140);
  drawFighterPlane(ctx, point.x, point.y, scale, ally.rollDeg,
    { body: '#e8e2d4', accent: '#2e7d8c', trim: '#b3232e', silhouette: 1 }, state.time, false);
}

/**
 * Project a missile from the chase camera sitting behind and above the pilot, not from
 * the pilot's own seat: a missile 300 m away otherwise swings to the frame edge, while
 * from the camera it arcs from the wing toward the lock box the way the pilot sees it.
 */
function projectMissilePoint(state, x, y, altitudeFt) {
  const pilot = state.pilot;
  const camX = pilot.x - Math.sin(pilot.headingDeg * DEG) * 850;
  const camY = pilot.y + Math.cos(pilot.headingDeg * DEG) * 850;
  const dist = Math.max(120, distanceM(camX, camY, x, y));
  const offNoseDeg = wrapAngleDeg(bearingDeg(camX, camY, x, y) - pilot.headingDeg);
  if (Math.abs(offNoseDeg) > 82) return null;
  const heightGapM = (altitudeFt - (pilot.altitudeFt + 200)) * 0.3048;
  return {
    x: FIELD.width / 2 + Math.tan(offNoseDeg * DEG) * FOCAL_X,
    y: horizonYFor(state) - (heightGapM / dist) * FOCAL_Y,
    dist,
  };
}

function drawMissileTrails(ctx, state) {
  const drawOne = (missile, hostile) => {
    const points = missile.trail
      .map((p) => projectMissilePoint(state, p.x, p.y, p.altitudeFt))
      .filter(Boolean);
    const head = projectMissilePoint(state, missile.x, missile.y, missile.altitudeFt);
    if (!head) return;
    ctx.save();
    ctx.lineCap = 'round';
    // Smoke puffs along the arc, swelling and fading toward the tail, so the missile's
    // curved path to the lock box reads even in a still frame.
    for (let i = 0; i < points.length; i += 3) {
      const t = i / Math.max(1, points.length - 1);
      const puffR = 4.5 + (1 - t) * 8.5;
      // Mauve-grey smoke first: white alone vanishes against the golden-hour sky.
      ctx.fillStyle = hostile
        ? `rgba(120,70,70,${0.08 + t * 0.2})`
        : `rgba(96,74,92,${0.09 + t * 0.24})`;
      ctx.beginPath();
      ctx.arc(points[i].x, points[i].y, puffR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,246,230,${0.14 + t * 0.38})`;
      ctx.beginPath();
      ctx.arc(points[i].x, points[i].y - puffR * 0.22, puffR * 0.58, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 1; i < points.length; i++) {
      const t = i / points.length;
      ctx.strokeStyle = hostile ? `rgba(255,150,120,${0.2 + t * 0.62})` : `rgba(255,240,220,${0.22 + t * 0.72})`;
      ctx.lineWidth = 2 + t * 5;
      ctx.beginPath();
      ctx.moveTo(points[i - 1].x, points[i - 1].y);
      ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
    }
    const flame = ctx.createRadialGradient(head.x, head.y, 1, head.x, head.y, 22);
    flame.addColorStop(0, '#fff3c4');
    flame.addColorStop(0.45, '#ff9a3c');
    flame.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4f7fa';
    ctx.beginPath();
    ctx.ellipse(head.x, head.y, 11, 4, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b3232e';
    ctx.beginPath();
    ctx.ellipse(head.x + 7, head.y - 3.4, 3.6, 2.2, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  for (const missile of state.missiles) drawOne(missile, false);
  for (const missile of state.enemyMissiles) drawOne(missile, true);
}

function drawTracers(ctx, state) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const tracer of state.tracers) {
    const from = projectWorldPoint(state, tracer.fromX, tracer.fromY, tracer.fromAltFt);
    const to = projectWorldPoint(state, tracer.toX, tracer.toY, tracer.toAltFt);
    if (!from || !to) continue;
    ctx.strokeStyle = tracer.hostile ? 'rgba(255,110,90,0.9)' : 'rgba(255,224,130,0.95)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawParticles(ctx, state) {
  const sorted = [...state.particles].sort((a, b) =>
    distanceM(state.pilot.x, state.pilot.y, b.x, b.y) - distanceM(state.pilot.x, state.pilot.y, a.x, a.y));
  for (const particle of sorted) {
    const point = projectWorldPoint(state, particle.x, particle.y, particle.altitudeFt);
    if (!point) continue;
    const t = clamp(particle.life / particle.maxLife, 0, 1);
    const radius = clamp(particle.size * 900 / Math.max(120, point.dist), 2, 54) * (1.6 - t * 0.6);
    ctx.save();
    ctx.globalAlpha = t * (particle.kind === 'smoke' ? 0.42 : 0.9);
    if (particle.kind === 'fire') {
      const glow = ctx.createRadialGradient(point.x, point.y, 1, point.x, point.y, radius);
      glow.addColorStop(0, '#fff3c4');
      glow.addColorStop(0.45, '#ff9a3c');
      glow.addColorStop(1, 'rgba(200,60,30,0)');
      ctx.fillStyle = glow;
    } else {
      ctx.fillStyle = '#3a3f4a';
    }
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Twin contrail ribbons curling from the hero's wingtips: motion in a still frame. */
function drawContrails(ctx, state, heroX, heroY, heroScale, rollDeg) {
  ctx.save();
  ctx.lineCap = 'round';
  const bank = rollDeg * DEG;
  for (const side of [-1, 1]) {
    const tipX = heroX + Math.cos(bank) * side * heroScale * 0.98 - Math.sin(bank) * heroScale * 0.1;
    const tipY = heroY + Math.sin(bank) * side * heroScale * 0.98 + Math.cos(bank) * heroScale * 0.1;
    for (let layer = 0; layer < 3; layer++) {
      ctx.strokeStyle = `rgba(255,244,226,${0.34 - layer * 0.09})`;
      ctx.lineWidth = 7 - layer * 1.8;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.bezierCurveTo(
        tipX + side * 46, tipY + 66,
        tipX + side * 128, tipY + 96 + Math.sin(state.time * 1.3 + side) * 7,
        tipX + side * 238, tipY + 168,
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * A dieselpunk prop-fighter seen from behind and above: swept wings with roundels, cream
 * stripes, canopy glint, underwing missiles, exhaust stacks and a translucent prop disc.
 * The same drawing, scaled, is the hero, the enemies and every hangar cell.
 */
export function drawFighterPlane(ctx, x, y, scale, rollDeg, colors, time, detailed) {
  const silhouette = colors.silhouette ?? 0;
  const wingSweep = [0.34, 0.16, 0.48, 0.24][silhouette];
  const wingSpan = [1, 1.12, 0.9, 0.96][silhouette];
  const bodyLength = [1, 0.92, 1.06, 1.14][silhouette];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rollDeg * DEG);
  ctx.scale(scale, scale);

  // Soft shadow far below is drawn by the scene; here a warm rim under the airframe.
  ctx.fillStyle = 'rgba(20,16,30,0.22)';
  ctx.beginPath();
  ctx.ellipse(0.04, 0.34, wingSpan * 0.92, 0.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const wingShape = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 0.1, -0.18);
    ctx.lineTo(side * wingSpan, wingSweep - 0.34);
    ctx.quadraticCurveTo(side * wingSpan * 1.02, wingSweep - 0.18, side * wingSpan * 0.94, wingSweep - 0.06);
    ctx.lineTo(side * 0.12, 0.3);
    ctx.closePath();
  };
  for (const side of [-1, 1]) {
    wingShape(side);
    const wingGradient = ctx.createLinearGradient(0, -0.3, 0, 0.42);
    wingGradient.addColorStop(0, shadeColor(colors.body, 34));
    wingGradient.addColorStop(0.55, colors.body);
    wingGradient.addColorStop(1, shadeColor(colors.body, -34));
    ctx.fillStyle = wingGradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,18,28,0.45)';
    ctx.lineWidth = 0.016;
    ctx.stroke();
    // Cream invasion stripe and accent wingtip.
    ctx.save();
    wingShape(side);
    ctx.clip();
    ctx.fillStyle = colors.accent;
    ctx.fillRect(side > 0 ? wingSpan * 0.56 : -wingSpan * 0.72, -0.42, wingSpan * 0.16, 0.95);
    ctx.fillStyle = colors.trim;
    ctx.fillRect(side > 0 ? wingSpan * 0.86 : -wingSpan * 1.02, -0.42, wingSpan * 0.16, 0.95);
    ctx.strokeStyle = 'rgba(16,18,28,0.3)';
    ctx.lineWidth = 0.012;
    ctx.beginPath();
    ctx.moveTo(side * 0.14, 0.14);
    ctx.lineTo(side * wingSpan * 0.96, wingSweep - 0.02);
    ctx.stroke();
    ctx.restore();
    // Roundel.
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.arc(side * wingSpan * 0.74, wingSweep - 0.2, 0.105, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.body === '#b3232e' ? '#2e7d8c' : '#b3232e';
    ctx.beginPath();
    ctx.arc(side * wingSpan * 0.74, wingSweep - 0.2, 0.055, 0, Math.PI * 2);
    ctx.fill();
    if (detailed) {
      // Underwing missile on a brass rail.
      ctx.fillStyle = '#c9a24d';
      ctx.fillRect(side * wingSpan * 0.44 - 0.012, 0.02, 0.024, 0.12);
      ctx.fillStyle = '#eef1f5';
      roundedPanel(ctx, side * wingSpan * 0.44 - 0.035, -0.16, 0.07, 0.34, 0.03);
      ctx.fill();
      ctx.fillStyle = '#b3232e';
      ctx.beginPath();
      ctx.moveTo(side * wingSpan * 0.44 - 0.035, -0.16);
      ctx.lineTo(side * wingSpan * 0.44, -0.26);
      ctx.lineTo(side * wingSpan * 0.44 + 0.035, -0.16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#39424f';
      ctx.fillRect(side * wingSpan * 0.44 - 0.07, 0.12, 0.14, 0.045);
    }
  }

  // Tailplane and fin.
  for (const side of [-1, 1]) {
    ctx.fillStyle = shadeColor(colors.body, -12);
    ctx.beginPath();
    ctx.moveTo(side * 0.05, bodyLength * 0.52);
    ctx.lineTo(side * 0.42, bodyLength * 0.72);
    ctx.lineTo(side * 0.4, bodyLength * 0.84);
    ctx.lineTo(side * 0.05, bodyLength * 0.76);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = colors.accent;
    ctx.fillRect(side > 0 ? 0.3 : -0.42, bodyLength * 0.62, 0.12, 0.2);
  }
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.moveTo(0, bodyLength * 0.42);
  ctx.quadraticCurveTo(0.09, bodyLength * 0.66, 0.05, bodyLength * 0.88);
  ctx.lineTo(-0.05, bodyLength * 0.88);
  ctx.quadraticCurveTo(-0.09, bodyLength * 0.66, 0, bodyLength * 0.42);
  ctx.closePath();
  ctx.fill();

  // Fuselage: tapered, shaded, with a cream spine stripe.
  const bodyGradient = ctx.createLinearGradient(-0.16, 0, 0.16, 0);
  bodyGradient.addColorStop(0, shadeColor(colors.body, -38));
  bodyGradient.addColorStop(0.42, shadeColor(colors.body, 26));
  bodyGradient.addColorStop(1, shadeColor(colors.body, -30));
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  ctx.moveTo(0, -bodyLength * 0.72);
  ctx.quadraticCurveTo(0.17, -bodyLength * 0.5, 0.15, -bodyLength * 0.05);
  ctx.quadraticCurveTo(0.12, bodyLength * 0.5, 0.045, bodyLength * 0.9);
  ctx.lineTo(-0.045, bodyLength * 0.9);
  ctx.quadraticCurveTo(-0.12, bodyLength * 0.5, -0.15, -bodyLength * 0.05);
  ctx.quadraticCurveTo(-0.17, -bodyLength * 0.5, 0, -bodyLength * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,18,28,0.4)';
  ctx.lineWidth = 0.014;
  ctx.stroke();
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.moveTo(0, -bodyLength * 0.66);
  ctx.quadraticCurveTo(0.045, -bodyLength * 0.2, 0.035, bodyLength * 0.34);
  ctx.lineTo(-0.035, bodyLength * 0.34);
  ctx.quadraticCurveTo(-0.045, -bodyLength * 0.2, 0, -bodyLength * 0.66);
  ctx.closePath();
  ctx.fill();

  // Exhaust stacks and panel rivets on the detailed hero.
  if (detailed) {
    ctx.fillStyle = '#2b2f3a';
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(side * 0.16, -bodyLength * (0.44 - i * 0.09), 0.028, 0.05, side * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(255,240,210,0.5)';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(0, -bodyLength * 0.5 + i * bodyLength * 0.15, 0.011, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Canopy with a sky glint and the pilot's helmet.
  const canopy = ctx.createLinearGradient(-0.09, -0.3, 0.09, 0.18);
  canopy.addColorStop(0, '#bfe9f2');
  canopy.addColorStop(0.5, '#2e7d9c');
  canopy.addColorStop(1, '#173f5e');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(0, -bodyLength * 0.08, 0.095, bodyLength * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 0.02;
  ctx.stroke();
  ctx.fillStyle = '#f2e3c2';
  ctx.beginPath();
  ctx.arc(0, bodyLength * 0.02, 0.052, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b3232e';
  ctx.beginPath();
  ctx.arc(0, bodyLength * 0.02, 0.052, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-0.035, -bodyLength * 0.2, 0.026, bodyLength * 0.09, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Prop disc, blades and spinner at the nose.
  ctx.fillStyle = 'rgba(230,238,248,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, -bodyLength * 0.74, 0.52, 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,246,252,0.55)';
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.ellipse(0, -bodyLength * 0.74, 0.52, 0.13, 0, Math.PI * 0.08, Math.PI * 0.92);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(43,47,58,0.45)';
  ctx.lineWidth = 0.03;
  const bladeAngle = time * 28;
  for (const offset of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(0, -bodyLength * 0.74);
    ctx.lineTo(Math.cos(bladeAngle + offset) * 0.42, -bodyLength * 0.74 + Math.sin(bladeAngle + offset) * 0.105);
    ctx.stroke();
  }
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.ellipse(0, -bodyLength * 0.74, 0.075, 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.arc(0, -bodyLength * 0.74, 0.032, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawHeroAircraft(ctx, x, y, scale, rollDeg, plane, time) {
  drawFighterPlane(ctx, x, y, scale, rollDeg, plane, time, true);
}

function drawForegroundCloudWisps(ctx, state, weather) {
  drawCloudCluster(ctx, -60, 716, 150, weather, 0.5);
  drawCloudCluster(ctx, 1350, 726, 170, weather, 0.46);
  drawCloudCluster(ctx, 1180, 668, 84, weather, 0.3);
  void state;
}

function drawRainStreaks(ctx, state) {
  ctx.save();
  ctx.strokeStyle = 'rgba(200,225,240,0.34)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 110; i++) {
    const seedX = ((i * 173) % 1280 + state.time * 260) % 1340 - 30;
    const seedY = ((i * 271) % 720 + state.time * 760) % 760 - 20;
    ctx.moveTo(seedX, seedY);
    ctx.lineTo(seedX - 7, seedY + 26);
  }
  ctx.stroke();
  // A darker storm wall on the right.
  const wall = ctx.createLinearGradient(860, 0, 1280, 0);
  wall.addColorStop(0, 'rgba(22,40,58,0)');
  wall.addColorStop(1, 'rgba(22,40,58,0.42)');
  ctx.fillStyle = wall;
  ctx.fillRect(860, 0, 420, FIELD.height);
  ctx.restore();
}

function drawVignette(ctx, weatherKey) {
  const vignette = ctx.createRadialGradient(640, 360, 420, 640, 360, 860);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, weatherKey === 'night' ? 'rgba(2,6,18,0.5)' : 'rgba(24,12,20,0.3)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

/** Lighten or darken a #rrggbb colour by an amount, for painted shading. */
export function shadeColor(hex, amount) {
  const value = parseInt(hex.slice(1), 16);
  const clampChannel = (channel) => Math.max(0, Math.min(255, channel + amount));
  const r = clampChannel((value >> 16) & 255);
  const g = clampChannel((value >> 8) & 255);
  const b = clampChannel(value & 255);
  return `rgb(${r},${g},${b})`;
}
