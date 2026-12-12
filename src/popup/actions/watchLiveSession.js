// Owns only the listeners for an open manager; never writes session storage.
export const watchLiveSession = (browser, { onSession, onError }, delay = 200) => {
  let disposed = false;
  let inFlight = false;
  let revision = 0;
  let timer;
  const events = [
    browser.tabs?.onCreated,
    browser.tabs?.onRemoved,
    browser.tabs?.onUpdated,
    browser.tabs?.onMoved,
    browser.tabs?.onAttached,
    browser.tabs?.onDetached,
    browser.tabs?.onActivated,
    browser.windows?.onCreated,
    browser.windows?.onRemoved,
    browser.windows?.onFocusChanged
  ].filter(Boolean);

  const run = async () => {
    if (disposed || inFlight) return;
    clearTimeout(timer);
    const requestedRevision = revision;
    inFlight = true;
    try {
      const session = await browser.runtime.sendMessage({ message: "getLiveSession" });
      if (!session) throw new Error("Live session unavailable");
      if (!disposed && requestedRevision === revision) onSession(session);
    } catch (error) {
      if (!disposed && requestedRevision === revision) onError(error);
    } finally {
      inFlight = false;
      if (!disposed && requestedRevision !== revision) timer = setTimeout(run, delay);
    }
  };
  const refresh = () => {
    if (disposed) return;
    revision++;
    clearTimeout(timer);
    timer = setTimeout(run, delay);
  };
  events.forEach(event => event.addListener(refresh));
  run();
  return {
    refresh,
    dispose: () => {
      disposed = true;
      clearTimeout(timer);
      events.forEach(event => event.removeListener(refresh));
    }
  };
};
