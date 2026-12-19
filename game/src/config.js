// Every tuning number, palette and weather in one place. The playfield is a fixed 1280x720
// logical canvas; the renderer scales it to the window, so no rule depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The archipelago is a square of sea this many metres across; the pilot wraps at its edges. */
export const WORLD_SIZE = 16000;

/** Feet in a metre, for turning world altitude into the HUD's feet. */
export const FEET_PER_METRE = 3.28084;

export const FLIGHT = {
  minSpeedKt: 55,
  stallMarginKt: 18,
  ceilingFt: 14000,
  turnRateDegPerSec: 26,
  pitchRateDegPerSec: 34,
  rollRateDegPerSec: 150,
  maxRollDeg: 62,
  maxPitchDeg: 38,
  throttleRatePerSec: 0.55,
  fuelBurnPerSecAtFull: 0.42,
  landingMaxSpeedKt: 150,
  landingMaxSinkFtPerSec: 26,
};

export const COMBAT = {
  lockRangeM: 2600,
  lockConeDeg: 26,
  lockSeconds: 0.85,
  missileSpeedMps: 340,
  missileDamage: 46,
  gunRangeM: 1500,
  gunDamagePerHit: 7,
  gunRoundsPerSec: 11,
  enemyFireRangeM: 950,
  enemyDamagePerSec: 5.5,
};

/** The four weathers: one scene, four parameter sets (palette, particles, light). */
export const WEATHERS = {
  golden: {
    name: 'GOLDEN HOUR',
    skyTop: '#1d4e6b', skyMid: '#7a6a8f', skyLow: '#e8875a', horizonGlow: '#ffd9a0',
    sun: '#fff3c4', sunHalo: 'rgba(255,196,110,0.55)', sunHeight: 0.86,
    seaFar: '#2e7d8c', seaNear: '#14586e', glitter: 'rgba(255,214,140,0.8)',
    cloudLit: '#ffe3c2', cloudShade: '#8d7ba8', cloudDark: '#5d5a86',
    islandFar: '#4d7d7a', islandNear: '#2e6b4f', islandDark: '#1d4a38', beach: '#e8cf9e',
    rain: 0, stars: 0, fog: 0,
  },
  storm: {
    name: 'STORM LIGHT',
    skyTop: '#16283a', skyMid: '#33506b', skyLow: '#7d8b96', horizonGlow: '#c8cfc9',
    sun: '#e8ece7', sunHalo: 'rgba(200,215,220,0.35)', sunHeight: 0.55,
    seaFar: '#2b5d6e', seaNear: '#173f4e', glitter: 'rgba(210,230,235,0.5)',
    cloudLit: '#aebfc6', cloudShade: '#5d7183', cloudDark: '#33465a',
    islandFar: '#3d615f', islandNear: '#27503f', islandDark: '#17382c', beach: '#c9b98f',
    rain: 1, stars: 0, fog: 0.25,
  },
  dawn: {
    name: 'DAWN PATROL',
    skyTop: '#2b4a7a', skyMid: '#a86a8a', skyLow: '#f2a56b', horizonGlow: '#ffe6b8',
    sun: '#fff0d0', sunHalo: 'rgba(255,190,140,0.5)', sunHeight: 0.8,
    seaFar: '#3a7d94', seaNear: '#1d5a72', glitter: 'rgba(255,220,160,0.75)',
    cloudLit: '#ffd9c9', cloudShade: '#96789e', cloudDark: '#5d5484',
    islandFar: '#54826e', islandNear: '#33704e', islandDark: '#1f4c36', beach: '#ecd3a2',
    rain: 0, stars: 0, fog: 0.12,
  },
  night: {
    name: 'NIGHT HARBOR',
    skyTop: '#060d24', skyMid: '#12264a', skyLow: '#2c4a6e', horizonGlow: '#7d9bb8',
    sun: '#eef2f8', sunHalo: 'rgba(190,210,240,0.4)', sunHeight: 0.3,
    seaFar: '#16384e', seaNear: '#0a2436', glitter: 'rgba(190,220,250,0.65)',
    cloudLit: '#46587a', cloudShade: '#2a3a5c', cloudDark: '#16233e',
    islandFar: '#22403e', islandNear: '#17352c', islandDark: '#0d241e', beach: '#8a7d5e',
    rain: 0, stars: 1, fog: 0.08,
  },
};

export const HUD_COLORS = {
  panel: 'rgba(8,14,24,0.62)',
  panelEdge: 'rgba(140,220,230,0.35)',
  playerData: '#aef3ff',
  enemy: '#59ff8a',
  locked: '#ff4b4b',
  ally: '#57b6ff',
  objective: '#ffc95e',
  text: '#f4f7fa',
  muted: '#b9c6d4',
  warning: '#ff5348',
};

export const FONT_DISPLAY = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
export const FONT_MONO = '"SF Mono", "Consolas", "DejaVu Sans Mono", monospace';

/** Where the campaign profile is kept between visits (this browser only). */
export const PROFILE_KEY = 'emberwing.profile.v1';
