// Boot and the one loop: title (the golden-hour cover composition, flown by an autopilot),
// hangar, campaign chart, flight, pause and debrief. Input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints the current screen.
// ?seed=N fixes the archipelago. ?shot=cover|hud|hangar|campaign stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { FIELD, PROFILE_KEY, STEP } from './config.js';
import { createWorld, startSortie, stepWorld, takeOffFromRunway } from './world.js';
import { isAircraftUnlocked } from './aircraft.js';
import {
  ACTION_BACK, ACTION_CONFIRM, ACTION_HELP, ACTION_MISSILE, ACTION_MUTE, ACTION_PAUSE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { drawFlightScene } from './render-scene.js';
import { drawCompactHud, drawFlightHud } from './render-hud.js';
import { drawHangarScreen, hangarCellRect, loadoutChipRect } from './render-hangar.js';
import { drawCampaignScreen, sortieNodePoint } from './render-campaign.js';
import { drawDebriefOverlay, drawHelpOverlay, drawPauseOverlay, drawTitleOverlay } from './render-screens.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261219;

const canvas = document.getElementById('game');
canvas.width = FIELD.width;
canvas.height = FIELD.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const state = createWorld(seed);
window.__emberwing = state;

function announce(message) {
  status.textContent = message;
}

function loadProfile() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PROFILE_KEY) ?? 'null');
    if (saved && typeof saved.totalScore === 'number') {
      state.profile = {
        totalScore: saved.totalScore,
        completedSorties: Math.min(18, saved.completedSorties || 0),
        bestScore: saved.bestScore || 0,
        medals: { GOLD: 0, SILVER: 0, BRONZE: 0, ...(saved.medals || {}) },
      };
      state.selectedAircraft = Math.min(11, saved.selectedAircraft || 0);
      if (saved.loadout) state.loadout = saved.loadout;
    }
  } catch {
    // Storage can be off; the campaign then lasts this visit only.
  }
}

function saveProfile() {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify({
      ...state.profile,
      selectedAircraft: state.selectedAircraft,
      loadout: state.loadout,
    }));
  } catch {
    // See loadProfile.
  }
}

function drawScreen(screen, mouse, helpOpen) {
  if (screen === 'title') {
    drawFlightScene(ctx, state, { heroX: 370, heroY: 472, heroScale: 215 });
    drawCompactHud(ctx, state);
    drawTitleOverlay(ctx, state);
  } else if (screen === 'hangar') {
    drawHangarScreen(ctx, state);
  } else if (screen === 'campaign') {
    drawCampaignScreen(ctx, state);
  } else {
    drawFlightScene(ctx, state, { heroX: 640, heroY: 518, heroScale: 172 });
    drawFlightHud(ctx, state, mouse);
    if (screen === 'paused') drawPauseOverlay(ctx, state);
    if (screen === 'debrief') drawDebriefOverlay(ctx, state);
  }
  if (helpOpen) drawHelpOverlay(ctx);
}

