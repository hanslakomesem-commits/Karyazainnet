import JSZip from 'jszip';
import {PDFDocument} from 'pdf-lib';
import type {SectionRange} from '../../pisahSkripsi/types';
import {detectSignedPageKinds} from '../../pisahSkripsi/lib/signedPageReplacement';
import {SIGNED_PAGE_OPTIONS,assertSignedPageTargets,type SignedPageUploads,type SignedPageKey,type SignedPageUpload} from './signedLibraryPages';

export async function replaceSignedThesisPdf(source:Blob,sections:SectionRange[],uploads:SignedPageUploads):Promise<Blob>{
 assertSignedPageTargets(sections,uploads);
 const original=await PDFDocument.load(await source.arrayBuffer());
 const total=original.getPageCount(),targets=new Map<number,SignedPageUpload>();
 for(const {key} of SIGNED_PAGE_OPTIONS){
  const u=uploads[key];if(!u)continue;
  const target=sections.find(s=>s.key===key)!.startPage;
  if(target<=1||target>total||targets.has(target))throw Error('Posisi halaman tanda tangan tidak valid.');
  targets.set(target,u);
 }
 if(!targets.size)return source;
 // Copy replacement pages into a fresh document to avoid orphaned blank pages.
 const result=await PDFDocument.create();
 const unchanged=Array.from({length:total},(_,i)=>i).filter(i=>!targets.has(i+1));
 const copied=await result.copyPages(original,unchanged);let cursor=0;
 for(let n=1;n<=total;n++){
  const u=targets.get(n);
  if(!u){result.addPage(copied[cursor++]);continue;}
  const replacement=await PDFDocument.load(await u.pdf.arrayBuffer());
  if(replacement.getPageCount()!==u.pageCount)throw Error('Jumlah halaman PDF pengganti berubah.');
  const [page]=await result.copyPages(replacement,[u.page-1]);result.addPage(page);
 }
 if(result.getPageCount()!==total)throw Error('Jumlah halaman skripsi berubah.');
 return new Blob([new Uint8Array(await result.save())],{type:'application/pdf'});
}

const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL='http://schemas.openxmlformats.org/package/2006/relationships';
const CT='http://schemas.openxmlformats.org/package/2006/content-types';
const WP='http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const children=(e:Element)=>Array.from(e.children);
const direct=(e:Element|undefined,local:string)=>e?children(e).find(n=>n.namespaceURI===W&&n.localName===local):undefined;
const descendants=(e:Element,local:string)=>Array.from(e.getElementsByTagNameNS(W,local));
const ptext=(e:Element)=>descendants(e,'t').map(t=>t.textContent||'').join('').trim();
const isP=(e:Element)=>e.namespaceURI===W&&e.localName==='p';
const props=(e:Element)=>direct(e,'pPr');
const section=(e:Element)=>direct(props(e),'sectPr');
const before=(e:Element)=>{const n=direct(props(e),'pageBreakBefore');return !!n&&!['0','false','off'].includes(n.getAttributeNS(W,'val')||'');};
const breaks=(e:Element)=>descendants(e,'br').filter(n=>n.getAttributeNS(W,'type')==='page');
const blank=(e:Element)=>isP(e)&&!ptext(e)&&!descendants(e,'drawing').length&&!descendants(e,'pict').length&&!descendants(e,'object').length;
const endSection=(e:Element)=>{const s=section(e);return !!s&&(!direct(s,'type')||direct(s,'type')?.getAttributeNS(W,'val')==='nextPage');};
const heading=(e:Element):SignedPageKey[]=>isP(e)?detectSignedPageKinds(ptext(e)):[];
const xml=(s:string)=>{const d=new DOMParser().parseFromString(s,'application/xml');if(d.getElementsByTagName('parsererror').length)throw Error('Struktur XML Word tidak valid.');return d;};
type WordTarget={key:SignedPageKey;start:number;end:number;startBreak:boolean;endBreak:boolean;endProps?:Element;geometry:Element};
/** Only replace a demonstrably isolated page. Do not guess from paragraph count,
 * stale rendered page markers, or an arbitrary next heading. */
