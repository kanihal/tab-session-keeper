const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const file = path.resolve(__dirname, "../src/popup/actions/watchLiveSession.js");
const { watchLiveSession } = fs.existsSync(file) ? require(file) : {};
const pause = () => new Promise(resolve => setTimeout(resolve, 15));
function event() {
  const listeners = new Set();
  return {
    addListener: fn => listeners.add(fn),
    removeListener: fn => listeners.delete(fn),
    emit: () => [...listeners].forEach(fn => fn()),
    get size() {
      return listeners.size;
    }
  };
}
function fixture(sendMessage) {
  return {
    runtime: { sendMessage },
    tabs: {
      onCreated: event(),
      onUpdated: event(),
      onRemoved: event(),
      onAttached: event(),
      onDetached: event()
    },
    windows: { onRemoved: event() }
  };
}

test("event bursts refresh live data and teardown stops further updates", async () => {
  assert.equal(typeof watchLiveSession, "function");
  let version = 0;
  const values = [];
  const browser = fixture(async request => {
    assert.equal(request.message, "getLiveSession");
    return { id: "live", tabsNumber: ++version };
  });
  const observer = watchLiveSession(
    browser,
    { onSession: value => values.push(value.tabsNumber), onError: assert.fail },
    1
  );
  await pause();
  browser.tabs.onCreated.emit();
  browser.tabs.onUpdated.emit();
  browser.windows.onRemoved.emit();
  await pause();
  assert.deepEqual(values, [1, 2]);
  observer.dispose();
  browser.tabs.onCreated.emit();
  await pause();
  assert.deepEqual(values, [1, 2]);
  assert.equal(browser.tabs.onUpdated.size, 0);
});

test("an event during a request discards the stale response and refreshes once more", async () => {
  assert.equal(typeof watchLiveSession, "function");
  let complete;
  let calls = 0;
  const values = [];
  const browser = fixture(() =>
    ++calls === 1
      ? new Promise(resolve => (complete = resolve))
      : Promise.resolve({ tabsNumber: 2 })
  );
  const observer = watchLiveSession(
    browser,
    { onSession: value => values.push(value.tabsNumber), onError: assert.fail },
    1
  );
  browser.tabs.onDetached.emit();
  complete({ tabsNumber: 1 });
  await pause();
  assert.deepEqual(values, [2]);
  observer.dispose();
});

test("a failed refresh reports an error and a later refresh recovers", async () => {
  assert.equal(typeof watchLiveSession, "function");
  let fail = true;
  const values = [],
    errors = [];
  const browser = fixture(async () => {
    if (fail) throw Error("unavailable");
    return { tabsNumber: 4 };
  });
  const observer = watchLiveSession(
    browser,
    { onSession: x => values.push(x.tabsNumber), onError: e => errors.push(e.message) },
    1
  );
  await pause();
  fail = false;
  observer.refresh();
  await pause();
  assert.deepEqual(errors, ["unavailable"]);
  assert.deepEqual(values, [4]);
  observer.dispose();
});

test("a response after teardown cannot update the closed manager", async () => {
  assert.equal(typeof watchLiveSession, "function");
  let complete;
  const values = [];
  const browser = fixture(() => new Promise(resolve => (complete = resolve)));
  const observer = watchLiveSession(
    browser,
    { onSession: x => values.push(x), onError: assert.fail },
    1
  );
  observer.dispose();
  complete({ tabsNumber: 1 });
  await pause();
  assert.deepEqual(values, []);
});
