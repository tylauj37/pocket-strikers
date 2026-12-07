// Keyboard + mouse, read every frame by the game loop. Arrow keys and WASD
// move; Space taps pass and holding Space charges a shot; Shift sprints;
// P or Escape pauses; Enter confirms on menus.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PASS = 'pass';
export const ACTION_SHOOT = 'shoot';
export const ACTION_PAUSE = 'pause';

const MOVE_KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

export function createInput(canvas) {
  const keys = new Set();
  /** Clicks since the last frame, in canvas pixels: {x, y}. */
  const clicks = [];
  /** Mouse position in canvas pixels (for hover highlights). */
  const mouse = { x: -1, y: -1 };
  /** Pressed-this-frame actions, drained by the loop. */
  const pressed = new Set();
  let spaceDownSince = null;
  let spaceWasDown = false;

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onKeyDown(event) {
    if (MOVE_KEYS[event.code]) {
      keys.add(MOVE_KEYS[event.code]);
      event.preventDefault();
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') keys.add('sprint');
    if (event.code === 'Space') {
      if (!spaceWasDown) spaceDownSince = performance.now();
      spaceWasDown = true;
      keys.add('space');
      event.preventDefault();
    }
    if (event.code === 'Enter') pressed.add(ACTION_CONFIRM);
    if (event.code === 'KeyP' || event.code === 'Escape') pressed.add(ACTION_PAUSE);
  }

  function onKeyUp(event) {
    if (MOVE_KEYS[event.code]) keys.delete(MOVE_KEYS[event.code]);
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') keys.delete('sprint');
    if (event.code === 'Space') {
      keys.delete('space');
      if (spaceWasDown && spaceDownSince !== null) {
        const heldSeconds = (performance.now() - spaceDownSince) / 1000;
        pressed.add(heldSeconds >= 0.18 ? ACTION_SHOOT : ACTION_PASS);
        pressed.add('__spaceHeld:' + heldSeconds.toFixed(3));
      }
      spaceWasDown = false;
      spaceDownSince = null;
    }
  }

  function onPointerDown(event) {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    clicks.push(point);
  }

  function onPointerMove(event) {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);

  return {
    keys,
    clicks,
    mouse,
    pressed,
    /** How long Space has been held, in seconds (0 when not held). */
    spaceHeldSeconds() {
      if (!spaceWasDown || spaceDownSince === null) return 0;
      return (performance.now() - spaceDownSince) / 1000;
    },
    spaceHeld() {
      return spaceWasDown;
    },
    /** Movement vector from the held keys, normalised. */
    moveVector() {
      let x = 0;
      let y = 0;
      if (keys.has('left')) x -= 1;
      if (keys.has('right')) x += 1;
      if (keys.has('up')) y -= 1;
      if (keys.has('down')) y += 1;
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    /** Take and clear the clicks and pressed actions for this frame. */
    drain() {
      const takenClicks = clicks.splice(0, clicks.length);
      const takenPressed = new Set(pressed);
      pressed.clear();
      return { clicks: takenClicks, pressed: takenPressed };
    },
  };
}
