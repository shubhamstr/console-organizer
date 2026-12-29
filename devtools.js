chrome.devtools.panels.create(
  "Console Organizer", // Tab name
  "icons/icon-enabled-32.png", // Panel tab icon
  "panel/panel.html", // UI
  function (panel) {
    console.log("Console Organizer panel created")
  }
)
