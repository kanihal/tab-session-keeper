import React from "react";
import browser from "webextension-polyfill";
import moment from "moment";
import { getSettings } from "src/settings/settings";
import { getRelativeDate } from "../../common/relativeDate";
import "../styles/SessionDate.scss";

export default ({ timestamp, now, isLive = false }) => {
  if (timestamp == null || !moment(timestamp).isValid()) return null;
  return (
    <time className="sessionDate" dateTime={new Date(timestamp).toISOString()}>
      <span className="relativeDate">
        {isLive && `${browser.i18n.getMessage("updatedLabel")} · `}
        {getRelativeDate(timestamp, now, browser.i18n.getUILanguage())}
      </span>
      <span className="absoluteDate">{moment(timestamp).format(getSettings("dateFormat"))}</span>
    </time>
  );
};
