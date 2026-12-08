import { LANGUAGE_NAMES, modelQuestion, similar, tidy } from './npc.js';
import { leaksAny } from './questions.js';

/**
 * Hints for the Hint button (💡, or "?" or /hint in the answer box): a clue
 * that helps you think of the answer without giving it. A hint never talks
 * about the answer's letters or length: the blanks show those (blanks.js).
 *
 * Most hints are ready-made, so they come at once: each question can bring
 * its own (`hints`, see questions.js), from vague to nearly there. The
 * hand-written questions have three each; the country questions get theirs
 * from data (population, river or sea, neighbours…), so some have fewer.
 * When the ready-made ones run out, the language model writes the rest
 * (llm.js): in Swedish itself if it writes Swedish well (llm.languages),
 * else in English and then through the translator (translate.js). At most
 * MAX_HINTS per question.
 */
export const MAX_HINTS = 3;

/**
 * The question's ready-made hints that do not give the answer away (see
 * leaksAny), at most MAX_HINTS: when there are more, the last ones, which
 * tell the most.
 */
export function readyHints(question) {
  return (question.hints ?? []).filter((text) => !leaksAny(text, question)).slice(-MAX_HINTS);
}

/** True if the model can write hints in `lang`: itself, or in English through the translator. */
export function canWrite({ llm, translate } = {}, lang) {
  return Boolean(llm && (llm.languages?.includes(lang) || translate));
}

/** True if a hint is about the answer's letters, spelling or length (the blanks show those). */
export function aboutLetters(text) {
  return LETTER_TALK.test(text);
}

const LETTER_TALK = new RegExp(String.raw`(?<!\p{L})(${[
  'letters?', 'vowels?', 'consonants?', 'characters?', 'spell\\p{L}*', 'syllables?', 'starts? with', 'begins? with',
  'ends? with', 'rhymes? with', 'bokstav\\p{L}*', 'vokal\\p{L}*', 'konsonant\\p{L}*', 'stavelse\\p{L}*', 'stavas',
  'börjar på', 'börjar med', 'slutar på', 'slutar med', 'rimmar',
].join('|')})(?!\p{L})`, 'iu');

const system = (write) => 'You give hints in a quiz game. A hint tells the player something new about the answer '
  + 'that the question does not already say: what it is known for, where it is, what it looks like, '
  + 'or how to work it out. Use only well-known facts. '
  + `Write one hint in ${LANGUAGE_NAMES[write]}, at most fifteen words, with no quotes. `
  + 'Never write the answer, a part of it or a translation of it, and never say anything about its letters or length. '
  + 'Do not repeat the question and do not ask one.';

/** Earlier turns of the chat, per language: how a hint looks, and that a second one helps more. */
const EXAMPLES = {
  en: [
    { q: 'What is the capital of France?', a: 'Paris', hints: ['The Eiffel Tower stands in this city.', 'The river Seine flows through it, past the Louvre.'] },
    { q: 'Which animal gives us milk?', a: 'Cow', hints: ['It eats grass on farms and says moo.'] },
    { q: 'Which bird is a symbol of peace?', a: 'Dove', hints: ['It is often drawn white, with an olive branch in its beak.'] },
    { q: 'Who painted "The Starry Night"? (surname)', a: 'Van Gogh', hints: ['A Dutch painter who cut off part of his own ear.'] },
    { q: 'What is 6 × 9?', a: '54', hints: ['Start from 6 × 10 = 60 and take away one 6.'] },
  ],
  sv: [
    { q: 'Vad är huvudstaden i Frankrike?', a: 'Paris', hints: ['Eiffeltornet står i den här staden.', 'Floden Seine rinner genom den, förbi Louvren.'] },
    { q: 'Vilket djur ger oss mjölk?', a: 'Ko', hints: ['Den betar gräs på gården och säger mu.'] },
    { q: 'Vilken fågel är en symbol för fred?', a: 'Duva', hints: ['Den ritas ofta vit, med en olivkvist i näbben.'] },
    { q: 'Vem målade "Stjärnenatt"? (efternamn)', a: 'Van Gogh', hints: ['En holländsk målare som skar av en bit av sitt eget öra.'] },
    { q: 'Vad är 6 × 9?', a: '54', hints: ['Börja med 6 × 10 = 60 och ta bort en sexa.'] },
  ],
};

function ask(q, a, earlier) {
  return `Quiz question: ${q}\nSecret answer: ${a}\n`
    + (earlier.length ? `Hints already given: ${earlier.join(' / ')}\nGive a new hint that helps a little more.` : 'Give a hint.');
}

function messages(asked, earlier, write) {
  return [
    { role: 'system', content: system(write) },
    ...EXAMPLES[write].flatMap((ex) => ex.hints.flatMap((hint, i) => [
      { role: 'user', content: ask(ex.q, ex.a, ex.hints.slice(0, i)) },
      { role: 'assistant', content: hint },
    ])),
    { role: 'user', content: ask(asked.q, asked.a, earlier) },
  ];
}

/**
 * A hint written by the model for `question`, after the hints in `given`
 * (their texts). view: { models, lang }. Resolves to the text, or null if
 * the model wrote nothing usable (two tries) or failed.
 */
export async function writeHint(question, given, { models, lang }) {
  if (!canWrite(models, lang)) return null;
  const { llm, translate } = models;
  const direct = llm.languages?.includes(lang);
  const write = direct ? lang : 'en';
  const asked = direct ? question : modelQuestion(question, lang);
  for (const temperature of [0.3, 0.8]) { // a second try if the first one is no good; low: fewer made-up facts
    try {
      const written = tidy(await llm.chat(messages(asked, given, write), { temperature, max_tokens: 48 }), write === 'sv' ? 'Tips' : 'Hint');
      const words = written.split(/\s+/).length;
      if (words < 3 || words > 25 || written.endsWith('?') || leaksAny(written, question) || aboutLetters(written)
        || restates(written, asked.q) || wrongSum(written)) continue;
      const text = direct ? written : tidy(await translate(written), 'Tips');
      if (text && !leaksAny(text, question) && !aboutLetters(text) && !given.some((x) => similar(x, text))) return text;
    } catch {
      return null; // the model failed or was unloaded
    }
  }
  return null;
}

/** True if the hint has a sum that is wrong, like "7 × 8 = 54". */
export function wrongSum(hint) {
  const ops = { '+': (a, b) => a + b, '-': (a, b) => a - b, '−': (a, b) => a - b, '×': (a, b) => a * b, x: (a, b) => a * b, '*': (a, b) => a * b, '÷': (a, b) => a / b, '/': (a, b) => a / b };
  const number = (s) => Number(s.replace(/[\s,](?=\d{3}\b)/g, ''));
  return [...hint.matchAll(/(\d[\d,]*)\s*([+\-−×x*÷/])\s*(\d[\d,]*)\s*=\s*(\d[\d,]*)/g)]
    .some(([, a, op, b, c]) => Math.abs(ops[op](number(a), number(b)) - number(c)) > 1e-9);
}

/** True if most of a hint's words are in the question ("The farthest planet…" for "Which planet is the farthest…"). */
export function restates(hint, question) {
  const stem = (w) => w.toLowerCase().replace(/'s$/, '').slice(0, 6);
  const words = (text) => (text.match(/\p{L}{4,}/gu) ?? []).map(stem);
  const asked = new Set(words(question));
  const said = words(hint);
  return said.length > 0 && said.filter((w) => asked.has(w)).length / said.length >= 0.5;
}
