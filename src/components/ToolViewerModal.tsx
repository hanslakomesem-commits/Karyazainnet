import { createPortal } from 'react-dom';
import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { X, Maximize2, Lock, ShieldCheck, RefreshCw } from 'lucide-react';
import { ToolItem, UserRole, ToolMaintenanceItem, AppUser, UserActivityLogEntry } from '../types';
import { recordSessionInProgress, recordSessionCompleted, getSessionForTool } from '../utils/sessionTracker';
import { isIframeTool } from '../data/toolsData';
import { SkripsiPaginatorView } from './SkripsiPaginatorView';
import { SkripsiPaginatorFixedView } from './SkripsiPaginatorFixedView';
import { SkripsiPaginatorLink3View } from './SkripsiPaginatorLink3View'; // ZAINNET_LINK3_WIZARD_V1
import { PhotoGridView } from '../photoGrid/PhotoGridView';
import { Label103View } from '../label103/Label103View';
import GabungFileApp from '../gabungFile/App';
import { NotaJilidView } from './NotaJilidView';
import { SewaTogaView } from './SewaTogaView';
import { ArtikelGeminiView } from './ArtikelGeminiView';
import JournalConverterApp from '../journalConverter/App';
import PisahSkripsiApp from '../pisahSkripsi/App';
const YasinCoverView=lazy(()=>import('../yasin/YasinCoverView'));
const PlagiarismV2App = lazy(() => import('../plagiarismV2/App'));

interface ToolViewerModalProps {
  tool: ToolItem | null;
  quota?: number;
  resellerTrialRemaining?: number;
  userRole?: UserRole;
  user?: AppUser | null;
  userId?: string;
  maintenanceInfo?: ToolMaintenanceItem;
  onClose: () => void;
  onFinishCreation?: (tool: ToolItem, details?: string) => void | Promise<void>;
  onNotifyUnfinished?: (tool: ToolItem) => void;
  link7HoldId?: string;
  onCancelLink7?: () => Promise<void>;
  link6HoldId?: string;
  onCancelLink6?: () => Promise<void>;
  sharedHoldId?:string;
}


