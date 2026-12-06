// Production bridge. Credentials never enter client JS or upstream request payload.
const endpoint='https://zainnet-gemini-api.onrender.com/internal/ai/generate';
let blockedUntil=0;
const unavailable=(status=503)=>Object.assign(Error(status===429?'429 RESOURCE_EXHAUSTED: Gemini Oregon mencapai batas penggunaan.':'503: Gemini Oregon tidak tersedia; gunakan mesin lokal.'),{status,code:status,geminiKind:status===429?'quota':'capacity'});
export function buildOregonPayload(params){
 const part=p=>typeof p==='string'?{text:p}:typeof p?.text==='string'?{text:p.text}:p?.inlineData?{inlineData:{mimeType:p.inlineData.mimeType,data:p.inlineData.data}}:(()=>{throw Error('Unsupported content');})();
 const contents=Array.isArray(params.contents)?params.contents:[params.contents];
 const normalized=[];
 for(const c of contents){
  if(c&&Array.isArray(c.parts))normalized.push({role:c.role||'user',parts:c.parts.map(part)});
  else {const p=part(c);if(normalized.at(-1)?.role==='user')normalized.at(-1).parts.push(p);else normalized.push({role:'user',parts:[p]});}
 }
 const config=params.config||{};
 const generationConfig=Object.fromEntries(['temperature','topP','topK','maxOutputTokens','responseMimeType','responseSchema','stopSequences'].filter(k=>config[k]!==undefined).map(k=>[k,config[k]]));
 const instruction=config.systemInstruction;
 const systemInstruction=instruction===undefined?undefined:{parts:(Array.isArray(instruction)?instruction:instruction?.parts||[instruction]).map(part)};
 return {contents:normalized,generationConfig,...(systemInstruction?{systemInstruction}:{})};
}
export async function generateThroughOregon(params,{secret=process.env.LINK7_BRIDGE_SECRET?.trim(),fetcher=fetch,now=Date.now}={}){
 if(!secret||secret.length<32||now()<blockedUntil)throw unavailable();
 const caller=params?.config?.abortSignal;
 if(caller?.aborted)throw unavailable();
 try{
  const payload=JSON.stringify(buildOregonPayload(params));
  if(Buffer.byteLength(payload)>6_000_000)throw Error('Payload too large');
  const timeout=Math.min(24000,Math.max(1000,Number(params.config?.httpOptions?.timeout)||24000));
  const signal=caller?AbortSignal.any([caller,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout);
  const r=await fetcher(endpoint,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:payload,signal});
  if(!r.ok){blockedUntil=now()+(r.status===429?600000:45000);throw unavailable(r.status===429?429:503);}
  const result=await r.json();
  if(typeof result?.text!=='string'||!result.text.trim()||result.candidates?.[0]?.finishReason!=='STOP')throw Error('Incomplete output');
  return result;
 }catch(error){if(error?.geminiKind)throw error;blockedUntil=now()+45000;throw unavailable();}
}
