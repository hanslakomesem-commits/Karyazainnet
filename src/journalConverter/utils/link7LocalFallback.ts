import { readDocx } from '../../lib/docx-engine';
import { analyzeThesis, generatePlan } from '../../lib/article-ai';
import { buildExtractiveArticle } from './extractiveArticle';
import { extractDocxSource } from './extractDocxSource';
import { validateLocalMarkers } from '../../lib/hybridArticle';
import type { SkripsiInput } from '../types/journal';
const norm=(v:string)=>v.replace(/\s+/g,' ').trim().toLocaleLowerCase('id-ID');
export async function buildLink7LocalFallback(input:SkripsiInput){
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
 const scale=Math.max(.5,Math.min(2.5,(input.targetLengthPages||16)/16));
 const result=buildExtractiveArticle(source,{selectionScale:scale,preferredParagraphs});
 const article=result.article;
 article.selectedModel='local-link6-fallback';
 const body={pendahuluan:article.pendahuluan,metode:article.metode,hasil:article.hasil,pembahasan:article.pembahasan,kesimpulan:article.kesimpulan};
 const missing=Object.entries(body).filter(([,v])=>!v.trim()).map(([k])=>k);
 if(!article.abstract.abstrakIndo?.trim())missing.push('abstrak Indonesia');
 if(!article.daftarPustaka.length)missing.push('daftar pustaka');
 if(missing.length)throw Error('Bagian sumber belum lengkap: '+missing.join(', ')+'. Mesin lokal tidak membuat isi rekaan.');
 if(!article.abstract.abstrakEnglish?.trim())warnings.push('Abstract Inggris tidak terdapat dalam sumber; isi terjemahan yang telah diperiksa secara manual sebelum ekspor.');
 if(!article.abstract.keywordsIndo?.length||!article.abstract.keywordsEnglish?.length)warnings.push('Kata kunci yang tidak tersedia pada sumber harus dilengkapi manual.');
 if(/\[\^\d+\]/.test([article.abstract.abstrakIndo,article.abstract.abstrakEnglish,...article.daftarPustaka].join('\n')))throw Error('Footnote pada abstrak/daftar pustaka memerlukan penanganan native Link 6; jangan ekspor dengan posisi yang hilang.');
 validateLocalMarkers(body,article.footnotes);
 return {article,warnings:[...new Set([...warnings,...result.warnings])],sourceFootnotes:source.sourceFootnotes||{}};
}
