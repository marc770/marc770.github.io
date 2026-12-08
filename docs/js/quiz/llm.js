/**
 * A small language model in the browser, for the NPCs' lines. It uses WebLLM
 * (Apache-2.0, https://webllm.mlc.ai/), loaded from a CDN only when asked
 * for (/llm in the answer box, or ?llm in the address), and it runs in a
 * Web Worker so the quiz stays smooth. It needs WebGPU.
 *
 * The default model is Qwen2.5 0.5B Instruct (Apache-2.0): about 290 MB to
 * download once, then cached by the browser. ?llm=<model id> picks another
 * model from WebLLM's list, for example SmolLM2-360M-Instruct-q4f16_1-MLC
 * or Llama-3.2-1B-Instruct-q4f16_1-MLC.
 */
export const WEBLLM_URL = 'https://esm.run/@mlc-ai/web-llm@0.2.89'; // also in llm-worker.js
export const DEFAULT_MODEL = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';

/** Model ids that end in q4f16_1-MLC need the GPU's shader-f16 feature; use q4f32_1 without it. */
export async function pickModel(wanted = DEFAULT_MODEL) {
  if (!navigator.gpu) throw new Error('this browser has no WebGPU');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('no WebGPU adapter (graphics card) available');
  return adapter.features.has('shader-f16') ? wanted : wanted.replace('q4f16_1', 'q4f32_1');
}

/**
 * Loads the model. onProgress gets a number from 0 to 1 and WebLLM's text.
 * Resolves to { model, chat(messages, options) → Promise<string> }; chats
 * run one at a time.
 */
export async function loadLlm(model, onProgress = () => {}) {
  const { CreateWebWorkerMLCEngine } = await import(WEBLLM_URL);
  const worker = new Worker(new URL('./llm-worker.js', import.meta.url), { type: 'module' });
  const engine = await CreateWebWorkerMLCEngine(worker, model, {
    initProgressCallback: (report) => onProgress(report?.progress ?? 0, report?.text ?? ''),
  });
  let queue = Promise.resolve();
  return {
    model,
    chat(messages, options = {}) {
      const run = queue.then(() => engine.chat.completions.create({ messages, ...options }));
      queue = run.catch(() => {});
      return run.then((reply) => reply.choices?.[0]?.message?.content ?? '');
    },
  };
}
