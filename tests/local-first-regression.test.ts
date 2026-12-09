import test from 'node:test';import assert from 'node:assert/strict';import {isProviderFailure} from '../src/lib/hybridArticle';import {buildExtractiveArticle} from '../src/journalConverter/utils/extractiveArticle';import {validateLocalMarkers} from '../src/lib/hybridArticle';import {readFileSync} from 'node:fs';
import { assertArticleFromSource } from '../src/journalConverter/utils/extractiveArticle';
import { buildJournalDocx } from '../src/journalConverter/utils/docxExport';
import { collectItalicRanges } from '../src/journalConverter/utils/extractDocxSource';
import { buildLink7LocalFallback, missingArticleSections } from '../src/journalConverter/utils/link7LocalFallback';
import { validateAbstractTranslation } from '../src/journalConverter/utils/localAbstractTranslation';
import { tidyLink6Paragraph, validateTidyResponse } from '../src/lib/link6Quality';
import JSZip from 'jszip';
test('location rejection falls back, entitlement errors do not',()=>{assert.equal(isProviderFailure(Object.assign(Error('Gemini: lokasi akses tidak didukung'),{status:400}),true),true);assert.equal(isProviderFailure(Object.assign(Error('Kuota Link 7 habis'),{status:402}),true),false);});
test('a rejected provider key can use local fallback while an expired customer session cannot', () => {
  const provider = Object.assign(Error('Semua kredensial Gemini perlu diperiksa admin.'), {status: 500});
  const customer = Object.assign(Error('Sesi Supabase tidak valid. Silakan login kembali.'), {status: 401});
  assert.equal(isProviderFailure(provider, true), true);
  assert.equal(isProviderFailure(customer, true), false);
});
test('native repeated source note gets distinct output IDs',()=>{const p='Penelitian ini menggunakan sumber asli untuk menjelaskan proses pembelajaran siswa dan hasil pengamatan secara sistematis dalam konteks pendidikan di sekolah.';const raw=['BAB I',p+'[^7]','BAB III',p,'BAB IV','HASIL PENELITIAN',p+'[^7]','PEMBAHASAN',p,'BAB V',p,'DAFTAR PUSTAKA','Penulis. Buku Penelitian. Kota: Penerbit, 2020.'].join('\n\n');const {article}=buildExtractiveArticle({rawText:raw,metadata:{judul:'Penelitian',nama:'Penulis',prodi:'PGMI',email:''},footnoteStyle:'custom_footnote',sourceFootnotes:{'7':'Penulis, Buku Penelitian (Kota: Penerbit, 2020), 10.'}} as any);assert.equal(article.footnotes.length,2);assert.equal(article.footnotes[0].text,article.footnotes[1].text);validateLocalMarkers({pendahuluan:article.pendahuluan,metode:article.metode,hasil:article.hasil,pembahasan:article.pembahasan,kesimpulan:article.kesimpulan},article.footnotes);});
test('Link 7 uses Gemini planner with local source engine, no engine selector or legacy generation routes',()=>{const read=(p:string)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');const app=read('src/journalConverter/App.tsx');assert.match(app,/try\s*\{\s*await generateLocal\(\);/);assert.match(app,/buildLink7LocalFallback\(\{\.\.\.input,selectedModel:'local-link7'\}/);assert.doesNotMatch(app,/engineMode|setEngineMode|name="article-engine"|generate-journal\/stage[123]|zainnet_selected_model/);assert.match(app,/\/api\/journal7\/authorize-local/);assert.match(app,/\/api\/journal7\/gemini-oregon-plan/);assert.match(read('server/journal7/router.ts'),/router\.post\('\/authorize-local',authorizeJournal7/);assert.match(read('public/hardcover-link2/index.html'),/option value="gemini" selected/);});

test('long original paragraph is not dropped when estimated budget is smaller',()=>{const p=('Penelitian ini menjelaskan hasil observasi dan data asli dengan metode penelitian yang sistematis. ').repeat(300).trim();const raw=['BAB I',p,'BAB III',p,'BAB IV','HASIL PENELITIAN',p,'PEMBAHASAN',p,'BAB V',p,'DAFTAR PUSTAKA','Penulis. Buku Penelitian. Kota: Penerbit, 2020.'].join('\n\n');const {article}=buildExtractiveArticle({rawText:raw,metadata:{judul:'Penelitian',nama:'Penulis',prodi:'PGMI',email:''},footnoteStyle:'custom_footnote',targetLengthPages:8} as any);assert.ok(article.metode.trim());assert.ok(article.hasil.trim());});

const intro = 'Penelitian ini berangkat dari persoalan pembelajaran dalam kelas dan membahas partisipasi siswa selama kegiatan literasi harian.';
const method = 'Observasi dan wawancara digunakan untuk mengumpulkan data dari 12 responden berdasarkan prosedur yang dijelaskan di dalam skripsi.';
const result = 'Wawancara dengan 12 responden menunjukkan bahwa kegiatan literasi dilaksanakan sebelum pembelajaran dimulai di dalam kelas.';
const discussion = 'Temuan penelitian ini sejalan dengan kajian sebelumnya mengenai hubungan kebiasaan membaca dan partisipasi siswa di kelas.';
const conclusion = 'Kesimpulan penelitian mencatat bahwa kegiatan literasi dilakukan sebelum pembelajaran dan keterlibatan peserta diamati secara langsung.';
const raw = ['ABSTRAK', intro, method, 'Kata Kunci: literasi; siswa', 'BAB IPENDAHULUAN', intro, 'BAB III METODE PENELITIAN', method,
  'BAB IV HASIL DAN PEMBAHASAN', result + '[^7]', discussion, 'BAB V KESIMPULAN', conclusion,
  'DAFTAR REFERENSI', 'Penulis. Buku Literasi.', 'Pamekasan: Penerbit, 2025.', 'RIWAYAT HIDUP', 'Nama dan informasi lain.'].join('\n\n');
const input = {
  rawText: raw, metadata: { judul: 'Kegiatan Literasi Siswa', nama: 'Penulis', prodi: 'PGMI', email: '' },
  footnoteStyle: 'custom_footnote' as const, sourceFootnotes: { '7': 'Penulis, Buku Literasi (Pamekasan: Penerbit, 2025), 12.' },
};

test('combined BAB IV keeps results, discussion, original notes and wrapped references distinct', () => {
  const { article, warnings } = buildExtractiveArticle(input);
  assert.equal(article.hasil, result + '[^1]');
  assert.equal(article.pembahasan, discussion);
  assert.equal(article.footnotes[0].text, input.sourceFootnotes['7']);
  assert.deepEqual(article.daftarPustaka, ['Penulis. Buku Literasi. Pamekasan: Penerbit, 2025.']);
  assert.ok(warnings.some(w => w.startsWith('Hasil dan Pembahasan dipisahkan')));
  assert.throws(() => assertArticleFromSource({ ...article, hasil: 'Temuan baru yang tidak ada pada sumber.' }, raw, input.sourceFootnotes), /tidak dapat diverifikasi/);
});

test('Link 7 DOCX preserves paragraph boundaries and creates a real Word footnote', async () => {
  const { article } = buildExtractiveArticle(input);
  const english = ['This study examines reading habits in school.', 'Twelve participants were interviewed.'];
  article.abstract.abstrakEnglish = english.join('\n\n');
  article.abstract.keywordsEnglish = ['literacy', 'students'];
  const italicWord = 'literasi';
  const offset = result.indexOf(italicWord);
  article.sourceItalicRanges = { [result]: [[offset, offset + italicWord.length]] };
  const blob = await buildJournalDocx(article);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const document = await zip.file('word/document.xml')!.async('string');
  const footnotes = await zip.file('word/footnotes.xml')!.async('string');
  const paragraphs = document.match(/<w:p(?:\s[^>]*)?>.*?<\/w:p>/g) || [];
  for (const text of [intro, method, ...english]) assert.ok(paragraphs.some(p => p.includes(text)));
  assert.ok(!paragraphs.some(p => p.includes(english[0]) && p.includes(english[1])));
  assert.match(document, /<w:footnoteReference w:id="1"/);
  assert.match(document, /<w:i\s*\/>[^<]*(?:<[^>]+>)*?literasi<\/w:t>/);
  assert.match(footnotes, /Penulis, Buku Literasi/);
});

test('native italic offsets survive whitespace normalization across several Word runs', () => {
  const mapped = collectItalicRanges([
    { text: '  Partisipasi\t siswa ', italic: false },
    { text: 'di', italic: true },
    { text: '  madrasah', italic: true },
    { text: '. ', italic: false },
  ]);
  assert.equal(mapped.text, 'Partisipasi siswa di madrasah.');
  assert.deepEqual(mapped.ranges.map(([start, end]) => mapped.text.slice(start, end)), ['di madrasah']);
});

test('unrecognized discussion remains editable and skips PDF measurement until complete', async () => {
  const draft = await buildLink7LocalFallback({ ...input, rawText: raw.replace(discussion, '') }, {
    allowMissingEnglish: true,
    measure: async () => { throw new Error('should not convert an incomplete draft'); },
  });
  assert.deepEqual(missingArticleSections(draft.article), ['pembahasan']);
  assert.equal(draft.requiresSourceReview, true);
  assert.equal(draft.pageCount, null);
  assert.ok(draft.warnings.some(message => message.includes('di pratinjau sebelum mengunduh')));
  assert.ok(!draft.warnings.some(message => message.includes('should not convert')));
});

test('Link 6 local tidying changes only recognized wording and retains academic numbers', () => {
  const original = 'Dalam skripsi ini digunakan  12 responden dengan tingkat kesalahan 1,5%.';
  const tidied = tidyLink6Paragraph(original);
  assert.equal(tidied, 'Dalam penelitian ini digunakan 12 responden dengan tingkat kesalahan 1,5%.');
  assert.deepEqual(validateTidyResponse([original], [tidied]), [tidied]);
  assert.equal(tidyLink6Paragraph('Judul buku Dalam skripsi ini tetap dicantumkan.'), 'Judul buku Dalam skripsi ini tetap dicantumkan.');
});

test('local translation validates decimal values across Indonesian and English conventions', () => {
  const source = { abstrakIndo: 'Hasil penelitian memiliki 1.200 siswa dan kenaikan 1,5 persen.', keywordsIndo: ['siswa'] };
  assert.doesNotThrow(() => validateAbstractTranslation(source, { abstractEn: 'The study included 1,200 students and an increase of 1.5 percent.', keywordsEn: ['students'] }));
  assert.throws(() => validateAbstractTranslation(source, { abstractEn: 'The study included 1,200 students and an increase of 15 percent.', keywordsEn: ['students'] }), /Angka/);
});

test('six-chapter thesis follows inline and standalone chapter titles', () => {
  for (const separator of [' ', '\n']) {
    const rawText = ['BAB I PENDAHULUAN', intro, 'BAB III METODE PENELITIAN', method,
      'BAB IV HASIL PENELITIAN', result, 'BAB V' + separator + 'PEMBAHASAN', discussion,
      'BAB VI' + separator + 'PENUTUP', conclusion, 'DAFTAR PUSTAKA', 'Hasan. Buku Literasi. Pamekasan: Penerbit, 2025.'].join('\n\n');
    const { article } = buildExtractiveArticle({ ...input, rawText });
    assert.equal(article.pembahasan, discussion);
    assert.equal(article.kesimpulan, conclusion);
    assert.equal(article.hasil, result);
  }
});

test('appendix cross-reference preserves subsequent content and note definitions stay outside references', () => {
  const crossReference = 'Lampiran menunjukkan rincian observasi yang dilakukan pada seluruh responden selama penelitian.';
  const reference = 'Penulis. Buku Literasi. Pamekasan: Penerbit, 2025.';
  const rawText = ['BAB I', intro, 'BAB III', method, 'BAB IV', result + '[^7]', crossReference,
    'PEMBAHASAN', discussion, 'BAB V', conclusion, 'DAFTAR PUSTAKA', reference,
    '[^7]: ' + input.sourceFootnotes['7'], 'Lampiran 1. Instrumen Penelitian', intro].join('\n\n');
  const { article } = buildExtractiveArticle({ ...input, rawText, sourceFootnotes: {} });
  assert.ok(article.hasil.includes(crossReference));
  assert.equal(article.kesimpulan, conclusion);
  assert.deepEqual(article.daftarPustaka, [reference]);
  assert.equal(article.footnotes.length, 1);
  assert.equal(article.footnotes[0].text, input.sourceFootnotes['7']);
});

test('a short complete finding survives paragraph selection and named appendices are excluded', () => {
  const rawText = ['BAB I', intro, 'BAB III', method, 'BAB IV HASIL PENELITIAN',
    'Sebanyak 12 siswa lulus.', 'PEMBAHASAN', discussion, 'BAB V', conclusion, 'DAFTAR PUSTAKA',
    'Hasan. Buku Literasi. Pamekasan: Penerbit, 2025.', 'Lampiran Dokumentasi Kegiatan', intro].join('\n\n');
  const { article } = buildExtractiveArticle({ ...input, rawText });
  assert.equal(article.hasil, 'Sebanyak 12 siswa lulus.');
  assert.deepEqual(article.daftarPustaka, []);
});


test('Link 2 Gemini failure requires explicit consent before a local retry',()=>{
 const read=(p:string)=>readFileSync(new URL('../public/hardcover-link2/'+p,import.meta.url),'utf8');
 const reader=read('document-reader.js'),app=read('app.js'),html=read('index.html');
 assert.match(reader,/failure\.code='GEMINI_COVER_CONSENT_REQUIRED';\s*throw failure/);
 assert.doesNotMatch(reader,/fallback=await localOCR/);
 assert.match(app,/const accepted=await requestLocalOcrConsent\(order,error\);\s*if\(!accepted\)throw Error/);
 assert.match(app,/if\(!accepted\)[\s\S]*?controller=new AbortController\(\);[\s\S]*?preferGemini:false/);
 assert.match(app,/dialog\.returnValue==='local'/);
 assert.match(app,/decline=\(\)=>dialog\.close\('cancel'\)/);
 assert.match(html,/id="geminiFallbackYes"[^>]*>Ya, gunakan OCR Lokal/);
 assert.match(html,/id="geminiFallbackNo"[^>]*>Tidak, tetap Gemini/);
 assert.match(html,/app\.js\?v=front12-arabic-original-1/);
 assert.match(app,/document-reader\.js\?v=gemini-consent-1/);
});


test('Link 2 fixed 12pt front policy excludes CD, IPS and dummy paths',()=>{
 const engine=readFileSync(new URL('../public/hardcover-link2/pdf-engine.js',import.meta.url),'utf8');
 assert.match(engine,/const FRONT_FONT_PT=12;/);
 assert.match(engine,/single\(page,fonts,text,FRONT_FONT_PT,cx,y,maxWidth,label\+' \(font tetap 12 pt\)',warnings,FRONT_FONT_PT,false,ink,underline\)/);
 assert.match(engine,/function fixedFrontTitle[\s\S]*?return \{lines:rows,size:FRONT_FONT_PT\}/);
 assert.match(engine,/let frontPt=18;while\(frontPt>=14/);assert.match(engine,/await line\(data\.jenis_dokumen,24,cx,232,440,false,18\)/);assert.match(engine,/await line\(data\.nama,18,cx,352\+identityOffset,500\)/);
 for(const [start,end] of [['async function generatePlainPDF','// Polos V1 dan Polos V2'],['async function generateColorPDF','const spine=colorSpine'],['async function generateUniraPDF','const spine=chooseUniraSpine'],['async function generateUimPDF','const spine=chooseUimSpine'],['async function generateArticleCoverPDF','const bytes=new Uint8Array(await doc.save']]){
  const a=engine.indexOf(start),b=engine.indexOf(end,a);assert.ok(a>=0&&b>a);
  const front=engine.slice(a,b);assert.match(front,/frontSingle\(/);const originalTypes=front.split('\n').filter(line=>/\bsingle\(page,fonts,/.test(line));assert.equal(originalTypes.length,1);assert.match(originalTypes[0],/jenis_dokumen|\x27ARTIKEL\x27/);assert.match(originalTypes[0],/,(?:17\.8998|17\.9|15\.9),/);
 }
 const dummy=engine.indexOf('async function generateDummyPDF'),ips=engine.indexOf('async function generateSoftIPSPDF'),article=engine.indexOf('async function generateArticleCoverPDF');
 assert.ok(dummy>=0&&ips>dummy&&article>ips);
 assert.doesNotMatch(engine.slice(dummy,article),/FRONT_FONT_PT|frontSingle\(|fixedFrontTitle\(/);
});
