import React, { Component } from "react";
import browser from "webextension-polyfill";
import log from "loglevel";
import {
  initSettings,
  getSettings,
  setSettings,
  handleSettingsChange
} from "src/settings/settings";
import { updateLogLevel, overWriteLogLevel } from "src/common/log";
import {
  getSessions,
  sendSessionSaveMessage,
  sendSessionRemoveMessage,
  sendSessionUpdateMessage,
  sendUndoMessage,
  sendEndTrackingByWindowDeleteMessage
} from "../actions/controlSessions";
import { deleteWindow, deleteTab } from "../../common/editSessions.js";
import openUrl from "../actions/openUrl";
import Header from "./Header";
import OptionsArea from "./OptionsArea";
import SessionsArea, { getSortedSessions } from "./SessionsArea";
import SessionDetailsArea from "./SessionDetailsArea";
import Notification from "./Notification";
import SaveSessionModalContent from "./SaveSessionModalContent";
import CurrentSession from "./CurrentSession";
import { buildLiveSession, LIVE_SESSION_ID } from "../../common/liveSession";
import { localDayKey } from "../../common/relativeDate";
import { watchLiveSession } from "../actions/watchLiveSession";
import Menu from "./Menu";
import Modal from "./Modal";
import Error from "./Error";
import DonationMessage from "./DonationMessage";
import "../styles/PopupPage.scss";
import { makeSearchInfo } from "../../common/makeSearchInfo";

const logDir = "popup/components/PopupPage";

export default class PopupPage extends Component {
  constructor(props) {
    super(props);
    const liveSession = buildLiveSession([], {
      name: browser.i18n.getMessage("currentSessionLabel")
    });
    this.state = {
      liveSession,
      liveLoading: true,
      liveError: false,
      dateNow: Date.now(),
      sessions: [],
      searchInfo: [],
      isInitSessions: false,
      selectedSession: liveSession,
      filterValue: "_displayAll",
      sortValue: "newest",
      searchValue: "",
      searchWords: [],
      searchedSessionIds: [],
      isInTab: false,
      sidebarWidth: 300,
      notification: {
        message: "",
        type: "info",
        buttonLabel: "",
        onClick: () => {}
      },
      syncStatus: {
        status: "complete",
        progress: 0,
        total: 0
      },
      needsSync: false,
      undoStatus: {
        undoCount: 0,
        redoCount: 0
      },
      tagList: [],
      trackingSessions: [],
      menu: {
        isOpen: false,
        x: 0,
        y: 0,
        items: <div />
      },
      modal: {
        isOpen: false,
        title: "Title",
        content: <div />
      },
      error: {
        isError: false,
        type: ""
      }
    };

    this.optionsAreaElement = React.createRef();
    this.searchBarElement = React.createRef();
    this.sessionsAreaElement = React.createRef();
    this.saveButtonElement = React.createRef();
    this.liveEntryElement = React.createRef();
    this.modalKey = 0;
    this.selectionRevision = 0;
    this.selectedId = LIVE_SESSION_ID;
  }

  componentDidMount() {
    this.mounted = true;
    this.init();
    this.dayTimer = setInterval(this.updateDay, 60000);
    window.addEventListener("focus", this.handleFocus);
    document.addEventListener("visibilitychange", this.handleVisibility);
  }

  componentWillUnmount() {
    this.handleUnload();
  }

  updateDay = () => {
    const now = Date.now();
    if (localDayKey(now) !== localDayKey(this.state.dateNow)) this.setState({ dateNow: now });
  };

  handleFocus = () => {
    this.updateDay();
    this.liveObserver?.refresh();
  };
  handleVisibility = () => {
    if (!document.hidden) this.handleFocus();
  };

  handleLiveSession = liveSession => {
    this.setState(previous => ({
      liveSession,
      liveLoading: false,
      liveError: false,
      selectedSession: previous.selectedSession.isLive ? liveSession : previous.selectedSession
    }));
  };

  handleSettingsChange = (changes, area) => {
    handleSettingsChange(changes, area);
    if (changes.Settings) {
      this.setState({ dateNow: Date.now() });
      if (!changes.Settings.newValue?.ifSavePrivateWindow) {
        // Hide private inventory immediately, even if the next browser query fails.
        this.setState(previous => {
          const windows = Object.keys(previous.liveSession.windows).map(id => ({
            ...previous.liveSession.windowsInfo[id],
            tabs: Object.values(previous.liveSession.windows[id])
          }));
          const liveSession = buildLiveSession(windows, {
            name: previous.liveSession.name,
            now: previous.liveSession.date
          });
          return {
            liveSession,
            selectedSession: previous.selectedSession.isLive
              ? liveSession
              : previous.selectedSession
          };
        });
      }
      if (
        changes.Settings.oldValue?.ifSavePrivateWindow !==
        changes.Settings.newValue?.ifSavePrivateWindow
      )
        this.liveObserver?.refresh();
    }
  };

