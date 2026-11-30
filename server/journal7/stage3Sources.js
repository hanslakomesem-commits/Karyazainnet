// Link 7 only: conservative extraction. Never invent authors, dates or page numbers.
// Keep original bibliography wording; this is not a general citation-style converter.
const heading=/^(?:DAFTAR\s+(?:PUSTAKA|RUJUKAN|REFERENSI)|REFERENSI|REFERENCES|BIBLIOGRAPHY)\s*[:.]?$/i;
const endHeading=/^(?:LAMPIRAN(?:\s+(?:\d+|[IVX]+))?|APPENDI(?:X|CES)|DAFTAR\s+RIWAYAT\s+HIDUP|RIWAYAT\s+HIDUP|BIODATA\s+PENULIS|CURRICULUM\s+VITAE|DOKUMENTASI\s+PENELITIAN)\s*[:.]?$/i;
// Recognize appendix titles even when PDF text extraction joins them to a URL or citation.
const appendixTitle=/(?:\bLAMPIRAN\s*(?:\d{1,3}|[IVXLCDM]{1,8})\s*[.:–—-]?\s*(?:PERNYATAAN\s+KEASLIAN|SURAT\s+(?:TUGAS|IZIN|KETERANGAN|SELESAI|PERMOHONAN|PERSETUJUAN)|PEDOMAN\s+(?:OBSERVASI|WAWANCARA|DOKUMENTASI)|TRANSKRIP\s+WAWANCARA|DOKUMENTASI(?:\s+PENELITIAN)?|BIODATA|DAFTAR\s+RIWAYAT\s+HIDUP)|\bPERNYATAAN\s+KEASLIAN\s+(?:TULISAN|SKRIPSI|KARYA(?:\s+ILMIAH)?)\b|\bSAYA\s+YANG\s+BERTANDA\s+TANGAN\s+DI\s+BAWAH\s+INI\b|\bDAFTAR\s+RIWAYAT\s+HIDUP\b|\bCURRICULUM\s+VITAE\b)/iu;
const lineAppendix=/^\s*(?:LAMPIRAN(?:\s+(?:\d{1,3}|[IVXLCDM]{1,8})(?=\s|[.:–—-]|$))?(?:\s*[:.–—-]|\s|$)|APPENDI(?:X|CES)(?:\s|$)|(?:PEDOMAN|TRANSKRIP)\s+(?:OBSERVASI|WAWANCARA)(?:\s|$)|BIODATA\s+PENULIS(?:\s|$)|RIWAYAT\s+HIDUP(?:\s|$))/iu;
function appendixBoundary(line){
 if(endHeading.test(line.trim())||lineAppendix.test(line))return 0;
 const m=appendixTitle.exec(line);
 return m?m.index:-1;
}
// Handles boundary phrases broken across several physical PDF lines, without
// flattening the whole bibliography or changing the source wording.
function limitBibliography(lines){
 const kept=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i],at=appendixBoundary(line);
  if(at>=0){if(at>0&&line.slice(0,at).trim())kept.push(line.slice(0,at));break;}
  const joined=lines.slice(i,i+4).join(' ');
  const cross=appendixTitle.exec(joined);
  if(cross&&cross.index<line.length){
   if(cross.index>0&&line.slice(0,cross.index).trim())kept.push(line.slice(0,cross.index));break;
  }
  kept.push(line);
 }
 return kept;
}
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
  if(t.length>=18&&yearPattern.test(t)){
   // An abnormally long merged entry is ambiguous, not a valid citation.
   if(t.length>1800||appendixTitle.test(t))throw Error('Daftar pustaka mengandung entri yang tergabung atau lampiran. Periksa hasil ekstraksi sumber; ekspor dihentikan.');
   entries.push(t);
  }
  current='';
 };
 for(const raw of limitBibliography(lines)){
  const line=raw.trim();
  if(!line||/^\d{1,4}$/.test(line)||/^[ivxlcdm]{1,8}$/i.test(line))continue;
  if(heading.test(line))continue;
  if(appendixBoundary(line)>=0)break;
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
   if(appendixBoundary(lines[end])>=0||/^BAB\s+(?:I|II|III|IV|V|VI|[1-6])\s*$/i.test(s))break;
  }
  // Include the prefix of an inline boundary line so the last real reference survives.
  const at=end<lines.length?appendixBoundary(lines[end]):-1;
  const block=lines.slice(i+1,end);
  if(at>0)block.push(lines[end].slice(0,at));
  // Do not let an early contents heading consume a later real bibliography.
  if(block.some(s=>heading.test(s.trim())))continue;
  const entries=parseBlock(block);
  blocks.push({start:i,end,entries});
 }
 // Ignore a table-of-contents hit; choose the most substantial bibliography block.
 blocks.sort((a,b)=>Number(b.entries.length>0)-Number(a.entries.length>0)||b.start-a.start);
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
