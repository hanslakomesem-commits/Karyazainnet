// Isolated emergency authentication. Never create a Supabase session or persist tokens.
const AUTH='https://ep-jolly-cherry-bi78nhw7.neonauth.c-5.ap-southeast-1.aws.neon.tech/zainnet_backup/auth';
const DATA='https://ep-jolly-cherry-bi78nhw7.apirest.c-5.ap-southeast-1.aws.neon.tech/zainnet_backup/rest/v1';
export function parseAccount(v){
 if(!v||!['admin','reseller','public'].includes(v.account_role)||!['MATCHED','REVIEW'].includes(v.wallet_status)||v.transactions_enabled!==false||
 !(v.wallet_status==='MATCHED'?Number.isSafeInteger(v.snapshot_balance)&&v.snapshot_balance>=0:v.snapshot_balance===null))throw Error('Status cadangan tidak valid.');
 return {account_role:v.account_role,wallet_status:v.wallet_status,snapshot_balance:v.snapshot_balance,captured_at:typeof v.captured_at==='string'?v.captured_at:null,transactions_enabled:false};
}
export function createNeonRecovery(request=fetch){
 const auth=async(path,body)=>{
  const res=await request(AUTH+path,{method:body===undefined?'GET':'POST',credentials:'include',cache:'no-store',redirect:'error',headers:body===undefined?{Accept:'application/json'}:{Accept:'application/json','Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error('Neon Auth tidak tersedia atau sesi ditolak. HTTP '+res.status);
  return res.json();
 };
 const account=async(expectedEmail)=>{
  const session=await auth('/get-session');
  if(!session?.user?.email||session.user.emailVerified!==true)throw Error('Sesi Neon belum terverifikasi.');
  const email=String(session.user.email).trim().toLowerCase();
  if(expectedEmail&&email!==expectedEmail.trim().toLowerCase())throw Error('Email sesi berbeda. Keluar terlebih dahulu.');
  const jwt=(await auth('/token'))?.token;
  if(typeof jwt!=='string'||jwt.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(jwt))throw Error('Token Neon tidak tersedia.');
  const res=await request(DATA+'/rpc/academic_account_status',{method:'POST',headers:{Authorization:'Bearer '+jwt,'Content-Profile':'nota_recovery','Content-Type':'application/json',Accept:'application/json'},body:'{}',credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error('Akun belum terverifikasi pada database cadangan.');
  return {...parseAccount(await res.json()),email};
 };
 return {
  sendOtp:email=>auth('/email-otp/send-verification-otp',{email:email.trim().toLowerCase(),type:'sign-in'}),
  verifyOtp:async(email,otp)=>{try{await auth('/sign-in/email-otp',{email:email.trim().toLowerCase(),otp});}catch{/* A browser response can fail after the server creates a session. Never repeat OTP automatically. */}return account(email);},
  account,signOut:()=>auth('/sign-out',{})
 };
}
