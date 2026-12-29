import messages from "../../src/_locales/en/messages.json";
import { buildLiveSession } from "../../src/common/liveSession";
import { makeSearchInfo } from "../../src/common/makeSearchInfo";

const event = () => {
  const listeners = new Set();
  return {
    addListener: listener => listeners.add(listener),
    removeListener: listener => listeners.delete(listener),
    emit: (...args) => [...listeners].forEach(listener => listener(...args))
  };
};
const tab = (id, windowId, title, index = 0) => ({
  id,
  windowId,
  title,
  index,
  url: `https://example.test/${id}`,
  active: index === 0,
  incognito: false,
  status: "complete",
  favIconUrl: "/icons/favicon.png"
});
const initialWindows = () => [
  {
    id: 11,
    type: "normal",
    title: "Research",
    incognito: false,
    tabs: [tab(101, 11, "Research notes"), tab(102, 11, "Reference material", 1)]
  },
  {
    id: 22,
    type: "normal",
    title: "Personal",
    incognito: false,
    tabs: [tab(201, 22, "Reading list"), tab(202, 22, "Recipes", 1)]
  }
];
let windows, sessions, settings, failSave, failLive, failRead, nextId;
const actions = [];
const storageChanged = event();

const browser = {
  i18n: {
    getMessage: (key, values = []) => {
      let text = messages[key]?.message || key;
      [values].flat().forEach((value, index) => {
        text = text.replace(`$${index + 1}`, value);
      });
      return text;
    },
    getUILanguage: () => "en"
  },
  runtime: {
    onMessage: event(),
    getURL: path => new URL(path, globalThis.location?.origin || "http://localhost").href,
    sendMessage: async request => {
      switch (request.message) {
        case "getInitState":
          return true;
        case "getLiveSession":
          if (failLive) throw new Error("Preview refresh failure");
          return buildLiveSession(windows, {
            name: browser.i18n.getMessage("currentSessionLabel"),
            includePrivate: settings.ifSavePrivateWindow
          });
        case "requestAllSessions":
          queueMicrotask(() =>
            browser.runtime.onMessage.emit({
              message: "responseAllSessions",
              sessions: structuredClone(
                sessions.map(session =>
                  Object.fromEntries(request.needKeys.map(key => [key, session[key]]))
                )
              ),
              isEnd: true,
              port: request.port
            })
          );
          return;
        case "getSessions":
          if (failRead) throw new Error("Preview read failure");
          return structuredClone(
            request.id ? sessions.find(session => session.id === request.id) : sessions
          );
        case "getsearchInfo":
          return sessions.map(makeSearchInfo);
        case "saveCurrentSession": {
          if (failSave) throw new Error("Preview save failure");
          const session = buildLiveSession(
            request.property === "saveOnlyCurrentWindow" ? windows.slice(0, 1) : windows,
            { name: request.name }
          );
          delete session.isLive;
          session.id = `saved-${++nextId}`;
          sessions.push(session);
          browser.runtime.onMessage.emit({
            message: "saveSession",
            session: structuredClone(session)
          });
          return structuredClone(session);
        }
        case "update": {
          const session = structuredClone(request.session);
          sessions = sessions.map(item => (item.id === session.id ? session : item));
          browser.runtime.onMessage.emit({ message: "updateSession", session });
          return;
        }
        case "remove":
          sessions = sessions.filter(session => session.id !== request.id);
          browser.runtime.onMessage.emit({ message: "deleteSession", id: request.id });
          return;
        case "updateUndoStatus":
          browser.runtime.onMessage.emit({
            message: "updateUndoStatus",
            undoStatus: { undoCount: 0, redoCount: 0 }
          });
          return;
        case "updateTrackingStatus":
          browser.runtime.onMessage.emit({ message: "updateTrackingStatus", trackingSessions: [] });
          return;
        default:
          return;
      }
    }
  },
  storage: {
    local: {
      get: async () => ({ Settings: structuredClone(settings) }),
      set: async value => {
        const oldValue = structuredClone(settings);
        settings = structuredClone(value.Settings);
        queueMicrotask(() =>
          storageChanged.emit(
            { Settings: { oldValue, newValue: structuredClone(settings) } },
            "local"
          )
        );
      },
      onChanged: storageChanged
    },
    onChanged: storageChanged
  },
  tabs: {
    onCreated: event(),
    onUpdated: event(),
    onRemoved: event(),
    onMoved: event(),
    onAttached: event(),
    onDetached: event(),
    onActivated: event(),
    query: async query =>
      windows
        .filter(window => !query.currentWindow || window.id === 11)
        .flatMap(window => window.tabs)
        .filter(tab => !query.active || tab.active),
    update: async (id, value) => {
      actions.push({ type: "activateTab", id, value });
    },
    create: async value => {
      actions.push({ type: "createTab", value });
    },
    remove: async id => {
      windows = windows
        .map(window => ({ ...window, tabs: window.tabs.filter(tab => tab.id !== id) }))
        .filter(window => window.tabs.length);
      browser.tabs.onRemoved.emit(id);
    }
  },
  windows: {
    onCreated: event(),
    onRemoved: event(),
    onFocusChanged: event(),
    getAll: async () => structuredClone(windows),
    update: async (id, value) => {
      actions.push({ type: "focusWindow", id, value });
    },
    remove: async id => browser.preview.removeWindow(id)
  },
  permissions: { contains: async () => false },
  preview: {
    reset: () => {
      windows = initialWindows();
      const query = new URLSearchParams(globalThis.location?.search || "");
      settings = {
        theme: query.get("theme") === "light" ? "light" : "dark",
        popupWidthV2: Number(query.get("width")) || 700,
        popupHeight: 500,
        sidebarWidth: 300,
        dateFormat: "YYYY.MM.DD HH:mm:ss",
        ifAutoSave: false,
        ifAutoSaveWhenClose: false,
        ifAutoSaveWhenExitBrowser: false,
        ifSavePrivateWindow: false,
        saveButtonBehavior: "saveAllWindows",
        filterValue: "_displayAll",
        sortValue: "newest"
      };
      failSave = false;
      failLive = false;
      failRead = false;
      nextId = 0;
      actions.length = 0;
      sessions = [0, 1, 8, 35].map((days, index) => {
        const session = buildLiveSession(windows.slice(0, 1), {
          name: ["Research notes", "Reading list", "Project archive", "Earlier research"][index],
          now: Date.now() - days * 86400000
        });
        delete session.isLive;
        return { ...session, id: `history-${index}`, tag: index % 2 ? ["regular"] : ["Work"] };
      });
    },
    addTab: () => {
      const id = 300 + ++nextId;
      windows[0].tabs.push(tab(id, 11, `New live tab ${id}`, windows[0].tabs.length));
      browser.tabs.onCreated.emit();
    },
    addPrivateWindow: () => {
      windows.push({
        id: 33,
        title: "Private window",
        incognito: true,
        tabs: [{ ...tab(330, 33, "Private live tab"), incognito: true }]
      });
      browser.windows.onCreated.emit();
    },
    removeWindow: id => {
      windows = windows.filter(window => window.id !== id);
      browser.windows.onRemoved.emit(id);
    },
    failSaves: value => {
      failSave = value;
    },
    failReads: value => {
      failRead = value;
    },
    failRefresh: value => {
      failLive = value;
      browser.tabs.onUpdated.emit();
    },
    setSettings: async value => browser.storage.local.set({ Settings: { ...settings, ...value } }),
    get sessions() {
      return sessions;
    },
    get actions() {
      return actions;
    }
  }
};
browser.preview.reset();
export default browser;
