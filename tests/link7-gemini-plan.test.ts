import test from 'node:test';
import assert from 'node:assert/strict';
import {boundedCandidates,planOrLocal,validateGeminiPlan,type PlanningCandidate} from '../src/journalConverter/utils/geminiPlan';
const c:PlanningCandidate[]=[{id:10,section:'hasil',text:'Hasil uji menunjukkan angka 0,032.',retained:false},{id:11,section:'metode',text:'Sampel 100 orang.',retained:true}];
test('valid Gemini IDs are accepted, invented and duplicate IDs rejected',()=>{
 assert.deepEqual([...validateGeminiPlan({ids:[10,11]},c)],[10,11]);
 assert.throws(()=>validateGeminiPlan({ids:[10,99]},c));
 assert.throws(()=>validateGeminiPlan({ids:[10,10]},c));
});
test('network, provider quota or invalid response falls back without repeating',async()=>{
 let calls=0;
 assert.equal(await planOrLocal(c,async()=>{calls++;throw Object.assign(Error('Gemini unavailable'),{status:503});}),null);
 assert.equal(calls,1);
 assert.equal(await planOrLocal(c,async()=>({ids:[999]})),null);
 assert.equal(await planOrLocal(c,async()=>{throw Object.assign(Error('provider quota'),{status:429});}),null);
});
test('account access failure is never bypassed by fallback',async()=>{
 await assert.rejects(planOrLocal(c,async()=>{throw Object.assign(Error('Saldo tertahan'),{status:402});}),/Saldo tertahan/);
 await assert.rejects(planOrLocal(c,async()=>{throw Object.assign(Error('Sesi akun berakhir'),{status:401});}),/Sesi akun/);
});
test('planner payload is bounded, balances sections and retains both ends',()=>{
 const a=Array.from({length:200},(_,id)=>({id,section:'hasil' as const,text:'x'.repeat(1500),retained:false}));
 const b=boundedCandidates(a);
 assert.equal(b.length,22);assert.equal(b[0].id,0);assert.equal(b.at(-1)?.id,199);assert.ok(b.every(x=>x.text.length<=900));
});

test('Gemini boundary must be locally eligible',()=>{
 const candidates=[{...c[0],discussionBoundary:true},c[1]];
 assert.equal(validateGeminiPlan({ids:[10],discussionStartId:10},candidates).discussionStartId,10);
 assert.throws(()=>validateGeminiPlan({ids:[10],discussionStartId:11},candidates));
 assert.throws(()=>validateGeminiPlan({ids:[10],discussionStartId:10},c));
});

