/* ===== APP.JS: logika (baca data, tampilkan, tab, checklist) ===== */
/* ================= PENGATURAN: sesuaikan nama file datamu ================= */
const FILES = {
  gunung:    ["data/datagunung.json", "data/gunung.json"],                 // datagunung_node.js
  letusan:   ["data/letusanterkini.json", "data/letusan.json"],            // letusanterkini_node.js
  gempa:     ["data/gempaterkini.json", "data/gempa.json"],                // gempaterkini_node.js
  tanah:     ["data/datagerakantanah.json", "data/gerakantanah.json"],     // datagerakantanah_node.js
  tanggapan: ["data/tanggapan.json"],                                      // tanggapan_node.js
  vona:      ["data/data.vona", "data/datavona.json", "data/vona.json"],   // data.vona / datavona_node.js
  statistik: ["data/datastatistik.json", "data/statistik.json"],           // datastatistik_node.js
  zona:      ["data/datazona.json", "data/zona.json"]                      // datazona_node.js
};
/* Tiap menu mencoba nama file dari kiri ke kanan; yang pertama ketemu dipakai. */
/* ========================================================================== */

const LABEL = {1:"Normal",2:"Waspada",3:"Siaga",4:"Awas"};
const ROMAWI = {1:"I",2:"II",3:"III",4:"IV"};

/* Teks di bawah ini tulisan tim, BUKAN teks resmi PVMBG. Silakan sunting. */
const KONTEN = {
1:{arti:"Gunung dalam keadaan tenang seperti biasa. Tidak ada tanda letusan dalam waktu dekat.",
   serius:"Rendah. Kegiatan sehari-hari berjalan normal.",
   siapkan:["Kenali gunung terdekat dan jalur evakuasi di sekitar rumah","Simpan nomor 112 dan nomor BPBD setempat","Siapkan tas siaga selagi tenang"],
   hindari:["Menyebarkan kabar yang belum jelas sumbernya"],
   sampaikan:{keluarga:"Tentukan titik kumpul keluarga dan hafalkan nomor darurat.",
     sekolah:"Ingatkan murid jalur keluar dan tempat berkumpul bila ada pemberitahuan darurat.",
     warga:"Pastikan tetangga, terutama lansia, tahu cara mendapat informasi resmi."}},
2:{arti:"Ada peningkatan kegiatan di gunung. Belum tentu meletus, tetapi perlu lebih berhati-hati.",
   serius:"Sedang. Tetap tenang, tetapi mulai bersiap.",
   siapkan:["Pastikan tas siaga lengkap dan mudah dijangkau","Siapkan masker dan kacamata pelindung","Pantau informasi resmi setiap hari"],
   hindari:["Mendekati kawah atau area yang dilarang petugas","Mendaki gunung tanpa izin pengelola"],
   sampaikan:{keluarga:"Bicarakan rencana bila harus mengungsi: ke mana, lewat jalan mana, siapa yang dibantu.",
     sekolah:"Siapkan masker untuk murid dan guru, dan tinjau ulang rencana evakuasi sekolah.",
     warga:"Sepakati satu orang yang memantau info resmi lalu mengabari warga lain."}},
3:{arti:"Kegiatan gunung meningkat jelas dan letusan bisa terjadi. Ini tahap untuk benar-benar siap.",
   serius:"Tinggi. Anggap serius dan bersiap bergerak cepat.",
   siapkan:["Taruh tas siaga di dekat pintu keluar","Isi bahan bakar kendaraan dan daya ponsel","Catat nomor keluarga di kertas, kalau ponsel mati"],
   hindari:["Beraktivitas dalam radius terlarang yang ditetapkan petugas","Menunda berangkat bila petugas meminta mengungsi"],
   sampaikan:{keluarga:"Pastikan semua anggota tahu titik kumpul. Dahulukan anak, lansia, dan yang sakit.",
     sekolah:"Koordinasi dengan BPBD soal kelanjutan kegiatan belajar dan siapkan kontak orang tua.",
     warga:"Cek tetangga yang tinggal sendiri atau sulit berjalan, dan bantu mereka bersiap."}},
4:{arti:"Letusan sedang atau sangat mungkin terjadi. Ini tingkat tertinggi dalam status resmi.",
   serius:"Sangat tinggi. Keselamatan jiwa harus didahulukan.",
   siapkan:["Ikuti perintah evakuasi dari BPBD atau aparat setempat","Bawa tas siaga, dokumen penting, dan obat pribadi","Pakai masker dan pelindung mata saat ada abu"],
   hindari:["Kembali ke rumah sebelum ada pengumuman aman dari petugas","Mendekati sungai yang berhulu di gunung","Berkendara di jalan berabu tebal"],
   sampaikan:{keluarga:"Hubungi keluarga lewat pesan singkat agar jaringan tidak penuh, dan kabarkan lokasi.",
     sekolah:"Ikuti arahan resmi. Pastikan setiap murid tercatat dan dijemput lewat prosedur yang jelas.",
     warga:"Bantu warga rentan menuju lokasi pengungsian, dan sebarkan hanya informasi resmi."}}
};

