import { analyze } from './engine.mjs';

// One analysis per message. The main thread cancels by terminating this worker,
// so no stale reply can survive a newer request.
self.onmessage = ({ data }) => {
  const { id, input } = data ?? {};
  if (!Number.isInteger(id) || !input) return;
  try {
    self.postMessage({ id, ok: true, result: analyze(input) });
  } catch (error) {
    self.postMessage({ id, ok: false, error: String(error?.message ?? error) });
  }
};
