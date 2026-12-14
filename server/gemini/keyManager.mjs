import {generateThroughOregon} from './oregonBridge.mjs';
import { GoogleGenAI } from '@google/genai';
import {outboundStatus} from './outboundInspector.mjs';
import {DIAG_HOST,DIAG_VERSION,DIAG_MODEL,DIAG_PROMPT,diagnosticRuntime,providerMetadata,runRestProbe,networkStatus} from './connectionDiagnostic.mjs';

// Server-only credentials. Never export keys, log upstream error bodies, or
// use additional credentials to bypass project quotas/access/billing limits.
export function configuredGeminiKeys(env=process.env){
 const values=[env.GEMINI_API_KEY,...String(env.GEMINI_API_KEYS||'').split(/[\r\n,]+/)];
 for(let i=1;i<=8;i++)values.push(env['GEMINI_API_KEY_BACKUP_'+i]);
 return [...new Set(values.map(v=>String(v||'').trim()).filter(v=>v&&v!=='MY_GEMINI_API_KEY'&&!/^YOUR_/i.test(v)))].slice(0,9);
}
// Managed production mode restored after the Dec 1 comparison.
// Explicit legacy mode remains available only for controlled diagnosis.
export function geminiConnectionMode(env=process.env){return env.GEMINI_CONNECTION_MODE==='legacy-dec01'?'legacy-dec01':'managed';}
export function selectedGeminiKeys(env=process.env){
 return geminiConnectionMode(env)==='managed'?configuredGeminiKeys(env):configuredGeminiKeys({GEMINI_API_KEY:env.GEMINI_API_KEY});
}
export function hasGeminiCredentials(){return !!process.env.LINK7_BRIDGE_SECRET?.trim()||selectedGeminiKeys().length>0;}
export function classifyGeminiFailure(err){
 const raw=String(err?.message||err||'');
 let body={};
 try{body=JSON.parse(raw)?.error||{};}catch{}
 const status=Number(err?.status||err?.code||body.code)||Number(raw.match(/(?:^|\b)(400|401|402|403|404|408|429|500|502|503|504)(?:\b|$)/)?.[1])||0;
 const detail=raw+' '+String(body.status||'')+' '+JSON.stringify(body.details||[]);
 // Restrictions and quota take precedence over credential error patterns.
 if(/user location is not supported|unsupported (?:country|region|location)|location.*not supported/i.test(detail))return {kind:'location',status:400,message:'400 FAILED_PRECONDITION: Lokasi akses Gemini tidak didukung.'};
 if(status===402||/monthly spending cap|billing.*(?:disabled|required)|payment required|prepay credits/i.test(detail))return {kind:'billing',status:status||402,message:'402: Billing atau monthly spending cap Gemini bermasalah.'};
 if(status===429||/RESOURCE_EXHAUSTED|rate limit exceeded|quota exceeded|exceeded your current quota/i.test(detail)){
  const zero=/limit:\s*0\b|free[_ -]?tier/i.test(detail);
  let retryMs=60000;
  const delay=detail.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i)||detail.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  if(delay)retryMs=Math.max(retryMs,Math.ceil(Number(delay[1])*1000));
  if(zero||/per day|daily|per_day/i.test(detail))retryMs=Math.max(retryMs,600000);
  return {kind:'quota',status:429,message:'429 RESOURCE_EXHAUSTED: Kuota Gemini tercapai.'+(zero?' free tier / limit: 0':''),retryMs};
 }
 if(status===401||/\bAPI_KEY_INVALID\b|API key (?:not valid|is invalid|has expired|was reported as leaked|has been revoked)|invalid API key|API_KEY_EXPIRED/i.test(detail))return {kind:'credential',status:401,message:'401 API_KEY_INVALID: Kredensial Gemini tidak valid atau telah dicabut.'};
 if(status===403||/PERMISSION_DENIED|FAILED_PRECONDITION/i.test(detail))return {kind:'access',status:status||403,message:'403 PERMISSION_DENIED: Akses proyek Gemini ditolak.'};
 if(status===404||/NOT_FOUND/i.test(detail))return {kind:'model',status:404,message:'404 NOT_FOUND: Model Gemini tidak tersedia.'};
 if(status===503||/UNAVAILABLE|high demand|overloaded/i.test(detail))return {kind:'capacity',status:503,message:'503 UNAVAILABLE: Gemini sedang sibuk.'};
 if(status===504||status===408||/timeout|DEADLINE_EXCEEDED|AbortError/i.test(detail))return {kind:'timeout',status:504,message:'504 DEADLINE_EXCEEDED: Gemini timeout.'};
 return {kind:'other',status:status||502,message:String(status||502)+': Permintaan Gemini gagal.'};
}
function safeError(info){
 return Object.assign(new Error(info.message),{status:info.status,code:info.status,geminiKind:info.kind});
}
export function makeGeminiKeyManager({mode='managed',keys=()=>configuredGeminiKeys(),createClient=(key,options)=>new GoogleGenAI({...options,apiKey:key}),now=()=>Date.now(),logger=(message)=>console.warn(message),restProbe=runRestProbe}={}){
 let currentKeys=[],disabled=new Set(),preferred=0,gate=null;
 let evidence=new Map(),diagnosticEvidence=new Map(),probeBusy=false,lastProbeAt=null;
 const probeModel=DIAG_MODEL;
 const record=(slot,kind,model,started,source,httpStatus)=>evidence.set(slot,{kind,model:String(model||'').slice(0,100),checkedAt:new Date(now()).toISOString(),latencyMs:Math.max(0,now()-started),source,httpStatus});
 const counters={requests:0,success:0,credentialFailures:0,failovers:0};
 function sync(){
  const next=mode==='legacy-dec01'?keys().slice(0,1):keys();
  if(next.length!==currentKeys.length||next.some((k,i)=>k!==currentKeys[i])){
   currentKeys=[...next];disabled=new Set();preferred=0;gate=null;evidence=new Map();diagnosticEvidence=new Map();
  }
 }
 function activeGate(){
  if(gate&&gate.until>now())return gate;
  gate=null;return null;
 }
 function status(){
  sync();const blocked=activeGate();
  return {configured:currentKeys.length,available:currentKeys.length-disabled.size,activeSlot:currentKeys.length&&!disabled.has(preferred)?preferred+1:null,blocked:blocked?.info.kind||null,retryAfterMs:blocked?Math.max(0,blocked.until-now()):0,stats:{...counters}};
 }
 function health(){
  const state=status();
  return {...state,version:'V3.1',outbound:outboundStatus(),runtime:diagnosticRuntime(),network:networkStatus(),connectionMode:mode,model:probeModel,probeBusy,probeCooldownMs:lastProbeAt===null?0:Math.max(0,60000-(now()-lastProbeAt)),slots:currentKeys.map((_,i)=>({slot:i+1,preferred:i===preferred&&!disabled.has(i),disabled:disabled.has(i),last:evidence.get(i)||null,diagnostics:diagnosticEvidence.get(i)||{}}))};
 }
 // Fixed synthetic prompt only; never accept customer text or a model override.
 // Do not probe other keys during a provider restriction/cooldown.
 async function probe(slotNumber,transport='sdk'){
  if(!['sdk','rest'].includes(transport))throw safeError({kind:'configuration',status:400,message:'Transport diagnostik tidak valid.'});
  sync();
  const i=slotNumber-1;
  if(!Number.isInteger(slotNumber)||i<0||i>=currentKeys.length)throw safeError({kind:'configuration',status:400,message:'Nomor slot API key tidak tersedia.'});
  if(activeGate())throw safeError(gate.info);
  if(disabled.has(i))throw safeError({kind:'credential',status:409,message:'Kredensial telah ditolak; perbarui konfigurasi Render sebelum tes ulang.'});
  if(probeBusy||lastProbeAt!==null&&now()-lastProbeAt<60000)throw safeError({kind:'probe_cooldown',status:429,message:'Tes kesehatan dibatasi satu kali per 60 detik.'});
  probeBusy=true;lastProbeAt=now();
  const started=now(),controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
   let response;
   if(transport==='rest')response=await restProbe(currentKeys[i],controller.signal);
   else{
    const client=createClient(currentKeys[i],{vertexai:false,apiVersion:DIAG_VERSION,httpOptions:{baseUrl:'https://'+DIAG_HOST,apiVersion:DIAG_VERSION,timeout:12000,retryOptions:{attempts:1}}});
    response=await client.models.generateContent({model:probeModel,contents:[{role:'user',parts:[{text:DIAG_PROMPT}]}],config:{maxOutputTokens:32,temperature:0,abortSignal:controller.signal,httpOptions:{timeout:12000,retryOptions:{attempts:1}}}});
   }
   const matched=typeof response?.text==='string'&&response.text.trim()==='OK';
   const nonempty=typeof response?.text==='string'&&!!response.text.trim();
   const kind=matched?'ok':nonempty?'unexpected_response':'empty_response';
   record(i,kind,probeModel,started,'probe',response.httpStatus||200);
   diagnosticEvidence.set(i,{...(diagnosticEvidence.get(i)||{}),[transport]:{...evidence.get(i),transport,apiVersion:DIAG_VERSION,providerHttpStatus:response.httpStatus||null,providerStatus:null,providerReason:null,networkCode:null,expectedResponse:matched}});

  }catch(error){
   const info=classifyGeminiFailure(error);
   const meta=providerMetadata(error);
   record(i,info.kind,probeModel,started,'probe',info.status);
   diagnosticEvidence.set(i,{...(diagnosticEvidence.get(i)||{}),[transport]:{...evidence.get(i),transport,apiVersion:DIAG_VERSION,providerHttpStatus:meta.httpStatus,providerStatus:meta.status,providerReason:meta.reason,networkCode:meta.networkCode,expectedResponse:false}});
   if(info.kind==='credential')disabled.add(i);
   if(['quota','billing','location','access'].includes(info.kind))gate={info,until:now()+(info.retryMs||300000)};
  }finally{clearTimeout(timer);probeBusy=false;}
  return health();
 }
 function create(options={}){
  // Avoid passing keys through options, even if a legacy caller accidentally does so.
  const {apiKey:_ignored,...safeOptions}=options;
  let legacyClient=null,legacyKey=null;
  return {models:{async generateContent(params){
   sync();
   if(!currentKeys.length)throw safeError({kind:'configuration',status:503,message:'503: GEMINI_API_KEY belum dikonfigurasi.'});
   if(activeGate())throw safeError(gate.info);
   const slots=currentKeys.map((_,i)=>i).filter(i=>!disabled.has(i));
   slots.sort((a,b)=>a===preferred?-1:b===preferred?1:a-b);
   if(!slots.length)throw safeError({kind:'credential',status:401,message:'401 API_KEY_INVALID: Semua kredensial Gemini perlu diperiksa admin.'});
   // Limit to one request per credential in this call. SDK retries are disabled;
   // existing endpoint-level timeout/availability handling remains responsible.
   let last;
   for(const slot of slots){
    if(disabled.has(slot))continue;
    if(activeGate())throw safeError(gate.info);
    if(params?.config?.abortSignal?.aborted)throw safeError({kind:'timeout',status:504,message:'504: Permintaan Gemini dibatalkan.'});
    counters.requests++;
    const started=now();
    try{
     let result;
     if(mode==='legacy-dec01'){
      // Same single-key SDK construction and original caller payload as Dec 1.
      // Retain bounded SDK retries, sanitized error reporting and provider gate.
      if(!legacyClient||legacyKey!==currentKeys[slot]){
       legacyKey=currentKeys[slot];
       legacyClient=createClient(legacyKey,{...safeOptions,httpOptions:{...safeOptions.httpOptions,retryOptions:{attempts:1}}});
      }
      result=await legacyClient.models.generateContent(params);
     }else{
      const client=createClient(currentKeys[slot],safeOptions);
      result=await client.models.generateContent({...params,config:{...(params.config||{}),httpOptions:{...(safeOptions.httpOptions||{}),...(params.config?.httpOptions||{}),retryOptions:{attempts:1}}}});
     }
     preferred=slot;counters.success++;record(slot,'ok',params.model,started,'request',200);return result;
    }catch(error){
     const info=classifyGeminiFailure(error);last=info;record(slot,info.kind,params.model,started,'request',info.status);
     if(info.kind==='credential'){
      disabled.add(slot);counters.credentialFailures++;
      if(slots.some(i=>i!==slot&&!disabled.has(i)))counters.failovers++;
      logger('[Gemini manager] Credential slot '+(slot+1)+' rejected; disabled until configuration/restart.');
      continue;
     }
     // A restriction or shared quota issue is NOT fixed by key rotation.
     // A global gate also stops other routes/model loops from immediately
     // sending more upstream traffic after a quota or access rejection.
     if(['quota','billing','location','access'].includes(info.kind)){
      gate={info,until:now()+(info.retryMs||300000)};
      logger('[Gemini manager] Upstream '+info.kind+'; all credential retries paused.');
     }
     throw safeError(info);
    }
   }
   throw safeError(last||{kind:'credential',status:401,message:'401 API_KEY_INVALID: Tidak ada kredensial aktif.'});
  }}};
 }
 return {create,status,health,probe};
}
const manager=makeGeminiKeyManager({mode:geminiConnectionMode(),keys:()=>selectedGeminiKeys()});
// Production uses one Oregon connection for every managed caller. Diagnostics
// still test original Singapore slots; never rotate regions/keys after a quota rejection.
export const createManagedGemini=options=>process.env.ZAIN_LINK7_TEST_ONLY==='1'?manager.create(options):({models:{generateContent:params=>generateThroughOregon({...params,config:{...params.config,httpOptions:{...options?.httpOptions,...params.config?.httpOptions}}})}});
export const getGeminiManagerStatus=()=>manager.status();

export const getGeminiHealth=()=>manager.health();
export const probeGeminiHealth=(slot,transport)=>manager.probe(slot,transport);
