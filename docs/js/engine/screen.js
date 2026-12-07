/**
 * Keeps the canvas the same size as its box on the page, sharp on high-DPI
 * screens. Draw in CSS pixels: screen.width × screen.height (read them every
 * frame, they change when the window is resized or the phone is rotated).
 */
export function createScreen(canvas) {
  const ctx = canvas.getContext('2d');
  const screen = {
    canvas, ctx, width: 0, height: 0, dpr: 1,

    /** Clears the canvas and sets up CSS-pixel coordinates. */
    begin() {
      ctx.setTransform(screen.dpr, 0, 0, screen.dpr, 0, 0);
      ctx.clearRect(0, 0, screen.width, screen.height);
    },

    /** Converts a pointer position (clientX/clientY) to canvas coordinates. */
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    },
  };

  function resize() {
    screen.width = canvas.clientWidth;
    screen.height = canvas.clientHeight;
    screen.dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(screen.width * screen.dpr);
    canvas.height = Math.round(screen.height * screen.dpr);
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  return screen;
}
