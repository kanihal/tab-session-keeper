const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const Module = require("node:module");
const { JSDOM } = require("jsdom");
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: "http://localhost/popup/index.html#inTab",
  pretendToBeVisual: true
});
for (const key of [
  "window",
  "document",
  "navigator",
  "location",
  "HTMLElement",
  "Event",
  "MouseEvent",
  "KeyboardEvent",
  "FileReader",
  "File",
  "Image",
  "HTMLImageElement",
  "HTMLCanvasElement"
])
  Object.defineProperty(global, key, { configurable: true, value: dom.window[key] });
global.requestAnimationFrame = callback => setTimeout(callback, 0);
global.cancelAnimationFrame = clearTimeout;
global.self = dom.window;
global.MessageChannel = undefined;
dom.window.HTMLElement.prototype.scrollTo = function (x, y) {
  this.scrollTop = y;
};
const React = require("react");
const ReactDOM = require("react-dom");
const { act } = require("react-dom/test-utils");
const rootDir = path.resolve(__dirname, "..");
const originalJs = require.extensions[".js"];
require.extensions[".js"] = (module, filename) => {
  if (
    filename.startsWith(path.join(rootDir, "src")) ||
    filename.startsWith(path.join(__dirname, "fixtures"))
  ) {
    const { code } = require("@babel/core").transformSync(fs.readFileSync(filename, "utf8"), {
      filename,
      configFile: false,
      presets: [["@babel/preset-env", { targets: { node: "current" } }], "@babel/preset-react"],
      plugins: ["@babel/plugin-transform-class-properties"]
    });
    module._compile(code, filename);
  } else originalJs(module, filename);
};
require.extensions[".scss"] = module => {
  module.exports = {};
};
require.extensions[".svg"] = module => {
  module.exports = () => React.createElement("svg");
};
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return resolveFilename.call(
    this,
    request.startsWith("src/") ? path.join(rootDir, request) : request,
    ...rest
  );
};
let browser;
const load = Module._load;
Module._load = function (request, ...rest) {
  return request === "webextension-polyfill" ? browser : load.call(this, request, ...rest);
};
browser = require("./fixtures/browser.js").default;
const PopupPage = require("../src/popup/components/PopupPage.js").default;
const root = document.getElementById("root");
let app;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const click = element => {
  assert.ok(element, "control exists");
  element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
};
const fill = (element, value) => {
  Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(
    element,
    value
  );
  element.dispatchEvent(new Event("input", { bubbles: true }));
};
beforeEach(async () => {
  browser.preview.reset();
  Math.random = () => 0.5;
  await act(async () => {
    app = ReactDOM.render(React.createElement(PopupPage), root);
    await pause(30);
  });
});
afterEach(async () => {
  await act(async () => {
    ReactDOM.unmountComponentAtNode(root);
  });
});

test("search is always above filters, Save is in Current session, and the old footer is absent", () => {
  const search = root.querySelector("#searchBar input");
  assert.ok(search, "search is visible on opening");
  assert.ok(root.querySelector("#optionsArea select"));
  assert.ok(
    search.compareDocumentPosition(root.querySelector("#optionsArea select")) &
      dom.window.Node.DOCUMENT_POSITION_FOLLOWING
  );
  assert.ok(root.querySelector("#sessionDetailArea .saveSessionButton"));
  assert.equal(root.querySelector("#header .saveSessionButton"), null);
  assert.equal(root.querySelector("#saveArea"), null);
});

test("live session starts selected and stays pinned when saved search has no results", async () => {
  assert.ok(root.querySelector(".currentSession.isSelected"));
  assert.ok(root.querySelector("#sessionDetailArea").textContent.includes("Research notes"));
  assert.ok(root.querySelector("#sessionDetailArea").textContent.includes("Reading list"));
  await act(async () => {
    fill(root.querySelector("#searchBar input"), "nothing matches");
  });
  assert.ok(root.querySelector(".currentSession"));
  assert.equal(root.querySelectorAll("#sessionsArea .sessionItem").length, 0);
  await act(async () => {
    click(root.querySelector("#searchBar .clearButton"));
  });
  assert.ok(root.querySelector("#searchBar input"));
  assert.equal(root.querySelectorAll("#sessionsArea .sessionItem").length, 4);
});

