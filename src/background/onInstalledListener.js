import log from "loglevel";
import { initShortcuts } from "./keyboardShortcuts";
import { init } from "./background";
import updateOldSessions from "./updateOldSessions";
import { setSessionStartTime } from "./save";
import { setAutoSave } from "./autoSave";

const logDir = "background/onInstalledListener";

export default async details => {
  if (details.reason != "install" && details.reason != "update") return;
  await init();
  await setSessionStartTime();
  log.info(logDir, "onInstalledListener()", details);
  initShortcuts();
  await updateOldSessions();
  setAutoSave();
};
