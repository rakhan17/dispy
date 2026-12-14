const $=s=>document.querySelector(s);
const content=$("#content"), summary=$("#summary"), connection=$("#connection-label");
let page="home", selected=null, activeTabId=null, saved={}, discovered={}, searchTimer=null, selfProfile=null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const key=u=>u?.id||u?.avatar||u?.username;
const image=(url,cls="user-avatar")=>url?'<img class="'+cls+'" src="'+esc(url)+'" alt="">':'<div class="'+cls+'"></div>';
function setStatus(v){connection.textContent=v.toUpperCase()}
async function connect(){
 const r=await chrome.runtime.sendMessage({type:"DISPY_CONNECT"});
 if(!r?.ok) throw new Error(r?.error||"Discord tidak tersambung");
 activeTabId=r.tabId;setStatus("connected");return r.tabId;
}
async function discord(message){
 const tab=activeTabId||await connect();
 try{return await chrome.tabs.sendMessage(tab,message)}
 catch(e){activeTabId=null;throw new Error("Koneksi ke Discord terputus. Tekan refresh untuk menyambungkan ulang.")}
}
async function loadSaved(){
 const data=await chrome.storage.local.get("dispyProfiles");
 saved=data.dispyProfiles||{};discovered=data.dispyDiscovered||{};
}
async function persist(){await chrome.storage.local.set({dispyProfiles:saved,dispyDiscovered:discovered})}
function mergeUser(user,store=saved){
 if(!user)return;
 const id=key(user);if(!id)return;
 const previous=store[id]||{};
 store[id]={...previous,...user,id:user.id||previous.id||"",firstSeen:previous.firstSeen||Date.now(),lastSeen:Date.now()};
}
async function onDiscovered(users){
 let changed=false;
 for(const user of users||[]){
   const id=key(user);if(!id)continue;
   const old=discovered[id];
   discovered[id]={...old,...user};
   mergeUser(user,discovered);changed=true;if(saved[id])mergeUser(user);
 }
 if(changed)await persist();
 if(page==="home"||page==="saved")render();
}
function allUsers(){return Object.values({...discovered,...saved}).filter(u=>u.source!=="self-account-panel").sort((a,b)=>(b.lastSeen||b.updatedAt||0)-(a.lastSeen||a.updatedAt||0))}
function userItem(u){
 return '<button class="user-item" data-user="'+esc(key(u))+'">'+image(u.avatar)+'<span class="user-meta"><span class="user-name">'+esc(u.displayName||u.username||"Unknown user")+'</span><span class="user-handle">'+esc(u.username||"Discord profile")+(saved[key(u)]?" · saved":"")+'</span></span><span class="user-arrow">›</span></button>'
}
function homeView(){
 const users=allUsers();
 return '<div class="section-head"><h2>Detected users</h2><span class="count">'+users.length+' FOUND</span></div>'+
 '<div class="search-wrap"><span class="search-icon">⌕</span><input id="search" type="search" autocomplete="off" placeholder="Find username in loaded Discord users…"></div>'+
 (users.length?'<div class="user-list">'+users.map(userItem).join("")+'</div>':'<div class="empty"><strong>No users detected yet</strong>Dispy akan mengumpulkan profil yang muncul di halaman Discord. Buka server, channel, atau daftar member untuk mulai mendeteksi.')+
 '<p class="note" style="margin-top:12px">Pemindaian otomatis hanya mencakup pengguna yang benar-benar dimuat di halaman Discord aktif. Masukkan username untuk menyaring hasil yang ditemukan.</p>';
}
function myProfileView(){return selfProfile ? detailView(selfProfile) : '<div class="empty"><strong>My Profile not detected</strong>Refresh after opening Discord.</div>'}
function savedView(){
 const users=Object.values(saved).sort((a,b)=>(b.lastSeen||0)-(a.lastSeen||0));
 return '<div class="section-head"><h2>Saved profiles</h2><span class="count">'+users.length+' SAVED</span></div>'+
 (users.length?'<div class="user-list">'+users.map(userItem).join("")+'</div>':'<div class="empty"><strong>Belum ada profil tersimpan</strong>Buka profil dari Overview lalu tekan Save profile.</div>');
}
function row(label,value){return '<div class="data-row"><span>'+esc(label)+'</span><span>'+esc(value||"Not detected")+'</span></div>'}
function detailView(u){
 const id=key(u), isSaved=!!saved[id];
 const banner=u.banner?'<img src="'+esc(u.banner)+'" style="width:100%;height:100%;object-fit:cover">':"";
 const assets=(u.assets||[]).filter(a=>a.url).slice(0,24);
 return '<button class="back" data-action="back">‹ Back to overview</button>'+
 '<section class="detail-hero"><div class="detail-banner">'+banner+'</div><div class="detail-main">'+image(u.avatar,"detail-avatar")+
 '<div class="detail-name">'+esc(u.displayName||u.username||"Discord user")+'</div><div class="detail-id">'+esc(u.username||"Username unavailable")+' · '+esc(u.id||"ID unavailable")+'</div>'+
 '<span class="pill">'+(u.source==="self-account-panel"?"YOUR ACCOUNT":"PROFILE DETECTED")+'</span>'+
 '<div class="action-row"><button class="small-button primary" data-action="save">'+(isSaved?"Saved ✓":"Save profile")+'</button><button class="small-button" data-action="refresh-detail">Refresh details</button></div></div></section>'+
 '<section class="panel"><div class="panel-title">PROFILE INFORMATION</div>'+row("User ID",u.id)+row("Display name",u.displayName)+row("Username",u.username)+row("Account status",u.status)+row("Privacy",u.private)+row("Nitro",u.nitro)+row("Name font",u.nameStyle?.font)+row("Name color",u.nameStyle?.color)+row("Name gradient",u.nameStyle?.gradient)+row("Profile background",u.backgroundColor)+row("Custom status",u.customStatus)+row("Account status",u.status)+row("Privacy",u.private)+row("Nitro",u.nitro)+row("Name font",u.nameStyle?.font)+row("Name color",u.nameStyle?.color)+row("Name gradient",u.nameStyle?.gradient)+row("Profile background",u.backgroundColor)+row("Custom status",u.customStatus)+row("First detected",u.firstSeen?new Date(u.firstSeen).toLocaleString():"This session")+row("Last updated",u.updatedAt?new Date(u.updatedAt).toLocaleString():"Unknown")+'</section>'+
 '<section class="panel"><div class="panel-title">PROFILE APPEARANCE</div>'+row("Avatar",u.avatar?"Detected":"Not detected")+row("Banner",u.banner?"Image detected":"No image")+row("Banner color",u.bannerColor||"Not detected")+
 (u.banner?'<img src="'+esc(u.banner)+'" style="width:100%;max-height:130px;object-fit:cover;border-radius:7px;margin-top:8px">':"")+
 (assets.length?'<div class="asset-grid" style="margin-top:9px">'+assets.map(a=>'<div class="asset"><img src="'+esc(a.url)+'" alt=""><div>'+esc(a.alt||a.title||"Profile asset")+'</div></div>').join("")+'</div>':"")+
 '<p class="note">Dekorasi, frame, efek, dan badge hanya akan muncul bila aset atau labelnya tersedia di elemen profil yang sedang dirender Discord.</p></section>'+
 '<section class="panel"><div class="panel-title">BADGES & PROFILE ITEMS</div>'+(u.badges?.length?u.badges.map(x=>'<span class="pill">'+esc(x)+'</span>').join(" "):'<p class="note">Belum ada badge yang terbaca dari tampilan profil.</p>')+'</section>'+
 '<section class="panel"><div class="panel-title">ACTIVITY</div>'+(u.activity?.length?u.activity.map(x=>'<div class="activity">'+esc(x)+'</div>').join(""):'<p class="note">Tidak ada aktivitas yang terlihat pada elemen profil yang sedang dimuat.</p>')+'</section>'+
 (u.bio?'<section class="panel"><div class="panel-title">VISIBLE PROFILE TEXT</div><p class="note">'+esc(u.bio)+'</p></section>':"");
}
function render(){
 document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
 $("#detail-nav").hidden=page!=="detail";
 if(page==="home")content.innerHTML=homeView();
 else if(page==="saved")content.innerHTML=savedView();
 else if(page==="myprofile")content.innerHTML=myProfileView();
 else content.innerHTML=selected?detailView(selected):homeView();
}
async function refresh(){
 try{
  await connect();
  const r=await discord({type:"DISPY_GET_SNAPSHOT"});
  if(!r?.ok)throw new Error(r?.error||"Snapshot gagal");
  const data=r.data||{};
  if(data.self){data.self.source="self-account-panel";selfProfile={...(selfProfile||{}),...data.self};}
  await onDiscovered(data.users||[]);
  if(data.openProfile?.id){mergeUser(data.openProfile);discovered[key(data.openProfile)]=data.openProfile}
  await persist();
  summary.textContent=Object.keys(discovered).length+" profiles discovered · automatic scanning active";
  setStatus("monitoring");render();
 }catch(e){setStatus("offline");summary.textContent=e.message;content.innerHTML='<div class="empty"><strong>Discord connection unavailable</strong>'+esc(e.message)+'<br><br>Pastikan tab Discord aktif, lalu tekan refresh.</div>'}
}
async function selectUser(id){
 let u=discovered[id]||saved[id];if(!u)return;
 selected={...u};page="detail";render();
 try{
  if(u.token){
   await discord({type:"DISPY_OPEN_USER",token:u.token});
   await new Promise(resolve=>setTimeout(resolve,500));
   const r=await discord({type:"DISPY_GET_SNAPSHOT"});
   if(r?.data?.openProfile){
    selected={...selected,...r.data.openProfile};
    mergeUser(selected);discovered[key(selected)]=selected;await persist();render();
   }
  }
 }catch(e){setStatus("partial")}
}
chrome.runtime.onMessage.addListener(message=>{
 if(message?.type==="DISPY_DISCOVERED_USERS")onDiscovered(message.users);
});
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>{page=b.dataset.page;selected=null;render()}));
$("#refresh").addEventListener("click",refresh);
content.addEventListener("click",async e=>{
 const item=e.target.closest("[data-user]");if(item){selectUser(item.dataset.user);return}
 const action=e.target.closest("[data-action]")?.dataset.action;
 if(action==="back"){page="home";selected=null;render()}
 if(action==="save"&&selected){mergeUser(selected);await persist();render()}
 if(action==="refresh-detail"){await refresh();if(selected){const match=discovered[key(selected)]||saved[key(selected)];if(match)selected=match;page="detail";render()}}
});
content.addEventListener("input",e=>{
 if(e.target.id!=="search")return;
 clearTimeout(searchTimer);
 const q=e.target.value.toLocaleLowerCase().trim();
 searchTimer=setTimeout(()=>{
  const box=content.querySelector(".user-list");if(!box)return;
  const matches=allUsers().filter(u=>(u.username||u.displayName||"").toLocaleLowerCase().includes(q));
  box.innerHTML=matches.map(userItem).join("")||'<div class="empty">Tidak ada username yang cocok pada pengguna yang sudah terdeteksi.</div>';
 },120);
});
(async()=>{await loadSaved();await refresh()})();
