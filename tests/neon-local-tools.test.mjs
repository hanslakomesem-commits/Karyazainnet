import {test} from 'node:test';import assert from 'node:assert/strict';import {canOpenLocalRecovery,assertRecoveryAdmin} from '../src/utils/neonLocalTools.mjs';
const admin={account_role:'admin',transactions_enabled:false,email:'admin@example.test'};
test('only explicit local modules for verified recovery admin',()=>{for(const tool of ['art-6','art-7','label-103','split-1','split-2','split-3'])assert.equal(canOpenLocalRecovery(admin,tool),true);for(const tool of ['art-1','nota-1','cover-2','toga-1'])assert.equal(canOpenLocalRecovery(admin,tool),false);for(const role of ['public','reseller'])for(const tool of ['art-7','split-1','split-2','split-3'])assert.equal(canOpenLocalRecovery({...admin,account_role:role},tool),false);assert.equal(canOpenLocalRecovery(null,'art-6'),false);assert.equal(canOpenLocalRecovery({...admin,transactions_enabled:true},'art-6'),false);});
test('fresh verification denies switched identity and revoked role',async()=>{await assertRecoveryAdmin({account:async()=>admin},admin.email);await assert.rejects(assertRecoveryAdmin({account:async()=>({...admin,email:'other@example.test'})},admin.email));await assert.rejects(assertRecoveryAdmin({account:async()=>({...admin,account_role:'public'})},admin.email));});

import {readFileSync} from 'node:fs';
test('Menu 2 routes use native splitter, local-only PDF path and verified downloads',()=>{
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 const app=readFileSync('src/pisahSkripsi/App.tsx','utf8');
 const pdf=readFileSync('src/pisahSkripsi/lib/pdfExtractor.ts','utf8');
 const batch=readFileSync('src/pisahSkripsi/components/BatchSplitterView.tsx','utf8');
 const signed=readFileSync('src/pisahSkripsi/components/SignedPagesUpload.tsx','utf8');
 assert.ok(dash.includes('LocalSplitter key={active} recoveryLocalOnly'));
 assert.ok(dash.includes('openGeneration!==generation.current'));
 assert.ok(app.includes('if(!recoveryLocalOnly){'));
 assert.ok(app.includes('!recoveryLocalOnly&&<AdminLoginModal'));
 assert.ok(pdf.indexOf('if(localOnly)throw Error')<pdf.indexOf("fetch(backendUrl('/api/extract-pdf-text')"));
 assert.ok(batch.includes('extractPdfText(pdfBuffer,undefined,undefined,recoveryLocalOnly)'));
 assert.ok(signed.includes('extractPdfText(bytes,undefined,undefined,recoveryLocalOnly)'));
});