const TAS = [
 ["Dokumen","KTP, Kartu Keluarga, ijazah dan surat penting dalam plastik kedap air"],
 ["Pelindung abu","Masker (N95 bila ada) dan kacamata pelindung"],
 ["Penerangan & daya","Senter, baterai cadangan, powerbank"],
 ["Informasi","Radio kecil, daftar nomor darurat dan keluarga di kertas"],
 ["Makanan & minum","Air minum, makanan siap santap yang tahan lama"],
 ["Kesehatan","Obat pribadi, perlengkapan P3K, kebutuhan khusus bayi atau lansia"],
 ["Pakaian","Pakaian ganti, jaket, selimut"],
 ["Uang","Uang tunai pecahan kecil"]
];

/* Data contoh, tampil hanya bila file data tidak terbaca */
const DEMO = [
 {nama:"Semeru",level:3,rekom:"(Contoh) Masyarakat tidak melakukan aktivitas di sepanjang aliran sungai dan dalam radius yang ditetapkan.",waktu:"contoh"},
 {nama:"Merapi",level:3,rekom:"(Contoh) Ikuti arahan resmi.",waktu:"contoh"},
 {nama:"Marapi",level:2,rekom:"(Contoh) Jangan mendekati kawah.",waktu:"contoh"},
 {nama:"Kelud",level:1,rekom:"(Contoh) Aktivitas normal.",waktu:"contoh"}
];

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pick = (o, keys) => { for (const k of keys) if (o && o[k] != null && o[k] !== "") return o[k]; return ""; };

async function ambilJson(cands){
  let err;
  for (const f of [].concat(cands)){
    try {
      const res = await fetch(f, {cache:"no-cache"});
      if (!res.ok) throw new Error(f + " → HTTP " + res.status);
      return {json: await res.json(), file: f, res};
    } catch (e) { err = e; }
  }
  throw err || new Error("Tidak ada file");
}

function toList(j){
  if (Array.isArray(j)) return j;
  for (const k of ["data","items","result","volcanoes"]) if (Array.isArray(j?.[k])) return j[k];
  if (j?.data && typeof j.data === "object"){ const v = Object.values(j.data).find(Array.isArray); if (v) return v; }
  return [];
}
function toLevel(v){
  const s = String(v ?? "").toLowerCase();
  if (/awas|\biv\b|^4$/.test(s)) return 4;
  if (/siaga|\biii\b|^3$/.test(s)) return 3;
  if (/waspada|\bii\b|^2$/.test(s)) return 2;
  if (/normal|\bi\b|^1$/.test(s)) return 1;
  return 0;
}
function normalize(it){
  let nama = pick(it, ["volcano","name","nama","nama_gunung","volcano_name","gunung"]);
  if (nama && typeof nama === "object") nama = nama.name ?? nama.nama ?? "";
  let level = 0;
  for (const k of ["level","status_level","cu_status","status","tingkat_aktivitas","activity_level","level_name"]){
    level = toLevel(it?.[k]); if (level) break;
  }
  return {
    nama: String(nama || "Tanpa nama"),
    level,
    rekom: String(pick(it, ["recommendation","rekomendasi","rekomendasi_teknis","recommendation_text"]) || ""),
    waktu: String(pick(it, ["updated_at","issued","report_date","tanggal","created_at","date","periode"]) || "")
  };
}

let gunung = [], terpilih = 0, sumber = "demo", fileTime = "";

async function muat(){
  try {
    const h = await ambilJson(FILES.gunung);
    fileTime = h.res.headers.get("last-modified") || "";
    const all = toList(h.json);
    const seen = new Map();
    all.map(normalize).filter(g => g.nama !== "Tanpa nama").forEach(g => { if (!seen.has(g.nama)) seen.set(g.nama, g); });
    gunung = [...seen.values()];
    if (!gunung.length) throw new Error("Data kosong atau nama field tidak cocok");
    sumber = "file";
  } catch (e) {
    console.warn("Memakai data contoh:", e.message);
    gunung = DEMO; sumber = "demo";
  }
  gunung.sort((a,b) => b.level - a.level || a.nama.localeCompare(b.nama));
  document.getElementById("banner").innerHTML = sumber === "demo"
    ? '<div class="banner info"><strong>Data contoh.</strong> File data belum terbaca, jadi yang tampil hanya contoh. Pastikan folder <code>data/</code> ada di samping halaman ini, dan jalankan lewat server (bukan klik dua kali file).</div>' : "";
  document.getElementById("infoData").textContent = sumber === "file"
    ? "Data diambil dari MAGMA lewat file simpanan." + (fileTime ? " File diperbarui: " + fileTime + "." : "") + " Data ini bukan siaran langsung."
    : "Saat ini menampilkan data contoh.";
  gambarDaftar(); gambarDetail();
}

