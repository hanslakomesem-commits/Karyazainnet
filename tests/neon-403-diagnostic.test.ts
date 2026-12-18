import test from 'node:test';
import assert from 'node:assert/strict';
import {describeNeonDenial,createNeonRecovery} from '../src/utils/neonRecovery.mjs';
const token=(payload:object)=>'e30.'+Buffer.from(JSON.stringify(payload)).toString('base64url')+'.signature';
test('Neon 403 diagnostics contain safe fixed labels, no raw token or identity',()=>{
 const jwt=token({role:'authenticated',sub:'private-identity'});
 const msg=describeNeonDenial(jwt,{code:'42501',message:'ACCOUNT_NOT_VERIFIED private-identity'},'private-identity');
 assert.match(msg,/42501.*pemetaan identitas.*authenticated.*sesuai/);
 assert.ok(!msg.includes('private-identity'));assert.ok(!msg.includes(jwt));
 assert.match(describeNeonDenial(token({role:'user',sub:'a'}),{code:'secret',message:'permission denied for schema auth'},'b'),/tanpa kode.*izin skema.*role user.*berbeda/);
});
test('database 403 never returns an account or credential and does not retry a denied request',async()=>{
 let rpcCalls=0;
 const jwt=token({role:'authenticated',sub:'test'});
 const api=createNeonRecovery(async(url)=>{
  if(url.endsWith('/get-session'))return Response.json({user:{id:'test',email:'admin@example.com',emailVerified:true}});
  if(url.endsWith('/token'))return Response.json({token:jwt});
  rpcCalls++;return Response.json({code:'42501',message:'ACCOUNT_NOT_VERIFIED'},{status:403});
 });
 await assert.rejects(()=>api.account(),/HTTP 403.*42501.*pemetaan identitas/);assert.equal(rpcCalls,1);
 await assert.rejects(()=>api.documentCredential('admin@example.com'),/HTTP 403/);assert.equal(rpcCalls,2);
});
