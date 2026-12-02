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

// Remove only clearly identified thesis front matter before the first abstract prose.
// Retain research sentences verbatim, including names, dates and numbers in the findings.
export function cleanLocalAbstract(blocks:string[],author:string):{body:string;keywords:string[]}{
 const body:string[]=[];let keywords:string[]=[];let started=false;
 const canonical=(s:string)=>s.normalize('NFKC').toLocaleLowerCase('id').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const name=canonical(author||'');
 const proseStart=/(?:^|[.!?]\s+)(?=(?:Penelitian\s+ini|Penelitian\s+tersebut|Studi\s+ini|Kajian\s+ini|Tujuan\s+penelitian|Latar\s+belakang\s+penelitian|Penelitian\s+dilatarbelakangi|This\s+(?:study|research)|The\s+(?:study|research|purpose|aim|objective))\b)/i;
 for(const raw of blocks){
  let text=raw.trim();if(!text)continue;
  if(isFrontMatterEnd(text))break;
  // Some Word styles flatten a keyword paragraph into the preceding identification block.
  const keyword=text.match(/(?:^|\s)(?:kata\s*kunci|key\s*words?)\s*[:：]\s*/i);
  if(keyword&&keyword.index!==undefined){
   const keyStart=keyword.index+keyword[0].length;
   const tail=text.slice(keyStart);
   const next=tail.match(/\s+(?=(?:Penelitian\s+ini|Studi\s+ini|This\s+(?:study|research)|The\s+(?:study|research))\b)/i);
   const keywordText=next&&next.index!==undefined?tail.slice(0,next.index):tail;
   if(!keywords.length)keywords=keywordText.split(/[,;]/).map(x=>x.trim().replace(/[.]$/,'')).filter(Boolean);
   text=(text.slice(0,keyword.index)+' '+(next&&next.index!==undefined?tail.slice(next.index):'')).trim();
  }
  if(!text)continue;
  if(!started){
   const academicIdentity=/\b(?:skripsi|thesis|tugas\s+akhir)\b/i.test(text)&&/\b(?:program\s+studi|fakultas|universitas|pembimbing|supervisor|faculty|university)\b/i.test(text);
   const beginsName=name&&canonical(text).startsWith(name+' ');
   const citationHeader=/^.{2,110}[,.\s]+(?:19|20)\d{2}[.,]\s+/i.test(text);
   const separateMetadata=/^(?:nama(?:\s+mahasiswa)?|nim|program\s+studi|fakultas|universitas|dosen\s+pembimbing|pembimbing|supervisor|faculty|university)\s*[:.]?\s+/i.test(text);
   if(academicIdentity&&(beginsName||citationHeader||/^(?:skripsi|thesis)\b/i.test(text))){
    const m=text.match(proseStart);
    if(m&&m.index!==undefined&&m.index>0)text=text.slice(m.index+m[0].length).trim();else continue;
   }else if(separateMetadata||(beginsName&&citationHeader))continue;
  }
  if(text){body.push(text);started=true;}
 }
 return {body:body.join('\n\n'),keywords};
}
