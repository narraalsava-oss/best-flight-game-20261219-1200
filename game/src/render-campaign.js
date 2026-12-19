// The campaign chart and the boss: left, a navigator's map of 6 islands and 18 sortie nodes
// with dashed routes, checks, the current sortie and locks; right, the raider airship over
// the night harbor under searchlights while the crimson ace dives in with tracers. Scope and
// scale in one frame, in the fourth palette of the sheet.

import { HUD_COLORS, WEATHERS } from './config.js';
import { AIRCRAFT } from './aircraft.js';
import { ISLANDS, SORTIES } from './missions.js';
import { drawAirship, drawCloudCluster, drawFighterPlane, roundedPanel } from './render-scene.js';
import { drawLabel, drawMono, drawPanel } from './render-hud.js';

const MAP = { x: 24, y: 96, w: 676, h: 524 };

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
  const offsets = [[-52, 30], [0, -46], [52, 30]];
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
  drawLabel(ctx, 'GREEN ✓ FLOWN · GOLD = NEXT SORTIE · DARK = LOCKED · GOLDEN / STORM / DAWN / NIGHT', 36, 690, 14, 'rgba(185,198,212,0.75)');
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
  ctx.fillStyle = '#17506b';
  roundedPanel(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 14);
  ctx.fill();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.beginPath();
  roundedPanel(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 14);
  ctx.clip();
  // Chart graticule and depth shading.
  ctx.strokeStyle = 'rgba(174,243,255,0.14)';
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

  ISLANDS.forEach((island, index) => drawChartIsland(ctx, island, index));
  // Dashed route through all 18 sorties in order.
  ctx.strokeStyle = 'rgba(255,201,94,0.75)';
  ctx.lineWidth = 2.6;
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
  drawCompassRose(ctx, MAP.x + MAP.w - 58, MAP.y + 58, 34);
  ctx.restore();
  drawLabel(ctx, 'THE EMBER ARCHIPELAGO', MAP.x + 20, MAP.y + MAP.h - 22, 15, 'rgba(242,227,194,0.85)');
}

function drawChartIsland(ctx, island, index) {
  const center = islandChartPoint(index);
  const radius = 25 + island.radius / 68;
  ctx.fillStyle = 'rgba(232,207,158,0.9)';
  ctx.beginPath();
  ctx.ellipse(center.x, center.y + 3, radius * 1.12, radius * 0.72, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e7d5b';
  ctx.beginPath();
  ctx.ellipse(center.x, center.y, radius, radius * 0.62, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f9a6e';
  ctx.beginPath();
  ctx.ellipse(center.x - radius * 0.18, center.y - radius * 0.16, radius * 0.58, radius * 0.36, 0.2, 0, Math.PI * 2);
  ctx.fill();
  // Peak triangle and harbor dot.
  ctx.fillStyle = '#1d4a38';
  ctx.beginPath();
  ctx.moveTo(center.x - 13, center.y + 4);
  ctx.lineTo(center.x, center.y - 20 - island.peak * 10);
  ctx.lineTo(center.x + 13, center.y + 4);
  ctx.closePath();
  ctx.fill();
  if (island.harbor) {
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(center.x + radius * 0.55, center.y + radius * 0.3, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  drawLabel(ctx, island.name, center.x, center.y + radius * 0.72 + 13, 13, '#f2e3c2', 'center');
}

function drawSortieNode(ctx, state, index) {
  const point = sortieNodePoint(index);
  const completed = index < state.profile.completedSorties;
  const current = index === state.profile.completedSorties;
  const selected = index === state.selectedSortie;
  const unlocked = index <= state.profile.completedSorties;
  ctx.save();
  if (current) {
    const pulse = 20 + Math.sin(state.time * 4) * 3.5;
    ctx.strokeStyle = 'rgba(255,201,94,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(point.x, point.y, pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = completed ? '#2e9a5b' : current ? '#ffc95e' : unlocked ? '#2e7d9c' : '#33424e';
  ctx.beginPath();
  ctx.arc(point.x, point.y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = selected ? '#ffffff' : 'rgba(8,14,24,0.7)';
  ctx.lineWidth = selected ? 3.4 : 2;
  ctx.stroke();
  if (completed) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(point.x - 6, point.y + 0.5);
    ctx.lineTo(point.x - 1.5, point.y + 5.5);
    ctx.lineTo(point.x + 7, point.y - 5.5);
    ctx.stroke();
  } else {
    drawMono(ctx, String(index + 1), point.x, point.y + 0.5, 14, current ? '#241a08' : '#f4f7fa', 'center');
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
  drawLabel(ctx, 'SORTIE 18 — DOWN THE RAIDER AIRSHIP', x + 22, y + 28, 17, '#ffc95e');
  ctx.restore();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 2.6;
  roundedPanel(ctx, x, y, w, h, 14);
  ctx.stroke();
}

function drawSortieBriefing(ctx, state) {
  const sortie = SORTIES[state.selectedSortie];
  const island = ISLANDS[sortie.islandIndex];
  const x = 724;
  const y = 442;
  drawPanel(ctx, x, y, 532, 146);
  drawLabel(ctx, `SORTIE ${state.selectedSortie + 1} · ${island.name}`, x + 22, y + 30, 21, HUD_COLORS.text);
  drawLabel(ctx, sortie.goal, x + 22, y + 60, 19, HUD_COLORS.objective);
  const details = sortie.kind === 'rings'
    ? `8 RINGS · ${WEATHERS[sortie.weather].name} · NO HOSTILES`
    : `${sortie.enemies} RAIDERS · ${WEATHERS[sortie.weather].name}`;
  drawLabel(ctx, details, x + 22, y + 90, 16, HUD_COLORS.playerData);
  drawLabel(ctx, `PAR ${sortie.parScore.toLocaleString('en-US')} FOR GOLD`, x + 22, y + 118, 15, HUD_COLORS.muted);
  const locked = state.selectedSortie > state.profile.completedSorties;
  ctx.fillStyle = locked ? 'rgba(90,100,116,0.9)' : '#2e9a5b';
  roundedPanel(ctx, x + 356, y + 76, 152, 50, 10);
  ctx.fill();
  drawLabel(ctx, locked ? 'LOCKED' : 'LAUNCH ▸', x + 432, y + 102, 20, '#ffffff', 'center');
  drawLabel(ctx, locked ? 'FINISH EARLIER SORTIES' : 'ENTER TO FLY', x + 432, y + 52, 13, HUD_COLORS.muted, 'center');
}
