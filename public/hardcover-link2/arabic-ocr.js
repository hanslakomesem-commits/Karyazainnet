/** Arabic OCR: preserve logical Unicode, printed lines, dots and harakat.
 * Fold ONLY for label matching; never fold text returned to the editor.
 */
export const hasArabic=s=>/\p{Script=Arabic}/u.test(String(s??''));
export function normalizeArabicSource(s){
 return String(s??'').replace(/[\uFB50-\uFDFF\uFE70-\uFEFC]/gu,ch=>ch.normalize('NFKC')).normalize('NFC').replace(/\r\n?/gu,'\n');
}
export function arabicLabelKey(s){
 return normalizeArabicSource(s).replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/gu,'').replace(/\u0640/gu,'').replace(/[أإآٱ]/gu,'ا').replace(/\s+/gu,' ').trim();
}
const digits=s=>String(s).replace(/[٠-٩]/gu,x=>String(x.charCodeAt(0)-0x660)).replace(/[۰-۹]/gu,x=>String(x.charCodeAt(0)-0x6f0));
const TYPE=/^(?:بحث\s+(?:جامعي|علمي|تكميلي|تخرج)|رسالة\s+(?:جامعية|علمية|ماجستير|دكتوراه|البكالوريوس)|الرسالة\s+(?:العلمية|الجامعية)|البحث\s+الجامعي|رسالة|البحث|اطروحة(?:\s+الدكتوراه)?|مشروع\s+التخرج|رسالة\s+التخرج)(?:\s*[:：.]?)$/u;
const AUTHOR=/^(?:اعداد(?:\s+(?:الطالب(?:ة)?|الباحث(?:ة)?))?|من\s+اعداد(?:\s+(?:الطالب(?:ة)?|الباحث(?:ة)?))?|تقديم(?:\s+(?:الطالب(?:ة)?|الباحث(?:ة)?))?|اسم\s+(?:الطالب(?:ة)?|الباحث(?:ة)?))(?=\s|[:：]|$)/u;
const ID=/^(?:رقم\s+(?:قيد\s+)?(?:الطالب(?:ة)?|الباحث(?:ة)?)|رقم\s+(?:التسجيل|القيد|الجامعي)|النمرة\s+الجامعية|NIM|NPM)(?=\s|[:：.\d٠-٩۰-۹]|$)/iu;
const PROGRAM=/^(?:من\s+)?(?:قسم|شعبة|برنامج\s+(?:دراسة|الدراسة|الدراسات)|التخصص)(?=\s|[:：]|$)/u;
const FACULTY=/^(?:من\s+)?كلية(?=\s|[:：]|$)/u;
const UNIVERSITY=/^(?:الجامعة|جامعة|معهد)(?=\s|[:：]|$)/u;
const MONTH=/^(?:يناير|فبراير|مارس|ابريل|مايو|يونيو|يوليو|اغسطس|سبتمبر|اكتوبر|نوفمبر|ديسمبر|محرم|صفر|ربيع\s+(?:الاول|الاخر|الثاني)|جمادى\s+(?:الاولى|الاخرة|الثانية)|رجب|شعبان|رمضان|شوال|ذو\s+(?:القعدة|الحجة))$/u;
const dateKey=s=>/^(?:سنة\s+|عام\s+)?(?:[\p{L} ]{0,35}\s+)?(?:1[34]\d{2}|20\d{2})(?:\s*(?:م|ه|هـ|مـ))?(?:\s*[/–-]\s*(?:1[34]\d{2}|20\d{2})(?:\s*(?:م|ه|هـ))?)?$/u.test(digits(arabicLabelKey(s)));
function trimLabel(line,pattern){
 // Map folded prefix to source by accumulating original code points, including marks.
 const key=arabicLabelKey(line),match=key.match(pattern);if(!match)return '';
 const wanted=match[0].trim();let n=0;
 const chars=Array.from(line);while(n<chars.length&&arabicLabelKey(chars.slice(0,n).join('')).length<wanted.length)n++;
 while(n<chars.length&&/[\p{M}\u0640]/u.test(chars[n]))n++;
 return chars.slice(n).join('').replace(/^[\s:：.\-–]+/u,'').trim();
}
const boundary=s=>TYPE.test(s)||AUTHOR.test(s)||ID.test(s)||PROGRAM.test(s)||FACULTY.test(s)||UNIVERSITY.test(s)||dateKey(s);
export function extractArabicCover(text){
 const lines=normalizeArabicSource(text).split('\n').map(s=>s.trim().replace(/[\t\u00a0]+/gu,' ')).filter(Boolean);
 const keys=lines.map(arabicLabelKey),warnings=[];
 const kind=keys.findIndex(s=>TYPE.test(s));
 const author=keys.findIndex((s,i)=>(kind<0||i>kind)&&AUTHOR.test(s));
 const id=keys.findIndex((s,i)=>(kind<0||i>kind)&&ID.test(s));
 const footerStart=Math.max(kind,author,id)+1;
 const findFooter=re=>keys.findIndex((s,i)=>i>=footerStart&&re.test(s));
 const program=findFooter(PROGRAM),faculty=findFooter(FACULTY),university=findFooter(UNIVERSITY);
 let titleEnd=kind>=0?kind:author>=0?author:id>=0?id:-1;
 if(titleEnd<0){titleEnd=Math.min(...[program,faculty,university].filter(i=>i>=0),lines.length);warnings.push('Batas judul Arab belum terkonfirmasi; periksa baris sumber.');}
 const judul=lines.slice(0,titleEnd).join('\n');
 const after=(i,re)=>{if(i<0)return '';const inline=trimLabel(lines[i],re);if(inline)return inline;return i+1<lines.length&&!boundary(keys[i+1])?lines[i+1]:'';};
 let nama=after(author,AUTHOR);
 if(author>=0&&id>author&&id-author<=4){
  const inline=trimLabel(lines[author],AUTHOR);const parts=[...(inline?[inline]:[]),...lines.slice(author+1,id)];
  if(parts.length&&parts.every(s=>hasArabic(s)&&!boundary(arabicLabelKey(s))&&!/\d|[٠-٩۰-۹]/u.test(s)))nama=parts.join(' ');
 }
 let nim='';
 if(id>=0){const raw=trimLabel(lines[id],ID)||lines[id+1]||'';const val=digits(raw);if(/^\d(?:[\d .-]*\d)?$/u.test(val)){const compact=val.replace(/[ .-]/gu,'');if(/^\d{6,20}$/u.test(compact))nim=compact;}if(!nim)warnings.push('NIM Arab tidak terbaca utuh; isi manual, jangan menebak angka.');}
 const prodi=after(program,PROGRAM),fakultas=after(faculty,FACULTY);
 let universitas=university>=0?lines[university]:'',kota='',bulan_tahun='';
 let date=-1;for(let i=lines.length-1;i>=footerStart;i--)if(dateKey(lines[i])){date=i;bulan_tahun=lines[i];if(i>0&&MONTH.test(keys[i-1])){bulan_tahun=lines[i-1]+' '+bulan_tahun;date=i-1;}break;}
 if(university>=0&&date===university+2&&!boundary(keys[university+1])&&hasArabic(lines[university+1])){kota=lines[university+1];warnings.push('Baris setelah universitas diasumsikan lokasi; periksa apakah kelanjutan nama kampus.');}
 const result={judul,nama,nim,prodi,fakultas,universitas,kota,jenis_dokumen:kind>=0?lines[kind]:'',bulan_tahun,bahasa:'ar',title_segments:judul?[{text:judul,italic:false}]:[],warnings};
 for(const field of ['judul','nama','nim','prodi','universitas','jenis_dokumen','bulan_tahun'])if(!result[field])warnings.push('Kolom Arab belum terdeteksi: '+field+'.');
 return result;
}
export function compareArabicReads(primary,secondary){
 const out={...primary,warnings:[...(primary.warnings||[])]};
 if(!secondary)return out;
 const fields=['judul','nama','nim','prodi','fakultas','universitas','kota','jenis_dokumen','bulan_tahun'];
 for(const key of fields){
  const a=normalizeArabicSource(primary[key]||''),b=normalizeArabicSource(secondary[key]||'');
  if(a&&b&&a!==b){
   out.warnings.push('OCR Arab berbeda pada '+key+'; periksa titik, harakat dan susunan baris pada scan. Pembacaan utama dipertahankan.');
  }else if(!a&&b&&key!=='judul'){out[key]=b;out.warnings.push('Kolom '+key+' hanya terbaca pada pembacaan kedua; wajib diverifikasi.');}
 }
 if(primary.judul&&secondary.judul&&primary.judul===secondary.judul)out.warnings.push('Dua pembacaan judul Arab sama; tetap periksa harakat yang mungkin terlewat pada keduanya.');
 out.title_segments=out.judul?[{text:out.judul,italic:false}]:[];
 out.arabic_alternative=Object.fromEntries(fields.filter(k=>secondary[k]&&secondary[k]!==out[k]).map(k=>[k,secondary[k]]));
 return out;
}
// PDF.js provides logical text inside each text item. Reorder items, never reverse their characters.
export function orderPdfRow(items){
 const rtl=items.filter(i=>i.dir==='rtl'||hasArabic(i.text));
 if(!rtl.length)return [...items].sort((a,b)=>a.x-b.x);
 if(items.every(i=>i.dir==='rtl'||hasArabic(i.text)))return [...items].sort((a,b)=>b.x-a.x);
 // Mixed Arabic/Latin/digits: preserve PDF text-stream order instead of guessing bidi runs.
 return [...items].sort((a,b)=>a.order-b.order);
}
