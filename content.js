(() => {
  if (window.__DISPY_QUEST_BRIDGE__) return;
  window.__DISPY_QUEST_BRIDGE__ = true;
  window.addEventListener("message", event => {
    if (event.source !== window || event.data?.source !== "DISPY_QUEST_ENGINE") return;
    chrome.runtime.sendMessage({type:"DISPY_QUEST_EVENT",event:event.data}).catch(()=>{});
  });
  chrome.runtime.onMessage.addListener(message => {
    if (message?.type === "DISPY_QUEST_SCAN_PAGE") window.postMessage({source:"DISPY_QUEST_BRIDGE",type:"SCAN"},"*");
    if (message?.type === "DISPY_QUEST_RUN_PAGE") window.postMessage({source:"DISPY_QUEST_BRIDGE",type:"RUN"},"*");
    if (message?.type === "DISPY_QUEST_STOP_PAGE") window.postMessage({source:"DISPY_QUEST_BRIDGE",type:"STOP"},"*");
  });
})();