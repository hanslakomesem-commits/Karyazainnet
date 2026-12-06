// Isolated synthetic diagnostic; no database, customer documents, or public generation endpoint.
import http from 'node:http';
const key=process.env.GEMINI_API_KEY_BACKUP_1?.trim();
const model='gemini-3.1-flash-lite';
const port=Number(process.env.PORT||10000);
const report={version:2,slot:2,model,transport:'REST',state:key?'pending':'missing_key',tests:[]};
const server=http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.method!=='GET'||!['/','/health'].includes(req.url)){res.writeHead(404);res.end(JSON.stringify({error:'Not found'}));return;}
 res.writeHead(200);res.end(JSON.stringify({service:'zainnet-gemini-diagnostic',status:'online',probe:report.state}));
});
server.listen(port,'0.0.0.0',()=>{
 console.log('[gemini-diagnostic] V2 listening; no public generation route.');
 if(!key){console.log('[gemini-diagnostic] Slot 2 missing.');return;}
 void run();
});
const normalize=s=>s.trim().toLowerCase().replace(/[.!]+$/,'');
const tests=[
 {name:'text',prompt:'Respond with the single word OK. Do not include any other text.',check:s=>normalize(s)==='ok'},
 {name:'translation',prompt:'Translate only this English sentence into Indonesian: The students read books in the library.',check:s=>/mahasiswa|siswa|murid|pelajar/i.test(s)&&/buku/i.test(s)&&/perpustakaan/i.test(s)&&/membaca/i.test(s)},
 {name:'source_fidelity',prompt:'Synthetic research facts: sample 100, p-value 0.032, method survey. Return a JSON object with exactly three fields: sample (number), p_value (number), method (string). Do not infer any other facts.',json:true,check:s=>{try{const j=JSON.parse(s);return j.sample===100&&j.p_value===0.032&&j.method==='survey'&&Object.keys(j).length===3;}catch{return false;}}}
];
async function probe(test){
 const start=Date.now();
 try{
  const config={maxOutputTokens:2048,temperature:0,...(test.json?{responseMimeType:'application/json'}:{})};
  const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
   method:'POST',redirect:'error',headers:{'Content-Type':'application/json','x-goog-api-key':key},
   body:JSON.stringify({contents:[{parts:[{text:test.prompt}]}],generationConfig:config}),signal:AbortSignal.timeout(30000)
  });
  const data=await r.json().catch(()=>null),error=data?.error,status=String(error?.status||'');
  const reasons=(Array.isArray(error?.details)?error.details:[]).map(x=>String(x?.reason||''));
  const invalid=reasons.includes('API_KEY_INVALID')||reasons.includes('API_KEY_SERVICE_BLOCKED')||/api key (?:not valid|invalid)/i.test(String(error?.message||''));
  const location=/location|country|region/i.test(String(error?.message||''));
  const candidates=Array.isArray(data?.candidates)?data.candidates:[];
  const output=candidates.flatMap(c=>Array.isArray(c?.content?.parts)?c.content.parts:[]).filter(p=>!p.thought).map(p=>typeof p.text==='string'?p.text:'').join('').trim();
  const result=r.ok?(test.check(output)?'success':output?'unexpected_text':'empty_response'):invalid?'invalid_key':status==='FAILED_PRECONDITION'&&location?'location_blocked':r.status===429?'quota_or_rate_limit':status==='FAILED_PRECONDITION'?'failed_precondition':'provider_error';
  // Only synthetic test outputs, bounded length, no request headers or raw provider errors.
  const entry={diagnostic:'slot2-v2',test:test.name,http:r.status,result,latencyMs:Date.now()-start,finishReasons:candidates.map(c=>String(c.finishReason||'')),outputLength:output.length,outputPreview:output.replace(/AIza[0-9A-Za-z_-]{15,}/g,'[REDACTED]').slice(0,220),usage:{prompt:data?.usageMetadata?.promptTokenCount??null,output:data?.usageMetadata?.candidatesTokenCount??null,thoughts:data?.usageMetadata?.thoughtsTokenCount??null},checkedAt:new Date().toISOString()};
  console.log(JSON.stringify(entry));return entry;
 }catch(e){const entry={diagnostic:'slot2-v2',test:test.name,result:e?.name==='TimeoutError'?'timeout':'network_error',latencyMs:Date.now()-start,checkedAt:new Date().toISOString()};console.log(JSON.stringify(entry));return entry;}
}
async function run(){
 report.state='running';
 for(const test of tests){
  const result=await probe(test);report.tests.push(result);
  if(['invalid_key','location_blocked','quota_or_rate_limit','failed_precondition','provider_error','network_error','timeout'].includes(result.result))break;
 }
 report.state=report.tests.length===tests.length&&report.tests.every(t=>t.result==='success')?'success':report.tests.some(t=>t.result==='success')?'partial':'failed';
 console.log(JSON.stringify({diagnostic:'slot2-v2-summary',state:report.state,passed:report.tests.filter(t=>t.result==='success').length,total:tests.length,attempted:report.tests.length}));
}