test("live refresh preserves a saved selection and shows new tabs when live is selected", async () => {
  await act(async () => {
    click(root.querySelector("#sessionsArea .selectButton"));
    await pause(10);
  });
  const before = root.querySelector("#sessionDetailArea .sessionName").textContent;
  await act(async () => {
    browser.preview.addTab();
    await pause(240);
  });
  assert.equal(root.querySelector("#sessionDetailArea .sessionName").textContent, before);
  await act(async () => {
    click(root.querySelector(".currentSession .selectButton"));
  });
  assert.ok(root.querySelector("#sessionDetailArea").textContent.includes("New live tab"));
  assert.equal(
    root.querySelectorAll(
      "#sessionDetailArea .editButton, #sessionDetailArea .remove, #sessionDetailArea .open"
    ).length,
    0
  );
  assert.ok(root.querySelectorAll("#sessionDetailArea .removeButton").length > 0);
});

test("live tab activation focuses the existing tab and window without opening a duplicate", async () => {
  await act(async () => {
    click(root.querySelector("#sessionDetailArea .tabButton"));
    await pause(5);
  });
  assert.deepEqual(
    browser.preview.actions.map(action => action.type),
    ["activateTab", "focusWindow"]
  );
});

test("save dialog asks only for a name and uses the configured window scope", async () => {
  await act(async () => {
    await browser.preview.setSettings({ saveButtonBehavior: "saveOnlyCurrentWindow" });
    click(root.querySelector("#sessionDetailArea .saveSessionButton"));
    await pause(10);
  });
  const input = root.querySelector("#sessionName");
  assert.ok(input);
  const weekday = new Date().toLocaleString(undefined, { weekday: "long" });
  assert.ok(input.value.startsWith(weekday), `default name "${input.value}" starts with weekday`);
  assert.equal(root.querySelectorAll("#modal select").length, 0);
  await act(async () => {
    fill(input, "Named snapshot");
  });
  await act(async () => {
    root
      .querySelector("#modal form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await pause(20);
  });
  assert.equal(browser.preview.sessions.at(-1).name, "Named snapshot");
  assert.equal(browser.preview.sessions.at(-1).windowsNumber, 1);
  assert.ok(root.querySelector("#modalBackground.isClose"));
});

test("failed saves retain the name and Escape cancels without creating a session", async () => {
  browser.preview.failSaves(true);
  await act(async () => {
    click(root.querySelector("#sessionDetailArea .saveSessionButton"));
    await pause(10);
  });
  await act(async () => {
    fill(root.querySelector("#sessionName"), "Keep this name");
  });
  await act(async () => {
    root
      .querySelector("#modal form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await pause(10);
  });
  assert.ok(root.querySelector("#modalBackground.isOpen"));
  assert.equal(root.querySelector("#sessionName").value, "Keep this name");
  assert.ok(root.querySelector('#modal [role="alert"]'));
  await act(async () => {
    root
      .querySelector("#sessionName")
      .dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
      );
  });
  assert.ok(root.querySelector("#modalBackground.isClose"));
  assert.equal(browser.preview.sessions.length, 4);
  assert.equal(document.activeElement, root.querySelector("#sessionDetailArea .saveSessionButton"));
});

test("a successful save is selected from its response even if later reads fail", async () => {
  browser.preview.failReads(true);
  await act(async () => {
    click(root.querySelector("#sessionDetailArea .saveSessionButton"));
    await pause(10);
  });
  await act(async () => {
    fill(root.querySelector("#sessionName"), "Persisted once");
  });
  await act(async () => {
    root
      .querySelector("#modal form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await pause(10);
  });
  assert.equal(
    browser.preview.sessions.filter(session => session.name === "Persisted once").length,
    1
  );
  assert.equal(root.querySelector("#modalBackground").className, "isClose");
  assert.equal(root.querySelector("#sessionDetailArea .sessionName").textContent, "Persisted once");
  assert.ok(root.querySelector("#sessionDetailArea .tabButton"));
  assert.equal(
    document.activeElement,
    root.querySelector("#sessionsArea .isSelected .selectButton")
  );
});

test("a late saved-session read cannot reselect a deleted session", async () => {
  const send = browser.runtime.sendMessage;
  let complete;
  browser.runtime.sendMessage = request =>
    request.message === "getSessions"
      ? new Promise(resolve => {
          complete = resolve;
        })
      : send(request);
  const record = structuredClone(browser.preview.sessions[0]);
  try {
    await act(async () => {
      click(root.querySelector("#sessionsArea .selectButton"));
    });
    await act(async () => {
      browser.runtime.onMessage.emit({ message: "deleteSession", id: record.id });
    });
    await act(async () => {
      complete(record);
      await pause(5);
    });
    assert.equal(app.state.selectedSession.isLive, true);
    assert.ok(root.querySelector(".currentSession.isSelected"));
  } finally {
    browser.runtime.sendMessage = send;
  }
});

test("sort, category, and keyboard navigation keep the live session first", async () => {
  const sort = root.querySelector("#optionsArea .sort select");
  const filter = root.querySelector("#optionsArea .filter select");
  await act(async () => {
    sort.value = "oldest";
    sort.dispatchEvent(new Event("change", { bubbles: true }));
    filter.value = "_user";
    filter.dispatchEvent(new Event("change", { bubbles: true }));
  });
  assert.ok(root.querySelector(".currentSession"));
  assert.equal(root.querySelectorAll("#sessionsArea .sessionItem").length, 2);
  await act(async () => {
    root
      .querySelector(".currentSession .selectButton")
      .dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })
      );
  });
  assert.equal(
    root.querySelector("#sessionsArea .isSelected .name").textContent,
    "Project archive"
  );
  await act(async () => {
    document.activeElement.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true })
    );
  });
  assert.ok(root.querySelector(".currentSession.isSelected"));
});

