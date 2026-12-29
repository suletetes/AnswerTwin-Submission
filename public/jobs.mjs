// Latest-only job guard: stale results can never replace newer evidence.
export class LatestGuard {
  #latest = 0;
  begin() {
    return ++this.#latest;
  }
  isCurrent(id) {
    return id === this.#latest;
  }
  accept(id, value) {
    return this.isCurrent(id)
      ? { accepted: true, value }
      : { accepted: false, value };
  }
  cancel() {
    return ++this.#latest;
  }
}

// Runs one job at a time with a hard timeout. `start` receives (input, settle)
// and returns an optional cancel function. Timers and starter are injectable
// so the guard can be tested without a browser or real waiting.
export function createLatestRunner({
  start,
  timeoutMs = 5000,
  onResult = () => {},
  onTimeout = () => {},
  onError = () => {},
  timer = setTimeout,
  clearTimer = clearTimeout,
  now = () => performance.now(),
} = {}) {
  const guard = new LatestGuard();
  let cancelTimer = null;
  let cancelRun = null;

  function stop() {
    if (cancelTimer) {
      clearTimer(cancelTimer);
      cancelTimer = null;
    }
    if (cancelRun) {
      cancelRun();
      cancelRun = null;
    }
  }

  function cancel() {
    guard.cancel();
    stop();
  }

  function run(input) {
    const id = guard.begin();
    stop();
    const deadline = now() + timeoutMs;
    let settled = false;
    let stopThis = null;
    const myTimer = timer(() => settle({ timeout: true }), timeoutMs);
    cancelTimer = myTimer;
    function settle(outcome) {
      if (settled) return;
      settled = true;
      clearTimer(myTimer);
      if (cancelTimer === myTimer) cancelTimer = null;
      if (cancelRun === stopThis) cancelRun = null;
      if (!guard.isCurrent(id)) return; // stale: a newer run owns the UI
      if (outcome.timeout || now() >= deadline) {
        guard.cancel();
        stopThis?.();
        onTimeout(id);
      } else if (outcome.error) onError(outcome.error, id);
      else onResult(outcome.value, id);
    }
    stopThis = start(input, settle, id) ?? null;
    if (!settled) cancelRun = stopThis;
    return id;
  }

  return { run, cancel, isCurrent: (id) => guard.isCurrent(id) };
}
