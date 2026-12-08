import { topicName } from '../i18n.js';
import { isCorrect, normalize, shuffle } from './questions.js';

/**
 * NPC players: bots with a character who chat along with you. None of them
 * is any good at the quiz: some post wrong guesses, others post reactions and
 * vague hints. They never give the answer away (see leaks()).
 *
 * An Npc is made from a character sheet (characters.js). In the feed it
 * looks like "Kyle 🤖: It's Oslo, obviously." A few times per question it
 * says something, and it answers the player's posts (reply(), see
 * banter.js): written by a small language model through WebLLM's chat API
 * when one is loaded (models.llm, see llm.js), otherwise a scripted line
 * from the sheet. A model that writes Swedish well (llm.languages) writes
 * Swedish lines itself; otherwise it writes English and the lines go through
 * a translator (models.translate, see translate.js).
 */
export const BOT_FACE = '🤖';

/** The example questions every character answers in its sheet (`examples`), per language. */
export const EXAMPLE_QUESTIONS = [
  { en: { q: 'What is the capital of France?', a: 'Paris' }, sv: { q: 'Vad är huvudstaden i Frankrike?', a: 'Paris' } },
  { en: { q: 'Which animal gives us milk?', a: 'Cow' }, sv: { q: 'Vilket djur ger oss mjölk?', a: 'Ko' } },
];

export const LANGUAGE_NAMES = { en: 'English', sv: 'Swedish' };

/** What the model is told about a post of the player's (see reply()). */
const SITUATIONS = {
  chat: 'That is not an answer to the quiz question. Tease the player a little and nudge them back to the quiz.',
  nag: 'The player has written {n} things in a row that are not answers. Tell them off in character and get them back to the quiz.',
  mention: 'The player is talking to you. Answer them in character.',
  wrong: 'That is a wrong answer to the quiz question.',
};

/** What each style asks the model for. */
const TASKS = {
  guess: 'Guess the answer, but get it wrong on purpose: name something related that is NOT the secret answer. Reply with your wrong guess in at most eight words.',
  hint: 'Give the player one small, vague clue in at most twelve words. Never say the secret answer.',
  react: 'React to the question in character in at most twelve words. You may let a tiny hint slip. Never say the secret answer.',
  fact: 'Share one short fun fact about the secret answer in at most fifteen words. Never say the secret answer.',
};

const MAX_LINES = 3; // per NPC per question

export class Npc {
  #question = null;
  #elapsed = 0;
  #plan = []; // seconds into the question at which to say something
  #said = []; // lines said on this question
  #busy = false; // waiting for a line
  #done = true;

  /**
   * character: a sheet from characters.js. models: { llm, translate },
   * shared by all NPCs and filled in when loaded. questions: all questions
   * (for wrong answers from the same topic).
   */
  constructor(character, { models, questions }) {
    this.character = character;
    this.models = models;
    this.questions = questions;
    this.bot = true;
    /** Set by the quiz: called with { kind: 'say' | 'guess', text }. */
    this.onLine = () => {};
  }

  get name() { return this.character.name; }
  get color() { return this.character.color; }
  /** "Kyle 🤖" (a narrow no-break space keeps the face with the name). */
  get label() { return `${this.name} ${BOT_FACE}`; }

