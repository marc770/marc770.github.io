import { createDeck, isCorrect } from './questions.js';
import { createSegmentDisplay } from './segments.js';

const QUESTION_TIME = 60; // seconds per question
const PAUSE_AFTER = { correct: 1.4, skipped: 2.2, timeout: 2.6 }; // seconds before the next question
const MAX_POSTS = 60; // older replies are removed (they have faded out by then)

/**
 * The quiz: one question at a time, 60 seconds each. Replies are posted to a
 * feed with a timestamp. Uses the overlay elements in index.html;
 * update(dt) runs 60 times a second.
 */
export function createQuiz({ questions }) {
  const $ = (id) => document.getElementById(id);
  const el = {
    timer: $('timer'), score: $('score'), questionBar: $('question-bar'),
    topic: $('topic'), question: $('question'), feed: $('feed'),
    form: $('answer-form'), input: $('answer'), skip: $('skip'),
  };
  const deck = createDeck(questions);
  const display = createSegmentDisplay(el.timer, 2);
  let current = null;
  let state = 'asking'; // 'asking' | 'reveal'
  let timeLeft = QUESTION_TIME;
  let pause = 0;
  let correct = 0;
  let asked = 0;

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state === 'reveal') return next(); // Enter skips the wait
    const guess = el.input.value.trim();
    if (!guess) return el.input.focus();
    el.input.value = '';
    if (isCorrect(guess, current)) {
      correct++;
      post(guess, 'right');
      finish('correct', `Correct! It's ${current.a}.`);
    } else {
      post(guess, 'wrong');
    }
  });
  el.skip.addEventListener('click', () => {
    if (state === 'asking') finish('skipped', `Skipped. It was ${current.a}.`);
    else next();
    el.input.focus({ preventScroll: true });
  });

  function next() {
    current = deck.next();
    state = 'asking';
    timeLeft = QUESTION_TIME;
    el.topic.textContent = current.topic;
    el.question.textContent = current.q;
    el.questionBar.classList.remove('done');
    el.input.readOnly = false; // readOnly, not disabled: keeps the phone keyboard open
    el.skip.textContent = 'Skip';
    el.input.focus({ preventScroll: true });
    showTime();
  }

  function finish(kind, message) {
    asked++;
    state = 'reveal';
    pause = PAUSE_AFTER[kind];
    el.input.readOnly = true;
    el.skip.textContent = 'Next';
    el.questionBar.classList.add('done');
    post(message, kind === 'correct' ? 'system right' : 'system');
    el.score.textContent = `Score ${correct}/${asked}`;
  }

  /** Adds a reply to the bottom of the feed, stamped hh:mm:ss:mmm. */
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
    if (kind === 'right' || kind === 'wrong') {
      const mark = document.createElement('span');
      mark.className = 'mark';
      mark.textContent = kind === 'right' ? '✓' : '✗';
      mark.setAttribute('aria-label', kind === 'right' ? 'correct' : 'wrong');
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
      if (state === 'asking') {
        timeLeft -= dt;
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
