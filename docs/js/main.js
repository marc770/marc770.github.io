import { createScreen } from './engine/screen.js';
import { startLoop } from './engine/loop.js';
import { applyStatic, getLang, onLangChange, setLang, t } from './i18n.js';
import { loadQuestions } from './quiz/questions.js';
import { DEFAULT_MODEL, loadLlm, pickModel } from './quiz/llm.js';
import { createBrain, createNpc, pickPersonas } from './quiz/npc.js';
import { createQuiz } from './quiz/quiz.js';
import { loadTranslator, TRANSLATOR_MODEL } from './quiz/translate.js';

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

// NPC players (js/quiz/npc.js): two by default, ?npcs=0 to 4 for fewer or more.
const npcCount = Math.min(4, Number(params.get('npcs') ?? 2) || 0);
const brain = createBrain(questions);
const npcs = pickPersonas(npcCount).map((persona) => createNpc({ persona, brain }));
let llmLoading = false;
let translator = null; // 'loading', or the translate function once ready

const quiz = createQuiz({ questions, npcs, commands: { llm: useLlm } });
if (params.has('llm')) useLlm(params.get('llm'));

onLangChange(() => {
  showFlags();
  quiz.setLanguage();
  if (brain.usingLlm) useTranslatorIfSwedish();
});

/**
 * /llm: the NPCs write their own lines with a small language model
 * (js/quiz/llm.js). /llm <model id> picks the model, /llm off goes back to
 * scripted lines. In Swedish their lines are translated (js/quiz/translate.js).
 */
async function useLlm(arg = '') {
  if (arg === 'off') {
    brain.setLlm(null);
    return quiz.say(t('llmOff'));
  }
  if (llmLoading) return;
  if (brain.usingLlm) return quiz.say(t('llmAlready'));
  llmLoading = true;
  const line = quiz.say(t('llmLoading'));
  try {
    const model = await pickModel(/^(|1|on|true)$/.test(arg) ? DEFAULT_MODEL : arg);
    const llm = await loadLlm(model, (progress) => {
      line.set(t('llmProgress', { model, pct: Math.round(progress * 100) }));
    });
    brain.setLlm(llm);
    line.set(t('llmReady', { model }));
    useTranslatorIfSwedish();
  } catch (error) {
    line.set(t('llmFailed', { error: error.message }));
  } finally {
    llmLoading = false;
  }
}

/** Loads the English → Swedish translator the first time it is needed. */
async function useTranslatorIfSwedish() {
  if (getLang() !== 'sv' || translator) return;
  translator = 'loading';
  const line = quiz.say(t('translatorLoading'));
  try {
    const translate = await loadTranslator((progress) => {
      line.set(t('translatorProgress', { model: TRANSLATOR_MODEL, pct: Math.round(progress * 100) }));
    });
    translator = translate;
    brain.setTranslator(translate);
    line.set(t('translatorReady', { model: TRANSLATOR_MODEL }));
  } catch (error) {
    translator = null;
    line.set(t('translatorFailed', { error: error.message }));
  }
}

startLoop({
  update(dt) {
    quiz.update(dt);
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
