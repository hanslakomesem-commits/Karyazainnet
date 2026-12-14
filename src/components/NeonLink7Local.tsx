import React,{useRef,useState} from 'react';
import {SkripsiUploader} from '../journalConverter/components/SkripsiUploader';
import {buildLink7LocalFallback} from '../journalConverter/utils/link7LocalFallback';
import {buildJournalDocx} from '../journalConverter/utils/docxExport';
import {assertUsableWord} from '../journalConverter/utils/draftDownload';
import type {SkripsiInput} from '../journalConverter/types/journal';
export function NeonLink7Local({verify}:{verify:()=>Promise<unknown>}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[warnings,setWarnings]=useState<string[]>([]);
 const [file,setFile]=useState<{blob:Blob;name:string}|null>(null);
 const lock=useRef(false);
 const download=async(output:{blob:Blob;name:string})=>{
  await verify();
  const url=URL.createObjectURL(output.blob);const a=document.createElement('a');a.href=url;a.download=output.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  setMessage('Permintaan unduhan dikirim. Periksa folder Download.');
 };
 const generate=async(input:SkripsiInput)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setFile(null);setWarnings([]);
  try{
   if(!input.originalFile?.name.toLowerCase().endsWith('.docx'))throw Error('Unggah skripsi Word DOCX asli.');
   await verify();
   const result=await buildLink7LocalFallback(input,{simpleExtractive:true,academicQuality:true,allowMissingEnglish:true,status:setMessage});
   const notes=[...result.warnings,'Mode pemulihan lokal: format artikel standar; abstrak Inggris yang tidak tersedia dan jumlah halaman belum diverifikasi. Periksa dokumen sebelum publikasi.'];
   const blob=await buildJournalDocx(result.article,{allowMissingEnglish:true,draftWarnings:notes});await assertUsableWord(blob);
   const name='Draf_Artikel_Neon_'+(input.metadata.nama||'Mahasiswa').replace(/[^a-zA-Z0-9_-]+/g,'_')+'.docx';
   const output={blob,name};setFile(output);setWarnings(notes);await download(output);
  }catch(e){setError(e instanceof Error?e.message:'Pembuatan lokal gagal.');}finally{lock.current=false;setBusy(false);}
 };
 return <section className="max-w-5xl mx-auto px-4 py-5 space-y-3"><h1 className="text-2xl font-black">Generator Artikel (Link 7) — Cadangan Lokal</h1><p className="rounded-lg bg-amber-50 p-3 text-amber-900">Khusus admin • Word standar dari skripsi asli, tidak menggunakan API penyusunan atau saldo. ZIP, PDF, cover CD, template jurnal dan pengukuran halaman belum aktif di mode ini.</p>{error&&<p role="alert" className="text-red-700">{error}</p>}{message&&<p role="status">{message}</p>}{file&&<button type="button" disabled={busy} onClick={()=>void download(file).catch(e=>setError(String(e.message||e)))} className="rounded-lg bg-emerald-700 text-white font-bold p-3">Unduh ulang Word</button>}{warnings.length>0&&<details className="text-sm"><summary>Catatan kualitas draf</summary>{warnings.map((w,i)=><p key={i}>{w}</p>)}</details>}<SkripsiUploader outputMode="word" recoveryLocalOnly isLoading={busy} onSubmit={generate}/></section>;
}
