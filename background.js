const DISCORD_HOSTS = new Set(["discord.com", "canary.discord.com", "ptb.discord.com"]);
async function getDiscordTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id || !tab.url) throw new Error("Buka Discord Web di tab aktif terlebih dahulu.");
  const host = new URL(tab.url).hostname;
  if (!DISCORD_HOSTS.has(host)) throw new Error("Tab aktif bukan Discord Web.");
  return tab;
}
chrome.runtime.onInstalled.addListener(() => chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {}));
chrome.runtime.onStartup.addListener(() => chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {}));
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type === "DISPY_QUEST_RUN") {
    (async () => {
      try {
        const tab = await getDiscordTab();
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["quest-engine.js"], world: "MAIN" });
        respond({ ok: true, tabId: tab.id });
      } catch (error) { respond({ ok: false, error: error.message }); }
    })();
    return true;
  }
  if (message?.type === "DISPY_QUEST_SCAN") {
    (async () => {
      try {
        const tab = await getDiscordTab();
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["quest-engine.js"], world: "MAIN" });
        await chrome.tabs.sendMessage(tab.id, { type: "DISPY_QUEST_SCAN_PAGE" });
        respond({ ok: true, tabId: tab.id });
      } catch (error) { respond({ ok: false, error: error.message }); }
    })();
    return true;
  }
});