/**
 * Loads the questions: the hand-written ones in data/questions.json, plus
 * questions generated from country data (data/countries.min.json, from the
 * MIT-licensed npm package countries-list).
 *
 * A question is { topic, q, a }: `a` is the one answer. The player sees it as
 * blanks, one per character (see blanks.js), so it must be exactly what we
 * want typed.
 */
export async function loadQuestions(base = new URL('../../data/', import.meta.url)) {
  const [own, countries] = await Promise.all([
    fetch(new URL('questions.json', base)).then((r) => r.json()),
    fetch(new URL('countries.min.json', base)).then((r) => r.json()),
  ]);
  return [...own, ...countryQuestions(countries)];
}

/** Capital questions, kept to answers without spaces (one "thing"). */
function countryQuestions(countries) {
  const list = Object.values(countries).filter((c) => c.capital && !c.partOf && !/\s/.test(c.capital));
  const questions = [];
  for (const c of list) {
    questions.push({ topic: 'Capitals', q: `What is the capital of ${c.name}?`, a: c.capital });
    if (!/\s/.test(c.name)) {
      questions.push({ topic: 'Countries', q: `${c.capital} is the capital of which country?`, a: c.name });
    }
  }
  return questions;
}

/**
 * Hands out questions: a random topic each time (not the same as last time,
 * when there is a choice), then a random question from it. Within a topic,
 * every question is used once before any repeats.
 */
export function createDeck(questions) {
  const byTopic = new Map();
  for (const q of questions) {
    if (!byTopic.has(q.topic)) byTopic.set(q.topic, []);
    byTopic.get(q.topic).push(q);
  }
  const piles = new Map();
  let lastTopic = null;

  return {
    topics: [...byTopic.keys()],
    next() {
      const choices = [...byTopic.keys()].filter((t) => t !== lastTopic);
      const topic = pick(choices.length ? choices : [...byTopic.keys()]);
      if (!piles.get(topic)?.length) piles.set(topic, shuffle([...byTopic.get(topic)]));
      lastTopic = topic;
      return piles.get(topic).pop();
    },
  };
}

/** True if the guess is the answer, ignoring case, accents, spaces and punctuation. */
export function isCorrect(guess, question) {
  const g = normalize(guess);
  return g !== '' && g === normalize(question.a);
}

/**
 * True if the guess is one letter off: one letter wrong, missing or extra
 * (after the same clean-up as isCorrect). Never for answers under 3
 * characters, where almost any guess would be one letter off.
 */
export function isClose(guess, question) {
  const g = normalize(guess);
  const a = normalize(question.a);
  return a.length >= 3 && g !== '' && oneEditApart(g, a);
}

function oneEditApart(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++; // skip the matching start
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1); // one letter changed
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1); // one extra or missing
}

export function normalize(text) {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]/g, '');
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
