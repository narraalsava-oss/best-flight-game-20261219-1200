// The archipelago in pseudo-3D chase view: a golden-hour sky over a perspective sea,
// six islands projected as ground polygons with fields, roads, harbors and landing
// strips that converge to the horizon, layered cloud banks with sea shadows, the raider
// carrier and airship, enemy fighters and the crimson hero seen from behind and above
// with dihedral wings, a lit canopy and a blurred prop disc. Everything is projected
// from the pilot's real heading, pitch, roll and altitude, so banking, climbing and
// turning move the horizon, the terrain and the runway the way the pilot flies them.

import { FIELD, WEATHERS } from './config.js';
import { ISLANDS } from './missions.js';
import { AIRCRAFT } from './aircraft.js';
import { bearingDeg, clamp, distanceM, wrapAngleDeg } from './flight-model.js';

const DEG = Math.PI / 180;
const FOCAL_X = 820;
const FOCAL_Y = 460;

/** Where the horizon sits this frame: pitch the nose up and the horizon drops. */
export function horizonYFor(state) {
  return 368 - state.pilot.pitchDeg * 4.2;
}

/**
 * Project a world point (map metres, altitude feet) into screen space from the pilot's
 * chase camera, dividing by the forward distance so ground polygons foreshorten toward
 * the vanishing point. Returns null when the point is behind the wing.
 */
export function projectWorldPoint(state, x, y, altitudeFt) {
  const pilot = state.pilot;
  const dist = Math.max(30, distanceM(pilot.x, pilot.y, x, y));
  const bearing = bearingDeg(pilot.x, pilot.y, x, y);
  const offNoseDeg = wrapAngleDeg(bearing - pilot.headingDeg);
  if (Math.abs(offNoseDeg) > 82) return null;
  const forward = Math.max(80, dist * Math.cos(offNoseDeg * DEG));
  const screenX = FIELD.width / 2 + Math.tan(offNoseDeg * DEG) * FOCAL_X;
  const heightGapM = (altitudeFt - pilot.altitudeFt) * 0.3048;
  const screenY = horizonYFor(state) - (heightGapM / forward) * FOCAL_Y;
  return { x: screenX, y: screenY, dist, offNoseDeg, scale: FOCAL_X / dist };
}

/**
 * Like projectWorldPoint but clamped into a wide offscreen box, so a ground polygon
 * that runs under the aircraft still closes instead of tearing at the frame edge.
 */
function projectGroundPoint(state, x, y, altitudeFt = 0) {
  const pilot = state.pilot;
  const dist = Math.max(30, distanceM(pilot.x, pilot.y, x, y));
  const bearing = bearingDeg(pilot.x, pilot.y, x, y);
  const offNoseDeg = clamp(wrapAngleDeg(bearing - pilot.headingDeg), -84, 84);
  const forward = Math.max(120, dist * Math.cos(offNoseDeg * DEG));
  const heightGapM = (altitudeFt - pilot.altitudeFt) * 0.3048;
  return {
    x: clamp(FIELD.width / 2 + Math.tan(offNoseDeg * DEG) * FOCAL_X, -1700, FIELD.width + 1700),
    y: clamp(horizonYFor(state) - (heightGapM / forward) * FOCAL_Y, -500, 1550),
    dist,
    offNoseDeg,
  };
}

/** Deterministic 0..1 hash, so terrain detail is seeded and never shimmers. */
function seeded01(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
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
  drawDistantMountainRidges(ctx, state, weather, horizonY);
  drawDistantCloudBand(ctx, state, weather, horizonY);
  drawPerspectiveSea(ctx, state, weather, horizonY);
  drawIslandsFarToNear(ctx, state, weather);
  drawCloudShadowsOnSea(ctx, state);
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
    const heroScale = opts.heroScale ?? 205;
    drawHeroGroundShadow(ctx, state, heroX, heroY, heroScale);
    drawWingtipContrails(ctx, state, heroX, heroY, heroScale, pilot.rollDeg);
    drawHeroAircraft(ctx, heroX, heroY, heroScale, pilot.rollDeg, AIRCRAFT[state.selectedAircraft], state.time);
  }
  if (weather.rain) drawRainStreaks(ctx, state);
  drawVignette(ctx, state.weather);
}

function drawSkyAndSun(ctx, state, weather, horizonY) {
  const gradient = ctx.createLinearGradient(0, -260, 0, horizonY + 30);
  gradient.addColorStop(0, weather.skyTop);
  gradient.addColorStop(0.42, weather.skyMid);
  gradient.addColorStop(0.76, weather.skyLow);
  gradient.addColorStop(1, weather.horizonGlow);
  ctx.fillStyle = gradient;
  ctx.fillRect(-520, -320, FIELD.width + 1040, horizonY + 350);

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
    const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 220);
    halo.addColorStop(0, weather.sunHalo);
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 230, sunY - 230, 460, 460);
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

