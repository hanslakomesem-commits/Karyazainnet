import {interviewLead,verseLead,qualitativeTopic} from './documentReconstruction';
import {academicSentences,removableArticleHeading,validateOrganizationNames} from './academicV14';
import type {JournalArticle} from '../types/journal';
import {JOURNAL_MASTER_CATALOG,findJournalMaster} from '../data/journalTemplatesCatalog';
import {isSourceTable} from './sourceTable';
export const wordCount=(s:string)=>s.trim().split(/\s+/).filter(Boolean).length;
const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const plain=(s:string)=>s.replace(/^\s*(?:[A-Z][.)]|\d+(?:\.\d+)*[.)]|[IVX]+[.)])\s+/i,'').trim();
const marked=(s:string)=>/\[\^\d+\]/.test(s);
export const methodGroups:Record<string,RegExp>={
 pendekatan:/\b(?:penelitian hukum empiris|yuridis sosiologis|yuridis empiris|pendekatan|jenis|desain|rancangan)\s+(?:penelitian|kualitatif|kuantitatif)|\b(?:kualitatif|kuantitatif|mixed methods|studi kasus|field research)\b/i,
 lokasi:/\b(?:lokasi|tempat|waktu)\s+penelitian\b|\bpenelitian (?:dilakukan|dilaksanakan|berlangsung) di\b/i,
 informan:/\b(?:sumber data|informan|narasumber|subjek penelitian|populasi|sampel|partisipan|responden|data primer|data sekunder)\b/i,
 pengumpulan:/\b(?:teknik|prosedur|metode)\s+pengumpulan data\b|\b(?:observasi|wawancara|dokumentasi|kuesioner|angket|instrumen)\b/i,
 analisis:/\b(?:analisis data|reduksi data|penyajian data|penarikan kesimpulan|regresi|uji hipotesis|pengkodean|coding)\b/i,
 keabsahan:/\b(?:keabsahan|validitas|reliabilitas|triangulasi|member check|uji instrumen)\b/i
};
export const normativeMethodGroups:Record<string,RegExp>={
 pendekatan:/\b(?:yuridis[-\s]+normatif|hukum normatif|penelitian normatif|doktrinal|pendekatan (?:perundang-undangan|konseptual|kasus|historis|komparatif)|statute approach|conceptual approach)\b/i,
 bahanHukum:/\b(?:bahan hukum|sumber hukum|bahan pustaka|data sekunder)\b/i,
 pengumpulan:/\b(?:studi (?:kepustakaan|pustaka|dokumen)|penelusuran bahan hukum|pengumpulan bahan hukum|kajian kepustakaan|library research)\b/i,
 analisis:/\b(?:analisis (?:bahan hukum|kualitatif|yuridis|normatif|preskriptif|deduktif)|(?:dianalisis|menganalisis)|interpretasi hukum|penafsiran hukum|deduktif)\b/i
};
export function methodProfile(text:string){return /\b(?:yuridis[-\s]+normatif|hukum normatif|penelitian normatif|doktrinal|normative legal research)\b/i.test(text)&&!/\b(?:yuridis[-\s]+empiris|socio[-\s]+legal|penelitian hukum empiris|normatif[-\s]+empiris)\b/i.test(text)?normativeMethodGroups:methodGroups;}
export function methodCoverage(text:string){const groups=methodProfile(text);return Object.keys(groups).filter(k=>groups[k].test(text));}
export function topicHeading(s:string){
 const h=plain(s);
 return qualitativeTopic(h)||wordCount(h)>=3&&wordCount(h)<=24&&!marked(s)&&!/[.!?;]$/.test(h)&&/^(?:strategi|faktor (?:pendukung|penghambat)|kendala|upaya|pengaruh|hubungan|peran|dampak|kontribusi|efektivitas|implementasi|analisis|pelaksanaan|penerapan|bagi (?:guru|siswa|sekolah|peneliti))\b/i.test(h);
}
export function isThesisSubheading(s:string,section:string){
 if(marked(s)||isSourceTable(s))return false;
 if(section==='metode'&&removableArticleHeading(s,section))return true;
 const h=plain(s).replace(/[:.]$/,'');
 return section==='pendahuluan'&&/^(?:konteks penelitian|latar belakang(?: masalah)?|rumusan masalah|fokus penelitian|tujuan penelitian|manfaat penelitian|kegunaan penelitian)$/i.test(h)||
 section==='metode'&&/^(?:kehadiran peneliti|jenis dan pendekatan penelitian|pendekatan dan jenis penelitian|lokasi penelitian|sumber data|(?:teknik|prosedur) pengumpulan data|sumber data primer|sumber data sekunder|teknik analisis data|pengecekan keabsahan data|pengecekan keabsahan temuan|keabsahan data|tahap[- ]tahap penelitian|triangulasi(?: metode| sumber| teknik| waktu)?)$/i.test(h);
}
export const dependent=(s:string)=>/^(?:hal (?:tersebut|ini)|temuan (?:tersebut|ini)|hasil (?:tersebut|ini)|pernyataan (?:tersebut|ini))\b.{0,100}\b(?:sejalan|sesuai|selaras|mendukung|bertentangan|berbeda|konsisten)/i.test(s);
export const theory=(s:string)=>marked(s)||/\b(?:menurut|teori|penelitian terdahulu|penelitian sebelumnya|literatur|konsep)\b/i.test(s);
export const field=(s:string)=>/\b(?:hasil (?:wawancara|observasi)|berdasarkan (?:hasil )?(?:wawancara|observasi)|menurut (?:informan|narasumber)|kutipan wawancara)\b/i.test(s);
const focus:Record<string,RegExp>={strategi:/\b(?:strategi|upaya|penerapan|implementasi)\b/i,pendukung:/\b(?:faktor pendukung|dukungan)\b/i,penghambat:/\b(?:faktor penghambat|hambatan|kendala)\b/i,afektif:/\bafektif\b/i,inkuiri:/\b(?:inkuiri|inquiri|inquiry)\b/i,ekspositori:/\bekspositori\b/i,masalah:/\b(?:berbasis masalah|problem.based learning|SPBM|SPMB|PBL)\b/i,kooperatif:/\b(?:kooperatif|koorporatif|cooperative)\b/i,kontekstual:/\b(?:kontekstual|contextual teaching|CTL)\b/i};
export const focusCategories=(s:string)=>Object.keys(focus).filter(k=>focus[k].test(s));
export type QualityBlock={text:string;sourceIndex:number;chapter:number;advice?:boolean};
export function dedupeOriginal<T extends QualityBlock>(blocks:T[]):T[]{
 const seen=new Set<string>();return blocks.filter(b=>{
 if(marked(b.text)||isSourceTable(b.text)||topicHeading(b.text)||wordCount(b.text)<8)return true;
 const k=b.chapter+':'+!!b.advice+':'+norm(b.text);if(seen.has(k))return false;seen.add(k);return true;
 });
}
export function recoverCoverage<T extends QualityBlock>(pool:T[],selected:T[],section:string):T[]{
 const keep=new Set(selected.map(b=>b.sourceIndex));
 const eligible=(b:T)=>!isThesisSubheading(b.text,section)&&!topicHeading(b.text)&&!isSourceTable(b.text)&&wordCount(b.text)>=8;
 const prose=pool.filter(eligible);
 const pick=(c:T[])=>{if(c.length&&!c.some(b=>keep.has(b.sourceIndex)))keep.add(c[0].sourceIndex);};
 if(section==='metode')for(const pattern of Object.values(methodProfile(prose.map(b=>b.text).join(' ')))){
 const matches=prose.filter(b=>pattern.test(b.text));const concrete=matches.filter(b=>/\b(?:penelitian ini|dilakukan|digunakan|dikumpulkan|melalui|terdiri|dipilih|diperoleh|diterapkan)\b/i.test(b.text));pick(concrete.length?concrete:matches);
 }
 if(section==='pendahuluan'){
 // Preserve each original comparison of prior studies and its research gap,
 // rather than selecting only one across the whole introduction.
 for(let i=0;i<pool.length;i++){
  const b=pool[i];
  if(!eligible(b)||!/\b(?:research gap|kesenjangan penelitian|ketidak\s*konsistenan|perbedaan hasil penelitian|perbedaan hasil|inkonsistensi)\b/i.test(b.text))continue;
  keep.add(b.sourceIndex);
  if(/^(?:hal ini|perbedaan|hasil tersebut|temuan tersebut|ketidakkonsistenan)/i.test(b.text)&&i>0&&eligible(pool[i-1])&&theory(pool[i-1].text))keep.add(pool[i-1].sourceIndex);
 }
 for(const pattern of [/\b(?:tujuan penelitian|untuk mengetahui|bertujuan|fokus penelitian)\b/i,/\b(?:penelitian terdahulu|penelitian sebelumnya|kesenjangan|belum banyak|belum diteliti|perbedaan penelitian)\b/i])pick(prose.filter(b=>pattern.test(b.text)));
 for(let i=0;i<pool.length;i++)if(/^(?:fokus penelitian|rumusan masalah|tujuan penelitian)$/i.test(plain(pool[i].text).replace(/:$/,''))){
 for(let j=i+1;j<Math.min(i+12,pool.length);j++){const b=pool[j];if(isThesisSubheading(b.text,section)||topicHeading(b.text))break;if(/^(?:\d+[.)]\s*)?(?:untuk |bagaimana |apakah |apa |mengapa |sejauh mana )/i.test(b.text))keep.add(b.sourceIndex);}
 }
 }
 if(['hasil','pembahasan','kesimpulan'].includes(section)){
 for(const category of focusCategories(prose.map(b=>b.text).join(' ')))pick(prose.filter(b=>focus[category].test(b.text)));
 if(section==='hasil'){
  pick(prose.filter(b=>field(b.text)));
  for(const pattern of [/\bwawancara\b/i,/\bobservasi\b/i,/\bdokumentasi\b/i])pick(prose.filter(b=>field(b.text)&&pattern.test(b.text)));
 }
 if(section==='kesimpulan'){
  pick(prose.filter(b=>!b.advice));pick(prose.filter(b=>b.advice));
  // Preserve source's SARAN boundary when recommendation prose was selected.
  if(prose.some(b=>b.advice&&keep.has(b.sourceIndex))){
   const heading=pool.find(b=>b.advice&&/^(?:saran(?:-saran)?|rekomendasi(?: penelitian)?)[:.]?$/i.test(plain(b.text)));
   if(heading)keep.add(heading.sourceIndex);
  }
 }
 for(let i=0;i<pool.length;i++)if(topicHeading(pool[i].text)){
 let end=i+1;while(end<pool.length&&!topicHeading(pool[end].text))end++;
 const candidates=pool.slice(i+1,end).filter(eligible);if(candidates.length){pick(candidates);if(section==='pembahasan'){
 pick(candidates.filter(b=>theory(b.text)&&!dependent(b.text)));
 pick(candidates.filter(b=>/\b(?:uji [tF]|signifikansi|signifikan|hipotesis|hasil pengujian|hasil penelitian|temuan penelitian)\b/i.test(b.text)));
 pick(candidates.filter(b=>/\b(?:penelitian terdahulu|penelitian sebelumnya|penelitian yang dilakukan|sejalan dengan penelitian|sesuai dengan penelitian|kesesuaian dengan penelitian|bertentangan dengan penelitian)\b/i.test(b.text)));
 }if(section==='hasil')pick(candidates.filter(b=>field(b.text)));if(candidates.some(b=>keep.has(b.sourceIndex)))keep.add(pool[i].sourceIndex);}
 }
 }
 if(section==='pembahasan')for(let i=1;i<pool.length;i++)if(keep.has(pool[i].sourceIndex)&&dependent(pool[i].text)){
 for(let j=i-1;j>=Math.max(0,i-4);j--){const prev=pool[j];if(topicHeading(prev.text)||prev.chapter!==pool[i].chapter)break;if(eligible(prev)&&!dependent(prev.text)&&theory(prev.text)){keep.add(prev.sourceIndex);break;}}
 }
 // Preserve complete original evidence in both directions. An isolated
 // quote must recover its own lead, not a different informant's lead.
 for(let i=0;i<pool.length-1;i++){
  const a=pool[i],b=pool[i+1];
  if(a.chapter!==b.chapter||b.sourceIndex!==a.sourceIndex+1)continue;
  if(interviewLead(a.text)&&/^[“"‘]/.test(b.text)&&
     (keep.has(a.sourceIndex)||keep.has(b.sourceIndex))){
   keep.add(a.sourceIndex);keep.add(b.sourceIndex);
  }
  if(verseLead(a.text)&&/\\p{Script=Arabic}/u.test(b.text)&&
     (keep.has(a.sourceIndex)||keep.has(b.sourceIndex)||keep.has(pool[i+2]?.sourceIndex))){
   keep.add(a.sourceIndex);keep.add(b.sourceIndex);
   if(/^Artinya\\s*:/i.test(pool[i+2]?.text||'')&&pool[i+2].sourceIndex===b.sourceIndex+1)keep.add(pool[i+2].sourceIndex);
  }
 }
 // Never reintroduce a detached uncited interview lead when its quotation
 // is absent. Cited passages are retained for manual review.
 for(let i=0;i<pool.length;i++){
  const b=pool[i],next=pool[i+1];
  if(keep.has(b.sourceIndex)&&interviewLead(b.text)&&!marked(b.text)&&!isSourceTable(b.text)&&
     (!next||next.sourceIndex!==b.sourceIndex+1||!keep.has(next.sourceIndex)||!/^[“"‘]/.test(next.text)))keep.delete(b.sourceIndex);
 }
 if(section==='pembahasan')for(const pattern of [/\b(?:KHES|Kompilasi Hukum Ekonomi Syariah|pasal\s+\d+)\b/i,/\b(?:rukun|syarat)\s+(?:akad|jual beli)\b/i,/\b(?:gharar|tadlis|khiyar)\b/i,/\b(?:kerelaan|an.taradhin|keadilan|keterbukaan)\b/i])pick(prose.filter(b=>pattern.test(b.text)));
 // Keep the original focus heading when its own evidence has been recovered.
 if(section==='hasil'||section==='pembahasan')for(let i=0;i<pool.length;i++)if(topicHeading(pool[i].text)){
  let end=i+1;while(end<pool.length&&!topicHeading(pool[end].text))end++;
  if(pool.slice(i+1,end).some(b=>keep.has(b.sourceIndex)&&eligible(b)))keep.add(pool[i].sourceIndex);
 }
 return pool.filter((b,i)=>keep.has(b.sourceIndex)&&!isThesisSubheading(b.text,section)&&(!topicHeading(b.text)||pool.slice(i+1).some((n,j,rest)=>keep.has(n.sourceIndex)&&eligible(n)&&!rest.slice(0,j).some(x=>topicHeading(x.text)))));
}
const roles=[/\b(?:latar belakang|dilatarbelakangi|motivated|background|importance|penting)\b/i,/\b(?:bertujuan|tujuan|aims?|objective|purpose)\b/i,/\b(?:metode|method|approach|pendekatan|qualitative|quantitative|kualitatif|kuantitatif|data collection|pengumpulan data)\b/i,/\b(?:hasil penelitian|temuan|results?|findings?|showed|menunjukkan)\b/i,/\b(?:kesimpulan|conclusion|thus|therefore|dengan demikian|oleh karena itu)\b/i];
const nums=(s:string)=>s.match(/[+\-−]?\d+(?:[.,]\d+)*/g)||[];
export function compactAbstract(text:string,range?:number[]|null){
 if(!range||range.length!==2||wordCount(text)<=range[1])return {text,changed:false,warning:''};
 const fail=(warning:string)=>({text,changed:false,warning});
 if(marked(text))return fail('Abstrak dengan catatan kaki tidak dipadatkan otomatis.');
 const parts=academicSentences(text);
 if(parts.length<3||parts.some(p=>/\b(?:Dr|Prof|No|Vol|dkk|etc|e\.g|i\.e)\.$/i.test(p)))return fail('Batas kalimat belum pasti; periksa batas kata jurnal.');
 const keep=new Set<number>();for(const pattern of roles){const i=parts.findIndex(p=>pattern.test(p));if(i>=0)keep.add(i);}
 for(let i=0;i<parts.length;i++)if(nums(parts[i]).length||/\b(?:hasil penelitian|temuan|results?|findings?|inhibiting|supporting|penghambat|pendukung|tidak signifikan|not significant)\b/i.test(parts[i]))keep.add(i);
 for(const category of focusCategories(text)){const i=parts.findIndex(p=>focus[category].test(p));if(i>=0)keep.add(i);}
 // Ordered findings are a single evidence chain, not independent sentences.
 const results=parts.findIndex(p=>/\b(?:hasil penelitian|temuan penelitian|results?|findings?)\b/i.test(p));
 if(results>=0&&parts.slice(results).some(p=>/\b(?:pertama|kedua|ketiga|first|second|third)\b/i.test(p)))for(let i=results;i<parts.length;i++)keep.add(i);
 const output=()=>parts.filter((_,i)=>keep.has(i)).join(' ');
 if(!keep.size||wordCount(output())>range[1])return fail('Bukti inti melebihi batas kata; pemadatan manual diperlukan.');
 for(let i=0;i<parts.length&&wordCount(output())<range[0];i++){if(keep.has(i))continue;keep.add(i);if(wordCount(output())>range[1])keep.delete(i);}
 if(wordCount(output())<range[0]||nums(text).join('|')!==nums(output()).join('|'))return fail('Abstrak tidak dapat dipadatkan tanpa kehilangan data.');
 try{validateOrganizationNames(text,output());}catch{return fail('Nama perusahaan tidak boleh hilang saat abstrak dipadatkan.');}
 return {text:output(),changed:output()!==text,warning:''};
}
const spelling:Record<string,string>={stratei:'strategi',jenih:'jenis',kualitataif:'kualitatif',sikep:'sikap',soisal:'sosial',kesempatam:'kesempatan',kebupaten:'kabupaten',mengoprasikan:'mengoperasikan',koorporatif:'kooperatif',inquiri:'inkuiri',pelaksanakan:'pelaksanaan',fahami:'pahami'};
export function correctAcademicSpelling(text:string,protectedStyle=false){
 if(protectedStyle||marked(text)||isSourceTable(text)||/["“”‘’']|\d|https?:|wawancara|narasumber|informan/i.test(text))return {text,edits:[] as string[]};
 const edits:string[]=[];const result=text.replace(/\b(?:stratei|jenih|kualitataif|sikep|soisal|kesempatam|kebupaten|mengoprasikan|koorporatif|inquiri|pelaksanakan|fahami)\b/g,w=>{edits.push(w+' → '+spelling[w]);return spelling[w];});return {text:result,edits};
}
export function journalCompatibility(prodi:string,journalId:string,title=''){
 const journal=findJournalMaster(journalId);if(!journal||!prodi.trim())return '';
 const p=norm(prodi);const matches=JOURNAL_MASTER_CATALOG.filter(j=>!j.prodiLabel.startsWith('Lintas')&&(j.prodiLabel.split('—')[0].split('/').map(norm).some(a=>a&&p.split(/\W+/).includes(a))||j.prodiLabel.split('—')[1]?.split('/').some(v=>p.includes(norm(v))||norm(v).includes(p)&&p.length>8)));
 if((matches.length&&!matches.some(j=>j.id===journalId)&&!journal.prodiLabel.startsWith('Lintas'))||(journalId==='iqtishadia'&&/\b(?:siswa|guru|madrasah|sekolah|pembelajaran|pendidikan)\b/i.test(title)&&matches.some(j=>j.id==='mubtadi')))return 'Periksa kesesuaian prodi/topik dengan '+journal.name+'. Rekomendasi katalog: '+matches.map(j=>j.name).join(', ')+'. Template pilihan tidak diubah otomatis.';
 return '';
}
export function academicAudit(article:JournalArticle,sourceMethods:string,sourceFindings:string,sourceClosing:string){
 const warnings:string[]=[];const groups=methodProfile(sourceMethods||article.metode);const method=Object.keys(groups).filter(k=>groups[k].test(article.metode));const available=Object.keys(groups).filter(k=>groups[k].test(sourceMethods));
 const missing=Object.keys(groups).filter(k=>!method.includes(k));if(missing.length)warnings.push('Metode perlu diperiksa: '+missing.map(k=>k+(available.includes(k)?' (belum terambil)':' (belum dikenali pada sumber)')).join(', ')+'.');
 const absent=focusCategories(sourceFindings).filter(k=>!focusCategories(article.hasil+' '+article.pembahasan).includes(k));if(absent.length)warnings.push('Fokus temuan belum terambil: '+absent.join(', ')+'.');
 const ps=article.pembahasan.split(/\n\s*\n/);if(ps.some((p,i)=>dependent(p)&&!ps.slice(Math.max(0,i-3),i).some(q=>theory(q)&&!dependent(q))))warnings.push('Pembahasan: terdapat perbandingan tanpa teori pendahulu yang terverifikasi; periksa skripsi asli.');
 if(field(sourceFindings)&&!field(article.hasil))warnings.push('Bukti wawancara/observasi belum terambil.');
 if(/\b(?:saran|rekomendasi)\b/i.test(sourceClosing)&&!/\b(?:saran|rekomendasi|diharapkan|sebaiknya)\b/i.test(article.kesimpulan))warnings.push('Saran sumber belum terambil.');
 return warnings;
}
export function publicationPlaceholder(text:string,part:'header'|'footer'|'front',journalId:string){
 const t=text.trim();
 return /^(?:https?:\/\/(?:dx\.)?doi\.org\/)?10\.\d{4,9}\/\S*(?:xxxx|yyy|zzz|placeholder)\S*$/i.test(t)||/^Vol\.?\s*X+\s*No\.?\s*Y+\s*(?:Month\s+Year)?$/i.test(t)||(part!=='front'&&journalId==='iqtishadia'&&/^Vol\.\s*10\s+No\.\s*2\s+December\s+2024$/i.test(t))||(part==='front'&&/^\*?Corresponding author\s*[:]?$/i.test(t));
}
