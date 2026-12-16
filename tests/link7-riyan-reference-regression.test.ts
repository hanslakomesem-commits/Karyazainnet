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
