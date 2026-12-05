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
 const proseStart=/(?:^|[.!?]\s+)(?=(?:Penelitian\s+ini|Penelitian\s+tersebut|Studi\s+ini|Kajian\s+ini|Tujuan\s+penelitian|Latar\s+belakang\s+penelitian|Penelitian\s+dilatarbelakangi|Metode\s+(?:yang|penelitian)|Hasil\s+penelitian|Berdasarkan\s+hasil|This\s+(?:study|research)|The\s+(?:study|research|purpose|aim|objective))\b)/i;
 for(const raw of blocks){
  let text=raw.trim();if(!text)continue;
  if(isFrontMatterEnd(text))break;
  // Some Word styles flatten a keyword paragraph into the preceding identification block.
  const keyword=text.match(/(?:^|\s)(?:kata\s*kunci|key\s*words?)\s*[:：]\s*/i);
  if(keyword&&keyword.index!==undefined){
   const keyStart=keyword.index+keyword[0].length;
   const tail=text.slice(keyStart);
   const next=tail.match(/\s+(?=(?:Penelitian\s+ini|Penelitian\s+tersebut|Penelitian\s+dilatarbelakangi|Studi\s+ini|Kajian\s+ini|Tujuan\s+penelitian|Latar\s+belakang\s+penelitian|Metode\s+(?:yang|penelitian)|Hasil\s+penelitian|Berdasarkan\s+hasil|This\s+(?:study|research)|The\s+(?:study|research|purpose|aim|objective))\b)/i);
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


type AbstractLanguage='abstrakIndo'|'abstrakEnglish';
// Normalize only headings, not abstract contents. Reject TOC leaders and page suffixes.
export function localAbstractHeading(raw:string):{language:AbstractLanguage;rest:string}|null{
 const line=raw.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g,'').trim().replace(/^#{1,6}\s*/,'').replace(/^[*_]{1,3}\s*/,'');
 if(/(?:[.…·]\s*){3,}|\t\s*(?:\d+|[ivxlcdm]+)\s*$/i.test(line))return null;
 const m=line.match(/^(A\s*B\s*S\s*T\s*R\s*A\s*K|A\s*B\s*S\s*T\s*R\s*A\s*C\s*T|RINGKASAN|SUMMARY)\b(?:\s*(?:\((?:BAHASA\s+)?(?:INDONESIA|INGGRIS|ENGLISH)\)|(?:BAHASA\s+)?(?:INDONESIA|INGGRIS|ENGLISH)|IN\s+ENGLISH))?\s*(?:[*_]{1,3})?\s*(.*)$/i);
 if(!m)return null;
 const remainder=m[2].trim();
 const language:AbstractLanguage=/abstract|summary|inggris|english/i.test(line.slice(0,line.length-m[2].length).replace(/\s/g,''))?'abstrakEnglish':'abstrakIndo';
 // An inline body requires a colon/dash or an unmistakable structured-abstract label.
 if(!remainder||/^[.:：]$/.test(remainder))return {language,rest:''};
 const delim=remainder.match(/^[:：–—-]\s*(.*)$/);
 if(delim&&delim[1].trim()&&!/^(?:\d+|[ivxlcdm]+)$/i.test(delim[1].trim()))return {language,rest:delim[1]};
 return null;
}
const abstractBoundary=(s:string)=>isFrontMatterEnd(s)||/^(?:DAFTAR\s+(?:ISI|TABEL|GAMBAR|LAMPIRAN|PUSTAKA|RUJUKAN)|TABLE OF CONTENTS|HALAMAN\s+(?:PERSETUJUAN|PENGESAHAN)|LEMBAR\s+(?:PERSETUJUAN|PENGESAHAN)|BAB\s+(?:I|II|III|IV|V|[1-5])(?:\b|$))\s*/i.test(s.trim());
// Independent front-matter pass. A TOC mention is not a real abstract heading.
// A candidate must contain substantive paragraphs, not just metadata/keywords.
export function recoverLocalAbstract(raw:string,author:string,language:AbstractLanguage):{body:string;keywords:string[]}{
 const lines=String(raw||'').slice(0,60000).replace(/\r\n?/g,'\n').split('\n');
 const candidates:{body:string;keywords:string[]}[]=[];
 let insideToc=false;
 for(let i=0;i<lines.length;i++){
  const line=lines[i].trim();
  if(/^DAFTAR\s+ISI\s*$/i.test(line))insideToc=true;
  if(/^BAB\s+(?:I|1)(?:\s+PENDAHULUAN)?\s*$/i.test(line)){
   const following=lines.slice(i+1,i+12).filter(x=>x.trim()).join(' ');
   if(!insideToc||following.split(/\s+/).length>=35&&!/[.…]{3,}/.test(following))break;
  }
  const h=localAbstractHeading(line);
  if(!h||h.language!==language)continue;
  const blocks:string[]=[];
  if(h.rest)blocks.push(h.rest);
  let current:string[]=[];
  const flush=()=>{if(current.length)blocks.push(current.join(' ').trim());current=[];};
  for(let j=i+1;j<Math.min(lines.length,i+160);j++){
   const value=lines[j].trim();
   if(localAbstractHeading(value)||abstractBoundary(value))break;
   if(!value){flush();continue;}
   if(/^(?:\d{1,4}|[ivxlcdm]{1,8})$/i.test(value))continue;
   if(/[.…]{3,}\s*(?:\d+|[ivxlcdm]+)\s*$/i.test(value)){flush();continue;}
   if(/^(?:kata\s*kunci|key\s*words?)\s*[:：]/i.test(value)){flush();blocks.push(value);continue;}
   current.push(value);
  }
  flush();
  const clean=cleanLocalAbstract(blocks,author);
  if(clean.body.split(/\s+/).length>=20 && !/^[\s\d.]*$/.test(clean.body))candidates.push(clean);
 }
 // Prefer a credible candidate with keywords; avoid selecting entire accidental long spans.
 return candidates.sort((a,b)=>Number(!!b.keywords.length)-Number(!!a.keywords.length)||Math.min(b.body.length,2400)-Math.min(a.body.length,2400))[0]||{body:'',keywords:[]};
}
// Last resort: build a clearly labelled REVIEW draft using complete original paragraphs.
// No synthetic sentences, numbers, keywords, or guessed citations.
export function sourceExcerptAbstract(sections:Record<string,string>):string{
 const chosen:string[]=[];let count=0;
 for(const key of ['pendahuluan','metode','hasil','kesimpulan']){
  const candidates=String(sections[key]||'').split(/\n\s*\n/).map(s=>s.trim()).filter(s=>!s.startsWith('[[ZAIN_TABLE]]')&&s.split(/\s+/).length>=15&&s.split(/\s+/).length<=110&&!/\[\^\d+\]|\[\[FN|<sup/i.test(s)&&!localAbstractHeading(s)&&!abstractBoundary(s)&&! /^(?:tabel|gambar|foto|daftar)\b/i.test(s));
  const match=candidates.find(s=>count+s.split(/\s+/).length<=300&&!chosen.includes(s));
  if(match){chosen.push(match);count+=match.split(/\s+/).length;}
 }
 // Avoid presenting only an introduction as an abstract.
 return chosen.length>=3?chosen.join('\n\n'):'';
}
