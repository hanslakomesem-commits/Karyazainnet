export const planningSections=['pendahuluan','metode','hasil','pembahasan','kesimpulan'] as const;
export type PlanningSection=typeof planningSections[number];
export type PlanningCandidate={id:number;section:PlanningSection;text:string;retained:boolean};
export function boundedCandidates(candidates:PlanningCandidate[]):PlanningCandidate[]{
 // Balanced sampling; no full thesis, identity fields, note definitions or appendices.
 const result:PlanningCandidate[]=[];
 for(const section of planningSections){
  const list=candidates.filter(c=>c.section===section&&c.text.trim());
  const optional=list.filter(c=>!c.retained),kept=list.filter(c=>c.retained);
  const sample=(a:PlanningCandidate[],n:number)=>a.length<=n?a:Array.from({length:n},(_,i)=>a[Math.round(i*(a.length-1)/Math.max(1,n-1))]);
  result.push(...sample(optional,22),...sample(kept,8));
 }
 return result.map(c=>({...c,text:c.text.slice(0,900)}));
}
export function validateGeminiPlan(response:unknown,candidates:PlanningCandidate[]):Set<number>{
 const ids=(response as {ids?:unknown})?.ids;
 const allowed=new Set(candidates.map(c=>c.id));
 if(!Array.isArray(ids)||!ids.length||ids.length>35||ids.some(id=>!Number.isSafeInteger(id)||!allowed.has(id))||new Set(ids).size!==ids.length)throw Error('Rencana Gemini tidak valid.');
 return new Set(ids);
}
export function isEntitlementFailure(error:unknown){
 const e=error as {status?:number;message?:string};
 return [401,402,403].includes(e?.status||0)||/sesi akun|sesi supabase|saldo tertahan|kuota link 7|pemeriksaan kuota supabase|login supabase/i.test(e?.message||'');
}
export async function planOrLocal(candidates:PlanningCandidate[],request:(c:PlanningCandidate[])=>Promise<unknown>){
 const bounded=boundedCandidates(candidates);
 if(!bounded.length)return null;
 try{return validateGeminiPlan(await request(bounded),bounded);}
 catch(error){if(isEntitlementFailure(error))throw error;return null;}
}
