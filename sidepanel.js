const $ = selector => document.querySelector(selector);
const content = $("#content");
const connection = $("#connection");
const connectionLabel = $("#connection-label");
let activeTab = "profile";
let activeTabId = null;
let snapshotData = null;
let searchTimer = null;

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}
function setConnection(state, label) {
  connection.className = "connection " + state;
  connectionLabel.textContent = label;
}
async function discordTab() {
  const result = await chrome.runtime.sendMessage({ type: "DISPY_GET_ACTIVE_TAB" });
  if (!result?.ok) throw new Error(result?.error || "Tab Discord tidak ditemukan.");
  activeTabId = result.tabId;
  return result.tabId;
}
async function sendToDiscord(message) {
  const tabId = activeTabId || await discordTab();
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    throw new Error("Content script belum aktif. Refresh tab Discord, lalu buka Dispy lagi.");
  }
}
async function refreshData() {
  content.innerHTML = '<div class="loading"><span class="spinner"></span> Membaca halaman Discord…</div>';
  try {
    await discordTab();
    const response = await sendToDiscord({ type: "DISPY_GET_SNAPSHOT" });
    if (!response?.ok) throw new Error(response?.error || "Gagal membaca Discord.");
    snapshotData = response.data;
    setConnection("connected", "Terhubung ke tab Discord");
    renderTab();
  } catch (error) {
    snapshotData = null;
    setConnection("error", "Discord belum terhubung");
    content.innerHTML = '<div class="error-state"><strong>Belum bisa membaca Discord</strong><p>' + escapeHTML(error.message) + '</p><p class="note">Buka discord.com di tab aktif, refresh halaman sekali setelah memasang Dispy, lalu tekan tombol refresh.</p></div>';
  }
}
function card(title, body) {
  return '<section class="card"><div class="card-title">' + title + '</div>' + body + '</section>';
}
function row(label, value) {
  return '<div class="row"><span class="row-label">' + escapeHTML(label) + '</span><span class="row-value">' + escapeHTML(value || "Tidak tersedia") + '</span></div>';
}
function profileView() {
  const user = snapshotData?.openProfile || snapshotData?.self;
  if (!user) return '<div class="empty">Panel akun belum terdeteksi. Pastikan Discord sudah terbuka dan kamu sudah login.</div>';
  const avatar = user.avatar ? '<img class="avatar" src="' + escapeHTML(user.avatar) + '" alt="Avatar">' : '<div class="avatar"></div>';
  const bannerStyle = user.banner ? ' style="background-image:url(&quot;' + escapeHTML(user.banner) + '&quot;)"' : "";
  const id = user.id || "Tidak terbaca dari URL avatar";
  return '<section class="card hero"><div class="banner"' + bannerStyle + '></div><div class="identity"><div class="avatar-row">' + avatar + '<span class="pill">' + (snapshotData.openProfile ? "OPEN PROFILE" : "MY ACCOUNT") + '</span></div><div class="display-name">' + escapeHTML(user.displayName || "Discord user") + '</div><div class="username">' + escapeHTML(user.username || "Username belum tersedia") + '</div>' + (user.bio ? '<div class="bio">' + escapeHTML(user.bio.slice(0, 500)) + '</div>' : '') + '<div class="actions">' + (user.avatar ? '<button class="button primary" data-download="avatar">Download avatar</button>' : '') + (user.banner ? '<button class="button" data-download="banner">Download banner</button>' : '') + '</div></div></section>' +
    card("Account details", '<div class="grid"><div class="stat"><div class="stat-label">User ID</div><div class="stat-value">' + escapeHTML(id) + '</div></div><div class="stat"><div class="stat-label">Data source</div><div class="stat-value">' + escapeHTML(user.source || "Visible page") + '</div></div></div><p class="note">' + escapeHTML(user.note || "Data yang tampil dibatasi pada informasi yang tersedia di halaman Discord.") + '</p>');
}
function styleView() {
  const user = snapshotData?.openProfile || snapshotData?.self;
  if (!user) return '<div class="empty">Belum ada profil yang bisa diperiksa.</div>';
  return card("Profile appearance", (user.banner ? '<img class="media-preview" src="' + escapeHTML(user.banner) + '" alt="Banner">' : '<p class="note">Banner tidak terdeteksi pada profil yang sedang terbuka.</p>') +
    row("Avatar URL", user.avatar ? "Tersedia" : "Tidak terdeteksi") +
    row("Banner URL", user.banner ? "Tersedia" : "Tidak terdeteksi") +
    '<p class="note">Dispy menampilkan aset yang memang dimuat oleh antarmuka Discord. Dekorasi avatar, efek profil, warna nama, wishlist, dan item privat tidak diasumsikan tersedia jika Discord tidak menampilkannya.</p>');
}
function activityView() {
  return card("Activity visibility", '<p class="note">Dispy belum mengakses aktivitas tersembunyi atau riwayat game privat. Aktivitas hanya dapat ditampilkan jika Discord menampilkannya secara terbuka di antarmuka yang sedang aktif.</p><p class="note">Buka profil pengguna di Discord untuk melihat informasi aktivitas yang memang ditampilkan di sana.</p>');
}
function searchView() {
  return card("Find visible users", '<input id="user-search" class="searchbox" type="search" autocomplete="off" spellcheck="false" placeholder="Cari nama dari halaman Discord…"><div class="search-results" id="search-results"><p class="note">Ketik minimal 2 karakter. Pencarian terbatas pada pengguna yang sudah dimuat di halaman Discord, bukan direktori global.</p></div>');
}
function renderTab() {
  document.querySelectorAll(".tab").forEach(button => button.classList.toggle("active", button.dataset.tab === activeTab));
  if (activeTab === "profile") content.innerHTML = profileView();
  if (activeTab === "style") content.innerHTML = styleView();
  if (activeTab === "activity") content.innerHTML = activityView();
  if (activeTab === "search") content.innerHTML = searchView();
}
function downloadAsset(kind) {
  const user = snapshotData?.openProfile || snapshotData?.self;
  const url = kind === "banner" ? user?.banner : user?.avatar;
  if (!url) return;
  const ext = url.match(/\.(gif|png|jpe?g|webp)(?:\?|$)/i)?.[1] || (url.includes("format=gif") ? "gif" : "png");
  const filename = "dispy-" + (kind === "banner" ? "banner" : "avatar") + (user.id ? "-" + user.id : "") + "." + ext;
  chrome.runtime.sendMessage({ type: "DISPY_DOWNLOAD", url, filename }).then(result => {
    if (!result?.ok) setConnection("error", result?.error || "Unduhan gagal");
    else setConnection("connected", "Unduhan dimulai");
  }).catch(error => setConnection("error", error.message));
}
async function runSearch(query) {
  const box = $("#search-results");
  if (!box) return;
  if (query.trim().length < 2) {
    box.innerHTML = '<p class="note">Ketik minimal 2 karakter untuk mencari pengguna yang sudah dimuat.</p>';
    return;
  }
  box.innerHTML = '<p class="note">Mencari…</p>';
  try {
    const response = await sendToDiscord({ type: "DISPY_SEARCH_USERS", query });
    if (!response?.ok) throw new Error(response?.error || "Pencarian gagal.");
    if (!response.results.length) {
      box.innerHTML = '<p class="note">Tidak ada hasil yang cocok di elemen Discord yang sedang dimuat.</p>';
      return;
    }
    box.innerHTML = response.results.map(user => '<div class="result" role="button" tabindex="0" data-token="' + escapeHTML(user.token) + '">' +
      (user.avatar ? '<img src="' + escapeHTML(user.avatar) + '" alt="">' : '<div class="avatar" style="width:36px;height:36px;border-radius:50%"></div>') +
      '<div><div class="result-name">' + escapeHTML(user.name) + '</div><div class="result-sub">' + escapeHTML(user.id || "ID tidak tersedia") + '</div></div></div>').join("");
  } catch (error) {
    box.innerHTML = '<p class="note">' + escapeHTML(error.message) + '</p>';
  }
}

document.querySelectorAll(".tab").forEach(button => button.addEventListener("click", () => {
  activeTab = button.dataset.tab;
  renderTab();
}));
$("#refresh").addEventListener("click", refreshData);
content.addEventListener("click", async event => {
  const download = event.target.closest("[data-download]");
  if (download) return downloadAsset(download.dataset.download);
  const result = event.target.closest("[data-token]");
  if (result) {
    try {
      const response = await sendToDiscord({ type: "DISPY_OPEN_SEARCH_RESULT", token: result.dataset.token });
      if (!response?.ok) setConnection("error", response?.error || "Tidak bisa membuka profil");
      else setConnection("connected", "Profil dipilih di Discord");
    } catch (error) { setConnection("error", error.message); }
  }
});
content.addEventListener("keydown", event => {
  const result = event.target.closest("[data-token]");
  if (result && (event.key === "Enter" || event.key === " ")) result.click();
});
content.addEventListener("input", event => {
  if (event.target.id !== "user-search") return;
  clearTimeout(searchTimer);
  const value = event.target.value;
  searchTimer = setTimeout(() => runSearch(value), 280);
});

refreshData();