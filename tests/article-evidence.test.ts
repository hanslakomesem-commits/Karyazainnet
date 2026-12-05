import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExtractiveArticle } from '../src/journalConverter/utils/extractiveArticle';
import { encodeSourceTable } from '../src/journalConverter/utils/sourceTable';
import { translateAbstractInParts } from '../src/journalConverter/utils/localAbstractTranslation';

test('evidence stays attached to its section, with short eligibility criteria and complete counts', () => {
  const table = encodeSourceTable([['Item','SS','N'],['1','8','10'],['2','7','10'],['Jumlah','15','20']]
    .map(row => row.map(text => ({text,span:1}))));
  const rawText = ['BAB I','Penelitian ini menguji penggunaan aplikasi dalam pembayaran digital.','BAB III',
    'Data dikumpulkan melalui kuesioner kepada pengguna layanan.','Kriteria responden adalah sebagai berikut:', 'Pengguna aktif', 'Bersedia diwawancarai',
    'BAB IV HASIL PENELITIAN','Profil Perusahaan','Visi dan Misi Perusahaan','Menjadi platform pembayaran pilihan masyarakat Indonesia.',
    'Deskripsi Data Penelitian','Penelitian ini menggunakan data dari sepuluh peserta penelitian.',
    'Tabel 4.1', 'Tanggapan Pengguna', table, 'Sebanyak 15 mahasiswa menyatakan sangat setuju.',
    'PEMBAHASAN','Hasil penelitian menunjukkan bahwa pengguna mengutamakan kecepatan transaksi.',
    'BAB V PENUTUP','Pengguna mempertimbangkan kecepatan transaksi ketika memilih layanan pembayaran.'].join('\n\n');
  const {article,warnings} = buildExtractiveArticle({rawText,metadata:{judul:'Penggunaan Aplikasi Pembayaran Digital',nama:'',prodi:'',email:''},footnoteStyle:'apa'});
  assert.match(article.metode,/Pengguna aktif\n\nBersedia diwawancarai/);
  assert.doesNotMatch(article.hasil,/platform pembayaran pilihan|15 mahasiswa/);
  assert.ok(article.hasil.includes('Tanggapan Pengguna\n\n'+table));
  assert.ok(warnings.some(w=>w.includes('15 orang') && w.includes('10 jawaban per butir')));
});

test('translate paragraphs separately, checking the numbers and translating keywords once', async () => {
  const source = {abstrakIndo:'Penelitian ini melibatkan 95 mahasiswa.\n\nPenelitian ini mencakup 4 program studi.',keywordsIndo:['mahasiswa'],abstrakEnglish:'',keywordsEnglish:[]};
  const calls: string[][] = [];
  const result = await translateAbstractInParts(source, async part => {
    calls.push(part.keywordsIndo);
    return {abstractEn:part.abstrakIndo.includes('95')?'The study included 95 students.':'The study covered 4 academic programs.',keywordsEn:part.keywordsIndo.length?['students']:[]};
  });
  assert.deepEqual(calls,[['mahasiswa'],[]]);
  assert.match(result.abstractEn,/95 students\.\n\nThe study covered 4/);
  await assert.rejects(translateAbstractInParts(source,async()=>({abstractEn:'The study included 59 students.',keywordsEn:['students']})),/angka/);
});

test('named administrative data source appears once, using its original attribution',async()=>{
  const {syncArticleReferences}=await import('../src/journalConverter/utils/referenceSync');
  const credit='Rani Putri, Staf Program Studi. Bagian Akademik Universitas Contoh';
  const notes=[1,2].map(number=>({id:'source_'+number,number,text:credit,sectionId:'metode'}));
  const source={abstract:{abstrakIndo:'',abstrakEnglish:''},metode:'Data populasi[^1] dan distribusi sampel[^2].',footnotes:notes};
  const result=syncArticleReferences(source as any,[]);
  assert.deepEqual(result.references,[credit]);
  assert.deepEqual(result.unmatched,[]);
});
