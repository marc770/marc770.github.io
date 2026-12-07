/**
 * TODO: implement game.
 *
 * The engine calls:
 *   update(dt)   60 times a second (dt in seconds)
 *   render(ctx)  every frame; ctx draws in CSS pixels, view.width × view.height
 *
 * input: input.isDown('left'), input.wasPressed('action'), input.pointer {x, y, down}
 * ui:    ui.add('top-left', '<span>…</span>') — see js/ui.js
 */
export function createGame({ view, input, ui }) {
  function update(dt) {
    // TODO: game logic
  }

  function render(ctx) {
    // TODO: draw the game. For now: a faint dot grid, so the window isn't blank.
    ctx.fillStyle = 'rgba(201, 209, 217, 0.08)';
    for (let y = 24; y < view.height; y += 24) {
      for (let x = 24; x < view.width; x += 24) ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  return { update, render };
}
