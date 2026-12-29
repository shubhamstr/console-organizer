const ENABLED_ICONS = {
  16: "icons/icon-enabled-16.png",
  32: "icons/icon-enabled-32.png",
  48: "icons/icon-enabled-48.png",
  128: "icons/icon-enabled-128.png",
};

const DISABLED_ICONS = {
  16: "icons/icon-disabled-16.png",
  32: "icons/icon-disabled-32.png",
  48: "icons/icon-disabled-48.png",
  128: "icons/icon-disabled-128.png",
};

function setTabIconState(tabId, enabled) {
  if (typeof tabId !== "number" || tabId < 0) return;

  const path = enabled ? ENABLED_ICONS : DISABLED_ICONS;
  const title = enabled
    ? "Console Organizer — Enabled"
    : "Console Organizer — Disabled";

  chrome.action.setIcon({ tabId, path }, () => {
    void chrome.runtime.lastError;
  });
  chrome.action.setTitle({ tabId, title }, () => {
    void chrome.runtime.lastError;
  });
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "console-organizer-panel") return;

  let trackedTabId = null;

  port.onMessage.addListener((message) => {
    if (!message || message.type !== "SET_CAPTURE_STATE") return;
    if (typeof message.tabId !== "number" || message.tabId < 0) return;

    if (trackedTabId !== null && trackedTabId !== message.tabId) {
      setTabIconState(trackedTabId, false);
    }
    trackedTabId = message.tabId;
    setTabIconState(trackedTabId, Boolean(message.enabled));
  });

  port.onDisconnect.addListener(() => {
    if (trackedTabId !== null) {
      setTabIconState(trackedTabId, false);
      trackedTabId = null;
    }
  });
});
