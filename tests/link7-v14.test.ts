import test from 'node:test';
import assert from 'node:assert/strict';
import {academicSentences,formatProgramName,narrativeObjectives,removableArticleHeading,isVariableDiscussionHeading,normalizeArticleTables,formatStatNotation,validateOrganizationNames} from '../src/journalConverter/utils/academicV14';
import {formatBibliographyEntry} from '../src/journalConverter/utils/bibliographyFormat';
import {compactAbstract} from '../src/journalConverter/utils/academicQuality';
import {encodeSourceTable} from '../src/journalConverter/utils/sourceTable';
import {syncArticleReferences} from '../src/journalConverter/utils/referenceSync';
test('V14 green program name and acronyms',()=>{assert.equal(formatProgramName('EKONOMI SYARIAH'),'Ekonomi Syariah');assert.equal(formatProgramName('PENDIDIKAN GURU MADRASAH IBTIDAIYAH (PGMI)'),'Pendidikan Guru Madrasah Ibtidaiyah (PGMI)');assert.equal(formatProgramName('PGMI'),'PGMI');});
test('V14 removes exact red headings only, keeps method data and citations',()=>{
 for(const h of ['Rancangan penelitian','Sampel','Instrumen Penelitian','Uji Kualitas Data'])assert.equal(removableArticleHeading(h,'metode'),true);
 for(const h of ['Pengaruh Kualitas Pelayanan Terhadap Kepuasan Konsumen','Pengaruh Harga Terhadap Kepuasan Konsumen','Pengaruh Promosi Terhadap Kepuasan Konsumen']){assert.equal(removableArticleHeading(h,'pembahasan'),false);assert.equal(isVariableDiscussionHeading(h),true);}
 for(const h of ['Sampel penelitian ini berjumlah 92 responden.','Sampel[^1]','Pengaruh harga terhadap kepuasan konsumen tidak signifikan.'])assert.equal(removableArticleHeading(h,'metode')||removableArticleHeading(h,'pembahasan'),false);
});
test('V14 objectives as narrative, preserve uncited and cited evidence',()=>{
 const s=['Penulis melakukan penelitian mengenai layanan.','Berdasarkan latar belakang yang telah diuraikan maka rumusan masalah dalam penelitian ini adalah sebagai berikut:','Apakah Harga Berpengaruh Terhadap Kepuasan Konsumen?','Berdasarkan permasalahan di atas, maka penulis menyampaikan beberapa tujuan penelitian sebagai berikut:','Untuk Menganilis Pengaruh Harga Terhadap Kepuasan Konsumen.','Untuk Mengetahui Apakah Kualitas Pelayanan, Harga, Dan Promosi Secara Simultan Berpengaruh Terhadap Kepuasan Konsumen.','Data diambil dari 92 responden.[^1]'].join('\n\n');
 const r=narrativeObjectives(s);assert.equal(r.changed,true);assert.match(r.text,/Penelitian ini bertujuan untuk menganalisis pengaruh harga/);assert.match(r.text,/simultan/i);assert.doesNotMatch(r.text,/rumusan masalah|sebagai berikut/);assert.match(r.text,/92 responden\.\[\^1\]/);
});
test('V14 PT abbreviation does not split a company name; reject incomplete translation',()=>{
 const text='This study aims to assess service at PT. Madura Jaya TV (MJtv) Pamekasan. The study uses 92 respondents. The results show a significant effect.';
 assert.equal(academicSentences(text).length,3);assert.match(academicSentences(text)[0],/PT\. Madura Jaya TV/);
 assert.throws(()=>validateOrganizationNames('Penelitian dilakukan pada PT. Madura Jaya TV (MJtv) Pamekasan.','This study was conducted at PT. The results show a significant effect.'),/perusahaan/);
 assert.doesNotThrow(()=>validateOrganizationNames('Penelitian dilakukan pada PT.Madura Jaya TV (MJtv) Pamekasan.','This study was conducted at PT. Madura Jaya TV (MJtv) Pamekasan.'));
});
test('V14 bibliography coauthor suffix; match authentic author and preserve original notes',()=>{
 assert.equal(formatBibliographyEntry('Dkk, Erric Wijaya, Pengantar Statistika. Jambi: PT. Sonpedia Publishing Indonesia, 2024.'),'Erric Wijaya, dkk. Pengantar Statistika. Jambi: PT. Sonpedia Publishing Indonesia, 2024.');
 const ref='Dkk, Meysi Wulandari “Dampak Perkembangan IPTEK Terhadap Perubahan Sosial Dan Dinamika Kehidupan.” Jurnal Ilmu Sosial Dan Humaniora Vol. 3, No. 2. 2025.';
 const note='Meysi Wulandari, Dkk, Dampak Perkembangan IPTEK Terhadap Perubahan Sosial Dan Dinamika Kehidupan, Jurnal Ilmu Sosial Dan Humaniora 3, no. 2 (2025).';
 const a={abstract:{abstrakIndo:'',abstrakEnglish:''},pendahuluan:'Teks[^1]',metode:'',hasil:'',pembahasan:'',kesimpulan:'',footnotes:[{id:'source_1',number:1,text:note}]} as any;
 const r=syncArticleReferences(a,[ref]);assert.match(r.references[0],/^Meysi Wulandari, dkk\./);assert.equal(a.footnotes[0].text,note);assert.deepEqual(r.unmatched,[]);
});
test('V14.3 retains regression and t-test as distinct analytical presentations',()=>{
 const t=encodeSourceTable([[{text:'B',span:1},{text:'t',span:1}],[{text:'0.419',span:1},{text:'4.666',span:1}]]);
 const a={pendahuluan:'',metode:'',hasil:['Tabel 4.19','Uji Regresi Linier Berganda',t,'Berdasarkan Tabel 4.19 hasil penelitian menunjukkan pengaruh.','Tabel 4.20','HASIL UJI T',t,'Pada Tabel 4.20 nilai t hitung sebesar 4,666.','Tabel 4.21',encodeSourceTable([[{text:'F',span:1},{text:'45.059',span:1}]])].join('\n\n'),pembahasan:'Berdasarkan Tabel 4.20, hasil penelitian dijelaskan.',kesimpulan:''} as any;
 const r=normalizeArticleTables(a);assert.equal(r.duplicates,0);assert.equal((a.hasil.match(/\[\[ZAIN_TABLE\]\]/g)||[]).length,3);assert.match(a.hasil,/Tabel 3/);assert.match(a.pembahasan,/Tabel 2/);assert.match(a.hasil,/4,666/);
 assert.equal(formatStatNotation('t_hitung 4,666; t_tabel 1,987; R^2 0,592'),'t hitung 4,666; t tabel 1,987; R² 0,592');
});

