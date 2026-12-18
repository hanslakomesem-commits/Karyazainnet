import {test} from 'node:test';
import assert from 'node:assert/strict';
import {frameRadii,framePoints,genderText} from '../src/yasin/YasinMaster31';
test('31 photo contours have finite coordinates within expected frame margin',()=>{
 assert.equal(frameRadii.length,31);
 for(let i=0;i<31;i++){
  assert.match(frameRadii[i],/^\d{20}$/);
  const p=framePoints(i,[100,100,200,250]);
  assert.equal(p.length,20);
  for(const [x,y] of p){assert.ok(Number.isFinite(x)&&x>=92&&x<=208);assert.ok(Number.isFinite(y)&&y>=88&&y<=262);}
 }
 assert.notDeepEqual(framePoints(0,[100,100,200,250]),framePoints(2,[100,100,200,250]));
});
test('gender replacement is reversible and handles all repeated words and case',()=>{
 const s='Almarhumah, ALMARHUMAH, almarhumah dan Almarhumah';
 const male='Almarhum, ALMARHUM, almarhum dan Almarhum';
 assert.equal(genderText(s,false),male);
 assert.equal(genderText(male,true),s);
 assert.equal(genderText(s,true),s);
 assert.equal(genderText(male,false),male);
});

import {canvasFont,memorialOptions,missingFonts,hasOriginalShadow} from '../src/yasin/typography';
test('memorial choices use complete cover wording',()=>{
 const opts=new Map<string,string>(memorialOptions);
 for(const n of ['7 hari','40 hari','1 tahun','1000 hari'])assert.equal(opts.get(n),'Mengenang '+n+' wafatnya');
});
test('master font mapping selects Lobster and Poppins Bold with correct weights',()=>{
 assert.match(canvasFont('Lobster1.4',29.61),/400 29\.61px "Lobster"/);
 assert.match(canvasFont('Poppins-Bold',9.46),/700 9\.46px "Poppins"/);
 assert.match(canvasFont('Montserrat-Medium',10),/500 10px "Montserrat"/);
 assert.match(canvasFont('RamadhanMubarok-Regular',25,new Set(['RamadhanMubarok-Regular'])),/"Yasin Ramadhan Mubarok"/);
 assert.match(canvasFont('RamadhanMubarok-Regular',25,new Set()),/"Berkshire Swash"/);
 assert.deepEqual(missingFonts(['Lobster1.4','Poppins-Bold','Lobster1.4'],new Set(['Poppins-Bold'])),['Lobster1.4']);
 assert.equal(hasOriginalShadow(1,'name',0xfff100),true);
 assert.equal(hasOriginalShadow(1,'birth',0x231916),false);
});

import {PDFDocument,rgb} from 'pdf-lib';
import {drawCoverPanels,halfOrder,layoutYasinPDF,mmToPt,printLayout} from '../src/yasin/printLayout';

test('two cover modes swap whole panels without mirroring pixels',()=>{
 assert.deepEqual(halfOrder('terjemah'),[0,1]);
 assert.deepEqual(halfOrder('tanpa-terjemah'),[1,0]);
 const calls:unknown[][]=[];
 const ctx={drawImage:(...args:unknown[])=>calls.push(args)} as unknown as CanvasRenderingContext2D;
 const source={} as CanvasImageSource;
 drawCoverPanels(ctx,source,1000,674,1000,674,'tanpa-terjemah');
 assert.deepEqual(calls,[[source,500,0,500,674,0,0,500,674],[source,0,0,500,674,500,0,500,674]]);
});
test('4-up print fits 230 x 155 mm covers at exact size on 475 x 320 mm',()=>{
 const l=printLayout(230,155)!;
 assert.equal(l.width,475);assert.equal(l.height,320);assert.equal(l.positions.length,4);
 assert.equal(l.gapX,5);assert.ok(Math.abs(l.gapY-10/3)<1e-8);
 for(const p of l.positions){assert.ok(p.x>=0&&p.y>=0&&p.x+230<=475&&p.y+155<=320);}
 assert.equal(printLayout(238,155),null);assert.equal(printLayout(230,161),null);assert.equal(printLayout(NaN,155),null);
});
test('both directions export correct single-cover and four-cover PDF media sizes',async()=>{
 const doc=await PDFDocument.create(),w=mmToPt(230),h=mmToPt(155),p=doc.addPage([w,h]);
 p.drawRectangle({x:0,y:0,width:w/2,height:h,color:rgb(0,0,1)});
 p.drawRectangle({x:w/2,y:0,width:w/2,height:h,color:rgb(1,0,0)});
 const src=await doc.save();
 for(const direction of ['terjemah','tanpa-terjemah'] as const){
  for(const output of ['single','print4'] as const){
   const result=await PDFDocument.load(await layoutYasinPDF(src,direction,output,230,155));
   assert.equal(result.getPageCount(),1);
   const size=result.getPage(0).getSize();
   assert.ok(Math.abs(size.width-mmToPt(output==='single'?230:475))<.01);
   assert.ok(Math.abs(size.height-mmToPt(output==='single'?155:320))<.01);
  }
 }
 await assert.rejects(()=>layoutYasinPDF(src,'terjemah','print4',231,155),/Ukuran cover tidak sesuai/);
});

