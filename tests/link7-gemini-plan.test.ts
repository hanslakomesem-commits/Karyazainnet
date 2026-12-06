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
