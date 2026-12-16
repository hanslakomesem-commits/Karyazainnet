import React,{useEffect,useRef} from 'react';
import {appUrl} from '../utils/deploymentBridge';
type Props={verify:()=>Promise<unknown>;token:()=>Promise<string>};
export default function UnifiedCoverFrame({verify,token}:Props){
 const frame=useRef<HTMLIFrameElement>(null);
 const access=useRef({verify,token});access.current={verify,token};
 useEffect(()=>{
  let live=true,busy=false;
  const onMessage=async(e:MessageEvent)=>{
   const source=frame.current?.contentWindow;
   if(!live||!source||e.source!==source||e.origin!==window.location.origin)return;
   const d=e.data;
   if(d?.type!=='zain-cover-request'||typeof d.id!=='string'||d.id.length>80||!['ocr','export'].includes(d.operation))return;
   const respond=(data:Record<string,unknown>)=>{if(live&&frame.current?.contentWindow===source)source.postMessage({type:'zain-cover-result',id:d.id,...data},window.location.origin);};
   if(busy){respond({ok:false,error:'Proses cover lain masih berjalan.'});return;}
   busy=true;
   try{
    await access.current.verify();
    if(d.operation==='export'){respond({ok:true,value:true});return;}
    const {imageBase64,mimeType}=d.payload||{};
    if(typeof imageBase64!=='string'||imageBase64.length>35000000||!['image/jpeg','image/png','image/webp'].includes(mimeType))throw Error('Foto cover tidak valid.');
    const res=await fetch('/api/hardcover-cover-ocr/read',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await access.current.token(),'X-Zain-Auth-Provider':'neon'},body:JSON.stringify({imageBase64,mimeType}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(100000)});
    const body=await res.json();
    if(!res.ok||!body.success)throw Error(body.error||'OCR cover belum berhasil.');
    respond({ok:true,value:body.data});
   }catch(e){respond({ok:false,error:e instanceof Error?e.message:'Verifikasi cover gagal.'});}
   finally{busy=false;}
  };
  window.addEventListener('message',onMessage);
  return()=>{live=false;window.removeEventListener('message',onMessage);};
 },[]);
 return <iframe ref={frame} title="Hard Cover Link 2 — Unified Engine" src={appUrl('/hardcover-link2/index.html?recovery=neon&v=unified6')} className="w-full min-h-[85vh] border-0 bg-white" allow="camera; clipboard-write; fullscreen" allowFullScreen/>;
}
