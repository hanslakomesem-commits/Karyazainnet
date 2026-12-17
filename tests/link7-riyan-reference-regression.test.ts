import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {bibliographyFromFootnote,splitAttestedCitations,resolveBibliographyBook,rebuildFootnoteBibliography} from '../src/journalConverter/utils/footnoteBibliography.ts';
import {removableArticleHeading} from '../src/journalConverter/utils/academicV14.ts';
import {interviewLead,articleIntegrityWarnings} from '../src/journalConverter/utils/documentReconstruction.ts';

test('compound fatwa references are separated and deduplicated by attested number',()=>{
 const raw='DSN-MUI, Fatwa No. 47/DSN-MUI/II/2005; Fatwa No. 48/DSN-MUI/II/2005.';
 const parts=splitAttestedCitations(raw);
 assert.equal(parts.length,2);
 const a=bibliographyFromFootnote(parts[1]);
 const b=bibliographyFromFootnote('DSN-MUI, Fatwa Nomor 48/DSN-MUI/II/2005 tentang Penjadwalan Kembali Tagihan Murabahah.');
 assert.equal(a.key,b.key);
 assert.match(b.entry,/Penjadwalan Kembali/);
 const notes=[raw,'DSN-MUI, Fatwa Nomor 48/DSN-MUI/II/2005 tentang Penjadwalan Kembali Tagihan Murabahah.'];
 const article={abstract:{abstrakIndo:'',abstrakEnglish:''},pendahuluan:'',metode:'',hasil:'Temuan [^1] dan [^2].',pembahasan:'',kesimpulan:'',footnotes:notes.map((text,i)=>({number:i+1,id:'source_'+(i+1),text}))} as any;
 const built=rebuildFootnoteBibliography(article,()=>false);
 assert.equal(built.references.length,2);
 assert.ok(built.references.some(x=>x.includes('Penjadwalan Kembali')));
 assert.equal(article.footnotes[0].text,raw);
});
test('only uniquely attested shortened books are expanded; locators stay out of bibliography',()=>{
 const full='Amin Hasan, Metode Penelitian Hukum (Jakarta: Penerbit Contoh, 2020), 17.';
 const short='Amin Hasan, Metode Penelitian Hukum, . 21–22.';
 assert.equal(resolveBibliographyBook(short,[full]),full);
 assert.equal(bibliographyFromFootnote(full).entry,'Amin Hasan. Metode Penelitian Hukum. Jakarta: Penerbit Contoh, 2020.');
 const unknown=bibliographyFromFootnote(short);
 assert.equal(unknown.entry,'Amin Hasan. Metode Penelitian Hukum.');
 assert.equal(unknown.incomplete,true);
 assert.notEqual(resolveBibliographyBook(short,[full,full.replace('2020','2021')]),full);
 assert.equal(bibliographyFromFootnote('Ibid., 17.').entry,'');
});
test('do not split a semicolon inside publication metadata or quoted titles',()=>{
 const note='Amin Hasan, “Judul; Bagian Kedua” (Jakarta; Penerbit Contoh, 2020), 12.';
 assert.deepEqual(splitAttestedCitations(note),[note]);
});
test('detect detached method heading, interview lead, and missing tables',()=>{
 assert.equal(removableArticleHeading('F. Pengecekan Analisis Data','metode'),true);
 assert.equal(interviewLead('Kepala Cabang menjawab:'),true);
 const warnings=articleIntegrityWarnings({pendahuluan:'',metode:'',hasil:'Berdasarkan Tabel 4.1, data diuraikan dalam Lampiran 9.',pembahasan:'',kesimpulan:'',daftarPustaka:['Sumber.']} as any);
 assert.ok(warnings.some(x=>x.includes('4.1')));
 assert.ok(warnings.some(x=>x.includes('Bab/Lampiran')));
});

import {recoverCoverage,topicHeading,methodCoverage} from '../src/journalConverter/utils/academicQuality.ts';
test('empirical family-law topics and methods are recognized without treating prose as headings',()=>{
 for(const title of ['1. Praktik Sosial Tradisi Ganjuran dalam Masyarakat Desa Bakalrejo','2. Makna Simbolik Tradisi Ganjuran dalam Masyarakat Desa Bakalrejo','3. Kedudukan Tradisi Ganjuran dalam Perspektif Antropologi Hukum Islam'])assert.equal(topicHeading(title),true);
 assert.equal(topicHeading('Makna simbolik hantaran mencerminkan harapan masyarakat.'),false);
 assert.ok(methodCoverage('Penelitian hukum empiris dengan pendekatan yuridis sosiologis.').includes('pendekatan'));
 assert.equal(interviewLead('Menurut informan:'),true);
 assert.equal(interviewLead('Pelaku tradisi menyampaikan:'),true);
});
test('selection recovers all original focus groups and paired interview evidence, in source order',()=>{
 const raw=['1. Praktik Sosial Tradisi Ganjuran dalam Masyarakat Desa Bakalrejo','Keluarga perempuan datang ke rumah calon mempelai laki-laki untuk menyampaikan pinangan.','Informan menjelaskan:','“Setelah pinangan diterima, keluarga menentukan hari akad nikah melalui musyawarah.”[^1]','2. Makna Simbolik Tradisi Ganjuran dalam Masyarakat Desa Bakalrejo','Hantaran mengandung harapan kedua keluarga agar rumah tangga pasangan tetap harmonis.','Menurut informan:','“Hantaran adalah simbol harapan dan doa bagi kedua calon pengantin.”[^2]','3. Kedudukan Tradisi Ganjuran dalam Perspektif Antropologi Hukum Islam','Adat tersebut dapat diterima selama tidak bertentangan dengan syariat dan tidak menimbulkan kemudaratan.','Informan menjawab:'];
 const pool=raw.map((text,sourceIndex)=>({text,sourceIndex,chapter:4}));
 const result=recoverCoverage(pool,[pool[3],pool[6],pool[10]],'hasil');
 for(const i of [0,2,3,4,6,7,8,9])assert.ok(result.some(b=>b.sourceIndex===i),'missing '+i);
 assert.ok(!result.some(b=>b.sourceIndex===10));
 assert.deepEqual(result.map(b=>b.sourceIndex),result.map(b=>b.sourceIndex).sort((a,b)=>a-b));
 assert.ok(result.every(b=>pool[b.sourceIndex]===b));
});
test('production extractive mode performs bounded presentation cleanup and keeps native note verification',()=>{
 const code=readFileSync('src/journalConverter/utils/link7LocalFallback.ts','utf8');
 assert.ok(code.includes('if(options.academicQuality&&options.simpleExtractive)'));
 assert.ok(code.includes('narrativeObjectives(a.pendahuluan'));
 assert.ok(code.includes('validateLocalMarkers(body,article.footnotes)'));
});
