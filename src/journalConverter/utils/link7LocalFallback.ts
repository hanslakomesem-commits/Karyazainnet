import {articleIntegrityWarnings,cleanInstitution} from './documentReconstruction';
import {applyAcademicV14,narrativeObjectives,formatProgramName} from './academicV14';
import {compactAbstract,correctAcademicSpelling,journalCompatibility,isThesisSubheading} from './academicQuality';
import {syncArticleReferences,assertSelectionDoesNotWorsenReferences} from './referenceSync';
import {planOrLocal,isEntitlementFailure,type PlanningCandidate,type GeminiSelection} from './geminiPlan';
import {nextMeasuredBudgetScale,recoverLocalAbstract} from '../../lib/articleFallbackGuards';
import {translateAbstractInParts,translateInBrowser,validateAbstractTranslation,type TranslationResult} from './localAbstractTranslation';
import type {JournalArticle,JournalAbstract} from '../types/journal';
import { readDocx } from '../../lib/docx-engine';
import { analyzeThesis, generatePlan } from '../../lib/article-ai';
import { buildExtractiveArticle } from './extractiveArticle';
import { extractDocxSource } from './extractDocxSource';
import { validateLocalMarkers } from '../../lib/hybridArticle';
import { assertArticleBodyStructure } from '../../lib/articleStructureGuard';
import type { SkripsiInput } from '../types/journal';
const norm=(v:string)=>v.replace(/\s+/g,' ').trim().toLocaleLowerCase('id-ID');
export async function buildLink7LocalFallback(input:SkripsiInput,options:{simpleExtractive?:boolean;academicQuality?:boolean;abstractWords?:number[]|null;journalId?:string;geminiPlan?:(candidates:PlanningCandidate[])=>Promise<unknown>;geminiTranslate?:(a:JournalAbstract)=>Promise<TranslationResult>;translate?:(a:JournalAbstract)=>Promise<TranslationResult>;measure?:(a:JournalArticle)=>Promise<number>;allowMissingEnglish?:boolean;status?:(m:string)=>void}={}){
 let source=input;
 const warnings:string[]=[];
 if(options.academicQuality&&options.journalId){const compatibility=journalCompatibility(input.metadata.prodi,options.journalId,input.metadata.judul);if(compatibility)warnings.push(compatibility);}
 let preferredParagraphs:Record<string,Set<string>>|undefined;
 let nativeItalics:JournalArticle['sourceItalicRanges'];
 if(input.originalFile?.name.toLowerCase().endsWith('.docx')){
  // Use actual native source and the Link6 analysis/selection, not its UI or checkout.
  const native=await extractDocxSource(input.originalFile);
  source={...input,metadata:{...input.metadata,instansi:cleanInstitution(input.metadata.instansi||'')},rawText:native.rawText,sourceFootnotes:native.sourceFootnotes};
  nativeItalics=native.sourceItalicRanges;
  warnings.push(...native.tableWarnings);
  try{
   const parsed=await readDocx(input.originalFile);
   const analysis=analyzeThesis(parsed),plan=generatePlan(parsed,analysis,{mode:'lengkap'});
   preferredParagraphs={};
   const names:Record<string,string[]>={intro:['pendahuluan'],method:['metode'],discussion:['hasil','pembahasan'],conclusion:['kesimpulan']};
   for(const sec of plan.sections){
    const keys=names[sec.id];if(!keys)continue;
    const chosen=new Set<string>();
    for(const item of sec.items){
     if(item.index==null)continue;
     const original=parsed.items[item.index];
     if(original?.type==='p')chosen.add(norm(original.text));
     // Native Link 7 table blocks are preserved independently of text ranking.
    }
    for(const key of keys)preferredParagraphs[key]=chosen;
   }
   warnings.push('Pemilihan paragraf mengikuti isi naskah sumber; susunan Hasil dan Pembahasan serta paket unduhan mengikuti format ZAIN.NET.');
  }catch(err){warnings.push('Pemetaan prioritas paragraf tidak dapat digunakan; pemilihan berdasarkan isi naskah diterapkan. '+String((err as Error)?.message||err));}
 }else warnings.push('Sumber bukan DOCX asli. Posisi footnote asli pada PDF/TXT belum dapat dijamin; unggah Word asli untuk verifikasi dan ZIP.');
 let scale=1;
 const restoreUploadedAbstract=(candidate:ReturnType<typeof buildExtractiveArticle>)=>{
  if(!candidate.article.abstract.abstrakIndo.trim()||candidate.warnings.some(w=>w.startsWith('DRAF ABSTRAK INDONESIA'))){
   const nativeRecovered=recoverLocalAbstract(source.rawText||'',input.metadata.nama,'abstrakIndo');
   const recovered=nativeRecovered.body?nativeRecovered:recoverLocalAbstract(input.rawText||'',input.metadata.nama,'abstrakIndo');
   // Only use raw upload extraction for abstract, never to overwrite native note anchors.
   if(recovered.body&&!/\[\^\d+\]/.test(recovered.body)){
    candidate.article.abstract.abstrakIndo=recovered.body;
    candidate.article.abstract.keywordsIndo=recovered.keywords;
    candidate.warnings=candidate.warnings.filter(w=>!w.startsWith('DRAF ABSTRAK INDONESIA'));
    candidate.warnings.push('Abstrak Indonesia dipulihkan dari hasil pembacaan awal berkas.');
   }
  }
  if(!candidate.article.abstract.abstrakEnglish?.trim()){
   const nativeEnglish=recoverLocalAbstract(source.rawText||'',input.metadata.nama,'abstrakEnglish');
   const originalEnglish=nativeEnglish.body?nativeEnglish:recoverLocalAbstract(input.rawText||'',input.metadata.nama,'abstrakEnglish');
   if(originalEnglish.body&&!/\[\^\d+\]/.test(originalEnglish.body)){candidate.article.abstract.abstrakEnglish=originalEnglish.body;candidate.article.abstract.keywordsEnglish=originalEnglish.keywords;}
  }
  if(options.academicQuality&&options.abstractWords){
   for(const lang of ['abstrakIndo','abstrakEnglish'] as const){
    const compact=compactAbstract(candidate.article.abstract[lang],options.abstractWords);candidate.article.abstract[lang]=compact.text;
    if(compact.changed)candidate.warnings.push('Abstrak '+lang+' dipadatkan dengan memilih kalimat asli sesuai batas jurnal. Periksa kelengkapan makna.');
    if(compact.warning)candidate.warnings.push(lang+': '+compact.warning);
   }
  }
  return candidate;
 };
 const candidates:PlanningCandidate[]=[];
 let geminiPriority:GeminiSelection|undefined;
 let engine='local-link6-fallback';
 let result=restoreUploadedAbstract(buildExtractiveArticle(source,{academicQuality:options.academicQuality,selectionScale:scale,preferredParagraphs,collectCandidate:options.geminiPlan&&!options.simpleExtractive?c=>candidates.push(c):undefined}));
 if(options.geminiPlan&&!options.simpleExtractive){
  options.status?.('Menelaah isi dan memilih bukti penelitian dari paragraf asli...');
  let failure='Rencana pemilihan bagian belum tersedia.';
  const plan=await planOrLocal(candidates,options.geminiPlan,reason=>{failure=reason;});
  if(plan){
   try{
    const candidate=restoreUploadedAbstract(buildExtractiveArticle(source,{academicQuality:options.academicQuality,selectionScale:scale,preferredParagraphs,geminiPriority:plan}));
    if(missingArticleSections(candidate.article).some(section=>!missingArticleSections(result.article).includes(section)))throw Error('Bagian artikel berkurang.');
    assertSelectionDoesNotWorsenReferences(result.article,candidate.article);
    result=candidate;geminiPriority=plan;engine='local-hybrid-gemini-oregon';
    warnings.push('Pemilihan bukti penelitian telah diperiksa terhadap naskah sumber; teks, tabel, dan catatan kaki tetap merujuk pada dokumen asli.');
   }catch(error){failure=String((error as Error)?.message||'Validasi sumber gagal').slice(0,240);}
  }
  if(!geminiPriority){options.status?.('Penyusunan otomatis belum tersedia atau hasil belum sesuai; proses dilanjutkan dengan pemeriksaan isi naskah.');warnings.push('Penyusunan cadangan: '+failure);}
 }
 if(!geminiPriority&&!options.geminiPlan)warnings.push('Seluruh artikel disusun berdasarkan naskah sumber tanpa menambahkan teks atau referensi rekaan.');

 let translation:TranslationResult|undefined;
 let translationEngine:JournalArticle['translationEngine']=result.article.abstract.abstrakEnglish?.trim()?'source':undefined;
 if(result.article.abstract.abstrakIndo?.trim()&&!result.article.abstract.abstrakEnglish?.trim()&&!options.allowMissingEnglish){
  if(options.geminiTranslate){
   options.status?.('Menerjemahkan abstrak asli dan kata kunci...');
   try{
    const candidate=await options.geminiTranslate(result.article.abstract);
    validateAbstractTranslation(result.article.abstract,candidate);
    translation=candidate;translationEngine='gemini';
    warnings.push('Abstract Inggris diterjemahkan dari abstrak asli dan angka diperiksa. Periksa kembali makna sebelum publikasi.');
   }catch(error){if(isEntitlementFailure(error))throw error;warnings.push('Terjemahan belum sesuai atau belum tersedia; mencoba proses penerjemahan cadangan.');}
  }
  if(!translation){
   options.status?.('Mencoba penerjemah cadangan untuk abstrak dan kata kunci...');
   try{
    try{const candidate=await translateInBrowser(result.article.abstract);validateAbstractTranslation(result.article.abstract,candidate);translation=candidate;}
    catch{if(!options.translate)throw Error('Penerjemah cadangan belum tersedia.');translation=await translateAbstractInParts(result.article.abstract,options.translate);}
    translationEngine='fallback';
    warnings.push('Abstract Inggris dan Keywords diterjemahkan dari abstrak asli melalui penerjemah cadangan. Periksa terjemahan sebelum publikasi.');
   }catch(error){if(isEntitlementFailure(error))throw error;translation=undefined;warnings.push('Penerjemah cadangan belum berhasil: '+String((error as Error)?.message||error));}
  }
 }
 if(translation&&options.academicQuality&&options.abstractWords){
  const compact=compactAbstract(translation.abstractEn,options.abstractWords);
  if(compact.changed){translation={...translation,abstractEn:compact.text};warnings.push('Terjemahan abstrak dipadatkan sesuai batas kata jurnal dengan mempertahankan angka.');}
  if(compact.warning)warnings.push('Abstract Inggris: '+compact.warning);
 }
 const applyTranslation=(a:JournalArticle)=>{
  if(translation){a.abstract.abstrakEnglish=translation.abstractEn;a.abstract.keywordsEnglish=translation.keywordsEn;}
  else if(!options.allowMissingEnglish&&!a.abstract.abstrakEnglish?.trim()&&a.abstract.abstrakIndo?.trim()){
   a.abstract.abstrakEnglish=a.abstract.abstrakIndo;
   a.abstract.keywordsEnglish=[...(a.abstract.keywordsIndo||[])];
   a.abstractEnglishFallback=true;
  }
  if(nativeItalics){
   const selected = [a.pendahuluan,a.metode,a.hasil,a.pembahasan,a.kesimpulan].flatMap(value=>value.split(/\n\s*\n/));
   a.sourceItalicRanges = Object.fromEntries(selected.flatMap(value=>{
    const key=value.replace(/\[\^\d+\]/g,'');
    const ranges=nativeItalics?.[key];
    return ranges ? [[key,ranges]] : [];
   }));
  }
  if(options.academicQuality){
   const edits:string[]=[];
   for(const k of ['pendahuluan','metode','hasil','pembahasan','kesimpulan'] as const){
    a[k]=a[k].split(/\n\s*\n/).map(block=>{const corrected=correctAcademicSpelling(block,!!nativeItalics?.[block.replace(/\[\^\d+\]/g,'')]?.length);edits.push(...corrected.edits);return corrected.text;}).join('\n\n');
   }
   a.qualityEdits=[...new Set(edits)];
  }
  if(options.academicQuality&&options.simpleExtractive){
   // Source selection has already been verified. Only safe presentation edits:
   // preserve cited paragraphs, original italic ranges and native tables.
   a.metadata.prodi=formatProgramName(a.metadata.prodi||'');
   const narrative=narrativeObjectives(a.pendahuluan,a.sourceItalicRanges,a.abstract.abstrakIndo);
   a.pendahuluan=narrative.text;
   if(narrative.changed)warnings.push('Daftar tujuan penelitian dirapikan menjadi narasi berdasarkan sumber asli.');
   for(const k of ['pendahuluan','metode'] as const)a[k]=a[k].split(/\\n\\s*\\n/).filter(s=>a.sourceItalicRanges?.[s.replace(/\\[\\^\\d+\\]/g,'')]?.length||!isThesisSubheading(s,k)).join('\\n\\n');
  }else if(options.academicQuality){warnings.push(...applyAcademicV14(a));}
  const synced=syncArticleReferences(a,a.sourceBibliography||a.daftarPustaka);
  a.daftarPustaka=synced.references;
  a.selectedModel=engine;a.translationEngine=translationEngine;
 };
 applyTranslation(result.article);
 let pageCount:number|null=null;
 const target=Math.max(8,Math.min(30,input.targetLengthPages||16));
 if(options.measure && !missingArticleSections(result.article).length){
  let best:{result:typeof result;pages:number}|undefined;
  for(let attempt=0;attempt<3;attempt++){
   try{
    options.status?.('Optimasi halaman hasil render Word/PDF ('+(attempt+1)+'/3)...');
    const pages=await options.measure(result.article);
    if(!Number.isInteger(pages)||pages<1)throw Error('Jumlah halaman tidak valid.');
    if(!best||Math.abs(pages-target)<Math.abs(best.pages-target))best={result,pages};
    if(pages===target||(target===16 && Math.abs(pages-target)<=1)||attempt===2)break;
    const next=nextMeasuredBudgetScale(scale,target,pages);
    if(Math.abs(next-scale)<.025)break;
    scale=next;
    const candidate=restoreUploadedAbstract(buildExtractiveArticle(source,{academicQuality:options.academicQuality,selectionScale:scale,preferredParagraphs,geminiPriority}));
    applyTranslation(candidate.article);
    if(geminiPriority)assertSelectionDoesNotWorsenReferences(result.article,candidate.article);
    if(['pendahuluan','metode','hasil','pembahasan','kesimpulan'].some(k=>!String((candidate.article as any)[k]||'').trim()))break;
    result=candidate;
   }catch(error){warnings.push('Pengukuran halaman belum selesai: '+String((error as Error)?.message||error));break;}
  }
  if(best){result=best.result;pageCount=best.pages;if(Math.abs(pageCount-target)>(target===16?1:0))warnings.push('Hasil terukur '+pageCount+' halaman; target '+target+' belum tercapai setelah penyesuaian panjang artikel.');}
 }
 const article=result.article;
 const finalReferences=syncArticleReferences(article,article.sourceBibliography||article.daftarPustaka);
 article.daftarPustaka=finalReferences.references;
 warnings.push(...finalReferences.unmatched);
 if(options.academicQuality)warnings.push(...articleIntegrityWarnings(article));
 if(article.qualityEdits?.length)warnings.push('Koreksi ejaan terbatas: '+article.qualityEdits.join('; ')+'. Kutipan, angka, footnote dan judul pustaka tidak dikoreksi otomatis.');
 article.selectedModel=engine;
 const body={pendahuluan:article.pendahuluan,metode:article.metode,hasil:article.hasil,pembahasan:article.pembahasan,kesimpulan:article.kesimpulan};
 const missing=missingArticleSections(article);
 if(!article.abstract.abstrakIndo?.trim())warnings.push('Abstrak Indonesia belum dapat dipulihkan dari sumber. Draf artikel tetap tersedia; isi abstrak asli melalui editor sebelum publikasi.');
 if(missing.length)warnings.push('Bagian sumber belum lengkap: '+missing.join(', ')+'. Lengkapi dari skripsi asli di pratinjau sebelum mengunduh.');
 if(article.abstractEnglishFallback)warnings.push('Abstract Inggris dan Keywords sementara memakai teks Indonesia karena penerjemahan belum berhasil. Artikel tetap dapat diunduh; terjemahkan sebelum publikasi.');
 if(!article.abstract.abstrakEnglish?.trim()&&!options.allowMissingEnglish)warnings.push('Abstract Inggris dan abstrak sumber belum tersedia. Artikel tetap dapat diunduh; lengkapi sebelum publikasi.');
 if(!article.abstract.keywordsIndo?.length||(!!article.abstract.abstrakEnglish?.trim()&&!article.abstract.keywordsEnglish?.length))warnings.push('Kata kunci yang tidak tersedia pada sumber harus dilengkapi manual.');
 if(/\[\^\d+\]/.test([article.abstract.abstrakIndo,article.abstract.abstrakEnglish,...article.daftarPustaka].join('\n')))throw Error('Footnote pada abstrak/daftar pustaka memerlukan penanganan native Link 6; jangan ekspor dengan posisi yang hilang.');
 validateLocalMarkers(body,article.footnotes);
 assertArticleBodyStructure(body);
 const sourceFootnotes=source.sourceFootnotes||{};
 const requiresSourceReview=
  warnings.some(w=>w.startsWith('Periksa data skripsi')) ||
  missing.length>0 || !input.originalFile?.name.toLowerCase().endsWith('.docx') ||
  Object.keys(sourceFootnotes).length>0 || article.footnotes.length>0 || input.footnoteStyle!=='apa' ||
  !article.abstract.abstrakIndo?.trim() || !article.abstract.keywordsIndo?.length ||
  article.abstractEnglishFallback===true ||
  (!options.allowMissingEnglish && (!article.abstract.abstrakEnglish?.trim() || !article.abstract.keywordsEnglish?.length)) ||
  result.warnings.some(w=>/^(?:DRAF ABSTRAK|Hasil dan Pembahasan dipisahkan|Metode perlu diperiksa|Fokus temuan belum|Pembahasan:)/.test(w));
 const consolidated=[...new Set([...warnings,...result.warnings])].filter(w=>!(missing.includes('pembahasan')&&/^(?:Bagian PEMBAHASAN tidak tersedia|Heading PEMBAHASAN tidak ditemukan)/.test(w)));
 return {article,pageCount,requiresSourceReview,warnings:consolidated,sourceFootnotes};
}

export function missingArticleSections(article: JournalArticle): string[] {
 const sections = {
  pendahuluan: article.pendahuluan, metode: article.metode, hasil: article.hasil,
  pembahasan: article.pembahasan, kesimpulan: article.kesimpulan,
  'daftar pustaka': article.daftarPustaka.join(' '),
 };
 return Object.entries(sections).filter(([,text])=>!text.trim()).map(([name])=>name);
}