export const ToolViewerModal: React.FC<ToolViewerModalProps> = ({tool,userRole='public',userId,user,onClose,onFinishCreation,link7HoldId,onCancelLink7,link6HoldId,onCancelLink6,sharedHoldId}) => {
  const effectiveUserId = userId || user?.uid || 'guest';
  const isAdmin = userRole === 'admin';
  const [isLoading,setIsLoading] = useState(false);
  const [status,setStatus] = useState('Proses belum selesai. Status dicatat otomatis saat hasil siap.');
  const [completed,setCompleted] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const sharedConfirming=useRef(false);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  // ZAINNET_LINK7_QUOTA_SERVER_GUARD_20261112
  const link7Saved = useRef(false);
  const link7Confirming = useRef(false);
  const link6Confirming=useRef(false);
  const finishRef = useRef(onFinishCreation);
  finishRef.current = onFinishCreation;
  const iframeKey = tool?.id;
  // ZAINNET_LINK7_DOWNLOAD_SYNC_FIX_20261112
  const isLink7 = tool?.id === 'art-7' || tool?.url === 'internal://journal-converter' || tool?.url === '/journal-converter';
  const addLog = (_type: string,_message: string) => {};
  useEffect(() => {
    if (!tool) return;
    if(tool.id==='cover-3'){setStatus('Editor Cover Yasin · Gratis untuk admin');return;}
    done.current=false; setCompleted(false);
    const previous = getSessionForTool(tool.id, effectiveUserId);
    if (tool.id==='art-6') {
      recordSessionInProgress(tool,effectiveUserId,[],0,0,'Sesi pembuatan artikel Link 6.',link6HoldId?'sess-art-6-'+link6HoldId:'sess-art-6-'+Date.now()+'-'+Math.random().toString(36).slice(2));
      setStatus('Artikel belum dibuat. Transaksi diselesaikan otomatis saat file siap.');
    } else if (isLink7 && previous?.status === 'completed') {
      // Merely reopening a link must NOT create a new transaction.
      setStatus('Transaksi Link 7 terakhir sudah selesai. Proses artikel baru untuk memulai sesi baru.');
    } else {
      recordSessionInProgress(tool,effectiveUserId,[],0,0,'Modul dibuka. Menunggu hasil proses.',sharedHoldId?'sess-tool-'+sharedHoldId:previous?.id.startsWith('sess-tool-')?'sess-'+tool.id+'-'+crypto.randomUUID():undefined);
      setStatus('Proses belum selesai. Status dicatat setelah hasil tersedia.');
    }
    const sync = (event: Event) => {
      const detail=(event as CustomEvent).detail;
      if (!done.current || (detail?.toolId && detail.toolId !== tool.id)) return;
      const current = getSessionForTool(tool.id, effectiveUserId);
      if (detail?.sessionId && current?.id !== detail.sessionId) return;
      setStatus(detail?.ok ? 'Selesai — status tersimpan di akun Supabase.' : `Hasil siap; sinkronisasi akun tertunda. ${detail?.message || 'Akan dicoba ulang otomatis.'}`);
    };
    window.addEventListener('zain_sync_status',sync);
    return () => window.removeEventListener('zain_sync_status',sync);
  },[tool?.id,effectiveUserId]);
  // ZAINNET_LINK7_SAFE_CLOSE_PARENT_20261109
  // Generation completion is NOT a download completion signal.
  // ZAINNET_LINK7_MOBILE_AUTORETURN_V1: download request is not OS download confirmation.
  const link7ReturnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (link7ReturnTimer.current) clearTimeout(link7ReturnTimer.current);
  }, []);
  const returnToHomeAfterZip = (delayMs: number) => {
    if (link7ReturnTimer.current) clearTimeout(link7ReturnTimer.current);
    link7ReturnTimer.current = setTimeout(() => {
      setCompleted(true);
      onClose();
    }, delayMs);
  };
  const handleLink7GenerationStarted = () => {
    if (!tool) return;
    if (link7ReturnTimer.current) clearTimeout(link7ReturnTimer.current);
    done.current = false;
    link7Saved.current = false;
    setCompleted(false);
    recordSessionInProgress(tool, effectiveUserId, [], 0, 0, 'Pembuatan artikel Link 7 baru dimulai.', link7HoldId ? 'sess-art-7-'+link7HoldId : undefined);
    setStatus('Artikel sedang diproses. Unduhan dan transaksi berjalan otomatis setelah berkas siap.');
  };
  const handleLink7GenerationReady = async (fileName: string): Promise<boolean> => {
    if (!tool) return false;
    if (link7Saved.current) return true;
    if (link7Confirming.current) return false;
    link7Confirming.current = true;
    setStatus('Menyimpan transaksi otomatis ke Supabase...');
    try {
      if (!finishRef.current) throw new Error('Penyelesaian transaksi tidak tersedia.');
      await finishRef.current(tool, 'Berkas Link 7 siap; permintaan unduhan browser dikirim: '+fileName);
      link7Saved.current = true;
      done.current = true;
      recordSessionCompleted(tool, effectiveUserId, {fileName,reason:'Berkas siap dan permintaan unduhan browser dikirim; transaksi tercatat di Supabase'}, [], 0, true);
      setStatus('Transaksi selesai di Supabase. Unduh ulang tersedia tanpa pembelian baru selama sesi ini.');
      return true;
    } catch (err:any) {
      setStatus('Transaksi otomatis belum berhasil: '+(err?.message||'Periksa koneksi.'));
      return false;
    } finally {
      link7Confirming.current = false;
    }
  };
  const handleLink7DownloadsConfirmed = () => {
    if (link7Saved.current && !link7Confirming.current) {
      setStatus('Transaksi selesai. Permintaan unduhan telah dikirim; kembali ke menu utama.');
      returnToHomeAfterZip(150);
    }
  };
  const handleLink6Confirmed = async (fileName:string):Promise<boolean> => {
    if(!tool||tool.id!=='art-6'||link6Confirming.current)return false;
    if(done.current)return true;
    link6Confirming.current=true;
    setStatus('Menyimpan transaksi Link 6 ke Supabase...');
    try {
      if(!finishRef.current)throw Error('Penyelesaian transaksi tidak tersedia.');
      await finishRef.current(tool,'Berkas Link 6 siap; transaksi otomatis sebelum permintaan unduhan: '+fileName);
      done.current=true;
      recordSessionCompleted(tool,effectiveUserId,{fileName,reason:'Berkas siap dan transaksi tersimpan; unduhan browser akan diminta'},[],0,true);
      setStatus('Transaksi berhasil disimpan. Unduh ulang file yang sama tanpa biaya tambahan.');
      return true;
    }catch(e:any){setStatus('Transaksi belum terkonfirmasi: '+(e?.message||'Periksa koneksi.'));return false;}
    finally{link6Confirming.current=false;}
  };
  const handleCloseTool = () => {
    if(sharedConfirming.current)return;
    if(sharedHoldId&&!done.current&&!window.confirm('Kembali ke menu? Transaksi belum selesai tetap tersimpan. Anda dapat melanjutkan tanpa membeli ulang atau membatalkan dari Beranda. File yang belum selesai mungkin perlu diunggah ulang.'))return;
    if(tool?.id==='art-6'&&link6Confirming.current)return;
    if(tool?.id==='art-6'&&!done.current&&link6HoldId){
      if(!window.confirm('Batalkan pembuatan artikel? Saldo tertahan akan dikembalikan jika transaksi belum selesai.'))return;
      onClose();void onCancelLink6?.();return;
    }
    if(isLink7 && link7Confirming.current) return;
    if(isLink7 && !link7Saved.current && link7HoldId) {
      if(!window.confirm('Batalkan sesi artikel yang transaksinya belum selesai? Saldo tertahan akan dikembalikan.'))return;
      onClose();
      void onCancelLink7?.();
      return;
    }
    onClose();
  };
  // Native modules await this before releasing an output. Never debit locally or
  // queue a second completion; only the server can confirm the transaction.
  const handleAutoFinishDownload = async (fileName:string,reason:string):Promise<void> => {
    if(!tool||!mounted.current)throw Error('Sesi ditutup. Buka kembali modul tanpa membeli ulang.');
    if(done.current)throw Error('Sesi ini sudah selesai. Kembali ke menu untuk pembuatan baru.');
    if(sharedConfirming.current)throw Error('Transaksi sedang diverifikasi. Coba lagi setelah selesai.');
    sharedConfirming.current=true;
    setStatus('Hasil siap. Menyimpan transaksi ke Supabase...');
    try{
      if(!finishRef.current)throw Error('Penyelesaian transaksi tidak tersedia.');
      await finishRef.current(tool,reason+': '+fileName);
      done.current=true;
      recordSessionCompleted(tool,effectiveUserId,{fileName,reason},[],0,true);
      setStatus('Transaksi berhasil dicatat. Permintaan unduhan/ekspor akan dikirim.');
      if(link7ReturnTimer.current)clearTimeout(link7ReturnTimer.current);
      link7ReturnTimer.current=setTimeout(()=>{if(mounted.current){setCompleted(true);onClose();}},1500);
    }catch(e:any){
      setStatus('Transaksi belum berhasil. Jangan membeli ulang; coba ekspor kembali. '+(e?.message||'Periksa koneksi.'));
      throw e;
    }finally{sharedConfirming.current=false;}
  };
  useEffect(() => {
    const onMessage=(event: MessageEvent) => {
      const frame=containerRef.current?.querySelector('iframe');
      if (!frame || event.source!==frame.contentWindow) return;
      if (event.origin!==new URL(frame.src,location.href).origin) return;
      if (event.data?.type==='ZAINNET_GENERATION_COMPLETE' && event.data.success===true)
        void handleAutoFinishDownload(String(event.data.fileName || 'Dokumen'),'Sinyal hasil berhasil dari modul').catch(console.warn);
    };
    window.addEventListener('message',onMessage);
    return () => window.removeEventListener('message',onMessage);
  },[tool?.id,effectiveUserId]);
  if (!tool) return null;
  if (isIframeTool(tool) && !isAdmin) return <div className="fixed inset-0 z-50 bg-slate-950 text-white p-10">Modul iframe khusus admin. <button onClick={onClose}>Kembali</button></div>;
  if (tool.id==='nota-1') return <NotaJilidView onBackToHome={onClose} />;
  if (tool.id==='toga-1') return <SewaTogaView onBackToHome={onClose} />;
  return createPortal(<div ref={containerRef} className="zain-tool-overlay fixed inset-0 z-50 bg-slate-950 flex flex-col text-white" style={{position:"fixed",top:0,right:0,bottom:0,left:0,zIndex:2147483000,display:"flex",flexDirection:"column",backgroundColor:"#020617",color:"#fff",overflow:"hidden"}}>
    {completed && (
      <div className="fixed inset-0 z-[60] bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-in fade-in duration-200">
        <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-500 text-emerald-400 flex items-center justify-center mb-4">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Transaksi Dinyatakan Selesai</h2>
        <p className="text-sm text-slate-300 max-w-md mb-6 leading-relaxed">
          {isLink7?'Permintaan unduhan telah dikirim ke browser dan transaksi tercatat. Periksa folder Download. Mengalihkan kembali ke halaman utama...':'Transaksi tercatat dan permintaan ekspor dikirim. Periksa hasil pada perangkat Anda. Mengalihkan kembali ke halaman utama...'}
        </p>
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 bg-emerald-950/80 px-4 py-2.5 rounded-xl border border-emerald-800">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>Mengalihkan ke Beranda ZAIN.NET...</span>
        </div>
      </div>
    )}
    <header className="p-3 flex items-center gap-3 border-b border-slate-700" style={{backgroundColor:"#020617",color:"#fff",flexShrink:0,display:"flex",alignItems:"center",padding:"12px",gap:"12px"}}>
      <div className="flex-1"><strong>{tool.title}</strong><p role="status" className="text-xs mt-1 text-slate-300">{status}</p></div>
      <button title="Layar penuh" onClick={() => containerRef.current?.requestFullscreen?.()}><Maximize2 size={20}/></button>
      <button aria-label="Kembali ke menu" onClick={handleCloseTool}><X size={24}/></button>
    </header>
    <div className="flex-1 min-h-0 overflow-auto" style={{flex:"1 1 0%",minHeight:0,overflow:"auto"}}>
{tool.id === 'num-2' ||
        tool.id === 'num-3' ||
        tool.url === 'internal://skripsi-paginator' ||
        tool.url === 'internal://skripsi-paginator-fixed' ? (
          <div key={iframeKey} className="w-full h-full overflow-y-auto bg-slate-50">
            {tool.id === 'num-3' ? <SkripsiPaginatorLink3View onCorrectionComplete={(outFileName) => {
                return handleAutoFinishDownload(outFileName, 'Koreksi nomor halaman dan Daftar Isi dinamis Link 3 selesai');
              }}/> : <SkripsiPaginatorFixedView
              initialTocMode={tool.id === 'num-3' ? 'auto_detect' : 'manual_sync'}
              onCorrectionComplete={(outFileName) => {
                return handleAutoFinishDownload(
                  outFileName,
                  'Koreksi & validasi penomoran halaman Word (.docx) + TOC selesai'
                );
              }}
            />}
          </div>
        ) : tool.id === 'foto-1' || tool.url === 'internal://docx-photo-grid' ? (
          <div key={iframeKey} className="w-full h-full overflow-y-auto bg-neutral-100">
            <PhotoGridView
              onExportComplete={(outFileName) => {
                return handleAutoFinishDownload(
                  outFileName,
                  'Edit foto & ekspor kisi foto Word (.docx) selesai'
                );
              }}
            />
          </div>
        ) : tool.id === 'label-103' || tool.url === 'internal://label-103' ? (
          <div key={iframeKey} className="w-full h-full overflow-y-auto bg-slate-50">
            <Label103View
              onExportComplete={(outFileName) => {
                return handleAutoFinishDownload(
                  outFileName,
                  'Pemformatan & ekspor Label Undangan 103 selesai'
                );
              }}
            />
          </div>
        ) : tool.id === 'gabung-1' || tool.url === 'internal://gabung-file' ? (
          <div key={iframeKey} className="w-full h-full overflow-y-auto bg-slate-900">
            <GabungFileApp
              onExportComplete={(outFileName) => {
                return handleAutoFinishDownload(
                  outFileName,
                  'Penggabungan berkas scan & lampiran skripsi Word (.docx) selesai'
                );
              }}
            />
          </div>
        ) : tool.id === 'plag-2' || tool.url === 'internal://plagiarism-v2' ? (
          <div key={iframeKey} className="w-full h-full overflow-y-auto bg-slate-100">
            <Suspense fallback={<div className="p-6 text-slate-900">Menyiapkan layanan revisi akademik...</div>}>
              <PlagiarismV2App onExportComplete={(outFileName:string)=>handleAutoFinishDownload(outFileName,'Word revisi Menu 5 Link 2 siap')} />
            </Suspense>
          </div>
        ) : tool.id === 'art-6' || tool.url === '/artikel-gemini' || tool.url === 'internal://artikel-gemini' ? (
          <div key={iframeKey} className="w-full h-full overflow-y-auto bg-[#07111f]">
            <ArtikelGeminiView
              onBackToHome={handleCloseTool}
              onExportComplete={handleLink6Confirmed}
              onGenerationFailed={link6HoldId?async()=>{if(!done.current){await onCancelLink6?.();onClose();}}:undefined}
            />
          </div>
        ) : tool.id === 'art-7' || tool.url === 'internal://journal-converter' || tool.url === '/journal-converter' ? (
          <div key={iframeKey} className="w-full h-full overflow-y-auto bg-slate-100">
            <JournalConverterApp
              isAdmin={isAdmin}
              onGenerationStarted={handleLink7GenerationStarted}
              onArticleComplete={handleLink7GenerationReady}
              reservationId={link7HoldId}
              onDownloadsConfirmed={handleLink7DownloadsConfirmed}
            />
          </div>
        ) : tool.id === 'split-3' || tool.url === 'internal://pisah-skripsi' || tool.url === '/pisah-skripsi' ? (
          <div key={iframeKey} className="w-full h-full overflow-y-auto bg-slate-100 dark:bg-slate-950">
            <PisahSkripsiApp
              onBackToHome={handleCloseTool}
              onExportComplete={(outFileName) => {
                return handleAutoFinishDownload(
                  outFileName,
                  'Pemisahan file skripsi (15 Bagian Resmi) selesai'
                );
              }}
            />
          </div>
        ) : tool.id === 'cover-3' ? (
          <Suspense fallback={<div className="p-5 text-white">Memuat editor cover Yasin...</div>}><YasinCoverView/></Suspense>
        ) : tool.id === 'cover-1' || tool.url === 'https://hanslakomesem-commits.github.io/Edit-Hard-Cover/' || tool.url === '/edit-hard-cover' || tool.url === 'internal://edit-hard-cover' ? (
          <iframe
            key={iframeKey}
            id="module-embed-view-hardcover"
            src={tool.id === 'cover-1' ? tool.url : 'https://hanslakomesem-commits.github.io/Edit-Hard-Cover/'}
            title={tool.title}
            className="w-full h-full border-0 bg-slate-900"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; camera; microphone; print"
            allowFullScreen
            onLoad={() => {
              setIsLoading(false);
              addLog('info', 'Iframe Edit Hard Cover telah dimuat.');
            }}
          />
        ) : (
          <iframe
            key={iframeKey}
            id="module-embed-view"
            src={
              tool.id === 'nota-1' || 
              tool.url === '/notajilid' || 
              tool.url?.includes('zainnet-nota-v8.pages.dev')
                ? '/proxy-notajilid?utm_source=chatgpt.com'
                : (tool.id === 'toga-1' || tool.url === '/sewatoga' || tool.url?.includes('sewatoga.pages.dev')
                  ? '/proxy-sewatoga?utm_source=chatgpt.com'
                  : tool.url)
            }
            title={tool.title}
            className="w-full h-full border-0 bg-white"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; camera; microphone; print"
            allowFullScreen
            onLoad={() => {
              setIsLoading(false);
              addLog('info', 'Antarmuka generator berhasil terhubung dan siap digunakan.');
            }}
          />
        )}
    </div>
  </div>, document.body);
};
