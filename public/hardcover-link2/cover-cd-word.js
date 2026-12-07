// Menu 12 Link 2: editable, macro-free Word master, not a PDF conversion.
// The master is the second UIN sample from the user-approved 5-cover design.
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const WP='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const WP14='http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing';
const V='urn:schemas-microsoft-com:vml';
const O='urn:schemas-microsoft-com:office:office';
const XML='http://www.w3.org/XML/1998/namespace';
export const CD_WORD_MIME='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MASTER=new URL('./assets/cover-cd-master-word.docx?v=20261207',import.meta.url);
const nodes=(el,ns,name)=>Array.from(el.getElementsByTagNameNS(ns,name));
const direct=(el,name)=>Array.from(el.childNodes).filter(n=>n.nodeType===1&&n.namespaceURI===W&&n.localName===name);
const clean=s=>String(s??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/\s+/gu,' ').trim();
const upper=s=>clean(s).toLocaleUpperCase('id-ID');
function runProp(run,name,val){
 const doc=run.ownerDocument;let pr=direct(run,'rPr')[0];
 if(!pr){pr=doc.createElementNS(W,'w:rPr');run.insertBefore(pr,run.firstChild);}
 let el=direct(pr,name)[0];
 if(!el){
  el=doc.createElementNS(W,'w:'+name);
  // Word orders italic before underline/size, and size before szCs.
  const order=['rStyle','rFonts','b','bCs','i','iCs','caps','smallCaps','strike','dstrike','outline','shadow','emboss','imprint','noProof','snapToGrid','vanish','webHidden','color','spacing','w','kern','position','sz','szCs','highlight','u','effect','bdr','shd','fitText','vertAlign','rtl','cs','em','lang','eastAsianLayout'];
  const index=order.indexOf(name),before=Array.from(pr.childNodes).find(n=>n.nodeType===1&&order.indexOf(n.localName)>index);
  pr.insertBefore(el,before||null);
 }
 el.setAttributeNS(W,'w:val',String(val));
}
function formattedTitle(data){
 const source=String(data.judul??'');
 let segments=Array.isArray(data.title_segments)?data.title_segments:[];
 if(segments.map(s=>String(s.text??'')).join('')!==source)segments=[{text:source,italic:false}];
 const out=[];let space=false;
 for(const seg of segments){
  for(const part of String(seg.text??'').match(/\s+|\S+/gu)||[]){
   if(!part.trim()){space=true;continue;}
   if(space&&out.length)out.push({text:' ',italic:false});
   out.push({text:part,italic:!!seg.italic});space=false;
  }
 }
 return out;
}
export function coverCDWordXml(source,data,copies=1,{Parser=DOMParser,Serializer=XMLSerializer}={}){
 const values={'{{NAMA}}':upper(data.nama),'{{NIM}}':'NIM. '+clean(data.nim).replace(/^N[IP]M\.?\s*:?\s*/i,''),'{{PRODI}}':upper(data.prodi).replace(/^PROGRAM STUDI\s+/,''),'{{BULAN_TAHUN}}':upper(data.bulan_tahun)};
 const title=formattedTitle(data),titleText=title.map(s=>s.text).join('');
 if(!titleText||!values['{{NAMA}}']||!clean(data.nim))throw Error('Cover CD memerlukan nama, NIM, dan judul.');
 if(!Number.isInteger(copies)||copies<1||copies>100)throw Error('Rangkap Cover CD harus 1–100.');
 const doc=new Parser().parseFromString(source,'application/xml');
 if(nodes(doc,'http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length||doc.documentElement.localName!=='document')throw Error('XML master Cover CD tidak valid.');
 const body=nodes(doc,W,'body')[0],paras=body?direct(body,'p'):[],sect=body?direct(body,'sectPr')[0]:null;
 if(paras.length!==2||!sect)throw Error('Master Cover CD bukan satu halaman yang disetujui.');
 const pg=direct(sect,'pgSz')[0];if(pg?.getAttributeNS(W,'w')!=='7768'||pg?.getAttributeNS(W,'h')!=='7768')throw Error('Ukuran master Cover CD tidak sesuai.');
 const textNodes=nodes(body,W,'t'),required=['{{JUDUL}}',...Object.keys(values)];
 for(const marker of required)if(textNodes.filter(t=>t.textContent===marker).length!==2)throw Error('Kolom master Word tidak ditemukan: '+marker);
 // Preserve title and source formatting; no PDF width validation or truncation.
 const font=titleText.length>320?14:titleText.length>190?16:18;
 for(const t of textNodes){
  const marker=t.textContent;
  if(marker==='{{JUDUL}}'){
   const templateRun=t.parentNode,para=templateRun.parentNode;
   for(const seg of title){
    const run=templateRun.cloneNode(true),txt=nodes(run,W,'t')[0];
    txt.textContent=seg.text;txt.setAttributeNS(XML,'xml:space','preserve');
    runProp(run,'i',seg.italic?1:0);runProp(run,'iCs',seg.italic?1:0);
    runProp(run,'sz',font);runProp(run,'szCs',font);
    para.insertBefore(run,templateRun);
   }
   para.removeChild(templateRun);
  }else if(Object.hasOwn(values,marker)){
   t.textContent=values[marker];t.setAttributeNS(XML,'xml:space','preserve');
   if(marker==='{{NAMA}}'&&typeof data.nama_garis_bawah==='boolean')runProp(t.parentNode,'u',data.nama_garis_bawah?'single':'none');
  }
 }
 for(let i=1;i<copies;i++){
  for(let j=0;j<paras.length;j++){
   const p=paras[j].cloneNode(true);
   if(j===0){let pr=direct(p,'pPr')[0];if(!pr){pr=doc.createElementNS(W,'w:pPr');p.insertBefore(pr,p.firstChild);}
    const br=doc.createElementNS(W,'w:pageBreakBefore');const before=Array.from(pr.childNodes).find(n=>n.nodeType===1&&!['pStyle','keepNext','keepLines'].includes(n.localName));pr.insertBefore(br,before||null);}
   for(const el of nodes(p,WP,'docPr')){const id=Number(el.getAttribute('id'));if(Number.isFinite(id))el.setAttribute('id',String(id+i*10000));}
   for(const el of nodes(p,V,'shape')){const id=el.getAttribute('id');if(id)el.setAttribute('id',id+'_'+i);const spid=el.getAttributeNS(O,'spid');if(spid)el.setAttributeNS(O,'o:spid',spid.replace(/\d+$/,n=>String(Number(n)+i*10000)));}
   for(const el of nodes(p,WP,'anchor'))for(const attr of ['anchorId','editId']){const id=el.getAttributeNS(WP14,attr);if(id)el.setAttributeNS(WP14,'wp14:'+attr,((parseInt(id,16)+i*10000)>>>0).toString(16).padStart(8,'0').toUpperCase());}
   body.insertBefore(p,sect);
  }
 }
 return {xml:new Serializer().serializeToString(doc),warnings:titleText.length>320?['Judul panjang: seluruh teks dipertahankan pada Word; periksa pembungkusan dan posisi teks sebelum cetak.']:[]};
}
export async function buildCoverCDWord(data,copies=1,{templateBytes,Zip=globalThis.JSZip,Parser=globalThis.DOMParser,Serializer=globalThis.XMLSerializer}={}){
 if(!Zip)throw Error('Pustaka Word (JSZip) belum dimuat.');
 if(!templateBytes){const response=await fetch(MASTER,{cache:'force-cache'});if(!response.ok)throw Error('Master Word Cover CD tidak tersedia.');templateBytes=await response.arrayBuffer();}
 const zip=await Zip.loadAsync(templateBytes),part=zip.file('word/document.xml');
 if(!part||Object.keys(zip.files).some(n=>/vbaProject|customUI/i.test(n)))throw Error('Master Word tidak valid atau mengandung macro.');
 const result=coverCDWordXml(await part.async('string'),data,copies,{Parser,Serializer});
 zip.file('word/document.xml',result.xml);
 const bytes=await zip.generateAsync({type:'uint8array',compression:'DEFLATE',compressionOptions:{level:6}});
 return {bytes,warnings:result.warnings};
}
