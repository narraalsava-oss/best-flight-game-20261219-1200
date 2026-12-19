// The hangar: 12 aircraft in a 4x3 grid, the selected crimson ace large on the apron, stat
// bars, role tags, locked prices, and the 4x4x4 loadout strip — all inside an illustrated
// dawn hangar with arched ribs, open doors and harbor light, never a flat menu.

import { FONT_DISPLAY, HUD_COLORS } from './config.js';
import { AIRCRAFT, LOADOUT_PARTS, effectiveStats, isAircraftUnlocked, unlockedAircraftCount } from './aircraft.js';
import { pilotRankForScore } from './missions.js';
import { drawCloudCluster, drawFighterPlane, roundedPanel, shadeColor } from './render-scene.js';
import { WEATHERS } from './config.js';
import { drawLabel, drawMono, drawPanel } from './render-hud.js';

const GRID = { x: 628, y: 104, cellW: 150, cellH: 122, gap: 10, cols: 4 };

export function hangarCellRect(index) {
  const col = index % GRID.cols;
  const row = Math.floor(index / GRID.cols);
  return {
    x: GRID.x + col * (GRID.cellW + GRID.gap),
    y: GRID.y + row * (GRID.cellH + GRID.gap),
    w: GRID.cellW, h: GRID.cellH,
  };
}

export function loadoutChipRect(categoryIndex) {
  return { x: 196 + categoryIndex * 252, y: 632, w: 238, h: 52 };
}

export function drawHangarScreen(ctx, state) {
  drawHangarBackdrop(ctx, state);
  const unlocked = unlockedAircraftCount(state.profile.totalScore);
  drawLabel(ctx, `HANGAR — ${unlocked}/12 AIRCRAFT`, 36, 46, 34, HUD_COLORS.text);
  drawLabel(ctx, 'PICK YOUR ACE FOR THE NEXT SORTIE', 38, 76, 15, HUD_COLORS.objective);
  drawPilotCard(ctx, state);
  drawSelectedAircraft(ctx, state);
  drawAircraftGrid(ctx, state);
  drawLoadoutStrip(ctx, state);
}

