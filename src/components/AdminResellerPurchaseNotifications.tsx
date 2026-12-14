import React,{useEffect,useRef,useState} from 'react';
import {Bell,Check,ChevronDown,ChevronUp,RefreshCw} from 'lucide-react';
import {database} from '../storage/client';
import {browserVisibility,createVisibleRefresh,listenVisibility} from '../storage/visibleRefresh';

type Notice={transaction_id:string;reseller_name:string;reseller_email:string|null;item_id:string;item_title:string;quantity:number;amount:number;created_at:string;read_at:string|null};
const table='academic_reseller_purchase_notifications';
const rupiah=(value:number)=>'Rp '+Number(value).toLocaleString('id-ID');
const wib=(date:string)=>new Date(date).toLocaleString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'})+' WIB';

export function AdminResellerPurchaseNotifications({adminId}:{adminId:string}){
 const [notices,setNotices]=useState<Notice[]>([]);
 const [unread,setUnread]=useState(0);
 const [open,setOpen]=useState(false);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const refreshRef=useRef<()=>void>(()=>{});
 const openRef=useRef(false);
 useEffect(()=>{openRef.current=open;if(open)refreshRef.current();},[open]);
 useEffect(()=>{
  const client=database();let connected=false,active=true;
  const refresh=createVisibleRefresh({
   read:async(signal)=>{
    let listQuery=client.from(table).select('transaction_id,reseller_name,reseller_email,item_id,item_title,quantity,amount,created_at,read_at').order('created_at',{ascending:false});
    // Collapsed panel needs only the newest unread purchase and the exact unread count.
    listQuery=openRef.current?listQuery.limit(50):listQuery.is('read_at',null).limit(1);
    const [list,count]=await Promise.all([
      listQuery.abortSignal(signal),
      client.from(table).select('transaction_id',{count:'exact',head:true}).is('read_at',null).abortSignal(signal)
    ]);
    if(list.error||count.error){const err=list.error||count.error;throw Object.assign(new Error(err!.message),{status:list.error?list.status:count.status,code:err!.code});}
    return {notices:(list.data||[]) as Notice[],unread:count.count||0};
   },
   next:value=>{setNotices(value.notices);setUnread(value.unread);setError('');},
   fail:(e:any)=>setError(e?.message||'Notifikasi belum dapat dimuat.'),
   interval:()=>connected?120_000:60_000,
   visible:browserVisibility,listen:listenVisibility
  });
  refreshRef.current=refresh.wake;
  const channel=client.channel('admin-reseller-purchases-'+adminId).on('postgres_changes',{event:'*',schema:'public',table},()=>refresh.wake()).subscribe(status=>{
   if(!active)return;const wasConnected=connected;connected=status==='SUBSCRIBED';
   if(connected&&!wasConnected)refresh.wake();
  });
  return()=>{active=false;refresh.stop();void client.removeChannel(channel);refreshRef.current=()=>{};};
 },[adminId]);
 const markRead=async(id?:string)=>{
  if(busy)return;setBusy(true);
  try{
   let request=database().from(table).update({read_at:new Date().toISOString()}).is('read_at',null);
   if(id)request=request.eq('transaction_id',id);
   const result=await request;if(result.error)throw result.error;
   refreshRef.current();
  }catch(e:any){setError(e?.message||'Gagal menandai notifikasi.');}
  finally{setBusy(false);}
 };
 const latest=notices.find(n=>!n.read_at);
 return <section className="mx-auto my-3 w-full max-w-5xl px-3 sm:px-5" aria-label="Notifikasi pembelian reseller">
  <div className="rounded-2xl border border-emerald-200 bg-white text-slate-900 shadow-sm">
   <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="flex w-full items-center gap-3 p-3 text-left">
    <span className="relative shrink-0 rounded-xl bg-emerald-100 p-2 text-emerald-800"><Bell size={22}/>{unread>0&&<span className="absolute -right-2 -top-2 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{unread>99?'99+':unread}</span>}</span>
    <span className="min-w-0 flex-1"><strong className="block text-sm">Notifikasi Pembelian Reseller</strong><small className="block break-words text-slate-600">{unread>0?unread+' pembelian baru belum dibaca':'Tidak ada pembelian baru yang belum dibaca'}</small></span>
    {open?<ChevronUp size={18}/>:<ChevronDown size={18}/>}
   </button>
   {!open&&latest&&<div role="status" className="border-t border-emerald-100 bg-emerald-50 px-3 py-2 text-xs text-emerald-950 rounded-b-2xl"><b>Pembelian baru:</b> {latest.reseller_name} · {latest.item_title} · <b>{rupiah(latest.amount)}</b></div>}
   {error&&<div role="alert" className="px-3 pb-2 text-xs text-rose-800">Notifikasi: {error} <button type="button" className="underline" onClick={()=>refreshRef.current()}>Muat ulang</button></div>}
   {open&&<div className="border-t border-slate-200 p-3">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-slate-500">50 transaksi terbaru · status baca bersama admin</span><div className="flex gap-2"><button type="button" onClick={()=>refreshRef.current()} className="rounded-lg border p-2" aria-label="Muat ulang notifikasi"><RefreshCw size={15}/></button><button type="button" disabled={busy||unread===0} onClick={()=>void markRead()} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Tandai semua dibaca</button></div></div>
    <div className="max-h-96 space-y-2 overflow-y-auto">{notices.length===0&&<p className="py-4 text-center text-xs text-slate-500">Belum ada notifikasi pembelian saldo reseller.</p>}{notices.map(n=><article key={n.transaction_id} className={'rounded-xl border p-3 '+(n.read_at?'border-slate-200 bg-white':'border-emerald-200 bg-emerald-50')}><div className="flex flex-wrap justify-between gap-2"><div className="min-w-0 flex-1"><b className="block break-words text-sm">{n.reseller_name}</b>{n.reseller_email&&<small className="block break-all text-slate-500">{n.reseller_email}</small>}<p className="mt-1 break-words text-sm">{n.item_title} · {n.quantity}x</p><small className="block text-slate-500">{n.item_id} · {wib(n.created_at)}</small></div><div className="text-right"><b className="block text-base text-emerald-800">{rupiah(n.amount)}</b><small className="text-emerald-700">Saldo terpotong</small></div></div>{!n.read_at&&<button type="button" disabled={busy} onClick={()=>void markRead(n.transaction_id)} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-emerald-800"><Check size={14}/> Tandai dibaca</button>}</article>)}</div>
   </div>}
  </div>
 </section>;
}
