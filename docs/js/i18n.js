/**
 * The page's words in Swedish (the default) and English. t('key', { name })
 * fills in {name}. Elements in index.html get their text from data-i18n
 * (and data-i18n-placeholder, data-i18n-aria-label, data-i18n-title) when the language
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
    hint: 'Tips',
    hintLabel: 'Ge mig ett tips',
    hintWho: '💡 Tips',
    hintCommand: 'tips',
    hintNoMore: 'Inga fler tips på den här frågan.',
    hintStarts: 'Svaret börjar på {x}.',
    hintEnds: 'Det slutar på {x}.',
    hintLetter: 'Bokstav nummer {n} är {x}.',
    hintDigit: 'Siffra nummer {n} är {x}.',
    hintEven: 'Svaret är ett jämnt tal.',
    hintOdd: 'Svaret är ett udda tal.',
    hintRange: 'Svaret ligger mellan {lo} och {hi}.',
    next: 'Nästa',
    // A game: one topic, 5 correct wins (quiz.js)
    topicLabel: 'Ämne',
    goalLabel: '{n} av {goal} rätt',
    scoreLabel: 'Poäng',
    scoreWrong: 'Fel',
    scoreAvg: 'Snitt',
    newGame: 'Nytt ämne: {topic}. {goal} rätt vinner.',
    newTopic: 'Nytt ämne',
    pickTopic: 'Välj ämne',
    pickTopicRestart: 'Välj ämne (börjar om)',
    randomTopic: 'Slumpa ämne',
    gameOverGoal: '{goal} rätt!',
    gameTime: 'Tid',
    gameWrong: 'Fel',
    gameAvg: 'Snitt',
    gameFastest: 'Snabbast',
    gameMissed: 'Missade',
    gameHints: 'Tips',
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
    llmOff: 'NPC:erna är tillbaka på sina vanliga repliker.',
    llmAlready: 'NPC:erna är redan vakna. /llm off söver dem.',
    llmWaking: 'NPC:erna vaknar… {pct} %',
    llmCancelled: 'NPC:erna sover vidare. /llm väcker dem.',
    llmNoSpace: 'Det finns inte plats att väcka NPC:erna i den här webbläsaren, så de kör på sina vanliga repliker.',
    llmReady: 'NPC:erna är vakna!',
    llmFailed: 'NPC:erna somnade om, så de kör på sina vanliga repliker.',
    translatorLoading: 'NPC:erna lär sig svenska…',
    translatorProgress: 'NPC:erna lär sig svenska… {pct} %',
    translatorReady: 'NPC:erna pratar svenska nu.',
    translatorFailed: 'NPC:erna kunde inte lära sig svenska, så de kör på sina vanliga repliker.',
    // The loading screen (js/quiz/loading.js)
    loadingTitle: 'NPC:erna vaknar',
    loadingDone: 'NPC:erna är vakna!',
    loadingPct: '{pct} %',
    loadingFirstTime: 'Första gången tar det en stund.',
    loadingPlay: 'Spela direkt',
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
    hint: 'Hint',
    hintLabel: 'Give me a hint',
    hintWho: '💡 Hint',
    hintCommand: 'hint',
    hintNoMore: 'No more hints for this question.',
    hintStarts: 'The answer starts with {x}.',
    hintEnds: 'It ends with {x}.',
    hintLetter: 'Letter number {n} is {x}.',
    hintDigit: 'Digit number {n} is {x}.',
    hintEven: 'The answer is an even number.',
    hintOdd: 'The answer is an odd number.',
    hintRange: 'The answer is between {lo} and {hi}.',
    next: 'Next',
    // A game: one topic, 5 correct wins (quiz.js)
    topicLabel: 'Topic',
    goalLabel: '{n} of {goal} correct',
    scoreLabel: 'Score',
    scoreWrong: 'Wrong',
    scoreAvg: 'Avg',
    newGame: 'New topic: {topic}. {goal} correct wins.',
    newTopic: 'New topic',
    pickTopic: 'Choose topic',
    pickTopicRestart: 'Choose topic (starts over)',
    randomTopic: 'Random topic',
    gameOverGoal: '{goal} correct!',
    gameTime: 'Time',
    gameWrong: 'Wrong',
    gameAvg: 'Average',
    gameFastest: 'Fastest',
    gameMissed: 'Missed',
    gameHints: 'Hints',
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
    llmOff: 'The NPCs are back to their usual lines.',
    llmAlready: 'The NPCs are already awake. /llm off puts them to sleep.',
    llmWaking: 'The NPCs are waking up… {pct}%',
    llmCancelled: 'The NPCs sleep on. /llm wakes them up.',
    llmNoSpace: "There's no room to wake the NPCs in this browser, so they use their usual lines.",
    llmReady: 'The NPCs are awake!',
    llmFailed: 'The NPCs fell back asleep, so they use their usual lines.',
    translatorLoading: 'The NPCs are learning Swedish…',
    translatorProgress: 'The NPCs are learning Swedish… {pct}%',
    translatorReady: 'The NPCs speak Swedish now.',
    translatorFailed: "The NPCs couldn't learn Swedish, so they use their usual lines.",
    // The loading screen (js/quiz/loading.js)
    loadingTitle: 'Waking up the NPCs',
    loadingDone: 'The NPCs are awake!',
    loadingPct: '{pct}%',
    loadingFirstTime: 'The first time takes a while.',
    loadingPlay: 'Play now',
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

/** Sets the fixed texts in the page: data-i18n, data-i18n-placeholder, data-i18n-aria-label, data-i18n-title. */
export function applyStatic(root = document) {
  document.documentElement.lang = lang;
  document.title = t('title');
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  for (const el of root.querySelectorAll('[data-i18n-aria-label]')) el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
  for (const el of root.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
}

function load() {
  try {
    const saved = localStorage.getItem(KEY);
    return LANGUAGES.includes(saved) ? saved : 'sv';
  } catch {
    return 'sv';
  }
}
