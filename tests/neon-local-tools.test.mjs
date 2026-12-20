import {test} from 'node:test';import assert from 'node:assert/strict';import {canOpenLocalRecovery,assertRecoveryAdmin,isRecoveryIframe} from '../src/utils/neonLocalTools.mjs';
const admin={account_role:'admin',transactions_enabled:false,email:'admin@example.test'};
test('only explicit recovery modules for verified admin',()=>{for(const tool of ['art-6','art-7','label-103','split-1','split-2','split-3','num-2','num-3','foto-1','gabung-1','cover-3','nota-1','toga-1'])assert.equal(canOpenLocalRecovery(admin,tool),true);for(const tool of ['art-1','num-1','cover-2','mak-1'])assert.equal(canOpenLocalRecovery(admin,tool),false);for(const role of ['public','reseller'])for(const tool of ['art-7','split-1','split-2','split-3'])assert.equal(canOpenLocalRecovery({...admin,account_role:role},tool),false);assert.equal(canOpenLocalRecovery(null,'art-6'),false);assert.equal(canOpenLocalRecovery({...admin,transactions_enabled:true},'art-6'),false);});
test('fresh verification denies switched identity and revoked role',async()=>{await assertRecoveryAdmin({account:async()=>admin},admin.email);await assert.rejects(assertRecoveryAdmin({account:async()=>({...admin,email:'other@example.test'})},admin.email));await assert.rejects(assertRecoveryAdmin({account:async()=>({...admin,account_role:'public'})},admin.email));});

import {readFileSync} from 'node:fs';
test('Menu 1 Link 8 opens the original AI Studio iframe only for verified Neon admins', async () => {
 const dash = readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 const card = readFileSync('src/components/CategorySection.tsx','utf8');
 const {stripTypeScriptTypes} = await import('node:module');
 const source = readFileSync('src/data/toolsData.ts','utf8').replace(/^import .*$/gm,'');
 const {categoriesData} = await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
 const tools = categoriesData.find(c => c.id === 1).tools;
 const link = tools.find(tool => tool.number === 8);
 assert.equal(link.id, 'art-8');
 assert.equal(link.url, 'https://remix-zain-net-academic-hub-2091.ai.studio/artikellink9');
 assert.deepEqual(tools.filter(tool => isRecoveryIframe(tool.id)).map(t => t.id), ['art-8']);
 assert.equal(canOpenLocalRecovery(admin,link.id), true);
 for(const account of [null, {...admin,transactions_enabled:true}, {...admin,account_role:'reseller'}, {...admin,account_role:'public'}]){
  assert.equal(canOpenLocalRecovery(account,link.id), false);
 }
 assert.ok(card.includes('isRecoveryIframe(tool.id)'));
 assert.ok(dash.includes('categoriesData.flatMap(c => c.tools).filter(tool => isRecoveryIframe(tool.id))'));
 assert.ok(dash.includes('active&&!isRecoveryIframe(active)'));
 assert.ok(dash.includes('iframeTool?<RecoveryIframe tool={iframeTool}/>'));
 assert.ok(dash.includes('href={tool.url} target="_blank" rel="noopener noreferrer"'));
});
test('Menu 2 Link 1/2 use original iframe and Link 3 uses verified native splitter',()=>{
 const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 const app=readFileSync('src/pisahSkripsi/App.tsx','utf8');
 const pdf=readFileSync('src/pisahSkripsi/lib/pdfExtractor.ts','utf8');
 const batch=readFileSync('src/pisahSkripsi/components/BatchSplitterView.tsx','utf8');
 const signed=readFileSync('src/pisahSkripsi/components/SignedPagesUpload.tsx','utf8');
 assert.equal(isRecoveryIframe('split-1'),true);
 assert.equal(isRecoveryIframe('split-2'),true);
 assert.equal(isRecoveryIframe('split-3'),false);
 assert.ok(dash.includes('src={tool.url}'));
 assert.ok(dash.includes("active==='split-3'?<LocalSplitter key={active} recoveryLocalOnly recoveryLink={3}"));
 assert.match(dash,/if\(isRecoveryIframe\(tool\.id\)\)[\s\S]*?await verify\(\);\s*if\(n!==generation\.current\)return;\s*setActive\(tool\.id\)/);
 assert.ok(!dash.includes('/^split-[123]$/'));
 const data=readFileSync('src/data/toolsData.ts','utf8');
 assert.ok(data.includes('https://pemisah-pdf-skripsi-generator-artikel-ilmiah-1.ai.studio/'));
 assert.ok(data.includes('https://pemisah-pdf-skripsi-generator-artikel-ilmiah-2.ai.studio/'));
 assert.ok(dash.includes('openGeneration!==generation.current'));
 assert.ok(app.includes('if(!recoveryLocalOnly){'));
 assert.ok(app.includes('!recoveryLocalOnly&&<AdminLoginModal'));
 assert.ok(pdf.indexOf('if (localOnly && !allowAutomaticRecovery) {')>=0 && pdf.indexOf('if (localOnly && !allowAutomaticRecovery) {')<pdf.indexOf("fetch(backendUrl('/api/extract-pdf-text')"));
 assert.ok(batch.includes('extractPdfText(pdfBuffer,undefined,undefined,recoveryLocalOnly,true)'));
 assert.ok(signed.includes('extractPdfText(bytes,undefined,undefined,true,true,true)'));
 assert.ok(signed.includes('signedPageKinds.map'));
 assert.ok(signed.includes('grid-cols-1 md:grid-cols-3'));
 assert.ok(signed.includes('accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"'));
 assert.ok(!signed.includes('type="file" multiple'));
});

