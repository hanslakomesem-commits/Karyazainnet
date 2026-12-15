import type {JournalAbstract} from '../types/journal';
export type AbstractLanguage='id-only'|'en-only'|'bilingual';
type Rule={id?:unknown;abstractLanguage?:unknown;fields?:Record<string,unknown>;table?:unknown[][];textboxes?:unknown[][]};
export function requiredAbstracts(language:AbstractLanguage){
 return language==='id-only'?['abstrakIndo'] as const:language==='en-only'?['abstrakEnglish'] as const:['abstrakIndo','abstrakEnglish'] as const;
}
// Verify the language declaration against mapped Word fields. The custom
// RABBANI native table is filled by a dedicated renderer, not ordinary slots.
export function mappedAbstractLanguage(rule:Rule):AbstractLanguage{
 if(rule.id==='rabbani'&&rule.abstractLanguage==='id-only')return 'id-only';
 const slots=[...Object.values(rule.fields||{}),...(rule.table||[]).map(a=>a.at(-1)),...(rule.textboxes||[]).map(a=>a.at(-1))].map(String);
 const id=slots.some(s=>/^abstractId(?:Brackets)?$/.test(s));
 const en=slots.some(s=>/^abstractEn(?:Label|Prefix)?$/.test(s));
 if(!id&&!en)throw Error('Pemetaan abstrak master jurnal tidak ditemukan.');
 return id&&en?'bilingual':id?'id-only':'en-only';
}
export function assertTemplateAbstractPolicy(language:AbstractLanguage,rule:Rule){
 if(rule.abstractLanguage!==language||mappedAbstractLanguage(rule)!==language)throw Error('Konfigurasi bahasa abstrak jurnal tidak sinkron dengan master. Muat ulang website; jangan unduh template yang salah.');
}
export const normalizeTemplateText=(s:string)=>s.replace(/\[\^\d+\]/g,'').normalize('NFKC').replace(/[^\p{L}\p{N},.%+-]/gu,'').toLowerCase();
export function renderedAbstractWarnings(text:string,abstract:Pick<JournalAbstract,'abstrakIndo'|'abstrakEnglish'>,language:AbstractLanguage){
 const warnings:string[]=[];
 const actual=normalizeTemplateText(text);
 for(const key of requiredAbstracts(language)){
  const expected=abstract[key]?.trim();
  // Missing source translation retains the existing editable draft policy.
  // Nonempty source text must survive completely, not merely its first sentence.
  if(expected&&!actual.includes(normalizeTemplateText(expected)))warnings.push('Validasi template: '+(key==='abstrakIndo'?'Abstrak Indonesia':'Abstract Inggris')+' lengkap tidak ditemukan. Periksa sebelum publikasi.');
 }
 return warnings;
}
export function assertRenderedAbstracts(text:string,abstract:Pick<JournalAbstract,'abstrakIndo'|'abstrakEnglish'>,language:AbstractLanguage){const warnings=renderedAbstractWarnings(text,abstract,language);if(warnings.length)throw Error(warnings.join(' '));}

/** On translation failure, bilingual output keeps only the real Indonesian block.
 * English-only masters retain the Indonesian source in their sole abstract slot.
 * Do not put editing instructions or fake translations into a student document. */
export function abstractExportFields(language:AbstractLanguage,metadata:Record<string,string>){
 const fields={...metadata};
 const fallback=fields.abstractEnglishFallback==='1' && fields.abstractEn?.trim()===fields.abstractId?.trim();
 const missing=!fields.abstractEn?.trim()||/^\[?Lengkapi abstrak bahasa Inggris\]?$/i.test(fields.abstractEn.trim());
 const omit=language==='id-only'||(language==='bilingual'&&(fallback||missing))||(language==='en-only'&&missing&&!fields.abstractId?.trim());
 if(omit){fields.abstractEn='';fields.keywordsEn='';fields.omitEnglishAbstract='1';}
 else if(language==='en-only'&&missing){fields.abstractEn=fields.abstractId;fields.keywordsEn=fields.keywordsId||'';fields.abstractEnglishFallback='1';}
 if(/^\[?Lengkapi kata kunci bahasa Inggris\]?$/i.test((fields.keywordsEn||'').trim()))fields.keywordsEn='';
 return fields;
}


// A local recovery draft must never discard the only available source abstract.
// An English-only journal still needs the original Indonesian content if there
// is no translation. Label the language honestly inside the native master slot.
export function recoveryAbstractExportFields(language:AbstractLanguage,metadata:Record<string,string>){
 const fields=abstractExportFields(language,metadata);
 if(language==='en-only'&&fields.abstractEnglishFallback==='1'&&fields.abstractId?.trim()){
  fields.abstractEn='Abstrak (Bahasa Indonesia): '+fields.abstractId.trim();
  fields.keywordsEn=fields.keywordsId?.trim()?'Kata kunci: '+fields.keywordsId.trim():'';
  delete fields.omitEnglishAbstract;
 }
 return fields;
}
