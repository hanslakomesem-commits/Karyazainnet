import React,{useState} from 'react';
import {SIGNED_PAGE_OPTIONS,readSignedPage,validSignedPage,type SignedPageUploads,type SignedPageKey} from '../utils/signedLibraryPages';
type Props={value:SignedPageUploads;onChange:(v:SignedPageUploads)=>void;enabled:boolean;onEnabled:(v:boolean)=>void;busy:boolean;onBusy:(v:boolean)=>void;disabled:boolean};
export function SignedLibraryPagePicker({value,onChange,enabled,onEnabled,busy,onBusy,disabled}:Props){
 const [errors,setErrors]=useState<Partial<Record<SignedPageKey,string>>>({});
 const locked=disabled||busy;
 const update=(key:SignedPageKey,upload:SignedPageUploads[SignedPageKey])=>onChange({...value,[key]:upload});
 const choose=async(key:SignedPageKey,e:React.ChangeEvent<HTMLInputElement>)=>{
  const file=e.target.files?.[0];e.target.value='';if(!file||locked)return;
  onBusy(true);update(key,undefined);setErrors(prev=>({...prev,[key]:''}));
  try{update(key,await readSignedPage(file));}catch(err){update(key,{fileName:file.name,pdf:new Blob([]),pageCount:0,page:0});setErrors(prev=>({...prev,[key]:err instanceof Error?err.message:'File tidak dapat dibaca.'}));}finally{onBusy(false);}
 };
 return <section className="sm:col-span-2 rounded-2xl border border-slate-200 bg-white p-4 space-y-3" aria-label="Penggantian halaman bertanda tangan untuk CD dan PERPUS">
  <h4 className="font-bold text-sm text-slate-900">Kelengkapan tanda tangan skripsi CD dan PERPUS</h4>
  <p className="text-xs text-slate-600">Jika PDF skripsi sudah lengkap, tidak perlu mengunggah ulang. Pilih penggantian hanya untuk halaman yang belum bertanda tangan. Gunakan berkas asli mahasiswa yang sama.</p>
  <div className="grid gap-2 sm:grid-cols-2">
   <label className="flex gap-2 rounded-xl border p-3 text-sm"><input type="radio" name="signed-library-mode" checked={!enabled} onChange={()=>{onEnabled(false);onChange({});setErrors({});}} disabled={locked}/> Semua halaman sudah lengkap</label>
   <label className="flex gap-2 rounded-xl border p-3 text-sm"><input type="radio" name="signed-library-mode" checked={enabled} onChange={()=>onEnabled(true)} disabled={locked}/> Ada halaman yang perlu diganti</label>
  </div>
  {enabled&&<div className="grid gap-3 sm:grid-cols-3">
   {SIGNED_PAGE_OPTIONS.map(({key,label})=>{const upload=value[key];return <div key={key} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2 min-w-0">
     <label className="block text-sm font-semibold text-slate-800">{label}<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={e=>void choose(key,e)} disabled={locked} className="block w-full mt-2 text-xs"/></label>
     <p className="text-[11px] text-slate-500">PDF / foto. Kosongkan jika halaman asli sudah lengkap.</p>
     {errors[key]&&<p role="alert" className="text-xs text-rose-700">{errors[key]}</p>}
     {upload&&<><p className={"text-xs font-semibold break-all "+(validSignedPage(upload)?"text-emerald-800":"text-rose-700")}>{upload.fileName} {upload.pageCount>0?' ('+upload.pageCount+' halaman)':' — belum valid'}</p>
      {upload.pageCount>1&&<label className="block text-xs text-slate-700">Pilih nomor halaman bertanda tangan dalam PDF ini<input type="number" min={1} max={upload.pageCount} step={1} value={upload.page||''} onChange={e=>update(key,{...upload,page:Number(e.target.value)})} disabled={locked} className="block w-full border rounded p-2 mt-1"/></label>}
      {!errors[key]&&!validSignedPage(upload)&&<p className="text-xs text-rose-700">Pilih halaman 1–{upload.pageCount}.</p>}
      <button type="button" disabled={locked} onClick={()=>{update(key,undefined);setErrors(prev=>({...prev,[key]:''}));}} className="text-xs font-semibold underline">Hapus pengganti</button>
     </>}
    </div>;})}
  </div>}
  {busy&&<p role="status" className="text-xs text-blue-800">Memeriksa halaman tambahan...</p>}
  {enabled&&<p className="text-xs text-slate-600">Unggah minimal satu halaman. Pastikan jenis halaman dan tanda tangannya benar. Halaman pengganti akan masuk ke skripsi Word dan PDF di folder CD serta PDF bagian terkait di PERPUS. Word asli tetap harus memiliki batas halaman yang dapat dipastikan; foto dimasukkan sebagai gambar utuh.</p>}
 </section>;
}
