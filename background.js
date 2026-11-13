const PAGE = chrome.runtime.getURL("teleprompter.html");

async function findExisting() {
  const tabs = await chrome.tabs.query({ url: PAGE + "*" });
  return tabs[0];
}

chrome.action.onClicked.addListener(async () => {
  const existing = await findExisting();
  if (existing) {
    await chrome.tabs.update(existing.id, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
    return;
  }

  const { openMode = "window", winBounds } = await chrome.storage.local.get(["openMode", "winBounds"]);

  if (openMode === "tab") {
    await chrome.tabs.create({ url: PAGE });
    return;
  }

  const bounds = winBounds || { width: 900, height: 600 };
  await chrome.windows.create({
    url: PAGE,
    type: "popup",
    width: bounds.width,
    height: bounds.height,
    ...(bounds.left != null ? { left: bounds.left, top: bounds.top } : {}),
  });
});

// Ricorda posizione/dimensione della finestra popup.
chrome.windows.onBoundsChanged.addListener(async (win) => {
  if (win.type !== "popup") return;
  const tabs = await chrome.tabs.query({ windowId: win.id });
  if (!tabs.some((t) => t.url && t.url.startsWith(PAGE))) return;
  chrome.storage.local.set({
    winBounds: { width: win.width, height: win.height, left: win.left, top: win.top },
  });
});
