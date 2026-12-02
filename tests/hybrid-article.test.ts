import test from 'node:test';
import assert from 'node:assert/strict';
import {isProviderFailure,localTidyResult,markedParagraphParts,validateLocalMarkers} from '../src/lib/hybridArticle';
test('only provider quota triggers Link7, never customer quota/auth',()=>{
 assert.equal(isProviderFailure(Object.assign(Error('Gagal Tahap 1: Kuota Gemini API tercapai (429)'),{status:500}),true),true);
 for(const status of [401,402,403])assert.equal(isProviderFailure(Object.assign(Error('Gemini 429'),{status}),true),false);
 assert.equal(isProviderFailure(Object.assign(Error('Pemeriksaan kuota Supabase gagal'),{status:503}),true),false);
 assert.equal(isProviderFailure(Error('Failed to fetch'),true),false);
 assert.equal(isProviderFailure(Object.assign(Error('Layanan Gemini sedang sibuk atau timeout'),{status:500}),true),true);
});
test('Link6 fallback preserves source paragraphs and exposes local provenance',()=>{const p=['Data 2026 sebesar 12%.','Kalimat asli'];const x=localTidyResult('intro',p,'quota');assert.deepEqual(x.paragraphs,p);assert.equal(x.localFallback,true);assert.notEqual(x.paragraphs,p);});
test('native marker position and note validation',()=>{assert.deepEqual(markedParagraphParts('A[^1] B'),[{text:'A'},{note:1},{text:' B'}]);validateLocalMarkers({hasil:'A[^1] B'},[{number:1,sectionId:'hasil',text:'Sumber asli'}]);assert.throws(()=>validateLocalMarkers({hasil:'A[^1] B[^1]'},[{number:1,sectionId:'hasil',text:'Sumber asli'}]));assert.throws(()=>validateLocalMarkers({hasil:'A[^1]'},[]));assert.throws(()=>validateLocalMarkers({hasil:'A'},[{number:1,sectionId:'hasil',text:'Sumber asli'}]));});

import {buildJournalDocx} from '../src/journalConverter/utils/docxExport';
import JSZip from 'jszip';
test('local DOCX contains native footnote at original marker, no literal marker',async()=>{
 const article={id:'local',createdAt:new Date().toISOString(),extractive:true,metadata:{judul:'Judul penelitian',nama:'Mahasiswa',prodi:'PAI',email:''},abstract:{abstrakIndo:'Abstrak asli',abstrakEnglish:'Original abstract',keywordsIndo:['penelitian'],keywordsEnglish:['research']},pendahuluan:'Hasil penelitian asli[^1] menyatakan hal ini.',metode:'Metode asli.',hasil:'Hasil asli.',pembahasan:'Pembahasan asli.',kesimpulan:'Kesimpulan asli.',daftarPustaka:['Penulis. Buku. Kota: Penerbit, 2020.'],footnotes:[{id:'source_1',number:1,sectionId:'pendahuluan',text:'Penulis. Buku. Kota: Penerbit, 2020, 12.'}]};
 const blob=await buildJournalDocx(article);const zip=await JSZip.loadAsync(await blob.arrayBuffer());const xml=await zip.file('word/document.xml')!.async('string');const notes=await zip.file('word/footnotes.xml')!.async('string');
 assert.match(xml,/Hasil penelitian asli<\/w:t>[\s\S]*?<w:footnoteReference[^>]+w:id="1"[\s\S]*?menyatakan hal ini/);
 assert.doesNotMatch(xml,/\[\^1\]/);assert.match(notes,/Penerbit, 2020, 12/);
});

