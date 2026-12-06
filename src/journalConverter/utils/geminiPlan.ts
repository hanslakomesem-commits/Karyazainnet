export const planningSections=['pendahuluan','metode','hasil','pembahasan','kesimpulan'] as const;
export type PlanningSection=typeof planningSections[number];
export type PlanningCandidate={id:number;section:PlanningSection;text:string;retained:boolean;discussionBoundary?:boolean};
export type GeminiSelection=Set<number>&{discussionStartId?:number};
export function boundedCandidates(candidates:PlanningCandidate[]):PlanningCandidate[]{
 // Balanced sampling; no full thesis, identity fields, note definitions or appendices.
 const result:PlanningCandidate[]=[];
 for(const section of planningSections){
  const list=candidates.filter(c=>c.section===section&&c.text.trim());
  const optional=list.filter(c=>!c.retained),kept=list.filter(c=>c.retained);
  const sample=(a:PlanningCandidate[],n:number)=>a.length<=n?a:Array.from({length:n},(_,i)=>a[Math.round(i*(a.length-1)/Math.max(1,n-1))]);
  const boundaries=section==='hasil'?list.filter(c=>c.discussionBoundary):[];
  const hints=sample(boundaries,8),ids=new Set(hints.map(c=>c.id));
  result.push(...hints,...sample(optional.filter(c=>!ids.has(c.id)),22-hints.length),...sample(kept.filter(c=>!ids.has(c.id)),8));
 }
 return result.map(c=>({...c,text:c.text.slice(0,900)}));
}
export function validateGeminiPlan(response:unknown,candidates:PlanningCandidate[]):GeminiSelection{
 const ids=(response as {ids?:unknown})?.ids;
 const allowed=new Set(candidates.map(c=>c.id));
 if(!Array.isArray(ids)||!ids.length||ids.length>35||ids.some(id=>!Number.isSafeInteger(id)||!allowed.has(id))||new Set(ids).size!==ids.length)throw Error('Rencana Gemini tidak valid.');
 const selection:GeminiSelection=new Set(ids);
 const boundary=(response as {discussionStartId?:unknown})?.discussionStartId;
 if(boundary!==undefined&&boundary!==null){
  if(!Number.isSafeInteger(boundary)||!candidates.some(c=>c.id===boundary&&c.section==='hasil'&&c.discussionBoundary))throw Error('Batas pembahasan Gemini tidak sesuai bukti sumber.');
  selection.discussionStartId=boundary as number;
 }
 return selection;
}
export function isEntitlementFailure(error:unknown){
 const e=error as {status?:number;message?:string};
 return [401,402,403].includes(e?.status||0)||/sesi akun|sesi supabase|saldo tertahan|kuota link 7|pemeriksaan kuota supabase|login supabase/i.test(e?.message||'');
}
export async function planOrLocal(candidates:PlanningCandidate[],request:(c:PlanningCandidate[])=>Promise<unknown>,onFailure?:(reason:string)=>void){
 const bounded=boundedCandidates(candidates);
 if(!bounded.length)return null;
 try{return validateGeminiPlan(await request(bounded),bounded);}
 catch(error){if(isEntitlementFailure(error))throw error;const status=(error as {status?:number})?.status;onFailure?.(status?('HTTP '+status):'Koneksi atau format rencana tidak valid');return null;}
}
