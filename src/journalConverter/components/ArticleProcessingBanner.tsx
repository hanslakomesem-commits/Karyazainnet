import React,{useEffect,useRef} from 'react';
import './ArticleProcessingBanner.css';
type Props={message:string;percent?:number;phase?:'article'|'download';detail?:string;scrollIntoView?:boolean};
export function ArticleProcessingBanner({message,percent,phase='article',detail,scrollIntoView=false}:Props){
 const ref=useRef<HTMLElement>(null);
 useEffect(()=>{
  if(scrollIntoView)ref.current?.scrollIntoView?.({block:'center',behavior:'auto'});
 },[scrollIntoView]);
 const progress=typeof percent==='number'&&Number.isFinite(percent)?Math.max(0,Math.min(100,percent)):undefined;
 return <section ref={ref} className="zain-processing" aria-label="Proses artikel ZAIN.NET" aria-busy="true">
  <div className="zain-processing-brand">
   <span className="zain-processing-kicker">▤ &nbsp; ACADEMIC &amp; DIGITAL SERVICES</span>
   <div className="zain-processing-logo">ZAIN<span>.NET</span></div>
   <div className="zain-processing-rule"/>
   <p>Pusat layanan akademik &amp; percetakan digital.</p>
   <span className="zain-processing-note">Layanan akademik · Percetakan · Dokumen digital</span>
  </div>
  <div className="zain-processing-panel">
   <div className="zain-processing-shine" aria-hidden="true"/>
   <div className="zain-processing-name">ZAIN<span>.NET</span></div>
   <h2>{phase==='article'?<>sedang memproses <strong>Artikel Anda</strong></>:<>sedang menyiapkan <strong>Unduhan Anda</strong></>}</h2>
   <div className="zain-processing-goldline" aria-hidden="true"/>
   <p className="zain-processing-wait">Silakan tunggu sebentar</p>
   <div className="zain-processing-track" role="progressbar" aria-label={phase==='article'?'Progres tahapan artikel':'Progres penyiapan unduhan'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
    <div className={'zain-processing-fill'+(progress===undefined?' zain-processing-indeterminate':'')} style={progress===undefined?undefined:{width:progress+'%'}}/>
   </div>
   <div className="zain-processing-status" role="status" aria-live="polite">
    {progress!==undefined&&<span className="zain-processing-percent">{Math.round(progress)}% · progres tahapan</span>}
    <p>{message}</p>{detail&&<p>{detail}</p>}
   </div>
   <p className="zain-processing-warning">Jangan tutup atau refresh halaman selama proses berlangsung.</p>
  </div>
 </section>;
}
