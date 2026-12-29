# Chrome Web Store submission: Tab Session Keeper

Everything for the developer dashboard is in this folder. Paste each block into the matching field.

| Dashboard field            | File                                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------------------- |
| Package (zip)              | `tab_session_keeper-for-chrome-7.5.2.zip`                                                       |
| Store icon (128×128)       | `icon-128.png`                                                                                  |
| Screenshots (1280×800)     | `screenshot-1-current-session.png`, `screenshot-2-light-theme.png`, `screenshot-3-settings.png` |
| Small promo tile (440×280) | `promo-small-440x280.png`                                                                       |

Steps: **Add new item** → upload the zip → fill **Store listing**, **Privacy** and **Distribution** → **Submit for review**.

---

## Store listing

**Name and summary** come from the zip automatically:

- Name: Tab Session Keeper
- Summary: Save and restore the state of windows and tabs. It also supports automatic saving.

**Category:** Productivity → Workflow & Planning

**Language:** English

**Description:**

```
Tab Session Keeper saves your open windows and tabs as sessions, so you can close them and bring them back later exactly as they were.

FEATURES
• Current session, live: see every open window and tab at a glance. Click a tab to jump to it, or close tabs and windows straight from the list.
• One-click save: name a snapshot of what's open. The name defaults to the day, date and time.
• Automatic saving: keep sessions regularly, whenever a window closes, and when the browser exits, with overall and per-day limits you choose for regular saves.
• Search, filter and sort: find sessions by name or tab title, filter by tag, sort by date, name or number of tabs.
• Clear dates: sessions are grouped by week, and every session shows "today", "yesterday" or "2 weeks ago" next to the exact date and time.
• Restore your way: open a session in a new window, in the current window, or add it to the current window.
• Colour-coded tags show at a glance whether a session was saved manually or automatically.
• Add your own tags, rename, edit and undo for saved sessions.
• Import and export sessions as files, plus automatic local backups.
• Tab group and Tree Style Tab support, light and dark themes.

PRIVACY
Sessions and settings are stored locally in your browser. There is no account, cloud sync, advertising or analytics. Displaying website icons can contact the websites hosting those icons. URL-list imports use Google's favicon service.

Based on the open-source Tab Session Manager by Sienori, licensed under the Mozilla Public License 2.0.
Source code: https://github.com/kanihal/tab-session-keeper
```

---

## Privacy

**Single purpose description:**

```
Save, view and restore the user's browser windows and tabs as named sessions, manually or automatically.
```

**Permission justifications:**

| Permission             | Justification                                                                                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tabs`                 | `Reads the titles, URLs and icons of open tabs and windows to save them as sessions, show the current session, restore saved sessions and close tabs the user removes.` |
| `storage`              | `Stores the user's settings and saved sessions locally in the browser.`                                                                                                 |
| `unlimitedStorage`     | `Users can keep thousands of saved sessions, which exceeds the default local storage quota.`                                                                            |
| `downloads`            | `Exports sessions and automatic backups as JSON files to the user's Downloads folder.`                                                                                  |
| `alarms`               | `Schedules periodic automatic saves and backups at the interval the user sets.`                                                                                         |
| `offscreen`            | `Creates the file data for session exports, which the background service worker cannot do on its own.`                                                                  |
| `tabGroups` (optional) | `Saves and restores tab groups, only after the user turns this on in settings.`                                                                                         |

**Host permissions:** none requested.

**Are you using remote code?** No, I am not using remote code.

**Data usage:**

- Check **Web history**. The extension stores the titles and URLs of the user's tabs, though only on the device.
- Check all three certifications: not sold to third parties, not used for purposes unrelated to the single purpose, and not used to determine creditworthiness or for lending.

**Privacy policy URL:**

```
https://github.com/kanihal/tab-session-keeper/blob/master/PRIVACY.md
```

**Official URL / Support URL** (optional): `https://github.com/kanihal/tab-session-keeper`

---

## Distribution

- **Payments:** Free
- **Visibility:**
  - **Public:** anyone can find it in the store.
  - **Unlisted:** only people with the link can install it. This is the simplest choice for personal use.
  - **Private:** only accounts you add as testers.
- **Regions:** All regions
