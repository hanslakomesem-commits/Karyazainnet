import JSZip from 'jszip';
import {resolveLink6Notes} from '../../lib/link6Quality';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
/** Source notes are evidence for human review, not automatically assigned to rewritten paragraphs. */
export async function readNativeSourceNotes(file:File):Promise<Record<string,string>>{
 const zip=await JSZip.loadAsync(await file.arrayBuffer());
 const get=async(path:string)=>{const f=zip.file(path);if(!f)return null;const d=new DOMParser().parseFromString(await f.async('string'),'application/xml');if(d.getElementsByTagName('parsererror').length)throw Error('XML catatan kaki Word tidak valid.');return d;};
 const doc=await get('word/document.xml');
 if(!doc)throw Error('Berkas bukan dokumen Word yang valid.');
 const out:Record<string,string>={};
 for(const [kind,part] of [['footnote','word/footnotes.xml'],['endnote','word/endnotes.xml']]){
  const refs=new Set(Array.from(doc.getElementsByTagNameNS(W,kind+'Reference'),n=>n.getAttributeNS(W,'id')));
  const originals=new Map<string,string>();
  if(!refs.size)continue;
  const notes=await get(part);if(!notes)throw Error('Isi '+kind+' asli tidak tersedia.');
  for(const note of Array.from(notes.getElementsByTagNameNS(W,kind))){
   const id=note.getAttributeNS(W,'id'),type=note.getAttributeNS(W,'type');
   if(id===null||!refs.has(id)||(type&&type!=='normal'))continue;
   const content=Array.from(note.getElementsByTagNameNS(W,'p'),p=>Array.from(p.getElementsByTagNameNS(W,'t'),t=>t.textContent||'').join('')).join('\n').trim();
   if(content)originals.set(id,content);
  }
  for(const id of refs)if(id!==null&&originals.has(id))out[kind+' '+id]=originals.get(id)!;
 }
 return out;
}
/** PDF text alone cannot establish a genuine note. Only collect candidates for review. */
export function collectPdfNoteCandidates(text:string):Record<string,string>{
 const out:Record<string,string>={};let n=0;
 for(const line of text.split(/\n/)){
  const m=line.trim().match(/^([1-9]\d{0,3})\s+(.{15,400})$/);
  if(m&&/(?:\b(?:18|19|20)\d{2}\b|\bhlm\.|\bwawancara\b|\bobservasi\b)/i.test(m[2])&&n<300)out['Kandidat PDF '+(++n)+' (nomor '+m[1]+')']=m[2];
 }
 return out;
}

export function sourceNoteReview(notes:Record<string,string>):string[]{
 const order=Object.keys(notes).filter(k=>/^footnote \d+$/.test(k));
 const warnings=new Map<string,string>();
 resolveLink6Notes(order.map(id=>({footnoteIds:[id]})),new Map(order.map(id=>[id,notes[id]])),warnings);
 return [...warnings].map(([id,message])=>id+': '+message);
}
