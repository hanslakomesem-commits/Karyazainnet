import test from 'node:test';
import assert from 'node:assert/strict';
import {selectDatabaseRoute,authorizeNeonDocument} from '../server/unified/databaseRouter.mjs';
const id='test-admin-id';
const token='eyJhbGciOiJSUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:id})).toString('base64url')+'.signature';
const env={ZAIN_UNIFIED_NEON_DOCUMENTS:'1',ZAIN_UNIFIED_NEON_ADMIN_IDS:id};
const account={account_role:'admin',transactions_enabled:false,wallet_status:'MATCHED'};
test('Neon permits document mode only, never settlement, payment or refund',()=>{
 assert.deepEqual(selectDatabaseRoute({provider:'neon',neonEnabled:true}),{provider:'neon',writeAuthority:null});
 for(const operation of ['wallet','payment','refund','transaction','unknown'])assert.equal(selectDatabaseRoute({provider:'neon',neonEnabled:true,operation}).provider,null);
 assert.equal(selectDatabaseRoute({provider:'neon'}).provider,null);
 assert.equal(selectDatabaseRoute({provider:'unknown'}).provider,null);
 assert.equal(selectDatabaseRoute({provider:'supabase',operation:'payment'}).writeAuthority,'supabase');
});
test('feature disabled, invalid token and missing allowlist never contact Neon',async()=>{
 let calls=0;const request=async()=>{calls++;return new Response(JSON.stringify(account));};
 assert.equal(await authorizeNeonDocument(token,{env:{},request}),false);
 assert.equal(await authorizeNeonDocument(token,{env:{ZAIN_UNIFIED_NEON_DOCUMENTS:'1'},request}),false);
 assert.equal(await authorizeNeonDocument('not-a-jwt',{env,request}),false);
 assert.equal(calls,0);
});
test('only verified and allowlisted Neon admin can use common engine; no fail-open',async()=>{
 let calls=0;
 const request=async(url,options)=>{
  calls++;assert.match(url,/\.neon\.tech\/zainnet_backup\/rest\/v1\/rpc\/academic_account_status$/);
  assert.equal(options.headers.Authorization,'Bearer '+token);
  assert.equal(options.redirect,'error');assert.equal(options.headers['Content-Profile'],'nota_recovery');
  return new Response(JSON.stringify(account));
 };
 assert.equal(await authorizeNeonDocument(token,{env,request}),true);
 assert.equal(calls,1);
 assert.equal(await authorizeNeonDocument(token,{env:{...env,ZAIN_UNIFIED_NEON_ADMIN_IDS:'someone-else'},request}),false);
 for(const a of [{...account,account_role:'public'},{...account,account_role:'reseller'},{...account,transactions_enabled:true},{...account,wallet_status:'INVALID'}]){
  assert.equal(await authorizeNeonDocument(token,{env,request:async()=>new Response(JSON.stringify(a))}),false);
 }
 for(const status of [401,403,429,503])assert.equal(await authorizeNeonDocument(token,{env,request:async()=>new Response('{}',{status})}),false);
 assert.equal(await authorizeNeonDocument(token,{env,request:async()=>{throw Error('offline')}}),false);
});
