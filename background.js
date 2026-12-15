const HOSTS=new Set(["discord.com","canary.discord.com","ptb.discord.com"]);
async function activeDiscordTab(){
 const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});
 if(!tab?.id||!tab.url)throw new Error("Buka Discord Web di tab aktif terlebih dahulu.");
 if(!HOSTS.has(new URL(tab.url).hostname))throw new Error("Tab aktif bukan Discord Web.");
 return tab;
}
async function prepare(tab){
 await chrome.scripting.executeScript({target:{tabId:tab.id},files:["quest-engine.js"],world:"MAIN"});
}
chrome.runtime.onInstalled.addListener(()=>chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true}).catch(()=>{}));
chrome.runtime.onStartup.addListener(()=>chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true}).catch(()=>{}));
chrome.runtime.onMessage.addListener((m,s,respond)=>{
 if(!["DISPY_QUEST_SCAN","DISPY_QUEST_RUN","DISPY_QUEST_STOP"].includes(m?.type))return;
 (async()=>{
  try{
   const tab=await activeDiscordTab();await prepare(tab);
   const type=m.type==="DISPY_QUEST_SCAN"?"DISPY_QUEST_SCAN_PAGE":m.type==="DISPY_QUEST_RUN"?"DISPY_QUEST_RUN_PAGE":"DISPY_QUEST_STOP_PAGE";
   await chrome.tabs.sendMessage(tab.id,{type});
   respond({ok:true,tabId:tab.id});
  }catch(e){respond({ok:false,error:e.message||"Tidak dapat menghubungi Discord."});}
 })();return true;
});