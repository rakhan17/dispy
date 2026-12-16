const $=id=>document.getElementById(id);
let assets=new Map(),tabId=null;
function classify(a){
 const mime=(a.mime||"").toLowerCase(),url=(a.url||"").toLowerCase();
 if(mime.startsWith("image/")||/\\.(png|jpe?g|gif|svg|webp|avif|bmp|ico)(?:[?#]|$)/.test(url))return "image";
 if(mime.startsWith("video/")||/\\.(mp4|m4v|mov|webm|mkv|avi)(?:[?#]|$)/.test(url))return "video";
 if(mime.startsWith("audio/")||/\\.(mp3|m4a|aac|ogg|opus|wav|flac)(?:[?#]|$)/.test(url))return "audio";
 if(mime.includes("pdf")||/\\.pdf(?:[?#]|$)/.test(url))return "document";
 if(mime.startsWith("font/")||/\\.(woff2?|ttf|otf|eot)(?:[?#]|$)/.test(url))return "font";
 return "other";
}
function filename(a){return a.filename||(()=>{try{return decodeURIComponent(new URL(a.url).pathname.split("/").pop())||"Unnamed asset"}catch{return "Unnamed asset"}})();}
function render(){
 const q=$("search").value.toLowerCase(),filter=$("filter").value;
 const all=[...assets.values()],shown=all.filter(a=>(filter==="all"||classify(a)===filter)&&(!q||[a.url,filename(a),a.mime,a.source].join(" ").toLowerCase().includes(q)));
 $("total").textContent=all.length;$("images").textContent=all.filter(a=>classify(a)==="image").length;$("media").textContent=all.filter(a=>["video","audio","document","other","font"].includes(classify(a))).length;$("countLabel").textContent=shown.length+" ITEMS";
 $("status").textContent=all.length? "Live scan · "+all.length+" discovered":"Scanning current page";
 if(!shown.length){$("results").innerHTML='<div class="empty"><div class="symbol">◈</div><strong>No matching assets</strong><p>Try another filter or reload the page.</p></div>';return;}
 $("results").innerHTML=shown.map((a,i)=>{const type=classify(a),name=filename(a),preview=type==="image"?'<img loading="lazy" src="'+escapeAttr(a.url)+'">':type==="video"?"▶":type==="audio"?"♫":type==="document"?"PDF":type==="font"?"Aa":"◇";
 return '<article class="asset"><div class="preview">'+preview+'</div><div class="meta"><div class="name" title="'+escapeAttr(name)+'">'+escapeHtml(name)+'</div><div class="sub" title="'+escapeAttr(a.url)+'">'+escapeHtml(new URL(a.url).hostname+' · '+(a.source||"Page"))+'</div><span class="tag">'+type.toUpperCase()+(a.mime?' · '+escapeHtml(a.mime):"")+'</span></div><button class="get" data-index="'+i+'">↓ Save</button></article>';
 }).join("");
 [...$("results").querySelectorAll(".get")].forEach((b,i)=>b.addEventListener("click",()=>download(shown[i])));
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
const escapeAttr=escapeHtml;
function download(a){chrome.runtime.sendMessage({type:"DOWNLOAD_ASSET",item:{...a,filename:filename(a)}},r=>{if(!r?.ok)$("status").textContent="Download failed: "+(r?.error||"unknown error");else $("status").textContent="Download started";});}
async function init(){
 const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});tabId=tab?.id;
 if(tabId!=null){chrome.runtime.sendMessage({type:"GET_ASSETS",tabId},r=>{(r?.items||[]).forEach(a=>assets.set(a.url,a));render();});chrome.tabs.sendMessage(tabId,{type:"RESCAN"}).catch(()=>{});}
 render();
}
chrome.runtime.onMessage.addListener(msg=>{if(msg?.type==="ASSET_UPDATE"&&msg.tabId===tabId){assets.set(msg.item.url,msg.item);render();}});
$("search").addEventListener("input",render);$("filter").addEventListener("change",render);
$("rescan").addEventListener("click",()=>{if(tabId!=null)chrome.tabs.sendMessage(tabId,{type:"RESCAN"}).catch(()=>{});$("status").textContent="Rescanning…";});
$("downloadAll").addEventListener("click",()=>{const list=[...assets.values()];list.forEach((a,i)=>setTimeout(()=>download(a),i*350));});
init();