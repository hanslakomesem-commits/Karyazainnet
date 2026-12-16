import test from 'node:test';
import assert from 'node:assert/strict';
import {selectDatabaseRoute,authorizeNeonDocument} from '../server/unified/databaseRouter.mjs';
const id='test-admin-id';
const token='eyJhbGciOiJSUzI1NiJ9.'+Buffer.from(JSON.stringify({sub:id})).toString('base64url')+'.signature';
const env={ZAIN_UNIFIED_NEON_DOCUMENTS:'1',ZAIN_UNIFIED_NEON_ADMIN_IDS:id};
const account={account_role:'admin',transactions_enabled:false,wallet_status:'MATCHED'};
test('Neon permits document mode only, never settlement, payment or refund',()=>{
 assert.deepEqual(selectDatabaseRoute({provider:'neon',neonEnabled:true}),{provider:'neon',writeAuthority:null});
 for(const operation of ['wallet','payment','refund','transaction','unknown'])assert.equal(selectDatabaseRoute({provider:'neon',neonEnabled:true,operation}).provider,null);
 assert.equal(selectDatabaseRoute({provider:'neon'}).provider,null);
 assert.equal(selectDatabaseRoute({provider:'unknown'}).provider,null);
 assert.equal(selectDatabaseRoute({provider:'supabase',operation:'payment'}).writeAuthority,'supabase');
});
test('feature disabled, invalid token and missing allowlist never contact Neon',async()=>{
 let calls=0;const request=async()=>{calls++;return new Response(JSON.stringify(account));};
 assert.equal(await authorizeNeonDocument(token,{env:{},request}),false);
 assert.equal(await authorizeNeonDocument(token,{env:{ZAIN_UNIFIED_NEON_DOCUMENTS:'1'},request}),false);
 assert.equal(await authorizeNeonDocument('not-a-jwt',{env,request}),false);
 assert.equal(calls,0);
});
test('only verified and allowlisted Neon admin can use common engine; no fail-open',async()=>{
 let calls=0;
 const request=async(url,options)=>{
  calls++;assert.match(url,/\.neon\.tech\/zainnet_backup\/rest\/v1\/rpc\/academic_account_status$/);
  assert.equal(options.headers.Authorization,'Bearer '+token);
  assert.equal(options.redirect,'error');assert.equal(options.headers['Content-Profile'],'nota_recovery');
  return new Response(JSON.stringify(account));
 };
 assert.equal(await authorizeNeonDocument(token,{env,request}),true);
 assert.equal(calls,1);
 assert.equal(await authorizeNeonDocument(token,{env:{...env,ZAIN_UNIFIED_NEON_ADMIN_IDS:'someone-else'},request}),false);
 for(const a of [{...account,account_role:'public'},{...account,account_role:'reseller'},{...account,transactions_enabled:true},{...account,wallet_status:'INVALID'}]){
  assert.equal(await authorizeNeonDocument(token,{env,request:async()=>new Response(JSON.stringify(a))}),false);
 }
 for(const status of [401,403,429,503])assert.equal(await authorizeNeonDocument(token,{env,request:async()=>new Response('{}',{status})}),false);
 assert.equal(await authorizeNeonDocument(token,{env,request:async()=>{throw Error('offline')}}),false);
});

