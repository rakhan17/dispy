(() => {
  if (window.__DISPY_CONTENT_LOADED__) return;
  window.__DISPY_CONTENT_LOADED__ = true;

  const resultElements = new Map();
  const text = el => (el?.textContent || "").trim();
  const visible = el => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
  const first = (root, selectors) => {
    for (const selector of selectors) {
      const el = root.querySelector(selector);
      if (el && visible(el)) return el;
    }
    return null;
  };
  const imageUrl = el => {
    if (!el) return "";
    const img = el.matches?.("img") ? el : el.querySelector?.("img");
    return img?.currentSrc || img?.src || "";
  };
  const discordIdFromUrl = url => {
    const match = String(url || "").match(/\/(?:avatars|banners)\/(\d+)\//);
    return match?.[1] || "";
  };
  const getSelf = () => {
    const panel = first(document, [
      '[class*="panels"]',
      '[class*="accountPanel"]',
      'section[aria-label*="User"]'
    ]);
    if (!panel) return null;
    const nameEl = first(panel, [
      '[class*="nameTag"] [class*="username"]',
      '[class*="nameTag"]',
      '[class*="title"]',
      'button[aria-label*="Set Status"]'
    ]);
    const avatarEl = first(panel, [
      '[class*="avatarWrapper"]',
      '[class*="avatar"]',
      'img'
    ]);
    const avatar = imageUrl(avatarEl);
    const name = text(nameEl).split("\n")[0];
    if (!name && !avatar) return null;
    return {
      displayName: name || "Akun Discord aktif",
      username: "",
      id: discordIdFromUrl(avatar),
      avatar,
      source: "Discord account panel",
      note: "Nama dan avatar dibaca dari panel akun yang sedang tampil."
    };
  };

  const getOpenProfile = () => {
    const dialogs = [...document.querySelectorAll('[role="dialog"],[class*="userPopout"],[class*="profilePanel"],[class*="profileModal"]')].filter(visible);
    const root = dialogs.at(-1);
    if (!root) return null;
    const imgs = [...root.querySelectorAll("img")].filter(visible);
    const avatar = imgs.map(i => i.currentSrc || i.src).find(u => /avatars\//.test(u)) || "";
    const banner = imgs.map(i => i.currentSrc || i.src).find(u => /banners\//.test(u)) || "";
    const heading = root.querySelector("h1,h2,[class*='name']") ;
    const allText = text(root).slice(0, 2500);
    const name = text(heading) || "";
    return {
      displayName: name || "Profil yang sedang dibuka",
      username: "",
      id: discordIdFromUrl(avatar),
      avatar,
      banner,
      bio: allText,
      source: "Visible Discord profile",
      note: "Hanya elemen profil yang sedang terlihat di Discord yang dibaca."
    };
  };

  const snapshot = () => ({ self: getSelf(), openProfile: getOpenProfile(), page: location.href });

  const searchUsers = query => {
    const q = query.trim().toLocaleLowerCase();
    if (q.length < 2) return [];
    resultElements.clear();
    const selectors = [
      '[class*="userInfo"]',
      '[class*="member"] [class*="name"]',
      '[class*="autocompleteRow"]',
      '[class*="userPopout"] [class*="header"]',
      '[class*="nameTag"]'
    ];
    const candidates = new Set();
    for (const selector of selectors) {
      document.querySelectorAll(selector).forEach(el => { if (visible(el)) candidates.add(el); });
    }
    const results = [];
    for (const el of candidates) {
      const name = text(el).split("\n").map(s => s.trim()).filter(Boolean)[0] || "";
      if (!name || !name.toLocaleLowerCase().includes(q)) continue;
      const avatar = imageUrl(el);
      const id = discordIdFromUrl(avatar);
      const token = crypto.randomUUID();
      resultElements.set(token, el);
      results.push({ token, name, avatar, id });
      if (results.length >= 30) break;
    }
    return results;
  };

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message?.type?.startsWith("DISPY_")) return;
    try {
      if (message.type === "DISPY_PING") {
        sendResponse({ ok: true });
      } else if (message.type === "DISPY_GET_SNAPSHOT") {
        sendResponse({ ok: true, data: snapshot() });
      } else if (message.type === "DISPY_SEARCH_USERS") {
        sendResponse({ ok: true, results: searchUsers(String(message.query || "")) });
      } else if (message.type === "DISPY_OPEN_SEARCH_RESULT") {
        const el = resultElements.get(message.token);
        if (!el || !el.isConnected) {
          sendResponse({ ok: false, error: "Hasil sudah tidak tersedia. Coba cari ulang." });
        } else {
          (el.closest("button,[role='button']") || el).click();
          sendResponse({ ok: true });
        }
      } else {
        sendResponse({ ok: false, error: "Perintah tidak dikenal." });
      }
    } catch (error) {
      sendResponse({ ok: false, error: error.message });
    }
    return true;
  });
})();