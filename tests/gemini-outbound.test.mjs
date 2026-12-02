import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOutboundInspector,decodeGeo} from '../server/gemini/outboundInspector.mjs';
test('only fixed public lookup URLs, no credentials; records same IP and country',async()=>{
 let time=0;const calls=[];
 const inspector=makeOutboundInspector({now:()=>time,fetcher:async(url,opts)=>{
  calls.push(url);assert.deepEqual(opts.headers,{Accept:'application/json'});assert.equal(opts.redirect,'error');
  return {ok:true,json:async()=>url.includes('ipify')?{ip:'203.0.113.1'}:{ip:'203.0.113.1',country_code:'SG',country:'Singapore',asn:64500,organization_name:'Example',secret:'ignored'}};
 }});
 const a=await inspector.inspect();assert.equal(a.last.agreement,true);assert.equal(a.last.geoCountryMismatch,false);assert.equal(a.last.geojs.data.asn,'AS64500');assert.ok(!JSON.stringify(a).includes('ignored'));
 await inspector.inspect();assert.equal(calls.length,2);time=300000;await inspector.inspect();assert.equal(calls.length,4);
});
test('different addresses and country are not conflated; partial failure remains visible',async()=>{
 const i=makeOutboundInspector({fetcher:async(url)=>({ok:true,json:async()=>url.includes('ipify')?{ip:'203.0.113.1'}:{ip:'203.0.113.2',country_code:'US'}})});
 const a=await i.inspect();assert.equal(a.last.agreement,false);assert.equal(a.last.geoCountryMismatch,true);
 const j=makeOutboundInspector({fetcher:async(url)=>url.includes('ipify')?{ok:true,json:async()=>({ip:'203.0.113.1'})}:{ok:false,status:429}});
 const b=await j.inspect();assert.equal(b.last.ipify.ip,'203.0.113.1');assert.equal(b.last.geojs.error,'HTTP 429');assert.equal(b.last.agreement,null);
 assert.equal(decodeGeo({ip:'bad'}),null);
});