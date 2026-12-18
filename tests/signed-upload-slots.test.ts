import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {automaticSignedTarget,replaceSignedPages,replacementSectionRanges,signedPageKinds,type SignedReplacement} from '../src/pisahSkripsi/lib/signedPageReplacement';
import type {PageTextInfo,SectionRange} from '../src/pisahSkripsi/types';

const keys=['COVER','HALAMAN_PERSETUJUAN','HALAMAN_PENGESAHAN','BAB_I','KEASLIAN_TULISAN','LAMPIRAN'] as const;
const sections:SectionRange[]=keys.map((key,i)=>({key,label:key,filename:key+'.pdf',startPage:i+1,endPage:i+1,pageCount:1,detected:true}));
const pages:PageTextInfo[]=keys.map((k,i)=>({pageNumber:i+1,text:k.replaceAll('_',' ')}));
async function makePdf(widths:number[]){
 const doc=await PDFDocument.create();
 for(const width of widths){const page=doc.addPage([width,800]);page.drawText('Fixture '+width);}
 return new Uint8Array(await doc.save()).buffer;
}
test('three independent slots replace physical pages and preserve others; latest upload replaces again',async()=>{
 const original=await makePdf([601,602,603,604,605,606]);
 const replacements:SignedReplacement[]=await Promise.all(signedPageKinds.map(async(kind,i)=>({
    kind,target:automaticSignedTarget(kind,pages,sections),buffer:await makePdf([701+i]),sourcePage:1,isPhoto:false,text:''
 })));
 assert.deepEqual(replacements.map(r=>r.target),[2,3,5]);
 const merged=await replaceSignedPages(original,replacements);
 const result=await PDFDocument.load(merged);
 assert.deepEqual(result.getPages().map(p=>p.getWidth()),[601,701,702,604,703,606]);
 const ranges=replacementSectionRanges(sections,replacements,6);
 assert.deepEqual(ranges.map(s=>[s.startPage,s.endPage,s.pageCount]),sections.map(s=>[s.startPage,s.endPage,s.pageCount]));
 const updatedPages=pages.map(p=>replacements.some(r=>r.target===p.pageNumber)?{...p,text:'',isOcr:true}:p);
 assert.equal(automaticSignedTarget('HALAMAN_PENGESAHAN',updatedPages,ranges),3);
 const newer=await replaceSignedPages(merged,[{...replacements[1],buffer:await makePdf([999])}]);
 assert.deepEqual((await PDFDocument.load(newer)).getPages().map(p=>p.getWidth()),[601,701,999,604,703,606]);
});
test('photo fit preserves physical dimensions and all unselected pages',async()=>{
 const original=await makePdf([601,602,603,604,605,606]);
 const imagePdf=await PDFDocument.create();
 const png=await imagePdf.embedPng('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR5sAAAAASUVORK5CYII=');
 const page=imagePdf.addPage([1200,1600]);page.drawImage(png,{x:0,y:0,width:1200,height:1600});
 const buffer=new Uint8Array(await imagePdf.save()).buffer;
 const out=await replaceSignedPages(original,[{kind:'HALAMAN_PENGESAHAN',target:3,buffer,sourcePage:1,isPhoto:true,text:''}]);
 assert.deepEqual((await PDFDocument.load(out)).getPages().map(p=>p.getWidth()),[601,602,603,604,605,606]);
});
test('ambiguous and mismatched headings never overwrite an unrelated page',()=>{
 const duplicate=pages.map(p=>p.pageNumber===4?{...p,text:'HALAMAN PENGESAHAN'}:p);
 assert.equal(automaticSignedTarget('HALAMAN_PENGESAHAN',duplicate,sections),0);
 const wrong=pages.map(p=>p.pageNumber===3?{...p,text:'HALAMAN PERSETUJUAN'}:p);
 assert.equal(automaticSignedTarget('HALAMAN_PENGESAHAN',wrong,sections),0);
});
