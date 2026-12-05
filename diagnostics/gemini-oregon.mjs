// Isolated diagnostic. No database, no customer data, no public generation endpoint.
import http from 'node:http';
const key=process.env.GEMINI_API_KEY_BACKUP_1?.trim();
const model='gemini-3.1-flash-lite';
const port=Number(process.env.PORT||10000);
let state=key?'pending':'missing_key';
const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  if(req.method!=='GET'||!['/','/health'].includes(req.url)){res.writeHead(404);res.end(JSON.stringify({error:'Not found'}));return;}
  res.writeHead(200);res.end(JSON.stringify({service:'zainnet-gemini-diagnostic',status:'online',probe:state}));
});
server.listen(port,'0.0.0.0',()=>{
 console.log('[gemini-diagnostic] Listening; no public generation route.');
 if(!key){console.log('[gemini-diagnostic] Slot 2 missing; set GEMINI_API_KEY_BACKUP_1 in Render Environment.');return;}
 void probe();
});
async function probe(){
 const started=Date.now();
 try{
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
   method:'POST',redirect:'error',headers:{'Content-Type':'application/json','x-goog-api-key':key},
   body:JSON.stringify({contents:[{parts:[{text:'Reply with exactly OK.'}]}],generationConfig:{maxOutputTokens:128,temperature:0}}),signal:AbortSignal.timeout(25000)
  });
  const data=await r.json().catch(()=>null);
  const error=data?.error;
  const status=String(error?.status||'');
  const reasons=(Array.isArray(error?.details)?error.details:[]).map(x=>String(x?.reason||''));
  const invalid=reasons.includes('API_KEY_INVALID')||reasons.includes('API_KEY_SERVICE_BLOCKED')||/api key (?:not valid|invalid)/i.test(String(error?.message||''));
  const location=/location|country|region/i.test(String(error?.message||''));
  const output=data?.candidates?.flatMap(c=>c?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('').trim()||'';
  state=r.ok?(output==='OK'?'success':'unexpected_response'):invalid?'invalid_key':status==='FAILED_PRECONDITION'&&location?'location_blocked':r.status===429?'quota_or_rate_limit':status==='FAILED_PRECONDITION'?'failed_precondition':'provider_error';
  console.log(JSON.stringify({diagnostic:'slot2',transport:'REST',model,http:r.status,result:state,latencyMs:Date.now()-started,checkedAt:new Date().toISOString()}));
 }catch(e){
  state=e?.name==='TimeoutError'?'timeout':'network_error';
  console.log(JSON.stringify({diagnostic:'slot2',transport:'REST',model,result:state,latencyMs:Date.now()-started,checkedAt:new Date().toISOString()}));
 }
}
