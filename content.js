(() => {
  if (window.__DISPY_CONTENT_LOADED__) return;
  window.__DISPY_CONTENT_LOADED__ = true;

  const nodeRefs = new Map();
  const clean = v => String(v || "").replace(/\s+/g, " ").trim();
  const visible = el => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
  const getUrl = el => {
    if (!el) return "";
    const img = el.matches?.("img") ? el : el.querySelector?.("img");
    if (img?.currentSrc || img?.src) return img.currentSrc || img.src;
    const bg = getComputedStyle(el).backgroundImage || "";
    return (bg.match(/url\(["']?(.*?)["']?\)/) || [])[1] || "";
  };
  const idFromAvatar = url => (String(url || "").match(/\/avatars\/(\d+)\//) || [])[1] || "";
  const text = (root, selectors) => {
    for (const selector of selectors) {
      const el = root.querySelector(selector);
      const value = clean(el?.textContent);
      if (value && value.length < 120) return value;
    }
    return "";
  };
  const avatarUrl = root => {
    const candidates = [...root.querySelectorAll("img,[style*='background-image']")];
    for (const el of candidates) {
      const url = getUrl(el);
      if (/\/avatars\/\d+\//.test(url)) return url;
    }
    return "";
  };
  function readStatus(root) {
    const statusNode = root.querySelector('[class*="status"][aria-label],[class*="status"] [aria-label],[aria-label*="Online"],[aria-label*="Idle"],[aria-label*="Do Not Disturb"],[aria-label*="Offline"]');
    const label = clean(statusNode?.getAttribute("aria-label") || statusNode?.title || "");
    const match = label.match(/online|idle|dnd|do not disturb|offline|invisible|streaming/i);
    if (match) {
      const v = match[0].toLowerCase();
      return v === "dnd" || v === "do not disturb" ? "Do Not Disturb" : v[0].toUpperCase() + v.slice(1);
    }
    const dot = root.querySelector('[class*="status"]');
    if (dot) {
      const cls = String(dot.className?.baseVal || dot.className || "").toLowerCase();
      for (const [key, value] of [["online","Online"],["idle","Idle"],["dnd","Do Not Disturb"],["offline","Offline"]]) {
        if (cls.includes(key)) return value;
      }
    }
    return "Not detected";
  }
  function readAssetNodes(root, kind) {
    const selectors = {
      badges: '[class*="badge"] img,[class*="Badge"] img,[aria-label*="badge" i] img,[class*="profileBadge"]',
      decorations: '[class*="avatarDecoration"],[class*="avatar-decoration"],[class*="decoration"] img',
      effects: '[class*="profileEffect"],[class*="profile-effect"],[class*="effect"] img',
      frames: '[class*="avatarFrame"],[class*="avatar-frame"],[class*="frame"] img',
      wishlist: '[class*="wishlist"] img,[class*="Wishlist"] img'
    };
    const result = [];
    for (const el of root.querySelectorAll(selectors[kind])) {
      const url = getUrl(el);
      if (!url || /\/avatars\//.test(url)) continue;
      const name = clean(el.getAttribute("aria-label") || el.getAttribute("alt") || el.getAttribute("title") ||
        el.parentElement?.getAttribute("aria-label") || el.parentElement?.getAttribute("title")) || kind.slice(0,-1);
      if (!result.some(item => item.url === url)) result.push({name,url,kind});
    }
    return result;
  }
  function readProfile(root, source) {
    if (!root) return null;
    const avatar = avatarUrl(root);
    const id = idFromAvatar(avatar);
    const displayName = text(root, [
      '[class*="nameTag"] [class*="displayName"]',
      '[class*="userProfile"] [class*="displayName"]',
      '[class*="profile"] [class*="displayName"]',
      '[class*="nameAndDecorators"] [class*="username"]',
      '[class*="header"] [class*="username"]'
    ]);
    const username = text(root, [
      '[class*="nameTag"] [class*="username"]',
      '[class*="userProfile"] [class*="username"]',
      '[class*="profile"] [class*="username"]',
      '[class*="userTag"]'
    ]);
    if (!id && !displayName && !username) return null;

    const bannerEl = root.querySelector('[class*="banner"]');
    const banner = bannerEl ? getUrl(bannerEl) : "";
    const bannerStyle = bannerEl ? getComputedStyle(bannerEl) : null;
    const profileSurface = root.querySelector('[class*="userProfile"],[class*="profilePanel"],[class*="userPopout"]') || root;
    const surfaceStyle = getComputedStyle(profileSurface);
    const bannerColor = bannerStyle?.backgroundColor && bannerStyle.backgroundColor !== "rgba(0, 0, 0, 0)"
      ? bannerStyle.backgroundColor
      : surfaceStyle.getPropertyValue("--profile-gradient-primary").trim() ||
        surfaceStyle.getPropertyValue("--profile-gradient-secondary").trim() ||
        surfaceStyle.getPropertyValue("--profile-gradient-overlay").trim() ||
        surfaceStyle.backgroundColor || "Not detected";
    const nameEl = root.querySelector('[class*="displayName"],[class*="nameTag"]');
    const nameStyle = nameEl ? getComputedStyle(nameEl) : null;
    const labels = [...root.querySelectorAll("[aria-label],[title]")].map(el =>
      clean(el.getAttribute("aria-label") || el.title)).filter(Boolean);

    const badgeAssets = readAssetNodes(root,"badges");
    const decorationAssets = readAssetNodes(root,"decorations");
    const effectAssets = readAssetNodes(root,"effects");
    const frameAssets = readAssetNodes(root,"frames");
    const wishlistAssets = readAssetNodes(root,"wishlist");

    const bio = clean(root.querySelector('[class*="userBio"],[class*="aboutMe"],[class*="bio"]')?.innerText);
    const customStatus = clean(root.querySelector('[class*="customStatus"],[class*="custom-status"]')?.innerText);
    const activityCards = [...root.querySelectorAll('[class*="activityUserPopout"],[class*="activityPanel"],[class*="activity"]')]
      .filter(el => el.querySelector('[class*="name"],[class*="header"]'))
      .slice(0,4).map(el => ({
        name: text(el,['[class*="name"]','[class*="header"]']),
        details: text(el,['[class*="details"]']),
        state: text(el,['[class*="state"]']),
        image: getUrl(el.querySelector('img,[class*="assets"]'))
      })).filter(item => item.name || item.details || item.state);

    const nitroBadge = badgeAssets.some(item => /nitro/i.test(item.name)) ||
      labels.some(label => /nitro/i.test(label));
    const nameColor = nameStyle?.color || "Not detected";
    const nameGradient = nameStyle?.backgroundImage && nameStyle.backgroundImage !== "none"
      ? nameStyle.backgroundImage : "Not detected";
    const themeColor = surfaceStyle.getPropertyValue("--profile-gradient-primary").trim() ||
      surfaceStyle.getPropertyValue("--profile-gradient-secondary").trim() || "Not detected";

    return {
      id,displayName:displayName || username || "Unknown user",
      username:username || "Not detected",avatar,banner,bannerColor,
      status:readStatus(root),
      privacy:labels.some(v=>/private profile/i.test(v))?"Private":"Not indicated",
      nitro:nitroBadge?"Detected":"Not confirmed",
      badges:badgeAssets,decorations:decorationAssets,effects:effectAssets,frames:frameAssets,wishlist:wishlistAssets,
      bio:bio || "Not detected",customStatus:customStatus || "Not detected",
      activity:activityCards,
      nameStyle:{font:nameStyle?.fontFamily||"Not detected",color:nameColor,gradient:nameGradient},
      backgroundColor:themeColor !== "Not detected" ? themeColor : surfaceStyle.backgroundColor,
      source,updatedAt:Date.now()
    };
  }

  function selfPanel() {
    return document.querySelector('[class*="panels"] [class*="container"],[class*="panels"]');
  }
  function readSelf() {
    const panel = selfPanel();
    if (!panel) return null;
    const avatar = avatarUrl(panel);
    const id = idFromAvatar(avatar);
    const displayName = text(panel,['[class*="nameTag"] [class*="username"]','[class*="nameTag"]']);
    return id ? {id,avatar,displayName,username:displayName,source:"self-account-panel",updatedAt:Date.now()} : null;
  }
  function profileRoots() {
    return [...document.querySelectorAll('[role="dialog"],[class*="userPopoutOuter"],[class*="userProfileModal"],[class*="userProfileInner"],[class*="profilePanel"]')].filter(visible);
  }
  function readOpenProfile() {
    const roots = profileRoots().reverse();
    for (const root of roots) {
      const profile = readProfile(root,"opened-profile");
      if (profile?.id) return profile;
    }
    return null;
  }
  function scanVisibleUsers() {
    const output = [];
    const seen = new Set();
    for (const img of document.querySelectorAll('img[src*="/avatars/"]')) {
      if (!visible(img)) continue;
      const avatar = img.currentSrc || img.src;
      const id = idFromAvatar(avatar);
      if (!id || seen.has(id)) continue;
      let root = img;
      for (let step=0;step<7 && root.parentElement;step++) {
        root = root.parentElement;
        const count = root.querySelectorAll('img[src*="/avatars/"]').length;
        const content = clean(root.innerText);
        if (count === 1 && content.length > 0 && content.length < 160) break;
      }
      const profile = readProfile(root,"auto-discovery");
      if (!profile) continue;
      profile.id = id;
      profile.avatar = avatar;
      if (!profile.displayName || profile.displayName === "Unknown user") {
        profile.displayName = clean(root.innerText).split("\n")[0].slice(0,60) || "Unknown user";
      }
      const token = crypto.randomUUID();
      nodeRefs.set(token,root);
      output.push({...profile,token});
      seen.add(id);
    }
    return output;
  }
  let scanTimer;
  function scanAndPublish() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      const users = scanVisibleUsers();
      if (users.length) chrome.runtime.sendMessage({type:"DISPY_DISCOVERED_USERS",users}).catch(()=>{});
    },250);
  }
  const observer = new MutationObserver(scanAndPublish);
  observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["src","class","aria-label","style"]});
  window.addEventListener("scroll",scanAndPublish,true);
  setInterval(scanAndPublish,4000);
  setTimeout(scanAndPublish,700);

  chrome.runtime.onMessage.addListener((message,sender,reply) => {
    if (!message?.type?.startsWith("DISPY_")) return;
    try {
      if (message.type === "DISPY_PING") reply({ok:true});
      else if (message.type === "DISPY_GET_SNAPSHOT") {
        reply({ok:true,data:{self:readSelf(),openProfile:readOpenProfile(),users:scanVisibleUsers(),page:location.href}});
      } else if (message.type === "DISPY_OPEN_USER") {
        const target = nodeRefs.get(message.token);
        if (!target?.isConnected) reply({ok:false,error:"User card is no longer in the visible list."});
        else {(target.closest("button,[role='button']") || target).click();reply({ok:true});}
      } else if (message.type === "DISPY_OPEN_SELF") {
        const panel = selfPanel();
        const avatar = panel?.querySelector('[class*="avatar"],button');
        if (!avatar) reply({ok:false,error:"Could not locate your account button in Discord."});
        else {avatar.click();reply({ok:true});}
      } else reply({ok:false,error:"Unknown command"});
    } catch(error) { reply({ok:false,error:error.message}); }
    return true;
  });
})();