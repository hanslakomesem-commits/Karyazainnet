import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveLink6Notes,normalizeChapterHeading,bibliographyHeading,bibliographyEnd,validateTidyResponse,assertSameNotes} from '../src/lib/link6Quality';
test('Ibid uses original order, including nonsequential IDs',()=>{const n=resolveLink6Notes([{footnoteIds:['10','2','7']}],new Map([['10','A, Buku (Jakarta: P, 2022), 4.'],['2','Ibid.225.'],['7','Ibid,113.']]));assert.equal(n.get('2')?.text,'A, Buku (Jakarta: P, 2022), 225.');assert.equal(n.get('7')?.text,'A, Buku (Jakarta: P, 2022), 113.');});
test('ambiguous abbreviated notes not guessed',()=>{assert.equal(resolveLink6Notes([{footnoteIds:['1','2']}],new Map([['1','Ibid.'],['2','A, Op. Cit., 7.']])).size,0);});
test('publication year is not replaced by page number',()=>{assert.equal(resolveLink6Notes([{footnoteIds:['1','2']}],new Map([['1','A, Buku, 2022.'],['2','Ibid., 7.']])).has('2'),false);});
test('joined chapter headings',()=>{assert.equal(normalizeChapterHeading('BAB IVPAPARAN DATA'),'BAB IV PAPARAN DATA');assert.equal(normalizeChapterHeading('BAB IPENDAHULUAN'),'BAB I PENDAHULUAN');});
test('bibliography labels and appendix boundaries',()=>{assert.ok(bibliographyHeading('DAFTAR RUJUKAN'));assert.ok(bibliographyHeading('DAFTAR PUSTAKA'));assert.ok(bibliographyEnd('PERNYATAAN KEASLIAN TULISAN'));assert.ok(!bibliographyEnd('Badan Pusat Statistik Kabupaten Pamekasan'));});
test('reject AI paragraph count mismatch and empty output',()=>{assert.throws(()=>validateTidyResponse(['a','b'],['c']));assert.throws(()=>validateTidyResponse(['a'],['']));assert.deepEqual(validateTidyResponse(['a'],['b']),['b']);});
test('reject missing, reordered, or changed footnotes after template',()=>{assert.throws(()=>assertSameNotes(['a'],[]));assert.throws(()=>assertSameNotes(['a','b'],['b','a']));assert.throws(()=>assertSameNotes(['a'],['b']));assert.doesNotThrow(()=>assertSameNotes(['a  b'],['a b']));});

import {joinBibliographyParts,validateLink6Plan} from '../src/lib/link6Quality';
test('V2 joins unambiguous publisher continuations before sorting',()=>{assert.deepEqual(joinBibliographyParts([{i:2,text:'Sugiyono. Metode Penelitian.'},{i:3,text:'Jakarta: Bumi Aksara, 2022.'},{i:4,text:'Sari. Buku.'}]),[{i:2,indices:[2,3],text:'Sugiyono. Metode Penelitian. Jakarta: Bumi Aksara, 2022.'},{i:4,indices:[4],text:'Sari. Buku.'}]);});
test('V2 rejects changed numerical facts',()=>assert.throws(()=>validateTidyResponse(['Ada 25 siswa.'],['Ada 26 siswa.'])));
test('V2 rejects incomplete article plans',()=>assert.throws(()=>validateLink6Plan({sections:[{id:'intro',items:[1]}]})));
test('V2 permits complete plans',()=>assert.doesNotThrow(()=>validateLink6Plan({sections:['abstract','intro','method','discussion','conclusion','biblio'].map(id=>({id,items:[1]}))})));