import {bibliographyBlockIndices,fallbackBodyBudget,nextMeasuredBudgetScale} from '../src/lib/articleFallbackGuards';
import {buildExtractiveArticle} from '../src/journalConverter/utils/extractiveArticle';
import {validateAbstractTranslation} from '../src/journalConverter/utils/localAbstractTranslation';
test('Ela: bibliography may use FootnoteText, but only real back matter is protected',()=>{
 const items=['DAFTAR ISI','DAFTAR RUJUKAN','BAB I','BAB IV','BAB V','DAFTAR RUJUKAN','','A. Suprijono. Cooperative Learning.','https://example.org','PERNYATAAN KEASLIAN TULISAN','Lampiran'].map(text=>({text}));
 assert.deepEqual([...bibliographyBlockIndices(items)],[5,6,7,8]);
});
test('budget reserves references and front matter and shrinks on measured overshoot',()=>{
 assert.ok(fallbackBodyBudget(18,500,1300)<fallbackBodyBudget(18,500,200));
 assert.ok(nextMeasuredBudgetScale(1,18,28)<.7);
});
test('abstract must end before acknowledgments, original keywords preserved',()=>{
 const paragraph='Penelitian ini menjelaskan strategi pembelajaran dan hasil penelitian berdasarkan bukti yang tersedia dalam sumber asli dengan lengkap dan jelas.';
 const raw=['ABSTRAK','Kata kunci: strategi guru, kebosanan belajar',paragraph,'KATA PENGANTAR','Ucapan terima kasih kepada semua keluarga dan teman yang telah membantu.', 'BAB I','PENDAHULUAN',paragraph,'BAB III','METODE PENELITIAN',paragraph,'BAB IV','PAPARAN DATA',paragraph,'PEMBAHASAN',paragraph,'BAB V','PENUTUP',paragraph,'DAFTAR RUJUKAN','Penulis. Buku sumber. Kota: Penerbit, 2020.','LAMPIRAN'].join('\n\n');
 const {article}=buildExtractiveArticle({rawText:raw,metadata:{judul:'Judul penelitian',nama:'Penulis',prodi:'PGMI',email:''},footnoteStyle:'custom_footnote'});
 assert.equal(article.abstract.abstrakIndo,paragraph);assert.deepEqual(article.abstract.keywordsIndo,['strategi guru','kebosanan belajar']);assert.ok(!article.abstract.abstrakIndo.includes('terima kasih'));
});
test('translation cannot silently change numerical data or lose keywords',()=>{
 const original={abstrakIndo:'Penelitian mencakup 30 siswa kelas 3.',keywordsIndo:['siswa'],abstrakEnglish:'',keywordsEnglish:[]};
 assert.throws(()=>validateAbstractTranslation(original,{abstractEn:'The study involves 31 third grade students.',keywordsEn:['students']}));
 assert.doesNotThrow(()=>validateAbstractTranslation(original,{abstractEn:'The study involves 30 students in grade 3.',keywordsEn:['students']}));
});

import {cleanLocalAbstract} from '../src/lib/articleFallbackGuards';
test('Ela-style thesis citation is excluded from local abstract, including merged Word paragraphs',()=>{
 const identity='Nama Penulis, 2026. Strategi Guru Dalam Mengatasi Kebosanan Belajar Siswa Kelas 3. Skripsi, Program Studi Pendidikan Guru Madrasah Ibtidaiyah, Fakultas Tarbiyah, Universitas Islam Negeri Madura. Dosen Pembimbing: A. Fawaid, M.Pd.I.';
 const paragraph='Penelitian ini dilatarbelakangi oleh pentingnya strategi guru dalam mengatasi kebosanan belajar siswa kelas 3.';
 const method='Penelitian ini menggunakan pendekatan kualitatif dengan jenis penelitian deskriptif.';
 const keywords='Kata kunci : Strategi Guru, Kebosanan Belajar, Siswa Sekolah Dasar';
 const expected={body:paragraph+'\n\n'+method,keywords:['Strategi Guru','Kebosanan Belajar','Siswa Sekolah Dasar']};
 assert.deepEqual(cleanLocalAbstract([identity,keywords,paragraph,method],'Nama Penulis'),expected);
 assert.deepEqual(cleanLocalAbstract([identity+' '+keywords+' '+paragraph,method],'Nama Penulis'),expected);
 assert.deepEqual(cleanLocalAbstract([identity+' '+paragraph,keywords,method],'Nama Penulis'),expected);
});
test('do not delete research data merely because it mentions a university or year',()=>{
 const paragraph='Penelitian ini dilakukan di Universitas pada 2026 dengan 30 peserta.';
 assert.equal(cleanLocalAbstract([paragraph],'Nama Penulis').body,paragraph);
});

