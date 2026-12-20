import React,{useEffect,useRef,useState,lazy,Suspense} from 'react';
import {createNeonRecovery} from '../utils/neonRecovery.mjs';
import {categoriesData} from '../data/toolsData';
import {HeroSection} from './HeroSection';
import {NavbarTopbar} from './Navbar';
import {CategorySection} from './CategorySection';
import {canOpenLocalRecovery,assertRecoveryAdmin,isRecoveryIframe} from '../utils/neonLocalTools.mjs';
const Local6=lazy(()=>import('./ArtikelGeminiView').then(m=>({default:m.ArtikelGeminiView})));
const Unified7=lazy(()=>import('../journalConverter/App'));
const Local7=lazy(()=>import('./NeonLink7Local').then(m=>({default:m.NeonLink7Local})));
const LocalSplitter=lazy(()=>import('../pisahSkripsi/App'));
const Numbering2=lazy(()=>import('./SkripsiPaginatorFixedView').then(m=>({default:m.SkripsiPaginatorFixedView})));
const Numbering3=lazy(()=>import('./SkripsiPaginatorLink3View').then(m=>({default:m.SkripsiPaginatorLink3View})));
const LocalPhoto=lazy(()=>import('../photoGrid/PhotoGridView').then(m=>({default:m.PhotoGridView})));
const LocalMerge=lazy(()=>import('../gabungFile/App'));
const LocalYasin=lazy(()=>import('../yasin/YasinCoverView'));
const LocalLabel=lazy(()=>import('../label103/Label103View').then(m=>({default:m.Label103View})));
const api=createNeonRecovery();
type Account=Awaited<ReturnType<typeof api.account>>;
const loginUrl=import.meta.env.BASE_URL;
const recoveryIframeTools = categoriesData.flatMap(c => c.tools).filter(tool => isRecoveryIframe(tool.id));

function RecoveryIframe({tool}: {tool: typeof recoveryIframeTools[number]}) {
 const article = tool.id === 'art-8';
 return (
  <section className="w-full bg-white">
   <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm text-slate-700">
    <p>{tool.title} — {article ? 'ZAIN.NET Sandbox. Gunakan akun uji.' : 'Aplikasi eksternal Google AI Studio.'} Tidak ada pemotongan saldo ZAIN.NET.</p>
    {article && <a href={tool.url} target="_blank" rel="noopener noreferrer" className="py-2 font-bold text-emerald-800 underline">Buka di tab baru</a>}
   </div>
   <iframe key={tool.id} src={tool.url} title={tool.title} className="block w-full border-0 bg-white"
    style={{height:'calc(100vh - 150px)',minHeight:480}} referrerPolicy="no-referrer"
    allow="clipboard-write; fullscreen" allowFullScreen/>
  </section>
 );
}

