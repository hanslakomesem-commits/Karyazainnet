import type JSZip from 'jszip';
import type {JournalArticle} from '../types/journal';
import type {PageTextInfo,SectionKey} from '../../pisahSkripsi/types';
import {detectSectionsFromText} from '../../pisahSkripsi/lib/heuristicsDetector';
import {OFFICIAL_PRODI_LIST} from '../../pisahSkripsi/lib/prodiMapping';
import {validateSplitRanges,splitPdfSections} from '../../pisahSkripsi/lib/pdfSplitter';
import {PDFDocument} from 'pdf-lib';
import {assertSignedPageTargets,replaceSignedSectionFirstPage,type SignedPageKey,type SignedPageUploads} from './signedLibraryPages';
const upper=(v:string)=>v.replace(/[\\/:*?"<>|\x00-\x1f]/g,'').trim().toUpperCase().replace(/\s+/g,'_');
const canonical=(v:string)=>v.normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/[\s-]+/g,' ').trim();
export function libraryIdentity(metadata:JournalArticle['metadata']){
 const nama=upper(metadata.nama||''),nim=(metadata.nim||'').trim();
 const program=canonical(metadata.prodi||'').replace(/^(?:program studi|prodi)\s+/,'');
 const match=OFFICIAL_PRODI_LIST.find(p=>[p.name,p.code,...(p.aliases||[])].some(v=>canonical(v)===program||canonical(v+' ('+p.code+')')===program));
 if(!nama||!/^\d{7,15}$/.test(nim)||!match)throw Error('Paket PERPUS membutuhkan nama, NIM dan program studi resmi yang benar.');
 const prodiCode=upper(match.code);
 return {nama,nim,prodi:match.name,prodiCode,judul:metadata.judul||'',email:metadata.email||'',folder:nama+'_'+nim+'_'+prodiCode};
}
export function planLibrarySections(pages:PageTextInfo[],metadata:JournalArticle['metadata'],total:number){
 if(total<1||pages.length!==total||pages.some((p,i)=>p.pageNumber!==i+1))throw Error('Jumlah halaman fisik PDF tidak cocok dengan hasil pembacaan.');
 const identity=libraryIdentity(metadata);
 const all=detectSectionsFromText(pages,identity);
 const detected=all.filter(s=>s.detected).sort((a,b)=>a.startPage-b.startPage);
 // MOTTO pages are retained inside the preceding section (or the following
 // section when MOTTO appears first), but never exported as a separate PDF.
 const motto=detected.find(s=>s.key==='MOTTO');
 const active=detected.filter(s=>s.key!=='MOTTO');
 if(motto){
  const previous=active.filter(s=>s.endPage+1===motto.startPage).at(-1);
  if(previous){previous.endPage=motto.endPage;previous.pageCount=previous.endPage-previous.startPage+1;}
  else{
   const next=active.find(s=>s.startPage===motto.endPage+1);
   if(!next)throw Error('Halaman MOTTO tidak dapat digabungkan dengan bagian skripsi lain. Periksa urutan halaman.');
   next.startPage=motto.startPage;next.pageCount=next.endPage-next.startPage+1;
  }
 }
 active.sort((a,b)=>a.startPage-b.startPage);
 const keys=new Set(active.map(s=>s.key));
 if(!(['BAB_I','BAB_II','BAB_III','DAFTAR_PUSTAKA'] as SectionKey[]).every(k=>keys.has(k))||keys.has('BAB_V')&&!keys.has('BAB_IV'))throw Error('Batas BAB atau daftar pustaka belum dapat dipastikan. Periksa PDF di Menu 1 Link 3 (Pisah Skripsi).');
 validateSplitRanges(active,total,true);
 const missing=all.filter(s=>!s.detected).map(s=>s.label);
 return {identity,sections:active,warnings:missing.length?['PERPUS: bagian berikut tidak terdeteksi (mungkin tidak ada atau masih tergabung di bagian lain): '+missing.join(', ')+'. Periksa batas halaman sebelum setor.']:[]};
}
// PDF.js versions may expose cleanup or destroy on different objects.
// Releasing a reader is best effort, never an export validation step.
export async function releaseLibraryPdfReader(reader:unknown):Promise<void>{
 try{
  const doc=reader as {destroy?:()=>unknown;cleanup?:()=>unknown}|null;
  if(typeof doc?.destroy==='function')await doc.destroy();
  else if(typeof doc?.cleanup==='function')await doc.cleanup();
 }catch{/* The PDF bytes have already been read; cleanup cannot invalidate them. */}
}
export async function appendLibraryPackage(zip:JSZip,thesisPdf:Blob,metadata:JournalArticle['metadata'],onProgress?:(s:string)=>void,signedPages?:SignedPageUploads){
 const bytes=await thesisPdf.arrayBuffer();
 const count=await (async()=> (await PDFDocument.load(bytes)).getPageCount())();
 const {extractPdfText}=await import('../../pisahSkripsi/lib/pdfExtractor');
 const result=await extractPdfText(bytes,(n,total)=>onProgress?.('PERPUS: membaca halaman '+n+'/'+total),()=>onProgress?.('PERPUS: memakai pembaca PDF cadangan...'));
 try{
  const plan=planLibrarySections(result.pages,metadata,count);
  assertSignedPageTargets(plan.sections,signedPages);
  await releaseLibraryPdfReader(result.pdfDoc);result.pdfDoc=null;
  const files=await splitPdfSections(bytes,plan.sections,(n,total)=>onProgress?.('PERPUS: memisahkan bagian '+n+'/'+total),true);
  try{
   if(files.length!==plan.sections.length)throw Error('Jumlah file PERPUS tidak cocok.');
   const folder=zip.folder('PERPUS/'+plan.identity.folder);
   if(!folder)throw Error('Folder PERPUS gagal dibuat.');
   for(const file of files){
    const upload=signedPages?.[file.key as SignedPageKey];
    if(upload){onProgress?.('PERPUS: mengganti '+file.label+' dengan berkas bertanda tangan...');folder.file(file.filename,await replaceSignedSectionFirstPage(file.blob,upload));}
    else folder.file(file.filename,file.blob);
   }
   return {count:files.length,warnings:plan.warnings};
  }finally{for(const file of files)URL.revokeObjectURL(file.url);}
 }finally{await releaseLibraryPdfReader(result.pdfDoc);}
}
