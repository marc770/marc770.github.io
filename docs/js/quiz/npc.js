import { isCorrect, normalize, shuffle } from './questions.js';

/**
 * NPC players: characters with quirks who chat along with you. None of them
 * is any good at the quiz. Some post wrong guesses, others post reactions and
 * vague hints. They never give the answer away (see leaks()).
 *
 * In the feed they look like "Kyle 🤖: It's Oslo, obviously." Each NPC says
 * something a few times per question, via a brain: createBrain() below uses
 * scripted lines, or a small language model once one is loaded (see llm.js).
 */
export const BOT_FACE = '🤖';

/** style: 'guess' posts wrong answers, 'hint' gives vague clues, 'react' comments. */
export const PERSONAS = [
  {
    name: 'Kyle', style: 'guess',
    quirk: 'Kyle is loud and overconfident. He is always completely sure, and always wrong.',
    example: 'Lyon. Obviously.',
  },
  {
    name: 'Mira', style: 'hint',
    quirk: 'Mira speaks in short, mysterious riddles and likes to drop a vague clue.',
    example: 'Where lovers lock their hearts on a bridge, there it waits.',
  },
  {
    name: 'Bosse', style: 'react',
    quirk: 'Bosse is a grumpy old man who complains about every question, but sometimes lets a small hint slip.',
    example: 'France again? Too many berets and baguettes for my taste.',
  },
  {
    name: 'Saga', style: 'guess',
    quirk: 'Saga is cheerful and easily confused. She mixes things up and guesses something related but wrong.',
    example: 'Ooh! Is it Marseille?!',
  },
];

const MAX_LINES = 3; // per NPC per question

export function createNpc({ persona, brain }) {
  let question = null;
  let elapsed = 0;
  let plan = []; // seconds into the question at which to say something
  let said = [];
  let busy = false; // waiting for the brain
  let done = true;

  const npc = {
    name: persona.name,
    persona,
    bot: true,
    /** Set by the quiz: called with { kind: 'say' | 'guess', text }. */
    onLine: () => {},
    start(q) {
      question = q;
      elapsed = 0;
      said = [];
      done = false;
      plan = [];
      for (let t = rand(4, 14); t < 52 && plan.length < MAX_LINES; t += rand(10, 18)) plan.push(t);
    },
    /** No more lines on this question. */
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
        .then(() => brain.act({ ...view, persona, question: asked, said: [...said] }))
        .then((line) => {
          if (asked !== question || done || !line?.text) return;
          said.push(line.text);
          npc.onLine(line);
        })
        .catch(() => {}) // a brain that fails just stays quiet
        .finally(() => { busy = false; });
    },
  };
  return npc;
}

/** `count` different personas, in random order. */
export function pickPersonas(count) {
  return shuffle([...PERSONAS]).slice(0, count);
}

/**
 * The NPCs' shared brain: scripted lines, or a language model after
 * setLlm(). Model lines that would give the answer away, or that come out
 * empty, are swapped for a scripted line.
 */
export function createBrain(questions) {
  let llm = null;
  return {
    setLlm(model) {
      llm = model;
    },
    get usingLlm() {
      return Boolean(llm);
    },
    async act(view) {
      if (llm) {
        try {
          const line = await modelLine(llm, view);
          if (line.text && !leaks(line.text, view.question)) return line;
        } catch { /* fall back to a scripted line */ }
      }
      const line = scriptedLine(view, questions);
      return line && !leaks(line.text, view.question) ? line : null;
    },
  };
}

const TASKS = {
  guess: 'Guess the answer, but get it wrong on purpose: name something related that is NOT the secret answer. Reply with your wrong guess in at most six words.',
  hint: 'Give the player one small, vague clue in at most twelve words. Never say the secret answer.',
  react: 'React to the question in character in at most twelve words. You may let a tiny hint slip. Never say the secret answer.',
};

/** A worked example first (small models follow one far better than rules), then the real question. */
async function modelLine(llm, { persona, question, pattern, said }) {
  const ask = (q, a, shown, earlier = []) => `Quiz question: ${q}\nSecret answer: ${a}\nThe player sees: ${shown}\n`
    + (earlier.length ? `You already said: ${earlier.join(' / ')}\n` : '')
    + TASKS[persona.style];
  const messages = [
    {
      role: 'system',
      content: `You are ${persona.name}, a character in the chat of a quiz game. ${persona.quirk} `
        + 'Write a single short chat message in English, with no quotes and no name in front.',
    },
    { role: 'user', content: ask('What is the capital of France?', 'Paris', '_ _ _ _ _') },
    { role: 'assistant', content: persona.example },
    { role: 'user', content: ask(question.q, question.a, pattern, said) },
  ];
  const text = tidy(await llm.chat(messages, { temperature: 0.8, max_tokens: 40 }), persona.name);
  const repeated = said.some((t) => similar(t, text));
  const offTask = persona.style === 'hint' ? text.endsWith('?') // a hint, not a question
    : persona.style === 'guess' && text.split(/\s+/).length > 8; // a guess, not a story
  return { kind: persona.style === 'guess' ? 'guess' : 'say', text: repeated || offTask ? '' : text };
}

