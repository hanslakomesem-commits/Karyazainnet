import { PDFDocument } from 'pdf-lib';
import type { PageTextInfo, SectionRange, ThesisMetadata } from '../types';

export const signedPageKinds = ['HALAMAN_PERSETUJUAN','HALAMAN_PENGESAHAN','KEASLIAN_TULISAN'] as const;
export type SignedPageKind = typeof signedPageKinds[number];
export const signedPageLabels: Record<SignedPageKind,string> = {
  HALAMAN_PERSETUJUAN:'Halaman Persetujuan',
  HALAMAN_PENGESAHAN:'Halaman Pengesahan',
  KEASLIAN_TULISAN:'Pernyataan Keaslian Tulisan',
};
const headingPatterns: Record<SignedPageKind,RegExp> = {
  HALAMAN_PERSETUJUAN:/^(?:HALAMAN\s+|LEMBAR\s+)?PERSETUJUAN(?:\s+(?:PEMBIMBING|SKRIPSI))?$/i,
  HALAMAN_PENGESAHAN:/^(?:HALAMAN\s+|LEMBAR\s+)?PENGESAHAN(?:\s+(?:SKRIPSI|PENGUJI|DEWAN PENGUJI))?$/i,
  KEASLIAN_TULISAN:/^(?:(?:SURAT\s+)?PERNYATAAN\s+(?:KEASLIAN(?:\s+(?:TULISAN|SKRIPSI|KARYA ILMIAH|KARYA TULIS))?|ORISINALITAS)|KEASLIAN\s+TULISAN)$/i,
};
const norm=(s:string)=>s.normalize('NFKC').replace(/[\u200b-\u200d]/g,'').replace(/\s+/g,' ').trim();
export function detectSignedPageKinds(text:string):SignedPageKind[]{
  const lines=text.split(/\r?\n/).map(norm).filter(Boolean);
  if(lines.slice(0,3).some(l=>/^(?:DAFTAR ISI|TABLE OF CONTENTS)$/i.test(l)))return [];
  const top=lines.slice(0,8);
  const headings=top.flatMap((l,i)=>[l,...(i+1<top.length?[l+' '+top[i+1]]:[])]);
  return signedPageKinds.filter(k=>headings.some(h=>headingPatterns[k].test(h)));
}
export function signedIdentity(text:string,meta:ThesisMetadata):'match'|'conflict'|'unknown'{
  const nim=meta.nim.replace(/\D/g,'');
  const namedIds=Array.from(text.matchAll(/\bN[. ]?I[. ]?M[. ]?\s*[:.\-]?\s*(\d{8,15})\b/gi),m=>m[1]);
  if(nim.length>=8&&namedIds.some(id=>id!==nim))return 'conflict';
  if(nim.length>=8&&new RegExp('\\b'+nim+'\\b').test(text))return 'match';
  const name=norm(meta.nama).toLowerCase().replace(/[^\p{L}\p{N} ]/gu,'');
  const body=norm(text).toLowerCase().replace(/[^\p{L}\p{N} ]/gu,'');
  if(name.length>=4&&(' '+body+' ').includes(' '+name+' '))return 'match';
  return 'unknown';
}
export function automaticSignedTarget(kind:SignedPageKind,pages:PageTextInfo[],sections:SectionRange[]):number{
  const candidates=pages.filter(p=>p.pageNumber>1&&detectSignedPageKinds(p.text).length===1&&detectSignedPageKinds(p.text)[0]===kind);
  const sec=sections.find(s=>s.key===kind&&s.detected);
  if(candidates.length>1)return 0;
  // A previously detected single-page section is also a safe target after
  // replacing its original content with a scanned/photo page without text.
  const p=candidates[0]?.pageNumber||(
    sec&&sec.pageCount===1&&sec.startPage===sec.endPage&&
    (!sec.pageNumbers||sec.pageNumbers.length===1&&sec.pageNumbers[0]===sec.startPage)
      ?sec.startPage:0);
  if(p<=1||p>pages.length)return 0;
  if(sec&&sec.startPage!==p)return 0;
  const page=pages.find(x=>x.pageNumber===p);
  if(!page||detectSignedPageKinds(page.text).some(k=>k!==kind))return 0;
  if(sections.some(s=>s.detected&&s.key!==kind&&s.startPage===p))return 0;
  return p;
}
export interface SignedReplacement {
  kind:SignedPageKind;
  target:number;
  buffer:ArrayBuffer;
  sourcePage:number;
  isPhoto:boolean;
  text:string;
}
export function replacementSectionRanges(sections:SectionRange[],replacements:SignedReplacement[],total:number):SectionRange[]{
  const targets=new Set<number>(), kinds=new Set<SignedPageKind>();
  const next=sections.map(s=>({...s}));
  let newBoundary=false;
  for(const r of replacements){
    if(!Number.isInteger(r.target)||r.target<=1||r.target>total||targets.has(r.target)||kinds.has(r.kind))throw Error('Halaman atau jenis pengganti ganda/tidak valid.');
    targets.add(r.target);kinds.add(r.kind);
    const sec=next.find(s=>s.key===r.kind);
    if(!sec)throw Error('Jenis bagian skripsi tidak ditemukan.');
    if(sec.detected&&sec.startPage!==r.target)throw Error('Posisi pengganti berbeda dari bagian yang sudah terdeteksi. Perbaiki rentang halaman terlebih dahulu.');
    if(next.some(s=>s.detected&&s.key!==r.kind&&s.startPage===r.target))throw Error('Halaman tujuan merupakan awal bagian lain.');
    if(!sec.detected)newBoundary=true;
    sec.startPage=r.target;sec.detected=true;
    sec.notes='Halaman pengganti asli diterapkan pada PDF fisik '+r.target;
  }
  if(!newBoundary)return next; // retain all existing/manual section boundaries
  // Do not turn explicit disjoint membership into overlapping contiguous ranges.
  if(sections.some(s=>s.detected&&s.pageNumbers))throw Error('Batas bagian tidak berurutan; periksa pemetaan sebelum menambah halaman tanda tangan baru.');
  const before=sections.filter(s=>s.detected).sort((a,b)=>a.startPage-b.startPage);
  if(!before.length||before[0].startPage!==1||before[before.length-1].endPage!==total||before.some((s,i)=>s.endPage<s.startPage||(i>0&&s.startPage!==before[i-1].endPage+1)))throw Error('Periksa rentang skripsi lama sebelum menambahkan batas halaman baru.');
  const ordered=next.filter(s=>s.detected).sort((a,b)=>a.startPage-b.startPage);
  if(!ordered.length||ordered[0].startPage!==1)throw Error('Cover belum terpetakan.');
  ordered.forEach((s,i)=>{
    s.endPage=(ordered[i+1]?.startPage||total+1)-1;
    s.pageCount=s.endPage-s.startPage+1;
    if(s.pageCount<1)throw Error('Rentang bagian tidak valid.');
    if(kinds.has(s.key as SignedPageKind))s.notes='Halaman pengganti asli diterapkan pada PDF fisik '+s.startPage;
  });
  return next;
}
export async function replaceSignedPages(original:ArrayBuffer,replacements:SignedReplacement[]):Promise<ArrayBuffer>{
  const source=await PDFDocument.load(original.slice(0));
  const total=source.getPageCount();
  const byPage=new Map<number,SignedReplacement>();
  const kinds=new Set<SignedPageKind>();
  for(const r of replacements){
    if(!Number.isInteger(r.target)||r.target<=1||r.target>total||byPage.has(r.target)||kinds.has(r.kind))throw Error('Halaman pengganti ganda atau tidak valid.');
    byPage.set(r.target,r);kinds.add(r.kind);
  }
  const out=await PDFDocument.create();
  // Copy non-replaced pages in one operation to retain shared resources.
  const unchanged=Array.from({length:total},(_,i)=>i).filter(i=>!byPage.has(i+1));
  const copied=await out.copyPages(source,unchanged);
  let cursor=0;
  for(let i=1;i<=total;i++){
    const r=byPage.get(i);
    if(!r){out.addPage(copied[cursor++]);continue;}
    const replacement=await PDFDocument.load(r.buffer.slice(0));
    if(r.sourcePage<1||r.sourcePage>replacement.getPageCount())throw Error('Halaman sumber pengganti tidak valid.');
    if(!r.isPhoto){
      const [page]=await out.copyPages(replacement,[r.sourcePage-1]);out.addPage(page);
    }else{
      const old=source.getPage(i-1);
      const {width,height}=old.getSize();
      const image=await out.embedPage(replacement.getPage(r.sourcePage-1));
      const ratio=Math.min(width/image.width,height/image.height);
      const page=out.addPage([width,height]);page.setRotation(old.getRotation());
      page.drawPage(image,{x:(width-image.width*ratio)/2,y:(height-image.height*ratio)/2,width:image.width*ratio,height:image.height*ratio});
    }
  }
  if(out.getPageCount()!==total)throw Error('Jumlah halaman berubah; penggantian dibatalkan.');
  const bytes=await out.save();
  return new Uint8Array(bytes).buffer;
}

