const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const target = path.resolve(__dirname, "../src/common/autosaveRetention.js");
const retention = fs.existsSync(target) ? require(target) : {};
const snapshot = (id, day, hour = 12) => ({ id, date: new Date(2026, 11, day, hour).getTime() });
const removed = (sessions, totalLimit, dailyLimit) => {
  assert.equal(typeof retention.getSessionsOverLimit, "function");
  return retention
    .getSessionsOverLimit(sessions, { totalLimit, dailyLimit })
    .map(session => session.id);
};

test("daily retention keeps the newest snapshots independently for every calendar day", () => {
  const sessions = [
    snapshot("yesterday-old", 11, 8),
    snapshot("today-new", 12, 19),
    snapshot("yesterday-new", 11, 18),
    snapshot("today-old", 12, 8),
    snapshot("today-middle", 12, 12)
  ];
  const original = structuredClone(sessions);
  assert.deepEqual(removed(sessions, 100, 2), ["today-old"]);
  assert.deepEqual(sessions, original);
});

test("daily retention runs before the overall cap so older days can remain", () => {
  const sessions = [
    snapshot("today-1", 12, 20),
    snapshot("today-2", 12, 19),
    snapshot("today-3", 12, 18),
    snapshot("yesterday-1", 11, 20),
    snapshot("yesterday-2", 11, 19),
    snapshot("old-1", 10, 20),
    snapshot("old-2", 10, 19)
  ];
  assert.deepEqual(removed(sessions, "5", "2"), ["today-3", "old-2"]);
});

test("zero or a missing daily cap preserves the existing overall retention", () => {
  const sessions = [snapshot("old", 12, 8), snapshot("middle", 12, 12), snapshot("new", 12, 19)];
  assert.deepEqual(removed(sessions, 2, 0), ["old"]);
  assert.deepEqual(removed(sessions, 2, undefined), ["old"]);
  assert.deepEqual(removed(sessions, 10, "not a number"), []);
});

test("local midnight separates days even when UTC dates match", () => {
  const originalTZ = process.env.TZ;
  process.env.TZ = "Asia/Kolkata";
  try {
    assert.deepEqual(removed([snapshot("late", 11, 23), snapshot("early", 12, 0)], 10, 1), []);
  } finally {
    if (originalTZ === undefined) delete process.env.TZ;
    else process.env.TZ = originalTZ;
  }
});

test("day grouping handles a 25-hour daylight-saving day", () => {
  const originalTZ = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    const sessions = [
      { id: "morning", date: new Date(2026, 10, 1, 0, 5).getTime() },
      { id: "night", date: new Date(2026, 10, 1, 23, 55).getTime() }
    ];
    assert.deepEqual(removed(sessions, 10, 1), ["morning"]);
  } finally {
    if (originalTZ === undefined) delete process.env.TZ;
    else process.env.TZ = originalTZ;
  }
});

test("snapshots created within the same second retain the newest millisecond", () => {
  assert.deepEqual(
    removed(
      [
        { id: "older", date: 1001 },
        { id: "newer", date: 1009 }
      ],
      10,
      1
    ),
    ["older"]
  );
});

function loadModule(file, dependencies = {}) {
  const sourcePath = path.resolve(__dirname, file);
  const { code } = require("@babel/core").transformSync(fs.readFileSync(sourcePath, "utf8"), {
    filename: sourcePath,
    configFile: false,
    presets: [["@babel/preset-env", { targets: { node: "current" } }]]
  });
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(
    name => {
      if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
      return dependencies[name];
    },
    module,
    module.exports
  );
  return module.exports;
}

