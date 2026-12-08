import { decimal, getLang, t, topicName } from '../i18n.js';
import { classifyPost, createBanter } from './banter.js';
import { createBlanks } from './blanks.js';
import { canWrite, MAX_HINTS, readyHints, writeHint } from './hint.js';
import { inLanguage, isClose, isCorrect, shuffle } from './questions.js';
import { createSegmentDisplay } from './segments.js';
import { createStats, renderStats } from './stats.js';
import { createTopicMenu } from './topic-menu.js';

const QUESTION_TIME = 60; // seconds per question
const PAUSE_AFTER = { correct: 1.4, skipped: 2.2, timeout: 2.6 }; // seconds before the next question
const MAX_POSTS = 60; // older replies are removed (they have faded out by then)
const NAME_KEY = 'quiz:name';
const GOAL = 5; // correct answers that win a game

/**
 * The quiz: one question at a time, 60 seconds each. The answer is shown as
 * blanks, and a few letters appear as time runs out (see blanks.js). Replies
 * are posted to a feed with a timestamp, and every question's result is recorded (see
 * stats.js). Uses the overlay elements in index.html; update(dt) runs 60
 * times a second.
 *
 * A game has one topic, drawn at random (not the last game's). It ends at
 * GOAL correct answers, with a summary and "New topic". The topic panel (top
 * left) shows the topic and one dot per correct answer; the score panel (top
 * right) shows wrong guesses and the average time of the correct answers.
 * Within a game, a question answered correctly does not come back; missed
 * ones do once the topic runs out. A click on the topic panel (or "Choose
 * topic" in the summary) opens the topic menu (topic-menu.js) to pick the
 * next game's topic.
 *
 * NPCs (see npc.js) chat along with you: wrong guesses, reactions and vague
 * hints. Every post shows who sent it: your name (/name to change it) or the
 * NPC's name with a bot face. They answer your posts too (banter.js): a post
 * that is not an answer ("hej", "asdf", a question to the chat, an NPC's
 * name) is chat, shown without ✗ and not counted as a wrong guess.
 *
 * The hint button (💡, or "?" or /hint typed in the answer box) posts a
 * yellow hint to the feed: the question's ready-made hints first, then ones
 * the language model in `models.llm` writes, when it is loaded (see
 * hint.js). A hint is not a wrong guess; the summary counts them.
 *
 * Commands typed in the answer box: /stats, /reset, /name, /npc, /hint, /help,
 * plus any in `commands` ({ name: (arg) => … }, see main.js).
 *
 * Texts come from i18n.js. `questions` hold both languages (see
 * questions.js); setLanguage() moves to a new question in the new language.
 */
