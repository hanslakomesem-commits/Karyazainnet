import express from 'express';
import { S3Client, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { createHash } from 'node:crypto';
import { readZipDirectory, readZipEntry } from './zipRange';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createClient } from '@supabase/supabase-js';
import { authorizeNeonDocument } from '../unified/databaseRouter.mjs';

export const yasinMasterRouter=express.Router();
const ENDPOINT='https://br-holy-night-bivwedsq.storage.c-5.ap-southeast-1.aws.neon.tech';
const BUCKET='zain-yasin-masters';
const KEY='ZAINNET_Master_Yasin_31.zip';
const PRINT_KEY='ZAINNET_Master_Yasin_31_Cetak_V2.zip';
const MAX=65*1024*1024;
// ZIP and extracted PDF are separate sizes: production master.pdf is 80,797,641 bytes.
const MAX_EXPANDED_PDF=128*1024*1024;

export async function authorizeMaster(req:express.Request):Promise<boolean>{
 const token=(req.get('Authorization')||'').match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token||token.length>8192)return false;
 const provider=req.get('X-Zain-Auth-Provider');
 if(provider==='neon')return authorizeNeonDocument(token);
 if(provider!=='supabase')return false;
 const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
 const key=process.env.SUPABASE_ANON_KEY||process.env.VITE_SUPABASE_ANON_KEY;
 if(!url||!key)return false;
 try{
  const sb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await sb.auth.getUser(token);
  return !error&&data.user?.app_metadata?.academic_role==='admin';
 }catch{return false;}
}

yasinMasterRouter.get('/master31',async(req,res)=>{
 res.set('Cache-Control','private, no-store');
 if(!await authorizeMaster(req)){res.status(403).json({error:'Akses master khusus admin terverifikasi.'});return;}
 const accessKeyId=process.env.YASIN_NEON_STORAGE_ACCESS_KEY_ID;
 const secretAccessKey=process.env.YASIN_NEON_STORAGE_SECRET_ACCESS_KEY;
 if(!accessKeyId||!secretAccessKey){res.status(503).json({error:'Penyimpanan master belum dikonfigurasi.'});return;}
 const client=new S3Client({endpoint:ENDPOINT,region:'ap-southeast-1',forcePathStyle:true,credentials:{accessKeyId,secretAccessKey},maxAttempts:2});
 try{
  // Prefer the pre-rendered print pack; retain the original archive as fallback.
  const request=(key:string)=>client.send(new GetObjectCommand({Bucket:BUCKET,Key:key}),{abortSignal:AbortSignal.timeout(120000)});
  let object;
  try{if(req.query.collection==='extra')object=await request('ZAINNET_Yasin_Tambahan_32-52_DRAFT.zip');else object=await request(PRINT_KEY);}catch(error){
   if(req.query.collection==='extra'){res.status(404).json({error:'Master tambahan belum tersedia.'});return;}
   const e=error as {name?:string;$metadata?:{httpStatusCode?:number}};
   if(e.name!=='NoSuchKey'&&e.$metadata?.httpStatusCode!==404)throw error;
   object=await request(KEY);
  }
  const size=object.ContentLength;
  if(!size||size>MAX||!(object.Body instanceof Readable)){if(object.Body instanceof Readable)object.Body.destroy();res.status(502).json({error:'Master tidak valid.'});return;}
  res.set({'Content-Type':'application/zip','Content-Length':String(size),'X-Content-Type-Options':'nosniff'});
  await pipeline(object.Body,res);
 }catch{
  if(!res.headersSent&&!res.destroyed)res.status(503).json({error:'Master belum dapat dibaca dari Neon Storage.'});
  else if(!res.destroyed)res.destroy();
 }finally{client.destroy();}
});


