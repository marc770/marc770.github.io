/**
 * Tiny helper for the HTML overlay in index.html. You can also just edit the
 * HTML and CSS directly.
 *
 *   ui.add('top-left', '<span class="score">0</span>')   // returns the element
 *   ui.add('bottom-right', '<button>Pause</button>')     // buttons get taps
 *   ui.slot('center').hidden = true                      // e.g. hide the TODO
 *
 * Slots: top, top-left, top-right, center, bottom-left, bottom-right.
 */
export function createUI(root = document.getElementById('ui')) {
  const slot = (name) => {
    const el = root.querySelector(`[data-slot="${name}"]`);
    if (!el) throw new Error(`No UI slot named "${name}"`);
    return el;
  };

  return {
    root,
    slot,
    add(name, html) {
      const template = document.createElement('template');
      template.innerHTML = html.trim();
      const el = template.content.firstElementChild;
      slot(name).append(el);
      return el;
    },
  };
}
