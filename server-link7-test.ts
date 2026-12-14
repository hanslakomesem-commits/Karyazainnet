import 'dotenv/config';
import express from 'express';
import {randomBytes} from 'node:crypto';
import {createServer as createViteServer} from 'vite';

async function main(){
 // Only this standalone server sets test mode. Never use it for public production.
 process.env.ZAIN_LINK7_TEST_ONLY='1';
 process.env.ZAIN_LINK7_TEST_TOKEN=randomBytes(32).toString('hex');
 process.env.LINK7_BRIDGE_SECRET='';
 // No production Supabase or production translation endpoint.
 delete process.env.SUPABASE_URL;delete process.env.SUPABASE_ANON_KEY;
 delete process.env.VITE_SUPABASE_URL;delete process.env.VITE_SUPABASE_ANON_KEY;
 delete process.env.LOCAL_TRANSLATE_URL;delete process.env.LOCAL_TRANSLATE_API_KEY;
 const {journal7Router}=await import('./server/journal7/router.ts');
 const app=express();
 app.disable('x-powered-by');
 app.use(express.json({limit:'50mb'}));
 app.use(express.urlencoded({extended:true,limit:'50mb'}));
 app.get('/api/link7-test/session',(_req,res)=>{
   res.set('Cache-Control','no-store');
   res.json({token:process.env.ZAIN_LINK7_TEST_TOKEN});
 });
 // Block the production source-export endpoint in the private test server.
 app.use((req,res,next)=>{
   if(/download-source-code/i.test(req.path))return res.status(404).end();
   next();
 });
 app.use('/api/journal7',journal7Router);
 app.use('/api',journal7Router);
 const vite=await createViteServer({server:{middlewareMode:true,host:'0.0.0.0'},appType:'spa'});
 app.use(vite.middlewares);
 const port=Number(process.env.PORT||3000);
 app.listen(port,'0.0.0.0',()=>console.log('Link 7 sandbox private preview: port '+port));
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
