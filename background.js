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

async function waitForTabComplete(tabId, timeoutMs = 30000) {
  const current = await chrome.tabs.get(tabId).catch(() => null);
  if (!current) throw new Error("Tab scanner Discord sudah ditutup.");
  if (current.status === "complete") return current;
  return new Promise((resolve, reject) => {
    const finish = (error, tab) => {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      if (error) reject(error);
      else resolve(tab);
    };
    const timer = setTimeout(() => finish(new Error("Discord membutuhkan waktu terlalu lama untuk dimuat.")), timeoutMs);
    const onUpdated = (id, info, tab) => {
      if (id === tabId && info.status === "complete") finish(null, tab);
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

async function getDiscordTab() {
  const stored = await chrome.storage.session.get("dispyScannerTabId").catch(() => ({}));
  const existingId = stored?.dispyScannerTabId;
  if (existingId) {
    const existing = await chrome.tabs.get(existingId).catch(() => null);
    if (existing?.id && existing.url) {
      try {
        if (DISCORD_TABS.has(new URL(existing.url).hostname)) return existing;
      } catch {}
    }
  }

  const tabs = await chrome.tabs.query({});
  const source = tabs.find(tab => {
    if (!tab?.url) return false;
    try { return DISCORD_TABS.has(new URL(tab.url).hostname); } catch { return false; }
  });
  const sourceUrl = source?.url && source.url.startsWith("https://") ? source.url : "https://discord.com/app";
  const scanner = await chrome.tabs.create({ url: sourceUrl, active: false });
  await chrome.storage.session.set({ dispyScannerTabId: scanner.id });
  return await waitForTabComplete(scanner.id);
}

async function stopDiscordScanner() {
  const stored = await chrome.storage.session.get("dispyScannerTabId").catch(() => ({}));
  const tabId = stored?.dispyScannerTabId;
  if (tabId) await chrome.tabs.remove(tabId).catch(() => {});
  await chrome.storage.session.remove("dispyScannerTabId").catch(() => {});
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

let sidepanelClients = 0;
chrome.runtime.onConnect.addListener(port => {
  if (port.name !== "dispy-sidepanel") return;
  sidepanelClients += 1;
  port.onDisconnect.addListener(() => {
    sidepanelClients = Math.max(0, sidepanelClients - 1);
    if (sidepanelClients === 0) stopDiscordScanner().catch(() => {});
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return;

  if (message.type === "DISPY_AUTH_STATUS") {
    getDispySession().then(sendResponse);
    return true;
  }

  if (message.type === "DISPY_SCANNER_STOP") {
    stopDiscordScanner().then(() => sendResponse({ ok: true })).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "DISPY_OPEN_CONNECT") {
    chrome.tabs.create({ url: DISPY_ORIGIN + "/connect" }).then(() => sendResponse({ ok: true })).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "DISPY_GET_ACTIVE_SNAPSHOT") {
    (async () => {
      try {
        const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        const tab = tabs.find(item => {
          try { return item?.url && DISCORD_TABS.has(new URL(item.url).hostname); } catch { return false; }
        });
        if (!tab?.id) throw new Error("Buka Discord di tab aktif, lalu buka server, member list, atau profil yang ingin dipindai.");
        let snapshot;
        try {
          snapshot = await chrome.tabs.sendMessage(tab.id, { type: "DISPY_GET_SNAPSHOT" });
        } catch {
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
          await new Promise(resolve => setTimeout(resolve, 350));
          snapshot = await chrome.tabs.sendMessage(tab.id, { type: "DISPY_GET_SNAPSHOT" });
        }
        if (!snapshot?.ok) throw new Error(snapshot?.error || "Tidak dapat membaca halaman Discord aktif.");
        sendResponse({ ok: true, tabId: tab.id, data: snapshot.data });
      } catch (error) {
        sendResponse({ ok: false, error: error.message || "Gagal memindai tab Discord aktif." });
      }
    })();
    return true;
  }

  if (message.type === "DISPY_CONNECT") {
    (async () => {
      try {
        const auth = await getDispySession();
        if (!auth.connected) throw new Error("Hubungkan akun Discord melalui website Dispy terlebih dahulu.");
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