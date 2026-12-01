// Smart OCR V5: conservative source-only character and identity checks.
export const TRANSLIT_GROUPS=['aā','iī','uū','hḥ','sṣṡ','tṭṯ','dḍḏ','zẓż','gġ','‘’ʿʾ'];
export const AMBIGUOUS_GROUPS=['QO','qo','Il1','O0','B8','S5','Z2','G6'];
export function translitVariants(ch){
 const low=ch.toLowerCase();
 const group=TRANSLIT_GROUPS.find(g=>g.includes(low));
 if(!group)return [];
 return Array.from(group,x=>ch===low?x:x.toUpperCase());
}
export function chooseVisualVariant(original,scores,{max=.15,margin=.075}={}){
 const ranked=Object.entries(scores).filter(([,v])=>Number.isFinite(v)).sort((a,b)=>a[1]-b[1]);
 if(ranked.length<2||ranked[0][1]>max||ranked[1][1]-ranked[0][1]<margin)return original;
 return ranked[0][0];
}
export function allowedTitleCorrection(before,after){
 if(before===after)return true;
 const group=AMBIGUOUS_GROUPS.find(g=>g.includes(before)&&g.includes(after));
 // Never turn a letter into a digit or vice versa automatically.
 if(group&&!/\d/u.test(before+after))return true;
 // Existing printed marks must not be stripped or swapped automatically.
 return /^[A-Za-z]$/u.test(before)&&translitVariants(before).includes(after)&&before!==after;
}
export function parseStudentNumber(lines){
 const rows=lines.map(x=>String(x??'').normalize('NFC').trim()).filter(Boolean);
 const label=/^(?:N\s*\.?\s*[IP1]\s*\.?\s*M\.?|NO\.?\s*INDUK|رقم\s+(?:قيد\s+)?الطالب)(?=\s|[:.\-\d٠-٩۰-۹]|$)\s*[:.\-]?\s*(.*)$/iu;
 for(let i=0;i<rows.length;i++){
  const m=rows[i].match(label);if(!m)continue;
  const raw=(m[1]||rows[i+1]||'').trim();
  const digits=raw.replace(/[٠-٩]/gu,x=>String(x.charCodeAt(0)-0x660)).replace(/[۰-۹]/gu,x=>String(x.charCodeAt(0)-0x6f0));
  if(!/^\d(?:[\d .-]*\d)?$/u.test(digits))return {value:'',ambiguous:true};
  const value=digits.replace(/[ .-]/gu,'');
  return /^\d{6,20}$/u.test(value)?{value,ambiguous:false}:{value:'',ambiguous:true};
 }
 return {value:'',ambiguous:false};
}
export function orderedSubsequence(a,b){
 let j=0;for(const x of b)if(x===a[j])j++;
 return j===a.length;
}
export function abortIfNeeded(signal){if(signal?.aborted)throw new Error('OCR dibatalkan atau melebihi batas waktu.');}