test('journal Ibid keeps publication range and exact original locator, flags mismatch',()=>{
 const warnings=new Map<string,string>();
 const n=resolveLink6Notes([{footnoteIds:['58','59']}],new Map([['58','A, Artikel. Journal. Vol.  06, No. 02 (2024): 13331–13344.'],['59','Ibid, 290.']]),warnings);
 assert.equal(n.get('59')?.text,'A, Artikel. Journal. Vol. 06, No. 02 (2024): 13331–13344, hlm. 290.');
 assert.equal(n.get('59')?.baseId,'58');
 assert.ok(warnings.has('59'));
});
test('quoted book locator after an Ibid chain is recognized',()=>{
 const n=resolveLink6Notes([{footnoteIds:['41','42','43']}],new Map([['41','A, Buku (Bandung: P, 2013), 80.”'],['42','Ibid.'],['43','Ibid, 60.']]));
 assert.equal(n.get('43')?.text,'A, Buku (Bandung: P, 2013), 60.');
});
test('journal Ibid chain retains full range',()=>{
 const n=resolveLink6Notes([{footnoteIds:['1','2','3']}],new Map([['1','A, Jurnal (2023): 29–31'],['2','Ibid, 30.'],['3','Ibid, 31.']]));
 assert.equal(n.get('3')?.text,'A, Jurnal (2023): 29–31, hlm. 31.');
});
import {detectStudentNim} from '../src/lib/studentNim';
test('cover ID wins over unrelated acknowledgment ID',()=>{
 const cover='SKRIPSI\nOLEH:\nNAMA PENULIS\nNIM : 23383022043\nPROGRAM STUDI\nSKRIPSI\nOLEH:\nNAMA PENULIS\nNIM : 23383022043';
 assert.equal(detectStudentNim(cover+'\nABSTRAK\nisi\nKATA PENGANTAR\nKepada pemilik NIM 22383021076','Nama Penulis'),'23383022043');
});
test('conflicting covers are not guessed',()=>assert.equal(detectStudentNim('SKRIPSI\nNIM: 123456789\nNIM: 987654321\nABSTRAK\n','Nama Penulis'),''));
test('bare ID only beside exact author and author heading',()=>assert.equal(detectStudentNim('SKRIPSI\nOLEH:\nNAMA PENULIS\n123456789\nPROGRAM STUDI\nKATA PENGANTAR\nNIM 987654321','Nama Penulis'),'123456789'));
test('ignore NIM only found in acknowledgments',()=>assert.equal(detectStudentNim('SKRIPSI\nNAMA PENULIS\nABSTRAK\nKATA PENGANTAR\nNIM 987654321','Nama Penulis'),''));

import {link6ShortCitation,splitLink6NoteLabel,canonicalLink6Note,classifyLink6BodyNote} from '../src/lib/link6Quality';
test('screenshot regression: stray Ibid 83, 86, 87 are detected even with missing spaces',()=>{
 for(const t of ['83 Ibid,.','86 Ibid,64.','87 Ibid,65.','86Ibid,64.','⁸⁷ Ibid,65.','Ibid,.','Ibid.','87. Ibit, 65.','Op. Cit., 11.','Loc. Cit.'])assert.equal(link6ShortCitation(t),true,t);
});
test('real discussion and statistics never match the citation-only pattern',()=>{
 for(const t of ['Ibid digunakan dalam penulisan ilmiah.','86 responden memberikan jawaban.','Berdasarkan hasil uji t diperoleh nilai t-hitung 3,002.','Hasil penelitian ini menunjukkan manfaat aplikasi BYOND by BSI.','2026','3,002'])assert.equal(link6ShortCitation(t),false,t);
});
test('short matching native citations are suppressed as duplicates, unmatched retained for review',()=>{
 const native=new Set(['Ibid.','Ibid,64.'].map(canonicalLink6Note));
 assert.equal(classifyLink6BodyNote('83 Ibid,.',false,native),'duplicate');
 assert.equal(classifyLink6BodyNote('86 Ibid,64.',false,native),'duplicate');
 assert.equal(classifyLink6BodyNote('87 Ibid,65.',false,native),'unplaced');
 assert.equal(classifyLink6BodyNote('87 mahasiswa merasa puas.',false,native),null);
 assert.deepEqual(splitLink6NoteLabel('⁸⁷Ibid,65.'),{label:'87',content:'Ibid,65.'});
});
test('native Ibid with malformed punctuation still resolves in original citation order',()=>{
 const result=resolveLink6Notes([{footnoteIds:['1','2','3']}],new Map([['1','A, Buku (Jakarta: P, 2022), 63.'],['2','Ibid,.'],['3','Ibid,64.']]));
 assert.equal(result.get('2')?.text,'A, Buku (Jakarta: P, 2022), 63.');
 assert.equal(result.get('3')?.text,'A, Buku (Jakarta: P, 2022), 64.');
});
