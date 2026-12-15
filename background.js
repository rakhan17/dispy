const DISPY_ORIGIN = "https://dispycord.vercel.app";
const DISCORD_TABS = new Set(["discord.com", "canary.discord.com", "ptb.discord.com"]);
const CDN_HOSTS = new Set([
  "cdn.discordapp.com","media.discordapp.net","cdn.discordapp.net",
  "media.discordapp.com","images-ext-1.discordapp.net","images-ext-2.discordapp.net"
]);
const MIME_EXTENSIONS = {
  "image/avif":".avif","image/webp":".webp","image/png":".png","image/jpeg":".jpg",
  "image/gif":".gif","image/svg+xml":".svg","image/apng":".apng",
  "video/mp4":".mp4","video/webm":".webm","video/quicktime":".mov",
  "audio/mpeg":".mp3","audio/ogg":".ogg","audio/wav":".wav","audio/mp4":".m4a",
  "application/pdf":".pdf","application/zip":".zip","application/json":".json",
  "text/plain":".txt","text/csv":".csv"
};
function extensionFromResponse(response,url){
  const disposition=response?.headers?.get("content-disposition")||"";
  const filename=(disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i)||[]).slice(1).find(Boolean);
  if(filename){const decoded=decodeURIComponent(filename);const ext=decoded.match(/\.[a-z0-9]{1,10}$/i)?.[0];if(ext)return ext;}
  const mime=(response?.headers?.get("content-type")||"").split(";")[0].trim().toLowerCase();
  if(MIME_EXTENSIONS[mime])return MIME_EXTENSIONS[mime];
  const parsed=new URL(url);
  const queryFormat=parsed.searchParams.get("format")||parsed.searchParams.get("extension")||"";
  if(/^(avif|webp|png|jpe?g|gif|apng|svg|mp4|webm|mov|mp3|ogg|wav|m4a|pdf|zip|json|txt|csv)$/i.test(queryFormat))return "."+queryFormat.toLowerCase().replace("jpeg","jpg");
  return (parsed.pathname.match(/\.(avif|webp|png|jpe?g|gif|apng|mp4|webm|mov|m4v|mp3|ogg|wav|m4a|flac|svg|pdf|zip|rar|7z|txt|json|csv|docx?|xlsx?|pptx?|psd|ai|exe|dmg|apk)$/i)||[])[0]||".bin";
}

async function getDispySession() {
  try {
    const cookie = await chrome.cookies.get({ url: DISPY_ORIGIN, name: "dispy_session" });
    if (!cookie?.value) return { connected: false, error: "Akun Discord belum terhubung ke Dispy." };
    const response = await fetch(DISPY_ORIGIN + "/api/auth/session", {
      method: "GET", headers: { Authorization: "Bearer " + cookie.value }, cache: "no-store"
    });
    if (!response.ok) return { connected: false, error: "Sesi Dispy tidak valid atau sudah kedaluwarsa." };
    const data = await response.json();
    if (!data?.authenticated || !data?.user?.id) return { connected: false, error: "Akun Discord belum terhubung ke Dispy." };
    return { connected: true, user: data.user };
  } catch {
    return { connected: false, error: "Tidak dapat memverifikasi sesi Dispy. Periksa koneksi internet." };
  }
}

async function getActiveDiscordTab() {
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const tab = tabs.find(item => {
    try { return item?.url && DISCORD_TABS.has(new URL(item.url).hostname); } catch { return false; }
  });
  if (!tab?.id) throw new Error("Buka Discord di tab aktif terlebih dahulu.");
  return tab;
}

