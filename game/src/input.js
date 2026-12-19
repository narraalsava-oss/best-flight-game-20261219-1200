// Keyboard and mouse input. Held keys give throttle, pitch and roll; one-shot presses
// (confirm, pause, missile, help, mute, loadout) are queued as flags the loop takes once,
// so a press between two frames is never lost. The mouse aims the gun reticle, left button
// fires the guns, right button looses a missile, and clicks drive the hangar and campaign.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MISSILE = 4;
export const ACTION_HELP = 8;
export const ACTION_MUTE = 16;
export const ACTION_BACK = 32;

const THROTTLE_UP = new Set(['KeyW', 'ShiftLeft', 'ShiftRight']);
const THROTTLE_DOWN = new Set(['KeyS', 'ControlLeft', 'ControlRight']);
const PITCH_UP = new Set(['ArrowUp']);
const PITCH_DOWN = new Set(['ArrowDown']);
const ROLL_LEFT = new Set(['ArrowLeft', 'KeyA']);
const ROLL_RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const NAV_KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let navPresses = [];
  let clicks = [];
  const mouse = { x: 640, y: 330, down: false, rightDown: false };

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width * 1280,
      y: (event.clientY - rect.top) / rect.height * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) { event.preventDefault(); return; }
    held.add(event.code);
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE | ACTION_BACK;
    else if (event.code === 'KeyF') actions |= ACTION_MISSILE;
    else if (event.code === 'KeyH') actions |= ACTION_HELP;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'KeyZ') navPresses.push('loadout-weapon');
    else if (event.code === 'KeyX') navPresses.push('loadout-armor');
    else if (event.code === 'KeyC') navPresses.push('loadout-engine');
    else if (event.code === 'KeyQ') navPresses.push('abandon');
    if (NAV_KEYS[event.code]) navPresses.push(NAV_KEYS[event.code]);
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => {
    held.clear();
    mouse.down = false;
    mouse.rightDown = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    if (event.button === 2) {
      mouse.rightDown = true;
      actions |= ACTION_MISSILE;
    } else {
      mouse.down = true;
      clicks.push({ x: point.x, y: point.y });
    }
    event.preventDefault();
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 2) mouse.rightDown = false;
    else mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  const anyHeld = (set) => [...set].some((code) => held.has(code));

  return {
    mouse,
    /** The pilot's controls for one simulation step, read from whatever is held right now. */
    flightControls() {
      return {
        throttleDelta: (anyHeld(THROTTLE_UP) ? 1 : 0) - (anyHeld(THROTTLE_DOWN) ? 1 : 0),
        pitchInput: (anyHeld(PITCH_UP) ? 1 : 0) - (anyHeld(PITCH_DOWN) ? 1 : 0),
        rollInput: (anyHeld(ROLL_RIGHT) ? 1 : 0) - (anyHeld(ROLL_LEFT) ? 1 : 0),
        fireGuns: mouse.down || held.has('Space'),
        fireMissile: false, // missiles are one-shot, handled through takeActions
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeNavPresses() {
      const taken = navPresses;
      navPresses = [];
      return taken;
    },
    takeClicks() {
      const taken = clicks;
      clicks = [];
      return taken;
    },
  };
}