/** True if two lines share most of their words. */
function similar(a, b) {
  const words = (t) => new Set(t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const x = words(a);
  const y = words(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.max(1, Math.min(x.size, y.size)) >= 0.6;
}

/** First line only, without quotes, a leading "Name:" or an unfinished end. */
function tidy(text, name) {
  let t = String(text ?? '').trim().split('\n')[0].split(' / ')[0].trim(); // one line, no "a / b" lists
  t = t.replace(new RegExp(`^${name}\\s*[:：-]\\s*`, 'i'), '')
    .replace(/^(my\s+)?(wrong\s+)?(guess|answer|clue|hint|reaction|message)\s*[:：-]\s*/i, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim();
  return t.length > 100 ? `${t.slice(0, 97).replace(/\s+\S*$/, '')}…` : t;
}

/**
 * True if a line gives the answer away: the answer, a word containing it
 * ("Oakdale" for Oak), a word almost like it (1 letter off, or 2 for answers
 * of 6+ letters, like "Rudolf" for Rudolph), or for answers of 4+ letters
 * the answer anywhere in the text.
 */
export function leaks(text, question) {
  const a = normalize(question.a);
  if (!a) return false;
  if (isCorrect(text, question)) return true;
  const allowed = a.length >= 6 ? 2 : a.length >= 3 ? 1 : 0;
  const words = text.split(/[\s,.;:!?()"“”…]+/).map(normalize).filter(Boolean);
  if (words.some((w) => (a.length >= 3 ? w.includes(a) : w === a) // "Oakdale" for Oak
    || (allowed && Math.abs(w.length - a.length) <= allowed && distance(w, a) <= allowed))) return true;
  return a.length >= 4 && normalize(text).includes(a);
}

/** Edit distance: letters to add, remove or change to turn one word into the other. */
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/* --- Scripted lines (no model needed) -------------------------------------- */

const SCRIPT = {
  Kyle: {
    guess: [(w) => `${w}. Obviously.`, (w) => `It's ${w}, trust me.`, (w) => `${w}! Easy.`, (w) => `${w}. Next question.`],
    say: ['Too easy.', 'I was born knowing this one.', 'Give me a hard one.'],
  },
  Saga: {
    guess: [(w) => `Ooh, ${w}!`, (w) => `Wait, is it ${w}?!`, (w) => `${w}? No, wait, yes! ${w}!`, (w) => `I'm sure it's ${w}!`],
    say: ['I knew this one a second ago!', 'Oh no, my brain is soup.', 'Is it lunchtime yet?'],
  },
  Mira: {
    hint: [
      (a) => `It begins with a ${/^[aeiouy]/i.test(a) ? 'vowel' : 'consonant'}…`,
      (a) => `What you seek holds ${vowels(a)} ${vowels(a) === 1 ? 'vowel' : 'vowels'}.`,
      (a) => (/(.)\1/i.test(a) ? 'Two twins stand side by side in it.' : 'No letter in it stands next to its twin.'),
      (a, late) => (late ? `It ends where ${a.slice(-1).toUpperCase()} lives.` : null),
    ],
  },
  Bosse: {
    react: [
      (a, late, topic) => `Not ${topic.toLowerCase()} again.`,
      () => 'Who writes these questions?',
      () => 'I knew this one yesterday.',
      (a) => `${normalize(a).length} letters? In my day answers had three.`,
      () => "Hmpf. Ask me about the weather instead.",
      (a, late) => (late ? "Tick tock. I'm not helping." : null),
    ],
  },
};

function scriptedLine({ persona, question, said, timeLeft }, questions) {
  const script = SCRIPT[persona.name] ?? {};
  const fresh = (list) => list.filter((t) => t && !said.includes(t));
  const plain = question.a.normalize('NFKD').replace(/[̀-ͯ]/g, '');
  if (persona.style === 'guess') {
    const wrong = otherAnswer(question, questions, said);
    if (wrong && Math.random() < 0.8) return { kind: 'guess', text: pick(script.guess)(wrong) };
    const text = pick(fresh(script.say ?? []));
    return text ? { kind: 'say', text } : null;
  }
  const late = timeLeft < 30;
  const lines = (script[persona.style] ?? []).map((f) => f(plain, late, question.topic));
  const text = pick(fresh(lines));
  return text ? { kind: 'say', text } : null;
}

/** Another answer from the same topic, as close in length as possible. */
function otherAnswer(question, questions, said) {
  const used = new Set([question.a, ...said].map(normalize));
  const pool = shuffle(questions.filter((x) => x.topic === question.topic && !used.has(normalize(x.a))))
    .filter((x) => !said.some((s) => normalize(s).includes(normalize(x.a))));
  const length = normalize(question.a).length;
  const off = (x) => Math.abs(normalize(x.a).length - length);
  return pool.sort((x, y) => off(x) - off(y))[0]?.a ?? '';
}

function vowels(text) {
  return (text.match(/[aeiouy]/gi) ?? []).length;
}

function pick(list) {
  return list.length ? list[Math.floor(Math.random() * list.length)] : undefined;
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}
