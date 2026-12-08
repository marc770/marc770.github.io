// Runs the English → Swedish translation model off the main thread (see translate.js).
import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

let translator = null;
const files = new Map(); // file → { loaded, total }, for one overall progress number

self.onmessage = async ({ data }) => {
  if (data.type === 'load') {
    try {
      translator = await pipeline('translation', data.model, {
        dtype: 'q8', // the 8-bit files: about 105 MB in all
        progress_callback: (event) => {
          if (event.status !== 'progress' || !event.total) return;
          files.set(event.file, { loaded: event.loaded, total: event.total });
          let loaded = 0;
          let total = 0;
          for (const f of files.values()) { loaded += f.loaded; total += f.total; }
          self.postMessage({ type: 'progress', progress: total ? loaded / total : 0 });
        },
      });
      self.postMessage({ type: 'ready' });
    } catch (error) {
      self.postMessage({ type: 'error', message: error?.message ?? String(error) });
    }
  } else if (data.type === 'translate') {
    try {
      const [result] = await translator(data.text);
      self.postMessage({ type: 'result', id: data.id, text: result?.translation_text ?? '' });
    } catch (error) {
      self.postMessage({ type: 'result', id: data.id, error: error?.message ?? String(error) });
    }
  }
};