test('expanded native modules retain export verification and isolate business services',()=>{const dash=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');for(const tool of ['num-2','num-3','foto-1','gabung-1','cover-3','nota-1','toga-1']){assert.equal(canOpenLocalRecovery(admin,tool),true);assert.equal(canOpenLocalRecovery({...admin,account_role:'public'},tool),false);assert.equal(canOpenLocalRecovery({...admin,transactions_enabled:true},tool),false);}assert.ok(dash.includes('onCorrectionComplete={verifyExport}'));assert.ok(dash.includes('recoveryDocumentOnly onExportComplete={verifyExport}'));assert.ok(dash.includes('https://zainnet-nota-v8.pages.dev/'));assert.ok(dash.includes('https://sewatoga.pages.dev/'));});

test('Link 3 automatically recovers through Render and OCR, never blank manual ranges',()=>{const app=readFileSync('src/pisahSkripsi/App.tsx','utf8');const pdf=readFileSync('src/pisahSkripsi/lib/pdfExtractor.ts','utf8');assert.ok(app.includes('recoveryLocalOnly, recoveryLink === 3'));assert.ok(!app.includes('Mode pemisahan manual'));assert.ok(!pdf.includes('manualRecovery'));assert.ok(pdf.includes('data.totalPages !== physical'));assert.ok(pdf.includes('await recoverOcrPages(pdfBuffer, undefined, onOcrProgress||onProgress)'));assert.ok(app.includes("sec.key==='BAB_I'"));});


// Synthetic fixture mirrors the structural failure without committing student data.
test('Link 3 enhanced detector verifies mid-page chapters with TOC and does not invent absent sections', async()=>{
 const {stripTypeScriptTypes}=await import('node:module');
 const source=readFileSync('src/pisahSkripsi/lib/heuristicsDetector.ts','utf8').replace(/^import .*$/gm,'');
 const module=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes("const getProdiCode=()=> 'TEST';\n"+source)).toString('base64'));
 const prose='Penelitian ini menguraikan hasil pengamatan dengan data yang lengkap dan dapat diuji.';
 const pages=Array.from({length:40},(_,i)=>({pageNumber:i+1,text:prose,isOcr:false}));
 const set=(n,text)=>pages[n-1].text=text;
 set(1,'SKRIPSI');set(2,'HALAMAN PERSETUJUAN');set(3,'HALAMAN PENGESAHAN');set(4,'ABSTRAK');set(5,'DAFTAR ISI\nBAB I PENDAHULUAN .... 1\nBAB II KAJIAN TEORI .... 5\nBAB III METODE PENELITIAN .... 10\nBAB IV DESKRIPSI DATA DAN\nPEMBAHASAN .... 15\nBAB V PENUTUP .... 25\nLAMPIRAN .... 30');
 set(6,'DAFTAR TABEL');set(7,'BAB I\nPENDAHULUAN\n'+prose);set(11,'BAB II\nKAJIAN TEORI\n'+prose);
 set(13,'17\n'+prose+'\nBAB III\nMETODE PENELITIAN\n'+prose); // wrong physical location / printed number; reject
 set(16,'10\n'+prose+'\nBAB III\nMETODE PENELITIAN\n'+prose);
 set(21,'BAB IV\nDESKRIPSI DATA DAN PEMBAHASAN\n'+prose);
 set(31,'25\n'+prose+'\nBAB V\nPENUTUP\n'+prose);set(34,'DAFTAR PUSTAKA');set(36,'30');set(37,'LAMPIRAN\nLampiran 1\nPERNYATAAN KEASLIAN TULISAN\n'+prose+'\nLampiran 2');set(38,'KUESIONER');set(40,'RIWAYAT HIDUP');
 const result=module.detectSectionsFromText(pages,{nama:'UJIAN',nim:'1',prodiCode:'TEST'},true);
 for(const [key,start] of Object.entries({HALAMAN_PERSETUJUAN:2,HALAMAN_PENGESAHAN:3,BAB_I:7,BAB_II:11,BAB_III:16,BAB_IV:21,BAB_V:31,KEASLIAN_TULISAN:37,RIWAYAT_HIDUP:40}))assert.equal(result.find(s=>s.key===key).startPage,start,key);
 assert.equal(result.find(s=>s.key==='MOTTO').detected,false);
 assert.equal(result.find(s=>s.key==='PEDOMAN_TRANSLITERASI').detected,false);
 assert.deepEqual(result.find(s=>s.key==='LAMPIRAN').pageNumbers,[36,38,39]);
 assert.equal(result.reduce((a,s)=>a+s.pageCount,0),40);
 const app=readFileSync('src/pisahSkripsi/App.tsx','utf8');
 const pdf=readFileSync('src/pisahSkripsi/lib/pdfExtractor.ts','utf8');
 assert.ok(app.includes('await recoverSparsePages(safeBuffer,pages'));
 assert.ok(pdf.includes("backendUrl('/api/menu10/convert-pdf')"));
});