import {PDFName,PDFDict} from 'pdf-lib';
import {layoutOpaqueYasinPDF} from '../src/yasin/printLayout';
test('clean print uses only a reused opaque image, never nested PDF forms',async()=>{
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAGUlEQVR4nGNk6WxnYGB4aD2TgYGBiQEJAAA4rQLNGF7RbgAAAABJRU5ErkJggg==','base64');
 for(const output of ['single','print4'] as const){
  const result=await PDFDocument.load(await layoutOpaqueYasinPDF(png,output,230,155));
  const page=result.getPage(0),size=page.getSize();
  assert.ok(Math.abs(size.width-mmToPt(output==='single'?230:475))<.01);
  assert.ok(Math.abs(size.height-mmToPt(output==='single'?155:320))<.01);
  const objects=page.node.Resources()!.lookup(PDFName.of('XObject'),PDFDict);
  const refs=objects.entries().map(([,v])=>v);
  assert.equal(new Set(refs.map(v=>v.toString())).size,1);
  for(const ref of refs){
   const stream=result.context.lookup(ref) as {dict:PDFDict};
   assert.equal(stream.dict.get(PDFName.of('Subtype'))?.toString(),'/Image');
   assert.equal(stream.dict.has(PDFName.of('SMask')),false);
  }
 }
 await assert.rejects(()=>layoutOpaqueYasinPDF(png,'print4',240,155),/tidak muat/);
});

import {readFileSync} from 'node:fs';
test('Yasin export uses authenticated server rasterization and bounded waits',()=>{
 const router=readFileSync('server/yasin/masterRouter.ts','utf8');
 const render=router.slice(router.indexOf("yasinMasterRouter.get('/master31/render/:page'"));
 assert.ok(render.includes('await authorizeMaster(req)'));
 assert.ok(render.includes("page<1||page>31"));
 assert.ok(render.includes("'pdftoppm'"));
 assert.ok(render.includes("'-r','300'"));
 assert.ok(render.includes('timeout:30000'));
 assert.ok(render.includes('printBusy=false'));
 const ui=readFileSync('src/yasin/YasinMaster31.tsx','utf8');
 assert.ok(ui.includes('/api/yasin/master31/render/'));
 assert.ok(ui.includes('controller.abort(),105000'));
 assert.ok(ui.includes('layoutOpaqueYasinPDF'));
 assert.ok(ui.includes('Verifikasi unduhan terlalu lama'));
 assert.ok(!ui.includes('await document.fonts.ready;'));
 assert.ok(!ui.includes('await renderYasinMaster('));
});

test('actual production ZIP and extracted PDF use separate size limits',()=>{
 const router=readFileSync('server/yasin/masterRouter.ts','utf8');
 assert.ok(router.includes('const MAX=65*1024*1024'));
 assert.ok(router.includes('const MAX_EXPANDED_PDF=128*1024*1024'));
 assert.ok(router.includes('bytes.length>MAX_EXPANDED_PDF'));
 assert.ok(41302686<65*1024*1024);
 assert.ok(80797641>65*1024*1024&&80797641<128*1024*1024);
});

