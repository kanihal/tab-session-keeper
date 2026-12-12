import React from "react";
import browser from "webextension-polyfill";
import { Link, withRouter } from "react-router-dom";
import browserInfo from "browser-info";
import "../styles/SideBar.scss";

const isValidShortcuts = browserInfo().name == "Firefox" && browserInfo().version >= 60;

const SideBar = props => (
  <div className="sideBar">
    <ul>
      <li
        className={`sideBarItem ${
          ["/sessions", "/shortcuts"].every(path => path != props.location.pathname)
            ? "selected"
            : ""
        }`}
      >
        <Link to="/settings">{browser.i18n.getMessage("settingsLabel")}</Link>
      </li>
      <li className={`sideBarItem ${props.location.pathname == "/sessions" ? "selected" : ""}`}>
        <Link to="/sessions">{browser.i18n.getMessage("sessionsLabel")}</Link>
      </li>
      {isValidShortcuts && (
        <li className={`sideBarItem ${props.location.pathname == "/shortcuts" ? "selected" : ""}`}>
          <Link to="/shortcuts">{browser.i18n.getMessage("shortcutsLabel")}</Link>
        </li>
      )}
    </ul>
  </div>
);

export default withRouter(SideBar);