test('Neon Link 3 uses pinned compatible PDF worker and self-hosted Indonesian OCR',()=>{
 const config=readFileSync('vite.config.ts','utf8');
 const deps=JSON.parse(readFileSync('package.json','utf8')).dependencies;
 const pdf=readFileSync('src/pisahSkripsi/lib/pdfExtractor.ts','utf8');
 assert.equal(deps['pdfjs-compat'],'npm:pdfjs-dist@4.8.69');
 assert.equal(deps['@tesseract.js-data/ind'],'1.0.0');
 assert.ok(pdf.includes('allowAutomaticRecovery ? await getLink3PdfEngine() : pdfjsLib'));
 assert.ok(pdf.includes("workerPath:localAsset('link3-ocr/worker.min.js')"));
 assert.ok(pdf.includes("corePath:localAsset('link3-ocr/')"));
 assert.ok(pdf.includes("langPath:localAsset('link3-ocr')"));
 assert.ok(config.includes("link3-ocr/ind.traineddata.gz"));
 assert.ok(config.includes('link3-ocr/tesseract-core-simd-lstm.wasm.js'));
 assert.ok(config.includes('link3-ocr/tesseract-core-relaxedsimd-lstm.wasm.js'));
 assert.ok(config.includes('link3-ocr/tesseract-core-lstm.wasm.js'));
 assert.ok(pdf.includes('isEvalSupported: false'));
});

