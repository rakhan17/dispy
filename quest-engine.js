(() => {
  if (window.__DISPY_QUEST_ENGINE_ACTIVE__) return;
  window.__DISPY_QUEST_ENGINE_ACTIVE__ = true;
  const emit = (type, data = {}) => window.postMessage({ source: "DISPY_QUEST_ENGINE", type, data }, "*");
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const supported = ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE", "PLAY_ON_DESKTOP", "STREAM_ON_DESKTOP", "PLAY_ACTIVITY"];
  function getWebpack() {
    const chunks = window.webpackChunkdiscord_app;
    if (!chunks) throw new Error("Discord belum selesai dimuat. Refresh halaman Discord lalu coba lagi.");
    let req;
    chunks.push([[Symbol("dispy")], {}, r => { req = r; }]);
    chunks.pop();
    if (!req?.c) throw new Error("Discord module registry belum tersedia.");
    return req;
  }
  function findModule(req, predicate) {
    for (const mod of Object.values(req.c)) {
      const exp = mod?.exports;
      if (!exp) continue;
      for (const candidate of [exp, exp.Z, exp.ZP, exp.A, exp.Ay]) {
        try { if (candidate && predicate(candidate)) return candidate; } catch {}
      }
    }
    return null;
  }
  function getStores() {
    const req = getWebpack();
    const quests = findModule(req, m => m.__proto__?.getQuest && m.quests instanceof Map);
    const apiModule = findModule(req, m => m.get && m.post);
    const channels = findModule(req, m => m.getSortedPrivateChannels);
    const guildChannels = findModule(req, m => m.getAllGuilds && m.getSFWDefaultChannel);
    const api = apiModule?.Bo || apiModule?.tn || apiModule;
    if (!quests || !api?.post) throw new Error("Quest store/API Discord tidak ditemukan. Discord mungkin baru saja diperbarui.");
    return { quests, api, channels, guildChannels };
  }
  function listQuests(stores) {
    return [...stores.quests.quests.values()].filter(q => {
      const cfg = q.config?.taskConfig || q.config?.taskConfigV2;
      const tasks = cfg?.tasks || {};
      return q.userStatus?.enrolledAt && !q.userStatus?.completedAt &&
        new Date(q.config?.expiresAt || 0).getTime() > Date.now() &&
        supported.some(type => tasks[type] != null);
    }).map(q => {
      const cfg = q.config.taskConfig || q.config.taskConfigV2;
      const type = supported.find(t => cfg.tasks?.[t] != null);
      const target = Number(cfg.tasks[type]?.target || 0);
      const progress = Number(q.userStatus?.progress?.[type]?.value ?? q.userStatus?.streamProgressSeconds ?? 0);
      return { id: q.id, name: q.config?.messages?.questName || "Discord Quest", type, target, progress, completed: progress >= target };
    });
  }
  async function scan() {
    try {
      const quests = listQuests(getStores());
      emit("LIST", { quests });
      return quests;
    } catch (error) { emit("ERROR", { message: error.message }); return []; }
  }
  async function run() {
    try {
      const stores = getStores();
      const quests = listQuests(stores);
      emit("START", { total: quests.length });
      if (!quests.length) { emit("FINISH", { message: "Tidak ada Quest aktif yang memenuhi syarat." }); return; }
      for (const item of quests) {
        if (item.completed) continue;
        const quest = stores.quests.getQuest(item.id);
        const cfg = quest.config.taskConfig || quest.config.taskConfigV2;
        const task = cfg.tasks[item.type];
        let progress = item.progress;
        emit("QUEST_START", { ...item });
        while (progress < item.target) {
          if (item.type.startsWith("WATCH_VIDEO")) {
            const next = Math.min(item.target, progress + 1);
            const result = await stores.api.post({ url: `/quests/${item.id}/video-progress`, body: { timestamp: next } });
            progress = Number(result?.body?.progress?.[item.type]?.value ?? next);
          } else {
            const channel = stores.channels?.getSortedPrivateChannels?.()?.[0]?.id;
            const guilds = Object.values(stores.guildChannels?.getAllGuilds?.() || {});
            const voiceChannel = guilds.find(g => g?.VOCAL?.length)?.VOCAL?.[0]?.channel?.id;
            const streamKey = channel ? `call:${channel}:1` : voiceChannel ? `call:${voiceChannel}:1` : `call:${item.id}:1`;
            const result = await stores.api.post({ url: `/quests/${item.id}/heartbeat`, body: { stream_key: streamKey, terminal: false } });
            progress = Number(result?.body?.progress?.[item.type]?.value ?? progress);
          }
          emit("PROGRESS", { ...item, progress, target: item.target, completed: progress >= item.target });
          if (progress < item.target) await wait(item.type.startsWith("WATCH_VIDEO") ? 1200 : 20000);
        }
        if (!item.type.startsWith("WATCH_VIDEO")) {
          const channel = stores.channels?.getSortedPrivateChannels?.()?.[0]?.id || `call:${item.id}`;
          await stores.api.post({ url: `/quests/${item.id}/heartbeat`, body: { stream_key: typeof channel === "string" && channel.startsWith("call:") ? channel : `call:${channel}:1`, terminal: true } });
        } else {
          await stores.api.post({ url: `/quests/${item.id}/video-progress`, body: { timestamp: item.target } });
        }
        emit("PROGRESS", { ...item, progress: item.target, target: item.target, completed: true });
        emit("QUEST_DONE", { ...item, progress: item.target, completed: true });
      }
      emit("FINISH", { message: "Antrean Quest selesai diproses." });
    } catch (error) { emit("ERROR", { message: error.message || "Gagal menjalankan Quest." }); }
    finally { window.__DISPY_QUEST_ENGINE_ACTIVE__ = false; }
  }
  window.addEventListener("message", event => {
    if (event.source !== window || event.data?.source !== "DISPY_QUEST_BRIDGE") return;
    if (event.data.type === "SCAN") scan();
  });
  emit("READY", {});
  run();
})();