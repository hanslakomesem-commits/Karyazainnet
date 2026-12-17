import JSZip from 'jszip';
import {studentArchiveName} from './outputMode';
import type { JournalArticle } from '../types/journal';
import { buildJournalDocx } from './docxExport';
import { buildCoverCdDocx } from './coverCdExport';

const safeName = (value: string) =>
  value.trim().slice(0, 45).replace(/[\/\\?%*:|"<>]/g, '').replace(/\s+/g, '_') || 'Mahasiswa';

export async function buildJournalBundle(article: JournalArticle): Promise<{ blob: Blob; filename: string }> {
  // Build both before declaring completion
  const [articleBlob, coverBlob] = await Promise.all([buildJournalDocx(article), buildCoverCdDocx(article)]);
  return packArticleAndCover(articleBlob,coverBlob,`Artikel_Jurnal_${safeName(article.metadata.nama)}.docx`,article.metadata.nama);
}

// Validate both native DOCX files before dispatch or billing.
export async function prepareArticleAndCoverFiles(articleWord:Blob,coverWord:Blob,articleFilename:string,studentName:string){
 if(!articleWord.size||!coverWord.size||!/^(?:Draf_)?Artikel_[^/\\]+\.docx$/i.test(articleFilename))throw Error('Artikel atau Cover CD tidak valid.');
 const assets=[{blob:articleWord,filename:articleFilename},{blob:coverWord,filename:'Cover_CD_'+safeName(studentName)+'.docx'}];
 for(const {blob} of assets){
  const doc=await JSZip.loadAsync(await blob.arrayBuffer());
  if(!doc.file('word/document.xml')||!doc.file('[Content_Types].xml'))throw Error('Berkas Word artikel atau Cover CD tidak valid.');
 }
 return assets;
}
// Legacy explicit ZIP helper remains for other callers.
export async function packArticleAndCover(articleWord:Blob,coverWord:Blob,articleFilename:string,studentName:string){
 if(!articleWord.size||!coverWord.size||!/^[^/\\]+\.docx$/i.test(articleFilename))throw Error('Artikel atau Cover CD tidak valid.');
 const zip=new JSZip(),name=safeName(studentName);
 const [articleBytes,coverBytes]=await Promise.all([articleWord.arrayBuffer(),coverWord.arrayBuffer()]);
 for(const bytes of [articleBytes,coverBytes]){
  const doc=await JSZip.loadAsync(bytes);
  if(!doc.file('word/document.xml'))throw Error('Berkas Word artikel atau Cover CD tidak valid.');
 }
 zip.file(articleFilename,articleBytes);
 zip.file('Cover_CD_'+name+'.docx',coverBytes);
 const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:6},mimeType:'application/zip'});
 return {blob,filename:'ZAINNET_Artikel_dan_Cover_CD_'+name+'.zip'};
}

export function triggerBundleDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function downloadCoverCdOnly(article: JournalArticle): Promise<void> {
  const coverBlob = await buildCoverCdDocx(article);
  const name = safeName(article.metadata.nama);
  triggerBundleDownload(coverBlob, `Cover_CD_${name}.docx`);
}


// ZAINNET_LINK7_AUTO_PDF_FROM_WORD_20261111
/** Four files inside the student folder, one CD cover outside it. */
export interface ThesisSourceFiles {
  word: File;
  pdf: File;
}

async function verifyWordFile(file: File): Promise<void> {
  const bytes = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (!file.name.toLowerCase().endsWith('.docx') || file.size < 200 ||
      bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b ||
      bytes[2] !== 0x03 || bytes[3] !== 0x04) {
    throw new Error('Skripsi harus merupakan Word .docx asli. File .doc atau PDF yang diganti nama tidak dapat diproses.');
  }
}

export async function convertWordToPdf(source: Blob, filename: string, onAutoFix?: (count: number) => void): Promise<Blob> {
  // On GitHub Pages, deploymentBridge forwards this relative /api URL to the Render backend.
  const data = new FormData();
  data.append('file', source, filename);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180_000);
  try {
    const response = await fetch('/api/journal7/docx-to-pdf', {
      method: 'POST', body: data, signal: controller.signal,
      credentials: 'omit',
    });
    if (!response.ok) {
      let details = `HTTP ${response.status}`;
      try {
        const result = await response.json();
        details = String(result?.error || details);
      } catch { /* Preserve the HTTP error. */ }
      if (response.status === 404) {
        throw new Error('Mesin konversi Word ke PDF belum dipublikasikan di Render. Deploy backend Render terbaru terlebih dahulu.');
      }
      throw Object.assign(new Error('Konversi Word ke PDF gagal: ' + details),{status:response.status});
    }
    // ZAINNET_LINK7_AUTOHEAL_UI_20261111
    const fixed = Number(response.headers.get('X-Zainnet-AutoFixed') || '0');
    if (Number.isFinite(fixed) && fixed > 0) onAutoFix?.(fixed);
    const pdf = await response.blob();
    const sig = new Uint8Array(await pdf.slice(0, 5).arrayBuffer());
    if (pdf.size < 500 || sig.length !== 5 ||
        sig[0] !== 37 || sig[1] !== 80 || sig[2] !== 68 || sig[3] !== 70 || sig[4] !== 45) {
      throw new Error('Server tidak mengembalikan berkas PDF yang valid. ZIP tidak dibuat.');
    }
    return pdf;
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      throw new Error('Konversi PDF melebihi 3 menit. Cek status Render dan coba lagi.');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}


