import {isIP} from 'node:net';
// Fixed destinations; never forward inbound headers, cookies, Gemini keys or customer data.
const SOURCES={ipify:'https://api.ipify.org/?format=json',geojs:'https://get.geojs.io/v1/ip/geo.json'};
const str=(v,max=120)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,max)||null:null;
const validIP=v=>typeof v==='string'&&isIP(v)?v:null;
export function decodeGeo(body){
 const ip=validIP(body?.ip);
 if(!ip)return null;
 const countryCode=typeof body.country_code==='string'&&/^[A-Z]{2}$/.test(body.country_code)?body.country_code:null;
 const asn=String(body.asn??'').match(/^(?:AS)?([0-9]{1,10})$/i)?.[1]||null;
 return {ip,countryCode,country:str(body.country),asn:asn?'AS'+asn:null,organization:str(body.organization_name||body.organization)};
}
async function query(url,fetcher){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000);
 try{
  const res=await fetcher(url,{method:'GET',headers:{Accept:'application/json'},redirect:'error',signal:controller.signal,cache:'no-store'});
  if(!res.ok)return {body:null,error:'HTTP '+res.status};
  return {body:await res.json(),error:null};
 }catch(e){return {body:null,error:e?.name==='AbortError'?'TIMEOUT':'LOOKUP_FAILED'};}
 finally{clearTimeout(timer);}
}
export function makeOutboundInspector({fetcher=fetch,now=()=>Date.now()}={}){
 let last=null,busy=false,started=null;
 const status=()=>({last,busy,cooldownMs:started===null?0:Math.max(0,300000-(now()-started))});
 async function inspect(){
  if(busy||status().cooldownMs>0)return status();
  busy=true;started=now();
  try{
   const [a,b]=await Promise.all([query(SOURCES.ipify,fetcher),query(SOURCES.geojs,fetcher)]);
   const ip=validIP(a.body?.ip),geo=decodeGeo(b.body);
   // Geo fields describe only the address GeoJS actually observed, never an unrelated address.
   last={checkedAt:new Date(now()).toISOString(),ipify:{ip,error:a.error||(!ip?'INVALID_RESPONSE':null)},geojs:{data:geo,error:b.error||(!geo?'INVALID_RESPONSE':null)},agreement:ip&&geo?ip===geo.ip:null,expectedRegion:'Singapore (configured Render region at audit)',geoCountryMismatch:geo?.countryCode?geo.countryCode!=='SG':null};
   return {...status(),busy:false};
  }finally{busy=false;}
 }
 return {status,inspect};
}
const inspector=makeOutboundInspector();
export const outboundStatus=()=>inspector.status();
export const inspectOutbound=()=>inspector.inspect();
