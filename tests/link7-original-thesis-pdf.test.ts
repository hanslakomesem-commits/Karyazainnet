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
test('both ZIP modes require original PDF before generation and never convert thesis Word',()=>{
 const app=fs.readFileSync('src/journalConverter/App.tsx','utf8');
 const uploader=fs.readFileSync('src/journalConverter/components/SkripsiUploader.tsx','utf8');
 const bundle=fs.readFileSync('src/journalConverter/utils/bundleExport.ts','utf8');
 assert.ok(app.includes('prepareAndDownloadZip(readyArticle, thesisWord, input.originalPdf || null,'));
 assert.ok(app.includes('if (!originalWord||!originalPdf)'));
 const guard=app.indexOf("if(outputMode!=='word'&&!input.originalPdf)");
 assert.ok(guard>=0&&guard<app.indexOf('onGenerationStarted?.();'));
 assert.ok(!app.includes("convertWordToPdf(originalWord"));
 assert.ok(!app.includes('convertedThesisPdf'));
 assert.ok(bundle.includes('if (!thesis.pdf) throw'));
 assert.ok(bundle.includes('let thesisPdf:Blob = thesis.pdf;'));
 assert.ok(!bundle.includes("convertWordToPdf(thesis.word"));
 assert.ok(uploader.includes("const showOriginalPdf=outputMode!=='word'"));
 assert.ok(uploader.includes('validateOriginalThesisPdf(file)'));
 assert.ok(uploader.includes('if(showOriginalPdf&&!originalPdf)'));
 assert.ok(uploader.includes("disabled={isLoading || uploadingFile || pdfChecking || !!templateBlock || (showOriginalPdf&&(!originalPdf||"));
 assert.ok(!uploader.includes('Lanjut tanpa PDF'));
});
