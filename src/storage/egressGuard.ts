import {runtimePreviewBlocked,PREVIEW_DB_MESSAGE} from './previewPolicy';
// Shared transport circuit breaker. No credentials or response payloads are persisted.
export const EGRESS_COOLDOWN_MS=30*60_000;
const LOGIN_PROBE_MS=60_000;
type StorageLike=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
type Fetcher=typeof fetch;
type State={until:number;loginAfter:number;probe:boolean;generation:number};
const states=new Map<string,State>();
function state(origin:string){let s=states.get(origin);if(!s){s={until:0,loginAfter:0,probe:false,generation:0};states.set(origin,s);}return s;}
function store():StorageLike|undefined{try{return typeof window==='undefined'?undefined:window.localStorage;}catch{return undefined;}}
function persisted(s:State,key:string,storage?:StorageLike){try{s.until=Math.max(s.until,Number(storage?.getItem(key))||0);}catch{}}
function save(s:State,key:string,storage?:StorageLike){try{if(s.until)storage?.setItem(key,String(s.until));else storage?.removeItem(key);}catch{}}
export function createEgressFetch(projectUrl:string,network:Fetcher=(input,init)=>globalThis.fetch(input,init),clock=Date.now,storage=store()):Fetcher{
 const origin=new URL(projectUrl).origin,key='zain_supabase_egress_v2:'+origin,s=state(origin);
 const restricted=()=>new Response(JSON.stringify({code:'exceed_egress_quota',message:'Service for this project is restricted: exceed_egress_quota (ZAIN.NET cooldown)'}),{status:402,headers:{'Content-Type':'application/json','Retry-After':String(Math.max(1,Math.ceil((s.until-clock())/1000)))}});
 return async(input,init)=>{
  const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,origin);
  if(url.origin!==origin||!/^\/(?:rest|auth|storage)\/v1(?:\/|$)/.test(url.pathname))return network(input,init);
  if(runtimePreviewBlocked(projectUrl))return new Response(JSON.stringify({code:'preview_database_disabled',message:PREVIEW_DB_MESSAGE}),{status:403,headers:{'Content-Type':'application/json'}});
  persisted(s,key,storage);
  const isLogin=url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password';
  const now=clock();
  const recovering=s.until!==0;
  if(s.probe)return restricted();
  if(s.until>now&&(!isLogin||s.loginAfter>now))return restricted();
  if(recovering){s.probe=true;if(isLogin)s.loginAfter=now+LOGIN_PROBE_MS;}
  const generation=s.generation;
  try{
   const response=await network(input,init);
   if(response.status===402){
    // Do not extend the cooldown for locally suppressed requests.
    s.until=clock()+EGRESS_COOLDOWN_MS;s.loginAfter=Math.max(s.loginAfter,clock()+LOGIN_PROBE_MS);s.generation++;save(s,key,storage);
   }else if(recovering&&generation===s.generation&&response.ok){
    s.until=0;save(s,key,storage);
   }else if(recovering&&generation===s.generation){
    // A failed probe is not evidence of recovery.
    s.until=Math.max(s.until,clock()+LOGIN_PROBE_MS);save(s,key,storage);
   }
   return response;
  }catch(error){
   if(recovering&&generation===s.generation){s.until=Math.max(s.until,clock()+LOGIN_PROBE_MS);save(s,key,storage);}
   throw error;
  }finally{if(recovering)s.probe=false;}
 };
}
export function egressBlocked(projectUrl:string,now=Date.now()){
 const origin=new URL(projectUrl).origin,s=state(origin);
 persisted(s,'zain_supabase_egress_v2:'+origin,store());return s.until>now;
}
