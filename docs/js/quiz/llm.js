/**
 * A small language model in the browser, for the NPCs' lines. It uses WebLLM
 * (Apache-2.0, https://webllm.mlc.ai/), loaded from a CDN, and it runs in a
 * Web Worker so the quiz stays smooth. It needs WebGPU.
 *
 * Computers get Gemma 4 E2B (Apache-2.0): about 2.8 GB to download once,
 * then cached by the browser, and about 3.4 GB of graphics memory. It writes
 * good Swedish, so it needs no translator. If it does not load, or the
 * computer has less than 8 GB of memory, Qwen3 1.7B (Apache-2.0, about 1 GB),
 * which writes English for the translator. Phones and tablets get Qwen3 0.6B
 * (about 350 MB). ?llm=<model id> or /llm <model id> picks another model
 * from WebLLM's list.
 */
export const WEBLLM_URL = 'https://esm.run/@mlc-ai/web-llm@0.2.89'; // also in llm-worker.js
export const BIG_MODEL = 'gemma-4-E2B-it-q4f16_1-MLC';
export const DEFAULT_MODEL = 'Qwen3-1.7B-q4f16_1-MLC';
export const SMALL_MODEL = 'Qwen3-0.6B-q4f16_1-MLC';

/**
 * Names and download sizes (MB) for the loading screen, and the languages a
 * model writes well (English only if not given): in the others, the NPCs'
 * lines go through the translator (translate.js).
 */
const MODELS = {
  'gemma-4-E2B-it': { name: 'Gemma 4 E2B', mb: 2831, languages: ['en', 'sv'] },
  'Qwen3-1.7B': { name: 'Qwen3 1.7B', mb: 984 },
  'Qwen3-0.6B': { name: 'Qwen3 0.6B', mb: 352 },
  'Qwen3.5-4B': { name: 'Qwen3.5 4B', mb: 2390 },
  'Qwen3.5-2B': { name: 'Qwen3.5 2B', mb: 1083 },
  'Qwen3.5-0.8B': { name: 'Qwen3.5 0.8B', mb: 447 },
  'Qwen2.5-1.5B-Instruct': { name: 'Qwen2.5 1.5B', mb: 880 },
  'Qwen2.5-0.5B-Instruct': { name: 'Qwen2.5 0.5B', mb: 290 },
};

/**
 * The models to try on this device, best first: the small one on touch
 * screens (phones, tablets); on computers the big one when the computer has
 * 8 GB of memory or more (navigator.deviceMemory, Chrome and Edge only;
 * other browsers are assumed to have it), then the default one.
 */
export function modelChoices() {
  if (matchMedia('(pointer: coarse)').matches) return [SMALL_MODEL];
  const big = (navigator.deviceMemory ?? 8) >= 8;
  return big ? [BIG_MODEL, DEFAULT_MODEL, SMALL_MODEL] : [DEFAULT_MODEL, SMALL_MODEL];
}

/** { name, mb, languages } for a model id; mb is null when the size is not known. */
export function modelInfo(model) {
  const id = model.replace(/-q\d\w+-MLC.*$/, '');
  return { name: id, mb: null, languages: ['en'], ...MODELS[id] };
}

/** True if the model writes Swedish well enough to need no translator. */
export function writesSwedish(model) {
  return modelInfo(model).languages.includes('sv');
}

/**
 * Whether the model fits in the browser's storage: true when it is cached
 * already, or when the free space is at least its size plus extraMb. Chrome
 * gives a site a large share of the disk, but some browsers give only 1 GB.
 */
export async function fitsInStorage(model, extraMb = 0) {
  const { mb } = modelInfo(model);
  if (!mb || !navigator.storage?.estimate) return true; // not known: try it
  const { hasModelInCache } = await import(WEBLLM_URL);
  if (await hasModelInCache(model).catch(() => false)) return true;
  const { quota = Infinity, usage = 0 } = await navigator.storage.estimate();
  return quota - usage >= (mb + extraMb) * 1.05e6;
}

/** Model ids that end in q4f16_1-MLC need the GPU's shader-f16 feature; use q4f32_1 without it. */
export async function pickModel(wanted = modelChoices()[0]) {
  if (!navigator.gpu) throw new Error('this browser has no WebGPU');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('no WebGPU adapter (graphics card) available');
  return adapter.features.has('shader-f16') ? wanted : wanted.replace('q4f16_1', 'q4f32_1');
}

/**
 * Loads the model. onProgress gets { progress, downloading }: progress goes
 * from 0 to 1 over the whole load, downloading is true while files come from
 * the network (not on later visits). Aborting the signal stops the load.
 * Resolves to { model, languages, chat(messages, options) → Promise<string>,
 * unload() }; languages: the ones it writes well. Chats run one at a time. unload() frees the graphics memory; chats still
 * waiting then fail.
 */
export async function loadLlm(model, onProgress = () => {}, signal) {
  const { CreateWebWorkerMLCEngine } = await import(WEBLLM_URL);
  signal?.throwIfAborted();
  const worker = new Worker(new URL('./llm-worker.js', import.meta.url), { type: 'module' });
  let stop;
  const stopped = new Promise((_, reject) => { stop = () => reject(signal.reason); });
  // WebLLM reports three steps, each from 0 to 1: downloading the weights
  // (first visit only), moving them to the GPU, and compiling GPU shaders.
  // Turn them into one number that only goes up.
  let downloaded = false;
  let last = 0;
  const report = ({ progress = 0, text = '' } = {}) => {
    let overall = null;
    if (text.startsWith('Fetching param cache')) { downloaded = true; overall = 0.9 * progress; }
    else if (text.startsWith('Loading model from cache')) overall = downloaded ? 0.9 + 0.05 * progress : 0.5 * progress;
    else if (text.startsWith('Loading GPU shader')) overall = downloaded ? 0.95 + 0.05 * progress : 0.5 + 0.5 * progress;
    else if (text.startsWith('Finish loading')) overall = 1;
    if (overall === null || overall < last) return;
    last = overall;
    onProgress({ progress: overall, downloading: text.startsWith('Fetching') });
  };
  signal?.addEventListener('abort', stop, { once: true });
  let engine;
  try {
    engine = await Promise.race([CreateWebWorkerMLCEngine(worker, model, { initProgressCallback: report }), stopped]);
  } catch (error) {
    worker.terminate(); // stops the download; files already fetched stay cached
    throw error;
  } finally {
    signal?.removeEventListener('abort', stop);
  }
  // Qwen3, Qwen3.5, SmolLM3 and MiniCPM5 "think" out loud in <think> tags before
  // answering unless told not to (a WebLLM-only option). Gemma 4 does not by default.
  const extra = /^(Qwen3|SmolLM3|MiniCPM5)/i.test(model) ? { extra_body: { enable_thinking: false } } : {};
  let queue = Promise.resolve();
  let unload;
  const unloaded = new Promise((_, reject) => { unload = () => reject(new Error('the model was unloaded')); });
  unloaded.catch(() => {});
  return {
    model,
    languages: modelInfo(model).languages,
    unload() {
      unload();
      worker.terminate();
    },
    chat(messages, options = {}) {
      const run = queue.then(() => Promise.race([engine.chat.completions.create({ messages, ...extra, ...options }), unloaded]));
      queue = run.catch(() => {});
      return run.then((reply) => (reply.choices?.[0]?.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim());
    },
  };
}
