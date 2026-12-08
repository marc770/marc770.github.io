/**
 * Loads the questions in both languages: the hand-written ones in
 * data/questions.json, plus questions generated from country data
 * (data/countries.min.json, from the MIT-licensed npm package countries-list,
 * and data/country-facts.json, from Wikidata, CC0).
 *
 * A question is { topic, en: { q, a, hints }, sv: { q, a, adapted?, hints } },
 * and either language may be missing. `a` is the one answer: the player sees
 * it as blanks, one per character (see blanks.js), so it must be exactly what
 * we want typed. `hints` are ready-made hints for the hint button, from vague
 * to nearly there (see hint.js); never about the answer's letters. `adapted`
 * marks a Swedish question that asks something else than the English one
 * (because the English one doesn't work in Swedish). Topics are kept by their
 * English name (see topicName() in i18n.js).
 */
export async function loadQuestions(base = new URL('../../data/', import.meta.url)) {
  const json = (name) => fetch(new URL(name, base)).then((r) => r.json());
  const [own, countries, facts] = await Promise.all([
    json('questions.json'),
    json('countries.min.json'),
    json('country-facts.json').catch(() => ({})), // only for hints: the questions work without it
  ]);
  const hand = own.map(({ topic, q, a, hints, sv }) => ({ topic, en: { q, a, hints }, sv: sv ?? null }));
  return [...hand, ...countryQuestions(countries, facts)];
}

/**
 * The questions that can be played in a language, as { topic, q, a, hints, item }
 * (item is the question with both languages). Answers with spaces are left
 * out: an answer is one thing.
 */
