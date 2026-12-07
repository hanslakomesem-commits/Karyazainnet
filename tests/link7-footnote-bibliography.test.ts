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

test('preserve author initials, remove double periods, keep legal titles and journal ranges',()=>{
 const a=bibliographyFromFootnote('Dahlström, C., Lapuente, V., “Merit,” Journal of Public Administration, 19, no. 1 (2021): 39–46, hlm. 42.');
 assert.match(a.entry,/Dahlström, C\., Lapuente, V\./);assert.match(a.entry,/39–46/);assert.doesNotMatch(a.entry,/hlm/);
 const b=bibliographyFromFootnote('Young, M., The Rise of Meritocracy (London: Thames, 1958), 15.');
 assert.match(b.entry,/Young, M\./);
 const r=syncArticleReferences(article(['Undang-Undang Nomor 5 Tahun 2014','Undang-Undang Republik Indonesia Nomor 5 Tahun 2014 tentang Aparatur Sipil Negara, Pasal 1.'],'[^1] [^2]'),[]);
 assert.equal(r.references.length,1);assert.match(r.references[0],/tentang Aparatur Sipil Negara/);assert.doesNotMatch(r.references[0],/Pasal 1/);assert.deepEqual(r.unmatched,[]);
});
import {summarizeArticleWarnings} from '../src/journalConverter/utils/publicCopy';
test('public summary hides routine diagnostics, groups duplicate footnotes and retains academic warnings',()=>{
 const ref='Footnote 6: data publikasi pada catatan kaki belum lengkap; entri dibuat dari data yang tersedia.';
 const r=summarizeArticleWarnings([[ref,'Penyusunan cadangan: HTTP 503','Abstrak asli tidak ditemukan.','Abstrak Indonesia dipulihkan dari bagian awal naskah asli.'],[ref,'Footnote 7: data publikasi pada catatan kaki belum lengkap; entri dibuat dari data yang tersedia.','Bagian sumber belum lengkap: metode.']]);
 assert.deepEqual(r.referenceNumbers,[6,7]);assert.equal(r.admin.filter(x=>x===ref).length,1);assert.equal(r.publicNotes.length,2);assert.match(r.publicNotes.join(' '),/metode/);assert.doesNotMatch(r.publicNotes.join(' '),/503|dipulihkan|tidak ditemukan/);
});


import {expandAttestedBookNotes} from '../src/journalConverter/utils/footnoteBibliography';
test('V16 book page without comma and semicolon publisher separator are recognized',()=>{
 const a=bibliographyFromFootnote('Penulis Contoh, Hukum Negara (Jakarta; Penerbit Contoh, 2020) 21-31');
 assert.equal(a.entry,'Penulis Contoh. Hukum Negara. Jakarta: Penerbit Contoh, 2020.');
 assert.equal(a.incomplete,false);
});
test('V16 exact title and surname sequence recover shortened multiauthor book only from original note',()=>{
 const full='Ahmad Sari, Budi Dewi, and Farkhan, “Metodologi Riset Hukum”, (Wetan: Oase Pustaka, 2020) 182';
 const short='Sari, Dewi, and Farkhan, Metodologi Riset Hukum.';
 const notes=expandAttestedBookNotes(['1','2'],{'1':full,'2':short});
 assert.match(notes['2'],/Oase Pustaka, 2020/);
 const r=syncArticleReferences(article([full,short],'Teks[^1] dan[^2]'),[]);
 assert.equal(r.references.length,1);assert.doesNotMatch(r.references[0],/182/);
 const ambiguous=expandAttestedBookNotes(['1','2','3'],{'1':full,'2':full.replace('2020','2021'),'3':short});assert.equal(ambiguous['3'],short);
});

test('journal identity ignores separator before attested range and bare single locators',()=>{
 const x='Penulis Contoh, “Politik Hukum Lembaga Negara,” Jurnal Hukum Progresif 8.1 (2020) 15–27.';
 const y='Penulis Contoh, “Politik Hukum Lembaga Negara”, Jurnal Hukum Progresif, 8.1 (2020), 15–27.';
 const r=syncArticleReferences(article([x,y],'[^1] [^2]'),[]);
 assert.equal(r.references.length,1);assert.match(r.references[0],/15–27/);
 for(const suffix of [' 80',', 80',': 80',' 2859']){
  const p=bibliographyFromFootnote('Penulis Contoh, “Kajian Hukum,” Jurnal Hukum 3.1 (2022)'+suffix);
  assert.doesNotMatch(p.entry,/\b(?:80|2859)\b/);
  assert.match(p.entry,/2022/);
 }
 const p=bibliographyFromFootnote('Penulis Contoh, “Kajian Hukum,” Jurnal Hukum 3.1 (2022), Article 80');
 assert.match(p.entry,/Article 80/);
});
test('thesis and shortened book citation locators do not become bibliography pages',()=>{
 const a=bibliographyFromFootnote('Penulis Contoh, Hukum Negara (Jakarta, 2020) 21-31');
 assert.doesNotMatch(a.entry,/21-31/);
 const b=bibliographyFromFootnote('Penulis Contoh, Kajian Hukum (Skripsi, Universitas Contoh, 2021) 45');
 assert.doesNotMatch(b.entry,/\b45\b/);
 const c=bibliographyFromFootnote('Putusan Mahkamah Konstitusi Nomor 70/PUU-XVII/2019.');
 assert.match(c.entry,/70\/PUU-XVII\/2019/);
});
