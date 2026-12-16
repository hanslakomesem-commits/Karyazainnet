// Server-only provider router. Never promotes a snapshot to spendable balance.
const NEON_ACCOUNT_ENDPOINT='https://ep-jolly-cherry-bi78nhw7.apirest.c-5.ap-southeast-1.aws.neon.tech/zainnet_backup/rest/v1/rpc/academic_account_status';
export function selectDatabaseRoute({provider='supabase',operation='document',neonEnabled=false}={}){
 if(provider==='supabase')return {provider:'supabase',writeAuthority:'supabase'};
 if(provider!=='neon'||!neonEnabled||operation!=='document')return {provider:null,writeAuthority:null};
 return {provider:'neon',writeAuthority:null};
}
export async function authorizeNeonDocument(token,{env=process.env,request=fetch}={}){
 const route=selectDatabaseRoute({provider:'neon',neonEnabled:env.ZAIN_UNIFIED_NEON_DOCUMENTS==='1'});
 if(!route.provider)return false;
 if(typeof token!=='string'||token.length>8192||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))return false;
 // Explicit opt-in for particular Neon identities in addition to the DB's verified admin mapping.
 const permitted=new Set(String(env.ZAIN_UNIFIED_NEON_ADMIN_IDS||'').split(',').map(s=>s.trim()).filter(Boolean));
 if(!permitted.size)return false;
 try{
  const response=await request(NEON_ACCOUNT_ENDPOINT,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Profile':'nota_recovery','Content-Type':'application/json',Accept:'application/json'},body:'{}',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!response.ok)return false;
  const a=await response.json();
  // Identity is consumed only after the trusted Neon Data API verified the same JWT.
  const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
  return typeof claims.sub==='string'&&permitted.has(claims.sub)&&a?.account_role==='admin'&&a.transactions_enabled===false&&['MATCHED','REVIEW'].includes(a.wallet_status);
 }catch{return false;}
}