function drawHangarBackdrop(ctx, state) {
  // Dawn sky through the open doors, then the hangar shell around it.
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, '#2b4a7a');
  sky.addColorStop(0.5, '#a86a8a');
  sky.addColorStop(0.78, '#f2a56b');
  sky.addColorStop(1, '#ffe6b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 720);
  const sunGlow = ctx.createRadialGradient(300, 470, 10, 300, 470, 340);
  sunGlow.addColorStop(0, 'rgba(255,220,160,0.85)');
  sunGlow.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 90, 640, 560);
  ctx.fillStyle = '#fff0d0';
  ctx.beginPath();
  ctx.arc(300, 472, 34, 0, Math.PI * 2);
  ctx.fill();
  drawCloudCluster(ctx, 150, 210, 64, WEATHERS.dawn, 0.85);
  drawCloudCluster(ctx, 470, 160, 52, WEATHERS.dawn, 0.8);
  // Sea and a far island through the doors.
  ctx.fillStyle = '#1d5a72';
  ctx.fillRect(0, 500, 1280, 220);
  ctx.fillStyle = 'rgba(255,220,160,0.5)';
  for (let i = 0; i < 22; i++) {
    const y = 512 + i * 8;
    ctx.fillRect(300 - 30 - i * 5 + Math.sin(i * 2.4 + state.time) * 14, y, 60 + i * 10, 2.4);
  }
  ctx.fillStyle = '#33704e';
  ctx.beginPath();
  ctx.moveTo(430, 502);
  ctx.quadraticCurveTo(520, 438, 610, 502);
  ctx.closePath();
  ctx.fill();
  // Hangar shell: dark walls left and right, arched ribs overhead, plank floor.
  ctx.fillStyle = '#232936';
  ctx.fillRect(0, 0, 1280, 92);
  ctx.fillRect(596, 92, 684, 628);
  ctx.fillStyle = '#1b212e';
  ctx.fillRect(0, 92, 44, 628);
  ctx.strokeStyle = '#39424f';
  ctx.lineWidth = 10;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(320, 560, 330 - i * 52, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(20,24,34,0.88)';
  ctx.beginPath();
  ctx.moveTo(0, 720);
  ctx.lineTo(44, 560);
  ctx.lineTo(596, 560);
  ctx.lineTo(700, 720);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,162,77,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(60 + i * 86, 720);
    ctx.lineTo(120 + i * 66, 562);
    ctx.stroke();
  }
  // Crates, fuel drums and a lamp string at the edges.
  ctx.strokeStyle = 'rgba(242,227,194,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 118);
  ctx.quadraticCurveTo(320, 176, 596, 118);
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = 44 + t * 552;
    const y = 118 + Math.sin(t * Math.PI) * 42;
    ctx.fillStyle = i % 2 ? '#ffc95e' : '#ff9a6b';
    ctx.beginPath();
    ctx.arc(x, y + 7, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,201,94,0.2)';
    ctx.beginPath();
    ctx.arc(x, y + 7, 13, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPilotCard(ctx, state) {
  const profile = state.profile;
  drawPanel(ctx, 906, 18, 350, 70);
  drawLabel(ctx, pilotRankForScore(profile.totalScore), 924, 40, 20, HUD_COLORS.objective);
  drawMono(ctx, profile.totalScore.toLocaleString('en-US'), 1238, 40, 20, HUD_COLORS.text, 'right');
  const medals = profile.medals;
  drawMedal(ctx, 938, 68, '#ffc95e', medals.GOLD);
  drawMedal(ctx, 1010, 68, '#d7dee8', medals.SILVER);
  drawMedal(ctx, 1082, 68, '#d08a4e', medals.BRONZE);
  drawLabel(ctx, `${profile.completedSorties}/18 SORTIES`, 1238, 68, 15, HUD_COLORS.muted, 'right');
}

function drawMedal(ctx, x, y, color, count) {
  ctx.fillStyle = '#b3232e';
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 14);
  ctx.lineTo(x + 7, y - 14);
  ctx.lineTo(x + 3, y - 2);
  ctx.lineTo(x - 3, y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y + 3, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,8,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  drawMono(ctx, `×${count}`, x + 15, y + 3, 15, HUD_COLORS.text);
}

function drawSelectedAircraft(ctx, state) {
  const plane = AIRCRAFT[state.selectedAircraft];
  const stats = effectiveStats(state.selectedAircraft, state.loadout);
  // Apron ellipse under the ace.
  ctx.fillStyle = 'rgba(10,14,22,0.45)';
  ctx.beginPath();
  ctx.ellipse(320, 452, 238, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,94,0.55)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([12, 9]);
  ctx.beginPath();
  ctx.ellipse(320, 452, 238, 34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  drawFighterPlane(ctx, 320, 292, 168, -7, plane, state.time, true);
  ctx.fillStyle = 'rgba(8,14,24,0.84)';
  roundedPanel(ctx, 44, 448, 552, 152, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,230,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  drawLabel(ctx, plane.name, 320, 476, 30, HUD_COLORS.text, 'center');
  drawLabel(ctx, plane.role, 320, 502, 15, HUD_COLORS.objective, 'center');
  const bars = [
    ['SPEED', stats.speed], ['TURN', stats.turn], ['ARMOR', stats.armor],
    ['FIRE', stats.fire], ['FUEL', stats.fuel],
  ];
  bars.forEach(([label, value], i) => {
    const y = 546 + i * 0; // bars share one row of five gauges below the name
    void y;
    const x = 66 + i * 104;
    drawLabel(ctx, label, x + 44, 528, 13, HUD_COLORS.muted, 'center');
    for (let pip = 0; pip < 10; pip++) {
      ctx.fillStyle = pip < Math.min(10, value) ? (value > 10 ? '#ffc95e' : '#59ff8a') : 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + pip * 9, 540, 7, 14);
    }
    drawMono(ctx, String(value), x + 44, 572, 15, HUD_COLORS.text, 'center');
  });
}

function drawAircraftGrid(ctx, state) {
  AIRCRAFT.forEach((plane, index) => {
    const rect = hangarCellRect(index);
    const selected = index === state.selectedAircraft;
    const unlocked = isAircraftUnlocked(index, state.profile.totalScore);
    ctx.save();
    ctx.fillStyle = selected ? 'rgba(58,44,20,0.92)' : 'rgba(16,22,34,0.88)';
    roundedPanel(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffc95e' : 'rgba(140,220,230,0.28)';
    ctx.lineWidth = selected ? 3.4 : 1.6;
    ctx.stroke();
    if (!unlocked) ctx.globalAlpha = 0.55;
    drawFighterPlane(ctx, rect.x + rect.w / 2, rect.y + 48, 46, -6, plane, state.time, false);
    ctx.globalAlpha = 1;
    drawLabel(ctx, plane.name, rect.x + rect.w / 2, rect.y + 88, 14, unlocked ? HUD_COLORS.text : HUD_COLORS.muted, 'center');
    if (unlocked) {
      drawLabel(ctx, plane.role, rect.x + rect.w / 2, rect.y + 108, 12, HUD_COLORS.objective, 'center');
    } else {
      drawPadlock(ctx, rect.x + 26, rect.y + 108);
      drawMono(ctx, plane.cost.toLocaleString('en-US'), rect.x + rect.w / 2 + 12, rect.y + 108, 14, '#ffc95e', 'center');
    }
    if (selected) drawLabel(ctx, 'SELECTED', rect.x + rect.w - 8, rect.y + 15, 11, '#ffc95e', 'right');
    ctx.restore();
  });
  drawLabel(ctx, 'ARROWS OR CLICK TO SELECT · ENTER FOR CAMPAIGN MAP · H HELP', 1256, 512, 15, HUD_COLORS.muted, 'right');
  const plane = AIRCRAFT[state.selectedAircraft];
  drawPanel(ctx, 628, 528, 628, 70);
  drawLabel(ctx, `${plane.name} — ${plane.role}`, 648, 552, 19, HUD_COLORS.text);
  const stats = effectiveStats(state.selectedAircraft, state.loadout);
  drawLabel(ctx,
    `TOP SPEED ${stats.maxSpeedKt} KT · STALL ${stats.stallSpeedKt} KT · HULL ${stats.hull} · MISSILES ×${stats.missiles}`,
    648, 580, 16, HUD_COLORS.playerData);
}

function drawPadlock(ctx, x, y) {
  ctx.strokeStyle = '#ffc95e';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(x, y - 4, 6, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#ffc95e';
  roundedPanel(ctx, x - 8, y - 4, 16, 13, 3);
  ctx.fill();
}

function drawLoadoutStrip(ctx, state) {
  drawPanel(ctx, 24, 618, 1232, 80);
  drawLabel(ctx, 'LOADOUT', 44, 646, 17, HUD_COLORS.objective);
  drawLabel(ctx, '64 COMBINATIONS', 44, 672, 13, HUD_COLORS.muted);
  const categories = [
    ['WEAPON', 'weapon', 'Z'], ['ARMOR', 'armor', 'X'], ['ENGINE', 'engine', 'C'],
  ];
  categories.forEach(([label, key, keyHint], index) => {
    const rect = loadoutChipRect(index);
    const part = LOADOUT_PARTS[key][state.loadout[key]];
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    roundedPanel(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(201,162,77,0.55)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    drawLabel(ctx, `${label}  [${keyHint}]`, rect.x + 14, rect.y + 15, 13, HUD_COLORS.muted);
    drawLabel(ctx, part.name, rect.x + 14, rect.y + 36, 18, HUD_COLORS.text);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i === state.loadout[key] ? '#ffc95e' : 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(rect.x + rect.w - 52 + i * 15, rect.y + 36, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  drawLabel(ctx, 'ENTER →', 1186, 646, 18, '#59ff8a', 'center');
  drawLabel(ctx, 'CAMPAIGN', 1186, 672, 13, HUD_COLORS.muted, 'center');
  void FONT_DISPLAY; void shadeColor;
}
