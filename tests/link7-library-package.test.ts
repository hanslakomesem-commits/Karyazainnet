import test from 'node:test';
import assert from 'node:assert/strict';
import {libraryIdentity,planLibrarySections} from '../src/journalConverter/utils/libraryPackage';
import {articleOutputPlan,matchesArticleOutputs} from '../src/journalConverter/utils/outputMode';
const meta={nama:'Priyangga Eka Saputra',nim:'22382041014',prodi:'Hukum Ekonomi Syariah',judul:'Judul',email:''};
test('library names and independent output mode',()=>{
 assert.equal(libraryIdentity(meta).folder,'PRIYANGGA_EKA_SAPUTRA_22382041014_HES');
 assert.throws(()=>libraryIdentity({...meta,nim:''}));
 assert.throws(()=>libraryIdentity({...meta,prodi:'Tidak diketahui'}));
 assert.equal(articleOutputPlan('zip-split').zip,true);
 assert.equal(matchesArticleOutputs('zip-split',['ZAINNET_Paket_Lengkap_Pisah_File_Nama.zip']),true);
 assert.equal(matchesArticleOutputs('zip-split',['ZAINNET_Paket_Lengkap_Nama.zip']),false);
});
test('split physical pages, no lost pages or fabricated missing chapters',()=>{
 const text=['SKRIPSI','HALAMAN PERSETUJUAN','HALAMAN PENGESAHAN','MOTTO','ABSTRAK','KATA PENGANTAR','DAFTAR ISI','BAB I PENDAHULUAN\nIni adalah paragraf penelitian yang panjang dan menjelaskan latar belakang penelitian ini.','BAB II KAJIAN TEORI','BAB III METODE PENELITIAN','BAB IV HASIL PENELITIAN','BAB V PENUTUP','DAFTAR PUSTAKA','KEASLIAN TULISAN','LAMPIRAN','RIWAYAT HIDUP'];
 const pages=text.map((text,i)=>({pageNumber:i+1,text}));
 const plan=planLibrarySections(pages,meta,pages.length);
 assert.equal(plan.sections.length,16);
 assert.equal(plan.sections.reduce((n,s)=>n+s.pageCount,0),pages.length);
 assert.equal(plan.sections.find(s=>s.key==='BAB_I')?.filename,'PRIYANGGA_EKA_SAPUTRA_22382041014_BAB_I_HES.pdf');
 assert.throws(()=>planLibrarySections(pages.slice(0,5),meta,5));
});
