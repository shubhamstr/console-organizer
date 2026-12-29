(function () {
  "use strict";

  const VERSION = 4;
  const MAX_BUFFER = 2000;
  const MAX_DEPTH = 6;
  const MAX_KEYS = 100;
  const MAX_TABLE_ROWS = 200;
  const MAX_TABLE_COLS = 40;
  const MAX_STRING = 8000;
  const MAX_API_BODY = 32000;
  const MAX_API_DOMAINS = 200;

  const DEFAULT_API_CONFIG = {
    enabled: true,
    logRequests: true,
    logResponses: true,
    failuresOnly: false,
    ignoreNoise: true,
    graphqlLabels: true,
    captureHeaders: true,
    captureQuery: true,
    captureRequestBody: true,
    captureResponseBody: true,
    redactSensitive: true,
    slowThresholdMs: 500,
    dupWindowMs: 2000,
    ignoredPatterns: [],
  };

  const SENSITIVE_HEADER_RE =
    /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth-token|x-access-token|x-csrf-token|x-xsrf-token|api-key)$/i;

  const STATIC_ASSET_RE =
    /\.(?:js|mjs|cjs|css|map|png|jpe?g|gif|svg|ico|webp|avif|woff2?|ttf|eot|otf|wasm)(?:$|[?#])/i;

  const BINARY_CONTENT_TYPE_RE =
    /^(?:image|audio|video|font)\/|application\/(?:octet-stream|pdf|zip|gzip|wasm|protobuf|grpc)/i;

  if (typeof window.__DEVTOOLS_LOGGER_PAUSED__ !== "boolean") {
    window.__DEVTOOLS_LOGGER_PAUSED__ = false;
  }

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
  if (!window.__DEVTOOLS_LOGGER_TIMERS__) {
    window.__DEVTOOLS_LOGGER_TIMERS__ = new Map();
  }
  if (!window.__DEVTOOLS_LOGGER_COUNTS__) {
    window.__DEVTOOLS_LOGGER_COUNTS__ = new Map();
  }
  if (!Array.isArray(window.__DEVTOOLS_LOGGER_GROUPS__)) {
    window.__DEVTOOLS_LOGGER_GROUPS__ = [];
  }
  if (!window.__DEVTOOLS_LOGGER_API_CONFIG__) {
    window.__DEVTOOLS_LOGGER_API_CONFIG__ = Object.assign({}, DEFAULT_API_CONFIG);
  }
  if (!window.__DEVTOOLS_LOGGER_API_DOMAINS__) {
    window.__DEVTOOLS_LOGGER_API_DOMAINS__ = {};
  }
  if (!window.__DEVTOOLS_LOGGER_API_RECENT__) {
    window.__DEVTOOLS_LOGGER_API_RECENT__ = new Map();
  }

  if (!window.__DEVTOOLS_LOGGER_ORIG__) {
    window.__DEVTOOLS_LOGGER_ORIG__ = {
      log: console.log ? console.log.bind(console) : function () {},
      info: console.info ? console.info.bind(console) : function () {},
      warn: console.warn ? console.warn.bind(console) : function () {},
      error: console.error ? console.error.bind(console) : function () {},
      debug: console.debug ? console.debug.bind(console) : function () {},
      table: console.table ? console.table.bind(console) : null,
      group: console.group ? console.group.bind(console) : null,
      groupCollapsed: console.groupCollapsed ? console.groupCollapsed.bind(console) : null,
      groupEnd: console.groupEnd ? console.groupEnd.bind(console) : null,
      time: console.time ? console.time.bind(console) : null,
      timeLog: console.timeLog ? console.timeLog.bind(console) : null,
      timeEnd: console.timeEnd ? console.timeEnd.bind(console) : null,
      count: console.count ? console.count.bind(console) : null,
      countReset: console.countReset ? console.countReset.bind(console) : null,
      assert: console.assert ? console.assert.bind(console) : null,
      trace: console.trace ? console.trace.bind(console) : null,
    };
  }

  const orig = window.__DEVTOOLS_LOGGER_ORIG__;
  const timers = window.__DEVTOOLS_LOGGER_TIMERS__;
  const counts = window.__DEVTOOLS_LOGGER_COUNTS__;
  const groupStack = window.__DEVTOOLS_LOGGER_GROUPS__;

  function nowMs() {
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
      return performance.now();
    }
    return Date.now();
  }

  function formatDuration(ms) {
    if (ms < 1) return ms.toFixed(3) + " ms";
    if (ms < 1000) return ms.toFixed(2) + " ms";
    return (ms / 1000).toFixed(3) + " s";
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
        const cls = node.className.trim().split(/\s+/).filter(Boolean).slice(0, 3);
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
        const src = Function.prototype.toString.call(val).replace(/\s+/g, " ").trim();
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

  function serializeTableData(data, columnsArg) {
    if (data === null || typeof data !== "object") {
      return null;
    }

    let entries = [];
    let totalRows = 0;

    if (Array.isArray(data)) {
      totalRows = data.length;
      const limit = Math.min(data.length, MAX_TABLE_ROWS);
      for (let i = 0; i < limit; i++) {
        entries.push([String(i), data[i]]);
      }
    } else if (data instanceof Map) {
      totalRows = data.size;
      let i = 0;
      for (const [k, v] of data.entries()) {
        if (i >= MAX_TABLE_ROWS) break;
        entries.push([String(k), v]);
        i++;
      }
    } else if (data instanceof Set) {
      totalRows = data.size;
      let i = 0;
      for (const v of data.values()) {
        if (i >= MAX_TABLE_ROWS) break;
        entries.push([String(i), v]);
        i++;
      }
    } else {
      const keys = Object.keys(data);
      totalRows = keys.length;
      const limit = Math.min(keys.length, MAX_TABLE_ROWS);
      for (let i = 0; i < limit; i++) {
        const k = keys[i];
        entries.push([k, data[k]]);
      }
    }

    const colSet = new Set();
    let hasValuesCol = false;
    const requestedCols = Array.isArray(columnsArg)
      ? columnsArg.map((c) => String(c))
      : null;

    for (let i = 0; i < entries.length; i++) {
      const rowVal = entries[i][1];
      if (rowVal !== null && typeof rowVal === "object" && !(rowVal instanceof Date) && !(rowVal instanceof RegExp)) {
        const rowKeys = Array.isArray(rowVal)
          ? rowVal.map((_, idx) => String(idx))
          : Object.keys(rowVal);
        for (let j = 0; j < rowKeys.length; j++) {
          if (requestedCols && !requestedCols.includes(rowKeys[j])) continue;
          colSet.add(rowKeys[j]);
          if (colSet.size >= MAX_TABLE_COLS) break;
        }
      } else {
        hasValuesCol = true;
      }
    }

    const columns = requestedCols
      ? requestedCols.slice(0, MAX_TABLE_COLS)
      : Array.from(colSet).slice(0, MAX_TABLE_COLS);

    const rows = entries.map(([indexKey, rowVal]) => {
      const cells = {};
      if (rowVal !== null && typeof rowVal === "object" && !(rowVal instanceof Date) && !(rowVal instanceof RegExp)) {
        for (let c = 0; c < columns.length; c++) {
          const col = columns[c];
          try {
            if (Object.prototype.hasOwnProperty.call(rowVal, col)) {
              cells[col] = serialize(rowVal[col], 1, new WeakSet());
            } else {
              cells[col] = { __coType: "empty" };
            }
          } catch {
            cells[col] = { __coType: "truncated", value: "[Unreadable]" };
          }
        }
      }
      const value = hasValuesCol ? serialize(rowVal, 1, new WeakSet()) : undefined;
      return {
        index: indexKey,
        hasValue: hasValuesCol && !(rowVal !== null && typeof rowVal === "object" && !(rowVal instanceof Date) && !(rowVal instanceof RegExp)),
        value: value === undefined ? null : value,
        cells,
      };
    });

    return {
      __coType: "table",
      columns,
      hasValuesCol,
      rows,
      totalRows,
      truncatedRows: totalRows > entries.length,
    };
  }

  function makeShortSource(url, line, col) {
    try {
      const cleaned = url.split("?")[0].split("#")[0];
      const parts = cleaned.split("/");
      let file = parts[parts.length - 1] || url;
      if (!file && parts.length > 1) file = parts[parts.length - 2];
      return file + (line ? ":" + line + (col ? ":" + col : "") : "");
    } catch {
      return url + (line ? ":" + line : "");
    }
  }

  function parseStackLine(line) {
    const trimmed = line.trim();
    const match = trimmed.match(/(?:at\s+(?:.*?\s+\()?)((?:https?|file|chrome-extension|webpack|vite|app):\/\/.*?|\/[^\s()]+):(\d+):(\d+)\)?$/);
    if (match) {
      const url = match[1];
      const lineNum = Number(match[2]);
      const colNum = Number(match[3]);
      return {
        source: makeShortSource(url, lineNum, colNum),
        sourceUrl: url,
        line: lineNum,
        col: colNum,
      };
    }

    const fallback = trimmed.match(/([^\s/\\()]+):(\d+)(?::(\d+))?\)?$/);
    if (fallback) {
      const lineNum = Number(fallback[2]);
      const colNum = fallback[3] ? Number(fallback[3]) : null;
      return {
        source: fallback[1] + ":" + lineNum + (colNum ? ":" + colNum : ""),
        sourceUrl: "",
        line: lineNum,
        col: colNum,
      };
    }

    return {
      source: trimmed.replace(/^at\s+/, "").slice(0, 80),
      sourceUrl: "",
      line: null,
      col: null,
    };
  }

  function captureCaller() {
    try {
      const stack = new Error().stack;
      if (!stack) return { source: "", sourceUrl: "", line: null, col: null };
      const lines = stack.split("\n").slice(1);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (
          !line ||
          line.includes("__co_hook__") ||
          line.includes("captureCaller") ||
          line.includes("captureTraceStack") ||
          line.includes("pushLog") ||
          line.includes("content-hook.js") ||
          line.includes("<anonymous>")
        ) {
          continue;
        }
        return parseStackLine(line);
      }
    } catch {}
    return { source: "", sourceUrl: "", line: null, col: null };
  }

  function captureTraceStack() {
    try {
      const stack = new Error().stack;
      if (!stack) return "";
      const lines = stack.split("\n").slice(1);
      const filtered = [];
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (
          line.includes("__co_hook__") ||
          line.includes("captureTraceStack") ||
          line.includes("content-hook.js")
        ) {
          continue;
        }
        filtered.push(line);
      }
      return truncateStr(filtered.join("\n"));
    } catch {
      return "";
    }
  }

  function makeId(seq) {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return Date.now().toString(36) + "-" + seq + "-" + Math.random().toString(36).slice(2, 7);
  }

  function pushLog(type, args, options) {
    try {
      if (window.__DEVTOOLS_LOGGER_PAUSED__) return null;
      const opts = options || {};
      const seq = ++window.__DEVTOOLS_LOGGER_SEQ__;
      const serializedArgs = [];
      for (let i = 0; i < args.length; i++) {
        serializedArgs.push(serialize(args[i], 0, new WeakSet()));
      }
      const caller = opts.caller || captureCaller();
      const entry = {
        id: makeId(seq),
        seq,
        type,
        kind: opts.kind || type,
        args: opts.rawArgs ? opts.rawArgs : serializedArgs,
        time: Date.now(),
        source: caller.source || "",
        sourceUrl: caller.sourceUrl || "",
        line: typeof caller.line === "number" ? caller.line : null,
        col: typeof caller.col === "number" ? caller.col : null,
        groupPath: groupStack.map((g) => ({
          id: g.id,
          collapsed: Boolean(g.collapsed),
        })),
      };
      if (opts.groupId) entry.groupId = opts.groupId;
      if (typeof opts.collapsed === "boolean") entry.collapsed = opts.collapsed;
      if (opts.traceStack) entry.traceStack = opts.traceStack;
      if (opts.api) entry.api = opts.api;

      const buf = window.__DEVTOOLS_CONSOLE_LOGS__;
      buf.push(entry);
      if (buf.length > MAX_BUFFER) {
        buf.splice(0, buf.length - MAX_BUFFER);
      }
      return entry;
    } catch {
      return null;
    }
  }

  // Basic levels
  ["log", "info", "warn", "error", "debug"].forEach(function (level) {
    console[level] = function __co_hook__() {
      pushLog(level, arguments);
      return orig[level].apply(console, arguments);
    };
  });

  // console.table
  if (orig.table) {
    console.table = function __co_hook__(data, columns) {
      try {
        const caller = captureCaller();
        const tablePayload = serializeTableData(data, columns);
        if (tablePayload) {
          pushLog("table", [], { kind: "table", rawArgs: [tablePayload], caller });
        } else {
          pushLog("log", arguments, { kind: "table", caller });
        }
      } catch {}
      return orig.table.apply(console, arguments);
    };
  }

  // console.group / groupCollapsed / groupEnd
  if (orig.group) {
    console.group = function __co_hook__() {
      try {
        const caller = captureCaller();
        const groupId = "grp-" + Date.now().toString(36) + "-" + (window.__DEVTOOLS_LOGGER_SEQ__ + 1);
        pushLog("group", arguments.length ? arguments : ["console.group"], {
          kind: "group",
          groupId,
          collapsed: false,
          caller,
        });
        groupStack.push({ id: groupId, collapsed: false });
      } catch {}
      return orig.group.apply(console, arguments);
    };
  }

  if (orig.groupCollapsed) {
    console.groupCollapsed = function __co_hook__() {
      try {
        const caller = captureCaller();
        const groupId = "grp-" + Date.now().toString(36) + "-" + (window.__DEVTOOLS_LOGGER_SEQ__ + 1);
        pushLog("group", arguments.length ? arguments : ["console.groupCollapsed"], {
          kind: "groupCollapsed",
          groupId,
          collapsed: true,
          caller,
        });
        groupStack.push({ id: groupId, collapsed: true });
      } catch {}
      return orig.groupCollapsed.apply(console, arguments);
    };
  }

  if (orig.groupEnd) {
    console.groupEnd = function __co_hook__() {
      try {
        if (groupStack.length > 0) {
          groupStack.pop();
        }
      } catch {}
      return orig.groupEnd.apply(console, arguments);
    };
  }

  // console.time / timeLog / timeEnd
  if (orig.time) {
    console.time = function __co_hook__(label) {
      const key = label === undefined ? "default" : String(label);
      if (!timers.has(key)) {
        timers.set(key, nowMs());
      }
      return orig.time.apply(console, arguments);
    };
  }

  if (orig.timeLog) {
    console.timeLog = function __co_hook__(label) {
      const key = label === undefined ? "default" : String(label);
      const caller = captureCaller();
      const extra = Array.prototype.slice.call(arguments, 1);
      if (timers.has(key)) {
        const elapsed = formatDuration(nowMs() - timers.get(key));
        pushLog("info", [key + ": " + elapsed].concat(extra), { kind: "timeLog", caller });
      } else {
        pushLog("warn", ["Timer '" + key + "' does not exist"], { kind: "timeLog", caller });
      }
      return orig.timeLog.apply(console, arguments);
    };
  }

  if (orig.timeEnd) {
    console.timeEnd = function __co_hook__(label) {
      const key = label === undefined ? "default" : String(label);
      const caller = captureCaller();
      if (timers.has(key)) {
        const elapsed = formatDuration(nowMs() - timers.get(key));
        timers.delete(key);
        pushLog("info", [key + ": " + elapsed], { kind: "timeEnd", caller });
      } else {
        pushLog("warn", ["Timer '" + key + "' does not exist"], { kind: "timeEnd", caller });
      }
      return orig.timeEnd.apply(console, arguments);
    };
  }

  // console.count / countReset
  if (orig.count) {
    console.count = function __co_hook__(label) {
      const key = label === undefined ? "default" : String(label);
      const caller = captureCaller();
      const next = (counts.get(key) || 0) + 1;
      counts.set(key, next);
      pushLog("info", [key + ": " + next], { kind: "count", caller });
      return orig.count.apply(console, arguments);
    };
  }

  if (orig.countReset) {
    console.countReset = function __co_hook__(label) {
      const key = label === undefined ? "default" : String(label);
      const caller = captureCaller();
      if (counts.has(key)) {
        counts.delete(key);
      } else {
        pushLog("warn", ["Count for '" + key + "' does not exist"], { kind: "countReset", caller });
      }
      return orig.countReset.apply(console, arguments);
    };
  }

  // console.assert
  if (orig.assert) {
    console.assert = function __co_hook__(condition) {
      if (!condition) {
        const caller = captureCaller();
        const rest = Array.prototype.slice.call(arguments, 1);
        const args = rest.length ? ["Assertion failed:"].concat(rest) : ["Assertion failed"];
        pushLog("error", args, { kind: "assert", caller, traceStack: captureTraceStack() });
      }
      return orig.assert.apply(console, arguments);
    };
  }

  // console.trace
  if (orig.trace) {
    console.trace = function __co_hook__() {
      const caller = captureCaller();
      const args = arguments.length ? Array.prototype.slice.call(arguments) : ["console.trace"];
      pushLog("debug", args, { kind: "trace", caller, traceStack: captureTraceStack() });
      return orig.trace.apply(console, arguments);
    };
  }

  // Global errors
  if (!window.__DEVTOOLS_LOGGER_GLOBAL_ERRORS__) {
    window.__DEVTOOLS_LOGGER_GLOBAL_ERRORS__ = true;

    window.addEventListener("error", function (event) {
      try {
        const url = event.filename || "";
        const line = typeof event.lineno === "number" ? event.lineno : null;
        const col = typeof event.colno === "number" ? event.colno : null;
        const caller = {
          source: url ? makeShortSource(url, line, col) : "",
          sourceUrl: url,
          line,
          col,
        };
        if (event.error) {
          pushLog("error", ["Uncaught", event.error], { kind: "error", caller });
        } else {
          pushLog("error", ["Uncaught error: " + (event.message || "Unknown error")], {
            kind: "error",
            caller,
          });
        }
      } catch {}
    });

    window.addEventListener("unhandledrejection", function (event) {
      try {
        pushLog("error", ["Unhandled Promise Rejection:", event.reason], {
          kind: "error",
          caller: { source: "", sourceUrl: "", line: null, col: null },
        });
      } catch {}
    });
  }

  // API Interceptor (fetch + XMLHttpRequest)
  function getApiCfg() {
    return Object.assign({}, DEFAULT_API_CONFIG, window.__DEVTOOLS_LOGGER_API_CONFIG__ || {});
  }

  function truncateApiStr(s) {
    if (typeof s !== "string") return s;
    if (s.length <= MAX_API_BODY) return s;
    return s.slice(0, MAX_API_BODY) + "… (" + (s.length - MAX_API_BODY) + " more chars)";
  }

  function resolveUrlInfo(rawUrl) {
    try {
      const base = typeof location !== "undefined" && location.href ? location.href : undefined;
      const u = new URL(String(rawUrl || ""), base);
      if (u.protocol !== "http:" && u.protocol !== "https:") return null;
      const query = {};
      u.searchParams.forEach(function (v, k) {
        if (Object.prototype.hasOwnProperty.call(query, k)) {
          if (Array.isArray(query[k])) query[k].push(v);
          else query[k] = [query[k], v];
        } else {
          query[k] = v;
        }
      });
      return {
        href: u.href,
        origin: u.origin,
        host: u.host,
        pathname: u.pathname || "/",
        search: u.search || "",
        query,
      };
    } catch {
      return null;
    }
  }

  function trackDomain(origin) {
    if (!origin) return;
    const map = window.__DEVTOOLS_LOGGER_API_DOMAINS__;
    if (!map) return;
    if (Object.prototype.hasOwnProperty.call(map, origin)) {
      map[origin] = (map[origin] || 0) + 1;
    } else if (Object.keys(map).length < MAX_API_DOMAINS) {
      map[origin] = 1;
    }
  }

  function shouldIgnoreApiCall(urlInfo, method, cfg) {
    if (!urlInfo) return true;
    if (cfg.ignoreNoise) {
      if (method === "OPTIONS") return true;
      if (STATIC_ASSET_RE.test(urlInfo.pathname)) return true;
      if (/\/favicon\.ico(?:$|[?#])/i.test(urlInfo.pathname)) return true;
    }
    const patterns = Array.isArray(cfg.ignoredPatterns) ? cfg.ignoredPatterns : [];
    for (let i = 0; i < patterns.length; i++) {
      const pat = String(patterns[i] || "").trim();
      if (!pat) continue;
      if (urlInfo.href.toLowerCase().includes(pat.toLowerCase())) {
        return true;
      }
    }
    return false;
  }

  function normalizeHeaders(raw, redact) {
    const out = {};
    if (!raw) return out;
    function setPair(k, v) {
      const key = String(k || "").trim();
      if (!key) return;
      out[key] = redact && SENSITIVE_HEADER_RE.test(key) ? "[REDACTED]" : String(v);
    }
    try {
      if (
        (typeof Headers !== "undefined" && raw instanceof Headers) ||
        (typeof raw.forEach === "function" && typeof raw.get === "function")
      ) {
        raw.forEach(function (v, k) {
          setPair(k, v);
        });
      } else if (Array.isArray(raw)) {
        for (let i = 0; i < raw.length; i++) {
          if (Array.isArray(raw[i]) && raw[i].length >= 2) {
            setPair(raw[i][0], raw[i][1]);
          }
        }
      } else if (typeof raw === "object") {
        const keys = Object.keys(raw);
        for (let i = 0; i < keys.length; i++) {
          setPair(keys[i], raw[keys[i]]);
        }
      }
    } catch {}
    return out;
  }

  function parseRawHeaderString(rawStr, redact) {
    const out = {};
    if (!rawStr || typeof rawStr !== "string") return out;
    const lines = rawStr.trim().split(/[\r\n]+/);
    for (let i = 0; i < lines.length; i++) {
      const idx = lines[i].indexOf(":");
      if (idx <= 0) continue;
      const key = lines[i].slice(0, idx).trim();
      const val = lines[i].slice(idx + 1).trim();
      if (!key) continue;
      out[key] = redact && SENSITIVE_HEADER_RE.test(key) ? "[REDACTED]" : val;
    }
    return out;
  }

  function parseBodyValue(raw) {
    if (raw === undefined || raw === null) return undefined;
    if (typeof raw === "string") {
      if (!raw.length) return "";
      const trimmed = raw.trim();
      if (
        (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
        (trimmed.startsWith("[") && trimmed.endsWith("]"))
      ) {
        try {
          if (raw.length <= MAX_API_BODY) {
            return JSON.parse(raw);
          }
        } catch {}
      }
      return truncateApiStr(raw);
    }
    if (typeof URLSearchParams !== "undefined" && raw instanceof URLSearchParams) {
      const obj = {};
      raw.forEach(function (v, k) {
        if (Object.prototype.hasOwnProperty.call(obj, k)) {
          if (Array.isArray(obj[k])) obj[k].push(v);
          else obj[k] = [obj[k], v];
        } else {
          obj[k] = v;
        }
      });
      return obj;
    }
    if (typeof FormData !== "undefined" && raw instanceof FormData) {
      const obj = {};
      raw.forEach(function (v, k) {
        const val = typeof v === "string" ? truncateApiStr(v) : "[File: " + (v && v.name ? v.name : "binary") + "]";
        if (Object.prototype.hasOwnProperty.call(obj, k)) {
          if (Array.isArray(obj[k])) obj[k].push(val);
          else obj[k] = [obj[k], val];
        } else {
          obj[k] = val;
        }
      });
      return obj;
    }
    if (typeof Blob !== "undefined" && raw instanceof Blob) {
      return "[Blob " + (raw.type || "unknown") + ", " + raw.size + " bytes]";
    }
    if (typeof ArrayBuffer !== "undefined" && (raw instanceof ArrayBuffer || ArrayBuffer.isView(raw))) {
      return "[Binary " + (raw.byteLength || 0) + " bytes]";
    }
    if (typeof ReadableStream !== "undefined" && raw instanceof ReadableStream) {
      return "[ReadableStream]";
    }
    try {
      return serialize(raw, 0, new WeakSet());
    } catch {
      return "[Unserializable body]";
    }
  }

  function extractGraphqlOp(urlInfo, parsedReqBody, cfg) {
    if (!cfg.graphqlLabels) return "";
    const isGqlPath = /graphql/i.test(urlInfo.pathname);
    if (parsedReqBody && typeof parsedReqBody === "object" && !Array.isArray(parsedReqBody)) {
      if (typeof parsedReqBody.operationName === "string" && parsedReqBody.operationName.trim()) {
        return parsedReqBody.operationName.trim();
      }
      if (isGqlPath && typeof parsedReqBody.query === "string") {
        const m = parsedReqBody.query.match(/\b(?:query|mutation|subscription)\s+([A-Za-z_][A-Za-z0-9_]*)/);
        if (m) return m[1];
      }
    }
    if (isGqlPath && urlInfo.query && typeof urlInfo.query.operationName === "string") {
      return urlInfo.query.operationName;
    }
    return "";
  }

  function checkDuplicate(endpointKey, phase, cfg) {
    const recent = window.__DEVTOOLS_LOGGER_API_RECENT__;
    if (!recent || !cfg.dupWindowMs) return false;
    const key = phase + "|" + endpointKey;
    const now = Date.now();
    const prev = recent.get(key);
    recent.set(key, now);
    if (recent.size > 300) {
      const firstKey = recent.keys().next().value;
      if (firstKey !== undefined) recent.delete(firstKey);
    }
    return typeof prev === "number" && now - prev <= cfg.dupWindowMs;
  }

  function emitApiLog(apiMeta, cfg, caller) {
    try {
      if (!cfg.enabled || window.__DEVTOOLS_LOGGER_PAUSED__) return;
      const details = {};
      details.url = apiMeta.url;
      details.method = apiMeta.method;
      if (apiMeta.graphqlOp) details.operation = apiMeta.graphqlOp;
      if (apiMeta.phase === "response") {
        details.status = apiMeta.isError && !apiMeta.status ? "NETWORK_ERROR" : apiMeta.status + (apiMeta.statusText ? " " + apiMeta.statusText : "");
        if (typeof apiMeta.durationMs === "number") details.durationMs = Number(apiMeta.durationMs.toFixed(1));
        if (typeof apiMeta.sizeBytes === "number") details.sizeBytes = apiMeta.sizeBytes;
      }
      if (apiMeta.errorMessage) details.error = apiMeta.errorMessage;
      if (cfg.captureQuery && apiMeta.query && Object.keys(apiMeta.query).length > 0) {
        details.query = apiMeta.query;
      }
      if (cfg.captureHeaders) {
        if (apiMeta.requestHeaders && Object.keys(apiMeta.requestHeaders).length > 0) {
          details.requestHeaders = apiMeta.requestHeaders;
        }
        if (apiMeta.phase === "response" && apiMeta.responseHeaders && Object.keys(apiMeta.responseHeaders).length > 0) {
          details.responseHeaders = apiMeta.responseHeaders;
        }
      }
      if (cfg.captureRequestBody && apiMeta.requestBody !== undefined) {
        details.requestBody = apiMeta.requestBody;
      }
      if (apiMeta.phase === "response" && cfg.captureResponseBody && apiMeta.responseBody !== undefined) {
        details.responseBody = apiMeta.responseBody;
      }

      const serializedMeta = Object.assign({}, apiMeta);
      if (serializedMeta.requestBody !== undefined) {
        serializedMeta.requestBody = serialize(serializedMeta.requestBody, 0, new WeakSet());
      }
      if (serializedMeta.responseBody !== undefined) {
        serializedMeta.responseBody = serialize(serializedMeta.responseBody, 0, new WeakSet());
      }

      pushLog("api", [], {
        kind: "api",
        rawArgs: [serialize(details, 0, new WeakSet())],
        caller: caller || { source: apiMeta.transport.toUpperCase(), sourceUrl: "", line: null, col: null },
        api: serializedMeta,
      });
    } catch {}
  }

  function isTextLikeContentType(ct) {
    if (!ct) return true;
    const lower = ct.toLowerCase();
    if (BINARY_CONTENT_TYPE_RE.test(lower)) return false;
    return true;
  }

  function nextApiReqId() {
    window.__DEVTOOLS_LOGGER_API_SEQ__ = (window.__DEVTOOLS_LOGGER_API_SEQ__ || 0) + 1;
    return "req-" + window.__DEVTOOLS_LOGGER_API_SEQ__;
  }

  // Patch window.fetch
  if (typeof window.fetch === "function" && !window.__DEVTOOLS_LOGGER_FETCH_PATCHED__) {
    window.__DEVTOOLS_LOGGER_FETCH_PATCHED__ = true;
    const origFetch = window.fetch;
    window.__DEVTOOLS_LOGGER_ORIG__.fetch = origFetch;

    window.fetch = function __co_hook__(input, init) {
      let cfg = null;
      let urlInfo = null;
      let method = "GET";
      let reqHeaders = {};
      let reqBodyParsed = undefined;
      let reqId = "";
      let startMs = 0;
      let caller = null;
      let graphqlOp = "";
      let endpointKey = "";
      let tracked = false;

      try {
        cfg = getApiCfg();
        if (cfg.enabled && !window.__DEVTOOLS_LOGGER_PAUSED__) {
          const isReqObj = typeof Request !== "undefined" && input instanceof Request;
          const rawUrl = isReqObj ? input.url : input && typeof input === "object" && input.href ? input.href : String(input || "");
          urlInfo = resolveUrlInfo(rawUrl);
          method = String((init && init.method) || (isReqObj && input.method) || "GET").toUpperCase();

          if (urlInfo && !shouldIgnoreApiCall(urlInfo, method, cfg)) {
            tracked = true;
            trackDomain(urlInfo.origin);
            reqId = nextApiReqId();
            startMs = nowMs();
            caller = captureCaller();

            if (isReqObj && input.headers) {
              reqHeaders = normalizeHeaders(input.headers, cfg.redactSensitive);
            }
            if (init && init.headers) {
              reqHeaders = Object.assign(reqHeaders, normalizeHeaders(init.headers, cfg.redactSensitive));
            }
            if (init && Object.prototype.hasOwnProperty.call(init, "body")) {
              reqBodyParsed = parseBodyValue(init.body);
            }
            graphqlOp = extractGraphqlOp(urlInfo, reqBodyParsed, cfg);
            endpointKey = method + " " + urlInfo.origin + urlInfo.pathname + (graphqlOp ? "#" + graphqlOp : "");

            if (cfg.logRequests && !cfg.failuresOnly) {
              const isDup = checkDuplicate(endpointKey, "request", cfg);
              emitApiLog(
                {
                  reqId,
                  transport: "fetch",
                  phase: "request",
                  method,
                  url: urlInfo.href,
                  origin: urlInfo.origin,
                  host: urlInfo.host,
                  pathname: urlInfo.pathname,
                  search: urlInfo.search,
                  query: cfg.captureQuery ? urlInfo.query : {},
                  status: 0,
                  statusText: "",
                  ok: true,
                  durationMs: null,
                  sizeBytes: null,
                  graphqlOp,
                  isError: false,
                  isSlow: false,
                  isDuplicate: isDup,
                  requestHeaders: cfg.captureHeaders ? reqHeaders : {},
                  responseHeaders: {},
                  requestBody: cfg.captureRequestBody ? reqBodyParsed : undefined,
                  responseBody: undefined,
                  errorMessage: "",
                  endpointKey,
                },
                cfg,
                caller
              );
            }
          }
        }
      } catch {}

      const fetchPromise = origFetch.apply(this, arguments);
      if (!tracked || !fetchPromise || typeof fetchPromise.then !== "function") {
        return fetchPromise;
      }

      fetchPromise.then(
        function (response) {
          try {
            const latestCfg = getApiCfg();
            if (!latestCfg.enabled || !latestCfg.logResponses) return;
            const durationMs = nowMs() - startMs;
            const status = response ? response.status : 0;
            const statusText = response ? response.statusText || "" : "";
            const ok = response ? Boolean(response.ok) : false;
            const isError = !ok || status >= 400;
            if (latestCfg.failuresOnly && !isError) return;

            const respHeaders = latestCfg.captureHeaders && response
              ? normalizeHeaders(response.headers, latestCfg.redactSensitive)
              : {};
            const ct = response && response.headers ? response.headers.get("content-type") || "" : "";
            const cl = response && response.headers ? Number(response.headers.get("content-length")) : NaN;
            const isSlow = latestCfg.slowThresholdMs > 0 && durationMs >= latestCfg.slowThresholdMs;
            const isDup = checkDuplicate(endpointKey, "response", latestCfg);

            const finalize = function (respBody, measuredSize) {
              emitApiLog(
                {
                  reqId,
                  transport: "fetch",
                  phase: "response",
                  method,
                  url: urlInfo.href,
                  origin: urlInfo.origin,
                  host: urlInfo.host,
                  pathname: urlInfo.pathname,
                  search: urlInfo.search,
                  query: latestCfg.captureQuery ? urlInfo.query : {},
                  status,
                  statusText,
                  ok,
                  durationMs,
                  sizeBytes: Number.isFinite(cl) && cl >= 0 ? cl : measuredSize,
                  graphqlOp,
                  isError,
                  isSlow,
                  isDuplicate: isDup,
                  requestHeaders: latestCfg.captureHeaders ? reqHeaders : {},
                  responseHeaders: respHeaders,
                  requestBody: latestCfg.captureRequestBody ? reqBodyParsed : undefined,
                  responseBody: latestCfg.captureResponseBody ? respBody : undefined,
                  errorMessage: "",
                  endpointKey,
                },
                latestCfg,
                caller
              );
            };

            if (latestCfg.captureResponseBody && response && typeof response.clone === "function" && response.type !== "opaque" && isTextLikeContentType(ct)) {
              try {
                const clone = response.clone();
                clone.text().then(
                  function (text) {
                    finalize(parseBodyValue(text), text.length);
                  },
                  function () {
                    finalize(undefined, null);
                  }
                );
              } catch {
                finalize(undefined, null);
              }
            } else {
              finalize(!isTextLikeContentType(ct) ? "[Binary " + ct + "]" : undefined, null);
            }
          } catch {}
        },
        function (err) {
          try {
            const latestCfg = getApiCfg();
            if (!latestCfg.enabled || !latestCfg.logResponses) return;
            const durationMs = nowMs() - startMs;
            const isSlow = latestCfg.slowThresholdMs > 0 && durationMs >= latestCfg.slowThresholdMs;
            emitApiLog(
              {
                reqId,
                transport: "fetch",
                phase: "response",
                method,
                url: urlInfo.href,
                origin: urlInfo.origin,
                host: urlInfo.host,
                pathname: urlInfo.pathname,
                search: urlInfo.search,
                query: latestCfg.captureQuery ? urlInfo.query : {},
                status: 0,
                statusText: "ERR",
                ok: false,
                durationMs,
                sizeBytes: null,
                graphqlOp,
                isError: true,
                isSlow,
                isDuplicate: false,
                requestHeaders: latestCfg.captureHeaders ? reqHeaders : {},
                responseHeaders: {},
                requestBody: latestCfg.captureRequestBody ? reqBodyParsed : undefined,
                responseBody: undefined,
                errorMessage: err && err.message ? String(err.message) : String(err || "Network error"),
                endpointKey,
              },
              latestCfg,
              caller
            );
          } catch {}
        }
      );

      return fetchPromise;
    };
  }

  // Patch XMLHttpRequest
  if (typeof XMLHttpRequest !== "undefined" && !window.__DEVTOOLS_LOGGER_XHR_PATCHED__) {
    window.__DEVTOOLS_LOGGER_XHR_PATCHED__ = true;
    const origOpen = XMLHttpRequest.prototype.open;
    const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
    const origSend = XMLHttpRequest.prototype.send;
    window.__DEVTOOLS_LOGGER_ORIG__.xhrOpen = origOpen;
    window.__DEVTOOLS_LOGGER_ORIG__.xhrSetHeader = origSetHeader;
    window.__DEVTOOLS_LOGGER_ORIG__.xhrSend = origSend;

    XMLHttpRequest.prototype.open = function __co_hook__(method, url) {
      try {
        this.__coXhr = {
          method: String(method || "GET").toUpperCase(),
          rawUrl: url,
          headers: {},
          caller: captureCaller(),
        };
      } catch {}
      return origOpen.apply(this, arguments);
    };

    XMLHttpRequest.prototype.setRequestHeader = function __co_hook__(header, value) {
      try {
        if (this.__coXhr && header) {
          this.__coXhr.headers[String(header)] = String(value);
        }
      } catch {}
      return origSetHeader.apply(this, arguments);
    };

    XMLHttpRequest.prototype.send = function __co_hook__(body) {
      try {
        const meta = this.__coXhr;
        const cfg = getApiCfg();
        if (meta && cfg.enabled && !window.__DEVTOOLS_LOGGER_PAUSED__) {
          const urlInfo = resolveUrlInfo(meta.rawUrl);
          if (urlInfo && !shouldIgnoreApiCall(urlInfo, meta.method, cfg)) {
            trackDomain(urlInfo.origin);
            const reqId = nextApiReqId();
            const startMs = nowMs();
            const reqHeaders = normalizeHeaders(meta.headers, cfg.redactSensitive);
            const reqBodyParsed = body !== undefined ? parseBodyValue(body) : undefined;
            const graphqlOp = extractGraphqlOp(urlInfo, reqBodyParsed, cfg);
            const endpointKey = meta.method + " " + urlInfo.origin + urlInfo.pathname + (graphqlOp ? "#" + graphqlOp : "");

            if (cfg.logRequests && !cfg.failuresOnly) {
              const isDup = checkDuplicate(endpointKey, "request", cfg);
              emitApiLog(
                {
                  reqId,
                  transport: "xhr",
                  phase: "request",
                  method: meta.method,
                  url: urlInfo.href,
                  origin: urlInfo.origin,
                  host: urlInfo.host,
                  pathname: urlInfo.pathname,
                  search: urlInfo.search,
                  query: cfg.captureQuery ? urlInfo.query : {},
                  status: 0,
                  statusText: "",
                  ok: true,
                  durationMs: null,
                  sizeBytes: null,
                  graphqlOp,
                  isError: false,
                  isSlow: false,
                  isDuplicate: isDup,
                  requestHeaders: cfg.captureHeaders ? reqHeaders : {},
                  responseHeaders: {},
                  requestBody: cfg.captureRequestBody ? reqBodyParsed : undefined,
                  responseBody: undefined,
                  errorMessage: "",
                  endpointKey,
                },
                cfg,
                meta.caller
              );
            }

            const xhr = this;
            let emitted = false;
            const onDone = function (kindLabel) {
              if (emitted) return;
              emitted = true;
              try {
                const latestCfg = getApiCfg();
                if (!latestCfg.enabled || !latestCfg.logResponses) return;
                const durationMs = nowMs() - startMs;
                const status = typeof xhr.status === "number" ? xhr.status : 0;
                const statusText = xhr.statusText || (kindLabel !== "load" ? kindLabel.toUpperCase() : "");
                const isError = kindLabel !== "load" || status === 0 || status >= 400;
                if (latestCfg.failuresOnly && !isError) return;

                let respHeaders = {};
                let ct = "";
                try {
                  const rawH = xhr.getAllResponseHeaders();
                  respHeaders = latestCfg.captureHeaders ? parseRawHeaderString(rawH, latestCfg.redactSensitive) : {};
                  ct = xhr.getResponseHeader("content-type") || "";
                } catch {}

                let respBody = undefined;
                let sizeBytes = null;
                if (latestCfg.captureResponseBody && kindLabel === "load") {
                  try {
                    const rt = xhr.responseType || "";
                    if ((rt === "" || rt === "text") && isTextLikeContentType(ct)) {
                      const txt = xhr.responseText || "";
                      sizeBytes = txt.length;
                      respBody = parseBodyValue(txt);
                    } else if (rt === "json") {
                      respBody = parseBodyValue(xhr.response);
                    } else if (rt) {
                      respBody = "[" + rt + " response]";
                    }
                  } catch {}
                }

                const isSlow = latestCfg.slowThresholdMs > 0 && durationMs >= latestCfg.slowThresholdMs;
                const isDup = checkDuplicate(endpointKey, "response", latestCfg);

                emitApiLog(
                  {
                    reqId,
                    transport: "xhr",
                    phase: "response",
                    method: meta.method,
                    url: urlInfo.href,
                    origin: urlInfo.origin,
                    host: urlInfo.host,
                    pathname: urlInfo.pathname,
                    search: urlInfo.search,
                    query: latestCfg.captureQuery ? urlInfo.query : {},
                    status,
                    statusText,
                    ok: !isError,
                    durationMs,
                    sizeBytes,
                    graphqlOp,
                    isError,
                    isSlow,
                    isDuplicate: isDup,
                    requestHeaders: latestCfg.captureHeaders ? reqHeaders : {},
                    responseHeaders: respHeaders,
                    requestBody: latestCfg.captureRequestBody ? reqBodyParsed : undefined,
                    responseBody: respBody,
                    errorMessage: kindLabel !== "load" ? "Request " + kindLabel : "",
                    endpointKey,
                  },
                  latestCfg,
                  meta.caller
                );
              } catch {}
            };

            xhr.addEventListener("load", function () { onDone("load"); });
            xhr.addEventListener("error", function () { onDone("error"); });
            xhr.addEventListener("abort", function () { onDone("aborted"); });
            xhr.addEventListener("timeout", function () { onDone("timeout"); });
          }
        }
      } catch {}
      return origSend.apply(this, arguments);
    };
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
      groupStack.length = 0;
    },
    setPaused: function (flag) {
      window.__DEVTOOLS_LOGGER_PAUSED__ = Boolean(flag);
    },
    setApiConfig: function (cfg) {
      if (cfg && typeof cfg === "object") {
        window.__DEVTOOLS_LOGGER_API_CONFIG__ = Object.assign({}, DEFAULT_API_CONFIG, cfg);
      }
    },
    getApiConfig: function () {
      return getApiCfg();
    },
    getApiDomains: function () {
      return Object.assign({}, window.__DEVTOOLS_LOGGER_API_DOMAINS__ || {});
    },
    clearApiDomains: function () {
      window.__DEVTOOLS_LOGGER_API_DOMAINS__ = {};
    },
    emitDemoApiLogs: function () {
      const cfg = getApiCfg();
      const prevEnabled = cfg.enabled;
      cfg.enabled = true;
      const samples = [
        {
          reqId: "demo-1",
          transport: "fetch",
          phase: "request",
          method: "GET",
          url: "https://api.example.com/v1/users?role=admin",
          origin: "https://api.example.com",
          host: "api.example.com",
          pathname: "/v1/users",
          search: "?role=admin",
          query: { role: "admin" },
          status: 0,
          statusText: "",
          ok: true,
          durationMs: null,
          sizeBytes: null,
          graphqlOp: "",
          isError: false,
          isSlow: false,
          isDuplicate: false,
          requestHeaders: { Accept: "application/json", Authorization: "[REDACTED]" },
          responseHeaders: {},
          requestBody: undefined,
          responseBody: undefined,
          errorMessage: "",
          endpointKey: "GET https://api.example.com/v1/users",
        },
        {
          reqId: "demo-1",
          transport: "fetch",
          phase: "response",
          method: "GET",
          url: "https://api.example.com/v1/users?role=admin",
          origin: "https://api.example.com",
          host: "api.example.com",
          pathname: "/v1/users",
          search: "?role=admin",
          query: { role: "admin" },
          status: 200,
          statusText: "OK",
          ok: true,
          durationMs: 48.2,
          sizeBytes: 184,
          graphqlOp: "",
          isError: false,
          isSlow: false,
          isDuplicate: false,
          requestHeaders: { Accept: "application/json", Authorization: "[REDACTED]" },
          responseHeaders: { "content-type": "application/json" },
          requestBody: undefined,
          responseBody: { count: 2, users: [{ id: 1, name: "Alice" }, { id: 2, name: "Bob" }] },
          errorMessage: "",
          endpointKey: "GET https://api.example.com/v1/users",
        },
        {
          reqId: "demo-2",
          transport: "fetch",
          phase: "response",
          method: "GET",
          url: "https://api.example.com/v1/users?role=admin",
          origin: "https://api.example.com",
          host: "api.example.com",
          pathname: "/v1/users",
          search: "?role=admin",
          query: { role: "admin" },
          status: 200,
          statusText: "OK",
          ok: true,
          durationMs: 742.5,
          sizeBytes: 245,
          graphqlOp: "",
          isError: false,
          isSlow: true,
          isDuplicate: true,
          requestHeaders: { Accept: "application/json", Authorization: "[REDACTED]" },
          responseHeaders: { "content-type": "application/json" },
          requestBody: undefined,
          responseBody: { count: 3, users: [{ id: 1, name: "Alice" }, { id: 2, name: "Bob" }, { id: 3, name: "Carol" }] },
          errorMessage: "",
          endpointKey: "GET https://api.example.com/v1/users",
        },
        {
          reqId: "demo-3",
          transport: "xhr",
          phase: "response",
          method: "POST",
          url: "https://auth.example.com/oauth/token",
          origin: "https://auth.example.com",
          host: "auth.example.com",
          pathname: "/oauth/token",
          search: "",
          query: {},
          status: 401,
          statusText: "Unauthorized",
          ok: false,
          durationMs: 129.4,
          sizeBytes: 62,
          graphqlOp: "",
          isError: true,
          isSlow: false,
          isDuplicate: false,
          requestHeaders: { "Content-Type": "application/json" },
          responseHeaders: { "content-type": "application/json" },
          requestBody: { grant_type: "refresh_token" },
          responseBody: { error: "invalid_grant", message: "Token expired" },
          errorMessage: "",
          endpointKey: "POST https://auth.example.com/oauth/token",
        },
      ];
      samples.forEach(function (s) {
        trackDomain(s.origin);
        emitApiLog(s, cfg, { source: "demo", sourceUrl: "", line: null, col: null });
      });
      cfg.enabled = prevEnabled;
    },
  };

  return true;
})();
