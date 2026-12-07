import JSZip from 'jszip';
import {Document,Packer,Paragraph,TextRun,Table,TableRow,TableCell} from 'docx';
import type {JournalArticle} from '../types/journal';
import {decodeSourceTable} from './sourceTable';

export const issueText=(error:unknown)=>String(error instanceof Error?error.message:error).replace(/\s*Unduhan dibatalkan\.?/gi,'').replace(/\s*; jangan unduh hasil terpotong\.?/gi,'').trim().slice(0,600);
export function collectQualityIssue(warnings:string[],check:()=>unknown,label=''){
 try{check();}catch(error){warnings.push(label+issueText(error));}
}
export async function assertUsableWord(blob:Blob){
 if(!blob?.size)throw Error('File Word kosong.');
 const zip=await JSZip.loadAsync(await blob.arrayBuffer());
 for(const name of ['[Content_Types].xml','_rels/.rels','word/document.xml']){
  const part=zip.file(name);if(!part)throw Error('Komponen Word tidak tersedia: '+name);
  const doc=new DOMParser().parseFromString(await part.async('string'),'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw Error('XML Word rusak: '+name);
  if(name==='word/document.xml'&&(doc.documentElement.localName!=='document'||!doc.getElementsByTagNameNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main','body').length))throw Error('Badan Word tidak valid.');
 }
}
type ExportResult={blob:Blob;warnings:string[];draft?:boolean;fallback?:boolean};
// An academic issue never prevents requesting a structurally valid Word file.
// File generation errors fall back to the original editable content.
export async function chooseDownloadableWord(
 primary:()=>Promise<ExportResult>,fallback:(reason:string)=>Promise<ExportResult>,verify=assertUsableWord
):Promise<ExportResult>{
 try{const r=await primary();await verify(r.blob);return r;}
 catch(error){const reason=issueText(error);const r=await fallback(reason);await verify(r.blob);return {...r,draft:true,fallback:true,warnings:[...new Set(['Template/ekspor utama gagal: '+reason,...r.warnings])]};}
}
const safe=(s:unknown)=>String(s??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'');
const para=(s:unknown,bold=false)=>new Paragraph({children:[new TextRun({text:safe(s),bold,font:'Times New Roman',size:24})],spacing:{after:100,line:360}});
// Last-resort recovery: preserve literal note markers and all original note
// definitions, without inventing a native citation position. Keep data cells.
export async function buildEditableRecoveryDraft(article:JournalArticle):Promise<Blob>{
 const children:(Paragraph|Table)[]=[para(article.metadata.judul,true),para(article.metadata.nama),para([article.metadata.prodi,article.metadata.instansi].filter(Boolean).join(', ')),para(article.metadata.email)];
 const add=(heading:string,content:string)=>{
  children.push(para(heading,true));
  for(const line of safe(content).split(/\n+/)){
   if(!line.trim())continue;
   try{const rows=decodeSourceTable(line.trim());
    if(rows){children.push(new Table({rows:rows.map(row=>new TableRow({children:row.map(c=>new TableCell({columnSpan:c.span,children:[para(c.text)]}))}))}));continue;}
   }catch{/* Preserve the raw table representation for manual reconstruction. */}
   children.push(para(line));
  }
 };
 add('ABSTRAK',article.abstract.abstrakIndo);add('Kata Kunci',(article.abstract.keywordsIndo||[]).join(', '));
 if(article.abstract.abstrakEnglish?.trim()&&!(article.abstractEnglishFallback&&article.abstract.abstrakEnglish.trim()===article.abstract.abstrakIndo?.trim())){add('ABSTRACT',article.abstract.abstrakEnglish);add('Keywords',(article.abstract.keywordsEnglish||[]).join(', '));}
 for(const [heading,key] of [['PENDAHULUAN','pendahuluan'],['METODE PENELITIAN','metode'],['HASIL PENELITIAN','hasil'],['PEMBAHASAN','pembahasan'],['KESIMPULAN DAN SARAN','kesimpulan']] as const)add(heading,article[key]);
 add('DAFTAR PUSTAKA',(article.daftarPustaka||[]).join('\n'));
 if(article.footnotes?.length)add('CATATAN KAKI SUMBER — POSISI PERLU DIPERIKSA',article.footnotes.map(n=>'['+n.number+'] '+n.text).join('\n'));
 return Packer.toBlob(new Document({creator:'ZAIN.NET',sections:[{children}]}));
}
