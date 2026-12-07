import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {BookOpen,FileText,FileArchive,FileSearch,PenLine,Sparkles} from 'lucide-react';
import './ArticleProcessingBanner.css';
type Props={message:string;percent?:number;phase?:'article'|'download';detail?:string;scrollIntoView?:boolean;studentName?:string;downloadDispatched?:boolean;actions?:React.ReactNode};
export function ArticleProcessingBanner({message,percent,phase='article',detail,scrollIntoView=false,studentName='',downloadDispatched=false,actions}:Props){
 const ref=useRef<HTMLElement>(null);
 const [deskUnavailable,setDeskUnavailable]=useState(false);
 const assetBase=import.meta.env.BASE_URL+'assets/link7/';
 // Keep the portal inside the tool overlay so browser fullscreen mode also works.
 const host=typeof document==='undefined'?null:document.querySelector('.zain-tool-overlay')||document.fullscreenElement||document.body;
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null;
  ref.current?.focus({preventScroll:true});
  return ()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};
 },[]);
 // scrollIntoView is retained for callers; full-screen positioning replaces scrolling.
 void scrollIntoView;
 const progress=typeof percent==='number'&&Number.isFinite(percent)?Math.max(0,Math.min(100,percent)):undefined;
 const content=<div className="zain-processing-fullscreen" role="dialog" aria-modal="true" aria-label="Proses artikel ZAIN.NET">
 <section ref={ref} tabIndex={-1} className="zain-processing" aria-label="Proses artikel ZAIN.NET" aria-busy={!downloadDispatched}
  onKeyDown={event=>{if(event.key==='Tab'&&!actions){event.preventDefault();ref.current?.focus();}}}>
  <div className="zain-processing-ambient" aria-hidden="true"><i/><i/><i/></div>
  <div className="zain-processing-brand">
   <span className="zain-processing-kicker">▤ &nbsp; ACADEMIC &amp; DIGITAL SERVICES</span>
   <div className="zain-processing-logo">ZAIN<span>.NET</span></div>
   <div className="zain-processing-rule"/>
   <p>Pusat layanan akademik &amp; percetakan digital.</p>
   <span className="zain-processing-note">Layanan akademik · Percetakan · Dokumen digital</span>
   {phase==='article'&&!deskUnavailable?<div className="zain-processing-desk" aria-hidden="true">
    <picture>
     <source media="(prefers-reduced-motion: reduce)" srcSet={assetBase+'zain-uin-desk-hd-poster.jpg?v=uin-red-hd-2'}/>
     <img src={assetBase+'zain-uin-desk-hd.webp?v=uin-red-hd-2'} alt="" width={1280} height={720} decoding="async" onError={event=>{const img=event.currentTarget;if(img.dataset.posterFallback==='1'){setDeskUnavailable(true);return;}img.dataset.posterFallback='1';img.src=assetBase+'zain-uin-desk-hd-poster.jpg?v=uin-red-hd-2';}}/>
    </picture>
   </div>:<div className="zain-processing-art" aria-hidden="true">
    <div className="zain-processing-orbit zain-processing-orbit-one"/>
    <div className="zain-processing-orbit zain-processing-orbit-two"/>
    <div className="zain-processing-visual zain-processing-visual-book"><BookOpen size={28}/></div>
    <div className="zain-processing-visual zain-processing-visual-search"><FileSearch size={26}/></div>
    <div className="zain-processing-visual zain-processing-visual-pen"><PenLine size={24}/></div>
    <div className="zain-processing-visual zain-processing-visual-file"><FileText size={28}/></div>
    <div className="zain-processing-visual zain-processing-visual-main">
     {phase==='article'?<FileText size={39}/>:<FileArchive size={39}/>}
     <div className="zain-processing-paper-lines"><i/><i/><i/></div>
     <span className="zain-processing-scan"/>
    </div>
    <Sparkles className="zain-processing-star zain-processing-star-one" size={17}/>
    <Sparkles className="zain-processing-star zain-processing-star-two" size={14}/>
   </div>}
  </div>
  <div className="zain-processing-panel">
   <div className="zain-processing-shine" aria-hidden="true"/>
   <div className="zain-processing-name">ZAIN<span>.NET</span></div>
   <h2>{phase==='article'?<>sedang memproses <strong>Artikel Anda</strong></>:downloadDispatched?<>Hore! Artikel Kakak <strong>{studentName||'sudah siap'}</strong>{studentName?' sudah dalam proses download.':' dan dalam proses download.'}</>:<>Artikel Kakak {studentName&&<strong>{studentName}</strong>} sedang disiapkan untuk diunduh</>}</h2>
   <div className="zain-processing-goldline" aria-hidden="true"/>
   <p className="zain-processing-wait">{downloadDispatched?'Mohon tunggu proses download-nya sebentar ya 😊':'Silakan tunggu sebentar'} <span className="zain-processing-dots" aria-hidden="true"><i/><i/><i/></span></p>
   <div className="zain-processing-track" role="progressbar" aria-label={phase==='article'?'Progres tahapan artikel':'Progres penyiapan unduhan'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
    <div className={'zain-processing-fill'+(progress===undefined?' zain-processing-indeterminate':'')} style={progress===undefined?undefined:{width:progress+'%'}}/>
   </div>
   <div className="zain-processing-status" role="status" aria-live="polite">
    {progress!==undefined&&<span className="zain-processing-percent">{Math.round(progress)}% · progres tahapan</span>}
    <p>{message}</p>{detail&&<p>{detail}</p>}
   </div>
   <p className="zain-processing-warning">{downloadDispatched?'Jangan tutup halaman sebelum semua berkas tersimpan.':'Jangan tutup atau refresh halaman selama proses berlangsung.'}</p>
   {actions}
  </div>
 </section>
 </div>;
 return host?createPortal(content,host):content;
}
