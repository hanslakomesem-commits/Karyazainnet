import type {JournalAbstract} from '../types/journal';
export type TranslationResult={abstractEn:string;keywordsEn:string[]};
export async function translateInBrowser(abstract:JournalAbstract):Promise<TranslationResult>{
 const api=(globalThis as any).Translator;
 if(!api?.availability||!api?.create)throw Error('Penerjemah lokal browser tidak tersedia.');
 const opts={sourceLanguage:'id',targetLanguage:'en'};
 // Do not initiate a large model download or ask for a user gesture mid-generation.
 if(await api.availability(opts)!=='available')throw Error('Model penerjemah lokal belum terpasang.');
 const translator=await api.create(opts);
 try{
  const abstractEn=await translator.translate(abstract.abstrakIndo);
  const keywordsEn:string[]=[];
  for(const word of abstract.keywordsIndo)keywordsEn.push(await translator.translate(word));
  if(!abstractEn?.trim()||keywordsEn.some(x=>!x.trim()))throw Error('Terjemahan lokal kosong.');
  return {abstractEn,keywordsEn};
 }finally{translator.destroy?.();}
}
export function validateAbstractTranslation(source:JournalAbstract,translated:TranslationResult):void{
 if(typeof translated?.abstractEn!=='string'||translated.abstractEn.trim().length<30||!Array.isArray(translated.keywordsEn)||translated.keywordsEn.length!==source.keywordsIndo.length||translated.keywordsEn.some(x=>typeof x!=='string'||!x.trim()))throw Error('Hasil penerjemahan tidak lengkap.');
 const nums=(t:string)=>(t.match(/\d+(?:[.,]\d+)*/g)||[]).map(v=>v.replace(/[.,]/g,'')).sort().join('|');
 if(nums(source.abstrakIndo)!==nums(translated.abstractEn))throw Error('Angka pada terjemahan berubah; perlu pemeriksaan manual.');
 if(source.abstrakIndo.trim()===translated.abstractEn.trim())throw Error('Penerjemah mengembalikan teks Indonesia tanpa perubahan.');
}
