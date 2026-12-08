import { createScreen } from './engine/screen.js';
import { startLoop } from './engine/loop.js';
import { applyStatic, getLang, onLangChange, setLang, t } from './i18n.js';
import { loadQuestions } from './quiz/questions.js';
import { fitsInStorage, loadLlm, modelChoices, modelInfo, pickModel, writesSwedish } from './quiz/llm.js';
import { createLoadingScreen } from './quiz/loading.js';
import { pickCharacters } from './quiz/characters.js';
import { Npc } from './quiz/npc.js';
import { createQuiz } from './quiz/quiz.js';
import { loadTranslator, TRANSLATOR_MB } from './quiz/translate.js';

// Swedish by default; the SWE / ENG buttons switch (see i18n.js).
applyStatic();
const flags = [...document.querySelectorAll('[data-lang]')];
const showFlags = () => flags.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === getLang())));
flags.forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
showFlags();

// On phones, size the window to the visible area so the keyboard
// doesn't hide the answer box.
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    document.documentElement.style.setProperty('--app-height', `${vv.height}px`);
    document.documentElement.style.setProperty('--app-top', `${vv.offsetTop}px`);
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  fit();
}

// Always load the latest files after a deploy (see sw.js).
navigator.serviceWorker?.register(new URL('../sw.js', import.meta.url)).catch(() => {});

const screen = createScreen(document.getElementById('game'));
const questions = await loadQuestions();
const params = new URLSearchParams(location.search);

// NPC players: characters from js/quiz/characters.js, played by the Npc class
// (js/quiz/npc.js). Two by default; ?npcs=0 to 6 for fewer or more. They
// share the language model and the translator once those are loaded, and so
// does the hint button (js/quiz/hint.js).
const npcCount = Math.min(6, Number(params.get('npcs') ?? 2) || 0);
const models = { llm: null, translate: null };
const LLM_KEY = 'quiz:llm'; // 'off' after /llm off or Cancel on the loading screen
const npcs = pickCharacters(npcCount).map((character) => new Npc(character, { models, questions }));
const loading = createLoadingScreen();
let job = null; // the AbortController of the model being loaded
let translator = null; // 'loading', or the translate function once ready

const quiz = createQuiz({ questions, npcs, models, commands: { llm: useLlm } });
startLlm();

onLangChange(() => {
  showFlags();
  quiz.setLanguage();
  loading.render();
  if (models.llm && !models.llm.languages.includes(getLang())) useTranslator();
});

/**
 * Where the browser has WebGPU, the NPCs write their own lines with a small
 * language model (js/quiz/llm.js). It starts loading at once, with the
 * loading screen (js/quiz/loading.js): downloaded on the first visit, then
 * from the browser's cache. Not when it was turned off with /llm off or
 * Cancel (remembered), or with ?llm=off; ?llm=<model id> picks the model.
 * Without WebGPU the NPCs use their scripted lines.
 */
async function startLlm() {
  const wanted = params.get('llm');
  if (!npcs.length || wanted === 'off') return;
  if (wanted === null && recall() === 'off') return;
  let choices;
  try {
    choices = await chooseModels(wanted ?? '');
  } catch {
    return; // no WebGPU
  }
  if (choices.length) loadModels(choices);
  else quiz.say(t('llmNoSpace'));
}

/**
 * /llm: the NPCs write their own lines with the language model. /llm <model id>
 * picks the model, /llm off goes back to scripted lines (and stops a download).
 */
async function useLlm(arg = '') {
  if (arg === 'off') {
    remember('off');
    if (job) return job.abort(); // loadModels() says it was cancelled
    models.llm?.unload();
    models.llm = null;
    return quiz.say(t('llmOff'));
  }
  if (job) return;
  if (models.llm) return quiz.say(t('llmAlready'));
  remember('on');
  let choices;
  try {
    choices = await chooseModels(arg);
  } catch (error) {
    console.warn('The NPC language model did not load:', error);
    return quiz.say(t('llmFailed'));
  }
  if (choices.length) loadModels(choices);
  else quiz.say(t('llmNoSpace'));
}

/**
 * The models to try for /llm <arg> or ?llm=<arg>, best first: the given
 * model id, or this device's choices (modelChoices() in llm.js) that fit in
 * the browser's storage (with the translator, in Swedish, for a model that
 * does not write Swedish). Empty if none fits.
 */
