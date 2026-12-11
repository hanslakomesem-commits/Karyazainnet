import { assertNoMisplacedAbstract } from './articleStructureGuard';
// Link 6 only. No inference of missing citations.
export function resolveLink6Notes(items: {footnoteIds:string[]}[], notes: Map<string,string>, warnings?:Map<string,string>) {
 const resolved = new Map<string,{text:string,baseId:string}>();
 let previous:{text:string,baseId:string}|undefined;
 for(const id of items.flatMap(x=>x.footnoteIds)){
  const raw=(notes.get(id)||'').replace(/\s+/g,' ').trim();
  if(!raw){previous=undefined;continue;}
  const m=raw.match(/^ibi[dt](?:em)?\s*[.,:;]*\s*(?:(?:hlm|hal)\.?\s*)?(\d+(?:\s*[-–—]\s*\d+)?)?\s*[.,:;]*$/i);
  if(m){
   if(!previous){warnings?.set(id,'Ibid tidak memiliki sumber sebelumnya yang pasti.');continue;}
   let text=previous.text;
   if(m[1]){
    const end=/,\s*(?:(?:hlm|hal)\.?\s*)?(\d+(?:\s*[-–]\s*\d+)?)\s*\.?$/i;
    const old=text.match(end);
    const journalRange=text.match(/(?:[:：]|\bhlm\.?)\s*(\d+)\s*[-–—]\s*(\d+)\s*[.”"']*$/i);
    if(journalRange){
     const locator=m[1].split(/[-–]/).map(s=>Number(s.trim()));
     if(locator.some(n=>n<Number(journalRange[1])||n>Number(journalRange[2])))warnings?.set(id,'Halaman Ibid '+m[1]+' berada di luar rentang jurnal '+journalRange[1]+'–'+journalRange[2]+'. Periksa sumber asli.');
     // Preserve journal publication range; append exact locator from the original Ibid.
     text=text.replace(/\s*\.?$/,'')+', hlm. '+m[1]+'.';
    }else if(/,\s*hlm\.\s*\d+(?:\s*[-–]\s*\d+)?\.$/i.test(text)){
     text=text.replace(/,\s*hlm\.\s*\d+(?:\s*[-–]\s*\d+)?\.$/i,', hlm. '+m[1]+'.');
    }else if(old&&!/^(?:18|19|20)\d{2}$/.test(old[1]))text=text.replace(end,', '+m[1]+'.');
    else if(/,\s*\d+(?:\s*[-–]\s*\d+)?\s*[.”"']+$/i.test(text)&&/\([^()]*\b(?:18|19|20)\d{2}\s*\)/.test(text))text=text.replace(/,\s*\d+(?:\s*[-–]\s*\d+)?\s*[.”"']+$/i,', '+m[1]+'.');
    else if(/\([^()]*\b(?:18|19|20)\d{2}\s*\)\s*\.?$/.test(text))text=text.replace(/\s*\.?$/,'')+', '+m[1]+'.';
    else if(/[:：]\s*\d+\s*\.?$/.test(text)&&/\b(?:18|19|20)\d{2}\b/.test(text))text=text.replace(/\s*\.?$/,'')+', hlm. '+m[1]+'.';
    else {warnings?.set(id,'Format halaman Ibid tidak dapat dipastikan.');previous=undefined;continue;}
   }
   previous={text,baseId:previous.baseId};
  }else if(/\b(?:ibid(?:em)?|op\.?\s*cit|loc\.?\s*cit)\b/i.test(raw)){warnings?.set(id,'Singkatan rujukan tidak dapat dipastikan.');previous=undefined;continue;}
  else previous={text:raw,baseId:id};
  resolved.set(id,previous);
 }
 return resolved;
}

// Only complete citation-only paragraphs are eligible. Never remove prose
// merely because it mentions Ibid or contains a numeric result.
export function splitLink6NoteLabel(text:string):{label:string;content:string}{
 const normalized=text.normalize('NFKC').replace(/[\u00ad\u200b\ufeff]/g,'').replace(/\s+/g,' ').trim();
 const m=normalized.match(/^(\d{1,5})\s*[.)]?\s*(?=[\p{L}\p{M}])(.+)$/u);
 return m?{label:m[1],content:m[2].trim()}:{label:'',content:normalized};
}
export function link6ShortCitation(text:string):boolean{
 const {content}=splitLink6NoteLabel(text);
 return /^(?:ibi[dt](?:em)?|op\s*\.?\s*cit|loc\s*\.?\s*cit)\s*[.,:;]*\s*(?:(?:hlm|hal|p|pp)\s*\.?\s*)?(?:\d{1,5}(?:\s*[-–—]\s*\d{1,5})?)?\s*[.,:;]*$/i.test(content);
}
export function canonicalLink6Note(text:string):string{
 const {content}=splitLink6NoteLabel(text);
 return content.toLocaleLowerCase('id').replace(/[\s.,:;]+/g,' ').trim();
}
export function classifyLink6BodyNote(text:string,knownStyle:boolean,nativeTexts:ReadonlySet<string>):'duplicate'|'unplaced'|null{
 if(!text.trim())return null;
 const {label}=splitLink6NoteLabel(text);
 const key=canonicalLink6Note(text);
 const short=link6ShortCitation(text);
 if((knownStyle||!!label||short)&&nativeTexts.has(key)&&(short||key.length>=12||knownStyle))return 'duplicate';
 if(short||knownStyle)return 'unplaced';
 return null;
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

export function tidyLink6Paragraph(text: string): string {
 return text.replace(/^[ \t]+|[ \t]+$/g, '')
  .replace(/[ \t]{2,}/g, ' ')
  .replace(/^Dalam skripsi ini(?=[\s,.:]|$)/i, match => match.startsWith('D') ? 'Dalam penelitian ini' : 'dalam penelitian ini')
  .replace(/^Pada penelitian skripsi ini(?=[\s,.:]|$)/i, match => match.startsWith('P') ? 'Pada penelitian ini' : 'pada penelitian ini');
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

export function link6NoteWarnings(items:{footnoteIds:string[]}[],notes:Map<string,string>,selected?:Iterable<string>):string[]{
 const warnings=new Map<string,string>();
 resolveLink6Notes(items,notes,warnings);
 const used=selected?new Set(selected):null;
 return [...warnings].filter(([id])=>!used||used.has(id)).map(([id,message])=>'Footnote asli '+id+': '+message);
}
// Keep an unresolvable abbreviation as explicitly labelled evidence, not a false citation.
export function unresolvedNoteText(raw:string):string{
 return '[Rujukan singkat asli — perlu verifikasi sumber] '+raw.trim();
}
