import React, { Component } from "react";
import ReactDOM from "react-dom";
import browser from "webextension-polyfill";
import SessionDate from "./SessionDate";
import { getSettings } from "src/settings/settings";
import { sendOpenMessage } from "../actions/controlSessions";
import generateWindowsInfo from "../actions/generateWindowsInfo";
import NameContainer from "./NameContainer";
import TagsContainer from "./TagsContainer";
import DetailsContainer from "./DetailsContainer";
import SessionMenuItems from "./SessionMenuItems";
import OpenMenuItems from "./OpenMenuItems";
import MenuIcon from "../icons/menu.svg";
import NewWindowIcon from "../icons/newWindow.svg";
import DeleteIcon from "../icons/delete.svg";
import PlusIcon from "../icons/plus.svg";
import "../styles/SessionDetailsArea.scss";

const getOpenButtonTitle = () => {
  const defaultBehavior = getSettings("openButtonBehavior");
  switch (defaultBehavior) {
    case "openInNewWindow":
      return browser.i18n.getMessage("openInNewWindowLabel");
    case "openInCurrentWindow":
      return browser.i18n.getMessage("openInCurrentWindowLabel");
    case "addToCurrentWindow":
      return browser.i18n.getMessage("addToCurrentWindowLabel");
    default:
      return "";
  }
};

export default class SessionDetailsArea extends Component {
  constructor(props) {
    super(props);
  }

  handleMenuClick = e => {
    const rect = e.target.getBoundingClientRect();
    const { x, y } = { x: e.pageX || rect.x, y: e.pageY || rect.y };
    this.props.openMenu(
      x,
      y,
      <SessionMenuItems session={this.props.session} isTracking={this.props.isTracking} />
    );
  };

  handleOpenClick = () => {
    const defaultBehavior = getSettings("openButtonBehavior");
    sendOpenMessage(this.props.session.id, defaultBehavior);
  };

  handleOpenRightClick = e => {
    const rect = e.target.getBoundingClientRect();
    const { x, y } = { x: e.pageX || rect.x, y: e.pageY || rect.y };
    this.props.openMenu(x, y, <OpenMenuItems session={this.props.session} />);
    e.preventDefault();
  };

  handleRemoveClick = () => {
    this.props.removeSession(this.props.session.id);
  };

  render() {
    const {
      session,
      searchWords,
      isTracking,
      removeWindow,
      removeTab,
      openModal,
      closeModal,
      tagList,
      openMenu
    } = this.props;

    if (!session.id)
      return (
        <div id="sessionDetailArea">
          <div className="noSession">
            <p>{browser.i18n.getMessage("noSessionSelectedLabel")}</p>
          </div>
        </div>
      );

    return (
      <div id="sessionDetailArea" ref="sessionDetailArea">
        <div className="sessionHeader">
          <div className={`lineContainer ${session.isLive ? "liveSessionHeader" : ""}`}>
            {session.isLive ? (
              <span className="sessionName">{session.name}</span>
            ) : (
              <NameContainer
                sessionId={session.id}
                sessionName={session.name}
                openModal={openModal}
                closeModal={closeModal}
              />
            )}
            {session.isLive && (
              <button
                className="saveSessionButton"
                onClick={this.props.openSaveDialog}
                ref={this.props.saveButtonRef}
              >
                <PlusIcon aria-hidden="true" />
                {browser.i18n.getMessage("saveLabel")}
              </button>
            )}
            {!session.isLive && (
              <button
                className="menuButton"
                onClick={this.handleMenuClick}
                title={browser.i18n.getMessage("menuLabel")}
              >
                <MenuIcon />
              </button>
            )}
          </div>
          <div className="lineContainer">
            {session.isLive ? (
              <span className="liveBadge">{browser.i18n.getMessage("liveLabel")}</span>
            ) : (
              <TagsContainer
                sessionId={session.id}
                tags={session.tag}
                tagList={tagList}
                isTracking={isTracking}
                openModal={openModal}
                closeModal={closeModal}
              />
            )}
            <SessionDate timestamp={session.date} now={this.props.now} isLive={session.isLive} />
          </div>

          <div className="lineContainer">
            <span className="windowsInfo">
              {generateWindowsInfo(session.windowsNumber, session.tabsNumber)}
            </span>

            {!session.isLive && (
              <div className="buttonsContainer">
                <button
                  className="open"
                  onClick={this.handleOpenClick}
                  onContextMenu={this.handleOpenRightClick}
                  title={getOpenButtonTitle()}
                >
                  <NewWindowIcon />
                  <span>{browser.i18n.getMessage("open")}</span>
                </button>
                <button className="remove" onClick={this.handleRemoveClick}>
                  <DeleteIcon />
                  <span>{browser.i18n.getMessage("remove")}</span>
                </button>
              </div>
            )}
          </div>
        </div>
        {session.isLive && this.props.liveLoading && (
          <p role="status">{browser.i18n.getMessage("loadingLabel")}</p>
        )}
        {session.isLive && this.props.liveError && (
          <p className="liveError" role="status">
            {browser.i18n.getMessage("liveRefreshFailedLabel")}
          </p>
        )}
        <DetailsContainer
          session={session}
          searchWords={searchWords}
          removeWindow={removeWindow}
          removeTab={removeTab}
          openMenu={openMenu}
        />
      </div>
    );
  }
}
