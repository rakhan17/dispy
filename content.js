(() => {
  if (window.__DISPY_CONTENT_READY__) return;
  window.__DISPY_CONTENT_READY__ = true;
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
    if (el.matches?.("video") && el.poster) return safeUrl(el.poster);
    const bg = getComputedStyle(el).backgroundImage || "";
    const match = bg.match(/url\((?:"([^"]+)"|'([^']+)'|([^)]*))\)/);
    return match ? safeUrl((match[1] || match[2] || match[3] || "").trim()) : "";
  };
  // Convert Discord's image-proxy attachment URLs back to the canonical CDN
  // route when the original attachment path is recoverable. Keep signed URL
  // parameters, but remove proxy-only resizing and format negotiation.
  const originalCdnUrl = value => {
    const safe = safeUrl(value);
    if (!safe) return "";
    try {
      const url = new URL(safe);
      if (url.hostname === "media.discordapp.net" && /^\/(attachments|ephemeral-attachments)\//.test(url.pathname)) {
        url.hostname = "cdn.discordapp.com";
        ["format", "width", "height", "quality"].forEach(key => url.searchParams.delete(key));
      }
      return url.href;
    } catch { return safe; }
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
    const candidates=[...document.querySelectorAll(
      '[role="dialog"],[class*="userPopout"],[class*="userProfile"],[class*="profilePanel"],[class*="profileModal"]'
    )].filter(visible);
    const scored=candidates.map(el=>{
      const avatar=avatarUrl(el);
      const hasIdentity=!!el.querySelector('[class*="nameTag"],[class*="displayName"],[class*="username"]');
      const hasProfileSurface=!!el.querySelector('[class*="banner"],[class*="profileBadges"],[class*="userBio"],[class*="aboutMe"]');
      const hasActions=!!el.querySelector('button,[role="button"]');
      return {el,score:(avatar?5:0)+(hasIdentity?4:0)+(hasProfileSurface?3:0)+(hasActions?1:0)+Math.min(el.querySelectorAll("img").length,8)*.15};
    }).filter(x=>x.score>=5);
    scored.sort((a,b)=>b.score-a.score);
    return scored[0]?.el||null;
  }
  function getBanner(root) {
    const selectors=[
      'img[src*="/banners/"]','img[src*="banners/"]','[class*="banner"] img',
      '[class*="banner"] video','[class*="banner"] [style*="background-image"]',
      '[class*="banner"]'
    ];
    for(const selector of selectors){
      for(const el of root.querySelectorAll(selector)){
        if(!visible(el))continue;
        const url=mediaUrl(el)||mediaUrl(el.querySelector?.("img,video"));
        if(url)return {url:originalCdnUrl(url),element:el};
        const style=getComputedStyle(el);
        if(style.backgroundColor&&style.backgroundColor!=="transparent"||style.backgroundImage&&style.backgroundImage!=="none")return {url:"",element:el};
      }
    }
    return {url:"",element:null};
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
    const selectors={
      badges:'[class*="badgeList"] img,[class*="profileBadges"] img,[class*="badgeIcon"],[class*="badgeList"] [aria-label],[class*="profileBadges"] [aria-label]',
      decorations:'[class*="avatarDecoration"] img,[class*="avatarDecoration"]',
      effects:'[class*="profileEffect"] img,[class*="profileEffect"]',
      frames:'[class*="avatarFrame"] img,[class*="avatarFrame"]',
      nameplates:'[class*="nameplate"] img,[class*="nameplate"]',
      wishlist:'[class*="wishlist"] img,[class*="Wishlist"] img,[class*="wishList"] img'
    };
    const result=[],seen=new Set();
    for(const el of root.querySelectorAll(selectors[kind])){
      if(!visible(el))continue;
      const mediaNode=el.matches("img,video")?el:el.querySelector("img,video")||el;
      const url=originalCdnUrl(mediaUrl(mediaNode));
      const label=clean(el.getAttribute("aria-label")||el.getAttribute("alt")||el.getAttribute("title")||
        mediaNode.getAttribute?.("alt")||mediaNode.getAttribute?.("title")||
        el.parentElement?.getAttribute("aria-label")||el.parentElement?.getAttribute("title"));
      if(kind!=="badges"&&(!url||/\/avatars\/\d+\//.test(url)))continue;
      const group=kind==="decorations"?el.closest('[class*="avatarDecoration"]')||el:el;
      const groupUrls=kind==="decorations"?urlsIn(group).filter(u=>!u.includes("/avatars/")):[url].filter(Boolean);
      const uniqueUrls=[...new Set(groupUrls)];
      const identity=(kind==="badges"?label.toLowerCase()+"|":"")+uniqueUrls.sort().join("|");
      if(!identity.replace(/[|]/g,""))continue;
      if(seen.has(identity))continue;
      seen.add(identity);
      result.push({name:label||({badges:"Badge",decorations:"Avatar decoration",effects:"Profile effect",frames:"Avatar frame",nameplates:"Nameplate",wishlist:"Wishlist item"}[kind]),url:uniqueUrls[0]||"",urls:uniqueUrls,kind});
    }
    return result;
  }
  function readActivities(root) {
    const selectors='[class*="activityUserPopout"],[class*="activityPanel"],[class*="userProfileActivity"],[class*="activityContainer"],[class*="activityCard"]';
    const nodes=[...root.querySelectorAll(selectors)].filter(visible);
    const out=[],seen=new Set();
    for(const el of nodes){
      const text=clean(el.innerText||el.textContent);
      if(!text||text.length>700)continue;
      const name=readText(el,['[class*="name"]','[class*="header"]','[class*="title"]','[class*="applicationName"]'],100);
      const details=readText(el,['[class*="details"]','[class*="detailsText"]'],180);
      const state=readText(el,['[class*="state"]','[class*="stateText"]'],180);
      const typeNode=el.querySelector('[class*="activityType"],[aria-label*="Playing"],[aria-label*="Listening"],[aria-label*="Watching"],[aria-label*="Streaming"]');
      const type=clean(typeNode?.getAttribute("aria-label")||typeNode?.textContent||el.getAttribute("aria-label")||"");
      const image=originalCdnUrl(mediaUrl(el.querySelector("img,[class*='assets']")));
      if(!name&&!details&&!state)continue;
      const identity=[name,details,state,type].join("|");if(seen.has(identity))continue;seen.add(identity);
      out.push({type:type||"Activity",name:name||"Activity",details,state,image});
    }
    return out.slice(0,12);
  }
  function readGameCollection(root){
    const groups=[
      {key:"favorites",label:"Favorite games",selectors:'[class*="favoriteGames"],[class*="favoritesSection"]'},
      {key:"liked",label:"Games I like",selectors:'[class*="gamesILike"],[class*="likedGames"]'},
      {key:"rotation",label:"Games in rotation",selectors:'[class*="gamesInRotation"],[class*="rotationGames"]'},
      {key:"wishlist",label:"Want to play",selectors:'[class*="wantToPlay"],[class*="gamesWishlist"]'}
    ];
    const result=[];
    for(const group of groups){
      for(const section of root.querySelectorAll(group.selectors)){
        if(!visible(section))continue;
        const games=[],seen=new Set();
        for(const img of section.querySelectorAll("img")){
          if(!visible(img))continue;
          const url=originalCdnUrl(img.currentSrc||img.src);
          const card=img.closest('[class*="game"],[class*="item"],[class*="card"]')||img.parentElement;
          const name=clean(img.getAttribute("alt")||img.getAttribute("title")||card?.getAttribute("aria-label")||card?.innerText);
          if(!name&&!url)continue;
          const key=(name||"").toLowerCase()+"|"+url;if(seen.has(key))continue;seen.add(key);
          games.push({name:name||"Game",image:url});
        }
        if(games.length)result.push({key:group.key,label:group.label,games});
      }
    }
    return result;
  }
  function readProfile(root, source) {
    if(!root)return null;
    const avatar=avatarUrl(root),id=idFromAvatar(avatar);
    const displayName=readText(root,[
      '[class*="nameTag"] [class*="displayName"]','[class*="userProfile"] [class*="displayName"]',
      '[class*="nameAndDecorators"] [class*="username"]','[class*="profile"] [class*="displayName"]'
    ],80);
    const username=readText(root,[
      '[class*="nameTag"] [class*="username"]','[class*="userProfile"] [class*="username"]',
      '[class*="userTag"]'
    ],80);
    if(!id&&!displayName&&!username)return null;
    const bannerData=getBanner(root);
    const surface=findProfileSurface(root),surfaceStyle=getComputedStyle(surface);
    const bannerStyle=bannerData.element?getComputedStyle(bannerData.element):null;
    const vars=["--profile-gradient-primary","--profile-gradient-secondary","--profile-gradient-overlay","--profile-gradient-button"];
    const cssColors=vars.map(v=>surfaceStyle.getPropertyValue(v).trim()).filter(Boolean);
    const bannerColor=colorHex(bannerStyle?.backgroundColor)||cssColors.map(colorHex).find(Boolean)||"";
    const nameEl=first(root,['[class*="nameAndDecorators"] [class*="username"]','[class*="displayName"]']);
    const nameStyle=nameEl?getComputedStyle(nameEl):null;
    const labels=labelsIn(root);
    const badges=assetList(root,"badges"),decorations=assetList(root,"decorations");
    const effects=assetList(root,"effects"),frames=assetList(root,"frames");
    const nameplates=assetList(root,"nameplates"),wishlist=assetList(root,"wishlist");
    const bio=readText(root,['[class*="userBio"]','[class*="aboutMe"]','[class*="bio"]'],1200);
    const info=readText(root,['[class*="customStatus"]','[class*="custom-status"]','[class*="statusText"]'],240);
    const nameColor=colorHex(nameStyle?.color)||"";
    const bgColor=cssColors.map(colorHex).find(Boolean)||colorHex(surfaceStyle.backgroundColor)||"";
    const fontFamily=clean(nameStyle?.fontFamily||"");
    const isDefaultFont=/^["']?gg sans["']?\s*,\s*["']?noto sans["']?/i.test(fontFamily);
    const customFont=isDefaultFont?"":fontFamily.split(",")[0].replace(/^["']|["']$/g,"");
    const nameClasses=String(nameEl?.className?.baseVal||nameEl?.className||"").toLowerCase();
    const effectLabel=clean(nameEl?.getAttribute("data-text-variant")||"");
    const knownEffects=["solid","gradient","neon","pop","gummy","prism","toon"];
    const nameEffect=knownEffects.find(v=>effectLabel.toLowerCase()===v||nameClasses.includes("effect-"+v))||"";
    const nitroVisible=badges.some(b=>/nitro/i.test(b.name))||labels.some(v=>/nitro|subscriber since/i.test(v))||
      !!root.querySelector('[class*="premiumIcon"],[class*="nitroBadge"],[aria-label*="Nitro" i],[title*="Nitro" i]');
    const actionLabels=[...root.querySelectorAll("button,[role=button]")].filter(visible).map(el=>clean(el.innerText||el.getAttribute("aria-label")));
    const friendStatus=actionLabels.some(v=>/remove friend|unfriend/i.test(v))?"Friends":
      actionLabels.some(v=>/accept friend request/i.test(v))?"Incoming request":
      actionLabels.some(v=>/pending|cancel friend request/i.test(v))?"Request pending":
      actionLabels.some(v=>/add friend|send friend request/i.test(v))?"Not friends":"Not exposed";
    const tagNode=first(root,['[class*="guildTag"]','[class*="serverTag"]','[class*="clanTag"]']);
    const serverTag=tagNode?{name:clean(tagNode.innerText||tagNode.getAttribute("aria-label")),
      icon:originalCdnUrl(mediaUrl(tagNode)),serverName:clean(tagNode.getAttribute("aria-label")||tagNode.title||"")}:null;
    const gameCollection=readGameCollection(root);
    return {
      id,displayName:displayName||"Unknown user",username:username||"",avatar,banner:bannerData.url,
      bannerColor,status:readPresence(root),friendStatus,
      privacy:labels.some(v=>/private profile/i.test(v))?"Private":"Not exposed by Discord UI",
      nitro:nitroVisible?"Visible":"Not exposed by Discord UI",
      badges,decorations,effects,frames,nameplates,wishlist,bio,info,customStatus:info,
      activity:readActivities(root),gameCollection,
      nameStyle:{font:customFont,color:nameColor,effect:nameEffect,
        gradient:nameStyle?.backgroundImage&&nameStyle.backgroundImage!=="none"?nameStyle.backgroundImage:""},
      backgroundColor:bgColor,serverTag,source,updatedAt:Date.now()
    };
  }
  function readSelfPanel(){
    const panel=document.querySelector('[class*="panels"]');
    if(!panel)return null;
    const avatar=avatarUrl(panel),id=idFromAvatar(avatar);
    if(!id)return null;
    const nameNode=first(panel,['[class*="nameTag"] [class*="username"]','[class*="nameTag"] [class*="title"]','[class*="nameTag"]']);
    const accountName=clean(nameNode?.getAttribute("aria-label")||nameNode?.innerText||nameNode?.textContent).split("\n")[0].slice(0,70);
    return {id,avatar,displayName:accountName||"My account",username:"",source:"self-account-panel",updatedAt:Date.now()};
  }
  function identityName(card) {
    const direct = first(card, [
      '[class*="nameAndDecorators"] [class*="username"]',
      '[class*="memberName"]',
      '[class*="username"]',
      '[class*="displayName"]'
    ]);
    let value = clean(direct?.getAttribute("aria-label") || direct?.innerText || direct?.textContent || "");
    if (!value) {
      const lines = String(card?.innerText || "").split("\n").map(clean).filter(Boolean);
      value = lines.find(line => line.length > 0 && line.length < 90) || "";
    }
    value = value
      .replace(/\s*server tag\s*:.*/i, "")
      .replace(/\s*[|•]\s*(use\s+\/\w+|in voice|playing|watching|listening|streaming).*$/i, "")
      .replace(/\s+in voice\b.*$/i, "")
      .replace(/\s*[—–-]\s*\d{1,2}:\d{2}\s*(am|pm)?.*$/i, "")
      .replace(/\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday),?\s+\w+\s+\d{1,2},?\s+\d{4}.*$/i, "")
      .trim();
    if (value.startsWith("@")) value = value.slice(1).trim();
    if (/^(online|offline|idle|do not disturb|invisible|playing|watching|listening|streaming)$/i.test(value)) return "";
    if (/discord\.gg|https?:\/\/|^\d{17,20}$|\/help/i.test(value)) return "";
    if (value.length > 70) value = value.split(/\s+(?:server tag|in voice|playing|watching|listening|streaming)\b/i)[0].trim();
    return value.length <= 70 ? value : "";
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
      const name=identityName(node)||"Unknown user";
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
      const displayName=identityName(card)||"Unknown user";
      if(displayName!=="Unknown user")out.push({id,avatar,displayName,username:"",status:readPresence(card),source:"friend-list"});
      seen.add(id);
    }return out;
  }
  function visibleServers(){
    const out=[],seen=new Set();
    const nodes=document.querySelectorAll('[data-list-item-id*="guildsnav"],a[href*="/channels/"] [class*="guildIcon"],a[href*="/channels/"] img');
    for(const el of nodes){
      if(!visible(el))continue;
      const link=el.matches("a")?el:el.closest('a[href*="/channels/"]');
      const url=link?.getAttribute("href")||"";
      const route=url.match(/\/channels\/(\d+)(?:\/(\d+))?/);
      const id=route?.[1]||el.closest("[data-list-item-id]")?.getAttribute("data-list-item-id")?.match(/guildsnav___(\d+)/)?.[1]||"";
      const channelId=route?.[2]||"";
      if(!id||seen.has(id))continue;
      const button=el.matches("a")?el:(el.closest("button")||link);
      const image=mediaUrl(el)||mediaUrl(button?.querySelector("img"));
      const name=clean(button?.getAttribute("aria-label")||button?.getAttribute("title")||el.getAttribute("aria-label")||el.getAttribute("alt")||"");
      out.push({id,channelId,name:name||"Server",icon:image,source:"visible-server-list"});seen.add(id);
    }return out;
  }
  function visibleMedia(){
    const selector=[
      "img","video","video source","audio","audio source","a[href*='cdn.discordapp']",
      "a[href*='media.discordapp']","a[href*='/attachments/']","[style*='background-image']",
      "[data-attachment-id] a","[class*='attachment'] a[href]"
    ].join(",");
    const out=[],seen=new Set();
    for(const el of document.querySelectorAll(selector)){
      if(!visible(el))continue;
      const raw=el.matches("a")?el.href:mediaUrl(el);
      const url=originalCdnUrl(raw);if(!url||seen.has(url))continue;
      let parsed;try{parsed=new URL(url)}catch{continue}
      if(!/discordapp\.(com|net)$/.test(parsed.hostname)&&!parsed.hostname.endsWith(".discordapp.com")&&!parsed.hostname.endsWith(".discordapp.net"))continue;
      const ext=(parsed.pathname.match(/\.([a-z0-9]+)$/i)||[])[1]?.toLowerCase()||"";
      const mime=clean(el.getAttribute("type")||el.getAttribute("data-mime-type")||"").toLowerCase();
      const tag=el.tagName.toLowerCase();
      const isVideo=tag==="video"||tag==="source"&&/^video\//.test(mime)||/^(mp4|webm|mov|m4v)$/i.test(ext);
      const isAudio=tag==="audio"||tag==="source"&&/^audio\//.test(mime)||/^(mp3|ogg|wav|m4a|flac)$/i.test(ext);
      const isGif=ext==="gif"||/format=gif/i.test(url)||el.getAttribute("data-animated")==="true";
      const isFile=/^(pdf|zip|rar|7z|txt|json|csv|docx?|xlsx?|pptx?|svg|psd|ai|exe|dmg|apk)$/i.test(ext)||/application\//.test(mime);
      const type=isVideo?"video":isAudio?"audio":isGif?"gif":isFile?"file":"image";
      let filename=parsed.pathname.split("/").pop()||"discord-media";try{filename=decodeURIComponent(filename);}catch{}
      const alt=clean(el.getAttribute("alt")||el.getAttribute("aria-label")||el.getAttribute("download")||el.closest("[data-attachment-id]")?.innerText||"");
      out.push({url,type,alt,filename,mime:mime||"",extension:ext||""});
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