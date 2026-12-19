// The flown instruments: compass tape, speed and altitude tapes, a pitch ladder tilted with
// the bank, radar disc, lock-on boxes in Ace-Combat semantics (green hostile, red locked,
// blue ally, hexagons on the ground), weapons, fuel and hull, and a lit gauge strip. Every
// readout sits on a dark translucent panel so it survives bright sky and JPEG alike.

import { FIELD, FONT_DISPLAY, FONT_MONO, HUD_COLORS, WEATHERS } from './config.js';
import { SORTIES } from './missions.js';
import { bearingDeg, clamp, distanceM, wrapAngleDeg } from './flight-model.js';
import { currentObjectiveText, findTargetById, hostileTargets } from './world.js';
import { projectWorldPoint, roundedPanel } from './render-scene.js';

const DEG = Math.PI / 180;

export function drawPanel(ctx, x, y, w, h) {
  ctx.fillStyle = HUD_COLORS.panel;
  roundedPanel(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = HUD_COLORS.panelEdge;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

export function drawLabel(ctx, text, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT_DISPLAY}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(4,8,16,0.65)';
  ctx.fillText(text, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function drawMono(ctx, text, x, y, size, color, align = 'left') {
  ctx.font = `700 ${size}px ${FONT_MONO}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(4,8,16,0.65)';
  ctx.fillText(text, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** A target label on its own dark pill, so it never melts into the aircraft behind it. */
function drawPillLabel(ctx, text, x, y, size, color) {
  ctx.save();
  ctx.font = `700 ${size}px ${FONT_DISPLAY}`;
  const w = ctx.measureText(text).width + 22;
  ctx.fillStyle = 'rgba(8,14,24,0.78)';
  roundedPanel(ctx, x - w / 2, y - size * 0.78, w, size * 1.56, size * 0.7);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
  drawLabel(ctx, text, x, y, size, color, 'center');
}

/** The full combat HUD for the storm frame and real flight. */
export function drawFlightHud(ctx, state, mouse) {
  drawTargetBoxes(ctx, state);
  drawCompassTape(ctx, state, 640, 34);
  drawObjectiveBanner(ctx, state);
  drawScoreBlock(ctx, state);
  drawSpeedTape(ctx, state);
  drawAltitudeTape(ctx, state);
  drawPitchLadder(ctx, state);
  drawRadarDisc(ctx, state, 104, 622, 68);
  drawWeaponsAndDamage(ctx, state);
  drawInstrumentStrip(ctx, state, 640, 676, 0.82);
  drawGunReticle(ctx, state, mouse);
  drawWarningAndMessage(ctx, state);
}

/** The cover's compact HUD: ALT, SPD and HDG readouts, compass and lit instruments. */
export function drawCompactHud(ctx, state) {
  drawTargetBoxes(ctx, state);
  drawCompassTape(ctx, state, 872, 36);
  const pilot = state.pilot;
  drawPanel(ctx, 26, 612, 300, 82);
  drawLabel(ctx, 'SPD', 44, 638, 15, HUD_COLORS.muted);
  drawMono(ctx, `${Math.round(pilot.speedKt)}`, 92, 638, 30, HUD_COLORS.playerData);
  drawLabel(ctx, 'KT', 168, 644, 14, HUD_COLORS.muted);
  drawLabel(ctx, 'ALT', 44, 672, 15, HUD_COLORS.muted);
  drawMono(ctx, `${Math.round(pilot.altitudeFt).toLocaleString('en-US')}`, 92, 672, 30, HUD_COLORS.playerData);
  drawLabel(ctx, 'FT', 212, 678, 14, HUD_COLORS.muted);
  drawPanel(ctx, 954, 612, 300, 82);
  drawLabel(ctx, 'HDG', 972, 638, 15, HUD_COLORS.muted);
  drawMono(ctx, `${String(Math.round(pilot.headingDeg) % 360).padStart(3, '0')}°`, 1032, 638, 30, HUD_COLORS.playerData);
  drawLabel(ctx, compassPoint(pilot.headingDeg), 1150, 638, 20, HUD_COLORS.objective);
  drawLabel(ctx, 'MSL', 972, 672, 15, HUD_COLORS.muted);
  drawMono(ctx, `×${state.stats.missiles}`, 1032, 672, 26, HUD_COLORS.objective);
  drawLabel(ctx, 'LOCK', 1112, 672, 15, HUD_COLORS.locked);
  drawInstrumentStrip(ctx, state, 640, 662, 1);
  drawWarningAndMessage(ctx, state);
}

export function compassPoint(headingDeg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(((headingDeg % 360) + 360) % 360 / 45) % 8];
}

function drawCompassTape(ctx, state, centerX, y) {
  const width = 330;
  drawPanel(ctx, centerX - width / 2, y - 19, width, 38);
  ctx.save();
  ctx.beginPath();
  ctx.rect(centerX - width / 2 + 4, y - 17, width - 8, 34);
  ctx.clip();
  const heading = state.pilot.headingDeg;
  for (let mark = -60; mark <= 60; mark += 5) {
    const value = ((Math.round(heading / 5) * 5 + mark) % 360 + 360) % 360;
    const x = centerX + (value - heading + (Math.abs(value - heading) > 180 ? (value > heading ? -360 : 360) : 0)) * 2.6;
    if (x < centerX - width / 2 + 26 || x > centerX + width / 2 - 26) continue;
    const major = value % 45 === 0;
    ctx.strokeStyle = major ? HUD_COLORS.objective : HUD_COLORS.muted;
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x, y + (major ? 2 : 7));
    ctx.stroke();
    if (major) drawLabel(ctx, compassPoint(value), x, y - 7, 15, HUD_COLORS.text, 'center');
    else if (value % 30 === 0) drawMono(ctx, String(value / 10).padStart(2, '0'), x, y - 7, 12, HUD_COLORS.muted, 'center');
  }
  ctx.restore();
  ctx.fillStyle = HUD_COLORS.objective;
  ctx.beginPath();
  ctx.moveTo(centerX - 8, y - 19);
  ctx.lineTo(centerX + 8, y - 19);
  ctx.lineTo(centerX, y - 8);
  ctx.closePath();
  ctx.fill();
  drawMono(ctx, `${String(Math.round(heading) % 360).padStart(3, '0')}°`, centerX + width / 2 + 40, y, 19, HUD_COLORS.playerData, 'center');
}

function drawObjectiveBanner(ctx, state) {
  const sortie = SORTIES[state.sortieIndex];
  drawPanel(ctx, 24, 22, 392, 64);
  drawLabel(ctx, `MISSION ${String(state.sortieIndex + 1).padStart(2, '0')} · ${WEATHERS[state.weather].name}`, 42, 42, 15, HUD_COLORS.objective);
  drawLabel(ctx, currentObjectiveText(state), 42, 68, 19, HUD_COLORS.text);
  void sortie;
}

function drawScoreBlock(ctx, state) {
  drawPanel(ctx, 1018, 22, 238, 64);
  drawLabel(ctx, 'SCORE', 1036, 42, 14, HUD_COLORS.muted);
  drawMono(ctx, state.score.toLocaleString('en-US'), 1238, 42, 24, HUD_COLORS.objective, 'right');
  drawLabel(ctx, `KILLS ${state.kills} · ${Math.floor(state.sortieTime / 60)}:${String(Math.floor(state.sortieTime % 60)).padStart(2, '0')}`, 1238, 68, 15, HUD_COLORS.muted, 'right');
}

function drawTape(ctx, state, side) {
  const isSpeed = side === 'speed';
  const x = isSpeed ? 96 : 1184;
  const centerY = 360;
  const value = isSpeed ? state.pilot.speedKt : state.pilot.altitudeFt;
  const step = isSpeed ? 20 : 500;
  const pxPerUnit = isSpeed ? 1.15 : 0.052;
  drawPanel(ctx, x - 52, centerY - 128, 104, 256);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 50, centerY - 126, 100, 252);
  ctx.clip();
  const firstMark = Math.floor((value - 130 / pxPerUnit) / step) * step;
  for (let mark = firstMark; mark < value + 140 / pxPerUnit; mark += step) {
    if (mark < 0) continue;
    const y = centerY + (value - mark) * pxPerUnit;
    const major = mark % (step * 2) === 0;
    ctx.strokeStyle = HUD_COLORS.muted;
    ctx.lineWidth = major ? 2.2 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x + (isSpeed ? 26 : -26), y);
    ctx.lineTo(x + (isSpeed ? (major ? 46 : 38) : (major ? -46 : -38)), y);
    ctx.stroke();
    if (major) drawMono(ctx, isSpeed ? String(mark) : `${(mark / 1000).toFixed(mark % 1000 ? 1 : 0)}k`, x + (isSpeed ? -6 : 6), y, 14, HUD_COLORS.muted, isSpeed ? 'right' : 'left');
  }
  ctx.restore();
  // Current value box with a pointer toward the ladder.
  ctx.fillStyle = 'rgba(10,26,38,0.92)';
  roundedPanel(ctx, x - 50, centerY - 24, 100, 48, 7);
  ctx.fill();
  ctx.strokeStyle = HUD_COLORS.playerData;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawLabel(ctx, isSpeed ? 'SPD KT' : 'ALT FT', x, centerY - 13, 13, HUD_COLORS.muted, 'center');
  drawMono(ctx, isSpeed ? String(Math.round(value)) : Math.round(value).toLocaleString('en-US'), x, centerY + 11, isSpeed ? 27 : 23, HUD_COLORS.playerData, 'center');
  if (isSpeed) {
    const throttle = state.pilot.throttle;
    drawLabel(ctx, `THR ${Math.round(throttle * 100)}%`, x, centerY + 152, 15, throttle > 0.92 ? HUD_COLORS.objective : HUD_COLORS.muted, 'center');
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x - 44, centerY + 164, 88, 7);
    ctx.fillStyle = HUD_COLORS.objective;
    ctx.fillRect(x - 44, centerY + 164, 88 * throttle, 7);
    if (state.pilot.stalled) drawLabel(ctx, 'STALL', x, centerY - 152, 19, HUD_COLORS.warning, 'center');
  } else {
    const vs = Math.round(state.pilot.verticalSpeedFtPerSec * 60);
    drawLabel(ctx, `${vs >= 0 ? '▲' : '▼'} ${Math.abs(vs).toLocaleString('en-US')} FPM`, x, centerY + 152, 14, HUD_COLORS.muted, 'center');
  }
}

function drawSpeedTape(ctx, state) { drawTape(ctx, state, 'speed'); }
function drawAltitudeTape(ctx, state) { drawTape(ctx, state, 'altitude'); }

/** Pitch ladder lines that tilt with the bank and slide with the nose. */
function drawPitchLadder(ctx, state) {
  const pilot = state.pilot;
  ctx.save();
  ctx.translate(640, 344);
  ctx.rotate(-pilot.rollDeg * 0.82 * DEG);
  ctx.strokeStyle = 'rgba(174,243,255,0.85)';
  ctx.fillStyle = 'rgba(174,243,255,0.9)';
  for (const pitchMark of [-20, -10, 0, 10, 20]) {
    const y = (pilot.pitchDeg - pitchMark) * 4.6;
    if (Math.abs(y) > 118) continue;
    const half = pitchMark === 0 ? 118 : 82;
    ctx.lineWidth = pitchMark === 0 ? 3 : 2.2;
    ctx.beginPath();
    ctx.moveTo(-half, y);
    ctx.lineTo(-34, y);
    ctx.moveTo(34, y);
    ctx.lineTo(half, y);
    if (pitchMark !== 0) {
      const tick = pitchMark > 0 ? 9 : -9;
      ctx.moveTo(-half, y);
      ctx.lineTo(-half, y + tick);
      ctx.moveTo(half, y);
      ctx.lineTo(half, y + tick);
    }
    ctx.stroke();
    if (pitchMark !== 0) {
      ctx.font = `700 13px ${FONT_MONO}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.abs(pitchMark)), -half - 8, y);
      ctx.textAlign = 'left';
      ctx.fillText(String(Math.abs(pitchMark)), half + 8, y);
    }
  }
  // Waterline marker: where the nose points.
  ctx.strokeStyle = HUD_COLORS.objective;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-46, 0);
  ctx.lineTo(-16, 0);
  ctx.lineTo(0, 13);
  ctx.lineTo(16, 0);
  ctx.lineTo(46, 0);
  ctx.stroke();
  ctx.restore();
}

