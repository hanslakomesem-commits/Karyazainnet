// Generated from the user-supplied Template-Artikel master ZIP (15 journals).
// The master DOCX and rules are copied, never fabricated from scratch.
export interface JournalMasterChoice {
  id: string;
  name: string;
  prodiLabel: string;
  docx: string;
  bodyFont: string;
  bodySize?: number | string | null;
  line?: number | string | null;
  titleMax?: number | null;
  abstractWords?: number[] | null;
  abstractLanguage?: 'id-only'|'en-only'|'bilingual';
  note: string;
  hasMaster: boolean;
  bundleEntry?: string;
  requiresEnglishTitle?: boolean;
}
export const JOURNAL_MASTER_CATALOG: JournalMasterChoice[] = [
  {
    "id": "karsa",
    "prodiLabel": "Lintas prodi — sosial, budaya, keislaman",
    "name": "KARSA",
    "docx": "templates/karsa/template.docx",
    "bodyFont": "Times New Roman",
    "bodySize": 12,
    "line": 1.0,
    "titleMax": 25,
    "abstractWords": [
      150,
      250
    ],
    "abstractLanguage": "bilingual",
    "note": "Logo/identitas KARSA dipertahankan dari DOCX asli; judul pendek dan nama penulis diterapkan pada header ganjil/genap.",
    "hasMaster": true
  },
  {
    "id": "sociale",
    "prodiLabel": "TIPS — Tadris IPS",
    "name": "SOCIALE",
    "docx": "templates/sociale/original.docx",
    "bodyFont": "Arial",
    "bodySize": 10,
    "line": 1,
    "titleMax": 20,
    "abstractWords": [
      150,
      200
    ],
    "abstractLanguage": "bilingual",
    "note": "SOCIALE: abstrak dua bahasa dalam sel tabel, artikel asli menyebut maksimal 12 halaman (riset), 16 halaman (review).",
    "hasMaster": true
  },
  {
    "id": "perdikan",
    "prodiLabel": "Lintas prodi — pengabdian masyarakat",
    "name": "PERDIKAN",
    "docx": "templates/perdikan/original.docx",
    "bodyFont": "Arial",
    "bodySize": 11,
    "line": 1,
    "titleMax": 20,
    "abstractWords": [
      250,
      300
    ],
    "abstractLanguage": "bilingual",
    "note": "PERDIKAN: abstrak bahasa Inggris dan Indonesia berada pada kolom kanan tabel dua bahasa.",
    "hasMaster": true
  },
  {
    "id": "panyonara",
    "prodiLabel": "TBI — Tadris Bahasa Inggris",
    "name": "PANYONARA",
    "docx": "templates/panyonara/original.docx",
    "bodyFont": "Cambria",
    "bodySize": 11,
    "line": 1.29,
    "titleMax": 20,
    "abstractWords": [
      150,
      250
    ],
    "abstractLanguage": "en-only",
    "note": "PANYONARA: spasi persis 17 pt untuk isi, abstrak miring dengan indent 2 cm, maksimal 4 kata kunci.",
    "hasMaster": true
  },
  {
    "id": "mabny",
    "prodiLabel": "MBS — Manajemen Bisnis Syariah",
    "name": "MABNY",
    "docx": "templates/mabny/original.docx",
    "bodyFont": "Garamond",
    "bodySize": 12,
    "line": 1,
    "titleMax": 15,
    "abstractWords": [
      150,
      250
    ],
    "abstractLanguage": "en-only",
    "note": "MABNY: template mengharuskan abstrak terstruktur (Purpose, Methodology, Findings, Implications, Originality). Jika artikel tidak terstruktur, penulis harus melengkapinya sendiri.",
    "hasMaster": true
  },
  {
    "id": "meyarsa",
    "prodiLabel": "KPI — Komunikasi dan Penyiaran Islam",
    "name": "MEYARSA",
    "docx": "templates/meyarsa/original.docx",
    "bodyFont": "Georgia",
    "bodySize": 11,
    "line": 1,
    "titleMax": 20,
    "abstractWords": [
      150,
      250
    ],
    "abstractLanguage": "bilingual",
    "note": "MEYARSA: abstrak dua bahasa, kata kunci dipisahkan titik koma.",
    "hasMaster": true
  },
  {
    "id": "kiddo",
    "prodiLabel": "PIAUD — Pendidikan Islam Anak Usia Dini",
    "name": "KIDDO",
    "docx": "templates/kiddo/original.docx",
    "bodyFont": "Verdana",
    "bodySize": 11,
    "line": 1,
    "titleMax": 20,
    "abstractWords": [
      150,
      250
    ],
    "abstractLanguage": "bilingual",
    "note": "KIDDO: judul, penulis dan abstrak masuk ke tabel asli dua kolom.",
    "hasMaster": true
  },
  {
    "id": "elnubuwwah",
    "prodiLabel": "ILHA — Ilmu Hadis",
    "name": "El Nubuwwah",
    "docx": "templates/elnubuwwah/original.docx",
    "bodyFont": "Book Antiqua",
    "bodySize": 11,
    "line": 1,
    "titleMax": 20,
    "abstractWords": [
      150,
      250
    ],
    "abstractLanguage": "bilingual",
    "note": "El Nubuwwah: judul/abstrak dua bahasa, jangan menyalin tanggal penerimaan contoh.",
    "hasMaster": true
  },
  {
    "id": "ghancaran",
    "prodiLabel": "TBIN — Tadris Bahasa Indonesia",
    "name": "GHANCARAN",
    "docx": "templates/ghancaran/original.docx",
    "bodyFont": "Cambria",
    "bodySize": 12,
    "line": 1.5,
    "titleMax": 12,
    "abstractWords": [
      150,
      250
    ],
    "abstractLanguage": "en-only",
    "note": "GHANCARAN: sampel memiliki judul contoh di awal badan dan beberapa section; judul utama dipasang pada area artikel, judul sampel dihapus.",
    "hasMaster": true
  },
  {
    "id": "alhuquq",
    "prodiLabel": "HES — Hukum Ekonomi Syariah",
    "name": "Al-Huquq",
    "docx": "templates/alhuquq/original.docx",
    "bodyFont": "Book Antiqua",
    "bodySize": 11,
    "line": 1,
    "titleMax": 20,
    "abstractWords": [
      200,
      250
    ],
    "abstractLanguage": "id-only",
    "note": "Al-Huquq: abstrak dalam satu kolom, penulisan footnote dari sumber dipertahankan.",
    "hasMaster": true
  },
  {
    "id": "shafin",
    "prodiLabel": "AS — Akuntansi Syariah",
    "name": "SHAFIN",
    "docx": "templates/shafin/original.docx",
    "bodyFont": "Garamond",
    "bodySize": 12,
    "line": 1,
    "titleMax": 15,
    "abstractWords": [
      150,
      250
    ],
    "abstractLanguage": "en-only",
    "note": "SHAFIN: logo/kepala jurnal dan tabel ARTICLE INFO–ABSTRACT asli tetap dipertahankan.",
    "hasMaster": true
  },
  {
    "id": "nuansa",
    "prodiLabel": "Lintas prodi — sosial dan keagamaan Islam",
    "name": "NUANSA",
    "docx": "templates/nuansa/original.docx",
    "bodyFont": "Garamond",
    "bodySize": 12,
    "line": 1.2,
    "titleMax": 15,
    "abstractWords": [
      150,
      250
    ],
    "abstractLanguage": "bilingual",
    "note": "NUANSA: judul Courier New 17 pt berasal dari template dan halaman sampul/halaman abstrak ditahan dari DOCX asli.",
    "hasMaster": true
  },
  {
    "id": "enasa",
    "prodiLabel": "Tadris IPA — Pendidikan IPA",
    "name": "E-NASA",
    "docx": "templates/enasa/original.docx",
    "bodyFont": "Garamond",
    "bodySize": 12,
    "line": 1.15,
    "titleMax": 20,
    "abstractWords": [
      150,
      200
    ],
    "abstractLanguage": "bilingual",
    "note": "E-NASA: abstrak dua bahasa pada tabel; Garamond 12, spasi 1,15; layout 1 kolom.",
    "hasMaster": true
  },
  {
    "id": "iqtishadia",
    "prodiLabel": "ES / PBS — Ekonomi dan Perbankan Syariah",
    "name": "IQTISHADIA",
    "docx": "templates/iqtishadia/original.docx",
    "bodyFont": "Cambria",
    "bodySize": 11,
    "line": 1,
    "titleMax": 15,
    "abstractWords": [
      150,
      250
    ],
    "abstractLanguage": "en-only",
    "note": "IQTISHADIA: templat asli menuliskan Cambria 11 pada isi, Garamond 13 pada judul.",
    "hasMaster": true
  },
  {
    "id": "rabbani",
    "prodiLabel": "PAI — Pendidikan Agama Islam",
    "name": "RABBANI: Jurnal Pendidikan Agama Islam",
    "docx": "templates/rabbani/word2010_base.docx",
    "bodyFont": "Book Antiqua",
    "bodySize": 12,
    "line": 1.5,
    "titleMax": 25,
    "abstractWords": [
      150,
      200
    ],
    "abstractLanguage": "id-only",
    "note": "KHUSUS RABBANI: hanya ABSTRAK Indonesia. Menggunakan master Word 2010 yang sudah disimpan ulang melalui LibreOffice dan dibersihkan dari artikel contoh. Kotak biru mengalir sebagai tabel Word, logo dan header asli tetap tersedia.",
    "hasMaster": true
  },
  {
    id: 'mubtadi', name: 'MUBTADI: Jurnal Pendidikan Ibtidaiyah',
    prodiLabel: 'PGMI / PGSD — Pendidikan Guru Madrasah Ibtidaiyah / Sekolah Dasar',
    docx: 'templates/mubtadi/original.docx',
    bodyFont: 'Times New Roman', bodySize: 12, line: 1.15,
    abstractWords: [150, 200], abstractLanguage: 'bilingual',
    note: 'Master unggahan 2026. Judul kapital 13 pt bold; isi 12 pt spasi 1,15; Abstrak dan Abstract masing-masing 150–200 kata (11 pt, spasi 1); maksimal lima kata kunci; daftar pustaka APA 7, spasi 1. Identitas terbit tidak boleh dikarang.',
    hasMaster: true
  },
{"id":"alibbaa","name":"ALIBBAA’","prodiLabel":"PBA — Pendidikan Bahasa Arab","bodyFont":"Garamond","bodySize":12,"line":1,"abstractLanguage":"en-only","requiresEnglishTitle":false,"note":"Master 2020; periksa bahasa dan ketentuan sitasi terbaru.","hasMaster":true,"docx":"masters-6-20261130.zip","bundleEntry":"alibbaa/original.docx"},
{"id":"rejiem","name":"re-JIEM","prodiLabel":"MPI — Manajemen Pendidikan Islam","bodyFont":"Times New Roman","bodySize":12,"line":1,"abstractLanguage":"bilingual","requiresEnglishTitle":true,"note":"Chicago 17 full note; judul Inggris dan abstrak bilingual.","hasMaster":true,"docx":"masters-6-20261130.zip","bundleEntry":"rejiem/original.docx","titleMax":20},
{"id":"educons","name":"EDU CONSILIUM","prodiLabel":"BKPI — Bimbingan dan Konseling Pendidikan Islam","bodyFont":"Cambria","bodySize":11,"line":1,"abstractLanguage":"bilingual","requiresEnglishTitle":true,"note":"APA 7; abstrak bilingual dalam tabel asli. Periksa sitasi penulis-tahun.","hasMaster":true,"docx":"masters-6-20261130.zip","bundleEntry":"educons/original.docx","abstractWords":[150,250]},
{"id":"asshahifah","name":"AS-SHAHIFAH","prodiLabel":"HTN — Hukum Tata Negara","bodyFont":"Garamond","bodySize":12,"line":1,"abstractLanguage":"bilingual","requiresEnglishTitle":false,"note":"Abstrak bilingual; gaya referensi perlu diverifikasi.","hasMaster":true,"docx":"masters-6-20261130.zip","bundleEntry":"asshahifah/original.docx"},
{"id":"revelatia","name":"REVELATIA","prodiLabel":"IAT — Ilmu Al-Qur’an dan Tafsir","bodyFont":"Palatino Linotype","bodySize":11,"line":1,"abstractLanguage":"bilingual","requiresEnglishTitle":true,"note":"Judul Inggris dan Indonesia, Turabian, abstrak bilingual.","hasMaster":true,"docx":"masters-6-20261130.zip","bundleEntry":"revelatia/original.docx","abstractWords":[150,200]},
{"id":"almanhaj","name":"AL-MANHAJ","prodiLabel":"HKI — Hukum Keluarga Islam","bodyFont":"Book Antiqua","bodySize":11,"line":1,"abstractLanguage":"en-only","requiresEnglishTitle":false,"note":"Master rekonstruksi dari PDF, bukan DOCX resmi. Chicago 16; periksa hasil sebelum pengiriman.","hasMaster":true,"docx":"masters-6-20261130.zip","bundleEntry":"almanhaj/original.docx"}
];

