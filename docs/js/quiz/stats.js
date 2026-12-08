/**
 * Records every finished question and sums it up. The history is saved in
 * localStorage, so all-time stats survive reloads.
 *
 * An entry: { at, topic, q, a, result: 'correct'|'skipped'|'timeout', seconds, tries, close, hints }
 *   seconds: time used on the question; tries: wrong guesses before the end;
 *   close: how many of those were one letter off;
 *   hints: letters of the answer shown before the end.
 */
const KEY = 'quiz:history:v1';
const MAX_ENTRIES = 2000;

export function createStats() {
  let history = load();
  let session = [];

  return {
    record(entry) {
      history.push(entry);
      session.push(entry);
      if (history.length > MAX_ENTRIES) history = history.slice(-MAX_ENTRIES);
      save(history);
    },
    reset() {
      history = [];
      session = [];
      save(history);
    },
    summary() {
      return { session: summarize(session), allTime: summarize(history), topics: byTopic(history) };
    },
  };
}

function summarize(list) {
  const correct = list.filter((e) => e.result === 'correct');
  const times = correct.map((e) => e.seconds);
  let run = 0;
  let bestStreak = 0;
  for (const e of list) {
    run = e.result === 'correct' ? run + 1 : 0;
    bestStreak = Math.max(bestStreak, run);
  }
  return {
    answered: list.length,
    correct: correct.length,
    skipped: list.filter((e) => e.result === 'skipped').length,
    timeout: list.filter((e) => e.result === 'timeout').length,
    wrongTries: list.reduce((n, e) => n + e.tries, 0),
    closeTries: list.reduce((n, e) => n + (e.close ?? 0), 0),
    hints: list.reduce((n, e) => n + (e.hints ?? 0), 0),
    accuracy: list.length ? correct.length / list.length : null,
    avgSeconds: times.length ? times.reduce((a, b) => a + b, 0) / times.length : null,
    fastest: times.length ? Math.min(...times) : null,
    streak: run,
    bestStreak,
  };
}

function byTopic(list) {
  const topics = new Map();
  for (const e of list) {
    const t = topics.get(e.topic) ?? { topic: e.topic, answered: 0, correct: 0 };
    t.answered++;
    if (e.result === 'correct') t.correct++;
    topics.set(e.topic, t);
  }
  return [...topics.values()].sort((a, b) => b.answered - a.answered);
}

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function save(history) {
  try { localStorage.setItem(KEY, JSON.stringify(history)); } catch { /* private mode or full */ }
}

/** Fills the stats panel with a session / all-time table and per-topic results. */
export function renderStats(container, { session, allTime, topics }) {
  const pct = (s) => (s.accuracy === null ? '–' : `${s.correct} of ${s.answered} (${Math.round(s.accuracy * 100)}%)`);
  const secs = (v) => (v === null ? '–' : `${v.toFixed(1)} s`);
  const rows = [
    ['Answered', session.answered, allTime.answered],
    ['Correct', pct(session), pct(allTime)],
    ['Skipped', session.skipped, allTime.skipped],
    ["Time's up", session.timeout, allTime.timeout],
    ['Wrong guesses', session.wrongTries, allTime.wrongTries],
    ['Close guesses (one letter off)', session.closeTries, allTime.closeTries],
    ['Letters revealed', session.hints, allTime.hints],
    ['Average time when correct', secs(session.avgSeconds), secs(allTime.avgSeconds)],
    ['Fastest correct answer', secs(session.fastest), secs(allTime.fastest)],
    ['Streak now', session.streak, allTime.streak],
    ['Best streak', session.bestStreak, allTime.bestStreak],
  ];

  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  for (const label of ['', 'This session', 'All time']) head.append(cell('th', label));
  const body = table.createTBody();
  for (const [label, a, b] of rows) {
    const row = body.insertRow();
    row.append(cell('th', label), cell('td', a), cell('td', b));
  }

  const topicList = document.createElement('p');
  topicList.className = 'stats-topics';
  topicList.textContent = topics.length
    ? `By topic (all time): ${topics.map((t) => `${t.topic} ${t.correct}/${t.answered}`).join(' · ')}`
    : 'No answers recorded yet.';

  container.replaceChildren(table, topicList);
}

function cell(tag, text) {
  const el = document.createElement(tag);
  el.textContent = String(text);
  if (tag === 'th') el.scope = 'row';
  return el;
}
