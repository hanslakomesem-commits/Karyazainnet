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