test('V14 protected table cross-reference prevents unsafe renumbering',()=>{
 const t=encodeSourceTable([[{text:'Data',span:1}]]);
 const a={pendahuluan:'',metode:'',hasil:'Tabel 4.19\n\n'+t,pembahasan:'Berdasarkan Tabel 4.19, data ini dicatat.[^1]',kesimpulan:''} as any;
 assert.equal(normalizeArticleTables(a).protectedReferences,true);assert.match(a.hasil,/Tabel 4\.19/);
});
test('V14 inverted author uses original note evidence',()=>{
 const ref='Dkk, Sukmawati, Anastasia Suci, Metode Penelitian Kuantitatif, Jambi: PT. Sonpedia Publishing Indonesia, 2023.';
 const note='Anastasia Suci Sukmawti, Dkk, Metode Penelitian Kuantitatif, (Jambi: PT. Sonpedia Publishing Indonesia, 2023), 38';
 assert.equal(formatBibliographyEntry(ref,note),'Sukmawati, Anastasia Suci, dkk. Metode Penelitian Kuantitatif, Jambi: PT. Sonpedia Publishing Indonesia, 2023.');
});

import {buildLink7LocalFallback} from '../src/journalConverter/utils/link7LocalFallback';
test('V14 integration applies same structure to Gemini and local output, retains source note and metadata',async()=>{
 const raw=['BAB I PENDAHULUAN','Penelitian ini membahas pelayanan dan kepuasan konsumen pada layanan televisi kabel.','B. Rumusan Masalah','Apakah Harga Berpengaruh Terhadap Kepuasan Konsumen?','Apakah Promosi Berpengaruh Terhadap Kepuasan Konsumen?','C. Tujuan Penelitian','Untuk Menganalisis Pengaruh Harga Terhadap Kepuasan Konsumen.','Untuk Menganalisis Pengaruh Promosi Terhadap Kepuasan Konsumen.','BAB III METODE PENELITIAN','Rancangan Penelitian','Penelitian ini menggunakan pendekatan kuantitatif dengan analisis regresi linier berganda.','Sampel','Data penelitian diperoleh dari 92 responden melalui kuesioner dan dokumentasi.','BAB IV HASIL PENELITIAN','Hasil penelitian menunjukkan harga tidak berpengaruh signifikan terhadap kepuasan konsumen.','PEMBAHASAN','Pengaruh Harga Terhadap Kepuasan Konsumen','Menurut teori pemasaran, harga adalah salah satu faktor dalam keputusan pembelian konsumen.[^1]','Hasil penelitian menunjukkan bahwa promosi berkaitan dengan kepuasan konsumen dalam penelitian ini.','BAB V PENUTUP','Harga tidak berpengaruh signifikan sedangkan promosi berpengaruh terhadap kepuasan konsumen.','DAFTAR PUSTAKA','Sari. Teori Pemasaran. Jakarta: Penerbit Nusantara, 2021.'].join('\n\n');
 const input={rawText:raw,metadata:{judul:'Pengaruh Harga dan Promosi',nama:'Penulis',prodi:'EKONOMI SYARIAH',email:''},footnoteStyle:'custom_footnote' as const,sourceFootnotes:{'1':'Sari, Teori Pemasaran (Jakarta: Penerbit Nusantara, 2021), 12.'}};
 const a=await buildLink7LocalFallback(input,{academicQuality:true,allowMissingEnglish:true});
 const b=await buildLink7LocalFallback(input,{academicQuality:true,allowMissingEnglish:true,geminiPlan:async candidates=>({ids:[candidates[0].id]})});
 for(const {article} of [a,b]){
  assert.equal(article.metadata.prodi,'Ekonomi Syariah');
  assert.doesNotMatch(article.pendahuluan,/\?/);
  assert.match(article.pendahuluan,/Penelitian ini bertujuan untuk/);
  assert.doesNotMatch(article.metode,/^Sampel$/m);
  assert.match(article.metode,/92 responden/);
  assert.match(article.pembahasan,/^1\. Pengaruh Harga Terhadap Kepuasan Konsumen$/m);
  assert.equal(article.footnotes.length,1);
  assert.match(article.footnotes[0].text,/2021\), 12/);
  assert.equal(article.daftarPustaka.length,1);
 }
 assert.equal(b.article.selectedModel,'local-hybrid-gemini-oregon');
});

