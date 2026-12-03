// Keyboard and mouse input. The keyboard feeds the player's driving input
// record (throttle / steer / drift / boost) plus one-shot action flags the
// screens consume (confirm, back, reset, mute, pause). The mouse drives the
// menu, garage and results buttons through a simple rectangle registry that
// the renderer fills each frame.

/**
 * The one-shot action for a key code, if any. Pure (no window access) so
 * tests can prove every circuit is reachable from the keyboard: Digit1..5
 * pick the five circuits directly. Driving keys (arrows/WASD) keep working
 * through `poll`.
 */
export function keyActionFor(code) {
  if (code === 'Enter' || code === 'NumpadEnter') return 'confirm';
  if (code === 'Escape') return 'back';
  if (code === 'KeyR') return 'reset';
  if (code === 'KeyM') return 'mute';
  if (code === 'KeyP') return 'pause';
  if (code === 'Space') return 'boostTap';
  // No arrow-key track cycling: the arrows steer every frame in a race, so
  // queuing one-shot track flags from them would leak stale steps into the
  // menu. Digit1..5 select circuits directly instead.
  if (/^Digit[1-9]$/.test(code)) return `track${Number(code.slice(5)) - 1}`;
  return null;
}

/** Create the input state and attach its listeners to the window/canvas. */
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    throttle: 0,
    steer: 0,
    drift: false,
    boost: false,
    pressed: new Set(),
    mouse: { x: 0, y: 0, clicked: false },
    buttons: [],
    attachButton(x, y, w, h, action) {
      input.buttons.push({ x, y, w, h, action });
    },
    clearButtons() {
      input.buttons.length = 0;
    },
    consume(action) {
      if (input.pressed.has(action)) {
        input.pressed.delete(action);
        return true;
      }
      return false;
    },
    endFrame() {
      input.mouse.clicked = false;
    },
  };

  const flagFor = (code) => keyActionFor(code);

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) {
      const flag = flagFor(event.code);
      if (flag) input.pressed.add(flag);
    }
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  const toGameCoords = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  canvas.addEventListener('mousemove', (event) => {
    const p = toGameCoords(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toGameCoords(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.clicked = true;
    for (const button of input.buttons) {
      if (p.x >= button.x && p.x <= button.x + button.w && p.y >= button.y && p.y <= button.y + button.h) {
        input.pressed.add(button.action);
      }
    }
  });

  /** Refresh the continuous driving record from the held keys. */
  input.poll = () => {
    const up = keys.has('KeyW') || keys.has('ArrowUp');
    const down = keys.has('KeyS') || keys.has('ArrowDown');
    const left = keys.has('KeyA') || keys.has('ArrowLeft');
    const right = keys.has('KeyD') || keys.has('ArrowRight');
    input.throttle = (up ? 1 : 0) - (down ? 1 : 0);
    input.steer = (right ? 1 : 0) - (left ? 1 : 0);
    input.drift = keys.has('ShiftLeft') || keys.has('ShiftRight');
    input.boost = keys.has('Space');
  };
  return input;
}
