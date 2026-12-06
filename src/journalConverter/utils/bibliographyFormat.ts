// Clean publication metadata, never the original footnote or source pool.
// A book's pinpoint page differs from an article's published page range.
export function formatBibliographyEntry(value:string):string{
 const text=value.trim();
 if(!text||/\b(?:jurnal|journal|proceedings|prosiding|vol(?:ume)?\.?|no\.?\s*\d|ISBN)\b/i.test(text)&&!/\bISBN\b/i.test(text)||/https?:\/\/|\b10\.\d{4,9}\//i.test(text))return text;
 // A conservative recognizer: title/author, city : publisher, publication year.
 // Require a publication location and publisher; don't interpret arbitrary trailing
 // numbers, editions, years or journal ranges as a book's cited pages.
 const m=text.match(/^(.*?)(?:\s*\(\s*|[.,]\s*|\s+)([\p{L}][\p{L} .'-]{1,45}):\s*([^():]{2,120}?),\s*((?:18|19|20)\d{2}[a-z]?)\s*(\))?\s*[.,;:]?\s*(?:(?:hlm\.?|hal(?:aman)?\.?|p{1,2}\.?)\s*)?(\d{1,4}(?:\s*[-–—]\s*\d{1,4})?)\s*\.?$/iu);
 if(!m)return text;
 const [,prefix,city,publisher,year,,pages]=m;
 if(!prefix.trim()||!publisher.trim()||/^\d{4}$/.test(pages)||/\b(?:edisi|cetakan|volume|jilid)\s*$/i.test(publisher))return text;
 // Keep the actual author/title text, normalize separators only. Do not invent
 // surnames, publisher, year or a full journal page interval.
 return prefix.trim().replace(/[.,;:]+$/,'')+'. '+city.trim()+': '+publisher.trim()+', '+year+'.';
}
export function formatBibliographyEntries(entries:string[]):string[]{
 const out=new Map<string,string>();
 for(const entry of entries){const formatted=formatBibliographyEntry(entry);const key=formatted.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();if(key&&!out.has(key))out.set(key,formatted);}
 return [...out.values()];
}
