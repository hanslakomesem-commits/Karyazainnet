import test from 'node:test';
import assert from 'node:assert/strict';
import {buildExtractiveArticle} from '../src/journalConverter/utils/extractiveArticle';
import {assertSyncedArticleReferences} from '../src/journalConverter/utils/referenceSync';
const p='Penelitian ini dilakukan dengan metode yang sistematis menggunakan sumber data asli dan prosedur yang telah dijelaskan oleh peneliti.';
const refs=['Rahman. Ekonomi Digital Modern. Jakarta: Penerbit, 2020.','Sari. Metode Penelitian Sosial. Bandung: Penerbit, 2021.','Hasan. Teknologi Pendidikan Baru. Surabaya: Penerbit, 2022.'];
const input=(rawText:string)=>({rawText,metadata:{judul:'Penelitian',nama:'Penulis',prodi:'PS',email:''},footnoteStyle:'custom_footnote' as const,sourceFootnotes:{'1':'Rahman, Ekonomi Digital Modern (Jakarta: Penerbit, 2020), 15.','2':'Ibid., 18.','3':'Sari, Metode Penelitian Sosial (Bandung: Penerbit, 2021), 20.'},targetLengthPages:8});
test('Link 7 V4-V6: preserve every discussion and conclusion item; exclude appendices and uncited bibliography',()=>{
 const raw=['BAB I',p+'[^1]','BAB III',p,'BAB IV HASIL PENELITIAN',p,'PEMBAHASAN','1. Pengaruh Kemudahan',p+'[^2]','2. Pengaruh Kemanfaatan',p+'[^3]','3. Pengaruh Risiko',p,'BAB V','KESIMPULAN DAN SARAN','Berdasarkan hasil penelitian, dapat ditarik kesimpulan sebagai berikut:','1. Kemudahan berpengaruh.','2. Kemanfaatan berpengaruh.','3. Risiko tidak berpengaruh.','SARAN','Mahasiswa sebaiknya memperhatikan keamanan transaksi.','DAFTAR PUSTAKA',...refs,'SURAT PERNYATAAN KEASLIAN','KUESIONER PENELITIAN','Identitas responden'].join('\n\n');
 const {article}=buildExtractiveArticle(input(raw),{selectionScale:0.25});
 assert.match(article.pembahasan,/Pengaruh Kemudahan/);
 assert.match(article.pembahasan,/Pengaruh Kemanfaatan/);
 assert.match(article.pembahasan,/Pengaruh Risiko/);
 assert.match(article.kesimpulan,/Risiko tidak berpengaruh/);
 assert.match(article.kesimpulan,/Mahasiswa sebaiknya memperhatikan keamanan transaksi/);
 assert.deepEqual(article.daftarPustaka,refs.slice(0,2));
 assert.equal(article.footnotes.length,3);
 assert.doesNotThrow(()=>assertSyncedArticleReferences(article));
 assert.throws(()=>assertSyncedArticleReferences({...article,daftarPustaka:refs}),/tidak sesuai/);
});
test('opening-only conclusion must not qualify as a conclusion',()=>{
 const raw=['BAB I',p,'BAB III',p,'BAB IV',p,'PEMBAHASAN',p,'BAB V','Berdasarkan hasil penelitian dapat ditarik kesimpulan sebagai berikut:','SARAN',p,'DAFTAR PUSTAKA',...refs].join('\n\n');
 const {article}=buildExtractiveArticle(input(raw));
 assert.equal(article.kesimpulan,'');
 assert.deepEqual(article.daftarPustaka,[]);
});
test('author-year without footnote does not copy the thesis bibliography',()=>{
 const raw=['BAB I',p+' (Rahman, 2020).','BAB III',p,'BAB IV',p,'PEMBAHASAN',p,'BAB V',p,'DAFTAR PUSTAKA',...refs].join('\n\n');
 const {article}=buildExtractiveArticle({...input(raw),footnoteStyle:'apa'});
 assert.deepEqual(article.daftarPustaka,[]);
});
test('complete footnote is sufficient even if thesis bibliography omits it',()=>{
 const raw=['BAB I',p+'[^1]','BAB III',p,'BAB IV',p,'PEMBAHASAN',p,'BAB V',p,'DAFTAR PUSTAKA',refs[2]].join('\n\n');
 const {article}=buildExtractiveArticle(input(raw));
 assert.deepEqual(article.daftarPustaka,[refs[0]]);
 assert.doesNotThrow(()=>assertSyncedArticleReferences(article));
});
