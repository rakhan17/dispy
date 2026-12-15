const $=s=>document.querySelector(s);
const state={quests:[],running:false,tabId:null};
const labels={WATCH_VIDEO:"WATCH VIDEO",WATCH_VIDEO_ON_MOBILE:"WATCH ON MOBILE",PLAY_ON_DESKTOP:"PLAY ON DESKTOP",STREAM_ON_DESKTOP:"STREAM ON DESKTOP",PLAY_ACTIVITY:"PLAY ACTIVITY"};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function status(text,online=false){$("#status").classList.toggle("online",online);$("#status span").textContent=text;}
function render(){
 const done=state.quests.filter(q=>q.completed).length;
 const running=state.quests.filter(q=>!q.completed&&q.progress>0).length;
 $("#total").textContent=state.quests.length;$("#done").textContent=done;$("#running").textContent=running;
 $("#subtitle").textContent=state.running?"Quest sedang diproses":state.quests.length+" Quest terdeteksi";
 $("#push").disabled=state.running||!state.quests.some(q=>!q.completed);
 $("#stop").disabled=!state.running;
 if(!state.quests.length){$("#quest-list").innerHTML='<div class="empty"><span class="empty-icon">✦</span><b>Belum ada Quest</b><p>Buka Discord Quest Home, lalu tekan refresh.</p></div>';return;}
 $("#quest-list").innerHTML=state.quests.map(q=>{const pct=q.target?Math.min(100,Math.round(q.progress/q.target*100)):0;return '<article class="quest" data-id="'+esc(q.id)+'"><div class="quest-top"><div><div class="quest-name">'+esc(q.name)+'</div><div class="quest-type">'+esc(labels[q.type]||q.type||"DISCORD QUEST")+'</div></div><span class="pill '+(q.completed?"done":"")+'">'+(q.completed?"COMPLETED":q.progress>0?"IN PROGRESS":"READY")+'</span></div><div class="progress-meta"><span>Progress</span><span>'+Math.floor(q.progress||0)+' / '+Math.floor(q.target||0)+' sec</span></div><div class="track"><div class="fill" style="width:'+pct+'%"></div></div></article>';}).join("");
}
async function scan(){
 status("Connecting…");
 const result=await chrome.runtime.sendMessage({type:"DISPY_QUEST_SCAN"});
 if(!result?.ok){status("Not connected");$("#subtitle").textContent=result?.error||"Buka Discord Web terlebih dahulu";return;}
 state.tabId=result.tabId;status("Connected",true);
}
$("#refresh").addEventListener("click",scan);
$("#push").addEventListener("click",async()=>{
 state.running=true;render();status("Running",true);
 const result=await chrome.runtime.sendMessage({type:"DISPY_QUEST_RUN"});
 if(!result?.ok){state.running=false;status("Error");$("#subtitle").textContent=result?.error||"Gagal memulai Quest";render();}
 else state.tabId=result.tabId;
});
$("#stop").addEventListener("click",async()=>{await chrome.runtime.sendMessage({type:"DISPY_QUEST_STOP"});});
chrome.runtime.onMessage.addListener(message=>{
 if(message?.type!=="DISPY_QUEST_EVENT")return;
 const {type,data={}}=message.event||{};
 if(type==="LIST"){state.quests=data.quests||[];status("Connected",true);render();}
 if(type==="START"){state.running=true;render();}
 if(type==="QUEST_START"||type==="PROGRESS"||type==="QUEST_DONE"){
  const i=state.quests.findIndex(q=>q.id===data.id);
  if(i>=0)state.quests[i]={...state.quests[i],...data};
  render();
 }
 if(type==="FINISH"||type==="STOPPED"){state.running=false;status("Connected",true);$("#subtitle").textContent=data.message||"Queue finished";render();}
 if(type==="ERROR"){state.running=false;status("Error");$("#subtitle").textContent=data.message||"Quest error";render();}
});
scan();