  focusSearch = initialCharacter => {
    this.searchBarElement.current?.focus();
    if (typeof initialCharacter === "string") this.changeSearchWord(initialCharacter);
  };

  handleCurrentKeyDown = event => {
    if (event.key === "ArrowDown") {
      const sorted = getSortedSessions(
        this.state.sessions,
        this.state.sortValue,
        this.state.filterValue,
        this.state.searchWords,
        this.state.searchedSessionIds
      );
      if (sorted[0]) this.selectSession(sorted[0].id);
      event.preventDefault();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      this.focusSearch(event.key);
      event.preventDefault();
    }
  };

  init = async () => {
    await initSettings();
    if (!this.mounted) return;
    overWriteLogLevel();
    updateLogLevel();
    log.info(logDir, "init()");

    const isInTab = location.hash === "#inTab";
    if (!isInTab) {
      document.body.style.width = `${getSettings("popupWidthV2")}px`;
      document.body.style.height = `${getSettings("popupHeight")}px`;
      if (getSettings("isSessionListOpenInTab")) {
        const popupUrl = "../popup/index.html#inTab";
        openUrl(popupUrl);
        window.close();
        return;
      }
    } else {
      document.documentElement.style.height = "100%";
      document.body.style.height = "100%";
    }

    this.themeClass = getSettings("theme") + "-theme";
    document.body.classList.add(this.themeClass);

    this.setState({
      sortValue: getSettings("sortValue") || "newest",
      isInTab: isInTab,
      sidebarWidth: getSettings("sidebarWidth")
    });

    this.liveObserver = watchLiveSession(browser, {
      onSession: this.handleLiveSession,
      onError: () => this.setState({ liveLoading: false, liveError: true })
    });
    const isInit = await browser.runtime.sendMessage({ message: "getInitState" });
    if (!this.mounted) return;
    if (!isInit) this.setState({ error: { isError: true, type: "indexedDB" } });

    this.firstFilterValue = getSettings("filterValue");
    this.setState({ filterValue: this.firstFilterValue || "_displayAll" });

    const keys = ["id", "name", "date", "tag", "tabsNumber", "windowsNumber", "lastEditedTime"];
    this.port = Math.random();
    browser.runtime.onMessage.addListener(this.handleMessage);
    browser.runtime.sendMessage({
      message: "requestAllSessions",
      needKeys: keys,
      count: 30,
      port: this.port
    });

    browser.storage.local.onChanged.addListener(this.handleSettingsChange);
    window.addEventListener("unload", this.handleUnload, { once: true });
    browser.runtime.sendMessage({ message: "updateUndoStatus" });
    browser.runtime.sendMessage({ message: "updateTrackingStatus" });

    if (getSettings("isShowUpdated")) {
      this.openNotification({
        message: browser.i18n.getMessage("NotificationOnUpdateLabel"),
        type: "info",
        duration: 20000,
        buttonLabel: browser.i18n.getMessage("seeMoreLabel"),
        onClick: () => openUrl("../options/index.html#information?action=updated")
      });
      setSettings("isShowUpdated", false);
    }

    if (Math.random() < 0.03) {
      this.openModal(browser.i18n.getMessage("donationLabel"), <DonationMessage />);
    }
  };

  calcNeedsSync = sessions => {
    const shouldShowCloudSync = getSettings("signedInEmail");
    const lastSyncTime = getSettings("lastSyncTime");
    const removedQueue = getSettings("removedQueue");
    const includesAutoSaveToSync = getSettings("includesAutoSaveToSync");
    if (!shouldShowCloudSync) return false;

    const shouldDelete = (removedQueue || []).length > 0;
    const shouldUpload = sessions
      .filter(session => !session.tag.includes("temp"))
      .filter(
        session =>
          includesAutoSaveToSync ||
          (!session.tag.includes("regular") &&
            !session.tag.includes("winClose") &&
            !session.tag.includes("browserExit"))
      )
      .some(session => session.lastEditedTime > lastSyncTime);
    return shouldDelete || shouldUpload;
  };

  updateTagList = sessions => {
    const reservedTags = ["regular", "winClose", "browserExit", "temp", "_startup", "_tracking"];
    const allTags = sessions
      .map(session => session.tag)
      .flat()
      .concat(this.state.tagList);
    const uniqueTags = Array.from(new Set(allTags))
      .filter(tag => !reservedTags.includes(tag))
      .sort((a, b) => a.localeCompare(b));

    this.setState({ tagList: uniqueTags });
  };

