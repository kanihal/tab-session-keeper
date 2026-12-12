import React from "react";
import browser from "webextension-polyfill";
import generateWindowsInfo from "../actions/generateWindowsInfo";
import SessionDate from "./SessionDate";
import "../styles/SessionItem.scss";

export default ({
  session,
  selected,
  loading,
  error,
  onSelect,
  onRetry,
  buttonRef,
  onKeyDown,
  now
}) => (
  <div className={`sessionItem currentSession ${selected ? "isSelected" : ""}`}>
    <button
      className="selectButton"
      ref={buttonRef}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      aria-pressed={!!selected}
    >
      <span className="currentSessionTitle">
        <span className="name">{session.name}</span>
        <span className="liveBadge">{browser.i18n.getMessage("liveLabel")}</span>
      </span>
      <span className="lineContainer">
        <span className="windowsInfo">
          {loading
            ? browser.i18n.getMessage("loadingLabel")
            : generateWindowsInfo(session.windowsNumber, session.tabsNumber)}
        </span>
        {!loading && <SessionDate timestamp={session.date} now={now} isLive />}
      </span>
    </button>
    {error && (
      <div className="liveError" role="status">
        <span>{browser.i18n.getMessage("liveRefreshFailedLabel")}</span>
        <button onClick={onRetry}>{browser.i18n.getMessage("retryLabel")}</button>
      </div>
    )}
  </div>
);