import {buildExtractiveArticle} from '../src/journalConverter/utils/extractiveArticle';
import {assertSelectionDoesNotWorsenReferences,assertSyncedArticleReferences,syncArticleReferences} from '../src/journalConverter/utils/referenceSync';
import {buildLink7LocalFallback} from '../src/journalConverter/utils/link7LocalFallback';
const intro='Penelitian ini membahas persoalan kegiatan literasi dan keterlibatan peserta didik dalam pembelajaran di kelas.';
const method='Data penelitian dikumpulkan melalui observasi langsung dan wawancara dengan 12 peserta sesuai metode yang dijelaskan.';
const result='Hasil wawancara menunjukkan bahwa 12 peserta mengikuti kegiatan literasi sebelum pembelajaran dimulai pada pagi hari.';
const analysis='Berdasarkan hasil penelitian, keterlibatan peserta dalam kegiatan tersebut mendukung teori yang dibahas pada penelitian sebelumnya mengenai kebiasaan membaca.';
const conclusion='Kegiatan literasi dilaksanakan sebelum pembelajaran dan partisipasi peserta telah dicatat melalui observasi langsung.';
const raw=(heading:string)=>['BAB I PENDAHULUAN',intro+'[^4]','BAB III METODE PENELITIAN',method,'BAB IV HASIL PENELITIAN',result,heading,analysis,'BAB V PENUTUP',conclusion,'DAFTAR PUSTAKA','Rahman. Ekonomi Digital Modern. Jakarta: Penerbit, 2020.'].filter(Boolean).join('\n\n');
const input=(heading:string)=>({rawText:raw(heading),metadata:{judul:'Literasi',nama:'Penulis',prodi:'PGMI',email:''},footnoteStyle:'custom_footnote' as const,sourceFootnotes:{'4':'Sari, Buku Literasi (Bandung: Penerbit, 2021), 12.'}});
test('V10 recognizes alternate discussion headings',()=>{
 for(const h of ['C. Pembahasan Temuan Penelitian','IV. Interpretasi Hasil Penelitian','B. Diskusi Penelitian','PEMBAHASAN HASIL ANALISIS DATA']){
  const a=buildExtractiveArticle(input(h)).article;
  assert.equal(a.pembahasan,analysis,h);assert.equal(a.hasil,result,h);
 }
});
test('V10 missing discussion is confirmed only by an eligible original paragraph',()=>{
 const candidates:PlanningCandidate[]=[];
 const baseline=buildExtractiveArticle(input(''),{collectCandidate:c=>candidates.push(c)});
 assert.equal(baseline.article.pembahasan,'');
 const candidate=candidates.find(c=>c.discussionBoundary);
 assert.ok(candidate);
 const priority=validateGeminiPlan({ids:[candidate.id],discussionStartId:candidate.id},candidates);
 const recovered=buildExtractiveArticle(input(''),{geminiPriority:priority}).article;
 assert.equal(recovered.pembahasan,analysis);
 assert.equal(recovered.hasil,result);
});
test('V10 verified Gemini plan and complete footnote generate bibliography from the article note, not thesis bibliography',async()=>{
 const doc=await buildLink7LocalFallback(input('Pembahasan'),{allowMissingEnglish:true,geminiPlan:async c=>({ids:[c[0].id]})});
 assert.equal(doc.article.selectedModel,'local-hybrid-gemini-oregon');
 assert.ok(doc.article.daftarPustaka.some(w=>/Sari/.test(w)));
 assert.doesNotThrow(()=>assertSyncedArticleReferences(doc.article));
 const additional={...doc.article,hasil:doc.article.hasil+'[^2]',footnotes:[...doc.article.footnotes,{id:'source_8',number:2,text:'Sumber lain yang belum dapat diverifikasi.'}]};
 assert.throws(()=>assertSelectionDoesNotWorsenReferences(doc.article,additional),/belum terverifikasi/);
});
test('V10 short footnote is converted from its own data and remains visibly incomplete; no thesis-list matching',()=>{
 const a=buildExtractiveArticle(input('Pembahasan')).article;
 const refs=['Sari. Literasi. Bandung: Penerbit Nusantara, 2021.'];
 const doc={...a,footnotes:[{...a.footnotes[0],text:'Sari, Literasi (Bandung, 2021), 12.'}]};
 const shortResult=syncArticleReferences({...doc,daftarPustaka:[]},refs);
 assert.deepEqual(shortResult.references,['Sari. Literasi. Bandung, 2021.']);
 assert.ok(shortResult.unmatched.some(w=>w.includes('Footnote 1')));
 const uncertain=syncArticleReferences({...doc,daftarPustaka:[],footnotes:[{...doc.footnotes[0],text:'Sari, Buku Lain (Bandung, 2021), 12.'}]},refs);
 assert.deepEqual(uncertain.references,['Sari. Buku Lain. Bandung, 2021.']);
 assert.notDeepEqual(uncertain.references,refs);
});