function autoSaveFixture(settings, initial, failSave = false) {
  let sessions = structuredClone(initial);
  const errors = [];
  const opened = [];
  const dependencies = {
    "webextension-polyfill": {
      i18n: { getMessage: key => key },
      windows: { getAll: async () => [] }
    },
    uuid: { v4: () => "fixture-id" },
    loglevel: {
      log() {},
      info() {},
      error(...args) {
        errors.push(args);
      }
    },
    "./open.js": { openSession: async session => opened.push(session) },
    "./track.js": { getTrackingInfo: async () => ({ isTracking: false }) },
    "./background.js": { init: async () => {} },
    "src/settings/settings": { getSettings: key => settings[key] },
    "../common/autosaveRetention": retention,
    "./save.js": {
      loadCurrentSession: async (name, tag) => ({
        ...snapshot("new-snapshot", 12, 21),
        name,
        tag,
        windows: { 1: { 1: { id: 1, url: "https://new.example/" } } }
      }),
      saveSession: async session => {
        if (failSave) throw new Error("Save failed");
        sessions = sessions.filter(item => item.id !== session.id);
        sessions.push(structuredClone(session));
      },
      removeSession: async id => {
        await new Promise(resolve => setTimeout(resolve, 2));
        sessions = sessions.filter(session => session.id !== id);
      }
    }
  };
  dependencies["./tag.js"] = loadModule("../src/background/tag.js", {
    ...dependencies,
    moment: require("moment"),
    "./sessions.js": {
      getAll: async () => structuredClone(sessions),
      get: async id => structuredClone(sessions.find(session => session.id === id))
    }
  });
  return {
    api: loadModule("../src/background/autoSave.js", dependencies),
    errors,
    opened,
    get sessions() {
      return sessions;
    }
  };
}

test("periodic autosave awaits daily cleanup and leaves other session categories intact", async () => {
  const fixture = autoSaveFixture(
    { autoSaveLimit: 100, autoSaveDailyLimit: "2", useTabTitleforAutoSave: false },
    [
      { ...snapshot("old-periodic", 12, 8), tag: ["regular"], windows: {} },
      { ...snapshot("recent-periodic", 12, 18), tag: ["regular"], windows: {} },
      { ...snapshot("manual", 12), tag: [], windows: {} },
      { ...snapshot("closed-window", 12), tag: ["winClose"], windows: {} },
      { ...snapshot("browser-exit", 12), tag: ["browserExit"], windows: {} }
    ]
  );
  await fixture.api.autoSaveRegular();
  assert.deepEqual(fixture.errors, []);
  assert.deepEqual(fixture.sessions.map(session => session.id).sort(), [
    "browser-exit",
    "closed-window",
    "manual",
    "new-snapshot",
    "recent-periodic"
  ]);
});

test("a failed periodic save never prunes the existing history", async () => {
  const initial = [{ ...snapshot("existing", 12, 8), tag: ["regular"], windows: {} }];
  const fixture = autoSaveFixture({ autoSaveLimit: 10, autoSaveDailyLimit: 1 }, initial, true);
  await fixture.api.autoSaveRegular();
  assert.deepEqual(fixture.sessions, initial);
  assert.equal(fixture.errors.length, 1);
});

const defaultSettings = () =>
  loadModule("../src/settings/defaultSettings.js", {
    "webextension-polyfill": {},
    "browser-info": () => ({ name: "Chrome" }),
    "../options/components/CompressAllSessionsForm": {},
    "../common/tabGroups": {}
  });
const temp = {
  ...snapshot("temp", 28),
  tag: ["temp"],
  windows: { 7: { 1: { id: 1, active: true } } },
  windowsInfo: { 7: {} }
};

for (const [tag, limitId, run] of [
  ["winClose", "autoSaveWhenCloseLimit", api => api.autoSaveWhenWindowClose(7)],
  ["browserExit", "autoSaveWhenExitBrowserLimit", api => api.autoSaveWhenExitBrowser()]
])
  test(`${tag} sessions are all kept by default and a chosen limit still applies`, async () => {
    const limit = defaultSettings()
      .default.flatMap(category => category.elements.flatMap(option => option.childElements || []))
      .find(option => option.id === limitId).default;
    const history = Array.from({ length: 30 }, (_, i) => ({
      ...snapshot(`${tag}-${i}`, i - 30),
      tag: [tag],
      windows: {}
    }));
    for (const [value, expected] of [
      [limit, 31],
      ["5", 5]
    ]) {
      const fixture = autoSaveFixture(
        {
          ifAutoSaveWhenClose: true,
          autoSaveWhenCloseMinTabs: 1,
          ifAutoSaveWhenExitBrowser: true,
          [limitId]: value
        },
        [temp, ...history]
      );
      await run(fixture.api);
      await new Promise(resolve => setTimeout(resolve, 150));
      const kept = fixture.sessions.filter(session => session.tag.includes(tag));
      assert.equal(kept.length, expected);
      assert.ok(kept.some(session => session.id === "fixture-id"));
    }
  });

