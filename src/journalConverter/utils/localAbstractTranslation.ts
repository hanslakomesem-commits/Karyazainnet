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
function normalizedNumbers(text: string, language: 'id' | 'en'): string[] {
 const thousands = language === 'id' ? '.' : ',';
 const decimal = language === 'id' ? ',' : '.';
 return Array.from(text.matchAll(/[+\-−]?\d+(?:[.,]\d+)*/g), match => {
  const value = match[0].replace(/^[+\-−]/, '');
  const signed = /^[\-−]/.test(match[0]) && !/\d/.test(text[(match.index ?? 0)-1] || '');
  const groupPattern = thousands === '.' ? /^\d{1,3}(?:\.\d{3})+$/ : /^\d{1,3}(?:,\d{3})+$/;
  const [whole, fraction] = value.split(decimal);
  let normalized = value;
  if (groupPattern.test(whole) && (fraction === undefined || /^\d+$/.test(fraction))) {
   normalized = whole.replaceAll(thousands, '') + (fraction === undefined ? '' : '.' + fraction);
  } else if (/^\d+[.,]\d+$/.test(value)) {
   normalized = value.replace(',', '.');
  }
  return (signed ? '-' : '') + normalized;
 }).sort();
}

export function validateAbstractTranslation(source:Pick<JournalAbstract,'abstrakIndo'|'keywordsIndo'>,translated:TranslationResult):void{
 if(typeof translated?.abstractEn!=='string'||translated.abstractEn.trim().length<30||!Array.isArray(translated.keywordsEn)||translated.keywordsEn.length!==source.keywordsIndo.length||translated.keywordsEn.some(x=>typeof x!=='string'||!x.trim()))throw Error('Hasil penerjemahan tidak lengkap.');
 if(normalizedNumbers(source.abstrakIndo,'id').join('|')!==normalizedNumbers(translated.abstractEn,'en').join('|'))throw Error('Angka pada terjemahan berubah; perlu pemeriksaan manual.');
 if(source.abstrakIndo.trim()===translated.abstractEn.trim())throw Error('Penerjemah mengembalikan teks Indonesia tanpa perubahan.');
}
