import { backendUrl } from '../utils/deploymentBridge';
import { appUrl } from '../utils/deploymentBridge';
import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, 
  RotateCw, 
  Maximize2, 
  Minimize2, 
  Home,
  GraduationCap
} from 'lucide-react';

interface SewaTogaViewProps {
  onBackToHome?: () => void;
  publicBooking?: boolean;
}

export const SewaTogaView: React.FC<SewaTogaViewProps> = ({ onBackToHome, publicBooking = false }) => {
  const [iframeKey, setIframeKey] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadProblem,setLoadProblem]=useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [embedMode, setEmbedMode] = useState<'proxy' | 'direct'>('proxy');
  const containerRef = useRef<HTMLDivElement>(null);

  // Target direct URL and internal proxy URL
  const DIRECT_URL = 'https://sewatoga.pages.dev/';
  const PROXY_URL = '/proxy-sewatoga';
  // Public bookings use the isolated upstream customer site, never the admin proxy.
  const iframeSrc = !publicBooking && embedMode === 'proxy' ? backendUrl(PROXY_URL) : DIRECT_URL;

  // Iframe navigation failures do not consistently fire onError on mobile.
  useEffect(()=>{
    if(!isLoading)return;
    const timeout=setTimeout(()=>{
      if(!publicBooking && embedMode==='proxy'){
        setEmbedMode('direct');setIframeKey(k=>k+1);
      }else{setIsLoading(false);setLoadProblem(true);}
    },18000);
    return()=>clearTimeout(timeout);
  },[isLoading,iframeKey,embedMode,publicBooking]);

  // Listen to fullscreen change
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch((err) => {
        console.warn('Fullscreen request failed:', err);
      });
    } else {
      document.exitFullscreen?.().catch((err) => {
        console.warn('Exit fullscreen failed:', err);
      });
    }
  };

  const handleReload = () => {
    setLoadProblem(false);
    setIsLoading(true);
    setIframeKey((prev) => prev + 1);
  };

  const handleNavigateHome = () => {
    if (onBackToHome) {
      onBackToHome();
    } else {
      window.history.pushState(null, '', '/');
      window.location.href = appUrl('/');
    }
  };

  return (
    <div 
      ref={containerRef}
      className="fixed inset-0 z-50 w-full h-full bg-slate-950 overflow-hidden select-none flex flex-col" style={{height:"100dvh"}}
    >
      {/* Discreet floating action controls without revealing external domain/iframe branding */}
      <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5 pointer-events-auto">
        <button
          onClick={handleReload}
          title="Segarkan halaman Sewa Toga"
          aria-label="Segarkan halaman"
          className="w-8 h-8 rounded-full bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white backdrop-blur-md border border-white/10 shadow-lg flex items-center justify-center transition-all cursor-pointer opacity-70 hover:opacity-100"
        >
          <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-purple-400' : ''}`} />
        </button>

        <button
          onClick={toggleFullscreen}
          title={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
          aria-label="Layar penuh"
          className="w-8 h-8 rounded-full bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white backdrop-blur-md border border-white/10 shadow-lg flex items-center justify-center transition-all cursor-pointer opacity-70 hover:opacity-100 hidden sm:flex"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={handleNavigateHome}
          title="Kembali ke Beranda"
          aria-label="Kembali ke Beranda"
          className="h-8 px-2.5 rounded-full bg-slate-900/80 hover:bg-slate-800 text-slate-200 hover:text-white backdrop-blur-md border border-white/10 shadow-lg flex items-center gap-1.5 text-xs font-semibold transition-all cursor-pointer opacity-80 hover:opacity-100"
        >
          <Home className="w-3.5 h-3.5 text-purple-400" />
          <span className="hidden xs:inline">Beranda</span>
        </button>
      </div>

      {/* Full native content viewport */}
      <div className="flex-1 w-full h-full relative overflow-hidden bg-white">
        {/* Loading Indicator */}
        {isLoading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 z-20 transition-opacity">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-pink-600 flex items-center justify-center shadow-2xl shadow-purple-500/30 animate-pulse mb-3">
              <GraduationCap className="w-7 h-7 text-white" />
            </div>
            <p className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <RotateCw className="w-3.5 h-3.5 animate-spin text-purple-400" />
              <span>Memuat Sistem Sewa Toga ZAIN.NET...</span>
            </p>
          </div>
        )}

        {publicBooking && <a href={DIRECT_URL} target="_blank" rel="noopener noreferrer" className="absolute bottom-3 right-3 z-30 rounded-lg bg-slate-900 text-white px-3 py-2 text-xs shadow-lg">Buka pendaftaran langsung</a>}
        {loadProblem && <div role="alert" className="absolute inset-0 z-20 bg-slate-950 text-white flex flex-col items-center justify-center p-6 gap-3 text-center">
          <p>Layanan Sewa Toga belum berhasil dimuat. Periksa koneksi atau buka langsung.</p>
          <button onClick={handleReload} className="rounded-lg bg-blue-700 px-4 py-2">Muat Ulang</button>
          <a href={DIRECT_URL} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-slate-700 px-4 py-2">Buka Langsung</a>
        </div>}
        {/* Embedded Content */}
        <iframe
          key={`${iframeKey}-${embedMode}`}
          id="sewatoga-embed-frame"
          src={iframeSrc}
          title="Sewa Toga Wisuda ZAIN.NET"
          className="w-full h-full border-0 bg-white"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; camera; microphone; print"
          allowFullScreen
          onLoad={() => {
            setIsLoading(false);setLoadProblem(false);
          }}
          onError={() => {
            if (!publicBooking && embedMode === 'proxy') {
              setIsLoading(true);setLoadProblem(false);setEmbedMode('direct');setIframeKey(k=>k+1);
            }else{setIsLoading(false);setLoadProblem(true);}
          }}
        />
      </div>
    </div>
  );
};
