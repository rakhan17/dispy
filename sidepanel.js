const $=s=>document.querySelector(s);
const content=$("#content"),connection=$("#connection-label");
const summary=()=>$("#summary");
let page="overview",selected=null,activeTabId=null,discovered={},friends=[],servers=[],media=[],selfProfile=null,searchTimer,authState=null,profileRequest=0;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const key=u=>String(u?.id||u?.avatar||u?.username||"");
function setConnection(value){connection.classList.toggle("connected",value==="Connected");connection.innerHTML=(value==="Not connected"?"":"<i></i> ")+esc(value);}
async function checkAuth(){const result=await chrome.runtime.sendMessage({type:"DISPY_AUTH_STATUS"});authState=result?.connected?result:null;return authState;}
function renderAuthGate(message){
 document.body.classList.add("auth-only");
 setConnection("Not connected");
 content.innerHTML='<section class="auth-gate"><div class="auth-gate-mark"><img src="dispy.svg" alt="Dispy"></div><span class="eyebrow">ACCOUNT CONNECTION</span><h2>Connect your account</h2><p>'+esc(message||"Hubungkan akun Discord untuk melanjutkan.")+'</p><button class="primary-action" data-auth-connect>Continue with Discord <span>↗</span></button><button class="secondary-action" data-auth-refresh>Check connection again</button><small>Login bisa dimulai langsung dari ekstensi melalui halaman Connect Dispy.</small></section>';
}
const img=(url,cls="asset-image")=>url?'<img class="'+cls+'" src="'+esc(url)+'" alt="" loading="lazy">':"";
const hexValue=v=>{const m=String(v||"").match(/#[0-9a-f]{3,8}/i);return m?m[0].toUpperCase():"";};
async function connect(){
 const auth=await checkAuth();if(!auth?.connected){renderAuthGate();throw new Error("Hubungkan akun Discord melalui website Dispy terlebih dahulu.");}
 const r=await chrome.runtime.sendMessage({type:"DISPY_CONNECT"});
 if(!r?.ok)throw new Error(r?.error||"Tidak bisa terhubung ke Discord.");
 activeTabId=r.tabId;setConnection("Connected");return r.tabId;
}
async function send(message){
 const tab=activeTabId||await connect();
 try{return await chrome.tabs.sendMessage(tab,message);}
 catch(e){activeTabId=null;setConnection("Disconnected");throw new Error("Content script Discord belum merespons. Buka tab Discord, lalu tekan Connect/Refresh.");}
}
async function load(){const d=await chrome.storage.local.get(["dispyDiscovered","dispyFriends","dispyServers"]);discovered=d.dispyDiscovered||{};friends=d.dispyFriends||[];servers=d.dispyServers||[];}
async function persist(){await chrome.storage.local.set({dispyDiscovered:discovered,dispyFriends:friends,dispyServers:servers});}
function merge(u){if(!u?.id)return;const old=discovered[u.id]||{};discovered[u.id]={...old,...u,lastSeen:Date.now()};}
function profileList(){return Object.values(discovered).filter(u=>u.id&&u.source!=="self-account-panel"&&u.id!==selfProfile?.id).sort((a,b)=>(b.lastSeen||0)-(a.lastSeen||0));}
function statusClass(s){return String(s||"").toLowerCase().replace(/[^a-z]+/g,"-");}
function userCard(u){const name=u.displayName&&u.displayName!=="Unknown user"?u.displayName:"Unknown user";return '<button class="user-card" data-user="'+esc(u.id)+'">'+img(u.avatar,"user-avatar")+'<span class="user-copy"><b>'+esc(name)+'</b><small>ID '+esc(u.id)+'</small></span><span class="user-status '+statusClass(u.status)+'">'+esc(u.status||"Unknown")+'</span></button>';}
function colorChip(value,label){const hex=hexValue(value);if(!hex)return "";return '<button class="color-chip" data-copy="'+esc(hex)+'" title="Klik untuk menyalin '+esc(hex)+'"><i style="background:'+esc(hex)+'"></i><span>'+esc(hex)+'</span></button>';}
function field(label,value){return '<div class="field"><span>'+esc(label)+'</span><b>'+esc(value||"Not exposed")+'</b></div>';}
function assetTiles(items,empty){const list=items||[];return list.length?'<div class="media-grid">'+list.map((a,i)=>'<article class="media-tile">'+(a.urls||[a.url]).map(url=>img(url)).join("")+'<span title="'+esc(a.name)+'">'+esc(a.name||"Profile item")+'</span><div class="tile-actions">'+(a.shopUrl?'<a href="'+esc(a.shopUrl)+'" target="_blank">Shop</a>':"")+'<button data-download-url="'+esc(a.url||a.urls?.[0]||"")+'" data-download-name="'+esc(a.name||"dispy-item")+'">↓</button></div></article>').join("")+'</div>':'<p class="empty-inline">'+empty+'</p>';}
function activities(items){return items?.length?'<div class="activity-list">'+items.map(a=>'<article class="activity-card">'+img(a.image,"activity-icon")+'<div><small>'+esc(a.type||"Activity")+'</small><b>'+esc(a.name||"Activity")+'</b><span>'+esc(a.details||"")+'</span><span>'+esc(a.state||"")+'</span></div></article>').join("")+'</div>':'<p class="empty-inline">Tidak ada activity yang terlihat pada profil ini.</p>';}
function gameCollection(groups){return groups?.length?'<div class="game-groups">'+groups.map(g=>'<section class="game-group"><h3>'+esc(g.label)+'</h3><div class="game-grid">'+(g.games||[]).map(game=>'<article class="game-card">'+img(game.image,"game-art")+'<b>'+esc(game.name)+'</b></article>').join("")+'</div></section>').join("")+'</div>':'<p class="empty-inline">Game collection belum terekspos pada tampilan profil yang tersedia.</p>';}
function profileView(u,isSelf=false){
 const bannerColor=hexValue(u.bannerColor);
 const banner=u.banner?img(u.banner,"profile-banner-image"):(bannerColor?'<div class="profile-banner-fallback" style="background:'+esc(bannerColor)+'"><button class="color-chip" data-copy="'+esc(bannerColor)+'"><i style="background:'+esc(bannerColor)+'"></i><span>'+esc(bannerColor)+'</span></button></div>':'<div class="profile-banner-fallback profile-banner-unknown"><span>Banner color unavailable in rendered profile</span></div>');
 const username=u.username?"@"+u.username:"@username unavailable";
 return '<button class="back" data-action="back">← Back</button>'+
 '<section class="profile-frame" style="--profile-bg:'+esc(hexValue(u.backgroundColor)||"#17191F")+'">'+banner+'<div class="profile-identity">'+img(u.avatar,"profile-avatar")+'<div class="identity-copy"><h2>'+esc(u.displayName||"Unknown user")+'</h2><span>'+esc(username)+'</span><small>ID '+esc(u.id||"")+'</small></div></div></section>'+
 '<div class="profile-actions">'+(!isSelf?'<button data-action="friend">＋ Add Friend</button>':"")+'<button data-action="refresh-profile">↻ Refresh</button>'+(u.avatar?'<button data-download-url="'+esc(u.avatar)+'" data-download-name="dispy-avatar-'+esc(u.id)+'">↓ Avatar</button>':"")+(u.banner?'<button data-download-url="'+esc(u.banner)+'" data-download-name="dispy-banner-'+esc(u.id)+'">↓ Banner</button>':"")+'</div>'+
 '<section class="panel"><header>ACCOUNT</header><div class="field-grid">'+field("Presence",u.status)+field("Nitro",u.nitro)+field("User ID",u.id)+'</div></section>'+
 '<section class="panel"><header>PROFILE LOOK</header><div class="field-grid">'+field("Name font",u.nameStyle?.font)+field("Name effect",u.nameStyle?.effect||"Not exposed")+'</div><h3>Banner color</h3>'+colorChip(u.bannerColor,"Banner color")+'<h3>Name color</h3>'+colorChip(u.nameStyle?.color,"Name color")+'<h3>Profile background</h3>'+colorChip(u.backgroundColor,"Profile background")+'</section>'+
 '<section class="panel"><header>BIO & INFO</header><p class="bio">'+esc(u.bio||"No bio exposed")+'</p>'+field("Info",u.info||u.customStatus)+'</section>'+
 '<section class="panel"><header>SERVER TAG</header>'+(u.serverTag?'<div class="tag-row">'+img(u.serverTag.icon,"tag-icon")+'<div><b>'+esc(u.serverTag.name)+'</b><small>'+esc(u.serverTag.serverName)+'</small></div></div>':'<p class="empty-inline">Tidak ada server tag yang terekspos.</p>')+'</section>'+
 '<section class="panel"><header>BADGES · '+(u.badges?.length||0)+'</header>'+assetTiles(u.badges,"Tidak ada badge artwork yang terbaca dari tampilan Discord ini.")+'</section>'+
 '<section class="panel"><header>EQUIPPED PROFILE ITEMS</header><h3>Avatar decorations</h3>'+assetTiles(u.decorations,"No avatar decoration detected.")+'<h3>Profile effects</h3>'+assetTiles(u.effects,"No profile effect detected.")+'<h3>Avatar frames</h3>'+assetTiles(u.frames,"No avatar frame detected.")+'<h3>Nameplates</h3>'+assetTiles(u.nameplates,"No nameplate detected.")+'</section>'+
 '<section class="panel"><header>WISHLIST</header>'+assetTiles(u.wishlist,"No wishlist artwork detected.")+'</section>'+
 '<section class="panel"><header>ACTIVITY</header>'+activities(u.activity)+'</section>'+
 '<section class="panel"><header>GAME COLLECTION</header>'+gameCollection(u.gameCollection)+'</section>';
}
function overview(){const list=profileList();return '<div class="section-head"><h2>Discovered accounts</h2><span class="count">'+list.length+' SCANNED</span></div><div class="search-wrap"><input id="search" type="search" placeholder="Cari display name atau username yang sudah ter-scan…"></div>'+(list.length?'<div class="user-grid">'+list.map(userCard).join("")+'</div>':'<div class="empty">Belum ada akun terdeteksi. Buka server/member list Discord atau profile seseorang.</div>');}
function friendPage(){return '<div class="section-head"><h2>Friends</h2><span class="count">'+friends.length+' VISIBLE</span></div><p class="note">Daftar ini berasal dari friend list yang sedang dimuat di Discord. Data yang belum dimuat Discord tidak bisa diambil otomatis.</p>'+(friends.length?'<div class="user-grid">'+friends.map(userCard).join("")+'</div>':'<div class="empty">Buka halaman Friends di Discord agar Dispy dapat membaca daftar yang tampil.</div>');}
function serverPage(){return '<div class="section-head"><h2>Your servers</h2><span class="count">'+servers.length+' VISIBLE</span></div><p class="note">Dispy hanya menampilkan server yang sedang tersedia di sidebar Discord. Pengelolaan keluar server belum diaktifkan agar tidak ada server yang terlepas tanpa konfirmasi native Discord.</p>'+(servers.length?'<div class="server-grid">'+servers.map(s=>'<button class="server-card" data-server="'+esc(s.id)+'">'+img(s.icon,"server-icon")+'<span><b>'+esc(s.name)+'</b><small>'+esc(s.id)+'</small></span></button>').join("")+'</div>':'<div class="empty">Server belum terdeteksi dari sidebar Discord.</div>');}
function findPage(){return '<div class="section-head"><h2>Find account</h2></div><p class="note">Cari akun yang sudah ter-scan dengan username/display name, atau masukkan Discord User ID untuk membuka profil melalui Discord.</p><div class="find-box"><input id="find-query" placeholder="Username, display name, atau User ID"><button id="find-submit">Find account</button></div><div id="find-results"></div>';}
function elementsPage(){return '<div class="section-head"><h2>Visible media</h2><span class="count">'+media.length+' ITEMS</span></div><p class="note">Mengambil gambar, GIF, video, dan media CDN yang sedang dimuat pada tab Discord aktif. File privat atau media yang belum dimuat tidak dapat diambil.</p>'+(media.length?'<div class="media-grid">'+media.map((m,i)=>'<article class="media-tile">'+(m.type==="video"?'<div class="video-placeholder">VIDEO</div>':m.type==="file"?'<div class="video-placeholder">FILE</div>':img(m.url))+'<span>'+esc(m.alt||m.filename||m.type)+'</span><div class="tile-actions"><button data-download-url="'+esc(m.url)+'" data-download-name="dispy-'+esc(m.filename||("media-"+i))+'">↓ Download</button></div></article>').join("")+'</div>':'<div class="empty">Belum ada media CDN Discord yang terdeteksi. Buka konten atau profil yang ingin diambil.</div>');}
function render(){
 const hero = '<section class="welcome"><div><div class="eyebrow">DISCORD MONITOR</div><h1>Your Discord radar.</h1><p id="summary">' + esc(profileList().length+" profiles discovered · automatic scanning active") + '</p></div></section>';
 document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
 if(page==="overview")content.innerHTML=hero+overview();
 else if(page==="friends")content.innerHTML=hero+friendPage();
 else if(page==="servers")content.innerHTML=hero+serverPage();
 else if(page==="find")content.innerHTML=hero+findPage();
 else if(page==="elements")content.innerHTML=hero+elementsPage();
 else if(page==="myprofile")content.innerHTML=hero+(selfProfile?profileView(selfProfile,true):'<div class="empty">Profil sendiri belum terbaca. Tekan refresh setelah Discord aktif.</div>');
 else content.innerHTML=hero+(selected?profileView(selected):overview());
}
async function download(url,name){const r=await chrome.runtime.sendMessage({type:"DISPY_DOWNLOAD",url,filename:name});if(!r?.ok)throw new Error(r?.error||"Download failed");}
async function refresh(){
 try{
  const auth=await checkAuth();if(!auth?.connected){renderAuthGate(auth?.error);return;}
  const r=await chrome.runtime.sendMessage({type:"DISPY_GET_ACTIVE_SNAPSHOT"});if(!r?.ok)throw new Error(r?.error||"Snapshot failed");
  activeTabId=r.tabId;setConnection("Connected");
  const d=r.data||{};for(const u of d.users||[])merge(u);
  friends=d.friends||friends;servers=d.servers||servers;media=d.media||media;
  if(d.self&&d.self.id){selfProfile={...(selfProfile||{}),...d.self};}
  if(d.openProfile?.id){if(d.openProfile.id===selfProfile?.id)selfProfile={...(selfProfile||{}),...d.openProfile};else merge(d.openProfile);if(page==="profile"&&String(selected?.id||"")===String(d.openProfile.id))selected={...selected,...d.openProfile};}
  await persist();summary().textContent=profileList().length+" profiles discovered · automatic scanning active";render();
 }catch(e){setConnection("Disconnected");if(summary())summary().textContent=e.message;content.innerHTML='<section class="welcome"><div><div class="eyebrow">DISCORD MONITOR</div><h1>Your Discord radar.</h1><p id="summary">'+esc(e.message)+'</p></div></section><div class="empty"><b>Discord connection unavailable</b><p>'+esc(e.message)+'</p><small>Aktifkan tab Discord lalu tekan refresh.</small></div>';}
}
async function openProfile(u){
 const request=++profileRequest;
 selected=u;page="profile";render();
 try{
  const action=await send({type:"DISPY_OPEN_USER",userId:u.id});
  if(request!==profileRequest)return;
  if(!action?.ok)throw new Error(action?.error||"Discord tidak membuka profil target.");
  let matched=null;
  for(let attempt=0;attempt<20;attempt++){
   await new Promise(r=>setTimeout(r,250));
   if(request!==profileRequest)return;
   const snap=await send({type:"DISPY_GET_SNAPSHOT"});
   if(String(snap?.data?.openProfile?.id||"")===String(u.id)){matched=snap.data.openProfile;break;}
  }
  if(request!==profileRequest)return;
  if(!matched)throw new Error("Profil target belum selesai dimuat. Data profil sebelumnya tidak akan dipakai.");
  selected={...u,...matched};merge(selected);await persist();if(request===profileRequest)render();
 }catch(e){if(request===profileRequest){console.warn("Dispy profile:",e.message);if(summary())summary().textContent=e.message;}}
}
async function openMyProfile(){
 const request=++profileRequest;
 page="myprofile";render();
 try{
  await send({type:"DISPY_OPEN_SELF"});
  if(request!==profileRequest)return;
  let matched=null;
  for(let attempt=0;attempt<12;attempt++){
   await new Promise(r=>setTimeout(r,180));
   if(request!==profileRequest)return;
   const snap=await send({type:"DISPY_GET_SNAPSHOT"});
   if(snap?.data?.openProfile?.id&&snap.data.openProfile.id===selfProfile?.id){matched=snap.data.openProfile;break;}
  }
  if(request!==profileRequest)return;
  if(matched)selfProfile={...selfProfile,...matched};
  render();
 }catch(e){if(request===profileRequest&&summary())summary().textContent=e.message;}
}
chrome.runtime.onMessage.addListener(m=>{
 if(m?.type==="DISPY_SCAN_UPDATE"&&authState?.connected){
  for(const u of m.users||[])merge(u);
  persist().then(()=>{
   const label=profileList().length+" profiles discovered · live scanning";
   const node=summary();if(node)node.textContent=label;
   if(page==="overview")render();
  });
 }
});
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",async()=>{const auth=await checkAuth();if(!auth?.connected){renderAuthGate(auth?.error);return;}profileRequest++;page=b.dataset.page;selected=null;if(page==="myprofile")openMyProfile();else render();}));
$("#refresh").addEventListener("click",refresh);
content.addEventListener("click",async e=>{
 if(e.target.closest("[data-auth-connect]")){await chrome.runtime.sendMessage({type:"DISPY_OPEN_CONNECT"});return;}
 if(e.target.closest("[data-auth-refresh]")){const auth=await checkAuth();if(auth?.connected){await load();await refresh();}else renderAuthGate(auth?.error);return;}
 const user=e.target.closest("[data-user]");if(user){const u=discovered[user.dataset.user]||friends.find(x=>x.id===user.dataset.user);if(u)openProfile(u);return;}
 const server=e.target.closest("[data-server]");if(server){const id=server.dataset.server;const item=servers.find(s=>String(s.id)===String(id));const tab=await connect();const destination=item?.channelId?"https://discord.com/channels/"+id+"/"+item.channelId:"https://discord.com/channels/"+id;await chrome.tabs.update(tab,{url:destination});return;}
 const copy=e.target.closest("[data-copy]");if(copy){await navigator.clipboard.writeText(copy.dataset.copy);copy.classList.add("copied");setTimeout(()=>copy.classList.remove("copied"),900);return;}
 const downloadButton=e.target.closest("[data-download-url]");if(downloadButton){try{await download(downloadButton.dataset.downloadUrl,downloadButton.dataset.downloadName||"dispy-media");}catch(err){summary().textContent=err.message;}return;}
 const action=e.target.closest("[data-action]")?.dataset.action;
 if(action==="back"){profileRequest++;page="overview";selected=null;render();}
 if(action==="refresh-profile")await refresh();
 if(action==="friend"&&selected){try{const r=await send({type:"DISPY_ADD_FRIEND",userId:selected.id});summary().textContent=r?.ok?"Friend request action sent to the matching Discord profile.":(r?.error||"Add Friend unavailable");}catch(err){summary().textContent=err.message;}}
});
content.addEventListener("input",e=>{
 if(e.target.id==="search"){clearTimeout(searchTimer);const q=e.target.value.toLowerCase().trim();searchTimer=setTimeout(()=>{const box=content.querySelector(".user-grid");if(box)box.innerHTML=profileList().filter(u=>(u.displayName||"").toLowerCase().includes(q)||(u.username||"").toLowerCase().includes(q)).map(userCard).join("");},100);}
 if(e.target.id==="find-query"){const q=e.target.value.toLowerCase().trim();const results=profileList().filter(u=>(u.displayName||"").toLowerCase().includes(q)||(u.username||"").toLowerCase().includes(q));const target=$("#find-results");if(target)target.innerHTML=results.length?'<div class="user-grid">'+results.map(userCard).join("")+'</div>':'<p class="empty-inline">Tidak ada hasil di akun yang sudah ter-scan.</p>';}
});
content.addEventListener("click",async e=>{
 if(e.target.id==="find-submit"){const q=$("#find-query")?.value.trim()||"";if(/^\d{17,20}$/.test(q)){const tab=activeTabId||await connect();chrome.tabs.update(tab,{url:"https://discord.com/users/"+q});}else{const hit=profileList().find(u=>(u.username||"").toLowerCase()===q.replace(/^@/,"").toLowerCase()||(u.displayName||"").toLowerCase()===q.toLowerCase());if(hit)openProfile(hit);else summary().textContent="Username belum ditemukan. Find username hanya dapat mencari akun yang sudah ter-scan.";}}
});
const scannerLifetime=chrome.runtime.connect({name:"dispy-sidepanel"});
(async()=>{const auth=await checkAuth();if(!auth?.connected){renderAuthGate(auth?.error);return;}document.body.classList.remove("auth-only");await load();await refresh();})();
