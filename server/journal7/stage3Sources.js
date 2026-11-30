// Link 7 only: conservative extraction. Never invent authors, dates or page numbers.
// Keep original bibliography wording; this is not a general citation-style converter.
const heading=/^(?:DAFTAR\s+(?:PUSTAKA|RUJUKAN|REFERENSI)|REFERENSI|REFERENCES|BIBLIOGRAPHY)\s*[:.]?$/i;
const endHeading=/^(?:LAMPIRAN(?:\s+(?:\d+|[IVX]+))?|APPENDI(?:X|CES)|DAFTAR\s+RIWAYAT\s+HIDUP|RIWAYAT\s+HIDUP|BIODATA\s+PENULIS|CURRICULUM\s+VITAE|DOKUMENTASI\s+PENELITIAN)\s*[:.]?$/i;
const yearPattern=/\b(?:18|19|20)\d{2}[a-z]?\b/i;
const normalize=s=>String(s||'').replace(/\s+/g,' ').trim();
const noNumber=s=>s.replace(/^(?:\[\d+\]|\d+[.)])\s+/,'');
const canonical=s=>normalize(s).toLocaleLowerCase('id');
const authorStart=s=>/^[\p{Lu}][\p{L}\p{M}'’.-]+(?:[ ,.]|$)/u.test(noNumber(s));
function looksStart(s){
 const t=noNumber(s);
 if(!authorStart(t)&&!/^\d+[.)]\s+/.test(s))return false;
 const m=t.slice(0,140).match(yearPattern);
 return !!m && m.index>1;
}
function parseBlock(lines){
 const entries=[];let current='';
 const flush=()=>{
  const t=normalize(current);
  if(t.length>=18&&yearPattern.test(t))entries.push(t);
  current='';
 };
 for(const raw of lines){
  const line=raw.trim();
  if(!line||/^\d{1,4}$/.test(line)||/^[ivxlcdm]{1,8}$/i.test(line))continue;
  if(heading.test(line))continue;
  if(endHeading.test(line)||/^LAMPIRAN\s+\d+\s*[:.-]/i.test(line))break;
  const next=looksStart(line);
  const numbered=/^(?:\[\d+\]|\d+[.)])\s+/.test(line);
  // A hanging indent typically marks a continuation. If line wrapping is ambiguous,
  // prefer keeping text together rather than inventing a split.
  const indent=raw.length-raw.trimStart().length;
  if(current&&next&&(numbered||indent<=3||/[.!?]\s*$/.test(current)))flush();
  if(!current&&!next)continue;
  current+=(current?' ':'')+line;
 }
 flush();
 return Array.from(new Map(entries.map(e=>[canonical(noNumber(e)),noNumber(e)])).values());
}
export function extractStage3Sources(rawText){
 const lines=String(rawText||'').replace(/\r/g,'').replace(/\f/g,'\n').split('\n');
 const blocks=[];
 for(let i=0;i<lines.length;i++){
  if(!heading.test(lines[i].trim()))continue;
  let end=i+1;
  for(;end<lines.length;end++){
   const s=lines[end].trim();
   if(endHeading.test(s)||/^LAMPIRAN\s+\d+\s*[:.-]/i.test(s)||/^BAB\s+(?:I|II|III|IV|V|VI|[1-6])\s*$/i.test(s))break;
  }
  const entries=parseBlock(lines.slice(i+1,end));
  blocks.push({start:i,end,entries});
 }
 // Ignore a table-of-contents hit; choose the most substantial bibliography block.
 blocks.sort((a,b)=>b.entries.length-a.entries.length||b.start-a.start);
 const best=blocks[0];
 const references=best?.entries||[];
 const prefix=best?lines.slice(0,best.start):lines;
 let chapterStart=-1;
 for(let i=0;i<prefix.length;i++)if(/^\s*(?:BAB\s+(?:V|5)(?:\s+PENUTUP)?|KESIMPULAN(?:\s+DAN\s+SARAN)?|PENUTUP)\s*$/i.test(prefix[i]))chapterStart=i;
 const conclusionSource=chapterStart>=0?prefix.slice(chapterStart).join('\n').slice(0,14000):'';
 return {references,conclusionSource};
}
function escapeRx(s){return s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');}
function citationKey(ref){
 const t=noNumber(ref);
 const year=t.slice(0,140).match(yearPattern)?.[0];
 const author=t.match(/^[\p{L}\p{M}'’.-]+/u)?.[0];
 if(!year||!author||author.length<3)return null;
 return {author,year};
}
export function matchStage3Footnotes(references,sections,style){
 if(style==='apa')return [];
 const pairs=new Map();
 for(const ref of references){
  const k=citationKey(ref);if(!k)continue;
  const id=canonical(k.author+' '+k.year);
  const items=pairs.get(id)||[];items.push({ref,...k});pairs.set(id,items);
 }
 const notes=[];
 for(const sectionId of ['pendahuluan','metode','hasil','pembahasan']){
  const body=String(sections[sectionId]||'');
  const matches=[];
  for(const values of pairs.values()){
   if(values.length!==1)continue; // same surname and year: ambiguous
   const {ref,author,year}=values[0];
   // Match explicit author + year, not a generic word or an invented anchor.
   const re=new RegExp('\\b'+escapeRx(author)+'(?:\\s+(?:dkk\\.?|et\\s+al\\.?))?\\s*(?:\\(\\s*|,\\s*|\\s+)'+escapeRx(year)+'\\b(?:\\s*\\))?','iu');
   const m=re.exec(body);
   if(!m||notes.some(n=>n.text===ref))continue;
   matches.push({index:m.index,ref,anchor:m[0]});
  }
  matches.sort((a,b)=>a.index-b.index);
  for(const m of matches){
   if(notes.length>=10)break;
   const number=notes.length+1;
   notes.push({id:'fn_'+number,number,text:m.ref,sectionId,anchorWord:m.anchor,sourceType:'other'});
  }
 }
 return notes;
}
