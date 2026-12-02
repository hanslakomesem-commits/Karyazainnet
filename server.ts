import 'dotenv/config';
import express from 'express';
import {timingSafeEqual} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {journal7Router} from './server/journal7/router';
import {getGeminiHealth,probeGeminiHealth,hasGeminiCredentials} from './server/gemini/keyManager.mjs';
const app=express(),run=promisify(execFile);
app.disable('x-powered-by');
app.use('/api',(req,res,next)=>{
 res.set('Cache-Control','no-store, private');
 const secret=process.env.LINK7_TEST_TOKEN||'';
 if(secret.length<16)return res.status(503).json({error:'Atur LINK7_TEST_TOKEN minimal 16 karakter acak di Secrets.'});
 const token=(req.get('Authorization')||'').match(/^Bearer (.+)$/i)?.[1]||'';
 const a=Buffer.from(secret),b=Buffer.from(token);
 if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:'Token uji tidak sesuai.'});
 next();
});
async function available(bin:string,args:string[]){try{await run(bin,args,{timeout:4000});return true;}catch{return false;}}
app.get('/api/test/runtime',async(_req,res)=>res.json({geminiConfigured:hasGeminiCredentials(),libreOffice:await available(process.env.LIBREOFFICE_BIN||'libreoffice',['--version']),poppler:await available('pdftotext',['-v']),node:process.version}));
app.post('/api/test/gemini',async(_req,res)=>{try{const h=await probeGeminiHealth(1,'sdk');return res.json({model:h.model,result:h.slots[0]?.diagnostics?.sdk||null,blocked:h.blocked});}catch(e:any){return res.status(503).json({error:e?.geminiKind?e.message:'Tes belum tersedia.',blocked:getGeminiHealth().blocked});}});
app.use('/api/journal7',journal7Router);
app.use('/api',journal7Router);
app.use('/api',(_req,res)=>res.status(404).json({error:'Endpoint tidak ditemukan.'}));
const port=Number(process.env.PORT||3000);
async function start(){
 if(process.env.NODE_ENV==='production'){
  app.use(express.static(path.resolve('dist')));
  app.get('*',(_req,res)=>res.sendFile(path.resolve('dist/index.html')));
 }else{
  const {createServer}=await import('vite');
  const vite=await createServer({server:{middlewareMode:true,allowedHosts:true},appType:'spa'});
  app.use(vite.middlewares);
 }
 app.listen(port,'0.0.0.0',()=>console.log('ZAIN.NET Link 7 standalone port '+port));
}
start().catch(()=>{console.error('Server startup failed');process.exit(1);});
