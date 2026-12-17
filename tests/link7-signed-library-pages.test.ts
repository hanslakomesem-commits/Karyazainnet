import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {readSignedPage,replaceSignedSectionFirstPage,assertSignedPageTargets,validSignedPage} from '../src/journalConverter/utils/signedLibraryPages';
import fs from 'node:fs';
test('use chosen signed PDF page and retain original trailing pages including motto',async()=>{
 const original=await PDFDocument.create();original.addPage([101,200]);original.addPage([102,200]);
 const replacement=await PDFDocument.create();replacement.addPage([301,400]);replacement.addPage([302,400]);
 const file=new File([new Uint8Array(await replacement.save())],'ttd.pdf',{type:'application/pdf'});
 const upload=await readSignedPage(file);assert.equal(validSignedPage(upload),false);
 const source=new Blob([new Uint8Array(await original.save())],{type:'application/pdf'});
 const result=await replaceSignedSectionFirstPage(source,{...upload,page:2});
 const out=await PDFDocument.load(await result.arrayBuffer());assert.equal(out.getPageCount(),2);assert.equal(out.getPage(0).getWidth(),302);assert.equal(out.getPage(1).getWidth(),102);
 assert.equal((await PDFDocument.load(await source.arrayBuffer())).getPage(0).getWidth(),101);
 assert.throws(()=>assertSignedPageTargets([],{HALAMAN_PERSETUJUAN:{...upload,page:2}}));
 await assert.rejects(()=>replaceSignedSectionFirstPage(source,{...upload,page:3}));
});
test('optional signed pages synchronize CD Word, CD PDF and PERPUS',()=>{
 const app=fs.readFileSync('src/journalConverter/App.tsx','utf8'),bundle=fs.readFileSync('src/journalConverter/utils/bundleExport.ts','utf8'),uploader=fs.readFileSync('src/journalConverter/components/SkripsiUploader.tsx','utf8');
 assert.ok(app.includes("signedPages:outputModeRef.current==='zip-split'?signedPages:undefined"));
 assert.ok(bundle.includes("folder.file(`Skripsi_${fileName}.pdf`, thesisPdf)"));
 assert.ok(bundle.includes('appendPreparedLibraryPackage(root,thesisPdf,libraryPlan,onProgress)'));
 assert.ok(bundle.includes('replaceSignedThesisWord(thesis.word,prepared.signedPages,onProgress)'));
 assert.ok(bundle.includes('replaceSignedThesisPdf(thesis.pdf,libraryPlan.sections,prepared.signedPages)'));
 assert.ok(bundle.includes('folder.file(`Skripsi_${fileName}.docx`, thesisWord)'));
 assert.ok(uploader.includes("outputMode==='zip-split'&&originalPdf&&<SignedLibraryPagePicker"));
});

test('complete PDF replaces the target only and keeps original page count',async()=>{
 const {replaceSignedThesisPdf}=await import('../src/journalConverter/utils/signedThesisExport');
 const original=await PDFDocument.create();for(const width of [101,102,103,104])original.addPage([width,200]);
 const scan=await PDFDocument.create();scan.addPage([301,400]);
 const file=new File([new Uint8Array(await scan.save())],'signed.pdf');
 const upload=await readSignedPage(file);
 const source=new Blob([new Uint8Array(await original.save())],{type:'application/pdf'});
 const sections=[{key:'HALAMAN_PERSETUJUAN' as const,label:'Persetujuan',filename:'p.pdf',startPage:2,endPage:2,pageCount:1,detected:true}];
 const updated=await replaceSignedThesisPdf(source,sections,{HALAMAN_PERSETUJUAN:upload});
 const out=await PDFDocument.load(await updated.arrayBuffer());
 assert.deepEqual(out.getPages().map(p=>p.getWidth()),[101,301,103,104]);
 assert.deepEqual((await PDFDocument.load(await source.arrayBuffer())).getPages().map(p=>p.getWidth()),[101,102,103,104]);
});
