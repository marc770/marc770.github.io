import { encodeQR } from '../lib/qrcode.js';
import { renderCard, emblemIcon, THEMES, EMBLEMS, MODULE_STYLES, EYE_STYLES, FRAMES } from './render.js';

// The game lives one level up. When this page runs locally, a phone could not
// reach that address, so fall back to the published site.
const PUBLISHED_URL = 'https://marc770.github.io/';
const IS_LOCAL = location.protocol === 'file:' || isLocalHost(location.hostname);
const GAME_URL = IS_LOCAL ? PUBLISHED_URL : new URL('../', location.href).href;

const STORAGE_KEY = 'christmas-qr:v1';
const DEFAULTS = {
  url: GAME_URL,
  caption: 'Scan to play!',
  theme: 'classic',
  emblem: 'tree',
  modules: 'rounded',
  eyes: 'ornament',
  frame: 'card',
  snow: true,
  pngSize: '2048',
  printCount: '1',
};
const ECC_RECOVERY = { L: '7%', M: '15%', Q: '25%', H: '30%' };

const $ = (id) => document.getElementById(id);
const form = $('controls');
const preview = $('preview');
const status = $('status');
const details = $('details');
const urlInput = $('url');
const urlHint = $('url-hint');
const exportButtons = ['download-png', 'download-svg', 'print'].map($);

let state = loadState();
let current = null; // { card, text } for the code on screen
let checkTimer = 0;
let checkToken = 0;
let jsQRPromise = null;

buildChoices();
writeForm(state);
state = readForm(); // drops saved values that are no longer valid options
update();

form.addEventListener('input', () => { state = readForm(); update(); });
form.addEventListener('submit', (e) => e.preventDefault());
$('use-main').addEventListener('click', () => { urlInput.value = GAME_URL; state = readForm(); update(); });
$('caption-presets').addEventListener('click', (e) => {
  const button = e.target.closest('button[data-caption]');
  if (!button) return;
  $('caption').value = button.dataset.caption;
  state = readForm();
  update();
});
$('reset').addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEY);
  writeForm(DEFAULTS);
  state = readForm();
  update();
});
$('download-png').addEventListener('click', downloadPng);
$('download-svg').addEventListener('click', downloadSvg);
$('print').addEventListener('click', printSheet);

// --- State & form --------------------------------------------------------------

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* private mode */ }
}

function buildChoices() {
  radioGroup('theme', THEMES, (value, theme) => `<span class="swatch" style="--paper:${theme.paper};--ink:${theme.ink};--eye:${theme.eye};--card:${theme.card}"></span>${theme.label}`);
  radioGroup('emblem', EMBLEMS, (value, label) => `<span class="icon" data-emblem="${value}"></span><span class="name">${label}</span>`);
  radioGroup('modules', MODULE_STYLES);
  radioGroup('eyes', EYE_STYLES);
  radioGroup('frame', FRAMES);
}

function radioGroup(name, options, render = (value, label) => label) {
  $(name).innerHTML = Object.entries(options).map(([value, option]) => (
    `<label class="choice"><input type="radio" name="${name}" value="${value}"><span>${render(value, option)}</span></label>`
  )).join('');
}

function readForm() {
  const data = new FormData(form);
  return {
    ...state,
    url: urlInput.value.trim(),
    caption: $('caption').value,
    theme: data.get('theme') ?? DEFAULTS.theme,
    emblem: data.get('emblem') ?? DEFAULTS.emblem,
    modules: data.get('modules') ?? DEFAULTS.modules,
    eyes: data.get('eyes') ?? DEFAULTS.eyes,
    frame: data.get('frame') ?? DEFAULTS.frame,
    snow: $('snow').checked,
    pngSize: $('png-size').value || DEFAULTS.pngSize,
    printCount: $('print-count').value || DEFAULTS.printCount,
  };
}

function writeForm(s) {
  urlInput.value = s.url;
  $('caption').value = s.caption;
  for (const name of ['theme', 'emblem', 'modules', 'eyes', 'frame']) {
    const input = form.querySelector(`input[name="${name}"][value="${s[name]}"]`)
      ?? form.querySelector(`input[name="${name}"][value="${DEFAULTS[name]}"]`);
    input.checked = true;
  }
  $('snow').checked = s.snow;
  $('png-size').value = s.pngSize;
  $('print-count').value = s.printCount;
}

// --- Rendering --------------------------------------------------------------

function update() {
  saveState();
  refreshEmblemIcons();
  $('snow').disabled = state.frame === 'none';
  showUrlHint(state.url);

  const text = state.url;
  if (!text) {
    current = null;
    preview.innerHTML = '<p class="empty">Type a link to make a code.</p>';
    details.textContent = '';
    setStatus('', '');
    exportButtons.forEach((b) => { b.disabled = true; });
    return;
  }

  let qr;
  try {
    // A centre picture hides modules, so it needs the strongest error correction.
    qr = encodeQR(text, { ecc: state.emblem === 'none' ? 'Q' : 'H' });
  } catch {
    current = null;
    preview.innerHTML = '<p class="empty">That is too long for a QR code. Try a shorter link.</p>';
    details.textContent = '';
    setStatus('fail', '');
    exportButtons.forEach((b) => { b.disabled = true; });
    return;
  }

  const card = renderCard(qr, state);
  current = { card, text };
  preview.innerHTML = card.svg;
  preview.setAttribute('aria-label', `QR code that opens ${text}`);
  details.textContent = `Opens ${text} · ${qr.size}×${qr.size} modules (version ${qr.version}) · error correction ${qr.ecc}, can lose ~${ECC_RECOVERY[qr.ecc]}`;
  exportButtons.forEach((b) => { b.disabled = false; });
  scheduleScanCheck();
}

