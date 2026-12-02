import test from 'node:test';
import assert from 'node:assert/strict';
import {runRestProbe,providerMetadata,DIAG_MODEL} from '../server/gemini/connectionDiagnostic.mjs';
test('REST uses fixed official endpoint and key only in header',async()=>{
 const result=await runRestProbe('mock-secret',undefined,async(url,options)=>{
  assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/'+DIAG_MODEL+':generateContent');
  assert.equal(options.headers['x-goog-api-key'],'mock-secret');
  assert.equal(options.redirect,'error');assert.ok(!options.body.includes('mock-secret'));
  assert.equal(JSON.parse(options.body).contents[0].parts[0].text,'Reply with exactly OK.');
  return {ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:'OK'}]}}]})};
 });assert.equal(result.text,'OK');
});
test('provider metadata exposes only allowlisted status/reason and never message',()=>{
 const meta=providerMetadata(Object.assign(new Error(JSON.stringify({error:{code:403,status:'PERMISSION_DENIED',message:'mock-secret',details:[{reason:'API_KEY_IP_ADDRESS_BLOCKED',metadata:{secret:'mock-secret'}}]}})),{status:403}));
 assert.deepEqual(meta,{httpStatus:403,status:'PERMISSION_DENIED',reason:'API_KEY_IP_ADDRESS_BLOCKED',networkCode:null});
 assert.ok(!JSON.stringify(meta).includes('mock-secret'));
});
