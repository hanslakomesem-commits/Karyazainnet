// Shared fallback policy: do not mistake a customer's purchase quota for Gemini limits.
export function isProviderFailure(err:unknown, link7=false):boolean {
 const e=err as {status?:number;message?:string;name?:string}|null;
 const status=e?.status;
 const message=String(e?.message||err||'');
 if([401,402,403].includes(status||0)||/sesi akun|saldo tertahan|kuota (?:link\s*7|pelanggan)|pemeriksaan kuota|supabase|belum membeli|login|akses ditolak|transaksi.*(?:batal|kedaluwarsa)/i.test(message))return false;
 const location=/lokasi akses|user location is not supported|location.*not supported|FAILED_PRECONDITION/i.test(message);
 if(location&&/gemini|google|FAILED_PRECONDITION/i.test(message)&&[400,500,502,503,504].includes(status||0))return true;
 const provider=/gemini|google ai studio|resource_exhausted|monthly spending cap|max_tokens|batas pengeluaran bulanan|layanan AI sedang mengalami kendala/i.test(message);
 const failure=/429|503|504|resource_exhausted|quota|kuota|rate.limit|limit|timeout|sibuk|overload|kendala|api.key|kredensial|permission_denied|pengeluaran|tidak lengkap|max_tokens|unavailable|batas waktu/i.test(message);
 if(link7)return provider&&failure&&(status===500||status===429||status===503||status===504||status===502);
 return (provider&&failure)||status===429||[502,503,504].includes(status||0)||e?.name==='AbortError'||/failed to fetch|networkerror|fetch failed/i.test(message);
}
export function localTidyResult(sectionId:string,paragraphs:string[],reason:string){
 // Existing local plan already selects and formats original Word paragraphs.
 // No replacement text is generated; preserve native run styles, citations and data.
 return {success:true,sectionId,model:'local-extractive',paragraphs:[...paragraphs],note:'Mesin lokal aktif: paragraf asli dipertahankan; tidak ada parafrase AI. '+reason,localFallback:true};
}
export function markedParagraphParts(line:string){
 const parts:Array<{text:string}|{note:number}>=[];
 let cursor=0;
 for(const hit of line.matchAll(/\[\^(\d+)\]/g)){
  const i=hit.index!;
  if(i>cursor)parts.push({text:line.slice(cursor,i)});
  parts.push({note:Number(hit[1])});
  cursor=i+hit[0].length;
 }
 if(cursor<line.length)parts.push({text:line.slice(cursor)});
 return parts;
}
export function validateLocalMarkers(sections:Record<string,string>,notes:Array<{number:number;sectionId?:string;text:string}>){
 const used=new Set<number>();
 for(const [key,text] of Object.entries(sections)){
  for(const part of markedParagraphParts(text)){
   if(!('note' in part))continue;
   const matches=notes.filter(n=>n.number===part.note&&n.sectionId===key&&n.text.trim());
   if(matches.length!==1||used.has(part.note))throw Error('Posisi catatan kaki lokal tidak valid: '+part.note+'. Periksa sumber asli.');
   used.add(part.note);
  }
 }
 if(notes.length!==used.size)throw Error('Catatan kaki lokal tidak mempunyai posisi asli yang lengkap.');
}
