// Preview isolation for the production project. No change to Neon or Gemini.
export const PRODUCTION_SUPABASE_HOST='pxseiytikiulxincoolh.supabase.co';
export function isGooglePreviewHost(host:string){
 const h=host.toLowerCase().replace(/\.$/,'');
 return h==='ai.studio'||h.endsWith('.ai.studio')||h==='aistudio.google.com'||h.endsWith('.run.app');
}
export function isPreviewOrigin(origin?:string){
 if(!origin)return false;
 try{return isGooglePreviewHost(new URL(origin).hostname);}catch{return false;}
}
export function isPreviewRuntime(env:Record<string,string|undefined>){
 return env.ZAINNET_PREVIEW_MODE==='1'||!!env.K_SERVICE||!!env.GAE_SERVICE;
}
export function productionPreviewBlocked(projectUrl:string,host='',preview=false){
 return new URL(projectUrl).hostname.toLowerCase()===PRODUCTION_SUPABASE_HOST&&(preview||isGooglePreviewHost(host));
}
export function runtimePreviewBlocked(projectUrl:string){
 const host=typeof window==='undefined'?'':window.location.hostname;
 const env=typeof process==='undefined'?{}:process.env;
 return productionPreviewBlocked(projectUrl,host,isPreviewRuntime(env));
}
export const PREVIEW_DB_MESSAGE='Preview pengembangan tidak diizinkan mengakses Supabase produksi ZAIN.NET. Gunakan database pengujian terpisah.';