export function locateSignedWordTargets(body:Element,uploads:SignedPageUploads):WordTarget[]{
 const nodes=children(body),targets:WordTarget[]=[];
 for(const {key,label} of SIGNED_PAGE_OPTIONS){
  if(!uploads[key])continue;
  const fail=()=>{throw Error('Word skripsi: batas '+label+' belum aman. Pastikan halaman tersebut memiliki Page Break atau Section Break sebelum dan sesudahnya, lalu unggah ulang Word.');};
  const matches=nodes.map((n,i)=>heading(n).includes(key)?i:-1).filter(i=>i>=0);
  if(matches.length!==1)fail();
  const h=matches[0];let start=h,startBreak=before(nodes[h]);
  if(!startBreak){
   let i=h-1;
   while(i>=0&&blank(nodes[i])&&!breaks(nodes[i]).length&&!section(nodes[i])&&!before(nodes[i]))i--;
   if(i<0)fail();
   const previous=nodes[i];
   if(endSection(previous)||blank(previous)&&breaks(previous).length===1){start=i+1;}
   else if(blank(previous)&&before(previous)){start=i;startBreak=true;}
   else fail();
  }
  // The next explicit boundary may be a separate break paragraph, or a
  // paragraph ending with a next-page section break. Reject embedded breaks.
  let end=-1,endBreak=false,endProps:Element|undefined;
  for(let i=h;i<nodes.length;i++){
   const n=nodes[i];
   if(i>h&&before(n)){end=i-1;break;}
   if(n.namespaceURI===W&&n.localName==='sectPr'){end=i-1;break;}
   if(!isP(n)&&!(n.namespaceURI===W&&n.localName==='tbl'))fail();
   if(i>h&&(heading(n).length||/^(?:BAB\s+[IVX]+\b|ABSTRAK|MOTTO|DAFTAR ISI|KATA PENGANTAR|DAFTAR PUSTAKA|RIWAYAT HIDUP|LAMPIRAN(?:\s+\d+)?$)/i.test(ptext(n))))fail();
   if(section(n)){if(!endSection(n)||breaks(n).length)fail();end=i;endProps=section(n);break;}
   if(breaks(n).length){
    if(!blank(n)||breaks(n).length!==1)fail();
    end=i;endBreak=true;break;
   }
  }
  if(end<h||end<start||breaks(nodes[h]).length||section(nodes[h])&&end!==h)fail();
  // The applicable section's geometry comes from its terminating sectPr.
  const geometry=nodes.slice(end).map(n=>n.localName==='sectPr'?n:section(n)).find(Boolean);
  if(!geometry||!direct(geometry,'pgSz')||!direct(geometry,'pgMar'))fail();
  targets.push({key,start,end,startBreak,endBreak,endProps,geometry:geometry!});
 }
 targets.sort((a,b)=>a.start-b.start);
 if(targets.some((x,i)=>i>0&&x.start<=targets[i-1].end))throw Error('Rentang halaman Word tumpang tindih.');
 return targets;
}
async function renderSignedPng(upload:SignedPageUpload):Promise<{bytes:Uint8Array;width:number;height:number}>{
 // Reuse the Vite PDF.js worker configured by the existing splitter.
 await import('../../pisahSkripsi/lib/pdfExtractor');
 const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
 const task=pdfjs.getDocument({data:new Uint8Array(await upload.pdf.arrayBuffer()),isEvalSupported:false,useWasm:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,useSystemFonts:true});
 try{
  const doc=await task.promise,page=await doc.getPage(upload.page);
  const base=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(3,3500/Math.max(base.width,base.height))});
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas halaman tanda tangan tidak tersedia.');
  await page.render({canvas,canvasContext:ctx,viewport,background:'white'}).promise;
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Gagal merender halaman tanda tangan.')),'image/png'));
  return {bytes:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height};
 }finally{await task.destroy().catch(()=>{});}
}
const numberAttr=(e:Element|undefined,k:string)=>Number(e?.getAttributeNS(W,k)||0);
export async function replaceSignedThesisWord(source:Blob,uploads:SignedPageUploads,onProgress?:(s:string)=>void):Promise<Blob>{
 const zip=await JSZip.loadAsync(await source.arrayBuffer());
 const part=zip.file('word/document.xml'),relsPart=zip.file('word/_rels/document.xml.rels'),ctPart=zip.file('[Content_Types].xml');
 if(!part||!ctPart)throw Error('Word skripsi tidak valid.');
 const doc=xml(await part.async('string')),body=doc.getElementsByTagNameNS(W,'body')[0];
 if(!body)throw Error('Isi Word skripsi tidak ditemukan.');
 const targets=locateSignedWordTargets(body,uploads);
 if(!targets.length)return source;
 const rels=xml(relsPart?await relsPart.async('string'):'<Relationships xmlns="'+REL+'"/>');
 const ct=xml(await ctPart.async('string'));
 if(!Array.from(ct.getElementsByTagNameNS(CT,'Default')).some(x=>x.getAttribute('Extension')?.toLowerCase()==='png')){
  const n=ct.createElementNS(CT,'Default');n.setAttribute('Extension','png');n.setAttribute('ContentType','image/png');ct.documentElement.appendChild(n);
 }
 const nodes=children(body);
 const ids=new Set(Array.from(rels.getElementsByTagNameNS(REL,'Relationship')).map(x=>x.getAttribute('Id')));
 let drawingId=Math.max(0,...Array.from(doc.getElementsByTagNameNS(WP,'docPr')).map(n=>Number(n.getAttribute('id'))||0));
 for(const target of [...targets].reverse()){
  onProgress?.('CD: memasukkan halaman bertanda tangan '+target.key.replace(/_/g,' ')+' ke Word...');
  const image=await renderSignedPng(uploads[target.key]!);
  let seq=1;while(ids.has('rIdZainSigned'+seq)||zip.file('word/media/zain_signed_'+seq+'.png'))seq++;
  const rid='rIdZainSigned'+seq,name='zain_signed_'+seq+'.png';ids.add(rid);zip.file('word/media/'+name,image.bytes);
  const relation=rels.createElementNS(REL,'Relationship');relation.setAttribute('Id',rid);relation.setAttribute('Type',R+'/image');relation.setAttribute('Target','media/'+name);rels.documentElement.appendChild(relation);
  const pg=direct(target.geometry,'pgSz'),mar=direct(target.geometry,'pgMar');
  // Leave space for the paragraph line and section-break marker.
  const width=numberAttr(pg,'w')-numberAttr(mar,'left')-numberAttr(mar,'right')-numberAttr(mar,'gutter')-80;
  const height=numberAttr(pg,'h')-numberAttr(mar,'top')-numberAttr(mar,'bottom')-440;
  if(width<1000||height<1000)throw Error('Ukuran area cetak Word tidak valid.');
  const scale=Math.min(width*635/image.width,height*635/image.height);
  const cx=Math.floor(image.width*scale),cy=Math.floor(image.height*scale),id=++drawingId;
  const para=xml('<w:p xmlns:w="'+W+'" xmlns:r="'+R+'" xmlns:wp="'+WP+'" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:pPr><w:pStyle w:val="Normal"/>'+(target.startBreak?'<w:pageBreakBefore/>':'')+'<w:keepNext w:val="0"/><w:keepLines w:val="0"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+id+'" name="ZAIN Signed Page '+id+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+id+'" name="'+name+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+rid+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>');
  const inserted=doc.importNode(para.documentElement,true);
  body.insertBefore(inserted,nodes[target.start]);
  // Preserve the original section break properties and explicit page-break
  // carrier rather than adding page breaks to all unaffected content.
  if(target.endProps||target.endBreak){
   const carrier=nodes[target.end].cloneNode(true) as Element;
   for(const child of children(carrier))if(child.localName!=='pPr')carrier.removeChild(child);
   if(target.endBreak){const run=doc.createElementNS(W,'w:r'),br=doc.createElementNS(W,'w:br');br.setAttributeNS(W,'w:type','page');run.appendChild(br);carrier.appendChild(run);}
   body.insertBefore(carrier,nodes[target.start]);
  }
  for(let i=target.start;i<=target.end;i++)body.removeChild(nodes[i]);
 }
 const serialize=new XMLSerializer();
 zip.file('word/document.xml',serialize.serializeToString(doc));zip.file('word/_rels/document.xml.rels',serialize.serializeToString(rels));zip.file('[Content_Types].xml',serialize.serializeToString(ct));
 return zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:3},mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
