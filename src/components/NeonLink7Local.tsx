import React,{useRef,useState} from 'react';
import {recoverySourceFileSupported} from '../utils/neonArticleInput';
import {SkripsiUploader} from '../journalConverter/components/SkripsiUploader';
import {buildLink7LocalFallback} from '../journalConverter/utils/link7LocalFallback';
import {buildJournalDocx} from '../journalConverter/utils/docxExport';
import {assertUsableWord} from '../journalConverter/utils/draftDownload';
import {normalizeWithLibreOffice,buildTemplateArticleWord} from '../journalConverter/utils/journalTemplateService';
import {JournalFacultyPicker} from '../journalConverter/JournalFacultyPicker';
import {selectRecoveryJournal,validateRecoveryJournal,type Mode,type Evidence} from '../utils/neonJournalSelection';
import {resolveAutoProgram} from '../journalConverter/utils/autoJournal';
import {translateInBrowser,validateAbstractTranslation} from '../journalConverter/utils/localAbstractTranslation';
import {tryCompatibleWord} from '../journalConverter/utils/recoveryWordCompatibility';
import type {SkripsiInput} from '../journalConverter/types/journal';
export function NeonLink7Local({verify}:{verify:()=>Promise<unknown>}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[warnings,setWarnings]=useState<string[]>([]);
 const [file,setFile]=useState<{blob:Blob;name:string;journalId?:string;compatible?:boolean}|null>(null);
 const [mode,setMode]=useState<Mode>('auto'),[faculty,setFaculty]=useState(''),[manualId,setManualId]=useState(''),[titleEn,setTitleEn]=useState('');
 const [evidence,setEvidence]=useState<Evidence>({prodi:'',coverProdi:'',hasSource:false,confirmed:false,articleCover:false});
 const [preferCompatible,setPreferCompatible]=useState(true);
 const lock=useRef(false);
 const clearOutput=()=>{setFile(null);setWarnings([]);setError('');setMessage('');};
 const download=async(output:{blob:Blob;name:string})=>{
  await verify();
  const url=URL.createObjectURL(output.blob);const a=document.createElement('a');a.href=url;a.download=output.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  setMessage('Permintaan unduhan dikirim. Periksa folder Download.');
 };
 let journal:ReturnType<typeof selectRecoveryJournal>=null,templateBlock='';
 try{journal=selectRecoveryJournal(mode,evidence,manualId);}catch(e){templateBlock=String((e as Error).message);}
 const detected=resolveAutoProgram(evidence);
 const normalizeOutput=async(output:{blob:Blob;name:string;journalId?:string;compatible?:boolean})=>{
  if(!output.journalId||output.compatible)return output;
  await verify();
  setMessage('Menyimpan ulang Word melalui konverter ZAIN.NET...');
  const result=await tryCompatibleWord(output.blob,output.journalId,normalizeWithLibreOffice);
  return {...output,blob:result,compatible:true};
 };
 const retryCompatible=async()=>{
  if(lock.current||!file?.journalId)return;
  lock.current=true;setBusy(true);setError('');
  try{const output=await normalizeOutput(file);setFile(output);await download(output);}
  catch(e){setMessage('');setError('Word kompatibel belum tersedia: '+String((e as Error).message||e)+'. Draf lokal tetap tersimpan, tidak perlu membuat artikel ulang.');}
  finally{lock.current=false;setBusy(false);}
 };
 const generate=async(input:SkripsiInput)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError('');setFile(null);setWarnings([]);
  try{
   if(!recoverySourceFileSupported(input.originalFile?.name))throw Error('Unggah skripsi PDF atau Word DOCX asli.');
   if(!input.metadata.judul?.trim())throw Error('Judul skripsi asli belum tersedia. Periksa metadata.');
   const chosen=validateRecoveryJournal(mode,evidence,manualId,input.rawText,input.metadata.prodi||'');
   if(mode!=='normal'&&(!chosen||chosen.id!==journal?.id))throw Error('Prodi atau template berubah. Periksa pilihan sebelum membuat artikel.');
   await verify();
   setMessage('Menyusun artikel dari skripsi asli...');
   const result=await buildLink7LocalFallback(input,{simpleExtractive:true,academicQuality:true,allowMissingEnglish:true,journalId:chosen?.id,abstractWords:chosen?.abstractWords,status:setMessage});
   const notes=[...result.warnings,'Mode pemulihan lokal: jumlah halaman belum diukur; periksa dokumen sebelum publikasi.'];
   if(chosen&&chosen.abstractLanguage!=='id-only'&&!result.article.abstract.abstrakEnglish?.trim()&&result.article.abstract.abstrakIndo?.trim()){
    try{const translated=await translateInBrowser(result.article.abstract);validateAbstractTranslation(result.article.abstract,translated);result.article.abstract.abstrakEnglish=translated.abstractEn;result.article.abstract.keywordsEnglish=translated.keywordsEn;result.article.translationEngine='fallback';result.article.abstractEnglishFallback=false;}
    catch{notes.push('Penerjemah Inggris lokal tidak tersedia. Abstrak Inggris tidak dibuat-buat.');}
   }
   if(!result.article.abstract.abstrakIndo?.trim()&&!result.article.abstract.abstrakEnglish?.trim())notes.push('Abstrak asli tidak ditemukan pada skripsi. Draf perlu diperiksa dan dilengkapi manual.');
   let blob:Blob;
   if(chosen){
    setMessage('Menerapkan master jurnal '+chosen.name+'...');
    const formatted=await buildTemplateArticleWord(result.article,chosen.id,titleEn||result.article.metadata.judulEnglish||'',{localOnly:true});
    if(formatted.templateApplied!==true)throw Error('Master jurnal tidak berhasil diterapkan. Artikel tanpa template tidak diunduh.');
    blob=formatted.blob;notes.push(...formatted.warnings);
   }else{blob=await buildJournalDocx(result.article,{allowMissingEnglish:true,draftWarnings:notes});}
   await assertUsableWord(blob);
   const name='Draf_Artikel_'+(chosen?chosen.id.toUpperCase()+'_':'Standar_')+(input.metadata.nama||'Mahasiswa').replace(/[^a-zA-Z0-9_-]+/g,'_')+'.docx';
   let output:{blob:Blob;name:string;journalId?:string;compatible?:boolean}={blob,name,journalId:chosen?.id};
   if(chosen&&preferCompatible){
    try{
     // Short health probe: skip remote processing when recovery is truly offline.
     const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),5000);
     let ready=false;
     try{const health=await fetch('/api/journal7/health',{signal:controller.signal,cache:'no-store',credentials:'omit'});ready=health.ok&&(await health.json()).status==='ok';}finally{clearTimeout(timer);}
     if(!ready)throw Error('Konverter tidak siap.');
     output=await normalizeOutput(output);
     notes.push('Word disimpan ulang oleh konverter dan isi serta footnote telah dibandingkan dengan draf lokal.');
    }catch(e){notes.push('Normalisasi kompatibilitas Word belum berhasil; hasil lokal tetap tersedia. Gunakan tombol Unduh Word kompatibel saat konverter aktif. '+String((e as Error).message||e).slice(0,180));}
   }
   setFile(output);setWarnings([...new Set(notes)]);await download(output);
  }catch(e){setMessage('');setError(e instanceof Error?e.message:'Pembuatan lokal gagal.');}finally{lock.current=false;setBusy(false);}
 };
 return <section className="max-w-5xl mx-auto px-4 py-5 space-y-3"><h1 className="text-2xl font-black">Generator Artikel (Link 7) — Cadangan Lokal</h1><p className="rounded-lg bg-amber-50 p-3 text-amber-900">Khusus admin • Word dengan master jurnal asli, tanpa transaksi. ZIP, PDF, cover CD dan pengukuran halaman server belum aktif.</p>
 <section className="bg-white rounded-2xl p-4 border border-emerald-200 space-y-3"><h2 className="font-bold text-lg">Template jurnal</h2><div className="flex gap-2 flex-wrap">{([['auto','Otomatis dari cover'],['manual','Pilih manual'],['normal','Artikel biasa tanpa template']] as const).map(([id,label])=><button key={id} type="button" disabled={busy} aria-pressed={mode===id} onClick={()=>{clearOutput();setMode(id);setFaculty('');setManualId('');setTitleEn('');}} className={'rounded-lg border p-2 font-bold '+(mode===id?'bg-emerald-100 border-emerald-600':'bg-white border-slate-300')}>{label}</button>)}</div>
 {mode==='auto'&&<div role="status" className="text-sm"><p>Prodi cover: {evidence.coverProdi||'Belum terbaca'}</p><p>Prodi pada formulir: {evidence.prodi||'Belum tersedia'}</p><p>{journal?'Template otomatis: '+journal.name:detected?'Master belum tersedia: '+detected.name:'Unggah skripsi PDF atau Word asli; periksa prodi jika tidak cocok.'}</p></div>}
 {mode==='manual'&&<JournalFacultyPicker localOnly faculty={faculty} journalId={manualId} disabled={busy} onFaculty={v=>{clearOutput();setFaculty(v);setManualId('');setTitleEn('');}} onJournal={v=>{clearOutput();setManualId(v);setTitleEn('');}}/>}
 {journal&&<label className="block text-sm"><input type="checkbox" checked={preferCompatible} disabled={busy} onChange={e=>setPreferCompatible(e.target.checked)}/> Simpan ulang agar lebih kompatibel dengan Microsoft Word (mengirim draf ke konverter ZAIN.NET jika tersedia).</label>}{journal&&<p className="font-bold text-emerald-800">Master terpilih: {journal.name} • {journal.bodyFont} {journal.bodySize||''} pt</p>}{journal?.requiresEnglishTitle&&<label className="block text-sm">Judul Inggris (jika tersedia)<input disabled={busy} value={titleEn} onChange={e=>{clearOutput();setTitleEn(e.target.value);}} className="border rounded p-2 w-full"/></label>}{templateBlock&&evidence.hasSource&&<p role="alert" className="text-amber-800 text-sm">{templateBlock}</p>}</section>
 {error&&<p role="alert" className="text-red-700">{error}</p>}{message&&<p role="status">{message}</p>}{file&&<button type="button" disabled={busy} onClick={()=>void download(file).catch(e=>setError(String(e.message||e)))} className="rounded-lg bg-emerald-700 text-white font-bold p-3">Unduh ulang Word</button>}{file?.journalId&&!file.compatible&&<button type="button" disabled={busy} onClick={()=>void retryCompatible()} className="rounded-lg border border-emerald-700 text-emerald-800 font-bold p-3">Unduh Word kompatibel</button>}{file?.compatible&&<p className="text-sm text-emerald-800">Word telah disimpan ulang oleh konverter; uji pada perangkat Anda.</p>}{warnings.some(w=>/Abstrak Indonesia asli dipertahankan|Abstrak asli tidak ditemukan/.test(w))&&<p role="status" className="text-amber-800 text-sm">{warnings.filter(w=>/Abstrak Indonesia asli dipertahankan|Abstrak asli tidak ditemukan/.test(w)).join(' ')}</p>}{warnings.length>0&&<details className="text-sm"><summary>Catatan kualitas draf</summary>{warnings.map((w,i)=><p key={i}>{w}</p>)}</details>}<SkripsiUploader outputMode="word" recoveryLocalOnly isLoading={busy} onSubmit={generate} onProgramChange={setEvidence} templateBlock={templateBlock} templateSummary={journal?'Master '+journal.name:undefined}/></section>;
}