// ZAINNET_LINK7_LAYOUT_WARN_NONBLOCK_20261111
/**
 * Read-only DOCX inspection. Floating/legacy Word drawings can move in LibreOffice.
 * These are RISK markers, not definitive evidence that a rendered PDF is damaged.
 * Never rewrite the user's DOCX or abort a valid PDF because of layout warnings.
 */
async function inspectDocxPictureRisks(word: Blob): Promise<string[]> {
  const warnings: string[] = [];
  try {
    const archive = await JSZip.loadAsync(word);
    const part = archive.file('word/document.xml');
    if (!part) return warnings;
    const xml = await part.async('string');
    const count = (pattern: RegExp) => (xml.match(pattern) || []).length;
    const floating = count(/<wp:anchor(?=[\s>])/g);
    const legacy = count(/<(?:w:pict|v:group)(?=[\s>])/g);
    const textBoxes = count(/<(?:w:txbxContent|v:textbox)(?=[\s>])/g);
    const samePoint = new Set<string>();
    let duplicateFloatingPositions = 0;
    // Compare only anchors inside the same paragraph. Cross-page positions
    // cannot be reliably compared without laying out Word in a real renderer.
    const paragraphs = xml.match(/<w:p(?=[\s>])[\s\S]*?<\/w:p>/g) || [];
    for (const paragraph of paragraphs) {
      samePoint.clear();
      const anchors = paragraph.match(/<wp:anchor(?=[\s>])[\s\S]*?<\/wp:anchor>/g) || [];
      for (const anchor of anchors) {
        const horizontal = anchor.match(/<wp:positionH[^>]*>[\s\S]*?<wp:posOffset>(-?\d+)<\/wp:posOffset>/)?.[1];
        const vertical = anchor.match(/<wp:positionV[^>]*>[\s\S]*?<wp:posOffset>(-?\d+)<\/wp:posOffset>/)?.[1];
        if (horizontal === undefined || vertical === undefined) continue;
        const key = `${horizontal},${vertical}`;
        if (samePoint.has(key)) duplicateFloatingPositions++;
        samePoint.add(key);
      }
    }
    if (floating > 0) {
      warnings.push(`${floating} gambar/objek Word memakai posisi mengambang (floating). Posisi di PDF dapat bergeser.`);
    }
    if (duplicateFloatingPositions > 0) {
      warnings.push(`${duplicateFloatingPositions} pasangan objek ditemukan dengan posisi awal sama dalam satu paragraf; ada indikasi risiko tumpang tindih.`);
    }
    if (legacy > 0 || textBoxes > 0) {
      warnings.push(`Ditemukan objek gambar/teks lama atau text box (VML: ${legacy}, kotak teks: ${textBoxes}) yang berpotensi berubah saat konversi.`);
    }
    return warnings;
  } catch (error) {
    // Diagnostics must never interfere with PDF conversion.
    console.warn('[ZAIN.NET Link 7] Preflight gambar tidak tersedia:', error);
    return ['Pemeriksaan otomatis posisi gambar tidak lengkap; pastikan lampiran foto PDF diperiksa sebelum dicetak.'];
  }
}

