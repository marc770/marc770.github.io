/**
 * English → Swedish for the NPCs' model-written lines (see npc.js). The quiz
 * itself is translated by hand (data/questions.json, i18n.js), because its
 * answers must match the blanks exactly.
 *
 * It uses Transformers.js (Apache-2.0) with Helsinki-NLP's opus-mt-en-sv
 * (Apache-2.0), a small translation model: about 105 MB, downloaded once and
 * then kept by the browser. It runs on WebAssembly in a Web Worker, so it
 * needs no WebGPU and doesn't slow down the quiz.
 */
export const TRANSLATOR_MODEL = 'Xenova/opus-mt-en-sv';
export const TRANSLATOR_MB = 105; // download size, for the loading screen

/**
 * Loads the translator. onProgress gets a number from 0 to 1; aborting the
 * signal stops the load. Resolves to translate(text) → Promise<string>; an
 * empty string means "no good translation", and the caller should use
 * something else.
 */
export function loadTranslator(onProgress = () => {}, signal) {
  const worker = new Worker(new URL('./translate-worker.js', import.meta.url), { type: 'module' });
  const waiting = new Map();
  let nextId = 0;
  return new Promise((resolve, reject) => {
    const stop = () => { worker.terminate(); reject(signal.reason); };
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop, { once: true });
    const fail = (error) => { signal?.removeEventListener('abort', stop); worker.terminate(); reject(error); };
    worker.onerror = (event) => fail(new Error(event.message || 'the translator could not start'));
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') onProgress(data.progress);
      else if (data.type === 'error') fail(new Error(data.message));
      else if (data.type === 'ready') { signal?.removeEventListener('abort', stop); resolve(translateLine); }
      else if (data.type === 'result') {
        const job = waiting.get(data.id);
        waiting.delete(data.id);
        if (data.error) job?.reject(new Error(data.error));
        else job?.resolve(data.text);
      }
    };
    worker.postMessage({ type: 'load', model: TRANSLATOR_MODEL });
  });

  /**
   * Translates a line sentence by sentence, because the model tends to drop
   * short sentences from a longer line ("Venus. Easy." → "Venus.").
   * Translations much longer than the original are dropped (an empty
   * string), and so is the whole line if any sentence fails.
   */
  async function translateLine(text) {
    const out = [];
    for (const sentence of text.trim().split(/(?<=[.!?…])\s+/)) {
      const translated = await translateSentence(sentence);
      if (!translated) return '';
      out.push(translated);
    }
    return out.join(' ').replace(/(\d)\s?%/g, '$1 %'); // "2 %" the Swedish way
  }

  async function translateSentence(sentence) {
    const core = sentence.replace(/[.!?…]+$/, '');
    const end = sentence.slice(core.length);
    const known = PHRASES[core.toLowerCase()];
    if (known) return sameCase(core, known) + end;
    // "Confidence: 12%", "Fun fact: …": the label from PHRASES, the rest translated
    const labelled = core.match(/^([A-Za-z][A-Za-z ]{0,15}):\s+(.+)$/);
    if (labelled && PHRASES[labelled[1].toLowerCase()]) {
      const rest = await translateSentence(labelled[2] + end);
      return rest && `${sameCase(labelled[1], PHRASES[labelled[1].toLowerCase()])}: ${sameCase(labelled[2], rest)}`;
    }
    // "Hmm, is it pollen?": the model drops the "Hmm"
    const lead = core.match(/^([A-Za-z-]+)[,!]\s+(.+)$/);
    if (lead && PHRASES[lead[1].toLowerCase()]) {
      const rest = await translateSentence(lead[2] + end);
      return rest && `${sameCase(lead[1], PHRASES[lead[1].toLowerCase()])}, ${sameCase(lead[2], rest)}`;
    }
    const words = core.split(/\s+/).length;
    if (words <= 2 || (words === 3 && !end.includes('?'))) return translateFragment(core, end);
    // "?!" and "…" confuse the model: translate with a plain "?" or "." and put them back
    const plain = end.includes('?') ? '?' : end.includes('!') ? '!' : '.';
    const out = (await translate(core + plain)).replace(/^[-–—]\s*/, '').trim();
    if (!out || out.split(/\s+/).length > words * 2 + 3) return '';
    return out.replace(/[.!?…]+$/, '') + end;
  }

  /**
   * Short fragments ("Lindberg", "Red?", "A bear") are translated inside a
   * sentence, because on their own the model makes things up ("Lindberg
   * Ordförande", "Sushi? Jag är inte här."). A capitalized word that comes
   * back untranslated is tried once more in lower case ("Bees" → "bin"),
   * unless that only garbles it, as for names ("Michelangelo" → "michellelo").
   */
  async function translateFragment(core, end) {
    const inSentence = async (words) => (await translate(`It is ${words}.`)).match(/^Det är (.+?)\.?$/)?.[1];
    let out = await inSentence(core);
    if (!out) return core + end; // names and numbers mostly read the same in Swedish
    if (out.toLowerCase() === core.toLowerCase() && core !== core.toLowerCase()) {
      const lower = await inSentence(core.toLowerCase());
      if (lower && distance(lower.toLowerCase(), core.toLowerCase()) > core.length / 2) out = lower;
    }
    return sameCase(core, out) + end;
  }

  function translate(text) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker.postMessage({ type: 'translate', id, text });
    });
  }
}

/**
 * The NPCs' catchphrases and labels, which the model translates badly or not
 * at all ("Confidence" → "Förtroende", "Beep" stays "Beep").
 */
const PHRASES = {
  easy: 'lätt', obviously: 'självklart', clearly: 'uppenbarligen', definitely: 'definitivt',
  'simple enough': 'enkelt nog', 'trust me': 'lita på mig', 'next question': 'nästa fråga',
  'too easy': 'för lätt', sure: 'säkert', probably: 'kanske',
  beep: 'pip', 'beep boop': 'pip pip', boop: 'pip', computing: 'beräknar', 'computing…': 'beräknar…',
  answer: 'svar', confidence: 'säkerhet', 'fun fact': 'kul fakta',
  hmm: 'hmm', ooh: 'åh', oh: 'åh', ah: 'ah', aha: 'aha', wait: 'vänta', well: 'tja', 'uh-oh': 'oj', oops: 'hoppsan',
  'oh no': 'åh nej', yes: 'ja', no: 'nej',
};

/** `out` with a capital first letter if `like` has one, else a small one. */
function sameCase(like, out) {
  const first = /^\p{Lu}/u.test(like) ? out[0].toUpperCase() : out[0].toLowerCase();
  return first + out.slice(1);
}

/** Levenshtein distance. */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}
