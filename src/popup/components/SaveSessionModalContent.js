import React, { Component } from "react";
import browser from "webextension-polyfill";
import { getSettings } from "src/settings/settings";
import "../styles/TextInputModalContent.scss";

export default class SaveSessionModalContent extends Component {
  state = {
    // e.g. "Saturday, 12 Dec 2026, 5:10 PM", in the browser's locale
    name: new Date().toLocaleString(undefined, {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
    }),
    saving: false,
    error: false
  };
  mounted = false;

  componentDidMount() {
    this.mounted = true;
  }

  componentWillUnmount() {
    this.mounted = false;
  }

  handleSubmit = async event => {
    event.preventDefault();
    const name = this.state.name.trim();
    if (!name || this.saving) return;
    this.saving = true;
    this.props.setBusy(true);
    this.setState({ saving: true, error: false });
    try {
      const saved = await this.props.saveSession(name, getSettings("saveButtonBehavior"));
      if (!this.mounted) return;
      if (!saved) throw new Error("Save failed");
      this.props.setBusy(false);
      this.props.closeModal();
    } catch (e) {
      if (!this.mounted) return;
      this.saving = false;
      this.props.setBusy(false);
      if (this.mounted) this.setState({ saving: false, error: true });
    }
  };

  render() {
    const { name, saving, error } = this.state;
    return (
      <div className="textInputModalContent">
        <form onSubmit={this.handleSubmit}>
          <label htmlFor="sessionName">{browser.i18n.getMessage("inputSessionNameLabel")}</label>
          <input
            id="sessionName"
            value={name}
            disabled={saving}
            onChange={event => this.setState({ name: event.target.value })}
            onFocus={event => event.target.select()}
            autoComplete="off"
            spellCheck={false}
            required
          />
          {error && (
            <p className="saveError" role="alert">
              {browser.i18n.getMessage("failedSaveSessionLabel")}
            </p>
          )}
          <div className="buttons">
            <button type="button" disabled={saving} onClick={this.props.closeModal}>
              {browser.i18n.getMessage("cancelLabel")}
            </button>
            <button type="submit" className="saveButton" disabled={saving || !name.trim()}>
              {browser.i18n.getMessage(saving ? "savingLabel" : "saveLabel")}
            </button>
          </div>
        </form>
      </div>
    );
  }
}
