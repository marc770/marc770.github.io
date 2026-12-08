/**
 * Keyboard + pointer (mouse/touch/pen) input, polled from update().
 *
 *   input.isDown('left')      held right now
 *   input.wasPressed('action') pressed since the last update (keys or a tap)
 *   input.pointer             { x, y, down } in logical coordinates
 *
 * Change BINDINGS to add actions. Call endFrame() after every update().
 */
const BINDINGS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  action: ['Space', 'Enter'],
};
const GAME_KEYS = new Set(Object.values(BINDINGS).flat());

export function createInput(canvas, screen) {
  const held = new Set();
  const pressed = new Set();
  const pointer = { x: 0, y: 0, down: false, pressed: false };

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return; // let people type
    if (GAME_KEYS.has(e.code)) e.preventDefault(); // no page scrolling
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => { held.clear(); pointer.down = false; });

  const movePointer = (e) => Object.assign(pointer, screen.toLogical(e.clientX, e.clientY));
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    movePointer(e);
    pointer.down = true;
    pointer.pressed = true;
  });
  canvas.addEventListener('pointermove', movePointer);
  const release = () => { pointer.down = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  return {
    pointer,
    isDown: (action) => BINDINGS[action].some((code) => held.has(code)),
    wasPressed: (action) => BINDINGS[action].some((code) => pressed.has(code))
      || (action === 'action' && pointer.pressed),
    endFrame() {
      pressed.clear();
      pointer.pressed = false;
    },
  };
}