import {readFileSync} from 'node:fs';
import {createNeonRecovery} from '../src/utils/neonRecovery.mjs';
test('Neon credential stays short-lived and is denied to non-admin or mismatched email',async()=>{
 const email='test@example.invalid';
 let role='admin',calls=[];
 const mock=async(url,options)=>{
  calls.push(url);
  if(url.endsWith('/get-session'))return new Response(JSON.stringify({user:{email,emailVerified:true}}));
  if(url.endsWith('/token'))return new Response(JSON.stringify({token}));
  assert.equal(options.headers.Authorization,'Bearer '+token);
  return new Response(JSON.stringify({account_role:role,wallet_status:'MATCHED',snapshot_balance:100,transactions_enabled:false}));
 };
 const api=createNeonRecovery(mock);
 const info=await api.account(email);assert.equal(info.token,undefined);
 const credential=await api.documentCredential(email);assert.equal(credential.token,token);assert.equal(credential.account.transactions_enabled,false);
 role='reseller';await assert.rejects(api.documentCredential(email),/khusus admin/);
 role='admin';await assert.rejects(api.documentCredential('other@example.invalid'),/Email sesi berbeda/);
 assert.ok(calls.every(url=>url.includes('.neon.tech/')));
});
test('shared article engines require explicit staging opt-in and server verification',()=>{
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 const link6=readFileSync('src/components/ArtikelGeminiView.tsx','utf8');
 const link7=readFileSync('src/journalConverter/App.tsx','utf8');
 const server=readFileSync('server.ts','utf8');
 const service=readFileSync('src/lib/gemini-service.ts','utf8');
 assert.match(dash,/VITE_ZAIN_UNIFIED_NEON_DOCUMENTS==='1'/);
 assert.ok(dash.includes('recoveryLocalOnly={!unifiedEnabled}'));
 assert.ok(dash.includes("fetch('/api/journal7/authorize-local'"));
 assert.ok(dash.includes("neonDocumentAccess={{verify:verifyUnified,token:documentToken,adminIdentity:"));
 assert.ok(link6.includes('await neonDocumentAccess.verify()'));
 assert.ok(link6.includes('neonToken:neonDocumentAccess?.token'));
 assert.ok(link7.includes("requestHeaders.set('X-Zain-Auth-Provider','neon')"));
 assert.ok(link7.includes("Reservasi lintas database ditolak"));
 assert.ok(service.includes("headers.set('X-Zain-Auth-Provider','neon')"));
 const translate=server.slice(server.indexOf("app.post('/api/gemini/translate-abstract'"));
 assert.ok(translate.indexOf('await authorizeNeonDocument(token)')<translate.indexOf('getAI()'));
});

import {canOpenLocalRecovery} from '../src/utils/neonLocalTools.mjs';
test('unified dashboard only enables explicitly audited document modules for verified recovery admins',()=>{
 const admin={account_role:'admin',transactions_enabled:false};
 for(const id of ['num-2','num-3','foto-1','gabung-1','split-3','cover-3','cover-2','plag-2']){
  assert.equal(canOpenLocalRecovery(admin,id),false);
  assert.equal(canOpenLocalRecovery(admin,id,true),true);
  for(const account_role of ['public','reseller'])assert.equal(canOpenLocalRecovery({...admin,account_role},id,true),false);
  assert.equal(canOpenLocalRecovery({...admin,transactions_enabled:true},id,true),false);
 }
 for(const id of ['nota-1','toga-1','cover-1','art-1','unknown'])assert.equal(canOpenLocalRecovery(admin,id,true),false);
});
test('shared dashboard does not load production sessions, expose checkout actions or bypass export verification',()=>{
 const card=readFileSync('src/components/ToolCard.tsx','utf8');
 const category=readFileSync('src/components/CategorySection.tsx','utf8');
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 assert.ok(card.includes('recoveryAccess===undefined?getSessionForTool'));
 assert.ok(card.includes('if(recoveryAccess!==undefined){setSession(null);return;}'));
 assert.ok(card.includes('if(recoveryAccess!==undefined){if(recoveryAccess)onOpen(tool);return;}'));
 assert.ok(card.includes('disabled={!recoveryAccess}'));
 assert.ok(category.includes('recoveryAccess={recoveryReadOnly?Boolean(recoveryCanOpen?.(tool)):undefined}'));
 assert.ok(dash.includes('recoverySharedCards={unifiedEnabled}'));
 assert.ok(dash.includes('onCheckoutRequest={unavailable}'));
 assert.ok(dash.includes('<Numbering2 initialTocMode="manual_sync" onCorrectionComplete={async()=>{await verifyUnified();}}'));
 assert.ok(dash.includes('<Numbering3 onCorrectionComplete={async()=>{await verifyUnified();}}'));
});