export function NeonRecoveryDashboard(){
 const [account,setAccount]=useState<Account|null>(null),[email,setEmail]=useState(''),[otp,setOtp]=useState(''),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[open,setOpen]=useState<number|null>(null);
 const [loginMode,setLoginMode]=useState<'password'|'otp'|'reset'>('password');
 const [password,setPassword]=useState(''),[confirmPassword,setConfirmPassword]=useState(''),[remember,setRemember]=useState(true),[notice,setNotice]=useState('');
 const [reconnect,setReconnect]=useState(false);
 const [active,setActive]=useState<string|null>(null);
 const [openingIframe,setOpeningIframe]=useState<string|null>(null);
 const pending=useRef(false),generation=useRef(0);
 const run=async(action:()=>Promise<void>)=>{if(pending.current)return;pending.current=true;setBusy(true);setError('');try{await action();}catch(e){setActive(null);setAccount(null);setError(e instanceof Error?e.message:'Koneksi Neon gagal.');}finally{pending.current=false;setBusy(false);}};
 const load=()=>run(async()=>{const n=++generation.current;const a=await api.account();if(n===generation.current){setAccount(a);setReconnect(false);if(!canOpenLocalRecovery(a,'art-6'))setActive(null);}});
 useEffect(()=>{void load();return()=>{generation.current++;};},[]);
 // Background refresh must not acquire the foreground navigation lock.
 useEffect(()=>{
  if(!account||(active&&!isRecoveryIframe(active)))return;
  let stopped=false,refreshing=false;
  const check=async()=>{
   if(stopped||refreshing||pending.current||document.visibilityState!=='visible')return;
   const n=generation.current;refreshing=true;
   try{const next=await api.account(account.email);if(!stopped&&n===generation.current&&!pending.current){setAccount(next);setReconnect(false);setError('');}}
   catch(e){if(!stopped&&n===generation.current&&!pending.current){if(e&&typeof e==='object'&&'retry' in e&&e.retry===true&&!('status' in e&&e.status===401)){setReconnect(true);setError('Koneksi Neon sementara terganggu. Sesi akan diperiksa kembali.');}else{setAccount(null);setReconnect(false);setError(e instanceof Error?e.message:'Koneksi Neon gagal.');}}}
   finally{refreshing=false;}
  };
  const timer=window.setInterval(check,60000);
  document.addEventListener('visibilitychange',check);
  return()=>{stopped=true;window.clearInterval(timer);document.removeEventListener('visibilitychange',check);};
 },[account?.email,active]);
 const logout=()=>run(async()=>{generation.current++;link7Opening.current=false;setActive(null);setAccount(null);setSent(false);setOtp('');setPassword('');setConfirmPassword('');setReconnect(false);await api.signOut();window.location.assign(loginUrl);});
 const unavailable=()=>{setError('Layanan pembuatan dan transaksi belum diaktifkan melalui Neon. Jangan membayar ulang.');};
 const verify=()=>{if(!account)throw Error('Sesi Neon diperlukan.');return assertRecoveryAdmin(api,account.email);};
 const [link7Phase,setLink7Phase]=useState<'checking'|'full'|'local'|'failed'>('checking');
 const link7Opening=useRef(false);
 const closeLocal=()=>{generation.current++;link7Opening.current=false;setActive(null);setLink7Phase('checking');setError('');};
 const documentToken=async()=>{if(!account)throw Error('Sesi Neon diperlukan.');return (await api.documentCredential(account.email)).token;};
 const verifyFullLink7=async(credential?:Awaited<ReturnType<typeof api.documentCredential>>)=>{
  if(!account)throw Error('Sesi Neon diperlukan.');
  const verified=credential||await api.documentCredential(account.email);
  const token=verified.token;
  // Render free instances may cold-start; authorize once, with a bounded wait.
  let response:Response;
  try{
   response=await fetch('/api/journal7/authorize-local',{method:'POST',headers:{Authorization:'Bearer '+token,'X-Zain-Auth-Provider':'neon'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(90000)});
  }catch(e){
   if(e instanceof Error&&['TimeoutError','AbortError'].includes(e.name))throw Error('Server Link 7 belum merespons dalam 90 detik. Gunakan Coba engine lengkap kembali; tidak ada saldo terpotong.');
   throw Error('Koneksi ke server Link 7 gagal. Periksa jaringan dan coba kembali.');
  }
  if(response.ok){
   const result=await response.json();
   if(result?.authorized!==true)throw Error('Respons verifikasi engine Link 7 tidak valid.');
  }
  if(!response.ok)throw Error('Engine Link 7 lengkap belum diizinkan server (HTTP '+response.status+').');
  return verified.account;
 };
 // Navigation only opens the form for the already verified dashboard account.
 // No remote request is awaited before showing the original three-package UI.
 // The shared engine verifies current permissions before generation/export.
 const openLink7=()=>{
  if(!account||!canOpenLocalRecovery(account,'art-7')){setError('Akses Link 7 khusus admin cadangan.');return;}
  generation.current++;link7Opening.current=false;
  setError('');setLink7Phase('full');setActive('art-7');window.scrollTo(0,0);
  // Warm the Render instance once per explicit open, never block navigation.
  void fetch('/api/journal7/health',{cache:'no-store',signal:AbortSignal.timeout(90000)}).catch(()=>{});
 };
 const openFallback7=async()=>{
  if(!account||!canOpenLocalRecovery(account,'art-7')||link7Opening.current)return;
  link7Opening.current=true;const n=++generation.current;
  setError('');setLink7Phase('checking');
  try{
   await api.documentCredential(account.email);
   if(n===generation.current)setLink7Phase('local');
  }catch(e){
   if(n!==generation.current)return;
   setError(e instanceof Error?e.message:'Akun Neon belum terverifikasi.');
   setLink7Phase('failed');
  }finally{if(n===generation.current)link7Opening.current=false;}
 };
 const openLocal=(tool:{id:string})=>{
  if(tool.id==='art-7'){void openLink7();return;}
  if(isRecoveryIframe(tool.id)){
   void run(async()=>{
    if(!canOpenLocalRecovery(account,tool.id))throw Error('Akses iframe khusus admin cadangan.');
    const n=++generation.current;
    setOpeningIframe(tool.id);
    try {
     await verify();
     if(n!==generation.current)return;
     setActive(tool.id);
     window.scrollTo(0,0);
    } finally {
     setOpeningIframe(null);
    }
   });
   return;
  }
  if(canOpenLocalRecovery(account,tool.id)){
   generation.current++;setError('');setActive(tool.id);window.scrollTo(0,0);return;
  }
  void run(async()=>{if(!canOpenLocalRecovery(account,tool.id))throw Error('Modul belum aktif.');await verify();setActive(tool.id);window.scrollTo(0,0);});
 };
 // Preload only the static JS module after an authenticated admin enters the dashboard.
 useEffect(()=>{if(canOpenLocalRecovery(account,'art-7'))void import('../journalConverter/App').catch(()=>{});},[account?.email,account?.account_role]);
 useEffect(()=>{if(!canOpenLocalRecovery(account,'cover-3'))return;void import('../yasin/YasinCoverView').catch(()=>{});const controller=new AbortController();const timer=window.setTimeout(()=>controller.abort(),90000);void fetch('https://zainnet-api.onrender.com/api/health',{signal:controller.signal,cache:'no-store'}).catch(()=>{}).finally(()=>clearTimeout(timer));return()=>{clearTimeout(timer);controller.abort();};},[account?.email,account?.account_role]);
 const openGeneration=generation.current;
 const verifyExport=async()=>{if(openGeneration!==generation.current)throw Error('Sesi modul telah ditutup.');await verify();if(openGeneration!==generation.current)throw Error('Sesi modul telah ditutup.');};
 // Only a previously server-authorized, in-memory Yasin master can use this callback.
 const assertLoadedYasinSession=()=>{if(openGeneration!==generation.current||active!=='cover-3'||!canOpenLocalRecovery(account,'cover-3'))throw Error('Sesi admin Cover Yasin telah ditutup.');};
 const iframeTool=recoveryIframeTools.find(t=>t.id===active);
 const categories=categoriesData.map(c=>account?.account_role==='reseller'&&c.id===1?{...c,tools:c.tools.filter(t=>t.id==='art-7')}:c);
 if(reconnect&&account)return <div className="min-h-screen bg-slate-100"><NavbarTopbar/><main className="max-w-md mx-auto p-5"><div className="rounded-2xl bg-white p-6 shadow space-y-4"><h1 className="font-bold text-xl">Memulihkan sesi Neon</h1><p role="alert">{error}</p><button type="button" disabled={busy} onClick={()=>void load()} className="w-full rounded-lg bg-[#0e5c4d] p-3 font-bold text-white">Periksa sesi kembali</button><button type="button" onClick={()=>void logout()} className="underline">Keluar</button></div></main></div>;
 if(!account)return <div className="min-h-screen bg-slate-100"><NavbarTopbar/><main className="max-w-md mx-auto p-5"><div className="rounded-2xl bg-white text-slate-900 shadow p-6 space-y-4">
 <h1 className="text-2xl font-black text-[#0e5c4d]">ZAIN.NET</h1><h2 className="font-bold">Masuk Cadangan Neon</h2>
 <p className="text-sm">Gunakan email akun lama dan password khusus Neon. Transaksi belum aktif.</p>
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}{notice&&<p role="status" className="text-sm text-emerald-700">{notice}</p>}
 <form className="space-y-3" onSubmit={e=>{e.preventDefault();const mail=email,secret=password,code=otp;setNotice('');if(loginMode==='password'){setPassword('');void run(async()=>{setAccount(await api.signInPassword(mail,secret,remember));setReconnect(false);});}else if(!sent){void run(async()=>{if(loginMode==='reset')await api.sendPasswordReset(mail);else await api.sendOtp(mail);setSent(true);setOtp('');setNotice('Jika email terdaftar, periksa kode terbaru di kotak masuk.');});}else if(loginMode==='otp'){setOtp('');void run(async()=>{setAccount(await api.verifyOtp(mail,code));setReconnect(false);});}else{if(secret!==confirmPassword){setError('Konfirmasi password tidak sama.');return;}setPassword('');setConfirmPassword('');setOtp('');void run(async()=>{await api.resetPassword(mail,code,secret);setLoginMode('password');setSent(false);setNotice('Password Neon berhasil dibuat/diubah. Masuk menggunakan password baru.');});}}}>
 <label className="block text-sm font-bold">Email akun<input type="email" autoComplete="username" required value={email} disabled={busy||sent} onChange={e=>setEmail(e.target.value)} className="block w-full border rounded-lg p-3 mt-1"/></label>
 {(loginMode==='password'||(loginMode==='reset'&&sent))&&<label className="block text-sm font-bold">{loginMode==='reset'?'Password baru Neon':'Password Neon'}<input type="password" autoComplete={loginMode==='reset'?'new-password':'current-password'} required minLength={loginMode==='reset'?8:undefined} maxLength={128} value={password} disabled={busy} onChange={e=>setPassword(e.target.value)} className="block w-full border rounded-lg p-3 mt-1"/></label>}
 {loginMode==='reset'&&sent&&<label className="block text-sm font-bold">Konfirmasi password baru<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmPassword} disabled={busy} onChange={e=>setConfirmPassword(e.target.value)} className="block w-full border rounded-lg p-3 mt-1"/></label>}
 {sent&&loginMode!=='password'&&<label className="block text-sm font-bold">Kode OTP<input required inputMode="numeric" autoComplete="one-time-code" value={otp} disabled={busy} onChange={e=>setOtp(e.target.value)} className="block w-full border rounded-lg p-3 mt-1"/></label>}
 {loginMode==='password'&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={remember} disabled={busy} onChange={e=>setRemember(e.target.checked)}/>Ingat saya (perangkat pribadi)</label>}
 <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0e5c4d] text-white p-3 font-bold disabled:opacity-50">{busy?'Mohon tunggu…':loginMode==='password'?'Masuk dengan password':!sent?'Kirim kode OTP':loginMode==='reset'?'Simpan password Neon':'Masuk dengan OTP'}</button>
 </form>
 <div className="space-y-2">{(['password','reset','otp'] as const).filter(mode=>mode!==loginMode).map(mode=><button key={mode} disabled={busy} type="button" onClick={()=>{setLoginMode(mode);setSent(false);setOtp('');setPassword('');setConfirmPassword('');setNotice('');setError('');}} className="block underline text-sm">{mode==='password'?'Masuk dengan password':mode==='reset'?'Buat / lupa password Neon':'Masuk dengan OTP'}</button>)}
 {sent&&<button type="button" disabled={busy} onClick={()=>{setSent(false);setOtp('');setPassword('');setConfirmPassword('');setNotice('');}} className="block underline text-sm">Ganti email / kirim kode baru</button>}</div>
 <button disabled={busy} onClick={()=>void load()} className="block underline text-sm">Lanjutkan sesi Neon</button><button disabled={busy} onClick={()=>void logout()} className="block underline text-sm">Keluar dari sesi Neon</button><a href={loginUrl} className="block underline text-sm">Kembali ke login utama</a><a href="https://zainnet-nota-recovery.onrender.com/?mode=academic" className="block underline text-sm">Alternatif pemeriksaan akun</a>
 </div></main></div>;
 if(active&&canOpenLocalRecovery(account,active))return <div className="min-h-screen bg-slate-100"><NavbarTopbar/><div className="sticky top-0 z-50 bg-slate-900 text-white flex flex-wrap gap-3 items-center justify-between p-3"><button onClick={closeLocal} className="rounded bg-white text-slate-900 px-3 py-2 font-bold">Kembali ke menu</button><span>{active==='art-7'&&link7Phase==='full'?'Neon — Link 7 lengkap • Admin • tanpa transaksi':iframeTool?'Neon • Iframe asli • Admin • tanpa transaksi ZAIN.NET':'Neon V4.11 • Admin lokal • tanpa transaksi'}</span>{active==='art-7'&&link7Phase==='full'&&<button type="button" className="text-xs underline" onClick={()=>{if(window.confirm('Beralih ke mode lokal lama? Formulir yang sedang diisi akan ditutup.'))void openFallback7();}}>Mode lokal cadangan</button>}<button onClick={()=>void logout()} className="underline">Keluar</button></div><Suspense fallback={<p className="p-5">Menyiapkan modul lokal...</p>}>{active==="art-6"?<Local6 recoveryLocalOnly verifyRecoveryAccess={verify} onBackToHome={()=>setActive(null)} onExportComplete={async()=>{await verify();return true;}}/>:active==="art-7"?(link7Phase==='checking'?<div role="status" aria-live="polite" className="max-w-md mx-auto mt-12 rounded-2xl bg-white p-6 shadow text-center space-y-3"><div className="mx-auto h-9 w-9 rounded-full border-4 border-emerald-100 border-t-emerald-700 animate-spin"/><h2 className="font-bold text-lg">Membuka Link 7</h2><p className="text-sm text-slate-600">Memverifikasi akun untuk mode lokal cadangan. Tidak ada saldo terpotong.</p><button type="button" onClick={closeLocal} className="underline text-sm">Batal dan kembali</button></div>:link7Phase==='full'?<Unified7 isAdmin neonDocumentAccess={{verify:verifyFullLink7,token:documentToken,adminIdentity:async()=>(await verifyFullLink7()).email}} onArticleComplete={async()=>{await verifyFullLink7();return true;}} onDownloadsConfirmed={closeLocal}/>:<><div role="alert" className="p-4 bg-amber-50 text-amber-900 text-sm">{error||"Engine Link 7 lengkap belum tersedia."}<button type="button" className="ml-3 underline" onClick={()=>void openLink7()}>Coba engine lengkap kembali</button></div>{link7Phase==='local'&&<Local7 verify={verify}/>}</>):iframeTool?<RecoveryIframe tool={iframeTool}/>:active==='split-3'?<LocalSplitter key={active} recoveryLocalOnly recoveryLink={3} onExportComplete={async()=>{if(openGeneration!==generation.current)throw Error('Sesi pemisah telah ditutup.');await verify();if(openGeneration!==generation.current)throw Error('Sesi pemisah telah ditutup.');}}/>:active==="num-2"?<Numbering2 initialTocMode="manual_sync" onCorrectionComplete={verifyExport}/>:active==="num-3"?<Numbering3 onCorrectionComplete={verifyExport}/>:active==="foto-1"?<LocalPhoto onExportComplete={verifyExport}/>:active==="gabung-1"?<LocalMerge onExportComplete={verifyExport}/>:active==="cover-3"?<LocalYasin recoveryDocumentOnly onExportComplete={verifyExport} masterToken={documentToken} assertLoadedMasterSession={assertLoadedYasinSession}/>:active==="nota-1"||active==="toga-1"?<section className="max-w-xl mx-auto p-5 bg-white rounded-xl mt-5"><h2 className="font-bold text-lg">{active==="nota-1"?"Nota Jilid":"Sewa Toga"}</h2><p className="my-3 text-sm">Layanan terpisah menggunakan akun dan database sendiri. Masuk kembali pada website layanan. Saldo akademik Neon tidak digunakan.</p><a className="inline-block rounded-lg bg-emerald-700 text-white p-3 font-bold" href={active==="nota-1"?"https://zainnet-nota-v8.pages.dev/":"https://sewatoga.pages.dev/"} target="_blank" rel="noopener noreferrer">Buka layanan resmi</a></section>:active==="label-103"?<LocalLabel recoveryManualOnly onExportComplete={async()=>{await verify();}}/>:null}</Suspense></div>;
 return <div className="min-h-screen bg-slate-100"><NavbarTopbar/><header className="charitize-navbar flex flex-wrap justify-between items-center gap-3 p-4"><strong className="text-white">ZAIN.NET • Dashboard cadangan</strong><button disabled={busy} onClick={()=>void logout()} className="rounded-lg bg-white text-slate-900 px-3 py-2 font-bold">Keluar</button></header><div className="max-w-6xl mx-auto px-4 pt-4"><section className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-slate-900 space-y-2"><p className="font-bold">Neon V4.11 — modul lokal admin, transaksi terkunci</p><p className="text-sm">{account.email} • Peran salinan: {({admin:'Admin',reseller:'Reseller',public:'Pengguna umum'})[account.account_role]}</p><p className="font-bold">{account.wallet_status==='MATCHED'?'Saldo salinan: Rp '+account.snapshot_balance.toLocaleString('id-ID'):'Saldo perlu rekonsiliasi'}</p><p className="text-xs">Snapshot: {account.captured_at?new Date(account.captured_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):'Tidak tersedia'} WIB. Bukan saldo yang dapat dibelanjakan. Pembelian, top up, refund, dan perubahan akun masih terkunci.</p>{account.account_role==='admin'&&<a className="block underline text-sm font-bold" href="https://zainnet-nota-recovery.onrender.com/">Buka Nota Jilid Cadangan</a>}{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}</section></div><main className="charitize-main max-w-6xl mx-auto px-4 py-6 space-y-6 w-full"><HeroSection onExploreModules={()=>document.getElementById('semua-modul')?.scrollIntoView({behavior:'smooth'})} totalToolsCount={categories.reduce((sum,c)=>sum+c.tools.length,0)} totalCategoriesCount={categories.length}/><section id="semua-modul" className="charitize-services space-y-4"><div className="charitize-section-heading"><span>LAYANAN ZAIN.NET</span><h2>Pilih layanan sesuai kebutuhan</h2><p>Artikel Link 6–7, Link 8 (iframe ZAIN.NET Sandbox), pemisah PDF Link 1–2 (iframe asli), Link 3 (internal), penomoran Link 2–3, foto, label, gabung file, Nota Jilid, Sewa Toga dan Cover Yasin tersedia bagi admin. Modul lainnya belum aktif.</p></div><div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">{categories.map(c=><CategorySection key={c.id} category={c} isOpen={open===c.id} onToggle={id=>setOpen(v=>v===id?null:id)} favorites={new Set()} getToolQuota={()=>0} onOpenTool={openLocal} recoveryOpeningId={openingIframe} recoveryCanOpen={tool=>canOpenLocalRecovery(account,tool.id)} onToggleFavorite={unavailable} onCheckoutRequest={unavailable} recoveryReadOnly/>)}</div></section></main></div>;
}
