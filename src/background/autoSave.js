import browser from "webextension-polyfill";
import { v4 as uuidv4 } from "uuid";
import log from "loglevel";
import { openSession } from "./open.js";
import { getSessionsByTag, getLatestSession, getLatestSessionByTag } from "./tag.js";
import { loadCurrentSession, saveSession, removeSession } from "./save.js";
import { getSettings } from "src/settings/settings";
import { getTrackingInfo, updateTrackingSession } from "./track.js";
import { init } from "./background.js";
import { getSessionsOverLimit } from "../common/autosaveRetention";

const logDir = "background/autoSave";

export const autoSaveRegular = async () => {
  log.info(logDir, "autoSaveRegular()");
  try {
    const name = getSettings("useTabTitleforAutoSave")
      ? await getCurrentTabName()
      : browser.i18n.getMessage("regularSaveSessionName");
    const tag = ["regular"];
    const property = "saveAllWindows";
    const session = await loadCurrentSession(name, tag, property);

    const isChanged = await isChangedAutoSaveSession(session);
    if (!isChanged) return;

    await saveUnlessRepeated(session);
    const limit = getSettings("autoSaveLimit");
    await removeOverLimit("regular", limit, getSettings("autoSaveDailyLimit"));
  } catch (e) {
    log.error(logDir, "autoSaveRegular()", e);
  }
};

//定期保存の設定が変更されたとき、起動・インストール時に自動保存のアラームをセット
export async function setAutoSave(changes, areaName) {
  if (isChangeAutoSaveSettings(changes, areaName)) {
    await browser.alarms.clear("autoSaveRegular");
    if (!getSettings("ifAutoSave")) return;
    log.info(logDir, "setAutoSave");
    browser.alarms.create("autoSaveRegular", {
      periodInMinutes: Number(getSettings("autoSaveInterval"))
    });
  }
}

function isChangeAutoSaveSettings(changes, areaName) {
  if (changes == undefined) return true; //最初の一回
  if (changes.Settings == undefined) return false;

  const oldValue = changes.Settings.oldValue;
  const newValue = changes.Settings.newValue;
  return (
    oldValue?.ifAutoSave != newValue.ifAutoSave ||
    oldValue?.autoSaveInterval != newValue.autoSaveInterval
  );
}

const updateTemp = async () => {
  log.log(logDir, "updateTemp()");
  try {
    const name = await getCurrentTabName();
    let session = await loadCurrentSession(name, ["temp"], "default");
    const tempSession = await getLatestSessionByTag("temp");

    //現在のセッションをtempとして保存
    if (tempSession) session.id = tempSession.id;
    await saveSession(session, false);

    const { isTracking } = await getTrackingInfo();
    if (isTracking) updateTrackingSession(session);
  } catch (e) {
    log.error(logDir, "updateTemp()", e);
  }
};

// NOTE: updateTempTimerは、updateTempを呼びすぎないためのバッファとして利用している
// ブラウザ起動時とタブの変更直後に呼び出されるので、setTimeoutの完了前にserviceWorkerが停止することはなく、問題なく実行される想定
let updateTempTimer;
export const setUpdateTempTimer = async () => {
  await init();
  const { isTracking } = await getTrackingInfo();
  if (
    !getSettings("ifAutoSaveWhenClose") &&
    !getSettings("ifAutoSaveWhenExitBrowser") &&
    !getSettings("ifOpenLastSessionWhenStartUp") &&
    !isTracking
  )
    return;

  clearTimeout(updateTempTimer);
  updateTempTimer = setTimeout(updateTemp, 1500);
};

export const handleTabUpdated = (tabId, changeInfo, tab) => {
  if (changeInfo.status != "complete") return;
  setUpdateTempTimer();
};

export const handleTabRemoved = (tabId, removeInfo) => {
  if (removeInfo.isWindowClosing) return;
  setUpdateTempTimer();
};

export const autoSaveWhenOpenInCurrentWindow = async () => {
  if (!getSettings("ifAutoSaveWhenClose")) return;
  const currentWindow = await browser.windows.getCurrent({ populate: true });
  if (currentWindow.tabs.length > 2) await autoSaveWhenWindowClose(currentWindow.id);
};

