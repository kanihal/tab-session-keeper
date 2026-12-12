# Session Manager UI Implementation Plan

> Execute the approved chat design inline, using test-first behavior checks and a fresh whole-change review.

**Goal:** Make saved sessions easier to find and save, with the running browser session pinned first.

**Architecture:** Share the popup/full-page React screen. Keep live browser inventory outside IndexedDB, refreshed through a read-only runtime request and a lifecycle-owned event observer. Share calendar-relative date formatting.

**Constraints:** Preserve user data, retention rules, themes, existing save-scope preference, and private-window preference. No extension installation or OAuth changes.

## Task 1: Live inventory and relative dates

- [x] Add failing Node tests for privacy filtering, counts, immutability, local-day boundaries, future dates, and refresh races/cleanup.
- [x] Implement pure live-session construction, the read-only background request, debounced live observer, and relative-date helper.
- [x] Run the tests.

## Task 2: Shared screen and save dialog

- [x] Add interaction tests for permanent search, pinned live selection, refresh preserving saved selection, name-only save success/failure/cancel, and live-tab activation.
- [x] Reorganize toolbar; remove footer; add live entry, safe live details, shared dates, and async naming dialog.
- [x] Verify keyboard focus, scrolling, and listener cleanup.

## Task 3: Preview and verification

- [x] Build a popup-only local preview with synthetic browser data, without production OAuth credentials.
- [x] Exercise both views, light/dark themes, filtering, saving, and live events.
- [x] Run the whole test suite and formatting checks on changed files; obtain a fresh code review and address material findings.

## Decisions

- Search and dropdowns stay above the left session list; Save is at the top right of Current session details only.
- Dialog asks only for a name, using the existing save behavior from Settings.
- Current session includes all eligible open windows, remains pinned through filters/search/sort, and is selected on each opening.
- Live inventory includes eligible open tabs even when their URLs are excluded from saved snapshots; it respects the existing private-window preference.
- Keep changes reviewable in the working tree; do not alter the installed Chrome extension.

## Verification

- 23 automated tests pass, including async refresh, pending saves, deletion races, keyboard activation, and cached-private-data removal.
- Popup preview builds independently of OAuth under `dev/preview`; the fixture does not include an extension manifest.
- Changed files pass Prettier and whitespace checks. The full-repository formatting check reports pre-existing files outside this change.
- Fresh review findings were addressed with regression checks. Installed Chrome extension and saved records were not modified.
