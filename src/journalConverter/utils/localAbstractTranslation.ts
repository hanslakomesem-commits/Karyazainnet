import type {JournalAbstract} from '../types/journal';
export type TranslationResult={abstractEn:string;keywordsEn:string[]};
export async function translateInBrowser(abstract:JournalAbstract):Promise<TranslationResult>{
 const api=(globalThis as any).Translator;
 if(!api?.availability||!api?.create)throw Error('Penerjemah lokal browser tidak tersedia.');
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),20000);
 const opts={sourceLanguage:'id',targetLanguage:'en'};
 let translator:any;
 try{
 // Do not initiate a large model download or ask for a user gesture mid-generation.
 const bounded=<T,>(promise:Promise<T>):Promise<T>=>new Promise((resolve,reject)=>{const stop=()=>reject(Error('Penerjemah browser melewati batas waktu.'));if(controller.signal.aborted){stop();return;}controller.signal.addEventListener('abort',stop,{once:true});Promise.resolve(promise).then(resolve,reject).finally(()=>controller.signal.removeEventListener('abort',stop));});
 if(await bounded(api.availability(opts))!=='available')throw Error('Model penerjemah lokal belum terpasang.');
 const creation=Promise.resolve(api.create({...opts,signal:controller.signal}));
 creation.then((value:any)=>{if(controller.signal.aborted)value?.destroy?.();}).catch(()=>{});
 translator=await bounded(creation);
  const abstractEn=await bounded<string>(translator.translate(abstract.abstrakIndo,{signal:controller.signal}));
  const keywordsEn:string[]=[];
  for(const word of abstract.keywordsIndo)keywordsEn.push(await bounded<string>(translator.translate(word,{signal:controller.signal})));
  if(!abstractEn?.trim()||keywordsEn.some(x=>!x.trim()))throw Error('Terjemahan lokal kosong.');
  return {abstractEn,keywordsEn};
 }finally{clearTimeout(timer);translator?.destroy?.();}
}
export function validateAbstractTranslation(source:Pick<JournalAbstract,'abstrakIndo'|'keywordsIndo'>,translated:TranslationResult):void{
 if(typeof translated?.abstractEn!=='string'||translated.abstractEn.trim().length<30||!Array.isArray(translated.keywordsEn)||translated.keywordsEn.length!==source.keywordsIndo.length||translated.keywordsEn.some(x=>typeof x!=='string'||!x.trim()))throw Error('Hasil penerjemahan tidak lengkap.');
 const nums=(t:string)=>(t.match(/\d+(?:[.,]\d+)*/g)||[]).map(v=>v.replace(/[.,]/g,'')).sort().join('|');
 if(nums(source.abstrakIndo)!==nums(translated.abstractEn))throw Error('Angka pada terjemahan berubah; perlu pemeriksaan manual.');
 if(source.abstrakIndo.trim()===translated.abstractEn.trim())throw Error('Penerjemah mengembalikan teks Indonesia tanpa perubahan.');
}