export async function buildFiveFileBundle(
  article: JournalArticle,
  thesis: ThesisSourceFiles,
  onProgress?: (status: string) => void,
  articleWordOverride?: Blob,
  prepared?: { thesisPdf?: Blob; articlePdf?: Blob; coverWord?: Blob; lightCompression?: boolean; draftArticle?: boolean; includeLibrary?: boolean; signedPages?: import('./signedLibraryPages').SignedPageUploads },
): Promise<{ blob: Blob; filename: string; layoutWarnings: string[]; autoFixedCount: number }> {
  if (!thesis.word) {
    throw new Error('Skripsi Word .docx belum tersedia. Unggah Word satu kali terlebih dahulu.');
  }
  if (!thesis.pdf) throw new Error('PDF skripsi asli wajib diunggah sebelum membuat ZIP.');
  await verifyWordFile(thesis.word);
  const layoutWarnings: string[] = [];
  const student = studentArchiveName(article.metadata?.nama || '');
  if (!student || student.toLowerCase() === 'mahasiswa peneliti') {
    throw new Error('Isi nama mahasiswa asli sebelum membuat ZIP.');
  }
  const fileName = student.replace(/\s+/g, '_');

  onProgress?.('Menyiapkan Artikel Word dan Cover CD Word...');
  const [articleWord, coverWord] = await Promise.all([
    articleWordOverride ? Promise.resolve(articleWordOverride) : buildJournalDocx(article),
    prepared?.coverWord ? Promise.resolve(prepared.coverWord) : buildCoverCdDocx(article),
  ]);
  if (articleWord.size < 200 || coverWord.size < 200) {
    throw new Error('File Artikel Word atau Cover CD tidak berhasil dibuat.');
  }

  // Source thesis PDF is required; never send the thesis Word to conversion.
  const autoFixedCount = 0;
  onProgress?.('Menggunakan PDF skripsi asli tanpa konversi...');
  let thesisPdf:Blob = thesis.pdf;
  let thesisWord:Blob = thesis.word;
  let libraryPlan:ReturnType<typeof import('./libraryPackage').planLibrarySections>|undefined;
  if(prepared?.includeLibrary){
    const {prepareLibraryPlan}=await import('./libraryPackage');
    libraryPlan=await prepareLibraryPlan(thesis.pdf,article.metadata,onProgress,prepared.signedPages);
    const {hasSignedPages}=await import('./signedLibraryPages');
    if(prepared.signedPages&&hasSignedPages(prepared.signedPages)){
      const {replaceSignedThesisPdf,replaceSignedThesisWord}=await import('./signedThesisExport');
      onProgress?.('CD: mengganti halaman tanda tangan pada skripsi PDF dan Word...');
      thesisWord=await replaceSignedThesisWord(thesis.word,prepared.signedPages,onProgress);
      thesisPdf=await replaceSignedThesisPdf(thesis.pdf,libraryPlan.sections,prepared.signedPages);
    }
  }
  onProgress?.(prepared?.articlePdf ? 'Menggunakan PDF artikel siap pakai...' : 'Mengonversi artikel Word ke PDF...');
  const articlePdf = prepared?.articlePdf || await convertWordToPdf(articleWord, 'Artikel.docx');
  onProgress?.('Mengemas 5 file ke ZIP...');

  const zip = new JSZip();
  const root = prepared?.includeLibrary ? zip.folder(student)! : zip;
  const cd = prepared?.includeLibrary ? root.folder('CD')! : root;
  const folder = cd.folder(student);
  if (!folder) throw new Error('Gagal membuat folder nama mahasiswa.');
  folder.file(`Skripsi_${fileName}.docx`, thesisWord);
  folder.file(`Skripsi_${fileName}.pdf`, thesisPdf);
  const articlePrefix=prepared?.includeLibrary||prepared?.draftArticle?'Draf_Artikel':'Artikel';
  folder.file(`${articlePrefix}_${fileName}.docx`, articleWord);
  folder.file(`${articlePrefix}_${fileName}.pdf`, articlePdf);
  cd.file(`Cover_CD_${fileName}.docx`, coverWord);
  const entries = Object.values(zip.files).filter(entry => !entry.dir);
  if (entries.length !== 5) throw new Error('ZIP harus berisi tepat 5 file.');
  if(prepared?.includeLibrary){
    onProgress?.('Menyiapkan folder PERPUS dari PDF skripsi yang sama...');
    const {appendPreparedLibraryPackage}=await import('./libraryPackage');
    if(!libraryPlan)throw Error('Pemetaan halaman PERPUS belum tersedia.');
    const library=await appendPreparedLibraryPackage(root,thesisPdf,libraryPlan,onProgress);
    if(Object.values(zip.files).filter(entry=>!entry.dir).length!==5+library.count)throw Error('Isi paket CD dan PERPUS tidak lengkap.');
    layoutWarnings.push(...library.warnings);
  }

  let blob:Blob;
  try {
    blob = await zip.generateAsync(
      { type:'blob',compression:prepared?.includeLibrary||prepared?.lightCompression?'STORE':'DEFLATE',compressionOptions:{level:3},streamFiles:true },
      state=>onProgress?.(`Mengemas ZIP${prepared?.lightCompression?' (mode ringan)':''}: ${Math.round(state.percent)}%`),
    );
    if(blob.size<1000)throw Error('ZIP gagal terbentuk atau kosong.');
  }catch(error){throw Object.assign(new Error('Pengemasan ZIP gagal: '+String((error as Error)?.message||error)),{zipPacking:true});}
  return { blob, filename: prepared?.includeLibrary ? `${student}.zip` : `ZAINNET_Paket_Lengkap_${prepared?.draftArticle?'Draf_':''}${fileName}.zip`, layoutWarnings, autoFixedCount };
}
