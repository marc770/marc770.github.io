import { t } from '../i18n.js';

/**
 * The loading screen while the NPCs' language model loads (the #loading panel
 * in index.html). It shows the NPCs of this game asleep, each with a ring in
 * its colour that fills as the model loads, and they wake up one by one. No
 * technical details: how far it has come, and on the first visit a note that
 * it takes a while. The quiz waits while the screen is open (main.js checks
 * `open`).
 *
 *   show(faces)                 faces: [{ name, color }], the NPCs in the game
 *   progress(pct, downloading)  downloading: true while files are downloaded
 *                               (the first visit), false or null otherwise
 *   finish()                    everyone wakes up, then the screen closes
 *   close()                     "Play now" and Esc do this; loading goes on
 *   render()                    after the language changes
 */
export function createLoadingScreen() {
  const $ = (id) => document.getElementById(id);
  const el = {
    panel: $('loading'), faces: $('loading-faces'), title: $('loading-title'),
    status: $('loading-status'), note: $('loading-note'), play: $('loading-play'), answer: $('answer'),
  };
  let faces = [];
  let state = null; // { pct, downloading, done }
  let timer = 0;

  el.play.addEventListener('click', () => close());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state) close();
  });

  function show(list) {
    clearTimeout(timer);
    el.faces.replaceChildren(...list.map(face));
    el.faces.style.setProperty('--cols', String(list.length <= 4 ? list.length : Math.ceil(list.length / 2))); // 6 → 3 + 3
    faces = [...el.faces.children];
    state = { pct: 0, downloading: null, done: false };
    render();
    el.panel.hidden = false;
    el.play.focus({ preventScroll: true });
  }

  function progress(pct, downloading) {
    if (!state || state.done) return;
    state.pct = pct;
    state.downloading = downloading;
    render();
  }

  function finish() {
    if (!state) return;
    state = { pct: 100, downloading: false, done: true };
    render();
    timer = setTimeout(close, 1200); // a moment to see them all awake
  }

  function close() {
    if (!state) return;
    clearTimeout(timer);
    state = null;
    el.panel.hidden = true;
    el.answer?.focus({ preventScroll: true });
  }

  function render() {
    if (!state) return;
    el.panel.classList.toggle('done', state.done);
    el.title.textContent = t(state.done ? 'loadingDone' : 'loadingTitle');
    el.status.textContent = t('loadingPct', { pct: state.pct });
    el.status.setAttribute('aria-valuenow', String(state.pct));
    el.note.textContent = t('loadingFirstTime');
    el.note.hidden = state.downloading !== true;
    el.play.textContent = t('loadingPlay');
    // Each NPC has an equal share of the progress: with two, the first wakes at 50 %.
    faces.forEach((f, i) => {
      const p = Math.min(1, Math.max(0, (state.pct / 100) * faces.length - i));
      f.querySelector('.ring').style.strokeDashoffset = String(100 - p * 100);
      f.classList.toggle('awake', p >= 1);
    });
  }

  return {
    get open() {
      return state !== null;
    },
    show,
    progress,
    finish,
    close,
    render,
  };
}

const SVG = 'http://www.w3.org/2000/svg';

/** A sleeping robot face in the NPC's colour, with a progress ring around it. */
function face({ name, color }) {
  const figure = document.createElement('figure');
  figure.className = 'face';
  figure.style.setProperty('--c', color ?? 'var(--npc)');
  figure.style.setProperty('--delay', `${-Math.random() * 3}s`); // they don't breathe in step
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 80 80');
  svg.innerHTML = `
    <circle class="ring-track" cx="40" cy="40" r="37"/>
    <circle class="ring" cx="40" cy="40" r="37" pathLength="100"/>
    <g class="robot">
      <line class="antenna" x1="40" y1="17" x2="40" y2="24"/>
      <circle class="antenna-tip" cx="40" cy="15" r="2.6"/>
      <rect class="head" x="22" y="24" width="36" height="31" rx="9"/>
      <path class="lid" d="M28.5 39.5 q4.5 4 9 0 M42.5 39.5 q4.5 4 9 0"/>
      <circle class="eye" cx="33" cy="38.5" r="3.2"/>
      <circle class="eye" cx="47" cy="38.5" r="3.2"/>
      <path class="mouth" d="M35.5 47.5 q4.5 2.5 9 0"/>
    </g>`;
  const zs = document.createElement('span');
  zs.className = 'zzz';
  zs.setAttribute('aria-hidden', 'true');
  zs.innerHTML = '<i>z</i><i>z</i><i>z</i>';
  const caption = document.createElement('figcaption');
  caption.textContent = name;
  figure.append(svg, zs, caption);
  return figure;
}