test('Link 3 separates CV inside numbered appendices without inventing CV from TOC or prose',async()=>{
 const {stripTypeScriptTypes}=await import('node:module');
 const source=readFileSync('src/pisahSkripsi/lib/heuristicsDetector.ts','utf8').replace(/^import .*$/gm,'');
 const mod=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes("const getProdiCode=()=> 'TEST';\n"+source)).toString('base64'));
 const prose='Penelitian ini menguraikan hasil pengamatan dengan data yang lengkap dan dapat diuji.';
 const sectionsFor=(cv,appendixAfter=false,enhanced=true)=>{
   const pages=Array.from({length:appendixAfter?104:102},(_,i)=>({pageNumber:i+1,text:prose}));
   pages[0].text='SKRIPSI';
   pages[1].text='DAFTAR ISI\nBAB I PENDAHULUAN .... 1\nLAMPIRAN 9 RIWAYAT HIDUP .... 92';
   pages[10].text='BAB I\nPENDAHULUAN\n'+prose;
   pages[75].text='DAFTAR PUSTAKA';
   pages[81].text='Lampiran 1';
   pages[100].text='91\nLampiran 8 : Dokumentasi Penelitian';
   pages[101].text=cv;
   if(appendixAfter){pages[102].text='93\nPenulis melanjutkan uraian riwayat hidup.';pages[103].text='Lampiran 10 : Dokumentasi Tambahan';}
   return mod.detectSectionsFromText(pages,{nama:'UJIAN',nim:'1',prodiCode:'TEST'},enhanced);
 };
 const expectCv=(heading,enhanced=true)=>{
   const result=sectionsFor(heading,false,enhanced);
   const cv=result.find(s=>s.key==='RIWAYAT_HIDUP');
   const appendix=result.find(s=>s.key==='LAMPIRAN');
   assert.deepEqual([cv.startPage,cv.endPage,cv.pageCount],[102,102,1]);
   assert.deepEqual([appendix.startPage,appendix.endPage,appendix.pageCount],[82,101,20]);
   assert.equal(result.reduce((sum,s)=>sum+s.pageCount,0),102);
 };
 for(const heading of ['92\nLampiran 9\nRIWAYAT HIDUP\n'+prose,'Lampiran 9: DAFTAR RIWAYAT HIDUP\n'+prose,'Lampiran IX – CURRICULUM VITAE\n'+prose,'Lampiran 9\nBIODATA PENULIS\n'+prose])expectCv(heading);
 expectCv('92\nLampiran 9\nRIWAYAT HIDUP\n'+prose,false);
 for(const heading of ['Lampiran 9 : Dokumentasi\nRiwayat hidup disebut dalam wawancara ini.','Lampiran 9 Riwayat Hidup .... 92','Lampiran 9\n'+prose]){
   const result=sectionsFor(heading);
   assert.equal(result.find(s=>s.key==='RIWAYAT_HIDUP').detected,false);
   assert.equal(result.find(s=>s.key==='LAMPIRAN').endPage,102);
 }
 const result=sectionsFor('Lampiran 9\nRIWAYAT HIDUP\n'+prose,true);
 assert.deepEqual([result.find(s=>s.key==='RIWAYAT_HIDUP').startPage,result.find(s=>s.key==='RIWAYAT_HIDUP').endPage],[102,103]);
 assert.deepEqual(result.find(s=>s.key==='LAMPIRAN').pageNumbers,[...Array.from({length:20},(_,i)=>82+i),104]);
 assert.equal(result.reduce((sum,s)=>sum+s.pageCount,0),104);
});


