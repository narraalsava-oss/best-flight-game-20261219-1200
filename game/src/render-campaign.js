// The campaign chart and the boss: left, a navigator's chart of 6 islands and 18 sortie
// nodes — reef rings, runways, harbors, shipping lanes, a goal icon and a readable number
// on every node, and each island tagged with its final sortie's weather; right, the raider
// airship over the night harbor under searchlights while the crimson ace dives in with
// tracers. Scope and scale in one frame, in the fourth palette of the sheet.

import { HUD_COLORS, WEATHERS } from './config.js';
import { AIRCRAFT, LOADOUT_PARTS } from './aircraft.js';
import { ISLANDS, SORTIES } from './missions.js';
import { drawAirship, drawCloudCluster, drawFighterPlane, roundedPanel } from './render-scene.js';
import { drawLabel, drawMono, drawPanel } from './render-hud.js';

const MAP = { x: 24, y: 96, w: 676, h: 524 };
const WEATHER_TAG = {
  golden: { label: 'GOLDEN', color: '#ffc95e' },
  storm: { label: 'STORM', color: '#aef3ff' },
  dawn: { label: 'DAWN', color: '#ffb08a' },
  night: { label: 'NIGHT', color: '#c9b8ff' },
};

/** Screen position of each island on the chart (north up). */
export function islandChartPoint(islandIndex) {
  const island = ISLANDS[islandIndex];
  return {
    x: MAP.x + 62 + ((island.x - 1600) / 12800) * (MAP.w - 124),
    y: MAP.y + 58 + ((island.y - 1200) / 12800) * (MAP.h - 128),
  };
}

/** Screen position of each of the 18 sortie nodes, three around every island. */
export function sortieNodePoint(sortieIndex) {
  const sortie = SORTIES[sortieIndex];
  const center = islandChartPoint(sortie.islandIndex);
  const slot = sortieIndex % 3;
  const offsets = [[-56, 32], [0, -50], [56, 32]];
  return { x: center.x + offsets[slot][0], y: center.y + offsets[slot][1] };
}

export function drawCampaignScreen(ctx, state) {
  drawChartBackdrop(ctx, state);
  drawLabel(ctx, `CAMPAIGN — ${state.profile.completedSorties}/18 SORTIES`, 36, 44, 34, HUD_COLORS.text);
  drawLabel(ctx, '6 ISLANDS · 4 WEATHERS · ONE RAIDER AIRSHIP', 38, 74, 15, HUD_COLORS.objective);
  drawPanel(ctx, 906, 18, 350, 70);
  drawLabel(ctx, 'TOTAL SCORE', 924, 40, 14, HUD_COLORS.muted);
  drawMono(ctx, state.profile.totalScore.toLocaleString('en-US'), 1238, 40, 22, HUD_COLORS.objective, 'right');
  drawLabel(ctx, `${AIRCRAFT[state.selectedAircraft].name} READY`, 1238, 68, 15, HUD_COLORS.playerData, 'right');
  drawArchipelagoChart(ctx, state);
  drawBossVignette(ctx, state);
  drawSortieBriefing(ctx, state);
  drawLabel(ctx, 'ARROWS OR CLICK TO CHOOSE A SORTIE · ENTER TO LAUNCH · ESC FOR HANGAR', 36, 656, 15, HUD_COLORS.muted);
  drawLabel(ctx, '✓ FLOWN · GOLD = NEXT SORTIE · DARK = LOCKED · BADGE = GOAL · ISLAND TAG = FINAL WEATHER',
    36, 690, 14, 'rgba(185,198,212,0.8)');
}

