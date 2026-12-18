// Isolated emergency authentication. Never create a Supabase session or persist tokens.
const AUTH='https://ep-jolly-cherry-bi78nhw7.neonauth.c-5.ap-southeast-1.aws.neon.tech/zainnet_backup/auth';
const DATA='https://ep-jolly-cherry-bi78nhw7.apirest.c-5.ap-southeast-1.aws.neon.tech/zainnet_backup/rest/v1';
export function parseAccount(v){
 if(!v||!['admin','reseller','public'].includes(v.account_role)||!['MATCHED','REVIEW'].includes(v.wallet_status)||v.transactions_enabled!==false||
 !(v.wallet_status==='MATCHED'?Number.isSafeInteger(v.snapshot_balance)&&v.snapshot_balance>=0:v.snapshot_balance===null))throw Error('Status cadangan tidak valid.');
 return {account_role:v.account_role,wallet_status:v.wallet_status,snapshot_balance:v.snapshot_balance,captured_at:typeof v.captured_at==='string'?v.captured_at:null,transactions_enabled:false};
}
class RecoveryError extends Error {
 constructor(message,status=0,retry=false){super(message);this.status=status;this.retry=retry;}
}
const transient=status=>status===408||status===425||status===429||status>=500;
// Diagnostic metadata only; never display the JWT, identity, email or raw server error.
// The Data API remains the sole authority and any refusal is still fail-closed.
export function describeNeonDenial(jwt,body,userId){
 let role='tidak diketahui',subject='tidak diketahui';
 try{
  const payload=JSON.parse(atob(jwt.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
  role=payload.role==='authenticated'?'authenticated':payload.role==='user'?'user':payload.role===undefined?'kosong':'lainnya';
  subject=typeof userId==='string'&&typeof payload.sub==='string'?(payload.sub===userId?'sesuai':'berbeda'):'tidak diketahui';
 }catch{}
 const code=typeof body?.code==='string'&&/^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(body.code)?body.code:'tanpa kode';
 const m=typeof body?.message==='string'?body.message:'';
 const detail=m.includes('ACCOUNT_NOT_VERIFIED')?'pemetaan identitas':/permission denied for schema/i.test(m)?'izin skema':/permission denied for function/i.test(m)?'izin fungsi':/permission denied to set role|role .* does not exist/i.test(m)?'izin role':/permission denied/i.test(m)?'izin database':'lainnya';
 return 'Diagnostik: '+code+' / '+detail+' / role '+role+' / identitas '+subject+'.';
}
export function createNeonRecovery(request=fetch,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const call=async(url,options)=>{
  try{return await request(url,options);}
  catch{throw new RecoveryError('Koneksi Neon terputus atau izin domain ditolak. Periksa jaringan.',0,true);}
 };

 const auth=async(path,body)=>{
  const res=await call(AUTH+path,{method:body===undefined?'GET':'POST',credentials:'include',cache:'no-store',redirect:'error',headers:body===undefined?{Accept:'application/json'}:{Accept:'application/json','Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw new RecoveryError('Neon Auth: '+(res.status===401||res.status===403?'Sesi ditolak; masuk ulang jika diperlukan.':'Layanan belum tersedia.')+' (HTTP '+res.status+')',res.status,transient(res.status));
  return res.json();
 };
 const readAccount=async(expectedEmail,withToken=false)=>{
  const session=await auth('/get-session');
  if(!session?.user?.email||session.user.emailVerified!==true)throw Error('Sesi Neon belum terverifikasi. Silakan masuk dengan email dan password.');
  const email=String(session.user.email).trim().toLowerCase();
  if(expectedEmail&&email!==expectedEmail.trim().toLowerCase())throw Error('Email sesi berbeda. Keluar terlebih dahulu.');
  const jwt=(await auth('/token'))?.token;
  if(typeof jwt!=='string'||jwt.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(jwt))throw Error('Token Neon tidak tersedia.');
  const res=await call(DATA+'/rpc/academic_account_status',{method:'POST',headers:{Authorization:'Bearer '+jwt,'Content-Profile':'nota_recovery','Content-Type':'application/json',Accept:'application/json'},body:'{}',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!res.ok){
   const status=res.status;
   if(status===403){const details=await res.json().catch(()=>null);throw new RecoveryError('Akses akun ditolak oleh database Neon (HTTP 403). Hubungi admin. '+describeNeonDenial(jwt,details,session.user.id),status,false);}
   if(status===401)throw new RecoveryError('Token Neon ditolak (HTTP 401). Jika tetap gagal, lanjutkan sesi atau masuk kembali.',status,true);
   if(transient(status))throw new RecoveryError('Database Neon sementara belum merespons (HTTP '+status+'). Coba lagi tanpa mengunggah ulang.',status,true);
   throw new RecoveryError('Verifikasi database Neon gagal (HTTP '+status+'). Hubungi admin.',status,false);
  }
  const account={...parseAccount(await res.json()),email};
  if(withToken){if(account.account_role!=='admin')throw Error('Akses dokumen khusus admin cadangan.');return {account,token:jwt};}
  return account;
 };
 const account=async(expectedEmail)=>{
  for(let attempt=0;attempt<2;attempt++){
   try{return await readAccount(expectedEmail);}
   catch(e){if(!e?.retry||attempt===1)throw e;await delay(750);}
  }
 };
 return {
  signInPassword:async(email,password,rememberMe=true)=>{
   const normalized=email.trim().toLowerCase();
   if(!normalized||typeof password!=='string'||!password)throw Error('Masukkan email dan password Neon.');
   try{await auth('/sign-in/email',{email:normalized,password,rememberMe:rememberMe===true});}
   catch(e){if(e.status===401||e.status===403||e.status===400)throw Error('Email atau password Neon tidak dapat diverifikasi. Buat/reset password atau gunakan OTP.');throw e;}
   return account(normalized);
  },
  sendPasswordReset:async email=>{
   const normalized=email.trim().toLowerCase();
   if(!normalized)throw Error('Masukkan email akun.');
   try{return await auth('/email-otp/request-password-reset',{email:normalized});}
   catch(e){if(e.status!==404&&e.status!==405)throw e;return auth('/forget-password/email-otp',{email:normalized});}
  },
  resetPassword:async(email,otp,password)=>{
   const normalized=email.trim().toLowerCase();
   if(!normalized||!otp.trim()||typeof password!=='string'||password.length<8||password.length>128)throw Error('Masukkan email, kode OTP, dan password 8–128 karakter.');
   try{return await auth('/email-otp/reset-password',{email:normalized,otp:otp.trim(),password});}
   catch(e){if(e.status===400||e.status===401||e.status===403)throw Error('Kode OTP atau password baru tidak dapat diverifikasi. Gunakan kode terbaru.');throw e;}
  },
  sendOtp:email=>auth('/email-otp/send-verification-otp',{email:email.trim().toLowerCase(),type:'sign-in'}),
  verifyOtp:async(email,otp)=>{try{await auth('/sign-in/email-otp',{email:email.trim().toLowerCase(),otp});}catch{/* A browser response can fail after the server creates a session. Never repeat OTP automatically. */}return account(email);},
  account,documentCredential:async expectedEmail=>readAccount(expectedEmail,true),signOut:()=>auth('/sign-out',{})
 };
}