  handleMessage = request => {
    switch (request.message) {
      case "saveSession":
      case "updateSession":
      case "deleteSession":
      case "deleteAll":
        return this.changeSessions(request);
      case "updateSyncStatus":
        return this.handleUpdateSyncStatus(request);
      case "responseAllSessions":
        return this.handleResponseAllSessions(request);
      case "updateUndoStatus":
        return this.handleUpdateUndoStatus(request);
      case "updateTrackingStatus":
        return this.handleUpdateTrackingStatus(request);
    }
  };

  handleResponseAllSessions = request => {
    if (request.port !== this.port || !this.mounted) return;
    this.setState(
      previous => ({
        sessions: [
          ...new Map(
            previous.sessions.concat(request.sessions).map(session => [session.id, session])
          ).values()
        ]
      }),
      () => {
        this.searchSessions(this.state.searchValue);
        if (request.isEnd) this.finishSessionLoad();
      }
    );
  };

  finishSessionLoad = async () => {
    const [syncStatus, searchInfo] = await Promise.all([
      browser.runtime.sendMessage({ message: "getSyncStatus" }),
      browser.runtime.sendMessage({ message: "getsearchInfo" })
    ]);
    if (!this.mounted) return;
    this.updateTagList(this.state.sessions);
    this.setState(
      {
        isInitSessions: true,
        needsSync: this.calcNeedsSync(this.state.sessions),
        syncStatus,
        searchInfo: searchInfo || []
      },
      () => this.searchSessions(this.state.searchValue)
    );
  };

  changeSessions = async request => {
    if (request.message === "deleteAll") {
      this.selectionRevision++;
      this.selectedId = LIVE_SESSION_ID;
      this.port++;
      this.setState({
        sessions: [],
        searchInfo: [],
        tagList: [],
        selectedSession: this.state.liveSession
      });
      return;
    }
    const session = request.session;
    const changedId = request.id || session?.id;
    if (changedId === this.selectedId) {
      this.selectionRevision++;
      if (request.message === "deleteSession") this.selectedId = LIVE_SESSION_ID;
    }
    if (session) this.updateTagList([session]);
    this.setState(
      previous => {
        const removing = request.message === "deleteSession";
        const id = removing ? request.id : session.id;
        const sessions = previous.sessions.filter(item => item.id !== id);
        const searchInfo = previous.searchInfo.filter(item => item.id !== id);
        if (!removing) {
          sessions.push(session);
          searchInfo.push(makeSearchInfo(session));
        }
        return {
          sessions,
          searchInfo,
          needsSync: !request.saveBySync,
          selectedSession:
            previous.selectedSession.id === id
              ? removing
                ? previous.liveSession
                : session
              : previous.selectedSession
        };
      },
      () => this.searchSessions(this.state.searchValue)
    );
  };

  handleUpdateSyncStatus = request => {
    if (request.syncStatus.status == "pending") this.setState({ needsSync: false });
    this.setState({ syncStatus: request.syncStatus });
  };

  handleUpdateUndoStatus = request => {
    if (!request.undoStatus) return;
    this.setState({ undoStatus: request.undoStatus });
  };

  handleUpdateTrackingStatus = request => {
    this.setState({ trackingSessions: request.trackingSessions || [] });
  };

  handleUnload = () => {
    this.mounted = false;
    this.liveObserver?.dispose();
    clearInterval(this.dayTimer);
    browser.storage.local.onChanged.removeListener(this.handleSettingsChange);
    browser.runtime.onMessage.removeListener(this.handleMessage);
    window.removeEventListener("unload", this.handleUnload);
    window.removeEventListener("focus", this.handleFocus);
    document.removeEventListener("visibilitychange", this.handleVisibility);
  };

  changeFilterValue = value => {
    log.info(logDir, "changeFilterValue()", value);
    this.setState({ filterValue: value });
    setSettings("filterValue", value);
  };

  changeSortValue = value => {
    log.info(logDir, "changeSortValue()", value);
    this.setState({ sortValue: value });
    setSettings("sortValue", value);
  };

  changeSearchWord = (searchValue, isEnter = false) => {
    this.setState({ searchValue });
    const { searchWords, searchedSessionIds } = this.searchSessions(searchValue);
    if (isEnter) {
      const sorted = getSortedSessions(
        this.state.sessions,
        this.state.sortValue,
        this.state.filterValue,
        searchWords,
        searchedSessionIds
      );
      if (sorted[0]) this.selectSession(sorted[0].id);
    }
  };

