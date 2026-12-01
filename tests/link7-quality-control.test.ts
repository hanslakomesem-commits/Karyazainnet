import test from 'node:test';
import assert from 'node:assert/strict';
import {extractStage3Sources,matchStage3Footnotes} from '../server/journal7/stage3Sources.js';
const cases=[
  [
    "undated",
    "DAFTAR PUSTAKA\nAl-Qur’an dan Terjemahannya.\nUndang-Undang Nomor 1 Tahun 1974 tentang Perkawinan.\nLAMPIRAN",
    2
  ],
  [
    "undated middle",
    "DAFTAR PUSTAKA\nAhmad, A. (2020). Buku pertama.\nAl-Qur’an dan Terjemahannya.\nSari, B. (2021). Buku kedua.\nLAMPIRAN",
    3
  ],
  [
    "Chicago wrap",
    "DAFTAR PUSTAKA\nAhmad, A. Buku penelitian dengan judul panjang.\n    Jakarta: Penerbit, 2020.\nSari, B. (2021). Buku kedua.\nLAMPIRAN",
    2
  ],
  [
    "photo",
    "DAFTAR PUSTAKA\nAhmad, A. (2020). Buku pertama.\nFOTO KEGIATAN\nKegiatan dilaksanakan pada tanggal 12 Oktober 2026.\nLAMPIRAN",
    1
  ],
  [
    "inline heading",
    "BAB V\nKesimpulan.\nDAFTAR PUSTAKA Ahmad, A. (2020). Buku pertama.\nLAMPIRAN",
    1
  ],
  [
    "inline appendix",
    "DAFTAR PUSTAKA\nAhmad, A. (2020). Buku pertama.\nSari, B. (2021). Buku kedua.\n    diakses 10 Juni 2026 Lampiran 1 Pernyataan Keaslian Tulisan\nPamekasan, 13 Oktober 2026",
    2
  ],
  [
    "wrapped appendix",
    "DAFTAR PUSTAKA\nAhmad, A. (2020). Buku pertama.\nDiakses 10 Juni 2026 Lampiran\n1 Pernyataan\nKeaslian Tulisan\nData fiktif",
    1
  ],
  [
    "toc",
    "DAFTAR ISI\nDAFTAR PUSTAKA\nBAB I\nTeks pembahasan\nBAB V\nPENUTUP\nTemuan.\nDAFTAR PUSTAKA\nAhmad, A. (2020). Buku pertama.\nLAMPIRAN\nFiktif, B. (2026). Bukan rujukan.",
    1
  ],
  [
    "ordinary reference",
    "DAFTAR PUSTAKA\nSari, A. (2021). Analisis pedoman wawancara dalam riset.\nLAMPIRAN",
    1
  ],
  [
    "none",
    "BAB V\nKesimpulan penelitian.",
    0
  ],
  [
    "Arabic and corporate authors across blank PDF lines",
    "DAFTAR PUSTAKA\nal-Zuhaili, Wahbah. Al-Fiqh al-Islami wa Adillatuhu. Jilid 9. Damsyiq: Daral-\n\nFikr, 2007.\n\nal-Syatibi, Abu Ishaq al-Syatibi. al-Muwafaqat fi Ushul al-Syari’ah. Juz II.\n\nBadan Pusat Statistik Kabupaten Pamekasan. Kecamatan Pademawu Dalam\n\nAngka 2025.\n\nDepartemen Agama RI. Al-Qur’an dan Terjemahannya. Bandung: Syaamil\nLAMPIRAN",
    4
  ],
  [
    "wrapped URL",
    "DAFTAR PUSTAKA\nSari, A. (2021). Artikel.\n\nhttps://contoh.id/penduduk-\n\nusia-produktif/\n\n?abc=123&x=2\n\nDiakses tanggal 10 Juni 2026.\nAhmad, B. (2022). Buku.\nLAMPIRAN",
    2
  ],
  [
    "capitalized title continuations",
    "DAFTAR PUSTAKA\nSari, A. (2021). “Problematika Iddah Dan Ihdad (Menurut Madzhab\n\nSyariah dalam Psikoterapi Keluarga Muslim”. Maqasid: Jurnal Studi\n\n234 Tentang Iddah Perempuan Yang Meninggal Suaminya: Pendekatan\n\nTafsir Ahkam Dan Psikologi”.\nAhmad, B. (2022). Buku.\nLAMPIRAN",
    2
  ]
];
for(const [name,input,n] of cases as [string,string,number][])test(name,()=>{const got=extractStage3Sources(input).references;assert.equal(got.length,n);assert.ok(!got.some(s=>/Pamekasan|Keaslian Tulisan|Data fiktif|Bukan rujukan|FOTO KEGIATAN/.test(s)));});
test('ambiguous author year does not create note',()=>{const notes=matchStage3Footnotes(['Ahmad, A. (2020). Buku A.','Sari, B. (2021). Buku B.','Sari, C. (2021). Buku C.'],{pendahuluan:'Ahmad (2020) dan Sari (2021).'},'chicago');assert.equal(notes.length,1);assert.equal(notes[0].anchorWord,'Ahmad (2020)');});
test('APA does not create automatic footnotes',()=>assert.equal(matchStage3Footnotes(['Ahmad, A. (2020). Buku A.'],{pendahuluan:'Ahmad (2020).'},'apa').length,0));

test('wrapped URL retains complete address',()=>assert.ok(extractStage3Sources("DAFTAR PUSTAKA\nSari, A. (2021). Artikel.\n\nhttps://contoh.id/penduduk-\n\nusia-produktif/\n\n?abc=123&x=2\n\nDiakses tanggal 10 Juni 2026.\nAhmad, B. (2022). Buku.\nLAMPIRAN").references[0].includes('https://contoh.id/penduduk-usia-produktif/?abc=123&x=2')));
