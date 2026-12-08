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
   * Short fragments ("Lindberg", "13", "Vikings!") are translated inside a
   * sentence, because on their own the model makes things up ("Lindberg
   * Ordförande"). Translations much longer than the original are dropped.
   */
  async function translateLine(text) {
    const words = text.trim().split(/\s+/);
    if (words.length <= 3 && !text.trim().endsWith('?')) { // "Is it true?" is a sentence already
      const core = text.trim().replace(/[.!?…]+$/, '');
      const end = text.trim().slice(core.length);
      const match = (await translate(`It is ${core}.`)).match(/^Det är (.+?)\.?$/);
      if (!match) return text; // names and numbers mostly read the same in Swedish
      const out = match[1];
      return (/^\p{Lu}/u.test(core) ? out[0].toUpperCase() + out.slice(1) : out) + end;
    }
    const out = await translate(text);
    return out.split(/\s+/).length > words.length * 2 + 3 ? '' : out;
  }

  function translate(text) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker.postMessage({ type: 'translate', id, text });
    });
  }
}
