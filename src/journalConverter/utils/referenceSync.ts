import {formatBibliographyEntries,formatBibliographyEntry} from './bibliographyFormat';
import type { JournalArticle } from '../types/journal';
import {rebuildFootnoteBibliography} from './footnoteBibliography';

// Link 7 V6: match only final article citations against original bibliography.
// Unknown or ambiguous sources remain visible in the draft and block export.
const normalize=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const tokens=(s:string)=>normalize(s).split(' ').filter(Boolean);
const year=(s:string)=>s.match(/\b(?:18|19|20)\d{2}[a-z]?\b/i)?.[0]?.toLowerCase()||'';
const urls=(s:string)=>(s.match(/https?:\/\/[^\s<>"“”]+/gi)||[]).map(x=>x.replace(/[.,;)]+$/,'').toLowerCase());
const doi=(s:string)=>s.match(/\b10\.\d{4,9}\/[^\s<>"“”]+/i)?.[0].replace(/[.,;)]+$/,'').toLowerCase();
const stop=new Set(['dan','the','and','dalam','untuk','pada','oleh','dari','dengan','buku','jurnal','vol','nomor','hlm','hal','edisi','press','penerbit','penelitian','dkk']);
function author(s:string){
 const head=s.replace(/^dkk\.?\s*,\s*/i,'').split(/[,.(“"]|\s+\b(?:18|19|20)\d{2}\b/)[0]||'';
 return tokens(head).filter(t=>t.length>1&&t!=='dkk');
}
function score(note:string,ref:string):number{
 const d=doi(note),rd=doi(ref);
 if(d&&rd)return d===rd?1000:0;
 if(urls(note).some(u=>urls(ref).includes(u)))return 900;
 // A short but complete title can be sufficient with an exact year and author.
 // Never use author/year alone to choose between publications.
 const y=year(note),ry=year(ref);
 if(y&&ry&&y!==ry)return 0;
 const a=author(ref),n=tokens(note),r=tokens(ref);
 const quoted=note.match(/[“"]([^”"]{8,250})[”"]/)?.[1];
 if(quoted&&y&&y===ry&&normalize(ref).includes(normalize(quoted))&&a.some(t=>n.includes(t)))return 800;
 if(!a.length||!a.some(t=>n.includes(t)))return 0;
 const distinctive=r.filter(t=>t.length>=3&&!stop.has(t)&&!a.includes(t)&&!/^\d/.test(t));
 const unique=[...new Set(distinctive)];
 const overlap=unique.filter(t=>n.includes(t)).length;
 if(overlap<2){
  const title=ref.replace(/^[^,.(“"]+[,.]\s*/,'').replace(/^\s*(?:[\p{Lu}]\.\s*){1,5}/u,'').replace(/^\s*\(?\d{4}[a-z]?\)?[.,]?\s*/i,'').split(/[.(“":;]/)[0].trim();
  const t=tokens(title).filter(x=>!stop.has(x)&&!a.includes(x)&&!/^\d/.test(x));
  const exactShort=!!y&&y===ry&&t.length>=1&&t.length<=3&&t.every(x=>n.includes(x))&&t.some(x=>x.length>=5)&&normalize(note).includes(normalize(title));
  if(!exactShort&&!(overlap===1&&y&&y===ry&&unique.length<=2))return 0;
 }
 return overlap*10+(y&&y===ry?5:0)+a.filter(t=>n.includes(t)).length;
}
const escapeRegex=(s:string)=>s.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&');
// Named primary administrative data can be documented only in a native note.
// Preserve its exact attribution, without assigning a publication year or title.
function isAdministrativeSource(note: JournalArticle['footnotes'][number]): boolean {
 if (!/^source_\d+(?:_occ\d+)?$/.test(note.id)) return false;
 return /^[\p{L}][\p{L} .’-]{2,70},\s*(?:admin(?:istrator)?|staf|petugas|operator)\s+[^.;\n]{3,100}[.;]\s*(?:akademik|bagian akademik|fakultas|universitas|institut|biro)\b.{4,150}$/iu.test(note.text.trim());
}
export function isFieldSource(note:JournalArticle['footnotes'][number]):boolean{
 if(!/^source_\d+(?:_occ\d+)?$/.test(note.id))return false;
 const text=note.text.trim();
 if(/https?:|\b10\.\d{4,9}\/|\b(?:jurnal|vol(?:ume)?\.?|ISBN|penerbit)\b/i.test(text))return false;
 return /^(?:hasil\s+)?(?:observasi|wawancara|dokumentasi)\s+(?:langsung\s+)?(?:di|dengan|pada)\b/i.test(text)||
 /^[\p{L}][\p{L} .’-]{2,90},\s*(?:pra[- ]?)?wawancara\s+(?:dengan|langsung|di|pada)\b/iu.test(text);
}
export function syncArticleReferences(article:JournalArticle,source:string[]){
 if(article.bibliographyMode==='footnotes')return rebuildFootnoteBibliography(article,note=>isFieldSource(note)||isAdministrativeSource(note));
 const refs=[...new Map(source.filter(s=>s.trim()).map(s=>[normalize(s),s])).values()];
 const body=[article.abstract.abstrakIndo,article.abstract.abstrakEnglish,article.pendahuluan,article.metode,article.hasil,article.pembahasan,article.kesimpulan].join('\n');
 const used=new Set<number>(),unmatched:string[]=[],unmatchedEvidence:string[]=[];
 const matchedNotes=new Map<string,string>();
 const primary = new Map<string,string>();
 const field = new Map<string,string>();
 const markers=new Set([...body.matchAll(/\[\^(\d+)\]/g)].map(m=>Number(m[1])));
 for(const id of markers){
  const note=article.footnotes.find(n=>n.number===id);
  if(!note){unmatched.push('Footnote '+id+' tidak memiliki sumber.');unmatchedEvidence.push('missing-marker:'+id);continue;}
  const ranks=refs.map((r,i)=>({i,s:score(note.text,r)})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s);
  if(!ranks.length && isFieldSource(note)){field.set(normalize(note.text),note.text.trim());continue;}
  if(!ranks.length && isAdministrativeSource(note)){
   primary.set(normalize(note.text),note.text.trim());
   continue;
  }
  if(!ranks.length||(ranks[0].s===ranks[1]?.s&&ranks.filter(r=>r.s===ranks[0].s).some(r=>normalize(formatBibliographyEntry(refs[r.i]))!==normalize(formatBibliographyEntry(refs[ranks[0].i]))))){unmatched.push('Footnote '+id+' belum memiliki pasangan daftar pustaka yang pasti.');unmatchedEvidence.push(note.id.replace(/_occ\d+$/,'')+':'+normalize(note.text));continue;}
  used.add(ranks[0].i);matchedNotes.set(refs[ranks[0].i],note.text);
 }
 // Author-year citations are allowed only in explicitly delimited citation syntax.
 // Do not treat incidental mentions of names or years as citations.
 const plain=body.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
 const inline=new Map<string,number[]>();
 refs.forEach((r,i)=>{
  const a=author(r)[0],y=year(r);
  if(!a||!y)return;
  const name=escapeRegex(a),yr=escapeRegex(y);
  const found=new RegExp('\\b'+name+'(?:\\s+[\\p{L}.&-]+){0,5}\\s*\\(\\s*'+yr+'\\b','iu').test(plain)||
    new RegExp('\\([^()]{0,160}\\b'+name+'\\b[^();]{0,100}[, ]\\s*'+yr+'\\b[^()]{0,80}\\)','iu').test(plain);
  if(found){const k=a+' '+y;inline.set(k,[...(inline.get(k)||[]),i]);}
 });
 for(const [key,ids] of inline){
  if(ids.length===1)used.add(ids[0]);
  else if(!ids.every(i=>used.has(i))){unmatched.push('Sitasi '+key+' ambigu; periksa sumber asli.');unmatchedEvidence.push('inline:'+key);}
 }
 return {references:[...formatBibliographyEntries(refs.filter((_,i)=>used.has(i)),matchedNotes),...primary.values()],unmatched,unmatchedEvidence,primarySources:[...primary.values(),...field.values()]};
}
export function assertSyncedArticleReferences(article:JournalArticle){
 const result=syncArticleReferences(article,article.sourceBibliography||article.daftarPustaka);
 if(result.unmatched.length)throw Error('Sinkronisasi daftar pustaka: '+result.unmatched.join(' '));
 if(result.references.length!==article.daftarPustaka.length||result.references.some((r,i)=>r!==article.daftarPustaka[i]))throw Error('Daftar pustaka tidak sesuai kutipan artikel. Susun ulang dari sumber asli.');
}

/** Selection validation is distinct from final export validation.
 * Existing unresolved source citations remain visible and still block final export.
 * Newly introduced unresolved source references are never accepted.
 */
export function assertSelectionDoesNotWorsenReferences(baseline:JournalArticle,candidate:JournalArticle){
 const before=syncArticleReferences(baseline,baseline.sourceBibliography||baseline.daftarPustaka);
 const after=syncArticleReferences(candidate,candidate.sourceBibliography||candidate.daftarPustaka);
 const known=new Set(before.unmatchedEvidence);
 if(after.unmatchedEvidence.some(key=>!known.has(key)))throw Error('Seleksi memperkenalkan rujukan sumber yang belum terverifikasi.');
 if(after.references.length!==candidate.daftarPustaka.length||after.references.some((r,i)=>r!==candidate.daftarPustaka[i]))throw Error('Daftar pustaka hasil seleksi tidak sinkron.');
}

// A draft may retain genuine source notes without an unambiguous bibliography match.
// Never permit missing native note definitions or an altered/uncited bibliography.
export function checkDraftExportReferences(article:JournalArticle):string[]{
 const result=syncArticleReferences(article,article.sourceBibliography||article.daftarPustaka);
 if(result.unmatchedEvidence.some(x=>x.startsWith('missing-marker:')))throw Error('Catatan kaki tidak memiliki sumber asli.');
 if(result.references.length!==article.daftarPustaka.length||result.references.some((r,i)=>r!==article.daftarPustaka[i]))throw Error('Daftar pustaka tidak sesuai kutipan artikel. Susun ulang dari sumber asli.');
 return result.unmatched;
}
