import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import App from './journalConverter/App';
import {installTestFetch,setTestToken} from './testAccess';
import './index.css';
installTestFetch();
function Root(){
 const [value,setValue]=useState(''),[ready,setReady]=useState(false),[info,setInfo]=useState(''),[busy,setBusy]=useState(false),[runtime,setRuntime]=useState<any>(null);
 async function unlock(){
  setBusy(true);setInfo('');setTestToken(value);
  try{const res=await fetch('/api/test/runtime');const data=await res.json();if(!res.ok)throw Error(data.error||'Token salah.');setRuntime(data);setReady(true);setValue('');}
  catch(e:any){setTestToken('');setInfo(e.message||'Koneksi gagal.');}finally{setBusy(false);}
 }
 async function probe(){
  setBusy(true);try{const res=await fetch('/api/test/gemini',{method:'POST'});const data=await res.json();setInfo(JSON.stringify(data,null,2));}catch(e:any){setInfo(e.message);}finally{setBusy(false);}
 }
 return <><div className="bg-slate-950 text-white px-4 py-3 text-sm"><strong>ZAIN.NET — Menu 1 Link 7 | AI Studio Test Privat</strong><p className="text-slate-300">Tidak terhubung dengan saldo, pelanggan, atau server produksi.</p>
 {!ready?<div className="flex flex-wrap gap-2 mt-2"><input type="password" autoComplete="off" value={value} onChange={e=>setValue(e.target.value)} placeholder="LINK7_TEST_TOKEN (bukan API key)" className="rounded bg-white text-slate-900 px-3 py-2 w-72"/><button disabled={busy||!value} onClick={unlock} className="bg-blue-600 px-3 py-2 rounded">Buka aplikasi</button></div>:<div className="flex flex-wrap items-center gap-2 mt-2"><span>Gemini: {runtime?.geminiConfigured?'Key terpasang':'Key belum diatur'} · LibreOffice: {runtime?.libreOffice?'Tersedia':'Tidak terdeteksi'} · Poppler: {runtime?.poppler?'Tersedia':'Tidak terdeteksi'}</span><button onClick={probe} disabled={busy} className="bg-blue-600 px-3 py-2 rounded">Tes Gemini: OK</button></div>}
 {info&&<pre className="whitespace-pre-wrap break-words mt-2">{info}</pre>}</div>{ready?<App/>:<div className="p-8 text-slate-700">Atur Secrets server GEMINI_API_KEY dan LINK7_TEST_TOKEN sebelum pengujian.</div>}</>;
}
createRoot(document.getElementById('root')!).render(<Root/>);
