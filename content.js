(() => {
  if (window.__dispyElementInstalled) return;
  window.__dispyElementInstalled = true;

  const seen = new Set();
  const pending = new Map();
  const candidateSelector = "img,video,audio,source,object,embed,iframe,link[href],a[href],image,use";
  const mediaExt = /\.(avif|apng|bmp|gif|ico|jpe?g|png|svg|webp|tiff?|mp3|m4a|aac|ogg|opus|wav|flac|mp4|m4v|mov|webm|mkv|avi|mpg|mpeg|pdf|zip|rar|7z|gz|woff2?|ttf|otf|eot|vtt|csv)(?:$|[?#])/i;
  let flushTimer = 0;
  let cssScanned = false;

  function queueAsset(url, meta = {}) {
    if (!url || typeof url !== "string") return;
    let absolute;
    try { absolute = new URL(url, document.baseURI).href; } catch { return; }
    if (/^(javascript:|chrome:|chrome-extension:|about:|data:text\/)/i.test(absolute)) return;
    if (!/^(https?:|blob:|data:image\/)/i.test(absolute)) return;

    const prior = pending.get(absolute);
    if (prior) {
      pending.set(absolute, { ...prior, ...meta });
      return;
    }
    if (seen.has(absolute)) return;
    seen.add(absolute);

    let filename = "";
    try { filename = decodeURIComponent(new URL(absolute).pathname.split("/").pop() || "asset"); } catch {}
    pending.set(absolute, {
      url: absolute, filename, mime: meta.mime || "",
      resourceType: meta.resourceType || "", source: meta.source || "DOM",
      element: meta.element || "", alt: meta.alt || "",
      width: meta.width || 0, height: meta.height || 0
    });
    if (!flushTimer) flushTimer = setTimeout(flushQueue, 180);
  }

  function flushQueue() {
    flushTimer = 0;
    if (!pending.size) return;
    const items = [...pending.values()];
    pending.clear();
    chrome.runtime.sendMessage({ type: "ASSETS_FOUND", items }).catch(() => {});
  }

  function inspectElement(el) {
    if (!(el instanceof Element)) return;
    const tag = el.tagName.toLowerCase();
    const attrs = ["src", "poster", "data", "href", "xlink:href"];
    for (const attr of attrs) {
      const value = el.getAttribute(attr);
      if (!value) continue;
      if (attr === "href" && tag === "a" && !mediaExt.test(value)) continue;
      queueAsset(value, {
        element: tag, alt: el.getAttribute("alt") || "",
        width: el.naturalWidth || el.width || 0,
        height: el.naturalHeight || el.height || 0,
        source: tag === "a" || tag === "link" ? "Link" : "DOM"
      });
    }
    const srcset = el.getAttribute("srcset");
    if (srcset) {
      for (const part of srcset.split(",")) {
        const candidate = part.trim().split(/\s+/)[0];
        if (candidate) queueAsset(candidate, { element: tag, source: "srcset" });
      }
    }
    const style = el.getAttribute("style") || "";
    for (const match of style.matchAll(/url\(["']?([^"')]+)["']?\)/gi)) {
      queueAsset(match[1], { element: tag, source: "inline CSS" });
    }
  }

  function scanCandidates(root) {
    if (!root) return;
    if (root instanceof Element && root.matches(candidateSelector)) inspectElement(root);
    if (root.querySelectorAll) {
      for (const el of root.querySelectorAll(candidateSelector)) inspectElement(el);
    }
  }

  function scanStylesheets() {
    if (cssScanned) return;
    cssScanned = true;
    for (const sheet of document.styleSheets) {
      let rules;
      try { rules = sheet.cssRules; } catch { continue; }
      for (const rule of rules || []) {
        const css = rule.cssText || "";
        for (const match of css.matchAll(/url\(["']?([^"')]+)["']?\)/gi)) {
          queueAsset(match[1], { element: "css", source: "CSS" });
        }
      }
    }
  }

  function initialScan() {
    const run = () => {
      scanCandidates(document);
      scanStylesheets();
      flushQueue();
    };
    if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 1800 });
    else setTimeout(run, 250);
  }

  initialScan();

  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === "attributes") {
        inspectElement(record.target);
      } else {
        for (const node of record.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE) scanCandidates(node);
        }
      }
    }
  });
  observer.observe(document.documentElement, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ["src", "href", "poster", "data", "srcset", "style", "xlink:href"]
  });

  try {
    const perf = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (mediaExt.test(entry.name || "")) {
          queueAsset(entry.name, { source: "Resource timing", element: "network" });
        }
      }
    });
    perf.observe({ type: "resource", buffered: true });
  } catch {}

  chrome.runtime.onMessage.addListener(msg => {
    if (msg?.type === "RESCAN") {
      cssScanned = false;
      if ("requestIdleCallback" in window) requestIdleCallback(() => {
        scanCandidates(document);
        scanStylesheets();
        flushQueue();
      }, { timeout: 1500 });
      else setTimeout(() => { scanCandidates(document); scanStylesheets(); flushQueue(); }, 100);
    }
  });

  window.addEventListener("pagehide", () => {
    if (flushTimer) clearTimeout(flushTimer);
    flushQueue();
  }, { once: true });
})();