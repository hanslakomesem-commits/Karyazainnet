// Read-only background refresh. Explicit purchases and user-initiated reads are not throttled.
export const academicRefreshMs=(path:string)=>path.startsWith('daily_stats')?120_000:path==='transactions'?60_000:/\/data\/(wallet|quotas)$/.test(path)?30_000:60_000;
export function quotaRestricted(error:unknown):boolean{
 const e=error as any;return /exceed_egress_quota|exceed.*quota|spend cap|service for this project is restricted|resource-exhausted/i.test([e?.message,e?.details,e?.code,String(error)].join(' '))||e?.status===402||e?.status===429;
}
type Options<T>={read:(signal:AbortSignal)=>Promise<T>;next:(value:T)=>void;fail?:(error:unknown)=>void;interval:()=>number;visible:()=>boolean;listen:(fn:()=>void)=>()=>void;timeoutMs?:number};
export function createVisibleRefresh<T>(o:Options<T>){
 let stopped=false,running=false,queued=false,failures=0,nextAllowed=0;
 let timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined;
 const clear=()=>{if(timer!==undefined){clearTimeout(timer);timer=undefined;}};
 const schedule=(ms:number)=>{clear();if(!stopped&&o.visible())timer=setTimeout(()=>void run(),Math.max(ms,nextAllowed-Date.now(),0));};
 async function run(){
  clear();if(stopped||!o.visible())return;
  if(Date.now()<nextAllowed){schedule(nextAllowed-Date.now());return;}
  if(running){queued=true;return;}
  running=true;queued=false;const request=new AbortController();controller=request;
  const timeout=setTimeout(()=>request.abort(),o.timeoutMs??12_000);
  try{const value=await o.read(request.signal);if(request.signal.aborted)throw Error('Permintaan dibatalkan atau kedaluwarsa');
   if(!stopped&&o.visible()){failures=0;nextAllowed=0;o.next(value);}
  }catch(error){if(!stopped&&o.visible()){failures++;const wait=quotaRestricted(error)?600_000:Math.min(300_000,Math.max(o.interval(),15_000)*2**Math.min(failures-1,4));nextAllowed=Date.now()+wait;o.fail?.(error);}}
  finally{clearTimeout(timeout);controller=undefined;running=false;if(!stopped&&o.visible())schedule(queued?1000:o.interval());}
 }
 const wake=()=>{if(stopped||!o.visible())return;if(running){queued=true;return;}schedule(150);};
 const changed=()=>{if(!o.visible()){clear();queued=false;controller?.abort();}else wake();};
 const unlisten=o.listen(changed);if(o.visible())void run();
 return {wake,stop:()=>{stopped=true;clear();controller?.abort();unlisten();}};
}
export const browserVisibility=()=>typeof document==='undefined'||document.visibilityState!=='hidden';
export function listenVisibility(fn:()=>void){if(typeof document==='undefined')return()=>{};document.addEventListener('visibilitychange',fn);return()=>document.removeEventListener('visibilitychange',fn);}
