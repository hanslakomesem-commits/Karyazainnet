import test from 'node:test';
import assert from 'node:assert/strict';
import {isRecoverableZipError,recoverZip,waitForBackendRecovery} from '../src/journalConverter/utils/zipRecovery';
test('automatic retry recovers transient server error',async()=>{let calls=0;const retries:number[]=[];const result=await recoverZip(async()=>{calls++;if(calls===1)throw Object.assign(Error('Render sibuk'),{status:503});return 'ZIP';},async(_,i)=>{retries.push(i);});assert.equal(result,'ZIP');assert.equal(calls,2);assert.deepEqual(retries,[1]);});
test('recovery bounded to two retries',async()=>{let calls=0;await assert.rejects(()=>recoverZip(async()=>{calls++;throw Object.assign(Error('unavailable'),{status:503});},async()=>{}));assert.equal(calls,3);});
test('never retries authorization, source data or footnotes',async()=>{for(const err of [Object.assign(Error('Konversi gagal'),{status:402}),Error('Footnote tidak valid'),Error('Artikel berubah'),Object.assign(Error('too large'),{status:413})]){assert.equal(isRecoverableZipError(err),false);let n=0;await assert.rejects(()=>recoverZip(async()=>{n++;throw err;},async()=>{}));assert.equal(n,1);}});
test('packing failures request light compression',async()=>{let light=false;const result=await recoverZip(async()=>{if(!light)throw Object.assign(Error('packing'),{zipPacking:true});return 'ok';},async e=>{light=(e as any).zipPacking===true;});assert.equal(result,'ok');});

import {articleOutputPlan,matchesArticleOutput} from '../src/journalConverter/utils/outputMode';
test('Word-only output never starts thesis PDF, article PDF, CD or ZIP',()=>{
 assert.deepEqual(articleOutputPlan('word'),{thesisPdf:false,articlePdf:false,coverCd:false,zip:false});
 assert.equal(matchesArticleOutput('word','Artikel.docx'),true);
 assert.equal(matchesArticleOutput('word','Paket.zip'),false);
});
test('ZIP output keeps the complete five-file workflow and confirms ZIP only',()=>{
 assert.deepEqual(articleOutputPlan('zip'),{thesisPdf:true,articlePdf:true,coverCd:true,zip:true});
 assert.equal(matchesArticleOutput('zip','Paket.zip'),true);
 assert.equal(matchesArticleOutput('zip','Artikel.docx'),false);
});

test('server recovery waits for healthy service and stops at deadline',async()=>{let clock=0,calls=0;const sleep=async(ms:number)=>{clock+=ms;};await waitForBackendRecovery(async()=>++calls===3,sleep,20000,()=>clock);assert.equal(calls,3);await assert.rejects(()=>waitForBackendRecovery(async()=>false,sleep,4000,()=>clock),/belum siap kembali/);});
