import { createScreen } from './engine/screen.js';
import { startLoop } from './engine/loop.js';
import { loadQuestions } from './quiz/questions.js';
import { DEFAULT_MODEL, loadLlm, pickModel } from './quiz/llm.js';
import { createBrain, createNpc, pickPersonas } from './quiz/npc.js';
import { createQuiz } from './quiz/quiz.js';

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

const quiz = createQuiz({ questions, npcs, commands: { llm: useLlm } });
if (params.has('llm')) useLlm(params.get('llm'));

/**
 * /llm: the NPCs write their own lines with a small language model
 * (js/quiz/llm.js). /llm <model id> picks the model, /llm off goes back to
 * scripted lines.
 */
async function useLlm(arg = '') {
  if (arg === 'off') {
    brain.setLlm(null);
    return quiz.say('NPCs are back to their scripted lines.');
  }
  if (llmLoading) return;
  if (brain.usingLlm) return quiz.say('The NPCs already use a language model. /llm off stops it.');
  llmLoading = true;
  const line = quiz.say('Loading the NPC language model…');
  try {
    const model = await pickModel(/^(|1|on|true)$/.test(arg) ? DEFAULT_MODEL : arg);
    const llm = await loadLlm(model, (progress) => {
      line.set(`Loading ${model}: ${Math.round(progress * 100)}% (downloaded once, then kept by the browser)`);
    });
    brain.setLlm(llm);
    line.set(`NPCs now write their own lines with ${model}. /llm off stops it.`);
  } catch (error) {
    line.set(`Couldn't load the NPC language model: ${error.message}. NPCs keep their scripted lines.`);
  } finally {
    llmLoading = false;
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