function drawChartBackdrop(ctx, state) {
  const gradient = ctx.createLinearGradient(0, 0, 0, 720);
  gradient.addColorStop(0, '#0d1b2e');
  gradient.addColorStop(0.6, '#14304a');
  gradient.addColorStop(1, '#0a2436');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1280, 720);
  for (const star of state.decor.stars.slice(0, 90)) {
    ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(state.time + star.twinkle));
    ctx.fillStyle = '#cfe0f4';
    ctx.beginPath();
    ctx.arc(star.x * 1280, star.y * 300, star.size * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawArchipelagoChart(ctx, state) {
  ctx.save();
  const sea = ctx.createLinearGradient(0, MAP.y, 0, MAP.y + MAP.h);
  sea.addColorStop(0, '#1a5a76');
  sea.addColorStop(0.55, '#17506b');
  sea.addColorStop(1, '#123f5c');
  ctx.fillStyle = sea;
  roundedPanel(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 14);
  ctx.fill();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.beginPath();
  roundedPanel(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 14);
  ctx.clip();
  // Chart graticule, depth shading and degree labels.
  ctx.strokeStyle = 'rgba(174,243,255,0.13)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(MAP.x + i * MAP.w / 8, MAP.y);
    ctx.lineTo(MAP.x + i * MAP.w / 8, MAP.y + MAP.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(MAP.x, MAP.y + i * MAP.h / 8);
    ctx.lineTo(MAP.x + MAP.w, MAP.y + i * MAP.h / 8);
    ctx.stroke();
  }
  const depth = ctx.createRadialGradient(MAP.x + MAP.w / 2, MAP.y + MAP.h / 2, 60, MAP.x + MAP.w / 2, MAP.y + MAP.h / 2, 520);
  depth.addColorStop(0, 'rgba(90,180,200,0.2)');
  depth.addColorStop(1, 'rgba(4,20,34,0.42)');
  ctx.fillStyle = depth;
  ctx.fillRect(MAP.x, MAP.y, MAP.w, MAP.h);
  drawLabel(ctx, 'THE EMBER ARCHIPELAGO', MAP.x + 20, MAP.y + 34, 15, 'rgba(242,227,194,0.9)');

  drawSeaDetail(ctx);
  ISLANDS.forEach((island, index) => drawChartIsland(ctx, island, index));
  // Dashed route through all 18 sorties in order, kept light so the islands stay readable.
  ctx.strokeStyle = 'rgba(255,201,94,0.6)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  SORTIES.forEach((sortie, index) => {
    const point = sortieNodePoint(index);
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
  ctx.setLineDash([]);

  SORTIES.forEach((sortie, index) => drawSortieNode(ctx, state, index));
  drawCompassRose(ctx, MAP.x + MAP.w - 58, MAP.y + 62, 32);
  drawScaleBar(ctx, MAP.x + MAP.w - 128, MAP.y + MAP.h - 18);
  ctx.restore();
}

/** Shipping lanes with little freighters, wave marks and depth contours: a lived-in sea. */
function drawSeaDetail(ctx) {
  const lane = (points, color) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 7]);
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length - 1; i++) {
      const midX = (points[i][0] + points[i + 1][0]) / 2;
      const midY = (points[i][1] + points[i + 1][1]) / 2;
      ctx.quadraticCurveTo(points[i][0], points[i][1], midX, midY);
    }
    ctx.lineTo(points[points.length - 1][0], points[points.length - 1][1]);
    ctx.stroke();
    ctx.restore();
  };
  // Mail / freight lane along the southern harbors, raider lane down the east side.
  lane([[96, 548], [238, 578], [392, 562], [540, 578], [648, 540]], 'rgba(174,243,255,0.55)');
  lane([[398, 168], [512, 238], [588, 356], [606, 478]], 'rgba(255,120,110,0.5)');
  drawLabel(ctx, 'SHIPPING LANE', 360, 592, 12, 'rgba(174,243,255,0.75)', 'center');
  drawLabel(ctx, 'RAIDER LANE', 606, 300, 12, 'rgba(255,150,140,0.8)', 'center');
  drawChartShip(ctx, 252, 566, -0.1, 1, '#e8dcc4');
  drawChartShip(ctx, 448, 452, 0.5, 0.85, '#c9d6e2');
  drawChartShip(ctx, 590, 392, 1.25, 0.9, '#e8b8a8');
  // Wave marks, seeded by position so they never shimmer between frames.
  ctx.strokeStyle = 'rgba(190,230,245,0.34)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x = MAP.x + 34 + ((i * 173) % (MAP.w - 68));
    const y = MAP.y + 30 + ((i * 211) % (MAP.h - 60));
    if (ISLANDS.some((island, index) => {
      const c = islandChartPoint(index);
      return Math.hypot(x - c.x, (y - c.y) * 1.5) < 92;
    })) continue;
    ctx.beginPath();
    ctx.arc(x, y, 7, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 13, y + 3, 5.5, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  }
  // Depth contours hugging the island groups.
  ctx.strokeStyle = 'rgba(120,210,225,0.2)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([10, 8]);
  for (const [cx, cy, rx, ry] of [[250, 452, 218, 148], [452, 360, 196, 168], [345, 205, 128, 84]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, -0.12, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawChartShip(ctx, x, y, angle, scale, deckColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.strokeStyle = 'rgba(240,250,248,0.5)';
  ctx.lineWidth = 1.8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-16, side * 3);
    ctx.lineTo(-34, side * 10);
    ctx.stroke();
  }
  ctx.fillStyle = '#2c3542';
  ctx.beginPath();
  ctx.moveTo(-17, -5);
  ctx.lineTo(12, -5);
  ctx.lineTo(20, 0);
  ctx.lineTo(12, 5);
  ctx.lineTo(-17, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = deckColor;
  ctx.fillRect(-13, -3.4, 9, 6.8);
  ctx.fillStyle = '#b3232e';
  ctx.fillRect(-2, -3.4, 8, 6.8);
  ctx.fillStyle = '#f2e3c2';
  ctx.fillRect(8, -2.6, 5, 5.2);
  ctx.restore();
}

/** Irregular island silhouette: the same wobble every frame, seeded by island index. */
function islandBlob(ctx, center, radius, squash, seed, scale = 1) {
  ctx.beginPath();
  for (let i = 0; i <= 28; i++) {
    const angle = i / 28 * Math.PI * 2;
    const wobble = 1 + 0.09 * Math.sin(angle * 3 + seed * 1.7) + 0.05 * Math.sin(angle * 5 - seed);
    const x = center.x + Math.cos(angle) * radius * wobble * scale;
    const y = center.y + Math.sin(angle) * radius * squash * wobble * scale;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawChartIsland(ctx, island, index) {
  const center = islandChartPoint(index);
  const radius = 24 + island.radius / 72;
  // Shallow reef rings and foam before the sand.
  ctx.save();
  for (const [scale, alpha] of [[1.34, 0.32], [1.18, 0.5]]) {
    ctx.strokeStyle = `rgba(120,225,220,${alpha})`;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([9, 6]);
    ctx.beginPath();
    ctx.ellipse(center.x, center.y + 2, radius * scale, radius * 0.66 * scale, 0.08, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(240,250,248,0.55)';
  islandBlob(ctx, center, radius, 0.64, index + 3, 1.1);
  ctx.fill();
  ctx.fillStyle = '#e8cf9e';
  islandBlob(ctx, center, radius, 0.64, index + 3, 1.02);
  ctx.fill();
  ctx.fillStyle = '#2e7d5b';
  islandBlob(ctx, center, radius, 0.64, index, 0.94);
  ctx.fill();
  ctx.restore();
  ctx.save();
  // Lit inner slope, offset toward the sun side.
  ctx.translate(-radius * 0.14, -radius * 0.1);
  ctx.fillStyle = '#46a877';
  islandBlob(ctx, center, radius, 0.6, index + 1, 0.62);
  ctx.fill();
  ctx.restore();
  // Contour arcs and forest speckle on the slopes.
  ctx.save();
  ctx.strokeStyle = 'rgba(20,70,48,0.45)';
  ctx.lineWidth = 1.6;
  for (const scale of [0.78, 0.55]) {
    ctx.beginPath();
    ctx.ellipse(center.x, center.y, radius * scale, radius * 0.62 * scale, 0.08, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
  ctx.fillStyle = '#1d5a3e';
  for (let i = 0; i < 30; i++) {
    const a = ((i * 137 + index * 61) % 100) / 100 - 0.5;
    const b = ((i * 89 + index * 37) % 100) / 100 - 0.5;
    const tx = center.x + a * radius * 1.45;
    const ty = center.y + b * radius * 0.82;
    if (Math.hypot(a * 1.45, b * 1.35) > 0.72) continue;
    const size = 3.4 + ((i * 29) % 3);
    ctx.beginPath();
    ctx.moveTo(tx, ty - size * 1.5);
    ctx.lineTo(tx - size * 0.72, ty + size * 0.5);
    ctx.lineTo(tx + size * 0.72, ty + size * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  // Peak.
  ctx.fillStyle = '#1d4a38';
  ctx.beginPath();
  ctx.moveTo(center.x - 12, center.y + 2);
  ctx.lineTo(center.x + 2, center.y - 17 - island.peak * 9);
  ctx.lineTo(center.x + 14, center.y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(244,247,250,0.85)';
  ctx.beginPath();
  ctx.moveTo(center.x - 2, center.y - 11 - island.peak * 9);
  ctx.lineTo(center.x + 2, center.y - 17 - island.peak * 9);
  ctx.lineTo(center.x + 6, center.y - 11 - island.peak * 9);
  ctx.closePath();
  ctx.fill();
  drawChartRunway(ctx, island, center, radius);
  if (island.harbor) drawChartHarbor(ctx, center, radius, index);
  else drawChartLighthouse(ctx, center.x + radius * 0.62, center.y + radius * 0.34);
  ctx.restore();
  drawIslandPlate(ctx, island, index, center);
}

/** The island's strip on the chart, turned to its real runway heading, with edge lights. */
function drawChartRunway(ctx, island, center, radius) {
  const heading = island.runwayHeading * Math.PI / 180;
  const angle = Math.atan2(-Math.cos(heading), Math.sin(heading));
  ctx.save();
  ctx.translate(center.x - radius * 0.16, center.y + radius * 0.3);
  ctx.rotate(angle);
  const length = radius * 1.28;
  ctx.fillStyle = '#39424e';
  ctx.fillRect(-length / 2, -3.4, length, 6.8);
  ctx.strokeStyle = 'rgba(244,247,250,0.6)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-length / 2, -3.4, length, 6.8);
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(-length / 2 + 3, 0);
  ctx.lineTo(length / 2 - 3, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd98a';
  for (let i = 0; i <= 4; i++) {
    const x = -length / 2 + i * length / 4;
    for (const side of [-5.6, 5.6]) {
      ctx.beginPath();
      ctx.arc(x, side, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawChartHarbor(ctx, center, radius, index) {
  const hx = center.x + radius * 0.72;
  const hy = center.y + radius * 0.42;
  // Pier reaching into the reef, two boats, and lit harbor houses on the coast.
  ctx.strokeStyle = '#8a6a48';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - 8, hy - 4);
  ctx.lineTo(hx + 16, hy + 10);
  ctx.stroke();
  drawChartShip(ctx, hx + 20, hy + 16, 0.65, 0.55, '#f2e3c2');
  drawChartShip(ctx, hx + 4, hy + 22, 0.2, 0.45, '#aef3ff');
  for (let i = 0; i < 6; i++) {
    const x = center.x + radius * (0.34 + (i % 3) * 0.17);
    const y = center.y + radius * (0.3 + Math.floor(i / 3) * 0.18) + ((i * 13 + index) % 5);
    ctx.fillStyle = '#e8dcc4';
    ctx.fillRect(x - 3.4, y - 3, 6.8, 6);
    ctx.fillStyle = '#a34a3a';
    ctx.beginPath();
    ctx.moveTo(x - 4.4, y - 3);
    ctx.lineTo(x, y - 7.4);
    ctx.lineTo(x + 4.4, y - 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(x - 1.2, y - 0.6, 2.4, 2.4);
  }
}

function drawChartLighthouse(ctx, x, y) {
  ctx.fillStyle = '#f0e8d8';
  ctx.beginPath();
  ctx.moveTo(x - 3.4, y + 7);
  ctx.lineTo(x - 2.2, y - 8);
  ctx.lineTo(x + 2.2, y - 8);
  ctx.lineTo(x + 3.4, y + 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b3232e';
  ctx.fillRect(x - 2.8, y - 3, 5.6, 3.4);
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(x, y - 10.5, 2.8, 0, Math.PI * 2);
  ctx.fill();
}

/** Name plate under each island, tagged with the weather of its final sortie. */
function drawIslandPlate(ctx, island, index, center) {
  const tag = WEATHER_TAG[SORTIES[index * 3 + 2].weather];
  const w = 122;
  const x = center.x - w / 2;
  const y = center.y + 54;
  ctx.save();
  ctx.fillStyle = 'rgba(8,20,34,0.82)';
  roundedPanel(ctx, x, y, w, 36, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.55)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  drawLabel(ctx, island.name, center.x, y + 12, 13, '#f2e3c2', 'center');
  drawWeatherGlyph(ctx, center.x - 34, y + 26.5, SORTIES[index * 3 + 2].weather, tag.color);
  drawLabel(ctx, tag.label, center.x + 7, y + 26.5, 11.5, tag.color, 'center');
  ctx.restore();
}

function drawWeatherGlyph(ctx, x, y, weather, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  if (weather === 'golden') {
    ctx.beginPath();
    ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 6.2, y + Math.sin(a) * 6.2);
      ctx.lineTo(x + Math.cos(a) * 8.6, y + Math.sin(a) * 8.6);
      ctx.stroke();
    }
  } else if (weather === 'dawn') {
    ctx.beginPath();
    ctx.arc(x, y + 2.5, 5, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 3.5);
    ctx.lineTo(x + 9, y + 3.5);
    ctx.stroke();
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.moveTo(x + dx, y - 5.5);
      ctx.lineTo(x + dx * 1.25, y - 8.5);
      ctx.stroke();
    }
  } else if (weather === 'storm') {
    ctx.beginPath();
    ctx.ellipse(x, y - 2.5, 8, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(x + 1.5, y + 1);
    ctx.lineTo(x - 2.5, y + 7);
    ctx.lineTo(x + 0.5, y + 7);
    ctx.lineTo(x - 1.5, y + 10);
    ctx.lineTo(x + 3.5, y + 4);
    ctx.lineTo(x + 0.8, y + 4);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(x, y, 6, Math.PI * 0.35, Math.PI * 1.65);
    ctx.arc(x + 3.4, y - 1.6, 4.8, Math.PI * 1.55, Math.PI * 0.45, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSortieNode(ctx, state, index) {
  const sortie = SORTIES[index];
  const point = sortieNodePoint(index);
  const center = islandChartPoint(sortie.islandIndex);
  const completed = index < state.profile.completedSorties;
  const current = index === state.profile.completedSorties;
  const selected = index === state.selectedSortie;
  const unlocked = index <= state.profile.completedSorties;
  ctx.save();
  if (current) {
    const pulse = 21 + Math.sin(state.time * 4) * 3;
    ctx.strokeStyle = 'rgba(255,201,94,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(point.x, point.y, pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = completed ? '#2e9a5b' : current ? '#ffc95e' : unlocked ? '#2e7d9c' : '#33424e';
  ctx.beginPath();
  ctx.arc(point.x, point.y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = selected ? '#ffffff' : 'rgba(8,14,24,0.75)';
  ctx.lineWidth = selected ? 3.4 : 2;
  ctx.stroke();
  // The number always shows; a flown sortie keeps it and gains a small check badge.
  drawMono(ctx, String(index + 1), point.x, point.y + 0.5, 14.5,
    current ? '#241a08' : unlocked || completed ? '#ffffff' : '#b9c6d4', 'center');
  if (completed) {
    ctx.fillStyle = '#f4f7fa';
    ctx.beginPath();
    ctx.arc(point.x + 12.5, point.y - 12.5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1d7a44';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(point.x + 9, point.y - 12.2);
    ctx.lineTo(point.x + 11.6, point.y - 9.6);
    ctx.lineTo(point.x + 16.2, point.y - 15.4);
    ctx.stroke();
  }
  // Goal badge just outside the node, away from the island, so the goal reads at a glance.
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const len = Math.hypot(dx, dy) || 1;
  const badgeX = point.x + dx / len * 25;
  const badgeY = point.y + dy / len * 25;
  ctx.fillStyle = 'rgba(8,20,34,0.92)';
  ctx.beginPath();
  ctx.arc(badgeX, badgeY, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = current ? '#ffc95e' : 'rgba(242,227,194,0.75)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  drawGoalIcon(ctx, sortie.kind, badgeX, badgeY, unlocked || completed ? '#ffd98a' : '#93a5b5');
  ctx.restore();
}

/** One tiny pictogram per mission goal: patrol, carrier, rings, escort, strike, boss. */
function drawGoalIcon(ctx, kind, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  if (kind === 'patrol') {
    ctx.beginPath();
    ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
    ctx.stroke();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      ctx.beginPath();
      ctx.moveTo(dx * 5.6, dy * 5.6);
      ctx.lineTo(dx * 7.6, dy * 7.6);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'carrier') {
    ctx.beginPath();
    ctx.moveTo(-7.4, 1.6);
    ctx.lineTo(7.4, 1.6);
    ctx.lineTo(5, 5.4);
    ctx.lineTo(-5.4, 5.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-7.8, -1.4, 15.6, 2.2);
    ctx.fillRect(2.6, -5.6, 3, 4.4);
  } else if (kind === 'rings') {
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.6, 6.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'escort') {
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(2.2, -1);
    ctx.lineTo(7.4, 3.4);
    ctx.lineTo(7.4, 5.6);
    ctx.lineTo(2.2, 3.6);
    ctx.lineTo(2.2, 6.6);
    ctx.lineTo(-2.2, 6.6);
    ctx.lineTo(-2.2, 3.6);
    ctx.lineTo(-7.4, 5.6);
    ctx.lineTo(-7.4, 3.4);
    ctx.lineTo(-2.2, -1);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'strike') {
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const r = i % 2 ? 3.2 : 7.2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    // Boss airship: envelope, fins and gondola.
    ctx.beginPath();
    ctx.ellipse(0, -1.6, 7.8, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6.8, -3.4);
    ctx.lineTo(-9, -6.4);
    ctx.lineTo(-4.6, -4.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-3.6, 2.8, 7.2, 2.8);
  }
  ctx.restore();
}

function drawCompassRose(ctx, cx, cy, radius) {
  ctx.save();
  ctx.strokeStyle = 'rgba(242,227,194,0.7)';
  ctx.fillStyle = 'rgba(242,227,194,0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const length = i % 2 === 0 ? radius : radius * 0.55;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(angle) * length, cy - Math.cos(angle) * length);
    ctx.stroke();
  }
  drawLabel(ctx, 'N', cx, cy - radius - 11, 15, '#f2e3c2', 'center');
  ctx.restore();
}

function drawScaleBar(ctx, x, y) {
  ctx.save();
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(242,227,194,0.85)' : 'rgba(8,20,34,0.85)';
    ctx.fillRect(x + i * 43, y, 43, 6);
    ctx.strokeStyle = 'rgba(242,227,194,0.8)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + i * 43, y, 43, 6);
  }
  drawLabel(ctx, '0', x, y - 9, 11, 'rgba(242,227,194,0.85)', 'center');
  drawLabel(ctx, '2', x + 43, y - 9, 11, 'rgba(242,227,194,0.85)', 'center');
  drawLabel(ctx, '4 KM', x + 92, y - 9, 11, 'rgba(242,227,194,0.85)', 'center');
  ctx.restore();
}

/** Right half: the airship boss over the night harbor, hero diving in with tracers. */
function drawBossVignette(ctx, state) {
  const x = 724;
  const y = 96;
  const w = 532;
  const h = 330;
  ctx.save();
  roundedPanel(ctx, x, y, w, h, 14);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#060d24');
  sky.addColorStop(0.55, '#12264a');
  sky.addColorStop(0.82, '#2c4a6e');
  sky.addColorStop(1, '#0a2436');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  for (const star of state.decor.stars.slice(0, 80)) {
    ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(state.time * 1.6 + star.twinkle));
    ctx.fillStyle = '#e8f0ff';
    ctx.beginPath();
    ctx.arc(x + star.x * w, y + star.y * h * 0.8, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Moon.
  ctx.fillStyle = '#eef2f8';
  ctx.beginPath();
  ctx.arc(x + w - 66, y + 52, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#12264a';
  ctx.beginPath();
  ctx.arc(x + w - 52, y + 44, 20, 0, Math.PI * 2);
  ctx.fill();
  drawCloudCluster(ctx, x + 96, y + 66, 52, WEATHERS.night, 0.9);
  drawCloudCluster(ctx, x + 420, y + 112, 44, WEATHERS.night, 0.85);
  // Harbor silhouette with lit windows and a runway light row.
  ctx.fillStyle = '#0d1a2c';
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + h - 58);
  ctx.quadraticCurveTo(x + w * 0.3, y + h - 104, x + w * 0.55, y + h - 66);
  ctx.quadraticCurveTo(x + w * 0.8, y + h - 92, x + w, y + h - 52);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 13; i++) {
    const hx = x + 22 + i * 40 + ((i * 29) % 13);
    const houseH = 20 + ((i * 37) % 26);
    const hy = y + h - 30 - houseH - ((i * 17) % 18);
    ctx.fillStyle = '#16263e';
    ctx.fillRect(hx, hy, 30, houseH + 30);
    ctx.fillStyle = '#0d1a2c';
    ctx.beginPath();
    ctx.moveTo(hx - 3, hy);
    ctx.lineTo(hx + 15, hy - 11);
    ctx.lineTo(hx + 33, hy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(hx + 6, hy + 8, 5, 7);
    if (i % 2) ctx.fillRect(hx + 18, hy + 16, 5, 7);
  }
  ctx.fillStyle = '#0a2436';
  ctx.fillRect(x, y + h - 30, w, 30);
  ctx.fillStyle = 'rgba(190,220,250,0.5)';
  for (let i = 0; i < 18; i++) ctx.fillRect(x + 24 + i * 28 + Math.sin(state.time * 2 + i) * 5, y + h - 20 + (i % 3) * 6, 16, 2);
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(x + 60 + i * 30, y + h - 44 + i * 2.2, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  drawLabel(ctx, 'RUNWAY 18', x + 180, y + h - 14, 13, 'rgba(242,227,194,0.85)', 'center');
  // The boss itself, searchlights sweeping the harbor.
  drawAirship(ctx, x + w * 0.56, y + 138, 118, true, state.time);
  // Hero diving toward it, tracers stitching the gap.
  const heroX = x + 118;
  const heroY = y + 238;
  ctx.strokeStyle = 'rgba(255,224,130,0.95)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([9, 7]);
  for (const offset of [-16, 0, 16]) {
    ctx.beginPath();
    ctx.moveTo(heroX + 30, heroY - 34 + offset * 0.4);
    ctx.lineTo(x + w * 0.56 - 90, y + 150 + offset);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  drawFighterPlane(ctx, heroX, heroY, 74, 34, AIRCRAFT[0], state.time, true);
  // Title on its own dark pill so cloud never eats the words.
  ctx.fillStyle = 'rgba(6,13,36,0.78)';
  roundedPanel(ctx, x + 16, y + 14, 356, 32, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,94,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  drawLabel(ctx, 'SORTIE 18 — DOWN THE RAIDER AIRSHIP', x + 30, y + 30, 16.5, '#ffc95e');
  ctx.restore();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 2.6;
  roundedPanel(ctx, x, y, w, h, 14);
  ctx.stroke();
}

function drawSortieBriefing(ctx, state) {
  const sortie = SORTIES[state.selectedSortie];
  const island = ISLANDS[sortie.islandIndex];
  const plane = AIRCRAFT[state.selectedAircraft];
  const weapon = LOADOUT_PARTS.weapon[state.loadout.weapon];
  const armor = LOADOUT_PARTS.armor[state.loadout.armor];
  const engine = LOADOUT_PARTS.engine[state.loadout.engine];
  const x = 724;
  const y = 442;
  drawPanel(ctx, x, y, 532, 146);
  drawLabel(ctx, `SORTIE ${state.selectedSortie + 1} · ${island.name}`, x + 22, y + 27, 21, HUD_COLORS.text);
  drawLabel(ctx, sortie.goal, x + 22, y + 55, 19, HUD_COLORS.objective);
  const hostile = {
    patrol: `${sortie.enemies} RAIDERS`,
    carrier: `${sortie.enemies} RAIDERS + CARRIER`,
    rings: '8 RINGS · NO HOSTILES',
    escort: `${sortie.enemies} RAIDERS · MAIL PLANE`,
    strike: `${sortie.enemies} RAIDERS + HARBOR GUNS`,
    boss: `${sortie.enemies} RAIDERS + AIRSHIP`,
  }[sortie.kind];
  drawWeatherGlyph(ctx, x + 32, y + 81, sortie.weather, WEATHER_TAG[sortie.weather].color);
  drawLabel(ctx, `${hostile} · ${WEATHERS[sortie.weather].name}`, x + 50, y + 81, 15.5, HUD_COLORS.playerData);
  drawLabel(ctx, `PAR ${sortie.parScore.toLocaleString('en-US')} FOR GOLD MEDAL`, x + 22, y + 106, 15, HUD_COLORS.muted);
  drawLabel(ctx, `${plane.name} · ${weapon.name} · ${armor.name} · ${engine.name}`,
    x + 22, y + 129, 13, 'rgba(242,227,194,0.92)');
  const locked = state.selectedSortie > state.profile.completedSorties;
  ctx.fillStyle = locked ? 'rgba(90,100,116,0.9)' : '#2e9a5b';
  roundedPanel(ctx, x + 376, y + 70, 134, 48, 10);
  ctx.fill();
  drawLabel(ctx, locked ? 'LOCKED' : 'LAUNCH ▸', x + 443, y + 95, 19, '#ffffff', 'center');
  drawLabel(ctx, locked ? 'FINISH EARLIER SORTIES' : 'ENTER TO FLY', x + 443, y + 50, 13, HUD_COLORS.muted, 'center');
}