test("disabling private visibility removes cached private tabs even when refresh fails", async () => {
  await act(async () => {
    await browser.preview.setSettings({ ifSavePrivateWindow: true });
    browser.preview.addPrivateWindow();
    await pause(240);
  });
  assert.ok(root.querySelector("#sessionDetailArea").textContent.includes("Private live tab"));
  await act(async () => {
    browser.preview.failRefresh(true);
    await browser.preview.setSettings({ ifSavePrivateWindow: false });
    await pause(240);
  });
  assert.equal(
    root.querySelector("#sessionDetailArea").textContent.includes("Private live tab"),
    false
  );
  assert.equal(app.state.liveSession.windowsNumber, 2);
  assert.ok(root.querySelector(".liveError"));
});

test("pending saves reject duplicate submissions and cannot be dismissed", async () => {
  const send = browser.runtime.sendMessage;
  const waiting = [];
  browser.runtime.sendMessage = request =>
    request.message === "saveCurrentSession"
      ? new Promise(resolve => waiting.push(() => send(request).then(resolve)))
      : send(request);
  try {
    await act(async () => {
      click(root.querySelector("#sessionDetailArea .saveSessionButton"));
      await pause(10);
    });
    await act(async () => {
      fill(root.querySelector("#sessionName"), "Only one snapshot");
    });
    await act(async () => {
      for (let i = 0; i < 2; i++)
        root
          .querySelector("#modal form")
          .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      root
        .querySelector("#modal")
        .dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
        );
      click(root.querySelector("#modalBackground"));
    });
    assert.equal(root.querySelector("#modalBackground").className, "isOpen");
    assert.equal(root.querySelector("#sessionName").disabled, true);
    const tabKey = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    await act(async () => {
      root.querySelector("#modal").dispatchEvent(tabKey);
    });
    assert.equal(tabKey.defaultPrevented, true);
    assert.equal(document.activeElement.id, "modal");
    await act(async () => {
      click(root.querySelector("#sessionDetailArea .saveSessionButton"));
    });
    assert.equal(root.querySelector("#sessionName").value, "Only one snapshot");
    await act(async () => {
      await Promise.all(waiting.map(finish => finish()));
      await pause(10);
    });
    assert.equal(
      browser.preview.sessions.filter(session => session.name === "Only one snapshot").length,
      1
    );
    assert.equal(root.querySelector("#modalBackground").className, "isClose");
  } finally {
    browser.runtime.sendMessage = send;
  }
});

test("popup mode uses the same toolbar, live entry, and dates at the configured width", async () => {
  await act(async () => {
    ReactDOM.unmountComponentAtNode(root);
  });
  dom.reconfigure({ url: "http://localhost/popup/index.html?theme=light&width=500" });
  browser.preview.reset();
  document.body.className = "";
  try {
    await act(async () => {
      app = ReactDOM.render(React.createElement(PopupPage), root);
      await pause(30);
    });
    assert.equal(document.body.style.width, "500px");
    assert.ok(root.querySelector("#popupPage:not(.isInTab)"));
    assert.ok(root.querySelector("#searchBar input"));
    assert.ok(root.querySelector(".currentSession.isSelected"));
    assert.ok(root.querySelector("#sessionsArea .relativeDate").textContent.includes("today"));
    assert.ok(root.querySelector("#sessionsArea .absoluteDate").textContent.length > 10);
    assert.ok(document.body.classList.contains("light-theme"));
  } finally {
    dom.reconfigure({ url: "http://localhost/popup/index.html#inTab" });
  }
});

