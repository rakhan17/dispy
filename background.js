const ASSET_TYPES = new Set(["image","media","font","object","xmlhttprequest","other"]);
const MIME_RE = /^(image\/|audio\/|video\/|font\/|application\/(pdf|json|octet-stream|zip|x-zip|vnd\.|wasm)|text\/(vtt|csv))/i;
const EXT_RE = /\.(avif|apng|bmp|gif|ico|jpe?g|png|svg|webp|tiff?|mp3|m4a|aac|ogg|opus|wav|flac|mp4|m4v|mov|webm|mkv|avi|mpg|mpeg|pdf|zip|rar|7z|gz|woff2?|ttf|otf|eot)(?:$|[?#])/i;
const tabs = new Map();
function bucket(tabId) { if (!tabs.has(tabId)) tabs.set(tabId, new Map()); return tabs.get(tabId); }
function filenameFrom(url, disposition = "") {
  const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i);
  if (match) try { return decodeURIComponent(match[1].replace(/^"|"$/g, "")); } catch {}
  try { return decodeURIComponent(new URL(url).pathname.split("/").pop() || "asset"); } catch { return "asset"; }
}
function add(tabId, item) {
  if (tabId < 0 || !item?.url || /^(data:|chrome:|chrome-extension:|about:)/i.test(item.url)) return;
  const map = bucket(tabId);
  const prev = map.get(item.url) || {};
  const next = { ...prev, ...item, id: item.url, tabId, discoveredAt: prev.discoveredAt || Date.now() };
  const changed = !prev.url || Object.keys(item).some(key => prev[key] !== item[key]);
  map.set(item.url, next);
  if (changed) chrome.runtime.sendMessage({ type: "ASSET_UPDATE", tabId, item: next }).catch(() => {});
}
chrome.webRequest.onHeadersReceived.addListener(details => {
  if (!ASSET_TYPES.has(details.type)) return;
  const headers = details.responseHeaders || [];
  const contentType = headers.find(h => h.name.toLowerCase() === "content-type")?.value?.split(";")[0] || "";
  const disposition = headers.find(h => h.name.toLowerCase() === "content-disposition")?.value || "";
  if (!MIME_RE.test(contentType) && !EXT_RE.test(details.url) && !/attachment/i.test(disposition)) return;
  add(details.tabId, {
    url: details.url, mime: contentType, resourceType: details.type,
    source: "Network", filename: filenameFrom(details.url, disposition),
    size: headers.find(h => h.name.toLowerCase() === "content-length")?.value || null
  });
}, { urls: ["<all_urls>"], types: ["image","media","font","object","xmlhttprequest","other"] }, ["responseHeaders"]);

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "ASSET_FOUND" && sender.tab) {
    add(sender.tab.id, { ...msg.item, source: msg.item.source || "Page" });
    sendResponse({ ok: true });
  } else if (msg?.type === "ASSETS_FOUND" && sender.tab && Array.isArray(msg.items)) {
    for (const item of msg.items) add(sender.tab.id, item);
    sendResponse({ ok: true, count: msg.items.length });
  } else if (msg?.type === "GET_ASSETS") {
    sendResponse({ items: [...(tabs.get(msg.tabId)?.values() || [])] });
  } else if (msg?.type === "DOWNLOAD_ASSET") {
    if (!msg.item?.url) { sendResponse({ ok: false, error: "Missing asset URL" }); return; }
    chrome.downloads.download({
      url: msg.item.url, filename: safeFilename(msg.item.filename || filenameFrom(msg.item.url)), saveAs: true
    }, id => {
      const error = chrome.runtime.lastError?.message;
      sendResponse(error ? { ok: false, error } : { ok: true, id });
    });
    return true;
  } else if (msg?.type === "CLEAR_ASSETS") {
    tabs.delete(msg.tabId);
    sendResponse({ ok: true });
  }
});
function safeFilename(name) { return String(name).replace(/[\\/:*?"<>|]/g, "_").slice(0, 180) || "asset"; }
chrome.tabs.onRemoved.addListener(id => tabs.delete(id));
chrome.tabs.onUpdated.addListener((id, change) => { if (change.status === "loading") tabs.delete(id); });
chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel?.setPanelBehavior) chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});
chrome.action.onClicked.addListener(() => {
  if (!chrome.sidePanel?.setPanelBehavior) chrome.tabs.create({ url: chrome.runtime.getURL("sidepanel.html") });
});