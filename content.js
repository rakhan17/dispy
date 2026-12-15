(() => {
  if (window.__DISPY_CONTENT_LOADED__) return;
  window.__DISPY_CONTENT_LOADED__ = true;

  const clean = value => String(value || "").replace(/\s+/g, " ").trim();
  const visible = el => !!(el && (el.getClientRects().length || el.offsetWidth || el.offsetHeight));
  const safeUrl = value => {
    try {
      const url = new URL(value, location.href);
      return /^https?:$/.test(url.protocol) ? url.href : "";
    } catch { return ""; }
  };
  const mediaUrl = el => {
    if (!el) return "";
    if (el.matches?.("img,video,source")) {
      const url = el.currentSrc || el.src || el.getAttribute("src");
      if (url) return safeUrl(url);
    }
    const bg = getComputedStyle(el).backgroundImage || "";
    const match = bg.match(/url\(["']?(.*?)["']?\)/);
    return match ? safeUrl(match[1]) : "";
  };
  const originalCdnUrl = value => {
    const url = safeUrl(value);
    if (!url) return "";
    try {
      const parsed = new URL(url);
      if (/discordapp\.(com|net)$/.test(parsed.hostname) || parsed.hostname.endsWith(".discordapp.com") || parsed.hostname.endsWith(".discordapp.net")) {
        const hash = parsed.pathname.split("/").pop() || "";
        if (/\/avatars\/|\/banners\//.test(parsed.pathname) && /^a_/.test(hash) && !/\.gif$/i.test(hash)) parsed.pathname = parsed.pathname.replace(/\.(webp|png|jpe?g)$/i, ".gif");
        parsed.searchParams.set("size", "4096");
        return parsed.href;
      }
    } catch {}
    return url;
  };
  const idFromAvatar = url => (String(url || "").match(/\/avatars\/(\d+)\//) || [])[1] || "";
  const first = (root, selectors) => {
    for (const selector of selectors) {
      const el = root.querySelector(selector);
      if (el && visible(el)) return el;
    }
    return null;
  };
  const readText = (root, selectors, limit=180) => {
    const el = first(root, selectors);
    const value = clean(el?.innerText || el?.textContent);
    return value && value.length <= limit ? value : "";
  };
  const urlsIn = root => [...root.querySelectorAll("img,video,source,[style*='background-image']")]
    .map(el => mediaUrl(el)).filter(Boolean);
  const avatarUrl = root => {
    const candidates = [...root.querySelectorAll("img,[style*='background-image']")];
    for (const el of candidates) {
      const url = mediaUrl(el);
      if (/\/avatars\/\d+\//.test(url)) return originalCdnUrl(url);
    }
    return "";
  };
  const labelsIn = root => [...root.querySelectorAll("[aria-label],[title]")]
    .map(el => clean(el.getAttribute("aria-label") || el.title)).filter(Boolean);
  function readPresence(root) {
    const labels = labelsIn(root);
    const statusText = labels.find(v => /\b(online|idle|offline|do not disturb|dnd|invisible)\b/i.test(v));
    if (statusText) {
      const v = statusText.match(/online|idle|offline|do not disturb|dnd|invisible/i)?.[0] || "";
      if (/dnd|do not disturb/i.test(v)) return "Do Not Disturb";
      return v.charAt(0).toUpperCase()+v.slice(1).toLowerCase();
    }
    const statusNode = root.querySelector('[class*="status"][class*="online"],[class*="status"][class*="idle"],[class*="status"][class*="dnd"],[class*="status"][class*="offline"]');
    const cls = String(statusNode?.className?.baseVal || statusNode?.className || "").toLowerCase();
    if (cls.includes("dnd")) return "Do Not Disturb";
    for (const value of ["online","idle","offline"]) if (cls.includes(value)) return value[0].toUpperCase()+value.slice(1);
    return "Unknown";
  }
  function getProfileRoot() {
    const candidates = [...document.querySelectorAll(
      '[role="dialog"],[class*="userPopout"],[class*="userProfile"],[class*="profilePanel"],[class*="profileModal"]'
    )].filter(visible);
    return candidates.sort((a,b) => b.querySelectorAll("img").length-a.querySelectorAll("img").length)[0] || null;
  }
  function getBanner(root) {
    const direct = first(root, [
      'img[src*="/banners/"]','[class*="banner"] img',
      '[class*="banner"] video','[class*="banner"]'
    ]);
    if (!direct) return {url:"",element:null};
    const url = mediaUrl(direct) || originalCdnUrl(direct.querySelector?.("img")?.currentSrc || "");
    return {url:originalCdnUrl(url),element:direct};
  }
  function colorHex(value) {
    if (!value || value === "transparent") return "";
    const m = value.match(/rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i);
    if (m) return "#"+[m[1],m[2],m[3]].map(v=>Math.max(0,Math.min(255,Math.round(+v))).toString(16).padStart(2,"0")).join("").toUpperCase();
    if (/^#[0-9a-f]{3,8}$/i.test(value)) return value.toUpperCase();
    const probe=document.createElement("span");
    probe.style.color=value;
    if(probe.style.color){
      document.documentElement.appendChild(probe);
      const normalized=getComputedStyle(probe).color;
      probe.remove();
      if(normalized&&normalized!==value)return colorHex(normalized);
    }
    return "";
  }
  function styleColor(el) {
    if (!el) return "";
    const s=getComputedStyle(el);
    return colorHex(s.backgroundColor) || colorHex(s.color) || "";
  }
  function findProfileSurface(root) {
    return first(root,['[class*="userProfileInner"]','[class*="userPopoutOuter"]','[class*="userProfile"]','[class*="profilePanel"]']) || root;
  }
  function assetList(root, kind) {
    const selectors = {
      badges: '[class*="badgeList"] img,[class*="profileBadges"] img,[class*="badgeIcon"],[aria-label*="badge" i] img',
      decorations: '[class*="avatarDecoration"] img,[class*="avatarDecoration"]',
      effects: '[class*="profileEffect"] img,[class*="profileEffect"]',
      frames: '[class*="avatarFrame"] img,[class*="avatarFrame"]',
      nameplates: '[class*="nameplate"] img,[class*="nameplate"]',
      wishlist: '[class*="wishlist"] img,[class*="Wishlist"] img'
    };
    const result=[], seen=new Set();
    for (const el of root.querySelectorAll(selectors[kind])) {
      if (!visible(el)) continue;
      const url=originalCdnUrl(mediaUrl(el) || mediaUrl(el.querySelector?.("img")));
      if (!url || /\/avatars\/\d+\//.test(url)) continue;
      const label=clean(el.getAttribute("aria-label")||el.getAttribute("alt")||el.getAttribute("title")||
        el.parentElement?.getAttribute("aria-label")||el.parentElement?.getAttribute("title"));
      const parent=el.closest('[class*="avatarDecoration"],[class*="profileEffect"],[class*="avatarFrame"],[class*="nameplate"]')||el;
      const group=kind==="decorations" ? parent : el;
      const groupUrls=kind==="decorations" ? urlsIn(group).filter(u=>!u.includes("/avatars/")) : [url];
      const uniqueUrls=[...new Set(groupUrls.length?groupUrls:[url])];
      const key=uniqueUrls.sort().join("|");
      if(seen.has(key)) continue;
      seen.add(key);
      result.push({name:label||({badges:"Badge",decorations:"Avatar decoration",effects:"Profile effect",frames:"Avatar frame",nameplates:"Nameplate",wishlist:"Wishlist item"}[kind]),url:uniqueUrls[0],urls:uniqueUrls,kind});
    }
    return result;
  }
  function readActivities(root) {
    const nodes=[...root.querySelectorAll('[class*="activityUserPopout"],[class*="activityPanel"],[class*="activity"]')].filter(visible);
    const out=[],seen=new Set();
    for(const el of nodes){
      const name=readText(el,['[class*="name"]','[class*="header"]','[class*="title"]'],100);
      const details=readText(el,['[class*="details"]'],180);
      const state=readText(el,['[class*="state"]'],180);
      const type=clean(el.getAttribute("aria-label")||"");
      const image=originalCdnUrl(mediaUrl(el.querySelector("img,[class*='assets']")));
      if(!name&&!details&&!state) continue;
      const key=[name,details,state].join("|");if(seen.has(key))continue;seen.add(key);
      out.push({type:type||"Activity",name:name||type||"Activity",details,state,image});
    }
    return out.slice(0,12);
  }
  function readProfile(root, source) {
    if(!root) return null;
    const avatar=avatarUrl(root),id=idFromAvatar(avatar);
    const displayName=readText(root,[
      '[class*="nameTag"] [class*="displayName"]',
      '[class*="userProfile"] [class*="displayName"]',
      '[class*="nameAndDecorators"] [class*="username"]',
      '[class*="profile"] [class*="displayName"]'
    ],80);
    const username=readText(root,[
      '[class*="nameTag"] [class*="username"]',
      '[class*="userProfile"] [class*="username"]',
      '[class*="userTag"]'
    ],80);
    if(!id&&!displayName&&!username)return null;

    const bannerData=getBanner(root);
    const surface=findProfileSurface(root);
    const surfaceStyle=getComputedStyle(surface);
    const bannerStyle=bannerData.element?getComputedStyle(bannerData.element):null;
    const vars=["--profile-gradient-primary","--profile-gradient-secondary","--profile-gradient-overlay","--profile-gradient-button"];
    const cssColors=vars.map(v=>surfaceStyle.getPropertyValue(v).trim()).filter(Boolean);
    const bannerColor=colorHex(bannerStyle?.backgroundColor)||cssColors.map(colorHex).find(Boolean)||styleColor(surface)||"#202127";
    const nameEl=first(root,['[class*="displayName"]','[class*="nameTag"]']);
    const nameStyle=nameEl?getComputedStyle(nameEl):null;
    const labels=labelsIn(root);
    const badges=assetList(root,"badges");
    const decorations=assetList(root,"decorations");
    const effects=assetList(root,"effects");
    const frames=assetList(root,"frames");
    const nameplates=assetList(root,"nameplates");
    const wishlist=assetList(root,"wishlist");
    const bio=readText(root,['[class*="userBio"]','[class*="aboutMe"]','[class*="bio"]'],1200);
    const customStatus=readText(root,['[class*="customStatus"]','[class*="custom-status"]'],240);
    const nameColor=colorHex(nameStyle?.color)||"";
    const bgColor=cssColors.map(colorHex).find(Boolean)||colorHex(surfaceStyle.backgroundColor)||"#202127";
    const nitroVisible=badges.some(b=>/nitro/i.test(b.name))||labels.some(v=>/nitro/i.test(v));
    const actionLabels=[...root.querySelectorAll("button,[role=button]")].filter(visible).map(el=>clean(el.innerText||el.getAttribute("aria-label")));
    const friendStatus=actionLabels.some(v=>/remove friend|unfriend/i.test(v))?"Friends":actionLabels.some(v=>/accept friend request/i.test(v))?"Incoming request":actionLabels.some(v=>/pending|cancel friend request/i.test(v))?"Request pending":actionLabels.some(v=>/add friend|send friend request/i.test(v))?"Not friends":"Not exposed";
    const tagNode=first(root,['[class*="guildTag"]','[class*="serverTag"]','[class*="clanTag"]']);
    const serverTag=tagNode?{
      name:clean(tagNode.innerText||tagNode.getAttribute("aria-label")),
      icon:originalCdnUrl(mediaUrl(tagNode)),
      serverName:clean(tagNode.getAttribute("aria-label")||tagNode.title||"")
    }:null;
    return {
      id,displayName:displayName||"Unknown user",username:username||"",
      avatar,banner:bannerData.url,bannerColor,
      status:readPresence(root),friendStatus,
      privacy:labels.some(v=>/private profile/i.test(v))?"Private":"Not exposed by Discord UI",
      nitro:nitroVisible?"Visible":"Not exposed by Discord UI",
      badges,decorations,effects,frames,nameplates,wishlist,
      bio:bio||"",customStatus:customStatus||"",
      activity:readActivities(root),
      nameStyle:{
        font:nameStyle?.fontFamily||"",
        color:nameColor,
        effect:clean(nameEl?.getAttribute("data-text-variant")||nameEl?.getAttribute("class")||""),
        gradient:nameStyle?.backgroundImage&&nameStyle.backgroundImage!=="none"?nameStyle.backgroundImage:""
      },
      backgroundColor:bgColor,serverTag,
      source,updatedAt:Date.now()
    };
  }
  function readSelfPanel(){
    const panel=document.querySelector('[class*="panels"]');
    if(!panel)return null;
    const avatar=avatarUrl(panel),id=idFromAvatar(avatar);
    if(!id)return null;
    const accountName=readText(panel,['[class*="nameTag"]','[class*="title"]'],100);
    return {id,avatar,displayName:accountName||"My account",username:"",source:"self-account-panel",updatedAt:Date.now()};
  }
  function visibleUsers(){
    const result=[],seen=new Set();
    const ownId=readSelfPanel()?.id||"";
    for(const img of document.querySelectorAll('img[src*="/avatars/"]')){
      if(!visible(img))continue;
      const avatar=originalCdnUrl(img.currentSrc||img.src),id=idFromAvatar(avatar);
      if(!id||id===ownId||seen.has(id))continue;
      let node=img;
      for(let i=0;i<8&&node.parentElement;i++){
        node=node.parentElement;
        const count=node.querySelectorAll('img[src*="/avatars/"]').length;
        const text=clean(node.innerText);
        if(count===1&&text&&text.length<150)break;
      }
      const raw=clean(node.innerText).split("\n").filter(Boolean);
      const name=raw.find(v=>v.length<70&&!/^(online|offline|idle|do not disturb)$/i.test(v))||"Unknown user";
      const status=readPresence(node);
      const user={id,avatar,displayName:name,username:"",status,source:"auto-discovery",updatedAt:Date.now()};
      if(!/^\d{17,20}$/.test(name)&&name!=="Unknown user"&&!/\/help|discord\.gg|https?:\/\//i.test(name))result.push(user);
      seen.add(id);
    }
    return result;
  }
  function visibleFriends(){
    const candidates=[...document.querySelectorAll('[class*="peopleList"],[class*="friendsTable"],[aria-label*="Friends"]')].filter(visible);
    if(!candidates.length)return [];
    return visibleUsersFrom(candidates[0]);
  }
  function visibleUsersFrom(root){
    const out=[],seen=new Set();
    for(const img of root.querySelectorAll('img[src*="/avatars/"]')){
      if(!visible(img))continue;
      const avatar=originalCdnUrl(img.currentSrc||img.src),id=idFromAvatar(avatar);
      if(!id||seen.has(id))continue;
      let card=img;for(let i=0;i<7&&card.parentElement;i++){card=card.parentElement;if(card.querySelectorAll('img[src*="/avatars/"]').length===1&&clean(card.innerText).length<180)break;}
      const lines=clean(card.innerText).split("\n").filter(Boolean);
      const displayName=lines.find(v=>v.length<70&&!/^(online|offline|idle|do not disturb)$/i.test(v)&&!/^\d{17,20}$/.test(v))||"Unknown user";
      if(displayName!=="Unknown user")out.push({id,avatar,displayName,username:"",status:readPresence(card),source:"friend-list"});
      seen.add(id);
    }return out;
  }
  function visibleServers(){
    const out=[],seen=new Set();
    for(const el of document.querySelectorAll('[data-list-item-id*="guildsnav"],[class*="listItem"] img,[class*="guildIcon"]')){
      if(!visible(el))continue;
      const link=el.closest('a[href*="/channels/"]'),url=link?.getAttribute("href")||"";
      const id=(url.match(/\/channels\/(\d+)/)||[])[1]||el.closest("[data-list-item-id]")?.getAttribute("data-list-item-id")?.match(/guildsnav___(\d+)/)?.[1]||"";
      if(!id||seen.has(id))continue;
      const image=mediaUrl(el),name=clean(el.getAttribute("aria-label")||el.getAttribute("title")||el.parentElement?.getAttribute("aria-label")||"");
      out.push({id,name:name||"Server",icon:image,source:"visible-server-list"});seen.add(id);
    }return out;
  }
  function visibleMedia(){
    const out=[],seen=new Set();
    for(const el of document.querySelectorAll("img,video,source,a[href*='cdn.discordapp'],a[href*='media.discordapp'],[style*='background-image']")){
      if(!visible(el))continue;
      const url=originalCdnUrl(el.matches("a")?el.href:mediaUrl(el));if(!url||seen.has(url))continue;
      let parsed;try{parsed=new URL(url)}catch{continue}
      if(!/discordapp\.(com|net)$/.test(parsed.hostname)&&!parsed.hostname.endsWith(".discordapp.com")&&!parsed.hostname.endsWith(".discordapp.net"))continue;
      const ext=(parsed.pathname.match(/\.([a-z0-9]+)$/i)||[])[1]?.toLowerCase()||"";
      const type=el.tagName.toLowerCase()==="video"||el.tagName.toLowerCase()==="source"||/^(mp4|webm|mov)$/i.test(ext)?"video":ext==="gif"?"gif":/^(pdf|zip|rar|txt|json|csv|docx?|xlsx?|pptx?|svg)$/i.test(ext)?"file":"image";
      out.push({url,type,alt:clean(el.getAttribute("alt")||el.getAttribute("aria-label")||""),filename:parsed.pathname.split("/").pop()||"discord-media"});
      seen.add(url);
    }return out;
  }
  let scanTimer;
  const publish=()=>{clearTimeout(scanTimer);scanTimer=setTimeout(()=>{
    const users=visibleUsers();if(users.length)chrome.runtime.sendMessage({type:"DISPY_DISCOVERED_USERS",users}).catch(()=>{});
  },300)};
  const observer=new MutationObserver(publish);
  observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["src","class","aria-label","style"]});
  window.addEventListener("scroll",publish,true);
  setInterval(publish,5000);setTimeout(publish,800);

  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(!message?.type?.startsWith("DISPY_"))return;
    try{
      if(message.type==="DISPY_PING")reply({ok:true});
      else if(message.type==="DISPY_GET_SNAPSHOT"){
        const root=getProfileRoot();
        reply({ok:true,data:{
          self:readSelfPanel(),
          openProfile:readProfile(root,"opened-profile"),
          users:visibleUsers(),friends:visibleFriends(),servers:visibleServers(),media:visibleMedia(),
          currentServer:location.pathname.match(/\/channels\/(\d+)/)?.[1]||"",
          page:location.href
        }});
      }else if(message.type==="DISPY_OPEN_USER"){
        const target=document.querySelector(`img[src*="/avatars/${CSS.escape(String(message.userId||""))}/"]`);
        const clickable=target?.closest('button,[role="button"],[class*="clickable"]');
        if(clickable){clickable.click();reply({ok:true});}else reply({ok:false,error:"Profil tidak sedang tampil di DOM Discord. Buka user dari Discord terlebih dahulu."});
      }else if(message.type==="DISPY_ADD_FRIEND"){
        const root=getProfileRoot();
        const current=readProfile(root,"opened-profile");
        if(!root||!current?.id||String(current.id)!==String(message.userId||"")){
          reply({ok:false,error:"Profil target tidak cocok. Buka profil pengguna yang benar di Discord, lalu coba lagi."});
        }else{
          const button=[...root.querySelectorAll("button,[role=button]")].find(el=>visible(el)&&/^(add friend|send friend request)$/i.test(clean(el.innerText||el.getAttribute("aria-label"))));
          if(button){button.click();reply({ok:true});}
          else reply({ok:false,error:"Tombol Add Friend tidak tersedia pada profil target ini."});
        }
      }else if(message.type==="DISPY_OPEN_SELF"){
        const panel=document.querySelector('[class*="panels"]');
        const button=panel?.querySelector('button,[role="button"],[class*="avatar"]');
        if(!button)reply({ok:false,error:"Tidak menemukan tombol akun pada panel Discord."});
        else{button.click();reply({ok:true});}
      }else reply({ok:false,error:"Unknown command"});
    }catch(error){reply({ok:false,error:error.message});}
    return true;
  });
})();