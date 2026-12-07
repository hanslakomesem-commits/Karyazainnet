import test from 'node:test';
import assert from 'node:assert/strict';
import {compactAbstract,correctAcademicSpelling,dedupeOriginal,recoverCoverage,methodCoverage,journalCompatibility,publicationPlaceholder,isThesisSubheading} from '../src/journalConverter/utils/academicQuality';
import {isFieldSource,syncArticleReferences} from '../src/journalConverter/utils/referenceSync';
import {readFileSync} from 'node:fs';
const b=(text:string,sourceIndex:number,advice=false)=>({text,sourceIndex,chapter:4,advice});
test('V13 01 recommendation respects selected master and PGMI topic',()=>{assert.match(journalCompatibility('Pendidikan Guru Madrasah Ibtidaiyah','iqtishadia','Strategi guru mengatasi kebosanan siswa'),/MUBTADI/);assert.equal(journalCompatibility('PGMI','mubtadi','Strategi guru'),'');});
test('V13 02 abstract retains exact sentences and figures; impossible limit is warning',()=>{
 const source='This study is motivated by the importance of learning in primary schools. This study aims to identify strategies used by teachers. The method uses interviews with 12 students in the school. The results show increased student participation during classroom activities. The school has various rooms and many different kinds of furniture that are used on different days. The conclusion emphasizes the value of classroom engagement.';
 assert.equal(compactAbstract(source,[40,65]).changed,false);
 const r=compactAbstract(source,[40,60]);assert.equal(r.changed,true);assert.match(r.text,/12 students/);assert.doesNotMatch(r.text,/furniture/);
 assert.equal(compactAbstract(source,[10,15]).changed,false);
});
test('V13 03 removes thesis headings but not notes',()=>{assert.equal(isThesisSubheading('C. Tujuan Penelitian','pendahuluan'),true);assert.equal(isThesisSubheading('2. Triangulasi Metode','metode'),true);assert.equal(isThesisSubheading('C. Tujuan Penelitian[^4]','pendahuluan'),false);});
test('V13 04 objectives and 05 method coverage',()=>{
 const obj=[b('C. Tujuan Penelitian',0),b('Untuk mengetahui strategi guru dalam mengatasi kebosanan belajar siswa.',1),b('Untuk mengetahui faktor penghambat pelaksanaan strategi pembelajaran guru.',2)];
 assert.deepEqual(recoverCoverage(obj,[obj[1]],'pendahuluan').map(x=>x.sourceIndex),[1,2]);
 const method=['Penelitian ini menggunakan pendekatan kualitatif deskriptif pada kegiatan pembelajaran siswa.','Penelitian dilakukan di sekolah dasar pada lokasi penelitian yang telah ditentukan.','Sumber data terdiri atas kepala sekolah, guru dan siswa kelas tiga.','Data dikumpulkan melalui wawancara, observasi dan dokumentasi kegiatan pembelajaran.','Analisis data dilakukan melalui reduksi data, penyajian dan penarikan kesimpulan.','Keabsahan data diperiksa menggunakan triangulasi sumber pada temuan penelitian.'].map((x,i)=>b(x,i));
 assert.equal(methodCoverage(recoverCoverage(method,[method[0]],'metode').map(x=>x.text).join(' ')).length,6);
});
test('V13 06 topic grouping and 07 dependent theory',()=>{
 const pool=[b('1. Strategi guru mengatasi kebosanan belajar',0),b('Menurut teori pembelajaran, media menarik membantu keterlibatan siswa dalam kegiatan belajar.[^1]',1),b('Hal tersebut sangat sejalan dengan hasil penelitian di sekolah dasar mengenai media pembelajaran.',2),b('2. Faktor penghambat pelaksanaan strategi',3),b('Faktor penghambat mencakup ketersediaan komputer dan waktu belajar yang terbatas.',4)];
 const r=recoverCoverage(pool,[pool[2]],'pembahasan');assert.deepEqual(r.map(x=>x.sourceIndex),[0,1,2,3,4]);
});
test('V13 08 exact duplicate only, 09 field evidence retained',()=>{
 const t='Hasil wawancara menunjukkan bahwa guru memanfaatkan berbagai media pembelajaran untuk menarik perhatian.';
 const items=[b(t,0),b(t,1),b(t+'[^1]',2),b('Guru menggunakan berbagai media pembelajaran untuk meningkatkan keterlibatan di kelas.',3)];
 assert.deepEqual(dedupeOriginal(items).map(x=>x.sourceIndex),[0,2,3]);
 assert.ok(recoverCoverage(items,[items[3]],'hasil').some(x=>x.sourceIndex===0||x.sourceIndex===2));
});
test('V13 10 bibliography uses DOI and 11 primary source stays in native note',()=>{
 const notes=[{id:'source_1',number:1,text:'Erwinda Rahim Tanjung, Meyniar Albina, Penelitian Deskriptif dalam Pendidikan, 2025. https://doi.org/10.59841/blaze.v3i3.2972',sectionId:'pendahuluan'},{id:'source_2',number:2,text:'Moh. Ridwan Abdillah, Pra wawancara dengan guru kelas 3, 29 Mei 2025',sectionId:'pendahuluan'},{id:'source_3',number:3,text:'Hasil Observasi Di SDN Bettet 1 Pamekasan (6 Juni 2026).',sectionId:'pendahuluan'}];
 const refs=['Tanjung, Erwinda Rahim, dan Meyniar Albina. Penelitian Deskriptif dalam Pendidikan. 2025. https://doi.org/10.59841/blaze.v3i3.2972','Referensi lain. Buku Lain. 2022.'];
 const article={abstract:{abstrakIndo:'',abstrakEnglish:''},pendahuluan:'Teks[^1] bukti[^2] data[^3]',metode:'',hasil:'',pembahasan:'',kesimpulan:'',footnotes:notes} as any;
 const synced=syncArticleReferences(article,refs);assert.deepEqual(synced.references,[refs[0]]);assert.equal(synced.primarySources.length,2);assert.deepEqual(synced.unmatched,[]);assert.equal(isFieldSource({...notes[1],id:'manual'}),false);
});
test('V13 12 restricted spelling; protected data intact',()=>{assert.equal(correctAcademicSpelling('Penelitian kualitataif ini membahas stratei guru.').text,'Penelitian kualitatif ini membahas strategi guru.');for(const t of ['stratei guru[^4]','stratei 12 siswa','“stratei guru”','Hasil wawancara tentang stratei'])assert.equal(correctAcademicSpelling(t).text,t);assert.equal(correctAcademicSpelling('stratei',true).text,'stratei');});
test('V13 13 findings and recommendations retained',()=>{const p=[b('Strategi pembelajaran afektif digunakan guru dalam kegiatan pembelajaran yang bervariasi.',0),b('Guru diharapkan meningkatkan kreativitas dalam melaksanakan kegiatan pembelajaran yang menyenangkan.',1,true)];assert.equal(recoverCoverage(p,[p[0]],'kesimpulan').length,2);});
test('V13 14 metadata placeholders only, 15 actual render for Word and ZIP',()=>{
 for(const t of ['10.1905/iqtishadia.v6i1.xxxx','Vol.X No.Y Month Year','Vol. 10 No. 2 December 2024'])assert.equal(publicationPlaceholder(t,'footer','iqtishadia'),true);
 assert.equal(publicationPlaceholder('10.1905/iqtishadia.v6i1.1234','front','iqtishadia'),false);
 assert.equal(publicationPlaceholder('Vol. 10 No. 2 December 2024','front','iqtishadia'),false);
 const app=readFileSync(new URL('../src/journalConverter/App.tsx',import.meta.url),'utf8');assert.match(app,/measure: async candidate/);assert.match(app,/PDFDocument\.load\(await pdf\.arrayBuffer\(\)\)/);assert.match(app,/getArticleWord\(candidate\)/);assert.match(app,/geminiPlan:/);assert.match(app,/geminiTranslate:/);
});

