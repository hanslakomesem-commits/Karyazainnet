import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyRecoveryIdentity, RecoveryIdentityError } from '../server/neon/academicIdentity';
const endpoint='https://example.neon.tech/rest/v1',token='aaa.bbb.ccc';
const identity={source_uid:'00000000-0000-4000-8000-000000000001',account_role:'admin',access:'recovery_read_only',transactions_enabled:false};
const mock=(body:unknown,status=200)=> (async()=>new Response(JSON.stringify(body),{status})) as typeof fetch;
const rejects=(status:number)=> (e:unknown)=>e instanceof RecoveryIdentityError && e.status===status;
test('uses server configured endpoint and forwards only JWT',async()=>{
 const result=await verifyRecoveryIdentity(token,endpoint,(async(url,options)=>{
  assert.equal(url,endpoint+'/rpc/academic_recovery_identity');
  assert.equal((options?.headers as Record<string,string>).Authorization,'Bearer '+token);
  assert.equal(options?.redirect,'error');assert.equal(options?.body,'{}');
  return new Response(JSON.stringify({...identity,extra:'ignored'}));
 }) as typeof fetch);
 assert.deepEqual(result,identity);
});
test('rejects malformed tokens before fetch',async()=>{
 await assert.rejects(verifyRecoveryIdentity('admin',endpoint,mock(identity)),rejects(401));
});
test('rejects untrusted URLs',async()=>{
 await assert.rejects(verifyRecoveryIdentity(token,'https://neon.tech.attacker.example',mock(identity)),rejects(503));
});
test('rejects unauthorized and unavailable upstream',async()=>{
 await assert.rejects(verifyRecoveryIdentity(token,endpoint,mock({},403)),rejects(401));
 await assert.rejects(verifyRecoveryIdentity(token,endpoint,mock({},500)),rejects(503));
});
test('cannot enable transactions or inject unrecognized role',async()=>{
 for(const payload of [{...identity,transactions_enabled:true},{...identity,account_role:'owner'},{...identity,source_uid:'forged'}])
  await assert.rejects(verifyRecoveryIdentity(token,endpoint,mock(payload)),rejects(503));
});
test('fails closed on malformed JSON and network failure',async()=>{
 await assert.rejects(verifyRecoveryIdentity(token,endpoint,(async()=>new Response('broken')) as typeof fetch),rejects(503));
 await assert.rejects(verifyRecoveryIdentity(token,endpoint,(async()=>{throw Error('offline')}) as typeof fetch),rejects(503));
});