test('document-only splitter cannot open its nested admin or payment UI',()=>{
 const app=readFileSync('src/pisahSkripsi/App.tsx','utf8');
 const nav=readFileSync('src/pisahSkripsi/components/Navbar.tsx','utf8');
 const split=readFileSync('src/pisahSkripsi/components/SectionSplitterView.tsx','utf8');
 assert.ok(app.includes("!recoveryDocumentOnly&&localStorage.getItem('admin_logged_in')"));
 assert.ok(app.includes("!recoveryDocumentOnly&&activeTab === 'admin'"));
 assert.ok(app.includes('!recoveryDocumentOnly&&<AdminLoginModal'));
 assert.equal((app.match(/recoveryDocumentOnly=\{recoveryDocumentOnly\}/g)||[]).length,2);
 assert.ok(nav.includes('!recoveryDocumentOnly&&(isAdminLoggedIn'));
 assert.ok(split.includes('!recoveryDocumentOnly&&<QrisPaymentModal'));
});
test('photo, merge, split and label share existing production components behind recovery gate',()=>{
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 for(const component of ['SharedPhoto','SharedMerge','SharedSplit']){
  const start=dash.indexOf('<'+component+' ');
  assert.ok(start>=0);
  const jsx=dash.slice(start,dash.indexOf('/>',start));
  assert.ok(jsx.includes('onExportComplete={async()=>{await verifyUnified();}}'),component);
 }
 assert.ok(dash.includes('<SharedSplit recoveryDocumentOnly'));
 assert.ok(dash.includes('<LocalLabel recoveryManualOnly={!unifiedEnabled}'));
 assert.ok(dash.includes('if(unifiedEnabled)await verifyUnified();else await verify();'));
});

test('shared Yasin rendering uses session master, never reads or writes production storage in recovery',()=>{
 const c=readFileSync('src/yasin/YasinCoverView.tsx','utf8');
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 assert.ok(c.indexOf('if(recoveryDocumentOnly){setLoading(false)')<c.indexOf('database().storage.from(bucket).download(masterKey)'));
 assert.ok(c.includes("if(recoveryDocumentOnly)throw Error('Penyimpanan master produksi terkunci.')"));
 assert.ok(c.includes('if(recoveryDocumentOnly||operation.current||!masterBlob.current)return'));
 assert.ok(c.includes('!recoveryDocumentOnly&&master&&!masterStored'));
 assert.ok(c.includes("await onExportComplete?.(base+'.pdf');save(blob,base+'.pdf')"));
 assert.ok(c.includes("await onExportComplete?.(base+'.'+format);save(blob,base+'.'+format)"));
 assert.ok(dash.includes('<SharedYasin recoveryDocumentOnly onExportComplete={async()=>{await verifyUnified();}}'));
});
test('cover OCR respects emergency stop even outside React and verifies Neon before processing',()=>{
 const browser=readFileSync('public/hardcover-link2/gemini-cover-ocr.js','utf8');
 const server=readFileSync('server/hardcoverCoverOcr/router.ts','utf8');
 assert.ok(browser.includes('const EMERGENCY_API_STOP = true'));
 assert.ok(browser.indexOf('if(EMERGENCY_API_STOP)throw Error')<browser.indexOf('await fetch(`'));
 assert.ok(browser.slice(browser.indexOf('async function accessToken')).includes('if(EMERGENCY_API_STOP)throw Error'));
 assert.ok(server.includes("if(!await authorizeNeonDocument(bearer))return res.status(403)"));
 assert.ok(server.indexOf('if(emergencyApiStopped(supabaseUrl))')<server.indexOf('const supabase = createClient'));
 assert.ok(server.includes("userId='neon:'+claims.sub"));
});

