import { isCorrect, normalize, shuffle } from './questions.js';

/**
 * NPC players: bots that guess along with you. An NPC has a made-up name,
 * shown with a bot face in the feed ("Kyle 🤖: Oslo"), and a brain that
 * comes up with the guesses.
 *
 * A brain is { guess(view) } returning a string or a Promise of one, where
 * view is { topic, q, pattern, timeLeft, tried }: pattern is the blanks as
 * the player sees them ("_ A _ _ _") and tried lists the NPC's earlier
 * guesses. scriptedBrain() below is a stand-in that peeks at the answer; a
 * small language model can be plugged in with the same guess() shape.
 */
export const BOT_FACE = '🤖';
const NAMES = ['Kyle', 'Mira', 'Bosse', 'Tilda', 'Rune', 'Ines', 'Otto', 'Saga'];
const MAX_GUESSES = 4;

export function createNpc({ brain, name = pick(NAMES) }) {
  let question = null;
  let elapsed = 0;
  let plan = []; // seconds into the question at which to guess
  let tried = [];
  let busy = false; // waiting for the brain
  let done = true;

  const npc = {
    name,
    bot: true,
    /** Set by the quiz: called with each guess. */
    onGuess: () => {},
    start(q) {
      question = q;
      elapsed = 0;
      tried = [];
      done = false;
      plan = [];
      for (let t = rand(6, 14); t < 55 && plan.length < MAX_GUESSES; t += rand(8, 16)) plan.push(t);
    },
    /** No more guesses on this question (it ended, or the NPC got it). */
    stop() {
      done = true;
    },
    update(dt, view) {
      if (done || busy) return;
      elapsed += dt;
      if (!plan.length || elapsed < plan[0]) return;
      plan.shift();
      busy = true;
      const asked = question;
      Promise.resolve()
        .then(() => brain.guess({ ...view, topic: asked.topic, q: asked.q, tried: [...tried] }))
        .then((text) => {
          text = String(text ?? '').trim().slice(0, 40);
          if (asked !== question || done || !text) return;
          tried.push(text);
          npc.onGuess(text);
        })
        .catch(() => {}) // a brain that fails just doesn't guess
        .finally(() => { busy = false; });
    },
  };
  return npc;
}

/**
 * A stand-in brain for trying out the UI: it knows the answer, and gets it
 * right more often the longer it plays. Otherwise it makes a typo or names
 * another answer from the same topic, preferring one that fits the blanks.
 */
export function scriptedBrain(questions) {
  const byQ = new Map(questions.map((x) => [x.q, x]));
  return {
    guess({ q, tried }) {
      const question = byQ.get(q);
      if (!question) return '';
      const r = Math.random();
      const pRight = [0.25, 0.4, 0.55][tried.length] ?? 0.6;
      if (r < pRight) return question.a;
      if (r < pRight + 0.15 && normalize(question.a).length >= 3) return typo(question);
      return otherAnswer(question, questions, tried);
    },
  };
}

/** The answer with one letter dropped, doubled or changed. */
function typo(question) {
  const plain = question.a.normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const letters = [...plain].flatMap((ch, i) => (/[a-z0-9]/i.test(ch) ? [i] : []));
  const i = pick(letters);
  const ch = plain[i];
  const op = pick(['drop', 'double', 'change']);
  let swap = pick([...'aeioulnrst'].filter((c) => c !== ch.toLowerCase()));
  if (ch === ch.toUpperCase()) swap = swap.toUpperCase();
  const out = op === 'drop' ? plain.slice(0, i) + plain.slice(i + 1)
    : op === 'double' ? plain.slice(0, i + 1) + ch + plain.slice(i + 1)
    : plain.slice(0, i) + swap + plain.slice(i + 1);
  return isCorrect(out, question) ? `${question.a}x` : out;
}

function otherAnswer(question, questions, tried) {
  const used = new Set([question.a, ...tried].map(normalize));
  const pool = shuffle(questions.filter((x) => x.topic === question.topic && !used.has(normalize(x.a))));
  const length = normalize(question.a).length;
  const off = (x) => Math.abs(normalize(x.a).length - length);
  return pool.sort((x, y) => off(x) - off(y))[0]?.a ?? ''; // random among the best fits
}

/** `count` different made-up names. */
export function npcNames(count) {
  return shuffle([...NAMES]).slice(0, count);
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}
