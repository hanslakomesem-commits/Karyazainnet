import React,{useEffect,useRef,useState} from 'react';
import {PDFDocument} from 'pdf-lib';
import {Camera,Download,BookOpen,Settings2} from 'lucide-react';
import {themes,renderCover,coverPixels,defaultPrayer,type CoverData} from './coverEngine';

const initial:CoverData={name:'',parent:'',gender:'',event:'Mengenang wafatnya',birth:'',death:'',backText:defaultPrayer,family:'',mode:'photo',zoom:1,offsetX:0,offsetY:0};
const inputClass='w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600';
const labelClass='block text-sm font-bold text-slate-700 space-y-1';
function PreviewTile({index,selected,onClick}:{index:number;selected:boolean;onClick:()=>void}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{if(ref.current)renderCover(ref.current,themes[index],initial,null,360,243,true);},[index]);
 return <button type="button" aria-pressed={selected} onClick={onClick} className={'rounded-xl border-2 bg-white p-1.5 text-left shadow-sm '+(selected?'border-emerald-600 ring-2 ring-emerald-200':'border-slate-200')}><canvas ref={ref} className="block w-full rounded-md" aria-label={'Pratinjau '+themes[index].name}/><span className="block px-1 py-2 text-xs font-bold text-slate-800">{String(index+1).padStart(2,'0')} · {themes[index].name}</span></button>;
}
const toBlob=(canvas:HTMLCanvasElement,type:string)=>new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b&&b.size?resolve(b):reject(Error('Gagal membuat gambar.')),type,.96));
function save(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000);}
export default function YasinCoverView(){
 const [index,setIndex]=useState(0),[data,setData]=useState<CoverData>(initial),[photo,setPhoto]=useState<HTMLImageElement|null>(null),[fileName,setFileName]=useState(''),[width,setWidth]=useState(210),[height,setHeight]=useState(148),[busy,setBusy]=useState(false),[loadingPhoto,setLoadingPhoto]=useState(false),[message,setMessage]=useState('');
 const bleed=0;
 const canvas=useRef<HTMLCanvasElement>(null),fileRef=useRef<HTMLInputElement>(null),photoRequest=useRef(0),exportLock=useRef(false);
 const validSize=Number.isFinite(width)&&Number.isFinite(height)&&width>=100&&width<=500&&height>=80&&height<=350&&width/height>=1.1&&width/height<=2;
 const pixels=validSize?coverPixels(width,height,300,bleed):null;
 const change=<K extends keyof CoverData>(key:K,value:CoverData[K])=>setData(prev=>({...prev,[key]:value}));
 useEffect(()=>{if(!canvas.current)return;const w=1000,h=validSize?Math.round(w*(height+2*bleed)/(width+2*bleed)):675;renderCover(canvas.current,themes[index],data,photo,w,h,true);},[data,photo,index,width,height,bleed,validSize]);
 useEffect(()=>()=>{photoRequest.current++;},[]);
 const upload=async(file?:File)=>{
  if(!file)return;const request=++photoRequest.current;setMessage('');
  if(!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>20*1024*1024){setLoadingPhoto(false);setMessage('Gunakan JPG, PNG atau WEBP maksimal 20 MB.');return;}
  setLoadingPhoto(true);const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error('Foto tidak valid.');
   if(request!==photoRequest.current)return;setPhoto(img);setFileName(file.name);setData(prev=>({...prev,mode:'photo',zoom:1,offsetX:0,offsetY:0}));
  }catch{if(request===photoRequest.current)setMessage('Foto tidak dapat dibuka. Coba format JPG atau PNG.');}
  finally{URL.revokeObjectURL(url);if(request===photoRequest.current)setLoadingPhoto(false);}
 };
 const download=async(format:'jpg'|'png'|'pdf')=>{
  if(exportLock.current)return;setMessage('');
  if(!data.name.trim()){setMessage('Isi nama almarhum/almarhumah terlebih dahulu.');return;}
  if(data.mode==='photo'&&!photo){setMessage('Unggah foto atau pilih Tanpa foto.');return;}
  if(!validSize||!pixels){setMessage('Ukuran cover tidak valid. Gunakan ukuran spread 100–500 mm × 80–350 mm, rasio 1,1–2.');return;}
  exportLock.current=true;setBusy(true);
  try{await document.fonts.ready;const out=document.createElement('canvas');renderCover(out,themes[index],data,photo,pixels.width,pixels.height,false);
   const base='Cover_Yasin_'+data.name.trim().replace(/[^\p{L}\p{N}]+/gu,'_').slice(0,75);
   if(format==='pdf'){const doc=await PDFDocument.create();const b=await toBlob(out,'image/png');const pic=await doc.embedPng(await b.arrayBuffer());const w=(width+bleed*2)*72/25.4,h=(height+bleed*2)*72/25.4;const page=doc.addPage([w,h]);page.drawImage(pic,{x:0,y:0,width:w,height:h});if(bleed)page.setTrimBox(bleed*72/25.4,bleed*72/25.4,width*72/25.4,height*72/25.4);const bytes=await doc.save();save(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),base+'.pdf');}
   else save(await toBlob(out,format==='jpg'?'image/jpeg':'image/png'),base+'.'+format);
   out.width=1;out.height=1;setMessage('File siap. Permintaan unduhan sudah dikirim ke browser.');
  }catch(e){setMessage(e instanceof Error?e.message:'Ekspor gagal. Coba kembali.');}finally{setBusy(false);exportLock.current=false;}
 };
 return <main className="min-h-full bg-slate-100 px-3 py-5 text-slate-900 sm:px-6"><div className="mx-auto max-w-7xl space-y-5">
 <header className="rounded-2xl bg-gradient-to-r from-emerald-950 to-emerald-700 p-5 text-white"><div className="flex items-center gap-2 text-xs font-bold text-emerald-100"><BookOpen size={16}/> ZAIN.NET · MENU 12 LINK 3</div><h1 className="mt-2 text-2xl font-black sm:text-3xl">Edit Cover Yasin Otomatis</h1><p className="mt-2 text-sm text-emerald-100">Pilih desain, isi nama, upload foto, lalu unduh cover depan dan belakang dalam satu lembar.</p></header>
 <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
 <div className="space-y-4">
 <section className="rounded-2xl bg-white p-4 shadow-sm"><h2 className="font-black text-emerald-950">1. Pilih desain (10 template)</h2><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">{themes.map((t,i)=><PreviewTile key={t.name} index={i} selected={index===i} onClick={()=>setIndex(i)}/>)}</div></section>
 <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm"><h2 className="font-black text-emerald-950">2. Masukkan nama dan foto</h2>
 <label className={labelClass}>Nama lengkap *<input className={inputClass} value={data.name} maxLength={130} placeholder="Nama almarhum / almarhumah" onChange={e=>change('name',e.target.value)}/></label>
 <div className="grid grid-cols-2 gap-2"><button type="button" aria-pressed={data.mode==='photo'} onClick={()=>change('mode','photo')} className={'rounded-xl border p-3 text-sm font-bold '+(data.mode==='photo'?'border-emerald-700 bg-emerald-50':'border-slate-200')}>Dengan foto</button><button type="button" aria-pressed={data.mode==='no-photo'} onClick={()=>change('mode','no-photo')} className={'rounded-xl border p-3 text-sm font-bold '+(data.mode==='no-photo'?'border-emerald-700 bg-emerald-50':'border-slate-200')}>Tanpa foto</button></div>
 {data.mode==='photo'&&<><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e=>{void upload(e.target.files?.[0]);e.target.value='';}}/><button type="button" disabled={loadingPhoto||busy} onClick={()=>fileRef.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-500 bg-emerald-50 p-4 font-bold text-emerald-900"><Camera size={22}/>{loadingPhoto?'Membaca foto...':photo?'Ganti foto':'Upload foto'}</button>{fileName&&<p className="break-all text-xs text-slate-500">{fileName}</p>}
 {photo&&<div className="grid gap-2 rounded-xl bg-slate-50 p-3">{([['zoom','Perbesar foto',1,3,.05],['offsetX','Geser kiri / kanan',-100,100,1],['offsetY','Geser atas / bawah',-100,100,1]] as const).map(([key,title,min,max,step])=><label key={key} className={labelClass}>{title}<input className="block w-full accent-emerald-700" type="range" min={min} max={max} step={step} value={data[key]} onChange={e=>change(key,Number(e.target.value))}/></label>)}</div>}</>}
 <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer font-bold text-sm text-slate-700">Data tambahan (opsional)</summary><div className="mt-3 space-y-3">
 <label className={labelClass}>Sapaan<select className={inputClass} value={data.gender} onChange={e=>change('gender',e.target.value)}><option value="">Tanpa sapaan</option><option>Almarhum</option><option>Almarhumah</option><option>Bapak</option><option>Ibu</option></select></label>
 <label className={labelClass}>Bin / Binti<input className={inputClass} value={data.parent} placeholder="Bin / Binti nama ayah" maxLength={100} onChange={e=>change('parent',e.target.value)}/></label>
 <label className={labelClass}>Kalimat peringatan<input className={inputClass} value={data.event} maxLength={110} onChange={e=>change('event',e.target.value)}/></label><div className="flex flex-wrap gap-1">{['7','40','100','1000'].map(n=><button key={n} type="button" className="rounded-lg border px-3 py-1 text-xs font-bold" onClick={()=>change('event','Mengenang '+n+' hari wafatnya')}>{n} hari</button>)}<button type="button" className="rounded-lg border px-3 py-1 text-xs font-bold" onClick={()=>change('event','Memperingati Haul')}>Haul</button></div>
 <label className={labelClass}>Tanggal lahir<input className={inputClass} placeholder="Contoh: 30 Juni 1939" maxLength={65} value={data.birth} onChange={e=>change('birth',e.target.value)}/></label><label className={labelClass}>Tanggal wafat<input className={inputClass} placeholder="Contoh: 28 Februari 2020" maxLength={65} value={data.death} onChange={e=>change('death',e.target.value)}/></label>
 <label className={labelClass}>Doa / ucapan cover belakang<textarea className={inputClass} rows={5} maxLength={900} value={data.backText} onChange={e=>change('backText',e.target.value)}/></label>
 {themes[index].family&&<label className={labelClass}>Daftar keluarga (satu nama per baris)<textarea className={inputClass} rows={5} maxLength={700} value={data.family} onChange={e=>change('family',e.target.value)}/></label>}
 </div></details>
 </section></div>
 <div className="min-w-0 space-y-4"><section className="rounded-2xl bg-white p-4 shadow-sm lg:sticky lg:top-3"><h2 className="font-black text-emerald-950">3. Pratinjau cover</h2><div className="mt-3 grid grid-cols-2 text-center text-xs font-semibold text-slate-500"><span>Belakang</span><span>Depan</span></div><canvas ref={canvas} className="mt-1 block w-full rounded-md border border-slate-200 shadow" aria-label="Pratinjau cover depan dan belakang"/>
 <details className="mt-4 rounded-xl border p-3"><summary className="cursor-pointer flex items-center gap-2 text-sm font-bold"><Settings2 size={16}/> Ukuran cetak (mm)</summary><div className="mt-3 grid grid-cols-2 gap-2"><label className={labelClass}>Lebar total<input type="number" min={100} max={500} className={inputClass} value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><label className={labelClass}>Tinggi<input type="number" min={80} max={350} className={inputClass} value={height} onChange={e=>setHeight(Number(e.target.value))}/></label></div><p className="mt-2 text-xs text-slate-500">Ukuran total depan + belakang, tanpa punggung. Default 210 × 148 mm. Sesuaikan ukuran kertas sebelum cetak.</p></details>
 <p className="my-3 text-xs text-slate-500">{pixels?('Resolusi ekspor setara 300 DPI · '+pixels.width+' × '+pixels.height+' piksel'):'Ukuran tidak valid.'} · Foto diproses di perangkat, tidak dikirim ke AI.</p>
 <div className="grid grid-cols-3 gap-2">{(['jpg','png','pdf'] as const).map(format=><button key={format} type="button" disabled={busy||loadingPhoto||!data.name.trim()||!validSize||(data.mode==='photo'&&!photo)} onClick={()=>void download(format)} className="flex flex-col items-center gap-1 rounded-xl bg-emerald-700 px-2 py-3 text-xs font-bold text-white disabled:opacity-40"><Download size={18}/>{busy?'Proses…':format.toUpperCase()}</button>)}</div>
 {message&&<p role="status" className="mt-3 rounded-lg bg-slate-100 p-3 text-sm text-slate-800">{message}</p>}
 </section></div></div></div></main>;
}