test("the background live inventory request reads browser state without writing storage", async () => {
  const { getLiveSession } = require("../src/background/liveSession.js");
  const set = browser.storage.local.set;
  browser.storage.local.set = async () => {
    throw new Error("Live reads must not write storage");
  };
  try {
    const live = await getLiveSession();
    assert.equal(live.isLive, true);
    assert.equal(live.windowsNumber, 2);
    assert.equal(live.tabsNumber, 4);
    assert.equal(live.windows[11][101].url, "https://example.test/101");
    assert.equal(browser.preview.sessions.length, 4);
  } finally {
    browser.storage.local.set = set;
  }
});

test("Save appears only in Current session and returns when it is selected again", async () => {
  assert.ok(root.querySelector("#sessionDetailArea .saveSessionButton"));
  assert.equal(root.querySelector("#header .saveSessionButton"), null);
  await act(async () => {
    click(root.querySelector("#sessionsArea .selectButton"));
    await pause(10);
  });
  assert.equal(root.querySelector(".saveSessionButton"), null);
  await act(async () => {
    click(root.querySelector(".currentSession .selectButton"));
  });
  assert.ok(root.querySelector("#sessionDetailArea .saveSessionButton"));
  await act(async () => {
    click(root.querySelector("#sessionDetailArea .saveSessionButton"));
    await pause(10);
  });
  assert.ok(root.querySelector("#modalBackground.isOpen"));
});

test("remove buttons close live tabs and windows and edit saved sessions", async () => {
  const detail = () => root.querySelector("#sessionDetailArea");
  const tabTitles = () => [...detail().querySelectorAll(".tabTitle")].map(el => el.textContent);
  assert.ok(app.state.selectedSession.isLive);
  assert.ok(tabTitles().includes("Reference material"));
  await act(async () => {
    const row = [...detail().querySelectorAll(".tabContainer")].find(el =>
      el.textContent.includes("Reference material")
    );
    click(row.querySelector(".removeButton"));
    await pause(260);
  });
  assert.equal(tabTitles().includes("Reference material"), false);
  assert.equal(app.state.liveSession.tabsNumber, 3);

  await act(async () => {
    click(detail().querySelectorAll(".windowInfo .removeButton")[1]);
    await pause(260);
  });
  assert.equal(app.state.liveSession.windowsNumber, 1);
  assert.equal(detail().querySelectorAll(".windowContainer").length, 1);

  await act(async () => {
    click(root.querySelector("#sessionsArea .selectButton"));
    await pause(10);
  });
  const savedId = app.state.selectedSession.id;
  assert.ok(!app.state.selectedSession.isLive);
  await act(async () => {
    click(detail().querySelector(".tabContainer .removeButton"));
    await pause(10);
  });
  assert.equal(app.state.selectedSession.id, savedId);
  assert.equal(app.state.selectedSession.tabsNumber, 1);
  assert.equal(detail().querySelectorAll(".tabContainer").length, 1);
});

test("the daily autosave setting defaults to unlimited and persists a chosen cap", async () => {
  const categories = require("../src/settings/defaultSettings.js").default;
  const periodic = categories
    .flatMap(category => category.elements)
    .find(option => option.id === "ifAutoSave");
  const daily = periodic.childElements.find(option => option.id === "autoSaveDailyLimit");
  assert.ok(daily);
  assert.equal(daily.default, 0);
  const OptionContainer = require("../src/options/components/OptionContainer.js").default;
  await act(async () => {
    ReactDOM.unmountComponentAtNode(root);
    ReactDOM.render(React.createElement(OptionContainer, daily), root);
  });
  const input = root.querySelector("#autoSaveDailyLimit");
  assert.equal(input.value, "0");
  assert.equal(input.min, "0");
  await act(async () => {
    fill(input, "4");
  });
  assert.equal((await browser.storage.local.get("Settings")).Settings.autoSaveDailyLimit, "4");
});

