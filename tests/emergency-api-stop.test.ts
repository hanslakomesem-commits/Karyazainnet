import test from 'node:test';
import assert from 'node:assert/strict';
import {emergencyApiStopped, emergencyFetch,createEgressFetch,egressBlocked} from '../src/storage/egressGuard';
const old='https://pxseiytikiulxincoolh.supabase.co';
const fresh='https://flwfrnwlggoejrrkudge.supabase.co';
test('legacy API transport never reaches network, including login and edge functions',async()=>{
 let sent=0;const network:typeof fetch=async()=>{sent++;return new Response('{}',{status:200});};
 const blocked=emergencyFetch(network);
 for(const url of [old+'/auth/v1/token?grant_type=password',old+'/rest/v1/academic_documents',old+'/functions/v1/run',old+'/storage/v1/object','https://pxseiytikiulxincoolh.functions.supabase.co/run',old+'./rest/v1/academic_documents']){
  const response=await blocked(url);assert.equal(response.status,402);assert.equal((await response.json()).code,'emergency_api_stop');
 }
 assert.equal(sent,0);
 assert.equal((await createEgressFetch(old,network)(new Request(old+'/rest/v1/academic_documents'))).status,402);
 assert.equal(sent,0);assert.equal(egressBlocked(old),true);
 for(const url of [fresh+'/auth/v1/token','https://sewatoga.pages.dev/','https://zainnet-nota-v8.pages.dev/','https://zainnet-nota-recovery.onrender.com/','https://example.neon.tech/','https://example.com/?url='+old]){
  assert.equal(emergencyApiStopped(url),false);assert.equal((await blocked(url)).status,200);
 }
 assert.equal(sent,6);
});
