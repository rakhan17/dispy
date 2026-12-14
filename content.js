(() => {
  if (window.__DISPY_CONTENT_LOADED__) return;
  window.__DISPY_CONTENT_LOADED__ = true;

  const foundNodes = new Map();
  const visible = el => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
  const clean = value => String(value || "").replace(/\\s+/g, " ").trim();
  const avatarId = url => (String(url || "").match(/\\/avatars\\/(\\d+)\\//) || [])[1] || "";
  const media = el => {
    if (!el) return "";
    const img = el.matches?.("img") ? el : el.querySelector?.("img");
    if (img?.currentSrc || img?.src) return img.currentSrc || img.src;
    const bg = getComputedStyle(el).backgroundImage;
    return (bg.match(/url\(["']?(.*?)["']?\)/) || [])[1] || "";
  };
  const getName = root => {
    const selectors = ['[class*="username"]','[class*="displayName"]','[class*="nameTag"]','[class*="memberName"]','[class*="headerText"]'];
    for (const selector of selectors) {
      const el = root.querySelector(selector);
      const value = clean(el?.textContent);
      if (value && value.length < 100) return value.split(" · ")[0];
    }
    const label = root.getAttribute?.("aria-label") || root.getAttribute?.("data-username");
    if (label && label.length < 100) return clean(label);
    return "";
  };
  const profileFromRoot = (root, source="visible-page") => {
    if (!root) return null;
    const images = [...root.querySelectorAll("img")].filter(visible);
    const urls = images.map(i => i.currentSrc || i.src).filter(Boolean);
    const avatar = urls.find(u => /\\/avatars\\//.test(u)) || "";
    const banner = urls.find(u => /\\/banners\\//.test(u)) ||
      [...root.querySelectorAll("*")].map(el => getComputedStyle(el).backgroundImage).map(v => (v.match(/url\(["']?(.*?)["']?\)/)||[])[1]).find(u => u && /banners|profile/.test(u)) || "";
    const id = avatarId(avatar);
    const name = getName(root);
    if (!id && !avatar && !name) return null;
    const labels = [...root.querySelectorAll("[aria-label],[title]")].map(el => clean(el.getAttribute("aria-label") || el.title)).filter(Boolean);
    const badges = [...new Set(labels.filter(v => /badge|nitro|server booster|hypesquad|early|developer|moderator|staff|partner/i.test(v)))].slice(0,30);
    const assets = [...root.querySelectorAll("img")].map(img => ({
      url: img.currentSrc || img.src,
      alt: clean(img.alt),
      title: clean(img.title),
      className: String(img.className?.baseVal || img.className || "")
    })).filter(x => x.url && !/avatars\\//.test(x.url)).slice(0,60);
    const text = clean(root.innerText).slice(0,5000);
    const activityLines = text.split(/\\n/).map(clean).filter(Boolean).filter(line => /playing|listening|streaming|watching|competing|playing a game|spotify/i.test(line)).slice(0,12);
    return {
      id, username: name, displayName: name, avatar, banner, badges, assets,
      activity: activityLines, bio: text.slice(0,900), source,
      updatedAt: Date.now()
    };
  };

  const selfPanel = () => document.querySelector('[class*="panels"] [class*="container"],[class*="panels"]') ||
    document.querySelector('[class*="accountPanel"]');
  const getSelf = () => {
    const panel = selfPanel();
    if (!panel) return null;
    const avatar = media(panel.querySelector('[class*="avatar"]') || panel);
    const id = avatarId(avatar);
    const name = getName(panel);
    if (!id && !name && !avatar) return null;
    return {id, username:name, displayName:name, avatar, source:"self-account-panel", updatedAt:Date.now()};
  };
  const getOpenProfile = () => {
    const roots = [...document.querySelectorAll('[role="dialog"],[class*="userPopout"],[class*="profilePanel"],[class*="profileModal"]')].filter(visible);
    for (const root of roots.reverse()) {
      const user = profileFromRoot(root, "opened-profile");
      if (user) return user;
    }
    return null;
  };

  const scanUsers = () => {
    const candidates = new Set();
    document.querySelectorAll('img[src*="/avatars/"],img[src*="cdn.discordapp.com/avatars/"]').forEach(img => {
      if (!visible(img)) return;
      const root = img.closest('[class*="member"],[class*="user"],[class*="container"],[class*="listItem"],[role="listitem"],button,[role="button"]') || img.parentElement;
      if (root) candidates.add(root);
    });
    const results = [];
    for (const root of candidates) {
      const user = profileFromRoot(root, "auto-discovery");
      if (!user?.id || !user.avatar) continue;
      const token = crypto.randomUUID();
      foundNodes.set(token, root);
      results.push({...user, token});
    }
    return results;
  };

  let scanQueued = false;
  const queueScan = () => {
    if (scanQueued) return;
    scanQueued = true;
    setTimeout(() => {
      scanQueued = false;
      const users = scanUsers();
      if (users.length) chrome.runtime.sendMessage({type:"DISPY_DISCOVERED_USERS", users}).catch(()=>{});
    }, 500);
  };
  const observer = new MutationObserver(queueScan);
  observer.observe(document.documentElement, {childList:true,subtree:true});
  setTimeout(queueScan, 800);

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message?.type?.startsWith("DISPY_")) return;
    try {
      if (message.type === "DISPY_PING") sendResponse({ok:true});
      else if (message.type === "DISPY_GET_SNAPSHOT") sendResponse({ok:true,data:{self:getSelf(),openProfile:getOpenProfile(),users:scanUsers(),page:location.href}});
      else if (message.type === "DISPY_SEARCH_USERS") {
        const q=clean(message.query).toLocaleLowerCase();
        const results=scanUsers().filter(u=>(u.username||"").toLocaleLowerCase().includes(q)).slice(0,50);
        sendResponse({ok:true,results});
      } else if (message.type === "DISPY_OPEN_USER") {
        const root=foundNodes.get(message.token);
        if (!root?.isConnected) sendResponse({ok:false,error:"Pengguna sudah tidak terlihat. Coba refresh daftar."});
        else {
          (root.closest("button,[role='button']")||root).click();
          sendResponse({ok:true});
        }
      } else sendResponse({ok:false,error:"Perintah tidak dikenal."});
    } catch(error) { sendResponse({ok:false,error:error.message}); }
    return true;
  });
})();