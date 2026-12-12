import React, { Component } from "react";
import ReactDOM from "react-dom";
import browser from "webextension-polyfill";
import PlusIcon from "../icons/plus.svg";
import "../styles/Modal.scss";

export default class Modal extends Component {
  constructor(props) {
    super(props);
    this.state = {};
  }

  focusModal = () => {
    this.focusTimer = setTimeout(() => {
      if (!this.props.modal.isOpen) return;
      const modal = ReactDOM.findDOMNode(this.refs.modal);
      const closeButton = modal.querySelector("button");
      const focusElementInContent = modal
        .querySelector(".modalContent")
        .querySelector("input, button, a");
      if (focusElementInContent) focusElementInContent.focus();
      else closeButton.focus();
    }, 0);
  };

  loopFocus = e => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (!this.props.modal.isBusy) this.props.closeModal();
      return;
    }
    const isNextFocus = e.key === "Tab" && !e.shiftKey;
    const isPrevFocus = e.key === "Tab" && e.shiftKey;
    if (!isNextFocus && !isPrevFocus) return;

    const modal = ReactDOM.findDOMNode(this.refs.modal);
    const focusElements = modal.querySelectorAll(
      "input:not([disabled]), button:not([disabled]), a[href]"
    );
    const firstElement = focusElements[0];
    const lastElement = focusElements[focusElements.length - 1];
    if (!firstElement) {
      e.preventDefault();
      modal.focus();
      return;
    }

    if (isNextFocus && document.activeElement == lastElement) {
      e.preventDefault();
      firstElement.focus();
    } else if (isPrevFocus && document.activeElement == firstElement) {
      e.preventDefault();
      lastElement.focus();
    }
  };

  stopPropagation = e => {
    e.stopPropagation();
  };

  componentDidUpdate(previous) {
    if (
      this.props.modal.isOpen &&
      (!previous.modal.isOpen || previous.modal.key !== this.props.modal.key)
    ) {
      this.focusModal();
    } else if (this.props.modal.isOpen && this.props.modal.isBusy && !previous.modal.isBusy) {
      this.refs.modal.focus();
    } else if (this.props.modal.isOpen && !this.props.modal.isBusy && previous.modal.isBusy) {
      this.focusModal();
    }
  }

  componentWillUnmount() {
    clearTimeout(this.focusTimer);
  }

  render() {
    const { modal, closeModal } = this.props;
    return (
      <div
        id="modalBackground"
        className={modal.isOpen ? "isOpen" : "isClose"}
        aria-hidden={!modal.isOpen}
        onClick={closeModal}
      >
        <div
          id="modal"
          ref="modal"
          role="dialog"
          tabIndex="-1"
          aria-modal="true"
          aria-labelledby="modalTitle"
          onKeyDown={this.loopFocus}
          onClick={this.stopPropagation}
        >
          <div className="modalHeader">
            <div className="modalTitle" id="modalTitle">
              {modal.title}
            </div>
            <button
              className="closeModalButton"
              title={browser.i18n.getMessage("closeLabel")}
              onClick={closeModal}
              disabled={modal.isBusy}
            >
              <PlusIcon />
            </button>
          </div>
          <hr />
          <div className="modalContent" key={modal.key}>
            {modal.isOpen ? modal.content : null}
          </div>
        </div>
      </div>
    );
  }
}
