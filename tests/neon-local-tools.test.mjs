import {test} from 'node:test';import assert from 'node:assert/strict';import {canOpenLocalRecovery,assertRecoveryAdmin} from '../src/utils/neonLocalTools.mjs';
const admin={account_role:'admin',transactions_enabled:false,email:'admin@example.test'};
test('only explicit recovery modules for verified admin',()=>{for(const tool of ['art-6','art-7','label-103','split-1','split-2','split-3','num-2','num-3','foto-1','gabung-1','cover-3','nota-1','toga-1'])assert.equal(canOpenLocalRecovery(admin,tool),true);for(const tool of ['art-1','num-1','cover-2','mak-1'])assert.equal(canOpenLocalRecovery(admin,tool),false);for(const role of ['public','reseller'])for(const tool of ['art-7','split-1','split-2','split-3'])assert.equal(canOpenLocalRecovery({...admin,account_role:role},tool),false);assert.equal(canOpenLocalRecovery(null,'art-6'),false);assert.equal(canOpenLocalRecovery({...admin,transactions_enabled:true},'art-6'),false);});
test('fresh verification denies switched identity and revoked role',async()=>{await assertRecoveryAdmin({account:async()=>admin},admin.email);await assert.rejects(assertRecoveryAdmin({account:async()=>({...admin,email:'other@example.test'})},admin.email));await assert.rejects(assertRecoveryAdmin({account:async()=>({...admin,account_role:'public'})},admin.email));});

import {readFileSync} from 'node:fs';
test('Menu 2 Link 1/2 use original iframe and Link 3 uses verified native splitter',()=>{
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 const app=readFileSync('src/pisahSkripsi/App.tsx','utf8');
 const pdf=readFileSync('src/pisahSkripsi/lib/pdfExtractor.ts','utf8');
 const batch=readFileSync('src/pisahSkripsi/components/BatchSplitterView.tsx','utf8');
 const signed=readFileSync('src/pisahSkripsi/components/SignedPagesUpload.tsx','utf8');
 assert.ok(dash.includes("id==='split-1'||id==='split-2'"));
 assert.ok(dash.includes('src={splitIframeTool.url}'));
 assert.ok(dash.includes("active==='split-3'?<LocalSplitter key={active} recoveryLocalOnly recoveryLink={3}"));
 assert.ok(dash.includes("await verify();if(n===generation.current){setActive(tool.id)"));
 assert.ok(!dash.includes('/^split-[123]$/'));
 const data=readFileSync('src/data/toolsData.ts','utf8');
 assert.ok(data.includes('https://pemisah-pdf-skripsi-generator-artikel-ilmiah-1.ai.studio/'));
 assert.ok(data.includes('https://pemisah-pdf-skripsi-generator-artikel-ilmiah-2.ai.studio/'));
 assert.ok(dash.includes('openGeneration!==generation.current'));
 assert.ok(app.includes('if(!recoveryLocalOnly){'));
 assert.ok(app.includes('!recoveryLocalOnly&&<AdminLoginModal'));
 assert.ok(pdf.indexOf('if (localOnly && !allowAutomaticRecovery) {')>=0 && pdf.indexOf('if (localOnly && !allowAutomaticRecovery) {')<pdf.indexOf("fetch(backendUrl('/api/extract-pdf-text')"));
 assert.ok(batch.includes('extractPdfText(pdfBuffer,undefined,undefined,recoveryLocalOnly,recoveryLocalOnly)'));
 assert.ok(signed.includes('extractPdfText(bytes,undefined,undefined,recoveryLocalOnly,recoveryLocalOnly)'));
});

test('expanded native modules retain export verification and isolate business services',()=>{const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');for(const tool of ['num-2','num-3','foto-1','gabung-1','cover-3','nota-1','toga-1']){assert.equal(canOpenLocalRecovery(admin,tool),true);assert.equal(canOpenLocalRecovery({...admin,account_role:'public'},tool),false);assert.equal(canOpenLocalRecovery({...admin,transactions_enabled:true},tool),false);}assert.ok(dash.includes('onCorrectionComplete={verifyExport}'));assert.ok(dash.includes('recoveryDocumentOnly onExportComplete={verifyExport}'));assert.ok(dash.includes('https://zainnet-nota-v8.pages.dev/'));assert.ok(dash.includes('https://sewatoga.pages.dev/'));});

test('Link 3 automatically recovers through Render and OCR, never blank manual ranges',()=>{const app=readFileSync('src/pisahSkripsi/App.tsx','utf8');const pdf=readFileSync('src/pisahSkripsi/lib/pdfExtractor.ts','utf8');assert.ok(app.includes('recoveryLocalOnly, recoveryLocalOnly && recoveryLink === 3'));assert.ok(!app.includes('Mode pemisahan manual'));assert.ok(!pdf.includes('manualRecovery'));assert.ok(pdf.includes('data.totalPages !== physical'));assert.ok(pdf.includes('await forceHighPrecisionOcr(pdfBuffer, onProgress)'));assert.ok(app.includes("sec.key==='BAB_I'"));});
