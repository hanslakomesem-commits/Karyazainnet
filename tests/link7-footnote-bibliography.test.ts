import test from 'node:test';
import assert from 'node:assert/strict';
import {syncArticleReferences,checkDraftExportReferences} from '../src/journalConverter/utils/referenceSync';
import {bibliographyFromFootnote} from '../src/journalConverter/utils/footnoteBibliography';
const article=(texts:string[],body:string)=>({bibliographyMode:'footnotes',abstract:{abstrakIndo:'',abstrakEnglish:''},pendahuluan:body,metode:'',hasil:'',pembahasan:'',kesimpulan:'',footnotes:texts.map((text,i)=>({id:'source_'+(i+1),number:i+1,text})),daftarPustaka:[]} as any);
test('footnotes only, no dependence on thesis bibliography; dedupe pages, sort, omit unused',()=>{
 const a=article(['Sugiyono, Metode Penelitian (Bandung: Alfabeta, 2019), 25.','Sugiyono, Metode Penelitian (Bandung: Alfabeta, 2019), 90.','Ahmad, Hukum Ekonomi (Jakarta: Penerbit, 2021), 4.','Tidak dipakai, Buku lain (Kota: Penerbit, 2022), 6.'],'Teks[^1] lain[^2] lagi[^3]');
 const r=syncArticleReferences(a,['Referensi skripsi tidak berkaitan.']);
 assert.deepEqual(r.references,['Ahmad. Hukum Ekonomi. Jakarta: Penerbit, 2021.','Sugiyono. Metode Penelitian. Bandung: Alfabeta, 2019.']);
 assert.deepEqual(r.unmatched,[]);
 a.daftarPustaka=r.references;assert.deepEqual(checkDraftExportReferences(a),[]);
 assert.match(a.footnotes[0].text,/25/);
});
test('keep journal range, DOI and original author; do not invent metadata',()=>{
 const a=bibliographyFromFootnote('Sari, “Literasi,” Jurnal Pendidikan, Vol. 2 (2022): 10–25, hlm. 12.');
 assert.match(a.entry,/10–25/);assert.doesNotMatch(a.entry,/hlm/);
 const b=bibliographyFromFootnote('Sari, Buku Pendek, hlm. 12.');
 assert.equal(b.incomplete,true);assert.doesNotMatch(b.entry,/202[0-9]/);
});
test('field source stays only in note; unresolved Ibid is not guessed',()=>{
 const a=article(['Hasil Observasi Di SDN Contoh (6 Juni 2026).','Ibid., 15.'],'Teks[^1] [^2]');
 const r=syncArticleReferences(a,[]);assert.deepEqual(r.references,[]);assert.equal(r.primarySources.length,1);assert.equal(r.unmatched.length,1);
});
test('missing marker remains visible and manual bibliography mismatch detected',()=>{
 const a=article(['Sari, Buku (Bandung: Penerbit, 2021), 12.'],'Teks[^1] [^3]');
 const r=syncArticleReferences(a,[]);assert.match(r.unmatched.join(' '),/Footnote 3/);
 assert.throws(()=>checkDraftExportReferences(a),/sumber asli/);
});
