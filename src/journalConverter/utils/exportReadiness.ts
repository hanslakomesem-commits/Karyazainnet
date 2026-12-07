import {collectQualityIssue} from './draftDownload';
import {articleIntegrityWarnings} from './documentReconstruction';
import type {JournalArticle} from '../types/journal';
import {checkDraftExportReferences} from './referenceSync';
import {validateLocalMarkers} from '../../lib/hybridArticle';
import {assertArticleBodyStructure} from '../../lib/articleStructureGuard';
export function exportReadiness(article:JournalArticle,requireEnglish=true){
 const warnings:string[]=[];
 if(article.extractive){
  const body={pendahuluan:article.pendahuluan,metode:article.metode,hasil:article.hasil,pembahasan:article.pembahasan,kesimpulan:article.kesimpulan};
  collectQualityIssue(warnings,()=>validateLocalMarkers(body,article.footnotes),'Catatan kaki: ');
  collectQualityIssue(warnings,()=>assertArticleBodyStructure(body),'Struktur artikel: ');
  collectQualityIssue(warnings,()=>warnings.push(...checkDraftExportReferences(article)),'Referensi: ');
  collectQualityIssue(warnings,()=>warnings.push(...articleIntegrityWarnings(article)),'Pemeriksaan sumber: ');
  const missing=Object.entries(body).filter(([,text])=>!text.trim()).map(([key])=>key);
  if(missing.length)warnings.push('Bagian sumber belum lengkap: '+missing.join(', ')+'.');
  if(!article.daftarPustaka.length)warnings.push('Daftar pustaka belum terverifikasi.');
 }
 if(!article.abstract.abstrakIndo?.trim()||!article.abstract.keywordsIndo?.length)warnings.push('Abstrak Indonesia atau kata kunci belum lengkap.');
 if(requireEnglish&&(!article.abstract.abstrakEnglish?.trim()||!article.abstract.keywordsEnglish?.length))warnings.push('Abstract atau Keywords Inggris belum lengkap.');
 if(requireEnglish&&article.abstractEnglishFallback&&article.abstract.abstrakEnglish?.trim()===article.abstract.abstrakIndo?.trim())warnings.push('Abstract Inggris masih memakai teks Indonesia; terjemahkan sebelum publikasi.');
 return {draft:warnings.length>0,warnings};
}
