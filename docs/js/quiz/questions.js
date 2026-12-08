/**
 * Loads the questions in both languages: the hand-written ones in
 * data/questions.json, plus questions generated from country data
 * (data/countries.min.json, from the MIT-licensed npm package countries-list).
 *
 * A question is { topic, en: { q, a }, sv: { q, a, adapted? } }, and either
 * language may be missing. `a` is the one answer: the player sees it as
 * blanks, one per character (see blanks.js), so it must be exactly what we
 * want typed. `adapted` marks a Swedish question that asks something else
 * than the English one (because the English one doesn't work in Swedish).
 * Topics are kept by their English name (see topicName() in i18n.js).
 */
export async function loadQuestions(base = new URL('../../data/', import.meta.url)) {
  const [own, countries] = await Promise.all([
    fetch(new URL('questions.json', base)).then((r) => r.json()),
    fetch(new URL('countries.min.json', base)).then((r) => r.json()),
  ]);
  const hand = own.map(({ topic, q, a, sv }) => ({ topic, en: { q, a }, sv: sv ?? null }));
  return [...hand, ...countryQuestions(countries)];
}

/**
 * The questions that can be played in a language, as { topic, q, a, item }
 * (item is the question with both languages). Answers with spaces are left
 * out: an answer is one thing.
 */
export function inLanguage(questions, lang) {
  return questions
    .filter((x) => x[lang] && !/\s/.test(x[lang].a))
    .map((x) => ({ topic: x.topic, q: x[lang].q, a: x[lang].a, item: x }));
}

/** Swedish names of capitals where they differ from the English ones. */
const SV_CAPITALS = {
  AM: 'Jerevan', AT: 'Wien', BE: 'Bryssel', CN: 'Peking', CU: 'Havanna', CZ: 'Prag',
  DK: 'Köpenhamn', DZ: 'Alger', EG: 'Kairo', ET: 'Addis Abeba', FI: 'Helsingfors', GR: 'Aten',
  IQ: 'Bagdad', IR: 'Teheran', IT: 'Rom', KG: 'Bisjkek', LU: 'Luxemburg', NP: 'Katmandu',
  OM: 'Muskat', PL: 'Warszawa', PT: 'Lissabon', RO: 'Bukarest', RS: 'Belgrad', RU: 'Moskva',
  SY: 'Damaskus', TJ: 'Dusjanbe', TM: 'Asjchabad', UZ: 'Tasjkent', YE: 'Sanaa',
};

/** Islands take "på" in Swedish (huvudstaden på Island), other places "i". */
const SV_ON_ISLAND = new Set([
  'Island', 'Kuba', 'Cypern', 'Malta', 'Jamaica', 'Madagaskar', 'Sri Lanka', 'Grönland', 'Barbados',
  'Bahamas', 'Maldiverna', 'Mauritius', 'Seychellerna', 'Komorerna', 'Fiji', 'Samoa', 'Tonga', 'Nauru',
  'Tuvalu', 'Kiribati', 'Kap Verde', 'Trinidad och Tobago', 'Dominica', 'Grenada', 'Haiti', 'Taiwan',
  'Bermuda', 'Aruba', 'Curaçao', 'Guam', 'Réunion', 'Mayotte', 'Martinique', 'Guadeloupe', 'Jersey',
  'Guernsey', 'Isle of Man', 'Palau', 'Vanuatu', 'Sint Maarten', 'Saint-Martin', 'Montserrat',
  'Anguilla', 'Niue', 'Nya Kaledonien', 'Svalbard och Jan Mayen',
]);
const svIn = (place) => `${SV_ON_ISLAND.has(place) || /(öarna|ön)$/.test(place) || place.startsWith('S:t ') ? 'på' : 'i'} ${place}`;

/**
 * Two questions per country: its capital, and which country a capital
 * belongs to. Swedish country names come from the browser (Intl.DisplayNames).
 * Questions that give their own answer away ("the capital of Djibouti") are
 * left out.
 */
function countryQuestions(countries) {
  let svNames = null;
  try { svNames = new Intl.DisplayNames(['sv'], { type: 'region' }); } catch { /* old browser: English only */ }
  const ask = (q, a) => (a && !normalize(q).includes(normalize(a)) ? { q, a } : null);
  const questions = [];
  for (const [code, c] of Object.entries(countries)) {
    if (!c.capital || c.partOf) continue;
    const svName = svNames?.of(code);
    const sv = svName && svName !== code ? { name: svName, capital: SV_CAPITALS[code] ?? c.capital } : null;
    questions.push({
      topic: 'Capitals',
      en: ask(`What is the capital of ${c.name}?`, c.capital),
      sv: sv && ask(`Vad är huvudstaden ${svIn(sv.name)}?`, sv.capital),
    }, {
      topic: 'Countries',
      en: ask(`${c.capital} is the capital of which country?`, c.name),
      sv: sv && ask(`${sv.capital} är huvudstad i vilket land?`, sv.name),
    });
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
