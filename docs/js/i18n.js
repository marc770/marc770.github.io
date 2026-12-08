/**
 * The page's words in Swedish (the default) and English. t('key', { name })
 * fills in {name}. Elements in index.html get their text from data-i18n
 * (and data-i18n-placeholder, data-i18n-aria-label) when the language
 * changes. The language is saved in the browser.
 */
const KEY = 'quiz:lang';
export const LANGUAGES = ['sv', 'en'];

const STRINGS = {
  sv: {
    title: 'Snabbquiz',
    loading: 'Laddar…',
    language: 'Språk',
    replies: 'Svar',
    answerLabel: 'Ditt svar',
    answerPlaceholder: 'Skriv ditt svar',
    send: 'Skicka',
    skip: 'Hoppa över',
    next: 'Nästa',
    statsTitle: 'Statistik',
    close: 'Stäng',
    statsHint: 'Pausat. /reset nollställer statistiken, Esc stänger.',
    you: 'Du',
    nowInLanguage: 'Nu på svenska.',
    correct: 'Rätt! Det är {a}.',
    skipped: 'Överhoppad. Det var {a}.',
    timeout: 'Tiden är ute! Det var {a}.',
    statsCleared: 'Statistiken är nollställd.',
    nameIs: 'Du heter {name}. Byt med /name och ett nytt namn.',
    nameSet: 'Nu heter du {name}.',
    noNpcs: 'Inga NPC:er i spelet. Lägg till ?npcs=1 i adressen.',
    npcsIntro: '{names} är med. /npc skickar iväg {them}.',
    npcsJoined: '{names} är med.',
    npcsLeft: '{names} gick.',
    them: 'dem',
    commands: 'Kommandon: {list}',
    unknownCommand: 'Okänt kommando /{name}. Prova /help.',
    markRight: 'rätt',
    markWrong: 'fel',
    markClose: 'nära',
    markCloseLabel: 'nära: en bokstav fel',
    blanksSaid: 'Svar: {n} tecken',
    blank: 'tomt',
    secondsLeft: '{n} sekunder kvar',
    // Stats panel
    thisSession: 'Den här gången',
    allTime: 'Totalt',
    statAnswered: 'Besvarade',
    statCorrect: 'Rätt',
    statSkipped: 'Överhoppade',
    statTimeout: 'Tiden ute',
    statWrong: 'Fel gissningar',
    statClose: 'Nära gissningar (en bokstav fel)',
    statHints: 'Visade bokstäver',
    statAverage: 'Snittid vid rätt svar',
    statFastest: 'Snabbaste rätta svar',
    statStreak: 'Svit nu',
    statBestStreak: 'Bästa svit',
    ofTotal: '{correct} av {answered} ({pct} %)',
    seconds: '{n} s',
    byTopic: 'Per ämne (totalt): {list}',
    noAnswers: 'Inga svar sparade än.',
    // Language models (main.js)
    llmOff: 'NPC:erna är tillbaka på sina färdiga repliker.',
    llmAlready: 'NPC:erna använder redan en språkmodell. /llm off stänger av den.',
    llmLoading: 'Laddar NPC:ernas språkmodell…',
    llmDownloading: 'Laddar ner {model} till NPC:erna: {pct} % (en gång, sedan sparas den i webbläsaren)',
    llmStarting: 'Startar {model}: {pct} %',
    llmBusy: 'Laddar {model}: {pct} %',
    llmCancelled: 'Nedladdningen avbröts. NPC:erna behåller sina färdiga repliker. /llm fortsätter där den slutade.',
    llmNoSpace: 'Det finns inte plats för NPC:ernas språkmodell i webbläsaren, så de använder sina färdiga repliker.',
    llmReady: 'NPC:erna skriver nu egna repliker med {model}. /llm off stänger av.',
    llmFailed: 'Kunde inte ladda språkmodellen: {error}. NPC:erna behåller sina färdiga repliker.',
    translatorLoading: 'Laddar översättaren till svenska…',
    translatorProgress: 'Laddar översättaren {model}: {pct} % (cirka 105 MB, en gång)',
    translatorReady: 'NPC:ernas repliker översätts nu till svenska med {model}.',
    translatorFailed: 'Kunde inte ladda översättaren: {error}. NPC:erna använder sina färdiga repliker på svenska.',
    // The loading screen (js/quiz/loading.js)
    loadingAbout: 'NPC:erna får egna repliker från {model}, en liten AI-modell som körs i din webbläsare. Första gången laddas cirka {size} ner; sedan sparas den i webbläsaren, så nästa besök går snabbt. Tills den är klar använder NPC:erna färdiga repliker.',
    loadingAboutNoSize: 'NPC:erna får egna repliker från {model}, en AI-modell som körs i din webbläsare. Första gången laddas den ner; sedan sparas den i webbläsaren.',
    loadingTitle: 'NPC:erna vaknar…',
    loadingDownloading: 'Laddar ner… {pct} %',
    loadingStarting: 'Startar modellen… {pct} %',
    loadingBusy: 'Laddar… {pct} %',
    loadingPlay: 'Spela medan den laddar',
    loadingCancel: 'Avbryt',
    loadingHint: 'Frågan väntar så länge den här rutan är öppen. /llm off stänger av modellen.',
    topics: {
      Science: 'Vetenskap', Space: 'Rymden', Nature: 'Natur', 'Food & drink': 'Mat & dryck',
      History: 'Historia', Language: 'Språk', 'Music & art': 'Musik & konst', Sport: 'Sport',
      Christmas: 'Jul', Maths: 'Matte', Capitals: 'Huvudstäder', Countries: 'Länder',
    },
  },
  en: {
    title: 'Quick quiz',
    loading: 'Loading…',
    language: 'Language',
    replies: 'Replies',
    answerLabel: 'Your answer',
    answerPlaceholder: 'Type your answer',
    send: 'Send',
    skip: 'Skip',
    next: 'Next',
    statsTitle: 'Stats',
    close: 'Close',
    statsHint: 'Paused. /reset clears the stats, Esc closes.',
    you: 'You',
    nowInLanguage: 'Now in English.',
    correct: "Correct! It's {a}.",
    skipped: 'Skipped. It was {a}.',
    timeout: "Time's up! It was {a}.",
    statsCleared: 'Stats cleared.',
    nameIs: "You're {name}. Change it with /name and a new name.",
    nameSet: "You're now {name}.",
    noNpcs: 'No NPCs in this game. Add ?npcs=1 to the address.',
    npcsIntro: '{names} joined. /npc sends {them} away.',
    npcsJoined: '{names} joined.',
    npcsLeft: '{names} left.',
    them: 'them',
    commands: 'Commands: {list}',
    unknownCommand: 'Unknown command /{name}. Try /help.',
    markRight: 'correct',
    markWrong: 'wrong',
    markClose: 'close',
    markCloseLabel: 'close: one letter off',
    blanksSaid: 'Answer: {n} characters',
    blank: 'blank',
    secondsLeft: '{n} seconds left',
    thisSession: 'This session',
    allTime: 'All time',
    statAnswered: 'Answered',
    statCorrect: 'Correct',
    statSkipped: 'Skipped',
    statTimeout: "Time's up",
    statWrong: 'Wrong guesses',
    statClose: 'Close guesses (one letter off)',
    statHints: 'Letters revealed',
    statAverage: 'Average time when correct',
    statFastest: 'Fastest correct answer',
    statStreak: 'Streak now',
    statBestStreak: 'Best streak',
    ofTotal: '{correct} of {answered} ({pct}%)',
    seconds: '{n} s',
    byTopic: 'By topic (all time): {list}',
    noAnswers: 'No answers recorded yet.',
    llmOff: 'NPCs are back to their scripted lines.',
    llmAlready: 'The NPCs already use a language model. /llm off stops it.',
    llmLoading: 'Loading the NPC language model…',
    llmDownloading: 'Downloading {model} for the NPCs: {pct}% (once, then kept by the browser)',
    llmStarting: 'Starting {model}: {pct}%',
    llmBusy: 'Loading {model}: {pct}%',
    llmCancelled: 'Download cancelled. NPCs keep their scripted lines. /llm picks up where it stopped.',
    llmNoSpace: "There's no room in the browser for the NPC language model, so the NPCs use their scripted lines.",
    llmReady: 'NPCs now write their own lines with {model}. /llm off stops it.',
    llmFailed: "Couldn't load the NPC language model: {error}. NPCs keep their scripted lines.",
    translatorLoading: 'Loading the Swedish translator…',
    translatorProgress: 'Loading the translator {model}: {pct}% (about 105 MB, once)',
    translatorReady: 'NPC lines are now translated to Swedish with {model}.',
    translatorFailed: "Couldn't load the translator: {error}. NPCs use their scripted Swedish lines.",
    // The loading screen (js/quiz/loading.js)
    loadingAbout: 'The NPCs get their own lines from {model}, a small AI model that runs in your browser. The first time, about {size} is downloaded; then it is kept in the browser, so your next visit is quick. Until it is ready, the NPCs use scripted lines.',
    loadingAboutNoSize: 'The NPCs get their own lines from {model}, an AI model that runs in your browser. The first time it is downloaded; then it is kept in the browser.',
    loadingTitle: 'Waking up the NPCs…',
    loadingDownloading: 'Downloading… {pct}%',
    loadingStarting: 'Starting the model… {pct}%',
    loadingBusy: 'Loading… {pct}%',
    loadingPlay: 'Play while it loads',
    loadingCancel: 'Cancel',
    loadingHint: 'The question waits while this box is open. /llm off turns the model off.',
    topics: {},
  },
};

