import './utils/polyfills';
import {createRoot} from 'react-dom/client';
import {configureStorageClient} from './storage/client';
import type {SupabaseClient} from '@supabase/supabase-js';
import './index.css';
import Link7 from './journalConverter/App';

const root=createRoot(document.getElementById('root')!);
const boot=async()=>{
  const response=await fetch('/api/link7-test/session',{cache:'no-store'});
  if(!response.ok)throw Error('Jalankan npm run dev untuk server uji Link 7.');
  const {token}=await response.json();
  const user={id:'link7-test-admin',app_metadata:{academic_role:'admin'}};
  // Isolated test adapter: no network calls to Supabase and no customer balance.
  configureStorageClient({
    auth:{getSession:async()=>({data:{session:{access_token:token}},error:null}),getUser:async()=>({data:{user},error:null})},
    rpc:async(name:string)=>name==='academic_is_admin'?{data:true,error:null}:{data:null,error:{message:'RPC produksi tidak tersedia dalam sandbox uji'}}
  } as unknown as SupabaseClient);
  root.render(<><div style={{background:'#fef3c7',color:'#78350f',padding:10,textAlign:'center',fontWeight:700}}>ZAIN.NET Link 7 — UJI LOKAL (tanpa saldo / database pelanggan)</div><Link7 isAdmin={true}/></>);
};
void boot().catch(e=>root.render(<p>{String(e.message||e)}</p>));
