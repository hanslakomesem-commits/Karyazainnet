import express from 'express';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createClient } from '@supabase/supabase-js';
import { authorizeNeonDocument } from '../unified/databaseRouter.mjs';

export const yasinMasterRouter=express.Router();
const ENDPOINT='https://br-holy-night-bivwedsq.storage.c-5.ap-southeast-1.aws.neon.tech';
const BUCKET='zain-yasin-masters';
const KEY='ZAINNET_Master_Yasin_31.zip';
const MAX=65*1024*1024;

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
  const object=await client.send(new GetObjectCommand({Bucket:BUCKET,Key:KEY}),{abortSignal:AbortSignal.timeout(120000)});
  const size=object.ContentLength;
  if(!size||size>MAX||!(object.Body instanceof Readable)){if(object.Body instanceof Readable)object.Body.destroy();res.status(502).json({error:'Master tidak valid.'});return;}
  res.set({'Content-Type':'application/zip','Content-Length':String(size),'X-Content-Type-Options':'nosniff'});
  await pipeline(object.Body,res);
 }catch{
  if(!res.headersSent&&!res.destroyed)res.status(503).json({error:'Master belum dapat dibaca dari Neon Storage.'});
  else if(!res.destroyed)res.destroy();
 }finally{client.destroy();}
});
