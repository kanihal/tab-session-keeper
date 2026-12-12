import browser from "webextension-polyfill";
import { buildLiveSession } from "../common/liveSession";
import { getSettings } from "../settings/settings";
import { returnReplaceParameter } from "./replace";

export const getLiveSession = async () => {
  const windows = await browser.windows.getAll({ populate: true });
  return buildLiveSession(windows, {
    includePrivate: getSettings("ifSavePrivateWindow"),
    name: browser.i18n.getMessage("currentSessionLabel"),
    normalizeUrl: url => {
      try {
        const original = returnReplaceParameter(url);
        return original.isReplaced ? original.url || url : url;
      } catch (e) {
        return url;
      }
    }
  });
};
