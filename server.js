/* server.js: letakkan di folder yang sama dengan file *_node.js-mu.
   Jalankan:  npm install express cors   lalu   node server.js
   Buka:      http://localhost:3000/index.html */
const express = require("express");
const path = require("path");
const app = express();
try { app.use(require("cors")()); } catch (e) { /* cors opsional bila satu origin */ }

/* Peta route -> file milikmu. Ubah bila nama file berbeda. */
const MODULES = {
  gunung:    "./datagunung_node.js",
  gerakan:   "./datagerakantanah_node.js",
  vona:      "./datavona_node.js",
  gempa:     "./gempaterkini_node.js",
  statistik: "./datastatistik_node.js",
  zona:      "./datazona_node.js",
  letusan:   "./letusanterkini_node.js",
  tanggapan: "./tanggapan_node.js",
  provinsi:  "./daftarprovinsi_node.js",
  kabkota:   "./daftarkabkota_node.js",
  kec:       "./daftarkec_node.js"
};

/* Memanggil file dengan beberapa gaya ekspor yang umum:
   module.exports = fn | { namaFungsi } | { default: fn } | data JSON langsung */
async function panggil(key, query) {
  const m = require(path.resolve(__dirname, MODULES[key]));
  const fn = typeof m === "function" ? m
    : typeof m.default === "function" ? m.default
    : Object.values(m).find(v => typeof v === "function");
  if (fn) return fn(query);
  if (m && Object.keys(m).length) return m;   // file mengekspor data langsung
  throw new Error(`${MODULES[key]} tidak mengekspor fungsi atau data`);
}

const ROUTE = {
  gunung: "/api/gunung",
  gerakan: "/api/gerakantanah",
  vona: "/api/vona",
  gempa: "/api/gempaterkini",
  statistik: "/api/statistik",
  zona: "/api/zona",
  letusan: "/api/letusanterkini",
  tanggapan: "/api/tanggapan",
  provinsi: "/api/provinsi",
  kabkota: "/api/kabkota",
  kec: "/api/kecamatan"
};

for (const key in ROUTE) {
  app.get(ROUTE[key], async (req, res) => {
    try { res.json(await panggil(key, req.query)); }
    catch (e) { console.error(key, e.message); res.status(500).json({ error: e.message }); }
  });
}

app.use(express.static(__dirname));   // sajikan index.html, script.js, style.css
app.listen(3000, () => console.log("Server siap di http://localhost:3000"));