import {buildExtractiveArticle,assertArticleFromSource} from '../src/journalConverter/utils/extractiveArticle';
test('V13 integration: source-only article retains both objectives, method categories, native evidence and recommendation',()=>{
 const a='Penelitian ini mengkaji strategi guru untuk mengatasi kebosanan siswa pada kegiatan pembelajaran di sekolah.';
 const theory='Menurut teori pembelajaran, media yang sesuai dengan karakter siswa dapat mendukung keterlibatan selama pembelajaran.[^1]';
 const observation='Hasil observasi menunjukkan guru menggunakan media pembelajaran yang sesuai untuk meningkatkan perhatian siswa.[^2]';
 const analysis='Hal tersebut sangat sejalan dengan hasil penelitian mengenai penerapan strategi guru di sekolah dasar.';
 const raw=['BAB I PENDAHULUAN',a,'C. Tujuan Penelitian','Untuk mengetahui strategi guru dalam mengatasi kebosanan belajar siswa.','Untuk mengetahui faktor penghambat pelaksanaan strategi pembelajaran guru.','BAB III METODE PENELITIAN','Penelitian ini menggunakan pendekatan kualitatif deskriptif untuk mengkaji kegiatan belajar siswa.','B. Lokasi Penelitian','Penelitian dilakukan di sekolah dasar pada lokasi penelitian yang telah ditentukan.','Sumber data terdiri atas kepala sekolah, guru dan siswa kelas tiga.','Data dikumpulkan melalui wawancara, observasi dan dokumentasi kegiatan pembelajaran.','Analisis data dilakukan melalui reduksi data, penyajian data dan penarikan kesimpulan.','Keabsahan data diperiksa menggunakan triangulasi sumber pada temuan penelitian.','2. Triangulasi Metode','BAB IV HASIL PENELITIAN',observation,'Faktor penghambat mencakup keterbatasan komputer dan waktu belajar yang tersedia.','PEMBAHASAN',theory,analysis,'BAB V PENUTUP','Strategi pembelajaran yang bervariasi diterapkan guru dalam kegiatan pembelajaran di kelas.','SARAN','Guru diharapkan meningkatkan kreativitas dalam merancang pembelajaran yang menarik dan menyenangkan.','DAFTAR PUSTAKA','Sari. Media Pembelajaran. Bandung: Penerbit Nusantara, 2021.'].join('\n\n');
 const sourceFootnotes={'1':'Sari, Media Pembelajaran (Bandung: Penerbit Nusantara, 2021), 12.','2':'Hasil Observasi Di SDN Contoh (6 Juni 2026).'};
 const {article}=buildExtractiveArticle({rawText:raw,metadata:{judul:'Strategi Guru',nama:'Penulis',prodi:'PGMI',email:''},footnoteStyle:'custom_footnote',targetLengthPages:8,sourceFootnotes},{academicQuality:true});
 assert.match(article.pendahuluan,/Untuk mengetahui faktor penghambat/);assert.doesNotMatch(article.pendahuluan,/C\. Tujuan Penelitian/);
 assert.equal(methodCoverage(article.metode).length,6);assert.doesNotMatch(article.metode,/2\. Triangulasi Metode/);
 assert.match(article.hasil,/Hasil observasi/);assert.match(article.pembahasan,/Menurut teori pembelajaran/);assert.match(article.kesimpulan,/Guru diharapkan/);
 assert.ok(article.footnotes.some(n=>n.text.includes('Hasil Observasi')));assert.equal(article.daftarPustaka.length,1);
 assert.doesNotThrow(()=>assertArticleFromSource(article,raw,sourceFootnotes));
});


