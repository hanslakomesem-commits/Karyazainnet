import {academicSentences,validateOrganizationNames} from './academicV14';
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
 validateOrganizationNames(source.abstrakIndo,translated.abstractEn);
 if(source.abstrakIndo.trim()===translated.abstractEn.trim())throw Error('Penerjemah mengembalikan teks Indonesia tanpa perubahan.');
}


// Each server call starts one bounded CPU translation. Keep paragraphs in order
// and translate keywords only once, even when a long abstract needs several calls.
export async function translateAbstractInParts(
  source: JournalAbstract,
  translate: (part: JournalAbstract) => Promise<TranslationResult>,
): Promise<TranslationResult> {
  const result: TranslationResult = {abstractEn: '', keywordsEn: []};
  const paragraphs: string[] = [];
  const sourceParagraphs = source.abstrakIndo.split(/\n\s*\n/).filter(p => p.trim());
  if (sourceParagraphs.some(p => p.trim().length < 20)) {
    const whole = await translate(source);
    validateAbstractTranslation(source, whole);
    return whole;
  }
  for (const paragraph of sourceParagraphs) {
    const chunks: string[] = [];
    for (const sentence of academicSentences(paragraph)) {
      const i = chunks.length - 1;
      if (i >= 0 && (chunks[i].length + sentence.length < 800 || chunks[i].length < 20 || sentence.length < 20)) chunks[i] += ' ' + sentence;
      else chunks.push(sentence);
    }
    const translated: string[] = [];
    for (const chunk of chunks) {
      const first = paragraphs.length === 0 && translated.length === 0;
      const part = {...source, abstrakIndo: chunk, keywordsIndo: first ? source.keywordsIndo : []};
      const response = await translate(part);
      if (!response.abstractEn?.trim() ||
        normalizedNumbers(chunk,'id').join('|') !== normalizedNumbers(response.abstractEn,'en').join('|')) {
        throw Error('Bagian terjemahan kosong atau angka pada paragraf berubah. Periksa abstrak sumber.');
      }
      if (first) result.keywordsEn = response.keywordsEn;
      translated.push(response.abstractEn.trim());
    }
    paragraphs.push(translated.join(' '));
  }
  result.abstractEn = paragraphs.join('\n\n');
  validateAbstractTranslation(source, result);
  return result;
}
