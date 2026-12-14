const DISCORD_TABS = new Set(["discord.com", "canary.discord.com", "ptb.discord.com"]);
const CDN_HOSTS = new Set(["cdn.discordapp.com", "media.discordapp.net"]);

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

async function getDiscordTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id || !tab.url) return null;
  try {
    const host = new URL(tab.url).hostname;
    return DISCORD_TABS.has(host) ? tab : null;
  } catch {
    return null;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return;
  if (message.type === "DISPY_GET_ACTIVE_TAB") {
    getDiscordTab().then(tab => sendResponse(tab ? { ok: true, tabId: tab.id, url: tab.url } : {
      ok: false,
      error: "Buka Discord di tab aktif terlebih dahulu."
    })).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "DISPY_DOWNLOAD") {
    (async () => {
      try {
        const url = new URL(message.url);
        if (!CDN_HOSTS.has(url.hostname) || !url.pathname.startsWith("/")) {
          throw new Error("Sumber unduhan bukan Discord CDN yang valid.");
        }
        const filename = String(message.filename || "dispy-media").replace(/[\\/:*?"<>|]/g, "_");
        const id = await chrome.downloads.download({
          url: url.href,
          filename: filename.slice(0, 120),
          conflictAction: "uniquify",
          saveAs: true
        });
        sendResponse({ ok: true, downloadId: id });
      } catch (error) {
        sendResponse({ ok: false, error: error.message });
      }
    })();
    return true;
  }
});