// Explicit source line breaks are never rewrapped. Keep run-level italics and case.
export function sourceTitleRows(segments){
 const text=(segments||[]).map(s=>String(s.text??'')).join('');
 if(!/[\r\n]/u.test(text))return null;
 const rows=[[]];
 for(const seg of segments){
  for(const [i,part] of String(seg.text??'').replace(/\r\n?/gu,'\n').split('\n').entries()){
   if(i)rows.push([]);
   if(part)rows.at(-1).push({text:part,italic:!!seg.italic});
  }
 }
 // Ignore blank OCR separators; only actual printed text rows are counted.
 return rows.filter(row=>row.some(s=>s.text.trim()));
}
export function fitSourceTitleRows(segments,size,maxWidth,measure){
 const rows=sourceTitleRows(segments);
 if(rows===null)return null;
 return rows.length&&rows.every(row=>measure(row,size)<=maxWidth+0.001)?rows:[];
}
