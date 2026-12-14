# ZAIN.NET — Menu 1 Link 7: paket uji AI Studio

Snapshot sumber: 14 Desember 2026, main `4a4e53e3cc168ec99646400fdcb29df46bd89649`.
Branch ini hanya untuk **preview pribadi/eksperimen**, bukan untuk dipasang sebagai website produksi.
Seluruh source asli dan template master disertakan agar dependensi lintas modul tidak hilang.
Empat file konfigurasi/entry/auth/Gemini diadaptasi hanya di branch uji ini.

## Menjalankan
1. Ekstrak ZIP dan buka folder proyek yang berisi package.json.
2. Gunakan Node.js 22. Jalankan `npm install` lalu `npm run dev`.
3. Buka preview port 3000 (atau PORT yang ditentukan platform).
4. Pilih mode artikel Word, template jurnal, lalu unggah skripsi.
5. Untuk mode AI, masukkan GEMINI_API_KEY milik sendiri melalui Secrets/environment server. Jangan taruh key di kode frontend atau chat.

Mesin lokal tetap digunakan. Perencanaan AI via Oregon produksi sengaja dinonaktifkan; penerjemahan Gemini dapat menggunakan key sendiri jika tersedia. Tanpa key, gunakan fallback lokal sesuai kemampuan engine.
Konversi PDF dan normalisasi Word memerlukan LibreOffice (lihat Dockerfile asli; pastikan binari tersedia di lingkungan uji). Penerjemahan offline memerlukan model terkait. Jika lingkungan AI Studio tidak menyediakan LibreOffice, sebagian fitur template, PDF dan ZIP bisa gagal. Jangan mengganti berkas gagal dengan hasil yang tidak valid.

## Isi penting
- src/journalConverter: UI, mesin artikel, metadata, ekstraksi, footnote, referensi, template dan ekspor.
- server/journal7: backend Word/PDF, penerjemahan, validasi dan ekstraksi.
- public/articleTemplates: master DOCX, aturan dan engine template termasuk bundel master tambahan.
- public/covercd-template.docx dan aset terkait: cover CD.
- package.json + package-lock.json: dependensi.

## Isolasi
Entry standalone memakai akun uji lokal dan tidak menghubungi Supabase produksi, tidak memotong saldo atau kuota pelanggan. Fitur khusus admin dapat diuji. Server uji memberikan akses admin lokal bagi pengguna preview; jangan membagikan atau mempublikasikan preview ini. Untuk produksi, gunakan branch main dengan autentikasi asli. Tidak ada API key rahasia produksi yang sengaja disertakan. Kode sumber asli mungkin masih memuat URL layanan dan publishable key publik sebagai referensi historis, bukan konfigurasi uji.
