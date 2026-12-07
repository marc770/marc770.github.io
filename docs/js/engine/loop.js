/**
 * Fixed-timestep game loop: update() always gets the same dt, so physics and
 * gameplay behave the same on 60 Hz and 120 Hz screens. render() runs once per
 * animation frame.
 */
export function startLoop({ update, render, step = 1 / 60 }) {
  let last = performance.now();
  let accumulator = 0;
  let running = true;

  function frame(now) {
    if (!running) return;
    // Clamp long gaps (tab in background, breakpoint) so we don't fast-forward.
    accumulator += Math.min((now - last) / 1000, 0.25);
    last = now;
    while (accumulator >= step) {
      update(step);
      accumulator -= step;
    }
    render(accumulator / step);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
  return { stop: () => { running = false; } };
}
