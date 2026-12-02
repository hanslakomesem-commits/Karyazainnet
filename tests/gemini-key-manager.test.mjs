import test from 'node:test';
import assert from 'node:assert/strict';
import {makeGeminiKeyManager,configuredGeminiKeys,classifyGeminiFailure} from '../server/gemini/keyManager.mjs';
function fixture(errors={}){
 const calls=[],logs=[];
 let clock=0;
 const manager=makeGeminiKeyManager({keys:()=>['primary','backup'],now:()=>clock,logger:s=>logs.push(s),createClient:(key)=>({models:{async generateContent(params){calls.push({key,params});if(errors[key])throw errors[key];return {text:'OK'};}}})});
 return {manager,calls,logs,advance:ms=>clock+=ms};
}
test('deduplicate keys and ignore empty placeholders',()=>assert.deepEqual(configuredGeminiKeys({GEMINI_API_KEY:'one',GEMINI_API_KEYS:'one,two',GEMINI_API_KEY_BACKUP_1:'three',GEMINI_API_KEY_BACKUP_2:'MY_GEMINI_API_KEY'}),['one','two','three']));
test('invalid key fails over, next calls use healthy slot, model unchanged',async()=>{
 const {manager,calls,logs}=fixture({primary:new Error('400 API_KEY_INVALID')});
 const a=manager.create(),b=manager.create();
 const p={model:'gemini-3.1-flash-lite',contents:'test'};
 assert.equal((await a.models.generateContent(p)).text,'OK');
 await b.models.generateContent(p);
 assert.deepEqual(calls.map(x=>x.key),['primary','backup','backup']);
 assert.ok(calls.every(x=>x.params.model===p.model));
 assert.ok(calls.every(x=>x.params.config.httpOptions.retryOptions.attempts===1));
 assert.equal(manager.status().activeSlot,2);
 assert.ok(!JSON.stringify(manager.status()).includes('primary'));
 assert.ok(!logs.join(' ').includes('primary'));
});
for(const [kind,error] of [['quota','429 RESOURCE_EXHAUSTED'],['location','400 FAILED_PRECONDITION User location is not supported for the API use.'],['access','403 PERMISSION_DENIED'],['billing','402 monthly spending cap']]){
 test(kind+' does not rotate keys and pauses all routes',async()=>{
  const {manager,calls}=fixture({primary:new Error(error)});
  for(let i=0;i<2;i++)await assert.rejects(manager.create().models.generateContent({model:'gemini-3.1-flash-lite',contents:'test'}),e=>e.geminiKind===kind);
  assert.deepEqual(calls.map(x=>x.key),['primary']);
  assert.equal(manager.status().blocked,kind);
 });
}
test('capacity and bad request do not rotate credentials',async()=>{
 for(const error of ['503 UNAVAILABLE','400 malformed JSON','404 NOT_FOUND']){
  const {manager,calls}=fixture({primary:new Error(error)});
  await assert.rejects(manager.create().models.generateContent({model:'x',contents:'test'}));
  assert.equal(calls.length,1);
 }
});
test('no key leaks in upstream error or status',async()=>{
 const {manager}=fixture({primary:new Error('400 API_KEY_INVALID primary'),backup:new Error('401 backup')});
 await assert.rejects(manager.create().models.generateContent({model:'x',contents:'test'}),e=>!e.message.includes('primary')&&!e.message.includes('backup'));
 assert.equal(manager.status().available,0);
});
test('quota takes precedence over invalid key string',()=>assert.equal(classifyGeminiFailure(new Error('429 RESOURCE_EXHAUSTED API_KEY_INVALID')).kind,'quota'));

test('health starts untested, then records actual model response per slot without exposing keys',async()=>{
 const {manager,calls}=fixture();
 assert.equal(manager.health().slots[0].last,null);
 await manager.probe(2);
 const h=manager.health();
 assert.equal(h.slots[1].last.kind,'ok');
 assert.equal(h.slots[1].last.source,'probe');
 assert.equal(h.activeSlot,1);
 assert.deepEqual(calls[0].params.contents,[{role:'user',parts:[{text:'Reply with exactly OK.'}]}]);
 assert.equal(calls[0].params.config.maxOutputTokens,32);
 assert.ok(!JSON.stringify(h).includes('backup'));
 await assert.rejects(manager.probe(1),e=>e.geminiKind==='probe_cooldown');
 assert.equal(calls.length,1);
});
test('health probe respects provider location gate and does not try another key',async()=>{
 const {manager,calls}=fixture({primary:new Error('400 User location is not supported for the API use.')});
 const h=await manager.probe(1);
 assert.equal(h.blocked,'location');assert.equal(h.slots[0].last.kind,'location');
 await assert.rejects(manager.probe(2),e=>e.geminiKind==='location');
 await assert.rejects(manager.create().models.generateContent({model:'x'}),e=>e.geminiKind==='location');
 assert.equal(calls.length,1);
});
test('normal requests populate health and rejected slots are not probed again',async()=>{
 const {manager,calls}=fixture({primary:new Error('400 API_KEY_INVALID')});
 await manager.create().models.generateContent({model:'gemini-3.1-flash-lite'});
 const h=manager.health();
 assert.equal(h.slots[0].last.kind,'credential');assert.equal(h.slots[1].last.kind,'ok');
 assert.equal(h.slots[1].last.source,'request');
 await assert.rejects(manager.probe(1),e=>e.geminiKind==='credential');
 assert.equal(calls.length,2);
});

