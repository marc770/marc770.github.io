import { t } from '../i18n.js';
import { shuffle } from './questions.js';

/**
 * The answer as blanks, one per character: _ _ _ _ _ (5). As time runs out,
 * a few random letters are shown: _ A _ _ _. Hyphens and apostrophes are
 * shown from the start, and the length is written after the blanks the way
 * crosswords do it: (5), (4-2-6) for Port-au-Prince.
 *
 * One letter is shown at each time in REVEAL_AT, but never more than a third
 * of the letters, so a 2-letter answer gets no help.
 */
export const REVEAL_AT = [30, 20, 10]; // seconds left

export function createBlanks(container) {
  let chars = [];
  let cells = [];
  let plan = []; // indexes of the letters to show, in order
  let shown = 0;
  const said = document.createElement('span'); // what a screen reader hears
  said.className = 'sr-only';

  function reveal(i, className) {
    cells[i].textContent = chars[i].ch;
    cells[i].classList.add(className);
  }

  function describe() {
    const letters = chars.filter((c) => c.letter).length;
    const pattern = chars.map((c, i) => (c.letter && !cells[i].textContent ? t('blank') : c.ch)).join(' ');
    said.textContent = t('blanksSaid', { n: letters }) + (shown ? `: ${pattern}` : '');
  }

  return {
    /** Shows blanks for a new answer. */
    show(answer) {
      chars = splitAnswer(answer);
      plan = pickReveals(chars);
      shown = 0;
      cells = chars.map((c) => {
        const cell = document.createElement('span');
        cell.className = c.letter ? 'cell' : 'cell sep';
        if (!c.letter) cell.textContent = c.ch;
        cell.setAttribute('aria-hidden', 'true');
        return cell;
      });
      const length = document.createElement('span');
      length.className = 'length';
      length.textContent = `(${enumeration(chars)})`;
      length.setAttribute('aria-hidden', 'true');
      container.className = 'hint';
      container.replaceChildren(...cells, length, said);
      describe();
    },
    /** Shows the next planned letters once the time is low enough. */
    update(timeLeft) {
      let changed = false;
      while (shown < plan.length && timeLeft <= REVEAL_AT[shown]) {
        reveal(plan[shown++], 'shown');
        changed = true;
      }
      if (changed) describe();
    },
    /** Fills in the whole answer when the question ends. */
    fill(result) {
      chars.forEach((c, i) => { if (c.letter && !cells[i].textContent) reveal(i, 'filled'); });
      container.classList.add(result === 'correct' ? 'right' : 'missed');
    },
    /** The blanks as text, like "_ A _ _ _" (for NPC brains). */
    get pattern() {
      return chars.map((c, i) => (c.letter && !cells[i].textContent ? '_' : c.ch)).join(' ');
    },
    /** Indexes (into the answer) of the letters still hidden. */
    get hidden() {
      return chars.flatMap((c, i) => (c.letter && !cells[i].textContent ? [i] : []));
    },
    /** How many letters have been shown as hints so far. */
    get revealed() {
      return shown;
    },
  };
}

/** One entry per character; `letter` is false for hyphens, apostrophes and the like. */
export function splitAnswer(answer) {
  return Array.from(answer.normalize('NFC'), (ch) => ({ ch, letter: /[\p{L}\p{N}]/u.test(ch) }));
}

/** Picks which letters to show, at most one per REVEAL_AT time and a third of the letters. */
export function pickReveals(chars) {
  const letters = chars.flatMap((c, i) => (c.letter ? [i] : []));
  return shuffle(letters).slice(0, Math.min(REVEAL_AT.length, Math.floor(letters.length / 3)));
}

/** Crossword-style length: "5", or "4-2-6" for Port-au-Prince, "1'7" for N'Djamena. */
export function enumeration(chars) {
  let out = '';
  let run = 0;
  for (const c of chars) {
    if (c.letter) run++;
    else {
      out += (run || '') + c.ch;
      run = 0;
    }
  }
  return out + (run || '');
}
