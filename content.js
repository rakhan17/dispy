(() => {
  if (window.__dispyElementInstalled) return;
  window.__dispyElementInstalled = true;
  const seen = new Set();
  const mediaExt = /\\.(avif|apng|bmp|gif|ico|jpe?g|png|svg|webp|tiff?|mp3|m4a|aac|ogg|opus|wav|flac|mp4|m4v|mov|webm|mkv|avi|mpg|mpeg|pdf|zip|rar|7z|gz|woff2?|ttf|otf|eot|vtt|csv)(?:$|[?#])/i;
  const mediaMime = /^(image\\/|audio\\/|video\\/|font\\/|application\\/(pdf|octet-stream|zip|x-zip|vnd\\.)|text\\/(vtt|csv))/i;
  function emit(url, meta={}) {
    if (!url || typeof url!=="string") return;
    let absolute;
    try { absolute = new URL(url, document.baseURI).href; } catch { return; }
    if (/^(javascript:|chrome:|chrome-extension:|about:|data:text\\/)/i.test(absolute) || seen.has(absolute)) return;
    if (!/^(https?:|blob:|data:image\\/)/i.test(absolute)) return;
    seen.add(absolute);
    let filename=""; try { filename=decodeURIComponent(new URL(absolute).pathname.split("/").pop() || "asset"); } catch {}
    chrome.runtime.sendMessage({type:"ASSET_FOUND",item:{url:absolute,filename,mime:meta.mime||"",resourceType:meta.resourceType||"",source:meta.source||"DOM",element:meta.element||"",alt:meta.alt||"",width:meta.width||0,height:meta.height||0}}).catch(()=>{});
  }
  function inspect(root=document) {
    const elements = [];
    if (root instanceof Element) elements.push(root);
    if (root.querySelectorAll) elements.push(...root.querySelectorAll("*"));
    for (const el of elements) {
      const tag=el.tagName?.toLowerCase();
      for (const attr of ["src","href","poster","data","xlink:href","srcset"]) {
        const value=el.getAttribute?.(attr); if (!value) continue;
        if (attr==="srcset") value.split(",").forEach(part=>emit(part.trim().split(/\\s+/)[0],{element:tag,source:"srcset"}));
        else if (["href","xlink:href"].includes(attr) && tag==="a" && !mediaExt.test(value)) continue;
        else emit(value,{element:tag,alt:el.getAttribute?.("alt"),width:el.naturalWidth||el.width,height:el.naturalHeight||el.height});
      }
      if (el.getAttribute) for (const attr of ["style"]) {
        const css=el.getAttribute(attr)||""; for (const match of css.matchAll(/url\\(["']?([^"')]+)["']?\\)/gi)) emit(match[1],{element:tag,source:"inline CSS"});
      }
      if (el instanceof SVGElement) {
        for (const node of el.querySelectorAll?.("image,use")||[]) emit(node.getAttribute("href")||node.getAttribute("xlink:href"),{element:"svg",source:"SVG"});
      }
    }
    try {
      for (const sheet of document.styleSheets) {
        let rules; try {rules=sheet.cssRules;} catch {continue;}
        for (const rule of rules||[]) {
          const css=rule.cssText||"";
          for (const match of css.matchAll(/url\\(["']?([^"')]+)["']?\\)/gi)) emit(match[1],{element:"css",source:"CSS"});
        }
      }
    } catch {}
  }
  inspect();
  const observer=new MutationObserver(records=>records.forEach(r=>{
    if(r.type==="childList") r.addedNodes.forEach(n=>{if(n.nodeType===1) inspect(n);});
    else if(r.type==="attributes") inspect(r.target);
  }));
  observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["src","href","poster","data","srcset","style","xlink:href"]});
  try {
    const perf=new PerformanceObserver(list=>list.getEntries().forEach(e=>{
      const name=e.name||""; if(mediaExt.test(name)) emit(name,{source:"Resource timing"});
    }));
    perf.observe({type:"resource",buffered:true});
  } catch {}
  chrome.runtime.onMessage.addListener(msg=>{if(msg?.type==="RESCAN") inspect();});
  // Capture media added through object URLs while they remain referenced in the DOM.
  setInterval(()=>{document.querySelectorAll("img,video,audio,source,object,embed,iframe").forEach(el=>{
    for(const a of ["src","href","poster","data"]) if(el[a] && String(el[a]).startsWith("blob:")) emit(el[a],{element:el.tagName.toLowerCase(),source:"Blob URL"});
  });},2500);
})();