// Grouped for UIN Madura S1 admissions 2026. Missing masters are informational, never selectable.
export interface JournalFacultyGroup { label:string; entries:Array<{prodi:string;templateId:string|null;candidate?:string}> }
export const JOURNAL_FACULTY_GROUPS:JournalFacultyGroup[] = [
  {
    "label": "Fakultas Tarbiyah dan Ilmu Keguruan (FTIK)",
    "entries": [
      {
        "prodi": "PAI — Pendidikan Agama Islam",
        "templateId": "rabbani"
      },
      {
        "prodi": "PBA — Pendidikan Bahasa Arab",
        "templateId": "alibbaa",
        "candidate": "ALIBBAA’"
      },
      {
        "prodi": "TBI — Tadris Bahasa Inggris",
        "templateId": "panyonara"
      },
      {
        "prodi": "MPI — Manajemen Pendidikan Islam",
        "templateId": "rejiem",
        "candidate": "re-JIEM"
      },
      {
        "prodi": "PGMI — Pendidikan Guru Madrasah Ibtidaiyah",
        "templateId": "mubtadi"
      },
      {
        "prodi": "PIAUD — Pendidikan Islam Anak Usia Dini",
        "templateId": "kiddo"
      },
      {
        "prodi": "TIPS — Tadris Ilmu Pengetahuan Sosial",
        "templateId": "sociale"
      },
      {
        "prodi": "TBIN — Tadris Bahasa Indonesia",
        "templateId": "ghancaran"
      },
      {
        "prodi": "BKPI — Bimbingan dan Konseling Pendidikan Islam",
        "templateId": "educons",
        "candidate": "Edu Consilium"
      },
      {
        "prodi": "TM — Tadris Matematika",
        "templateId": null,
        "candidate": "SETTONG"
      },
      {
        "prodi": "TIPA — Tadris IPA",
        "templateId": "enasa"
      }
    ]
  },
  {
    "label": "Fakultas Syariah",
    "entries": [
      {
        "prodi": "HKI — Hukum Keluarga Islam",
        "templateId": "almanhaj",
        "candidate": "Al-Manhaj"
      },
      {
        "prodi": "HES — Hukum Ekonomi Syariah",
        "templateId": "alhuquq"
      },
      {
        "prodi": "HTN — Hukum Tata Negara",
        "templateId": "asshahifah",
        "candidate": "As-Shahifah"
      }
    ]
  },
  {
    "label": "Fakultas Ekonomi dan Bisnis Islam (FEBI)",
    "entries": [
      {
        "prodi": "PBS / ES — Perbankan Syariah / Ekonomi Syariah",
        "templateId": "iqtishadia"
      },
      {
        "prodi": "AS — Akuntansi Syariah",
        "templateId": "shafin"
      },
      {
        "prodi": "MBS — Manajemen Bisnis Syariah",
        "templateId": "mabny"
      }
    ]
  },
  {
    "label": "Fakultas Ushuluddin dan Dakwah (FAUD)",
    "entries": [
      {
        "prodi": "IAT — Ilmu Al-Qur’an dan Tafsir",
        "templateId": "revelatia",
        "candidate": "REVELATIA"
      },
      {
        "prodi": "KPI — Komunikasi dan Penyiaran Islam",
        "templateId": "meyarsa"
      },
      {
        "prodi": "ILHA — Ilmu Hadis",
        "templateId": "elnubuwwah"
      },
      {
        "prodi": "Psikologi Islam",
        "templateId": null,
        "candidate": "Jurnal khusus belum terverifikasi"
      }
    ]
  },
  {
    "label": "Jurnal lintas fakultas / prodi",
    "entries": [
      {
        "prodi": "Sosial, budaya, dan keislaman",
        "templateId": "karsa"
      },
      {
        "prodi": "Sosial dan keagamaan Islam",
        "templateId": "nuansa"
      },
      {
        "prodi": "Pengabdian masyarakat",
        "templateId": "perdikan"
      }
    ]
  }
];

