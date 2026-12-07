export interface ConvertedPdfPage {
  dataUrl: string;
  blob: Blob;
  file: File;
  width: number;
  height: number;
  pageNumber: number;
  fileName: string;
  originalFileName: string;
  extractedText?: string;
  isStnk?: boolean;
  isKtp?: boolean;
}

import { convertPdfToJpgPages as convertSharedPdf, warmPhotoGridPdf } from '../../gabungFile/utils/pdfConverter';

/**
 * Deteksi pintar dokumen STNK / TBPKP / Pajak Kendaraan Bermotor
 * Berdasarkan nama berkas, teks OCR / teks PDF, serta rasio aspek dokumen asli
 */
export function detectIsStnk(fileName = '', text = '', width = 0, height = 0): boolean {
  const name = fileName.toLowerCase();
  const upperText = (text || '').toUpperCase();

  // 1. Cek nama berkas (seperti ETBPKP_M_5957_AX_2027.pdf, STNK.pdf, scan_tbpkp.jpg, pajak_stnk.pdf, dll.)
  const namePatterns = [
    'stnk',
    'etbpkp',
    'tbpkp',
    'pkb',
    'samsat',
    'pajak_motor',
    'pajak_mobil',
    'pajak_kendaraan',
    'swdkllj',
    'pnbp_stnk',
    'pembayaran_pajak',
    'kendaraan',
    'surat_tanda_nomor',
    'tanda_nomor_kendaraan',
    'bpkb',
    'pajak',
    'plat',
    'motor',
    'mobil',
  ];
  if (namePatterns.some((pattern) => name.includes(pattern))) {
    return true;
  }

  // 2. Cek teks dokumen di dalam PDF / OCR
  const textKeywords = [
    'SURAT TANDA NOMOR KENDARAAN',
    'PELUNASAN KEWAJIBAN PEMBAYARAN',
    'TANDA BUKTI PELUNASAN',
    'SURAT KETETAPAN PAJAK DAERAH',
    'SKPD',
    'SWDKLLJ',
    'BBNKB',
    'PNBP STNK',
    'SAMSAT',
    'NOMOR REGISTER',
    'NO. KOHIR',
    'JUMLAH BAYAR',
    'BIAYA PNBP',
    'TNKB',
    'OPSEN PKB',
    'NOMOR POLISI',
    'NO. POLISI',
    'NOMOR RANGKA',
    'NOMOR MESIN',
    'MEREK / TYPE',
    'MEREK/TYPE',
    'JENIS / MODEL',
    'TAHUN PEMBUATAN',
    'WARNA TNKB',
    'BAHAN BAKAR',
    'KEPOLISIAN DAERAH',
    'KORLANTAS',
    'DITLANTAS',
    'SUBDIT REGIDENT',
  ];
  if (textKeywords.some((kw) => upperText.includes(kw))) {
    return true;
  }

  // 3. Cek rasio aspek (dokumen STNK lembaran biasanya rasio lebar:tinggi ~2.2 s/d ~3.4)
  if (width > 0 && height > 0) {
    const ratio = Math.max(width, height) / Math.min(width, height);
    if (ratio >= 2.0 && ratio <= 3.5) {
      return true;
    }
  }

  return false;
}

/**
 * Deteksi dokumen KTP Republik Indonesia
 */
export function detectIsKtp(fileName = '', text = '', width = 0, height = 0): boolean {
  const name = fileName.toLowerCase();
  const upperText = (text || '').toUpperCase();

  if (name.includes('ktp') || name.includes('nik') || name.includes('e-ktp')) {
    return true;
  }

  const ktpKeywords = [
    'KARTU TANDA PENDUDUK',
    'REPUBLIK INDONESIA',
    'PROVINSI',
    'NIK',
    'GOL. DARAH',
    'AGAMA',
    'STATUS PERKAWINAN',
    'KEWARGANEGARAAN',
  ];
  if (ktpKeywords.some((kw) => upperText.includes(kw))) {
    return true;
  }

  if (width > 0 && height > 0) {
    const ratio = Math.max(width, height) / Math.min(width, height);
    // KTP aspect ratio 85.6 / 54 ≈ 1.585
    if (ratio >= 1.45 && ratio <= 1.75 && (name.includes('identitas') || name.includes('card') || name.includes('kartu'))) {
      return true;
    }
  }

  return false;
}

function prefersLegacyBrowser(): boolean {
  return typeof navigator !== 'undefined' && /Windows NT 6\.[01]|Firefox\/(?:[1-9]\d|10\d|11[0-5])\b/.test(navigator.userAgent);
}
export function preparePhotoGridPdf(): Promise<void> {
  return warmPhotoGridPdf(prefersLegacyBrowser());
}

/** Reuse the version-matched PDF worker and bounded rendering from Menu 10.
 * Identity documents remain on the device unless server conversion is explicitly selected.
 */
export async function convertPdfToJpgPages(
  file: File,
  quality = 0.94,
  scale = 2.5,
  onProgress?: (msg: string) => void,
  useServer = false
): Promise<ConvertedPdfPage[]> {
  const legacyBrowser = prefersLegacyBrowser();
  const knownDocument = detectIsStnk(file.name) || detectIsKtp(file.name);
  const pages = await convertSharedPdf(file, {quality, scale, onProgress,
    extractText: !knownDocument, localOnly: !useServer, preferServer: useServer,
    preferLegacy: legacyBrowser, fastFallback: true, photoGridFast: true});
  if (!pages.length) throw new Error('PDF tidak menghasilkan halaman JPG.');
  return pages.map(page => {
    const extractedText = page.extractedText || '';
    const isStnk = detectIsStnk(file.name, extractedText, page.width, page.height);
    return {
      dataUrl: page.dataUrl, blob: page.file, file: page.file,
      width: page.width, height: page.height, pageNumber: page.pageNumber,
      fileName: page.file.name, originalFileName: file.name, extractedText,
      isStnk, isKtp: !isStnk && detectIsKtp(file.name, extractedText, page.width, page.height),
    };
  });
}