async function chooseModels(arg) {
  if (!/^(|1|on|true)$/.test(arg)) return [await pickModel(arg)];
  const fitting = [];
  for (const wanted of modelChoices()) {
    const model = await pickModel(wanted);
    const extra = getLang() === 'sv' && !translator && !writesSwedish(model) ? TRANSLATOR_MB : 0;
    if (await fitsInStorage(model, extra)) fitting.push(model);
  }
  return fitting;
}

/**
 * Loads the first model of `choices` that loads, with the loading screen
 * open; if one fails (too little graphics memory, say), the next. In Swedish
 * the translator loads at the same time, unless the model writes Swedish
 * itself. The screen can be closed while loading goes on; the progress is
 * also in the feed.
 */
async function loadModels(choices) {
  const controller = new AbortController();
  job = controller;
  const line = quiz.say(t('llmWaking', { pct: 0 }));
  loading.show(npcs.map(({ name, color }) => ({ name, color })));
  let translating = null;
  try {
    for (const [i, model] of choices.entries()) {
      const withTranslator = getLang() === 'sv' && !translator && !writesSwedish(model);
      const parts = { llm: 0, translator: 0, downloading: null }; // null until the model reports a step
      const weight = { llm: modelInfo(model).mb ?? 1000, translator: withTranslator ? TRANSLATOR_MB : 0 };
      const show = () => {
        const done = parts.llm * weight.llm + parts.translator * weight.translator;
        const pct = Math.floor((done / (weight.llm + weight.translator)) * 100);
        loading.progress(pct, parts.downloading);
        line.set(t('llmWaking', { pct }));
      };
      if (withTranslator) translating = useTranslator(controller.signal, (p) => { parts.translator = p; show(); });
      let llm;
      try {
        llm = await loadLlm(model, ({ progress, downloading }) => {
          parts.llm = progress;
          parts.downloading = downloading;
          show();
        }, controller.signal);
      } catch (error) {
        if (controller.signal.aborted || i === choices.length - 1) throw error;
        console.warn(`${model} did not load; trying ${choices[i + 1]}:`, error);
        continue;
      }
      await translating;
      if (controller.signal.aborted) { // cancelled while the translator was still loading
        llm.unload();
        throw controller.signal.reason;
      }
      models.llm = llm;
      loading.finish();
      line.set(t('llmReady'));
      navigator.storage?.persist?.().catch(() => {}); // ask the browser to keep the model when space runs low
      if (!llm.languages.includes(getLang())) useTranslator(); // in case the language changed to Swedish meanwhile
      return;
    }
  } catch (error) {
    const cancelled = controller.signal.aborted;
    controller.abort(); // stops the translator too
    loading.close();
    if (!cancelled) console.warn('The NPC language model did not load:', error);
    line.set(t(cancelled ? 'llmCancelled' : 'llmFailed'));
  } finally {
    if (job === controller) job = null;
  }
}

/**
 * Loads the English → Swedish translator once, when the language is Swedish.
 * Posts its progress to the feed, unless onProgress is given.
 */
async function useTranslator(signal, onProgress) {
  if (getLang() !== 'sv' || translator) return;
  translator = 'loading';
  const line = onProgress ? null : quiz.say(t('translatorLoading'));
  try {
    const translate = await loadTranslator((progress) => {
      if (onProgress) onProgress(progress);
      else line.set(t('translatorProgress', { pct: Math.round(progress * 100) }));
    }, signal);
    translator = translate;
    models.translate = translate;
    line?.set(t('translatorReady'));
  } catch (error) {
    translator = null;
    if (signal?.aborted) return;
    console.warn('The Swedish translator did not load:', error);
    quiz.say(t('translatorFailed'));
  }
}

/** 'off' after /llm off or Cancel, 'on' after /llm, or null. */
function recall() {
  try {
    return localStorage.getItem(LLM_KEY);
  } catch {
    return null;
  }
}

function remember(choice) {
  try {
    localStorage.setItem(LLM_KEY, choice);
  } catch {
    // private mode: ask again next time
  }
}

startLoop({
  update(dt) {
    if (!loading.open) quiz.update(dt); // the question waits while the loading screen is open
  },
  render() {
    screen.begin();
    drawBackground(screen.ctx, screen.width, screen.height);
  },
});

/** A faint dot grid behind the quiz. Draw a game here instead if you like. */
function drawBackground(ctx, width, height) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let y = 24; y < height; y += 24) {
    for (let x = 24; x < width; x += 24) ctx.fillRect(x - 1, y - 1, 2, 2);
  }
}
