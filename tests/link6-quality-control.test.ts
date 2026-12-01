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
