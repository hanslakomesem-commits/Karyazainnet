export interface FootnoteItem {
  id: string;
  number: number;
  text: string;
  sectionId?: string;
  anchorWord?: string;
  sourceType?: 'book' | 'interview' | 'other';
}

export interface JournalMetadata {
  judul: string;
  judulEnglish?: string;
  nama: string;
  nim?: string;
  bulanTahun?: string;
  prodi: string;
  email: string;
  instansi?: string;
}

export interface JournalAbstract {
  abstrakIndo: string;
  keywordsIndo: string[];
  abstrakEnglish: string;
  keywordsEnglish: string[];
}

export interface JournalArticle {
  extractive?: boolean;
  sourceItalicRanges?: Record<string, Array<[start: number, end: number]>>;
  id: string;
  createdAt: string;
  metadata: JournalMetadata;
  abstract: JournalAbstract;
  pendahuluan: string;
  metode: string;
  hasil: string;
  pembahasan: string;
  kesimpulan: string;
  daftarPustaka: string[];
  /** Original reference pool for Link 7 verification; not exported as bibliography. */
  sourceBibliography?: string[];
  /** New Link 7 articles reconstruct bibliography exclusively from retained native notes. */
  bibliographyMode?: 'footnotes';
  qualityEdits?:string[];
  translationEngine?: 'source'|'gemini'|'fallback';
  abstractEnglishFallback?: boolean;
  footnotes: FootnoteItem[];
  selectedModel?: string;
  detectedMethodType?: 'kualitatif' | 'kuantitatif' | 'pustaka' | 'rnd' | 'campuran';
  methodologyDetails?: string;
}

export interface SkripsiInput {
  rawText: string;
  sourceFootnotes?: Record<string, string>;
  fileName?: string;
  fileSize?: number;
  /** Original thesis bytes, kept in browser memory for five-file ZIP. */
  originalFile?: File;
  /** Original matching thesis PDF for ZIP output, kept in browser memory. */
  originalPdf?: File;
  signedLibraryPages?: import('../utils/signedLibraryPages').SignedPageUploads;
  metadata: JournalMetadata;
  targetLengthPages?: number;
  footnoteStyle: 'chicago' | 'apa' | 'custom_footnote';
  selectedModel?: string;
  methodologyType?: 'auto' | 'kualitatif' | 'kuantitatif' | 'pustaka' | 'rnd' | 'campuran';
}
