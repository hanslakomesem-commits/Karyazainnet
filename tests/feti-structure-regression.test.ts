import test from 'node:test';
import assert from 'node:assert/strict';
import { repairGeneratedBody, assertNoMisplacedAbstract } from '../src/lib/articleStructureGuard';
import { detectSectionsFromText } from '../src/pisahSkripsi/lib/heuristicsDetector';
const body = 'Pembahasan yang sah menjelaskan hasil penelitian berdasarkan data sumber dan mempertahankan rujukan [^1].';
test('Feti: remove trailing generated abstract and keywords, preserve original body and note',()=>{
 const polluted=body+'\n\n***\n**ABSTRACT**\n*This research aims to analyze the death iddah as a phase of emotional adaptation in the study village.*\n**Keywords: Iddah, Emotional Adaptation, Grief.**';
 assert.equal(repairGeneratedBody(polluted,'Pembahasan'),body);
});
test('guard rejects ambiguous or cited contamination; ordinary prose stays intact',()=>{
 assert.throws(()=>repairGeneratedBody(body+'\nABSTRACT\nAn abstract with a reference [^2].\nKeywords: Test','Pembahasan'));
 assert.throws(()=>assertNoMisplacedAbstract(body+'\nKata Kunci: Iddah','Pembahasan'));
 assert.equal(repairGeneratedBody(body+'\nIstilah abstract dibahas dalam literatur.','Pembahasan'),body+'\nIstilah abstract dibahas dalam literatur.');
});
test('Feti boundary fixture: 111 physical pages with independent front matter and numbered appendices',()=>{
 const heads:Record<number,string>={1:'SKRIPSI',2:'SKRIPSI',3:'HALAMAN PERSETUJUAN',4:'HALAMAN PENGESAHAN',5:'MOTTO',6:'ABSTRAK',7:'KATA PENGANTAR',10:'DAFTAR ISI\nBAB I ........ 1\nBAB II ........ 9\nBAB III ........ 39',11:'BAB IV ........ 50\nBAB V ........ 77\nDAFTAR PUSTAKA ........ 80',12:'DAFTAR LAMPIRAN\nLampiran 1 Pernyataan Keaslian Tulisan ........ 83\nLampiran 2 Surat Tugas Pembimbing ........ 84',13:'PEDOMAN TRANSLITERASI ARAB-LATIN',17:'BAB I\nPENDAHULUAN',25:'BAB II\nKAJIAN PUSTAKA',55:'BAB III\nMETODE PENELITIAN',66:'BAB IV\nPAPARAN DATA, TEMUAN PENELITIAN DAN PEMBAHASAN',93:'BAB V\nPENUTUP',96:'DAFTAR PUSTAKA',99:'83\nLampiran 1 Pernyataan Keaslian Tulisan\nPERNYATAAN KEASLIAN TULISAN',100:'84\nLampiran 2 Surat Tugas Pembimbing',101:'85\nLampiran 3 Surat Izin Penelitian',102:'86\nLampiran 4 Surat Selesai Melakukan Penelitian',103:'87\nLampiran 5 Surat Keterangan Bebas Plagiasi',104:'88\nLampiran 6 Pedoman Observasi',105:'89\nLampiran 7 Pedoman Wawancara',107:'91\nLampiran 8 Dokumentasi',111:'95\nRIWAYAT HIDUP'};
 const pages=Array.from({length:111},(_,i)=>({pageNumber:i+1,text:(heads[i+1]||'')+'\nIsi penelitian yang lengkap dan cukup panjang berdasarkan data sumber asli skripsi.'}));
 const result=detectSectionsFromText(pages,{nama:'TEST',nim:'00000000',prodi:'Hukum Keluarga Islam',prodiCode:'HKI',judul:'Test',email:''}).filter(s=>s.detected);
 const actual=Object.fromEntries(result.map(s=>[s.key,[s.startPage,s.endPage]]));
 assert.deepEqual(actual,{COVER:[1,2],HALAMAN_PERSETUJUAN:[3,3],HALAMAN_PENGESAHAN:[4,4],MOTTO:[5,5],ABSTRAK:[6,6],KATA_PENGANTAR:[7,9],DAFTAR_ISI:[10,11],DAFTAR_LAMPIRAN:[12,12],PEDOMAN_TRANSLITERASI:[13,16],BAB_I:[17,24],BAB_II:[25,54],BAB_III:[55,65],BAB_IV:[66,92],BAB_V:[93,95],DAFTAR_PUSTAKA:[96,98],KEASLIAN_TULISAN:[99,99],LAMPIRAN:[100,110],RIWAYAT_HIDUP:[111,111]});
 assert.equal(result.reduce((n,s)=>n+s.pageCount,0),111);
});