function runShot(name) {
  const screen = stageShot(name, state);
  let painted = 0;
  function paint() {
    drawScreen(screen, name === 'hud' ? { x: 505, y: 352 } : { x: 640, y: 330 }, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  loadProfile();
  startSortie(state, 5); // the title attract flight: golden-hour carrier strike
  state.pilot.x = 4200;
  state.pilot.y = 9400;
  state.pilot.headingDeg = 90;
  state.pilot.altitudeFt = 4850;
  state.pilot.speedKt = 342;
  state.pilot.rollDeg = -30;
  state.message = '';

  const input = createInput(canvas);
  const audio = createAudio();
  let screen = 'title';
  let helpOpen = false;
  let accumulator = 0;
  let last = performance.now();
  let previousKills = 0;
  let previousLocked = false;
  let profileSavedForResult = null;

  function goTo(next) {
    screen = next;
    audio.click();
    const labels = {
      title: 'Emberwing. Press Enter to fly.',
      hangar: 'Hangar. Choose your aircraft, then Enter for the campaign map.',
      campaign: 'Campaign map. Choose a sortie, then Enter to launch.',
      flight: 'Flying. W and S throttle, arrows pitch and roll, F looses a missile.',
      paused: 'Paused.',
      debrief: state.result ? state.result.reason : 'Debrief.',
    };
    announce(labels[next] || next);
  }

  function launchSelectedSortie() {
    if (state.selectedSortie > state.profile.completedSorties) return;
    startSortie(state, state.selectedSortie);
    previousKills = 0;
    profileSavedForResult = null;
    goTo('flight');
  }

  function handleHangarNav(press) {
    const cols = 4;
    if (press === 'left') state.selectedAircraft = Math.max(0, state.selectedAircraft - 1);
    else if (press === 'right') state.selectedAircraft = Math.min(11, state.selectedAircraft + 1);
    else if (press === 'up') state.selectedAircraft = Math.max(0, state.selectedAircraft - cols);
    else if (press === 'down') state.selectedAircraft = Math.min(11, state.selectedAircraft + cols);
    else if (press === 'loadout-weapon') state.loadout.weapon = (state.loadout.weapon + 1) % 4;
    else if (press === 'loadout-armor') state.loadout.armor = (state.loadout.armor + 1) % 4;
    else if (press === 'loadout-engine') state.loadout.engine = (state.loadout.engine + 1) % 4;
    else return;
    audio.click();
    saveProfile();
  }

  function handleCampaignNav(press) {
    if (press === 'left') state.selectedSortie = Math.max(0, state.selectedSortie - 1);
    else if (press === 'right') state.selectedSortie = Math.min(17, state.selectedSortie + 1);
    else if (press === 'up') state.selectedSortie = Math.max(0, state.selectedSortie - 3);
    else if (press === 'down') state.selectedSortie = Math.min(17, state.selectedSortie + 3);
    else return;
    audio.click();
  }

  function handleClicks(clicks) {
    for (const click of clicks) {
      audio.unlock();
      if (helpOpen) { helpOpen = false; continue; }
      if (screen === 'title') goTo('hangar');
      else if (screen === 'hangar') {
        let handled = false;
        for (let i = 0; i < 12; i++) {
          const rect = hangarCellRect(i);
          if (click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h) {
            state.selectedAircraft = i;
            handled = true;
            audio.click();
            saveProfile();
          }
        }
        ['weapon', 'armor', 'engine'].forEach((key, index) => {
          const rect = loadoutChipRect(index);
          if (click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h) {
            state.loadout[key] = (state.loadout[key] + 1) % 4;
            handled = true;
            audio.click();
            saveProfile();
          }
        });
        if (!handled && click.x > 1000 && click.y > 600
          && isAircraftUnlocked(state.selectedAircraft, state.profile.totalScore)) goTo('campaign');
      } else if (screen === 'campaign') {
        let handled = false;
        for (let i = 0; i < 18; i++) {
          const point = sortieNodePoint(i);
          if (Math.hypot(click.x - point.x, click.y - point.y) < 24) {
            state.selectedSortie = i;
            handled = true;
            audio.click();
          }
        }
        if (!handled && click.x >= 1080 && click.x <= 1232 && click.y >= 518 && click.y <= 568) {
          launchSelectedSortie();
        }
      } else if (screen === 'debrief') {
        state.selectedSortie = Math.min(17, state.profile.completedSorties);
        goTo('campaign');
      }
    }
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) audio.setMuted(!audio.isMuted());
    if (actions & ACTION_HELP) helpOpen = !helpOpen;
    if (helpOpen && (actions & ACTION_BACK)) helpOpen = false;
    if (helpOpen) return;
    if (screen === 'title' && (actions & ACTION_CONFIRM)) {
      audio.unlock();
      goTo('hangar');
    } else if (screen === 'hangar' && (actions & ACTION_CONFIRM)) {
      if (isAircraftUnlocked(state.selectedAircraft, state.profile.totalScore)) goTo('campaign');
      else announce('That aircraft is locked. Earn more score to unlock it.');
    } else if (screen === 'campaign' && (actions & ACTION_CONFIRM)) {
      launchSelectedSortie();
    } else if (screen === 'campaign' && (actions & ACTION_BACK)) {
      goTo('hangar');
    } else if (screen === 'flight' && (actions & ACTION_PAUSE)) {
      goTo('paused');
    } else if (screen === 'paused' && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) {
      goTo('flight');
    } else if (screen === 'flight' && (actions & ACTION_CONFIRM) && state.pilot.landed) {
      if (takeOffFromRunway(state)) audio.landingThump();
    } else if (screen === 'debrief' && (actions & ACTION_CONFIRM)) {
      state.selectedSortie = Math.min(17, state.profile.completedSorties);
      goTo('campaign');
    }
  }

  function stepFlight() {
    const controls = input.flightControls();
    // Missile presses are queued one-shot actions; fold them into this step.
    stepWorld(state, controls, STEP);
    if (controls.fireGuns && state.gunAmmo > 0) audio.guns();
    if (state.kills > previousKills) {
      previousKills = state.kills;
      audio.explosion();
    }
    if (state.lock.locked && !previousLocked) audio.lockTone();
    previousLocked = state.lock.locked;
    if ((state.phase === 'done' || state.phase === 'failed') && profileSavedForResult !== state.result) {
      profileSavedForResult = state.result;
      saveProfile();
      goTo('debrief');
    }
  }

  function stepTitleAttract() {
    // The autopilot holds a gentle bank over the archipelago behind the title.
    const controls = {
      throttleDelta: state.pilot.throttle < 0.74 ? 0.4 : 0,
      pitchInput: state.pilot.pitchDeg < 4 ? 0.25 : 0,
      rollInput: -0.52,
      fireGuns: false,
      fireMissile: false,
    };
    stepWorld(state, controls, STEP);
    state.message = '';
    state.warning = '';
    if (state.phase === 'done' || state.phase === 'failed' || state.pilot.altitudeFt < 1500) {
      startSortie(state, 5);
      state.pilot.x = 4200;
      state.pilot.y = 9400;
      state.pilot.headingDeg = 90;
      state.pilot.altitudeFt = 4850;
      state.pilot.speedKt = 342;
      state.message = '';
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    if (actions & ACTION_MISSILE && screen === 'flight' && !helpOpen) {
      const before = state.missiles.length;
      stepWorld(state, { ...input.flightControls(), fireMissile: true }, 0);
      if (state.missiles.length > before) audio.missileLaunch();
    }
    handleActions(actions);
    for (const press of input.takeNavPresses()) {
      if (helpOpen) continue;
      if (screen === 'hangar') handleHangarNav(press);
      else if (screen === 'campaign') handleCampaignNav(press);
      else if (screen === 'paused' && press === 'abandon') {
        state.selectedSortie = Math.min(17, state.profile.completedSorties);
        goTo('campaign');
      }
    }
    handleClicks(input.takeClicks());

    if (!helpOpen && (screen === 'flight' || screen === 'title' || screen === 'debrief')) {
      while (accumulator >= STEP) {
        if (screen === 'flight') stepFlight();
        else if (screen === 'title') stepTitleAttract();
        else stepWorld(state, { throttleDelta: 0, pitchInput: 0, rollInput: 0, fireGuns: false, fireMissile: false }, STEP);
        accumulator -= STEP;
        if (screen !== 'flight' && screen !== 'title' && screen !== 'debrief') break;
      }
    } else {
      accumulator = 0;
      state.time += 1 / 60; // hangar and campaign animations keep breathing
    }
    audio.engine(state.pilot.throttle, screen === 'flight' && !state.pilot.landed);
    drawScreen(screen, input.mouse, helpOpen);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'flight') goTo('paused');
  });

  announce('Emberwing, Archipelago Aces. Press Enter to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
