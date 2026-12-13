/* ================= KONFIGURASI ================= */
const CONFIG = {
  MODE: "auto", // "auto" = API dulu lalu JSON | "api" = API saja | "json" = JSON saja
  API_BASES: ["/api", "https://vsi.esdm.go.id/data/api/v2"],
  PATH: { gunung: "/volcano/var", gerakan: "/ground-movement?page=", vona: "/volcano/vona", gempa: "/earthquake-tsunami" },
  JSON_FILES: { gunung: "datagunung_node.js", gerakan: "datagerakantanah_node.js", gempa: "gempaterkini_node.js", vona: "datavona.js" },
  GERAKAN_PAGES: 3,
  TIMEOUT_MS: 9000,
  CACHE_MS: 5 * 60 * 1000, // data API disimpan 5 menit
  RECENT_DAYS: 30,         // laporan gerakan tanah lebih tua dari ini dianggap arsip
  GEMPA_DAYS: 7
};

const PROV = ["ACEH","BALI","BANTEN","BENGKULU","DI YOGYAKARTA","DKI JAKARTA","GORONTALO","JAMBI","JAWA BARAT","JAWA TENGAH","JAWA TIMUR","KALIMANTAN BARAT","KALIMANTAN SELATAN","KALIMANTAN TENGAH","KALIMANTAN TIMUR","KALIMANTAN UTARA","KEPULAUAN BANGKA BELITUNG","KEPULAUAN RIAU","LAMPUNG","MALUKU","MALUKU UTARA","NUSA TENGGARA BARAT","NUSA TENGGARA TIMUR","PAPUA","PAPUA BARAT","PAPUA BARAT DAYA","PAPUA PEGUNUNGAN","PAPUA SELATAN","PAPUA TENGAH","RIAU","SULAWESI BARAT","SULAWESI SELATAN","SULAWESI TENGAH","SULAWESI TENGGARA","SULAWESI UTARA","SUMATERA BARAT","SUMATERA SELATAN","SUMATERA UTARA"];
const STATUS = { 1: ["Normal", "I"], 2: ["Waspada", "II"], 3: ["Siaga", "III"], 4: ["Awas", "IV"] };
const TZ = { WIB: 7, WITA: 8, WIT: 9 };

/* ================= STATE & HELPER ================= */
let V = [], G = [], VN = [], EQ = [], pos = null;
let SRC = { mode: null, label: "", diambil: "", failed: [], at: null };

const $ = id => document.getElementById(id);
const norm = s => (s || "").toLowerCase().replace(/kabupaten|kota|provinsi|daerah istimewa|kab\.|\./g, "").replace(/\s+/g, " ").trim();
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const title = s => (s || "").toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
const titleProv = s => title(s).replace(/\bDi\b/, "DI").replace(/\bDki\b/, "DKI");

