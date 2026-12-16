import type { JournalArticle } from '../types/journal';

// Only information printed in native footnotes is eligible. No thesis bibliography,
// external lookup, invented publication metadata or inferred journal page ranges.
const norm=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
// Normalize only punctuation between citation fields; retain original native note text.
const cleanCitation=(s:string)=>s.replace(/\s+/g,' ').replace(/,\s*\.\s*(?=\d)/g,', ').replace(/\s+,/g,',').trim();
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
 let s=cleanCitation(raw);
 if(!s||short.test(s)||/^\[Rujukan singkat asli/i.test(s))return {entry:'',incomplete:true,key:''};
 // Fatwa identity comes from the complete printed number, not guessed title.
 const fatwa=s.match(/^(?:DSN[-– ]MUI\s*,\s*)?Fatwa\s+(?:No\.?|Nomor)\s*(\d+\s*\/\s*DSN[-– ]MUI\s*\/\s*[IVXLCDM]+\s*\/\s*\d{4})(.*)$/i);
 if(fatwa){
  const number=fatwa[1].replace(/\s+/g,'').toUpperCase();
  const title=fatwa[2].trim().replace(/[.,;]+$/,'');
  return {entry:finish('DSN-MUI. Fatwa No. '+number+(title?' '+title:'')),incomplete:false,key:'fatwa:'+number};
 }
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
 const plainBook=s.match(/^(.+?)[.,]\s+([^,:()]{2,70}):\s*([^,()]{2,120}),\s*((?:18|19|20)\d{2}[a-z]?)(?:\s*[,;:]\s*(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?\d{1,4}(?:\s*[-–—]\s*\d{1,4})?)?\s*\.?$/iu);
 if(plainBook&&!/\b(?:jurnal|journal|vol\.?|prosiding)\b/i.test(s)&&!s.includes('://')){const [,head,city,publisher,y]=plainBook;const entry=finish(authorTitle(head).replace(/[.,;]+$/,'')+'. '+city.trim()+': '+publisher.trim()+', '+y);return {entry,incomplete:!head.includes(','),key:norm(entry)};}
 const doi=s.match(/\b10\.\d{4,9}\/[^\s<>“”"]+/i)?.[0].replace(/[.,;)]+$/,'').toLowerCase();
 const journal=/\b(?:jurnal|journal|prosiding|proceedings|vol(?:ume)?\.?|no\.?\s*\d)\b/i.test(s)||/\b\d+\s*\(\d+\)\s*\((?:18|19|20)\d{2}\)/.test(s);
 if(journal){
  // Keep stated publication page ranges; remove only separately labelled pinpoint
  // after a range, or a single explicitly labelled cited page.
  s=s.replace(/(\d+\s*[-–—]\s*\d+)\s*[,;]\s*(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*\d+(?:\s*[-–—]\s*\d+)?\s*\.?$/i,'$1');
  s=s.replace(/[,;]\s*(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*\d+\s*\.?$/i,'');
  // A single page after a journal's year is a locator, not a publication range.
  s=s.replace(/(\((?:18|19|20)\d{2}[a-z]?\))\s*[:,]\s*\d+\s*\.?$/i,'$1');
  const entry=finish(authorTitle(s));
  const identity=entry.replace(/\s*[,;:]\s*\d+\s*\.?$/,'').replace(/\s*[:,;]\s*\d+\s*[-–—]\s*\d+\s*\.?$/,'');
  return {entry,incomplete:!year.test(s)||!s.includes(','),key:doi?'doi:'+doi:norm(identity)};
 }
 // A short author/title reference with an unlabelled numeric locator and no
 // publication metadata is incomplete. Retain the attested title, not cited pages.
 const abbreviated=s.match(/^([^,]+),\s*([^,;“”"()]+),\s*\d{1,4}(?:\s*[-–—]\s*\d{1,4})?\.?$/u);
 if(abbreviated&&!year.test(s)&&!/[“”"]|https?:|\b(?:jurnal|journal|prosiding|vol|ISBN)\b/i.test(s)){
  const entry=finish(authorTitle(abbreviated[1]+', '+abbreviated[2]));
  return {entry,incomplete:true,key:norm(entry)};
 }
 // Other publications: web, legislation, thesis, already punctuated references.
 // Strip explicitly labelled pinpoint only, not dates, legal article numbers or URLs.
 if(!/https?:\/\//i.test(s))s=s.replace(/[,;]\s*(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*\d+(?:\s*[-–—]\s*\d+)?\s*\.?$/i,'');
 const entry=finish(authorTitle(s));
 const evidence=year.test(s)||/https?:\/\/|\b10\.\d{4,9}\/|\bISBN\b|\b(?:undang-undang|peraturan)\b/i.test(s);
 return {entry,incomplete:!evidence||(!s.includes(',')&&!s.includes('.')&&!/https?:\/\//i.test(s)),key:doi?'doi:'+doi:norm(entry)};
}


// A semicolon outside quotations/parentheses may separate independent citations.
// Split only when each segment has an identifiable author/title or full fatwa number.
export function splitAttestedCitations(raw:string):string[]{
 const parts:string[]=[];let start=0,depth=0,quoted=false;
 for(let i=0;i<raw.length;i++){
  const ch=raw[i];
  if(ch==='“'||ch==='”'||ch==='"')quoted=!quoted;
  else if(!quoted&&ch==='(')depth++;
  else if(!quoted&&ch===')')depth=Math.max(0,depth-1);
  else if(!quoted&&!depth&&ch===';'){parts.push(raw.slice(start,i).trim());start=i+1;}
 }
 parts.push(raw.slice(start).trim());
 const cleaned=parts.map((p,i)=>i?p.replace(/^lihat\s+juga\s+/i,'').trim():p);
 if(cleaned.length<2||cleaned.some((p,i)=>!p||(i>0&&!/^(?:Fatwa\s+(?:No\.?|Nomor)\s*\d+\/DSN[-– ]MUI\/|[\p{L}][\p{L} .’'&-]{2,100},\s*\S)/iu.test(p))))return [raw];
 return cleaned;
}

// Match a shortened bibliographic book citation against a unique, attested full
// book note in this article. This does not change the native footnote or resolve Ibid.
export function resolveBibliographyBook(raw:string,all:string[]):string{
 const s=cleanCitation(raw);
 if(short.test(s)||year.test(s)||s.includes('“')||s.includes('"'))return s;
 const m=s.match(/^(.+?),\s*(.+?)\s*[,;]\s*(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?\d{1,4}(?:\s*[-–—]\s*\d{1,4})?\.?$/iu);
 if(!m)return s;
 const name=norm(m[1]),title=norm(m[2]);
 if(title.split(' ').length<2||title.length<8)return s;
 const candidates=new Map<string,string>();
 for(const full of all){
  const note=cleanCitation(full);
  const book=note.match(/^(.+?),\s*(.+?)\s*\(\s*[^():;]{2,80}[:;]\s*[^()]{2,150}?,\s*(?:18|19|20)\d{2}[a-z]?\s*\)/iu);
  if(!book)continue;
  const author=norm(book[1]),fullTitle=norm(book[2]);
  const authorMatch=author===name||(!name.includes(' ')&&author.split(' ').at(-1)===name);
  if(authorMatch&&(fullTitle===title||fullTitle.startsWith(title+' '))){
   const parsed=bibliographyFromFootnote(note);if(!parsed.incomplete&&parsed.entry)candidates.set(parsed.key,note);
  }
 }
 return candidates.size===1?[...candidates.values()][0]:s;
}

export function rebuildFootnoteBibliography(article:JournalArticle, fieldSource:(note:JournalArticle['footnotes'][number])=>boolean){
 const body=[article.abstract.abstrakIndo,article.abstract.abstrakEnglish,article.pendahuluan,article.metode,article.hasil,article.pembahasan,article.kesimpulan].join('\n');
 const markers=[...new Set([...body.matchAll(/\[\^(\d+)\]/g)].map(m=>Number(m[1])))];
 const expanded=expandAttestedBookNotes(markers.map(String),Object.fromEntries(article.footnotes.map(n=>[String(n.number),n.text])));
 const entries=new Map<string,string>(), primary=new Map<string,string>();
 const attested=markers.flatMap(number=>splitAttestedCitations(expanded[String(number)]||article.footnotes.find(n=>n.number===number)?.text||''));
 const unmatched:string[]=[],unmatchedEvidence:string[]=[];
 for(const number of markers){
  const note=article.footnotes.find(n=>n.number===number);
  if(!note){unmatched.push('Footnote '+number+' tidak memiliki sumber.');unmatchedEvidence.push('missing-marker:'+number);continue;}
  if(fieldSource(note)||note.sourceType==='interview'){primary.set(norm(note.text),note.text.trim());continue;}
  // Original Ibid references are expanded by resolveOriginalNotes before selection.
  // Never bind an unresolved Ibid to the preceding *selected* article paragraph.
  for(const part of splitAttestedCitations(expanded[String(number)]||note.text)){
  const parsed=bibliographyFromFootnote(resolveBibliographyBook(part,attested));
  if(parsed.entry){const existing=entries.get(parsed.key);if(!existing||parsed.entry.length>existing.length)entries.set(parsed.key,parsed.entry);}
  if(parsed.incomplete){
   unmatched.push('Footnote '+number+': '+(parsed.entry?'data publikasi pada catatan kaki belum lengkap; entri dibuat dari data yang tersedia.':'rujukan singkat belum dapat dipastikan dari catatan kaki asli.'));
   unmatchedEvidence.push(note.id.replace(/_occ\d+$/,'')+':'+norm(note.text));
  }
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
