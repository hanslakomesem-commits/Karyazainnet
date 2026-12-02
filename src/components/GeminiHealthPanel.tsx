import React,{useState,useEffect,useRef} from 'react';
import {database} from '../storage/client';
import {RefreshCw,Activity,ShieldCheck} from 'lucide-react';

type Slot={slot:number;preferred:boolean;disabled:boolean;last:null|{kind:string;model:string;checkedAt:string;latencyMs:number;source:string;httpStatus:number}};
type Health={version:string;connectionMode?:string;model:string;configured:number;available:number;activeSlot:number|null;blocked:string|null;retryAfterMs:number;probeBusy:boolean;probeCooldownMs:number;slots:Slot[];stats:{requests:number;success:number;credentialFailures:number;failovers:number}};
const API='https://zainnet-api.onrender.com/api/admin/gemini-health';
const descriptions:Record<string,string>={ok:'Respons berhasil',credential:'Key tidak valid / dicabut',quota:'Kuota dibatasi Google',billing:'Billing / batas biaya',location:'Lokasi akses tidak didukung',access:'Akses proyek ditolak',model:'Model tidak tersedia',capacity:'Gemini sibuk',timeout:'Timeout',other:'Permintaan gagal',configuration:'Belum dikonfigurasi'};
export default function GeminiHealthPanel(){
 const [data,setData]=useState<Health|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 const request=async(slot?:number)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{
   const {data:session,error:authError}=await database().auth.getSession();
   const token=session.session?.access_token;
   if(authError||!token)throw Error('Login kembali sebagai admin.');
   const response=await fetch(API+(slot?'/probe/'+slot:'/status'),{method:slot?'POST':'GET',headers:{Authorization:'Bearer '+token},cache:'no-store'});
   const result=await response.json().catch(()=>null);
   if(!response.ok){if(result?.health)setData(result.health);throw Error(result?.error||'Backend Health Check belum tersedia (HTTP '+response.status+').');}
   if(!Array.isArray(result?.slots))throw Error('Format status server tidak sesuai.');
   setData(result);
  }catch(e){setError(e instanceof Error?e.message:'Pemeriksaan gagal.');}finally{lock.current=false;setBusy(false);}
 };
 useEffect(()=>{void request();},[]);
 const label=(kind:string)=>descriptions[kind]||'Belum diketahui';
 return <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 text-slate-200">
  <div className="flex flex-wrap justify-between items-center gap-3"><div><h3 className="font-bold text-lg flex items-center gap-2"><Activity className="w-5 h-5 text-cyan-400"/>Gemini API Health Check V2</h3><p className="text-xs text-slate-400 mt-1">Status backend Render, bukan tes dari browser.</p></div><button disabled={busy} onClick={()=>void request()} className="px-3 py-2 rounded-xl bg-slate-800 text-sm flex gap-2 items-center disabled:opacity-50"><RefreshCw className={'w-4 h-4 '+(busy?'animate-spin':'')}/>Muat status</button></div>
  {error&&<p role="alert" className="p-3 rounded-xl bg-red-950 border border-red-800 text-sm text-red-200">{error}</p>}
  {data&&<>
   <div className="grid grid-cols-2 md:grid-cols-4 gap-2">{[['Key dalam mode ini',data.configured],['Tidak dinonaktifkan',data.available],['Slot pilihan',data.activeSlot??'—'],['Failover',data.stats.failovers]].map(([name,value])=><div key={name} className="p-3 bg-slate-900 border border-slate-700 rounded-xl"><p className="text-xs text-slate-400">{name}</p><p className="text-xl font-bold">{value}</p></div>)}</div>
   <div className="rounded-xl bg-slate-900 border border-slate-700 p-3 text-sm"><p>Model tes: <strong>{data.model}</strong></p><p>Mode koneksi: <strong>{data.connectionMode==='legacy-dec01'?'Legacy 1 Desember — key utama saja':'Multi API Key'}</strong></p>{data.connectionMode==='legacy-dec01'&&<p className="text-xs text-amber-200">Mode uji koneksi lama. Key cadangan tetap tersimpan di Render, tetapi tidak digunakan.</p>}<p className="text-slate-400 mt-1">Permintaan normal: {data.stats.requests} · Respons diterima: {data.stats.success} · Key ditolak: {data.stats.credentialFailures}</p></div>
   {data.blocked&&<div role="status" className="p-3 rounded-xl bg-amber-950 border border-amber-700 text-amber-100 text-sm"><strong>{label(data.blocked)}</strong><p>Semua tes ditahan oleh pengaman provider. Perkiraan sisa jeda saat status dimuat: {Math.ceil(data.retryAfterMs/1000)} detik. Periksa akses atau kuota di Google AI Studio, lalu muat status kembali.</p></div>}
   {data.slots.length===0&&<p>Belum ada API key yang dikonfigurasi pada Render.</p>}
   <div className="space-y-2">{data.slots.map(s=><div key={s.slot} className="p-3 rounded-xl bg-slate-900 border border-slate-700 flex flex-wrap justify-between items-center gap-3"><div><p className="font-bold">API Key Slot {s.slot}{s.preferred?' · Prioritas saat ini':''}</p><p className={'text-sm '+(s.last?.kind==='ok'?'text-emerald-300':s.last?'text-amber-200':'text-slate-400')}>{s.disabled?'Dinonaktifkan: key ditolak':s.last?label(s.last.kind):'Terpasang · belum diuji'}</p>{s.last&&<p className="text-xs text-slate-400">{new Date(s.last.checkedAt).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})} WIB · {s.last.latencyMs} ms · HTTP {s.last.httpStatus} · {s.last.source==='probe'?'Tes':'Penggunaan terakhir'} · {s.last.model}</p>}</div><button disabled={busy||data.probeBusy||!!data.blocked||s.disabled||data.probeCooldownMs>0} onClick={()=>void request(s.slot)} className="rounded-lg px-3 py-2 bg-blue-600 text-white text-xs disabled:opacity-40">Tes koneksi</button></div>)}</div>
   {data.probeCooldownMs>0&&<p className="text-xs text-slate-400">Tes dibatasi 60 detik. Muat status kembali setelah jeda selesai.</p>}
  </>}
  <div className="p-3 rounded-xl border border-slate-700 text-xs text-slate-400 flex gap-2"><ShieldCheck className="w-5 h-5 shrink-0 text-emerald-400"/><div>Nilai API key tidak dikirim ke browser. Tes memakai teks pendek sintetis, dapat memakai sedikit kuota Gemini dan tidak memotong saldo pelanggan. Status adalah hasil terakhir per instance, bukan sisa kuota aktual. Pengaturan key tetap di Render.</div></div>
 </div>;
}
