// Title, help, pause and debrief overlays. The title rides on the live golden-hour flight
// scene (the cover composition): big condensed name, feature chips that are all true and
// shown elsewhere on the sheet, and the controls a new pilot needs.

import { FONT_DISPLAY, HUD_COLORS } from './config.js';
import { SORTIES } from './missions.js';
import { drawLabel, drawMono, drawPanel } from './render-hud.js';
import { roundedPanel } from './render-scene.js';

export function drawTitleOverlay(ctx, state) {
  ctx.save();
  ctx.font = `900 92px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20,10,16,0.55)';
  ctx.fillText('EMBERWING', 44, 86);
  const titleGradient = ctx.createLinearGradient(0, 40, 0, 132);
  titleGradient.addColorStop(0, '#fff6e0');
  titleGradient.addColorStop(0.55, '#ffd98a');
  titleGradient.addColorStop(1, '#ff9a5e');
  ctx.fillStyle = titleGradient;
  ctx.fillText('EMBERWING', 40, 82);
  ctx.font = `700 27px ${FONT_DISPLAY}`;
  ctx.fillStyle = 'rgba(20,10,16,0.55)';
  ctx.fillText('A R C H I P E L A G O   A C E S', 46, 142);
  ctx.fillStyle = '#f4f7fa';
  ctx.fillText('A R C H I P E L A G O   A C E S', 44, 140);
  // Feature chips: every number is bounded, visible and true.
  const chips = ['12 AIRCRAFT', '18 SORTIES', '6 ISLANDS', '4 WEATHERS'];
  let chipX = 40;
  for (const chip of chips) {
    ctx.font = `700 16px ${FONT_DISPLAY}`;
    const w = ctx.measureText(chip).width + 30;
    ctx.fillStyle = 'rgba(8,14,24,0.62)';
    roundedPanel(ctx, chipX, 168, w, 34, 17);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,94,0.65)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    drawLabel(ctx, chip, chipX + w / 2, 186, 16, '#ffd98a', 'center');
    chipX += w + 12;
  }
  const pulse = 0.78 + 0.22 * Math.sin(state.time * 3.2);
  // Compact prompt, kept clear of the carrier and its label on the right-hand sea.
  drawPanel(ctx, 396, 524, 488, 66);
  ctx.globalAlpha = pulse;
  drawLabel(ctx, 'PRESS ENTER OR CLICK TO FLY', 640, 547, 23, '#ffffff', 'center');
  ctx.globalAlpha = 1;
  drawLabel(ctx, 'W/S THROTTLE · ARROWS FLY · CLICK GUNS · F MISSILE · H HELP',
    640, 574, 14.5, 'rgba(244,247,250,0.92)', 'center');
  ctx.restore();
}

export function drawHelpOverlay(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,8,16,0.72)';
  ctx.fillRect(0, 0, 1280, 720);
  drawPanel(ctx, 290, 92, 700, 536);
  drawLabel(ctx, 'PILOT HANDBOOK', 640, 136, 36, HUD_COLORS.objective, 'center');
  const lines = [
    ['W / S or SHIFT / CTRL', 'Throttle up / down'],
    ['↑ / ↓', 'Pitch the nose up / down'],
    ['A / D or ← / →', 'Bank and turn — hard banks bleed speed'],
    ['MOUSE', 'Aim the gun reticle'],
    ['CLICK or SPACE', 'Fire guns'],
    ['F or RIGHT-CLICK', 'Loose a missile (needs a red LOCK)'],
    ['P or ESC', 'Pause'],
    ['M', 'Mute sound'],
    ['Z / X / C in hangar', 'Swap weapon / armor / engine'],
    ['', ''],
    ['FLYING WELL', ''],
    ['', 'Climbing and turning spend speed; too slow and the wing stalls.'],
    ['', 'Fuel burns with throttle — land at Ember Cay to refuel and repair.'],
    ['', 'Finish the objective, then return and land slow, flat and aligned.'],
    ['', 'Bank hard to shake an inbound missile.'],
  ];
  lines.forEach(([key, text], i) => {
    const y = 186 + i * 27;
    if (key && !text) {
      drawLabel(ctx, key, 640, y, 19, HUD_COLORS.objective, 'center');
    } else {
      if (key) drawLabel(ctx, key, 560, y, 16, HUD_COLORS.playerData, 'right');
      drawLabel(ctx, text, 584, y, 16, HUD_COLORS.text);
    }
  });
  drawLabel(ctx, 'PRESS H OR ESC TO CLOSE', 640, 600, 16, HUD_COLORS.muted, 'center');
  ctx.restore();
}

export function drawPauseOverlay(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,8,16,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  drawPanel(ctx, 440, 248, 400, 224);
  drawLabel(ctx, 'PAUSED', 640, 302, 44, HUD_COLORS.text, 'center');
  drawLabel(ctx, `SORTIE ${state.sortieIndex + 1} · ${SORTIES[state.sortieIndex].goal}`, 640, 348, 16, HUD_COLORS.objective, 'center');
  drawLabel(ctx, 'P / ESC / ENTER — RESUME', 640, 396, 17, HUD_COLORS.muted, 'center');
  drawLabel(ctx, 'Q — ABANDON SORTIE', 640, 428, 17, HUD_COLORS.muted, 'center');
  ctx.restore();
}

export function drawDebriefOverlay(ctx, state) {
  const result = state.result;
  if (!result) return;
  ctx.save();
  ctx.fillStyle = 'rgba(4,8,16,0.5)';
  ctx.fillRect(0, 0, 1280, 720);
  drawPanel(ctx, 360, 150, 560, 420);
  drawLabel(ctx, result.success ? 'SORTIE COMPLETE' : 'SORTIE FAILED', 640, 204, 42,
    result.success ? '#59ff8a' : HUD_COLORS.warning, 'center');
  drawLabel(ctx, result.reason, 640, 248, 18, HUD_COLORS.text, 'center');
  if (result.medal !== 'NONE') {
    const medalColor = { GOLD: '#ffc95e', SILVER: '#d7dee8', BRONZE: '#d08a4e' }[result.medal];
    ctx.fillStyle = '#b3232e';
    ctx.beginPath();
    ctx.moveTo(622, 272);
    ctx.lineTo(658, 272);
    ctx.lineTo(648, 306);
    ctx.lineTo(632, 306);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = medalColor;
    ctx.beginPath();
    ctx.arc(640, 326, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,16,8,0.5)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    drawLabel(ctx, `${result.medal} MEDAL`, 640, 374, 20, medalColor, 'center');
  }
  const rows = [
    ['SCORE', result.score.toLocaleString('en-US')],
    ['KILLS', String(result.kills)],
    ['TIME', `${Math.floor(result.timeSec / 60)}:${String(Math.floor(result.timeSec % 60)).padStart(2, '0')}`],
    ['TOTAL SCORE', state.profile.totalScore.toLocaleString('en-US')],
  ];
  rows.forEach(([label, value], i) => {
    const y = 416 + i * 34;
    drawLabel(ctx, label, 470, y, 17, HUD_COLORS.muted);
    drawMono(ctx, value, 810, y, 21, HUD_COLORS.text, 'right');
  });
  drawLabel(ctx, 'ENTER — CAMPAIGN MAP', 640, 560, 18, HUD_COLORS.objective, 'center');
  ctx.restore();
}
