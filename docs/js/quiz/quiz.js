import { getLang, t, topicName } from '../i18n.js';
import { createBlanks } from './blanks.js';
import { BOT_FACE } from './npc.js';
import { createDeck, inLanguage, isClose, isCorrect } from './questions.js';
import { createSegmentDisplay } from './segments.js';
import { createStats, renderStats } from './stats.js';

const QUESTION_TIME = 60; // seconds per question
const PAUSE_AFTER = { correct: 1.4, skipped: 2.2, timeout: 2.6 }; // seconds before the next question
const MAX_POSTS = 60; // older replies are removed (they have faded out by then)
const NAME_KEY = 'quiz:name';

/**
 * The quiz: one question at a time, 60 seconds each. The answer is shown as
 * blanks, and a few letters appear as time runs out (see blanks.js). Replies
 * are posted to a feed with a timestamp, and every question's result is recorded (see
 * stats.js). Uses the overlay elements in index.html; update(dt) runs 60
 * times a second.
 *
 * NPCs (see npc.js) chat along with you: wrong guesses, reactions and vague
 * hints. Every post shows who sent it: your name (/name to change it) or the
 * NPC's name with a bot face.
 *
 * Commands typed in the answer box: /stats, /reset, /name, /npc, /help, plus
 * any in `commands` ({ name: (arg) => … }, see main.js).
 *
 * Texts come from i18n.js. `questions` hold both languages (see
 * questions.js); setLanguage() moves to a new question in the new language.
 */
