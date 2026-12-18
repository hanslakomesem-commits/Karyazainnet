import React,{useEffect,useRef,useState} from 'react';
import {PDFDocument} from 'pdf-lib';
import {extractPdfText,forceHighPrecisionOcr} from '../lib/pdfExtractor';
import {convertImagesToPdfBuffer} from '../lib/imageToPdf';
import {signedPageKinds,signedPageLabels,detectSignedPageKinds,signedIdentity,automaticSignedTarget,replacementSectionRanges,replaceSignedPages,type SignedPageKind,type SignedReplacement} from '../lib/signedPageReplacement';
import type {PageTextInfo,SectionRange,ThesisMetadata} from '../types';

type Props={recoveryLocalOnly?:boolean;buffer:ArrayBuffer;pages:PageTextInfo[];sections:SectionRange[];metadata:ThesisMetadata;onBusy:(value:boolean)=>void;onApplied:(buffer:ArrayBuffer,pages:PageTextInfo[],sections:SectionRange[])=>Promise<void>};
type Slots=Partial<Record<SignedPageKind,File>>;
export function SignedPagesUpload({buffer,pages,sections,metadata,onBusy,onApplied,recoveryLocalOnly=false}:Props){
 const [files,setFiles]=useState<Slots>({});
 const [applied,setApplied]=useState<Partial<Record<SignedPageKind,string>>>({});
 const [status,setStatus]=useState('');
 const [error,setError]=useState('');
 const [working,setWorking]=useState(false);
 const active=useRef(true);
 const busy=useRef(false);
 useEffect(()=>{active.current=true;return()=>{active.current=false;onBusy(false);};},[onBusy]);
 const count=signedPageKinds.filter(k=>files[k]).length;
 const select=(kind:SignedPageKind,file?:File)=>{
   if(busy.current)return;
   const next={...files};
   if(file)next[kind]=file;else delete next[kind];
   setFiles(next);setError('');setStatus('');onBusy(signedPageKinds.some(k=>next[k]));
 };
 const apply=async()=>{
   if(busy.current||!count)return;
   busy.current=true;setWorking(true);setError('');onBusy(true);
   try{
     const selected=signedPageKinds.filter(k=>files[k]);
     let main=[...pages];
     const missing=selected.filter(k=>!automaticSignedTarget(k,main,sections));
     if(missing.length){
       // Only inspect likely sparse original pages; never OCR the uploaded photo
       // just to decide its type, which is already explicit in the column.
       const relevant=main.filter(p=>p.pageNumber>1&&
         ((missing.some(k=>k!=='KEASLIAN_TULISAN')&&p.pageNumber<=14)||
          (missing.includes('KEASLIAN_TULISAN')&&(p.pageNumber<=14||p.pageNumber>main.length-24)))&&
         p.text.trim().length<120).map(p=>p.pageNumber);
       if(relevant.length){
         setStatus('Memeriksa posisi halaman asli…');
         try{
           const scanned=await forceHighPrecisionOcr(buffer,(curr,total)=>{if(active.current)setStatus('Memeriksa halaman asli ('+curr+'/'+total+')');},relevant,recoveryLocalOnly);
           main=main.map(p=>{const q=scanned.find(s=>s.pageNumber===p.pageNumber);return q?.text.trim()?q:p;});
         }catch(e){console.warn('OCR posisi halaman tidak lengkap.',e);}
       }
     }
     const replacements:SignedReplacement[]=[];
     for(const kind of selected){
       if(!active.current)return;
       const file=files[kind]!;
       const target=automaticSignedTarget(kind,main,sections);
       if(!target)throw Error(signedPageLabels[kind]+': posisi halaman asli belum dapat dipastikan. PDF awal dipertahankan agar halaman lain tidak tertimpa.');
       setStatus('Menyiapkan '+signedPageLabels[kind]+'…');
       const isPhoto=/\.(?:jpe?g|png)$/i.test(file.name)||/^image\/(?:jpeg|png)$/.test(file.type);
       if(!isPhoto&&!/\.pdf$/i.test(file.name)&&file.type!=='application/pdf')throw Error('Format tidak didukung: '+file.name+'. Gunakan PDF, JPG, JPEG, atau PNG.');
       const bytes=isPhoto?await convertImagesToPdfBuffer([file]):await file.arrayBuffer();
       const n=(await PDFDocument.load(bytes.slice(0))).getPageCount();
       if(n!==1)throw Error(signedPageLabels[kind]+': unggah satu halaman PDF atau satu foto per kolom.');
       let text='';
       if(!isPhoto){
         // Native text only, for a best-effort identity check. Scanned pages
         // are accepted by explicit user choice without external OCR.
         const read=await extractPdfText(bytes,undefined,undefined,true,true,true).catch(()=>null);
         if(read){text=read.pages[0]?.text||'';if(read.pdfDoc)void read.pdfDoc.destroy().catch(()=>{});}
         if(signedIdentity(text,metadata)==='conflict')throw Error(signedPageLabels[kind]+': NIM berkas berbeda dari skripsi utama.');
         const headings=detectSignedPageKinds(text);
         if(headings.length&& !headings.includes(kind))throw Error('Judul berkas '+file.name+' tidak sesuai kolom '+signedPageLabels[kind]+'.');
       }
       replacements.push({kind,target,buffer:bytes,sourcePage:1,isPhoto,text});
     }
     const nextSections=replacementSectionRanges(sections,replacements,main.length);
     const merged=await replaceSignedPages(buffer,replacements);
     const nextPages=main.map(p=>{const r=replacements.find(x=>x.target===p.pageNumber);return r?{pageNumber:p.pageNumber,text:r.text,isOcr:r.isPhoto||!r.text.trim()}:p;});
     if(!active.current)return;
     setStatus('Memperbarui PDF skripsi…');
     await onApplied(merged,nextPages,nextSections);
     if(!active.current)return;
     setApplied(prev=>({...prev,...Object.fromEntries(selected.map(k=>[k,files[k]!.name]))}));
     setFiles({});setStatus(replacements.length+' halaman berhasil diganti pada posisi asli. Jumlah halaman tetap '+main.length+'. Hasil unduhan PDF dan ZIP menggunakan halaman terbaru.');onBusy(false);
   }catch(e:any){if(active.current){setStatus('');setError(e?.message||'Penggantian gagal. PDF sebelumnya tetap digunakan.');}}
   finally{busy.current=false;if(active.current)setWorking(false);}
 };
 return <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
   <div><h2 className="font-bold text-lg">Halaman Tambahan Bertanda Tangan (Opsional)</h2><p className="text-sm text-slate-500 dark:text-slate-300">Pilih satu PDF atau foto (JPG/JPEG/PNG) per kolom. Halaman yang diunggah menggantikan halaman lama, termasuk yang sudah bertanda tangan. Kolom kosong mempertahankan halaman sebelumnya.</p></div>
   <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
     {signedPageKinds.map((kind,i)=><div key={kind} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 min-w-0 space-y-2">
       <label className="block rounded-lg border-2 border-dashed border-blue-400 p-3 cursor-pointer min-w-0">
         <span className="block font-semibold text-blue-700 dark:text-blue-300">{i+1}. {signedPageLabels[kind]}</span>
         <span className="block text-xs text-slate-500 mt-1">PDF / JPG / PNG</span>
         <input aria-label={'Unggah '+signedPageLabels[kind]} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" disabled={working} className="block mt-2 max-w-full text-sm" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)select(kind,file);}}/>
       </label>
       {files[kind]?<div className="text-sm break-all"><p className="font-medium">{files[kind]!.name}</p><button type="button" disabled={working} onClick={()=>select(kind)} className="text-red-700 underline disabled:opacity-50">Hapus pilihan</button></div>:applied[kind]?<p className="text-sm text-emerald-700 dark:text-emerald-300 break-all">Sudah diganti: {applied[kind]}</p>:<p className="text-xs text-slate-500">Belum ada pengganti</p>}
     </div>)}
   </div>
   <p className="text-xs text-slate-500 dark:text-slate-300">Pastikan setiap file berasal dari mahasiswa yang sama dan sesuai dengan kolom. Foto atau scan tidak perlu menunggu OCR jenis halaman; tanda tangan dan stempel tidak digambar ulang.</p>
   {status&&<p role="status" className="text-sm font-semibold text-blue-700 dark:text-blue-300">{status}</p>}
   {error&&<p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
   {!!count&&<div className="flex flex-wrap gap-2"><button type="button" disabled={working} onClick={()=>void apply()} className="rounded-lg px-4 py-2 font-bold bg-blue-700 text-white disabled:opacity-50">{working?'Memproses…':'Terapkan '+count+' halaman pengganti'}</button><button type="button" disabled={working} onClick={()=>{setFiles({});setError('');setStatus('Tambahan dibatalkan. PDF sebelumnya tetap digunakan.');onBusy(false);}} className="rounded-lg border px-4 py-2 disabled:opacity-50">Batalkan tambahan</button></div>}
 </section>;
}
