import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {detectSignedPageKinds,signedIdentity,automaticSignedTarget,replaceSignedPages,replacementSectionRanges,type SignedReplacement} from '../src/pisahSkripsi/lib/signedPageReplacement';
import type {SectionRange,ThesisMetadata} from '../src/pisahSkripsi/types';
const meta:ThesisMetadata={nama:'Ahmad Fauzi',nim:'22384011031',prodi:'IAT',prodiCode:'IAT',judul:'Judul penelitian',email:''};
const range=(key:SectionRange['key'],startPage:number,endPage:number):SectionRange=>({key,label:key,filename:key+'.pdf',startPage,endPage,pageCount:startPage?endPage-startPage+1:0,detected:startPage>0});
const buf=async(widths:number[])=>{const d=await PDFDocument.create();for(const w of widths)d.addPage([w,800]);return new Uint8Array(await d.save()).buffer;};
test('classifies three standalone headings, not TOC rows or filename',()=>{
 assert.deepEqual(detectSignedPageKinds('LEMBAR PERSETUJUAN\nAhmad Fauzi'),['HALAMAN_PERSETUJUAN']);
 assert.deepEqual(detectSignedPageKinds('PENGESAHAN SKRIPSI\nDewan Penguji'),['HALAMAN_PENGESAHAN']);
 assert.deepEqual(detectSignedPageKinds('PERNYATAAN KEASLIAN\nTULISAN\nAhmad Fauzi'),['KEASLIAN_TULISAN']);
 assert.deepEqual(detectSignedPageKinds('DAFTAR ISI\nHALAMAN PERSETUJUAN .... ii\nHALAMAN PENGESAHAN .... iii'),[]);
 assert.deepEqual(detectSignedPageKinds('PERSETUJUAN PEMBIMBING\nPENGESAHAN SKRIPSI'),['HALAMAN_PERSETUJUAN','HALAMAN_PENGESAHAN']);
});
test('identity and ambiguous target protection',()=>{
 assert.equal(signedIdentity('Ahmad Fauzi\nNIM: 22384011031',meta),'match');
 assert.equal(signedIdentity('Ahmad Fauzi\nNIM: 22384011032',meta),'conflict');
 assert.equal(signedIdentity('Nama tidak terbaca',meta),'unknown');
 const pages=[{pageNumber:1,text:'Cover'},{pageNumber:2,text:'PERSETUJUAN PEMBIMBING'},{pageNumber:3,text:'BAB I'}];
 const sections=[range('COVER',1,1),range('HALAMAN_PERSETUJUAN',2,2),range('BAB_I',3,3)];
 assert.equal(automaticSignedTarget('HALAMAN_PERSETUJUAN',pages,sections),2);
 assert.equal(automaticSignedTarget('HALAMAN_PERSETUJUAN',[...pages,{pageNumber:4,text:'PERSETUJUAN PEMBIMBING'}],sections),0);
});
test('replace exact positions; preserve count, remaining pages and photo canvas size',async()=>{
 const original=await buf([500,501,502,503,504]);
 const additional=await buf([650,651]);
 const r:SignedReplacement[]=[
  {kind:'HALAMAN_PERSETUJUAN',target:2,buffer:additional,sourcePage:2,isPhoto:false,text:'PERSETUJUAN'},
  {kind:'HALAMAN_PENGESAHAN',target:3,buffer:additional,sourcePage:1,isPhoto:true,text:'PENGESAHAN'},
 ];
 // embedPage needs a content stream for the photo fixture.
 const photo=await PDFDocument.load(additional);photo.getPage(0).drawRectangle({x:10,y:10,width:30,height:20});r[1].buffer=new Uint8Array(await photo.save()).buffer;
 const result=await PDFDocument.load(await replaceSignedPages(original,r));
 assert.equal(result.getPageCount(),5);
 assert.deepEqual(result.getPages().map(p=>p.getWidth()),[500,651,502,503,504]);
 await assert.rejects(replaceSignedPages(original,[r[0],{...r[1],target:2}]));
 await assert.rejects(replaceSignedPages(original,[{...r[0],target:1}]));
 const sections=[range('COVER',1,1),range('HALAMAN_PERSETUJUAN',2,2),range('HALAMAN_PENGESAHAN',3,3),range('BAB_I',4,5)];
 assert.deepEqual(replacementSectionRanges(sections,r,5).map(s=>[s.startPage,s.endPage]),[[1,1],[2,2],[3,3],[4,5]]);
 assert.throws(()=>replacementSectionRanges(sections,[{...r[0],target:4}],5));
});
