import JSZip from 'jszip';
const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const children=(el:Element,name:string)=>Array.from(el.childNodes).filter(n=>n.nodeType===1&&(n as Element).namespaceURI===ns&&(n as Element).localName===name) as Element[];
const first=(el:Element,name:string)=>children(el,name)[0];
const text=(el:Element)=>Array.from(el.getElementsByTagNameNS(ns,'t')).map(n=>n.textContent||'').join('');
const attr=(el:Element|undefined,name:string)=>el?.getAttributeNS(ns,name);
const set=(el:Element,name:string,value:number|string)=>el.setAttributeNS(ns,'w:'+name,String(value));
function ensure(el:Element,name:string,before?:Element){
 const found=first(el,name);if(found)return found;
 const node=el.ownerDocument!.createElementNS(ns,'w:'+name);el.insertBefore(node,before||null);return node;
}
const elements=(el:Element)=>Array.from(el.childNodes).filter(n=>n.nodeType===1) as Element[];
const section=(s:string)=>s.trim().replace(/^[A-E][.)]\s*/i,'');
const topic=(s:string)=>/^\d{1,2}[.)]\s+\S/.test(s)&&s.length<=240&&!/[.!?;]$/.test(s)&&!/\[\^\d+\]/.test(s)&&s.trim().split(/\s+/).length<=26;
const mainHeading=/^(?:PENDAHULUAN|INTRODUCTION|METODE(?: PENELITIAN)?|HASIL(?: PENELITIAN)?(?: DAN PEMBAHASAN)?|PEMBAHASAN|DISCUSSION|KESIMPULAN(?: DAN SARAN)?|SARAN|CONCLUSION|DAFTAR PUSTAKA|REFERENCES|BIBLIOGRAPHY)$/i;
export function repairStatisticalTable(tbl:Element,pageWidth:number){
 const grid=first(tbl,'tblGrid'),cols=grid?children(grid,'gridCol'):[];
 const rows=children(tbl,'tr'),title=rows[0]?text(rows[0]).trim():'';
 const count=/^Coefficients[a-z]?$/i.test(title)||/^ANOVA[a-z]?$/i.test(title)?7:/^Model Summary[a-z]?$/i.test(title)?5:0;
 if(!count||!grid||!rows.length||!cols.length||tbl.getElementsByTagNameNS(ns,'tbl').length)return false;
 const widths=cols.map(col=>Number(attr(col,'w')));
 if(widths.some(w=>!Number.isFinite(w)||w<0))return false;
 // Tiny phantom grid columns produced by the converter may be removed only
 // when every logical cell survives. A genuine separate narrow cell is kept.
 const removed=new Set(widths.map((w,i)=>w<=1?i:-1).filter(i=>i>=0));
 if(cols.length-removed.size!==count)return false;
 const plans:{cell:Element;span:number;start:number}[]=[];
 for(const row of rows){
  const trPr=first(row,'trPr');
  if(trPr&&(Number(attr(first(trPr,'gridBefore'),'val'))||Number(attr(first(trPr,'gridAfter'),'val'))))return false;
  let pos=0,newPos=0;
  for(const cell of children(row,'tc')){
   const pr=first(cell,'tcPr');if(!pr||first(pr,'hMerge'))return false;
   const span=Number(attr(first(pr,'gridSpan'),'val')||1);
   if(!Number.isInteger(span)||span<1||pos+span>cols.length)return false;
   let next=0;for(let j=pos;j<pos+span;j++)if(!removed.has(j))next++;
   if(next<1)return false;
   plans.push({cell,span:next,start:newPos});pos+=span;newPos+=next;
  }
  if(pos!==cols.length||newPos!==count)return false;
 }
 const available=Math.max(1,Math.floor(pageWidth));
 // Same equal-width statistical grid used by the approved revision.
 const target=Array.from({length:count},(_,i)=>Math.round((i+1)*available/count)-Math.round(i*available/count));
 cols.forEach((col,i)=>{if(removed.has(i))grid.removeChild(col);});
 children(grid,'gridCol').forEach((col,i)=>set(col,'w',target[i]));
 for(const {cell,span,start} of plans){
  const pr=first(cell,'tcPr')!;
  const gs=first(pr,'gridSpan');
  if(span===1){if(gs)pr.removeChild(gs);}
  else set(ensure(pr,'gridSpan',elements(pr).find(n=>!['cnfStyle','tcW'].includes(n.localName))),'val',span);
  const cw=ensure(pr,'tcW',elements(pr).find(n=>n.localName!=='cnfStyle'));
  set(cw,'type','dxa');set(cw,'w',target.slice(start,start+span).reduce((a,b)=>a+b,0));
 }
 return true;
}
export function applyRevisedIqtishadiaLayout(doc:Document){
 const body=doc.getElementsByTagNameNS(ns,'body')[0];if(!body)return {paragraphs:0,tables:0};
 const sec=doc.getElementsByTagNameNS(ns,'sectPr')[0],sz=sec&&first(sec,'pgSz'),mg=sec&&first(sec,'pgMar');
 const width=Number(attr(sz,'w'))-Number(attr(mg,'left'))-Number(attr(mg,'right'))-Number(attr(mg,'gutter')||0);
 let discussion=false,insideTopic=false,inResults=false,paragraphs=0,tables=0;
 for(const node of elements(body)){
  if(node.localName==='tbl'){if(inResults&&Number.isFinite(width)&&width>3500&&repairStatisticalTable(node,width))tables++;continue;}
  if(node.localName!=='p')continue;
  const s=text(node).trim(),label=section(s);
  if(mainHeading.test(label)){discussion=/^(?:PEMBAHASAN|DISCUSSION)$/i.test(label);inResults=/^HASIL(?: PENELITIAN)?(?: DAN PEMBAHASAN)?$/i.test(label);insideTopic=false;continue;}
  if(!discussion||!s)continue;
  if(topic(s)){insideTopic=true;continue;}
  if(!insideTopic||node.getElementsByTagNameNS(ns,'drawing').length||node.getElementsByTagNameNS(ns,'object').length)continue;
  const pp=ensure(node,'pPr',elements(node)[0]);
  if(first(pp,'numPr')&&Number(attr(first(first(pp,'numPr'),'numId'),'val')))continue;
  const ind=ensure(pp,'ind',elements(pp).find(n=>['contextualSpacing','mirrorIndents','suppressOverlap','jc','textDirection','textAlignment','outlineLvl','rPr','sectPr'].includes(n.localName)));
  for(const k of ['start','startChars','leftChars','hanging','hangingChars','firstLineChars'])ind.removeAttributeNS(ns,k);
  set(ind,'left',851);set(ind,'firstLine',560);
  const jc=ensure(pp,'jc',elements(pp).find(n=>['textDirection','textAlignment','outlineLvl','rPr','sectPr'].includes(n.localName)));set(jc,'val','both');
  paragraphs++;
 }
 return {paragraphs,tables};
}
export async function reviseJournalLayout(blob:Blob,id:string){
 if(id!=='iqtishadia')return {blob,paragraphs:0,tables:0};
 const zip=await JSZip.loadAsync(await blob.arrayBuffer()),entry=zip.file('word/document.xml');
 if(!entry)throw Error('Dokumen utama Word tidak ditemukan.');
 const doc=new DOMParser().parseFromString(await entry.async('string'),'application/xml');
 if(doc.getElementsByTagName('parsererror').length)throw Error('XML Word tidak valid.');
 const stats=applyRevisedIqtishadiaLayout(doc);
 if(!stats.paragraphs&&!stats.tables)return {blob,...stats};
 zip.file('word/document.xml',new XMLSerializer().serializeToString(doc));
 return {blob:await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),...stats};
}