function drawRadarDisc(ctx, state, cx, cy, radius) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,18,24,0.78)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(89,255,138,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const ringScale of [0.36, 0.68]) {
    ctx.strokeStyle = 'rgba(89,255,138,0.28)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * ringScale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(89,255,138,0.22)';
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy); ctx.lineTo(cx + radius, cy);
  ctx.moveTo(cx, cy - radius); ctx.lineTo(cx, cy + radius);
  ctx.stroke();
  // Sweep wedge.
  const sweep = state.time * 1.5 % (Math.PI * 2);
  const wedge = ctx.createConicGradient ? null : null;
  void wedge;
  ctx.fillStyle = 'rgba(89,255,138,0.13)';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, radius - 2, sweep - 0.65, sweep);
  ctx.closePath();
  ctx.fill();
  const plot = (x, y, color, size) => {
    const dist = distanceM(state.pilot.x, state.pilot.y, x, y);
    const relative = wrapAngleDeg(bearingDeg(state.pilot.x, state.pilot.y, x, y) - state.pilot.headingDeg) * DEG;
    const r = clamp(dist / 7000, 0, 0.96) * (radius - 6);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx + Math.sin(relative) * r, cy - Math.cos(relative) * r, size, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const target of hostileTargets(state)) plot(target.x, target.y, HUD_COLORS.enemy, target.kind === 'enemy' ? 3.6 : 5);
  if (state.ally && state.ally.alive) plot(state.ally.x, state.ally.y, HUD_COLORS.ally, 4);
  const nextRing = state.rings.find((ring) => !ring.passed);
  if (nextRing) plot(nextRing.x, nextRing.y, HUD_COLORS.objective, 4.4);
  plot(state.runway.x, state.runway.y, '#f4f7fa', 3.4);
  // Own ship triangle.
  ctx.fillStyle = HUD_COLORS.playerData;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 8);
  ctx.lineTo(cx - 6, cy + 7);
  ctx.lineTo(cx + 6, cy + 7);
  ctx.closePath();
  ctx.fill();
  drawLabel(ctx, 'RADAR', cx, cy - radius - 13, 13, HUD_COLORS.muted, 'center');
  ctx.restore();
}

