import test from 'node:test';
import assert from 'node:assert/strict';
import {noteDefinition,reconstructLayout,coverInstitution,cleanInstitution,articleIntegrityWarnings,samplePublicationMetadata,qualitativeTopic,noteContinuation} from '../src/journalConverter/utils/documentReconstruction';
import {compactAbstract} from '../src/journalConverter/utils/academicQuality';
import {isFieldSource} from '../src/journalConverter/utils/referenceSync';
test('V15 explicit superscript definitions including missing space; reject body font',()=>{
 assert.deepEqual(noteDefinition('81','81Wawancara Langsung Dengan Informan A 14 Mei 2026.',['20','20']),{id:'81',text:'Wawancara Langsung Dengan Informan A 14 Mei 2026.'});
 assert.equal(noteDefinition('2','2 Rumus penelitian asli',['24','24']),null);
 assert.equal(noteDefinition('2','2',['20']),null);
});
test('V15 restores page continuation without inserting reference text or folio',()=>{
 const r=reconstructLayout([{text:'Penelitian ini mengkaji praktik jual',firstLine:true},{text:'29 Referensi asli buku tahun 2021.',noteId:'29'},{text:'25',page:true},{text:'beli hasil pertanian.[^29]'},{text:'Lokasi Penelitian',heading:true},{text:'Penelitian berlangsung di desa contoh.',firstLine:true}]);
 assert.equal(r.blocks[0].text,'Penelitian ini mengkaji praktik jual beli hasil pertanian.[^29]');assert.equal(r.blocks.length,3);
});
test('V15 religious and interview evidence kept with exact original marker',()=>{
 const r=reconstructLayout([{text:'Allah SWT menyatakan dalam Al-Quran ayat 275:'},{text:'وأحل الله البيع وحرم الربا'},{text:'Artinya: Allah menghalalkan jual beli dan mengharamkan riba.'},{text:'Bapak A mengatakan bahwasanya.'},{text:'“Barang diperiksa sebelum transaksi.”[^5]'}]);
 assert.equal(r.blocks.length,2);assert.match(r.blocks[0].text,/وأحل الله البيع/);assert.match(r.blocks[0].text,/Artinya:/);assert.match(r.blocks[1].text,/\[\^5\]/);
});
test('V15 complete ordered findings are never truncated for journal word budget',()=>{
 const t='Penelitian ini bertujuan mengkaji perdagangan hasil pertanian. Metode penelitian menggunakan wawancara. Hasil penelitian menunjukkan. Pertama, barang dijual tanpa pemilahan. Kedua, transaksi diperbolehkan apabila pembeli mengetahui kondisi barang dan tidak ada cacat yang disembunyikan oleh penjual.';
 const r=compactAbstract(t,[10,20]);assert.equal(r.text,t);assert.ok(r.warning);
});
test('V15 institution bounded and template sample metadata removed without touching bibliography',()=>{
 assert.equal(coverInstitution('SKRIPSI\nUNIVERSlTAS ISLAM NEGERI MADURA\n2026'),'Universitas Islam Negeri Madura');
 assert.equal(cleanInstitution('Universitas Islam Negeri Madura Untuk Memenuhi Salah Satu Persyaratan'),'Universitas Islam Negeri Madura');
 assert.equal(samplePublicationMetadata('DOI: http://dx.doi.org/10.19105/example','front','alhuquq'),true);
 assert.equal(samplePublicationMetadata('email koresproden: address@mail.ac.id','front','alhuquq'),true);
 assert.equal(samplePublicationMetadata('Sari, Buku Penelitian. 2021.','front','alhuquq'),false);
});
test('V15 field source retained and draft warnings visible for incomplete prose and bibliography',()=>{
 assert.equal(isFieldSource({id:'source_81',text:'Wawancara Langsung Dengan Informan A 14 Mei 2026.'} as any),true);
 const w=articleIntegrityWarnings({pendahuluan:'Penelitian ini dilakukan untuk memahami proses jual',metode:'',hasil:'Bapak A mengatakan bahwasanya.',pembahasan:'',kesimpulan:'',daftarPustaka:[]});
 assert.equal(w.length,3);
});

