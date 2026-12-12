// Local UI fixture only: no production browser or saved-session data is accessed.
import browser from "../fixtures/browser";
import "../../src/popup/index";

window.sessionPreview = browser.preview;
const controls = document.createElement("div");
controls.setAttribute("aria-label", "Preview controls");
controls.style.cssText =
  "position:fixed;bottom:4px;right:12px;z-index:20;display:flex;gap:6px;background:#eee;color:#222;padding:4px;border-radius:3px;font:11px sans-serif";
const label = document.createElement("span");
label.textContent = "Synthetic preview";
controls.appendChild(label);
for (const [text, action] of [
  ["Add live tab", () => browser.preview.addTab()],
  ["Close second window", () => browser.preview.removeWindow(22)],
  ["Fail saves", () => browser.preview.failSaves(true)],
  ["Allow saves", () => browser.preview.failSaves(false)],
  ["Fail refresh", () => browser.preview.failRefresh(true)],
  ["Allow refresh", () => browser.preview.failRefresh(false)]
]) {
  const button = document.createElement("button");
  button.textContent = text;
  button.onclick = action;
  controls.appendChild(button);
}
// ?clean hides the controls, e.g. for store screenshots
if (!new URLSearchParams(location.search).has("clean")) document.body.appendChild(controls);
