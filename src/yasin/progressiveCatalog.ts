// Consume each record immediately, even when the next record is still downloading.
export async function readCatalog(response:Response,onRecord:(record:any)=>Promise<void>|void){
 const max=2*1024*1024;let buffer='',done=false;
 const line=async(s:string)=>{
  if(!s.trim())return;
  if(s.length>max||done)throw Error('Katalog tidak valid.');
  const record=JSON.parse(s);
  if(record.type==='error')throw Error('Katalog terputus.');
  await onRecord(record);
  if(record.type==='done')done=true;
 };
 const append=async(s:string)=>{
  buffer+=s;let i:number;
  while((i=buffer.indexOf('\n'))>=0){const row=buffer.slice(0,i);buffer=buffer.slice(i+1);await line(row);}
  if(buffer.length>max)throw Error('Katalog terlalu besar.');
 };
 if(response.body?.getReader){
  const reader=response.body.getReader(),decoder=new TextDecoder();
  try{for(;;){const part=await reader.read();if(part.done)break;await append(decoder.decode(part.value,{stream:true}));}await append(decoder.decode());}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 }else await append(await response.text());
 if(buffer.trim())await line(buffer);
 if(!done)throw Error('Katalog belum lengkap.');
}
