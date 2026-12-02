import { assertNoMisplacedAbstract } from './articleStructureGuard';
// Link 6 only. No inference of missing citations.
export function resolveLink6Notes(items: {footnoteIds:string[]}[], notes: Map<string,string>) {
 const resolved = new Map<string,{text:string,baseId:string}>();
 let previous:{text:string,baseId:string}|undefined;
 for(const id of items.flatMap(x=>x.footnoteIds)){
  const raw=(notes.get(id)||'').trim();
  if(!raw){previous=undefined;continue;}
  const m=raw.match(/^ibid(?:em)?\.?\s*[,.:]?\s*(?:(?:hlm|hal)\.?\s*)?(\d+(?:\s*[-–]\s*\d+)?)?\s*\.?$/i);
  if(m){
   if(!previous)continue;
   let text=previous.text;
   if(m[1]){
    const end=/,\s*(?:(?:hlm|hal)\.?\s*)?(\d+(?:\s*[-–]\s*\d+)?)\s*\.?$/i;
    const old=text.match(end);
    if(old&&!/^(?:18|19|20)\d{2}$/.test(old[1]))text=text.replace(end,', '+m[1]+'.');
    else if(/\([^()]*\b(?:18|19|20)\d{2}\s*\)\s*\.?$/.test(text))text=text.replace(/\s*\.?$/,'')+', '+m[1]+'.';
    else {previous=undefined;continue;}
   }
   previous={text,baseId:previous.baseId};
  }else if(/\b(?:ibid(?:em)?|op\.?\s*cit|loc\.?\s*cit)\b/i.test(raw)){previous=undefined;continue;}
  else previous={text:raw,baseId:id};
  resolved.set(id,previous);
 }
 return resolved;
}
export const normalizeChapterHeading=(s:string)=>s.replace(/^(\s*BAB\s+(?:VIII|VII|VI|IV|III|II|V|I|[1-8]))(?=(?:PENDAHULUAN|KAJIAN|METODE|METODOLOGI|PAPARAN|HASIL|PEMBAHASAN|PENUTUP|KESIMPULAN))/i,'$1 ');
export const bibliographyHeading=(s:string)=>/^(?:DAFTAR\s+(?:PUSTAKA|RUJUKAN|REFERENSI)|REFERENSI|REFERENCES|BIBLIOGRAFI|BIBLIOGRAPHY)\s*[:.]?$/i.test(s.trim());
export const bibliographyEnd=(s:string)=>/^(?:LAMPIRAN\b|PERNYATAAN\s+KEASLIAN|SURAT\s+KEASLIAN|BIODATA|RIWAYAT\s+HIDUP|DAFTAR\s+RIWAYAT\s+HIDUP|DOKUMENTASI\s+PENELITIAN|PEDOMAN\s+(?:WAWANCARA|OBSERVASI)|CURRICULUM\s+VITAE)/i.test(s.trim());
export function validateTidyResponse(input:string[], output:unknown):string[]{
 if(!Array.isArray(output)||output.length!==input.length||output.some(x=>typeof x!=='string'||!x.trim()))throw Error('Hasil perapian tidak cocok dengan jumlah paragraf asli. Draf tidak diubah.');
 assertNoMisplacedAbstract(output.join('\n'),'hasil perapian Link 6');
 const digits=(s:string)=>(s.match(/\d+(?:[.,]\d+)*/g)||[]).join('|');
 if(input.some((s,i)=>digits(s)!==digits(output[i])))throw Error('Angka atau urutan data berubah saat perapian. Draf tidak diubah.');
 return output;
}
export function assertSameNotes(before:string[],after:string[]){
 const canon=(s:string)=>s.replace(/\s+/g,' ').trim();
 if(before.length!==after.length||before.some((s,i)=>canon(s)!==canon(after[i])))throw Error('Template mengubah atau menghilangkan footnote asli. Ekspor dihentikan.');
}

export function validateLink6Plan(plan:{sections:{id:string,items:unknown[]}[]}){
 if(['abstract','intro','method','discussion','conclusion','biblio'].some(id=>!plan.sections.some(s=>s.id===id&&s.items.length)))throw Error('Struktur artikel atau daftar pustaka belum lengkap. Periksa pemetaan sumber.');
}
export function joinBibliographyParts(parts:{i:number,text:string}[]){
 const out:{i:number,indices:number[],text:string}[]=[];
 for(const part of parts){
  const text=part.text.trim();if(!text)continue;
  const last=out[out.length-1];
  const city=/^(?:Jakarta|Bandung|Yogyakarta|Surabaya|Malang|Pamekasan|Semarang|Bogor|Solo|Surakarta|Depok|Medan|Makassar|Kediri|Sidoarjo|Cirebon)\s*:/i.test(text);
  const continuation=/^(?:https?:\/\/|www\.|doi\s*:|diakses\b|accessed\b|(?:vol|no|hlm|hal)\.|(?:18|19|20)\d{2}[.,]?$)/i.test(text);
  if(last&&(city||continuation)){last.text+=' '+text;last.indices.push(part.i);}
  else out.push({i:part.i,indices:[part.i],text});
 }
 return out;
}
