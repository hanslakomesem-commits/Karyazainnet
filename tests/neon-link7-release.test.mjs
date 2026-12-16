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

import {readFileSync} from 'node:fs';
import {createNeonRecovery} from '../src/utils/neonRecovery.mjs';
test('Neon credential stays short-lived and is denied to non-admin or mismatched email',async()=>{
 const email='test@example.invalid';
 let role='admin',calls=[];
 const mock=async(url,options)=>{
  calls.push(url);
  if(url.endsWith('/get-session'))return new Response(JSON.stringify({user:{email,emailVerified:true}}));
  if(url.endsWith('/token'))return new Response(JSON.stringify({token}));
  assert.equal(options.headers.Authorization,'Bearer '+token);
  return new Response(JSON.stringify({account_role:role,wallet_status:'MATCHED',snapshot_balance:100,transactions_enabled:false}));
 };
 const api=createNeonRecovery(mock);
 const info=await api.account(email);assert.equal(info.token,undefined);
 const credential=await api.documentCredential(email);assert.equal(credential.token,token);assert.equal(credential.account.transactions_enabled,false);
 role='reseller';await assert.rejects(api.documentCredential(email),/khusus admin/);
 role='admin';await assert.rejects(api.documentCredential('other@example.invalid'),/Email sesi berbeda/);
 assert.ok(calls.every(url=>url.includes('.neon.tech/')));
});
test('Neon dashboard displays the original Link 7 form but preserves server authorization for generation',()=>{
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 const app=readFileSync('src/journalConverter/App.tsx','utf8');
 const server=readFileSync('server/journal7/router.ts','utf8');
 assert.ok(dash.includes("setLink7Phase('full');setActive('art-7')"));
 assert.ok(dash.includes("verify:verifyFullLink7,token:documentToken"));
 const generate=app.slice(app.indexOf("const generateLocal = async"),app.indexOf("const rendered = new WeakMap"));
 assert.ok(generate.includes("await verifyDownloadReservation()"));
 assert.ok(generate.includes("await safeFetchJson('/api/journal7/authorize-local'"));
 assert.ok(app.includes("await neonDocumentAccess.verify()"));
 assert.ok(dash.includes('<Unified7 isAdmin neonDocumentAccess='));
 assert.ok(dash.includes('<Local7 verify={verify}/>'));
 for(const mode of ['word','zip','zip-split'])assert.ok(app.includes("setOutputMode('"+mode+"')"));
 assert.ok(app.includes("outputMode!=='word'&&!input.originalPdf"));
 assert.ok(app.includes("includeLibrary:outputModeRef.current==='zip-split'"));
 assert.ok(app.includes('neonDocumentAccess={neonDocumentAccess}'));
 assert.ok(server.includes("if(!await authorizeNeonDocument(token))"));
 assert.ok(server.includes("if(req.get('X-Zain-Link7-Reservation'))"));
});

test('Link 7 cold start has a bounded 90-second wait and checks positive server authorization',()=>{
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 const check=dash.slice(dash.indexOf('const verifyFullLink7='),dash.indexOf('const openLink7='));
 assert.ok(check.includes('credential||await api.documentCredential(account.email)'));
 assert.ok(check.includes('const token=verified.token'));
 assert.ok(check.includes('AbortSignal.timeout(90000)'));
 assert.ok(check.includes('result?.authorized!==true'));
 assert.ok(check.includes('if(!response.ok)throw Error'));
 assert.equal((check.match(/await fetch\(/g)||[]).length,1);
});

test('Link 7 form navigation is synchronous and does not await authorization or account refresh',()=>{
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 const open=dash.slice(dash.indexOf('const openLink7='),dash.indexOf('const openFallback7='));
 assert.ok(open.includes("canOpenLocalRecovery(account,'art-7')"));
 assert.ok(open.includes("setLink7Phase('full');setActive('art-7')"));
 assert.doesNotMatch(open,/\bawait\b|\bpending\.current\b|\bverifyFullLink7\(/);
 assert.ok(open.indexOf("setActive('art-7')")<open.indexOf("fetch('/api/journal7/health'"));
 assert.ok(dash.includes("link7Phase==='full'?<Unified7"));
 assert.ok(dash.includes("void import('../journalConverter/App').catch"));
 const fallback=dash.slice(dash.indexOf('const openFallback7='),dash.indexOf('const openLocal='));
 assert.ok(fallback.indexOf('await api.documentCredential(account.email)')<fallback.indexOf("setLink7Phase('local')"));
 assert.ok(fallback.includes("setLink7Phase('failed')"));
 assert.ok(dash.includes("link7Phase==='local'&&<Local7 verify={verify}/>"));
});
test('background refresh cannot swallow menu click or overwrite newer navigation',()=>{
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 const refresh=dash.slice(dash.indexOf('// Background refresh'),dash.indexOf('const logout='));
 assert.ok(refresh.includes('await api.account(account.email)'));
 assert.doesNotMatch(refresh,/\b(?:run|load)\(/);
 assert.ok(refresh.includes('n===generation.current'));
 assert.ok(refresh.includes('stopped=true'));
 assert.ok(dash.includes('const closeLocal=()=>{generation.current++'));
});