export function createQuiz({ questions, npcs = [], commands = {} }) {
  const $ = (id) => document.getElementById(id);
  const el = {
    timer: $('timer'), questionBar: $('question-bar'), topic: $('topic'),
    question: $('question'), hint: $('hint'), feed: $('feed'), form: $('answer-form'),
    input: $('answer'), skip: $('skip'),
    stats: $('stats'), statsBody: $('stats-body'), statsClose: $('stats-close'),
  };
  let deck = createDeck(inLanguage(questions, getLang()));
  const display = createSegmentDisplay(el.timer, 2);
  const blanks = createBlanks(el.hint);
  const stats = createStats();
  let current = null;
  let state = 'asking'; // 'asking' | 'reveal'
  let timeLeft = QUESTION_TIME;
  let pause = 0;
  let tries = 0; // wrong guesses on the current question
  let closeTries = 0; // of those, the ones that were one letter off
  let npcsOn = npcs.length > 0;
  let savedName = loadName();
  const me = { get name() { return savedName ?? t('you'); }, bot: false };
  for (const npc of npcs) npc.onLine = (line) => npcLine(npc, line);

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state === 'reveal') return next(); // Enter skips the wait
    const guess = el.input.value.trim();
    if (!guess) return el.input.focus();
    el.input.value = '';
    if (guess.startsWith('/')) {
      const [name, ...rest] = guess.slice(1).split(/\s+/);
      return command(name.toLowerCase(), rest.join(' '));
    }
    if (isCorrect(guess, current)) {
      post(guess, 'right', me);
      finish('correct', t('correct', { a: current.a }));
    } else {
      tries++;
      const close = isClose(guess, current);
      if (close) closeTries++;
      post(guess, close ? 'close' : 'wrong', me);
    }
  });
  el.skip.addEventListener('click', () => {
    if (state === 'asking') finish('skipped', t('skipped', { a: current.a }));
    else next();
    el.input.focus({ preventScroll: true });
  });
  el.statsClose.addEventListener('click', () => showStats(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.stats.hidden) showStats(false);
  });

  function command(name, arg) {
    if (name === 'stats' || name === 'score') showStats(el.stats.hidden);
    else if (name === 'reset') {
      stats.reset();
      if (!el.stats.hidden) renderStats(el.statsBody, stats.summary());
      post(t('statsCleared'), 'system');
    } else if (name === 'name') {
      const wanted = arg.replace(/[^\p{L}\p{N} '_.-]/gu, '').trim().slice(0, 20);
      if (!wanted) return post(t('nameIs', { name: me.name }), 'system');
      savedName = wanted;
      try { localStorage.setItem(NAME_KEY, wanted); } catch { /* private mode */ }
      post(t('nameSet', { name: wanted }), 'system');
    } else if (name === 'npc' || name === 'npcs') {
      if (!npcs.length) return post(t('noNpcs'), 'system');
      npcsOn = !npcsOn;
      for (const npc of npcs) {
        if (npcsOn && state === 'asking') npc.start(current);
        if (!npcsOn) npc.stop();
      }
      post(t(npcsOn ? 'npcsJoined' : 'npcsLeft', { names: npcs.map(botName).join(', ') }), 'system');
    } else if (commands[name]) commands[name](arg);
    else if (name === 'help' || name === '') {
      const list = ['stats', 'reset', 'name', 'npc', ...Object.keys(commands)].map((c) => `/${c}`).join(', ');
      post(t('commands', { list }), 'system');
    } else post(t('unknownCommand', { name }), 'system');
  }

  /** The stats panel pauses the quiz while it is open. */
  function showStats(open) {
    if (open) renderStats(el.statsBody, stats.summary());
    el.stats.hidden = !open;
    el.input.focus({ preventScroll: true });
  }

  function next() {
    current = deck.next();
    state = 'asking';
    timeLeft = QUESTION_TIME;
    tries = 0;
    closeTries = 0;
    if (npcsOn) for (const npc of npcs) npc.start(current);
    el.topic.textContent = topicName(current.topic);
    el.question.textContent = current.q;
    blanks.show(current.a);
    el.questionBar.classList.remove('done');
    el.input.readOnly = false; // readOnly, not disabled: keeps the phone keyboard open
    el.skip.textContent = t('skip');
    el.input.focus({ preventScroll: true });
    showTime();
  }

  /** An NPC's line: a wrong guess (marked ✗) or something it says. */
  function npcLine(npc, { kind, text }) {
    if (state !== 'asking') return;
    post(text, kind === 'guess' ? 'wrong' : 'say', npc);
  }

  function finish(result, message) {
    state = 'reveal';
    for (const npc of npcs) npc.stop();
    pause = PAUSE_AFTER[result];
    stats.record({
      at: Date.now(),
      topic: current.topic,
      q: current.q,
      a: current.a,
      lang: getLang(),
      result,
      seconds: Math.round((QUESTION_TIME - timeLeft) * 10) / 10,
      tries,
      close: closeTries,
      hints: blanks.revealed,
    });
    blanks.fill(result);
    el.input.readOnly = true;
    el.skip.textContent = t('next');
    el.questionBar.classList.add('done');
    post(message, result === 'correct' ? 'system right' : 'system');
  }

  /**
   * Adds a line to the bottom of the feed, stamped hh:mm:ss:mmm. `who` is the
   * player or NPC who sent it ("Kyle 🤖: Oslo"); system lines have none.
   */
  function post(text, kind, who) {
    const item = document.createElement('li');
    item.className = `post ${kind}${who?.bot ? ' bot' : ''}`;
    const stamp = document.createElement('time');
    stamp.className = 'stamp';
    const now = new Date();
    stamp.dateTime = now.toISOString();
    stamp.textContent = clock(now);
    const body = document.createElement('span');
    body.className = 'text';
    if (who) {
      const name = document.createElement('b');
      name.className = 'who';
      name.textContent = `${who.bot ? botName(who) : who.name}:`;
      body.append(name, ' ');
    }
    body.append(text);
    item.append(stamp, body);
    const marks = { right: ['✓', t('markRight')], wrong: ['✗', t('markWrong')], close: [t('markClose'), t('markCloseLabel')] };
    const marked = marks[kind.split(' ')[0]];
    if (marked) {
      const [symbol, label] = marked;
      const mark = document.createElement('span');
      mark.className = 'mark';
      mark.textContent = symbol;
      mark.setAttribute('aria-label', label);
      item.append(mark);
    }
    el.feed.append(item);
    while (el.feed.children.length > MAX_POSTS) el.feed.firstElementChild.remove();
    return body;
  }

  let shownSeconds = -1;
  function showTime() {
    const s = Math.ceil(Math.max(0, timeLeft));
    if (s === shownSeconds) return;
    shownSeconds = s;
    display.set(s);
    el.timer.classList.toggle('low', s <= 10);
  }

  if (npcsOn) post(t('npcsIntro', { names: npcs.map(botName).join(', '), them: npcs.length > 1 ? t('them') : npcs[0].name }), 'system');
  next();

  return {
    /** Starts a new question in the current language (call after setLang). */
    setLanguage() {
      deck = createDeck(inLanguage(questions, getLang()));
      el.skip.textContent = t(state === 'asking' ? 'skip' : 'next');
      if (!el.stats.hidden) renderStats(el.statsBody, stats.summary());
      post(t('nowInLanguage'), 'system');
      next(); // the question that was on screen is dropped, not counted
    },
    /** Posts a system line; set(text) changes it later (for progress). */
    say(text) {
      const body = post(text, 'system');
      return { set: (t) => { body.textContent = t; } };
    },
    update(dt) {
      if (!el.stats.hidden) return; // paused while the stats are shown
      if (state === 'asking') {
        timeLeft -= dt;
        blanks.update(timeLeft);
        for (const npc of npcs) npc.update(dt, { timeLeft, pattern: blanks.pattern, lang: getLang() });
        if (timeLeft <= 0) {
          timeLeft = 0;
          finish('timeout', t('timeout', { a: current.a }));
        }
        showTime();
      } else if ((pause -= dt) <= 0) {
        next();
      }
    },
  };
}

function botName(npc) {
  return `${npc.name}\u202f${BOT_FACE}`; // narrow no-break space keeps the face with the name
}

/** The name set with /name, or null ("Du" / "You" until then). */
function loadName() {
  try {
    return localStorage.getItem(NAME_KEY) || null;
  } catch {
    return null;
  }
}

function clock(d) {
  const p = (n, len = 2) => String(n).padStart(len, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}:${p(d.getMilliseconds(), 3)}`;
}