export function createQuiz({ questions, npcs = [], models = {}, commands = {} }) {
  const $ = (id) => document.getElementById(id);
  const el = {
    timer: $('timer'), questionBar: $('question-bar'), topic: $('topic'),
    question: $('question'), hint: $('hint'), feed: $('feed'), form: $('answer-form'),
    input: $('answer'), skip: $('skip'), hintButton: $('hint-button'),
    stats: $('stats'), statsBody: $('stats-body'), statsClose: $('stats-close'),
    topicButton: $('topic-button'), goal: $('goal'), scoreWrong: $('score-wrong'), scoreAvg: $('score-avg'),
    over: $('game-over'), overTopic: $('game-over-topic'), overGoal: $('game-over-goal'),
    overStats: $('game-over-stats'), newGame: $('new-game'),
  };
  let game = null; // { topic, solved: Set of items, right, wrong, missed, hints, seconds, times: [{ s, a }] }
  let pile = []; // the game's questions still to ask, in the current language
  const display = createSegmentDisplay(el.timer, 2);
  const blanks = createBlanks(el.hint);
  const stats = createStats();
  let current = null;
  let state = 'asking'; // 'asking' | 'reveal' | 'over'
  let timeLeft = QUESTION_TIME;
  let pause = 0;
  let tries = 0; // wrong guesses on the current question
  let closeTries = 0; // of those, the ones that were one letter off
  let hints = []; // the texts of the hints given on the current question (see hint.js)
  let ready = []; // the current question's ready-made hints
  let hinting = null; // the question the model is writing a hint for
  let hintsDone = false; // the model had nothing more to tell on this question
  let modelWrites = false; // the model can write hints (it may load while you play)
  let npcsOn = npcs.length > 0;
  let savedName = loadName();
  const me = { get name() { return savedName ?? t('you'); }, bot: false };
  for (const npc of npcs) npc.onLine = (line) => npcLine(npc, line);
  const banter = createBanter({
    npcs,
    say: (npc, line, asked) => { if (asked === current && state !== 'over' && npcsOn) post(line.text, 'say', npc); },
    view: () => ({ lang: getLang(), player: savedName }), // no name set: lines with {name} are skipped
  });

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state === 'over' && !el.input.value.trim().startsWith('/')) { // Enter: new topic
      el.input.value = '';
      return newGame();
    }
    if (state === 'reveal') return advance(); // Enter skips the wait
    const guess = el.input.value.trim();
    if (!guess) return el.input.focus();
    el.input.value = '';
    if (guess.startsWith('/')) {
      const [name, ...rest] = guess.slice(1).split(/\s+/);
      return command(name.toLowerCase(), rest.join(' '));
    }
    if (guess === '?') return hint();
    const asked = current;
    if (isCorrect(guess, current)) {
      post(guess, 'right', me);
      finish('correct', t('correct', { a: current.a }));
      return talk(guess, 'right', asked);
    }
    const close = isClose(guess, current);
    const { kind, npc } = close ? { kind: 'close' } : classifyPost(guess, current, npcsOn ? npcs : []);
    if (kind === 'chat' || kind === 'mention') { // not an answer: no ✗, not a wrong guess
      post(guess, 'say', me);
      return talk(guess, kind, asked, npc);
    }
    tries++;
    game.wrong++;
    showScore();
    if (close) closeTries++;
    post(guess, close ? 'close' : 'wrong', me);
    talk(guess, kind, asked);
  });

  /** NPCs may answer the player's post (banter.js). */
  function talk(text, kind, asked, npc) {
    if (npcsOn) banter.heard(text, kind, asked, npc);
  }
  el.skip.addEventListener('click', () => {
    if (state === 'asking') finish('skipped', t('skipped', { a: current.a }));
    else if (state === 'reveal') advance();
    else newGame();
    el.input.focus({ preventScroll: true });
  });
  el.hintButton.addEventListener('click', () => {
    hint();
    el.input.focus({ preventScroll: true });
  });
  el.newGame.addEventListener('click', () => newGame());
  createTopicMenu({
    menu: $('topic-menu'),
    openers: [el.topicButton, $('pick-topic')],
    topics: () => playableTopics()
      .map((id) => ({ id, name: topicName(id) }))
      .sort((a, b) => a.name.localeCompare(b.name, getLang())),
    current: () => game?.topic,
    restarting: () => state !== 'over' && game.right > 0,
    onPick: (topic) => newGame(topic),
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
      post(t(npcsOn ? 'npcsJoined' : 'npcsLeft', { names: npcs.map((npc) => npc.label).join(', ') }), 'system');
    } else if (name === 'hint' || name === 'tips') hint();
    else if (commands[name]) commands[name](arg);
    else if (name === 'help' || name === '') {
      const list = ['stats', 'reset', 'name', 'npc', t('hintCommand'), ...Object.keys(commands)].map((c) => `/${c}`).join(', ');
      post(t('commands', { list }), 'system');
    } else post(t('unknownCommand', { name }), 'system');
  }

  /**
   * Posts the next hint in yellow: a ready-made one at once, else "…" while
   * the model writes one, then its text. Dropped if the question is over by then.
   */
  async function hint() {
    if (state !== 'asking' || hinting === current) return;
    if (!hintLeft()) return post(t(hints.length ? 'hintNoMore' : 'hintNone'), 'system');
    const text = document.createElement('span');
    const line = post(text, 'tip', { name: t('hintWho') }).parentElement;
    if (hints.length < ready.length) return showHint(text, ready[hints.length]);
    const asked = current;
    hinting = asked;
    showHintButton();
    text.className = 'waiting';
    text.textContent = '…';
    const found = await writeHint(asked, hints, { models, lang: getLang() });
    if (hinting === asked) hinting = null;
    if (asked !== current || state !== 'asking') return line.remove();
    text.className = '';
    if (found) return showHint(text, found);
    line.remove();
    hintsDone = true;
    post(t('hintNoMore'), 'system');
    showHintButton();
  }

  function showHint(text, hintText) {
    hints.push(hintText);
    game.hints++;
    text.textContent = hintText;
    showHintButton();
  }

  /** True if there is another hint for this question: a ready-made one, or one the model can write. */
  function hintLeft() {
    return !hintsDone && hints.length < MAX_HINTS && (hints.length < ready.length || canWrite(models, getLang()));
  }

  function showHintButton() {
    el.hintButton.disabled = state !== 'asking' || hinting === current || !hintLeft();
  }

  /** The stats panel pauses the quiz while it is open. */
  function showStats(open) {
    if (open) renderStats(el.statsBody, stats.summary());
    el.stats.hidden = !open;
    el.input.focus({ preventScroll: true });
  }

  /** Topics with enough questions in this language for a game. */
  function playableTopics() {
    const all = inLanguage(questions, getLang());
    const count = (topic) => all.filter((q) => q.topic === topic).length;
    return [...new Set(all.map((q) => q.topic))].filter((topic) => count(topic) >= GOAL * 2);
  }

  /**
   * A new game with `topic`, or a random topic other than the last game's.
   * The question on screen, if any, is dropped and not counted.
   */
  function newGame(topic = null) {
    const topics = playableTopics();
    const others = topics.filter((x) => x !== game?.topic);
    const list = others.length ? others : topics;
    topic ??= list[Math.floor(Math.random() * list.length)];
    game = { topic, solved: new Set(), right: 0, wrong: 0, missed: 0, hints: 0, seconds: 0, times: [] };
    pile = [];
    el.over.hidden = true;
    showScore();
    post(t('newGame', { topic: topicName(game.topic), goal: GOAL }), 'system');
    next();
  }

  /** The next question of the game's topic; missed questions come back once the others are used. */
  function draw() {
    if (!pile.length) {
      const left = inLanguage(questions, getLang()).filter((q) => q.topic === game.topic && !game.solved.has(q.item));
      pile = shuffle(left.filter((q) => q.item !== current?.item));
      if (!pile.length) pile = left; // only the current one is left
    }
    return pile.pop();
  }

  /** After a question: the next one, or the summary when the game is won. */
  function advance() {
    if (game.right >= GOAL) gameOver();
    else next();
  }

  function next() {
    current = draw();
    state = 'asking';
    timeLeft = QUESTION_TIME;
    tries = 0;
    closeTries = 0;
    hints = [];
    ready = readyHints(current);
    hintsDone = false;
    if (npcsOn) for (const npc of npcs) npc.start(current);
    el.topic.textContent = topicName(current.topic);
    el.question.textContent = current.q;
    blanks.show(current.a);
    el.questionBar.classList.remove('done');
    el.input.readOnly = false; // readOnly, not disabled: keeps the phone keyboard open
    el.skip.textContent = t('skip');
    el.input.focus({ preventScroll: true });
    showHintButton();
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
    const seconds = QUESTION_TIME - timeLeft;
    game.seconds += seconds;
    if (result === 'correct') {
      game.right++;
      game.solved.add(current.item);
      game.times.push({ s: seconds, a: current.a });
    } else game.missed++;
    showScore();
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
      hintsAsked: hints.length,
    });
    blanks.fill(result);
    el.input.readOnly = true;
    showHintButton();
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
      name.textContent = `${who.label ?? who.name}:`;
      if (who.color) name.style.color = who.color;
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

  /** The topic panel (top left) and the score panel (top right). */
  function showScore() {
    el.topic.textContent = topicName(game.topic);
    if (el.goal.children.length !== GOAL) el.goal.replaceChildren(...Array.from({ length: GOAL }, () => document.createElement('i')));
    [...el.goal.children].forEach((dot, i) => dot.classList.toggle('on', i < game.right)); // only a new dot pops
    el.topicButton.setAttribute('aria-label', `${topicName(game.topic)}, ${t('goalLabel', { n: game.right, goal: GOAL })}. ${t('pickTopic')}`);
    el.topicButton.title = t('pickTopic');
    el.scoreWrong.textContent = String(game.wrong);
    el.scoreAvg.textContent = game.times.length ? seconds(average(game.times)) : '–';
  }

  /** The end of a game: the summary in the middle, "New topic" to go on. */
  function gameOver() {
    state = 'over';
    el.input.readOnly = false; // Enter starts a new game
    el.skip.textContent = t('newTopic');
    showGameOver();
    el.over.hidden = false;
    el.newGame.focus({ preventScroll: true });
  }

  function showGameOver() {
    el.overTopic.textContent = topicName(game.topic);
    el.overGoal.textContent = t('gameOverGoal', { goal: GOAL });
    const fastest = game.times.reduce((a, b) => (b.s < a.s ? b : a));
    const rows = [
      [t('gameTime'), clockTime(game.seconds)],
      [t('gameWrong'), String(game.wrong)],
      [t('gameAvg'), seconds(average(game.times))],
      [t('gameFastest'), `${seconds(fastest.s)} · ${fastest.a}`],
    ];
    if (game.missed) rows.push([t('gameMissed'), String(game.missed)]);
    if (game.hints) rows.push([t('gameHints'), String(game.hints)]);
    el.overStats.replaceChildren(...rows.map(([label, value]) => {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      row.append(dt, dd);
      return row;
    }));
  }

  let shownSeconds = -1;
  function showTime() {
    const s = Math.ceil(Math.max(0, timeLeft));
    if (s === shownSeconds) return;
    shownSeconds = s;
    display.set(s);
    el.timer.classList.toggle('low', s <= 10);
  }

  if (npcsOn) post(t('npcsIntro', { names: npcs.map((npc) => npc.label).join(', '), them: npcs.length > 1 ? t('them') : npcs[0].name }), 'system');
  newGame();

  return {
    /** Starts a new question in the current language (call after setLang). */
    setLanguage() {
      pile = []; // the same topic, in the new language
      showScore();
      if (!el.stats.hidden) renderStats(el.statsBody, stats.summary());
      post(t('nowInLanguage'), 'system');
      if (state === 'over') {
        el.skip.textContent = t('newTopic');
        return showGameOver();
      }
      el.skip.textContent = t('skip');
      next(); // the question that was on screen is dropped, not counted
    },
    /** Posts a system line; set(text) changes it later (for progress). */
    say(text) {
      const body = post(text, 'system');
      return { set: (t) => { body.textContent = t; } };
    },
    update(dt) {
      if (!el.stats.hidden || state === 'over') return; // paused while the stats or the summary are shown
      if (state === 'asking') {
        timeLeft -= dt;
        blanks.update(timeLeft);
        if (canWrite(models, getLang()) !== modelWrites) { // the model was loaded or unloaded
          modelWrites = !modelWrites;
          showHintButton();
        }
        for (const npc of npcs) npc.update(dt, { timeLeft, pattern: blanks.pattern, lang: getLang() });
        if (timeLeft <= 0) {
          timeLeft = 0;
          finish('timeout', t('timeout', { a: current.a }));
        }
        showTime();
      } else if ((pause -= dt) <= 0) {
        advance();
      }
    },
  };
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

function average(times) {
  return times.reduce((sum, x) => sum + x.s, 0) / times.length;
}

/** 12.34 → "12,3 s" (Swedish) or "12.3 s". */
function seconds(s) {
  return t('seconds', { n: decimal(s) });
}

/** 161 → "2:41". */
function clockTime(total) {
  const s = Math.round(total);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