test('V4.18 bounded PDF lanes preserve page order and drain pending work before cleanup',async()=>{
 const {stripTypeScriptTypes}=await import('node:module');
 const source=readFileSync('src/pisahSkripsi/lib/pdfConcurrency.ts','utf8');
 const {mapPdfOrdered,pdfLaneCounts}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
 assert.deepEqual(pdfLaneCounts(2,8),{text:2,ocr:1});
 assert.deepEqual(pdfLaneCounts(8,2),{text:2,ocr:1});
 assert.deepEqual(pdfLaneCounts(4,8),{text:4,ocr:2});
 assert.deepEqual(pdfLaneCounts(8,8),{text:4,ocr:3});
 assert.deepEqual(pdfLaneCounts(8,undefined),{text:4,ocr:2});
 let active=0,max=0;
 const out=await mapPdfOrdered([1,2,3,4,5,6],2,async n=>{
  active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,n%2?12:2));active--;return n;
 });
 assert.deepEqual(out,[1,2,3,4,5,6]);assert.equal(max,2);
 await assert.rejects(mapPdfOrdered([1,2,3,4],2,async n=>{
   active++;try{await new Promise(r=>setTimeout(r,n===1?2:15));if(n===1)throw Error('test');return n;}finally{active--;}
 }),/test/);
 assert.equal(active,0);
 const pdf=readFileSync('src/pisahSkripsi/lib/pdfExtractor.ts','utf8');
 assert.ok(pdf.indexOf('ocrOpenedDocument(pdfDoc,physicalPages')<pdf.indexOf("fetch(backendUrl('/api/extract-pdf-text')"));
 assert.ok(pdf.includes('ocrOpenedDocument(pdfDoc,missing(),undefined,true,add,true)'));
 assert.ok(pdf.includes('Math.min(2,(fastAutomatic?1650:2200)/'));
});

test('V4.19 reuses matching exports only and keeps full ZIP coverage checks',async()=>{
 const {stripTypeScriptTypes}=await import('node:module');
 const source=readFileSync('src/pisahSkripsi/lib/pdfSplitter.ts','utf8').replace(/^import .*$/gm,'');
 const mod=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
 const a={key:'A',label:'Cover',filename:'a.pdf',startPage:1,endPage:2,pageCount:2,detected:true};
 const cached={...a,blob:new Blob(['pdf']),url:'blob:sample'};
 assert.equal(mod.findReusableSplit([cached],a),cached);
 assert.equal(mod.findReusableSplit([cached],{...a,filename:'b.pdf'}),undefined);
 assert.equal(mod.findReusableSplit([cached],{...a,startPage:2}),undefined);
 assert.throws(()=>mod.validateSplitRanges([a],3,true),/belum terpetakan/);
 assert.doesNotThrow(()=>mod.validateSplitRanges([a],2,true));
 const view=readFileSync('src/pisahSkripsi/components/SectionSplitterView.tsx','utf8');
 assert.ok(view.includes('validateSplitRanges(sections.filter(s=>s.detected),pagesText.length,true)'));
 assert.ok(view.includes("compression: 'STORE', streamFiles: true"));
});


test('V4.20 process timer stops at completion, measures real elapsed time and ignores stale runs',async()=>{
 const {stripTypeScriptTypes}=await import('node:module');
 const source=readFileSync('src/pisahSkripsi/lib/operationTimer.ts','utf8');
 const {elapsedMs,formatDuration,finishTiming}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
 const first={id:1,label:'Analisis',startedAt:100};
 const next={id:2,label:'ZIP',startedAt:1000};
 assert.equal(elapsedMs(first,1500),1400);
 assert.equal(formatDuration(345),'345 ms');
 assert.equal(formatDuration(1234),'1,2 detik');
 assert.equal(formatDuration(65432),'1 menit 5,4 detik');
 assert.equal(formatDuration(3602123),'1 jam 0 menit 2,1 detik');
 assert.equal(finishTiming(next,first,2000,'success'),next);
 assert.equal(finishTiming(null,first,2000,'success'),null);
 const done=finishTiming(next,next,2345,'success',12,'file');
 assert.equal(elapsedMs(done,9000),1345);
 assert.equal(done.count,12);
 assert.equal(finishTiming(done,next,3000,'error'),done);
 assert.equal(finishTiming(first,first,500,'error').outcome,'error');
 const app=readFileSync('src/pisahSkripsi/App.tsx','utf8');
 const upload=readFileSync('src/pisahSkripsi/components/FileUpload.tsx','utf8');
 const split=readFileSync('src/pisahSkripsi/components/SectionSplitterView.tsx','utf8');
 const batch=readFileSync('src/pisahSkripsi/components/BatchSplitterView.tsx','utf8');
 assert.ok(app.includes('timing={analysisTimer.timing}'));
 assert.ok(upload.includes('<OperationTimer timing={timing}/>'));
 assert.ok(split.includes('<OperationTimer timing={exportTimer.timing}/>'));
 assert.ok(batch.includes('<OperationTimer timing={batchTimer.timing}/>'));
});

