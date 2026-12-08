import { createDeck, isCorrect } from './questions.js';

const QUESTION_TIME = 60; // seconds per question
const PAUSE_AFTER = { correct: 1.4, skipped: 2.2, timeout: 2.6 }; // seconds before the next question

/**
 * The quiz: one question at a time, 60 seconds each. Uses the overlay
 * elements in index.html; update(dt) runs 60 times a second.
 */
export function createQuiz({ questions }) {
  const $ = (id) => document.getElementById(id);
  const el = {
    bar: $('timer-bar'), seconds: $('timer-seconds'), score: $('score'),
    topic: $('topic'), question: $('question'), form: $('answer-form'),
    input: $('answer'), skip: $('skip'), feedback: $('feedback'), card: $('card'),
  };
  const deck = createDeck(questions);
  let current = null;
  let state = 'asking'; // 'asking' | 'reveal'
  let timeLeft = QUESTION_TIME;
  let pause = 0;
  let correct = 0;
  let asked = 0;

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state === 'reveal') return next(); // Enter skips the wait
    const guess = el.input.value;
    if (!guess.trim()) return el.input.focus();
    if (isCorrect(guess, current)) {
      correct++;
      finish('correct', `Correct! It's ${current.a}.`);
    } else {
      say('wrong', 'Not quite. Try again.');
      el.card.classList.remove('shake');
      void el.card.offsetWidth; // restart the animation
      el.card.classList.add('shake');
      el.input.select();
    }
  });
  el.skip.addEventListener('click', () => {
    if (state === 'asking') finish('skipped', `The answer was ${current.a}.`);
    else next();
    el.input.focus({ preventScroll: true });
  });

  function next() {
    current = deck.next();
    state = 'asking';
    timeLeft = QUESTION_TIME;
    el.topic.textContent = current.topic;
    el.question.textContent = current.q;
    el.input.value = '';
    el.input.readOnly = false; // readOnly, not disabled: keeps the phone keyboard open
    el.skip.textContent = 'Skip';
    say('', '');
    el.input.focus({ preventScroll: true });
    showTime();
  }

  function finish(kind, message) {
    asked++;
    state = 'reveal';
    pause = PAUSE_AFTER[kind];
    el.input.readOnly = true;
    el.skip.textContent = 'Next';
    say(kind === 'correct' ? 'right' : 'reveal', message);
    el.score.textContent = `Score ${correct}/${asked}`;
  }

  function say(kind, message) {
    el.feedback.className = `feedback ${kind}`;
    el.feedback.textContent = message;
  }

  let shownSeconds = -1;
  function showTime() {
    el.bar.style.transform = `scaleX(${Math.max(0, timeLeft / QUESTION_TIME)})`;
    const s = Math.ceil(Math.max(0, timeLeft));
    if (s !== shownSeconds) {
      shownSeconds = s;
      el.seconds.textContent = s;
      el.bar.closest('.timer').classList.toggle('low', s <= 10);
    }
  }

  next();

  return {
    update(dt) {
      if (state === 'asking') {
        timeLeft -= dt;
        if (timeLeft <= 0) finish('timeout', `Time's up! The answer was ${current.a}.`);
        showTime();
      } else if ((pause -= dt) <= 0) {
        next();
      }
    },
  };
}
