(() => {
  if (window.__DISPY_QUEST_ENGINE_INSTALLED__) return;
  window.__DISPY_QUEST_ENGINE_INSTALLED__ = true;
  const supported = ["WATCH_VIDEO", "WATCH_VIDEO_ON_MOBILE", "PLAY_ON_DESKTOP", "STREAM_ON_DESKTOP", "PLAY_ACTIVITY"];
  let cancelled = false, running = false;
  const emit = (type, data = {}) => window.postMessage({ source: "DISPY_QUEST_ENGINE", type, data }, "*");
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  function getWebpack() {
    const chunks = window.webpackChunkdiscord_app;
    if (!chunks) throw new Error("Discord belum selesai dimuat. Refresh halaman Discord lalu coba lagi.");
    let req; chunks.push([[Symbol("dispy")], {}, r => { req = r; }]); chunks.pop();
    if (!req?.c) throw new Error("Registry modul Discord belum tersedia.");
    return req;
  }
  function findModule(req, predicate) {
    for (const mod of Object.values(req.c)) {
      const exp = mod?.exports; if (!exp) continue;
      for (const item of [exp, exp.Z, exp.ZP, exp.A, exp.Ay]) {
        try { if (item && predicate(item)) return item; } catch {}
      }
    }
    return null;
  }
  function stores() {
    const req = getWebpack();
    const quests = findModule(req, m => m.__proto__?.getQuest && m.quests instanceof Map);
    const mod = findModule(req, m => m.get && m.post);
    const channels = findModule(req, m => m.getSortedPrivateChannels);
    const guilds = findModule(req, m => m.getAllGuilds && m.getSFWDefaultChannel);
    const api = mod?.Bo || mod?.tn || mod;
    if (!quests || !api?.post) throw new Error("Modul Quest Discord tidak ditemukan. Coba refresh Discord.");
    return { quests, api, channels, guilds };
  }
  function activeQuests(s) {
    return [...s.quests.quests.values()].filter(q => {
      const tasks = (q.config?.taskConfig || q.config?.taskConfigV2)?.tasks || {};
      return q.userStatus?.enrolledAt && !q.userStatus?.completedAt &&
        new Date(q.config?.expiresAt || 0).getTime() > Date.now() && supported.some(t => tasks[t] != null);
    }).map(q => {
      const tasks = (q.config.taskConfig || q.config.taskConfigV2).tasks;
      const type = supported.find(t => tasks[t] != null);
      const target = Number(tasks[type]?.target || 0);
      const progress = Number(q.userStatus?.progress?.[type]?.value ?? q.userStatus?.streamProgressSeconds ?? 0);
      return { id:q.id, name:q.config?.messages?.questName || "Discord Quest", type, target, progress, completed:progress>=target };
    });
  }
  async function scan() {
    try { emit("LIST", { quests:activeQuests(stores()) }); }
    catch (e) { emit("ERROR", { message:e.message }); }
  }
  async function run() {
    if (running) return;
    running = true; cancelled = false;
    try {
      const s = stores(), list = activeQuests(s);
      emit("START", { total:list.length });
      if (!list.length) { emit("FINISH", { message:"Tidak ada Quest aktif yang bisa diproses." }); return; }
      for (const item of list) {
        if (cancelled) break;
        if (item.completed) continue;
        let progress = item.progress;
        emit("QUEST_START", item);
        while (progress < item.target && !cancelled) {
          if (item.type.startsWith("WATCH_VIDEO")) {
            const next = Math.min(item.target, progress + 1);
            const res = await s.api.post({url:`/quests/${item.id}/video-progress`,body:{timestamp:next}});
            progress = Number(res?.body?.progress?.[item.type]?.value ?? next);
          } else {
            const privateChannel = s.channels?.getSortedPrivateChannels?.()?.[0]?.id;
            const guildList = Object.values(s.guilds?.getAllGuilds?.() || {});
            const voiceChannel = guildList.find(g=>g?.VOCAL?.length)?.VOCAL?.[0]?.channel?.id;
            const streamKey = privateChannel ? `call:${privateChannel}:1` : voiceChannel ? `call:${voiceChannel}:1` : `call:${item.id}:1`;
            const res = await s.api.post({url:`/quests/${item.id}/heartbeat`,body:{stream_key:streamKey,terminal:false}});
            progress = Number(res?.body?.progress?.[item.type]?.value ?? progress);
          }
          emit("PROGRESS", {...item,progress,target:item.target,completed:progress>=item.target});
          if (progress < item.target && !cancelled) await wait(item.type.startsWith("WATCH_VIDEO")?1200:20000);
        }
        if (cancelled) break;
        if (item.type.startsWith("WATCH_VIDEO")) {
          await s.api.post({url:`/quests/${item.id}/video-progress`,body:{timestamp:item.target}});
        } else {
          const channel = s.channels?.getSortedPrivateChannels?.()?.[0]?.id || item.id;
          await s.api.post({url:`/quests/${item.id}/heartbeat`,body:{stream_key:`call:${channel}:1`,terminal:true}});
        }
        emit("QUEST_DONE", {...item,progress:item.target,completed:true});
      }
      emit(cancelled?"STOPPED":"FINISH", {message:cancelled?"Antrean dihentikan.":"Antrean Quest selesai diproses."});
    } catch(e) { emit("ERROR", {message:e.message || "Gagal menjalankan Quest."}); }
    finally { running=false; }
  }
  window.addEventListener("message", e => {
    if (e.source!==window || e.data?.source!=="DISPY_QUEST_BRIDGE") return;
    if (e.data.type==="SCAN") scan();
    if (e.data.type==="RUN") run();
    if (e.data.type==="STOP") cancelled=true;
  });
  emit("READY", {});
})();