function drawWeaponsAndDamage(ctx, state) {
  const x = 1024;
  const y = 556;
  drawPanel(ctx, x, y, 232, 140);
  const hullRatio = clamp(state.pilot.hull / state.stats.hull, 0, 1);
  const fuelRatio = clamp(state.pilot.fuel / state.stats.fuelCapacity, 0, 1);
  drawLabel(ctx, 'HULL', x + 16, y + 24, 14, HUD_COLORS.muted);
  drawMono(ctx, `${Math.round(hullRatio * 100)}%`, x + 216, y + 24, 17, hullRatio < 0.3 ? HUD_COLORS.warning : HUD_COLORS.text, 'right');
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x + 16, y + 38, 200, 10);
  ctx.fillStyle = hullRatio < 0.3 ? HUD_COLORS.warning : '#59ff8a';
  ctx.fillRect(x + 16, y + 38, 200 * hullRatio, 10);
  drawLabel(ctx, 'FUEL', x + 16, y + 66, 14, HUD_COLORS.muted);
  drawMono(ctx, `${Math.round(fuelRatio * 100)}%`, x + 216, y + 66, 17, fuelRatio < 0.22 ? HUD_COLORS.warning : HUD_COLORS.text, 'right');
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x + 16, y + 80, 200, 10);
  ctx.fillStyle = fuelRatio < 0.22 ? HUD_COLORS.warning : HUD_COLORS.objective;
  ctx.fillRect(x + 16, y + 80, 200 * fuelRatio, 10);
  drawLabel(ctx, 'MSL', x + 16, y + 114, 16, HUD_COLORS.muted);
  drawMono(ctx, `×${state.stats.missiles}`, x + 64, y + 114, 22, HUD_COLORS.objective);
  drawLabel(ctx, 'GUN', x + 128, y + 114, 16, HUD_COLORS.muted);
  drawMono(ctx, String(state.gunAmmo), x + 216, y + 114, 20, HUD_COLORS.text, 'right');
}