test('V4.21 mobile sends only sparse PDF subsets to native server OCR and preserves partial progress',()=>{
 const pdf=readFileSync('src/pisahSkripsi/lib/pdfExtractor.ts','utf8');
 const native=readFileSync('server/pisahSkripsi/nativeOcr.ts','utf8');
 assert.ok(pdf.includes("mode:'link3-native-ocr'"));
 assert.ok(pdf.includes("data.engine!=='native-ocr'"));
 assert.ok(pdf.includes('if(isMobileOcrDevice())await tryNative()'));
 assert.ok(pdf.includes('targets.filter(n=>!recovered.has(n))'));
 assert.ok(pdf.includes('error.pages.forEach(add)'));
 assert.ok(pdf.includes('if(missing().length)throw Error'));
 assert.ok(native.includes('NATIVE_OCR_MAX_PAGES=3'));
 assert.ok(native.includes("OMP_THREAD_LIMIT:'1'"));
 assert.ok(native.includes("run('tesseract'"));
 assert.ok(native.includes('finally{await rm(dir'));
 assert.ok(readFileSync('Dockerfile','utf8').includes('tesseract-ocr'));
 assert.ok(readFileSync('server.ts','utf8').includes("req.body?.mode==='link3-native-ocr'"));
});

test('V4.22 mobile OCR sends compact full-page transport and retains original PDFs',()=>{
 const pdf=readFileSync('src/pisahSkripsi/lib/pdfExtractor.ts','utf8');
 assert.ok(pdf.includes("fetch(backendUrl('/api/health')"));
 assert.ok(pdf.includes('1600/Math.max(base.width,base.height)'));
 assert.ok(pdf.includes('dst.drawImage(image,{x:0,y:0,width:base.width,height:base.height})'));
 assert.ok(pdf.includes('compact.byteLength<bytes.byteLength*0.85'));
 assert.ok(pdf.includes('nativeDeadline=Date.now()+120000'));
 assert.ok(pdf.includes('fastAutomatic?1650:2200'));
 assert.ok(pdf.includes('},pdfDoc);'));
 assert.ok(readFileSync('src/pisahSkripsi/App.tsx','utf8').includes('V4.22'));
});

test('V4.22 recognizes BAB IV Deskripsi Data and resumes appendix after declaration signature',async()=>{
 const {stripTypeScriptTypes}=await import('node:module');
 const source=readFileSync('src/pisahSkripsi/lib/heuristicsDetector.ts','utf8').replace(/^import .*$/gm,'');
 const {detectSectionsFromText}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes("const getProdiCode=()=> 'TEST';\n"+source)).toString('base64'));
 const prose='Penelitian ini menguraikan hasil pengamatan dengan data yang lengkap dan dapat diuji.';
 const texts=['SKRIPSI','BAB I\nPENDAHULUAN\n'+prose,'BAB II\nKAJIAN TEORI\n'+prose,'BAB III\nMETODE PENELITIAN\n'+prose,'BAB IV\nDESKRIPSI DATA, PEMBUKTIAN HIPOTESIS DAN PEMBAHASAN\n'+prose,'BAB V\nPENUTUP\n'+prose,'DAFTAR PUSTAKA','LAMPIRAN 1\nPERNYATAAN KEASLIAN TULISAN','8\nNama Mahasiswa\nNIM : 123456789\nLAMPIRAN 2\nKUESIONER\n'+prose,'RIWAYAT HIDUP\n'+prose];
 const sections=detectSectionsFromText(texts.map((text,i)=>({pageNumber:i+1,text,isOcr:false})),{nama:'TEST',nim:'123',prodiCode:'TEST'},true);
 const range=key=>sections.find(s=>s.key===key);
 assert.equal(range('BAB_IV').startPage,5);
 assert.equal(range('KEASLIAN_TULISAN').endPage,8);
 assert.equal(range('LAMPIRAN').startPage,9);
 assert.equal(range('RIWAYAT_HIDUP').startPage,10);
});