test('V11 source route retains valid IDs if optional boundary invalid; cold-start budget is bounded',async()=>{
 const {readFileSync}=await import('node:fs');
 const router=readFileSync(new URL('../server/journal7/router.ts',import.meta.url),'utf8');
 const app=readFileSync(new URL('../src/journalConverter/App.tsx',import.meta.url),'utf8');
 assert.match(router,/discussionStartId:validBoundary\?boundary:null/);
 assert.match(router,/AbortSignal\.timeout\(75000\)/);
 assert.match(app,/'Pemeriksaan struktur artikel',1,85000/);
 assert.match(router,/router\.post\('\/translate-abstract-gemini',authorizeJournal7/);
});
test('V11 Gemini translates before local fallback and verifies source numbers',async()=>{
 const fixture={...input('Pembahasan'),rawText:['ABSTRAK','Penelitian ini menggunakan sampel 12 peserta untuk menilai kegiatan literasi di kelas.','Kata Kunci: literasi',raw('Pembahasan')].join('\n\n')};
 let called=0,localCalls=0;
 const doc=await buildLink7LocalFallback(fixture,{geminiTranslate:async a=>{called++;assert.match(a.abstrakIndo,/12/);return {abstractEn:'This study uses a sample of 12 participants to assess classroom literacy activities.',keywordsEn:a.keywordsIndo.map(()=> 'literacy')};},translate:async()=>{localCalls++;throw Error('unexpected fallback')}});
 assert.equal(called,1);assert.equal(localCalls,0);assert.equal(doc.article.translationEngine,'gemini');
 assert.match(doc.article.abstract.abstrakEnglish,/12 participants/);
 const invalid=await buildLink7LocalFallback(fixture,{geminiTranslate:async a=>({abstractEn:'This study uses a sample of 99 participants to assess classroom literacy activities.',keywordsEn:a.keywordsIndo.map(()=> 'literacy')}),translate:async a=>({abstractEn:'This study uses a sample of 12 participants to assess classroom literacy activities.',keywordsEn:a.keywordsIndo.map(()=> 'literacy')})});
 assert.equal(invalid.article.translationEngine,'fallback');assert.doesNotMatch(invalid.article.abstract.abstrakEnglish,/99 participants/);
});

import {exportReadiness} from '../src/journalConverter/utils/exportReadiness';
import {buildJournalDocx} from '../src/journalConverter/utils/docxExport';
import JSZip from 'jszip';
test('V12 draft Word export retains native note and generated bibliography from the article footnote',async()=>{
 const d=await buildLink7LocalFallback(input('Pembahasan'),{allowMissingEnglish:true});
 const q=exportReadiness(d.article,false);
 assert.equal(q.draft,true);assert.ok(d.article.daftarPustaka.some(x=>/Sari/.test(x)));assert.ok(!q.warnings.some(w=>w.includes('Footnote')));
 const blob=await buildJournalDocx(d.article,{draftWarnings:q.warnings});
 const zip=await JSZip.loadAsync(await blob.arrayBuffer());
 const xml=await zip.file('word/document.xml')!.async('string');
 const notes=await zip.file('word/footnotes.xml')!.async('string');
 assert.match(xml,/DRAF/);assert.match(xml,/footnoteReference/);assert.match(notes,/Sari/);
 const missing={...d.article,footnotes:[]};
 const review=exportReadiness(missing,false);
 assert.equal(review.draft,true);assert.ok(review.warnings.some(w=>/catatan kaki/i.test(w)));
 await assert.rejects(buildJournalDocx(missing),/catatan kaki/i);
});

test('failed English translation uses Indonesian source in English slot and flags draft; Indonesian-only template is unchanged',async()=>{
 const fixture={...input('Pembahasan'),rawText:['ABSTRAK','Penelitian ini menggunakan sampel 12 peserta untuk menilai kegiatan literasi di kelas.','Kata Kunci: literasi',raw('Pembahasan')].join('\n\n')};
 const a=await buildLink7LocalFallback(fixture,{geminiTranslate:async()=>{throw Error('timeout')},translate:async()=>{throw Error('unavailable')}});
 assert.ok(a.article.abstract.abstrakIndo.trim());assert.equal(a.article.abstract.abstrakEnglish,a.article.abstract.abstrakIndo);assert.deepEqual(a.article.abstract.keywordsEnglish,a.article.abstract.keywordsIndo);assert.equal(a.article.abstractEnglishFallback,true);assert.equal(exportReadiness(a.article,true).draft,true);
 const b=await buildLink7LocalFallback(fixture,{allowMissingEnglish:true});assert.notEqual(b.article.abstractEnglishFallback,true);
});