async function ensureContentScript(tabId) {
  try {
    const ping = await chrome.tabs.sendMessage(tabId, { type: "DISPY_PING" });
    if (ping?.ok) return;
  } catch {}
  await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
  for (let attempt = 0; attempt < 12; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 100));
    try {
      const ping = await chrome.tabs.sendMessage(tabId, { type: "DISPY_PING" });
      if (ping?.ok) return;
    } catch {}
  }
  throw new Error("Dispy content script belum aktif. Muat ulang tab Discord lalu coba lagi.");
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return;

  if (message.type === "DISPY_AUTH_STATUS") {
    getDispySession().then(sendResponse);
    return true;
  }

  if (message.type === "DISPY_OPEN_CONNECT") {
    chrome.tabs.create({ url: DISPY_ORIGIN + "/connect" }).then(() => sendResponse({ ok: true })).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "DISPY_GET_ACTIVE_SNAPSHOT") {
    (async () => {
      try {
        const auth = await getDispySession();
        if (!auth.connected) throw new Error(auth.error || "Hubungkan akun Discord melalui website Dispy.");
        const tab = await getActiveDiscordTab();
        await ensureContentScript(tab.id);
        const snapshot = await chrome.tabs.sendMessage(tab.id, { type: "DISPY_GET_SNAPSHOT" });
        if (!snapshot?.ok) throw new Error(snapshot?.error || "Tidak dapat membaca halaman Discord aktif.");
        const data = snapshot.data || {};
        const stored = await chrome.storage.local.get(["dispyDiscovered", "dispyFriends", "dispyServers"]);
        const discovered = stored.dispyDiscovered || {};
        for (const user of data.users || []) {
          if (!user?.id) continue;
          discovered[user.id] = { ...(discovered[user.id] || {}), ...user, lastSeen: Date.now() };
        }
        await chrome.storage.local.set({
          dispyDiscovered: discovered,
          dispyFriends: data.friends || stored.dispyFriends || [],
          dispyServers: data.servers || stored.dispyServers || []
        });
        sendResponse({ ok: true, tabId: tab.id, data });
      } catch (error) {
        sendResponse({ ok: false, error: error.message || "Gagal memindai tab Discord aktif." });
      }
    })();
    return true;
  }

  if (message.type === "DISPY_DISCOVERED_USERS") {
    (async () => {
      try {
        const auth = await getDispySession();
        if (!auth.connected) return;
        const stored = await chrome.storage.local.get("dispyDiscovered");
        const discovered = stored.dispyDiscovered || {};
        const now = Date.now();
        for (const user of message.users || []) {
          if (!user?.id) continue;
          discovered[user.id] = { ...(discovered[user.id] || {}), ...user, lastSeen: now };
        }
        await chrome.storage.local.set({ dispyDiscovered: discovered });
        chrome.runtime.sendMessage({ type: "DISPY_SCAN_UPDATE", users: message.users || [], count: Object.keys(discovered).length }).catch(() => {});
      } catch (error) { console.warn("Dispy discovery persistence:", error); }
    })();
    return false;
  }

  if (message.type === "DISPY_CONNECT") {
    (async () => {
      try {
        const auth = await getDispySession();
        if (!auth.connected) throw new Error(auth.error || "Hubungkan akun Discord melalui website Dispy terlebih dahulu.");
        const tab = await getActiveDiscordTab();
        await ensureContentScript(tab.id);
        sendResponse({ ok: true, tabId: tab.id, url: tab.url, user: auth.user });
      } catch (error) {
        sendResponse({ ok: false, error: error.message || "Gagal menghubungkan ke Discord." });
      }
    })();
    return true;
  }

  if (message.type === "DISPY_DOWNLOAD") {
    (async () => {
      try {
        const auth = await getDispySession();
        if (!auth.connected) throw new Error("Hubungkan akun Discord melalui website Dispy sebelum menggunakan ekstensi.");
        const url = new URL(message.url);
        if (url.protocol !== "https:" || !CDN_HOSTS.has(url.hostname) || !url.pathname.startsWith("/")) {
          throw new Error("Sumber unduhan bukan Discord CDN yang valid.");
        }
        const parsedUrl=new URL(url.href);
        let response=null;
        try{response=await fetch(parsedUrl.href,{method:"HEAD",credentials:"omit",cache:"no-store"});}catch{}
        const ext=extensionFromResponse(response,parsedUrl.href);
        const cleanName=value=>String(value||"").replace(/[\\/:*?"<>|]/g,"_").replace(/[. ]+$/,"").slice(0,100);
        const queryFilename=parsedUrl.searchParams.get("filename")||parsedUrl.searchParams.get("name")||"";
        const disposition=response?.headers?.get("content-disposition")||"";
        const headerFilename=(disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i)||[]).slice(1).find(Boolean)||"";
        let rawName=cleanName(queryFilename||headerFilename||message.filename||"dispy-media");
        try{rawName=decodeURIComponent(rawName);}catch{}
        const filename=/\.[a-z0-9]{1,10}$/i.test(rawName)?rawName:rawName+ext;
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