const PAGE = chrome.runtime.getURL("teleprompter.html");

// Uses runtime.getContexts (no "tabs" permission needed) to find our own open pages.
async function pageContexts() {
  const ctx = await chrome.runtime.getContexts({ contextTypes: ["TAB"] });
  return ctx.filter((c) => c.documentUrl && c.documentUrl.startsWith(PAGE));
}

async function findExisting() {
  return (await pageContexts())[0];
}

chrome.action.onClicked.addListener(async () => {
  const existing = await findExisting();
  if (existing) {
    await chrome.tabs.update(existing.tabId, { active: true });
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

// Remember popup window position/size.
chrome.windows.onBoundsChanged.addListener(async (win) => {
  if (win.type !== "popup") return;
  const pages = await pageContexts();
  if (!pages.some((c) => c.windowId === win.id)) return;
  chrome.storage.local.set({
    winBounds: { width: win.width, height: win.height, left: win.left, top: win.top },
  });
});
