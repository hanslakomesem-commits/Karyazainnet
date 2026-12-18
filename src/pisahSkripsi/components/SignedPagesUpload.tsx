import React,{useEffect,useRef,useState} from 'react';
import {PDFDocument} from 'pdf-lib';
import {extractPdfText,forceHighPrecisionOcr,renderPageToDataUrl} from '../lib/pdfExtractor';
import {convertImagesToPdfBuffer} from '../lib/imageToPdf';
import {signedPageKinds,signedPageLabels,detectSignedPageKinds,signedIdentity,automaticSignedTarget,replacementSectionRanges,replaceSignedPages,type SignedPageKind,type SignedReplacement} from '../lib/signedPageReplacement';
import type {PageTextInfo,SectionRange,ThesisMetadata} from '../types';

type Choice=SignedPageKind|'ignore'|'';
type Candidate={id:string;name:string;buffer:ArrayBuffer;sourcePage:number;isPhoto:boolean;text:string;preview:string;kind:Choice;target:number;reason:string;identity:'match'|'conflict'|'unknown';confirmed:boolean};
type Props={recoveryLocalOnly?:boolean;buffer:ArrayBuffer;pages:PageTextInfo[];sections:SectionRange[];metadata:ThesisMetadata;onBusy:(value:boolean)=>void;onApplied:(buffer:ArrayBuffer,pages:PageTextInfo[],sections:SectionRange[])=>Promise<void>};
export function SignedPagesUpload({buffer,pages,sections,metadata,onBusy,onApplied,recoveryLocalOnly=false}:Props){
 const [rows,setRows]=useState<Candidate[]>([]);
 const [scannedMain,setScannedMain]=useState<PageTextInfo[]>([]);
 const [status,setStatus]=useState('');
 const [error,setError]=useState('');
 const [working,setWorking]=useState(false);
 const active=useRef(true);
 const busy=useRef(false);
 useEffect(()=>{active.current=true;return()=>{active.current=false;onBusy(false);};},[onBusy]);
 const update=(id:string,patch:Partial<Candidate>)=>setRows(prev=>prev.map(r=>r.id===id?{...r,...patch}:r));
 const valid=(list:Candidate[])=>{
   const chosen=list.filter(r=>r.kind!=='ignore');
   return chosen.every(r=>r.kind&&Number.isInteger(r.target)&&r.target>1&&r.target<=pages.length&&r.confirmed&&r.identity!=='conflict')&&new Set(chosen.map(r=>r.target)).size===chosen.length&&new Set(chosen.map(r=>r.kind)).size===chosen.length;
 };
 const apply=async(list:Candidate[],main:PageTextInfo[])=>{
   if(!valid(list))throw Error('Selesaikan pilihan jenis, posisi, dan pemeriksaan identitas. Pilih satu pengganti per jenis.');
   const replacements:SignedReplacement[]=list.filter(r=>r.kind!=='ignore').map(r=>({kind:r.kind as SignedPageKind,target:r.target,buffer:r.buffer,sourcePage:r.sourcePage,isPhoto:r.isPhoto,text:r.text}));
   if(!replacements.length){setRows([]);setStatus('Tidak ada halaman yang diganti.');onBusy(false);return;}
   const nextSections=replacementSectionRanges(sections,replacements,main.length);
   const merged=await replaceSignedPages(buffer,replacements);
   const nextPages=main.map(p=>{const r=replacements.find(x=>x.target===p.pageNumber);return r?{pageNumber:p.pageNumber,text:r.text,isOcr:r.isPhoto||!r.text.trim()}:p;});
   if(!active.current)return;
   await onApplied(merged,nextPages,nextSections);
   if(!active.current)return;
   setRows([]);setStatus(replacements.length+' halaman berhasil diganti pada posisi asli. Jumlah halaman tetap '+main.length+'. Gunakan tombol Download Semua Bagian (ZIP) untuk memisahkan dan mengunduh hasil.');onBusy(false);
 };
 const inspect=async(files:File[])=>{
   if(!files.length||busy.current)return;
   busy.current=true;setWorking(true);onBusy(true);setRows([]);setError('');setStatus('Membaca berkas tambahan...');
   const list:Candidate[]=[];
   try{
     for(const [index,file] of files.entries()){
       if(!active.current)return;
       const isPhoto=/\.(?:jpe?g|png|webp|bmp)$/i.test(file.name)||file.type.startsWith('image/');
       if(!isPhoto&&!/\.pdf$/i.test(file.name)&&file.type!=='application/pdf')throw Error('Format tambahan tidak didukung: '+file.name);
       setStatus('Membaca berkas '+(index+1)+'/'+files.length+': '+file.name);
       const bytes=isPhoto?await convertImagesToPdfBuffer([file]):await file.arrayBuffer();
       const count=(await PDFDocument.load(bytes.slice(0))).getPageCount();
       if(!count)throw Error('Berkas tambahan kosong: '+file.name);
       const result=await extractPdfText(bytes,undefined,undefined,recoveryLocalOnly,recoveryLocalOnly).catch(()=>({pages:[] as PageTextInfo[],pdfDoc:null}));
       const byPage=new Map(result.pages.map(p=>[p.pageNumber,p.text]));
       const needOcr=Array.from({length:count},(_,i)=>i+1).filter(p=>isPhoto||detectSignedPageKinds(byPage.get(p)||'').length!==1||signedIdentity(byPage.get(p)||'',metadata)==='unknown');
       if(needOcr.length){
         try{const scanned=await forceHighPrecisionOcr(bytes,(curr,total)=>{if(active.current)setStatus('OCR '+file.name+' ('+curr+'/'+total+')');},needOcr);
           for(const p of scanned){const original=byPage.get(p.pageNumber)||'';if(p.text.trim())byPage.set(p.pageNumber,original.trim()?original+'\n'+p.text:p.text);}
         }catch(e){console.warn('OCR tambahan tidak lengkap; pilihan manual tersedia.',e);}
       }
       try{
         for(let p=1;p<=count;p++){
           const text=byPage.get(p)||'';
           // Prefer a heading from either native or OCR text (combined text may
           // put the OCR heading below the first lines).
           const native=result.pages.find(x=>x.pageNumber===p)?.text||'';
           const tail=text.startsWith(native+'\n')?text.slice(native.length+1):text;
           const kinds=[...new Set([...detectSignedPageKinds(native),...detectSignedPageKinds(tail)])];
           const identity=signedIdentity(text,metadata);
           const preview=result.pdfDoc?await renderPageToDataUrl(result.pdfDoc,p,0.32):'';
           list.push({id:index+':'+p,name:file.name,buffer:bytes,sourcePage:p,isPhoto,text,preview,kind:kinds.length===1?kinds[0]:'',target:0,identity,confirmed:false,reason:kinds.length>1?'Beberapa judul terdeteksi. Unggah satu halaman per foto jika foto berisi lebih dari satu halaman.':kinds.length===0?'OCR tidak dapat menentukan jenis halaman.':''});
         }
       }finally{if(result.pdfDoc)void result.pdfDoc.destroy().catch(()=>{});}
     }
     let main=[...pages];
     const missing=signedPageKinds.filter(k=>list.some(r=>r.kind===k)&&!automaticSignedTarget(k,main,sections));
     if(missing.length){
       // Restrict automatic OCR to likely front/back and the page ranges that
       // were already detected; avoid scanning a full thesis unnecessarily.
       const relevant=main.filter(p=>p.pageNumber>1&&(p.pageNumber<=14||p.pageNumber>main.length-24||sections.some(s=>missing.includes(s.key as SignedPageKind)&&s.startPage===p.pageNumber))&&(!p.text.trim()||p.text.trim().length<120)).map(p=>p.pageNumber);
       if(relevant.length)try{
         const scanned=await forceHighPrecisionOcr(buffer,(curr,total)=>{if(active.current)setStatus('OCR lokasi halaman skripsi ('+curr+'/'+total+')');},relevant);
         main=main.map(p=>{const q=scanned.find(s=>s.pageNumber===p.pageNumber);return q?.text.trim()?q:p;});
       }catch(e){console.warn('OCR lokasi skripsi tidak lengkap; gunakan posisi manual.',e);}
     }
     for(const r of list){
       if(r.kind&&r.kind!=='ignore')r.target=automaticSignedTarget(r.kind,main,sections);
       if(r.identity==='conflict')r.reason='NIM berbeda dari skripsi utama. Abaikan dan unggah halaman yang benar.';
       else if(!r.reason&&r.identity==='unknown')r.reason='Nama/NIM belum cocok otomatis. Periksa dokumen sebelum menerapkan.';
       else if(!r.reason&&!r.target)r.reason='Posisi halaman asli belum pasti. Pilih nomor halaman PDF.';
       else if(!r.reason&&list.filter(x=>x.kind===r.kind).length>1)r.reason='Lebih dari satu kandidat sejenis. Pilih halaman yang sudah ditandatangani; abaikan lainnya.';
       r.confirmed=!r.reason&&!!r.kind&&!!r.target&&r.identity==='match';
     }
     if(!active.current)return;
     setScannedMain(main);setRows(list);
     if(valid(list)){await apply(list,main);}
     else setStatus('Periksa hanya halaman yang belum pasti. Halaman lain terdeteksi otomatis.');
   }catch(e:any){if(active.current){setRows([]);setError(e?.message||'Gagal membaca tambahan. PDF asli tetap dipertahankan.');setStatus('');onBusy(false);}}
   finally{busy.current=false;if(active.current)setWorking(false);}
 };
 const applyManual=async()=>{
   if(busy.current)return;
   busy.current=true;setWorking(true);setError('');
   try{await apply(rows,scannedMain.length?scannedMain:pages);}
   catch(e:any){if(active.current)setError(e?.message||'Penggantian gagal. PDF asli belum diubah.');}
   finally{busy.current=false;if(active.current)setWorking(false);}
 };
 return <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
   <div><h2 className="font-bold text-lg">Halaman Tambahan Bertanda Tangan (Opsional)</h2><p className="text-sm text-slate-500 dark:text-slate-300">Unggah persetujuan, pengesahan, dan keaslian tulisan sekaligus. PDF / JPG / JPEG / PNG. Nama file bebas; sistem membaca teks dan OCR otomatis. Unggah satu halaman per foto.</p></div>
   <label className="block rounded-xl border-2 border-dashed border-blue-400 p-4 text-center cursor-pointer">
     <span className="font-semibold text-blue-600 dark:text-blue-300">Pilih semua berkas tambahan</span>
     <input aria-label="Unggah halaman tambahan" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.bmp,application/pdf,image/*" disabled={working} className="block mx-auto mt-2 max-w-full text-sm" onChange={e=>{const files=Array.from(e.currentTarget.files||[]);e.currentTarget.value='';void inspect(files);}}/>
   </label>
   <p className="text-xs text-slate-500 dark:text-slate-300">Gunakan hanya foto atau PDF asli yang telah ditandatangani. OCR mengenali jenis halaman dan identitas, bukan mengesahkan keaslian tanda tangan, stempel, atau materai. Gambar dipertahankan tanpa menggambar ulang tanda tangan.</p>
   {status&&<p role="status" className="text-sm font-semibold text-blue-700 dark:text-blue-300">{status}</p>}
   {error&&<p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
   {rows.map(r=><div key={r.id} className="rounded-lg border p-3 space-y-2">
     <p className="font-semibold break-all">{r.name} — halaman {r.sourcePage}</p>
     {r.preview&&<img src={r.preview} alt={'Pratinjau '+r.name+' halaman '+r.sourcePage} className="max-h-56 max-w-full object-contain"/>}
     {r.confirmed&&!r.reason?<p className="text-sm text-emerald-700 dark:text-emerald-300">Terdeteksi otomatis: {signedPageLabels[r.kind as SignedPageKind]} → PDF halaman {r.target}</p>:<p className="text-sm text-amber-700 dark:text-amber-300">{r.reason||'Periksa pilihan.'}</p>}
     {(!r.confirmed||r.reason)&&<div className="space-y-2">
       <label className="block text-sm">Jenis halaman<select disabled={working} value={r.kind} onChange={e=>{const kind=e.target.value as Choice;update(r.id,{kind,target:kind&&kind!=='ignore'?automaticSignedTarget(kind,scannedMain.length?scannedMain:pages,sections):0,confirmed:false});}} className="block w-full border rounded p-2 bg-white text-slate-900">
         <option value="">Pilih jenis halaman</option>{r.identity!=='conflict'&&signedPageKinds.map(k=><option key={k} value={k}>{signedPageLabels[k]}</option>)}<option value="ignore">Abaikan halaman ini</option>
       </select></label>
       {r.kind&&r.kind!=='ignore'&&r.identity!=='conflict'&&<><label className="block text-sm">Nomor halaman fisik di PDF skripsi<input type="number" min={2} max={pages.length} disabled={working} value={r.target||''} onChange={e=>update(r.id,{target:Number(e.target.value),confirmed:false})} className="block w-full border rounded p-2 bg-white text-slate-900"/></label>
         <label className="flex items-start gap-2 text-sm"><input type="checkbox" disabled={working} checked={r.confirmed} onChange={e=>update(r.id,{confirmed:e.target.checked})}/>Saya telah memeriksa bahwa halaman, identitas, dan tanda tangan sesuai.</label></>}
     </div>}
   </div>)}
   {!!rows.length&&!working&&<div className="flex flex-wrap gap-2"><button type="button" disabled={!valid(rows)} onClick={()=>void applyManual()} className="rounded-lg px-4 py-2 font-bold bg-blue-700 text-white disabled:opacity-50">Terapkan halaman pengganti</button><button type="button" onClick={()=>{setRows([]);setError('');setStatus('Tambahan dibatalkan. PDF sebelumnya tetap digunakan.');onBusy(false);}} className="rounded-lg border px-4 py-2">Batalkan tambahan</button></div>}
 </section>;
}
