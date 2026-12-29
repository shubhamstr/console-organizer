(() => {
  "use strict";

  const HOOK_VERSION = 4;
  const POLL_INTERVAL_MS = 350;
  const PANEL_MAX_LOGS = 5000;
  const PREFS_KEY = "console_organizer_prefs_v2";
  const PRESETS_KEY = "console_organizer_presets_v1";
  const RULES_KEY = "console_organizer_rules_v1";
  const WATCH_KEY = "console_organizer_watch_v1";
  const API_CONFIG_KEY = "console_organizer_api_v1";
  const API_DOMAIN_BY_HOST_KEY = "console_organizer_api_domain_by_host_v1";

  const LEVEL_ICONS = {
    log: "•",
    info: "ℹ",
    warn: "⚠",
    error: "✖",
    debug: "◦",
    table: "▦",
    group: "▸",
    api: "⇄",
  };

  const ALLOWED_CSS_PROPS = new Set([
    "color",
    "background",
    "background-color",
    "font-weight",
    "font-style",
    "font-size",
    "font-family",
    "text-decoration",
    "text-transform",
    "letter-spacing",
    "padding",
    "padding-left",
    "padding-right",
    "padding-top",
    "padding-bottom",
    "margin",
    "margin-left",
    "margin-right",
    "border",
    "border-radius",
    "border-color",
    "border-width",
    "border-style",
    "border-left",
    "border-right",
    "border-top",
    "border-bottom",
    "line-height",
    "opacity",
    "text-shadow",
    "box-shadow",
    "display",
  ]);

  const AUTO_COLOR_TOKEN_RE =
    /(https?:\/\/[^\s"'<>]+|\[[A-Za-z0-9_.:/-]{1,24}\]|\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b|\b[1-5]\d{2}\b(?=\s|$|[^0-9A-Za-z]))/g;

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
  const importBtn = document.getElementById("importBtn");
  const importSessionFile = document.getElementById("importSessionFile");

  const levelCheckboxes = {
    log: document.getElementById("showLog"),
    info: document.getElementById("showInfo"),
    warn: document.getElementById("showWarn"),
    error: document.getElementById("showError"),
    debug: document.getElementById("showDebug"),
    table: document.getElementById("showTable"),
    group: document.getElementById("showGroup"),
    api: document.getElementById("showApi"),
  };

  const levelCounts = {
    log: document.getElementById("countLog"),
    info: document.getElementById("countInfo"),
    warn: document.getElementById("countWarn"),
    error: document.getElementById("countError"),
    debug: document.getElementById("countDebug"),
    table: document.getElementById("countTable"),
    group: document.getElementById("countGroup"),
    api: document.getElementById("countApi"),
  };

  const onlyPinnedEl = document.getElementById("onlyPinned");
  const countPinnedEl = document.getElementById("countPinned");

  const expandAllBtn = document.getElementById("expandAllBtn");
  const collapseAllBtn = document.getElementById("collapseAllBtn");
  const apiBtn = document.getElementById("apiBtn");
  const apiDomainCountEl = document.getElementById("apiDomainCount");
  const apiDomainSelect = document.getElementById("apiDomainSelect");
  const presetsBtn = document.getElementById("presetsBtn");
  const presetsCountEl = document.getElementById("presetsCount");
  const presetBarEl = document.getElementById("presetBar");
  const rulesBtn = document.getElementById("rulesBtn");
  const rulesCountEl = document.getElementById("rulesCount");
  const watchBtn = document.getElementById("watchBtn");
  const watchHitCountEl = document.getElementById("watchHitCount");
  const diffBtn = document.getElementById("diffBtn");
  const diffSelectedCountEl = document.getElementById("diffSelectedCount");
  const guideBtn = document.getElementById("guideBtn");

  const groupSimilarEl = document.getElementById("groupSimilar");
  const showTimestampsEl = document.getElementById("showTimestamps");
  const autoColorEl = document.getElementById("autoColor");
  const preserveLogEl = document.getElementById("preserveLog");
  const autoScrollEl = document.getElementById("autoScroll");

  const statusSummaryEl = document.getElementById("statusSummary");
  const regexErrorEl = document.getElementById("regexError");
  const hookWarningEl = document.getElementById("hookWarning");
  const diffBannerEl = document.getElementById("diffBanner");
  const pauseIndicatorEl = document.getElementById("pauseIndicator");
  const toastMessageEl = document.getElementById("toastMessage");

  // Modal elements
  const modalBackdrop = document.getElementById("modalBackdrop");
  const apiModal = document.getElementById("apiModal");
  const apiEnabledToggle = document.getElementById("apiEnabledToggle");
  const apiClearDomainsBtn = document.getElementById("apiClearDomainsBtn");
  const apiLogRequestsEl = document.getElementById("apiLogRequests");
  const apiLogResponsesEl = document.getElementById("apiLogResponses");
  const apiFailuresOnlyEl = document.getElementById("apiFailuresOnly");
  const apiIgnoreNoiseEl = document.getElementById("apiIgnoreNoise");
  const apiGraphqlLabelsEl = document.getElementById("apiGraphqlLabels");
  const apiCaptureHeadersEl = document.getElementById("apiCaptureHeaders");
  const apiCaptureQueryEl = document.getElementById("apiCaptureQuery");
  const apiCaptureReqBodyEl = document.getElementById("apiCaptureReqBody");
  const apiCaptureResBodyEl = document.getElementById("apiCaptureResBody");
  const apiRedactSensitiveEl = document.getElementById("apiRedactSensitive");
  const apiSlowThresholdEl = document.getElementById("apiSlowThreshold");
  const apiIgnoredPatternsEl = document.getElementById("apiIgnoredPatterns");
  const apiActiveDomainHintEl = document.getElementById("apiActiveDomainHint");
  const apiCustomDomainForm = document.getElementById("apiCustomDomainForm");
  const apiCustomDomainInput = document.getElementById("apiCustomDomainInput");
  const apiDomainsListEl = document.getElementById("apiDomainsList");

  const presetsModal = document.getElementById("presetsModal");
  const presetForm = document.getElementById("presetForm");
  const presetNameInput = document.getElementById("presetNameInput");
  const presetsListEl = document.getElementById("presetsList");

  const rulesModal = document.getElementById("rulesModal");
  const openGuideFromRulesBtn = document.getElementById("openGuideFromRulesBtn");
  const exportRulesBtn = document.getElementById("exportRulesBtn");
  const importRulesBtn = document.getElementById("importRulesBtn");
  const importRulesFile = document.getElementById("importRulesFile");
  const ruleForm = document.getElementById("ruleForm");
  const ruleEditIdEl = document.getElementById("ruleEditId");
  const ruleNameEl = document.getElementById("ruleName");
  const rulePatternEl = document.getElementById("rulePattern");
  const ruleLevelEl = document.getElementById("ruleLevel");
  const ruleBadgeEl = document.getElementById("ruleBadge");
  const ruleRegexEl = document.getElementById("ruleRegex");
  const ruleMatchCaseEl = document.getElementById("ruleMatchCase");
  const ruleTextColorEl = document.getElementById("ruleTextColor");
  const ruleUseTextEl = document.getElementById("ruleUseText");
  const ruleBgColorEl = document.getElementById("ruleBgColor");
  const ruleUseBgEl = document.getElementById("ruleUseBg");
  const ruleBorderColorEl = document.getElementById("ruleBorderColor");
  const ruleUseBorderEl = document.getElementById("ruleUseBorder");
  const ruleCancelEditBtn = document.getElementById("ruleCancelEditBtn");
  const ruleSaveBtn = document.getElementById("ruleSaveBtn");
  const rulePreviewRow = document.getElementById("rulePreviewRow");
  const rulePreviewBadge = document.getElementById("rulePreviewBadge");
  const rulesListEl = document.getElementById("rulesList");

  const watchModal = document.getElementById("watchModal");
  const watchDesktopNotifyEl = document.getElementById("watchDesktopNotify");
  const clearWatchHitsBtn = document.getElementById("clearWatchHitsBtn");
  const watchForm = document.getElementById("watchForm");
  const watchNameEl = document.getElementById("watchName");
  const watchPatternEl = document.getElementById("watchPattern");
  const watchLevelEl = document.getElementById("watchLevel");
  const watchRegexEl = document.getElementById("watchRegex");
  const watchMatchCaseEl = document.getElementById("watchMatchCase");
  const watchListEl = document.getElementById("watchList");

  const diffModal = document.getElementById("diffModal");
  const diffShowUnchangedEl = document.getElementById("diffShowUnchanged");
  const diffSwapBtn = document.getElementById("diffSwapBtn");
  const diffClearSelectionBtn = document.getElementById("diffClearSelectionBtn");
  const diffLabelA = document.getElementById("diffLabelA");
  const diffLabelB = document.getElementById("diffLabelB");
  const diffSummaryEl = document.getElementById("diffSummary");
  const diffOutputEl = document.getElementById("diffOutput");

  const guideModal = document.getElementById("guideModal");
  const runDemoLogsBtn = document.getElementById("runDemoLogsBtn");

  // State
  let logs = [];
  let lastSeq = 0;
  let isFetching = false;
  let isPaused = false;
  let hookSourceCache = null;
  let hookInstalling = false;
  let toastTimer = null;
  let watchToastTimer = null;
  let watchBatch = [];
  let activeMatchIndex = -1;
  let matchElements = [];
  let lastVisibleEntries = [];
  let statusPort = null;
  let lastBadgeErrorCount = -1;

  // Persistent per-panel interactive states
  const expandedPaths = new Map(); // pathKey -> boolean
  const groupExpandedState = new Map(); // groupId -> boolean
  const tableSortState = new Map(); // logId -> { col, dir }
  const pinnedIds = new Set();
  const watchMatchedIds = new Set();
  let diffSelection = []; // [logIdA, logIdB]
  let watchTotalHits = 0;
  let currentPageHost = "global";
  let selectedApiDomain = "all"; // "all" | "none" | origin URL
  const apiDomainCounts = new Map(); // origin -> count
  let lastDomainSignature = "";

  // Storage helpers
  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / sandbox errors
    }
  }

  const defaultPrefs = {
    matchCase: false,
    useRegex: false,
    invert: false,
    groupSimilar: true,
    showTimestamps: true,
    autoColor: true,
    preserveLog: false,
    autoScroll: true,
    exportFormat: "json",
    watchDesktopNotify: false,
  };
  const prefs = { ...defaultPrefs, ...loadJson(PREFS_KEY, {}) };
  let presets = Array.isArray(loadJson(PRESETS_KEY, [])) ? loadJson(PRESETS_KEY, []) : [];
  let colorRules = Array.isArray(loadJson(RULES_KEY, [])) ? loadJson(RULES_KEY, []) : [];
  let watchRules = Array.isArray(loadJson(WATCH_KEY, [])) ? loadJson(WATCH_KEY, []) : [];

  const defaultApiConfig = {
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
  let apiConfig = { ...defaultApiConfig, ...loadJson(API_CONFIG_KEY, {}) };
  let apiDomainByHost = loadJson(API_DOMAIN_BY_HOST_KEY, {});
  if (!apiDomainByHost || typeof apiDomainByHost !== "object") apiDomainByHost = {};

  function saveApiConfig() {
    saveJson(API_CONFIG_KEY, apiConfig);
    syncApiConfigToPage();
  }

  function saveApiDomainSelection(domain) {
    selectedApiDomain = domain || "all";
    apiDomainByHost[currentPageHost] = selectedApiDomain;
    saveJson(API_DOMAIN_BY_HOST_KEY, apiDomainByHost);
    renderApiDomainDropdown();
    if (!apiModal.hidden) renderApiDomainsList();
  }

  function loadApiDomainForHost(host) {
    currentPageHost = host || "global";
    const saved = apiDomainByHost[currentPageHost];
    selectedApiDomain = typeof saved === "string" && saved ? saved : "all";
    if (selectedApiDomain !== "all" && selectedApiDomain !== "none" && !apiDomainCounts.has(selectedApiDomain)) {
      apiDomainCounts.set(selectedApiDomain, 0);
    }
    renderApiDomainDropdown();
  }

  function refreshPageHost(callback) {
    try {
      chrome.devtools.inspectedWindow.eval("location.host || location.hostname || 'global'", (host, isEx) => {
        if (!isEx && typeof host === "string" && host) {
          loadApiDomainForHost(host);
        }
        if (callback) callback();
      });
    } catch {
      if (callback) callback();
    }
  }

  function syncApiConfigToPage() {
    try {
      const serialized = JSON.stringify(apiConfig);
      chrome.devtools.inspectedWindow.eval(
        `window.__DEVTOOLS_LOGGER_API_CONFIG__ = ${serialized}; window.__DEVTOOLS_LOGGER_API__ && window.__DEVTOOLS_LOGGER_API__.setApiConfig(${serialized});`
      );
    } catch {}
  }

  function applyApiConfigToUI() {
    apiEnabledToggle.checked = Boolean(apiConfig.enabled);
    apiLogRequestsEl.checked = Boolean(apiConfig.logRequests);
    apiLogResponsesEl.checked = Boolean(apiConfig.logResponses);
    apiFailuresOnlyEl.checked = Boolean(apiConfig.failuresOnly);
    apiIgnoreNoiseEl.checked = Boolean(apiConfig.ignoreNoise);
    apiGraphqlLabelsEl.checked = Boolean(apiConfig.graphqlLabels);
    apiCaptureHeadersEl.checked = Boolean(apiConfig.captureHeaders);
    apiCaptureQueryEl.checked = Boolean(apiConfig.captureQuery);
    apiCaptureReqBodyEl.checked = Boolean(apiConfig.captureRequestBody);
    apiCaptureResBodyEl.checked = Boolean(apiConfig.captureResponseBody);
    apiRedactSensitiveEl.checked = Boolean(apiConfig.redactSensitive);
    apiSlowThresholdEl.value = String(typeof apiConfig.slowThresholdMs === "number" ? apiConfig.slowThresholdMs : 500);
    apiIgnoredPatternsEl.value = Array.isArray(apiConfig.ignoredPatterns)
      ? apiConfig.ignoredPatterns.join(", ")
      : "";
  }

  function recordApiDomain(origin) {
    if (!origin || typeof origin !== "string") return;
    apiDomainCounts.set(origin, (apiDomainCounts.get(origin) || 0) + 1);
  }

  function renderApiDomainDropdown(force = false) {
    const entries = Array.from(apiDomainCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const totalCalls = entries.reduce((sum, [, c]) => sum + c, 0);
    const sig = `${selectedApiDomain}|${entries.map(([d, c]) => `${d}:${c}`).join(",")}`;
    if (!force && sig === lastDomainSignature) return;
    lastDomainSignature = sig;

    const frag = document.createDocumentFragment();
    const allOpt = document.createElement("option");
    allOpt.value = "all";
    allOpt.textContent = `All domains (${totalCalls})`;
    frag.appendChild(allOpt);

    const noneOpt = document.createElement("option");
    noneOpt.value = "none";
    noneOpt.textContent = "None (hide API)";
    frag.appendChild(noneOpt);

    entries.forEach(([origin, count]) => {
      const opt = document.createElement("option");
      opt.value = origin;
      opt.textContent = `${origin} (${count})`;
      frag.appendChild(opt);
    });

    apiDomainSelect.innerHTML = "";
    apiDomainSelect.appendChild(frag);
    if (selectedApiDomain !== "all" && selectedApiDomain !== "none" && !apiDomainCounts.has(selectedApiDomain)) {
      const customOpt = document.createElement("option");
      customOpt.value = selectedApiDomain;
      customOpt.textContent = `${selectedApiDomain} (0)`;
      apiDomainSelect.appendChild(customOpt);
    }
    apiDomainSelect.value = selectedApiDomain;

    const domainCount = entries.length;
    apiDomainCountEl.textContent = String(domainCount);
    apiDomainCountEl.hidden = domainCount === 0;

    if (apiActiveDomainHintEl) {
      if (selectedApiDomain === "all") apiActiveDomainHintEl.textContent = `Showing: All domains (${currentPageHost})`;
      else if (selectedApiDomain === "none") apiActiveDomainHintEl.textContent = `Showing: Hidden (${currentPageHost})`;
      else apiActiveDomainHintEl.textContent = `Showing: ${selectedApiDomain} (${currentPageHost})`;
    }
  }

  function syncDomainsFromPage() {
    try {
      chrome.devtools.inspectedWindow.eval(
        "window.__DEVTOOLS_LOGGER_API__ && window.__DEVTOOLS_LOGGER_API__.getApiDomains ? window.__DEVTOOLS_LOGGER_API__.getApiDomains() : null",
        (domains, isEx) => {
          if (isEx || !domains || typeof domains !== "object") return;
          let changed = false;
          for (const [origin, count] of Object.entries(domains)) {
            if (!origin) continue;
            const num = Number(count) || 0;
            const prev = apiDomainCounts.get(origin) || 0;
            if (num > prev) {
              apiDomainCounts.set(origin, num);
              changed = true;
            } else if (!apiDomainCounts.has(origin)) {
              apiDomainCounts.set(origin, num);
              changed = true;
            }
          }
          if (changed) {
            renderApiDomainDropdown();
            if (!apiModal.hidden) renderApiDomainsList();
          }
        }
      );
    } catch {}
  }

  function renderApiDomainsList() {
    apiDomainsListEl.innerHTML = "";
    const entries = Array.from(apiDomainCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

    if (entries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "list-empty";
      empty.textContent = "No API domains discovered yet. Trigger a fetch/XHR call on the page or add one manually above.";
      apiDomainsListEl.appendChild(empty);
      return;
    }

    // "All domains" row
    const allRow = document.createElement("div");
    allRow.className = "list-item";
    const allInfo = document.createElement("div");
    allInfo.className = "list-item-main";
    const allTitle = document.createElement("div");
    allTitle.className = "list-item-title";
    allTitle.textContent = "All domains";
    if (selectedApiDomain === "all") {
      const b = document.createElement("span");
      b.className = "domain-badge-active";
      b.textContent = "Active";
      allTitle.appendChild(b);
    }
    const allSub = document.createElement("div");
    allSub.className = "list-item-sub";
    allSub.textContent = "Display API requests & responses from every discovered domain";
    allInfo.append(allTitle, allSub);
    const allActs = document.createElement("div");
    allActs.className = "list-item-actions";
    const showAllBtn = document.createElement("button");
    showAllBtn.type = "button";
    showAllBtn.className = "icon-btn";
    showAllBtn.textContent = "Show all";
    showAllBtn.addEventListener("click", () => {
      saveApiDomainSelection("all");
      render();
      showToast("Showing all API domains");
    });
    allActs.appendChild(showAllBtn);
    allRow.append(allInfo, allActs);
    apiDomainsListEl.appendChild(allRow);

    entries.forEach(([origin, count]) => {
      const row = document.createElement("div");
      row.className = "list-item";
      const main = document.createElement("div");
      main.className = "list-item-main";
      const title = document.createElement("div");
      title.className = "list-item-title mono";
      title.textContent = origin;
      if (selectedApiDomain === origin) {
        const b = document.createElement("span");
        b.className = "domain-badge-active";
        b.textContent = "Selected";
        title.appendChild(b);
      }
      const sub = document.createElement("div");
      sub.className = "list-item-sub";
      sub.textContent = `${count} intercepted ${count === 1 ? "event" : "events"}`;
      main.append(title, sub);

      const acts = document.createElement("div");
      acts.className = "list-item-actions";
      const selBtn = document.createElement("button");
      selBtn.type = "button";
      selBtn.className = "icon-btn";
      selBtn.textContent = selectedApiDomain === origin ? "Selected" : "Select";
      selBtn.disabled = selectedApiDomain === origin;
      selBtn.addEventListener("click", () => {
        saveApiDomainSelection(origin);
        render();
        showToast(`Filtering API logs to ${origin}`);
      });
      acts.appendChild(selBtn);
      row.append(main, acts);
      apiDomainsListEl.appendChild(row);
    });
  }

  function savePrefs() {
    saveJson(PREFS_KEY, prefs);
  }
  function savePresets() {
    saveJson(PRESETS_KEY, presets);
    renderPresetBar();
  }
  function saveRules() {
    saveJson(RULES_KEY, colorRules);
    updateFeatureCounts();
  }
  function saveWatchRules() {
    saveJson(WATCH_KEY, watchRules);
    updateFeatureCounts();
  }

  function genId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  // Theme & UI initialization
  function applyTheme() {
    try {
      const themeName = chrome?.devtools?.panels?.themeName;
      if (themeName === "dark") {
        document.documentElement.dataset.theme = "dark";
      } else if (themeName === "default" || themeName === "light") {
        document.documentElement.dataset.theme = "light";
      }
    } catch {
      // CSS prefers-color-scheme fallback
    }
  }

  function applyPrefsToUI() {
    matchCaseBtn.setAttribute("aria-pressed", String(prefs.matchCase));
    regexBtn.setAttribute("aria-pressed", String(prefs.useRegex));
    invertBtn.setAttribute("aria-pressed", String(prefs.invert));
    groupSimilarEl.checked = prefs.groupSimilar;
    showTimestampsEl.checked = prefs.showTimestamps;
    autoColorEl.checked = prefs.autoColor;
    preserveLogEl.checked = prefs.preserveLog;
    autoScrollEl.checked = prefs.autoScroll;
    watchDesktopNotifyEl.checked = Boolean(prefs.watchDesktopNotify);
    exportFormatEl.value = ["json", "txt", "html", "csv", "md"].includes(prefs.exportFormat)
      ? prefs.exportFormat
      : "json";
    document.body.classList.toggle("hide-timestamps", !prefs.showTimestamps);
  }

  // Top extension icon sync (enabled / disabled + error badge)
  function syncExtensionIcon(forceErrorCount) {
    try {
      const tabId = chrome?.devtools?.inspectedWindow?.tabId;
      if (typeof tabId !== "number" || tabId < 0) return;

      const errorCount =
        typeof forceErrorCount === "number"
          ? forceErrorCount
          : logs.reduce((acc, item) => (item.type === "error" ? acc + 1 : acc), 0);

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
        errorCount,
      });
      lastBadgeErrorCount = errorCount;
    } catch {
      // Ignore extension messaging errors
    }
  }

  // Hook installation (content-hook.js runs automatically at document_start;
  // this fallback covers tabs opened before install/reload)
  async function getHookSource() {
    if (hookSourceCache) return hookSourceCache;
    const url = chrome.runtime.getURL("content-hook.js");
    const res = await fetch(url);
    hookSourceCache = await res.text();
    return hookSourceCache;
  }

  async function installHook(callback) {
    if (hookInstalling) {
      if (callback) callback(false);
      return;
    }
    hookInstalling = true;
    try {
      const source = await getHookSource();
      const apiCfgJson = JSON.stringify(apiConfig);
      const wrapped = `window.__DEVTOOLS_LOGGER_PAUSED__ = ${Boolean(isPaused)};\nwindow.__DEVTOOLS_LOGGER_API_CONFIG__ = ${apiCfgJson};\n${source}`;
      chrome.devtools.inspectedWindow.eval(wrapped, (result, isException) => {
        hookInstalling = false;
        if (isException || !result) {
          showHookWarning("Cannot attach to this page");
          if (callback) callback(false);
        } else {
          showHookWarning("");
          syncApiConfigToPage();
          if (callback) callback(true);
        }
      });
    } catch {
      hookInstalling = false;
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

  function showToast(msg, duration = 1800) {
    if (toastTimer) clearTimeout(toastTimer);
    toastMessageEl.textContent = msg;
    toastMessageEl.hidden = false;
    toastTimer = setTimeout(() => {
      toastMessageEl.hidden = true;
      toastMessageEl.textContent = "";
    }, duration);
  }

  function computeSignature(entry) {
    try {
      const groupKey = Array.isArray(entry.groupPath)
        ? entry.groupPath.map((g) => g.id).join("/")
        : "";
      return `${entry.type}|${entry.kind || ""}|${groupKey}|${entry.source || ""}|${JSON.stringify(entry.args)}`;
    } catch {
      return `${entry.type}|${entry.source || ""}|${entry.id}`;
    }
  }

  // Fetching logs from page buffer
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
          installHook();
          return;
        }
        showHookWarning("");
        if (!Array.isArray(result) || result.length === 0) return;

        const newlyAdded = [];
        for (const item of result) {
          if (typeof item.seq === "number" && item.seq > lastSeq) {
            lastSeq = item.seq;
          }
          item.sig = computeSignature(item);
          if (item.groupId && !groupExpandedState.has(item.groupId)) {
            groupExpandedState.set(item.groupId, !item.collapsed);
          }
          if (item.type === "api" && item.api && item.api.origin) {
            recordApiDomain(item.api.origin);
          }
          logs.push(item);
          newlyAdded.push(item);
        }

        if (logs.length > PANEL_MAX_LOGS) {
          const dropCount = logs.length - PANEL_MAX_LOGS;
          logs.splice(0, dropCount);
        }

        renderApiDomainDropdown();
        if (!apiModal.hidden) renderApiDomainsList();
        processWatchAlerts(newlyAdded);
        render({ autoScrollOnAppend: true });
      });
    } catch {
      isFetching = false;
    }
  }

  // Navigation handling (content-hook.js auto-captures early page-load logs!)
  chrome.devtools.network.onNavigated.addListener((url) => {
    lastSeq = 0;
    if (prefs.preserveLog) {
      logs.push({
        id: genId("nav"),
        type: "nav",
        kind: "nav",
        url: url || "page",
        args: [],
        time: Date.now(),
        source: "",
        sourceUrl: "",
        groupPath: [],
        sig: `nav-${Date.now()}`,
      });
    } else {
      logs = [];
      expandedPaths.clear();
      groupExpandedState.clear();
      tableSortState.clear();
      pinnedIds.clear();
      watchMatchedIds.clear();
      apiDomainCounts.clear();
      diffSelection = [];
      activeMatchIndex = -1;
      updateDiffIndicator();
      renderApiDomainDropdown(true);
    }
    try {
      const parsedNav = new URL(url);
      if (parsedNav.host) loadApiDomainForHost(parsedNav.host);
    } catch {}
    render({ autoScrollOnAppend: true });
    syncApiConfigToPage();
    if (isPaused) {
      try {
        chrome.devtools.inspectedWindow.eval(
          "window.__DEVTOOLS_LOGGER_PAUSED__ = true; window.__DEVTOOLS_LOGGER_API__ && window.__DEVTOOLS_LOGGER_API__.setPaused(true);"
        );
      } catch {}
    }
    setTimeout(() => fetchLogs(), 100);
    setTimeout(() => installHook(), 350);
  });

  // Regex & search helpers
  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function compileRuleRegex(pattern, isRegex, matchCase) {
    if (!pattern) return null;
    try {
      const source = isRegex ? pattern : escapeRegExp(pattern);
      return new RegExp(source, matchCase ? "g" : "gi");
    } catch {
      return null;
    }
  }

  function regexMatchesText(regex, text) {
    if (!regex) return true;
    const testRe = new RegExp(regex.source, regex.flags.replace("g", ""));
    return testRe.test(String(text));
  }

  // Structured query parser: supports level:error, method:POST, status:4xx, domain:api., slow:>500, src:foo, -src:bar, -exclude
  function parseStructuredQuery(raw) {
    const tokens = {
      levels: [],
      methods: [],
      statuses: [],
      domains: [],
      minSlowMs: null,
      srcInclude: [],
      srcExclude: [],
      textExclude: [],
      freeText: "",
    };

    if (prefs.useRegex) {
      tokens.freeText = raw;
      return tokens;
    }

    const parts = raw.trim().split(/\s+/).filter(Boolean);
    const freeParts = [];
    for (const part of parts) {
      const lower = part.toLowerCase();
      if (lower.startsWith("level:") && part.length > 6) {
        tokens.levels.push(lower.slice(6));
      } else if (lower.startsWith("method:") && part.length > 7) {
        tokens.methods.push(lower.slice(7).toUpperCase());
      } else if (lower.startsWith("status:") && part.length > 7) {
        tokens.statuses.push(lower.slice(7));
      } else if (lower.startsWith("domain:") && part.length > 7) {
        tokens.domains.push(lower.slice(7));
      } else if (lower.startsWith("slow:") && part.length > 5) {
        const num = Number(lower.slice(5).replace(/^>=?/, ""));
        if (Number.isFinite(num) && num >= 0) tokens.minSlowMs = num;
      } else if (lower.startsWith("src:") && part.length > 4) {
        tokens.srcInclude.push(part.slice(4));
      } else if (lower.startsWith("-src:") && part.length > 5) {
        tokens.srcExclude.push(part.slice(5));
      } else if (part.startsWith("-") && part.length > 1) {
        tokens.textExclude.push(part.slice(1));
      } else {
        freeParts.push(part);
      }
    }
    tokens.freeText = freeParts.join(" ");
    return tokens;
  }

  function buildMatcher() {
    const raw = filterInput.value;
    clearFilterBtn.hidden = raw.length === 0;

    const structured = parseStructuredQuery(raw);
    const hasStructured =
      structured.levels.length > 0 ||
      structured.methods.length > 0 ||
      structured.statuses.length > 0 ||
      structured.domains.length > 0 ||
      structured.minSlowMs !== null ||
      structured.srcInclude.length > 0 ||
      structured.srcExclude.length > 0 ||
      structured.textExclude.length > 0;

    const query = prefs.useRegex ? raw : structured.freeText;

    if (!query) {
      searchBox.classList.remove("invalid");
      regexErrorEl.hidden = true;
      regexErrorEl.textContent = "";
      return { active: false, hasStructured, structured, regex: null, error: null };
    }

    const flags = prefs.matchCase ? "g" : "gi";
    try {
      const pattern = prefs.useRegex ? query : escapeRegExp(query);
      const regex = new RegExp(pattern, flags);
      searchBox.classList.remove("invalid");
      regexErrorEl.hidden = true;
      regexErrorEl.textContent = "";
      return { active: true, hasStructured, structured, regex, error: null };
    } catch (err) {
      searchBox.classList.add("invalid");
      regexErrorEl.hidden = false;
      regexErrorEl.textContent = `Invalid regex: ${err.message}`;
      return { active: false, hasStructured, structured, regex: null, error: err.message };
    }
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
      case "empty":
        return false;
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
      case "table":
        return (
          val.columns.some((c) => regexMatchesText(regex, c)) ||
          val.rows.some(
            (r) =>
              regexMatchesText(regex, r.index) ||
              (r.hasValue && valueMatchesMatcher(r.value, regex)) ||
              Object.values(r.cells || {}).some((cell) => valueMatchesMatcher(cell, regex))
          )
        );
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

  function logTextContainsPlain(log, needle, matchCase) {
    const re = new RegExp(escapeRegExp(needle), matchCase ? "" : "i");
    return (
      log.args.some((arg) => valueMatchesMatcher(arg, re)) ||
      (log.source ? re.test(log.source) : false) ||
      (log.traceStack ? re.test(log.traceStack) : false)
    );
  }

  function logMatchesRegex(log, regex) {
    return (
      log.args.some((arg) => valueMatchesMatcher(arg, regex)) ||
      (log.source ? regexMatchesText(regex, log.source) : false) ||
      (log.traceStack ? regexMatchesText(regex, log.traceStack) : false)
    );
  }

  function statusMatchesToken(api, token) {
    if (!api) return false;
    if (token === "err" || token === "error" || token === "fail") return Boolean(api.isError);
    if (token === "req" || token === "request" || token === "pending") return api.phase === "request";
    if (token === "res" || token === "response") return api.phase === "response";
    if (/^[1-5]xx$/.test(token)) {
      const prefix = Number(token[0]);
      return api.phase === "response" && Math.floor((api.status || 0) / 100) === prefix;
    }
    if (/^\d{3}$/.test(token)) {
      return api.phase === "response" && String(api.status) === token;
    }
    return false;
  }

  function logMatchesFilter(log, matcher) {
    if (log.type === "nav") return true;
    if (onlyPinnedEl.checked && !pinnedIds.has(log.id)) return false;

    const checkbox = levelCheckboxes[log.type];
    if (checkbox && !checkbox.checked) return false;

    // API Domain dropdown filtering
    if (log.type === "api" && log.api) {
      if (selectedApiDomain === "none") return false;
      if (selectedApiDomain !== "all" && log.api.origin !== selectedApiDomain) return false;
    }

    const { structured } = matcher;
    if (structured.levels.length > 0 && !structured.levels.includes(log.type)) {
      return false;
    }
    if (structured.methods.length > 0) {
      if (log.type !== "api" || !log.api || !structured.methods.includes(String(log.api.method || "").toUpperCase())) {
        return false;
      }
    }
    if (structured.statuses.length > 0) {
      if (log.type !== "api" || !log.api || !structured.statuses.some((st) => statusMatchesToken(log.api, st))) {
        return false;
      }
    }
    if (structured.domains.length > 0) {
      const hay = log.type === "api" && log.api ? `${log.api.origin || ""} ${log.api.host || ""}`.toLowerCase() : "";
      if (!hay || !structured.domains.every((d) => hay.includes(d))) return false;
    }
    if (structured.minSlowMs !== null) {
      if (log.type !== "api" || !log.api || typeof log.api.durationMs !== "number" || log.api.durationMs < structured.minSlowMs) {
        return false;
      }
    }

    const srcLower = (log.source || "").toLowerCase();
    for (const s of structured.srcInclude) {
      if (!srcLower.includes(s.toLowerCase())) return false;
    }
    for (const s of structured.srcExclude) {
      if (srcLower.includes(s.toLowerCase())) return false;
    }
    for (const ex of structured.textExclude) {
      if (logTextContainsPlain(log, ex, prefs.matchCase)) return false;
    }

    if (!matcher.active || !matcher.regex) return true;
    const hit = logMatchesRegex(log, matcher.regex);
    return prefs.invert ? !hit : hit;
  }

  // Highlighting + Auto-color tokenizing
  function appendHighlightedPlain(parent, text, regex) {
    const str = String(text);
    if (!regex || prefs.invert) {
      parent.appendChild(document.createTextNode(str));
      return;
    }

    const localRe = new RegExp(regex.source, regex.flags);
    let lastIndex = 0;
    let match;
    while ((match = localRe.exec(str)) !== null) {
      if (match[0].length === 0) {
        localRe.lastIndex++;
        continue;
      }
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(str.slice(lastIndex, match.index)));
      }
      const mark = document.createElement("mark");
      mark.className = "highlight";
      mark.textContent = match[0];
      parent.appendChild(mark);
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < str.length) {
      parent.appendChild(document.createTextNode(str.slice(lastIndex)));
    }
  }

  function classifyAutoColorToken(tok) {
    if (tok.startsWith("http://") || tok.startsWith("https://")) return "ac-url";
    if (tok.startsWith("[") && tok.endsWith("]")) return "ac-tag";
    if (/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(tok)) return "ac-method";
    if (/^[1-3]\d{2}$/.test(tok)) return "ac-status-ok";
    if (/^4\d{2}$/.test(tok)) return "ac-status-warn";
    if (/^5\d{2}$/.test(tok)) return "ac-status-err";
    return "";
  }

  function highlightText(text, regex, allowAutoColor = false) {
    const str = String(text);
    const fragment = document.createDocumentFragment();

    if (!allowAutoColor || !prefs.autoColor) {
      appendHighlightedPlain(fragment, str, regex);
      return fragment;
    }

    AUTO_COLOR_TOKEN_RE.lastIndex = 0;
    let lastIndex = 0;
    let match;
    while ((match = AUTO_COLOR_TOKEN_RE.exec(str)) !== null) {
      const tok = match[0];
      if (match.index > lastIndex) {
        appendHighlightedPlain(fragment, str.slice(lastIndex, match.index), regex);
      }
      const cls = classifyAutoColorToken(tok);
      if (cls) {
        const span = document.createElement("span");
        span.className = cls;
        appendHighlightedPlain(span, tok, regex);
        fragment.appendChild(span);
      } else {
        appendHighlightedPlain(fragment, tok, regex);
      }
      lastIndex = match.index + tok.length;
    }
    if (lastIndex < str.length) {
      appendHighlightedPlain(fragment, str.slice(lastIndex), regex);
    }
    return fragment;
  }

  // Safe %c CSS styling parser
  function applySafeCss(el, styleStr) {
    if (typeof styleStr !== "string" || !styleStr.trim()) return;
    const declarations = styleStr.split(";");
    for (const decl of declarations) {
      const colonIdx = decl.indexOf(":");
      if (colonIdx <= 0) continue;
      const prop = decl.slice(0, colonIdx).trim().toLowerCase();
      let val = decl.slice(colonIdx + 1).trim();
      if (!ALLOWED_CSS_PROPS.has(prop) || !val) continue;
      const lowerVal = val.toLowerCase();
      if (
        lowerVal.includes("url(") ||
        lowerVal.includes("expression(") ||
        lowerVal.includes("javascript:") ||
        lowerVal.includes("@import") ||
        lowerVal.includes("behavior:") ||
        lowerVal.includes("var(")
      ) {
        continue;
      }
      if (prop === "font-size") {
        const pxMatch = val.match(/^(\d+(?:\.\d+)?)px$/i);
        if (pxMatch) {
          const clamped = Math.max(9, Math.min(24, Number(pxMatch[1])));
          val = `${clamped}px`;
        }
      }
      try {
        el.style.setProperty(prop, val);
      } catch {
        // Ignore invalid property value
      }
    }
  }

  function hasFormatSpecifiers(str) {
    return typeof str === "string" && /%[csdifoO%]/.test(str);
  }

  // Returns { elements: Node[], consumedCount: number } or null if not formatted
  function tryRenderFormattedArgs(args, baseKey, regex) {
    if (!Array.isArray(args) || args.length < 2 || typeof args[0] !== "string") {
      return null;
    }
    const fmt = args[0];
    if (!hasFormatSpecifiers(fmt)) return null;

    const out = [];
    let argIdx = 1;
    let currentStyle = "";
    let hasAnyStyle = false;
    let buffer = "";

    const flushBuffer = () => {
      if (!buffer) return;
      if (currentStyle) {
        const span = document.createElement("span");
        span.className = "styled-segment";
        applySafeCss(span, currentStyle);
        span.appendChild(highlightText(buffer, regex, false));
        out.push(span);
      } else {
        const span = document.createElement("span");
        span.className = "log-text";
        span.appendChild(highlightText(buffer, regex, true));
        out.push(span);
      }
      buffer = "";
    };

    const re = /%([csdifoO%])/g;
    let lastIndex = 0;
    let match;
    while ((match = re.exec(fmt)) !== null) {
      if (match.index > lastIndex) {
        buffer += fmt.slice(lastIndex, match.index);
      }
      const spec = match[1];
      if (spec === "%") {
        buffer += "%";
      } else if (argIdx >= args.length) {
        buffer += match[0];
      } else if (spec === "c") {
        flushBuffer();
        const styleArg = args[argIdx++];
        currentStyle = typeof styleArg === "string" ? styleArg : "";
        if (currentStyle) hasAnyStyle = true;
      } else if (spec === "s") {
        buffer += formatValuePlain(args[argIdx++], 0);
      } else if (spec === "d" || spec === "i") {
        const v = args[argIdx++];
        buffer += String(parseInt(formatValuePlain(v, 0), 10));
      } else if (spec === "f") {
        const v = args[argIdx++];
        buffer += String(parseFloat(formatValuePlain(v, 0)));
      } else if (spec === "o" || spec === "O") {
        flushBuffer();
        const v = args[argIdx++];
        out.push(renderArg(v, `${baseKey}:${argIdx - 1}`, regex));
      }
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < fmt.length) {
      buffer += fmt.slice(lastIndex);
    }
    flushBuffer();

    // If no arguments were actually consumed or styled, skip special handling
    if (argIdx === 1 && !hasAnyStyle) return null;

    // Append any remaining trailing arguments normally
    for (let i = argIdx; i < args.length; i++) {
      out.push(renderArg(args[i], `${baseKey}:${i}`, regex));
    }

    return { elements: out, hasAnyStyle };
  }

  // Custom Color Rules matching
  function matchColorRule(log) {
    if (log.type === "nav") return null;
    for (const rule of colorRules) {
      if (!rule.enabled) continue;
      if (rule.level && rule.level !== "any" && rule.level !== log.type) continue;
      const re = compileRuleRegex(rule.pattern, Boolean(rule.isRegex), Boolean(rule.matchCase));
      if (!re) continue;
      if (logMatchesRegex(log, re)) {
        return rule;
      }
    }
    return null;
  }

  // Watch Alerts processing (runs only on newly appended entries)
  function processWatchAlerts(newEntries) {
    const activeRules = watchRules.filter((r) => r.enabled);
    if (activeRules.length === 0 || newEntries.length === 0) return;

    const hits = [];
    for (const entry of newEntries) {
      if (entry.type === "nav") continue;
      for (const rule of activeRules) {
        if (rule.level && rule.level !== "any" && rule.level !== entry.type) continue;
        const re = compileRuleRegex(rule.pattern, Boolean(rule.isRegex), Boolean(rule.matchCase));
        if (!re) continue;
        if (logMatchesRegex(entry, re)) {
          rule.hits = (rule.hits || 0) + 1;
          watchTotalHits++;
          watchMatchedIds.add(entry.id);
          hits.push({ rule, entry });
          break;
        }
      }
    }

    if (hits.length === 0) return;
    saveWatchRules();
    watchBatch.push(...hits);

    if (!watchToastTimer) {
      watchToastTimer = setTimeout(() => {
        const batch = watchBatch.splice(0, watchBatch.length);
        watchToastTimer = null;
        if (batch.length === 0) return;

        const first = batch[0];
        const label = first.rule.name || first.rule.pattern;
        const msg =
          batch.length === 1
            ? `Watch Alert: ${label}`
            : `Watch Alert: ${batch.length} matches (${label})`;
        showToast(msg, 3200);

        if (prefs.watchDesktopNotify && typeof Notification !== "undefined" && Notification.permission === "granted") {
          try {
            const preview = first.entry.args.map((a) => formatValuePlain(a, 0)).join(" ").slice(0, 120);
            new Notification(`Console Organizer — ${label}`, { body: preview });
          } catch {}
        }
      }, 250);
    }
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

  function formatPathSegment(parentPath, key, isArrayIndex) {
    if (isArrayIndex) return `${parentPath}[${key}]`;
    if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
      return parentPath ? `${parentPath}.${key}` : key;
    }
    return `${parentPath}[${JSON.stringify(key)}]`;
  }

  function formatValuePlain(val, indent = 0) {
    if (val === null) return "null";
    if (typeof val === "string") return indent > 0 ? JSON.stringify(val) : val;
    if (typeof val === "number" || typeof val === "boolean") return String(val);

    if (typeof val === "object" && !Array.isArray(val)) {
      switch (val.__coType) {
        case "undefined":
          return "undefined";
        case "empty":
          return "";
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
          return val.stack || `${val.name}: ${val.message}`;
        case "table": {
          const header = ["(index)", ...(val.hasValuesCol ? ["Value"] : []), ...val.columns].join(" | ");
          const body = val.rows.map((r) => {
            const cells = [r.index];
            if (val.hasValuesCol) cells.push(r.hasValue ? formatValuePlain(r.value, 0) : "");
            for (const c of val.columns) cells.push(formatValuePlain(r.cells[c], 0));
            return cells.join(" | ");
          });
          return [header, ...body].join("\n");
        }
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

  function unwrapForJson(val) {
    if (val === null || typeof val !== "object") return val;
    if (Array.isArray(val)) return val.map(unwrapForJson);
    switch (val.__coType) {
      case "undefined":
        return "undefined";
      case "empty":
        return undefined;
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
      case "table":
        return val.rows.map((r) => {
          const obj = { "(index)": r.index };
          if (r.hasValue) obj.Value = unwrapForJson(r.value);
          for (const c of val.columns) {
            obj[c] = unwrapForJson(r.cells[c]);
          }
          return obj;
        });
      case "array":
        return val.items.map(unwrapForJson);
      case "map":
        return {
          type: "Map",
          size: val.size,
          entries: val.entries.map(([k, v]) => [unwrapForJson(k), unwrapForJson(v)]),
        };
      case "set":
        return {
          type: "Set",
          size: val.size,
          values: val.values.map(unwrapForJson),
        };
      case "object": {
        const out = {};
        for (const [k, v] of Object.entries(val.value)) out[k] = unwrapForJson(v);
        return out;
      }
      default: {
        const out = {};
        for (const [k, v] of Object.entries(val)) out[k] = unwrapForJson(v);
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
        case "empty":
          return "";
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
        case "table":
          return `Table(${val.totalRows})`;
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

  // Interactive console.table renderer (sortable columns)
  function cellSortValue(val) {
    if (val === null || val === undefined) return "";
    if (typeof val === "number") return val;
    if (typeof val === "boolean") return val ? 1 : 0;
    if (typeof val === "string") return val.toLowerCase();
    if (val.__coType === "empty" || val.__coType === "undefined") return "";
    return formatInlinePreview(val).toLowerCase();
  }

  function renderTableArg(tableObj, logId, regex) {
    const wrap = document.createElement("div");
    wrap.className = "co-table-wrap";

    const sort = tableSortState.get(logId) || { col: null, dir: 1 };
    const cols = tableObj.columns || [];
    const rows = tableObj.rows ? tableObj.rows.slice() : [];

    if (sort.col !== null) {
      rows.sort((a, b) => {
        let av;
        let bv;
        if (sort.col === "__idx__") {
          const an = Number(a.index);
          const bn = Number(b.index);
          av = !Number.isNaN(an) && !Number.isNaN(bn) ? an : a.index;
          bv = !Number.isNaN(an) && !Number.isNaN(bn) ? bn : b.index;
        } else if (sort.col === "__val__") {
          av = cellSortValue(a.value);
          bv = cellSortValue(b.value);
        } else {
          av = cellSortValue(a.cells ? a.cells[sort.col] : undefined);
          bv = cellSortValue(b.cells ? b.cells[sort.col] : undefined);
        }
        if (av < bv) return -1 * sort.dir;
        if (av > bv) return 1 * sort.dir;
        return 0;
      });
    }

    const table = document.createElement("table");
    table.className = "co-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");

    const addHeader = (label, key) => {
      const th = document.createElement("th");
      th.appendChild(highlightText(label, regex, false));
      if (sort.col === key) {
        const arrow = document.createElement("span");
        arrow.className = "sort-arrow";
        arrow.textContent = sort.dir === 1 ? "▲" : "▼";
        th.appendChild(arrow);
      }
      th.title = "Click to sort";
      th.addEventListener("click", (e) => {
        e.stopPropagation();
        const prev = tableSortState.get(logId);
        if (prev && prev.col === key) {
          if (prev.dir === 1) tableSortState.set(logId, { col: key, dir: -1 });
          else tableSortState.delete(logId);
        } else {
          tableSortState.set(logId, { col: key, dir: 1 });
        }
        render();
      });
      headRow.appendChild(th);
    };

    addHeader("(index)", "__idx__");
    if (tableObj.hasValuesCol) addHeader("Value", "__val__");
    cols.forEach((c) => addHeader(c, c));
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    rows.forEach((r) => {
      const tr = document.createElement("tr");
      const idxTd = document.createElement("td");
      idxTd.className = "idx-col";
      idxTd.appendChild(highlightText(r.index, regex, false));
      tr.appendChild(idxTd);

      if (tableObj.hasValuesCol) {
        const vTd = document.createElement("td");
        if (r.hasValue) {
          vTd.appendChild(renderPrimitiveToken(r.value, regex, true, false));
        }
        tr.appendChild(vTd);
      }

      cols.forEach((c) => {
        const td = document.createElement("td");
        const cellVal = r.cells ? r.cells[c] : undefined;
        if (cellVal && cellVal.__coType === "empty") {
          td.textContent = "";
        } else if (isExpandable(cellVal)) {
          td.textContent = formatInlinePreview(cellVal);
          td.title = formatValuePlain(cellVal, 0);
        } else {
          td.appendChild(renderPrimitiveToken(cellVal, regex, true, false));
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);

    if (tableObj.truncatedRows) {
      const note = document.createElement("div");
      note.className = "co-table-note";
      note.textContent = `Showing ${rows.length} of ${tableObj.totalRows} rows`;
      wrap.appendChild(note);
    }

    return wrap;
  }

  // Interactive JSON Tree renderer with Copy value / Copy path actions
  function renderPrimitiveToken(val, regex, quoteStrings, allowAutoColor = true) {
    const span = document.createElement("span");
    if (val === null) {
      span.className = "tok-null";
      span.appendChild(highlightText("null", regex, false));
      return span;
    }
    if (typeof val === "string") {
      span.className = quoteStrings ? "tok-string" : "log-text";
      span.appendChild(highlightText(quoteStrings ? JSON.stringify(val) : val, regex, allowAutoColor && !quoteStrings));
      return span;
    }
    if (typeof val === "number") {
      span.className = "tok-number";
      span.appendChild(highlightText(String(val), regex, false));
      return span;
    }
    if (typeof val === "boolean") {
      span.className = "tok-boolean";
      span.appendChild(highlightText(String(val), regex, false));
      return span;
    }
    if (val && typeof val === "object") {
      switch (val.__coType) {
        case "undefined":
          span.className = "tok-undefined";
          span.appendChild(highlightText("undefined", regex, false));
          return span;
        case "empty":
          return span;
        case "number":
        case "bigint":
          span.className = "tok-number";
          span.appendChild(highlightText(val.value, regex, false));
          return span;
        case "symbol":
        case "date":
        case "regexp":
        case "node":
        case "function":
        case "truncated":
          span.className = "tok-special";
          span.appendChild(highlightText(val.value, regex, false));
          return span;
        case "circular":
          span.className = "tok-special";
          span.appendChild(highlightText("[Circular]", regex, false));
          return span;
      }
    }
    span.appendChild(highlightText(String(val), regex, false));
    return span;
  }

  function isExpandable(val) {
    if (val === null || typeof val !== "object") return false;
    if (Array.isArray(val)) return true;
    const tag = val.__coType;
    if (!tag) return true;
    return tag === "array" || tag === "map" || tag === "set" || tag === "object" || tag === "error";
  }

  function createNodeActions(val, jsPath) {
    const actions = document.createElement("span");
    actions.className = "json-node-actions";

    const copyValBtn = document.createElement("button");
    copyValBtn.type = "button";
    copyValBtn.className = "mini-act-btn";
    copyValBtn.textContent = "Copy";
    copyValBtn.title = "Copy JSON value";
    copyValBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      let text = "";
      try {
        text = JSON.stringify(unwrapForJson(val), null, 2);
      } catch {
        text = formatValuePlain(val, 0);
      }
      copyToClipboard(text).then((ok) => showToast(ok ? "Copied value" : "Copy failed"));
    });
    actions.appendChild(copyValBtn);

    if (jsPath) {
      const copyPathBtn = document.createElement("button");
      copyPathBtn.type = "button";
      copyPathBtn.className = "mini-act-btn";
      copyPathBtn.textContent = "Path";
      copyPathBtn.title = `Copy path: ${jsPath}`;
      copyPathBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        copyToClipboard(jsPath).then((ok) => showToast(ok ? `Copied ${jsPath}` : "Copy failed"));
      });
      actions.appendChild(copyPathBtn);
    }

    return actions;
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
    title.appendChild(highlightText(`${errObj.name}: ${errObj.message}`, regex, true));
    header.appendChild(title);
    container.appendChild(header);

    if (hasStack) {
      const stackEl = document.createElement("pre");
      stackEl.className = "log-stack";
      stackEl.hidden = !isExpanded;
      stackEl.appendChild(highlightText(errObj.stack, regex, false));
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
    const preview = entries.slice(0, 4).map(([k, v]) => `${k}: ${formatInlinePreview(v)}`);
    if (entries.length > 4 || (isWrappedObj && val.truncated)) preview.push("…");
    return `${prefix}{${preview.join(", ")}}`;
  }

  function renderTreeChildren(val, pathKey, jsPath, regex) {
    const childrenEl = document.createElement("div");
    childrenEl.className = "json-children";

    const addEntry = (keyLabel, childVal, subKey, isArrayIndex) => {
      const entryEl = document.createElement("div");
      entryEl.className = "json-entry";

      const childJsPath = formatPathSegment(jsPath, keyLabel, isArrayIndex);

      const keyEl = document.createElement("span");
      keyEl.className = "json-key";
      keyEl.appendChild(highlightText(keyLabel, regex, false));
      entryEl.appendChild(keyEl);

      const sep = document.createElement("span");
      sep.className = "json-sep";
      sep.textContent = val.__coType === "map" ? " => " : ":";
      entryEl.appendChild(sep);

      if (isExpandable(childVal)) {
        entryEl.appendChild(renderJsonNode(childVal, `${pathKey}.${subKey}`, childJsPath, regex));
      } else {
        entryEl.appendChild(renderPrimitiveToken(childVal, regex, true, false));
        entryEl.appendChild(createNodeActions(childVal, childJsPath));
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
        val.forEach((item, i) => addEntry(String(i), item, String(i), true));
      }
      return childrenEl;
    }

    if (val.__coType === "array") {
      val.items.forEach((item, i) => addEntry(String(i), item, String(i), true));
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
          addEntry(formatInlinePreview(k), v, `m${i}`, false);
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
        val.values.forEach((v, i) => addEntry(String(i), v, `s${i}`, true));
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
      entries.forEach(([k, v]) => addEntry(k, v, k, false));
      if (val.__coType === "object" && val.truncated) {
        const more = document.createElement("div");
        more.className = "json-more";
        more.textContent = `… ${val.totalKeys - entries.length} more keys truncated`;
        childrenEl.appendChild(more);
      }
    }
    return childrenEl;
  }

  function renderJsonNode(val, pathKey, jsPath, regex) {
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
    summary.appendChild(highlightText(buildSummaryText(val), regex, false));
    header.appendChild(summary);
    header.appendChild(createNodeActions(val, jsPath));

    node.appendChild(header);

    let childrenEl = null;
    if (expanded) {
      childrenEl = renderTreeChildren(val, pathKey, jsPath, regex);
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
          childrenEl = renderTreeChildren(val, pathKey, jsPath, regex);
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

  function renderArg(arg, key, regex, logId) {
    if (arg && typeof arg === "object" && arg.__coType === "table") {
      return renderTableArg(arg, logId || key, regex);
    }
    if (isExpandable(arg)) {
      if (arg.__coType === "error") {
        return renderErrorArg(arg, key, regex);
      }
      const wrapper = document.createElement("div");
      wrapper.className = "json-tree";
      wrapper.appendChild(renderJsonNode(arg, key, "", regex));
      return wrapper;
    }
    return renderPrimitiveToken(arg, regex, false, true);
  }

  function renderTraceBlock(traceStack, pathKey, regex, defaultExpanded = false) {
    const container = document.createElement("div");
    container.className = "log-error-block";
    const isExpanded = expandedPaths.has(pathKey) ? expandedPaths.get(pathKey) : defaultExpanded;

    const toggle = document.createElement("div");
    toggle.className = "log-error-header";
    toggle.style.fontSize = "10.5px";
    toggle.style.color = "var(--text-muted)";

    const caret = document.createElement("span");
    caret.className = "json-caret";
    caret.textContent = "▶";
    caret.style.transform = isExpanded ? "rotate(90deg)" : "none";
    toggle.appendChild(caret);

    const lbl = document.createElement("span");
    lbl.textContent = "Stack trace";
    toggle.appendChild(lbl);
    container.appendChild(toggle);

    const pre = document.createElement("pre");
    pre.className = "log-stack";
    pre.hidden = !isExpanded;
    pre.appendChild(highlightText(traceStack, regex, false));
    container.appendChild(pre);

    toggle.addEventListener("click", (e) => {
      e.stopPropagation();
      const next = pre.hidden;
      expandedPaths.set(pathKey, next);
      pre.hidden = !next;
      caret.style.transform = next ? "rotate(90deg)" : "none";
      refreshMatchElements();
    });

    return container;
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
        entry.type !== "group" &&
        entry.type !== "table" &&
        entry.type !== "api" &&
        prev.log.sig === entry.sig &&
        !pinnedIds.has(entry.id) &&
        !pinnedIds.has(prev.log.id)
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

  function isHiddenByCollapsedGroup(log, matcher) {
    if (!Array.isArray(log.groupPath) || log.groupPath.length === 0) return false;
    if (onlyPinnedEl.checked && pinnedIds.has(log.id)) return false;
    // Auto-reveal inside collapsed groups when actively searching
    if (matcher.active && matcher.regex && !prefs.invert) return false;
    for (const anc of log.groupPath) {
      const expanded = groupExpandedState.has(anc.id)
        ? groupExpandedState.get(anc.id)
        : !anc.collapsed;
      if (!expanded) return true;
    }
    return false;
  }

  function updateLevelCounts() {
    const counts = { log: 0, info: 0, warn: 0, error: 0, debug: 0, table: 0, group: 0, api: 0 };
    for (const entry of logs) {
      if (Object.prototype.hasOwnProperty.call(counts, entry.type)) {
        counts[entry.type]++;
      }
    }
    for (const [level, el] of Object.entries(levelCounts)) {
      if (el) el.textContent = String(counts[level]);
    }
    countPinnedEl.textContent = String(pinnedIds.size);

    if (counts.error !== lastBadgeErrorCount) {
      syncExtensionIcon(counts.error);
    }
  }

  function updateFeatureCounts() {
    const enabledRules = colorRules.filter((r) => r.enabled).length;
    rulesCountEl.textContent = String(enabledRules);
    rulesCountEl.hidden = enabledRules === 0;

    watchHitCountEl.textContent = watchTotalHits > 99 ? "99+" : String(watchTotalHits);
    watchHitCountEl.hidden = watchTotalHits === 0;

    presetsCountEl.textContent = String(presets.length);
    presetsCountEl.hidden = presets.length === 0;
  }

  function updateDiffIndicator() {
    const n = diffSelection.length;
    diffSelectedCountEl.textContent = String(n);
    diffSelectedCountEl.hidden = n === 0;
    if (n === 0) {
      diffBannerEl.hidden = true;
      diffBannerEl.textContent = "";
    } else if (n === 1) {
      diffBannerEl.hidden = false;
      diffBannerEl.textContent = "Diff: 1/2 selected (pick a second log)";
    } else {
      diffBannerEl.hidden = false;
      diffBannerEl.textContent = "Diff: 2/2 ready (click Diff)";
    }
  }

  function refreshMatchElements() {
    matchElements = Array.from(logsEl.querySelectorAll("mark.highlight")).filter(
      (el) => !el.closest("[hidden]")
    );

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
    activeMatchIndex = (activeMatchIndex + delta + matchElements.length) % matchElements.length;
    matchElements.forEach((el, idx) => {
      el.classList.toggle("active", idx === activeMatchIndex);
    });
    const target = matchElements[activeMatchIndex];
    matchCounterEl.textContent = `${activeMatchIndex + 1} / ${matchElements.length}`;
    if (target) {
      target.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  // Source link navigation
  function openSourceLocation(log) {
    const label = log.source || log.sourceUrl;
    if (log.sourceUrl && typeof chrome?.devtools?.panels?.openResource === "function") {
      const line0 = typeof log.line === "number" && log.line > 0 ? log.line - 1 : 0;
      const col0 = typeof log.col === "number" && log.col > 0 ? log.col - 1 : 0;
      try {
        chrome.devtools.panels.openResource(log.sourceUrl, line0, col0, (result) => {
          if (!result || result.isError) {
            copyToClipboard(label).then(() => showToast("Cannot open source — copied location"));
          }
        });
        return;
      } catch {
        // Fallback below
      }
    }
    copyToClipboard(label).then(() => showToast(`Copied ${label}`));
  }

  // API helpers (cURL, fetch, Diff prev, row summary)
  function shellEscapeSingle(str) {
    return "'" + String(str).replace(/'/g, "'\\''") + "'";
  }

  function formatApiBodyForSnippet(rawBody) {
    if (rawBody === undefined || rawBody === null) return null;
    const unwrapped = unwrapForJson(rawBody);
    if (unwrapped === "" || unwrapped === undefined || unwrapped === null) return null;
    if (typeof unwrapped === "string") return unwrapped;
    try {
      return JSON.stringify(unwrapped);
    } catch {
      return String(unwrapped);
    }
  }

  function buildCurlCommand(api) {
    if (!api || !api.url) return "";
    const parts = [`curl -X ${api.method || "GET"} ${shellEscapeSingle(api.url)}`];
    const headers = api.requestHeaders || {};
    Object.entries(headers).forEach(([k, v]) => {
      if (/^host$|^content-length$/i.test(k)) return;
      parts.push(`-H ${shellEscapeSingle(`${k}: ${v}`)}`);
    });
    const bodyStr = formatApiBodyForSnippet(api.requestBody);
    if (bodyStr !== null && api.method !== "GET" && api.method !== "HEAD") {
      parts.push(`--data-raw ${shellEscapeSingle(bodyStr)}`);
    }
    return parts.join(" \\\n  ");
  }

  function buildFetchSnippet(api) {
    if (!api || !api.url) return "";
    const opts = { method: api.method || "GET" };
    const headers = {};
    Object.entries(api.requestHeaders || {}).forEach(([k, v]) => {
      if (/^host$|^content-length$/i.test(k)) return;
      headers[k] = v;
    });
    if (Object.keys(headers).length > 0) opts.headers = headers;
    const bodyStr = formatApiBodyForSnippet(api.requestBody);
    if (bodyStr !== null && api.method !== "GET" && api.method !== "HEAD") {
      opts.body = bodyStr;
    }
    return `fetch(${JSON.stringify(api.url)}, ${JSON.stringify(opts, null, 2)});`;
  }

  function findPreviousApiLog(targetLog) {
    if (!targetLog || !targetLog.api) return null;
    const idx = logs.indexOf(targetLog);
    const start = idx >= 0 ? idx - 1 : logs.length - 1;
    const epKey = targetLog.api.endpointKey || `${targetLog.api.method} ${targetLog.api.origin}${targetLog.api.pathname}`;
    const phase = targetLog.api.phase;
    for (let i = start; i >= 0; i--) {
      const candidate = logs[i];
      if (candidate.type !== "api" || !candidate.api) continue;
      const candKey = candidate.api.endpointKey || `${candidate.api.method} ${candidate.api.origin}${candidate.api.pathname}`;
      if (candKey === epKey && candidate.api.phase === phase) {
        return candidate;
      }
    }
    return null;
  }

  function diffWithPreviousApiCall(targetLog) {
    const prev = findPreviousApiLog(targetLog);
    if (!prev) {
      showToast("No previous call found for this endpoint");
      return;
    }
    diffSelection = [prev.id, targetLog.id];
    updateDiffIndicator();
    renderDiffModal();
    openModal(diffModal);
    render();
  }

  function renderApiSummary(api, regex) {
    const wrap = document.createElement("span");
    wrap.className = "api-summary";

    const phaseEl = document.createElement("span");
    phaseEl.className = `api-phase ${api.phase === "request" ? "api-phase-req" : "api-phase-res"}`;
    phaseEl.textContent = api.phase === "request" ? "REQ" : "RES";
    wrap.appendChild(phaseEl);

    const methodEl = document.createElement("span");
    methodEl.className = "api-method-badge";
    methodEl.textContent = api.method || "GET";
    wrap.appendChild(methodEl);

    if (api.phase === "response") {
      const st = Number(api.status) || 0;
      const stEl = document.createElement("span");
      const stClass = api.isError || st === 0 || st >= 400
        ? st >= 400 && st < 500
          ? "api-status-warn"
          : "api-status-err"
        : "api-status-ok";
      stEl.className = `api-status-badge ${stClass}`;
      stEl.textContent = st === 0 ? "ERR" : `${st}${api.statusText ? ` ${api.statusText}` : ""}`;
      wrap.appendChild(stEl);
    }

    if (api.graphqlOp) {
      const gqlEl = document.createElement("span");
      gqlEl.className = "api-gql-op";
      gqlEl.textContent = `GQL:${api.graphqlOp}`;
      wrap.appendChild(gqlEl);
    }

    const epEl = document.createElement("span");
    epEl.className = "api-endpoint";
    epEl.appendChild(highlightText((api.pathname || "/") + (api.search || ""), regex, false));
    wrap.appendChild(epEl);

    if (api.host) {
      const domEl = document.createElement("span");
      domEl.className = "api-domain-tag";
      domEl.appendChild(highlightText(api.host, regex, false));
      wrap.appendChild(domEl);
    }

    if (api.phase === "response" && typeof api.durationMs === "number") {
      const durEl = document.createElement("span");
      durEl.className = "api-duration";
      durEl.textContent = api.durationMs < 1000
        ? `${Math.round(api.durationMs)}ms`
        : `${(api.durationMs / 1000).toFixed(2)}s`;
      wrap.appendChild(durEl);
    }

    if (api.isSlow) {
      const slowEl = document.createElement("span");
      slowEl.className = "api-flag api-flag-slow";
      slowEl.textContent = "SLOW";
      slowEl.title = `Exceeded ${apiConfig.slowThresholdMs}ms threshold`;
      wrap.appendChild(slowEl);
    }

    if (api.isDuplicate) {
      const dupEl = document.createElement("span");
      dupEl.className = "api-flag api-flag-dup";
      dupEl.textContent = "DUP";
      dupEl.title = "Duplicate request to same endpoint within 2s";
      wrap.appendChild(dupEl);
    }

    return wrap;
  }

  // Main render loop
  function render({ autoScrollOnAppend = false } = {}) {
    const wasNearBottom = logsEl.scrollHeight - logsEl.scrollTop - logsEl.clientHeight < 40;
    const prevScrollTop = logsEl.scrollTop;

    updateLevelCounts();
    updateFeatureCounts();
    const matcher = buildMatcher();

    const filtered = logs.filter(
      (entry) => logMatchesFilter(entry, matcher) && !isHiddenByCollapsedGroup(entry, matcher)
    );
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
          : "Logs are auto-captured from page load (even when this tab is closed). Open Guide → Run Demo Logs to try all features.";
      } else {
        title.textContent = "No logs match your current filters";
        hint.textContent = "Adjust the search query, preset, or re-enable hidden log levels.";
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

        const matchedRule = matchColorRule(log);
        const isPinned = pinnedIds.has(log.id);
        const diffIdx = diffSelection.indexOf(log.id);

        const row = document.createElement("div");
        row.className = `log-row ${log.type}`;
        if (log.type === "api" && log.api && log.api.isError) row.classList.add("api-error");
        if (isPinned) row.classList.add("pinned");
        if (diffIdx === 0) row.classList.add("diff-selected-a");
        if (diffIdx === 1) row.classList.add("diff-selected-b");
        if (watchMatchedIds.has(log.id)) row.classList.add("watch-hit");

        // Apply custom color rule inline styles
        if (matchedRule) {
          if (matchedRule.useBg && matchedRule.bgColor) row.style.background = matchedRule.bgColor;
          if (matchedRule.useText && matchedRule.textColor) row.style.color = matchedRule.textColor;
          if (matchedRule.useBorder && matchedRule.borderColor) {
            row.style.borderLeftColor = matchedRule.borderColor;
          }
        }

        // Gutter (group indent, caret/level icon, repeat badge, timestamp)
        const gutter = document.createElement("div");
        gutter.className = "log-gutter";

        const depth = Array.isArray(log.groupPath) ? log.groupPath.length : 0;
        for (let d = 0; d < depth; d++) {
          const indent = document.createElement("span");
          indent.className = "group-indent";
          gutter.appendChild(indent);
        }

        if (log.type === "group" && log.groupId) {
          const expanded = groupExpandedState.has(log.groupId)
            ? groupExpandedState.get(log.groupId)
            : !log.collapsed;
          const caret = document.createElement("span");
          caret.className = `group-caret${expanded ? " expanded" : ""}`;
          caret.textContent = "▶";
          gutter.appendChild(caret);

          row.addEventListener("click", (e) => {
            if (e.target.closest("button, .log-source, .json-header")) return;
            groupExpandedState.set(log.groupId, !expanded);
            render();
          });
        } else {
          const icon = document.createElement("span");
          icon.className = "level-icon";
          icon.textContent = LEVEL_ICONS[log.type] || "•";
          icon.title = (log.kind || log.type).toUpperCase();
          gutter.appendChild(icon);
        }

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

        if (matchedRule && matchedRule.badge) {
          const customBadge = document.createElement("span");
          customBadge.className = "custom-badge";
          customBadge.textContent = matchedRule.badge;
          if (matchedRule.useBorder && matchedRule.borderColor) {
            customBadge.style.background = matchedRule.borderColor;
          }
          content.appendChild(customBadge);
        }

        if (log.kind === "count" || log.kind === "timeLog" || log.kind === "timeEnd" || log.kind === "assert" || log.kind === "trace") {
          const kindBadge = document.createElement("span");
          kindBadge.className = "kind-badge";
          kindBadge.textContent = log.kind;
          content.appendChild(kindBadge);
        }

        if (log.type === "api" && log.api) {
          content.appendChild(renderApiSummary(log.api, matcher.regex));
          log.args.forEach((arg, idx) => {
            content.appendChild(renderArg(arg, `${log.id}:${idx}`, matcher.regex, log.id));
          });
        } else {
          const formatted = tryRenderFormattedArgs(log.args, log.id, matcher.regex);
          if (formatted) {
            formatted.elements.forEach((el) => content.appendChild(el));
          } else {
            log.args.forEach((arg, idx) => {
              content.appendChild(renderArg(arg, `${log.id}:${idx}`, matcher.regex, log.id));
            });
          }
        }

        if (log.traceStack) {
          content.appendChild(
            renderTraceBlock(log.traceStack, `${log.id}:trace`, matcher.regex, log.kind === "trace")
          );
        }

        row.appendChild(content);

        // Right metadata (hover actions + clickable source link)
        const meta = document.createElement("div");
        meta.className = "log-meta";

        const actions = document.createElement("div");
        actions.className = "log-actions";

        if (log.type === "api" && log.api) {
          const curlBtn = document.createElement("button");
          curlBtn.type = "button";
          curlBtn.className = "row-btn row-btn-api";
          curlBtn.textContent = "cURL";
          curlBtn.title = "Copy request as cURL command";
          curlBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            copyToClipboard(buildCurlCommand(log.api)).then((ok) =>
              showToast(ok ? "Copied cURL" : "Copy failed")
            );
          });
          actions.appendChild(curlBtn);

          const fetchBtn = document.createElement("button");
          fetchBtn.type = "button";
          fetchBtn.className = "row-btn row-btn-api";
          fetchBtn.textContent = "fetch";
          fetchBtn.title = "Copy request as fetch() snippet";
          fetchBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            copyToClipboard(buildFetchSnippet(log.api)).then((ok) =>
              showToast(ok ? "Copied fetch()" : "Copy failed")
            );
          });
          actions.appendChild(fetchBtn);

          const diffPrevBtn = document.createElement("button");
          diffPrevBtn.type = "button";
          diffPrevBtn.className = "row-btn row-btn-api";
          diffPrevBtn.textContent = "Diff prev";
          diffPrevBtn.title = "Diff against previous call to the same endpoint";
          diffPrevBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            diffWithPreviousApiCall(log);
          });
          actions.appendChild(diffPrevBtn);
        }

        const pinBtn = document.createElement("button");
        pinBtn.type = "button";
        pinBtn.className = `row-btn${isPinned ? " active-pin" : ""}`;
        pinBtn.textContent = isPinned ? "★" : "☆";
        pinBtn.title = isPinned ? "Unpin log" : "Pin / bookmark log";
        pinBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (pinnedIds.has(log.id)) pinnedIds.delete(log.id);
          else pinnedIds.add(log.id);
          render();
        });
        actions.appendChild(pinBtn);

        const rowDiffBtn = document.createElement("button");
        rowDiffBtn.type = "button";
        rowDiffBtn.className = `row-btn${diffIdx !== -1 ? " active-diff" : ""}`;
        rowDiffBtn.textContent = diffIdx === 0 ? "A" : diffIdx === 1 ? "B" : "Diff";
        rowDiffBtn.title =
          diffIdx !== -1
            ? "Remove from diff selection"
            : "Select for JSON diff (pick 2 logs)";
        rowDiffBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          toggleDiffSelection(log.id);
        });
        actions.appendChild(rowDiffBtn);

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "row-btn";
        copyBtn.textContent = "Copy";
        copyBtn.title = "Copy log entry";
        copyBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          copyToClipboard(formatEntryForText(item)).then((ok) =>
            showToast(ok ? "Copied log" : "Copy failed")
          );
        });
        actions.appendChild(copyBtn);

        meta.appendChild(actions);

        if (log.source) {
          const sourceEl = document.createElement("span");
          sourceEl.className = `log-source${log.sourceUrl ? " clickable" : ""}`;
          sourceEl.title = log.sourceUrl
            ? `Click to open in Sources:\n${log.sourceUrl}${log.line ? `:${log.line}` : ""}`
            : log.source;
          sourceEl.appendChild(highlightText(log.source, matcher.regex, false));
          sourceEl.addEventListener("click", (e) => {
            e.stopPropagation();
            openSourceLocation(log);
          });
          meta.appendChild(sourceEl);
        }

        row.appendChild(meta);
        frag.appendChild(row);
      }
    }

    logsEl.innerHTML = "";
    logsEl.appendChild(frag);
    refreshMatchElements();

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

  // Export & clipboard helpers
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeCsv(str) {
    const s = String(str);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function formatEntryForText(item) {
    const { log, count, lastTime } = item;
    if (log.type === "nav") {
      return `--- Navigated to ${log.url} (${new Date(log.time).toISOString()}) ---`;
    }
    const prefixParts = [`[${new Date(lastTime).toISOString()}]`, `[${log.type.toUpperCase()}]`];
    if (count > 1) prefixParts.push(`[x${count}]`);
    if (log.source) prefixParts.push(`(${log.source})`);
    const body = log.args.map((a) => formatValuePlain(a, 0)).join(" ");
    return `${prefixParts.join(" ")} ${body}${log.traceStack ? "\n" + log.traceStack : ""}`;
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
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
    } else if (format === "csv") {
      const rows = [["timestamp", "level", "count", "source", "message"].join(",")];
      for (const { log, count, lastTime } of lastVisibleEntries) {
        if (log.type === "nav") continue;
        rows.push(
          [
            escapeCsv(new Date(lastTime).toISOString()),
            escapeCsv(log.type),
            escapeCsv(count),
            escapeCsv(log.source || ""),
            escapeCsv(log.args.map((a) => formatValuePlain(a, 0)).join(" ")),
          ].join(",")
        );
      }
      content = rows.join("\n");
      mime = "text/csv;charset=utf-8";
      ext = "csv";
    } else if (format === "md") {
      const lines = ["# Console Organizer Export", "", `Exported: ${new Date().toISOString()}`, ""];
      for (const item of lastVisibleEntries) {
        const { log, count, lastTime } = item;
        if (log.type === "nav") {
          lines.push(`---`, `*Navigated to ${log.url}*`, "");
          continue;
        }
        const badge = count > 1 ? ` (×${count})` : "";
        const src = log.source ? ` \`${log.source}\`` : "";
        lines.push(`- **${log.type.toUpperCase()}**${badge} \`${formatTime(lastTime)}\`${src}`);
        lines.push("  ```");
        lines.push("  " + log.args.map((a) => formatValuePlain(a, 0)).join(" ").replace(/\n/g, "\n  "));
        lines.push("  ```");
      }
      content = lines.join("\n");
      mime = "text/markdown;charset=utf-8";
      ext = "md";
    } else if (format === "html") {
      const rowsHtml = lastVisibleEntries
        .map(({ log, count, lastTime }) => {
          if (log.type === "nav") {
            return `<div class="nav">Navigated to ${escapeHtml(log.url)} (${escapeHtml(formatTime(log.time))})</div>`;
          }
          const rule = matchColorRule(log);
          const inlineStyle = rule
            ? `style="${rule.useBg ? `background:${escapeHtml(rule.bgColor)};` : ""}${rule.useText ? `color:${escapeHtml(rule.textColor)};` : ""}${rule.useBorder ? `border-left-color:${escapeHtml(rule.borderColor)};` : ""}"`
            : "";
          const badge = rule && rule.badge ? `<span class="badge">${escapeHtml(rule.badge)}</span>` : "";
          const body = escapeHtml(log.args.map((a) => formatValuePlain(a, 0)).join(" "));
          return `<div class="row ${escapeHtml(log.type)}" ${inlineStyle}><span class="time">${escapeHtml(formatTime(lastTime))}</span><span class="lvl">${escapeHtml(log.type)}${count > 1 ? ` ×${count}` : ""}</span>${badge}<pre>${body}</pre><span class="src">${escapeHtml(log.source || "")}</span></div>`;
        })
        .join("\n");

      content = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Console Organizer Export</title><style>body{font-family:ui-monospace,Menlo,monospace;font-size:12px;margin:0;padding:12px;background:#1e1e1e;color:#e8eaed}h1{font-family:sans-serif;font-size:15px;margin:0 0 10px}.row{display:flex;gap:10px;padding:6px 8px;border-bottom:1px solid #333;border-left:3px solid #666;align-items:flex-start}.warn{background:rgba(253,214,99,.1);border-left-color:#fbbc04;color:#fdd663}.error{background:rgba(242,139,130,.12);border-left-color:#f28b82;color:#f28b82}.info{border-left-color:#8ab4f8}.debug{border-left-color:#c58af9}.table{border-left-color:#2dd4bf}.group{border-left-color:#818cf8;font-weight:700}.time,.src{color:#9aa0a6;font-size:11px;white-space:nowrap}.lvl{text-transform:uppercase;font-size:10px;font-weight:700;min-width:48px}.badge{background:#14b8a6;color:#fff;font-size:10px;padding:0 5px;border-radius:3px;font-weight:700}pre{margin:0;flex:1;white-space:pre-wrap;word-break:break-word}.nav{padding:5px 8px;background:#282a2e;color:#9aa0a6;font-style:italic}</style></head><body><h1>Console Organizer Export (${lastVisibleEntries.length} rows)</h1>${rowsHtml}</body></html>`;
      mime = "text/html;charset=utf-8";
      ext = "html";
    } else {
      const payload = {
        format: "console-organizer-session",
        version: 1,
        exportedAt: new Date().toISOString(),
        count: lastVisibleEntries.length,
        filters: {
          query: filterInput.value,
          matchCase: prefs.matchCase,
          useRegex: prefs.useRegex,
          invert: prefs.invert,
          onlyPinned: onlyPinnedEl.checked,
          apiDomain: selectedApiDomain,
          levels: Object.fromEntries(
            Object.entries(levelCheckboxes).map(([k, el]) => [k, el.checked])
          ),
        },
        logs: lastVisibleEntries.map(({ log, count, firstTime, lastTime }) =>
          log.type === "nav"
            ? { type: "nav", url: log.url, time: new Date(log.time).toISOString() }
            : {
                id: log.id,
                type: log.type,
                kind: log.kind,
                count,
                time: lastTime,
                firstTime: new Date(firstTime).toISOString(),
                lastTime: new Date(lastTime).toISOString(),
                source: log.source || null,
                sourceUrl: log.sourceUrl || null,
                line: typeof log.line === "number" ? log.line : null,
                col: typeof log.col === "number" ? log.col : null,
                groupId: log.groupId || undefined,
                groupPath: Array.isArray(log.groupPath) && log.groupPath.length ? log.groupPath : undefined,
                collapsed: typeof log.collapsed === "boolean" ? log.collapsed : undefined,
                api: log.api
                  ? {
                      ...log.api,
                      requestBody: log.api.requestBody !== undefined ? unwrapForJson(log.api.requestBody) : undefined,
                      responseBody: log.api.responseBody !== undefined ? unwrapForJson(log.api.responseBody) : undefined,
                    }
                  : undefined,
                args: log.args.map(unwrapForJson),
                traceStack: log.traceStack || undefined,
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

  // Import JSON Log Session
  function parseImportedTime(entry) {
    if (typeof entry.time === "number" && Number.isFinite(entry.time)) return entry.time;
    const raw = entry.lastTime || entry.firstTime || entry.time;
    if (typeof raw === "string") {
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed)) return parsed;
    }
    return Date.now();
  }

  function normalizeImportedEntry(raw, idx) {
    if (!raw || typeof raw !== "object") return null;
    if (raw.type === "nav") {
      return {
        id: genId("imp-nav"),
        type: "nav",
        kind: "nav",
        url: String(raw.url || "page"),
        args: [],
        time: parseImportedTime(raw),
        source: "",
        sourceUrl: "",
        groupPath: [],
        sig: `imp-nav-${idx}-${Date.now()}`,
      };
    }

    const allowedTypes = new Set(["log", "info", "warn", "error", "debug", "table", "group", "api"]);
    const type = allowedTypes.has(raw.type) ? raw.type : "log";
    const entry = {
      id: typeof raw.id === "string" && raw.id ? raw.id : genId(`imp-${idx}`),
      type,
      kind: typeof raw.kind === "string" ? raw.kind : type,
      args: Array.isArray(raw.args) ? raw.args : raw.message !== undefined ? [raw.message] : [],
      time: parseImportedTime(raw),
      source: raw.source ? String(raw.source) : "",
      sourceUrl: raw.sourceUrl ? String(raw.sourceUrl) : "",
      line: typeof raw.line === "number" ? raw.line : null,
      col: typeof raw.col === "number" ? raw.col : null,
      groupPath: Array.isArray(raw.groupPath) ? raw.groupPath : [],
    };
    if (raw.groupId) {
      entry.groupId = String(raw.groupId);
      entry.collapsed = Boolean(raw.collapsed);
      if (!groupExpandedState.has(entry.groupId)) {
        groupExpandedState.set(entry.groupId, !entry.collapsed);
      }
    }
    if (raw.traceStack) entry.traceStack = String(raw.traceStack);
    if (type === "api" && raw.api && typeof raw.api === "object") {
      entry.api = { ...raw.api };
      if (entry.api.origin) recordApiDomain(entry.api.origin);
    }
    entry.sig = computeSignature(entry);
    return entry;
  }

  async function importLogsSession(file) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const rawLogs = Array.isArray(parsed)
        ? parsed
        : parsed && Array.isArray(parsed.logs)
          ? parsed.logs
          : null;
      if (!rawLogs) throw new Error("Expected exported JSON session object or array of logs");

      const imported = [];
      for (let i = 0; i < rawLogs.length; i++) {
        const entry = normalizeImportedEntry(rawLogs[i], i);
        if (entry) imported.push(entry);
      }
      if (imported.length === 0) {
        showToast("No valid logs found in file");
        return;
      }

      // Deduplicate IDs if importing into a non-empty panel
      const existingIds = new Set(logs.map((l) => l.id));
      for (const entry of imported) {
        if (existingIds.has(entry.id)) entry.id = genId("imp");
        existingIds.add(entry.id);
      }

      logs = logs.concat(imported);
      if (logs.length > PANEL_MAX_LOGS) {
        logs.splice(0, logs.length - PANEL_MAX_LOGS);
      }
      renderApiDomainDropdown(true);
      if (!apiModal.hidden) renderApiDomainsList();
      render();
      showToast(`Imported ${imported.length} logs from ${file.name}`);
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 2800);
    } finally {
      importSessionFile.value = "";
    }
  }

  // Clear / Pause / Expand-Collapse all
  function clearAllLogs() {
    try {
      chrome.devtools.inspectedWindow.eval(
        "window.__DEVTOOLS_LOGGER_API__ ? window.__DEVTOOLS_LOGGER_API__.clear() : (window.__DEVTOOLS_CONSOLE_LOGS__ = [])"
      );
    } catch {}
    logs = [];
    expandedPaths.clear();
    groupExpandedState.clear();
    tableSortState.clear();
    pinnedIds.clear();
    watchMatchedIds.clear();
    apiDomainCounts.clear();
    diffSelection = [];
    activeMatchIndex = -1;
    updateDiffIndicator();
    renderApiDomainDropdown(true);
    if (!apiModal.hidden) renderApiDomainsList();
    render();
    showToast("Cleared logs");
  }

  function togglePause() {
    isPaused = !isPaused;
    pauseBtn.setAttribute("aria-pressed", String(isPaused));
    if (pauseIcon) pauseIcon.hidden = isPaused;
    if (resumeIcon) resumeIcon.hidden = !isPaused;
    pauseBtn.querySelector(".btn-label").textContent = isPaused ? "Resume" : "Pause";
    pauseBtn.title = isPaused ? "Resume log capture" : "Pause log capture";
    pauseIndicatorEl.hidden = !isPaused;

    syncExtensionIcon();

    try {
      chrome.devtools.inspectedWindow.eval(
        `window.__DEVTOOLS_LOGGER_PAUSED__ = ${isPaused}; window.__DEVTOOLS_LOGGER_API__ && window.__DEVTOOLS_LOGGER_API__.setPaused(${isPaused});`
      );
    } catch {}

    render();
  }

  function setAllExpanded(expanded) {
    function walk(val, pathKey) {
      if (!isExpandable(val)) return;
      expandedPaths.set(pathKey, expanded);
      if (val.__coType === "error") return;
      if (Array.isArray(val)) {
        val.forEach((item, i) => walk(item, `${pathKey}.${i}`));
      } else if (val.__coType === "array") {
        val.items.forEach((item, i) => walk(item, `${pathKey}.${i}`));
      } else if (val.__coType === "map") {
        val.entries.forEach(([, v], i) => walk(v, `${pathKey}.m${i}`));
      } else if (val.__coType === "set") {
        val.values.forEach((v, i) => walk(v, `${pathKey}.s${i}`));
      } else {
        const obj = val.__coType === "object" ? val.value : val;
        Object.entries(obj).forEach(([k, v]) => walk(v, `${pathKey}.${k}`));
      }
    }

    for (const log of logs) {
      if (log.type === "group" && log.groupId) {
        groupExpandedState.set(log.groupId, expanded);
      }
      if (log.traceStack) {
        expandedPaths.set(`${log.id}:trace`, expanded);
      }
      log.args.forEach((arg, idx) => walk(arg, `${log.id}:${idx}`));
    }
    render();
    showToast(expanded ? "Expanded all" : "Collapsed all");
  }

  // Modal management (single card with top tabs)
  const modalNavTabs = Array.from(document.querySelectorAll("[data-modal-tab]"));

  function openModal(modalEl) {
    const panes = [apiModal, presetsModal, rulesModal, watchModal, diffModal, guideModal];
    panes.forEach((m) => {
      m.hidden = m !== modalEl;
    });
    modalNavTabs.forEach((tab) => {
      const active = tab.dataset.modalTab === modalEl.id;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    modalBackdrop.hidden = false;
  }

  function closeModals() {
    modalBackdrop.hidden = true;
    [apiModal, presetsModal, rulesModal, watchModal, diffModal, guideModal].forEach((m) => {
      m.hidden = true;
    });
  }

  modalNavTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const targetId = tab.dataset.modalTab;
      if (targetId === "apiModal") {
        applyApiConfigToUI();
        syncDomainsFromPage();
        renderApiDomainsList();
        openModal(apiModal);
      } else if (targetId === "presetsModal") {
        renderPresetsList();
        openModal(presetsModal);
        presetNameInput.focus();
      } else if (targetId === "rulesModal") {
        updateRulePreview();
        renderRulesList();
        openModal(rulesModal);
      } else if (targetId === "watchModal") {
        renderWatchList();
        openModal(watchModal);
      } else if (targetId === "diffModal") {
        renderDiffModal();
        openModal(diffModal);
      } else if (targetId === "guideModal") {
        openModal(guideModal);
      }
    });
  });

  // Filter Presets
  function captureCurrentPresetState() {
    return {
      query: filterInput.value,
      matchCase: prefs.matchCase,
      useRegex: prefs.useRegex,
      invert: prefs.invert,
      onlyPinned: onlyPinnedEl.checked,
      levels: Object.fromEntries(
        Object.entries(levelCheckboxes).map(([k, el]) => [k, el.checked])
      ),
    };
  }

  function applyPreset(preset) {
    filterInput.value = preset.query || "";
    prefs.matchCase = Boolean(preset.matchCase);
    prefs.useRegex = Boolean(preset.useRegex);
    prefs.invert = Boolean(preset.invert);
    onlyPinnedEl.checked = Boolean(preset.onlyPinned);
    if (preset.levels) {
      Object.entries(levelCheckboxes).forEach(([k, el]) => {
        if (Object.prototype.hasOwnProperty.call(preset.levels, k)) {
          el.checked = Boolean(preset.levels[k]);
        }
      });
    }
    applyPrefsToUI();
    savePrefs();
    activeMatchIndex = 0;
    render();
    showToast(`Applied preset "${preset.name}"`);
  }

  function renderPresetBar() {
    presetBarEl.innerHTML = "";
    if (presets.length === 0) {
      presetBarEl.hidden = true;
      return;
    }
    presetBarEl.hidden = false;
    presets.slice(0, 6).forEach((p) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "preset-chip";
      chip.textContent = p.name;
      chip.title = `Apply preset: ${p.query || "(no text filter)"}`;
      chip.addEventListener("click", () => applyPreset(p));
      presetBarEl.appendChild(chip);
    });
    updateFeatureCounts();
  }

  function renderPresetsList() {
    presetsListEl.innerHTML = "";
    if (presets.length === 0) {
      const empty = document.createElement("div");
      empty.className = "list-empty";
      empty.textContent = "No saved presets yet. Set your filters and save them above.";
      presetsListEl.appendChild(empty);
      return;
    }
    presets.forEach((p) => {
      const item = document.createElement("div");
      item.className = "list-item";

      const main = document.createElement("div");
      main.className = "list-item-main";
      const title = document.createElement("span");
      title.className = "list-item-title";
      title.textContent = p.name;
      main.appendChild(title);

      const sub = document.createElement("span");
      sub.className = "list-item-sub";
      const lvls = Object.entries(p.levels || {})
        .filter(([, v]) => v)
        .map(([k]) => k)
        .join(",");
      sub.textContent = `${p.query || "*"} [${lvls}]${p.onlyPinned ? " ★" : ""}`;
      main.appendChild(sub);

      const acts = document.createElement("div");
      acts.className = "list-item-actions";

      const applyBtn = document.createElement("button");
      applyBtn.type = "button";
      applyBtn.className = "row-btn";
      applyBtn.textContent = "Apply";
      applyBtn.addEventListener("click", () => {
        applyPreset(p);
        closeModals();
      });
      acts.appendChild(applyBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "row-btn";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => {
        presets = presets.filter((x) => x.id !== p.id);
        savePresets();
        renderPresetsList();
      });
      acts.appendChild(delBtn);

      item.appendChild(main);
      item.appendChild(acts);
      presetsListEl.appendChild(item);
    });
  }

  // Custom Color Rules UI
  function updateRulePreview() {
    rulePreviewRow.style.color = ruleUseTextEl.checked ? ruleTextColorEl.value : "";
    rulePreviewRow.style.background = ruleUseBgEl.checked ? ruleBgColorEl.value : "";
    rulePreviewRow.style.borderLeftColor = ruleUseBorderEl.checked ? ruleBorderColorEl.value : "";

    const badgeText = ruleBadgeEl.value.trim();
    if (badgeText) {
      rulePreviewBadge.hidden = false;
      rulePreviewBadge.textContent = badgeText;
      rulePreviewBadge.style.background = ruleUseBorderEl.checked
        ? ruleBorderColorEl.value
        : "var(--accent)";
    } else {
      rulePreviewBadge.hidden = true;
    }
  }

  function resetRuleForm() {
    ruleEditIdEl.value = "";
    ruleNameEl.value = "";
    rulePatternEl.value = "";
    ruleLevelEl.value = "any";
    ruleBadgeEl.value = "";
    ruleRegexEl.checked = false;
    ruleMatchCaseEl.checked = false;
    ruleUseTextEl.checked = true;
    ruleUseBgEl.checked = true;
    ruleUseBorderEl.checked = true;
    ruleSaveBtn.textContent = "Add Rule";
    ruleCancelEditBtn.hidden = true;
    updateRulePreview();
  }

  function renderRulesList() {
    rulesListEl.innerHTML = "";
    if (colorRules.length === 0) {
      const empty = document.createElement("div");
      empty.className = "list-empty";
      empty.textContent = "No custom color rules yet. Add one above or import a JSON file.";
      rulesListEl.appendChild(empty);
      return;
    }

    colorRules.forEach((rule) => {
      const item = document.createElement("div");
      item.className = `list-item${rule.enabled ? "" : " disabled"}`;

      const main = document.createElement("div");
      main.className = "list-item-main";

      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = Boolean(rule.enabled);
      toggle.title = "Enable/disable rule";
      toggle.addEventListener("change", () => {
        rule.enabled = toggle.checked;
        saveRules();
        renderRulesList();
        render();
      });
      main.appendChild(toggle);

      if (rule.useBg) {
        const sw = document.createElement("span");
        sw.className = "swatch";
        sw.style.background = rule.bgColor;
        main.appendChild(sw);
      }

      if (rule.badge) {
        const b = document.createElement("span");
        b.className = "custom-badge";
        b.textContent = rule.badge;
        if (rule.useBorder) b.style.background = rule.borderColor;
        main.appendChild(b);
      }

      const title = document.createElement("span");
      title.className = "list-item-title";
      title.textContent = rule.name || rule.pattern;
      main.appendChild(title);

      const sub = document.createElement("span");
      sub.className = "list-item-sub";
      sub.textContent = `${rule.isRegex ? "/" + rule.pattern + "/" : rule.pattern} · ${rule.level || "any"}`;
      main.appendChild(sub);

      const acts = document.createElement("div");
      acts.className = "list-item-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "row-btn";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => {
        ruleEditIdEl.value = rule.id;
        ruleNameEl.value = rule.name || "";
        rulePatternEl.value = rule.pattern || "";
        ruleLevelEl.value = rule.level || "any";
        ruleBadgeEl.value = rule.badge || "";
        ruleRegexEl.checked = Boolean(rule.isRegex);
        ruleMatchCaseEl.checked = Boolean(rule.matchCase);
        ruleTextColorEl.value = rule.textColor || "#0f766e";
        ruleUseTextEl.checked = Boolean(rule.useText);
        ruleBgColorEl.value = rule.bgColor || "#ccfbf1";
        ruleUseBgEl.checked = Boolean(rule.useBg);
        ruleBorderColorEl.value = rule.borderColor || "#14b8a6";
        ruleUseBorderEl.checked = Boolean(rule.useBorder);
        ruleSaveBtn.textContent = "Save Rule";
        ruleCancelEditBtn.hidden = false;
        updateRulePreview();
      });
      acts.appendChild(editBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "row-btn";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => {
        colorRules = colorRules.filter((x) => x.id !== rule.id);
        saveRules();
        renderRulesList();
        render();
      });
      acts.appendChild(delBtn);

      item.appendChild(main);
      item.appendChild(acts);
      rulesListEl.appendChild(item);
    });
  }

  // Watch Alerts UI
  function renderWatchList() {
    watchListEl.innerHTML = "";
    if (watchRules.length === 0) {
      const empty = document.createElement("div");
      empty.className = "list-empty";
      empty.textContent = "No watch alerts configured yet. Add a pattern like 401|CORS|Error above.";
      watchListEl.appendChild(empty);
      return;
    }

    watchRules.forEach((rule) => {
      const item = document.createElement("div");
      item.className = `list-item${rule.enabled ? "" : " disabled"}`;

      const main = document.createElement("div");
      main.className = "list-item-main";

      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = Boolean(rule.enabled);
      toggle.addEventListener("change", () => {
        rule.enabled = toggle.checked;
        saveWatchRules();
        renderWatchList();
      });
      main.appendChild(toggle);

      const title = document.createElement("span");
      title.className = "list-item-title";
      title.textContent = rule.name || rule.pattern;
      main.appendChild(title);

      const sub = document.createElement("span");
      sub.className = "list-item-sub";
      sub.textContent = `${rule.isRegex ? "/" + rule.pattern + "/" : rule.pattern} · ${rule.level || "any"} · ${rule.hits || 0} hits`;
      main.appendChild(sub);

      const acts = document.createElement("div");
      acts.className = "list-item-actions";

      const filterBtn = document.createElement("button");
      filterBtn.type = "button";
      filterBtn.className = "row-btn";
      filterBtn.textContent = "Filter";
      filterBtn.addEventListener("click", () => {
        filterInput.value = rule.pattern;
        prefs.useRegex = Boolean(rule.isRegex);
        prefs.matchCase = Boolean(rule.matchCase);
        applyPrefsToUI();
        savePrefs();
        closeModals();
        render();
      });
      acts.appendChild(filterBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "row-btn";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => {
        watchRules = watchRules.filter((x) => x.id !== rule.id);
        saveWatchRules();
        renderWatchList();
      });
      acts.appendChild(delBtn);

      item.appendChild(main);
      item.appendChild(acts);
      watchListEl.appendChild(item);
    });
  }

  // JSON Diff engine & UI
  function toggleDiffSelection(logId) {
    const idx = diffSelection.indexOf(logId);
    if (idx !== -1) {
      diffSelection.splice(idx, 1);
    } else if (diffSelection.length < 2) {
      diffSelection.push(logId);
    } else {
      diffSelection = [diffSelection[1], logId];
    }
    updateDiffIndicator();
    render();
    if (diffSelection.length === 2) {
      showToast("2 logs selected — click Diff to compare");
    }
  }

  function extractComparablePayload(log) {
    if (!log) return undefined;
    if (log.type === "api" && log.api) {
      if (log.api.phase === "response" && log.api.responseBody !== undefined) {
        return unwrapForJson(log.api.responseBody);
      }
      if (log.api.phase === "request" && log.api.requestBody !== undefined) {
        return unwrapForJson(log.api.requestBody);
      }
    }
    if (log.args.length === 1) return unwrapForJson(log.args[0]);
    return log.args.map(unwrapForJson);
  }

  function computeJsonDiff(a, b, path = "", out = []) {
    if (Object.is(a, b)) {
      out.push({ kind: "same", path: path || "(root)", a, b });
      return out;
    }

    const aObj = a !== null && typeof a === "object";
    const bObj = b !== null && typeof b === "object";

    if (!aObj || !bObj || Array.isArray(a) !== Array.isArray(b)) {
      out.push({ kind: "changed", path: path || "(root)", a, b });
      return out;
    }

    if (Array.isArray(a) && Array.isArray(b)) {
      const len = Math.max(a.length, b.length);
      for (let i = 0; i < len; i++) {
        const p = formatPathSegment(path, String(i), true);
        if (i >= a.length) out.push({ kind: "added", path: p, a: undefined, b: b[i] });
        else if (i >= b.length) out.push({ kind: "removed", path: p, a: a[i], b: undefined });
        else computeJsonDiff(a[i], b[i], p, out);
      }
      return out;
    }

    const keys = Array.from(new Set([...Object.keys(a), ...Object.keys(b)]));
    for (const k of keys) {
      const p = formatPathSegment(path, k, false);
      const hasA = Object.prototype.hasOwnProperty.call(a, k);
      const hasB = Object.prototype.hasOwnProperty.call(b, k);
      if (!hasA && hasB) out.push({ kind: "added", path: p, a: undefined, b: b[k] });
      else if (hasA && !hasB) out.push({ kind: "removed", path: p, a: a[k], b: undefined });
      else computeJsonDiff(a[k], b[k], p, out);
    }
    return out;
  }

  function safeShortJson(v) {
    if (v === undefined) return "—";
    try {
      const s = JSON.stringify(v);
      return s.length > 260 ? s.slice(0, 260) + "…" : s;
    } catch {
      return String(v);
    }
  }

  function renderDiffModal() {
    const logA = logs.find((l) => l.id === diffSelection[0]);
    const logB = logs.find((l) => l.id === diffSelection[1]);

    const formatDiffLabel = (log) => {
      if (log.type === "api" && log.api) {
        const st = log.api.phase === "response" ? ` ${log.api.status || "ERR"}` : " REQ";
        return `[${formatTime(log.time)}] ${log.api.method}${st} ${log.api.pathname}`;
      }
      return `[${formatTime(log.time)}] ${log.args.map((a) => formatValuePlain(a, 0)).join(" ").slice(0, 70)}`;
    };

    diffLabelA.textContent = logA
      ? formatDiffLabel(logA)
      : 'Click "Diff" on any log row';
    diffLabelB.textContent = logB
      ? formatDiffLabel(logB)
      : 'Click "Diff" on a second log row';

    diffOutputEl.innerHTML = "";

    if (!logA || !logB) {
      diffSummaryEl.hidden = true;
      const empty = document.createElement("div");
      empty.className = "list-empty";
      empty.textContent =
        "Hover any two log rows and click their Diff button to select A and B for comparison.";
      diffOutputEl.appendChild(empty);
      return;
    }

    const diffs = computeJsonDiff(extractComparablePayload(logA), extractComparablePayload(logB));
    const added = diffs.filter((d) => d.kind === "added").length;
    const removed = diffs.filter((d) => d.kind === "removed").length;
    const changed = diffs.filter((d) => d.kind === "changed").length;

    diffSummaryEl.hidden = false;
    diffSummaryEl.innerHTML = "";
    const addStat = document.createElement("span");
    addStat.className = "diff-stat-add";
    addStat.textContent = `+${added} added`;
    const delStat = document.createElement("span");
    delStat.className = "diff-stat-del";
    delStat.textContent = `-${removed} removed`;
    const chgStat = document.createElement("span");
    chgStat.className = "diff-stat-chg";
    chgStat.textContent = `~${changed} changed`;
    diffSummaryEl.append(addStat, delStat, chgStat);

    const visible = diffShowUnchangedEl.checked
      ? diffs
      : diffs.filter((d) => d.kind !== "same");

    if (visible.length === 0) {
      const same = document.createElement("div");
      same.className = "list-empty";
      same.textContent = "No differences found — both payloads are identical.";
      diffOutputEl.appendChild(same);
      return;
    }

    visible.forEach((d) => {
      const row = document.createElement("div");
      row.className = `diff-row diff-${d.kind}`;

      const pathEl = document.createElement("div");
      pathEl.className = "diff-path";
      pathEl.textContent =
        (d.kind === "added" ? "+ " : d.kind === "removed" ? "- " : d.kind === "changed" ? "~ " : "  ") +
        d.path;

      const aEl = document.createElement("div");
      aEl.className = "diff-val";
      aEl.textContent = safeShortJson(d.a);

      const bEl = document.createElement("div");
      bEl.className = "diff-val";
      bEl.textContent = safeShortJson(d.b);

      row.append(pathEl, aEl, bEl);
      diffOutputEl.appendChild(row);
    });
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
  importBtn.addEventListener("click", () => importSessionFile.click());
  importSessionFile.addEventListener("change", () => {
    const file = importSessionFile.files?.[0];
    if (file) importLogsSession(file);
  });
  expandAllBtn.addEventListener("click", () => setAllExpanded(true));
  collapseAllBtn.addEventListener("click", () => setAllExpanded(false));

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

  onlyPinnedEl.addEventListener("change", () => {
    activeMatchIndex = 0;
    render();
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

  autoColorEl.addEventListener("change", () => {
    prefs.autoColor = autoColorEl.checked;
    savePrefs();
    render();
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

  // Modal open/close wiring
  apiBtn.addEventListener("click", () => {
    applyApiConfigToUI();
    syncDomainsFromPage();
    renderApiDomainsList();
    openModal(apiModal);
  });
  apiDomainSelect.addEventListener("change", () => {
    saveApiDomainSelection(apiDomainSelect.value);
    render();
  });

  function syncApiControlsFromUI() {
    apiConfig.enabled = apiEnabledToggle.checked;
    apiConfig.logRequests = apiLogRequestsEl.checked;
    apiConfig.logResponses = apiLogResponsesEl.checked;
    apiConfig.failuresOnly = apiFailuresOnlyEl.checked;
    apiConfig.ignoreNoise = apiIgnoreNoiseEl.checked;
    apiConfig.graphqlLabels = apiGraphqlLabelsEl.checked;
    apiConfig.captureHeaders = apiCaptureHeadersEl.checked;
    apiConfig.captureQuery = apiCaptureQueryEl.checked;
    apiConfig.captureRequestBody = apiCaptureReqBodyEl.checked;
    apiConfig.captureResponseBody = apiCaptureResBodyEl.checked;
    apiConfig.redactSensitive = apiRedactSensitiveEl.checked;
    const slowVal = Number(apiSlowThresholdEl.value);
    apiConfig.slowThresholdMs = Number.isFinite(slowVal) && slowVal >= 0 ? slowVal : 500;
    apiConfig.ignoredPatterns = apiIgnoredPatternsEl.value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    saveApiConfig();
  }

  [
    apiEnabledToggle,
    apiLogRequestsEl,
    apiLogResponsesEl,
    apiFailuresOnlyEl,
    apiIgnoreNoiseEl,
    apiGraphqlLabelsEl,
    apiCaptureHeadersEl,
    apiCaptureQueryEl,
    apiCaptureReqBodyEl,
    apiCaptureResBodyEl,
    apiRedactSensitiveEl,
  ].forEach((el) => el.addEventListener("change", syncApiControlsFromUI));

  [apiSlowThresholdEl, apiIgnoredPatternsEl].forEach((el) =>
    el.addEventListener("change", syncApiControlsFromUI)
  );

  apiClearDomainsBtn.addEventListener("click", () => {
    apiDomainCounts.clear();
    selectedApiDomain = "all";
    apiDomainByHost[currentPageHost] = "all";
    saveJson(API_DOMAIN_BY_HOST_KEY, apiDomainByHost);
    try {
      chrome.devtools.inspectedWindow.eval(
        "window.__DEVTOOLS_LOGGER_API__ && window.__DEVTOOLS_LOGGER_API__.clearApiDomains()"
      );
    } catch {}
    renderApiDomainDropdown(true);
    renderApiDomainsList();
    render();
    showToast("Discovered API domains reset");
  });

  apiCustomDomainForm.addEventListener("submit", (e) => {
    e.preventDefault();
    let raw = apiCustomDomainInput.value.trim();
    if (!raw) return;
    if (!/^https?:\/\//i.test(raw)) raw = "https://" + raw;
    try {
      const u = new URL(raw);
      const origin = u.origin;
      if (!apiDomainCounts.has(origin)) apiDomainCounts.set(origin, 0);
      saveApiDomainSelection(origin);
      apiCustomDomainInput.value = "";
      render();
      showToast(`Filtering API logs to ${origin}`);
    } catch {
      showToast("Invalid domain URL");
    }
  });

  presetsBtn.addEventListener("click", () => {
    renderPresetsList();
    openModal(presetsModal);
    presetNameInput.focus();
  });
  rulesBtn.addEventListener("click", () => {
    updateRulePreview();
    renderRulesList();
    openModal(rulesModal);
  });
  openGuideFromRulesBtn.addEventListener("click", () => openModal(guideModal));
  watchBtn.addEventListener("click", () => {
    renderWatchList();
    openModal(watchModal);
  });
  diffBtn.addEventListener("click", () => {
    renderDiffModal();
    openModal(diffModal);
  });
  guideBtn.addEventListener("click", () => openModal(guideModal));

  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModals();
  });
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", closeModals);
  });

  // Presets form
  presetForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = presetNameInput.value.trim();
    if (!name) return;
    presets.push({ id: genId("preset"), name, ...captureCurrentPresetState() });
    presetNameInput.value = "";
    savePresets();
    renderPresetsList();
    showToast(`Saved preset "${name}"`);
  });

  // Color rules form & import/export
  [
    ruleBadgeEl,
    ruleTextColorEl,
    ruleUseTextEl,
    ruleBgColorEl,
    ruleUseBgEl,
    ruleBorderColorEl,
    ruleUseBorderEl,
  ].forEach((el) => el.addEventListener("input", updateRulePreview));

  ruleCancelEditBtn.addEventListener("click", resetRuleForm);

  ruleForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const pattern = rulePatternEl.value.trim();
    if (!pattern) return;
    if (ruleRegexEl.checked) {
      try {
        new RegExp(pattern);
      } catch (err) {
        showToast(`Invalid regex: ${err.message}`, 2800);
        return;
      }
    }

    const editId = ruleEditIdEl.value;
    const ruleData = {
      id: editId || genId("rule"),
      enabled: true,
      name: ruleNameEl.value.trim() || pattern,
      pattern,
      level: ruleLevelEl.value,
      badge: ruleBadgeEl.value.trim(),
      isRegex: ruleRegexEl.checked,
      matchCase: ruleMatchCaseEl.checked,
      textColor: ruleTextColorEl.value,
      useText: ruleUseTextEl.checked,
      bgColor: ruleBgColorEl.value,
      useBg: ruleUseBgEl.checked,
      borderColor: ruleBorderColorEl.value,
      useBorder: ruleUseBorderEl.checked,
    };

    if (editId) {
      const idx = colorRules.findIndex((r) => r.id === editId);
      if (idx !== -1) {
        ruleData.enabled = colorRules[idx].enabled;
        colorRules[idx] = ruleData;
      }
    } else {
      colorRules.push(ruleData);
    }

    saveRules();
    resetRuleForm();
    renderRulesList();
    render();
    showToast(editId ? "Rule updated" : "Rule added");
  });

  exportRulesBtn.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(colorRules, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "console-organizer-rules.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  importRulesBtn.addEventListener("click", () => importRulesFile.click());
  importRulesFile.addEventListener("change", async () => {
    const file = importRulesFile.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed)) throw new Error("Expected JSON array");
      const valid = parsed.filter((r) => r && typeof r.pattern === "string");
      colorRules = valid.map((r) => ({ ...r, id: r.id || genId("rule"), enabled: r.enabled !== false }));
      saveRules();
      renderRulesList();
      render();
      showToast(`Imported ${valid.length} rules`);
    } catch (err) {
      showToast(`Import failed: ${err.message}`, 2800);
    } finally {
      importRulesFile.value = "";
    }
  });

  // Watch Alerts form
  watchDesktopNotifyEl.addEventListener("change", async () => {
    if (watchDesktopNotifyEl.checked && typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          watchDesktopNotifyEl.checked = false;
          showToast("Notification permission denied");
        }
      } catch {
        watchDesktopNotifyEl.checked = false;
      }
    }
    prefs.watchDesktopNotify = watchDesktopNotifyEl.checked;
    savePrefs();
  });

  clearWatchHitsBtn.addEventListener("click", () => {
    watchTotalHits = 0;
    watchMatchedIds.clear();
    watchRules.forEach((r) => {
      r.hits = 0;
    });
    saveWatchRules();
    renderWatchList();
    render();
    showToast("Watch hits reset");
  });

  watchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const pattern = watchPatternEl.value.trim();
    if (!pattern) return;
    if (watchRegexEl.checked) {
      try {
        new RegExp(pattern);
      } catch (err) {
        showToast(`Invalid regex: ${err.message}`, 2800);
        return;
      }
    }
    watchRules.push({
      id: genId("watch"),
      enabled: true,
      name: watchNameEl.value.trim() || pattern,
      pattern,
      level: watchLevelEl.value,
      isRegex: watchRegexEl.checked,
      matchCase: watchMatchCaseEl.checked,
      hits: 0,
    });
    watchNameEl.value = "";
    watchPatternEl.value = "";
    saveWatchRules();
    renderWatchList();
    showToast("Watch alert added");
  });

  // Diff modal controls
  diffShowUnchangedEl.addEventListener("change", renderDiffModal);
  diffSwapBtn.addEventListener("click", () => {
    if (diffSelection.length === 2) {
      diffSelection = [diffSelection[1], diffSelection[0]];
      renderDiffModal();
      render();
    }
  });
  diffClearSelectionBtn.addEventListener("click", () => {
    diffSelection = [];
    updateDiffIndicator();
    renderDiffModal();
    render();
  });

  // Guide tabs, copy buttons & Run Demo Logs
  const guideTabs = Array.from(document.querySelectorAll("[data-guide-tab]"));
  const guidePanes = Array.from(document.querySelectorAll("[data-guide-pane]"));
  const openRulesFromGuideBtn = document.getElementById("openRulesFromGuideBtn");

  function setGuideTab(tabName) {
    guideTabs.forEach((tab) => {
      const active = tab.dataset.guideTab === tabName;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    guidePanes.forEach((pane) => {
      pane.hidden = pane.dataset.guidePane !== tabName;
    });
  }

  guideTabs.forEach((tab) => {
    tab.addEventListener("click", () => setGuideTab(tab.dataset.guideTab));
  });

  if (openRulesFromGuideBtn) {
    openRulesFromGuideBtn.addEventListener("click", () => {
      updateRulePreview();
      renderRulesList();
      openModal(rulesModal);
    });
  }

  document.querySelectorAll("[data-copy-prev]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pre = btn.previousElementSibling;
      const text = pre ? pre.textContent : "";
      copyToClipboard(text).then((ok) => showToast(ok ? "Copied snippet" : "Copy failed"));
    });
  });

  runDemoLogsBtn.addEventListener("click", () => {
    const demoScript = `
      (function () {
        console.log("%c READY ", "background:#16a34a;color:#fff;font-weight:bold;padding:2px 6px;border-radius:4px", "Console Organizer demo logs");
        console.info("%c[API]%c GET https://api.example.com/users %c200 OK%c 42ms",
          "background:#0ea5e9;color:#fff;font-weight:700;padding:1px 5px;border-radius:3px",
          "color:#38bdf8;font-weight:600",
          "color:#16a34a;font-weight:700",
          "color:#64748b"
        );
        console.warn("[AUTH] Token expires in 4 minutes — HTTP 401 soon");
        console.table([
          { service: "auth", status: 200, latencyMs: 18 },
          { service: "orders", status: 200, latencyMs: 47 },
          { service: "billing", status: 502, latencyMs: 312 }
        ]);
        console.group("Checkout Flow");
        console.log("Cart validated", { userId: 42, items: ["sku-1", "sku-2"], total: 49.99, status: "pending" });
        console.groupCollapsed("Payment Details");
        console.log({ method: "card", last4: "4242", brand: "visa" });
        console.groupEnd();
        console.log("Order updated", { userId: 42, items: ["sku-1", "sku-2", "sku-3"], total: 64.99, status: "paid", coupon: "SAVE10" });
        console.groupEnd();
        console.time("fetchUsers");
        console.timeLog("fetchUsers", "cache miss");
        console.timeEnd("fetchUsers");
        console.count("render");
        console.count("render");
        console.assert(false, "Sample assertion check", { expected: true, actual: false });
        console.trace("Sample stack trace");
        if (window.__DEVTOOLS_LOGGER_API__ && window.__DEVTOOLS_LOGGER_API__.emitDemoApiLogs) {
          window.__DEVTOOLS_LOGGER_API__.emitDemoApiLogs();
        }
      })();
    `;
    try {
      chrome.devtools.inspectedWindow.eval(demoScript, (_, isException) => {
        if (isException) {
          showToast("Cannot run demo on this page");
        } else {
          closeModals();
          setTimeout(fetchLogs, 120);
          showToast("Demo logs sent! Try Diff on Cart validated vs Order updated");
        }
      });
    } catch {
      showToast("DevTools eval unavailable");
    }
  });

  // Global keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === "Escape" && !modalBackdrop.hidden) {
      e.preventDefault();
      closeModals();
      return;
    }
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
  applyApiConfigToUI();
  renderPresetBar();
  updateFeatureCounts();
  updateDiffIndicator();
  renderApiDomainDropdown(true);
  syncExtensionIcon(0);
  render();
  refreshPageHost(() => {
    syncApiConfigToPage();
    fetchLogs();
  });
  setInterval(fetchLogs, POLL_INTERVAL_MS);
})();
