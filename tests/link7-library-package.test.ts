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
 assert.equal(matchesArticleOutputs('zip-split',['ZAINNET_Paket_Lengkap_Pisah_File_Nama.zip']),true);
 assert.equal(matchesArticleOutputs('zip-split',['ZAINNET_Paket_Lengkap_Nama.zip']),false);
 assert.equal(sanitizePublicServiceText('Gemini Oregon / AI lokal / OpenAI API'),'layanan ZAIN.NET / layanan penyusunan / layanan ZAIN.NET layanan');
});
test('split physical pages, no lost pages or fabricated missing chapters',()=>{
 const text=['SKRIPSI','HALAMAN PERSETUJUAN','HALAMAN PENGESAHAN','MOTTO','ABSTRAK','KATA PENGANTAR','DAFTAR ISI','BAB I PENDAHULUAN\nIni adalah paragraf penelitian yang panjang dan menjelaskan latar belakang penelitian ini.','BAB II KAJIAN TEORI','BAB III METODE PENELITIAN','BAB IV HASIL PENELITIAN','BAB V PENUTUP','DAFTAR PUSTAKA','KEASLIAN TULISAN','LAMPIRAN','RIWAYAT HIDUP'];
 const pages=text.map((text,i)=>({pageNumber:i+1,text}));
 const plan=planLibrarySections(pages,meta,pages.length);
 assert.equal(plan.sections.length,15);
 assert.equal(plan.sections.some(s=>s.key==='MOTTO'),false);
 assert.equal(plan.sections.find(s=>s.key==='HALAMAN_PENGESAHAN')?.endPage,4);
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