test('V15 nested printed number and split URL from converted layout',()=>{
 assert.deepEqual(noteDefinition('91','91 62. Penulis A, Judul referensi tahun 2021.',['20','20']),{id:'91',text:'62. Penulis A, Judul referensi tahun 2021.'});
 assert.equal(noteContinuation('https://example.org/article%',['20'],'Penulis A, Judul artikel,'),' https://example.org/article%');
 assert.equal(noteContinuation('2C,lanjutan alamat.',['20'],'https://example.org/article%'),'2C,lanjutan alamat.');
 assert.equal(noteContinuation('bagian isi penelitian',['24'],'https://example.org/article%'),null);
});
test('V15 qualitative topics distinguish prose from headings',()=>{
 assert.equal(qualitativeTopic('Tinjauan Hukum Ekonomi Syariah terhadap Jual Beli Hasil Pertanian'),true);
 assert.equal(qualitativeTopic('Jual beli hasil pertanian merupakan kegiatan ekonomi masyarakat'),false);
});
import JSZip from 'jszip';
import {DOMParser as XmlParser} from '@xmldom/xmldom';
import {extractDocxSource} from '../src/journalConverter/utils/extractDocxSource';
import {buildExtractiveArticle} from '../src/journalConverter/utils/extractiveArticle';
test('V15 converted DOCX XML end-to-end: original superscript notes become linked native source, bibliography recovered',async()=>{
 // xmldom provides the DOM XML parser used by mammoth, with browser DOM shims.
 const sample=new XmlParser().parseFromString('<a><b/></a>','application/xml').documentElement;
 const proto=Object.getPrototypeOf(sample);
 if(!('children' in sample))Object.defineProperty(proto,'children',{get(){return Array.from(this.childNodes).filter((n:any)=>n.nodeType===1);}});
 (globalThis as any).DOMParser=XmlParser;(globalThis as any).Node={ELEMENT_NODE:1};
 const run=(t:string,sup=false,small=false)=>'<w:r><w:rPr>'+(sup?'<w:vertAlign w:val="superscript"/>':'')+(small?'<w:sz w:val="20"/>':'')+'</w:rPr><w:t xml:space="preserve">'+t+'</w:t></w:r>';
 const para=(...runs:string[])=>'<w:p>'+runs.join('')+'</w:p>';
 const xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+[
 para(run('BAB I PENDAHULUAN')),
 para(run('Penelitian ini membahas kegiatan perdagangan hasil pertanian dalam masyarakat dengan memperhatikan praktik transaksi yang adil.'),run('1',true)),
 para(run('BAB III METODE PENELITIAN')),
 para(run('Penelitian ini menggunakan metode kualitatif untuk mengumpulkan bukti dari wawancara dan observasi di lokasi penelitian.'),run('2',true)),
 para(run('Peneliti mengamati proses jual')),
 para(run('1',true,true),run(' Sari, Media Perdagangan (Bandung: Penerbit Contoh, 2021), 12.',false,true)),
 para(run('2',true,true),run(' Dewi, Metode Penelitian (Jakarta: Penerbit Contoh, 2020), 18.',false,true)),
 para(run('25')),para(run('beli hasil pertanian dalam masyarakat.')),
 para(run('BAB IV PAPARAN DATA, TEMUAN DAN PEMBAHASAN')),
 para(run('Hasil penelitian menunjukkan bahwa pembeli diberikan kesempatan untuk memeriksa barang sebelum transaksi.')),
 para(run('PEMBAHASAN')),
 para(run('Tinjauan Hukum Ekonomi Syariah terhadap Jual Beli Hasil Pertanian')),
 para(run('Dalam perspektif hukum ekonomi syariah, praktik tersebut dianalisis berdasarkan kesepakatan dan keterbukaan kedua belah pihak.')),
 para(run('BAB V PENUTUP')),
 para(run('Hasil penelitian menunjukkan transaksi dilakukan dengan kesepakatan antara penjual dan pembeli.')),
 para(run('DAFTAR PUSTAKA')),
 para(run('Sari. Media Perdagangan. Bandung: Penerbit Contoh, 2021.')),
 para(run('Dewi. Metode Penelitian. Jakarta: Penerbit Contoh, 2020.'))
 ].join('')+'</w:body></w:document>';
 const zip=new JSZip();zip.file('word/document.xml',xml);
 const file=new File([await zip.generateAsync({type:'uint8array'})],'anon.docx');
 const recovered=await extractDocxSource(file);
 assert.equal(Object.keys(recovered.sourceFootnotes).length,2);
 assert.match(recovered.rawText,/jual beli hasil pertanian/);
 assert.doesNotMatch(recovered.rawText,/1 Sari|2 Dewi/);
 assert.match(recovered.rawText,/\[\^1\]/);
 const {article}=buildExtractiveArticle({rawText:recovered.rawText,sourceFootnotes:recovered.sourceFootnotes,metadata:{judul:'Contoh',nama:'Anonim',prodi:'HES',email:''},footnoteStyle:'custom_footnote'},{academicQuality:true});
 assert.equal(article.footnotes.length,2);assert.equal(article.daftarPustaka.length,2);
});

