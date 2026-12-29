# 🧰 Console Organizer – Chrome DevTools Extension

A lightweight, zero-dependency Chrome **DevTools extension** (Manifest V3) that enhances the browser console with **regex & inverted search, match navigation, grouped repeated logs, timestamps, interactive JSON trees, and export**.

---

## ✨ Features

* **DevTools-themed UI** — automatically matches Chrome's light or dark theme (`chrome.devtools.panels.themeName`)
* **Advanced search & highlight**
  * Plain text or **Regex** mode (`.*`) with live syntax validation
  * **Case-sensitive** (`Aa`) and **Invert filter** (`!`) toggles
  * **Jump to Next / Previous match** with live match counter (`1 / N`)
  * Automatically expands nested objects containing search matches
* **Log level filters with live counts** — `log`, `info`, `warn`, `error`, `debug`
* **Global error capture** — catches uncaught `error` and `unhandledrejection` events
* **Interactive JSON tree viewer** — expand/collapse nested objects, arrays, `Map`, `Set`, and `Error` stack traces (state persists across renders)
* **Safe serialization** — handles circular references, `BigInt`, `Symbol`, `undefined`, `NaN`/`Infinity`, `Date`, `RegExp`, functions, and DOM nodes without breaking the page
* **Group similar logs** — collapses consecutive identical logs with a repeat badge (`×N`)
* **Timestamps & caller source** — toggleable `HH:MM:SS.mmm` timestamps with delta tooltip (`+142ms`) and caller file/line display
* **Preserve log across reloads** — keeps logs with navigation markers and automatically re-injects the capture hook on navigation
* **Pause / Resume capture** & **Auto-scroll lock**
* **Copy & Export** — hover copy button on every row, plus export visible logs as **JSON** or **TXT**
* **Persistent preferences** — filter toggles and UI options are saved in `localStorage`

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+F` / `Cmd+F` | Focus search filter |
| `Enter` (in search) | Next match |
| `Shift+Enter` (in search) | Previous match |
| `Escape` (in search) | Clear filter (or blur if empty) |
| `Ctrl+L` / `Cmd+L` | Clear all logs |

---

## 🚀 Installation (Developer Mode)

1. Clone or download this repository
2. Open Chrome and go to `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select the project folder
5. Open DevTools on any webpage and select the **Console Organizer** tab

*(If you already had it loaded, click the **Reload** icon on the extension card and reopen DevTools.)*

---

## 🧩 How It Works

* Injects a versioned, lightweight hook into the inspected page via `chrome.devtools.inspectedWindow.eval`
* Wraps `console.log`, `info`, `warn`, `error`, and `debug` (while preserving the original console behavior) plus global error listeners
* Streams only new entries incrementally using a monotonic sequence ID with a bounded ring buffer (`2000` logs in-page, `5000` in-panel)
* Re-attaches automatically on page navigation

---

## ⚠️ Limitations

* Only captures logs emitted after the panel is opened (or after navigation)
* Restricted pages (`chrome://`, Chrome Web Store, etc.) do not allow DevTools `eval` injection
* Not intended for production logging
