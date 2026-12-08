import { t } from '../i18n.js';

/**
 * A seven-segment "digital clock" number display, drawn as SVG. Unlit
 * segments stay faintly visible, like a real LED/LCD display.
 *
 *   const display = createSegmentDisplay(element, 2);
 *   display.set(60);   // "60";  display.set(9) shows " 9"
 */
const DIGITS = {
  0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc',
  5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', ' ': '',
};

// Segment shapes in a 60×100 box: hexagons, 10 units thick.
const h = (y, x1, x2) => `${x1},${y} ${x1 + 5},${y - 5} ${x2 - 5},${y - 5} ${x2},${y} ${x2 - 5},${y + 5} ${x1 + 5},${y + 5}`;
const v = (x, y1, y2) => `${x},${y1} ${x + 5},${y1 + 5} ${x + 5},${y2 - 5} ${x},${y2} ${x - 5},${y2 - 5} ${x - 5},${y1 + 5}`;
const SEGMENTS = {
  a: h(8, 10, 50), g: h(50, 10, 50), d: h(92, 10, 50),
  f: v(8, 10, 48), b: v(52, 10, 48), e: v(8, 52, 90), c: v(52, 52, 90),
};

export function createSegmentDisplay(container, digits = 2) {
  container.classList.add('segments');
  const cells = Array.from({ length: digits }, () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 60 100');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = Object.entries(SEGMENTS).map(([name, points]) => `<polygon data-seg="${name}" points="${points}"/>`).join('');
    container.append(svg);
    return svg;
  });

  return {
    set(value) {
      const text = String(value).padStart(digits, ' ').slice(-digits);
      cells.forEach((svg, i) => {
        const lit = DIGITS[text[i]] ?? '';
        for (const seg of svg.children) seg.classList.toggle('on', lit.includes(seg.dataset.seg));
      });
      container.setAttribute('aria-label', t('secondsLeft', { n: value }));
    },
  };
}