let lang = load();
const listeners = new Set();

export function getLang() {
  return lang;
}

/** Switches the language, updates the page's fixed texts and tells listeners. */
export function setLang(next) {
  if (!LANGUAGES.includes(next) || next === lang) return;
  lang = next;
  try { localStorage.setItem(KEY, lang); } catch { /* private mode */ }
  applyStatic();
  for (const fn of listeners) fn(lang);
}

export function onLangChange(fn) {
  listeners.add(fn);
}

export function t(key, vars = {}) {
  const text = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => (name in vars ? String(vars[name]) : `{${name}}`));
}

/** A topic's name in the current language (topics are stored by their English name). */
export function topicName(topic) {
  return STRINGS[lang].topics[topic] ?? topic;
}

/** A number with one decimal, written the local way (1,5 in Swedish). */
export function decimal(value) {
  return value.toLocaleString(lang === 'sv' ? 'sv-SE' : 'en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Sets the fixed texts in the page: data-i18n, data-i18n-placeholder, data-i18n-aria-label. */
export function applyStatic(root = document) {
  document.documentElement.lang = lang;
  document.title = t('title');
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  for (const el of root.querySelectorAll('[data-i18n-aria-label]')) el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
}

function load() {
  try {
    const saved = localStorage.getItem(KEY);
    return LANGUAGES.includes(saved) ? saved : 'sv';
  } catch {
    return 'sv';
  }
}
