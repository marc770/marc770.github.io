import { decimal, t } from '../i18n.js';

/**
 * The loading screen for the NPCs' language model (the #loading panel in
 * index.html). The model is big (about 1 GB the first time), so the screen
 * shows the progress. The quiz waits while the screen is open (main.js
 * checks `open`).
 *
 *   loading(info, onCancel) opens it. "Play while it loads" closes the
 *                           screen and the load goes on; "Cancel" closes it
 *                           and calls onCancel.
 *   progress(pct, downloading)  downloading: true, false (starting) or null (not known yet)
 *   close()
 *
 * info is { name, mb }: the model's name and the download size in MB (null
 * when not known).
 */
export function createLoadingScreen() {
  const $ = (id) => document.getElementById(id);
  const el = {
    panel: $('loading'), title: $('loading-title'), about: $('loading-about'),
    track: $('loading-track'), bar: $('loading-bar'), status: $('loading-status'),
    yes: $('loading-yes'), no: $('loading-no'), answer: $('answer'),
  };
  let state = null; // { info, pct, downloading, onCancel }

  el.yes.addEventListener('click', () => close()); // play while it loads
  el.no.addEventListener('click', () => {
    const { onCancel } = state ?? {};
    close();
    onCancel?.();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state) close(); // Esc: play while it loads
  });

  function open(next) {
    state = next;
    render();
    el.panel.hidden = false;
    el.yes.focus();
  }

  function close() {
    if (!state) return;
    state = null;
    el.panel.hidden = true;
    el.answer?.focus({ preventScroll: true });
  }

  function render() {
    if (!state) return;
    const { name, mb } = state.info;
    el.title.textContent = t('loadingTitle');
    el.about.textContent = mb ? t('loadingAbout', { model: name, size: size(mb) }) : t('loadingAboutNoSize', { model: name });
    el.bar.style.width = `${state.pct}%`;
    el.track.setAttribute('aria-valuenow', String(state.pct));
    const key = state.downloading === null ? 'loadingBusy' : state.downloading ? 'loadingDownloading' : 'loadingStarting';
    el.status.textContent = t(key, { pct: state.pct });
    el.yes.textContent = t('loadingPlay');
    el.no.textContent = t('loadingCancel');
  }

  return {
    get open() {
      return state !== null;
    },
    loading(info, onCancel) {
      open({ info, pct: 0, downloading: null, onCancel });
    },
    progress(pct, downloading) {
      if (!state) return;
      state.pct = pct;
      state.downloading = downloading;
      render();
    },
    close,
    /** Call after the language changes. */
    render,
  };
}

/** 984 → "1,0 GB", 352 → "350 MB". */
function size(mb) {
  return mb >= 950 ? `${decimal(mb / 1000)} GB` : `${Math.round(mb / 10) * 10} MB`;
}