export function inLanguage(questions, lang) {
  return questions
    .filter((x) => x[lang] && !/\s/.test(x[lang].a))
    .map((x) => ({ topic: x.topic, q: x[lang].q, a: x[lang].a, hints: x[lang].hints ?? [], item: x }));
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

/** The ready-made hints of the country questions, per language ({x}: the fact). */
const HINT_TEXT = {
  en: {
    people: 'About {x} people live there.', millions: 'About {x} million people live there.',
    height: 'It lies {x} metres above sea level.', water: 'It lies by {x}.',
    continent: 'It is in {x}.', language: 'People there speak {x}.',
    island: 'It is an island country.', near: 'Its neighbours include {x}.', nearOne: 'Its neighbours include {x}.',
  },
  sv: {
    people: 'Omkring {x} människor bor där.', millions: 'Omkring {x} miljoner människor bor där.',
    height: 'Staden ligger {x} meter över havet.', water: 'Staden ligger vid {x}.',
    continent: 'Landet ligger i {x}.', language: 'Där talas {x}.',
    island: 'Det är en önation.', near: 'Några grannländer är {x}.', nearOne: 'Ett grannland är {x}.',
  },
};
const CONTINENTS = {
  en: { AF: 'Africa', AN: 'Antarctica', AS: 'Asia', EU: 'Europe', NA: 'North America', OC: 'Oceania', SA: 'South America', both: 'both Europe and Asia' },
  sv: { AF: 'Afrika', AN: 'Antarktis', AS: 'Asien', EU: 'Europa', NA: 'Nordamerika', OC: 'Oceanien', SA: 'Sydamerika', both: 'både Europa och Asien' },
};
const IN_TWO_CONTINENTS = new Set(['RU', 'TR', 'KZ']);

/** English country names that take "the": the Netherlands, the United States. */
const theName = (name) => (/^(United|Czech|Dominican|Central African|Democratic|Republic)\b|(Islands|lands|Republic|Emirates|States|Kingdom)$|^(Philippines|Bahamas|Gambia|Maldives|Comoros|Seychelles|Vatican City)$/
  .test(name) ? `the ${name}` : name);

/**
 * Two questions per country: its capital, and which country a capital
 * belongs to. Swedish country and language names come from the browser
 * (Intl.DisplayNames). Questions that give their own answer away ("the
 * capital of Djibouti") are left out. The hints come from `facts`
 * (data/country-facts.json): about the capital its population, height
 * above the sea, the river or sea it lies by and what its name means; about
 * the country its continent, a language, and some neighbours.
 */
function countryQuestions(countries, facts) {
  const names = (type) => Object.fromEntries(['en', 'sv'].map((lang) => {
    try {
      return [lang, new Intl.DisplayNames([lang], { type })];
    } catch {
      return [lang, null]; // old browser: English only, fewer hints
    }
  }));
  const regions = names('region');
  const languages = names('language');
  const countryName = (code, lang) => {
    if (lang === 'en') return countries[code]?.name ?? null;
    const name = regions.sv?.of(code);
    return name && name !== code ? name : null;
  };
  const ask = (q, a, hints) => (a && !normalize(q).includes(normalize(a)) ? { q, a, hints } : null);
  const say = (lang, key, x) => HINT_TEXT[lang][key].replace('{x}', x);
  const number = (n, lang) => new Intl.NumberFormat(lang).format(n);
  const list = (items, lang) => (Intl.ListFormat ? new Intl.ListFormat(lang, { type: 'conjunction' }).format(items) : items.join(', '));

  function capitalHints(f, lang) {
    const hints = [];
    if (f.pop) {
      const round = (n) => Number(n.toPrecision(2));
      if (f.pop < 1e6) hints.push(say(lang, 'people', number(round(f.pop), lang)));
      else {
        const m = round(f.pop / 1e6);
        hints.push(lang === 'sv' && m === 1 ? 'Omkring en miljon människor bor där.' : say(lang, 'millions', number(m, lang)));
      }
    }
    if (f.elev) hints.push(say(lang, 'height', number(f.elev, lang)));
    if (f.water?.length) hints.push(say(lang, 'water', list(f.water.map((w) => w[lang]), lang)));
    if (f.meaning) hints.push(f.meaning[lang]);
    return hints;
  }

  function countryHints(code, c, f, lang) {
    const answers = ['en', 'sv'].map((x) => countryName(code, x)).filter(Boolean);
    const givesAway = (name) => answers.some((a) => leaks(name, { a }) || normalize(name).slice(0, 2) === normalize(a).slice(0, 2));
    const hints = [say(lang, 'continent', CONTINENTS[lang][IN_TWO_CONTINENTS.has(code) ? 'both' : c.continent])];
    // Not a language named after the country (French for France, kinyarwanda for Rwanda).
    const spoken = (c.languages ?? []).find((l) => ['en', 'sv'].every((x) => {
      const word = languages[x]?.of(l);
      return word && word !== l && !givesAway(word);
    }));
    if (spoken) hints.push(say(lang, 'language', languages[lang].of(spoken)));
    const sv = countryName(code, 'sv');
    if (sv && (SV_ON_ISLAND.has(sv) || /(öarna|ön)$/.test(sv))) hints.push(HINT_TEXT[lang].island);
    const near = shuffle((f.near ?? []).map((x) => countryName(x, lang))
      .filter((name) => name && !answers.some((a) => leaks(name, { a })))) // not Uganda for Rwanda
      .slice(0, 3);
    if (near.length) hints.push(say(lang, near.length > 1 ? 'near' : 'nearOne', list(lang === 'en' ? near.map(theName) : near, lang)));
    return hints;
  }

  const questions = [];
  for (const [code, c] of Object.entries(countries)) {
    if (!c.capital || c.partOf) continue;
    const svName = countryName(code, 'sv');
    const sv = svName ? { name: svName, capital: SV_CAPITALS[code] ?? c.capital } : null;
    const f = facts[code] ?? {};
    questions.push({
      topic: 'Capitals',
      en: ask(`What is the capital of ${c.name}?`, c.capital, capitalHints(f, 'en')),
      sv: sv && ask(`Vad är huvudstaden ${svIn(sv.name)}?`, sv.capital, capitalHints(f, 'sv')),
    }, {
      topic: 'Countries',
      en: ask(`${c.capital} is the capital of which country?`, c.name, countryHints(code, c, f, 'en')),
      sv: sv && ask(`${sv.capital} är huvudstad i vilket land?`, sv.name, countryHints(code, c, f, 'sv')),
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

/** Leaks in either language: "Mercury" gives away Merkurius too. */
export function leaksAny(text, question) {
  const { en, sv } = question.item ?? {};
  return [question, en, sv].some((x) => x && leaks(text, x));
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