const EXTRA_KEY='ZAINNET_Yasin_Tambahan_32-52_DRAFT.zip';
function privateStorage(){
 const accessKeyId=process.env.YASIN_NEON_STORAGE_ACCESS_KEY_ID,secretAccessKey=process.env.YASIN_NEON_STORAGE_SECRET_ACCESS_KEY;
 if(!accessKeyId||!secretAccessKey)throw Error('Storage belum dikonfigurasi.');
 return new S3Client({endpoint:ENDPOINT,region:'ap-southeast-1',forcePathStyle:true,credentials:{accessKeyId,secretAccessKey},maxAttempts:2});
}
async function openRangePack(client:S3Client,key:string,signal:AbortSignal){
 const params={Bucket:BUCKET,Key:key};
 const head=await client.send(new HeadObjectCommand(params),{abortSignal:signal});
 const size=head.ContentLength,etag=head.ETag;
 if(!size||size>MAX||!etag)throw Error('Master tidak valid.');
 const revision=createHash('sha256').update(key+':'+size+':'+etag).digest('hex');
 const read=async(start:number,end:number)=>{
  if(start<0||end<start||end>=size)throw Error('Range tidak valid.');
  const data=await client.send(new GetObjectCommand({...params,Range:`bytes=${start}-${end}`}),{abortSignal:signal});
  if(!data.Body||data.ContentRange!==`bytes ${start}-${end}/${size}`||data.ContentLength!==end-start+1||data.ETag!==etag){
   if(data.Body instanceof Readable)data.Body.destroy();
   throw Error('Storage tidak mengembalikan range yang diharapkan.');
  }
  const bytes=Buffer.from(await data.Body.transformToByteArray());
  if(bytes.length!==end-start+1)throw Error('Range terpotong.');
  return bytes;
 };
 const directory=await readZipDirectory(size,read);
 return {revision,entry:(name:string,limit:number)=>readZipEntry(directory,name,limit,read)};
}
function requestLifetime(res:express.Response){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),180000);
 const close=()=>controller.abort();
 res.once('close',close);
 return {signal:controller.signal,finish:()=>{clearTimeout(timer);res.off('close',close);}};
}
yasinMasterRouter.get('/master31/catalog',async(req,res)=>{
 res.set('Cache-Control','private, no-store');
 if(!await authorizeMaster(req)){res.status(403).json({error:'Akses master khusus admin terverifikasi.'});return;}
 const life=requestLifetime(res);let client:S3Client|undefined;
 try{
  client=privateStorage();
  const extra=req.query.collection==='extra',pack=await openRangePack(client,extra?EXTRA_KEY:PRINT_KEY,life.signal);
  const manifest=JSON.parse((await pack.entry('manifest.json',512*1024)).toString('utf8'));
  if(manifest.version!==(extra?'ZAINNET_YASIN_EXTRA_V1':'ZAINNET_YASIN31_V2')||!Array.isArray(manifest.templates)||manifest.templates.length!==(extra?21:31)||manifest.templates.some((t:{page:number},i:number)=>t.page!==i+(extra?32:1)))throw Error('Manifest tidak valid.');
  res.set({'Content-Type':'application/x-ndjson; charset=utf-8','X-Content-Type-Options':'nosniff','X-Accel-Buffering':'no'});
  const write=(record:unknown)=>{if(!life.signal.aborted&&!res.destroyed)res.write(JSON.stringify(record)+'\n');};
  write({type:'manifest',manifest,revision:pack.revision});
  for(const t of manifest.templates){
   if(life.signal.aborted||res.destroyed)break;
   const thumb=await pack.entry('thumbs/'+String(t.page).padStart(2,'0')+'.jpg',1024*1024);
   write({type:'thumb',page:t.page,data:thumb.toString('base64')});
  }
  if(!res.destroyed&&!life.signal.aborted){write({type:'done'});res.end();}
  else if(!res.destroyed)res.destroy();
 }catch(e){
  console.warn('[Yasin catalog]',e instanceof Error?e.message:'Unknown catalog error');
  if(!res.destroyed){if(!res.headersSent)res.status(503).json({error:'Katalog cepat belum tersedia.'});else res.end(JSON.stringify({type:'error'})+'\n');}
 }finally{life.finish();client?.destroy();}
});
yasinMasterRouter.get('/master31/print/:page',async(req,res)=>{
 res.set('Cache-Control','private, no-store');
 if(!await authorizeMaster(req)){res.status(403).json({error:'Akses master khusus admin terverifikasi.'});return;}
 const page=Number(req.params.page),revision=req.query.revision;
 if(!Number.isInteger(page)||page<1||page>52||typeof revision!=='string'||!/^[a-f0-9]{64}$/.test(revision)){res.status(400).json({error:'Desain atau versi tidak valid.'});return;}
 const life=requestLifetime(res);let client:S3Client|undefined;
 try{
  client=privateStorage();
  const pack=await openRangePack(client,page>=32?EXTRA_KEY:PRINT_KEY,life.signal);
  if(revision!==pack.revision){res.status(409).json({error:'Master diperbarui. Muat ulang desain.'});return;}
  const image=await pack.entry('print/'+String(page).padStart(2,'0')+'.jpg',8*1024*1024);
  if(!res.destroyed)res.set({'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff'}).send(image);
 }catch(e){
  console.warn('[Yasin print]',e instanceof Error?e.message:'Unknown print error');
  if(!res.headersSent&&!res.destroyed)res.status(503).json({error:'Master cetak belum dapat dibaca. Coba kembali.'});
 }finally{life.finish();client?.destroy();}
});

