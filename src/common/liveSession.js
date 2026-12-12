export const LIVE_SESSION_ID = "__current_session__";

export const buildLiveSession = (
  windows,
  {
    includePrivate = false,
    now = Date.now(),
    name = "Current session",
    normalizeUrl = url => url
  } = {}
) => {
  const session = {
    id: LIVE_SESSION_ID,
    isLive: true,
    name,
    tag: [],
    date: now,
    lastEditedTime: now,
    windows: {},
    windowsInfo: {},
    windowsNumber: 0,
    tabsNumber: 0
  };
  for (const window of windows) {
    if (window.incognito && !includePrivate) continue;
    const tabs = (window.tabs || []).filter(tab => includePrivate || !tab.incognito);
    if (tabs.length === 0) continue;
    const { tabs: ignoredTabs, ...info } = window;
    session.windowsInfo[window.id] = info;
    session.windows[window.id] = {};
    for (const tab of tabs) {
      const url = normalizeUrl(tab.pendingUrl || tab.url || "");
      session.windows[window.id][tab.id] = {
        ...tab,
        windowId: window.id,
        url,
        title: tab.title || url
      };
      session.tabsNumber++;
    }
    session.windowsNumber++;
  }
  return session;
};
