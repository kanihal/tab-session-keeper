const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function feature(file) {
  const target = path.resolve(__dirname, "..", file);
  return fs.existsSync(target) ? require(target) : {};
}
const dates = feature("src/common/relativeDate.js");
const live = feature("src/common/liveSession.js");

test("relative dates follow calendar days, not elapsed 24-hour periods", () => {
  assert.equal(typeof dates.getRelativeDate, "function");
  const now = new Date(2026, 11, 12, 0, 5).getTime();
  assert.equal(dates.getRelativeDate(new Date(2026, 11, 12, 0, 1).getTime(), now, "en"), "today");
  assert.equal(
    dates.getRelativeDate(new Date(2026, 11, 11, 23, 59).getTime(), now, "en"),
    "yesterday"
  );
  assert.equal(dates.getRelativeDate(new Date(2026, 11, 10).getTime(), now, "en"), "2 days ago");
  assert.equal(dates.getRelativeDate(new Date(2026, 11, 5).getTime(), now, "en"), "1 week ago");
  assert.equal(dates.getRelativeDate(new Date(2026, 10, 12).getTime(), now, "en"), "1 month ago");
  assert.equal(dates.getRelativeDate(new Date(2025, 11, 12).getTime(), now, "en"), "1 year ago");
});

test("relative dates handle future dates, invalid dates, and localization", () => {
  assert.equal(typeof dates.getRelativeDate, "function");
  const now = new Date(2026, 11, 12).getTime();
  assert.equal(dates.getRelativeDate(new Date(2026, 11, 13).getTime(), now, "en"), "tomorrow");
  assert.equal(dates.getRelativeDate(new Date(2026, 11, 19).getTime(), now, "en"), "in 1 week");
  assert.equal(dates.getRelativeDate(NaN, now, "en"), "");
  assert.equal(dates.getRelativeDate(null, now, "en"), "");
  assert.equal(dates.getRelativeDate(now, now, "fr"), "aujourd’hui");
});

test("calendar differences survive daylight saving changes", () => {
  assert.equal(typeof dates.getRelativeDate, "function");
  const oldTZ = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    assert.equal(
      dates.getRelativeDate(
        new Date(2026, 2, 7, 23, 30).getTime(),
        new Date(2026, 2, 9, 0, 5).getTime(),
        "en"
      ),
      "2 days ago"
    );
    assert.equal(
      dates.getRelativeDate(
        new Date(2026, 9, 31, 23, 30).getTime(),
        new Date(2026, 10, 2, 0, 5).getTime(),
        "en"
      ),
      "2 days ago"
    );
  } finally {
    if (oldTZ === undefined) delete process.env.TZ;
    else process.env.TZ = oldTZ;
  }
});

test("live inventory counts all eligible windows and tabs without changing browser objects", () => {
  assert.equal(typeof live.buildLiveSession, "function");
  const windows = [
    {
      id: 10,
      title: "Work",
      tabs: [
        { id: 1, index: 1, url: "https://example.com", title: "Example" },
        { id: 2, index: 0, pendingUrl: "https://loading.test" }
      ]
    },
    { id: 20, incognito: true, tabs: [{ id: 3, incognito: true, url: "https://private.test" }] },
    { id: 30, tabs: [] },
    { id: 40, tabs: [{ id: 4, url: "https://other.test", active: true }] }
  ];
  const original = structuredClone(windows);
  const result = live.buildLiveSession(windows, {
    now: 1000,
    name: "Current session",
    includePrivate: false
  });
  assert.equal(result.windowsNumber, 2);
  assert.equal(result.tabsNumber, 3);
  assert.deepEqual(Object.keys(result.windows), ["10", "40"]);
  assert.equal(result.windows[10][2].url, "https://loading.test");
  assert.equal(result.windows[10][2].title, "https://loading.test");
  assert.equal(result.windowsInfo[10].tabs, undefined);
  assert.equal(result.isLive, true);
  assert.equal(live.buildLiveSession(windows, { includePrivate: true }).tabsNumber, 4);
  assert.deepEqual(windows, original);
});

test("live identity is stable and an empty inventory remains selectable", () => {
  assert.equal(typeof live.buildLiveSession, "function");
  const a = live.buildLiveSession([], { now: 1 });
  const b = live.buildLiveSession([], { now: 2 });
  assert.equal(a.id, b.id);
  assert.equal(a.id, live.LIVE_SESSION_ID);
  assert.equal(a.tabsNumber, 0);
  assert.equal(a.windowsNumber, 0);
  assert.equal(b.date, 2);
  assert.deepEqual(a.tag, []);
});
