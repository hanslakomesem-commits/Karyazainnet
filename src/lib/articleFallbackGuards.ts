// Context, not paragraph style alone, determines bibliography membership.
export function bibliographyBlockIndices(items:{text:string}[]):Set<number>{
 let start=-1;
 let body=false;
 for(let i=0;i<items.length;i++){
  const t=items[i].text.trim();
  if(/^BAB\s+(?:IV|V|4|5)\b/i.test(t)&&!/[.…]{3,}\s*\d+\s*$/.test(t))body=true;
  if(body&&/^(?:DAFTAR\s+(?:RUJUKAN|PUSTAKA|REFERENSI)|REFERENCES|BIBLIOGRAPHY)\s*[:.]?$/i.test(t))start=i;
  if(start>=0&&/^(?:LAMPIRAN(?:[- ]LAMPIRAN)?(?:\s+\d+.*)?|PERNYATAAN\s+KEASLIAN(?:\s+(?:TULISAN|SKRIPSI))?|RIWAYAT\s+HIDUP|CURRICULUM VITAE)\s*[:.]?$/i.test(t)){
   return new Set(Array.from({length:i-start},(_,j)=>start+j));
  }
 }
 return start<0?new Set():new Set(Array.from({length:items.length-start},(_,j)=>start+j));
}
export const isFrontMatterEnd=(s:string)=>/^(?:KATA\s+PENGANTAR|PRAKATA|ACKNOWLEDGEMENTS?|MOTTO|MOTO|PERSEMBAHAN|PEDOMAN\s+TRANSLITERASI(?:\s+ARAB[-– ]LATIN)?)\s*[:.]?$/i.test(s.trim());
export function fallbackBodyBudget(targetPages:number,frontWords:number,referenceWords:number):number{
 // Reserve real front matter and bibliography; footnotes/layout need additional space.
 const target=Math.max(8,Math.min(30,targetPages||18));
 return Math.max(900,Math.round((target-1)*285-frontWords-referenceWords-250));
}
export function nextMeasuredBudgetScale(scale:number,target:number,actual:number):number{
 return Math.max(.25,Math.min(2.5,scale*Math.max(.48,Math.min(1.6,(target-1)/Math.max(1,actual-1)))));
}
