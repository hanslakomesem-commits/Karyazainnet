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
