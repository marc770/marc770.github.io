/**
 * Loads the questions: the hand-written ones in data/questions.json, plus
 * questions generated from country data (data/countries.min.json, from the
 * MIT-licensed npm package countries-list).
 *
 * A question is { topic, q, a, accept? }: `a` is the answer shown to the
 * player, `accept` lists other answers that also count.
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

/** True if the guess matches the answer, ignoring case, accents and small typos. */
export function isCorrect(guess, question) {
  const g = normalize(guess);
  if (!g) return false;
  return [question.a, ...(question.accept ?? [])].map(normalize).some((answer) => {
    if (g === answer) return true;
    if (/^\d+$/.test(answer)) return false; // numbers must be exact
    const allowed = answer.length >= 9 ? 2 : answer.length >= 5 ? 1 : 0;
    return allowed > 0 && levenshtein(g, answer) <= allowed;
  });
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

function levenshtein(a, b) {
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

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
