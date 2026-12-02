import {nextMeasuredBudgetScale,recoverLocalAbstract} from '../../lib/articleFallbackGuards';
import {translateInBrowser,validateAbstractTranslation,type TranslationResult} from './localAbstractTranslation';
import type {JournalArticle,JournalAbstract} from '../types/journal';
import { readDocx } from '../../lib/docx-engine';
import { analyzeThesis, generatePlan } from '../../lib/article-ai';
import { buildExtractiveArticle } from './extractiveArticle';
import { extractDocxSource } from './extractDocxSource';
import { validateLocalMarkers } from '../../lib/hybridArticle';
import type { SkripsiInput } from '../types/journal';
const norm=(v:string)=>v.replace(/\s+/g,' ').trim().toLocaleLowerCase('id-ID');
export async function buildLink7LocalFallback(input:SkripsiInput,options:{translate?:(a:JournalAbstract)=>Promise<TranslationResult>;measure?:(a:JournalArticle)=>Promise<number>;allowMissingEnglish?:boolean;status?:(m:string)=>void}={}){
 let source=input;
 const warnings=['MODE CADANGAN LOKAL — Gemini tidak tersedia. Seluruh artikel disusun ulang dari sumber, bukan menggabungkan potongan AI dengan nomor footnote berbeda. Tidak ada parafrase atau terjemahan rekaan.'];
 let preferredParagraphs:Record<string,Set<string>>|undefined;
 if(input.originalFile?.name.toLowerCase().endsWith('.docx')){
  // Use actual native source and the Link6 analysis/selection, not its UI or checkout.
  const native=await extractDocxSource(input.originalFile);
  source={...input,...native};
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
     if(original?.type==='table')warnings.push('Tabel terpilih Link 6 perlu diperiksa dari Word asli; representasi cadangan Link 7 berbasis teks.');
    }
    for(const key of keys)preferredParagraphs[key]=chosen;
   }
   warnings.push('Analisis dan prioritas paragraf memakai mesin lokal Link 6; pemisahan Hasil/Pembahasan serta paket unduhan tetap Link 7.');
  }catch(err){warnings.push('Pemetaan Link 6 tidak dapat digunakan; mesin seleksi teks asli Link 7 digunakan. '+String((err as Error)?.message||err));}
 }else warnings.push('Sumber bukan DOCX asli. Posisi footnote asli pada PDF/TXT belum dapat dijamin; unggah Word asli untuk verifikasi dan ZIP.');
 let scale=1;
 const restoreUploadedAbstract=(candidate:ReturnType<typeof buildExtractiveArticle>)=>{
  if(!candidate.article.abstract.abstrakIndo.trim()||candidate.warnings.some(w=>w.startsWith('DRAF ABSTRAK INDONESIA'))){
   const recovered=recoverLocalAbstract(input.rawText||'',input.metadata.nama,'abstrakIndo');
   // Only use raw upload extraction for abstract, never to overwrite native note anchors.
   if(recovered.body&&!/\[\^\d+\]/.test(recovered.body)){
    candidate.article.abstract.abstrakIndo=recovered.body;
    candidate.article.abstract.keywordsIndo=recovered.keywords;
    candidate.warnings=candidate.warnings.filter(w=>!w.startsWith('DRAF ABSTRAK INDONESIA'));
    candidate.warnings.push('Abstrak Indonesia dipulihkan dari hasil pembacaan awal berkas.');
   }
  }
  return candidate;
 };
 let result=restoreUploadedAbstract(buildExtractiveArticle(source,{selectionScale:scale,preferredParagraphs}));
 let translation:TranslationResult|undefined;
 if(result.article.abstract.abstrakIndo?.trim()&&!result.article.abstract.abstrakEnglish?.trim()&&!options.allowMissingEnglish){
  options.status?.('Mencoba penerjemah cadangan untuk abstrak dan kata kunci...');
  try{
   try{translation=await translateInBrowser(result.article.abstract);validateAbstractTranslation(result.article.abstract,translation);}
   catch{if(!options.translate)throw Error('Penerjemah cadangan belum tersedia.');translation=await options.translate(result.article.abstract);validateAbstractTranslation(result.article.abstract,translation);}
   warnings.push('Abstract Inggris dan Keywords diterjemahkan dari abstrak asli melalui penerjemah cadangan. Periksa terjemahan sebelum publikasi.');
  }catch(error){translation=undefined;warnings.push('Penerjemah cadangan belum berhasil: '+String((error as Error)?.message||error));}
 }
 const applyTranslation=(a:JournalArticle)=>{
  if(translation){a.abstract.abstrakEnglish=translation.abstractEn;a.abstract.keywordsEnglish=translation.keywordsEn;}
  a.selectedModel='local-link6-fallback';
 };
 applyTranslation(result.article);
 let pageCount:number|null=null;
 const target=Math.max(8,Math.min(30,input.targetLengthPages||18));
 if(options.measure){
  let best:{result:typeof result;pages:number}|undefined;
  for(let attempt=0;attempt<3;attempt++){
   try{
    options.status?.('Optimasi halaman hasil render Word/PDF ('+(attempt+1)+'/3)...');
    const pages=await options.measure(result.article);
    if(!Number.isInteger(pages)||pages<1)throw Error('Jumlah halaman tidak valid.');
    if(!best||Math.abs(pages-target)<Math.abs(best.pages-target))best={result,pages};
    if(pages===target||attempt===2)break;
    const next=nextMeasuredBudgetScale(scale,target,pages);
    if(Math.abs(next-scale)<.025)break;
    scale=next;
    const candidate=restoreUploadedAbstract(buildExtractiveArticle(source,{selectionScale:scale,preferredParagraphs}));
    applyTranslation(candidate.article);
    if(['pendahuluan','metode','hasil','pembahasan','kesimpulan'].some(k=>!String((candidate.article as any)[k]||'').trim()))break;
    result=candidate;
   }catch(error){warnings.push('Pengukuran halaman belum selesai: '+String((error as Error)?.message||error));break;}
  }
  if(best){result=best.result;pageCount=best.pages;if(pageCount!==target)warnings.push('Hasil terukur '+pageCount+' halaman; target '+target+' belum tercapai tanpa mengubah isi sumber.');}
 }
 const article=result.article;
 article.selectedModel='local-link6-fallback';
 const body={pendahuluan:article.pendahuluan,metode:article.metode,hasil:article.hasil,pembahasan:article.pembahasan,kesimpulan:article.kesimpulan};
 const missing=Object.entries(body).filter(([,v])=>!v.trim()).map(([k])=>k);
 if(!article.abstract.abstrakIndo?.trim())warnings.push('Abstrak Indonesia belum dapat dipulihkan dari sumber. Draf artikel tetap tersedia; isi abstrak asli melalui editor sebelum publikasi.');
 if(!article.daftarPustaka.length)missing.push('daftar pustaka');
 if(missing.length)throw Error('Bagian sumber belum lengkap: '+missing.join(', ')+'. Mesin lokal tidak membuat isi rekaan.');
 if(!article.abstract.abstrakEnglish?.trim()&&!options.allowMissingEnglish){article.abstract.abstrakEnglish='';article.abstract.keywordsEnglish=[];warnings.push('Penerjemah cadangan belum menghasilkan Abstract Inggris. Artikel tetap dapat diunduh tanpa Abstract dan Keywords Inggris. Lengkapi sebelum publikasi jika diwajibkan jurnal.');}
 if(!article.abstract.keywordsIndo?.length||(!!article.abstract.abstrakEnglish?.trim()&&!article.abstract.keywordsEnglish?.length))warnings.push('Kata kunci yang tidak tersedia pada sumber harus dilengkapi manual.');
 if(/\[\^\d+\]/.test([article.abstract.abstrakIndo,article.abstract.abstrakEnglish,...article.daftarPustaka].join('\n')))throw Error('Footnote pada abstrak/daftar pustaka memerlukan penanganan native Link 6; jangan ekspor dengan posisi yang hilang.');
 validateLocalMarkers(body,article.footnotes);
 return {article,pageCount,warnings:[...new Set([...warnings,...result.warnings])],sourceFootnotes:source.sourceFootnotes||{}};
}
