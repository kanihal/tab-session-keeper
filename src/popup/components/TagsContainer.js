import React, { Component } from "react";
import browser from "webextension-polyfill";
import { sendTagRemoveMessage, sendTagAddMessage } from "../actions/controlSessions";
import { generateTagLabel, generateTagIcon, isAutoTag } from "../actions/generateTagLabel";
import TagInputModalContent from "./TagInputModalContent";
import PlusIcon from "../icons/plus.svg";
import TagIcon from "../icons/tag.svg";
import "../styles/TagsContainer.scss";

export default class TagsContainer extends Component {
  constructor(props) {
    super(props);
  }

  addTag = tagName => {
    if (tagName.trim() === "") return;
    sendTagAddMessage(this.props.sessionId, tagName);
  };

  handleAddTagClick = () => {
    const { tagList, closeModal } = this.props;
    const title = browser.i18n.getMessage("addTagLabel");
    const content = (
      <TagInputModalContent onSave={this.addTag} closeModal={closeModal} tagList={tagList} />
    );
    this.props.openModal(title, content);
  };

  render() {
    const { sessionId, tags, isTracking } = this.props;
    return (
      <div className="tagsContainer">
        {!tags.some(isAutoTag) && (
          <div className="tag manual">
            <span>{browser.i18n.getMessage("manualTagLabel")}</span>
          </div>
        )}
        {tags.map((tag, index) => (
          <div
            className={`tag ${isAutoTag(tag) ? tag : ""} ${isTracking ? "isTracking" : ""}`}
            key={index}
          >
            {generateTagIcon(tag)}
            <span>{generateTagLabel(tag)}</span>
            <button
              className="removeTagButton"
              onClick={() => {
                sendTagRemoveMessage(sessionId, tag);
              }}
              title={browser.i18n.getMessage("removeTagLabel")}
            >
              <PlusIcon />
            </button>
          </div>
        ))}
        <button className="addTagButton" onClick={this.handleAddTagClick}>
          <TagIcon />
          <span>{browser.i18n.getMessage("addTagLabel")}</span>
        </button>
      </div>
    );
  }
}
