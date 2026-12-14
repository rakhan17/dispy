(() => {
  if (window.__DISPY_CONTENT_LOADED__) return;
  window.__DISPY_CONTENT_LOADED__ = true;

  const foundNodes = new Map();
  const clean = value => String(value || "").replace(/\s+/g, " ").trim();
  const visible = el => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
  const avatarId = url => (String(url || "").match(/\/avatars\/(\d+)\//) || [])[1] || "";

  function imageUrl(el) {
    if (!el) return "";
    const img = el.matches?.("img") ? el : el.querySelector?.("img");
    if (img?.currentSrc || img?.src) return img.currentSrc || img.src;
    const bg = getComputedStyle(el).backgroundImage;
    return (bg.match(/url\(["']?(.*?)["']?\)/) || [])[1] || "";
  }

  function getName(root) {
    const selectors = [
      '[class*="username"]', '[class*="displayName"]',
      '[class*="nameTag"]', '[class*="memberName"]',
      '[class*="headerText"]'
    ];
    for (const selector of selectors) {
      const el = root.querySelector(selector);
      const value = clean(el?.textContent);
      if (value && value.length < 100) return value.split(" · ")[0];
    }
    const label = root.getAttribute?.("aria-label") || root.getAttribute?.("data-username");
    return label && label.length < 100 ? clean(label) : "";
  }

  function profileFromRoot(root, source = "visible-page") {
    if (!root) return null;
    const images = [...root.querySelectorAll("img")].filter(visible);
    const urls = images.map(img => img.currentSrc || img.src).filter(Boolean);
    const avatar = urls.find(url => /\/avatars\//.test(url)) || "";
    const banner = urls.find(url => /\/banners\//.test(url)) ||
      [...root.querySelectorAll("*")]
        .map(el => getComputedStyle(el).backgroundImage)
        .map(value => (value.match(/url\(["']?(.*?)["']?\)/) || [])[1])
        .find(url => url && /banners|profile/.test(url)) || "";
    const id = avatarId(avatar);
    const username = getName(root);
    if (!id && !avatar && !username) return null;

    const labels = [...root.querySelectorAll("[aria-label],[title]")]
      .map(el => clean(el.getAttribute("aria-label") || el.title)).filter(Boolean);
    const badges = [...new Set(labels.filter(value =>
      /badge|nitro|server booster|hypesquad|early|developer|moderator|staff|partner/i.test(value)
    ))].slice(0, 30);
    const assets = images.map(img => ({
      url: img.currentSrc || img.src,
      alt: clean(img.alt),
      title: clean(img.title),
      className: String(img.className?.baseVal || img.className || "")
    })).filter(item => item.url && !/\/avatars\//.test(item.url)).slice(0, 60);

    const text = clean(root.innerText).slice(0, 5000);
    const activity = text.split(/\n/).map(clean).filter(Boolean)
      .filter(line => /playing|listening|streaming|watching|competing|spotify/i.test(line))
      .slice(0, 12);

    return {
      id, username, displayName: username, avatar, banner,
      badges, assets, activity, bio: text.slice(0, 900),
      source, updatedAt: Date.now()
    };
  }

  function getSelf() {
    const panel = document.querySelector('[class*="panels"] [class*="container"], [class*="panels"]') ||
      document.querySelector('[class*="accountPanel"]');
    if (!panel) return null;
    const avatar = imageUrl(panel.querySelector('[class*="avatar"]') || panel);
    const id = avatarId(avatar);
    const username = getName(panel);
    if (!id && !username && !avatar) return null;
    return { id, username, displayName: username, avatar, source: "self-account-panel", updatedAt: Date.now() };
  }

  function getOpenProfile() {
    const roots = [...document.querySelectorAll(
      '[role="dialog"], [class*="userPopout"], [class*="profilePanel"], [class*="profileModal"]'
    )].filter(visible);
    for (const root of roots.reverse()) {
      const profile = profileFromRoot(root, "opened-profile");
      if (profile) return profile;
    }
    return null;
  }

  function scanUsers() {
    const candidates = new Set();
    document.querySelectorAll('img[src*="/avatars/"], img[src*="cdn.discordapp.com/avatars/"]').forEach(img => {
      if (!visible(img)) return;
      const root = img.closest(
        '[class*="member"], [class*="user"], [class*="container"], [class*="listItem"], [role="listitem"], button, [role="button"]'
      ) || img.parentElement;
      if (root) candidates.add(root);
    });

    const results = [];
    for (const root of candidates) {
      const profile = profileFromRoot(root, "auto-discovery");
      if (!profile?.id || !profile.avatar) continue;
      const token = crypto.randomUUID();
      foundNodes.set(token, root);
      results.push({ ...profile, token });
    }
    return results;
  }

  let scanQueued = false;
  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    setTimeout(() => {
      scanQueued = false;
      const users = scanUsers();
      if (users.length) chrome.runtime.sendMessage({ type: "DISPY_DISCOVERED_USERS", users }).catch(() => {});
    }, 700);
  }

  const observer = new MutationObserver(queueScan);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(queueScan, 900);

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message?.type?.startsWith("DISPY_")) return;
    try {
      if (message.type === "DISPY_PING") {
        sendResponse({ ok: true, href: location.href });
      } else if (message.type === "DISPY_GET_SNAPSHOT") {
        sendResponse({
          ok: true,
          data: { self: getSelf(), openProfile: getOpenProfile(), users: scanUsers(), page: location.href }
        });
      } else if (message.type === "DISPY_SEARCH_USERS") {
        const query = clean(message.query).toLocaleLowerCase();
        const results = scanUsers().filter(user =>
          (user.username || "").toLocaleLowerCase().includes(query)
        ).slice(0, 50);
        sendResponse({ ok: true, results });
      } else if (message.type === "DISPY_OPEN_USER") {
        const root = foundNodes.get(message.token);
        if (!root?.isConnected) {
          sendResponse({ ok: false, error: "Pengguna sudah tidak terlihat. Coba refresh daftar." });
        } else {
          (root.closest("button,[role='button']") || root).click();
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