// Render only the trusted, fixed storage master; no client-supplied PDFs or photos.
let printBusy=false;
let cachedPDF:Buffer|undefined;
yasinMasterRouter.get('/master31/render/:page',async(req,res)=>{
 res.set('Cache-Control','private, no-store');
 if(!await authorizeMaster(req)){res.status(403).json({error:'Akses master khusus admin terverifikasi.'});return;}
 const page=Number(req.params.page);
 if(!Number.isInteger(page)||page<1||page>31){res.status(400).json({error:'Nomor desain tidak valid.'});return;}
 if(printBusy){res.status(429).json({error:'Renderer sedang digunakan. Coba kembali.'});return;}
 const accessKeyId=process.env.YASIN_NEON_STORAGE_ACCESS_KEY_ID,secretAccessKey=process.env.YASIN_NEON_STORAGE_SECRET_ACCESS_KEY;
 if(!accessKeyId||!secretAccessKey){res.status(503).json({error:'Storage belum dikonfigurasi.'});return;}
 printBusy=true;
 let dir:string|undefined;
 let client:S3Client|undefined;
 try{
  const [{mkdtemp,writeFile,readFile,rm},{tmpdir},{join},{execFile},{promisify},{default:JSZip}]=await Promise.all([import('node:fs/promises'),import('node:os'),import('node:path'),import('node:child_process'),import('node:util'),import('jszip')]);
  if(!cachedPDF){
   client=new S3Client({endpoint:ENDPOINT,region:'ap-southeast-1',forcePathStyle:true,credentials:{accessKeyId,secretAccessKey},maxAttempts:2});
   const object=await client.send(new GetObjectCommand({Bucket:BUCKET,Key:KEY}),{abortSignal:AbortSignal.timeout(45000)});
   if(!object.ContentLength||object.ContentLength>MAX||!object.Body)throw Error('Master tidak valid.');
   const zip=await JSZip.loadAsync(await object.Body.transformToByteArray());
   const pdf=zip.file('master.pdf');if(!pdf)throw Error('PDF master tidak ditemukan.');
   const bytes=await pdf.async('nodebuffer');if(bytes.length>MAX_EXPANDED_PDF)throw Error('PDF hasil ekstraksi melebihi 128 MiB.');
   cachedPDF=bytes;
  }
  dir=await mkdtemp(join(tmpdir(),'yasin-render-'));
  const input=join(dir,'master.pdf'),output=join(dir,'page');
  await writeFile(input,cachedPDF);
  await promisify(execFile)('pdftoppm',['-f',String(page),'-l',String(page),'-r','300','-png','-singlefile',input,output],{timeout:30000,maxBuffer:1024*1024});
  const png=await readFile(output+'.png');
  if(png.length>20*1024*1024)throw Error('Gambar terlalu besar.');
  if(!res.destroyed)res.set({'Content-Type':'image/png','X-Content-Type-Options':'nosniff'}).send(png);
 }catch(error){
  console.warn('[Yasin render]', {page,message:error instanceof Error?error.message.slice(0,250):'Unknown render error'});
  if(!res.headersSent&&!res.destroyed)res.status(503).json({error:'Render 300 DPI gagal. Silakan coba kembali.',code:'YASIN_RENDER_FAILED'});
 }finally{
  client?.destroy();
  if(dir){const {rm}=await import('node:fs/promises');await rm(dir,{recursive:true,force:true}).catch(()=>{});}
  printBusy=false;
 }
});
