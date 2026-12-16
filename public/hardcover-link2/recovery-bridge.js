// Static cover editor can ask its verified parent for OCR and export checks.
// The Neon JWT stays in the React parent, not in the frame, URL or storage.
export const recoveryCoverMode=typeof location!=='undefined'&&new URLSearchParams(location.search).get('recovery')==='neon';
export function requestRecoveryCover(operation,payload={}){
 if(!recoveryCoverMode)return Promise.reject(Error('Mode cover cadangan tidak aktif.'));
 if(window.parent===window)return Promise.reject(Error('Buka cover dari dashboard Neon.'));
 const id=crypto.randomUUID();
 return new Promise((resolve,reject)=>{
  const cleanup=()=>{clearTimeout(timer);window.removeEventListener('message',receive);};
  const receive=e=>{
   if(e.origin!==location.origin||e.source!==window.parent||e.data?.type!=='zain-cover-result'||e.data.id!==id)return;
   cleanup();if(e.data.ok)resolve(e.data.value);else reject(Error(e.data.error||'Verifikasi cover gagal.'));
  };
  const timer=setTimeout(()=>{cleanup();reject(Error('Verifikasi cover melewati batas waktu.'));},120000);
  window.addEventListener('message',receive);
  window.parent.postMessage({type:'zain-cover-request',id,operation,payload},location.origin);
 });
}
export async function verifyCoverExport(){
 if(recoveryCoverMode)await requestRecoveryCover('export');
}