test('pre-rendered V2 avoids runtime PDF rasterization for the new master',()=>{
 const router=readFileSync('server/yasin/masterRouter.ts','utf8');
 assert.ok(router.includes("ZAINNET_Master_Yasin_31_Cetak_V2.zip"));
 assert.ok(router.includes('object=await request(PRINT_KEY)'));
 assert.ok(router.includes('object=await request(KEY)'));
 const ui=readFileSync('src/yasin/YasinMaster31.tsx','utf8');
 assert.ok(ui.includes("ZAINNET_YASIN31_V2"));
 assert.ok(ui.includes("if(pack.printZip)"));
 assert.ok(ui.includes("image.naturalWidth<2716"));
 assert.ok(ui.includes("PDF siap — klik untuk unduh"));
 assert.ok(ui.includes("onExportComplete?.(name)"));
});

test('extra collection stays separate from original 31 and supports split fields',()=>{
 const ui=readFileSync('src/yasin/YasinMaster31.tsx','utf8'),router=readFileSync('server/yasin/masterRouter.ts','utf8');
 assert.ok(ui.includes('extra?32:1'));
 assert.ok(ui.includes('extra?21:31'));
 assert.ok(ui.includes('pack.manifest.templates[index].page'));
 assert.ok(ui.includes('photoPolygon'));
 for(const k of ['nameParent','parentName','birthValue','deathValue','dates','relation'])assert.ok(ui.includes("case '"+k+"'"));
 assert.ok(router.includes("req.query.collection==='extra'"));
 assert.ok(router.includes('ZAINNET_Yasin_Tambahan_32-52_DRAFT.zip'));
 assert.ok(router.includes('object=await request(PRINT_KEY)'));
 assert.match(canvasFont('TimesNewRomanPS-BoldMT',20),/700 20px "Times New Roman"/);
 assert.match(canvasFont('Lato-Black',10),/900 10px "Lato"/);
});

import {prepareYasinExport} from '../src/yasin/exportAccess';
test('authorized local Yasin ZIP exports repeatedly without another Neon query, while session remains open',async()=>{
 let checks=0,queries=0,open=true;
 const opts={recoveryDocumentOnly:true,serverAuthorized:true,preRendered:true,
  assertLocalSession:()=>{checks++;if(!open)throw Error('closed');},
  getToken:async()=>{queries++;throw Error('HTTP 403');},
  verifyExport:async()=>{queries++;throw Error('HTTP 403');}};
 for(const filename of ['one.pdf','four.pdf']){
  const access=await prepareYasinExport(opts);
  assert.equal(access.token,undefined);
  await access.complete(filename);
 }
 assert.equal(checks,4);assert.equal(queries,0);
 const inFlight=await prepareYasinExport(opts);open=false;
 await assert.rejects(()=>inFlight.complete('cancelled.pdf'),/closed/);
 await assert.rejects(()=>prepareYasinExport(opts),/closed/);
});
test('manual, legacy, normal and missing-session-callback routes retain live API checks',async()=>{
 const base={recoveryDocumentOnly:true,serverAuthorized:true,preRendered:true,
  assertLocalSession:()=>assert.fail('not a local export'),
  getToken:async()=>{throw Error('HTTP 403');},verifyExport:async(_name:string)=>{}};
 for(const mod of [{serverAuthorized:false},{preRendered:false},{recoveryDocumentOnly:false},{assertLocalSession:undefined}]){
  await assert.rejects(()=>prepareYasinExport({...base,...mod}),/HTTP 403/);
 }
 let called=0;
 const access=await prepareYasinExport({...base,preRendered:false,getToken:async()=>'verified-token',verifyExport:async name=>{called++;assert.equal(name,'test.pdf');throw Error('HTTP 403');}});
 assert.equal(access.token,'verified-token');
 await assert.rejects(()=>access.complete('test.pdf'),/HTTP 403/);
 assert.equal(called,1);
});
test('only successful server master response marks a ZIP as authorized',()=>{
 const ui=readFileSync('src/yasin/YasinMaster31.tsx','utf8');
 assert.equal(ui.match(/serverAuthorized:true/g)?.length,2);
 assert.ok(ui.indexOf("if(!response.ok)throw Error('Katalog")<ui.indexOf('remoteRevision:record.revision,serverAuthorized:true'));
 assert.ok(ui.indexOf("if(!response.ok)throw Error")<ui.indexOf("setPack({...p,serverAuthorized:true})"));
 assert.ok(ui.includes("assertLoadedMasterSession?:"));
 assert.ok(ui.includes("await access.complete(name);assertMounted();"));
 const dashboard=readFileSync('src/components/NeonRecoveryDashboard.tsx','utf8');
 assert.ok(dashboard.includes("active!=='cover-3'||!canOpenLocalRecovery(account,'cover-3')"));
 assert.ok(dashboard.includes("onExportComplete={verifyExport} masterToken={documentToken} assertLoadedMasterSession={assertLoadedYasinSession}"));
 assert.match(canvasFont('TimesNewRomanPS-BoldMT',20),/"Times New Roman", "Tinos"/);
});