import {isTocEntry} from '../src/journalConverter/utils/extractiveArticle';
import {academicAudit} from '../src/journalConverter/utils/academicQuality';
test('V16 skips plain TOC chapter entries and maps four-chapter normative thesis by explicit role',()=>{
 const intro='Penelitian ini berangkat dari persoalan independensi lembaga negara dalam pelaksanaan kewenangan menurut hukum yang berlaku.';
 const method='Penelitian ini menggunakan penelitian hukum normatif dengan pendekatan perundang-undangan dan konseptual. Bahan hukum primer dan sekunder dikumpulkan melalui studi kepustakaan dan dianalisis secara deduktif.';
 const result='Berdasarkan ketentuan undang-undang yang dikaji, kedudukan lembaga negara memiliki jaminan independensi dalam pelaksanaan tugas dan wewenangnya.';
 const discussion='Analisis yuridis terhadap ketentuan tersebut menunjukkan bahwa mekanisme pengawasan perlu dibedakan dari intervensi terhadap substansi keputusan.';
 const conclusion='Berdasarkan hasil penelitian dapat disimpulkan bahwa independensi lembaga perlu dipertahankan melalui jaminan kelembagaan yang sesuai dengan hukum.';
 const raw=['DAFTAR ISI','BAB I PENDAHULUAN','A. Latar Belakang Masalah 1','BAB II METODE PENELITIAN','BAB III HASIL PENELITIAN','A. Kedudukan lembaga dalam sistem hukum negara dan pengaruh perubahan peraturan terhadap independensi kelembagaan dalam pelaksanaan tugas dan wewenang sesuai hukum yang berlaku 43','BAB IV PENUTUP','Kesimpulan 70','BAB I PENDAHULUAN',intro,'BAB II METODE PENELITIAN',method,'BAB III HASIL PENELITIAN',result,'PEMBAHASAN',discussion,'BAB IV PENUTUP',conclusion,'DAFTAR PUSTAKA'].join('\n\n');
 const {article}=buildExtractiveArticle({rawText:raw,metadata:{judul:'Kajian Hukum',nama:'Penulis Contoh',prodi:'Hukum Tata Negara',email:''},footnoteStyle:'custom_footnote',targetLengthPages:16,sourceFootnotes:{}},{academicQuality:true});
 assert.match(article.pendahuluan,/persoalan independensi/);assert.match(article.metode,/hukum normatif/);assert.match(article.hasil,/jaminan independensi/);assert.match(article.pembahasan,/Analisis yuridis/);assert.match(article.kesimpulan,/dapat disimpulkan/);
 assert.doesNotMatch([article.pendahuluan,article.metode,article.hasil,article.pembahasan,article.kesimpulan].join(' '),/Kesimpulan 70|wewenang sesuai hukum yang berlaku 43/);
 assert.deepEqual(methodCoverage(method),['pendekatan','bahanHukum','pengumpulan','analisis']);
 assert.doesNotMatch(academicAudit(article,method,result,conclusion).join(' '),/lokasi|informan|keabsahan/);
 assert.equal(isTocEntry('Kesimpulan 70'),true);assert.equal(isTocEntry('A. Ketentuan Pasal 3'),false);assert.equal(isTocEntry('Penelitian melibatkan 70'),false);
});
test('V16 embedded method subsection is routed out of introduction',()=>{
 const raw=['BAB I PENDAHULUAN','Penelitian ini membahas persoalan hukum dalam pelaksanaan kewenangan lembaga negara berdasarkan peraturan yang berlaku.','B. Metode Penelitian','Penelitian hukum normatif ini menggunakan bahan hukum primer dan sekunder yang diperoleh melalui studi kepustakaan.','C. Tujuan Penelitian','Untuk mengetahui kedudukan lembaga negara dalam sistem ketatanegaraan Indonesia.','BAB II KAJIAN TEORI','Konsep negara hukum merupakan landasan bagi pembatasan kewenangan lembaga negara.','BAB III HASIL PENELITIAN','Hasil penelitian menunjukkan bahwa lembaga memiliki kewenangan sesuai dengan peraturan yang mengatur tugasnya.','PEMBAHASAN','Analisis terhadap kewenangan tersebut menunjukkan pentingnya pembatasan kekuasaan dalam sistem hukum negara.','BAB IV PENUTUP','Penelitian ini menyimpulkan bahwa pembatasan kewenangan diperlukan untuk menjamin independensi lembaga.'].join('\n\n');
 const {article}=buildExtractiveArticle({rawText:raw,metadata:{judul:'Kajian Hukum',nama:'Penulis Contoh',prodi:'Hukum Tata Negara',email:''},footnoteStyle:'custom_footnote',targetLengthPages:16},{academicQuality:true});
 assert.match(article.metode,/bahan hukum primer/);assert.doesNotMatch(article.pendahuluan,/studi kepustakaan/);assert.match(article.pendahuluan,/Untuk mengetahui/);assert.ok(article.kesimpulan);
});
