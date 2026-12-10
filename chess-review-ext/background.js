// Clicking the toolbar icon opens the review page in a tab, where any PGN can be pasted.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("review.html") });
});