import JSZip from 'jszip';
import {readZipDirectory,readZipEntry} from '../server/yasin/zipRange';
import {readCatalog} from '../src/yasin/progressiveCatalog';
test('ZIP range extracts only requested entry, rejects corrupt data and excessive limits',async()=>{
 const zip=new JSZip();
 zip.file('manifest.json','{"version":"test"}');
 zip.file('thumbs/01.jpg',Buffer.from('first thumbnail'));
 zip.file('print/01.jpg',Buffer.alloc(1024*1024,27));
 const bytes=await zip.generateAsync({type:'nodebuffer',compression:'STORE'});
 let transferred=0;
 const read=async(a:number,b:number)=>{transferred+=b-a+1;return bytes.subarray(a,b+1);};
 const index=await readZipDirectory(bytes.length,read);
 assert.equal((await readZipEntry(index,'thumbs/01.jpg',1024,read)).toString(),'first thumbnail');
 assert.ok(transferred<100000);
 await assert.rejects(()=>readZipEntry(index,'print/01.jpg',1024,read),/ZIP master/);
 await assert.rejects(()=>readZipEntry(index,'thumbs/01.jpg',1024,async(a,b)=>{const v=Buffer.from(bytes.subarray(a,b+1));v[v.length-1]^=255;return v;}),/ZIP master/);
});
test('catalog stream delivers the first thumbnail before completion, rejects incomplete stream',async()=>{
 let streamController!:ReadableStreamDefaultController<Uint8Array>;
 const stream=new ReadableStream<Uint8Array>({start(c){streamController=c;}});
 const encoder=new TextEncoder(),seen:string[]=[];
 let first!:()=>void;
 const received=new Promise<void>(r=>first=r);
 const result=readCatalog(new Response(stream),r=>{seen.push(r.type);if(r.type==='thumb')first();});
 streamController.enqueue(encoder.encode('{"type":"manifest"}\n{"type":"th'));
 streamController.enqueue(encoder.encode('umb"}\n'));
 await received;assert.deepEqual(seen,['manifest','thumb']);
 streamController.enqueue(encoder.encode('{"type":"done"}\n'));streamController.close();
 await result;assert.deepEqual(seen,['manifest','thumb','done']);
 await assert.rejects(()=>readCatalog(new Response('{"type":"manifest"}\n'),()=>{}),/belum lengkap/);
});
test('progressive routes preserve authorization, revision matching and legacy fallback',()=>{
 const router=readFileSync('server/yasin/masterRouter.ts','utf8'),ui=readFileSync('src/yasin/YasinMaster31.tsx','utf8');
 for(const route of ["'/master31/catalog'","'/master31/print/:page'"]){
  const start=router.indexOf(route);assert.ok(start>=0&&router.slice(start,start+500).includes('await authorizeMaster(req)'));
 }
 assert.ok(router.includes('data.ETag!==etag'));
 assert.ok(router.includes('revision!==pack.revision'));
 assert.ok(ui.includes('disabled={busy||!im}'));
 assert.ok(ui.includes('preRendered:!!pack.printZip||!!remoteImage'));
 assert.ok(ui.includes("endpoint+'/print/'+page"));
});
