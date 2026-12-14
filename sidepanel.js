const $ = selector => document.querySelector(selector);
const contentRoot = $("#content");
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
  if (!result?.ok) throw new Error(result?.error || "Buka Discord di tab aktif terlebih dahulu.");
  activeTabId = result.tabId;
  return result.tabId;
}
async function sendToDiscord(message) {
  const tabId = activeTabId || await discordTab();
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    throw new Error("Dispy belum terhubung ke halaman Discord. Refresh tab Discord, lalu coba lagi.");
  }
}
async function refreshData() {
  contentRoot.innerHTML = '<div class="loading"><span class="spinner"></span> Membaca halaman Discord…</div>';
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
    contentRoot.innerHTML = '<div class="error-state"><strong>Belum bisa membaca Discord</strong><p>' + escapeHTML(error.message) + '</p><p class="note">Pastikan Discord terbuka di tab aktif. Setelah memasang Dispy, refresh Discord satu kali.</p></div>';
  }
}
function card(title, body) {
  return '<section class="card"><div class="card-title">' + title + '</div>' + body + '</section>';
}
function row(label, value) {
  return '<div class="row"><span class="row-label">' + escapeHTML(label) + '</span><span class="row-value">' + escapeHTML(value || "Tidak tersedia") + '</span></div>';
}
function userCard(user, label, key) {
  if (!user) return "";
  const avatar = user.avatar
    ? '<img class="avatar" src="' + escapeHTML(user.avatar) + '" alt="Avatar">'
    : '<div class="avatar"></div>';
  const banner = user.banner
    ? '<img class="media-preview" src="' + escapeHTML(user.banner) + '" alt="Banner">'
    : "";
  return '<section class="card hero"><div class="banner"></div><div class="identity"><div class="avatar-row">' + avatar +
    '<span class="pill">' + label + '</span></div><div class="display-name">' + escapeHTML(user.displayName || "Discord user") +
    '</div><div class="username">' + escapeHTML(user.username || "Username tidak terbaca") + '</div>' +
    (user.bio ? '<div class="bio">' + escapeHTML(user.bio.slice(0, 450)) + '</div>' : '') +
    banner + '<div class="actions">' +
    (user.avatar ? '<button class="button primary" data-download="' + key + '-avatar">Download avatar</button>' : '') +
    (user.banner ? '<button class="button" data-download="' + key + '-banner">Download banner</button>' : '') +
    '</div></div></section>';
}
function profileView() {
  const self = snapshotData?.self;
  if (!self) return '<div class="empty">Akun sendiri belum terdeteksi dari panel akun Discord. Pastikan kamu sudah login.</div>';
  const id = self.id || "Tidak terbaca dari URL avatar";
  let html = userCard(self, "MY ACCOUNT", "self");
  html += card("My account details",
    '<div class="grid"><div class="stat"><div class="stat-label">User ID</div><div class="stat-value">' + escapeHTML(id) +
    '</div></div><div class="stat"><div class="stat-label">Data source</div><div class="stat-value">Account panel</div></div></div>' +
    '<p class="note">Bagian ini selalu khusus akun yang sedang login. Profil teman yang dibuka tidak akan menggantikan identitas akunmu.</p>');
  if (snapshotData.openProfile) {
    html += card("Profile currently open in Discord",
      '<p class="note">Ini profil lain yang sedang kamu buka di Discord, dipisahkan dari akunmu sendiri.</p>' +
      '<strong>' + escapeHTML(snapshotData.openProfile.displayName || "Discord user") + '</strong>' +
      row("User ID", snapshotData.openProfile.id || "Tidak terbaca"));
  }
  return html;
}
function styleView() {
  const self = snapshotData?.self;
  const viewed = snapshotData?.openProfile;
  if (!self && !viewed) return '<div class="empty">Belum ada profil yang bisa diperiksa.</div>';
  let html = "";
  if (self) html += card("My account assets",
    row("Avatar", self.avatar ? "Terdeteksi" : "Tidak terdeteksi") +
    row("Banner", self.banner ? "Terdeteksi" : "Tidak terdeteksi"));
  if (viewed) html += card("Currently opened profile",
    row("Display name", viewed.displayName || "Tidak tersedia") +
    row("Avatar", viewed.avatar ? "Terdeteksi" : "Tidak terdeteksi") +
    row("Banner", viewed.banner ? "Terdeteksi" : "Tidak terdeteksi"));
  html += card("Appearance inspection",
    '<p class="note">Dispy hanya membaca aset yang sudah dimuat dan terlihat pada antarmuka Discord. Dekorasi avatar, efek profil, warna nama, wishlist, dan item yang tidak diekspos ke halaman aktif tidak akan ditebak atau diambil dari endpoint privat.</p>');
  return html;
}
function activityView() {
  return card("Activity visibility",
    '<p class="note">Aktivitas hanya dapat ditampilkan jika Discord memperlihatkannya pada profil atau bagian halaman yang sedang aktif. Dispy tidak membaca aktivitas tersembunyi maupun riwayat game privat.</p>');
}
function searchView() {
  return card("Find visible users",
    '<input id="user-search" class="searchbox" type="search" autocomplete="off" spellcheck="false" placeholder="Cari nama dari halaman Discord…">' +
    '<div class="search-results" id="search-results"><p class="note">Ketik minimal 2 karakter. Pencarian terbatas pada pengguna yang sudah dimuat di halaman Discord, bukan direktori global.</p></div>');
}
function renderTab() {
  document.querySelectorAll(".tab").forEach(button => button.classList.toggle("active", button.dataset.tab === activeTab));
  if (activeTab === "profile") contentRoot.innerHTML = profileView();
  if (activeTab === "style") contentRoot.innerHTML = styleView();
  if (activeTab === "activity") contentRoot.innerHTML = activityView();
  if (activeTab === "search") contentRoot.innerHTML = searchView();
}
function downloadAsset(key) {
  const [person, kind] = key.split("-");
  const user = person === "self" ? snapshotData?.self : snapshotData?.openProfile;
  const url = kind === "banner" ? user?.banner : user?.avatar;
  if (!url) return;
  const ext = url.match(/\.(gif|png|jpe?g|webp)(?:\?|$)/i)?.[1] || (url.includes("format=gif") ? "gif" : "png");
  const filename = "dispy-" + person + "-" + kind + (user.id ? "-" + user.id : "") + "." + ext;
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
    box.innerHTML = response.results.map(user =>
      '<div class="result" role="button" tabindex="0" data-token="' + escapeHTML(user.token) + '">' +
      (user.avatar ? '<img src="' + escapeHTML(user.avatar) + '" alt="">' : '<div class="avatar" style="width:36px;height:36px;border-radius:50%"></div>') +
      '<div><div class="result-name">' + escapeHTML(user.name) + '</div><div class="result-sub">' +
      escapeHTML(user.id || "ID tidak tersedia") + '</div></div></div>'
    ).join("");
  } catch (error) {
    box.innerHTML = '<p class="note">' + escapeHTML(error.message) + '</p>';
  }
}
document.querySelectorAll(".tab").forEach(button => button.addEventListener("click", () => {
  activeTab = button.dataset.tab;
  renderTab();
}));
$("#refresh").addEventListener("click", refreshData);
contentRoot.addEventListener("click", async event => {
  const download = event.target.closest("[data-download]");
  if (download) return downloadAsset(download.dataset.download);
  const result = event.target.closest("[data-token]");
  if (result) {
    try {
      const response = await sendToDiscord({ type: "DISPY_OPEN_SEARCH_RESULT", token: result.dataset.token });
      if (!response?.ok) setConnection("error", response?.error || "Tidak bisa membuka profil");
      else {
        setConnection("connected", "Profil dibuka di Discord");
        setTimeout(refreshData, 350);
      }
    } catch (error) { setConnection("error", error.message); }
  }
});
contentRoot.addEventListener("keydown", event => {
  const result = event.target.closest("[data-token]");
  if (result && (event.key === "Enter" || event.key === " ")) result.click();
});
contentRoot.addEventListener("input", event => {
  if (event.target.id !== "user-search") return;
  clearTimeout(searchTimer);
  const value = event.target.value;
  searchTimer = setTimeout(() => runSearch(value), 280);
});
refreshData();