/** Three lit round gauges: RPM, artificial horizon, fuel. Instruments that look flown. */
export function drawInstrumentStrip(ctx, state, centerX, centerY, scale) {
  const gaugeR = 34 * scale;
  const spacing = 86 * scale;
  drawPanel(ctx, centerX - spacing - gaugeR - 16, centerY - gaugeR - 12, (spacing + gaugeR + 16) * 2, gaugeR * 2 + 24);
  drawRoundGauge(ctx, centerX - spacing, centerY, gaugeR, 'RPM', state.pilot.throttle, '#ffc95e');
  drawArtificialHorizon(ctx, state, centerX, centerY, gaugeR);
  drawRoundGauge(ctx, centerX + spacing, centerY, gaugeR, 'FUEL', clamp(state.pilot.fuel / state.stats.fuelCapacity, 0, 1), '#59ff8a');
}

function drawRoundGauge(ctx, cx, cy, radius, label, ratio, needleColor) {
  ctx.save();
  ctx.fillStyle = '#101722';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const angle = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i >= 8 ? HUD_COLORS.warning : HUD_COLORS.muted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * radius * 0.78, cy + Math.sin(angle) * radius * 0.78);
    ctx.lineTo(cx + Math.cos(angle) * radius * 0.92, cy + Math.sin(angle) * radius * 0.92);
    ctx.stroke();
  }
  const needleAngle = Math.PI * 0.75 + clamp(ratio, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = needleColor;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngle) * radius * 0.74, cy + Math.sin(needleAngle) * radius * 0.74);
  ctx.stroke();
  ctx.fillStyle = '#f2e3c2';
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.11, 0, Math.PI * 2);
  ctx.fill();
  drawLabel(ctx, label, cx, cy + radius * 0.58, Math.max(11, radius * 0.34), HUD_COLORS.muted, 'center');
  ctx.restore();
}

