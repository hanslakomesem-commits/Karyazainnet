import {qualitativeTopic} from './documentReconstruction';
import type {JournalArticle} from '../types/journal';
import {isSourceTable} from './sourceTable';
const marker=(s:string)=>/\[\^\d+\]/.test(s);
const cleanHeading=(s:string)=>s.trim().replace(/^(?:[A-Z][.)]|\d+(?:\.\d+)*[.)])\s+/i,'').replace(/[:.]$/,'');
export function formatProgramName(prodi:string){
 const words=prodi.trim().replace(/^program studi\s+/i,'').split(/\s+/);
 return words.map(w=>/^(?:PAI|PGMI|PIAUD|PGSD|MPI|TBI|TPI|ES|PBS|HES|HKI|HTN|IAT|ILHA|MBS|AS|BKPI|TBIN|TIPA|TIPS|TM|PBA|KPI|IPA|IPS|UIN|IAIN|S1|S2|S3)$/i.test(w.replace(/^\(/,'').replace(/\)$/,''))?w.toUpperCase():/^(?:dan|di|dari|ke|untuk|dengan)$/i.test(w)?w.toLowerCase():(/[a-z]/.test(w)&&/[A-Z]/.test(w)?w:w.toLocaleLowerCase('id-ID').replace(/(^|[-(])\p{L}/gu,c=>c.toLocaleUpperCase('id-ID')))).join(' ');
}
// Abbreviations belong to the following name, not to a sentence boundary.
export function academicSentences(text:string){
 const pieces=text.trim().split(/(?<=[.!?])\s+(?=[\p{Lu}\d])/u);
 const out:string[]=[];
 for(const p of pieces){
  if(out.length&&/\b(?:PT|CV|UD|Dr|Prof|No|Vol|Dkk|etc|Mr|Mrs|Ms|St|e\.g|i\.e|[A-Z])\.$/i.test(out[out.length-1]))out[out.length-1]+=' '+p;
  else out.push(p);
 }
 return out.filter(Boolean);
}
const orgs=(s:string)=>[...s.matchAll(/\bPT\.\s*([\p{Lu}][\p{L}-]*(?:\s+[\p{Lu}][\p{L}-]*){1,6})(?:\s*\([\p{L}\d-]+\))?/gu)].map(m=>m[1].toLowerCase().replace(/\s+/g,' '));
export function validateOrganizationNames(source:string,target:string){
 const names=[...new Set(orgs(source))];
 const norm=target.toLowerCase().replace(/\s+/g,' ');
 if(names.length&&names.some(n=>!norm.includes(n)))throw Error('Nama perusahaan dari abstrak asli tidak lengkap pada terjemahan.');
 if(names.length&&/\bPT\.\s*(?:This|The|In|It|Data|Research|Meanwhile|Simultaneously|$)/i.test(target))throw Error('Nama perusahaan pada terjemahan terpotong setelah PT.');
}
// A thesis-style definition of literature review is not a comparison of studies.
 // Preserve every paragraph with citation anchors, concrete findings or research gaps.
export function genericLiteratureLead(s:string){
 if(marker(s)||isSourceTable(s))return false;
 const t=s.trim().replace(/\s+/g,' ');
 // A second common definition mentions "hasil penelitian" without giving any
 // actual results. Match only the entire generic passage, not mixed evidence.
 if(/^(?:kajian (?:penelitian )?terdahulu|penelitian terdahulu)\s+(?:merupakan|adalah|ialah)\s+penjelasan singkat tentang hasil penelitian yang telah dilakukan oleh peneliti sebelumnya yang berkaitan dengan topik yang akan dikaji[.]\s+Tujuannya untuk memastikan bahwa penelitian ini bukan merupakan pengulangan dari penelitian yang sudah ada[.]\s+Adapun kajian terdahulu yang dijadikan rujukan adalah sebagai berikut\s*[:.]?$/i.test(t))return true;
 if(/\b(?:18|19|20)\d{2}\b|https?:\/\/|\b10\.\d{4,9}\/|\b(?:hasil penelitian|hasil studi|temuan|menemukan|menunjukkan|menyimpulkan|research gap|kesenjangan penelitian|belum diteliti|belum banyak|belum dikaji|inkonsistensi|ketidakkonsistenan|perbedaan hasil|sejalan dengan|bertentangan dengan|signifikan|responden|informan|sampel)\b/i.test(t))return false;
 const definition=/^(?:(?:kajian|penelitian|studi|tinjauan|telaah)\s+(?:penelitian\s+)?terdahulu|kajian pustaka)\s+(?:ialah|adalah|merupakan|yaitu)\s+(?:suatu\s+|proses\s+)?(?:pen[eu]lusuran|penelusuran|pencarian|pengkajian|kajian|telaah)\b/i.test(t);
 const genericComparison=/\b(?:karya ilmiah|penelitian)\s+(?:(?:yang\s+)?(?:pernah|telah|sudah)\s+)?(?:dilakukan|dibuat|ditulis)\b/i.test(t)&&/\b(?:orang lain|peneliti lain|sebelumnya)\b/i.test(t);
 const dangling=/^(?:adapun\s+)?(?:kajian|penelitian|studi|tinjauan)\s+(?:penelitian\s+)?terdahulu\b.{0,420}\b(?:sebagai berikut|berikut ini)\s*[:：.]?$/i.test(t)&&!/[.!?]\s+(?!(?:Adapun|Keberadaan)\b)/.test(t);
 return (definition&&genericComparison)||dangling;
}
export function removableArticleHeading(s:string,section:string){
 if(marker(s)||isSourceTable(s))return false;
 const h=cleanHeading(s);
 if(section==='metode')return /^(?:rancangan penelitian|sampel|populasi(?: dan sampel)?|instrumen penelitian|uji kualitas data|pengumpulan data|analisis data)$/i.test(h);
 if(section==='pendahuluan')return /^(?:asumsi penelitian|kajian penelitian terdahulu)$/i.test(h)||genericLiteratureLead(s);
 return false;
}
// Latest approved article keeps the discussion subtopics, unlike the previous red-marked draft.
export function isVariableDiscussionHeading(s:string){
 if(marker(s)||isSourceTable(s))return false;
 const h=cleanHeading(s);
 return qualitativeTopic(h)||h.split(/\s+/).length<=24&&/^(?:pengaruh|hubungan)\s+.{2,120}\s+(?:terhadap|dengan)\s+.{2,80}$/i.test(h)&&!/[!?;:]$/.test(h)&&!/\b(?:adalah|merupakan|menunjukkan|berpengaruh|signifikan|karena|sebesar|yaitu|hasil penelitian)\b/i.test(h)&&!/\d/.test(h)&&!/[.]$/.test(s.trim());
}
const protectedBlock=(s:string,italic:JournalArticle['sourceItalicRanges'])=>marker(s)||isSourceTable(s)||!!italic?.[s.replace(/\[\^\d+\]/g,'')]?.length;
const introLead=(s:string)=>/^(?:berdasarkan (?:latar belakang|permasalahan|rumusan masalah).{0,180}(?:rumusan masalah|tujuan penelitian|pokok pembahasan|rumuskan dalam bentuk pertanyaan).{0,70}(?:sebagai berikut|berikut ini)|(?:rumusan masalah|tujuan penelitian)\s*(?:dalam penelitian ini)?\s*(?:adalah )?(?:sebagai berikut|berikut ini))\s*[:.]?$/i.test(s);
const objective=(s:string)=>/^(?:\d+[.)]\s*)?untuk\s+(?:menganalisis|menganilis|mengetahui|menguji|mengidentifikasi|mendeskripsikan|memahami|menjelaskan|menentukan|menilai|mengukur|mengkaji)\b/i.test(s);
const question=(s:string)=>/^(?:\d+[.)]\s*)?(?:apakah|bagaimana|mengapa|sejauh mana|apa)\s+.+\?\s*$/i.test(s);
const lowerFirst=(s:string)=>s.replace(/^\p{L}/u,c=>c.toLocaleLowerCase('id-ID'));
function sentenceCaseObjective(s:string){
 const t=s.replace(/^\d+[.)]\s*/,'').replace(/^untuk\s+/i,'').replace(/[.?!]+$/,'');
 // The source uses Title Case for every word. Lowercase only ordinary words
 // in that case; preserve acronyms and the tail after a named organization.
 const org=t.search(/\b(?:PT\.|CV\.|UD\.|SDN\b|SMPN\b|SMAN\b|UIN\b|IAIN\b)/i);
 const start=org<0?t:t.slice(0,org),tail=org<0?'':t.slice(org);
 const titleCase=/^(?:[A-Z][a-z]+\s+){3}/.test(start);
 return (titleCase?start.replace(/\b[A-Z][a-z]+\b/g,w=>w.toLowerCase()):lowerFirst(start)).replace(/^menganilis\b/i,'menganalisis')+tail.replace(/^pt\./i,'PT.').replace(/^cv\./i,'CV.');
}
export function narrativeObjectives(text:string,italic?:JournalArticle['sourceItalicRanges'],abstractIndo=''){
 const blocks=text.split(/\n\s*\n/).filter(x=>x.trim());
 const ids=blocks.map((s,i)=>({s,i})).filter(x=>!protectedBlock(x.s,italic)&&objective(x.s));
 const q=blocks.map((s,i)=>({s,i})).filter(x=>!protectedBlock(x.s,italic)&&question(x.s));
 // Do not silently delete unanswered research questions. Match their
 // distinctive words to the objectives before suppressing the repeated list.
 const tokens=(s:string)=>new Set(s.toLowerCase().match(/[\p{L}\d]+/gu)?.filter(w=>w.length>2&&!['apakah','bagaimana','untuk','menganalisis','menganilis','mengetahui','menguji','berpengaruh','pengaruh','terhadap','pada','dalam','dan','yang'].includes(w))||[]);
 const covered=(s:string)=>ids.some(x=>{const a=tokens(s),b=tokens(x.s);return a.size>0&&[...a].filter(w=>b.has(w)).length/a.size>=.85;});
 if(!ids.length&&!q.length)return {text,changed:false};
 if(!blocks.some(s=>introLead(s))&&ids.length<2&&q.length<2)return {text,changed:false};
 const drop=new Set<number>(ids.map(x=>x.i));
 const unmatched=q.filter(x=>!covered(x.s));
 q.forEach(x=>drop.add(x.i));
 // The approved introduction ends in research gaps; do not repeat an
 // objective already fully expressed in the Indonesian abstract or narrative.
 const existing=[abstractIndo,...blocks.filter((_,i)=>!drop.has(i)&&!introLead(blocks[i]))].filter(s=>/\b(?:bertujuan|tujuan|mengkaji|menguji|mengetahui|meneliti|menganalisis|diperlukan penelitian)\b/i.test(s));
 const expressed=(s:string)=>{const a=tokens(s);return a.size>0&&existing.some(t=>{const b=tokens(t);return [...a].every(w=>b.has(w));});};
 const phrases=ids.filter(x=>!expressed(x.s)).map(x=>sentenceCaseObjective(x.s));
 for(const x of unmatched.filter(x=>!expressed(x.s)))phrases.push('mengkaji '+lowerFirst(x.s.replace(/^\d+[.)]\s*/,'').replace(/\?$/,'')));
 const first=Math.min(...drop);
 const out=blocks.flatMap((s,i)=>{
  if(i===first)return phrases.length?['Penelitian ini bertujuan untuk '+phrases.join('; serta ')+'.']:[];
  if(drop.has(i)||(!protectedBlock(s,italic)&&introLead(s)&&blocks.slice(i+1,i+3).some((_,j)=>drop.has(i+1+j))))return [];
  return [s];
 });
 return {text:out.join('\n\n'),changed:true};
}
const caption=/^Tabel\s+(\d+(?:\.\d+)+)(?:\s*[:.\-–]\s*|\s+|$)(.*)$/i;
export function normalizeArticleTables(article:JournalArticle){
 const sections=['pendahuluan','metode','hasil','pembahasan','kesimpulan'] as const;
 // Never create dangling references in protected quotations or italic spans.
 const all=sections.flatMap(k=>article[k].split(/\n\s*\n/));
 if(all.some(s=>!isSourceTable(s)&&protectedBlock(s,article.sourceItalicRanges)&&/\bTabel\s+\d+(?:\.\d+)+\b/i.test(s)))return {renumbered:0,duplicates:0,protectedReferences:true};
 const sourceNumbers=all.map(s=>caption.exec(s.trim())?.[1]).filter(Boolean);
 if(new Set(sourceNumbers).size!==sourceNumbers.length||all.some(s=>/^Tabel\s+\d+(?:\s|$|:)/i.test(s.trim())))return {renumbered:0,duplicates:0,protectedReferences:true};
 const map=new Map<string,string>(),blocksBySection=new Map<string,string[]>();
 let number=0,duplicates=0;
 for(const k of sections){
  const blocks=article[k].split(/\n\s*\n/);const out:string[]=[];
  let priorTable:{encoded:string;number:string;label:string;index:number}|undefined;
  for(let i=0;i<blocks.length;i++){
   const block=blocks[i],m=caption.exec(block.trim());
   if(!m||protectedBlock(block,article.sourceItalicRanges)||map.has(m[1])){out.push(block);continue;}
   let tableIndex=i+1;
   if(!isSourceTable(blocks[tableIndex]||'')&&blocks[tableIndex]&&blocks[tableIndex].split(/\s+/).length<=12&&!/[.!?]$/.test(blocks[tableIndex])&&!protectedBlock(blocks[tableIndex],article.sourceItalicRanges))tableIndex++;
   const table=blocks[tableIndex]||'';
   if(!isSourceTable(table)){out.push(block);continue;}
   // Only exact cell/geometry duplicates without citations can be merged.
   const label=(m[2]+' '+(tableIndex===i+2?blocks[i+1]: '')).trim().toLowerCase();
   const samePurpose=!!priorTable&&!!label&&!!priorTable.label&&label===priorTable.label;
   const noInterveningTable=!!priorTable&&!blocks.slice(priorTable.index+1,i).some(isSourceTable);
   if(priorTable&&!marker(table)&&samePurpose&&noInterveningTable&&priorTable.encoded===table){map.set(m[1],priorTable.number);duplicates++;i=tableIndex;continue;}
   const n=String(++number);map.set(m[1],n);priorTable={encoded:table,number:n,label,index:tableIndex};
   out.push(block); 
  }
  blocksBySection.set(k,out);
 }
 for(const k of sections)article[k]=blocksBySection.get(k)!.map(s=>isSourceTable(s)||protectedBlock(s,article.sourceItalicRanges)?s:s.replace(/\bTabel\s+(\d+(?:\.\d+)+)\b/gi,(full,id)=>map.has(id)?full.replace(id,map.get(id)!):full)).join('\n\n');
 return {renumbered:map.size,duplicates,protectedReferences:false};
}
// Readable typography only; leave statistical values, citation text and
// source table cells untouched. R² is equivalent to the source's R^2.
export function formatStatNotation(s:string){
 return s.replace(/\b([tF])_(hitung|tabel)\b/gi,'$1 $2').replace(/\bR\^2\b/g,'R²');
}
export function emptyObjectiveLead(s:string){
 const t=s.trim().replace(/\s+/g,' ');
 return /^(?:berdasarkan (?:batasan masalah dan fokus|rumusan masalah di atas|latar belakang di atas|fokus penelitian|rumusan masalah),?\s*maka\s+(?:masalah yang diteliti dapat dirumuskan|rumusan masalah(?: penelitian ini)? (?:adalah|dirumuskan)|tujuan penelitian ini adalah)(?:\s+sebagai berikut)?|(?:rumusan masalah|tujuan penelitian)(?: dalam penelitian ini)?(?: adalah)?\s+sebagai berikut)\s*[:：.]?$/i.test(t);
}
const titleKey=(s:string)=>cleanHeading(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function cleanRedundantThesisLabels(article:JournalArticle){
 let removed=0;
 const title=titleKey(article.metadata.judul||'');
 for(const k of ['hasil','pembahasan'] as const){
  const blocks=article[k].split(/\n\s*\n/);
  article[k]=blocks.filter((b,i)=>{
   if(protectedBlock(b,article.sourceItalicRanges)||!title||title.split(' ').length<5||titleKey(b)!==title)return true;
   // Preserve distinct research focus headings; only remove exact repetition
   // of article title with substantive prose already following it.
   if(!blocks[i+1]||blocks[i+1].trim().split(/\s+/).length<12)return true;
   removed++;return false;
  }).join('\n\n');
 }
 const blocks=article.kesimpulan.split(/\n\s*\n/);
 let advice=false;
 article.kesimpulan=blocks.filter((b,i)=>{
  if(/^SARAN\s*[:.]?$/i.test(b.trim()))advice=true;
  if(!advice||protectedBlock(b,article.sourceItalicRanges))return true;
  const h=cleanHeading(b).toLowerCase(),next=blocks[i+1]||'';
  if(/^bagi peneliti (?:selanjutnya|berikutnya)$/i.test(h)&&/\bpeneliti (?:selanjutnya|berikutnya)\b/i.test(next)&&next.trim().split(/\s+/).length>=8){removed++;return false;}
  return true;
 }).join('\n\n');
 return removed;
}
export function applyAcademicV14(article:JournalArticle){
 const warnings:string[]=[];
 article.metadata={...article.metadata,prodi:formatProgramName(article.metadata.prodi||'')};
 const narrative=narrativeObjectives(article.pendahuluan,article.sourceItalicRanges,article.abstract.abstrakIndo);
 article.pendahuluan=narrative.text;
 const introBlocks=article.pendahuluan.split(/\n\s*\n/);
 const cleanIntro=introBlocks.filter(b=>protectedBlock(b,article.sourceItalicRanges)||!(genericLiteratureLead(b)||emptyObjectiveLead(b)));
 if(cleanIntro.length<introBlocks.length){article.pendahuluan=cleanIntro.join('\n\n');warnings.push('V15.2: pengantar kosong rumusan, tujuan atau kajian terdahulu dihapus.');}
 if(narrative.changed)warnings.push('V14.3: daftar rumusan/tujuan skripsi dihilangkan; tujuan yang belum tercakup dipertahankan dalam narasi.');
 for(const k of ['pendahuluan','metode','pembahasan'] as const)article[k]=article[k].split(/\n\s*\n/).filter(s=>protectedBlock(s,article.sourceItalicRanges)||!removableArticleHeading(s,k)).join('\n\n');
 const redundant=cleanRedundantThesisLabels(article);
 if(redundant)warnings.push('V15.3: '+redundant+' label skripsi yang berulang dihilangkan; isi dan saran tetap dipertahankan.');
 // Keep numbered discussion topics only if their own source prose follows.
 const blocks=article.pembahasan.split(/\n\s*\n/);let ordinal=0;
 article.pembahasan=blocks.flatMap((b,i)=>{
  if(protectedBlock(b,article.sourceItalicRanges)||!isVariableDiscussionHeading(b))return [b];
  let end=i+1;while(end<blocks.length&&!isVariableDiscussionHeading(blocks[end]))end++;
  if(!blocks.slice(i+1,end).some(t=>isSourceTable(t)||t.trim().split(/\s+/).length>=8))return [];
  return [String(++ordinal)+'. '+cleanHeading(b)];
 }).join('\n\n');
 const tables=normalizeArticleTables(article);
 if(tables.protectedReferences)warnings.push('V14: penomoran tabel dipertahankan karena rujukan berada dalam teks yang dilindungi; periksa secara manual.');
 if(tables.renumbered)warnings.push('V14: penomoran tabel artikel disesuaikan; '+tables.duplicates+' tabel identik tanpa catatan kaki digabung.');
 for(const k of ['pendahuluan','metode','hasil','pembahasan','kesimpulan'] as const)article[k]=article[k].split(/\n\s*\n/).map(s=>protectedBlock(s,article.sourceItalicRanges)?s:formatStatNotation(s)).join('\n\n');
 return warnings;
}
