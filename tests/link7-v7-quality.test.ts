import test from 'node:test';
import assert from 'node:assert/strict';
import {buildExtractiveArticle} from '../src/journalConverter/utils/extractiveArticle';
const intro='Penelitian ini membahas keputusan mahasiswa berdasarkan fenomena yang dijelaskan pada sumber penelitian asli.';
const method=['Jenis penelitian ini adalah kuantitatif dengan pendekatan asosiatif.','Populasi penelitian sebanyak 750 mahasiswa.','Sampel penelitian sebanyak 100 mahasiswa.','Data dikumpulkan menggunakan kuesioner dan dokumentasi.','Data dianalisis dengan regresi linear berganda.'];
const results=['Uji validitas','Seluruh instrumen dinyatakan valid.','Uji reliabilitas','Nilai Cronbach Alpha sebesar 0,82.','Uji t','Kemudahan berpengaruh signifikan.','Risiko tidak berpengaruh signifikan.','Uji F','Ketiga variabel berpengaruh secara simultan.'];
const closing=['1. Kemudahan berpengaruh signifikan.','2. Risiko tidak berpengaruh signifikan.','3. Ketiga variabel berpengaruh secara simultan.'];
const advice='Peneliti selanjutnya disarankan memperluas cakupan sampel penelitian.';
const raw=['BAB I PENDAHULUAN',intro,'Rumusan Masalah','Apakah kemudahan berpengaruh terhadap keputusan mahasiswa?','Tujuan Penelitian','Menguji pengaruh kemudahan terhadap keputusan mahasiswa.','BAB III METODE PENELITIAN',...method,'BAB IV HASIL PENELITIAN',...results,'PEMBAHASAN','Pengaruh Kemudahan','Kemudahan berpengaruh karena transaksi dapat dilakukan secara praktis.','Pengaruh Risiko','Risiko tidak berpengaruh berdasarkan hasil pengujian penelitian.','BAB V PENUTUP','Kesimpulan',...closing,'Saran',advice,'DAFTAR PUSTAKA','Rahman. Ekonomi Digital. Jakarta: Penerbit, 2020.','SURAT PERNYATAAN KEASLIAN','KUESIONER PENELITIAN'].join('\n\n');
const input={rawText:raw,metadata:{judul:'Penelitian',nama:'Penulis',prodi:'PS',email:''},footnoteStyle:'custom_footnote' as const,targetLengthPages:8};
test('V7 page pressure cannot remove core research evidence or advice',()=>{
 for(const selectionScale of [0.25,1,3]){
  const {article}=buildExtractiveArticle(input,{selectionScale});
  for(const text of method)assert.ok(article.metode.includes(text),text);
  for(const text of results)assert.ok(article.hasil.includes(text),text);
  for(const text of closing)assert.ok(article.kesimpulan.includes(text),text);
  assert.ok(article.kesimpulan.includes(advice));
  assert.ok(article.pendahuluan.includes('Rumusan Masalah'));
  assert.ok(article.pendahuluan.includes('Tujuan Penelitian'));
  assert.ok(article.pembahasan.includes('Pengaruh Risiko'));
  assert.doesNotMatch(article.hasil,/KUESIONER PENELITIAN/);
  assert.deepEqual(article.daftarPustaka,[]);
 }
});
test('V7 no fabricated advice if the source contains no advice',()=>{
 const {article}=buildExtractiveArticle({...input,rawText:raw.replace('\n\nSaran\n\n'+advice,'')});
 assert.ok(!article.kesimpulan.includes(advice));
});
