import {sourceTitleRows} from './title-lines.js?v=4.60';
/**
 * ZAIN.NET V4.23 • Cover CD, measured from the five-page Word reference.
 * Source page: 137.02 × 137.02 mm. Coordinates in PDF points measured from TOP.
 * Does not use a hard-cover spine or a thickness setting.
 */
export const CD_PAGE_MM=137.0188888889;
export const CD_PAGE_PT=CD_PAGE_MM*72/25.4;
export const CD_LAYOUT=Object.freeze({
  centerX:187.1,
  nameTop:61.0,nimTop:71.3,
  studyTop:92.0,dateTop:102.4,
  leftLogo:{left:47.35,top:150.25,width:85.65,height:93.75},
  rightLogo:{left:227.2,top:150.6,width:85.45,height:92.95},
  titleTop:254.2,titleMaxBottom:321.0,
  maxTextWidth:322.0,titleMaxWidth:210.0,
  titleSize:9,titleMinSize:7.0,titlePitchRatio:1.15
});
export function assertCDData(data){
 const missing=['nama','nim','judul'].filter(k=>!String(data?.[k]??'').trim());
 if(missing.length)throw new Error('Cover CD memerlukan '+missing.join(', '));
 for(const k of ['nama','nim','judul','prodi','bulan_tahun']){
  const txt=String(data[k]??'');
  if(txt.length>1700)throw new Error('Teks '+k+' terlalu panjang untuk cover CD.');
  if(/[\u0600-\u06FF]/u.test(txt))throw new Error('Teks Arab kanan-ke-kiri belum didukung untuk cover CD.');
 }
 return true;
}
// Preserve every non-whitespace character and explicit italic run, even
// when a word spans two differently formatted runs.
function styledWords(segments){
 const words=[];let word=[];
 for(const seg of segments){
  for(const token of String(seg.text??'').match(/\S+|\s+/gu)||[]){
   if(!token.trim()){if(word.length){words.push(word);word=[];}}
   else word.push({text:token,italic:!!seg.italic});
  }
 }
 if(word.length)words.push(word);
 return words;
}
function wrapStyled(words,size,measure,maxWidth){
 const rows=[];let row=[];
 for(const word of words){
  if(measure(word,size)>maxWidth+.001)return null;
  const proposed=row.length?[...row,{text:' ',italic:false},...word]:word;
  if(row.length&&measure(proposed,size)>maxWidth+.001){rows.push(row);row=word;}
  else row=proposed;
 }
 if(row.length)rows.push(row);
 return rows;
}
export function computeCDStyledTitle(segments,measure,layout=CD_LAYOUT){
 const raw=segments.map(s=>String(s.text??'')).join('');
 if(!raw.trim())throw Error('Judul cover CD kosong.');
 if(typeof measure!=='function')throw Error('Pengukur font PDF belum tersedia.');
 const fixed=sourceTitleRows(segments),words=styledWords(segments);
 const fits=(rows,size,maxWidth,bottom)=>rows?.length&&rows.every(row=>measure(row,size)<=maxWidth+.001)&&layout.titleTop+(rows.length-1)*size*layout.titlePitchRatio+size<=bottom+.01;
 const result=(rows,size,reflowed,expanded)=>({rows,lines:rows.map(r=>r.map(s=>s.text).join('')),size,pitch:size*layout.titlePitchRatio,top:layout.titleTop,reflowed,expanded});
 // Prefer the exact reference zone and original line breaks.
 if(fixed)for(let size=layout.titleSize;size>=layout.titleMinSize-.001;size=Math.round((size-.25)*100)/100){
  if(fits(fixed,size,layout.titleMaxWidth,layout.titleMaxBottom))return result(fixed,size,false,false);
 }
 // If they cannot fit, reflow only the CD title (not hardcover/spine).
 // The wider fallback remains centered below both logos, inside the sheet.
 const safeWidth=Math.min(layout.maxTextWidth,2*(Math.min(layout.centerX,CD_PAGE_PT-layout.centerX)-20));
 const zones=[[layout.titleMaxWidth,layout.titleMaxBottom],[Math.max(layout.titleMaxWidth,safeWidth),layout.titleMaxBottom],[Math.max(layout.titleMaxWidth,safeWidth),Math.max(layout.titleMaxBottom,CD_PAGE_PT-38)]];
 for(const [maxWidth,bottom] of zones)for(let size=layout.titleSize;size>=layout.titleMinSize-.001;size=Math.round((size-.25)*100)/100){
  const rows=wrapStyled(words,size,measure,maxWidth);
  if(fits(rows,size,maxWidth,bottom))return result(rows,size,!!fixed,maxWidth>layout.titleMaxWidth||bottom>layout.titleMaxBottom);
 }
 throw Error('Judul Cover CD masih tidak muat setelah penataan ulang otomatis pada batas 7 pt. Periksa apakah teks judul memuat nama, NIM atau isi lain yang bukan judul.');
}
export function computeCDTitle(text,widthOf,layout=CD_LAYOUT){
 if(typeof widthOf!=='function')throw Error('Pengukur font PDF belum tersedia.');
 return computeCDStyledTitle([{text:String(text??''),italic:false}],(rows,size)=>widthOf(rows.map(s=>s.text).join(''),size),layout);
}
export function getCDLabel(mode){return mode==='covercd'?'COVER CD • 137 × 137 mm':null;}