test("each autosave event and manual saves get their own coloured tag in both views", async () => {
  const kinds = ["regular", "winClose", "browserExit", "manual"];
  const shown = scope =>
    [...root.querySelectorAll(`${scope} .tag`)]
      .map(el => [kinds.find(kind => el.classList.contains(kind)), el.textContent])
      .filter(([kind]) => kind);
  assert.equal(root.querySelectorAll(".currentSession .tag").length, 0);
  assert.deepEqual(
    shown("#sessionsArea").map(([kind]) => kind),
    ["manual", "regular", "manual", "regular"]
  );
  for (const [tags, kind, label] of [
    [["regular"], "regular", "Regularly"],
    [["winClose"], "winClose", "Window closed"],
    [["browserExit"], "browserExit", "Browser exited"],
    [["Work"], "manual", "Manual"],
    [[], "manual", "Manual"]
  ]) {
    await act(async () => {
      browser.preview.sessions[0].tag = tags;
      app.setState({ sessions: app.state.sessions.map(session => ({ ...session, tag: tags })) });
      click(root.querySelector(".currentSession .selectButton"));
    });
    await act(async () => {
      click(root.querySelector("#sessionsArea .selectButton"));
      await pause(10);
    });
    assert.deepEqual(shown("#sessionsArea"), Array(4).fill([kind, label]));
    assert.deepEqual(shown("#sessionDetailArea"), [[kind, label]]);
  }
});

test("saved sessions are grouped by Monday-to-Sunday week unless sorted by something else", async () => {
  const dates = [
    new Date(2027, 0, 4, 0, 0), // Monday
    new Date(2027, 0, 3, 23, 59), // Sunday, still in the week that began in 2026
    new Date(2026, 11, 28, 0, 0), // Monday
    new Date(2026, 11, 27, 23, 59) // Sunday
  ];
  await act(async () => {
    app.setState({
      dateNow: new Date(2027, 0, 2).getTime(),
      sessions: app.state.sessions.map((session, i) => ({ ...session, date: dates[i].getTime() }))
    });
  });
  const headings = () =>
    [...root.querySelectorAll("#sessionsArea .weekHeading")].map(el => [
      el.style.order,
      el.textContent
    ]);
  assert.deepEqual(headings(), [
    ["0", "W1-2027"],
    ["1", "this week · W53-2026"],
    ["3", "W52-2026"]
  ]);
  // Equal flex order falls back to DOM order, so headings must come before every session
  assert.equal(root.querySelector("#sessionsArea .sessionItem ~ .weekHeading"), null);
  const sort = root.querySelector("#optionsArea .sort select");
  const choose = value =>
    act(async () => {
      sort.value = value;
      sort.dispatchEvent(new Event("change", { bubbles: true }));
    });
  await choose("oldest");
  assert.deepEqual(headings(), [
    ["0", "W52-2026"],
    ["1", "this week · W53-2026"],
    ["3", "W1-2027"]
  ]);
  await choose("aToZ");
  assert.deepEqual(headings(), []);
});

test("deleting from the list selects whichever session moves into its place", async () => {
  const visible = () =>
    [...root.querySelectorAll("#sessionsArea .sessionItem")].sort(
      (a, b) => a.style.order - b.style.order
    );
  const names = () => visible().map(el => el.querySelector(".name").textContent);
  const selected = () => [
    root.querySelector("#sessionsArea .isSelected .name")?.textContent,
    root.querySelector("#sessionDetailArea .sessionName").textContent
  ];
  const deleteAt = index =>
    act(async () => {
      click(visible()[index].querySelector(".remove"));
      await pause(20);
    });
  const choose = (name, value) =>
    act(async () => {
      const select = root.querySelector(`#optionsArea .${name} select`);
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  const archive = browser.preview.sessions.find(session => session.name === "Project archive");
  Object.values(Object.values(archive.windows)[0])[0].title = "Only in the archive";

  // The deleted session was not selected, and a hidden one sits between it and the next
  await choose("filter", "_user");
  assert.deepEqual(names(), ["Research notes", "Project archive"]);
  await deleteAt(0);
  assert.deepEqual(selected(), ["Project archive", "Project archive"]);
  assert.ok(root.querySelector("#sessionDetailArea").textContent.includes("Only in the archive"));

  await choose("filter", "_displayAll");
  await choose("sort", "oldest");
  assert.deepEqual(names(), ["Earlier research", "Project archive", "Reading list"]);
  await deleteAt(1);
  assert.deepEqual(selected(), ["Reading list", "Reading list"]);
  await deleteAt(1); // the last one has no successor, so the one above takes over
  assert.deepEqual(selected(), ["Earlier research", "Earlier research"]);
  await deleteAt(0);
  assert.equal(app.state.selectedSession.isLive, true);
});
