import {readFileSync} from 'node:fs';
import {lookup} from 'node:dns/promises';
import {connect} from 'node:tls';
export const DIAG_HOST='generativelanguage.googleapis.com';
export const DIAG_VERSION='v1beta';
export const DIAG_MODEL='gemini-3.1-flash-lite';
export const DIAG_PROMPT='Reply with exactly OK.';
const endpoint='https://'+DIAG_HOST;
let sdkVersion=null;
try{sdkVersion=JSON.parse(readFileSync(new URL('../../node_modules/@google/genai/package.json',import.meta.url),'utf8')).version||null;}catch{}
export function diagnosticRuntime(){
 return {node:process.version,sdk:sdkVersion,host:DIAG_HOST,apiVersion:DIAG_VERSION,productionApiVersion:'SDK default / caller options',platform:process.platform,arch:process.arch,environmentApiVersion:['v1','v1beta','v1alpha','beta','alpha'].includes(process.env.GOOGLE_GENAI_API_VERSION)?process.env.GOOGLE_GENAI_API_VERSION:process.env.GOOGLE_GENAI_API_VERSION?'custom (not shown)':null,customEndpointConfigured:!!(process.env.GOOGLE_GEMINI_BASE_URL||process.env.GOOGLE_VERTEX_BASE_URL),proxyConfigured:!!(process.env.HTTPS_PROXY||process.env.HTTP_PROXY||process.env.ALL_PROXY||process.env.https_proxy||process.env.http_proxy||process.env.all_proxy)};
}
const statuses=new Set(['INVALID_ARGUMENT','FAILED_PRECONDITION','PERMISSION_DENIED','UNAUTHENTICATED','RESOURCE_EXHAUSTED','NOT_FOUND','UNAVAILABLE','DEADLINE_EXCEEDED','INTERNAL','UNKNOWN','ABORTED','CANCELLED','OUT_OF_RANGE','UNIMPLEMENTED']);
const reasons=new Set(['API_KEY_INVALID','API_KEY_EXPIRED','API_KEY_SERVICE_BLOCKED','API_KEY_IP_ADDRESS_BLOCKED','API_KEY_HTTP_REFERRER_BLOCKED','SERVICE_DISABLED','BILLING_DISABLED','RATE_LIMIT_EXCEEDED','QUOTA_EXCEEDED','LOCATION_POLICY_VIOLATED','USER_LOCATION_NOT_SUPPORTED','ACCESS_TOKEN_SCOPE_INSUFFICIENT','CONSUMER_INVALID']);
export function providerMetadata(error){
 let body={};
 try{const parsed=JSON.parse(String(error?.message||''));body=parsed?.error||parsed||{};}catch{}
 const candidate=Number(error?.httpStatus||error?.status||body.code||error?.code);
 const httpStatus=Number.isInteger(candidate)&&candidate>=100&&candidate<=599?candidate:null;
 const status=statuses.has(body.status)?body.status:null;
 const reason=Array.isArray(body.details)?body.details.map(x=>x?.reason).find(x=>reasons.has(x))||null:null;
 const c=error?.cause?.code||error?.code;
 const networkCode=['ENOTFOUND','EAI_AGAIN','ECONNRESET','ECONNREFUSED','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN','ERR_TLS_CERT_ALTNAME_INVALID'].includes(c)?c:null;
 return {httpStatus,status,reason,networkCode};
}
export async function runRestProbe(key,signal,fetcher=fetch){
 const response=await fetcher(endpoint+'/'+DIAG_VERSION+'/models/'+DIAG_MODEL+':generateContent',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:[{role:'user',parts:[{text:DIAG_PROMPT}]}],generationConfig:{maxOutputTokens:32,temperature:0}}),signal});
 const body=await response.json().catch(()=>null);
 if(!response.ok){
  // Keep raw provider details only in memory for classification; never log or return them.
  throw Object.assign(new Error(JSON.stringify({error:body?.error||{code:response.status}})),{httpStatus:response.status,status:response.status});
 }
 const text=(body?.candidates||[]).flatMap(c=>c?.content?.parts||[]).filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('');
 return {text,httpStatus:response.status};
}
function timed(p,ms){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),ms);})]).finally(()=>clearTimeout(timer));}
function tlsProbe(){
 return new Promise((resolve,reject)=>{
  const socket=connect({host:DIAG_HOST,port:443,servername:DIAG_HOST,rejectUnauthorized:true});
  const finish=(error)=>{socket.destroy();error?reject(error):resolve();};
  socket.setTimeout(5000,()=>finish(Error('timeout')));
  socket.once('secureConnect',()=>finish());
  socket.once('error',finish);
 });
}
let networkLast=null,networkBusy=false,networkAt=0;
export function networkStatus(){return {last:networkLast,busy:networkBusy,cooldownMs:networkAt?Math.max(0,60000-(Date.now()-networkAt)):0};}
export async function checkNetwork(){
 if(networkBusy||networkStatus().cooldownMs>0)return networkStatus();
 networkBusy=true;networkAt=Date.now();
 const result={checkedAt:new Date().toISOString(),dns:null,tls:null};
 try{
  for(const [name,fn] of [['dns',()=>lookup(DIAG_HOST,{all:true})],['tls',tlsProbe]]){
   const start=Date.now();
   try{await timed(fn(),6000);result[name]={ok:true,latencyMs:Date.now()-start};}
   catch(error){result[name]={ok:false,latencyMs:Date.now()-start,code:providerMetadata(error).networkCode||'NETWORK_CHECK_FAILED'};if(name==='dns')break;}
  }
  networkLast=result;return {...networkStatus(),busy:false};
 }finally{networkBusy=false;}
}
