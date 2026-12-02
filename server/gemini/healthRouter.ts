import express from 'express';
import {createClient} from '@supabase/supabase-js';
import {getGeminiHealth,probeGeminiHealth} from './keyManager.mjs';
import {checkNetwork} from './connectionDiagnostic.mjs';
import {inspectOutbound} from './outboundInspector.mjs';

export const geminiHealthRouter=express.Router();
geminiHealthRouter.use(async(req,res,next)=>{
 res.setHeader('Cache-Control','no-store, private');
 const token=(req.get('Authorization')||'').match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return res.status(401).json({error:'Login admin diperlukan.'});
 const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
 const anon=process.env.SUPABASE_ANON_KEY||process.env.VITE_SUPABASE_ANON_KEY;
 if(!url||!anon)return res.status(503).json({error:'Autentikasi server belum dikonfigurasi.'});
 try{
  const client=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await client.auth.getUser(token);
  if(error||!data.user)return res.status(401).json({error:'Sesi admin tidak valid. Login kembali.'});
  if(data.user.app_metadata?.academic_role!=='admin')return res.status(403).json({error:'Health Check hanya untuk admin ZAIN.NET.'});
  next();
 }catch{return res.status(503).json({error:'Verifikasi sesi admin belum tersedia.'});}
});
geminiHealthRouter.get('/status',(_req,res)=>res.json(getGeminiHealth()));
geminiHealthRouter.post('/probe/:slot',async(req,res)=>{
 const raw=req.params.slot;
 if(!/^[1-9]$/.test(raw))return res.status(400).json({error:'Slot API key tidak valid.'});
 const transport=req.query.transport||'sdk';
 if(transport!=='sdk'&&transport!=='rest')return res.status(400).json({error:'Transport tidak valid.'});
 try{return res.json(await probeGeminiHealth(Number(raw),transport));}
 catch(error:any){
  const kind=error?.geminiKind;
  const status=kind==='probe_cooldown'||kind==='quota'?429:kind==='configuration'?400:kind==='credential'?409:503;
  return res.status(status).json({error:typeof kind==='string'?String(error.message):'Pemeriksaan belum tersedia.',health:getGeminiHealth()});
 }
});

geminiHealthRouter.post('/network',async(_req,res)=>{
 try{await checkNetwork();return res.json(getGeminiHealth());}catch{return res.status(503).json({error:'Pemeriksaan jaringan belum tersedia.'});}
});

// Manual admin-only lookup; independent of the Gemini provider gate.
geminiHealthRouter.post('/outbound',async(_req,res)=>{
 try{await inspectOutbound();return res.json(getGeminiHealth());}catch{return res.status(503).json({error:'Pemeriksaan IP keluar belum tersedia.'});}
});
