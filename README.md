# 🧰 Console Organizer – Chrome DevTools Extension

A lightweight, zero-dependency Chrome **DevTools extension** (Manifest V3) that automatically captures logs from page load (`document_start`) and enhances the browser console with **custom `%c` styling, color rules, extra console methods, filter presets, pin & JSON diff, watch alerts, and source link navigation**.

---

## ✨ Features

* **Automatic Capture (no need to keep the tab open)**
  * Injects `content-hook.js` in the `MAIN` world at `document_start`
  * Buffers up to `2000` logs per page even when DevTools is closed — open **Console Organizer** anytime to inspect them
  * Fallback injection via `chrome.devtools.inspectedWindow.eval` for tabs opened before install/reload
* **Top extension toolbar status icon**
  * Shows enabled/disabled capture state and live red error count badge exclusively on Chrome's top extension icon
* **Custom Styling & Color Rules**
  * **Native `%c` CSS styling** (plus `%s`, `%d`, `%i`, `%f`, `%o`, `%O`) rendered safely with an allowlisted CSS sanitizer
  * **Custom Color Rules** — match text/regex/level to apply custom row background, text color, accent border, and badge label (with live preview and JSON import/export)
  * **Auto-color** — automatically tints `[TAG]` prefixes, HTTP methods (`GET`, `POST`, etc.), status codes (`2xx`/`4xx`/`5xx`), and URLs
  * Built-in **Guide** modal with copy-paste examples and a **Run Demo Logs** button
* **Expanded Console Methods**
  * `console.log`, `info`, `warn`, `error`, `debug`
  * `console.table()` — interactive sortable data table
  * `console.group()` / `groupCollapsed()` / `groupEnd()` — nested collapsible groups (auto-reveal on search hits)
  * `console.time()` / `timeLog()` / `timeEnd()`
  * `console.count()` / `countReset()`
  * `console.assert()` and `console.trace()` with expandable stack traces
  * Global `error` and `unhandledrejection` capture
* **Advanced Search & Filter Presets**
  * Plain text, **Regex** (`.*`), **Case-sensitive** (`Aa`), **Invert** (`!`), and Next/Previous match navigation (`1 / N`)
  * Structured tokens: `level:error`, `src:api.js`, `-src:hmr`, `-exclude`
  * **Saved Filter Presets** — save and apply filter configurations in one click from the toolbar chip bar
* **Interactive JSON Tree Actions**
  * Expand/collapse nested objects, arrays, `Map`, `Set`, and `Error` stacks
  * Hover any node to **Copy value** or **Copy path** (e.g. `data.items[0].id`)
  * Global **Expand all / Collapse all** buttons (`⊞` / `⊟`)
* **Pin / Bookmark & JSON Diff**
  * Pin important rows (`☆`/`★`) and filter with the **★ Pinned** chip
  * Select any two logs (**Diff** button) to compare payloads side-by-side with `+added`, `-removed`, `~changed` stats and exact property paths
* **Watch Alerts**
  * Define regex/text/level watch rules to highlight incoming matches, show batched toasts, track hit counts, and optionally send desktop notifications
* **Source Link Navigation**
  * Click any row's source file/line link to jump straight to that location in DevTools **Sources** (with copy fallback)
* **API Interceptor (fetch & XMLHttpRequest)**
  * Auto-discovers unique API domains on the page and populates the **API Domain dropdown** (selection saved per site)
  * Configurable in the **API Interceptor** modal tab: toggle requests/responses, failures only, ignore `OPTIONS` & static assets, GraphQL `operationName` labels, headers, query params, request/response bodies, and automatic sensitive header redaction (`Authorization`, `Cookie`, `x-api-key`)
  * Highlights **SLOW** requests (configurable threshold) and **DUP** duplicate calls fired within 2 seconds
  * One-click row actions: **cURL**, **fetch()**, and **Diff prev** (compares against the previous call to the same endpoint in JSON Diff)
  * Dedicated **API** chip and structured filter tokens: `method:POST`, `status:4xx`, `domain:api.example.com`, `slow:>500`
* **Rich Exports & Session Import**
  * Export visible logs as **JSON**, **TXT**, **HTML** (preserves colors & badges), **CSV**, or **Markdown**
  * **Import** exported JSON sessions back into Console Organizer (restores API logs, domains, tables, groups, and diff support for bug reports)

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+F` / `Cmd+F` | Focus search filter |
| `Enter` (in search) | Next match |
| `Shift+Enter` (in search) | Previous match |
| `Escape` | Close open modal, or clear/blur search filter |
| `Ctrl+L` / `Cmd+L` | Clear all logs |

---

## 🚀 Installation (Developer Mode)

1. Clone or download this repository
2. Open Chrome and go to `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select the project folder
5. Reload any already-open page so `document_start` capture activates
6. Open DevTools and select the **Console Organizer** tab (open **Guide → Run Demo Logs** to test every feature right away)

---

## ⚠️ Limitations

* Restricted pages (`chrome://`, Chrome Web Store, etc.) do not allow content script or DevTools injection
* Logs captured before opening the panel are limited by the in-page ring buffer (`2000` entries per page; `5000` in-panel)
* For `file://` URLs, enable **Allow access to file URLs** on the extension card in `chrome://extensions`
* Not intended for production logging
