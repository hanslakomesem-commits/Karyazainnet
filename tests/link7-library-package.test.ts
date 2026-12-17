import test from 'node:test';
import assert from 'node:assert/strict';
import {libraryIdentity,planLibrarySections,releaseLibraryPdfReader} from '../src/journalConverter/utils/libraryPackage';
import {articleOutputPlan,matchesArticleOutputs} from '../src/journalConverter/utils/outputMode';
import {sanitizePublicServiceText} from '../src/journalConverter/utils/publicCopy';
const meta={nama:'Mahasiswa Contoh',nim:'12345678901',prodi:'Hukum Ekonomi Syariah',judul:'Judul',email:''};
test('library names and independent output mode',()=>{
 assert.equal(libraryIdentity(meta).folder,'MAHASISWA_CONTOH_12345678901_HES');
 assert.throws(()=>libraryIdentity({...meta,nim:''}));
 assert.throws(()=>libraryIdentity({...meta,prodi:'Tidak diketahui'}));
 assert.equal(articleOutputPlan('zip-split').zip,true);
 assert.equal(matchesArticleOutputs('zip-split',['Mahasiswa Contoh.zip'],false,meta.nama),true);
 assert.equal(matchesArticleOutputs('zip-split',['ZAINNET_Paket_Lengkap_Nama.zip'],false,meta.nama),false);
 assert.equal(sanitizePublicServiceText('Gemini Oregon / AI lokal / OpenAI API'),'layanan ZAIN.NET / layanan penyusunan / layanan ZAIN.NET layanan');
});
test('split physical pages, no lost pages or fabricated missing chapters',()=>{
 const text=['SKRIPSI','HALAMAN PERSETUJUAN','HALAMAN PENGESAHAN','MOTTO','ABSTRAK','KATA PENGANTAR','DAFTAR ISI','BAB I PENDAHULUAN\nIni adalah paragraf penelitian yang panjang dan menjelaskan latar belakang penelitian ini.','BAB II KAJIAN TEORI','BAB III METODE PENELITIAN','BAB IV HASIL PENELITIAN','BAB V PENUTUP','DAFTAR PUSTAKA','KEASLIAN TULISAN','LAMPIRAN','RIWAYAT HIDUP'];
 const pages=text.map((text,i)=>({pageNumber:i+1,text}));
 const plan=planLibrarySections(pages,meta,pages.length);
 assert.equal(plan.sections.length,16);
 assert.equal(plan.sections.some(s=>s.key==='MOTTO'),true);
 assert.equal(plan.sections.find(s=>s.key==='HALAMAN_PENGESAHAN')?.endPage,3);
 assert.equal(plan.sections.reduce((n,s)=>n+s.pageCount,0),pages.length);
 assert.equal(plan.sections.find(s=>s.key==='BAB_I')?.filename,'MAHASISWA_CONTOH_12345678901_BAB_I_HES.pdf');
 assert.throws(()=>planLibrarySections(pages.slice(0,5),meta,5));
});

test('PDF reader cleanup is optional and cannot block a valid package',async()=>{
 let calls=0;
 await releaseLibraryPdfReader(null);
 await releaseLibraryPdfReader({});
 await releaseLibraryPdfReader({destroy:42});
 await releaseLibraryPdfReader({cleanup:()=>{calls++;}});
 await releaseLibraryPdfReader({destroy:()=>{calls++;throw Error('cleanup failed');}});
 await releaseLibraryPdfReader({destroy:async()=>{throw Error('worker closed');}});
 assert.equal(calls,2);
});

test('interleaved originality declaration: appendix resumes and scanned continuation pages remain in order',async()=>{
 const {sectionPages,validateSplitRanges,splitPdfSections}=await import('../src/pisahSkripsi/lib/pdfSplitter');
 const {PDFDocument}=await import('pdf-lib');
 const text=['SKRIPSI','HALAMAN JUDUL','PERSETUJUAN SKRIPSI','HALAMAN PENGESAHAN','MOTTO','ABSTRAK','KATA PENGANTAR','DAFTAR ISI','DAFTAR LAMPIRAN',
 'BAB I PENDAHULUAN\nIni adalah paragraf penelitian yang panjang dan menjelaskan latar belakang penelitian ini.',
 'BAB II KAJIAN PUSTAKA','BAB III METODE PENELITIAN','BAB IV PAPARAN DATA','BAB V PENUTUP','DAFTAR PUSTAKA',
 '88\nLAMPIRAN-LAMPIRAN\nLampiran 1\nPEDOMAN WAWANCARA','89\nLanjutan','90\nLampiran 2\nPEDOMAN OBSERVASI','91\nLanjutan','92\nLampiran 3\nPANDUAN DOKUMENTASI','93\nLanjutan',
 '94\nLampiran 4\nPERNYATAAN KEASLIAN TULISAN','95\nLampiran 5 Surat Tugas Pembimbing Skripsi','96','97\nLampiran 6 Permohonan Izin Penelitian','98\nLampiran 7 Surat Keterangan Bebas Plagiasi','99\nLampiran 8 Dokumentasi Penelitian','100','101','102\nLampiran 9 Dokumentasi Transkrip Wawancara','103','104','105','106\nLampiran 10 Data Kasus','107','108','109\nRIWAYAT HIDUP'];
 const pages=text.map((text,i)=>({pageNumber:i+1,text}));
 const plan=planLibrarySections(pages,meta,pages.length);
 const by=(key:string)=>plan.sections.find(s=>s.key===key)!;
 assert.deepEqual(sectionPages(by('HALAMAN_PENGESAHAN')),[4]);
 assert.deepEqual(sectionPages(by('MOTTO')),[5]);
 assert.deepEqual(sectionPages(by('KEASLIAN_TULISAN')),[22]);
 assert.deepEqual(sectionPages(by('LAMPIRAN')),[16,17,18,19,20,21,23,24,25,26,27,28,29,30,31,32,33,34,35,36]);
 assert.equal(by('LAMPIRAN').pageCount,20);
 assert.doesNotThrow(()=>validateSplitRanges(plan.sections,pages.length,true));
 const bad=plan.sections.map(s=>s.key==='LAMPIRAN'?{...s,pageNumbers:undefined,pageCount:s.endPage-s.startPage+1}:s);
 assert.throws(()=>validateSplitRanges(bad,pages.length,true),/tumpang tindih/);
 const pdf=await PDFDocument.create();pages.forEach(p=>pdf.addPage([400+p.pageNumber,600]));
 const bytes=await pdf.save(),files=await splitPdfSections(new Uint8Array(bytes).buffer,plan.sections,undefined,true);
 try{
  const appendix=files.find(f=>f.key==='LAMPIRAN')!;
  const out=await PDFDocument.load(await appendix.blob.arrayBuffer());
  assert.equal(out.getPageCount(),20);
  assert.deepEqual(out.getPages().map(p=>p.getWidth()-400),sectionPages(by('LAMPIRAN')));
  assert.equal((await PDFDocument.load(await files.find(f=>f.key==='KEASLIAN_TULISAN')!.blob.arrayBuffer())).getPageCount(),1);
 }finally{files.forEach(f=>URL.revokeObjectURL(f.url));}
});
