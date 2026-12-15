import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {academicRefreshMs,quotaRestricted,createVisibleRefresh} from '../src/storage/visibleRefresh';
const wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
test('background refresh rates are reduced by at least 12x',()=>{
 assert.equal(academicRefreshMs('users/123/data/wallet'),30000);
 assert.equal(academicRefreshMs('users/123/data/quotas'),30000);
 assert.equal(academicRefreshMs('transactions'),60000);
 assert.equal(academicRefreshMs('daily_stats/2026-12-14'),120000);
 assert.equal(quotaRestricted({message:'Service for this project is restricted: exceed_egress_quota'}),true);
 assert.equal(quotaRestricted({status:402}),true);
 assert.equal(quotaRestricted({message:'ordinary timeout'}),false);
});
test('hidden tab makes no reads, reopening refreshes, stop cancels',async()=>{
 let visible=false,calls=0,updates=0,changed=()=>{};
 const s=createVisibleRefresh({read:async()=>++calls,next:()=>{updates++;},interval:()=>40,visible:()=>visible,listen:fn=>{changed=fn;return()=>{};}});
 try{await wait(70);assert.equal(calls,0);visible=true;changed();await wait(180);assert.ok(updates>=1);
 visible=false;changed();const before=calls;await wait(100);assert.equal(calls,before);s.stop();visible=true;changed();await wait(180);assert.equal(calls,before);}finally{s.stop();}
});
test('quota restriction preserves old state and backoff ignores wake bursts',async()=>{
 let calls=0,updates=0,errors=0;
 const s=createVisibleRefresh({read:async()=>{calls++;throw Object.assign(Error('exceed_egress_quota'),{status:402});},next:()=>{updates++;},fail:()=>{errors++;},interval:()=>10,visible:()=>true,listen:()=>()=>{}});
 try{await wait(30);s.wake();s.wake();await wait(220);assert.equal(calls,1);assert.equal(updates,0);assert.equal(errors,1);}finally{s.stop();}
});
test('duplicate refresh requests cannot overlap',async()=>{
 let concurrent=0,max=0,calls=0;
 const s=createVisibleRefresh({read:async()=>{calls++;concurrent++;max=Math.max(max,concurrent);await wait(80);concurrent--;return calls;},next:()=>{},interval:()=>20,visible:()=>true,listen:()=>()=>{}});
 try{for(let i=0;i<5;i++)s.wake();await wait(200);assert.equal(max,1);assert.equal(calls,1);}finally{s.stop();}
});
test('financial explicit reads stay separate and reseller purchase notification is removed',()=>{
 const docs=readFileSync('src/storage/documents.ts','utf8'),app=readFileSync('src/App.tsx','utf8'),migration=readFileSync('supabase/disable_reseller_purchase_notifications.sql','utf8');
 assert.doesNotMatch(docs,/setTimeout\(poll, 2500\)/);
 assert.match(docs,/read: signal => readCurrent\(r,signal\)/);
 assert.match(docs,/export async function getDoc\(r: Ref\)/);
 assert.match(app,/Global transactions are loaded only by the verified-admin subscription/);
 assert.doesNotMatch(app,/AdminResellerPurchaseNotifications/);
 assert.match(migration,/begin return; end/);
 assert.match(migration,/drop table public\.academic_reseller_purchase_notifications/);
 assert.match(migration,/revoke all on public\.academic_reseller_purchase_notifications/);
});

test('all SDK instances for same project stop network on 402; allow bounded explicit login and recover',async()=>{
 const {createEgressFetch,EGRESS_COOLDOWN_MS}=await import('../src/storage/egressGuard');
 let now=1000000,calls=0,status=402;const clock=()=>now;
 const network=async()=>{calls++;return new Response('{}',{status});};
 const origin='https://egress-test-one.supabase.co';
 const a=createEgressFetch(origin,network,clock),b=createEgressFetch(origin,network,clock);
 const rest=origin+'/rest/v1/academic_documents',login=origin+'/auth/v1/token?grant_type=password';
 assert.equal((await a(rest)).status,402);
 for(let i=0;i<200;i++)assert.equal((await b(rest)).status,402);
 assert.equal((await a(login)).status,402);assert.equal(calls,1);
 now+=60001;status=200;assert.equal((await a(login)).status,200);
 assert.equal((await b(rest)).status,200);assert.equal(calls,3);
 status=402;await a(rest);now+=EGRESS_COOLDOWN_MS+1;status=200;
 assert.equal((await b(rest)).status,200);assert.equal(calls,5);
});
test('guard is isolated by project; a failed probe never indicates recovery',async()=>{
 const {createEgressFetch}=await import('../src/storage/egressGuard');
 let now=2000000,n=0;const clock=()=>now;
 const a='https://egress-test-two.supabase.co',b='https://egress-test-three.supabase.co';
 const fa=createEgressFetch(a,async()=>{n++;return new Response('{}',{status:n===1?402:401});},clock);
 const fb=createEgressFetch(b,async()=>new Response('{}',{status:200}),clock);
 await fa(a+'/rest/v1/x');now+=60001;
 assert.equal((await fa(a+'/auth/v1/token?grant_type=password')).status,401);
 assert.equal((await fa(a+'/rest/v1/x')).status,402);assert.equal(n,2);
 assert.equal((await fb(b+'/rest/v1/x')).status,200);
});
test('server and browser use same transport guard and blocked read is not an empty document',()=>{
 const server=readFileSync('server.ts','utf8'),client=readFileSync('src/storage/client.ts','utf8'),docs=readFileSync('src/storage/documents.ts','utf8');
 assert.equal((server.match(/createClient\(/g)||[]).length,(server.match(/fetch:createEgressFetch/g)||[]).length);
 assert.match(client,/global:\{fetch:createEgressFetch\(url\)\}/);
 assert.match(docs,/assertEgressAvailable\(\);\s*return snapshot\(r.path, undefined\)/);
});
