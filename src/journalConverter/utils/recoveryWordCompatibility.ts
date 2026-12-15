import JSZip from 'jszip';
import {assertUsableWord} from './draftDownload';
const NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const canonicalWordText=(text:string)=>text.normalize('NFC').replace(/[\s\u00a0]+/g,' ').trim();
export function equivalentWordSnapshot(a:{body:string,notes:string[],refs:number},b:{body:string,notes:string[],refs:number}){
 return canonicalWordText(a.body)===canonicalWordText(b.body)&&a.refs===b.refs&&a.notes.length===b.notes.length&&a.notes.every((n,i)=>canonicalWordText(n)===canonicalWordText(b.notes[i]));
}
async function snapshot(blob:Blob){
 const zip=await JSZip.loadAsync(await blob.arrayBuffer(),{checkCRC32:true});
 const read=async(name:string)=>{
  const part=zip.file(name);if(!part)return null;
  const doc=new DOMParser().parseFromString(await part.async('string'),'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw Error('XML tidak valid: '+name);
  return doc;
 };
 const main=await read('word/document.xml');if(!main)throw Error('Dokumen Word tidak ditemukan.');
 const text=(n:Element)=>Array.from(n.getElementsByTagNameNS(NS,'t')).map(t=>t.textContent||'').join('');
 const paragraphs=(n:Document|Element)=>Array.from(n.getElementsByTagNameNS(NS,'p')).map(text).join('\n');
 const refs=Array.from(main.getElementsByTagNameNS(NS,'footnoteReference')).map(n=>n.getAttributeNS(NS,'id'));
 const footnotes=await read('word/footnotes.xml');
 const definitions=new Map(Array.from(footnotes?.getElementsByTagNameNS(NS,'footnote')||[]).map(n=>[n.getAttributeNS(NS,'id'),paragraphs(n)]));
 const notes=refs.map(id=>{if(!definitions.has(id))throw Error('Footnote tanpa isi: '+id);return definitions.get(id)!;});
 return {body:paragraphs(main),notes,refs:refs.length};
}
export async function tryCompatibleWord(blob:Blob,journalId:string,normalize:(blob:Blob,id:string)=>Promise<Blob>){
 const before=await snapshot(blob);
 const result=await normalize(blob,journalId);
 await assertUsableWord(result);
 const after=await snapshot(result);
 if(!equivalentWordSnapshot(before,after))throw Error('Penyimpanan ulang mengubah isi artikel atau footnote; hasil server tidak digunakan.');
 return result;
}
