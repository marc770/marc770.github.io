import { createBlanks } from './blanks.js';
import { createDeck, isClose, isCorrect } from './questions.js';
import { createSegmentDisplay } from './segments.js';
import { createStats, renderStats } from './stats.js';

const QUESTION_TIME = 60; // seconds per question
const PAUSE_AFTER = { correct: 1.4, skipped: 2.2, timeout: 2.6 }; // seconds before the next question
const MAX_POSTS = 60; // older replies are removed (they have faded out by then)
const MARKS = { right: ['✓', 'correct'], wrong: ['✗', 'wrong'], close: ['close', 'close: one letter off'] };

/**
 * The quiz: one question at a time, 60 seconds each. The answer is shown as
 * blanks, and a few letters appear as time runs out (see blanks.js). Replies
 * are posted to a feed with a timestamp, and every question's result is recorded (see
 * stats.js). Uses the overlay elements in index.html; update(dt) runs 60
 * times a second.
 *
 * Commands typed in the answer box: /stats, /reset, /qr, /help.
 */
export function createQuiz({ questions }) {
  const $ = (id) => document.getElementById(id);
  const el = {
    timer: $('timer'), questionBar: $('question-bar'), topic: $('topic'),
    question: $('question'), hint: $('hint'), feed: $('feed'), form: $('answer-form'),
    input: $('answer'), skip: $('skip'),
    stats: $('stats'), statsBody: $('stats-body'), statsClose: $('stats-close'),
  };
  const deck = createDeck(questions);
  const display = createSegmentDisplay(el.timer, 2);
  const blanks = createBlanks(el.hint);
  const stats = createStats();
  let current = null;
  let state = 'asking'; // 'asking' | 'reveal'
  let timeLeft = QUESTION_TIME;
  let pause = 0;
  let tries = 0; // wrong guesses on the current question
  let closeTries = 0; // of those, the ones that were one letter off

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state === 'reveal') return next(); // Enter skips the wait
    const guess = el.input.value.trim();
    if (!guess) return el.input.focus();
    el.input.value = '';
    if (guess.startsWith('/')) return command(guess.slice(1).toLowerCase());
    if (isCorrect(guess, current)) {
      post(guess, 'right');
      finish('correct', `Correct! It's ${current.a}.`);
    } else {
      tries++;
      const close = isClose(guess, current);
      if (close) closeTries++;
      post(guess, close ? 'close' : 'wrong');
    }
  });
  el.skip.addEventListener('click', () => {
    if (state === 'asking') finish('skipped', `Skipped. It was ${current.a}.`);
    else next();
    el.input.focus({ preventScroll: true });
  });
  el.statsClose.addEventListener('click', () => showStats(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.stats.hidden) showStats(false);
  });

  function command(name) {
    if (name === 'stats' || name === 'score') showStats(el.stats.hidden);
    else if (name === 'reset') {
      stats.reset();
      if (!el.stats.hidden) renderStats(el.statsBody, stats.summary());
      post('Stats cleared.', 'system');
    } else if (name === 'qr') location.href = new URL('qr/', location.href).href;
    else if (name === 'help' || name === '') post('Commands: /stats, /reset, /qr', 'system');
    else post(`Unknown command /${name}. Try /help.`, 'system');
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
    el.topic.textContent = current.topic;
    el.question.textContent = current.q;
    blanks.show(current.a);
    el.questionBar.classList.remove('done');
    el.input.readOnly = false; // readOnly, not disabled: keeps the phone keyboard open
    el.skip.textContent = 'Skip';
    el.input.focus({ preventScroll: true });
    showTime();
  }

  function finish(result, message) {
    state = 'reveal';
    pause = PAUSE_AFTER[result];
    stats.record({
      at: Date.now(),
      topic: current.topic,
      q: current.q,
      a: current.a,
      result,
      seconds: Math.round((QUESTION_TIME - timeLeft) * 10) / 10,
      tries,
      close: closeTries,
      hints: blanks.revealed,
    });
    blanks.fill(result);
    el.input.readOnly = true;
    el.skip.textContent = 'Next';
    el.questionBar.classList.add('done');
    post(message, result === 'correct' ? 'system right' : 'system');
  }

  /** Adds a line to the bottom of the feed, stamped hh:mm:ss:mmm. */
  function post(text, kind) {
    const item = document.createElement('li');
    item.className = `post ${kind}`;
    const stamp = document.createElement('time');
    stamp.className = 'stamp';
    const now = new Date();
    stamp.dateTime = now.toISOString();
    stamp.textContent = clock(now);
    const body = document.createElement('span');
    body.className = 'text';
    body.textContent = text;
    item.append(stamp, body);
    if (MARKS[kind]) {
      const [symbol, label] = MARKS[kind];
      const mark = document.createElement('span');
      mark.className = 'mark';
      mark.textContent = symbol;
      mark.setAttribute('aria-label', label);
      item.append(mark);
    }
    el.feed.append(item);
    while (el.feed.children.length > MAX_POSTS) el.feed.firstElementChild.remove();
  }

  let shownSeconds = -1;
  function showTime() {
    const s = Math.ceil(Math.max(0, timeLeft));
    if (s === shownSeconds) return;
    shownSeconds = s;
    display.set(s);
    el.timer.classList.toggle('low', s <= 10);
  }

  next();

  return {
    update(dt) {
      if (!el.stats.hidden) return; // paused while the stats are shown
      if (state === 'asking') {
        timeLeft -= dt;
        blanks.update(timeLeft);
        if (timeLeft <= 0) {
          timeLeft = 0;
          finish('timeout', `Time's up! It was ${current.a}.`);
        }
        showTime();
      } else if ((pause -= dt) <= 0) {
        next();
      }
    },
  };
}

function clock(d) {
  const p = (n, len = 2) => String(n).padStart(len, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}:${p(d.getMilliseconds(), 3)}`;
}
