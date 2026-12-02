# ZAIN.NET Menu 1 Link 7 — AI Studio standalone
Source produksi bcc098c99e4383980c25990a5b85b19430c991e9, dipisah untuk pengujian privat. Prompt tiga tahap, ekstraksi, perbaikan abstrak, catatan kaki, daftar pustaka, pilihan Word / ZIP 5 file, fallback lokal dan template jurnal dipertahankan. Pembayaran dan autentikasi Supabase produksi dikeluarkan dari paket; semua API privat dilindungi LINK7_TEST_TOKEN. Hanya GEMINI_API_KEY utama digunakan, tanpa rotasi untuk pembatasan Google. Tidak ada key produksi atau database pelanggan.

## AI Studio
Import branch link7-aistudio-standalone, atau unggah ZIP ke repository baru privat lalu import. Set Secrets GEMINI_API_KEY dan LINK7_TEST_TOKEN (acak minimal 16 karakter); jalankan npm run dev pada PORT runtime (default 3000). Masukkan token uji pada banner, bukan API key. Tes Gemini memakai prompt pendek. Gunakan dokumen uji yang diizinkan, jangan publikasikan app atau rahasia. Pilih Word terlebih dahulu untuk diagnosis AI.

## Batasan AI Studio
Konversi Word/PDF, penghitung halaman, normalisasi template dan paket 5 file bergantung pada LibreOffice; ekstraksi PDF server bergantung pada Poppler. Jika sandbox AI Studio tidak menyediakan keduanya, fungsi tersebut mungkin gagal, meski generator Word dan pembacaan lokal dapat bekerja. Dockerfile menyertakan instalasi sistem dan model offline Argos/CTranslate2 untuk runtime Docker. Model offline tidak dikemas sebagai file; memerlukan instalasi. Jika terjemahan gagal, mode artikel biasa dapat tetap menggunakan abstrak Indonesia sesuai source asli. Jangan mengganti PDF dengan file palsu atau mengklaim ZIP lengkap jika konversi gagal. Template yang membutuhkan LibreOffice mungkin tidak tersedia.

## Lokal / Docker
Node 22+, npm install, npm run dev; atau docker build -t link7-test . dan docker run --env-file .env -p 3000:3000 link7-test. npm run build dan npm test. API key tetap server-side. Paket tidak diuji langsung dengan key atau dokumen produksi saat dibuat. Semua artikel harus diperiksa sebelum digunakan.
