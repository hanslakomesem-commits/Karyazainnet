import {snapshotUpload} from './stableUpload';
import {PDFDocument} from 'pdf-lib';
import type {SectionRange} from '../../pisahSkripsi/types';
export const SIGNED_PAGE_OPTIONS=[
 {key:'HALAMAN_PERSETUJUAN',label:'Halaman Persetujuan'},
 {key:'HALAMAN_PENGESAHAN',label:'Halaman Pengesahan'},
 {key:'KEASLIAN_TULISAN',label:'Keaslian Tulisan'},
] as const;
export type SignedPageKey=typeof SIGNED_PAGE_OPTIONS[number]['key'];
export type SignedPageUpload={fileName:string;pdf:Blob;pageCount:number;page:number};
export type SignedPageUploads=Partial<Record<SignedPageKey,SignedPageUpload>>;
export const hasSignedPages=(uploads?:SignedPageUploads)=>SIGNED_PAGE_OPTIONS.some(({key})=>!!uploads?.[key]);
export const validSignedPage=(u:SignedPageUpload)=>Number.isInteger(u.page)&&Number.isInteger(u.pageCount)&&u.page>=1&&u.page<=u.pageCount&&u.pdf.size>0;
export async function readSignedPage(file:File):Promise<SignedPageUpload>{
 if(!file.size)throw Error('File kosong.');
 if(/\.pdf$/i.test(file.name)){
  const stable=await snapshotUpload(file);const doc=await PDFDocument.load(await stable.arrayBuffer());const pageCount=doc.getPageCount();
  if(pageCount<1)throw Error('PDF tidak memiliki halaman.');
  return {fileName:file.name,pdf:stable,pageCount,page:pageCount===1?1:0};
 }
 if(!/\.(jpe?g|png|webp)$/i.test(file.name))throw Error('Gunakan PDF, JPG, JPEG, PNG, atau WebP.');
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise<HTMLImageElement>((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Foto tidak dapat dibaca.'));image.src=url;});
  if(!img.naturalWidth||!img.naturalHeight)throw Error('Foto kosong.');
  const factor=Math.min(1,4000/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*factor));canvas.height=Math.max(1,Math.round(img.naturalHeight*factor));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Pembaca foto tidak tersedia.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const jpeg=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Gagal mengubah foto menjadi PDF.')),'image/jpeg',.95));
  const doc=await PDFDocument.create();const page=doc.addPage([595.28,841.89]);const embedded=await doc.embedJpg(await jpeg.arrayBuffer());
  const size=embedded.scale(Math.min(page.getWidth()/embedded.width,page.getHeight()/embedded.height));
  page.drawImage(embedded,{x:(page.getWidth()-size.width)/2,y:(page.getHeight()-size.height)/2,width:size.width,height:size.height});
  return {fileName:file.name,pdf:new Blob([new Uint8Array(await doc.save())],{type:'application/pdf'}),pageCount:1,page:1};
 }finally{URL.revokeObjectURL(url);}
}
export function assertSignedPageTargets(sections:SectionRange[],uploads?:SignedPageUploads):void{
 for(const {key,label} of SIGNED_PAGE_OPTIONS){
  const upload=uploads?.[key];if(!upload)continue;
  if(!validSignedPage(upload))throw Error(label+': pilih halaman PDF pengganti yang valid.');
  if(sections.filter(s=>s.key===key&&s.detected).length!==1)throw Error(label+' tidak ditemukan secara pasti di PDF skripsi. Periksa halaman asli sebelum membuat paket PERPUS.');
 }
}
/** Replace only the first page of the detected section; retain the rest, including MOTTO. */
export async function replaceSignedSectionFirstPage(section:Blob,upload:SignedPageUpload):Promise<Blob>{
 if(!validSignedPage(upload))throw Error('Halaman pengganti belum valid.');
 const original=await PDFDocument.load(await section.arrayBuffer()),signed=await PDFDocument.load(await upload.pdf.arrayBuffer());
 if(!original.getPageCount()||signed.getPageCount()!==upload.pageCount)throw Error('Jumlah halaman berkas tidak sesuai.');
 const out=await PDFDocument.create();const [replacement]=await out.copyPages(signed,[upload.page-1]);out.addPage(replacement);
 const rest=Array.from({length:original.getPageCount()-1},(_,i)=>i+1);
 if(rest.length)for(const page of await out.copyPages(original,rest))out.addPage(page);
 return new Blob([new Uint8Array(await out.save())],{type:'application/pdf'});
}