test('V14 identical values with different analytical meaning remain separate',()=>{
 const t=encodeSourceTable([[{text:'Data',span:1}]]);
 const a={pendahuluan:'',metode:'',hasil:['Tabel 4.1','Kelompok A',t,'Tabel 4.2','Kelompok B',t].join('\n\n'),pembahasan:'',kesimpulan:''} as any;
 assert.equal(normalizeArticleTables(a).duplicates,0);assert.equal((a.hasil.match(/\[\[ZAIN_TABLE\]\]/g)||[]).length,2);
 assert.equal(formatProgramName('TADRIS IPA'),'Tadris IPA');assert.equal(formatProgramName('ILMU AL-QURAN DAN TAFSIR'),'Ilmu Al-Quran dan Tafsir');
});

test('latest approved format: do not repeat objectives already stated in abstract',()=>{
 const a='Penelitian ini bertujuan untuk mengetahui pengaruh harga dan promosi terhadap kepuasan konsumen.';
 const p=['Apakah Harga Berpengaruh Terhadap Kepuasan Konsumen?','Apakah Promosi Berpengaruh Terhadap Kepuasan Konsumen?','Untuk Mengetahui Pengaruh Harga Terhadap Kepuasan Konsumen.','Untuk Mengetahui Pengaruh Promosi Terhadap Kepuasan Konsumen.','Perbedaan hasil penelitian menunjukkan adanya research gap.'].join('\n\n');
 const result=narrativeObjectives(p,undefined,a);
 assert.equal(result.text,'Perbedaan hasil penelitian menunjukkan adanya research gap.');
});
import {recoverCoverage} from '../src/journalConverter/utils/academicQuality';
test('latest approved format preserves each research gap and source advice heading',()=>{
 const b=(text:string,sourceIndex:number,advice=false)=>({text,sourceIndex,chapter:1,advice});
 const intro=[b('Penelitian sebelumnya menjelaskan pengaruh variabel pertama pada objek yang berbeda dalam penelitian.',0),b('Perbedaan hasil penelitian mengenai variabel pertama menjadi research gap dalam penelitian ini.',1),b('Perbedaan hasil penelitian mengenai variabel kedua menjadi research gap yang perlu diteliti.',2)];
 assert.deepEqual(recoverCoverage(intro,[intro[0]],'pendahuluan').map(x=>x.sourceIndex),[0,1,2]);
 const end=[b('Hasil penelitian menunjukkan bahwa variabel independen memengaruhi variabel dependen secara signifikan.',0),b('SARAN',1,true),b('Peneliti selanjutnya diharapkan menggunakan jumlah responden yang berbeda sesuai kondisi penelitian.',2,true)];
 assert.deepEqual(recoverCoverage(end,[end[0]],'kesimpulan').map(x=>x.sourceIndex),[0,1,2]);
});
test('latest format keeps genuinely repeated same-purpose table eligible for safe merge',()=>{
 const t=encodeSourceTable([[{text:'Data',span:1}]]);
 const a={pendahuluan:'',metode:'',hasil:['Tabel 4.1','Hasil Uji F',t,'Tabel 4.2','Hasil Uji F',t].join('\n\n'),pembahasan:'',kesimpulan:''} as any;
 assert.equal(normalizeArticleTables(a).duplicates,1);
});
