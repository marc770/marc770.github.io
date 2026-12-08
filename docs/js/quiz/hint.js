import { t } from '../i18n.js';
import { blanksFor, leaksAny, modelQuestion, similar, tidy } from './npc.js';
import { splitAnswer } from './blanks.js';

/**
 * Hints for the Hint button (💡, or "?" or /hint in the answer box): a clue
 * that helps you think of the answer without giving it. Written by the
 * language model when it is loaded (llm.js; in Swedish it goes through the
 * translator, translate.js). The second hint comes from the answer itself,
 * so it is always right (a small model sometimes gets its facts wrong): for
 * a number, odd or even and then a range; otherwise a letter. Those are also
 * the hints without the model, or when the model's hint gives the answer
 * away, repeats the question or gets its sums wrong. At most MAX_HINTS per
 * question.
 */
export const MAX_HINTS = 3;

const SYSTEM = 'You give hints in a quiz game. A hint tells the player something new about the answer '
  + 'that the question does not already say: what it is known for, where it is, what it looks like, '
  + 'or how to work it out. Use only well-known facts. '
  + 'Write one hint in English, at most fifteen words, with no quotes. '
  + 'Never write the answer, a part of it or a translation of it. Do not repeat the question and do not ask one.';

/** Earlier turns of the chat: how a hint looks, and that a second one helps more. */
const EXAMPLES = [
  { q: 'What is the capital of France?', a: 'Paris', hints: ['The Eiffel Tower stands in this city.', 'The river Seine flows through it, past the Louvre.'] },
  { q: 'Which animal gives us milk?', a: 'Cow', hints: ['It eats grass on farms and says moo.'] },
  { q: 'Which bird is a symbol of peace?', a: 'Dove', hints: ['It is often drawn white, with an olive branch in its beak.'] },
  { q: 'Who painted "The Starry Night"? (surname)', a: 'Van Gogh', hints: ['A Dutch painter who cut off part of his own ear.'] },
  { q: 'What is 6 × 9?', a: '54', hints: ['Start from 6 × 10 = 60 and take away one 6.'] },
];

function ask(q, a, blanks, earlier) {
  return `Quiz question: ${q}\nSecret answer: ${a}\nThe player sees: ${blanks}\n`
    + (earlier.length ? `Hints already given: ${earlier.join(' / ')}\nGive a new hint that helps a little more.` : 'Give a hint.');
}

function messages(asked, blanks, earlier) {
  return [
    { role: 'system', content: SYSTEM },
    ...EXAMPLES.flatMap((ex) => ex.hints.flatMap((hint, i) => [
      { role: 'user', content: ask(ex.q, ex.a, blanksFor(ex.a), ex.hints.slice(0, i)) },
      { role: 'assistant', content: hint },
    ])),
    { role: 'user', content: ask(asked.q, asked.a, blanks, earlier) },
  ];
}

/**
 * The next hint for `question`. given: this question's hints so far.
 * view: { models, lang, pattern, hidden } (pattern and hidden from the blanks).
 * Resolves to { text, en } (en: the model's English, for the next prompt),
 * { text, kind } (from the answer itself, see answerHint), or null when
 * there is none left.
 */
export async function nextHint(question, given, { models, lang, pattern, hidden }) {
  const { llm, translate } = models ?? {};
  if (given.length === 1) { // the second hint: from the answer, if there is one to give
    const sure = answerHint(question, given, hidden);
    if (sure) return sure;
  }
  if (llm && (lang === 'en' || translate)) {
    const asked = modelQuestion(question, lang);
    const blanks = asked.a === question.a ? pattern : blanksFor(asked.a);
    const earlier = given.filter((x) => x.en).map((x) => x.en);
    for (const temperature of [0.3, 0.8]) { // a second try if the first one is no good; low: fewer made-up facts
      try {
        const en = tidy(await llm.chat(messages(asked, blanks, earlier), { temperature, max_tokens: 48 }), 'Hint');
        const words = en.split(/\s+/).length;
        if (words < 3 || words > 25 || en.endsWith('?') || leaksAny(en, question) || restates(en, asked.q) || wrongSum(en)) continue;
        const text = lang === 'sv' ? tidy(await translate(en), 'Tips') : en;
        if (text && !leaksAny(text, question) && !given.some((x) => similar(x.text, text))) return { text, en };
      } catch {
        break; // the model failed or was unloaded: a hint from the answer instead
      }
    }
  }
  return answerHint(question, given, hidden);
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

/**
 * A hint made from the answer itself. For a number: odd or even, then a
 * range around it ("between 5 and 10"). Then a letter (or digit): the first,
 * then the last, then one in the middle; never one the blanks already show,
 * and never more than half of the letters counting the ones shown.
 */
export function answerHint(question, given, hidden) {
  const kinds = new Set(given.map((x) => x.kind));
  if (/^\d+$/.test(question.a.trim())) {
    const n = Number(question.a);
    if (!kinds.has('parity')) return { text: t(n % 2 ? 'hintOdd' : 'hintEven'), kind: 'parity' };
    if (!kinds.has('range')) {
      const width = Math.max(5, Math.round(n * 0.4));
      const lo = Math.max(0, n - 1 - Math.floor(Math.random() * (width - 1))); // the answer is inside, not at an end
      return { text: t('hintRange', { lo, hi: lo + width }), kind: 'range' };
    }
  }
  const chars = splitAnswer(question.a);
  const letters = chars.flatMap((c, i) => (c.letter ? [i] : []));
  const told = new Set(given.filter((x) => x.kind === 'letter').map((x) => x.letter));
  const open = hidden.filter((i) => !told.has(i));
  if (letters.length - open.length >= Math.floor(letters.length / 2) || !open.length) return null;
  const first = letters[0];
  const last = letters.at(-1);
  const middle = open.filter((i) => i !== first && i !== last);
  const i = open.includes(first) ? first
    : open.includes(last) ? last
      : middle[Math.floor(Math.random() * middle.length)];
  if (i === undefined) return null;
  const x = chars[i].ch.toUpperCase();
  const text = i === first ? t('hintStarts', { x })
    : i === last ? t('hintEnds', { x })
      : t(/\d/.test(x) ? 'hintDigit' : 'hintLetter', { n: letters.indexOf(i) + 1, x });
  return { text, kind: 'letter', letter: i };
}
