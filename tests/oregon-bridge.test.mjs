import test from 'node:test';
import assert from 'node:assert/strict';
import {buildOregonPayload,generateThroughOregon} from '../server/gemini/oregonBridge.mjs';
test('text, system instruction, JSON and image adapt without SDK transport secrets',()=>{
 const body=buildOregonPayload({contents:{parts:[{inlineData:{mimeType:'image/png',data:'AAAA'}},{text:'OCR'}]},config:{systemInstruction:'Use source only',responseMimeType:'application/json',httpOptions:{timeout:3000},abortSignal:new AbortController().signal}});
 assert.deepEqual(body.contents,[{role:'user',parts:[{inlineData:{mimeType:'image/png',data:'AAAA'}},{text:'OCR'}]}]);
 assert.deepEqual(body.systemInstruction,{parts:[{text:'Use source only'}]});
 assert.deepEqual(body.generationConfig,{responseMimeType:'application/json'});
});
test('valid result, single remote call, then immediate provider failure with cooldown',async()=>{
 let calls=0;const secret='test-only-placeholder-not-a-production-secret';
 const ok=await generateThroughOregon({contents:'Test'},{secret,now:()=>1000,fetcher:async(url,opt)=>{calls++;assert.match(url,/onrender.com\/internal\/ai\/generate$/);assert.equal(opt.redirect,'error');return {ok:true,json:async()=>({text:'OK',candidates:[{finishReason:'STOP'}]})};}});
 assert.equal(ok.text,'OK');
 await assert.rejects(generateThroughOregon({contents:'Test'},{secret,now:()=>2000,fetcher:async()=>{calls++;return {ok:false,status:429};}}),/429/);
 await assert.rejects(generateThroughOregon({contents:'Test'},{secret,now:()=>3000,fetcher:async()=>{calls++;throw Error('must not call');}}),/503/);
 assert.equal(calls,2);
});