import {geminiConnectionMode,selectedGeminiKeys} from '../server/gemini/keyManager.mjs';
test('legacy mode selects only explicit main key, never silently substitutes backups',()=>{
 const env={GEMINI_API_KEY:'one',GEMINI_API_KEY_BACKUP_1:'two',GEMINI_CONNECTION_MODE:'legacy-dec01'};
 assert.equal(geminiConnectionMode(env),'legacy-dec01');
 assert.deepEqual(selectedGeminiKeys(env),['one']);
 assert.deepEqual(selectedGeminiKeys({GEMINI_API_KEY_BACKUP_1:'two',GEMINI_CONNECTION_MODE:'legacy-dec01'}),[]);
 assert.deepEqual(selectedGeminiKeys({...env,GEMINI_CONNECTION_MODE:'managed'}),['one','two']);
});
test('legacy connection preserves caller prompt and request config and reuses SDK client',async()=>{
 const calls=[],clients=[];
 const manager=makeGeminiKeyManager({mode:'legacy-dec01',keys:()=>['primary','backup'],logger:()=>{},createClient:(key,options)=>{clients.push({key,options});return {models:{async generateContent(params){calls.push(params);return {text:'OK'};}}};}});
 const ai=manager.create({httpOptions:{headers:{'User-Agent':'aistudio-build'}}});
 const payload={model:'gemini-3.1-flash-lite',contents:'Original prompt',config:{temperature:.2,responseMimeType:'application/json'}};
 await ai.models.generateContent(payload);
 await ai.models.generateContent(payload);
 assert.equal(clients.length,1);assert.equal(clients[0].key,'primary');
 assert.equal(clients[0].options.httpOptions.retryOptions.attempts,1);
 assert.equal(calls[0],payload);assert.equal(calls[1],payload);
 assert.equal(manager.health().connectionMode,'legacy-dec01');
 assert.equal(manager.health().slots.length,1);
});
test('legacy connection respects location/quota blocks and never tries backup even for invalid key',async()=>{
 for(const error of ['400 User location is not supported for the API use.','429 RESOURCE_EXHAUSTED','400 API_KEY_INVALID']){
  const calls=[];
  const manager=makeGeminiKeyManager({mode:'legacy-dec01',keys:()=>['primary','backup'],logger:()=>{},createClient:key=>({models:{async generateContent(){calls.push(key);throw Error(error);}}})});
  const ai=manager.create();
  await assert.rejects(ai.models.generateContent({model:'gemini-3.1-flash-lite',contents:'test'}));
  await assert.rejects(ai.models.generateContent({model:'gemini-3.1-flash-lite',contents:'test'}));
  assert.deepEqual(calls,['primary']);
 }
});

test('production defaults to managed mode with configured approved backups',()=>{
 const env={GEMINI_API_KEY:'one',GEMINI_API_KEY_BACKUP_1:'two'};
 assert.equal(geminiConnectionMode(env),'managed');
 assert.deepEqual(selectedGeminiKeys(env),['one','two']);
});

test('V3 compares same slot and records independent SDK and REST evidence',async()=>{
 let time=0;const calls=[];
 const manager=makeGeminiKeyManager({keys:()=>['primary','backup'],now:()=>time,logger:()=>{},createClient:(key,options)=>({models:{async generateContent(params){calls.push({key,options,params});return {text:'OK'};}}}),restProbe:async(key)=>{calls.push({key,rest:true});return {text:'OK',httpStatus:200};}});
 await manager.probe(1,'sdk');
 await assert.rejects(manager.probe(1,'rest'),e=>e.geminiKind==='probe_cooldown');
 time+=60000;await manager.probe(1,'rest');
 assert.equal(calls.length,2);assert.ok(calls.every(x=>x.key==='primary'));
 assert.equal(calls[0].options.apiVersion,'v1beta');
 const h=manager.health();assert.equal(h.version,'V3.1');assert.equal(h.slots[0].diagnostics.sdk.kind,'ok');assert.equal(h.slots[0].diagnostics.rest.providerHttpStatus,200);
 assert.ok(!JSON.stringify(h).includes('primary'));
});
test('V3 does not send REST after provider location rejection',async()=>{
 let restCalls=0;
 const manager=makeGeminiKeyManager({keys:()=>['primary','backup'],createClient:()=>({models:{async generateContent(){throw Object.assign(new Error(JSON.stringify({error:{code:400,status:'FAILED_PRECONDITION',message:'User location is not supported for the API use.'}})),{status:400});}}}),restProbe:async()=>{restCalls++;return {text:'OK'};}});
 const h=await manager.probe(1,'sdk');assert.equal(h.slots[0].diagnostics.sdk.providerStatus,'FAILED_PRECONDITION');assert.equal(h.slots[0].diagnostics.sdk.providerHttpStatus,400);
 await assert.rejects(manager.probe(1,'rest'),e=>e.geminiKind==='location');assert.equal(restCalls,0);
});
