(function () {
  "use strict";

  const VERSION = 3;
  const MAX_BUFFER = 2000;
  const MAX_DEPTH = 6;
  const MAX_KEYS = 100;
  const MAX_TABLE_ROWS = 200;
  const MAX_TABLE_COLS = 40;
  const MAX_STRING = 8000;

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
  };

  return true;
})();
