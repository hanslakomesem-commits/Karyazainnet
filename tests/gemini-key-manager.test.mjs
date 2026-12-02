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