  /** A new question: plan when to speak. */
  start(question) {
    this.#question = question;
    this.#elapsed = 0;
    this.#said = [];
    this.#done = false;
    this.#plan = [];
    for (let t = rand(4, 14); t < 52 && this.#plan.length < MAX_LINES; t += rand(10, 18)) this.#plan.push(t);
  }

  /** No more lines on this question. */
  stop() {
    this.#done = true;
  }

  /** Called every frame while a question is open. view: { timeLeft, pattern, lang }. */
  update(dt, view) {
    if (this.#done || this.#busy) return;
    this.#elapsed += dt;
    if (!this.#plan.length || this.#elapsed < this.#plan[0]) return;
    this.#plan.shift();
    this.#busy = true;
    const asked = this.#question;
    this.line({ ...view, question: asked, said: [...this.#said] })
      .then((line) => {
        if (asked !== this.#question || this.#done || !line?.text) return;
        this.#said.push(line.text);
        this.onLine(line);
      })
      .catch(() => {}) // a failed line is just silence
      .finally(() => { this.#busy = false; });
  }

  /**
   * One line for this moment: from the model if there is one (and a
   * translator, in Swedish), else scripted. Lines that give the answer away,
   * repeat or are off-task are dropped.
   */
  async line(view) {
    const { llm, translate } = this.models;
    const direct = llm?.languages?.includes(view.lang);
    if (llm && (direct || translate)) {
      try {
        const line = await this.modelLine(view, direct ? view.lang : 'en');
        // Check the English line, then the translation ("grapes" → "druvor" gives Vindruva away).
        if (line.text && !leaksAny(line.text, view.question)) {
          if (!direct) line.text = tidy(await translate(line.text), this.name);
          const fresh = !view.said.some((said) => similar(said, line.text));
          if (line.text && fresh && !leaksAny(line.text, view.question)) return line;
        }
      } catch { /* fall back to a scripted line */ }
    }
    const line = this.scriptedLine(view);
    return line && !leaksAny(line.text, view.question) ? line : null;
  }

  /** "You are Kyle, …": who the character is, and the language to write in. */
  system(write) {
    return `You are ${this.name}, a character in the chat of a quiz game. ${this.character.personality} `
      + `Write a single short chat message in ${LANGUAGE_NAMES[write]}, with no quotes and no name in front.`;
  }

  /**
   * The chat for WebLLM: who the character is, its replies to the example
   * questions (as earlier turns of the chat), then the real question. The
   * model is told the secret answer so it can hint around it. write: the
   * language the model writes in.
   */
  messages({ question, pattern, said, lang }, write = 'en') {
    const { style } = this.character;
    const examples = examplesIn(this.character.examples, write);
    // In English, ask in English unless the Swedish question is a different one.
    const asked = write === 'en' ? modelQuestion(question, lang) : question;
    const shown = asked.a === question.a ? pattern : blanksFor(asked.a);
    const ask = (q, a, blanks, earlier = []) => `Quiz question: ${q}\nSecret answer: ${a}\nThe player sees: ${blanks}\n`
      + (earlier.length ? `You already said: ${earlier.join(' / ')}\n` : '')
      + TASKS[style] + (write === 'en' ? '' : ` Write in ${LANGUAGE_NAMES[write]}.`);
    return [
      { role: 'system', content: this.system(write) },
      ...EXAMPLE_QUESTIONS.flatMap((ex, i) => {
        const x = ex[write] ?? ex.en;
        return examples[i] ? [{ role: 'user', content: ask(x.q, x.a, blanksFor(x.a)) }, { role: 'assistant', content: examples[i] }] : [];
      }),
      { role: 'user', content: ask(asked.q, asked.a, shown, said) },
    ];
  }

  async modelLine(view, write) {
    const { style, settings = {} } = this.character;
    const reply = await this.models.llm.chat(this.messages(view, write), { temperature: 0.8, max_tokens: 40, ...settings });
    const text = tidy(reply, this.name);
    const words = text.split(/\s+/).length;
    const offTask = style === 'guess' ? words > 10 || !/\p{L}{3}|\d/u.test(text) // a guess, not a story or "Is"
      : (style === 'hint' && text.endsWith('?')) || words > 20; // a hint, not a question; a line, not a speech
    return { kind: style === 'guess' ? 'guess' : 'say', text: offTask ? '' : text };
  }

  /**
   * A reply to the player's post. view: { question, post, kind, streak, lang,
   * player }; kind: chat, nag, mention, wrong, close or right (see banter.js).
   * The model writes replies to chat, nag, mention and wrong; it is not told
   * the answer. Close and right answers get a scripted reply, at once.
   */
  async reply(view) {
    const { llm, translate } = this.models;
    const direct = llm?.languages?.includes(view.lang);
    if (llm && SITUATIONS[view.kind] && (direct || translate)) {
      try {
        const write = direct ? view.lang : 'en';
        const { settings = {} } = this.character;
        let text = tidy(await llm.chat(this.replyMessages(view, write), { ...settings, temperature: 0.8, max_tokens: 48 }), this.name);
        if (text && text.split(/\s+/).length <= 25 && !leaksAny(text, view.question)) {
          if (!direct) text = tidy(await translate(text), this.name);
          if (text && !leaksAny(text, view.question)) return { kind: 'say', text };
        }
      } catch { /* fall back to a scripted reply */ }
    }
    const sheet = (this.character.lines[view.lang] ?? this.character.lines.en).reply ?? {};
    const facts = { post: shorten(view.post), name: view.player };
    const text = pick((sheet[view.kind] ?? sheet.chat ?? []).map((line) => fillLine(line, facts)).filter(Boolean));
    return text && !leaksAny(text, view.question) ? { kind: 'say', text } : null;
  }

  /** The chat for a reply: the character, its example replies, then what the player wrote. */
  replyMessages({ question, post, kind, streak }, write) {
    const language = LANGUAGE_NAMES[write];
    const said = (q, text, k, n = 1) => `Quiz question: ${q}\nThe player wrote in the chat: "${text}"\n`
      + `${SITUATIONS[k].replace('{n}', n)} Reply in ${language}, in at most fifteen words. Never give the answer to the quiz question.`;
    const example = (EXAMPLE_QUESTIONS[0][write] ?? EXAMPLE_QUESTIONS[0].en).q;
    const asked = write === 'en' ? (question.item?.en ?? question) : question;
    return [
      { role: 'system', content: this.system(write) },
      ...(this.character.replies?.[write] ?? []).flatMap(([text, k, reply]) => [
        { role: 'user', content: said(example, text, k) },
        { role: 'assistant', content: reply },
      ]),
      { role: 'user', content: said(asked.q, post.slice(0, 120), kind, streak) },
    ];
  }

  /** A line from the sheet: guessers mostly guess, others pick a line that fits this question. */
  scriptedLine({ question, said, timeLeft, lang = 'en' }) {
    const { style, lines = {} } = this.character;
    const sheet = lines[lang] ?? lines.en ?? {};
    const facts = factsFor(question, timeLeft, lang);
    const fill = (line) => fillLine(line, facts);
    const fresh = (list = []) => list.map(fill).filter((text) => text && !said.includes(text));
    if (style === 'guess') {
      facts.guess = otherAnswer(question, this.questions, said, lang) || null;
      const guess = Math.random() < 0.8 ? pick(fresh(sheet.guess)) : null;
      if (guess) return { kind: 'guess', text: guess };
      const text = pick(fresh(sheet.say));
      return text ? { kind: 'say', text } : null;
    }
    const text = pick(fresh(sheet[style]));
    return text ? { kind: 'say', text } : null;
  }
}

/**
 * The question to show the model: the English one (the model knows English
 * best), unless the Swedish question is a different one.
 */
export function modelQuestion(question, lang) {
  const { en, sv } = question.item ?? {};
  return en && !(lang === 'sv' && sv?.adapted) ? en : question;
}

/** A character's examples in a language: { en: [...], sv: [...] }, or one list (English). */
function examplesIn(examples = [], lang) {
  return Array.isArray(examples) ? examples : examples[lang] ?? examples.en ?? [];
}

/** The player's post, short enough to quote: "a very long messa…". */
function shorten(text) {
  const t = text.trim();
  return t.length > 28 ? `${t.slice(0, 27)}…` : t;
}

/** Words the scripted lines can use, in the current language. null: not for this question. */
function factsFor(question, timeLeft, lang) {
  const a = question.a.normalize('NFC');
  const sv = lang === 'sv';
  const letters = letterCount(a);
  const v = vowels(a);
  const late = timeLeft < 30;
  return {
    topic: topicName(question.topic).toLowerCase(),
    letters,
    vowels: /\p{L}/u.test(a) ? `${v} ${sv ? (v === 1 ? 'vokal' : 'vokaler') : (v === 1 ? 'vowel' : 'vowels')}` : null,
    start: /^\p{L}/u.test(a) ? (isVowel(a[0]) ? (sv ? 'en vokal' : 'a vowel') : (sv ? 'en konsonant' : 'a consonant')) : null,
    last: late ? a.slice(-1).toUpperCase() : null,
    late,
    double: /(.)\1/iu.test(a),
  };
}

/** Fills {placeholders}; null if one has no value. Functions get the facts. */
function fillLine(line, facts) {
  if (typeof line === 'function') return line(facts) || null;
  let missing = false;
  const text = line.replace(/\{(\w+)\}/g, (_, key) => {
    const value = facts[key];
    if (value === null || value === undefined || value === '') missing = true;
    return String(value);
  });
  return missing ? null : text;
}

/** "_ _ _ _ _" for an answer, as the player would see it. */
export function blanksFor(answer) {
  return [...answer].map((ch) => (/[\p{L}\p{N}]/u.test(ch) ? '_' : ch)).join(' ');
}

/** Leaks in either language: "Mercury" gives away Merkurius too. */
export function leaksAny(text, question) {
  const { en, sv } = question.item ?? {};
  return [question, en, sv].some((x) => x && leaks(text, x));
}

/** True if two lines share most of their words. */
export function similar(a, b) {
  const words = (t) => new Set(t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const x = words(a);
  const y = words(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.max(1, Math.min(x.size, y.size)) >= 0.6;
}

/** First line only, without quotes, a leading "Name:" or an unfinished end. */
export function tidy(text, name) {
  let t = String(text ?? '').trim().split('\n')[0].split(' / ')[0].trim(); // one line, no "a / b" lists
  t = t.replace(new RegExp(`^${name}\\s*[:：-]\\s*`, 'i'), '')
    .replace(/^(my\s+)?(wrong\s+)?(guess|answer|clue|hint|reaction|message)\s*[:：-]\s*/i, '')
    .replace(/^[-–—•*\s]+/, '') // "- Too early" (a dialogue dash)
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .trim();
  return t.length > 100 ? `${t.slice(0, 97).replace(/\s+\S*$/, '')}…` : t;
}

/**
 * True if a line gives the answer away: the answer, a word containing it
 * ("Oakdale" for Oak), a word almost like it (1 letter off, or 2 for answers
 * of 6+ letters, like "Rudolf" for Rudolph), for answers of 4+ letters
 * the answer anywhere in the text, or for a number its word ("five" for 5).
 */
export function leaks(text, question) {
  const a = normalize(question.a);
  if (!a) return false;
  if (isCorrect(text, question)) return true;
  const said = numberWords(question.a);
  if (said.length && (text.toLowerCase().match(/\p{L}+/gu) ?? []).some((w) => said.includes(w))) return true;
  const allowed = a.length >= 6 ? 2 : a.length >= 3 ? 1 : 0;
  const words = text.split(/[\s,.;:!?()"“”…]+/).map(normalize).filter(Boolean);
  if (words.some((w) => (a.length >= 3 ? w.includes(a) : w === a) // "Oakdale" for Oak
    || (allowed && Math.abs(w.length - a.length) <= allowed && distance(w, a) <= allowed))) return true;
  return a.length >= 4 && normalize(text).includes(a);
}

/** "5" → ['five', 'fem']: the number's word in English and Swedish, for 0 to 20 and the tens. */
const NUMBER_WORDS = {
  en: 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' '),
  sv: 'noll en två tre fyra fem sex sju åtta nio tio elva tolv tretton fjorton femton sexton sjutton arton nitton tjugo'.split(' '),
  enTens: { 30: 'thirty', 40: 'forty', 50: 'fifty', 60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety', 100: 'hundred' },
  svTens: { 30: 'trettio', 40: 'fyrtio', 50: 'femtio', 60: 'sextio', 70: 'sjuttio', 80: 'åttio', 90: 'nittio', 100: 'hundra' },
};
function numberWords(answer) {
  if (!/^\d+$/.test(answer.trim())) return [];
  const n = Number(answer);
  if (n === 1) return ['one']; // not Swedish en / ett, which are also "a"
  if (n <= 20) return [NUMBER_WORDS.en[n], NUMBER_WORDS.sv[n]];
  return [NUMBER_WORDS.enTens[n], NUMBER_WORDS.svTens[n]].filter(Boolean);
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

/** Another answer from the same topic, as close in length as possible. */
function otherAnswer(question, questions, said, lang) {
  const used = new Set([question.a, ...said].map(normalize));
  const pool = shuffle(questions.filter((x) => x.topic === question.topic && x[lang] && !/\s/.test(x[lang].a))
    .map((x) => ({ a: x[lang].a }))
    .filter((x) => !used.has(normalize(x.a)) && !said.some((s) => normalize(s).includes(normalize(x.a)))));
  const length = normalize(question.a).length;
  const off = (x) => Math.abs(normalize(x.a).length - length);
  return pool.sort((x, y) => off(x) - off(y))[0]?.a ?? '';
}

/** a, e, i, o, u, y, and with accents or rings (å, ä, ö, é…). */
function isVowel(ch) {
  return 'aeiouy'.includes(ch.normalize('NFKD')[0].toLowerCase());
}

function vowels(text) {
  return [...text].filter(isVowel).length;
}

function letterCount(text) {
  return [...text].filter((ch) => /[\p{L}\p{N}]/u.test(ch)).length;
}

function pick(list) {
  return list.length ? list[Math.floor(Math.random() * list.length)] : undefined;
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}
