# <sub><img src="/src/icons/icon.svg" width=48px height=48px></sub> Tab Session Keeper

Save and restore your browser windows and tabs as sessions, manually or automatically.

<img src="store/screenshot-1-current-session.png" width="640px">

- **Current session, live:** every open window and tab, with jump-to and close.
- **One-click save** with a name that defaults to the day, date and time.
- **Automatic saving** on a timer, when a window closes and when the browser exits.
- **Search, filter and sort**, with relative dates ("yesterday", "2 weeks ago").
- **Import, export and local backups.** No accounts, no cloud, no data leaves your device.

Tab Session Keeper is a fork of [Tab Session Manager](https://github.com/sienori/Tab-Session-Manager) by Sienori, licensed under the [Mozilla Public License 2.0](LICENSE).

## Build

> Required: Node 24.13.0, npm 11.7.0

1. `npm install`
2. `npm run build`: the Chrome package is written to `dist/`, the unpacked extension to `temp/chrome`
3. `npm test` runs the tests; `npm run watch-dev` builds a development copy into `dev/`

### Load in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**
2. Click **Load unpacked** and choose `temp/chrome` (or `dev/chrome` for the development build)

## Privacy policy

See [PRIVACY.md](PRIVACY.md).
