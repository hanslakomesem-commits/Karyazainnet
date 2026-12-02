import 'dotenv/config';
import express from 'express';
import {timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {hardcoverCoverOcrRouter} from './server/hardcoverCoverOcr/router';
import {hardcoverCustomLayoutRouter} from './server/hardcoverCoverOcr/customLayout';
import {getGeminiHealth,probeGeminiHealth} from './server/gemini/keyManager.mjs';
const app=express();
app.disable('x-powered-by');
const port=Number(process.env.PORT||3000);
const publicDir=fileURLToPath(new URL('./public/hardcover-link2/',import.meta.url));
app.use('/api',(req,res,next)=>{
 res.set('Cache-Control','no-store');
 const secret=process.env.LINK2_TEST_TOKEN||'';
 if(secret.length<16)return res.status(503).json({error:'Atur LINK2_TEST_TOKEN (minimal 16 karakter acak) di Secrets server terlebih dahulu.'});
 const token=(req.get('Authorization')||'').match(/^Bearer (.+)$/i)?.[1]||'';
 const a=Buffer.from(secret),b=Buffer.from(token);
 if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:'Token uji tidak sesuai.'});
 next();
});
app.use('/api',express.json({limit:'36mb'}));
app.use('/api/hardcover-cover-ocr',hardcoverCoverOcrRouter);
app.use('/api/hardcover-custom-layout',hardcoverCustomLayoutRouter);
app.post('/api/test/health',async(_req,res)=>{
 try{
  const h=await probeGeminiHealth(1);
  const last=h.slots[0]?.last;
  return res.json({ok:last?.kind==='ok',model:h.model,connectionMode:h.connectionMode,result:last||null,blocked:h.blocked,retryAfterMs:h.retryAfterMs});
 }catch(e:any){return res.status(e?.status||503).json({ok:false,error:e?.geminiKind?e.message:'Tes belum tersedia.',kind:e?.geminiKind||'other',model:'gemini-3.1-flash-lite'});}
});
app.use('/api',(_req,res)=>res.status(404).json({error:'Endpoint tidak ditemukan.'}));
app.use(express.static(publicDir));
app.listen(port,'0.0.0.0',()=>console.log('ZAIN.NET Link 2 standalone running on port '+port));
