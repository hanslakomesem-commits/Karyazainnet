import {reviseJournalLayout} from './revisedJournalLayout';
import {collectQualityIssue,assertUsableWord} from './draftDownload';
import {renderedAbstractWarnings,assertTemplateAbstractPolicy,requiredAbstracts,normalizeTemplateText,abstractExportFields,recoveryAbstractExportFields} from './templateAbstractPolicy';
import {samplePublicationMetadata} from './documentReconstruction';
import {formatProgramName} from './academicV14';
import {publicationPlaceholder} from './academicQuality';
import {articleSourceTables,isSourceTable} from './sourceTable';
// ZAINNET_LINK7_DUA_MODE_TEMPLATE_V1
import JSZip from 'jszip';
import { sha256Hex } from './sha256Compat';
import type { JournalArticle } from '../types/journal';
import { buildJournalDocx } from './docxExport';
import { findJournalMaster } from '../data/journalTemplatesCatalog';

interface TemplateBuildResult { blob: Blob; warnings: string[]; draft?:boolean; fallback?:boolean; templateApplied?:boolean }
const TEMPLATE_ENGINE_VERSION='20261215-iqtishadia-header-v5';
interface BrowserTemplateEngine {
  build: (articleBytes: ArrayBuffer, templateBytes: ArrayBuffer,
    rule: Record<string, unknown>, metadata: Record<string, string>) =>
    Promise<{ blob: Blob; details?: { warnings?: string[]; templateBased?:boolean; journal?:string } }>;
}
let enginePromise: Promise<BrowserTemplateEngine> | undefined;

