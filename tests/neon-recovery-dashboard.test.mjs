import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNeonRecovery,parseAccount} from '../src/utils/neonRecovery.mjs';
const a={account_role:'admin',wallet_status:'MATCHED',snapshot_balance:65000,captured_at:'2026-12-14T14:05:43Z',transactions_enabled:false};
const session={user:{email:'test@example.com',emailVerified:true}};
const reply=(v,status=200)=>new Response(JSON.stringify(v),{status});
test('OTP verifies with server session and read-only RPC',async()=>{
 const calls=[];const api=createNeonRecovery(async(url,options)=>{calls.push([url,options]);if(url.endsWith('/sign-in/email-otp'))return reply({});if(url.endsWith('/get-session'))return reply(session);if(url.endsWith('/token'))return reply({token:'aaa.bbb.ccc'});return reply(a);});
 assert.equal((await api.verifyOtp('test@example.com','123456')).snapshot_balance,65000);
 assert.equal(calls.length,4);assert.equal(calls[3][1].headers.Authorization,'Bearer aaa.bbb.ccc');assert.equal(calls[3][1].credentials,'omit');
});
test('rejects session email mismatch and unverified identity',async()=>{await assert.rejects(createNeonRecovery(async()=>reply(session)).account('other@example.com'));await assert.rejects(createNeonRecovery(async()=>reply({user:{email:'test@example.com',emailVerified:false}})).account());});
test('rejects invalid JWT and rejected RPC',async()=>{await assert.rejects(createNeonRecovery(async u=>reply(u.endsWith('/get-session')?session:{token:'bad'})).account());await assert.rejects(createNeonRecovery(async u=>u.endsWith('/get-session')?reply(session):u.endsWith('/token')?reply({token:'a.b.c'}):reply({},403)).account());});
test('never promotes transaction capability, unknown balance is null',()=>{assert.throws(()=>parseAccount({...a,transactions_enabled:true}));assert.throws(()=>parseAccount({...a,account_role:'owner'}));assert.throws(()=>parseAccount({...a,wallet_status:'REVIEW'}));assert.equal(parseAccount({...a,wallet_status:'REVIEW',snapshot_balance:null}).snapshot_balance,null);});
test('OTP send and logout use cookie auth and no cached tokens',async()=>{const calls=[];const api=createNeonRecovery(async(u,o)=>{calls.push([u,o]);return reply({});});await api.sendOtp(' TEST@example.com ');await api.signOut();assert.deepEqual(JSON.parse(calls[0][1].body),{email:'test@example.com',type:'sign-in'});assert.ok(calls.every(c=>c[1].credentials==='include'&&c[1].cache==='no-store'));});

test('temporary database failure retries fresh verified session, no cached identity',async()=>{
 let rpc=0,tokens=0,sessions=0;
 const api=createNeonRecovery(async(u)=>{
  if(u.endsWith('/get-session')){sessions++;return reply(session);}
  if(u.endsWith('/token')){tokens++;return reply({token:'aaa.bbb.ccc'});}
  rpc++;return rpc===1?reply({},503):reply(a);
 },async()=>{});
 assert.equal((await api.account('test@example.com')).account_role,'admin');
 assert.deepEqual([sessions,tokens,rpc],[2,2,2]);
});
test('401 refresh is bounded; 403 stays denied and never returns cached identity',async()=>{
 for(const status of [401,403]){
  let rpc=0;const api=createNeonRecovery(async(u)=>u.endsWith('/get-session')?reply(session):u.endsWith('/token')?reply({token:'aaa.bbb.ccc'}):(rpc++,reply({},status)),async()=>{});
  await assert.rejects(api.account(),new RegExp('HTTP '+status));
  assert.equal(rpc,status===401?2:1);
 }
});
test('network errors retry once, OTP sending never automatically retried',async()=>{
 let calls=0;const api=createNeonRecovery(async()=>{calls++;throw Error('network');},async()=>{});
 await assert.rejects(api.account(),/Koneksi Neon/);assert.equal(calls,2);
 await assert.rejects(api.sendOtp('test@example.com'));assert.equal(calls,3);
});
test('retry never accepts an account switched in another tab',async()=>{
 let count=0;const api=createNeonRecovery(async(u)=>{
 if(u.endsWith('/get-session'))return reply(++count===1?session:{user:{email:'other@example.com',emailVerified:true}});
 if(u.endsWith('/token'))return reply({token:'aaa.bbb.ccc'});
 return reply({},503);
 },async()=>{});
 await assert.rejects(api.account('test@example.com'),/Email sesi berbeda/);
});

test('password login sends remember preference, verifies same identity and RPC',async()=>{
 const calls=[];const api=createNeonRecovery(async(url,options)=>{calls.push([url,options]);if(url.endsWith('/sign-in/email'))return reply({});if(url.endsWith('/get-session'))return reply(session);if(url.endsWith('/token'))return reply({token:'aaa.bbb.ccc'});return reply(a);});
 assert.equal((await api.signInPassword(' TEST@example.com ','example-new-password',true)).account_role,'admin');
 assert.deepEqual(JSON.parse(calls[0][1].body),{email:'test@example.com',password:'example-new-password',rememberMe:true});
 assert.equal(calls[0][1].credentials,'include');assert.equal(calls.length,4);
});
test('rejected password does not read an old session',async()=>{
 let calls=0;const api=createNeonRecovery(async()=>{calls++;return reply({},401);});
 await assert.rejects(api.signInPassword('test@example.com','incorrect'),/tidak dapat diverifikasi/);assert.equal(calls,1);
});
test('reset sends purpose-specific code, submits once, never creates local session',async()=>{
 const calls=[];const api=createNeonRecovery(async(url,options)=>{calls.push([url,options]);return reply({success:true});});
 await api.sendPasswordReset(' TEST@example.com ');await api.resetPassword('test@example.com','123456','example-new-password');
 assert.ok(calls[0][0].endsWith('/email-otp/request-password-reset'));assert.ok(calls[1][0].endsWith('/email-otp/reset-password'));
 assert.deepEqual(JSON.parse(calls[1][1].body),{email:'test@example.com',otp:'123456',password:'example-new-password'});
 await assert.rejects(api.resetPassword('test@example.com','123456','short'),/8–128/);assert.equal(calls.length,2);
});
