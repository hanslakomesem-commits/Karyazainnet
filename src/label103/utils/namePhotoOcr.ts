export async function readNamesFromPhoto(imageBase64:string,mimeType:string):Promise<{names:string[];local:boolean}>{
 try{
  const response=await fetch('/api/extract-from-image',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({imageBase64,mimeType}),signal:AbortSignal.timeout(30000)});
  if([401,403].includes(response.status))throw Object.assign(Error('Akses pemindaian ditolak.'),{auth:true});
  const data=await response.json();
  if(!response.ok||!data.success||!Array.isArray(data.names)||!data.names.length||data.names.some((n:unknown)=>typeof n!=='string'))throw Error('Gemini belum menghasilkan nama.');
  return {names:data.names,local:false};
 }catch(error){if((error as any)?.auth)throw error;}
 const {createWorker}=await import('tesseract.js');
 let worker:Awaited<ReturnType<typeof createWorker>>|undefined;
 let cancelled=false;let timer:ReturnType<typeof setTimeout>|undefined;
 const job=(async()=>{
  const w=await createWorker(['ind','eng'],1);
  if(cancelled){await w.terminate();throw Error('OCR lokal melewati batas waktu.');}
  worker=w;
  const result=await w.recognize(imageBase64);
  if(Number(result.data.confidence)<60)throw Error('Tulisan tangan belum cukup jelas pada OCR lokal. Masukkan nama secara manual.');
  const names=result.data.text.split(/\r?\n/).map(l=>l.replace(/^\s*(?:\(?\d+[.)]|[-•*])\s*/,'').trim()).filter(l=>/\p{L}/u.test(l)&&l.length>=2&&!/^(?:daftar (?:tamu|undangan)|no\.?|nama|alamat)$/i.test(l));
  if(!names.length)throw Error('OCR lokal belum menemukan nama. Masukkan secara manual.');
  return {names,local:true};
 })();
 try{return await Promise.race([job,new Promise<never>((_,reject)=>{timer=setTimeout(()=>{cancelled=true;reject(Error('OCR lokal melewati batas waktu.'));},90000);})]);}
 finally{clearTimeout(timer);if(worker)await worker.terminate().catch(()=>{});}
}