function refreshEmblemIcons() {
  for (const icon of document.querySelectorAll('.icon[data-emblem]')) {
    const name = icon.dataset.emblem;
    const key = `${name}:${state.theme}`;
    if (icon.dataset.key === key) continue;
    icon.dataset.key = key;
    icon.innerHTML = name === 'none' ? '<span class="none">∅</span>' : emblemIcon(name, state.theme);
  }
}

function showUrlHint(text) {
  const open = $('open-link');
  let hint = '';
  let url = null;
  try { url = new URL(text); } catch { /* not a URL */ }

  if (!text) hint = '';
  else if (!url || !/^https?:$/.test(url.protocol)) hint = 'This is not a web address. A QR code can hold any text, but phones only open web addresses directly.';
  else if (isLocalHost(url.hostname)) hint = 'This address only works on this computer or network. Phones that scan the code cannot open it.';
  else if (url.protocol === 'http:') hint = 'Tip: use https:// if the site supports it. Some phones warn about http:// links.';
  else if (text === GAME_URL) hint = IS_LOCAL ? 'This is the published game. (You are running this page locally.)' : 'This is the game’s address.';
  else hint = 'This is a custom link. Use the button above to point back to the game.';
  urlHint.textContent = hint;

  const linkable = url && /^https?:$/.test(url.protocol);
  open.href = linkable ? url.href : '#';
  open.toggleAttribute('aria-disabled', !linkable);
  open.tabIndex = linkable ? 0 : -1;
}

function isLocalHost(hostname) {
  return /^(localhost|127\.|0\.0\.0\.0|\[::1\]$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname)
    || hostname.endsWith('.local');
}

function setStatus(kind, message) {
  status.className = `status ${kind}`;
  status.textContent = message;
}

// --- Scan self-check -----------------------------------------------------------

/** Draws the final image and tries to read it back, like a phone would. */
function scheduleScanCheck() {
  const token = ++checkToken;
  const { card, text } = current;
  setStatus('checking', 'Checking that it scans…');
  clearTimeout(checkTimer);
  checkTimer = setTimeout(async () => {
    let result;
    try {
      const canvas = await toCanvas(card, 640 / card.width, '#FFFFFF');
      const decoded = await decode(canvas);
      result = decoded === null ? 'unavailable' : decoded.includes(text) ? 'ok' : 'fail';
    } catch {
      result = 'unavailable';
    }
    if (token !== checkToken) return; // the design changed meanwhile
    if (result === 'ok') setStatus('ok', '✓ Scans correctly. Your browser read it back.');
    else if (result === 'fail') setStatus('fail', '⚠ Your browser could not read this code. Try Squares, Square corners or no centre picture, and test with your phone.');
    else setStatus('', 'The scan check does not work in this browser. Test the code with your phone camera.');
  }, 250);
}

/** Returns the texts found in the image, or null when no decoder is available. */
async function decode(canvas) {
  if ('BarcodeDetector' in window) {
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      if (formats.includes('qr_code')) {
        const codes = await new window.BarcodeDetector({ formats: ['qr_code'] }).detect(canvas);
        if (codes.length) return codes.map((c) => c.rawValue);
      }
    } catch { /* fall back to jsQR */ }
  }
  const jsQR = await loadJsQR().catch(() => null);
  if (!jsQR) return null;
  const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const found = jsQR(data, width, height, { inversionAttempts: 'dontInvert' });
  return found ? [found.data] : [];
}

function loadJsQR() {
  jsQRPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('../lib/vendor/jsQR.min.js', import.meta.url).href;
    script.onload = () => (window.jsQR ? resolve(window.jsQR) : reject(new Error('jsQR missing')));
    script.onerror = () => { jsQRPromise = null; reject(new Error('Could not load jsQR')); };
    document.head.append(script);
  });
  return jsQRPromise;
}

// --- Export ------------------------------------------------------------------

function toCanvas(card, scale, background = null) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([card.svg], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(card.width * scale);
      canvas.height = Math.round(card.height * scale);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not draw the image')); };
    img.src = url;
  });
}

function fileName(ext) {
  let host = 'link';
  try { host = new URL(current.text).hostname.replace(/[^a-z0-9.-]/gi, '') || host; } catch { /* plain text */ }
  return `christmas-qr-${host}.${ext}`;
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

async function downloadPng() {
  if (!current) return;
  const { card } = current;
  try {
    const canvas = await toCanvas(card, Number(state.pngSize) / card.width);
    canvas.toBlob((blob) => {
      if (blob) download(blob, fileName('png'));
      else setStatus('fail', 'Could not make the PNG. Try a smaller size, or download the SVG.');
    }, 'image/png');
  } catch {
    setStatus('fail', 'Could not make the PNG. Try a smaller size, or download the SVG.');
  }
}

function downloadSvg() {
  if (!current) return;
  const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${current.card.svg}`], { type: 'image/svg+xml' });
  download(blob, fileName('svg'));
}

async function printSheet() {
  if (!current) return;
  const sheet = $('print-sheet');
  const count = Number(state.printCount);
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(current.card.svg)}`;
  sheet.className = `per-${count}`;
  sheet.innerHTML = Array.from({ length: count }, () => `<img src="${src}" alt="">`).join('');
  await Promise.all([...sheet.querySelectorAll('img')].map((img) => img.decode().catch(() => {})));
  window.print();
}