import {readFileSync as readBannerFile} from 'node:fs';
test('Link 7 branded loading uses existing progress and export states, no fake timer',()=>{
 const read=(path:string)=>readBannerFile(new URL('../src/journalConverter/'+path,import.meta.url),'utf8');
 const banner=read('components/ArticleProcessingBanner.tsx'),css=read('components/ArticleProcessingBanner.css'),upload=read('components/SkripsiUploader.tsx'),app=read('App.tsx');
 assert.match(banner,/sedang memproses/);assert.match(banner,/Artikel Anda/);assert.match(banner,/Silakan tunggu sebentar/);
 assert.match(banner,/aria-valuenow=\{progress\}/);assert.doesNotMatch(banner,/setInterval|setTimeout/);
 assert.match(css,/@keyframes zain-gold-sweep/);assert.match(css,/prefers-reduced-motion/);
 assert.match(upload,/\{isLoading && <ArticleProcessingBanner/);
 assert.match(upload,/percent=\{generationStatus\?\.percent\}/);
 assert.match(app,/if \(isDownloadingZip \|\| wordPairPhase === 'preparing' \|\| isDownloadingDocx/);
 assert.match(app,/phase="download"/);assert.match(app,/wordOnly&&compression/);
 assert.match(app,/dua file terpisah/);
});

import {JOURNAL_MASTER_CATALOG} from '../src/journalConverter/data/journalTemplatesCatalog';
import {assertRenderedAbstracts,assertTemplateAbstractPolicy,requiredAbstracts} from '../src/journalConverter/utils/templateAbstractPolicy';
import {readFileSync as readPolicyFile} from 'node:fs';
test('V15.4 all journal masters use actual mapped abstract language; English-only SHAFIN no longer blocked by missing Indonesian slot',()=>{
 const rules=JSON.parse(readPolicyFile(new URL('../public/articleTemplates/rules.json',import.meta.url),'utf8'));
 const english=['panyonara','mabny','ghancaran','shafin','iqtishadia','alibbaa','almanhaj'];
 const indonesian=['alhuquq','rabbani'];
 assert.equal(JOURNAL_MASTER_CATALOG.length,Object.keys(rules).length);
 const a={abstrakIndo:'Penelitian ini mengkaji pencatatan keuangan dengan 12 informan.',abstrakEnglish:'This study examines financial accounting with 12 informants.'};
 for(const j of JOURNAL_MASTER_CATALOG){
  const expected=english.includes(j.id)?'en-only':indonesian.includes(j.id)?'id-only':'bilingual';
  assert.equal(j.abstractLanguage,expected,j.id);
  assert.doesNotThrow(()=>assertTemplateAbstractPolicy(expected,rules[j.id]),j.id);
  const text=requiredAbstracts(expected).map(k=>a[k]).join(' ');
  assert.doesNotThrow(()=>assertRenderedAbstracts(text,a,expected),j.id);
  for(const missing of requiredAbstracts(expected)){
   const broken=requiredAbstracts(expected).map(k=>k===missing?a[k].slice(0,-17):a[k]).join(' ');
   assert.throws(()=>assertRenderedAbstracts(broken,a,expected),/lengkap tidak ditemukan/,j.id+' '+missing);
  }
 }
 assert.throws(()=>assertTemplateAbstractPolicy('bilingual',rules.shafin),/tidak sinkron/);
 assert.throws(()=>assertTemplateAbstractPolicy('en-only',{...rules.shafin,table:[]}),/tidak ditemukan/);
 assert.throws(()=>assertRenderedAbstracts(a.abstrakEnglish.replace('12','13'),a,'en-only'),/Abstract Inggris/);
});
test('V15.4 no bypass of body tables and footnotes; validator and catalog use same language',()=>{
 const service=readPolicyFile(new URL('../src/journalConverter/utils/journalTemplateService.ts',import.meta.url),'utf8');
 assert.match(service,/renderedAbstractWarnings\(textOf\(doc.documentElement\),article.abstract,journal.abstractLanguage/);
 assert.match(service,/assertTemplateAbstractPolicy\(selected.abstractLanguage/);
 assert.match(service,/paragraf sumber hilang atau berubah/);
 assert.match(service,/tabel sumber berubah atau hilang/);
 assert.match(service,/jumlah catatan kaki berubah/);
});

import {chooseDownloadableWord,collectQualityIssue,buildEditableRecoveryDraft} from '../src/journalConverter/utils/draftDownload';
import {renderedAbstractWarnings} from '../src/journalConverter/utils/templateAbstractPolicy';
test('Link 7 template mode keeps the composed master DOCX when LibreOffice normalization fails and never silently falls back to standard Word',()=>{
 const read=(p:string)=>readPolicyFile(new URL('../'+p,import.meta.url),'utf8');
 const service=read('src/journalConverter/utils/journalTemplateService.ts');
 const app=read('src/journalConverter/App.tsx');
 const engine=read('public/articleTemplates/js/docx-engine.js');
 assert.match(service,/let saved=interim\.blob/);
 assert.match(service,/Normalisasi tambahan server tidak tersedia/);
 assert.match(service,/templateApplied:true/);
 assert.match(service,/interim\.details\?\.templateBased!==true/);
 assert.match(app,/articleMode==='template'\s*\?\s*await buildTemplateArticleWord/);
 assert.match(app,/Master jurnal tidak berhasil diterapkan/);
 const engineVersion=engine.match(/ZainDocxEngineVersion='([^']+)'/)?.[1];
 const serviceVersion=service.match(/TEMPLATE_ENGINE_VERSION='([^']+)'/)?.[1];
 assert.equal(engineVersion,'20261215-iqtishadia-header-v5');
 assert.equal(serviceVersion,engineVersion,'Template loader must match the deployed DOCX engine');
});
test('V15.5 quality errors are warnings; valid template bytes are returned, no fallback',async()=>{
 const a={abstrakIndo:'Abstrak lengkap dengan 12 data.',abstrakEnglish:'Complete abstract including 12 data.'};
 const warnings=renderedAbstractWarnings('Complete abstract',a,'en-only');
 assert.equal(warnings.length,1);
 collectQualityIssue(warnings,()=>{throw Error('Footnote tidak cocok. Unduhan dibatalkan.');});
 assert.equal(warnings.length,2);assert.doesNotMatch(warnings[1],/dibatalkan/);
 const blob=new Blob(['test']);
 const result=await chooseDownloadableWord(async()=>({blob,warnings,draft:true}),async()=>{throw Error('unexpected fallback');},async()=>{});
 assert.equal(result.blob,blob);assert.equal(result.draft,true);
});
test('V15.5 renderer or malformed Word falls back; unusable fallback remains rejected',async()=>{
 const good=new Blob(['valid']),bad=new Blob(['broken']);
 const verify=async(b:Blob)=>{if(b!==good)throw Error('invalid Word');};
 for(const primary of [async()=>({blob:bad,warnings:[]}),async()=>{throw Error('LibreOffice unavailable');}]){
 const result=await chooseDownloadableWord(primary,async()=>({blob:good,warnings:['Word standar']}),verify);
 assert.equal(result.blob,good);assert.equal(result.fallback,true);assert.equal(result.draft,true);assert.equal(result.warnings.length,2);
 }
 await assert.rejects(chooseDownloadableWord(async()=>({blob:bad,warnings:[]}),async()=>({blob:bad,warnings:[]}),verify));
});
test('V15.5 emergency editable DOCX preserves text, raw markers, source notes and tables',async()=>{
 const a={metadata:{judul:'Contoh',nama:'Anonim',prodi:'HES'},abstract:{abstrakIndo:'Abstrak sumber',abstrakEnglish:'',keywordsIndo:[],keywordsEnglish:[]},pendahuluan:'Kalimat asli[^4].',metode:'Metode asli',hasil:'[[ZAIN_TABLE]]'+JSON.stringify([[{text:'12',span:1}]]),pembahasan:'Analisis asli',kesimpulan:'Kesimpulan asli',daftarPustaka:['Pustaka asli'],footnotes:[{number:9,text:'Catatan asli tanpa posisi yang pasti'}]} as any;
 const blob=await buildEditableRecoveryDraft(a);const zip=await JSZip.loadAsync(await blob.arrayBuffer());const xml=await zip.file('word/document.xml')!.async('string');
 for(const text of ['Kalimat asli[^4].','Catatan asli tanpa posisi yang pasti','Pustaka asli','Abstrak sumber','<w:tbl>','>12<'])assert.ok(xml.includes(text),text);
});

import {applyRevisedIqtishadiaLayout,repairStatisticalTable} from '../src/journalConverter/utils/revisedJournalLayout';
test('V15.6 anonymous IQTISHADIA layout: only discussion topic body indent and ghost table grid corrected, source text unchanged',()=>{
 const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const p=(t:string)=>'<w:p><w:pPr><w:ind w:firstLine="560"/></w:pPr><w:r><w:t>'+t+'</w:t></w:r></w:p>';
 const cell=(t:string,span:number)=>'<w:tc><w:tcPr><w:tcW w:w="1255" w:type="dxa"/><w:gridSpan w:val="'+span+'"/></w:tcPr>'+p(t)+'</w:tc>';
 const row=(cells:string[])=>'<w:tr>'+cells.join('')+'</w:tr>';
 const tbl='<w:tbl><w:tblGrid>'+[1255,1255,0,1256,1254,1,1255,1255,0,1255].map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+row([cell('Coefficientsa',10)])+row([cell('Model',2),cell('Unstandardized',3),cell('Standardized',2),cell('t',1),cell('Sig.',2)])+row([cell('1',1),cell('Example',2),cell('.419',1),cell('.090',2),cell('.416',1),cell('4.666',2),cell('.000',1)])+'</w:tbl>';
 const xml='<w:document xmlns:w="'+ns+'"><w:body>'+p('HASIL PENELITIAN')+tbl+p('PEMBAHASAN')+p('Pengantar pembahasan')+p('1. Pengaruh variabel A terhadap B')+p('Hasil penelitian asli 4,666.')+p('2. Pengaruh variabel C terhadap B')+p('Hasil penelitian asli 1,174.')+p('KESIMPULAN DAN SARAN')+p('Kesimpulan asli')+'<w:sectPr><w:pgSz w:w="12120"/><w:pgMar w:left="1701" w:right="1418"/></w:sectPr></w:body></w:document>';
 const doc=new XmlParser().parseFromString(xml,'application/xml') as unknown as Document;
 const get=(name:string)=>Array.from(doc.getElementsByTagNameNS(ns,name));
 const before=get('t').map(x=>x.textContent);
 assert.deepEqual(applyRevisedIqtishadiaLayout(doc),{paragraphs:2,tables:1});
 assert.deepEqual(get('t').map(x=>x.textContent),before);
 assert.equal(get('gridCol').length,7);assert.equal(get('gridCol').reduce((n,x)=>n+Number(x.getAttributeNS(ns,'w')),0),9001);
 assert.deepEqual(get('ind').filter(x=>x.getAttributeNS(ns,'left')==='851').map(x=>x.getAttributeNS(ns,'firstLine')),['560','560']);
 assert.equal(get('tc').length,13);
 const first=get('gridSpan')[0];assert.equal(first.getAttributeNS(ns,'val'),'7');
});
test('V15.6 refuses to collapse a genuine narrow data cell',()=>{
 const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const xml='<w:tbl xmlns:w="'+ns+'"><w:tblGrid>'+[1000,1000,0,1000,1000,1000,1000,1000].map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid><w:tr><w:tc><w:tcPr><w:gridSpan w:val="8"/></w:tcPr><w:p><w:r><w:t>ANOVAa</w:t></w:r></w:p></w:tc></w:tr><w:tr>'+Array.from({length:8},(_,i)=>'<w:tc><w:tcPr/><w:p><w:r><w:t>'+i+'</w:t></w:r></w:p></w:tc>').join('')+'</w:tr></w:tbl>';
 const doc=new XmlParser().parseFromString(xml,'application/xml');
 assert.equal(repairStatisticalTable(doc.documentElement as unknown as Element,9001),false);
 assert.equal(doc.getElementsByTagNameNS(ns,'gridCol').length,8);
});

import {abstractExportFields} from '../src/journalConverter/utils/templateAbstractPolicy';
test('missing translation never prints editor placeholders; bilingual keeps Indonesian only, English-only preserves source',()=>{
 const source={abstractId:'Abstrak asli',keywordsId:'sistem merit',abstractEn:'',keywordsEn:''};
 const b=abstractExportFields('bilingual',source);assert.equal(b.abstractEn,'');assert.equal(b.keywordsEn,'');assert.equal(b.omitEnglishAbstract,'1');assert.equal(b.abstractId,source.abstractId);
 const fallback=abstractExportFields('bilingual',{...source,abstractEn:source.abstractId,keywordsEn:source.keywordsId,abstractEnglishFallback:'1'});assert.equal(fallback.abstractEn,'');assert.equal(fallback.omitEnglishAbstract,'1');
 const en=abstractExportFields('en-only',source);assert.equal(en.abstractEn,source.abstractId);assert.equal(en.keywordsEn,source.keywordsId);
 const translated=abstractExportFields('bilingual',{...source,abstractEn:'Original English translation',keywordsEn:'merit system'});assert.equal(translated.abstractEn,'Original English translation');assert.equal(translated.omitEnglishAbstract,undefined);
});

test('public warning panel is admin only and dispatched downloads use personalized overlay with retry',()=>{
 const app=readBannerFile(new URL('../src/journalConverter/App.tsx',import.meta.url),'utf8');
 const banner=readBannerFile(new URL('../src/journalConverter/components/ArticleProcessingBanner.tsx',import.meta.url),'utf8');
 assert.match(app,/\{isAdmin&&article&&\(warningSummary\.publicNotes/);
 assert.match(app,/lastGenerationInput\.current\?\.metadata\.nama/);
 assert.match(app,/setShowDownloadScreen\(true\)/);
 assert.match(app,/downloadDispatched=\{dispatched\}/);
 assert.match(app,/Unduh Ulang Berkas/);
 assert.match(banner,/Hore! Artikel Kakak/);
 assert.match(banner,/Mohon tunggu proses download-nya sebentar ya/);
});

test('V16 native Word TOC style and PAGEREF field do not leak into source text',async()=>{
 const xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="TOC1"/></w:pPr><w:r><w:t>Kesimpulan 70</w:t></w:r></w:p><w:p><w:r><w:instrText>PAGEREF _Toc123</w:instrText><w:t>Judul palsu 55</w:t></w:r></w:p><w:p><w:r><w:t>BAB I PENDAHULUAN</w:t></w:r></w:p><w:p><w:r><w:t>Isi asli penelitian ini dipertahankan dengan lengkap pada dokumen sumber.</w:t></w:r></w:p></w:body></w:document>';
 const zip=new JSZip();zip.file('word/document.xml',xml);
 const result=await extractDocxSource(new File([await zip.generateAsync({type:'uint8array'})],'contoh.docx'));
 assert.doesNotMatch(result.rawText,/Kesimpulan 70|Judul palsu 55/);assert.match(result.rawText,/Isi asli penelitian/);
});


test('local recovery respects journal language and never erases an English-only journal source abstract',async()=>{
 const {recoveryAbstractExportFields}=await import('../src/journalConverter/utils/templateAbstractPolicy');
 const source={abstractId:'Abstrak Indonesia asli penelitian.',keywordsId:'perbankan, anggota',abstractEn:'',keywordsEn:''};
 const fields=recoveryAbstractExportFields('en-only',source);
 assert.ok(fields.abstractEn.includes(source.abstractId));assert.ok(fields.keywordsEn.includes(source.keywordsId));assert.equal(fields.omitEnglishAbstract,undefined);
 const bilingual=recoveryAbstractExportFields('bilingual',source);assert.equal(bilingual.abstractId,source.abstractId);assert.equal(bilingual.omitEnglishAbstract,'1');
 const id=recoveryAbstractExportFields('id-only',source);assert.equal(id.abstractId,source.abstractId);assert.equal(id.abstractEn,'');
 const translated=recoveryAbstractExportFields('en-only',{...source,abstractEn:'Actual English translation.',keywordsEn:'banking, members'});
 assert.equal(translated.abstractEn,'Actual English translation.');
 const svc=readPolicyFile('src/journalConverter/utils/journalTemplateService.ts','utf8');
 assert.match(svc,/\(options.localOnly\?recoveryAbstractExportFields:abstractExportFields\)/);
 assert.doesNotMatch(svc,/if\(options.localOnly&&\(!metadata.abstractEn/);
});