export const autoSaveWhenWindowClose = async removedWindowId => {
  await init();
  if (!getSettings("ifAutoSaveWhenClose")) return;
  log.info(logDir, "autoSaveWhenWindowClose()", removedWindowId);

  const tempSession = await getLatestSessionByTag("temp");
  if (!tempSession) return;

  let session = tempSession;
  for (const windowId in session.windows) {
    if (windowId != removedWindowId) {
      delete session.windows[windowId];
      delete session.windowsInfo[windowId];
    }
  }
  const removedWindow = session.windows[removedWindowId];
  if (removedWindow == undefined) return;

  const tabsNumber = Object.keys(removedWindow).length;
  const minTabs = getSettings("autoSaveWhenCloseMinTabs");
  if (tabsNumber < minTabs) return;

  if (getSettings("useTabTitleforAutoSave")) {
    const activeTab = Object.values(removedWindow).find(tab => tab.active);
    session.name = activeTab.title;
  } else {
    session.name = browser.i18n.getMessage("winCloseSessionName");
  }
  session.date = Date.now();
  session.tag = ["winClose"];
  session.id = uuidv4();
  session.windowsNumber = 1;
  session.tabsNumber = tabsNumber;

  await saveUnlessRepeated(session);

  const limit = getSettings("autoSaveWhenCloseLimit");
  removeOverLimit("winClose", limit);
};

export const autoSaveWhenExitBrowser = async () => {
  const tempSession = await getLatestSessionByTag("temp");
  if (!tempSession) return;
  log.info(logDir, "autoSaveWhenExitBrowser()");

  let session = tempSession;
  if (!getSettings("useTabTitleforAutoSave"))
    session.name = browser.i18n.getMessage("browserExitSessionName");
  session.tag = ["browserExit"];
  session.id = uuidv4();

  if (getSettings("ifAutoSaveWhenExitBrowser")) await saveUnlessRepeated(session);
  else {
    session.tag.push("temp");
    await saveSession(session);
  }

  let limit = getSettings("autoSaveWhenExitBrowserLimit");
  if (!getSettings("ifAutoSaveWhenExitBrowser")) limit++;
  removeOverLimit("browserExit", limit);
  removeOverLimit("temp", 1);
  setUpdateTempTimer();
  return session;
};

// lastSession may not have been saved, if it repeated the session before it
export const openLastSession = async lastSession => {
  log.info(logDir, "openLastSession()");

  const currentWindows = await browser.windows.getAll();
  const browserExitSession = lastSession || (await getLatestSessionByTag("browserExit"));
  if (!browserExitSession) return;

  await openSession(browserExitSession, "openInNewWindow");

  for (const window of currentWindows) {
    await browser.windows.remove(window.id);
  }
};

async function removeOverLimit(tag, limit, dailyLimit = 0) {
  log.log(logDir, "removeOverLimit()", tag, limit);
  const taggedSessions = await getSessionsByTag(tag, ["id", "tag", "date"]);

  const removeSessions = getSessionsOverLimit(taggedSessions, { totalLimit: limit, dailyLimit });
  for (const session of removeSessions) {
    await removeSession(session.id);
  }
}

async function getCurrentTabName() {
  let tabs = await browser.tabs.query({
    active: true,
    currentWindow: true
  });

  if (tabs[0] == undefined) return "";

  if (!getSettings("ifSavePrivateWindow") && tabs[0].incognito) {
    tabs = await browser.tabs.query({
      active: true
    });
    tabs = tabs.filter(element => {
      return !element.incognito;
    });

    const tabTitle = tabs[0] != undefined ? tabs[0].title : "";
    return await tabTitle;
  } else {
    return await tabs[0].title;
  }
}

const getTabsKey = session =>
  JSON.stringify(
    Object.values(session.windows)
      .map(tabs =>
        JSON.stringify(
          Object.values(tabs)
            .map(tab => tab.url)
            .sort()
        )
      )
      .sort()
  );
// Window and tab ids change when the browser restarts, so only the URLs in each window count
const hasSameTabs = (a, b) => getTabsKey(a) === getTabsKey(b);

//前回の自動保存からタブが変わっているか判定
async function isChangedAutoSaveSession(session) {
  log.log(logDir, "isChangedAutoSaveSession()");
  const lastRegular = await getLatestSessionByTag("regular");
  return !lastRegular || !hasSameTabs(lastRegular, session);
}

async function saveUnlessRepeated(session) {
  // A tracked session keeps changing, so it is no lasting copy of these tabs
  const previous = await getLatestSession(
    ({ tag }) => !tag.includes("temp") && !tag.includes("_tracking")
  );
  if (!previous || !hasSameTabs(previous, session)) return await saveSession(session);
  if (session.tag.includes("regular") || !previous.tag.includes("regular")) return;

  // Regular saves are soon trimmed, so turn this one into the longer-lasting kind
  const tag = previous.tag.map(name => (name === "regular" ? session.tag[0] : name));
  await saveSession({ ...previous, tag, date: Math.max(previous.date, session.date) });
}
