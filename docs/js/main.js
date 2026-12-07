import { createScreen } from './engine/screen.js';
import { createInput } from './engine/input.js';
import { startLoop } from './engine/loop.js';
import { createUI } from './ui.js';
import { createGame } from './game.js';

const canvas = document.getElementById('game');
const screen = createScreen(canvas);
const input = createInput(canvas, screen);
const ui = createUI();
const game = createGame({ view: screen, input, ui });

// Small debug readout in the corner; delete when you don't need it.
const debug = document.getElementById('debug');
let frames = 0;
let fpsTime = performance.now();

startLoop({
  update(dt) {
    game.update(dt);
    input.endFrame();
  },
  render() {
    screen.begin();
    game.render(screen.ctx);

    frames++;
    const now = performance.now();
    if (debug && now - fpsTime >= 500) {
      const fps = Math.round((frames * 1000) / (now - fpsTime));
      debug.textContent = `${fps} fps · ${Math.round(screen.width)}×${Math.round(screen.height)}`;
      frames = 0;
      fpsTime = now;
    }
  },
});
