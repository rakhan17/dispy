(() => {
  if (window.__DISPY_CONTENT_LOADED__) return;
  window.__DISPY_CONTENT_LOADED__ = true;
  const nodes = new Map();
  const clean = v => String(v || "").replace(/\s+/g, " ").trim();
  const visible = el => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
  const avatarId = url => (String(url || "").match(/\/avatars\/(\d+)\//) || [])[1] || "";
  const urlOf = el => {
    if (!el) return "";
    const img = el.matches?.("img") ? el : el.querySelector?.("img");
    if (img?.currentSrc || img?.src) return img.currentSrc || img.src;
    return (getComputedStyle(el).backgroundImage.match(/url\(["']?(.*?)["']?\)/) || [])[1] || "";
  };
  const pickText = (root, selectors) => {
    for (const s of selectors) {
      const t = clean(root.querySelector(s)?.textContent);
      if (t && t.length < 100) return t;
    }
    return "";
  };
  const nameOf = root => pickText(root, ['[class*="username"]','[class*="displayName"]','[class*="nameTag"]','[class*="memberName"]','[class*="headerText"]']);
  function statusOf(root) {
    for (const el of root.querySelectorAll("[aria-label],[title],[class*='status']")) {
      const v = clean(el.getAttribute("aria-label") || el.title);
      const m = v.match(/\b(online|idle|dnd|do not disturb|offline|invisible|streaming)\b/i);
      if (m) return ({online:"Online",idle:"Idle",dnd:"Do Not Disturb","do not disturb":"Do Not Disturb",offline:"Offline",invisible:"Invisible",streaming:"Streaming"})[m[1].toLowerCase()];
    }
    return "Not detected";
  }
  function parseProfile(root, source) {
    if (!root) return null;
    const imgs = [...root.querySelectorAll("img")].filter(visible);
    const urls = imgs.map(i => i.currentSrc || i.src).filter(Boolean);
    const avatar = urls.find(u => /\/avatars\//.test(u)) || "";
    const id = avatarId(avatar);
    const username = nameOf(root);
    if (!id && !username) return null;
    const bannerEl = root.querySelector('[class*="banner"]');
    const banner = bannerEl ? urlOf(bannerEl) : "";
    const bannerColor = bannerEl ? getComputedStyle(bannerEl).backgroundColor : "Not detected";
    const nameEl = root.querySelector('[class*="nameTag"],[class*="displayName"],[class*="username"]');
    const nameStyle = nameEl ? getComputedStyle(nameEl) : null;
    const profileBg = root.querySelector('[class*="profile"],[class*="userPopout"]');
    const labels = [...root.querySelectorAll("[aria-label],[title]")].map(e => clean(e.getAttribute("aria-label") || e.title)).filter(Boolean);
    const badges = [...new Set(labels.filter(v => /badge|nitro|booster|hypesquad|early|developer|moderator|staff|partner/i.test(v)))];
    const bioEl = root.querySelector('[class*="userBio"],[class*="bio"],[class*="aboutMe"]');
    const activityEl = root.querySelector('[class*="activity"]');
    const activity = [];
    if (activityEl) activity.push({
      name: pickText(activityEl,['[class*="name"]','[class*="header"]']),
      details: pickText(activityEl,['[class*="details"]']),
      state: pickText(activityEl,['[class*="state"]']),
      icon: urlOf(activityEl)
    });
    const items = {effects:[],decorations:[],frames:[],badges:[]};
    for (const img of imgs) {
      const hint = clean((img.alt||"")+" "+(img.title||"")+" "+String(img.className||"")+" "+(img.parentElement?.getAttribute("aria-label")||"")).toLowerCase();
      const item = {name:clean(img.alt||img.title)||"Profile item",url:img.currentSrc||img.src};
      if (/effect/.test(hint)) items.effects.push(item);
      else if (/decoration/.test(hint)) items.decorations.push(item);
      else if (/frame/.test(hint)) items.frames.push(item);
      else if (/badge|nitro|booster|hypesquad|developer|staff|partner/.test(hint)) items.badges.push(item);
    }
    const heads=[...root.querySelectorAll("h1,h2,h3,[class*='sectionTitle']")];
    const wishlistHead=heads.find(e=>/wishlist/i.test(clean(e.textContent)));
    const wishlist=wishlistHead?[...wishlistHead.parentElement.querySelectorAll("img")].map(i=>({name:clean(i.alt||i.title),url:i.currentSrc||i.src})).filter(i=>i.url):[];
    return {
      id,username,displayName:username,avatar,banner,bannerColor,
      status:statusOf(root),
      private:labels.some(v=>/private profile/i.test(v))?"Private":"Not indicated",
      nitro:labels.some(v=>/nitro/i.test(v))||/nitro/i.test(clean(root.innerText))?"Detected":"Not detected",
      badges,bio:clean(bioEl?.innerText)||"Not detected",
      customStatus:clean(root.querySelector('[class*="customStatus"]')?.innerText)||"Not detected",
      activity,profileItems:items,wishlist,
      nameStyle:{font:nameStyle?.fontFamily||"Not detected",color:nameStyle?.color||"Not detected",gradient:nameStyle?.backgroundImage||"none"},
      backgroundColor:profileBg?getComputedStyle(profileBg).backgroundColor:"Not detected",
      source,updatedAt:Date.now()
    };
  }
  function getSelf() {
    const panel=document.querySelector('[class*="panels"] [class*="container"],[class*="panels"],[class*="accountPanel"]');
    if(!panel)return null;
    const avatar=urlOf(panel.querySelector('[class*="avatar"]')||panel);
    const id=avatarId(avatar),username=nameOf(panel);
    return id||username?{id,username,displayName:username,avatar,status:statusOf(panel),source:"self-account-panel",updatedAt:Date.now()}:null;
  }
  function getOpenProfile() {
    const roots=[...document.querySelectorAll('[role="dialog"],[class*="userPopout"],[class*="profilePanel"],[class*="profileModal"]')].filter(visible);
    for(const root of roots.reverse()){const p=parseProfile(root,"opened-profile");if(p)return p;}
    return null;
  }
  function scanUsers() {
    const out=[],seen=new Set();
    for(const img of document.querySelectorAll('img[src*="/avatars/"]')) {
      if(!visible(img))continue;
      let root=img;
      for(let i=0;i<7&&root.parentElement;i++){
        root=root.parentElement;
        if(root.querySelector('img[src*="/avatars/"]')&&clean(root.innerText).length>0&&clean(root.innerText).length<350)break;
      }
      const avatar=img.currentSrc||img.src,id=avatarId(avatar);
      if(!id||seen.has(id))continue;
      seen.add(id);
      const p=parseProfile(root,"auto-discovery");
      if(!p)continue;
      p.id=id;p.avatar=avatar;
      const token=crypto.randomUUID();nodes.set(token,root);out.push({...p,token});
    }
    return out;
  }
  let scanTimer;
  function scanAndSend(){
    clearTimeout(scanTimer);
    scanTimer=setTimeout(()=>{const users=scanUsers();if(users.length)chrome.runtime.sendMessage({type:"DISPY_DISCOVERED_USERS",users}).catch(()=>{});},350);
  }
  new MutationObserver(scanAndSend).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["src","class","aria-label"]});
  window.addEventListener("scroll",scanAndSend,true);
  setInterval(scanAndSend,5000);
  setTimeout(scanAndSend,800);
  chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(!m?.type?.startsWith("DISPY_"))return;
    try {
      if(m.type==="DISPY_PING")reply({ok:true});
      else if(m.type==="DISPY_GET_SNAPSHOT")reply({ok:true,data:{self:getSelf(),openProfile:getOpenProfile(),users:scanUsers(),page:location.href}});
      else if(m.type==="DISPY_OPEN_USER"){
        const root=nodes.get(m.token);
        if(!root?.isConnected)reply({ok:false,error:"Profil tidak lagi terlihat. Buka profilnya langsung di Discord."});
        else{(root.closest("button,[role='button']")||root).click();reply({ok:true});}
      } else reply({ok:false,error:"Unknown command"});
    } catch(e){reply({ok:false,error:e.message});}
    return true;
  });
})();