  searchSessions = searchValue => {
    const searchWords = searchValue.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const byName = this.state.sessions
      .filter(session => searchWords.every(word => session.name.toLowerCase().includes(word)))
      .map(session => session.id);
    const byTitle = this.state.searchInfo
      .filter(info => searchWords.every(word => info.tabsTitle.includes(word)))
      .map(info => info.id);
    const searchedSessionIds = [...new Set(byName.concat(byTitle))];
    this.setState({ searchWords, searchedSessionIds });
    return { searchWords, searchedSessionIds };
  };

  selectSession = async (id, knownSession = null) => {
    const revision = ++this.selectionRevision;
    this.selectedId = id;
    if (id === LIVE_SESSION_ID) {
      this.setState({ selectedSession: this.state.liveSession });
      this.liveEntryElement.current?.focus();
      return;
    }
    const selectedSession = knownSession || this.state.sessions.find(session => session.id === id);
    this.setState({ selectedSession: selectedSession || { id, name: "" } });
    if (knownSession) return;
    try {
      const fullSession = await getSessions(id);
      if (this.mounted && revision === this.selectionRevision && fullSession)
        this.setState({ selectedSession: fullSession });
    } catch (error) {
      if (this.mounted && revision === this.selectionRevision)
        this.openNotification({
          message: browser.i18n.getMessage("failedLoadSessionLabel"),
          type: "error"
        });
    }
  };

  saveSession = async (name, property) => {
    log.info(logDir, "saveSession()", name, property);
    try {
      const savedSession = await sendSessionSaveMessage(name, property);
      if (!this.mounted) return savedSession;
      await this.selectSession(savedSession.id, savedSession);
      this.openNotification({
        message: browser.i18n.getMessage("sessionSavedLabel"),
        type: "success",
        duration: 2000
      });
      return savedSession;
    } catch (e) {
      this.openNotification({
        message: browser.i18n.getMessage("failedSaveSessionLabel"),
        type: "error"
      });
      return null;
    }
  };

  removeSession = async id => {
    log.info(logDir, "removeSession()", id);
    try {
      await sendSessionRemoveMessage(id);
      this.openNotification({
        message: browser.i18n.getMessage("sessionDeletedLabel"),
        type: "warn",
        buttonLabel: browser.i18n.getMessage("undoLabel"),
        onClick: sendUndoMessage
      });
    } catch (e) {
      this.openNotification({
        message: browser.i18n.getMessage("failedDeleteSessionLabel"),
        type: "error"
      });
    }
  };

  removeWindow = async (session, winId) => {
    try {
      const editedSession = deleteWindow(session, winId);
      await sendSessionUpdateMessage(editedSession);

      if (this.state.trackingSessions.includes(session.id))
        sendEndTrackingByWindowDeleteMessage(session.id, winId);

      this.openNotification({
        message: browser.i18n.getMessage("sessionWindowDeletedLabel"),
        type: "warn",
        buttonLabel: browser.i18n.getMessage("undoLabel"),
        onClick: sendUndoMessage
      });
    } catch (e) {
      this.openNotification({
        message: browser.i18n.getMessage("failedDeleteSessionWindowLabel"),
        type: "error"
      });
    }
  };

  removeTab = async (session, winId, tabId) => {
    try {
      const editedSession = deleteTab(session, winId, tabId);
      await sendSessionUpdateMessage(editedSession);
      this.openNotification({
        message: browser.i18n.getMessage("sessionTabDeletedLabel"),
        type: "warn",
        buttonLabel: browser.i18n.getMessage("undoLabel"),
        onClick: sendUndoMessage
      });
    } catch (e) {
      this.openNotification({
        message: browser.i18n.getMessage("failedDeleteSessionTabLabel"),
        type: "error"
      });
    }
  };

  openNotification = notification => {
    log.info(logDir, "openNotification()", notification);
    this.setState({
      notification: {
        key: Date.now(),
        ...notification
      }
    });
  };

  openMenu = (x, y, itemsComponent) => {
    log.info(logDir, "openMenu()", itemsComponent);
    this.lastFocusedElement = document.activeElement;
    this.setState({
      menu: {
        isOpen: true,
        x: x,
        y: y,
        items: itemsComponent
      }
    });
  };

  closeMenu = () => {
    this.setState({
      menu: {
        isOpen: false,
        x: this.state.menu.x,
        y: this.state.menu.y,
        items: this.state.menu.items
      }
    });
    this.lastFocusedElement?.focus();
  };

