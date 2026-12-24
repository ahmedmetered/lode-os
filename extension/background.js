// A click on the icon opens Lode in the browser's side panel, which stays open while the student
// changes page or tab, and tells it which page to look at. The click is also what lets Lode read
// that page (activeTab), so it reads nothing on pages where the icon wasn't pressed.
// The connection code stays with the panel: scripts running in a page can't read it.
chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {}); // first: Chrome allows it only during the click
  chrome.storage.session.set({ look: { tab: tab.id, at: Date.now() } });
});
