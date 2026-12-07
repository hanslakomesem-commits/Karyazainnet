// Bounded recovery. Only retry temporary conversion/packing failures, never entitlement or data validation.
export function isRecoverableZipError(error:unknown):boolean{
 const e=error as {status?:number;name?:string;message?:string;zipPacking?:boolean}|null;
 const message=String(e?.message||error||'');
 if([400,401,402,403,404,413,422].includes(e?.status||0)||/saldo|transaksi|kuota pelanggan|sesi akun|proses telah ditutup|artikel berubah|footnote|catatan kaki|referensi|abstrak|nama mahasiswa|NIM|Word .docx asli|master jurnal|belum dipublikasikan|pemeriksaan sumber/i.test(message))return false;
 return e?.zipPacking===true||[408,429,500,502,503,504].includes(e?.status||0)||e?.name==='AbortError'||/failed to fetch|networkerror|fetch failed|timeout|melebihi 3 menit|konversi.*gagal|server tidak mengembalikan berkas PDF|libreoffice.*sibuk/i.test(message);
}
export async function recoverZip<T>(attempt:(index:number)=>Promise<T>, beforeRetry:(error:unknown,index:number)=>Promise<void>,maxRetries=2):Promise<T>{
 for(let index=0;;index++){
  try{return await attempt(index);}
  catch(error){if(index>=maxRetries||!isRecoverableZipError(error))throw error;await beforeRetry(error,index+1);}
 }
}

// Wait only for a transient backend failure; keep the completed article and blobs in the current session.
export async function waitForBackendRecovery(check:()=>Promise<boolean>,sleep:(ms:number)=>Promise<void>,timeoutMs=90000,now=()=>Date.now()):Promise<void>{
 const deadline=now()+timeoutMs;let delay=1500;
 while(now()<deadline){
  try{if(await check())return;}catch{}
  await sleep(Math.min(delay,Math.max(0,deadline-now())));delay=Math.min(5000,delay*2);
 }
 throw Error('Server belum siap kembali. Artikel dan berkas yang sudah selesai tetap tersedia pada sesi ini.');
}
