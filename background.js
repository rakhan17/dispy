const DISCORD_TABS = new Set(["discord.com", "canary.discord.com", "ptb.discord.com"]);
const CDN_HOSTS = new Set(["cdn.discordapp.com", "media.discordapp.net"]);

async function getDiscordTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id || !tab.url) return null;
  try {
    return DISCORD_TABS.has(new URL(tab.url).hostname) ? tab : null;
  } catch {
    return null;
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return;

  if (message.type === "DISPY_CONNECT") {
    (async () => {
      try {
        const tab = await getDiscordTab();
        if (!tab) throw new Error("Buka tab Discord terlebih dahulu, lalu buka Dispy dari tab tersebut.");
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["content.js"]
        });
        const check = await chrome.tabs.sendMessage(tab.id, { type: "DISPY_PING" });
        if (!check?.ok) throw new Error("Script Dispy belum merespons. Muat ulang tab Discord lalu coba lagi.");
        sendResponse({ ok: true, tabId: tab.id, url: tab.url });
      } catch (error) {
        sendResponse({ ok: false, error: error.message || "Gagal menghubungkan ke Discord." });
      }
    })();
    return true;
  }

  if (message.type === "DISPY_DOWNLOAD") {
    (async () => {
      try {
        const url = new URL(message.url);
        if (url.protocol !== "https:" || !CDN_HOSTS.has(url.hostname) || !url.pathname.startsWith("/")) {
          throw new Error("Sumber unduhan bukan Discord CDN yang valid.");
        }
        const rawName = String(message.filename || "dispy-media").replace(/[\\/:*?"<>|]/g, "_");
        const pathName = url.pathname.split("/").pop() || "";
        const extension = (pathName.match(/\.(avif|webp|png|jpe?g|gif|mp4|webm|mov|m4v|mp3|ogg|wav|m4a|flac|svg|pdf|zip|rar|7z|txt|json|csv|docx?|xlsx?|pptx?|psd|ai|exe|dmg|apk)$/i) || [])[0] || ".bin";
        const filename = /\.[a-z0-9]{2,5}$/i.test(rawName) ? rawName : rawName + extension;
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