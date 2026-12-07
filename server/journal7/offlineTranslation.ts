import {tryAcquire} from './resourceGate';
import {spawn} from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

let busy=false;
export const offlineTranslationInstalled=()=>{
 const root=process.env.ZAIN_TRANSLATE_MODEL||'/opt/zain-translate/model-id-en';
 return fs.existsSync(process.env.ZAIN_TRANSLATE_PYTHON||'/opt/zain-translate/venv/bin/python')&&
 fs.existsSync(path.join(root,'model','model.bin'))&&
 fs.existsSync(path.join(root,'.smoke-ok'))&&
 ['sentencepiece.model','bpe.model'].some(name=>fs.existsSync(path.join(root,name)));
};
export async function translateOffline(abstractId:string,keywordsId:string[]):Promise<{abstractEn:string;keywordsEn:string[]}>{
 if(!offlineTranslationInstalled())throw Error('Model penerjemah lokal belum terpasang.');
 if(busy)throw Object.assign(Error('Penerjemah lokal sedang memproses artikel lain.'),{status:503});
 const release=tryAcquire();if(!release)throw Object.assign(Error('Layanan dokumen sedang sibuk; penerjemahan ditunda.'),{status:503});
 busy=true;
 try{
  return await new Promise((resolve,reject)=>{
   const python=process.env.ZAIN_TRANSLATE_PYTHON||'/opt/zain-translate/venv/bin/python';
   const child=spawn(python,[path.resolve('server/journal7/translate_offline.py')],{stdio:['pipe','pipe','pipe'],env:{...process.env,OMP_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1',MKL_NUM_THREADS:'1',PYTHONUNBUFFERED:'1'}});
   let output='',failed=false;
   const timer=setTimeout(()=>{failed=true;child.kill('SIGKILL');},65000);
   child.stdout.setEncoding('utf8');
   child.stdout.on('data',chunk=>{output+=chunk;if(output.length>100000){failed=true;child.kill('SIGKILL');}});
   // Consume stderr, never log source text.
   child.stderr.resume();
   child.stdin.on('error',()=>{failed=true;child.kill('SIGKILL');});
   child.on('error',()=>{clearTimeout(timer);reject(Error('Penerjemah lokal tidak dapat dijalankan.'));});
   child.on('close',code=>{
    clearTimeout(timer);
    if(failed||code!==0)return reject(Error('Penerjemah lokal gagal atau melewati batas waktu.'));
    try{
     const data=JSON.parse(output);
     if(typeof data.abstractEn!=='string'||!data.abstractEn.trim()||!Array.isArray(data.keywordsEn)||data.keywordsEn.length!==keywordsId.length||data.keywordsEn.some((x:unknown)=>typeof x!=='string'||!x.trim()))throw Error('Hasil tidak lengkap.');
     resolve(data);
    }catch{reject(Error('Penerjemah lokal mengembalikan hasil tidak valid.'));}
   });
   child.stdin.end(JSON.stringify({abstractId,keywordsId}));
  });
 }finally{busy=false;release();}
}