export function findJournalMaster(id?: string | null) {
  return JOURNAL_MASTER_CATALOG.find(item => item.id === id);
}

/** Trusted journal instructions. Never concatenate user-submitted arbitrary prompts. */
export function journalTemplateInstruction(id?: string | null): string {
  const t = findJournalMaster(id);
  if (!t) return '';
  const n = Array.isArray(t.abstractWords) && t.abstractWords.length === 2
    ? `Panjang abstrak jurnal: ${t.abstractWords[0]}–${t.abstractWords[1]} kata.` : '';
  const language = t.abstractLanguage === 'id-only'
    ? 'Abstrak dan kata kunci Bahasa Indonesia saja (tanpa Inggris).'
    : t.abstractLanguage === 'en-only' ? 'Abstract dan Keywords Inggris diperlukan.' : 'Abstrak mengikuti bahasa pada pedoman jurnal.';
  const maxTitle = t.titleMax ? `Batas judul jurnal: ${t.titleMax} kata.` : '';
  const specific = t.id === 'mubtadi' ? ' KHUSUS MUBTADI: Abstrak Indonesia dan Abstract Inggris masing-masing satu paragraf 150–200 kata, maksimal lima kata kunci per bahasa. Cantumkan tujuan, metode, subjek/populasi, sampel, instrumen dan hasil hanya jika tersedia. Bagian PENDAHULUAN, METODE, HASIL PENELITIAN DAN PEMBAHASAN, KESIMPULAN, DAFTAR PUSTAKA. Gunakan sitasi penulis-tahun dan referensi APA 7 berdasarkan sumber nyata; jangan mengarang catatan kaki, nomor halaman, email, nomor WA, DOI atau data. ' : '';
  return `JURNAL TARGET: ${t.name}. ${maxTitle} ${n} ${language} ${specific} ${t.bundleEntry?t.note:''} ` +
    'Pertahankan data penelitian, jenis metode, hasil, angka, kutipan dan referensi yang benar-benar ada di skripsi. ' +
    'Jangan membuat DOI, volume, nomor, tahun publikasi, narasumber atau rujukan yang tidak ada. ' +
    'Jika aturan jurnal bertentangan dengan target umum 18 halaman, utamakan aturan jurnal; ' +
    'format Word akhir diterapkan oleh master jurnal DOCX yang resmi.';
}
