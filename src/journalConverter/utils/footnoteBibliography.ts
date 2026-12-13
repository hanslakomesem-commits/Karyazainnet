import type { JournalArticle } from '../types/journal';

// Only information printed in native footnotes is eligible. No thesis bibliography,
// external lookup, invented publication metadata or inferred journal page ranges.
const norm=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const year=/\b(?:18|19|20)\d{2}[a-z]?\b/i;
const short=/\b(?:ibid(?:em)?|op\.?\s*cit|loc\.?\s*cit)\b/i;
const finish=(s:string)=>s.trim().replace(/\.{2,}/g,'.').replace(/[.,;:]+$/,'')+'.';
const authorTitle=(s:string)=>{
 const m=s.match(/^(.+?),\s*(.+)$/i);
 if(!m)return s;
 const first=m[1].trim(), tail=m[2].trim();
 // Preserve already-inverted author names and initials instead of treating them as titles.
 if(/^(?:[\p{Lu}]\s*\.\s*){1,5}(?:[,;]|\s|$)/u.test(tail)||/^(?:[\p{Lu}]\s*\.){1,5}(?=\p{Lu})/u.test(tail))return s;
 if(/\b(?:dan|and|&)\s+[^,]+,/i.test(tail.split(/[“"]/)[0]))return s;
 // Preserve comma-separated coauthors before a clearly quoted article title.
 const quote=s.search(/[“"]/);
 if(quote>0&&s.slice(0,quote).split(',').length>2)return s;
 if(/^dkk\.?$/i.test(first))return s;
 if(/^(?:dkk\.?|et al\.?)\s*[,.:]?\s*/i.test(tail))return first+', '+tail.replace(/^(dkk\.?|et al\.?)\s*[,.:]?\s*/i,(_,a)=>a.replace(/\.$/,'')+'. ');
 // Indonesian personal names need not have a family name. Preserve the attested
 // name order rather than guessing a surname or expanding initials.
 return first.replace(/[.]+$/,'')+'. '+tail;
};
export function bibliographyFromFootnote(raw:string):{entry:string; incomplete:boolean; key:string}{
 let s=raw.replace(/\s+/g,' ').trim();
 if(!s||short.test(s)||/^\[Rujukan singkat asli/i.test(s))return {entry:'',incomplete:true,key:''};
 // Statutes: use only the explicitly stated law type, number and year as identity.
 // Article-level locators stay in the original footnote; retain title when present.
 const law=s.match(/(?:^|^Pasal\s+[\dA-Za-z]+(?:\s+ayat\s*\(?\d+\)?)?\s*,?\s*)(Undang[- ]Undang(?: Republik Indonesia)?|Peraturan Pemerintah|Peraturan Presiden|Peraturan Menteri[^,;()]*?)\s+(?:Nomor|No\.?)\s*(\d+)\s+Tahun\s+((?:18|19|20)\d{2})(.*)$/i);
 if(law){const [,kind,no,y,rest]=law;const title=rest.replace(/\s*[,;.]?\s+Pasal\s+\d+[\s\S]*$/i,'').trim();const entry=finish(kind+' Nomor '+no+' Tahun '+y+title.replace(/^\s*(?=tentang\b)/i,' '));return {entry,incomplete:false,key:'law:'+norm(kind.replace(/ Republik Indonesia/i,''))+' '+no+' '+y};}
 // Book: remove the cited page only after a confirmed place/publisher/year group.
 const book=s.match(/^(.+?)\s*\(\s*([^():;]{2,80})[:;]\s*([^()]{2,150}?),\s*((?:18|19|20)\d{2}[a-z]?)\s*\)(?:(?:\s*[,;:]\s*|\s+)(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?\d{1,4}(?:\s*[-–—]\s*\d{1,4})?)?\s*\.?$/iu);
 if(book){
  const [,head,city,publisher,y]=book;
  const entry=finish(authorTitle(head).replace(/[.,;]+$/,'')+'. '+city.trim()+': '+publisher.trim()+', '+y);
  return {entry,incomplete:!head.includes(','),key:norm(entry)};
 }
 const shortBook=s.match(/^(.+?)\s*\(\s*([^(),:]{2,80})\s*,\s*((?:18|19|20)\d{2}[a-z]?)\s*\)\s*(?:[,;:]\s*(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?\d{1,4}(?:\s*[-–—]\s*\d{1,4})?)?\s*\.?$/iu);
 if(shortBook){
  const [,head,city,y]=shortBook;
  const entry=finish(authorTitle(head).replace(/[.,;]+$/,'')+'. '+city.trim()+', '+y);
  return {entry,incomplete:true,key:norm(entry)};
 }
 // Also accept bibliographic-style books with an explicit city, publisher and year outside parentheses.
 const plainBook=s.match(/^(.+?)[.,]\s+([^,:()]{2,70}):\s*([^,()]{2,120}),\s*((?:18|19|20)\d{2}[a-z]?)(?:(?:\s*[,;:]\s*|\s+)(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?\d{1,4}(?:\s*[-–—]\s*\d{1,4})?)?\s*\.?$/iu);
 if(plainBook&&!/\b(?:jurnal|journal|vol\.?|prosiding)\b/i.test(s)&&!s.includes('://')){const [,head,city,publisher,y]=plainBook;const entry=finish(authorTitle(head).replace(/[.,;]+$/,'')+'. '+city.trim()+': '+publisher.trim()+', '+y);return {entry,incomplete:!head.includes(','),key:norm(entry)};}
 const doi=s.match(/\b10\.\d{4,9}\/[^\s<>“”"]+/i)?.[0].replace(/[.,;)]+$/,'').toLowerCase();
 const journal=/\b(?:jurnal|journal|prosiding|proceedings|vol(?:ume)?\.?|no\.?\s*\d)\b/i.test(s)||/\b\d+\s*\(\d+\)\s*\((?:18|19|20)\d{2}\)/.test(s);
 if(journal){
  // Keep stated publication page ranges; remove only separately labelled pinpoint
  // after a range, or a single explicitly labelled cited page.
  s=s.replace(/(\d+\s*[-–—]\s*\d+)\s*[,;]\s*(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*\d+(?:\s*[-–—]\s*\d+)?\s*\.?$/i,'$1');
  s=s.replace(/[,;]\s*(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*\d+\s*\.?$/i,'');
  // A bare single page after a journal's year is an unverified locator.
  // Explicit article IDs and full attested ranges are retained.
  s=s.replace(/(\((?:18|19|20)\d{2}[a-z]?\))(?:(?:\s*[:,;]\s*)|\s+)\d+\s*\.?$/i,'$1');
  const entry=finish(authorTitle(s));
  const identity=entry.replace(/(\((?:18|19|20)\d{2}[a-z]?\))(?:(?:\s*[:,;]\s*)|\s+)\d+\s*[-–—]\s*\d+\s*\.?$/i,'$1');
  return {entry,incomplete:!year.test(s)||!s.includes(','),key:doi?'doi:'+doi:norm(identity)};
 }
 // Thesis/dissertation: remove trailing quoted-page locators only when an
 // explicitly identified thesis has a publication year immediately before it.
 if(/\b(?:skripsi|tesis|disertasi|thesis|dissertation)\b/i.test(s)&&!s.includes('://')){
  s=s.replace(/(\b(?:18|19|20)\d{2}\)?)(?:(?:\s*[,;:]\s*)|\s+)(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?\d{1,4}(?:\s*[-–—]\s*\d{1,4})?\s*\.?$/i,'$1');
 }
 // Other publications: web, legislation, thesis, already punctuated references.
 // Strip explicitly labelled pinpoint only, not dates, legal article numbers or URLs.
 if(!/https?:\/\//i.test(s))s=s.replace(/[,;]\s*(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*\d+(?:\s*[-–—]\s*\d+)?\s*\.?$/i,'');
 const entry=finish(authorTitle(s));
 const evidence=year.test(s)||/https?:\/\/|\b10\.\d{4,9}\/|\bISBN\b|\b(?:undang-undang|peraturan)\b/i.test(s);
 return {entry,incomplete:!evidence||(!s.includes(',')&&!s.includes('.')&&!/https?:\/\//i.test(s)),key:doi?'doi:'+doi:norm(entry)};
}

export function rebuildFootnoteBibliography(article:JournalArticle, fieldSource:(note:JournalArticle['footnotes'][number])=>boolean){
 const body=[article.abstract.abstrakIndo,article.abstract.abstrakEnglish,article.pendahuluan,article.metode,article.hasil,article.pembahasan,article.kesimpulan].join('\n');
 const markers=[...new Set([...body.matchAll(/\[\^(\d+)\]/g)].map(m=>Number(m[1])))];
 const expanded=expandAttestedBookNotes(markers.map(String),Object.fromEntries(article.footnotes.map(n=>[String(n.number),n.text])));
 const entries=new Map<string,string>(), primary=new Map<string,string>();
 const unmatched:string[]=[],unmatchedEvidence:string[]=[];
 for(const number of markers){
  const note=article.footnotes.find(n=>n.number===number);
  if(!note){unmatched.push('Footnote '+number+' tidak memiliki sumber.');unmatchedEvidence.push('missing-marker:'+number);continue;}
  if(fieldSource(note)||note.sourceType==='interview'){primary.set(norm(note.text),note.text.trim());continue;}
  // Original Ibid references are expanded by resolveOriginalNotes before selection.
  // Never bind an unresolved Ibid to the preceding *selected* article paragraph.
  const parsed=bibliographyFromFootnote(expanded[String(number)]||note.text);
  if(parsed.entry){const existing=entries.get(parsed.key);if(!existing||parsed.entry.length>existing.length)entries.set(parsed.key,parsed.entry);}
  if(parsed.incomplete){
   unmatched.push('Footnote '+number+': '+(parsed.entry?'data publikasi pada catatan kaki belum lengkap; entri dibuat dari data yang tersedia.':'rujukan singkat belum dapat dipastikan dari catatan kaki asli.'));
   unmatchedEvidence.push(note.id.replace(/_occ\d+$/,'')+':'+norm(note.text));
  }
 }
 return {references:[...entries.values()].sort((a,b)=>a.localeCompare(b,'id',{sensitivity:'base'})),unmatched,unmatchedEvidence,primarySources:[...primary.values()]};
}


// Match shortened books only against a unique earlier full footnote in original
// anchor order. Exact title and ordered author surnames are required.
export function expandAttestedBookNotes(ids:string[],notes:Record<string,string>):Record<string,string>{
 const out={...notes};
 const known=new Map<string,{authors:string[];title:string;publication:string}>();
 const authorTokens=(s:string)=>norm(s).split(' ').filter(Boolean);
 const authors=(s:string)=>s.replace(/\b(?:and|dan)\b|&/gi,',').split(',').map(authorTokens).filter(a=>a.length);
 const titleKey=(s:string)=>norm(s.replace(/[“”"‘’]/g,''));
 for(const id of ids){
  const text=(notes[id]||'').replace(/\s+/g,' ').trim();
  const full=text.match(/^(.+?),\s*(.+?)\s*\(\s*([^():;]{2,80})[:;]\s*([^()]{2,150}?),\s*((?:18|19|20)\d{2}[a-z]?)\s*\)(?:(?:\s*[,;:]\s*|\s+)(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?\d{1,4}(?:\s*[-–—]\s*\d{1,4})?)?\s*\.?$/iu);
  // The last comma before title separates author list; use quoted title or last comma.
  if(full){
   const prefix=text.slice(0,text.lastIndexOf('(')).trim();
   const quoted=prefix.match(/^(.+?),\s*[“"]([^“”"]+)[”"]\s*,?\s*$/);
   const split=prefix.lastIndexOf(',');
   const author=quoted?.[1]||prefix.slice(0,split);
   const title=quoted?.[2]||prefix.slice(split+1);
   const aa=authors(author),tt=titleKey(title);
   if(split>0&&aa.length&&tt.length>=5){
    const publication=prefix+' ('+full[3]+': '+full[4]+', '+full[5]+')';
    known.set(norm(publication),{authors:aa.map(a=>a.join(' ')),title:tt,publication});
   }
   continue;
  }
  if(/\b(?:18|19|20)\d{2}\b/.test(text)||short.test(text))continue;
  const locator=text.match(/[,;]\s*(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?(\d{1,4}(?:\s*[-–—]\s*\d{1,4})?)\.?$/i);
  const head=(locator?text.slice(0,locator.index):text).replace(/[.,;]+$/,'').trim();
  const split=head.lastIndexOf(',');if(split<1)continue;
  const aa=authors(head.slice(0,split)),tt=titleKey(head.slice(split+1));if(!aa.length||tt.length<5)continue;
  const hits=[...known.values()].filter(k=>k.title===tt&&k.authors.length===aa.length&&aa.every((a,i)=>{
    const long=k.authors[i].split(' ');return a.join(' ')===k.authors[i]||a.length===1&&a[0]===long.at(-1);
  }));
  if(hits.length===1)out[id]=hits[0].publication+(locator?', '+locator[1]:'')+'.';
 }
 return out;
}
