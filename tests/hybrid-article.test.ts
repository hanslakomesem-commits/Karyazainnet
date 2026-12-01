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
