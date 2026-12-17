// V15: reconstruct converted Word only with layout/run evidence.
export type LayoutBlock={text:string;heading?:boolean;firstLine?:boolean;noteId?:string;page?:boolean};
export function noteDefinition(firstSup:string,plain:string,sizes:string[]){
 const id=firstSup.trim();
 if(!/^[1-9]\d{0,3}$/.test(id)||!sizes.length||sizes.some(s=>Number(s)>20||Number(s)<12)||!plain.startsWith(id))return null;
 const text=plain.slice(id.length).trim();
 return text.length>=12&&/^(?:\d{1,3}\.\s*)?\p{L}/u.test(text)?{id,text}:null;
}
const heading=(s:string)=>/^BAB\s+(?:I{1,3}|IV|V|VI{0,3}|[1-8])\b/i.test(s)||/^(?:ABSTRAK|ABSTRACT|DAFTAR PUSTAKA|DAFTAR ISI|KATA PENGANTAR|SARAN|PEMBAHASAN|PAPARAN DATA|TEMUAN PENELITIAN|KESIMPULAN|LAMPIRAN)$/i.test(s);
const table=(s:string)=>s.startsWith('[[ZAIN_TABLE]]');
const bare=(s:string)=>s.replace(/\[\^\d+\]/g,'').trim();
const quote=(s:string)=>/^[“"‘]/.test(s.trim());
export const interviewLead=(s:string)=>/^(?:menurut|sebagaimana dijelaskan oleh)\s+(?:informan|narasumber|tokoh adat|pelaku tradisi)\s*[:：]\s*$/i.test(bare(s))||/\b(?:mengatakan|menyatakan|menuturkan|mengungkapkan|menjelaskan|menjawab|menyebutkan|menyampaikan|bahwasanya|sebagai berikut|berikut ini)\s*(?:bahwa(?:sanya)?)?\s*[.:：]?\s*$/i.test(bare(s))&&/\b(?:wawancara|informan|narasumber|bapak|ibu|beliau|responden|kepala cabang|tokoh adat|pelaku tradisi)\b/i.test(s);
export const verseLead=(s:string)=>/\b(?:ayat|surah|surat|hadis|hadits|al.qur.an)\b/i.test(s)&&(/[:：]$/.test(s)||/\bayat\s+\d+$/i.test(s));
export const brokenEnding=(s:string)=>/(?:\b(?:di|ke|dari|dan|atau|yang|dengan|untuk|terhadap|dalam|kabupaten|kecamatan|desa|data primer|jual|beli)|,)\s*$/i.test(bare(s));
export function reconstructLayout(blocks:LayoutBlock[]){
 const out:LayoutBlock[]=[];let boundary=false,joins=0;
 for(const b of blocks){
  const t=b.text.trim();if(!t)continue;
  if(b.noteId||b.page){boundary=true;continue;}
  const prev=out.at(-1);
  const barrier=b.heading||heading(t)||table(t)||!prev||prev.heading||heading(prev.text)||table(prev.text);
  const continuation=!barrier&&!b.firstLine&&((/^\p{Ll}/u.test(t)&&(!/[.!?]["”’)]?$/.test(bare(prev!.text))||boundary))||(boundary&&brokenEnding(prev!.text)&&!quote(t)));
  const evidence=!barrier&&((interviewLead(prev!.text)&&quote(t))||(verseLead(prev!.text)&&/\p{Script=Arabic}/u.test(t))||(/\p{Script=Arabic}/u.test(prev!.text)&&/^Artinya\s*:/i.test(t)));
  if(continuation||evidence){prev!.text+=' '+t;joins++;}else out.push({...b,text:t});
  boundary=false;
 }
 return {blocks:out,joins};
}
export function cleanInstitution(value:string){
 return value.replace(/\s+/g,' ').trim().replace(/\buniversltas\b/gi,'Universitas').replace(/\s+(?:untuk memenuhi|guna memenuhi|sebagai salah satu|dalam rangka|diajukan|persyaratan|program sarjana|fakultas|program studi|tahun)\b.*$/i,'').trim();
}
export function coverInstitution(raw:string){
 const lines=raw.slice(0,12000).split(/\n/).map(s=>s.trim()).filter(Boolean);
 const candidates=lines.filter(s=>/^(?:univers[iIl]tas|institut|sekolah tinggi|politeknik|akademi)\s+/i.test(s)).map(cleanInstitution);
 return candidates.some(s=>/^Universitas Islam Negeri Madura$/i.test(s))?'Universitas Islam Negeri Madura':candidates.find(s=>s.length>=8&&s.length<=100)||'';
}
export function articleIntegrityWarnings(article:{pendahuluan:string;metode:string;hasil:string;pembahasan:string;kesimpulan:string;daftarPustaka:string[]}){
 const warnings:string[]=[];
 const body=[article.pendahuluan,article.metode,article.hasil,article.pembahasan,article.kesimpulan].join('\n\n');
 const tableIds=new Set(body.split(/\n\s*\n/).flatMap((block,i,blocks)=>/^Tabel\s+(\d+(?:\.\d+)*)\b/i.test(block)&&blocks.slice(i+1,i+3).some(table)?[block.match(/^Tabel\s+(\d+(?:\.\d+)*)/i)![1]]:[]));
 const missingTables=[...new Set([...body.matchAll(/\bTabel\s+(\d+(?:\.\d+)*)\b/gi)].map(m=>m[1]))].filter(id=>!tableIds.has(id));
 if(missingTables.length)warnings.push('Rujukan tabel belum disertai tabel sumber: '+missingTables.join(', ')+'.');
 if(/\b(?:Lampiran\s+\d+|Bab\s+(?:IV|V|4|5))\b/i.test(body))warnings.push('Masih ada rujukan internal skripsi (Bab/Lampiran); periksa kesesuaiannya dengan artikel.');
 for(const k of ['pendahuluan','metode','hasil','pembahasan','kesimpulan'] as const){
  const blocks=article[k].split(/\n\s*\n/);
  if(blocks.some(s=>brokenEnding(s)&&s.split(/\s+/).length>=6))warnings.push('V15: kalimat berpotensi terpotong pada '+k+'; periksa sumber.');
  if(blocks.some((s,i)=>interviewLead(s)&&!quote(blocks[i+1]||'')))warnings.push('V15: pengantar wawancara tanpa kutipan pada '+k+'; periksa sumber.');
  if(blocks.some(s=>/^\d{1,3}\s+[\p{Lu}][\p{L} .,’-]+,\s+.{8,}\b(?:19|20)\d{2}\b/u.test(s)&&!/\[\^\d+\]/.test(s)))warnings.push('V15: kemungkinan catatan kaki tersisip pada '+k+'; periksa sumber.');
 }
 if(!article.daftarPustaka.length)warnings.push('V15: daftar pustaka kosong; tidak boleh dianggap artikel final.');
 return warnings;
}
export function samplePublicationMetadata(text:string,part:'header'|'footer'|'front',journalId:string){
 const t=text.trim();
 if(/^DOI\s*:\s*(?:https?:\/\/\S+|10\.\d{4,9}\/\S+)$/i.test(t))return true;
 if(/^(?:email\s+koresproden|email\s+koresponden|corresponding author(?: email)?|e-?mail)\s*:\s*(?:address@mail\.ac\.id|email@example\.com|author@example\.com)$/i.test(t))return true;
 if(/^Copyright\s*(?:\(c\)|©)\s*(?:19|20)\d{2}\s+by\b/i.test(t))return true;
 if(/^Al-Huquq:\s*Journal of Indonesian Islamic Economic Law,\s*\d+\s*\(\d+\),\s*\d{4}:\s*\d+\s*[-–]\s*\d+$/i.test(t))return true;
 return part!=='front'&&/^Vol(?:ume)?\.?\s*\d+\s*(?:,?\s*No\.?\s*\d+).{0,60}\b(?:19|20)\d{2}\b/i.test(t);
}

export function qualitativeTopic(s:string){
 const h=s.trim().replace(/^(?:[A-Z][.)]|\d+[.)])\s+/i,'');
 return h.split(/\s+/).length>=4&&h.split(/\s+/).length<=30&&!/[.!?;:]$/.test(h)&&!/\[\^\d+\]/.test(h)&&/^(?:tinjauan hukum|praktik jual beli|jual beli|pelaksanaan akad|praktik sosial|makna simbolik|kedudukan tradisi|kedudukan hukum|praktik perceraian|bentuk perlindungan)\b/i.test(h)&&!/\b(?:merupakan|adalah|dilakukan|menunjukkan|dapat|terdapat|telah|bahwa|karena)\b/i.test(h);
}
export function noteContinuation(text:string,sizes:string[],previous:string){
 if(!previous||!sizes.length||sizes.some(s=>Number(s)>20||Number(s)<12))return null;
 const t=text.trim();
 if(/^https?:\/\//i.test(t))return ' '+t;
 if(/%$/.test(previous)&&/^[0-9A-F]{2}(?:[,%]|$)/i.test(t))return t;
 return null;
}