function warna(l){ return `var(--l${l})`; }
function levelAktif(g){
  const sim = document.getElementById("simOn").checked;
  return sim ? Number(document.getElementById("simLevel").value) : g.level;
}

function gambarDaftar(){
  const q = document.getElementById("cari").value.trim().toLowerCase();
  const box = document.getElementById("daftar");
  box.innerHTML = "";
  gunung.forEach((g, i) => {
    if (q && !g.nama.toLowerCase().includes(q)) return;
    const b = document.createElement("button");
    b.className = "item"; b.style.setProperty("--c", warna(g.level));
    if (i === terpilih) b.setAttribute("aria-current","true");
    b.innerHTML = `<span>${esc(g.nama)}</span><span class="tag">${g.level ? "Level " + ROMAWI[g.level] + " " + LABEL[g.level] : "Belum diketahui"}</span>`;
    b.onclick = () => { terpilih = i; gambarDaftar(); gambarDetail(); };
    box.appendChild(b);
  });
  if (!box.children.length) box.innerHTML = '<p class="meta">Tidak ada gunung dengan nama itu.</p>';
}

let audiens = "keluarga";
function gambarDetail(){
  const g = gunung[terpilih]; const d = document.getElementById("detail");
  if (!g){ d.innerHTML = ""; return; }
  const sim = document.getElementById("simOn").checked;
  const lv = levelAktif(g); const k = KONTEN[lv];
  const gauge = [1,2,3,4].map(n => `<i class="${n <= lv ? "on" : ""}"></i>`).join("");
  document.getElementById("banner").querySelectorAll(".sim").forEach(n => n.remove());
  if (sim) document.getElementById("banner").insertAdjacentHTML("beforeend",
    '<div class="banner sim">SIMULASI. Tampilan ini contoh untuk demo, bukan status resmi.</div>');

  d.style.setProperty("--c", warna(lv || 0));
  d.innerHTML = `
    <div class="band">
      <h2>${esc(g.nama)}</h2>
      <div>${lv ? "Level " + ROMAWI[lv] + " · " + LABEL[lv] : "Level belum terbaca"}${sim ? " (simulasi)" : ""}</div>
      <div class="gauge" aria-hidden="true">${gauge}</div>
    </div>
    <div class="sec official">
      <h3 style="margin-top:0">Status resmi</h3>
      <p class="meta">Sumber: MAGMA Indonesia (PVMBG). Waktu data: ${esc(g.waktu || "tidak tercantum di data")}. Teks di bawah tidak kami ubah.</p>
      <p><strong>${g.level ? "Level " + ROMAWI[g.level] + " (" + LABEL[g.level] + ")" : "Level tidak terbaca"}</strong></p>
      ${g.rekom ? `<blockquote>${esc(g.rekom)}</blockquote>` : '<p class="meta">Tidak ada teks rekomendasi pada data ini.</p>'}
    </div>
    ${k ? `
    <div class="sec">
      <h3 style="margin-top:0">Artinya dalam bahasa sehari-hari</h3>
      <p class="meta">Penjelasan tim kami, bukan teks resmi PVMBG.</p>
      <p>${esc(k.arti)}</p>
      <p><strong>Seberapa serius:</strong> ${esc(k.serius)}</p>
      <h3>Yang perlu disiapkan</h3><ul>${k.siapkan.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
      <h3>Yang perlu dihindari</h3><ul>${k.hindari.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
      <h3>Yang disampaikan ke</h3>
      <div class="chips" role="tablist">
        ${["keluarga","sekolah","warga"].map(a => `<button role="tab" data-a="${a}" aria-selected="${a === audiens}">${a[0].toUpperCase() + a.slice(1)}</button>`).join("")}
      </div>
      <p>${esc(k.sampaikan[audiens])}</p>
    </div>` : ""}`;
  d.querySelectorAll("[data-a]").forEach(b => b.onclick = () => { audiens = b.dataset.a; gambarDetail(); });
}

/* Checklist tas siaga */
function simpanGet(){ try { return JSON.parse(localStorage.getItem("tas") || "{}"); } catch { return {}; } }
function simpanSet(o){ try { localStorage.setItem("tas", JSON.stringify(o)); } catch {} }
function gambarTas(){
  const st = simpanGet(); const box = document.getElementById("checks"); box.innerHTML = "";
  TAS.forEach(([judul, isi], i) => {
    const l = document.createElement("label"); l.className = "check";
    l.innerHTML = `<input type="checkbox" ${st[i] ? "checked" : ""}><span><strong>${esc(judul)}</strong><br>${esc(isi)}</span>`;
    l.querySelector("input").onchange = e => { const s = simpanGet(); s[i] = e.target.checked; simpanSet(s); progres(); };
    box.appendChild(l);
  });
  progres();
}
function progres(){
  const st = simpanGet(); const n = TAS.filter((_, i) => st[i]).length;
  document.getElementById("prog").style.width = (n / TAS.length * 100) + "%";
}

/* Daftar kejadian umum (letusan, gempa, longsor, VONA): nama field dicari otomatis */
const SKIP = /^(id|uuid|slug|links?|geometry)$|_id$/i;
function skalar(it){
  const out = [];
  for (const [k, v] of Object.entries(it || {})){
    if (SKIP.test(k) || v == null || v === "") continue;
    if (typeof v === "object") continue;
    const t = String(v); if (t.length > 700) continue;
    out.push([k, t]);
  }
  return out;
}
function judulItem(it){
  let t = pick(it, ["title","judul","volcano","nama_gunung","name","nama","location","lokasi","wilayah","area","place"]);
  if (t && typeof t === "object") t = t.name ?? t.nama ?? "";
  return String(t || "Kejadian");
}
const waktuItem = it => String(pick(it, ["issued","datetime","waktu","tanggal","date","time","event_time","created_at","updated_at"]) || "");

async function tampilDaftar(id, file){
  const box = document.getElementById(id);
  try {
    const list = toList((await ambilJson(file)).json);
    if (!list.length){ box.innerHTML = '<p class="meta">Tidak ada kejadian di file ini.</p>'; return; }
    box.innerHTML = list.slice(0, 30).map(it => {
      const m = pick(it, ["magnitude","mag","magnitudo"]);
      const rows = skalar(it).map(([k, v]) => `<dt>${esc(k.replace(/_/g, " "))}</dt><dd>${esc(v)}</dd>`).join("");
      return `<details class="ev"><summary><strong>${m ? "M " + esc(m) + " · " : ""}${esc(judulItem(it))}</strong><span class="meta">${esc(waktuItem(it))}</span></summary><dl>${rows}</dl></details>`;
    }).join("") + (list.length > 30 ? `<p class="meta">Menampilkan 30 dari ${list.length} data.</p>` : "");
  } catch (e) {
    box.innerHTML = `<div class="banner info">File <code>${esc([].concat(file).join(" atau "))}</code> belum terbaca (${esc(e.message)}). Pastikan file ada di folder <code>data/</code> dengan nama yang sama.</div>`;
  }
}
function ratakan(o, p, out, d){
  if (out.length > 60 || d > 4) return;
  if (Array.isArray(o)) return o.slice(0, 10).forEach((x, i) => ratakan(x, p + " " + (i + 1), out, d + 1));
  if (o && typeof o === "object") return Object.entries(o).forEach(([k, v]) => ratakan(v, p ? p + " › " + k : k, out, d + 1));
  if (o != null && o !== "") out.push([p, String(o)]);
}
async function tampilKV(id, file){
  const box = document.getElementById(id);
  try {
    const out = []; ratakan((await ambilJson(file)).json, "", out, 0);
    box.innerHTML = out.length ? `<dl class="kv">${out.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : '<p class="meta">File kosong.</p>';
  } catch (e) {
    box.innerHTML = `<div class="banner info">File <code>${esc([].concat(file).join(" atau "))}</code> belum terbaca (${esc(e.message)}).</div>`;
  }
}
function muatSemua(){
  tampilDaftar("ev-letusan", FILES.letusan);
  tampilDaftar("ev-gempa", FILES.gempa);
  tampilDaftar("ev-tanah", FILES.tanah);
  tampilDaftar("ev-tanggapan", FILES.tanggapan);
  tampilDaftar("ev-vona", FILES.vona);
  tampilKV("kv-statistik", FILES.statistik);
  tampilKV("kv-zona", FILES.zona);
}

/* Tab & kontrol */
document.querySelectorAll("nav [data-tab]").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav [data-tab]").forEach(x => x.setAttribute("aria-selected", x === b));
  ["gunung","letusan","gempa","tanah","vona","ringkasan","tas","tentang"].forEach(t => document.getElementById("tab-" + t).hidden = t !== b.dataset.tab);
});
document.getElementById("cari").oninput = gambarDaftar;
document.getElementById("simOn").onchange = e => { document.getElementById("simLevel").disabled = !e.target.checked; gambarDetail(); };
document.getElementById("simLevel").onchange = gambarDetail;

gambarTas(); muat(); muatSemua();