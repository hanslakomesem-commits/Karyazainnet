import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {validateOriginalThesisPdf} from '../src/journalConverter/utils/thesisPdfSource';
import fs from 'node:fs';
test('valid original PDF is accepted with physical page count',async()=>{
 const doc=await PDFDocument.create();doc.addPage();doc.addPage();
 const file=new File([new Uint8Array(await doc.save())],'Skripsi.pdf',{type:'application/pdf'});
 assert.equal(await validateOriginalThesisPdf(file),2);
});
test('reject renamed, empty or corrupt PDF',async()=>{
 for(const file of [new File([''],'Skripsi.pdf'),new File(['x'.repeat(500)],'Skripsi.pdf'),new File(['%PDF-'+ 'x'.repeat(500)],'Skripsi.pdf')])await assert.rejects(()=>validateOriginalThesisPdf(file));
});
test('both ZIP modes prefer original PDF and fall back to cached automatic Word conversion',()=>{
 const app=fs.readFileSync('src/journalConverter/App.tsx','utf8');
 const uploader=fs.readFileSync('src/journalConverter/components/SkripsiUploader.tsx','utf8');
 const bundle=fs.readFileSync('src/journalConverter/utils/bundleExport.ts','utf8');
 assert.ok(app.includes('prepareAndDownloadZip(readyArticle, thesisWord, input.originalPdf || null)'));
 assert.ok(app.includes('if(originalPdf){'));
 assert.ok(app.includes("convertWordToPdf(originalWord,'Skripsi.docx'"));
 assert.ok(app.includes('convertedThesisPdf.current?.word===originalWord'));
 assert.ok(!app.includes('if (!originalWord||!originalPdf)'));
 assert.ok(!app.includes("if(outputMode!=='word'&&!input.originalPdf)"));
 assert.ok(bundle.includes('thesis.pdf || prepared?.thesisPdf || await convertWordToPdf'));
 assert.ok(uploader.includes("const showOriginalPdf=outputMode!=='word'"));
 assert.ok(uploader.includes('validateOriginalThesisPdf(file)'));
 assert.ok(!uploader.includes('(!originalPdf||pdfChecking)'));
 assert.ok(uploader.includes('Lanjut tanpa PDF'));
});
