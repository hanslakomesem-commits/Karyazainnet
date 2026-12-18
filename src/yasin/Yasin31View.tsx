import React,{useEffect,useRef,useState} from 'react';
import JSZip from 'jszip';
import {PDFDocument} from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import {drawOverlay,initial,validateManifest,titleFor,type CoverData,type Manifest} from './yasin31Engine';
pdfjs.GlobalWorkerOptions.workerSrc=worker;
const dbName='zainnet-yasin-master31',key='original-master-v1';
function db():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('masters'))r.result.createObjectStore('masters');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function readSaved():Promise<Blob|null>{const d=await db();try{return await new Promise((resolve,reject)=>{const r=d.transaction('masters','readonly').objectStore('masters').get(key);r.onsuccess=()=>resolve(r.result instanceof Blob?r.result:null);r.onerror=()=>reject(r.error);});}finally{d.close();}}
async function persist(blob:Blob){const d=await db();try{await new Promise<void>((resolve,reject)=>{const tx=d.transaction('masters','readwrite');tx.objectStore('masters').put(blob,key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{d.close();}}
const png=(canvas:HTMLCanvasElement)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Gagal membuat gambar.')),'image/png'));
const save=(blob:Blob,name:string)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);};
const input='w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900';
type Props={recoveryDocumentOnly?:boolean;onExportComplete?:(name:string)=>Promise<void>};
export default function Yasin31View({onExportComplete}:Props={}){
 const [manifest,setManifest]=useState<Manifest|null>(null),[thumbs,setThumbs]=useState<string[]>([]),[selected,setSelected]=useState(1),[data,setData]=useState<CoverData>(initial),[photo,setPhoto]=useState<HTMLImageElement|null>(null),[width,setWidth]=useState(230),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[status,setStatus]=useState(''),[previewReady,setPreviewReady]=useState(false);
 const bytes=useRef<Uint8Array|null>(null),reader=useRef<any>(null),canvas=useRef<HTMLCanvasElement>(null),background=useRef<HTMLCanvasElement|null>(null),thumbUrls=useRef<string[]>([]),live=useRef(true),working=useRef(false),photoSeq=useRef(0);
 const field=<K extends keyof CoverData>(k:K,v:CoverData[K])=>setData(d=>({...d,[k]:v}));
 const load=async(blob:Blob,store:boolean)=>{
  if(working.current)return;working.current=true;setBusy(true);setStatus('Memeriksa 31 desain master...');
  let nextReader:any=null,nextUrls:string[]=[];
  try{
   if(blob.size>130*1024*1024)throw Error('Paket master terlalu besar.');
   const zip=await JSZip.loadAsync(await blob.arrayBuffer()),mf=zip.file('manifest.json'),pdf=zip.file('master.pdf');
   if(!mf||!pdf)throw Error('Pilih paket ZAINNET_Master_Yasin_31.zip, jangan diekstrak.');
   const m=validateManifest(JSON.parse(await mf.async('string'))),raw=await pdf.async('uint8array');
   if(raw.length>150*1024*1024)throw Error('Master PDF terlalu besar.');
   nextReader=await pdfjs.getDocument({data:raw.slice(),isEvalSupported:false,useWasm:false,disableFontFace:false}).promise;
   if(nextReader.numPages!==31)throw Error('Master harus berisi 31 halaman.');
   const page=await nextReader.getPage(1),vp=page.getViewport({scale:1});
   if(Math.abs(vp.width-m.width)>.2||Math.abs(vp.height-m.height)>.2)throw Error('Ukuran PDF berbeda dari master.');
   for(let i=1;i<=31;i++){const f=zip.file('thumbs/'+String(i).padStart(2,'0')+'.jpg');if(!f)throw Error('Pratinjau desain tidak lengkap.');nextUrls.push(URL.createObjectURL(new Blob([await f.async('arraybuffer')],{type:'image/jpeg'})));}
   if(!live.current)return;
   const old=reader.current;reader.current=nextReader;nextReader=null;if(old)void old.destroy().catch(()=>{});
   thumbUrls.current.forEach(URL.revokeObjectURL);thumbUrls.current=nextUrls;setThumbs(nextUrls);nextUrls=[];
   bytes.current=raw;background.current=null;setPreviewReady(false);setManifest(m);setSelected(1);
   if(store){try{await persist(blob);setStatus('31 desain tersimpan di browser. Impor ulang hanya jika data browser dihapus.');}catch{setStatus('Master siap selama sesi ini. Penyimpanan browser tidak tersedia.');}}
   else setStatus('31 desain master siap.');
  }catch(e:any){if(live.current)setStatus(e?.message||'Master tidak dapat dibaca.');}
  finally{if(nextReader)void nextReader.destroy().catch(()=>{});nextUrls.forEach(URL.revokeObjectURL);working.current=false;if(live.current){setBusy(false);setLoading(false);}}
 };
 useEffect(()=>{live.current=true;void readSaved().then(b=>{if(!live.current)return;if(b)void load(b,false);else setLoading(false);}).catch(()=>{if(live.current)setLoading(false);});return()=>{live.current=false;photoSeq.current++;thumbUrls.current.forEach(URL.revokeObjectURL);if(reader.current)void reader.current.destroy().catch(()=>{});};},[]);
 useEffect(()=>{
  if(!manifest||!reader.current)return;
  let cancelled=false,task:any;setPreviewReady(false);background.current=null;
  void(async()=>{try{const p=await reader.current.getPage(selected);if(cancelled)return;const vp=p.getViewport({scale:1100/manifest.width}),c=document.createElement('canvas');c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);task=p.render({canvas:c,canvasContext:c.getContext('2d')!,viewport:vp});await task.promise;if(cancelled)return;background.current=c;setPreviewReady(true);}catch(e:any){if(!cancelled)setStatus(e?.message||'Pratinjau gagal.');}})();
  return()=>{cancelled=true;task?.cancel();};
 },[manifest,selected]);
 const template=manifest?.templates[selected-1];
 useEffect(()=>{if(!manifest||!template||!previewReady||!background.current||!canvas.current)return;try{const bg=background.current,c=canvas.current;c.width=bg.width;c.height=bg.height;const ctx=c.getContext('2d')!;ctx.drawImage(bg,0,0);const overlay=document.createElement('canvas');drawOverlay(overlay,manifest,template,data,photo,bg.width);ctx.drawImage(overlay,0,0,c.width,c.height);}catch(e:any){setStatus(e?.message||'Isian terlalu panjang.');}},[manifest,template,data,photo,previewReady]);
 const uploadPhoto=async(file?:File)=>{if(!file)return;const n=++photoSeq.current;if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20*1024*1024){setStatus('Foto harus JPG, PNG atau WEBP maksimal 20 MB.');return;}let url='';try{url=URL.createObjectURL(new Blob([await file.arrayBuffer()],{type:file.type}));const image=await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Foto tidak dapat dibaca.'));img.src=url;});if(live.current&&n===photoSeq.current){setPhoto(image);setData(d=>({...d,photoMode:true,zoom:1,offsetX:0,offsetY:0}));setStatus('Foto siap. Atur zoom dan posisi bila perlu.');}}catch(e:any){setStatus(e.message);}finally{if(url)URL.revokeObjectURL(url);}};
 const exportPdf=async()=>{
  if(working.current||!manifest||!template||!bytes.current||!data.name.trim()||!previewReady||width<100||width>500||!Number.isFinite(width)||(data.photoMode&&!photo))return;
  working.current=true;setBusy(true);
  try{
   if(template.fields.some(f=>f.k==='children')&&data.children.split(/\r?\n/).filter(s=>s.trim()).length>10)throw Error('Desain ini memuat maksimal 10 anak.');
   if(template.fields.some(f=>f.k==='inlaws')&&data.inlaws.split(/\r?\n/).filter(s=>s.trim()).length>10)throw Error('Desain ini memuat maksimal 10 menantu.');
   if(template.fields.some(f=>f.k==='address')&&data.address.split(/\r?\n/).filter(s=>s.trim()).length>2)throw Error('Alamat maksimal dua baris.');
   setStatus('Menyiapkan PDF asli dan lapisan data resolusi 300 dpi...');
   await document.fonts.ready;
   const doc=await PDFDocument.load(bytes.current),out=await PDFDocument.create(),w=width*72/25.4,h=w*manifest.height/manifest.width;
   const [original]=await out.copyPages(doc,[selected-1]);out.addPage(original);
   // Preserve original artwork as PDF vector/image objects, not a screenshot.
   const ow=original.getWidth(),oh=original.getHeight();
   original.scale(w/ow,h/oh);
   const overlay=document.createElement('canvas');drawOverlay(overlay,manifest,template,data,photo,Math.round(width*300/25.4));
   const image=await out.embedPng(await (await png(overlay)).arrayBuffer());original.drawImage(image,{x:0,y:0,width:w,height:h});
   const result=await out.save(),name='Cover_Yasin_'+data.name.trim().replace(/[^\p{L}\p{N}]+/gu,'_').slice(0,80)+'_Desain_'+String(selected).padStart(2,'0')+'.pdf';
   await onExportComplete?.(name);if(!live.current)throw Error('Sesi sudah ditutup.');
   save(new Blob([new Uint8Array(result)],{type:'application/pdf'}),name);setStatus('PDF siap cetak. Periksa folder Download.');
  }catch(e:any){setStatus(e?.message||'Ekspor PDF gagal.');}finally{working.current=false;setBusy(false);}
 };
 const has=(k:string)=>template?.fields.some(f=>f.k===k);
 return <main className="mx-auto max-w-6xl space-y-4 p-4 text-slate-900">
 <header className="rounded-2xl bg-emerald-950 p-5 text-white"><div className="text-xs font-bold">ZAIN.NET • MENU 12 LINK 3</div><h1 className="mt-2 text-2xl font-black">Cover Yasin — 31 Desain Asli</h1><p className="text-sm text-emerald-100">Pilih desain, isi identitas, unggah foto, lalu cetak PDF. Tanpa akses database lama.</p></header>
 <section className="rounded-xl border bg-white p-4"><label className="block font-bold">{manifest?'Master 31 desain siap • Ganti paket bila diperlukan':'Impor paket master 31 desain (sekali saja)'}</label><input type="file" accept=".zip,application/zip" disabled={busy||loading} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void load(f,true);}} className="mt-2 block max-w-full"/><p className="text-xs text-slate-600">Pilih ZAINNET_Master_Yasin_31.zip tanpa diekstrak. Master disimpan di browser ini; data pelanggan tidak disimpan.</p>{loading&&<p>Memeriksa penyimpanan master...</p>}</section>
 {manifest&&<><details className="rounded-xl bg-white p-4" open><summary className="cursor-pointer font-bold">Pilih desain ({String(selected).padStart(2,'0')})</summary><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">{thumbs.map((src,i)=><button key={i} type="button" disabled={busy} aria-pressed={selected===i+1} onClick={()=>setSelected(i+1)} className={'rounded-lg border-2 p-1 '+(selected===i+1?'border-emerald-700 bg-emerald-50':'border-slate-200')}><img src={src} alt={'Desain '+(i+1)} loading="lazy" className="w-full rounded"/><span className="text-xs font-bold">Desain {String(i+1).padStart(2,'0')}</span></button>)}</div></details>
 <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]"><section className="space-y-3 rounded-xl bg-white p-4">
 <label className="block text-sm font-bold">Jenis kelamin<select className={input} value={data.gender} onChange={e=>{const gender=e.target.value as CoverData['gender'];setData(d=>({...d,gender,relation:gender==='female'?'Binti':'Bin'}));}}><option value="male">Laki-laki — Almarhum</option><option value="female">Perempuan — Almarhumah</option></select></label>
 <p className="text-xs text-emerald-800">Doa belakang otomatis memakai {titleFor(data.gender)} sesuai desain.</p>
 <label className="block text-sm font-bold">Peringatan<input className={input} value={data.event} maxLength={100} onChange={e=>field('event',e.target.value)}/></label><div className="flex flex-wrap gap-1">{[7,40,100,1000].map(n=><button type="button" key={n} className="rounded border px-2 py-1 text-xs" onClick={()=>field('event','Mengenang '+n+' hari wafatnya')}>{n} hari</button>)}<button type="button" className="rounded border px-2 py-1 text-xs" onClick={()=>field('event','Memperingati Haul')}>Haul</button></div>
 <label className="block text-sm font-bold">Nama lengkap *<input className={input} maxLength={120} value={data.name} onChange={e=>field('name',e.target.value)}/></label>
 <div className="grid grid-cols-[90px_1fr] gap-2"><label className="text-sm font-bold">Bin/Binti<select className={input} value={data.relation} onChange={e=>field('relation',e.target.value)}><option>Bin</option><option>Binti</option><option value="">Tanpa</option></select></label><label className="text-sm font-bold">Nama ayah<input className={input} maxLength={100} value={data.parent} onChange={e=>field('parent',e.target.value)}/></label></div>
 <label className="block text-sm font-bold">Lahir<input className={input} maxLength={80} placeholder="30 Juni 1939" value={data.birth} onChange={e=>field('birth',e.target.value)}/></label><label className="block text-sm font-bold">Wafat<input className={input} maxLength={80} placeholder="28 Februari 2020" value={data.death} onChange={e=>field('death',e.target.value)}/></label>
 {has('family')&&<label className="block text-sm font-bold">Nama keluarga<input className={input} maxLength={100} value={data.family} onChange={e=>field('family',e.target.value)}/></label>}
 {has('children')&&<label className="block text-sm font-bold">Anak (satu nama per baris, maks. 10)<textarea rows={4} className={input} value={data.children} onChange={e=>field('children',e.target.value)}/></label>}
 {has('inlaws')&&<label className="block text-sm font-bold">Menantu (satu nama per baris, maks. 10)<textarea rows={4} className={input} value={data.inlaws} onChange={e=>field('inlaws',e.target.value)}/></label>}
 {has('address')&&<label className="block text-sm font-bold">Alamat (maks. 2 baris)<textarea rows={2} className={input} value={data.address} onChange={e=>field('address',e.target.value)}/></label>}
 <label className="flex gap-2 text-sm font-bold"><input type="checkbox" checked={data.photoMode} onChange={e=>field('photoMode',e.target.checked)}/>Dengan foto</label>{data.photoMode&&<><input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{void uploadPhoto(e.target.files?.[0]);e.target.value='';}} className="block max-w-full"/>{photo&&<>{([['zoom',1,3,.05,'Zoom'],['offsetX',-1,1,.05,'Geser horizontal'],['offsetY',-1,1,.05,'Geser vertikal']] as const).map(([k,min,max,step,label])=><label key={k} className="block text-xs font-bold">{label}<input className="w-full" type="range" min={min} max={max} step={step} value={data[k]} onChange={e=>field(k,Number(e.target.value))}/></label>)}</>}</>}
 <label className="block text-sm font-bold">Lebar cetak (mm)<input className={input} type="number" min={100} max={500} value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><p className="text-xs">Ukuran asli 230 × 155 mm. Rasio desain dipertahankan.</p>
 <button className="w-full rounded-xl bg-emerald-700 p-3 font-bold text-white disabled:opacity-50" disabled={busy||!previewReady||!data.name.trim()||(data.photoMode&&!photo)||!Number.isFinite(width)||width<100||width>500} onClick={()=>void exportPdf()}>{busy?'Memproses…':'Unduh PDF siap cetak'}</button>
 </section><section className="min-w-0 rounded-xl bg-white p-4 lg:sticky lg:top-3 lg:self-start"><h2 className="font-bold">Pratinjau Desain {selected}</h2><div className="my-2 grid grid-cols-2 text-center text-xs"><span>Cover belakang</span><span>Cover depan</span></div>{!previewReady&&<p>Memuat desain asli...</p>}<canvas ref={canvas} className={'block w-full rounded border '+(!previewReady?'hidden':'')}/><p className="mt-2 text-xs text-slate-600">Periksa posisi foto, tulisan dan doa sebelum mencetak. Font baru mengikuti jenis huruf yang tersedia di browser; desain tetap memakai master asli.</p></section></div></>}
 {status&&<p role="status" className="rounded-lg bg-slate-100 p-3 text-sm">{status}</p>}
 </main>;
}
