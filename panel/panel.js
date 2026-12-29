(() => {
  "use strict";

  const HOOK_VERSION = 2;
  const POLL_INTERVAL_MS = 350;
  const PANEL_MAX_LOGS = 5000;
  const PREFS_KEY = "console_organizer_prefs_v1";

  const LEVEL_ICONS = {
    log: "•",
    info: "ℹ",
    warn: "⚠",
    error: "✖",
    debug: "◦",
  };

  // DOM references
  const logsEl = document.getElementById("logs");
  const filterInput = document.getElementById("filterInput");
  const searchBox = document.getElementById("searchBox");
  const matchCaseBtn = document.getElementById("matchCaseBtn");
  const regexBtn = document.getElementById("regexBtn");
  const invertBtn = document.getElementById("invertBtn");
  const clearFilterBtn = document.getElementById("clearFilterBtn");
  const matchCounterEl = document.getElementById("matchCounter");
  const prevMatchBtn = document.getElementById("prevMatchBtn");
  const nextMatchBtn = document.getElementById("nextMatchBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const pauseIcon = document.getElementById("pauseIcon");
  const resumeIcon = document.getElementById("resumeIcon");
  const clearBtn = document.getElementById("clearBtn");
  const exportFormatEl = document.getElementById("exportFormat");
  const exportBtn = document.getElementById("exportBtn");

  const levelCheckboxes = {
    log: document.getElementById("showLog"),
    info: document.getElementById("showInfo"),
    warn: document.getElementById("showWarn"),
    error: document.getElementById("showError"),
    debug: document.getElementById("showDebug"),
  };

  const levelCounts = {
    log: document.getElementById("countLog"),
    info: document.getElementById("countInfo"),
    warn: document.getElementById("countWarn"),
    error: document.getElementById("countError"),
    debug: document.getElementById("countDebug"),
  };

  const groupSimilarEl = document.getElementById("groupSimilar");
  const showTimestampsEl = document.getElementById("showTimestamps");
  const preserveLogEl = document.getElementById("preserveLog");
  const autoScrollEl = document.getElementById("autoScroll");

  const statusSummaryEl = document.getElementById("statusSummary");
  const regexErrorEl = document.getElementById("regexError");
  const hookWarningEl = document.getElementById("hookWarning");
  const pauseIndicatorEl = document.getElementById("pauseIndicator");
  const toastMessageEl = document.getElementById("toastMessage");

  // State
  let logs = [];
  let lastSeq = 0;
  let isFetching = false;
  let isPaused = false;
  let toastTimer = null;
  let activeMatchIndex = -1;
  let matchElements = [];
  let lastVisibleEntries = [];
  let statusPort = null;

  function syncExtensionIcon() {
    try {
      const tabId = chrome?.devtools?.inspectedWindow?.tabId;
      if (typeof tabId !== "number" || tabId < 0) return;

      if (!statusPort) {
        statusPort = chrome.runtime.connect({ name: "console-organizer-panel" });
        statusPort.onDisconnect.addListener(() => {
          statusPort = null;
        });
      }

      statusPort.postMessage({
        type: "SET_CAPTURE_STATE",
        tabId,
        enabled: !isPaused,
      });
    } catch {
      // Ignore extension messaging errors (e.g. during reload)
    }
  }

  // Persistent expand/collapse state across renders: key -> boolean
  const expandedPaths = new Map();

  // Toggle preferences
  const prefs = loadPrefs();

  function loadPrefs() {
    const defaults = {
      matchCase: false,
      useRegex: false,
      invert: false,
      groupSimilar: true,
      showTimestamps: true,
      preserveLog: false,
      autoScroll: true,
      exportFormat: "json",
    };
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      return { ...defaults, ...saved };
    } catch {
      return defaults;
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota or sandbox restrictions
    }
  }

  function applyTheme() {
    try {
      const themeName = chrome?.devtools?.panels?.themeName;
      if (themeName === "dark") {
        document.documentElement.dataset.theme = "dark";
      } else if (themeName === "default" || themeName === "light") {
        document.documentElement.dataset.theme = "light";
      }
    } catch {
      // Fallback to prefers-color-scheme in CSS
    }
  }

  function applyPrefsToUI() {
    matchCaseBtn.setAttribute("aria-pressed", String(prefs.matchCase));
    regexBtn.setAttribute("aria-pressed", String(prefs.useRegex));
    invertBtn.setAttribute("aria-pressed", String(prefs.invert));
    groupSimilarEl.checked = prefs.groupSimilar;
    showTimestampsEl.checked = prefs.showTimestamps;
    preserveLogEl.checked = prefs.preserveLog;
    autoScrollEl.checked = prefs.autoScroll;
    exportFormatEl.value = prefs.exportFormat === "txt" ? "txt" : "json";
    document.body.classList.toggle("hide-timestamps", !prefs.showTimestamps);
  }

  // Page-context hook script
  function buildInstallScript(paused) {
    return `
      (function () {
        const VERSION = ${HOOK_VERSION};
        const MAX_BUFFER = 2000;
        const MAX_DEPTH = 6;
        const MAX_KEYS = 100;
        const MAX_STRING = 8000;

        window.__DEVTOOLS_LOGGER_PAUSED__ = ${Boolean(paused)};

        if (
          window.__DEVTOOLS_LOGGER_INSTALLED__ &&
          window.__DEVTOOLS_LOGGER_VERSION__ === VERSION &&
          window.__DEVTOOLS_LOGGER_API__
        ) {
          return true;
        }

        window.__DEVTOOLS_LOGGER_INSTALLED__ = true;
        window.__DEVTOOLS_LOGGER_VERSION__ = VERSION;

        if (!Array.isArray(window.__DEVTOOLS_CONSOLE_LOGS__)) {
          window.__DEVTOOLS_CONSOLE_LOGS__ = [];
        }
        if (typeof window.__DEVTOOLS_LOGGER_SEQ__ !== "number") {
          window.__DEVTOOLS_LOGGER_SEQ__ = 0;
        }

        if (!window.__DEVTOOLS_LOGGER_ORIG__) {
          window.__DEVTOOLS_LOGGER_ORIG__ = {
            log: console.log.bind(console),
            info: console.info.bind(console),
            warn: console.warn.bind(console),
            error: console.error.bind(console),
            debug: console.debug.bind(console),
          };
        }

        function truncateStr(s) {
          if (s.length <= MAX_STRING) return s;
          return s.slice(0, MAX_STRING) + "… (" + (s.length - MAX_STRING) + " more chars)";
        }

        function describeNode(node) {
          if (node.nodeType === 1) {
            let desc = "<" + node.tagName.toLowerCase();
            if (node.id) desc += "#" + node.id;
            if (node.className && typeof node.className === "string") {
              const cls = node.className.trim().split(/\\s+/).filter(Boolean).slice(0, 3);
              if (cls.length) desc += "." + cls.join(".");
            }
            return desc + ">";
          }
          if (node.nodeType === 3) {
            const text = (node.nodeValue || "").trim().slice(0, 40);
            return '#text("' + text + '")';
          }
          return "[Node " + (node.nodeName || node.nodeType) + "]";
        }

        function serialize(val, depth, ancestors) {
          if (val === null) return null;
          const t = typeof val;
          if (t === "undefined") return { __coType: "undefined" };
          if (t === "string") return truncateStr(val);
          if (t === "boolean") return val;
          if (t === "number") {
            if (Number.isNaN(val)) return { __coType: "number", value: "NaN" };
            if (!Number.isFinite(val)) {
              return { __coType: "number", value: val > 0 ? "Infinity" : "-Infinity" };
            }
            return val;
          }
          if (t === "bigint") return { __coType: "bigint", value: val.toString() + "n" };
          if (t === "symbol") return { __coType: "symbol", value: val.toString() };
          if (t === "function") {
            let preview = "function " + (val.name || "anonymous") + "()";
            try {
              const src = Function.prototype.toString.call(val).replace(/\\s+/g, " ").trim();
              preview = src.length > 100 ? src.slice(0, 100) + "…" : src;
            } catch {}
            return { __coType: "function", name: val.name || "anonymous", value: preview };
          }

          if (val instanceof Date) {
            const valid = !Number.isNaN(val.getTime());
            return { __coType: "date", value: valid ? val.toISOString() : "Invalid Date" };
          }
          if (val instanceof RegExp) {
            return { __coType: "regexp", value: val.toString() };
          }
          if (val instanceof Error) {
            return {
              __coType: "error",
              name: val.name || "Error",
              message: truncateStr(String(val.message || "")),
              stack: typeof val.stack === "string" ? truncateStr(val.stack) : "",
            };
          }
          if (typeof Node !== "undefined" && val instanceof Node) {
            return { __coType: "node", value: describeNode(val) };
          }

          if (ancestors.has(val)) return { __coType: "circular" };
          if (depth >= MAX_DEPTH) {
            if (Array.isArray(val)) {
              return { __coType: "truncated", value: "[Array(" + val.length + ")]" };
            }
            const name = val.constructor && val.constructor.name ? val.constructor.name : "Object";
            return { __coType: "truncated", value: "[" + name + " …]" };
          }

          ancestors.add(val);
          try {
            if (Array.isArray(val)) {
              const len = val.length;
              const limit = Math.min(len, MAX_KEYS);
              const out = [];
              for (let i = 0; i < limit; i++) {
                out.push(serialize(val[i], depth + 1, ancestors));
              }
              if (len > MAX_KEYS) {
                return { __coType: "array", length: len, items: out, truncated: true };
              }
              return out;
            }

            if (val instanceof Map) {
              const entries = [];
              let i = 0;
              for (const [k, v] of val.entries()) {
                if (i >= MAX_KEYS) break;
                entries.push([
                  serialize(k, depth + 1, ancestors),
                  serialize(v, depth + 1, ancestors),
                ]);
                i++;
              }
              return {
                __coType: "map",
                size: val.size,
                entries,
                truncated: val.size > MAX_KEYS,
              };
            }

            if (val instanceof Set) {
              const values = [];
              let i = 0;
              for (const v of val.values()) {
                if (i >= MAX_KEYS) break;
                values.push(serialize(v, depth + 1, ancestors));
                i++;
              }
              return {
                __coType: "set",
                size: val.size,
                values,
                truncated: val.size > MAX_KEYS,
              };
            }

            const keys = Object.keys(val);
            const limit = Math.min(keys.length, MAX_KEYS);
            const ctorName = val.constructor && val.constructor.name ? val.constructor.name : "Object";
            const out = {};
            for (let i = 0; i < limit; i++) {
              const key = keys[i];
              try {
                out[key] = serialize(val[key], depth + 1, ancestors);
              } catch {
                out[key] = { __coType: "truncated", value: "[Unreadable]" };
              }
            }
            if (keys.length > MAX_KEYS || (ctorName !== "Object" && ctorName !== "")) {
              return {
                __coType: "object",
                ctor: ctorName,
                value: out,
                totalKeys: keys.length,
                truncated: keys.length > MAX_KEYS,
              };
            }
            return out;
          } finally {
            ancestors.delete(val);
          }
        }

        function captureCaller() {
          try {
            const stack = new Error().stack;
            if (!stack) return "";
            const lines = stack.split("\\n").slice(1);
            for (let i = 0; i < lines.length; i++) {
              const line = lines[i].trim();
              if (
                !line ||
                line.includes("__co_hook__") ||
                line.includes("captureCaller") ||
                line.includes("pushLog") ||
                line.includes("<anonymous>")
              ) {
                continue;
              }
              const match = line.match(/([^\\s/\\\\()]+:\\d+(?::\\d+)?)\\)?$/);
              if (match) return match[1];
              const clean = line.replace(/^at\\s+/, "");
              return clean.slice(0, 80);
            }
          } catch {}
          return "";
        }

        function pushLog(type, args, explicitSource) {
          try {
            if (window.__DEVTOOLS_LOGGER_PAUSED__) return;
            const seq = ++window.__DEVTOOLS_LOGGER_SEQ__;
            const serializedArgs = [];
            for (let i = 0; i < args.length; i++) {
              serializedArgs.push(serialize(args[i], 0, new WeakSet()));
            }
            const entry = {
              id:
                (typeof crypto !== "undefined" && crypto.randomUUID && crypto.randomUUID()) ||
                Date.now().toString(36) + "-" + seq + "-" + Math.random().toString(36).slice(2, 7),
              seq,
              type,
              args: serializedArgs,
              time: Date.now(),
              source: explicitSource !== undefined ? explicitSource : captureCaller(),
            };
            const buf = window.__DEVTOOLS_CONSOLE_LOGS__;
            buf.push(entry);
            if (buf.length > MAX_BUFFER) {
              buf.splice(0, buf.length - MAX_BUFFER);
            }
          } catch {}
        }

        const orig = window.__DEVTOOLS_LOGGER_ORIG__;
        ["log", "info", "warn", "error", "debug"].forEach(function (level) {
          console[level] = function __co_hook__() {
            pushLog(level, arguments);
            return orig[level].apply(console, arguments);
          };
        });

        if (!window.__DEVTOOLS_LOGGER_GLOBAL_ERRORS__) {
          window.__DEVTOOLS_LOGGER_GLOBAL_ERRORS__ = true;

          window.addEventListener("error", function (event) {
            try {
              const source = event.filename
                ? event.filename.split("/").pop() +
                  (event.lineno ? ":" + event.lineno + (event.colno ? ":" + event.colno : "") : "")
                : "";
              if (event.error) {
                pushLog("error", ["Uncaught", event.error], source);
              } else {
                pushLog("error", ["Uncaught error: " + (event.message || "Unknown error")], source);
              }
            } catch {}
          });

          window.addEventListener("unhandledrejection", function (event) {
            try {
              pushLog("error", ["Unhandled Promise Rejection:", event.reason], "");
            } catch {}
          });
        }

        window.__DEVTOOLS_LOGGER_API__ = {
          getSince: function (sinceSeq) {
            const buf = window.__DEVTOOLS_CONSOLE_LOGS__ || [];
            if (!sinceSeq) return buf.slice();
            const out = [];
            for (let i = buf.length - 1; i >= 0; i--) {
              if (buf[i].seq > sinceSeq) {
                out.push(buf[i]);
              } else {
                break;
              }
            }
            out.reverse();
            return out;
          },
          clear: function () {
            window.__DEVTOOLS_CONSOLE_LOGS__ = [];
          },
          setPaused: function (flag) {
            window.__DEVTOOLS_LOGGER_PAUSED__ = Boolean(flag);
          },
        };

        return true;
      })();
    `;
  }

  function installHook(callback) {
    try {
      chrome.devtools.inspectedWindow.eval(
        buildInstallScript(isPaused),
        (result, isException) => {
          if (isException || !result) {
            showHookWarning("Cannot attach to this page");
          } else {
            showHookWarning("");
          }
          if (callback) callback(!isException && Boolean(result));
        }
      );
    } catch {
      showHookWarning("DevTools API unavailable");
      if (callback) callback(false);
    }
  }

  function showHookWarning(msg) {
    if (!msg) {
      hookWarningEl.hidden = true;
      hookWarningEl.textContent = "";
    } else {
      hookWarningEl.hidden = false;
      hookWarningEl.textContent = msg;
    }
  }

  function showToast(msg) {
    if (toastTimer) clearTimeout(toastTimer);
    toastMessageEl.textContent = msg;
    toastMessageEl.hidden = false;
    toastTimer = setTimeout(() => {
      toastMessageEl.hidden = true;
      toastMessageEl.textContent = "";
    }, 1800);
  }

  function computeSignature(entry) {
    try {
      return `${entry.type}|${entry.source || ""}|${JSON.stringify(entry.args)}`;
    } catch {
      return `${entry.type}|${entry.source || ""}|${entry.id}`;
    }
  }

  function fetchLogs() {
    if (isFetching) return;
    isFetching = true;

    const expr = `window.__DEVTOOLS_LOGGER_API__ && window.__DEVTOOLS_LOGGER_VERSION__ === ${HOOK_VERSION} ? window.__DEVTOOLS_LOGGER_API__.getSince(${lastSeq}) : null`;

    try {
      chrome.devtools.inspectedWindow.eval(expr, (result, isException) => {
        isFetching = false;
        if (isException) {
          showHookWarning("Cannot inspect page");
          return;
        }
        if (result === null) {
          // Page reloaded or extension updated; re-inject hook
          installHook();
          return;
        }
        showHookWarning("");
        if (!Array.isArray(result) || result.length === 0) return;

        for (const item of result) {
          if (typeof item.seq === "number" && item.seq > lastSeq) {
            lastSeq = item.seq;
          }
          item.sig = computeSignature(item);
          logs.push(item);
        }

        if (logs.length > PANEL_MAX_LOGS) {
          logs.splice(0, logs.length - PANEL_MAX_LOGS);
        }

        render({ autoScrollOnAppend: true });
      });
    } catch {
      isFetching = false;
    }
  }

  // Navigation handling
  chrome.devtools.network.onNavigated.addListener((url) => {
    lastSeq = 0;
    if (prefs.preserveLog) {
      logs.push({
        id: `nav-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: "nav",
        url: url || "page",
        args: [],
        time: Date.now(),
        source: "",
        sig: `nav-${Date.now()}`,
      });
    } else {
      logs = [];
      expandedPaths.clear();
      activeMatchIndex = -1;
    }
    render({ autoScrollOnAppend: true });
    syncExtensionIcon();
    installHook();
    setTimeout(() => {
      syncExtensionIcon();
      installHook();
    }, 250);
  });

  // Search matching helpers
  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function buildMatcher() {
    const raw = filterInput.value;
    const query = prefs.useRegex ? raw : raw.trim();

    clearFilterBtn.hidden = raw.length === 0;

    if (!query) {
      searchBox.classList.remove("invalid");
      regexErrorEl.hidden = true;
      regexErrorEl.textContent = "";
      return { active: false, regex: null, error: null };
    }

    const flags = prefs.matchCase ? "g" : "gi";
    try {
      const pattern = prefs.useRegex ? query : escapeRegExp(query);
      const regex = new RegExp(pattern, flags);
      searchBox.classList.remove("invalid");
      regexErrorEl.hidden = true;
      regexErrorEl.textContent = "";
      return { active: true, regex, error: null };
    } catch (err) {
      searchBox.classList.add("invalid");
      regexErrorEl.hidden = false;
      regexErrorEl.textContent = `Invalid regex: ${err.message}`;
      return { active: false, regex: null, error: err.message };
    }
  }

  function regexMatchesText(regex, text) {
    if (!regex) return true;
    const testRe = new RegExp(regex.source, regex.flags.replace("g", ""));
    return testRe.test(String(text));
  }

  function valueMatchesMatcher(val, regex) {
    if (!regex) return true;
    if (val === null) return regexMatchesText(regex, "null");
    if (typeof val !== "object") {
      return regexMatchesText(regex, String(val));
    }

    if (Array.isArray(val)) {
      return val.some((item) => valueMatchesMatcher(item, regex));
    }

    switch (val.__coType) {
      case "undefined":
        return regexMatchesText(regex, "undefined");
      case "number":
      case "bigint":
      case "symbol":
      case "date":
      case "regexp":
      case "node":
      case "truncated":
        return regexMatchesText(regex, val.value);
      case "function":
        return regexMatchesText(regex, `${val.name} ${val.value}`);
      case "circular":
        return regexMatchesText(regex, "[Circular]");
      case "error":
        return (
          regexMatchesText(regex, val.name) ||
          regexMatchesText(regex, val.message) ||
          regexMatchesText(regex, val.stack || "")
        );
      case "array":
        return val.items.some((item) => valueMatchesMatcher(item, regex));
      case "map":
        return val.entries.some(
          ([k, v]) => valueMatchesMatcher(k, regex) || valueMatchesMatcher(v, regex)
        );
      case "set":
        return val.values.some((v) => valueMatchesMatcher(v, regex));
      case "object":
        return (
          regexMatchesText(regex, val.ctor || "") ||
          Object.entries(val.value).some(
            ([k, v]) => regexMatchesText(regex, k) || valueMatchesMatcher(v, regex)
          )
        );
      default:
        return Object.entries(val).some(
          ([k, v]) => regexMatchesText(regex, k) || valueMatchesMatcher(v, regex)
        );
    }
  }

  function logMatchesFilter(log, matcher) {
    if (log.type === "nav") return true;
    if (!levelCheckboxes[log.type]?.checked) return false;
    if (!matcher.active || !matcher.regex) return true;

    const hit =
      log.args.some((arg) => valueMatchesMatcher(arg, matcher.regex)) ||
      (log.source ? regexMatchesText(matcher.regex, log.source) : false);

    return prefs.invert ? !hit : hit;
  }

  function highlightText(text, regex) {
    const str = String(text);
    if (!regex || prefs.invert) {
      return document.createTextNode(str);
    }

    const localRe = new RegExp(regex.source, regex.flags);
    const fragment = document.createDocumentFragment();
    let lastIndex = 0;
    let match;

    while ((match = localRe.exec(str)) !== null) {
      if (match[0].length === 0) {
        localRe.lastIndex++;
        continue;
      }
      if (match.index > lastIndex) {
        fragment.appendChild(document.createTextNode(str.slice(lastIndex, match.index)));
      }
      const mark = document.createElement("mark");
      mark.className = "highlight";
      mark.textContent = match[0];
      fragment.appendChild(mark);
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < str.length) {
      fragment.appendChild(document.createTextNode(str.slice(lastIndex)));
    }
    return fragment;
  }

  // Formatting helpers
  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function pad3(n) {
    return String(n).padStart(3, "0");
  }

  function formatTime(ms) {
    const d = new Date(ms);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${pad3(d.getMilliseconds())}`;
  }

  function formatDelta(ms) {
    if (ms < 1000) return `+${ms}ms`;
    if (ms < 60000) return `+${(ms / 1000).toFixed(2)}s`;
    return `+${(ms / 60000).toFixed(1)}m`;
  }

  function formatValuePlain(val, indent = 0) {
    if (val === null) return "null";
    if (typeof val === "string") return indent > 0 ? JSON.stringify(val) : val;
    if (typeof val === "number" || typeof val === "boolean") return String(val);

    if (typeof val === "object" && !Array.isArray(val)) {
      switch (val.__coType) {
        case "undefined":
          return "undefined";
        case "number":
        case "bigint":
        case "symbol":
        case "date":
        case "regexp":
        case "node":
        case "truncated":
          return val.value;
        case "function":
          return val.value;
        case "circular":
          return "[Circular]";
        case "error":
          return val.stack || `${val.name}: ${val.message}`;
        case "array":
          return formatArrayPlain(val.items, indent, val.length);
        case "map":
          return `Map(${val.size}) { ${val.entries
            .map(([k, v]) => `${formatValuePlain(k, indent + 1)} => ${formatValuePlain(v, indent + 1)}`)
            .join(", ")}${val.truncated ? ", …" : ""} }`;
        case "set":
          return `Set(${val.size}) { ${val.values
            .map((v) => formatValuePlain(v, indent + 1))
            .join(", ")}${val.truncated ? ", …" : ""} }`;
        case "object": {
          const inner = formatObjectPlain(val.value, indent);
          return val.ctor && val.ctor !== "Object" ? `${val.ctor} ${inner}` : inner;
        }
        default:
          return formatObjectPlain(val, indent);
      }
    }

    if (Array.isArray(val)) {
      return formatArrayPlain(val, indent, val.length);
    }

    return String(val);
  }

  function formatArrayPlain(items, indent, totalLength) {
    if (items.length === 0) return "[]";
    try {
      const mapped = items.map((item) => formatValuePlain(item, indent + 1));
      if (totalLength > items.length) mapped.push(`… (${totalLength - items.length} more)`);
      const single = `[${mapped.join(", ")}]`;
      if (single.length < 80) return single;
      const pad = "  ".repeat(indent + 1);
      const closePad = "  ".repeat(indent);
      return `[\n${mapped.map((m) => pad + m).join(",\n")}\n${closePad}]`;
    } catch {
      return `[Array(${totalLength})]`;
    }
  }

  function formatObjectPlain(obj, indent) {
    const entries = Object.entries(obj);
    if (entries.length === 0) return "{}";
    const mapped = entries.map(([k, v]) => `${k}: ${formatValuePlain(v, indent + 1)}`);
    const single = `{ ${mapped.join(", ")} }`;
    if (single.length < 80) return single;
    const pad = "  ".repeat(indent + 1);
    const closePad = "  ".repeat(indent);
    return `{\n${mapped.map((m) => pad + m).join(",\n")}\n${closePad}}`;
  }

  function unwrapForJsonExport(val) {
    if (val === null || typeof val !== "object") return val;
    if (Array.isArray(val)) return val.map(unwrapForJsonExport);
    switch (val.__coType) {
      case "undefined":
        return "undefined";
      case "number":
      case "bigint":
      case "symbol":
      case "date":
      case "regexp":
      case "node":
      case "truncated":
      case "function":
        return val.value;
      case "circular":
        return "[Circular]";
      case "error":
        return { name: val.name, message: val.message, stack: val.stack };
      case "array":
        return val.items.map(unwrapForJsonExport);
      case "map":
        return {
          type: "Map",
          size: val.size,
          entries: val.entries.map(([k, v]) => [unwrapForJsonExport(k), unwrapForJsonExport(v)]),
        };
      case "set":
        return {
          type: "Set",
          size: val.size,
          values: val.values.map(unwrapForJsonExport),
        };
      case "object": {
        const out = {};
        for (const [k, v] of Object.entries(val.value)) {
          out[k] = unwrapForJsonExport(v);
        }
        return out;
      }
      default: {
        const out = {};
        for (const [k, v] of Object.entries(val)) {
          out[k] = unwrapForJsonExport(v);
        }
        return out;
      }
    }
  }

  function formatInlinePreview(val) {
    if (val === null) return "null";
    if (typeof val === "string") {
      const clipped = val.length > 28 ? val.slice(0, 28) + "…" : val;
      return JSON.stringify(clipped);
    }
    if (typeof val === "number" || typeof val === "boolean") return String(val);
    if (Array.isArray(val)) return `Array(${val.length})`;
    if (typeof val === "object") {
      switch (val.__coType) {
        case "undefined":
          return "undefined";
        case "number":
        case "bigint":
        case "symbol":
        case "date":
        case "regexp":
        case "node":
        case "truncated":
          return val.value;
        case "function":
          return `ƒ ${val.name || ""}()`;
        case "circular":
          return "[Circular]";
        case "error":
          return `${val.name}: ${val.message}`;
        case "array":
          return `Array(${val.length})`;
        case "map":
          return `Map(${val.size})`;
        case "set":
          return `Set(${val.size})`;
        case "object":
          return `${val.ctor && val.ctor !== "Object" ? val.ctor + " " : ""}{…}`;
        default:
          return "{…}";
      }
    }
    return String(val);
  }

  // Interactive JSON Tree renderer
  function renderPrimitiveToken(val, regex, quoteStrings) {
    const span = document.createElement("span");
    if (val === null) {
      span.className = "tok-null";
      span.appendChild(highlightText("null", regex));
      return span;
    }
    if (typeof val === "string") {
      span.className = quoteStrings ? "tok-string" : "log-text";
      span.appendChild(highlightText(quoteStrings ? JSON.stringify(val) : val, regex));
      return span;
    }
    if (typeof val === "number") {
      span.className = "tok-number";
      span.appendChild(highlightText(String(val), regex));
      return span;
    }
    if (typeof val === "boolean") {
      span.className = "tok-boolean";
      span.appendChild(highlightText(String(val), regex));
      return span;
    }
    if (val && typeof val === "object") {
      switch (val.__coType) {
        case "undefined":
          span.className = "tok-undefined";
          span.appendChild(highlightText("undefined", regex));
          return span;
        case "number":
        case "bigint":
          span.className = "tok-number";
          span.appendChild(highlightText(val.value, regex));
          return span;
        case "symbol":
        case "date":
        case "regexp":
        case "node":
        case "function":
        case "truncated":
          span.className = "tok-special";
          span.appendChild(highlightText(val.value, regex));
          return span;
        case "circular":
          span.className = "tok-special";
          span.appendChild(highlightText("[Circular]", regex));
          return span;
      }
    }
    span.appendChild(highlightText(String(val), regex));
    return span;
  }

  function isExpandable(val) {
    if (val === null || typeof val !== "object") return false;
    if (Array.isArray(val)) return true;
    const tag = val.__coType;
    if (!tag) return true;
    return tag === "array" || tag === "map" || tag === "set" || tag === "object" || tag === "error";
  }

  function renderErrorArg(errObj, pathKey, regex) {
    const container = document.createElement("div");
    container.className = "log-error-block";

    const hasStack = Boolean(errObj.stack);
    const autoExpand = Boolean(regex && !prefs.invert && regexMatchesText(regex, errObj.stack || ""));
    const isExpanded = expandedPaths.has(pathKey) ? expandedPaths.get(pathKey) : autoExpand;

    const header = document.createElement("div");
    header.className = "log-error-header";
    if (hasStack) {
      const caret = document.createElement("span");
      caret.className = "json-caret";
      caret.textContent = "▶";
      caret.style.transform = isExpanded ? "rotate(90deg)" : "none";
      header.appendChild(caret);
    }

    const title = document.createElement("span");
    title.appendChild(highlightText(`${errObj.name}: ${errObj.message}`, regex));
    header.appendChild(title);
    container.appendChild(header);

    if (hasStack) {
      const stackEl = document.createElement("pre");
      stackEl.className = "log-stack";
      stackEl.hidden = !isExpanded;
      stackEl.appendChild(highlightText(errObj.stack, regex));
      container.appendChild(stackEl);

      header.addEventListener("click", () => {
        const next = stackEl.hidden;
        expandedPaths.set(pathKey, next);
        stackEl.hidden = !next;
        const caret = header.querySelector(".json-caret");
        if (caret) caret.style.transform = next ? "rotate(90deg)" : "none";
        refreshMatchElements();
      });
    }

    return container;
  }

  function buildSummaryText(val) {
    if (Array.isArray(val)) {
      const items = val.slice(0, 4).map(formatInlinePreview);
      if (val.length > 4) items.push("…");
      return `(${val.length}) [${items.join(", ")}]`;
    }
    if (val.__coType === "array") {
      const items = val.items.slice(0, 4).map(formatInlinePreview);
      items.push("…");
      return `(${val.length}) [${items.join(", ")}]`;
    }
    if (val.__coType === "map") {
      const pairs = val.entries
        .slice(0, 3)
        .map(([k, v]) => `${formatInlinePreview(k)} => ${formatInlinePreview(v)}`);
      if (val.size > 3) pairs.push("…");
      return `Map(${val.size}) {${pairs.join(", ")}}`;
    }
    if (val.__coType === "set") {
      const items = val.values.slice(0, 4).map(formatInlinePreview);
      if (val.size > 4) items.push("…");
      return `Set(${val.size}) {${items.join(", ")}}`;
    }
    const isWrappedObj = val.__coType === "object";
    const obj = isWrappedObj ? val.value : val;
    const prefix = isWrappedObj && val.ctor && val.ctor !== "Object" ? `${val.ctor} ` : "";
    const entries = Object.entries(obj);
    const preview = entries
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${formatInlinePreview(v)}`);
    if (entries.length > 4 || (isWrappedObj && val.truncated)) preview.push("…");
    return `${prefix}{${preview.join(", ")}}`;
  }

  function renderTreeChildren(val, pathKey, regex) {
    const childrenEl = document.createElement("div");
    childrenEl.className = "json-children";

    const addEntry = (keyLabel, childVal, subKey) => {
      const entryEl = document.createElement("div");
      entryEl.className = "json-entry";

      const keyEl = document.createElement("span");
      keyEl.className = "json-key";
      keyEl.appendChild(highlightText(keyLabel, regex));
      entryEl.appendChild(keyEl);

      const sep = document.createElement("span");
      sep.className = "json-sep";
      sep.textContent = val.__coType === "map" ? " => " : ":";
      entryEl.appendChild(sep);

      if (isExpandable(childVal)) {
        entryEl.appendChild(renderJsonNode(childVal, `${pathKey}.${subKey}`, regex));
      } else {
        entryEl.appendChild(renderPrimitiveToken(childVal, regex, true));
      }
      childrenEl.appendChild(entryEl);
    };

    if (Array.isArray(val)) {
      if (val.length === 0) {
        const empty = document.createElement("div");
        empty.className = "json-more";
        empty.textContent = "(empty array)";
        childrenEl.appendChild(empty);
      } else {
        val.forEach((item, i) => addEntry(String(i), item, String(i)));
      }
      return childrenEl;
    }

    if (val.__coType === "array") {
      val.items.forEach((item, i) => addEntry(String(i), item, String(i)));
      if (val.truncated) {
        const more = document.createElement("div");
        more.className = "json-more";
        more.textContent = `… ${val.length - val.items.length} more items truncated`;
        childrenEl.appendChild(more);
      }
      return childrenEl;
    }

    if (val.__coType === "map") {
      if (val.entries.length === 0) {
        const empty = document.createElement("div");
        empty.className = "json-more";
        empty.textContent = "(empty Map)";
        childrenEl.appendChild(empty);
      } else {
        val.entries.forEach(([k, v], i) => {
          addEntry(formatInlinePreview(k), v, `m${i}`);
        });
        if (val.truncated) {
          const more = document.createElement("div");
          more.className = "json-more";
          more.textContent = `… ${val.size - val.entries.length} more entries truncated`;
          childrenEl.appendChild(more);
        }
      }
      return childrenEl;
    }

    if (val.__coType === "set") {
      if (val.values.length === 0) {
        const empty = document.createElement("div");
        empty.className = "json-more";
        empty.textContent = "(empty Set)";
        childrenEl.appendChild(empty);
      } else {
        val.values.forEach((v, i) => addEntry(String(i), v, `s${i}`));
        if (val.truncated) {
          const more = document.createElement("div");
          more.className = "json-more";
          more.textContent = `… ${val.size - val.values.length} more values truncated`;
          childrenEl.appendChild(more);
        }
      }
      return childrenEl;
    }

    const obj = val.__coType === "object" ? val.value : val;
    const entries = Object.entries(obj);
    if (entries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "json-more";
      empty.textContent = "(empty object)";
      childrenEl.appendChild(empty);
    } else {
      entries.forEach(([k, v]) => addEntry(k, v, k));
      if (val.__coType === "object" && val.truncated) {
        const more = document.createElement("div");
        more.className = "json-more";
        more.textContent = `… ${val.totalKeys - entries.length} more keys truncated`;
        childrenEl.appendChild(more);
      }
    }
    return childrenEl;
  }

  function renderJsonNode(val, pathKey, regex) {
    if (val && typeof val === "object" && val.__coType === "error") {
      return renderErrorArg(val, pathKey, regex);
    }

    const node = document.createElement("div");
    node.className = "json-node";

    const autoExpand = Boolean(regex && !prefs.invert && valueMatchesMatcher(val, regex));
    const expanded = expandedPaths.has(pathKey) ? expandedPaths.get(pathKey) : autoExpand;
    if (expanded) node.classList.add("expanded");

    const header = document.createElement("div");
    header.className = "json-header";

    const caret = document.createElement("span");
    caret.className = "json-caret";
    caret.textContent = "▶";
    header.appendChild(caret);

    const summary = document.createElement("span");
    summary.className = "json-summary";
    summary.appendChild(highlightText(buildSummaryText(val), regex));
    header.appendChild(summary);

    node.appendChild(header);

    let childrenEl = null;
    if (expanded) {
      childrenEl = renderTreeChildren(val, pathKey, regex);
      node.appendChild(childrenEl);
    }

    header.addEventListener("click", (e) => {
      e.stopPropagation();
      const currentlyExpanded = node.classList.contains("expanded");
      const next = !currentlyExpanded;
      expandedPaths.set(pathKey, next);
      node.classList.toggle("expanded", next);
      if (next) {
        if (!childrenEl) {
          childrenEl = renderTreeChildren(val, pathKey, regex);
          node.appendChild(childrenEl);
        } else {
          childrenEl.hidden = false;
        }
      } else if (childrenEl) {
        childrenEl.hidden = true;
      }
      refreshMatchElements();
    });

    return node;
  }

  function renderArg(arg, key, regex) {
    if (isExpandable(arg)) {
      if (arg.__coType === "error") {
        return renderErrorArg(arg, key, regex);
      }
      const wrapper = document.createElement("div");
      wrapper.className = "json-tree";
      wrapper.appendChild(renderJsonNode(arg, key, regex));
      return wrapper;
    }
    return renderPrimitiveToken(arg, regex, false);
  }

  // Group consecutive identical logs
  function groupLogs(list) {
    if (!prefs.groupSimilar) {
      return list.map((entry) => ({
        log: entry,
        count: 1,
        firstTime: entry.time,
        lastTime: entry.time,
      }));
    }

    const grouped = [];
    for (const entry of list) {
      const prev = grouped[grouped.length - 1];
      if (
        prev &&
        entry.type !== "nav" &&
        prev.log.type !== "nav" &&
        prev.log.sig === entry.sig
      ) {
        prev.count++;
        prev.lastTime = entry.time;
      } else {
        grouped.push({
          log: entry,
          count: 1,
          firstTime: entry.time,
          lastTime: entry.time,
        });
      }
    }
    return grouped;
  }

  function updateLevelCounts() {
    const counts = { log: 0, info: 0, warn: 0, error: 0, debug: 0 };
    for (const entry of logs) {
      if (Object.prototype.hasOwnProperty.call(counts, entry.type)) {
        counts[entry.type]++;
      }
    }
    for (const [level, el] of Object.entries(levelCounts)) {
      if (el) el.textContent = String(counts[level]);
    }
  }

  function refreshMatchElements() {
    matchElements = Array.from(logsEl.querySelectorAll("mark.highlight")).filter((el) => {
      return !el.closest("[hidden]");
    });

    const total = matchElements.length;
    if (total === 0) {
      activeMatchIndex = -1;
      matchCounterEl.hidden = !filterInput.value.length || prefs.invert;
      matchCounterEl.textContent = "0 / 0";
      prevMatchBtn.disabled = true;
      nextMatchBtn.disabled = true;
      return;
    }

    if (activeMatchIndex < 0 || activeMatchIndex >= total) {
      activeMatchIndex = 0;
    }

    matchElements.forEach((el, idx) => {
      el.classList.toggle("active", idx === activeMatchIndex);
    });

    matchCounterEl.hidden = false;
    matchCounterEl.textContent = `${activeMatchIndex + 1} / ${total}`;
    prevMatchBtn.disabled = false;
    nextMatchBtn.disabled = false;
  }

  function jumpToMatch(delta) {
    if (matchElements.length === 0) return;
    activeMatchIndex =
      (activeMatchIndex + delta + matchElements.length) % matchElements.length;
    matchElements.forEach((el, idx) => {
      el.classList.toggle("active", idx === activeMatchIndex);
    });
    const target = matchElements[activeMatchIndex];
    matchCounterEl.textContent = `${activeMatchIndex + 1} / ${matchElements.length}`;
    if (target) {
      target.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  function render({ autoScrollOnAppend = false } = {}) {
    const wasNearBottom =
      logsEl.scrollHeight - logsEl.scrollTop - logsEl.clientHeight < 40;
    const prevScrollTop = logsEl.scrollTop;

    updateLevelCounts();
    const matcher = buildMatcher();
    const filtered = logs.filter((entry) => logMatchesFilter(entry, matcher));
    const grouped = groupLogs(filtered);
    lastVisibleEntries = grouped;

    const totalLogs = logs.filter((l) => l.type !== "nav").length;
    const visibleLogs = filtered.filter((l) => l.type !== "nav").length;

    const frag = document.createDocumentFragment();

    if (grouped.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      const title = document.createElement("div");
      title.className = "empty-title";
      const hint = document.createElement("div");
      hint.className = "empty-hint";

      if (totalLogs === 0) {
        title.textContent = isPaused ? "Log capture is paused" : "No console logs captured yet";
        hint.textContent = isPaused
          ? "Click Resume to continue capturing console output."
          : "Trigger console.log, info, warn, error, or debug in the inspected page.";
      } else {
        title.textContent = "No logs match your current filters";
        hint.textContent = "Adjust the search query or re-enable hidden log levels.";
      }

      empty.appendChild(title);
      empty.appendChild(hint);
      frag.appendChild(empty);
    } else {
      let prevTime = null;
      for (const item of grouped) {
        const { log, count, firstTime, lastTime } = item;

        if (log.type === "nav") {
          const navRow = document.createElement("div");
          navRow.className = "log-row nav-marker";
          navRow.textContent = `Navigated to ${log.url} (${formatTime(log.time)})`;
          frag.appendChild(navRow);
          prevTime = log.time;
          continue;
        }

        const row = document.createElement("div");
        row.className = `log-row ${log.type}`;

        // Gutter (level icon, repeat badge, timestamp)
        const gutter = document.createElement("div");
        gutter.className = "log-gutter";

        const icon = document.createElement("span");
        icon.className = "level-icon";
        icon.textContent = LEVEL_ICONS[log.type] || "•";
        icon.title = log.type.toUpperCase();
        gutter.appendChild(icon);

        if (count > 1) {
          const badge = document.createElement("span");
          badge.className = "repeat-badge";
          badge.textContent = `×${count}`;
          badge.title = `Repeated ${count} times (${formatTime(firstTime)} – ${formatTime(lastTime)})`;
          gutter.appendChild(badge);
        }

        const timeEl = document.createElement("span");
        timeEl.className = "log-time";
        timeEl.textContent = formatTime(lastTime);
        const deltaText = prevTime !== null ? ` (${formatDelta(Math.max(0, lastTime - prevTime))})` : "";
        timeEl.title = `${new Date(lastTime).toLocaleString()}${deltaText}`;
        gutter.appendChild(timeEl);
        prevTime = lastTime;

        row.appendChild(gutter);

        // Content
        const content = document.createElement("div");
        content.className = "log-content";
        log.args.forEach((arg, idx) => {
          content.appendChild(renderArg(arg, `${log.id}:${idx}`, matcher.regex));
        });
        row.appendChild(content);

        // Right metadata (source + hover copy)
        const meta = document.createElement("div");
        meta.className = "log-meta";

        const actions = document.createElement("div");
        actions.className = "log-actions";
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "row-btn";
        copyBtn.textContent = "Copy";
        copyBtn.title = "Copy log entry";
        copyBtn.addEventListener("click", () => {
          copyToClipboard(formatEntryForText(item)).then((ok) => {
            showToast(ok ? "Copied log" : "Copy failed");
          });
        });
        actions.appendChild(copyBtn);
        meta.appendChild(actions);

        if (log.source) {
          const sourceEl = document.createElement("span");
          sourceEl.className = "log-source";
          sourceEl.title = log.source;
          sourceEl.appendChild(highlightText(log.source, matcher.regex));
          meta.appendChild(sourceEl);
        }

        row.appendChild(meta);
        frag.appendChild(row);
      }
    }

    logsEl.innerHTML = "";
    logsEl.appendChild(frag);

    refreshMatchElements();

    // Update status summary
    if (visibleLogs === totalLogs) {
      statusSummaryEl.textContent =
        grouped.length < visibleLogs
          ? `${totalLogs} logs (${grouped.length} rows)`
          : `${totalLogs} ${totalLogs === 1 ? "log" : "logs"}`;
    } else {
      statusSummaryEl.textContent = `Showing ${visibleLogs} of ${totalLogs} logs`;
    }

    if (autoScrollOnAppend && prefs.autoScroll && wasNearBottom) {
      logsEl.scrollTop = logsEl.scrollHeight;
    } else {
      logsEl.scrollTop = prevScrollTop;
    }
  }

  function formatEntryForText(item) {
    const { log, count, lastTime } = item;
    if (log.type === "nav") {
      return `--- Navigated to ${log.url} (${new Date(log.time).toISOString()}) ---`;
    }
    const prefixParts = [
      `[${new Date(lastTime).toISOString()}]`,
      `[${log.type.toUpperCase()}]`,
    ];
    if (count > 1) prefixParts.push(`[x${count}]`);
    if (log.source) prefixParts.push(`(${log.source})`);
    const body = log.args.map((a) => formatValuePlain(a, 0)).join(" ");
    return `${prefixParts.join(" ")} ${body}`;
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function exportLogs() {
    if (lastVisibleEntries.length === 0) {
      showToast("No logs to export");
      return;
    }

    const format = exportFormatEl.value;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    let content = "";
    let mime = "application/json";
    let ext = "json";

    if (format === "txt") {
      content = lastVisibleEntries.map(formatEntryForText).join("\n");
      mime = "text/plain;charset=utf-8";
      ext = "txt";
    } else {
      const payload = {
        exportedAt: new Date().toISOString(),
        count: lastVisibleEntries.length,
        filters: {
          query: filterInput.value,
          matchCase: prefs.matchCase,
          useRegex: prefs.useRegex,
          invert: prefs.invert,
          levels: Object.fromEntries(
            Object.entries(levelCheckboxes).map(([k, el]) => [k, el.checked])
          ),
        },
        logs: lastVisibleEntries.map(({ log, count, firstTime, lastTime }) =>
          log.type === "nav"
            ? { type: "nav", url: log.url, time: new Date(log.time).toISOString() }
            : {
                type: log.type,
                count,
                firstTime: new Date(firstTime).toISOString(),
                lastTime: new Date(lastTime).toISOString(),
                source: log.source || null,
                args: log.args.map(unwrapForJsonExport),
              }
        ),
      };
      content = JSON.stringify(payload, null, 2);
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `console-logs-${stamp}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${lastVisibleEntries.length} rows (.${ext})`);
  }

  function clearAllLogs() {
    try {
      chrome.devtools.inspectedWindow.eval(
        "window.__DEVTOOLS_LOGGER_API__ ? window.__DEVTOOLS_LOGGER_API__.clear() : (window.__DEVTOOLS_CONSOLE_LOGS__ = [])"
      );
    } catch {}
    logs = [];
    expandedPaths.clear();
    activeMatchIndex = -1;
    render();
    showToast("Cleared logs");
  }

  function togglePause() {
    isPaused = !isPaused;
    pauseBtn.setAttribute("aria-pressed", String(isPaused));
    if (pauseIcon) pauseIcon.hidden = isPaused;
    if (resumeIcon) resumeIcon.hidden = !isPaused;
    syncExtensionIcon();
    pauseBtn.querySelector(".btn-label").textContent = isPaused ? "Resume" : "Pause";
    pauseBtn.title = isPaused ? "Resume log capture" : "Pause log capture";
    pauseIndicatorEl.hidden = !isPaused;

    try {
      chrome.devtools.inspectedWindow.eval(
        `window.__DEVTOOLS_LOGGER_PAUSED__ = ${isPaused}; window.__DEVTOOLS_LOGGER_API__ && window.__DEVTOOLS_LOGGER_API__.setPaused(${isPaused});`
      );
    } catch {}

    render();
  }

  // Event listeners
  filterInput.addEventListener("input", () => {
    activeMatchIndex = 0;
    render();
  });

  filterInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      jumpToMatch(e.shiftKey ? -1 : 1);
    } else if (e.key === "Escape") {
      if (filterInput.value) {
        filterInput.value = "";
        activeMatchIndex = -1;
        render();
      } else {
        filterInput.blur();
      }
    }
  });

  matchCaseBtn.addEventListener("click", () => {
    prefs.matchCase = !prefs.matchCase;
    matchCaseBtn.setAttribute("aria-pressed", String(prefs.matchCase));
    savePrefs();
    activeMatchIndex = 0;
    render();
  });

  regexBtn.addEventListener("click", () => {
    prefs.useRegex = !prefs.useRegex;
    regexBtn.setAttribute("aria-pressed", String(prefs.useRegex));
    savePrefs();
    activeMatchIndex = 0;
    render();
  });

  invertBtn.addEventListener("click", () => {
    prefs.invert = !prefs.invert;
    invertBtn.setAttribute("aria-pressed", String(prefs.invert));
    savePrefs();
    activeMatchIndex = 0;
    render();
  });

  clearFilterBtn.addEventListener("click", () => {
    filterInput.value = "";
    activeMatchIndex = -1;
    render();
    filterInput.focus();
  });

  prevMatchBtn.addEventListener("click", () => jumpToMatch(-1));
  nextMatchBtn.addEventListener("click", () => jumpToMatch(1));
  pauseBtn.addEventListener("click", togglePause);
  clearBtn.addEventListener("click", clearAllLogs);
  exportBtn.addEventListener("click", exportLogs);

  exportFormatEl.addEventListener("change", () => {
    prefs.exportFormat = exportFormatEl.value;
    savePrefs();
  });

  Object.values(levelCheckboxes).forEach((el) => {
    el.addEventListener("change", () => {
      activeMatchIndex = 0;
      render();
    });
  });

  groupSimilarEl.addEventListener("change", () => {
    prefs.groupSimilar = groupSimilarEl.checked;
    savePrefs();
    render();
  });

  showTimestampsEl.addEventListener("change", () => {
    prefs.showTimestamps = showTimestampsEl.checked;
    document.body.classList.toggle("hide-timestamps", !prefs.showTimestamps);
    savePrefs();
  });

  preserveLogEl.addEventListener("change", () => {
    prefs.preserveLog = preserveLogEl.checked;
    savePrefs();
  });

  autoScrollEl.addEventListener("change", () => {
    prefs.autoScroll = autoScrollEl.checked;
    savePrefs();
    if (prefs.autoScroll) {
      logsEl.scrollTop = logsEl.scrollHeight;
    }
  });

  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "f") {
      e.preventDefault();
      filterInput.focus();
      filterInput.select();
    } else if (mod && e.key.toLowerCase() === "l") {
      e.preventDefault();
      clearAllLogs();
    }
  });

  // Boot
  applyTheme();
  applyPrefsToUI();
  syncExtensionIcon();
  render();
  installHook(() => fetchLogs());
  setInterval(fetchLogs, POLL_INTERVAL_MS);
})();