import {cleanThesisResultsHeading,isThesisResultsHeading} from '../src/lib/articleStructureGuard';
test('Ela: remove only the thesis chapter title, preserve actual findings and native footnote markers',()=>{
 const heading='PAPARAN DATA, TEMUAN PENELITIAN DAN PEMBAHASAN';
 const body='Berdasarkan hasil penelitian, siswa kelas 3 mengikuti kegiatan pembelajaran.[^1]';
 assert.ok(isThesisResultsHeading(heading));
 assert.equal(cleanThesisResultsHeading(heading+'\n\n'+body),body);
 assert.equal(cleanThesisResultsHeading('BAB IV\n'+heading+'\n'+body),body);
 assert.equal(cleanThesisResultsHeading(heading+' '+body),body);
 const legitimate='Peneliti menyusun paparan data, temuan penelitian dan pembahasan berdasarkan hasil observasi.';
 assert.equal(cleanThesisResultsHeading(legitimate),legitimate);
 assert.equal(cleanThesisResultsHeading('Paragraf pertama.\n'+heading+'\n'+body),'Paragraf pertama.\n'+body);
});
test('English abstract unavailable: standard Word exports without blank English headings',async()=>{
 const article={id:'local',createdAt:new Date().toISOString(),extractive:true,metadata:{judul:'Judul penelitian',nama:'Mahasiswa',prodi:'PGMI',email:''},abstract:{abstrakIndo:'Abstrak penelitian asli.',abstrakEnglish:'',keywordsIndo:['penelitian'],keywordsEnglish:[]},pendahuluan:'Pendahuluan asli.',metode:'Metode asli.',hasil:'PAPARAN DATA, TEMUAN PENELITIAN DAN PEMBAHASAN\nBerdasarkan hasil penelitian, siswa aktif.[^1]',pembahasan:'Pembahasan asli.',kesimpulan:'Kesimpulan asli.',daftarPustaka:['Penulis. Buku. Kota: Penerbit, 2020.'],footnotes:[{id:'source_1',number:1,sectionId:'hasil',text:'Penulis. Buku. Kota: Penerbit, 2020, 12.'}]};
 const blob=await buildJournalDocx(article);
 const zip=await JSZip.loadAsync(await blob.arrayBuffer());
 const xml=await zip.file('word/document.xml')!.async('string');
 assert.doesNotMatch(xml,/>ABSTRACT<|>Keywords:|PAPARAN DATA, TEMUAN PENELITIAN DAN PEMBAHASAN/);
 assert.match(xml,/Berdasarkan hasil penelitian/);
 assert.match(xml,/w:footnoteReference[^>]+w:id="1"/);
});


import {localAbstractHeading,recoverLocalAbstract,sourceExcerptAbstract} from '../src/lib/articleFallbackGuards';
test('local abstract: spaced heading, bilingual labels, inline text and TOC exclusion',()=>{
 assert.deepEqual(localAbstractHeading('A B S T R A K'),{language:'abstrakIndo',rest:''});
 assert.deepEqual(localAbstractHeading('**ABSTRAK (Bahasa Indonesia)**'),{language:'abstrakIndo',rest:''});
 assert.deepEqual(localAbstractHeading('ABSTRACT (English)'),{language:'abstrakEnglish',rest:''});
 assert.deepEqual(localAbstractHeading('ABSTRAK: Penelitian ini menguji data.'),{language:'abstrakIndo',rest:'Penelitian ini menguji data.'});
 assert.equal(localAbstractHeading('ABSTRAK .......... iv'),null);
 assert.equal(localAbstractHeading('Abstrak penelitian terdahulu'),null);
});
test('local abstract recovery preserves research and stops at acknowledgements',()=>{
 const prose='Tujuan penelitian ini adalah menguji keputusan penggunaan layanan dengan data yang tercatat dalam naskah asli serta membahas hasil pengujian berdasarkan metode penelitian yang digunakan.';
 const raw=['ABSTRAK (Bahasa Indonesia)','Penulis, 2026. Judul penelitian. Skripsi, Program Studi Perbankan Syariah, Fakultas Ekonomi.','Kata Kunci: layanan, keputusan',prose,'KATA PENGANTAR','Ucapan terima kasih kepada keluarga dan teman.','DAFTAR ISI','ABSTRAK ........ iv','BAB I','PENDAHULUAN'].join('\n\n');
 assert.deepEqual(recoverLocalAbstract(raw,'Penulis','abstrakIndo'),{body:prose,keywords:['layanan','keputusan']});
});
test('source excerpt draft is verbatim, excludes cited text, never invents keywords',()=>{
 const intro='Latar belakang penelitian ini membahas layanan yang digunakan oleh masyarakat berdasarkan masalah yang ditemukan di lokasi penelitian.';
 const method='Penelitian ini menggunakan metode kuantitatif dengan instrumen yang telah disiapkan untuk mengumpulkan data dari responden yang sesuai.';
 const result='Berdasarkan hasil penelitian, data yang diperoleh menunjukkan hubungan variabel sesuai pengujian yang telah dilakukan dalam penelitian tersebut.';
 const conclusion='Kesimpulan penelitian ini disusun berdasarkan hasil pengujian dan pembahasan yang telah dijelaskan pada bagian sebelumnya dalam naskah.';
 assert.equal(sourceExcerptAbstract({pendahuluan:intro,metode:method,hasil:result,kesimpulan:conclusion}),[intro,method,result,conclusion].join('\n\n'));
 assert.equal(sourceExcerptAbstract({pendahuluan:intro,metode:method,hasil:result+'[^1]'}),'');
});