test("existing installs move off the old default of 10 but keep a limit the user typed", async () => {
  const stored = async Settings => {
    const store = { Settings };
    const { initSettings } = loadModule("../src/settings/settings.js", {
      "webextension-polyfill": {
        storage: {
          local: {
            get: async () => structuredClone(store),
            set: async next => Object.assign(store, next)
          }
        }
      },
      loglevel: { log() {}, info() {} },
      "./defaultSettings": defaultSettings()
    });
    await initSettings();
    return [store.Settings.autoSaveWhenCloseLimit, store.Settings.autoSaveWhenExitBrowserLimit];
  };
  const old = { autoSaveWhenCloseLimit: 10, autoSaveWhenExitBrowserLimit: 10 };
  assert.deepEqual(await stored(old), [999999, 999999]);
  assert.deepEqual(await stored({ ...old, autoSaveWhenCloseLimit: "10" }), ["10", 999999]);
  assert.deepEqual(await stored(undefined), [999999, 999999]);
});

const allEvents = {
  ifAutoSaveWhenClose: true,
  autoSaveWhenCloseMinTabs: 1,
  autoSaveWhenCloseLimit: 999999,
  ifAutoSaveWhenExitBrowser: true,
  autoSaveWhenExitBrowserLimit: 999999,
  autoSaveLimit: 10,
  autoSaveDailyLimit: 0
};
// Window ids, tab ids and tab order differ between saves of the same tabs
const windowsOf = (seed, ...urls) => ({
  [seed]: Object.fromEntries(
    urls.map((url, i) => [seed * 10 + i, { id: seed * 10 + i, url, active: i === 0 }])
  )
});
const saved = (id, day, tag, windows) => ({ ...snapshot(id, day), name: id, tag, windows });
const live = saved("temp", 20, ["temp"], windowsOf(7, "https://a.test/", "https://b.test/"));
live.windowsInfo = { 7: {} };
const same = windowsOf(3, "https://b.test/", "https://a.test/");
const listed = fixture =>
  fixture.sessions
    .filter(session => !session.tag.includes("temp"))
    .map(session => [session.id, ...session.tag]);

test("a browser exit that repeats the closed window is not saved but can still be restored", async () => {
  const fixture = autoSaveFixture(allEvents, [
    saved("older-exit", 10, ["browserExit"], windowsOf(1, "https://old.test/")),
    saved("closed", 21, ["winClose"], same),
    live
  ]);
  const last = await fixture.api.autoSaveWhenExitBrowser();
  assert.deepEqual(listed(fixture), [
    ["older-exit", "browserExit"],
    ["closed", "winClose"]
  ]);
  await fixture.api.openLastSession(last);
  assert.deepEqual(fixture.opened[0].windows, live.windows);
  // Without a snapshot of the last run, the newest saved exit is restored as before
  await fixture.api.openLastSession(undefined);
  assert.equal(fixture.opened[1].id, "older-exit");
});

test("closing a window turns an identical regular save into a lasting one", async () => {
  const fixture = autoSaveFixture(allEvents, [
    saved("periodic", 19, ["regular", "Mine"], same),
    live
  ]);
  await fixture.api.autoSaveWhenWindowClose(7);
  assert.deepEqual(listed(fixture), [["periodic", "winClose", "Mine"]]);
  const [entry] = fixture.sessions.filter(session => session.id === "periodic");
  assert.equal(entry.name, "periodic");
  assert.ok(entry.date > snapshot("", 19).date, "it moves to the time the window closed");
});

test("autosaves compare with the previous session of any lasting kind", async () => {
  const run = async (tag, windows) => {
    const fixture = autoSaveFixture(allEvents, [saved("previous", 21, tag, windows), live]);
    await fixture.api.autoSaveWhenWindowClose(7);
    return listed(fixture).length;
  };
  assert.equal(await run(["winClose"], same), 1);
  assert.equal(await run([], same), 1, "a manual save counts");
  assert.equal(
    await run(["_tracking"], same),
    2,
    "a tracked session keeps changing, so it does not"
  );
  assert.equal(await run(["winClose"], windowsOf(3, "https://a.test/")), 2);
  assert.equal(
    await run(["winClose"], windowsOf(3, "https://a.test/", "https://b.test/", "https://b.test/")),
    2
  );
});

test("a regular save is skipped when the closed window before it had the same tabs", async () => {
  const fixture = autoSaveFixture(allEvents, [
    saved("closed", 11, ["winClose"], windowsOf(5, "https://new.example/"))
  ]);
  await fixture.api.autoSaveRegular();
  assert.deepEqual(fixture.errors, []);
  assert.deepEqual(listed(fixture), [["closed", "winClose"]]);
});
