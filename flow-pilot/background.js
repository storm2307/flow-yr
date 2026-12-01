// Flow YR – arrière-plan, compatible Chrome et Firefox.
// Chrome : le clic sur l'icône ouvre le panneau latéral (sidePanel).
// Firefox : le clic sur l'icône ouvre/ferme la barre latérale (sidebarAction).
const api = typeof browser !== 'undefined' ? browser : chrome;

function setupChromePanel() {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
  }
}

if (api.sidebarAction) {
  api.action.onClicked.addListener(() => { api.sidebarAction.toggle(); });
} else {
  chrome.runtime.onInstalled.addListener(setupChromePanel);
  chrome.runtime.onStartup.addListener(setupChromePanel);
}