test('cover bridge accepts only the expected same-origin frame and keeps JWT in parent',()=>{
 const parent=readFileSync('src/components/UnifiedCoverFrame.tsx','utf8');
 const child=readFileSync('public/hardcover-link2/recovery-bridge.js','utf8');
 const ocr=readFileSync('public/hardcover-link2/gemini-cover-ocr.js','utf8');
 const app=readFileSync('public/hardcover-link2/app.js','utf8');
 assert.ok(parent.includes('e.source!==source||e.origin!==window.location.origin'));
 assert.ok(parent.includes('await access.current.verify()'));
 assert.ok(parent.includes("Authorization:'Bearer '+await access.current.token()"));
 assert.ok(parent.includes("'X-Zain-Auth-Provider':'neon'"));
 assert.ok(child.includes('e.origin!==location.origin||e.source!==window.parent'));
 assert.ok(child.includes("window.parent.postMessage({type:'zain-cover-request',id,operation,payload},location.origin)"));
 assert.ok(!child.includes('localStorage')&&!child.includes('Authorization'));
 assert.ok(ocr.indexOf('if(recoveryCoverMode)')<ocr.indexOf('let token = await accessToken()'));
 assert.ok(app.includes('async function triggerDownload(blob,name){\n await verifyCoverExport();'));
 assert.ok(app.includes("for(const id of ['singleDownloadLink','batchDownloadLink'])"));
});
test('revision tool uses original engine and preserves authentication, quota and rate limit boundaries',()=>{
 const app=readFileSync('src/plagiarismV2/App.tsx','utf8');
 const transport=readFileSync('src/plagiarismV2/lib/pdfClientParser.ts','utf8');
 const server=readFileSync('server/plagiarismV2/router.ts','utf8');
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 assert.ok(app.includes('sharedFetchJson<T>(url,options,timeoutMs,neonToken)'));
 assert.ok(transport.includes("if(neonToken){headers.set('Authorization','Bearer '+await neonToken())"));
 assert.ok(transport.includes("headers.set('X-Zain-Auth-Provider','neon')"));
 assert.ok(server.includes('if(!await authorizeNeonDocument(token))'));
 assert.ok(server.includes('if(++record.count>50)'));
 assert.ok(server.includes('if(emergencyApiStopped(url))'));
 assert.ok(dash.includes('<SharedRevision neonToken={documentToken} onExportComplete={async()=>{await verifyUnified();}}'));
 assert.ok(dash.includes('<SharedCover verify={verifyUnified} token={documentToken}/>'));
});

test('Link 7 recovery uses the production three-package selector and signed-page pipeline',()=>{
 const app=readFileSync('src/journalConverter/App.tsx','utf8');
 const uploader=readFileSync('src/journalConverter/components/SkripsiUploader.tsx','utf8');
 const bundle=readFileSync('src/journalConverter/utils/bundleExport.ts','utf8');
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 for(const mode of ['word','zip','zip-split'])assert.ok(app.includes("setOutputMode('"+mode+"')"));
 assert.ok(app.includes('Paket lengkap 5 file (.zip)'));
 assert.ok(app.includes('Paket Lengkap + Pisah-pisah File (.zip)'));
 assert.ok(app.includes('Artikel + Cover CD (2 Word)'));
 assert.ok(app.includes("outputMode!=='word'&&!input.originalPdf"));
 assert.ok(app.includes("includeLibrary:outputModeRef.current==='zip-split'"));
 assert.ok(uploader.includes('SignedLibraryPagePicker'));
 assert.ok(bundle.includes('replaceSignedThesisWord'));
 assert.ok(bundle.includes('replaceSignedThesisPdf'));
 assert.ok(bundle.includes('5+library.count'));
 assert.ok(dash.includes('<Unified7 isAdmin neonDocumentAccess='));
 assert.ok(app.includes('neonDocumentAccess={neonDocumentAccess}'));
});
test('Link 7 template-only and footnote helpers use verified provider rather than old Supabase session in Neon',()=>{
 const foot=readFileSync('src/journalConverter/components/FootnoteManager.tsx','utf8');
 const template=readFileSync('src/journalConverter/utils/templateOnly.ts','utf8');
 const view=readFileSync('src/journalConverter/TemplateOnlyView.tsx','utf8');
 assert.ok(foot.includes('await neonDocumentAccess.verify()'));
 assert.ok(foot.includes("headers['X-Zain-Auth-Provider']='neon'"));
 assert.ok(template.includes('const adminId=await verifyAdmin()'));
 assert.ok(template.includes('if(await verifyAdmin()!==adminId)'));
 assert.ok(view.includes('formatExistingArticle(file,journal,verifyAdmin)'));
});