/* Kunci provinsi: samakan "DI Yogyakarta", "Daerah Istimewa Yogyakarta", "DKI Jakarta", dst. */
const provKey = s => (s || "").toLowerCase().replace(/provinsi|daerah istimewa|d\.i\./g, "").replace(/\./g, "").replace(/\s+/g, " ").trim().replace(/^(di|dki)\s+/, "");
const provList = s => (s || "").split(/,|\sdan\s|&|\//i).map(provKey).filter(Boolean);
const inProv = (v, p) => provList(v.ga_prov_gapi).includes(provKey(p));
const sameKab = (a, b) => b && norm(a).includes(norm(b));

/* Waktu: hormati zona WIB/WITA/WIT dari data; string ISO yang punya offset dipakai apa adanya */
function parseTime(s, tz) {
  if (!s) return NaN;
  s = String(s);
  if (/T.*(Z|[+-]\d\d:?\d\d)$/.test(s)) return new Date(s).getTime();
  const m = s.match(/(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/);
  if (!m) return NaN;
  const off = TZ[(tz || "WIB").toUpperCase()] ?? 7;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - off, +m[5], +(m[6] || 0));
}

$("prov").innerHTML = '<option value="">Pilih provinsi…</option>' + PROV.map(p => `<option value="${p}">${titleProv(p)}</option>`).join("");

/* ================= PENGAMBILAN DATA ================= */
async function j(url, opt = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), CONFIG.TIMEOUT_MS);
  try {
    const r = await fetch(url, { ...opt, signal: ac.signal });
    if (!r.ok) throw new Error(url + " → " + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
const toArr = x => {
  if (Array.isArray(x)) return x;
  if (!x) return [];
  if (x.Infogempa && x.Infogempa.gempa) return [].concat(x.Infogempa.gempa); // format BMKG
  return x.data || x.result || x.gunung || [];
};
const pick = (o, keys, def = "") => { for (const k of keys) { if (o && o[k] != null && o[k] !== "") return o[k]; } return def; };

/* Samakan nama field dari berbagai sumber */
function fixGunung(o) {
  let st = pick(o, ["ga_status", "status", "level", "status_level"], 0);
  if (typeof st === "string") {
    const m = { normal: 1, waspada: 2, siaga: 3, awas: 4, i: 1, ii: 2, iii: 3, iv: 4 };
    st = m[st.trim().toLowerCase()] || parseInt(st) || 0;
  }
  return {
    ...o,
    ga_nama_gapi: pick(o, ["ga_nama_gapi", "nama", "name", "gunung", "nama_gunung"]),
    ga_prov_gapi: pick(o, ["ga_prov_gapi", "provinsi", "prov", "province"]),
    ga_kab_gapi: pick(o, ["ga_kab_gapi", "kabupaten", "kab", "kabupaten_kota", "regency"]),
    ga_lat_gapi: Number(pick(o, ["ga_lat_gapi", "latitude", "lat"], NaN)),
    ga_lon_gapi: Number(pick(o, ["ga_lon_gapi", "longitude", "lon", "lng"], NaN)),
    ga_status: Number(st) || 0,
    since: o.since || { date: pick(o, ["tanggal", "date", "updated_at"], "-") }
  };
}
function fixGempa(o) {
  let lat = Number(pick(o, ["latitude", "lat"], NaN)), lon = Number(pick(o, ["longitude", "lon", "lng"], NaN));
  const c = pick(o, ["Coordinates", "coordinates"], "");
  if ((isNaN(lat) || isNaN(lon)) && typeof c === "string" && c.includes(",")) {
    const p = c.split(","); lat = parseFloat(p[0]); lon = parseFloat(p[1]);
  }
  const pot = String(pick(o, ["Potensi", "potensi"], ""));
  return {
    ...o, latitude: lat, longitude: lon,
    magnitude: Number(pick(o, ["magnitude", "Magnitude", "mag"], NaN)),
    local_datetime: pick(o, ["local_datetime", "DateTime", "datetime", "waktu"], ""),
    time_zone: o.time_zone || "",
    berpotensi_tsunami: o.berpotensi_tsunami != null ? !!o.berpotensi_tsunami : (/berpotensi tsunami/i.test(pot) && !/tidak berpotensi/i.test(pot))
  };
}

async function loadApi(base) {
  const failed = [];
  const v = toArr(await j(base + CONFIG.PATH.gunung)).map(fixGunung).filter(x => x.ga_nama_gapi);
  if (!v.length) throw new Error("data gunung kosong atau nama field tidak dikenal");
  let bad = 0;
  const pages = await Promise.all(Array.from({ length: CONFIG.GERAKAN_PAGES }, (_, i) =>
    j(base + CONFIG.PATH.gerakan + (i + 1)).catch(() => { bad++; return { data: [] }; })));
  if (bad === CONFIG.GERAKAN_PAGES) failed.push("gerakan tanah");
  else if (bad) failed.push("sebagian halaman gerakan tanah");
  const g = pages.flatMap(p => toArr(p));
  let vn = [], eq = [];
  try { vn = toArr(await j(base + CONFIG.PATH.vona)); } catch (e) { failed.push("VONA"); }
  try { eq = toArr(await j(base + CONFIG.PATH.gempa)).map(fixGempa); } catch (e) { failed.push("gempa"); }
  return { V: v, G: g, VN: vn, EQ: eq, failed, label: base, diambil: "" };
}
async function loadJson() {
  const failed = [], F = CONFIG.JSON_FILES, o = { cache: "no-store" };
  const raw = await j(F.gunung, o);
  const v = toArr(raw).map(fixGunung).filter(x => x.ga_nama_gapi);
  if (!v.length) throw new Error("gunung.json kosong atau format tidak dikenal");
  let g = [], vn = [], eq = [];
  try { g = toArr(await j(F.gerakan, o)); } catch (e) { failed.push("gerakan tanah"); }
  try { vn = toArr(await j(F.vona, o)); } catch (e) { /* VONA opsional */ }
  try { eq = toArr(await j(F.gempa, o)).map(fixGempa); } catch (e) { failed.push("gempa"); }
  return { V: v, G: g, VN: vn, EQ: eq, failed, label: "file JSON lokal", diambil: raw.diambil || "tanggal tidak dicantumkan" };
}

const CK = "bencana_cache_v1";
function readCache() {
  try {
    const c = JSON.parse(sessionStorage.getItem(CK) || "null");
    if (c && Date.now() - c.t < CONFIG.CACHE_MS) return c;
  } catch (e) { /* abaikan */ }
  return null;
}
function writeCache(r) { try { sessionStorage.setItem(CK, JSON.stringify({ t: Date.now(), r })); } catch (e) { /* abaikan */ } }

function apply(r, mode, at) {
  V = r.V; G = r.G; VN = r.VN; EQ = r.EQ;
  SRC = { mode, label: r.label, diambil: r.diambil, failed: r.failed, at };
  const miss = r.failed.length ? ` Bagian yang gagal dimuat: ${r.failed.join(", ")} (tidak dinilai).` : "";
  if (mode === "api") $("dstat").textContent = `Data resmi dimuat dari ${r.label}: ${V.length} gunung api & ${G.length} laporan gerakan tanah.${miss}`;
  else $("dstat").textContent = ``;
  const waktu = at.toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" });
  $("src").innerHTML = (mode === "api"
    ? `Sumber: MAGMA Indonesia / PVMBG (vsi.esdm.go.id), data langsung, diambil ${esc(waktu)}.`
    : `Sumber: MAGMA Indonesia / PVMBG (vsi.esdm.go.id).`)
}

async function load(force) {
  $("dstat").textContent = "Memuat data…";
  if (!force && CONFIG.MODE !== "json") {
    const c = readCache();
    if (c) { apply(c.r, "api", new Date(c.t)); if (!$("out").hidden) render(); return; }
  }
  let r = null, mode = null;
  if (CONFIG.MODE !== "json") {
    for (const base of CONFIG.API_BASES) {
      try { r = await loadApi(base); mode = "api"; break; }
      catch (e) { console.warn("Gagal memuat dari", base, e); }
    }
  }
  if (!r && CONFIG.MODE !== "api") {
    try { r = await loadJson(); mode = "json"; }
    catch (e) { console.warn("Gagal memuat server", e); }
  }
  if (!r) {
    V = []; G = []; VN = []; EQ = [];
    $("dstat").textContent = "Gagal memuat data dari server resmi. Periksa koneksi atau path file, lalu tekan muat ulang.";
    $("src").textContent = "Sumber: MAGMA Indonesia / PVMBG (vsi.esdm.go.id). Data belum berhasil dimuat.";
    return;
  }
  if (mode === "api") writeCache(r);
  apply(r, mode, new Date());
  if (!$("out").hidden) render();
}

/* ================= PENILAIAN ================= */
function dist(a, b, c, d) {
  const R = 6371, r = x => x * Math.PI / 180, dl = r(c - a), dn = r(d - b);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/* Laporan "Kajian/Penyelidikan/Relokasi" atau yang sudah lama bukan ancaman aktif */
function isActiveReport(g) {
  if (/kajian|penyelidikan|relokasi|verifikasi/i.test(g.judul || "")) return false;
  const age = (Date.now() - parseTime(g.local_datetime, g.time_zone)) / 864e5;
  return age >= -1 && age <= CONFIG.RECENT_DAYS;
}

const CAUSE = { gunung: ["", "Gunung api"], tanah: ["", "Gerakan tanah"], gempa: ["", "Gempa bumi"] };
const LNAME = ["Tidak ada tanda", "Perlu waspada", "Siaga", "Zona merah"];

function evaluate() {
  const p = $("prov").value, kab = $("kab").value.trim(), kec = $("kec").value.trim();
  const L = { gunung: 0, tanah: 0, gempa: 0 }, why = [], notes = [];
  const add = (c, l, t) => { L[c] = Math.max(L[c], l); why.push({ c, t }); };

  const vs = V.filter(v => (p && inProv(v, p)) || (pos && dist(pos.lat, pos.lon, v.ga_lat_gapi, v.ga_lon_gapi) < 60))
    .map(v => ({ ...v, d: pos ? dist(pos.lat, pos.lon, v.ga_lat_gapi, v.ga_lon_gapi) : null }))
    .sort((a, b) => b.ga_status - a.ga_status);

  const gs = G.filter(g => (p && provKey(g.provinsi) === provKey(p)) ||
    (pos && g.latitude && Math.abs(g.longitude) < 180 && dist(pos.lat, pos.lon, g.latitude, g.longitude) < 40));
  const ga = gs.filter(isActiveReport);
  const gKec = ga.filter(g => kec && norm(g.kecamatan) === norm(kec));
  const gKab = ga.filter(g => kab && sameKab(g.kabupaten_kota, kab));

  vs.forEach(v => {
    const nm = (STATUS[v.ga_status] || ["?"])[0];
    const near = v.d != null && v.d <= 15, kabHit = kab && sameKab(v.ga_kab_gapi, kab);
    const dd = v.d != null ? `, sekitar ${Math.round(v.d)} km dari lokasimu` : "";
    if (v.ga_status >= 3) add("gunung", (near || kabHit) ? 3 : 2, `G. ${v.ga_nama_gapi} berstatus ${nm} (Level ${STATUS[v.ga_status][1]})${dd}${kabHit ? ", di kabupaten/kotamu" : ""}.`);
    else if (v.ga_status === 2) add("gunung", (near || kabHit) ? 2 : 1, `G. ${v.ga_nama_gapi} berstatus Waspada (Level II)${dd}.`);
  });

  if (gKec.length) add("tanah", 3, `Ada ${gKec.length} laporan gerakan tanah aktif (${CONFIG.RECENT_DAYS} hari terakhir) di kecamatan ${title(kec)}.`);
  else if (gKab.length) add("tanah", 2, `Ada ${gKab.length} laporan gerakan tanah aktif di ${title(kab)}, di kecamatan lain.`);
  else if (ga.length) add("tanah", 1, `Ada ${ga.length} laporan gerakan tanah aktif di sekitar wilayah ini.`);
  else if (gs.length) notes.push(`Ada ${gs.length} laporan gerakan tanah lama atau berupa kajian/relokasi. Tidak dihitung sebagai ancaman aktif.`);
  if (SRC.failed.includes("gerakan tanah")) notes.push("Data gerakan tanah gagal dimuat, jadi tidak dinilai.");

  if (!pos) notes.push("Info gempa terkini hanya dinilai bila memakai tombol lokasi saya.");
  else if (!EQ.length) notes.push("Data gempa tidak tersedia, jadi tidak dinilai.");
  else EQ.forEach(e => {
    const age = (Date.now() - parseTime(e.local_datetime, e.time_zone)) / 864e5, d = dist(pos.lat, pos.lon, e.latitude, e.longitude);
    if (e.magnitude >= 5 && age <= CONFIG.GEMPA_DAYS && d <= 150)
      add("gempa", e.magnitude >= 6 ? 2 : 1, `Gempa M ${e.magnitude} (${e.local_datetime} ${e.time_zone || ""}), sekitar ${Math.round(d)} km dari lokasimu${e.berpotensi_tsunami ? ", berpotensi tsunami" : ""}. Gempa adalah kejadian sesaat dan tidak punya status Siaga; yang perlu diwaspadai adalah gempa susulan.`);
  });

  const lvl = Math.max(L.gunung, L.tanah, L.gempa);
  return { lvl, L, why, notes, vs, gs, ga };
}

/* ================= TEKS & TAMPILAN ================= */
const EXTRA = {
  gunung: ["Patuhi radius terlarang dari PVMBG; jangan mendekati kawah.", "Siapkan masker dan kacamata untuk hujan abu.", "Waspadai banjir lahar di sungai yang berhulu di gunung saat hujan."],
  tanah: ["Kenali tandanya: retakan baru di tanah atau dinding, pohon atau tiang miring, air sumur mendadak keruh.", "Saat hujan deras berkepanjangan, menjauh dari kaki tebing.", "Laporkan retakan ke BPBD atau aparat desa."],
  gempa: ["Saat gempa: merunduk, berlindung di bawah meja kokoh, berpegangan.", "Setelah gempa, periksa bangunan sebelum masuk kembali dan waspadai gempa susulan.", "Di pesisir, bila gempa kuat atau terasa lama, segera ke tempat tinggi tanpa menunggu peringatan."]
};
const TXT = [
  ["0", "Belum ada tanda bahaya di wilayahmu", "Tidak ada gunung api berstatus Waspada atau lebih, dan tidak ada laporan gerakan tanah aktif di lokasi yang kamu pilih. Ini saat terbaik untuk bersiap."],
  ["1", "Perlu waspada", "Ada aktivitas di provinsi atau dekat wilayahmu. Belum tentu berbahaya bagi tempatmu, tapi ikuti kabar dan periksa kesiapan keluarga."],
  ["2", "Siaga: siapkan diri sekarang", "Ada gunung berstatus tinggi atau laporan gerakan tanah di sekitar kabupaten/kotamu. Siapkan perlengkapan dan jalur evakuasi."],
  ["3", "Zona merah: ikuti arahan petugas", "Lokasimu berada dekat sumber ancaman yang tercatat. Jauhi area terlarang dan ikuti arahan BPBD dan pos pengamatan."]
];
const TIPS = {
  siap: ["Tas siaga bencana untuk tiap anggota keluarga: air minum, makanan tahan lama, senter, obat pribadi, masker, salinan dokumen penting.", "Catat dua jalur evakuasi dan satu titik kumpul. Latih sekali bersama keluarga.", "Simpan nomor BPBD setempat dan pasang aplikasi MAGMA Indonesia.", "Isi daya ponsel dan power bank saat ada kabar peningkatan aktivitas."],
  hindar: ["Jangan mendekati radius terlarang kawah atau pos pengamatan, termasuk untuk berfoto.", "Jauhi aliran sungai yang berhulu di gunung saat hujan deras; bisa datang banjir lahar.", "Jangan berteduh atau membangun di bawah tebing curam dan lereng gundul, terutama saat hujan lebat.", "Jangan menyebarkan kabar yang belum jelas sumbernya."]
};
const SHARE = [
  ["Untuk keluarga", "Sepakati titik kumpul dan siapa menjemput anak atau lansia. Pastikan semua tahu isi tas siaga dan tempat penyimpanannya."],
  ["Untuk sekolah", "Ajak guru mengadakan simulasi evakuasi. Anak diajari tiga hal: tetap tenang, ikuti guru, jangan pulang sendiri."],
  ["Untuk warga sekitar", "Bagikan status resmi beserta sumber dan waktunya. Bantu tetangga lansia atau penyandang disabilitas yang butuh pendamping."]
];
const LEVELNOTE = ["Tetap rutin: cek status sebulan sekali.", "Cek status tiap hari dan beri tahu keluarga bahwa ada peningkatan aktivitas.", "Siapkan tas di dekat pintu dan ingatkan seisi rumah tentang jalur evakuasi.", "Bila ada perintah evakuasi, segera berangkat. Jangan menunggu kondisi memburuk."];

const magmaUrl = () => "https://magma.esdm.go.id/";
let cur = null;

function tab(t) {
  document.querySelectorAll(".tab").forEach(b => b.setAttribute("aria-selected", b.dataset.t === t));
  let h = "";
  if (t === "kabar") h = `<div class="audience">${SHARE.map(s => `<div><h3>${s[0]}</h3><p>${s[1]}</p></div>`).join("")}</div>`;
  else h = `<ul>${TIPS[t].map(x => `<li>${x}</li>`).join("")}</ul>`;
  h = `<p><b>Untuk tingkat ini:</b> ${LEVELNOTE[cur.lvl]}</p>` + h;
  if (t !== "kabar") for (const c in CAUSE) if (cur.L[c] > 0) h += `<h3 style="margin-top:14px">Khusus ${CAUSE[c][1].toLowerCase()}</h3><ul>${EXTRA[c].map(x => `<li>${x}</li>`).join("")}</ul>`;
  $("tabbody").innerHTML = h;
}
function card(v) {
  const [nm, rom] = STATUS[v.ga_status] || ["?", "?"];
  return `<div class="item s${v.ga_status}"><b>G. ${esc(v.ga_nama_gapi)}</b><small>${esc(v.ga_kab_gapi || "")} ${v.d != null ? "· " + Math.round(v.d) + " km darimu" : ""}</small><span class="tag">Level ${rom} – ${nm}</span><small>Sejak ${esc(v.since?.date || "-")}</small></div>`;
}
function render() {
  cur = evaluate();
  const [, t, d] = TXT[cur.lvl];
  $("res").className = "result lv" + cur.lvl; $("rt").textContent = t;
  const act = Object.keys(CAUSE).filter(c => cur.L[c] > 0);
  $("chips").innerHTML = act.map(c => `<span class="chip">${CAUSE[c][0]} ${CAUSE[c][1]}: ${LNAME[cur.L[c]]}</span>`).join("");
  $("rd").textContent = (act.length ? "Penyebab: " + act.map(c => CAUSE[c][1].toLowerCase()).join(" dan ") + ". " : "") + d;
  const items = cur.why.map(w => `<li><span class="cz">${CAUSE[w.c][0]} ${CAUSE[w.c][1]}</span>${esc(w.t)}</li>`)
    .concat(cur.notes.map(n => `<li>${esc(n)}</li>`));
  $("why").innerHTML = items.length ? items.join("") : "<li>Tidak ada status atau laporan yang cocok dengan lokasi ini.</li>";
  $("vlist").innerHTML = cur.vs.length ? cur.vs.map(card).join("") : "<p>Tidak ada gunung api tercatat di provinsi ini.</p>";
  const gl = cur.ga.concat(cur.gs.filter(g => !cur.ga.includes(g))).slice(0, 6);
  $("glist").innerHTML = gl.length
    ? gl.map(g => `<div class="item lap"><b>${esc(g.judul)}</b><small>${esc(title(g.kabupaten_kota))}, ${esc(title(g.kecamatan))}</small><small>${esc(g.local_datetime)} ${esc(g.time_zone || "")}${cur.ga.includes(g) ? "" : " · arsip/kajian"}</small><a href="${esc(magmaUrl(g.share?.url, g))}" target="_blank" rel="noopener">Buka di MAGMA Indonesia</a></div>`).join("")
    : "<p>Belum ada laporan gerakan tanah di data yang dimuat.</p>";
  tab("siap");
  $("out").hidden = false;
  setTimeout(() => {
    $("res").scrollIntoView({ behavior: "smooth", block: "start" });
  }, 50);
}

/* ================= EVENT ================= */
$("prov").onchange = () => { pos = null; }; // ganti provinsi = lupakan GPS lama
$("cek").onclick = () => {
  if (!V.length) { $("dstat").textContent = "Data belum berhasil dimuat. Tekan muat ulang dulu."; return; }
  if (!$("prov").value && !pos) { $("dstat").textContent = "Pilih provinsi dulu, atau pakai lokasi saya."; return; }
  render();
};
$("gps").onclick = () => {
  if (!V.length) { $("dstat").textContent = "Data belum berhasil dimuat. Tekan muat ulang dulu."; return; }
  if (!navigator.geolocation) { $("dstat").textContent = "Peramban ini tidak mendukung lokasi."; return; }
  $("dstat").textContent = "Mencari lokasimu…";
  navigator.geolocation.getCurrentPosition(
    p => { pos = { lat: p.coords.latitude, lon: p.coords.longitude }; $("dstat").textContent = "Lokasi didapat. Hasil memakai jarak ke gunung api terdekat."; render(); },
    () => { $("dstat").textContent = "Izin lokasi ditolak. Pilih provinsi secara manual."; });
};
$("muat").onclick = () => load(true);
document.querySelectorAll(".tab").forEach(b => b.onclick = () => tab(b.dataset.t));
$("tgl").textContent = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
load(false);

setTimeout(() => $("res").scrollIntoView({ behavior: "smooth", block: "start" }), 60);