  openModal = (title, contentComponent) => {
    if (this.modalBusy) return;
    log.info(logDir, "openModal", title);
    this.lastFocusedElement = document.activeElement;
    this.setState({
      modal: {
        isOpen: true,
        isBusy: false,
        key: ++this.modalKey,
        title: title,
        content: contentComponent
      }
    });
  };

  closeModal = () => {
    if (this.modalBusy) return;
    this.setState(
      {
        modal: {
          isOpen: false,
          title: this.state.modal.title,
          content: this.state.modal.content
        }
      },
      () => {
        const target = this.lastFocusedElement?.isConnected
          ? this.lastFocusedElement
          : this.sessionsAreaElement.current?.querySelector(".isSelected .selectButton") ||
            this.liveEntryElement.current;
        target?.focus();
      }
    );
  };

  setModalBusy = isBusy => {
    this.modalBusy = isBusy;
    this.setState(previous => ({ modal: { ...previous.modal, isBusy } }));
  };

  openSaveDialog = () => {
    if (this.modalBusy) return;
    this.openModal(
      browser.i18n.getMessage("saveSessionLabel"),
      <SaveSessionModalContent
        saveSession={this.saveSession}
        closeModal={this.closeModal}
        setBusy={this.setModalBusy}
      />
    );
    this.lastFocusedElement = this.saveButtonElement.current;
  };

  render() {
    return (
      <div
        id="popupPage"
        className={this.state.isInTab ? "isInTab" : ""}
        onClick={this.state.menu.isOpen ? this.closeMenu : null}
        onContextMenu={this.state.menu.isOpen ? this.closeMenu : null}
      >
        <Notification notification={this.state.notification} />
        <Header
          openModal={this.openModal}
          openNotification={this.openNotification}
          syncStatus={this.state.syncStatus}
          needsSync={this.state.needsSync}
          undoStatus={this.state.undoStatus}
        />
        <div id="contents">
          <div className="column sidebar" style={{ width: `${this.state.sidebarWidth}px` }}>
            <OptionsArea
              sessions={this.state.sessions || []}
              filterValue={this.state.filterValue}
              sortValue={this.state.sortValue}
              searchValue={this.state.searchValue}
              changeSearchWord={this.changeSearchWord}
              changeFilter={this.changeFilterValue}
              changeSort={this.changeSortValue}
              optionsAreaRef={this.optionsAreaElement}
              searchBarRef={this.searchBarElement}
              sessionsAreaRef={this.sessionsAreaElement}
            />
            <CurrentSession
              session={this.state.liveSession}
              selected={this.state.selectedSession.isLive}
              loading={this.state.liveLoading}
              error={this.state.liveError}
              onSelect={() => this.selectSession(LIVE_SESSION_ID)}
              onRetry={() => this.liveObserver?.refresh()}
              buttonRef={this.liveEntryElement}
              onKeyDown={this.handleCurrentKeyDown}
              now={this.state.dateNow}
            />
            <Error error={this.state.error} />
            <SessionsArea
              sessions={this.state.sessions || []}
              selectedSessionId={this.state.selectedSession.id || ""}
              filterValue={this.state.filterValue}
              sortValue={this.state.sortValue}
              searchWords={this.state.searchWords}
              searchedSessionIds={this.state.searchedSessionIds || []}
              trackingSessions={this.state.trackingSessions}
              removeSession={this.removeSession}
              selectSession={this.selectSession}
              openMenu={this.openMenu}
              focusSearch={this.focusSearch}
              now={this.state.dateNow}
              isInitSessions={this.state.isInitSessions}
              error={this.state.error}
              sessionsAreaRef={this.sessionsAreaElement}
              optionsAreaRef={this.optionsAreaElement.current}
            />
          </div>
          <div className="column">
            <SessionDetailsArea
              session={this.state.selectedSession}
              openSaveDialog={this.openSaveDialog}
              saveButtonRef={this.saveButtonElement}
              now={this.state.dateNow}
              liveError={this.state.liveError}
              liveLoading={this.state.liveLoading}
              searchWords={
                this.state.searchedSessionIds.includes(this.state.selectedSession.id)
                  ? this.state.searchWords
                  : []
              }
              tagList={this.state.tagList}
              isTracking={this.state.trackingSessions.includes(this.state.selectedSession.id)}
              removeSession={this.removeSession}
              removeWindow={this.removeWindow}
              removeTab={this.removeTab}
              openMenu={this.openMenu}
              openModal={this.openModal}
              closeModal={this.closeModal}
            />
          </div>
        </div>
        <Menu menu={this.state.menu} />
        <Modal modal={this.state.modal} closeModal={this.closeModal} />
      </div>
    );
  }
}
