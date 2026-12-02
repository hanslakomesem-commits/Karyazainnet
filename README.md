# ZAIN.NET Menu 12 Link 2 — AI Studio standalone
Source asli dipisah dari Karyazainnet commit 6c7dea2df34d50456ff3d5a57ad58ddb38a0310b. Tidak menggunakan Render produksi, Supabase, saldo, AGC, atau data pelanggan. Prompt OCR dan audit visual Gemini, logika pemetaan judul, OCR lokal V5.3 dan mesin PDF dipertahankan. Koneksi memakai satu GEMINI_API_KEY, model gemini-3.1-flash-lite, pengaman kuota/lokasi tetap aktif. Custom Scan dan Pembatas disertakan. PDF referensi pelanggan dan dokumen contoh tidak disertakan; master PDF bersih dan logo untuk generator disertakan.

## Google AI Studio
1. Buka Build mode; pilih Import from GitHub jika tersedia. Gunakan branch link2-aistudio-standalone (atau unggah ZIP ini ke repo baru milik Anda, lalu import repo baru). Tidak perlu import main Karyazainnet.
2. Di Secrets server, atur GEMINI_API_KEY dari proyek yang ingin diuji. Atur LINK2_TEST_TOKEN dengan string acak minimal 16 karakter (bukan API key). Jangan bagikan kedua nilai.
3. Pastikan menjalankan npm run dev (server.ts, port 3000 atau PORT dari runtime). Jangan pindahkan API key ke browser. Preview harus dalam konteks privat; jangan publish aplikasi pengujian.
4. Klik Atur token uji, masukkan LINK2_TEST_TOKEN. Klik Tes Gemini: OK untuk melihat jenis kegagalan, HTTP, dan waktu respons. Jika berhasil, unggah foto cover nonrahasia dan pilih Gemini. Bandingkan dengan OCR lokal. Jangan melakukan pengujian berulang bila Google menolak lokasi/kuota.

## Lokal
Node.js 20+, npm install, salin .env.example ke .env, isi kedua secret, npm run dev, buka http://localhost:3000. npm run build untuk cek tipe; npm test untuk cek pemisahan kode. CDN asli diperlukan untuk PDF.js/PDF-lib/Tesseract dan font terbuka; font tidak dikemas dalam ZIP. Font Arab/custom mengikuti pilihan file font asli pada UI.

## Batasan
Paket ini untuk diagnosis privat, bukan layanan publik. Tidak ada live test Gemini atau uji cetak dalam proses pengemasan. Health Check memakai prompt pendek terpisah; hasil sukses tidak menjamin semua foto terbaca. API key hanya pada server, tidak ada key produksi. Token test hanya autentikasi sederhana untuk lingkungan privat; tidak menggantikan autentikasi admin produksi. Tidak ada pengalihan key ketika provider menolak lokasi/kuota.
