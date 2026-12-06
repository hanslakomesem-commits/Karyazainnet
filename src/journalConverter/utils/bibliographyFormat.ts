// Correct only the misplaced coauthor abbreviation; no invented names.
export function moveLeadingCoauthors(value:string,note?:string):string{
 const m=value.match(/^dkk\.?\s*,\s*(.+)$/i);if(!m)return value;
 const text=m[1];if(/\bdkk\.?\b/i.test(text))return text;
 const quote=text.search(/[“"]/);
 let cut=quote>0?quote:text.search(/[,.](?:\s|$)/);
 // An inverted author (surname, given names) needs evidence from the matched
 // original note, rather than guessing whether the second segment is a title.
 const inverted=text.match(/^([^,.]+),\s*([^,.]+),\s*(.+)$/);
 if(quote<0&&inverted&&inverted[1].trim().split(/\s+/).length===1){
  const firstNote=(note||'').split(',')[0].toLowerCase().split(/\s+/);
  const given=inverted[2].toLowerCase().trim().split(/\s+/);
  if(given.length>=1&&given.every(w=>firstNote.includes(w)))cut=text.indexOf(',',text.indexOf(',')+1);
  else if(!note)return value;
 }
 // No reliable author/title delimiter: leave source visible for review.
 if(cut<1)return value;
 const author=text.slice(0,cut).trim().replace(/[.,;]+$/,'');
 const tail=text.slice(cut).replace(/^[.,]\s*/,'').trim();
 if(!author||!tail)return value;
 return author+', dkk. '+tail;
}
// Clean publication metadata, never the original footnote or source pool.
// A book's pinpoint page differs from an article's published page range.
export function formatBibliographyEntry(value:string,note?:string):string{
 const text=moveLeadingCoauthors(value.trim(),note);
 if(!text||/\b(?:jurnal|journal|proceedings|prosiding|vol(?:ume)?\.?|no\.?\s*\d)\b/i.test(text)||/https?:\/\/|\b10\.\d{4,9}\//i.test(text))return text;
 // A conservative recognizer: title/author, city : publisher, publication year.
 // Require a publication location and publisher; don't interpret arbitrary trailing
 // numbers, editions, years or journal ranges as a book's cited pages.
 const m=text.match(/^(.*)(?:\s*\(\s*|[.,]\s*)([\p{L}][\p{L} '-]{1,45}):\s*([^():]{2,120}?),\s*((?:18|19|20)\d{2}[a-z]?)\s*(\))?\s*[.,;:]?\s*(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?(\d{1,4}(?:\s*[-–—]\s*\d{1,4})?)\s*\.?$/iu);
 if(!m)return text;
 const [,prefix,city,publisher,year,,pages]=m;
 if(!prefix.trim()||!publisher.trim()||/^\d{4}$/.test(pages)||/\b(?:edisi|cetakan|volume|jilid)\s*$/i.test(publisher))return text;
 // Keep the actual author/title text, normalize separators only. Do not invent
 // surnames, publisher, year or a full journal page interval.
 return prefix.trim().replace(/[.,;:]+$/,'')+'. '+city.trim()+': '+publisher.trim()+', '+year+'.';
}
export function formatBibliographyEntries(entries:string[],notes:Map<string,string>=new Map()):string[]{
 const out=new Map<string,string>();
 for(const entry of entries){const formatted=formatBibliographyEntry(entry,notes.get(entry));const key=formatted.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();if(key&&!out.has(key))out.set(key,formatted);}
 return [...out.values()];
}
