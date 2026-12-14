const $=s=>document.querySelector(s);
const content=$("#content"),summary=$("#summary"),connection=$("#connection-label");
let page="home",selected=null,activeTabId=null,saved={},discovered={},selfProfile=null,searchTimer=null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const key=u=>u?.id||u?.avatar||u?.username;
const img=(url,cls="asset-image")=>url?'<img class="'+cls+'" src="'+esc(url)+'" alt="" loading="lazy">':"";
function status(v){connection.textContent=String(v||"").toUpperCase()}
async function connect(){
 const r=await chrome.runtime.sendMessage({type:"DISPY_CONNECT"});
 if(!r?.ok)throw new Error(r?.error||"Discord connection failed");
 activeTabId=r.tabId;status("connected");return r.tabId;
}
async function send(message){
 const tab=activeTabId||await connect();
 try{return await chrome.tabs.sendMessage(tab,message)}
 catch(e){activeTabId=null;throw new Error("Discord content script is not responding. Reconnect from the active Discord tab.")}
}
async function load(){
 const data=await chrome.storage.local.get(["dispyProfiles","dispyDiscovered"]);
 saved=data.dispyProfiles||{};discovered=data.dispyDiscovered||{};
}
async function persist(){await chrome.storage.local.set({dispyProfiles:saved,dispyDiscovered:discovered})}
function merge(u,target=saved){
 if(!u)return;const id=key(u);if(!id)return;
 const prev=target[id]||{};
 target[id]={...prev,...u,id:u.id||prev.id||"",firstSeen:prev.firstSeen||Date.now(),lastSeen:Date.now()};
}
function users(){return Object.values({...discovered,...saved}).filter(u=>u.source!=="self-account-panel").sort((a,b)=>(b.lastSeen||b.updatedAt||0)-(a.lastSeen||a.updatedAt||0))}
function card(u){
 const name=u.displayName&&u.displayName!=="Unknown user"?u.displayName:(u.username&&u.username!=="Not detected"?u.username:"Unknown user");
 const handle=u.username&&u.username!=="Not detected"?"@"+u.username:"ID "+String(u.id||"").slice(-6);
 return '<button class="user-card" data-user="'+esc(key(u))+'">'+img(u.avatar,"user-avatar")+'<span class="user-copy"><b title="'+esc(name)+'">'+esc(name)+'</b><small>'+esc(handle)+'</small></span><span class="user-status '+(u.status==="Online"?"online":"")+'">'+esc(u.status||"")+'</span></button>';
}
function overview(){
 const list=users();
 return '<div class="section-head"><h2>Detected profiles</h2><span class="count">'+list.length+' DISCOVERED</span></div><div class="search-wrap"><input id="search" type="search" placeholder="Search discovered username…" autocomplete="off"></div>'+
 (list.length?'<div class="user-grid">'+list.map(card).join("")+'</div>':'<div class="empty">No profiles detected yet. Scroll a Discord member list or open a user profile.</div>');
}
function imageTiles(items,empty){
 const list=(items||[]).filter(x=>x.url);
 return list.length?'<div class="media-grid">'+list.map(x=>'<div class="media-tile">'+img(x.url)+'<span title="'+esc(x.name)+'">'+esc(x.name||"Profile asset")+'</span></div>').join("")+'</div>':'<p class="empty-inline">'+empty+'</p>';
}
function activityTiles(items){
 return (items||[]).length?'<div class="activity-list">'+items.map(a=>'<div class="activity-card">'+img(a.image,"activity-icon")+'<div><b>'+esc(a.name||"Activity")+'</b><span>'+esc(a.details||"")+'</span><small>'+esc(a.state||"")+'</small></div></div>').join("")+'</div>':'<p class="empty-inline">No activity visible in the opened profile.</p>';
}
function field(label,value){return '<div class="field"><span>'+esc(label)+'</span><b>'+esc(value||"Not detected")+'</b></div>'}
function detail(u,isSelf=false){
 const banner=u.banner?'<img class="profile-banner-image" src="'+esc(u.banner)+'" alt="">':'';
 const color=u.bannerColor&&u.bannerColor!=="Not detected"?u.bannerColor:"linear-gradient(120deg,#242a20,#171a1e)";
 const badges=u.badges||[];
 return '<button class="back" data-action="back">‹ Back</button>'+
 '<section class="profile-cover" style="--cover-color:'+esc(color)+'">'+banner+img(u.avatar,"profile-avatar")+'<div class="profile-heading"><h2 title="'+esc(u.displayName)+'">'+esc(u.displayName||"Unknown user")+'</h2><span>'+esc(u.username||"")+'</span><small>'+esc(u.id||"")+'</small></div></section>'+
 '<div class="profile-actions"><button data-action="save">'+(saved[key(u)]?"SAVED ✓":"SAVE PROFILE")+'</button><button data-action="refresh">↻ REFRESH</button><button data-action="avatar">DOWNLOAD AVATAR</button>'+(u.banner?'<button data-action="banner">DOWNLOAD BANNER</button>':"")+'</div>'+
 '<section class="panel"><header>ACCOUNT</header><div class="field-grid">'+field("Presence",u.status)+field("Privacy",u.privacy)+field("Nitro",u.nitro)+field("User ID",u.id)+'</div></section>'+
 '<section class="panel"><header>PROFILE LOOK</header><div class="field-grid">'+field("Banner color",u.bannerColor)+field("Name font",u.nameStyle?.font)+field("Name color",u.nameStyle?.color)+field("Name gradient",u.nameStyle?.gradient)+field("Profile background",u.backgroundColor)+'</div>'+
 '<div class="look-previews">'+img(u.avatar,"look-avatar")+(u.banner?img(u.banner,"look-banner"):'<div class="no-banner" style="background:'+esc(color)+'">No banner image</div>')+'</div></section>'+
 '<section class="panel"><header>BIO & STATUS</header><p class="bio">'+esc(u.bio||"Not detected")+'</p>'+field("Custom status",u.customStatus)+'</section>'+
 '<section class="panel"><header>BADGES <small>'+badges.length+'</small></header>'+imageTiles(badges,"No badge artwork detected in this profile view.")+'</section>'+
 '<section class="panel"><header>EQUIPPED PROFILE ITEMS</header><h3>Avatar decorations</h3>'+imageTiles(u.decorations,"No avatar decoration detected.")+'<h3>Profile effects</h3>'+imageTiles(u.effects,"No profile effect detected.")+'<h3>Avatar frames</h3>'+imageTiles(u.frames,"No frame detected.")+'</section>'+
 '<section class="panel"><header>WISHLIST</header>'+imageTiles(u.wishlist,"No wishlist artwork detected.")+'</section>'+
 '<section class="panel"><header>ACTIVITY</header>'+activityTiles(u.activity)+'</section>';
}
function render(){
 document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
 if(page==="home")content.innerHTML=overview();
 else if(page==="saved"){
  const list=Object.values(saved).sort((a,b)=>(b.lastSeen||0)-(a.lastSeen||0));
  content.innerHTML='<div class="section-head"><h2>Saved profiles</h2><span class="count">'+list.length+' SAVED</span></div>'+(list.length?'<div class="user-grid">'+list.map(card).join("")+'</div>':'<div class="empty">No saved profiles yet.</div>');
 }else if(page==="myprofile")content.innerHTML=selfProfile?detail(selfProfile,true):'<div class="empty">Open My Profile and press refresh to load your account details.</div>';
 else content.innerHTML=selected?detail(selected):overview();
}
async function refresh(){
 try{
  await connect();
  const r=await send({type:"DISPY_GET_SNAPSHOT"});
  if(!r?.ok)throw new Error(r?.error||"Could not read Discord snapshot");
  const data=r.data||{};
  if(data.self){selfProfile={...(selfProfile||{}),...data.self};}
  for(const u of data.users||[]){merge(u,discovered);if(saved[key(u)])merge(u,saved)}
  if(data.openProfile?.id){merge(data.openProfile,discovered);if(saved[key(data.openProfile)])merge(data.openProfile,saved);if(page==="detail")selected={...selected,...data.openProfile};}
  await persist();
  summary.textContent=users().length+" profiles discovered · automatic scanning active";
  status("monitoring");render();
 }catch(e){status("offline");summary.textContent=e.message;content.innerHTML='<div class="empty"><b>Discord connection unavailable</b><p>'+esc(e.message)+'</p><small>Open Discord in the active tab and press refresh.</small></div>'}
}
async function openUser(u){
 selected={...u};page="detail";render();
 try{
  if(u.token)await send({type:"DISPY_OPEN_USER",token:u.token});
  await new Promise(resolve=>setTimeout(resolve,650));
  const r=await send({type:"DISPY_GET_SNAPSHOT"});
  if(r?.data?.openProfile?.id){
   selected={...selected,...r.data.openProfile};
   merge(selected,discovered);if(saved[key(selected)])merge(selected,saved);
   await persist();render();
  }
 }catch(e){console.warn("Dispy profile detail:",e)}
}
async function openMyProfile(){
 page="myprofile";render();
 try{
  await send({type:"DISPY_OPEN_SELF"});
  await new Promise(resolve=>setTimeout(resolve,650));
  const r=await send({type:"DISPY_GET_SNAPSHOT"});
  if(r?.data?.openProfile?.id){selfProfile={...selfProfile,...r.data.openProfile};await persist();}
  render();
 }catch(e){content.innerHTML='<div class="empty">'+esc(e.message)+'</div>'}
}
chrome.runtime.onMessage.addListener(m=>{
 if(m?.type==="DISPY_DISCOVERED_USERS"){
  for(const u of m.users||[]){merge(u,discovered);if(saved[key(u)])merge(u,saved);}
  persist().then(()=>{summary.textContent=users().length+" profiles discovered · automatic scanning active";if(page==="home"||page==="saved")render()});
 }
});
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>{
 page=b.dataset.page;selected=null;
 if(page==="myprofile")openMyProfile();else render();
}));
$("#refresh").addEventListener("click",refresh);
content.addEventListener("click",async e=>{
 const cardEl=e.target.closest("[data-user]");
 if(cardEl){const u=discovered[cardEl.dataset.user]||saved[cardEl.dataset.user];if(u)openUser(u);return;}
 const action=e.target.closest("[data-action]")?.dataset.action;
 if(action==="back"){page="home";selected=null;render();}
 if(action==="save"&&selected){merge(selected);await persist();render();}
 if(action==="refresh"){await refresh();if(page==="detail"&&selected)openUser(selected);}
 if(action==="avatar"&&selected?.avatar)chrome.runtime.sendMessage({type:"DISPY_DOWNLOAD",url:selected.avatar,filename:"dispy-avatar-"+(selected.username||selected.id)});
 if(action==="banner"&&selected?.banner)chrome.runtime.sendMessage({type:"DISPY_DOWNLOAD",url:selected.banner,filename:"dispy-banner-"+(selected.username||selected.id)});
});
content.addEventListener("input",e=>{
 if(e.target.id!=="search")return;
 clearTimeout(searchTimer);const q=e.target.value.toLowerCase().trim();
 searchTimer=setTimeout(()=>{
  const box=content.querySelector(".user-grid");if(!box)return;
  box.innerHTML=users().filter(u=>(u.username||"").toLowerCase().includes(q)||(u.displayName||"").toLowerCase().includes(q)).map(card).join("");
 },120);
});
(async()=>{await load();await refresh()})();
