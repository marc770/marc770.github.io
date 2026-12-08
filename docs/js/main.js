import { createScreen } from './engine/screen.js';
import { startLoop } from './engine/loop.js';
import { loadQuestions } from './quiz/questions.js';
import { createNpc, npcNames, scriptedBrain } from './quiz/npc.js';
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

// NPC players (js/quiz/npc.js): one by default, ?npcs=0 to 4 for more or none.
const npcCount = Math.min(4, Number(new URLSearchParams(location.search).get('npcs') ?? 1) || 0);
const brain = scriptedBrain(questions);
const npcs = npcNames(npcCount).map((name) => createNpc({ brain, name }));

const quiz = createQuiz({ questions, npcs });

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