/** Layered ridge silhouettes on the horizon, parallaxing against the heading. */
function drawDistantMountainRidges(ctx, state, weather, horizonY) {
  const layers = [
    { height: 46, alpha: 0.26, color: weather.cloudShade, parallax: 2.2, seed: 7 },
    { height: 30, alpha: 0.4, color: weather.islandFar, parallax: 3.6, seed: 23 },
  ];
  for (const layer of layers) {
    const drift = ((state.pilot.headingDeg * layer.parallax) % 320 + 320) % 320;
    ctx.save();
    ctx.globalAlpha = layer.alpha;
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(-560, horizonY + 4);
    for (let i = 0; i <= 14; i++) {
      const peakX = -560 + i * 160 - drift;
      const peakH = layer.height * (0.45 + seeded01(layer.seed + i * 3.7) * 0.85);
      ctx.lineTo(peakX + 80, horizonY - peakH);
      ctx.lineTo(peakX + 160, horizonY + 4);
    }
    ctx.lineTo(FIELD.width + 560, horizonY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** A permanent cumulus band on the horizon so no quadrant of sky is ever empty. */
function drawDistantCloudBand(ctx, state, weather, horizonY) {
  const drift = (state.pilot.headingDeg * 4.2) % 360;
  for (let i = -1; i < 6; i++) {
    const x = i * 320 - drift + 90;
    const y = horizonY - 74 - ((i * 37 + 20) % 36);
    drawCloudCluster(ctx, x, y, 52 + ((i * 53) % 26), weather, 0.88);
  }
  for (let i = -1; i < 5; i++) {
    const x = i * 380 - (drift * 1.6 % 380) + 200;
    drawCloudCluster(ctx, x, horizonY - 178 - ((i * 29) % 44), 36 + ((i * 41) % 20), weather, 0.55);
  }
}

/**
 * The sea as a perspective plane: depth bands and wave dashes projected from world
 * distances, crowding toward the horizon and spreading under the wing, with the sun's
 * glitter path laid over them.
 */
function drawPerspectiveSea(ctx, state, weather, horizonY) {
  const gradient = ctx.createLinearGradient(0, horizonY, 0, FIELD.height + 260);
  gradient.addColorStop(0, weather.seaFar);
  gradient.addColorStop(0.3, weather.seaNear);
  gradient.addColorStop(1, shadeColor(weather.seaNear, -30));
  ctx.fillStyle = gradient;
  ctx.fillRect(-520, horizonY, FIELD.width + 1040, FIELD.height - horizonY + 320);

  // Wave dashes on projected distance rings: the ground plane's perspective cue.
  const pilot = state.pilot;
  const ringDistances = [520, 780, 1150, 1700, 2500, 3700, 5500, 8200, 12200];
  ctx.lineCap = 'round';
  for (const dist of ringDistances) {
    for (let step = -8; step <= 8; step++) {
      const jitter = seeded01(dist * 0.01 + step * 17.3) - 0.5;
      const bearing = (pilot.headingDeg + step * 7.5 + jitter * 5) * DEG;
      const point = projectGroundPoint(state,
        pilot.x + Math.sin(bearing) * dist, pilot.y - Math.cos(bearing) * dist, 0);
      if (point.y < horizonY + 3 || point.y > FIELD.height + 90) continue;
      if (point.x < -160 || point.x > FIELD.width + 160) continue;
      const w = clamp(15000 / dist, 5, 46);
      ctx.strokeStyle = weather.glitter;
      ctx.globalAlpha = clamp(0.3 - dist / 42000, 0.06, 0.26);
      ctx.lineWidth = clamp(2600 / dist, 1.2, 4.2);
      ctx.beginPath();
      ctx.moveTo(point.x - w / 2, point.y);
      ctx.lineTo(point.x + w / 2, point.y);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // Sun glitter path under the sun, plus seeded sparkles across the water.
  if (state.sunScreenX !== null && state.sunScreenX !== undefined) {
    ctx.fillStyle = weather.glitter;
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const y = horizonY + 10 + t * t * 330;
      const w = 26 + t * 210;
      const wobble = Math.sin(state.time * 1.7 + i * 2.39) * (8 + t * 36);
      ctx.globalAlpha = 0.15 + 0.5 * (1 - t) * (0.6 + 0.4 * Math.sin(state.time * 3 + i));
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
    if (dist > 15500) continue;
    const centre = projectGroundPoint(state, island.x, island.y, 0);
    if (Math.abs(centre.offNoseDeg) > 84 && dist > island.radius * 1.4) continue;
    drawPerspectiveIsland(ctx, state, weather, island, index, dist);
  }
}

/** Projected disc polygon for an island: near shore wide, far shore compressed. */
function islandDiscPolygon(state, island, radiusScale) {
  const points = [];
  const samples = 30;
  for (let i = 0; i < samples; i++) {
    const angle = (i / samples) * Math.PI * 2;
    points.push(projectGroundPoint(state,
      island.x + Math.cos(angle) * island.radius * radiusScale,
      island.y + Math.sin(angle) * island.radius * radiusScale * 0.86, 0));
  }
  return points;
}

function fillPolygon(ctx, points) {
  ctx.beginPath();
  points.forEach((point, i) => {
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
  ctx.fill();
}

/**
 * One island as recognisable terrain: surf and beach ring, green ground plane with
 * field patches and a coast road, hill contours or a far peak, tree speckle, harbor
 * houses, a lighthouse and its landing strip converging ahead of the pilot.
 */
function drawPerspectiveIsland(ctx, state, weather, island, index, dist) {
  const far = dist > 6500;
  ctx.save();
  // Surf ring, then beach, then the green ground plane itself.
  ctx.fillStyle = 'rgba(240,250,248,0.45)';
  fillPolygon(ctx, islandDiscPolygon(state, island, 1.07));
  ctx.fillStyle = weather.beach;
  fillPolygon(ctx, islandDiscPolygon(state, island, 1.0));
  const ground = ctx.createLinearGradient(0, horizonYFor(state), 0, FIELD.height);
  ground.addColorStop(0, far ? weather.islandFar : shadeColor(weather.islandNear, 16));
  ground.addColorStop(1, far ? weather.islandNear : weather.islandDark);
  ctx.fillStyle = ground;
  fillPolygon(ctx, islandDiscPolygon(state, island, 0.9));

  if (dist < 9500) drawIslandFieldPatches(ctx, state, weather, island, index);
  if (dist < 9000) drawIslandCoastRoad(ctx, state, island, index, dist);
  if (dist > 3800) drawIslandPeak(ctx, state, weather, island, index, dist);
  else drawIslandHillContours(ctx, state, weather, island);
  if (dist < 7800) drawIslandTreeSpeckle(ctx, state, weather, island, index);
  if (!far) {
    drawHarborHouses(ctx, state, index, dist);
    drawIslandLighthouse(ctx, state, island, index, dist);
  }
  drawIslandRunway(ctx, state, weather, island, dist);

  // Distance haze so far islands sit back in the golden air.
  if (dist > 4200) {
    ctx.globalAlpha = clamp((dist - 4200) / 26000, 0, 0.34);
    ctx.fillStyle = weather.horizonGlow;
    fillPolygon(ctx, islandDiscPolygon(state, island, 1.0));
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** Field patches: rotated world rectangles projected onto the ground plane. */
function drawIslandFieldPatches(ctx, state, weather, island, index) {
  const palette = [
    shadeColor(weather.islandNear, 30), shadeColor(weather.islandNear, 8),
    shadeColor(weather.beach, -26), shadeColor(weather.islandDark, 26),
    shadeColor(weather.islandNear, 48),
  ];
  for (let i = 0; i < 16; i++) {
    const seed = index * 101 + i * 13.7;
    const angle = seeded01(seed) * Math.PI * 2;
    const offset = island.radius * (0.14 + seeded01(seed + 1) * 0.58);
    const cx = island.x + Math.cos(angle) * offset;
    const cy = island.y + Math.sin(angle) * offset * 0.86;
    const halfW = 170 + seeded01(seed + 2) * 300;
    const halfH = 120 + seeded01(seed + 3) * 220;
    const rot = seeded01(seed + 4) * Math.PI;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
      const lx = sx * halfW;
      const ly = sy * halfH;
      return projectGroundPoint(state,
        cx + lx * Math.cos(rot) - ly * Math.sin(rot),
        cy + lx * Math.sin(rot) + ly * Math.cos(rot), 0);
    });
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = palette[i % palette.length];
    fillPolygon(ctx, corners);
  }
  ctx.globalAlpha = 1;
}

/** A pale coast road from the harbor, past the strip, toward the hills. */
function drawIslandCoastRoad(ctx, state, island, index, dist) {
  const harborAngle = seeded01(index * 31 + 5) * Math.PI * 2;
  const runway = islandRunwayGeometry(island);
  const waypoints = [
    [island.x + Math.cos(harborAngle) * island.radius * 0.72,
      island.y + Math.sin(harborAngle) * island.radius * 0.62],
    [runway.x - runway.dirX * runway.lengthM * 0.62, runway.y - runway.dirY * runway.lengthM * 0.62],
    [runway.x + runway.sideX * 190, runway.y + runway.sideY * 190],
    [island.x - Math.cos(harborAngle) * island.radius * 0.4,
      island.y - Math.sin(harborAngle) * island.radius * 0.34],
  ].map(([x, y]) => projectGroundPoint(state, x, y, 0));
  ctx.strokeStyle = 'rgba(238,220,180,0.75)';
  ctx.lineWidth = clamp(10000 / dist, 1.6, 7);
  ctx.lineCap = 'round';
  ctx.beginPath();
  waypoints.forEach((point, i) => {
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
}

/** Hill contour rings on a near island, where a full peak would swallow the strip. */
function drawIslandHillContours(ctx, state, weather, island) {
  ctx.strokeStyle = shadeColor(weather.islandDark, -6);
  ctx.globalAlpha = 0.4;
  for (const scale of [0.62, 0.46, 0.3]) {
    const points = islandDiscPolygon(state, island, scale);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    points.forEach((point, i) => {
      if (i === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** A far island's peak: shaded faces, a lit ridge and a pale cap on the tallest. */
function drawIslandPeak(ctx, state, weather, island, index, dist) {
  const pilot = state.pilot;
  const viewBearing = bearingDeg(pilot.x, pilot.y, island.x, island.y) * DEG;
  const perpX = Math.cos(viewBearing);
  const perpY = Math.sin(viewBearing);
  const summitAltFt = 500 + island.peak * 1650;
  const summit = projectGroundPoint(state,
    island.x + perpX * island.radius * (seeded01(index * 7 + 2) - 0.5) * 0.3,
    island.y + perpY * island.radius * (seeded01(index * 7 + 2) - 0.5) * 0.26, summitAltFt);
  const baseHalf = island.radius * 0.36;
  const baseLeft = projectGroundPoint(state, island.x - perpX * baseHalf, island.y - perpY * baseHalf, 0);
  const baseRight = projectGroundPoint(state, island.x + perpX * baseHalf, island.y + perpY * baseHalf, 0);
  const baseCentre = projectGroundPoint(state, island.x, island.y, 0);
  ctx.fillStyle = shadeColor(weather.islandDark, 4);
  fillPolygon(ctx, [baseLeft, summit, baseCentre]);
  ctx.fillStyle = shadeColor(weather.islandNear, 30);
  fillPolygon(ctx, [baseCentre, summit, baseRight]);
  ctx.strokeStyle = 'rgba(255,240,210,0.5)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(summit.x, summit.y);
  ctx.lineTo(baseCentre.x, baseCentre.y);
  ctx.stroke();
  if (island.peak >= 0.85) {
    const capY = summit.y + (baseCentre.y - summit.y) * 0.3;
    const capHalf = Math.abs(baseRight.x - baseLeft.x) * 0.09;
    ctx.fillStyle = 'rgba(244,247,250,0.92)';
    fillPolygon(ctx, [
      { x: summit.x - capHalf, y: capY }, summit, { x: summit.x + capHalf, y: capY },
      { x: summit.x, y: capY - (baseCentre.y - summit.y) * 0.08 },
    ]);
  }
  void dist;
}

/** Tree speckle projected on the ground plane, seeded so it never shimmers. */
function drawIslandTreeSpeckle(ctx, state, weather, island, index) {
  ctx.fillStyle = shadeColor(weather.islandDark, -10);
  for (let i = 0; i < 64; i++) {
    const seed = index * 211 + i * 7.9;
    const angle = seeded01(seed) * Math.PI * 2;
    const offset = island.radius * Math.sqrt(seeded01(seed + 1)) * 0.8;
    const point = projectWorldPoint(state,
      island.x + Math.cos(angle) * offset, island.y + Math.sin(angle) * offset * 0.86, 0);
    if (!point || point.y > FIELD.height + 30) continue;
    const size = clamp(5600 / point.dist, 1.8, 8.5);
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(point.x, point.y - size * 1.8);
    ctx.lineTo(point.x - size, point.y);
    ctx.lineTo(point.x + size, point.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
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

/** The harbor lighthouse, standing on the shore point it really occupies. */
function drawIslandLighthouse(ctx, state, island, index, dist) {
  const angle = seeded01(index * 41 + 9) * Math.PI * 2;
  const point = projectWorldPoint(state,
    island.x + Math.cos(angle) * island.radius * 0.88,
    island.y + Math.sin(angle) * island.radius * 0.76, 0);
  if (!point) return;
  const h = clamp(150000 / dist, 16, 86);
  const x = point.x;
  const baseY = point.y;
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

/** Strip geometry for an island: centre, heading vectors and painted size. */
function islandRunwayGeometry(island) {
  const heading = island.runwayHeading * DEG;
  return {
    x: island.x,
    y: island.y + island.radius * 0.18,
    headingDeg: island.runwayHeading,
    dirX: Math.sin(heading),
    dirY: -Math.cos(heading),
    sideX: Math.cos(heading),
    sideY: Math.sin(heading),
    lengthM: 1150,
    widthM: 170,
  };
}

/**
 * The landing strip as a perspective trapezoid on the ground plane: threshold
 * stripes, centreline dashes, edge lights, a runway number and, when the strip is
 * the one ahead, a name pill — the landing half of the flight, readable in frame.
 */
function drawIslandRunway(ctx, state, weather, island, dist) {
  const runway = islandRunwayGeometry(island);
  const half = runway.lengthM / 2;
  const halfW = runway.widthM / 2;
  const corner = (along, side) => projectGroundPoint(state,
    runway.x + runway.dirX * along + runway.sideX * side,
    runway.y + runway.dirY * along + runway.sideY * side, 0);
  const nearLeft = corner(-half, -halfW);
  const nearRight = corner(-half, halfW);
  const farRight = corner(half, halfW);
  const farLeft = corner(half, -halfW);
  if (Math.abs(nearLeft.offNoseDeg) > 84 && Math.abs(farLeft.offNoseDeg) > 84) return;

  // Apron shoulder, then the asphalt trapezoid itself.
  ctx.fillStyle = 'rgba(232,207,158,0.55)';
  fillPolygon(ctx, [corner(-half - 60, -halfW - 46), corner(-half - 60, halfW + 46),
    corner(half + 60, halfW + 46), corner(half + 60, -halfW - 46)]);
  const asphalt = ctx.createLinearGradient(0, farLeft.y, 0, nearLeft.y);
  asphalt.addColorStop(0, '#565d68');
  asphalt.addColorStop(1, '#333943');
  ctx.fillStyle = asphalt;
  fillPolygon(ctx, [nearLeft, nearRight, farRight, farLeft]);
  ctx.strokeStyle = 'rgba(244,247,250,0.8)';
  ctx.lineWidth = clamp(5200 / dist, 1.2, 3);
  ctx.beginPath();
  ctx.moveTo(nearLeft.x, nearLeft.y);
  ctx.lineTo(farLeft.x, farLeft.y);
  ctx.moveTo(nearRight.x, nearRight.y);
  ctx.lineTo(farRight.x, farRight.y);
  ctx.stroke();

  // Threshold stripes at both ends, painted as ground quads so they foreshorten.
  ctx.fillStyle = 'rgba(244,247,250,0.92)';
  for (const endSign of [-1, 1]) {
    for (let stripe = -2; stripe <= 2; stripe++) {
      const along0 = endSign * (half - 96);
      const along1 = endSign * (half - 26);
      const side0 = stripe * 27 - 8;
      const side1 = stripe * 27 + 8;
      fillPolygon(ctx, [corner(along0, side0), corner(along0, side1),
        corner(along1, side1), corner(along1, side0)]);
    }
  }
  // Centreline dashes converging with the strip.
  for (let i = 0; i < 7; i++) {
    const along0 = -half + 150 + i * 128;
    fillPolygon(ctx, [corner(along0, -6), corner(along0, 6),
      corner(along0 + 64, 6), corner(along0 + 64, -6)]);
  }
  // Edge lights down both sides.
  ctx.fillStyle = '#ffd98a';
  for (let i = 0; i <= 8; i++) {
    const along = -half + (i / 8) * runway.lengthM;
    for (const side of [-halfW - 22, halfW + 22]) {
      const light = corner(along, side);
      ctx.beginPath();
      ctx.arc(light.x, light.y, clamp(2600 / light.dist, 1.5, 4.2), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const centre = projectWorldPoint(state, runway.x, runway.y, 0);
  if (!centre || dist > 5200 || Math.abs(centre.offNoseDeg) > 46) return;
  // Runway number painted near the far threshold, lying along the strip.
  const farCentre = corner(half - 190, 0);
  const nearCentre = corner(-half + 190, 0);
  const stripAngle = Math.atan2(farCentre.y - nearCentre.y, farCentre.x - nearCentre.x);
  const numberSize = clamp(52000 / dist, 11, 30);
  ctx.save();
  ctx.translate(farCentre.x, farCentre.y);
  ctx.rotate(stripAngle + Math.PI / 2);
  ctx.font = `800 ${Math.round(numberSize)}px "Arial Narrow", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(244,247,250,0.95)';
  ctx.fillText(String(Math.round(runway.headingDeg / 10) % 36 || 36).padStart(2, '0'), 0, 0);
  ctx.restore();

  // Name pill clear of the strip: beside it when aligned, above it when crossing.
  const aligned = Math.abs(wrapAngleDeg(runway.headingDeg - state.pilot.headingDeg)) < 38;
  const labelX = clamp(farCentre.x + (aligned ? -188 : -34), 140, FIELD.width - 140);
  const labelY = clamp(farCentre.y - 46, 96, FIELD.height - 110);
  const label = `${island.name} STRIP · RWY ${String(Math.round(runway.headingDeg / 10) % 36 || 36).padStart(2, '0')}`;
  ctx.font = '700 15px "Arial Narrow", Arial, sans-serif';
  const w = ctx.measureText(label).width + 26;
  ctx.fillStyle = 'rgba(8,14,24,0.78)';
  roundedPanel(ctx, labelX - w / 2, labelY - 14, w, 28, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.85)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, labelX, labelY + 0.5);
  void weather;
}


/** Soft cloud shadows drifting on the sea and islands: depth you can read. */
function drawCloudShadowsOnSea(ctx, state) {
  for (const cloud of state.decor.clouds) {
    const point = projectWorldPoint(state, cloud.x, cloud.y, 0);
    if (!point || point.dist > 9500 || point.dist < 700) continue;
    const rx = clamp(cloud.scale * 340000 / point.dist, 26, 230);
    ctx.fillStyle = 'rgba(10,24,38,0.16)';
    ctx.beginPath();
    ctx.ellipse(point.x + rx * 0.24, point.y, rx, rx * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWorldClouds(ctx, state, weather) {
  const sorted = state.decor.clouds
    .map((cloud) => ({ cloud, point: projectWorldPoint(state, cloud.x, cloud.y, cloud.altitudeFt) }))
    .filter((entry) => entry.point && entry.point.dist < 11500 && entry.point.dist > 420)
    .sort((a, b) => b.point.dist - a.point.dist);
  for (const { cloud, point } of sorted.slice(0, 12)) {
    const scale = clamp(cloud.scale * 30000 / point.dist, 14, 132);
    drawCloudCluster(ctx, point.x, point.y, scale, weather, clamp(1.15 - point.dist / 12000, 0.35, 0.96));
  }
}

function drawCarrierInWorld(ctx, state, weather) {
  const carrier = state.carrier;
  const point = projectWorldPoint(state, carrier.x, carrier.y, 0);
  if (!point) return;
  const scale = clamp(540000 / point.dist, 34, 400);
  drawCarrier(ctx, point.x, point.y, scale, carrier.headingDeg - state.pilot.headingDeg, weather, state.time);
}

function drawAirshipInWorld(ctx, state, weather) {
  const airship = state.airship;
  const point = projectWorldPoint(state, airship.x, airship.y, airship.altitudeFt);
  if (!point) return;
  const scale = clamp(330000 / point.dist, 40, 430);
  drawAirship(ctx, point.x, point.y, scale, state.weather === 'night', state.time);
}

/** Target rings as perspective ellipses ahead of the nose, chevrons showing the way. */
function drawRingCourse(ctx, state) {
  const next = state.rings.find((ring) => !ring.passed);
  const sorted = [...state.rings].sort((a, b) =>
    distanceM(state.pilot.x, state.pilot.y, b.x, b.y) - distanceM(state.pilot.x, state.pilot.y, a.x, a.y));
  for (const ring of sorted) {
    const point = projectWorldPoint(state, ring.x, ring.y, ring.altitudeFt);
    if (!point) continue;
    const radius = clamp(150000 / point.dist, 12, 205);
    const radiusX = radius * 0.66;
    const isNext = ring === next;
    ctx.save();
    ctx.globalAlpha = ring.passed ? 0.28 : 1;
    ctx.strokeStyle = isNext ? '#ffc95e' : 'rgba(255,201,94,0.55)';
    ctx.lineWidth = clamp(radius * 0.085, 2.4, 12);
    ctx.shadowColor = 'rgba(255,180,60,0.8)';
    ctx.shadowBlur = isNext ? 18 : 6;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, radiusX, radius, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,243,196,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 9]);
    ctx.lineDashOffset = -state.time * 26;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, radiusX, radius, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (radius > 34) {
      ctx.fillStyle = isNext ? '#ffc95e' : 'rgba(255,201,94,0.6)';
      for (const side of [-1, 1]) {
        const cx = point.x + side * radiusX;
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
    const scale = clamp(98000 / point.dist, 12, 118);
    const yaw = Math.sin(wrapAngleDeg(enemy.headingDeg - state.pilot.headingDeg) * DEG);
    drawChaseAircraft(ctx, point.x, point.y, scale, enemy.rollDeg,
      { body: '#3d5a66', accent: '#e8875a', trim: '#1d3038', silhouette: 2 }, state.time, false, yaw);
  }
}

function drawAllyPlane(ctx, state) {
  const ally = state.ally;
  const point = projectWorldPoint(state, ally.x, ally.y, ally.altitudeFt);
  if (!point) return;
  const scale = clamp(98000 / point.dist, 12, 112);
  const yaw = Math.sin(wrapAngleDeg(ally.headingDeg - state.pilot.headingDeg) * DEG);
  drawChaseAircraft(ctx, point.x, point.y, scale, ally.rollDeg,
    { body: '#e8e2d4', accent: '#2e7d8c', trim: '#b3232e', silhouette: 1 }, state.time, false, yaw);
}

/** The hero's shadow racing over sea and fields below, offset toward the sun side. */
function drawHeroGroundShadow(ctx, state, heroX, heroY, heroScale) {
  const altitudeRatio = clamp(state.pilot.altitudeFt / 9000, 0.25, 1);
  const shadowX = heroX + heroScale * 0.42;
  const shadowY = heroY + heroScale * 0.88;
  ctx.save();
  ctx.fillStyle = `rgba(8,18,30,${0.22 - altitudeRatio * 0.09})`;
  for (const [rx, ry, alpha] of [[0.86, 0.15, 0.5], [0.62, 0.11, 0.7], [0.4, 0.08, 0.9]]) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(shadowX, shadowY, heroScale * rx, heroScale * ry, -state.pilot.rollDeg * 0.3 * DEG, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Twin contrail ribbons curling from the chase view's raised wingtips. */
function drawWingtipContrails(ctx, state, heroX, heroY, heroScale, rollDeg) {
  ctx.save();
  ctx.lineCap = 'round';
  const bank = rollDeg * 0.55 * DEG;
  for (const side of [-1, 1]) {
    const tipLocalX = side * heroScale * 0.99;
    const tipLocalY = -heroScale * 0.21;
    const tipX = heroX + tipLocalX * Math.cos(bank) - tipLocalY * Math.sin(bank);
    const tipY = heroY + tipLocalX * Math.sin(bank) + tipLocalY * Math.cos(bank);
    for (let layer = 0; layer < 3; layer++) {
      ctx.strokeStyle = `rgba(255,244,226,${0.32 - layer * 0.09})`;
      ctx.lineWidth = 6.5 - layer * 1.7;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.bezierCurveTo(
        tipX + side * 40, tipY + 58,
        tipX + side * 118, tipY + 88 + Math.sin(state.time * 1.3 + side) * 7,
        tipX + side * 224, tipY + 158,
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * A dieselpunk prop-fighter from behind and above in three-quarter chase view:
 * dihedral wings with panel lines, invasion stripes and foreshortened roundels, a
 * shaded fuselage under a glass canopy, tail fin and stabilisers, exhaust flames,
 * underwing missiles and a translucent prop disc at the nose. The hero flies it
 * detailed; enemies and the mail plane fly the same built shape at distance.
 */
export function drawChaseAircraft(ctx, x, y, scale, rollDeg, colors, time, detailed, yaw = 0.18) {
  const silhouette = colors.silhouette ?? 0;
  const span = [1, 1.1, 0.9, 0.96][silhouette];
  const noseX = yaw * 0.13;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rollDeg * 0.55 * DEG);
  ctx.scale(scale, scale);

  const wingShape = (side) => {
    const tipX = side * span * (1 - side * yaw * 0.07);
    ctx.beginPath();
    ctx.moveTo(side * 0.09, -0.13);
    ctx.lineTo(tipX, -0.31);
    ctx.quadraticCurveTo(tipX + side * 0.035, -0.24, tipX - side * 0.02, -0.13);
    ctx.lineTo(side * 0.11, 0.2);
    ctx.closePath();
    return tipX;
  };

  // Underwing stores first, so the wing root overlaps their rails.
  if (detailed) {
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#c9a24d';
      ctx.fillRect(side * 0.44 - 0.014, 0.02, 0.028, 0.1);
      ctx.fillStyle = '#eef1f5';
      roundedPanel(ctx, side * 0.44 - 0.038, -0.05, 0.076, 0.3, 0.032);
      ctx.fill();
      ctx.fillStyle = '#b3232e';
      ctx.beginPath();
      ctx.moveTo(side * 0.44 - 0.038, -0.05);
      ctx.lineTo(side * 0.44, -0.14);
      ctx.lineTo(side * 0.44 + 0.038, -0.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#39424f';
      ctx.fillRect(side * 0.44 - 0.075, 0.19, 0.15, 0.045);
    }
  }

  // Tailplane with cream tips, low behind the fuselage.
  for (const side of [-1, 1]) {
    ctx.fillStyle = shadeColor(colors.body, -16);
    ctx.beginPath();
    ctx.moveTo(side * 0.05, 0.3);
    ctx.lineTo(side * 0.47, 0.2);
    ctx.quadraticCurveTo(side * 0.5, 0.26, side * 0.45, 0.31);
    ctx.lineTo(side * 0.06, 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.moveTo(side * 0.36, 0.225);
    ctx.lineTo(side * 0.47, 0.2);
    ctx.quadraticCurveTo(side * 0.5, 0.26, side * 0.45, 0.31);
    ctx.lineTo(side * 0.36, 0.325);
    ctx.closePath();
    ctx.fill();
  }

  // Dihedral wings: lit top surface, dark trailing edge, stripes, roundels, guns.
  for (const side of [-1, 1]) {
    const tipX = wingShape(side);
    const wingGradient = ctx.createLinearGradient(0, -0.34, 0, 0.24);
    wingGradient.addColorStop(0, shadeColor(colors.body, 42));
    wingGradient.addColorStop(0.55, colors.body);
    wingGradient.addColorStop(1, shadeColor(colors.body, -40));
    ctx.fillStyle = wingGradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,18,28,0.5)';
    ctx.lineWidth = 0.014;
    ctx.stroke();
    ctx.save();
    wingShape(side);
    ctx.clip();
    ctx.fillStyle = colors.accent;
    ctx.fillRect(side > 0 ? span * 0.54 : -span * 0.72, -0.42, span * 0.18, 0.72);
    ctx.fillStyle = colors.trim;
    ctx.fillRect(side > 0 ? span * 0.87 : -span * 1.04, -0.42, span * 0.17, 0.72);
    ctx.strokeStyle = 'rgba(16,18,28,0.34)';
    ctx.lineWidth = 0.01;
    for (const rib of [0.3, 0.46, 0.8]) {
      ctx.beginPath();
      ctx.moveTo(side * span * rib, -0.34);
      ctx.lineTo(side * span * rib, 0.24);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(side * 0.14, 0.1);
    ctx.lineTo(tipX - side * 0.04, -0.1);
    ctx.stroke();
    ctx.restore();
    // Rim light on the leading edge.
    ctx.strokeStyle = 'rgba(255,224,170,0.55)';
    ctx.lineWidth = 0.016;
    ctx.beginPath();
    ctx.moveTo(side * 0.09, -0.13);
    ctx.lineTo(tipX, -0.31);
    ctx.stroke();
    // Foreshortened roundel.
    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.ellipse(side * span * 0.76, -0.185, 0.092, 0.052, side * -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors.body === '#b3232e' || colors.body === '#8f1d27' ? '#2e7d8c' : '#b3232e';
    ctx.beginPath();
    ctx.ellipse(side * span * 0.76, -0.185, 0.048, 0.027, side * -0.18, 0, Math.PI * 2);
    ctx.fill();
    // Gun barrels in the leading edge and a lit wingtip.
    ctx.strokeStyle = '#22262f';
    ctx.lineWidth = 0.02;
    for (const gunAt of [0.34, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(side * span * gunAt, -0.13 - gunAt * 0.17);
      ctx.lineTo(side * span * gunAt + side * 0.012, -0.21 - gunAt * 0.17);
      ctx.stroke();
    }
    ctx.fillStyle = side < 0 ? '#ff5348' : '#59ff8a';
    ctx.beginPath();
    ctx.arc(tipX - side * 0.015, -0.22, 0.022, 0, Math.PI * 2);
    ctx.fill();
  }

  // Prop blur disc behind the nose.
  ctx.fillStyle = 'rgba(230,238,248,0.1)';
  ctx.beginPath();
  ctx.ellipse(noseX, -0.62, 0.3, 0.29, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,246,252,0.42)';
  ctx.lineWidth = 0.016;
  ctx.beginPath();
  ctx.ellipse(noseX, -0.62, 0.3, 0.29, 0, Math.PI * 0.9, Math.PI * 1.95);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(43,47,58,0.4)';
  ctx.lineWidth = 0.028;
  for (let blade = 0; blade < 3; blade++) {
    const angle = time * 30 + blade * Math.PI * 2 / 3;
    ctx.beginPath();
    ctx.moveTo(noseX, -0.62);
    ctx.lineTo(noseX + Math.cos(angle) * 0.27, -0.62 + Math.sin(angle) * 0.26);
    ctx.stroke();
  }

  // Fuselage: narrow at the prop, deep at the canopy, tapering to the tail.
  const bodyGradient = ctx.createLinearGradient(-0.18, 0, 0.2, 0);
  bodyGradient.addColorStop(0, shadeColor(colors.body, -44));
  bodyGradient.addColorStop(0.45, shadeColor(colors.body, 30));
  bodyGradient.addColorStop(1, shadeColor(colors.body, -26));
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  ctx.moveTo(noseX - 0.075, -0.66);
  ctx.quadraticCurveTo(noseX - 0.16, -0.42, -0.155, -0.08);
  ctx.quadraticCurveTo(-0.14, 0.24, -0.055, 0.45);
  ctx.lineTo(0.055, 0.45);
  ctx.quadraticCurveTo(0.14, 0.24, 0.155, -0.08);
  ctx.quadraticCurveTo(noseX + 0.16, -0.42, noseX + 0.075, -0.66);
  ctx.quadraticCurveTo(noseX, -0.72, noseX - 0.075, -0.66);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,18,28,0.45)';
  ctx.lineWidth = 0.013;
  ctx.stroke();
  // Cream spine stripe and panel arcs.
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.moveTo(noseX - 0.032, -0.64);
  ctx.quadraticCurveTo(-0.04, -0.2, -0.03, 0.3);
  ctx.lineTo(0.03, 0.3);
  ctx.quadraticCurveTo(0.04, -0.2, noseX + 0.032, -0.64);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,18,28,0.32)';
  ctx.lineWidth = 0.01;
  for (const panelY of [-0.44, 0.16, 0.32]) {
    ctx.beginPath();
    ctx.ellipse(panelY < 0 ? noseX * 0.6 : 0, panelY, panelY < 0 ? 0.125 : 0.105, 0.035, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }

  // Exhaust stacks with flickering flame tips.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#2b2f3a';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(side * 0.155, -0.4 + i * 0.085, 0.026, 0.045, side * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    if (detailed) {
      const flicker = 0.75 + 0.25 * Math.sin(time * 34 + side * 2.1);
      ctx.fillStyle = `rgba(255,154,60,${0.5 * flicker})`;
      ctx.beginPath();
      ctx.moveTo(side * 0.16, -0.3);
      ctx.lineTo(side * 0.21, -0.16 + 0.05 * flicker);
      ctx.lineTo(side * 0.13, -0.18);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Tail fin with rudder stripes and roundel, rising behind the canopy.
  ctx.fillStyle = shadeColor(colors.body, -8);
  ctx.beginPath();
  ctx.moveTo(-0.045, 0.45);
  ctx.quadraticCurveTo(-0.07, 0.02, -0.005, -0.1);
  ctx.quadraticCurveTo(0.07, 0.02, 0.06, 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(16,18,28,0.45)';
  ctx.lineWidth = 0.012;
  ctx.stroke();
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.moveTo(0.018, 0.45);
  ctx.quadraticCurveTo(0.035, 0.1, 0.06, 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors.accent;
  ctx.fillRect(-0.052, 0.3, 0.112, 0.045);
  ctx.beginPath();
  ctx.ellipse(-0.008, 0.13, 0.026, 0.05, 0, 0, Math.PI * 2);
  ctx.fill();

  // Glass canopy: sky reflection, frame, helmet and glint.
  const canopy = ctx.createLinearGradient(-0.1, -0.38, 0.12, 0.02);
  canopy.addColorStop(0, '#d8f2f8');
  canopy.addColorStop(0.45, '#3d8cae');
  canopy.addColorStop(1, '#14384f');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(noseX * 0.55, -0.17, 0.104, 0.215, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = 0.02;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20,24,34,0.55)';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.ellipse(noseX * 0.55, -0.17, 0.104, 0.215, 0, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  ctx.fillStyle = '#f2e3c2';
  ctx.beginPath();
  ctx.arc(noseX * 0.55, -0.06, 0.052, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b3232e';
  ctx.beginPath();
  ctx.arc(noseX * 0.55, -0.06, 0.052, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.ellipse(noseX * 0.55 - 0.038, -0.29, 0.026, 0.085, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Spinner cone over the prop hub.
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.ellipse(noseX, -0.64, 0.062, 0.085, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.trim;
  ctx.beginPath();
  ctx.arc(noseX, -0.66, 0.026, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawHeroAircraft(ctx, x, y, scale, rollDeg, plane, time) {
  drawChaseAircraft(ctx, x, y, scale, rollDeg, plane, time, true, 0.18);
}

function drawForegroundCloudWisps(ctx, state, weather) {
  drawCloudCluster(ctx, -70, 724, 128, weather, 0.42);
  drawCloudCluster(ctx, 1360, 732, 146, weather, 0.4);
  drawCloudCluster(ctx, 1210, 682, 66, weather, 0.24);
  void state;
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
