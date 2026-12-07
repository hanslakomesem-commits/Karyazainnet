import type { JournalArticle } from '../types/journal';

// Only information printed in native footnotes is eligible. No thesis bibliography,
// external lookup, invented publication metadata or inferred journal page ranges.
const norm=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const year=/\b(?:18|19|20)\d{2}[a-z]?\b/i;
const short=/\b(?:ibid(?:em)?|op\.?\s*cit|loc\.?\s*cit)\b/i;
const finish=(s:string)=>s.trim().replace(/[.,;]+$/,'')+'.';
const authorTitle=(s:string)=>{
 const m=s.match(/^(.+?),\s*(.+)$/i);
 if(!m)return s;
 const first=m[1].trim(), tail=m[2].trim();
 // Preserve comma-separated coauthors before a clearly quoted article title.
 const quote=s.search(/[“"]/);
 if(quote>0&&s.slice(0,quote).split(',').length>2)return s;
 if(/^dkk\.?$/i.test(first))return s;
 if(/^(?:dkk\.?|et al\.?)\s*[,.:]?\s*/i.test(tail))return first+', '+tail.replace(/^(dkk\.?|et al\.?)\s*[,.:]?\s*/i,(_,a)=>a.replace(/\.$/,'')+'. ');
 // Indonesian personal names need not have a family name. Preserve the attested
 // name order rather than guessing a surname or expanding initials.
 return first+'. '+tail;
};
export function bibliographyFromFootnote(raw:string):{entry:string; incomplete:boolean; key:string}{
 let s=raw.replace(/\s+/g,' ').trim();
 if(!s||short.test(s)||/^\[Rujukan singkat asli/i.test(s))return {entry:'',incomplete:true,key:''};
 // Book: remove the cited page only after a confirmed place/publisher/year group.
 const book=s.match(/^(.+?)\s*\(\s*([^():]{2,80}):\s*([^()]{2,150}?),\s*((?:18|19|20)\d{2}[a-z]?)\s*\)\s*(?:[,;:]\s*(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?\d{1,4}(?:\s*[-–—]\s*\d{1,4})?)?\s*\.?$/iu);
 if(book){
  const [,head,city,publisher,y]=book;
  const entry=finish(authorTitle(head).replace(/[.,;]+$/,'')+'. '+city.trim()+': '+publisher.trim()+', '+y);
  return {entry,incomplete:!head.includes(','),key:norm(entry)};
 }
 const shortBook=s.match(/^(.+?)\\s*\\(\\s*([^(),:]{2,80})\\s*,\\s*((?:18|19|20)\\d{2}[a-z]?)\\s*\\)\\s*(?:[,;:]\\s*(?:(?:hlm\\.?|hal(?:aman)?\\.?|p{1,2}\\.?)\\s*)?\\d{1,4}(?:\\s*[-–—]\\s*\\d{1,4})?)?\\s*\\.?$/iu);
 if(shortBook){
  const [,head,city,y]=shortBook;
  const entry=finish(authorTitle(head).replace(/[.,;]+$/,'')+'. '+city.trim()+', '+y);
  return {entry,incomplete:true,key:norm(entry)};
 }
 const doi=s.match(/\b10\.\d{4,9}\/[^\s<>“”"]+/i)?.[0].replace(/[.,;)]+$/,'').toLowerCase();
 const journal=/\b(?:jurnal|journal|prosiding|proceedings|vol(?:ume)?\.?|no\.?\s*\d)\b/i.test(s);
 if(journal){
  // Keep stated publication page ranges; remove only separately labelled pinpoint
  // after a range, or a single explicitly labelled cited page.
  s=s.replace(/(\d+\s*[-–—]\s*\d+)\s*[,;]\s*(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*\d+(?:\s*[-–—]\s*\d+)?\s*\.?$/i,'$1');
  s=s.replace(/[,;]\s*(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*\d+\s*\.?$/i,'');
  // A single page after a journal's year is a locator, not a publication range.
  s=s.replace(/(\((?:18|19|20)\d{2}[a-z]?\))\s*[:,]\s*\d+\s*\.?$/i,'$1');
  const entry=finish(authorTitle(s));
  const identity=entry.replace(/\s*[,;:]\s*\d+\s*\.?$/,'');
  return {entry,incomplete:!year.test(s)||!s.includes(','),key:doi?'doi:'+doi:norm(identity)};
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
 const entries=new Map<string,string>(), primary=new Map<string,string>();
 const unmatched:string[]=[],unmatchedEvidence:string[]=[];
 for(const number of markers){
  const note=article.footnotes.find(n=>n.number===number);
  if(!note){unmatched.push('Footnote '+number+' tidak memiliki sumber.');unmatchedEvidence.push('missing-marker:'+number);continue;}
  if(fieldSource(note)||note.sourceType==='interview'){primary.set(norm(note.text),note.text.trim());continue;}
  // Original Ibid references are expanded by resolveOriginalNotes before selection.
  // Never bind an unresolved Ibid to the preceding *selected* article paragraph.
  const parsed=bibliographyFromFootnote(note.text);
  if(parsed.entry&&!entries.has(parsed.key))entries.set(parsed.key,parsed.entry);
  if(parsed.incomplete){
   unmatched.push('Footnote '+number+': '+(parsed.entry?'data publikasi pada catatan kaki belum lengkap; entri dibuat dari data yang tersedia.':'rujukan singkat belum dapat dipastikan dari catatan kaki asli.'));
   unmatchedEvidence.push(note.id.replace(/_occ\d+$/,'')+':'+norm(note.text));
  }
 }
 return {references:[...entries.values()].sort((a,b)=>a.localeCompare(b,'id',{sensitivity:'base'})),unmatched,unmatchedEvidence,primarySources:[...primary.values()]};
}