function assetUrl(file: string) {
  return `${import.meta.env.BASE_URL}articleTemplates/${file}`;
}
function loadEngine(): Promise<BrowserTemplateEngine> {
  if (enginePromise) return enginePromise;
  enginePromise = new Promise<BrowserTemplateEngine>((resolve, reject) => {
    (window as any).JSZip = JSZip;
    const already = (window as any).ZainDocxEngine as BrowserTemplateEngine | undefined;
    if (already?.build && (window as any).ZainDocxEngineVersion===TEMPLATE_ENGINE_VERSION) return resolve(already);
    const script = document.createElement('script');
    script.src = assetUrl('js/docx-engine.js?v='+TEMPLATE_ENGINE_VERSION);
    script.async = true;
    script.onload = () => {
      const engine = (window as any).ZainDocxEngine as BrowserTemplateEngine | undefined;
      engine?.build && (window as any).ZainDocxEngineVersion===TEMPLATE_ENGINE_VERSION ? resolve(engine) : reject(new Error('Mesin DOCX template versi terbaru tidak tersedia. Muat ulang halaman.'));
    };
    script.onerror = () => reject(new Error('Mesin template gagal dimuat dari GitHub Pages.'));
    document.head.appendChild(script);
  }).catch(error => { enginePromise = undefined; throw error; });
  return enginePromise;
}
async function loadFile(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Master jurnal tidak dapat diunduh (HTTP ${response.status}).`);
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength < 1000 || new Uint8Array(buffer)[0] !== 0x50) {
    throw new Error('Master jurnal tidak valid. Jangan unduh artikel yang tidak sesuai template.');
  }
  return buffer;
}
let additionalMastersPromise: Promise<JSZip> | undefined;
export async function loadAdditionalJournalMasters():Promise<JSZip>{
 if(!additionalMastersPromise) additionalMastersPromise=(async()=>{
   const resp=await fetch(assetUrl('masters-6-20261130.zip'),{cache:'no-store'});
   if(!resp.ok)throw Error('Paket enam master belum tersedia.');
   const bytes=await resp.arrayBuffer();
   if(bytes.byteLength!==5795968)throw Error('Ukuran paket master tidak cocok.');
   const sha=await sha256Hex(bytes);
   if(sha!=='38a5d1b3126ecd00b73d84eccaf525fc25d79d7d791b98529f26d05c396172d8')throw Error('Paket master tidak cocok dengan hasil audit.');
   const zip=await JSZip.loadAsync(bytes);
   for(const id of ['alibbaa','rejiem','educons','asshahifah','revelatia','almanhaj'])if(!zip.file(id+'/original.docx'))throw Error('Master '+id+' belum tersedia.');
   return zip;
 })().catch(e=>{additionalMastersPromise=undefined;throw e;});
 return additionalMastersPromise;
}
export async function verifyAdditionalJournalsReady():Promise<void>{
 await Promise.all([loadAdditionalJournalMasters(),(async()=>{
  const resp=await fetch('/api/journal7/additional-template-support',{cache:'no-store'});
  if(!resp.ok||(await resp.json()).version!=='six-20261130')throw Error('Backend template terbaru belum aktif.');
 })()]);
}
export async function normalizeWithLibreOffice(draft: Blob, templateId: string): Promise<Blob> {
  const form = new FormData();
  form.append('file', draft, `artikel_${templateId}.docx`);
  form.append('template_id', templateId);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 175000);
  try {
    const response = await fetch('/api/journal7/normalize-template', {
      method: 'POST', body: form, credentials: 'omit', signal: controller.signal,
    });
    if (!response.ok) {
      let message = `HTTP ${response.status}`;
      try { const obj = await response.json(); message = String(obj.error || message); } catch { /* no JSON */ }
      throw new Error(`Server LibreOffice gagal menyimpan ulang artikel template: ${message}`);
    }
    const blob = await response.blob();
    if (blob.size < 1000 || new Uint8Array(await blob.slice(0,4).arrayBuffer())[0] !== 0x50) {
      throw new Error('File DOCX hasil server rusak. Proses download dibatalkan.');
    }
    const document = (await JSZip.loadAsync(await blob.arrayBuffer())).file('word/document.xml');
    if (!document) throw new Error('Dokumen utama Word tidak ditemukan setelah konversi template.');
    const xml = new DOMParser().parseFromString(await document.async('string'), 'application/xml');
    if (xml.getElementsByTagName('parsererror').length || xml.documentElement.localName !== 'document') {
      throw new Error('Struktur Word hasil konversi template rusak. Unduhan dibatalkan.');
    }
    return blob;
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('Normalisasi template melebihi batas waktu. Coba lagi saat Render aktif.');
    throw e;
  } finally { clearTimeout(timeout); }
}

// Clean only known sample publication fields, not real research citations.
async function cleanPublicationMetadata(blob:Blob,journalId:string,hasEmail:boolean){
 const zip=await JSZip.loadAsync(await blob.arrayBuffer());
 const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 let count=0;
 for(const name of Object.keys(zip.files).filter(n=>/^word\/(?:document|header\d+|footer\d+)\.xml$/.test(n))){
  const entry=zip.file(name);if(!entry)continue;
  const doc=new DOMParser().parseFromString(await entry.async('string'),'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw Error('Metadata template: XML tidak valid.');
  const part=name.includes('header')?'header':name.includes('footer')?'footer':'front';
  let changed=false;
  for(const paragraph of Array.from(doc.getElementsByTagNameNS(ns,'p'))){
   const runs=Array.from(paragraph.getElementsByTagNameNS(ns,'t'));
   const text=runs.map(n=>n.textContent||'').join('').trim();
   if(part==='front'&&/^(?:PENDAHULUAN|INTRODUCTION|METODE PENELITIAN)$/i.test(text))break;
   if(part==='front'&&hasEmail&&/^\*?Corresponding author/i.test(text))continue;
   if(publicationPlaceholder(text,part,journalId)||samplePublicationMetadata(text,part,journalId)){for(const run of runs)run.textContent='';count++;changed=true;}
  }
  if(changed)zip.file(name,new XMLSerializer().serializeToString(doc));
 }
 return {blob:count?await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}):blob,count};
}
/** Output is saved by LibreOffice, not a browser-only OOXML draft. */
export async function buildTemplateArticleWord(
  article: JournalArticle, templateId: string, titleEn = '', options: {localOnly?:boolean} = {},
): Promise<TemplateBuildResult> {
  const journal=findJournalMaster(templateId);
  if(!journal)throw Error('Jurnal tidak dikenal.');
  const result=await applyJournalMasterToWord(await buildJournalDocx(article,{allowMissingEnglish:journal.abstractLanguage==='id-only'}), templateId, {
    titleEn: titleEn.trim(), title: article.metadata.judul || '', author: article.metadata.nama || '',
    affiliation: [formatProgramName(article.metadata.prodi||''), article.metadata.instansi].filter(Boolean).join(', '),
    email: article.metadata.email || '', abstractId: article.abstract.abstrakIndo || '',
    abstractEn: article.abstract.abstrakEnglish || '', keywordsId: (article.abstract.keywordsIndo || []).join(', '),
    keywordsEn: (article.abstract.keywordsEnglish || []).join(', '),
    qcLink7:'1',abstractEnglishFallback:article.abstractEnglishFallback?'1':'0',
  }, options);
  const quality:string[]=[];
  if(journal.requiresEnglishTitle&&!titleEn.trim())quality.push('Judul Bahasa Inggris belum tersedia. Draf menggunakan judul asli; lengkapi terjemahan sebelum publikasi.');
  try{const clean=await cleanPublicationMetadata(result.blob,templateId,!!article.metadata.email?.trim());result.blob=clean.blob;if(clean.count)result.warnings.push(clean.count+' metadata contoh penerbitan dihapus; DOI dan edisi ditetapkan editor jurnal.');}catch(error){collectQualityIssue(quality,()=>{throw error;},'Metadata template: ');}
  try{const revised=await reviseJournalLayout(result.blob,templateId);result.blob=revised.blob;if(revised.paragraphs||revised.tables)result.warnings.push('V15.6: format subjudul dan grid tabel IQTISHADIA disesuaikan ('+revised.paragraphs+' paragraf, '+revised.tables+' tabel).');}catch(error){collectQualityIssue(quality,()=>{throw error;},'Tata letak IQTISHADIA: ');}
  // V8: LibreOffice must preserve source prose, table cells and native note anchors.
  if(article.extractive){
    const zip=await JSZip.loadAsync(await result.blob.arrayBuffer());
    const xmlEntry=zip.file('word/document.xml');
    if(!xmlEntry)throw Error('Hasil template tidak memiliki isi Word.');
    const doc=new DOMParser().parseFromString(await xmlEntry.async('string'),'application/xml');
    const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const normalize=normalizeTemplateText;
    const textOf=(el:Element)=>Array.from(el.getElementsByTagNameNS(ns,'t')).map(n=>n.textContent||'').join('');
    const allText=normalize(textOf(doc.documentElement));
    quality.push(...renderedAbstractWarnings(textOf(doc.documentElement),article.abstract,journal.abstractLanguage||'bilingual'));
    if(options.localOnly&&journal.abstractLanguage==='en-only'&&article.abstract.abstrakIndo?.trim()&&(!article.abstract.abstrakEnglish?.trim()||article.abstractEnglishFallback)){
      if(!allText.includes(normalize(article.abstract.abstrakIndo)))throw Error('Abstrak Indonesia asli hilang saat menerapkan master jurnal. Dokumen tidak diunduh.');
    }
    const sections=[article.pendahuluan,article.metode,article.hasil,article.pembahasan,article.kesimpulan];
    let missingParagraphs=0;
    for(const block of sections.flatMap(s=>s.split(/\n+/))){
      if(isSourceTable(block)||block.trim().split(/\s+/).length<7)continue;
      if(!allText.includes(normalize(block)))missingParagraphs++;
    }
    if(missingParagraphs)quality.push('Validasi template: '+missingParagraphs+' paragraf sumber hilang atau berubah; periksa naskah.');
    const tables=Array.from(doc.getElementsByTagNameNS(ns,'tbl')).map(tbl=>Array.from(tbl.children).filter(n=>n.localName==='tr').map(tr=>Array.from(tr.children).filter(n=>n.localName==='tc').map(tc=>normalize(textOf(tc)))));
    let expected:ReturnType<typeof articleSourceTables>=[];
    collectQualityIssue(quality,()=>{expected=sections.flatMap(articleSourceTables);},'Tabel sumber: ');
    let cursor=0;
    for(const table of expected){
      const cells=table.map(row=>row.map(c=>normalize(c.text)));
      const match=tables.findIndex((t,i)=>i>=cursor&&JSON.stringify(t)===JSON.stringify(cells));
      if(match<0){quality.push('Validasi template: tabel sumber berubah atau hilang; periksa tabel asli.');continue;}
      cursor=match+1;
    }
    if(doc.getElementsByTagNameNS(ns,'footnoteReference').length!==article.footnotes.length)quality.push('Validasi template: jumlah catatan kaki berubah; periksa sumber.');
  }
  const range=journal.abstractWords;
  if(range?.length===2){
    const abstracts=requiredAbstracts(journal.abstractLanguage||'bilingual').map(key=>article.abstract[key]);
    for(const abstract of abstracts){const n=(abstract||'').trim().split(/\s+/).filter(Boolean).length;if(n<range[0]||n>range[1])quality.push('Panjang abstrak '+n+' kata; pedoman '+journal.name+': '+range.join('–')+' kata. Periksa sebelum publikasi.');}
  }
  result.draft=quality.length>0;
  result.warnings.push(...new Set(quality));
  result.warnings.push('Daftar pustaka artikel baru dibentuk dari footnote yang digunakan; halaman kutipan buku yang teridentifikasi dihapus hanya dari bibliografi. Tata letak mengikuti master; gaya sitasi '+journal.name+' perlu diverifikasi, tidak dikonversi dengan data rekaan.');
  return result;
}

export async function applyJournalMasterToWord(word: Blob, templateId: string, metadata: Record<string,string>, options: {localOnly?:boolean} = {}): Promise<TemplateBuildResult> {
  const selected = findJournalMaster(templateId);
  if (!selected) throw new Error('Pilih jurnal yang tersedia terlebih dahulu.');
  const templateOnly=metadata.templateOnly==='1';
  if(options.localOnly&&templateOnly)throw Error('Mode penyuntingan template saja memerlukan server normalisasi.');
  if(selected.bundleEntry&&!options.localOnly)await verifyAdditionalJournalsReady();
  const [master, rulesResp, engine] = await Promise.all([
    selected.bundleEntry ? loadAdditionalJournalMasters().then(zip=>zip.file(selected.bundleEntry!)!.async('arraybuffer')) : loadFile(assetUrl(selected.docx+'?v='+TEMPLATE_ENGINE_VERSION)),
    fetch(assetUrl('rules.json?v='+TEMPLATE_ENGINE_VERSION),{cache:'no-store'}), loadEngine(),
  ]);
  if (!rulesResp.ok) throw new Error('Aturan jurnal gagal dimuat.');
  const rules = await rulesResp.json() as Record<string, Record<string, unknown>>;
  const rule = rules[templateId];
  if (!rule) throw new Error('Aturan jurnal terpilih tidak ditemukan.');
  assertTemplateAbstractPolicy(selected.abstractLanguage||'bilingual',rule);
  const fields:Record<string,string>=templateOnly?{...metadata,...(!metadata.abstractEn?.trim()?{omitEnglishAbstract:'1'}:{})}:(options.localOnly?recoveryAbstractExportFields:abstractExportFields)(selected.abstractLanguage||'bilingual',metadata);
  const missingEnglish=selected.abstractLanguage!=='id-only'&&(fields.omitEnglishAbstract==='1'||fields.abstractEnglishFallback==='1'||!fields.keywordsEn?.trim());
  const interim = await engine.build(await word.arrayBuffer(), master, {...rule,...(metadata.qcLink7==='1'?{qcLink7:true}:{})}, {...fields, phone:'', doi:'', volume:'', issue:'', publicationDate:'', received:'', revised:'', accepted:'', published:''});
  if (!interim.blob || interim.blob.size < 1000) throw new Error('Mesin template menghasilkan file kosong.');
  if(interim.details?.templateBased!==true||interim.details?.journal!==templateId)throw new Error('Mesin tidak mengonfirmasi bahwa master jurnal '+selected.name+' benar-benar diterapkan.');
  await assertUsableWord(interim.blob);
  const warnings = Array.isArray(interim.details?.warnings) ? [...interim.details.warnings] : [];
  // LibreOffice is a secondary normalizer. If it is unavailable, preserve the
  // already-composed master DOCX instead of silently replacing it with standard Word.
  let saved=interim.blob;
  if(options.localOnly){warnings.push('Master jurnal diterapkan secara lokal; normalisasi LibreOffice dan jumlah halaman belum diverifikasi.');if(missingEnglish)warnings.push(fields.abstractEnglishFallback==='1'&&fields.abstractId?.trim()?'Terjemahan Inggris belum tersedia. Abstrak Indonesia asli dipertahankan dalam kolom abstrak jurnal dan ditandai bahasanya.':'Abstract atau Keywords Inggris belum tersedia; tidak diisi dengan terjemahan rekaan.');return {blob:saved,warnings,templateApplied:true};}
  try{
    if(templateOnly){
      const cleaned=await cleanPublicationMetadata(interim.blob,templateId,!!metadata.email?.trim());
      await assertUsableWord(cleaned.blob);
      if(cleaned.count)warnings.push('Metadata contoh penerbitan dibersihkan; DOI dan edisi ditetapkan editor jurnal.');
      // Template-only files must be opened and re-saved by a real office engine.
      // Never dispatch the browser-composed OOXML draft to older Microsoft Word.
      const normalized=await normalizeWithLibreOffice(cleaned.blob,templateId);
      await assertUsableWord(normalized);
      warnings.push('Dokumen dibuka dan disimpan ulang oleh LibreOffice sebelum unduhan. Kompatibilitas Word tetap diperiksa pada perangkat.');
      return {blob:normalized,warnings,templateApplied:true};
    }
    const normalized=await normalizeWithLibreOffice(interim.blob,templateId);
    await assertUsableWord(normalized);
    saved=normalized;
  }catch(error:any){
    if(templateOnly)throw new Error('Penyimpanan Word kompatibel belum berhasil. File sementara tidak diunduh. Coba kembali tanpa mengunggah ulang artikel. '+String(error?.message||error));
    const reason=String(error?.message||error).slice(0,260);
    console.warn('[Link7 template] LibreOffice normalization unavailable; retaining original master DOCX:',reason);
    warnings.push('Master '+selected.name+' berhasil diterapkan. Normalisasi tambahan server tidak tersedia ('+reason+'); file tetap menggunakan DOCX yang disusun langsung dari master jurnal.');
  }
  if(missingEnglish)warnings.push('Abstract atau Keywords Inggris belum lengkap. Periksa sebelum publikasi; keterangan ini hanya ditampilkan pada website.');
  return { blob: saved, warnings, templateApplied:true };
}
