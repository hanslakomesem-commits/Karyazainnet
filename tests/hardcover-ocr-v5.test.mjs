import test from 'node:test';
import assert from 'node:assert/strict';
import {translitVariants,chooseVisualVariant,allowedTitleCorrection,parseStudentNumber,orderedSubsequence,abortIfNeeded} from '../public/hardcover-link2/ocr-quality.js';
import {decideQO,applyVisualWords} from '../public/hardcover-link2/ocr-typography.js';
import {categorize} from '../public/hardcover-link2/classifier.js';
import {titleFromZone,nimFromZone,mergeZones} from '../public/hardcover-link2/ocr-zones.js';
test('transliteration groups preserve case and existing marks',()=>{assert.ok(translitVariants('H').includes('Ḥ'));assert.ok(translitVariants('a').includes('ā'));assert.equal(allowedTitleCorrection('ḥ','h'),false);assert.equal(allowedTitleCorrection('h','ḥ'),true);assert.equal(allowedTitleCorrection('O','0'),false);});
test('visual score requires separation and absolute quality',()=>{assert.equal(chooseVisualVariant('a',{a:.22,ā:.05}),'ā');assert.equal(chooseVisualVariant('a',{a:.12,ā:.10}),'a');});
test('lowercase q/o',()=>assert.equal(decideQO('o',.04,.16),'q'));
test('transliteration and exact newline preserved',()=>{const got=applyVisualWords('Hadis\nal-Quran',[{original:'Hadis',corrected:'Ḥadis'},{original:'al-Quran',corrected:'al-Qurān'}],{italic:true});assert.equal(got.text,'Ḥadis\nal-Qurān');});
test('NIM refuses partial or letter contaminated values',()=>{assert.equal(parseStudentNumber(['NIM: 22383051O78']).value,'');assert.equal(nimFromZone('NPM: 22383051078'),'22383051078');assert.equal(parseStudentNumber(['NIM','٢٢٣٨٣٠٥١٠٧٨']).value,'22383051078');});
test('short title tail retained',()=>assert.equal(titleFromZone('PENDIDIKAN ISLAM\nUIN)\nSKRIPSI'),'PENDIDIKAN ISLAM\nUIN)'));
test('title may start with university and campus is taken from footer',()=>{const got=categorize(['UNIVERSITAS DALAM PERSPEKTIF','ISLAM','SKRIPSI','Oleh:','AGUS','NIM: 22383051078','PROGRAM STUDI PAI','UNIVERSITAS ISLAM NEGERI MADURA','2026']);assert.equal(got.judul,'UNIVERSITAS DALAM PERSPEKTIF\nISLAM');assert.equal(got.universitas,'UNIVERSITAS ISLAM NEGERI MADURA');});
test('ordered title containment rejects reordered words',()=>assert.equal(orderedSubsequence(['A','B'],['B','A','C']),false));
test('abort signal stops new stages',()=>{const ac=new AbortController();ac.abort();assert.throws(()=>abortIfNeeded(ac.signal));});

test('unique split-word match retains original visual line breaks',()=>{const got=applyVisualWords('AL-QURAN\nḤadis',[{original:'AL-',italic:false},{original:'QURAN',corrected:'QURĀN',italic:true},{original:'Ḥadis'}],{italic:true});assert.equal(got.text,'AL-QURĀN\nḤadis');assert.equal(got.segments.some(s=>s.italic&&s.text==='QURĀN'),true);});
test('separate month/year and English BY label',()=>{const got=categorize(['ENGLISH TITLE','THESIS','BY: ALI','NIM: 22383051078','STUDY PROGRAM OF ENGLISH','STATE UNIVERSITY','MAY','2026']);assert.equal(got.nama,'ALI');assert.equal(got.bulan_tahun,'MAY 2026');});
test('NIM label is not matched within ordinary words',()=>assert.equal(parseStudentNumber(['NIMBUS clouds']).ambiguous,false));