function drawArtificialHorizon(ctx, state, cx, cy, radius) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.pilot.rollDeg * DEG);
  const pitchOffset = state.pilot.pitchDeg * radius * 0.045;
  ctx.fillStyle = '#2e7d9c';
  ctx.fillRect(-radius * 1.5, -radius * 1.5 + pitchOffset, radius * 3, radius * 1.5);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-radius * 1.5, pitchOffset, radius * 3, radius * 1.5);
  ctx.strokeStyle = '#f4f7fa';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-radius * 1.5, pitchOffset);
  ctx.lineTo(radius * 1.5, pitchOffset);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = '#c9a24d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = HUD_COLORS.objective;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.52, cy);
  ctx.lineTo(cx - radius * 0.16, cy);
  ctx.lineTo(cx, cy + radius * 0.18);
  ctx.lineTo(cx + radius * 0.16, cy);
  ctx.lineTo(cx + radius * 0.52, cy);
  ctx.stroke();
  ctx.restore();
}

/** Target boxes: green squares airborne, hexagons on the ground, red corners when locked. */
export function drawTargetBoxes(ctx, state) {
  ctx.save();
  ctx.translate(640, 400);
  ctx.rotate(-state.pilot.rollDeg * 0.26 * DEG);
  ctx.translate(-640, -400);
  for (const target of hostileTargets(state)) {
    const point = projectWorldPoint(state, target.x, target.y, target.altitudeFt);
    const bigTarget = target.kind === 'carrier' || target.kind === 'airship';
    if (!point || point.dist > (bigTarget ? 13000 : 9000) || point.x < -30 || point.x > 1310 || point.y < -30 || point.y > 750) continue;
    const locked = state.lock.locked && state.lock.targetId === target.id;
    const locking = !locked && state.lock.targetId === target.id;
    const distLabel = point.dist >= 1000 ? `${(point.dist / 1000).toFixed(1)} km` : `${Math.round(point.dist)} m`;
    ctx.save();
    if (target.kind === 'ground') {
      const r = clamp(56000 / point.dist, 16, 46);
      ctx.strokeStyle = locked ? HUD_COLORS.locked : HUD_COLORS.enemy;
      ctx.lineWidth = locked ? 3.4 : 2.6;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3 + Math.PI / 6;
        const px = point.x + Math.cos(angle) * r;
        const py = point.y - r * 0.4 + Math.sin(angle) * r * 0.82;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      drawMono(ctx, distLabel, point.x, point.y - r - 14, 13, locked ? HUD_COLORS.locked : HUD_COLORS.enemy, 'center');
    } else {
      const big = target.kind === 'carrier' || target.kind === 'airship';
      const half = big ? clamp(150000 / point.dist, 34, 120) : clamp(46000 / point.dist, 17, 44);
      const boxY = target.kind === 'carrier' ? point.y - half * 0.35 : point.y;
      if (locked || locking) {
        ctx.strokeStyle = locked ? HUD_COLORS.locked : HUD_COLORS.objective;
        ctx.lineWidth = 3.6;
        const corner = half * 0.42;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath();
          ctx.moveTo(point.x + sx * half, boxY + sy * half - sy * corner);
          ctx.lineTo(point.x + sx * half, boxY + sy * half);
          ctx.lineTo(point.x + sx * half - sx * corner, boxY + sy * half);
          ctx.stroke();
        }
        if (locking) {
          ctx.strokeStyle = HUD_COLORS.objective;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(point.x, boxY, half + 9, -Math.PI / 2, -Math.PI / 2 + state.lock.progress * Math.PI * 2);
          ctx.stroke();
        }
        drawPillLabel(ctx, locked ? `LOCK ${distLabel}` : 'LOCKING…', point.x, boxY - half - 20, 16, locked ? HUD_COLORS.locked : HUD_COLORS.objective);
        if (big) drawPillLabel(ctx, target.name, point.x, boxY + half + 20, 15, HUD_COLORS.text);
      } else {
        ctx.strokeStyle = HUD_COLORS.enemy;
        ctx.lineWidth = 2.6;
        ctx.strokeRect(point.x - half, boxY - half, half * 2, half * 2);
        if (big) drawPillLabel(ctx, `${target.name} · ${distLabel}`, point.x, boxY - half - 19, 15, HUD_COLORS.enemy);
        else drawMono(ctx, distLabel, point.x, boxY + half + 14, 13, HUD_COLORS.enemy, 'center');
      }
      // Damage bar under anything hurt.
      if (target.hp < target.maxHp) {
        const w = half * 2;
        ctx.fillStyle = 'rgba(8,14,24,0.65)';
        ctx.fillRect(point.x - half, boxY + half + 24, w, 6);
        ctx.fillStyle = HUD_COLORS.locked;
        ctx.fillRect(point.x - half, boxY + half + 24, w * clamp(target.hp / target.maxHp, 0, 1), 6);
      }
    }
    ctx.restore();
  }

  if (state.ally && state.ally.alive) {
    const point = projectWorldPoint(state, state.ally.x, state.ally.y, state.ally.altitudeFt);
    if (point && point.dist < 9000) {
      const half = clamp(46000 / point.dist, 17, 42);
      ctx.strokeStyle = HUD_COLORS.ally;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(point.x, point.y - half);
      ctx.lineTo(point.x + half, point.y);
      ctx.lineTo(point.x, point.y + half);
      ctx.lineTo(point.x - half, point.y);
      ctx.closePath();
      ctx.stroke();
      drawLabel(ctx, 'MAIL PLANE', point.x, point.y + half + 15, 14, HUD_COLORS.ally, 'center');
    }
  }

  ctx.restore();
  // Edge arrow toward the current objective when it is off-screen.
  const objective = objectivePoint(state);
  if (objective) {
    const point = projectWorldPoint(state, objective.x, objective.y, objective.altitudeFt || 0);
    const offScreen = !point || point.x < 60 || point.x > FIELD.width - 60 || point.y < 60 || point.y > FIELD.height - 60;
    if (offScreen) {
      const relative = wrapAngleDeg(bearingDeg(state.pilot.x, state.pilot.y, objective.x, objective.y) - state.pilot.headingDeg);
      const angle = (relative - 90) * DEG;
      const cx = 640 + Math.cos(angle) * 300;
      const cy = 344 + Math.sin(angle) * 218;
      ctx.save();
      ctx.translate(clamp(cx, 70, 1210), clamp(cy, 96, 620));
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillStyle = HUD_COLORS.objective;
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(12, 12);
      ctx.lineTo(0, 5);
      ctx.lineTo(-12, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      const dist = distanceM(state.pilot.x, state.pilot.y, objective.x, objective.y);
      drawMono(ctx, `${(dist / 1000).toFixed(1)} km`, clamp(cx, 70, 1210), clamp(cy, 96, 620) + 30, 14, HUD_COLORS.objective, 'center');
    }
  }
}

function objectivePoint(state) {
  if (state.phase === 'return') return { x: state.runway.x, y: state.runway.y, altitudeFt: 0 };
  const lockedTarget = findTargetById(state, state.lock.targetId);
  if (lockedTarget) return lockedTarget;
  const nextRing = state.rings.find((ring) => !ring.passed);
  if (nextRing) return nextRing;
  if (state.carrier && state.carrier.alive) return state.carrier;
  if (state.airship && state.airship.alive) return state.airship;
  if (state.ally && state.ally.alive) return state.ally;
  return hostileTargets(state)[0] || null;
}

function drawGunReticle(ctx, state, mouse) {
  const x = mouse ? mouse.x : 640;
  const y = mouse ? mouse.y : 330;
  ctx.save();
  ctx.strokeStyle = 'rgba(174,243,255,0.92)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    ctx.moveTo(x + dx * 22, y + dy * 22);
    ctx.lineTo(x + dx * 32, y + dy * 32);
  }
  ctx.stroke();
  ctx.fillStyle = HUD_COLORS.objective;
  ctx.beginPath();
  ctx.arc(x, y, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  void state;
}

function drawWarningAndMessage(ctx, state) {
  if (state.warning && state.time < state.warningUntil) {
    const blink = Math.floor(state.time * 3) % 2 === 0;
    ctx.save();
    ctx.fillStyle = blink ? 'rgba(140,18,18,0.82)' : 'rgba(90,10,10,0.82)';
    roundedPanel(ctx, 440, 84, 400, 42, 8);
    ctx.fill();
    ctx.strokeStyle = HUD_COLORS.warning;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    drawLabel(ctx, state.warning, 640, 106, 19, '#ffffff', 'center');
    ctx.restore();
  }
  if (state.message && state.time < state.messageUntil) {
    ctx.font = `700 19px ${FONT_DISPLAY}`;
    const w = Math.min(860, ctx.measureText(state.message).width + 52);
    drawPanel(ctx, 640 - w / 2, 586, w, 40);
    drawLabel(ctx, state.message, 640, 607, 19, HUD_COLORS.objective, 'center');
  }
}
