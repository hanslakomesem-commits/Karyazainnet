import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import compatWorker from 'pdfjs-compat/legacy/build/pdf.worker.min.mjs?url';
import { PageTextInfo } from '../types';
import { backendUrl } from '../../utils/deploymentBridge';
import { mapPdfOrdered, pdfLaneCounts } from './pdfConcurrency';
const isMobileOcrDevice=()=>typeof navigator!=='undefined'&&(/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)||((navigator as Navigator & {deviceMemory?:number}).deviceMemory??8)<=2);
const laneCounts=()=>pdfLaneCounts(typeof navigator==='undefined'?2:navigator.hardwareConcurrency||2,typeof navigator==='undefined'?undefined:(navigator as Navigator & {deviceMemory?:number}).deviceMemory);

// ZAIN.NET - Perbaikan PDF Worker GitHub Pages.
// Gunakan URL worker hasil build Vite secara langsung.
// Jangan gunakan URL worker bawaan PDF.js.
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
// PDF.js 6 worker uses newer platform features than Firefox 115 / Chrome 109.
// Keep existing engine for other flows; Link 3 uses the pinned legacy worker.
const localAsset=(p:string)=>new URL((import.meta.env.BASE_URL||'/')+p,window.location.origin).href;
async function getLink3PdfEngine(){
  const compat=await import('pdfjs-compat/legacy/build/pdf.mjs');
  compat.GlobalWorkerOptions.workerSrc=compatWorker;
  return compat;
}
async function createLink3OcrWorker(){
  const {createWorker}=await import('tesseract.js');
  return createWorker('ind',1,{
    workerPath:localAsset('link3-ocr/worker.min.js'),
    // Directory lets Tesseract select SIMD / relaxed SIMD when supported, or scalar on old CPUs.
    corePath:localAsset('link3-ocr/'),
    langPath:localAsset('link3-ocr'),
    workerBlobURL:false,
  });
}
function withDeadline<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label + ' melewati batas waktu.')), ms);
    promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}
// Reopen the merged PDF for thumbnails without re-reading any page text.
export async function openSignedPdfPreview(buffer:ArrayBuffer):Promise<any>{
  const engine=await getLink3PdfEngine();
  const task=engine.getDocument({
    data:new Uint8Array(buffer.slice(0)),isEvalSupported:false,disableFontFace:true,
    standardFontDataUrl:localAsset('link3-pdf-fonts/'),
  });
  try{return await withDeadline(task.promise,12000,'Membuka pratinjau PDF pengganti');}
  catch(error){void task.destroy().catch(()=>{});throw error;}
}
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const len = bytes.byteLength;
  const chunkSize = 8192;
  for (let i = 0; i < len; i += chunkSize) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
  }
  return btoa(binary);
}

/**
 * Extract the *actual* PDF page count and text.
 * Prefer the browser's bundled PDF.js worker: no Render cold-start, no upload,
 * real page progress, and a real PDFDocumentProxy for thumbnails.
 * Use the existing Render endpoint only when browser PDF.js cannot open the file.
 */
export async function extractPdfText(
  pdfBuffer: ArrayBuffer,
  onProgress?: (current: number, total: number) => void,
  onFallback?: () => void,
  localOnly = false,
  allowAutomaticRecovery = false,
  textOnly = false,
  onOcrProgress?: (current:number,total:number)=>void
): Promise<{ pages: PageTextInfo[]; pdfDoc: any; engine?: 'browser' | 'render' | 'ocr' }> {
  let browserError: unknown = null;

  // First, use the local Vite-bundled PDF.js worker.
  let loadingTask: any = null;
  try {
    const engine = allowAutomaticRecovery ? await getLink3PdfEngine() : pdfjsLib;
    loadingTask = engine.getDocument({
      data: new Uint8Array(pdfBuffer.slice(0)),
      disableFontFace: true,
      isEvalSupported: false,
      useWasm: false,
      isOffscreenCanvasSupported: false,
      isImageDecoderSupported: false,
      useSystemFonts: true,
      ...(allowAutomaticRecovery?{standardFontDataUrl:localAsset('link3-pdf-fonts/')}:{})
    });
    const pdfDoc: any = await withDeadline(loadingTask.promise, allowAutomaticRecovery ? 12000 : localOnly ? 30000 : 12000, 'Inisialisasi PDF worker');
    const totalPages = pdfDoc.numPages;
    if (!totalPages || totalPages < 1) {
      throw new Error('File PDF tidak berisi halaman yang dapat dibaca.');
    }

    let completed=0;
    let warmedOcrServer=false;
    const physicalPages=Array.from({length:totalPages},(_,i)=>i+1);
    const pages=await mapPdfOrdered(physicalPages,allowAutomaticRecovery?laneCounts().text:1,async pageNumber=>{
      const page: any = await withDeadline(pdfDoc.getPage(pageNumber), allowAutomaticRecovery ? 10000 : localOnly ? 20000 : 10000, 'Membuka halaman ' + pageNumber);
      let text = '';
      try {
        const textContent: any = await withDeadline(page.getTextContent(), allowAutomaticRecovery ? 12000 : localOnly ? 45000 : 25000, 'Ekstraksi halaman ' + pageNumber);
        // Preserve physical lines: a heading must not be confused with a TOC entry or body text.
        const lines: string[] = [];
        let line = '';
        let lastY: number | undefined;
        for (const item of textContent.items as any[]) {
          if (typeof item.str !== 'string') continue;
          const y = item.transform?.[5];
          const tolerance = Math.max(2, (Number(item.height) || 10) * 0.3);
          if (line && typeof y === 'number' && typeof lastY === 'number' && Math.abs(y - lastY) > tolerance) {
            lines.push(line.trim());
            line = '';
          }
          if (item.str) line += (line ? ' ' : '') + item.str;
          if (typeof y === 'number') lastY = y;
          if (item.hasEOL) {
            if (line.trim()) lines.push(line.trim());
            line = '';
            lastY = undefined;
          }
        }
        if (line.trim()) lines.push(line.trim());
        text = lines.join('\n');
      } catch (textError) {
        // Do not pass incomplete text to automatic range detection.
        throw textError;
      }

      // Wake the free Render service while the remaining digital pages are read.
      // No PDF data is transmitted by this health request.
      if(allowAutomaticRecovery&&!textOnly&&isMobileOcrDevice()&&!warmedOcrServer&&text.trim().length<120&&text.replace(/[^\p{L}]/gu,'').length<30){
        warmedOcrServer=true;
        const wake=new AbortController();
        const wakeTimer=setTimeout(()=>wake.abort(),45000);
        void fetch(backendUrl('/api/health'),{signal:wake.signal,cache:'no-store'}).catch(()=>{}).finally(()=>clearTimeout(wakeTimer));
      }
      page.cleanup();
      onProgress?.(++completed, totalPages);
      return {pageNumber,text,isOcr:false};
    });
    if (!textOnly && allowAutomaticRecovery && !pages.some(p => p.text.trim().length >= 30)) {
      // PDF.js already opened the physical pages: OCR locally immediately,
      // instead of waiting for a redundant Render text extraction.
      const scanned=await recoverSparsePages(pdfBuffer,pages,onOcrProgress||onProgress,pdfDoc);
      if(!scanned.some(p=>p.text.trim().length>=30))throw Error('OCR lokal tidak menemukan teks yang cukup.');
      return {pages:scanned.map(p=>({...p,isOcr:true})),pdfDoc,engine:'ocr'};
    }
    return { pages, pdfDoc, engine: 'browser' };
  } catch (error) {
    browserError = error;
    console.warn('[ZAIN.NET Link 3] PDF.js browser gagal:', error);
    try { if (loadingTask) void loadingTask.destroy().catch(() => {}); } catch { /* ignore cleanup failure */ }
    if (textOnly) throw error; // No upload/server/OCR for signed-page text inspection.
    if (localOnly && !allowAutomaticRecovery) {
      throw Error('PDF tidak dapat dibaca di perangkat: '+String((error as Error)?.message||error));
    }
    onFallback?.();
  }

  // Browser fallback: ask Render to extract text, but do not fabricate page counts.
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 110000);
  try {
    const request = () => fetch(backendUrl('/api/extract-pdf-text'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileBase64: arrayBufferToBase64(pdfBuffer) }),
      signal: controller.signal,
    });
    let response = await request();
    if (allowAutomaticRecovery && response.status === 503) {
      await new Promise(resolve => setTimeout(resolve, 5000));
      response = await request();
    }
    if (!response.ok) {
      throw new Error(`Server pemrosesan PDF mengembalikan HTTP ${response.status}.`);
    }
    const data = await withDeadline(response.json(), 20000, 'Membaca respons server PDF');
    if (!Array.isArray(data.pages) || data.pages.length === 0) {
      throw new Error('Server tidak mengembalikan halaman PDF.');
    }
    if (allowAutomaticRecovery) {
      const { PDFDocument } = await import('pdf-lib');
      const physical = (await PDFDocument.load(pdfBuffer.slice(0))).getPageCount();
      if (data.totalPages !== physical || data.pages.length !== physical ||
          data.pages.some((p: any, i: number) => p?.pageNumber !== i+1 || typeof p.text !== 'string')) {
        throw Error('Jumlah atau urutan halaman server tidak cocok dengan PDF asli.');
      }
      if (!data.pages.some((p: any) => p.text.trim().length >= 30)) {
        throw Error('PDF tidak memiliki teks digital; mencoba OCR otomatis.');
      }
    }
    const pages: PageTextInfo[] = data.pages.map((page: any, index: number) => ({
      pageNumber: Number(page.pageNumber) || index + 1,
      text: typeof page.text === 'string' ? page.text : '',
      isOcr: false,
    }));
    pages.sort((a, b) => a.pageNumber - b.pageNumber);
    onProgress?.(pages.length, pages.length);

    // The server returns text only, not a PDF.js document. Keep it null rather
    // than providing a fake renderer which would show blank thumbnails.
    return { pages, pdfDoc: null, engine: 'render' };
  } catch (serverError: any) {
    const serverMessage = serverError?.name === 'AbortError'
      ? 'Server cadangan melewati batas waktu 110 detik.'
      : (serverError?.message || 'Gagal menghubungi server cadangan.');
    if (allowAutomaticRecovery) {
      clearTimeout(timeoutId);
      try {
        const { PDFDocument } = await import('pdf-lib');
        const physical = (await PDFDocument.load(pdfBuffer.slice(0))).getPageCount();
        const pages = await recoverOcrPages(pdfBuffer, undefined, onOcrProgress||onProgress);
        if (pages.length !== physical || pages.some((p,i) => p.pageNumber !== i+1) ||
            !pages.some(p => p.text.trim().length >= 30)) {
          throw Error('OCR tidak menemukan teks yang cukup atau halaman tidak lengkap.');
        }
        return { pages, pdfDoc: null, engine: 'ocr' };
      } catch (ocrError: any) {
        throw Error('Ekstraksi otomatis gagal. Pembaca lokal: '+String((browserError as any)?.message||browserError)+'. Render: '+serverMessage+'. OCR: '+(ocrError?.message||ocrError)+'. Coba lagi setelah koneksi pulih.');
      }
    }
    throw new Error(
      `PDF belum dapat dibaca. Browser: ${String((browserError as any)?.message || browserError)}. ` +
      `Render: ${serverMessage}`
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Force High-Precision OCR re-scan on all pages of a PDF buffer using Tesseract.js.
 * High scale (2.0) renders crisp canvas images for maximum OCR accuracy on old scanned PDFs.
 */
export async function forceHighPrecisionOcr(
  pdfBuffer: ArrayBuffer,
  onProgress?: (current: number, total: number) => void,
  selectedPages?: number[],
  compatMode=false,
  onPage?:(page:PageTextInfo)=>void
): Promise<PageTextInfo[]> {
  const engine=compatMode ? await getLink3PdfEngine() : pdfjsLib;
  const loadingTask: any = engine.getDocument({ data: new Uint8Array(pdfBuffer.slice(0)), isEvalSupported:false, ...(compatMode?{standardFontDataUrl:localAsset('link3-pdf-fonts/'),disableFontFace:true}: {}) });
  try {
    const pdfDoc: any = await withDeadline(loadingTask.promise,15000,'Membuka PDF OCR');
    const targets=selectedPages ? [...new Set(selectedPages)].filter(i=>Number.isInteger(i)&&i>=1&&i<=pdfDoc.numPages) : Array.from({length:pdfDoc.numPages},(_,i)=>i+1);
    return await ocrOpenedDocument(pdfDoc,targets,onProgress,compatMode,onPage);
  } finally {
    void loadingTask.destroy().catch(()=>{});
  }
}

/** Reuse the already-open PDF and use bounded Indonesian OCR workers.
 * The viewport scale and recognition settings are unchanged. */
async function ocrOpenedDocument(pdfDoc:any,targets:number[],onProgress?: (current:number,total:number)=>void,compatMode=true,onPage?:(page:PageTextInfo)=>void,fastAutomatic=false):Promise<PageTextInfo[]>{
  if(!targets.length)return [];
  const {createWorker}=await import('tesseract.js');
  const count=Math.min(targets.length,compatMode?(!isMobileOcrDevice()?laneCounts().ocr:fastAutomatic?Math.min(2,laneCounts().ocr):1):1);
  const starts=await Promise.allSettled(Array.from({length:count},async()=>{
    const pending=compatMode?createLink3OcrWorker():createWorker('ind');
    try{return await withDeadline(pending,45000,'Menyiapkan OCR Indonesia');}
    catch(error){void pending.then(w=>w.terminate()).catch(()=>{});throw error;}
  }));
  const workers=starts.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
  if(!workers.length)throw Error('OCR Indonesia tidak dapat disiapkan.');
  let completed=0;
  const finished:PageTextInfo[]=[];
  try{
    return await mapPdfOrdered(targets,workers.length,async(i,_index,lane)=>{
      const page:any=await withDeadline(pdfDoc.getPage(i),10000,'Membuka halaman OCR '+i);
      const viewport=page.getViewport({scale:Math.min(2,(fastAutomatic?1650:2200)/Math.max(page.getViewport({scale:1}).width,page.getViewport({scale:1}).height))});
      const canvas=document.createElement('canvas');
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      let renderTask:any;
      try{
        const ctx=canvas.getContext('2d');
        if(!ctx)throw Error('Canvas OCR tidak tersedia.');
        ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,canvas.width,canvas.height);
        renderTask=page.render({canvasContext:ctx,viewport,canvas} as any);
        await withDeadline(renderTask.promise,25000,'Render OCR '+i);
        const ret=await withDeadline(workers[lane].recognize(canvas),isMobileOcrDevice()?60000:30000,'OCR halaman '+i);
        const result={pageNumber:i,text:ret.data.text?.trim()||'',isOcr:true};
        finished.push(result);onPage?.(result);onProgress?.(++completed,targets.length);
        return result;
      }finally{try{renderTask?.cancel();}catch{}page.cleanup();canvas.width=0;canvas.height=0;}
    });
  }catch(error){throw new PartialOcrError(error,finished);}
  finally{await Promise.allSettled(workers.map(w=>w.terminate()));}
}

class PartialOcrError extends Error {
  constructor(error:unknown,public readonly pages:PageTextInfo[]){
    super(String((error as Error)?.message||error));
  }
}

/** Make a transport-only raster PDF; original PDF always remains the export source.
 * Grayscale and compact JPEG limit mobile upload cost. Keep the full page, not
 * only its header, so signatures, originality statements and CV remain readable. */
async function compactOcrSubset(pdfDoc:any,group:number[],PDFDocument:any):Promise<Uint8Array>{
  const subset=await PDFDocument.create();
  for(const n of group){
    const page=await withDeadline(pdfDoc.getPage(n),10000,'Membuka scan '+n);
    const base=page.getViewport({scale:1});
    const viewport=page.getViewport({scale:1600/Math.max(base.width,base.height)});
    const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    let task:any;
    try{
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      if(!ctx)throw Error('Canvas tidak tersedia');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      task=page.render({canvasContext:ctx,viewport,canvas} as any);
      await withDeadline(task.promise,12000,'Menyiapkan scan '+n);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      for(let i=0;i<pixels.data.length;i+=4){
        const gray=(pixels.data[i]*77+pixels.data[i+1]*150+pixels.data[i+2]*29)>>8;
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=gray;
      }
      ctx.putImageData(pixels,0,0);
      const image=await subset.embedJpg(canvas.toDataURL('image/jpeg',0.62));
      const dst=subset.addPage([base.width,base.height]);
      dst.drawImage(image,{x:0,y:0,width:base.width,height:base.height});
    }finally{try{task?.cancel();}catch{}page.cleanup();canvas.width=0;canvas.height=0;}
  }
  return subset.save({objectsPerTick:1000});
}

/** Send only sparse pages to the approved ZAIN.NET Render endpoint.
 * Older servers returning Poppler-only data are not mistaken for successful OCR. */
async function nativeOcrPages(buffer:ArrayBuffer,targets:number[],onPage:(page:PageTextInfo)=>void,pdfDoc?:any):Promise<void>{
  if(!targets.length)return;
  const {PDFDocument,ParseSpeeds}=await import('pdf-lib');
  const original=await PDFDocument.load(buffer,{parseSpeed:ParseSpeeds.Fast});
  const nativeDeadline=Date.now()+120000;
  for(let i=0;i<targets.length;i+=3){
    if(Date.now()>=nativeDeadline)throw Error('Beralih ke OCR lokal setelah batas waktu server.');
    const group=targets.slice(i,i+3);
    const subset=await PDFDocument.create();
    for(const page of await subset.copyPages(original,group.map(n=>n-1)))subset.addPage(page);
    let bytes=await subset.save({objectsPerTick:1000});
    // Small original subsets remain lossless. For large ones prefer compressed
    // full-page transport on mobile; use the original if rendering fails.
    if(pdfDoc&&isMobileOcrDevice()&&bytes.byteLength>120*1024){
      try{const compact=await compactOcrSubset(pdfDoc,group,PDFDocument);if(compact.byteLength<bytes.byteLength*0.85)bytes=compact;}
      catch(error){console.warn('[Link 3] Kompresi OCR dilewati:',error);}
    }
    if(bytes.byteLength>8*1024*1024)throw Error('Subset OCR server terlalu besar.');
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),Math.max(1,Math.min(nativeDeadline-Date.now(),i===0?65000:45000)));
    try{
      const request=()=>fetch(backendUrl('/api/extract-pdf-text'),{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mode:'link3-native-ocr',fileBase64:arrayBufferToBase64(new Uint8Array(bytes).buffer)}),
        signal:controller.signal
      });
      let response=await request();
      if(response.status===503&&i===0){await new Promise(r=>setTimeout(r,3000));response=await request();}
      if(!response.ok)throw Error('OCR server HTTP '+response.status);
      const data=await withDeadline(response.json(),10000,'Membaca OCR server');
      if(data.engine!=='native-ocr'||data.totalPages!==group.length||!Array.isArray(data.pages)||data.pages.length!==group.length||data.pages.some((p:any,j:number)=>p.pageNumber!==j+1||typeof p.text!=='string'))throw Error('OCR server belum tersedia atau urutan halaman tidak cocok.');
      for(const [j,page] of data.pages.entries())if(!page.error)onPage({pageNumber:group[j],text:page.text,isOcr:true});
    }finally{clearTimeout(timer);}
  }
}

/**
 * OCR fallback for mixed PDFs: render only requested pages. If PDF.js cannot
 * render them, use the existing Render Poppler converter on a small subset,
 * then run Indonesian OCR in the browser. No Gemini or database calls.
 */
export async function recoverOcrPages(
  buffer:ArrayBuffer, selected?:number[], onProgress?:(current:number,total:number)=>void, skipLocal=false
):Promise<PageTextInfo[]>{
  const completedPages=new Map<number,PageTextInfo>();
  if(!skipLocal){
    try{return await forceHighPrecisionOcr(buffer,onProgress,selected,true);}
    catch(error){if(error instanceof PartialOcrError)for(const p of error.pages)completedPages.set(p.pageNumber,p);console.warn('[Link 3] OCR rendering recovery:', (error as Error)?.message);}
  }
  const {PDFDocument}=await import('pdf-lib');
  const original=await PDFDocument.load(buffer.slice(0));
  const targets=(selected||Array.from({length:original.getPageCount()},(_,i)=>i+1))
    .filter((n,i,a)=>Number.isInteger(n)&&n>=1&&n<=original.getPageCount()&&a.indexOf(n)===i&&!completedPages.has(n));
  if(!targets.length)return [...completedPages.values()].sort((a,b)=>a.pageNumber-b.pageNumber);
  if(!skipLocal){
    try{await nativeOcrPages(buffer,targets,p=>{completedPages.set(p.pageNumber,p);onProgress?.(completedPages.size,completedPages.size+targets.filter(n=>!completedPages.has(n)).length);});}catch(error){console.warn('[Link 3] OCR server:',error);}
  }
  const missingTargets=targets.filter(n=>!completedPages.has(n));
  if(!missingTargets.length)return [...completedPages.values()].sort((a,b)=>a.pageNumber-b.pageNumber);
  const pending=createLink3OcrWorker();
  let worker:Awaited<typeof pending>;
  try{worker=await withDeadline(pending,45000,'Menyiapkan OCR Indonesia');}
  catch(e){void pending.then(w=>w.terminate()).catch(()=>{});throw e;}
  const results:PageTextInfo[]=[...completedPages.values()];
  try{
    for(let i=0;i<missingTargets.length;i+=4){
      const group=missingTargets.slice(i,i+4);
      const subset=await PDFDocument.create();
      for(const page of await subset.copyPages(original,group.map(n=>n-1)))subset.addPage(page);
      const bytes=await subset.save();
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),90000);
      try{
        const response=await fetch(backendUrl('/api/menu10/convert-pdf'),{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({fileBase64:arrayBufferToBase64(new Uint8Array(bytes).buffer),scale:2.4,quality:92}),
          signal:controller.signal
        });
        if(!response.ok)throw Error('Konversi cadangan HTTP '+response.status);
        const data=await withDeadline(response.json(),20000,'Membaca gambar OCR');
        if(data.totalPages!==group.length||!Array.isArray(data.pages)||data.pages.length!==group.length||
           data.pages.some((p:any,j:number)=>p.pageNumber!==j+1||typeof p.dataUrl!=='string'||!p.dataUrl.startsWith('data:image/jpeg;base64,')))throw Error('Urutan gambar OCR tidak cocok.');
        for(const [j,page] of data.pages.entries()){
          const ret=await withDeadline(worker.recognize(page.dataUrl),45000,'Membaca OCR halaman '+group[j]);
          results.push({pageNumber:group[j],text:ret.data.text?.trim()||'',isOcr:true});
          onProgress?.(results.length,completedPages.size+missingTargets.length);
        }
      }finally{clearTimeout(timer);}
    }
    return results.sort((a,b)=>a.pageNumber-b.pageNumber);
  }catch(error){throw new PartialOcrError(error,results);}
  finally{void worker.terminate().catch(()=>{});}
}

/** Keep all digital text; only rescan sparse physical pages automatically. */
export async function recoverSparsePages(buffer:ArrayBuffer,pages:PageTextInfo[],onProgress?:(current:number,total:number)=>void,pdfDoc?:any,onNative?:()=>void):Promise<PageTextInfo[]>{
  const targets=pages.filter(p=>!p.isOcr && p.text.trim().length<120 && p.text.replace(/[^\p{L}]/gu,'').length<30).map(p=>p.pageNumber);
  if(!targets.length)return pages;
  const recovered=new Map<number,PageTextInfo>();
  const add=(p:PageTextInfo)=>{if(!recovered.has(p.pageNumber)){recovered.set(p.pageNumber,p);onProgress?.(recovered.size,targets.length);}};
  const missing=()=>targets.filter(n=>!recovered.has(n));
  let lastError:unknown;
  const tryNative=async()=>{try{await nativeOcrPages(buffer,missing(),p=>{add(p);onNative?.();},pdfDoc);}catch(error){lastError=error;console.warn('[Link 3] OCR server:',error);}};
  // Mobile/low-memory devices should not spend minutes recognizing scans in JavaScript.
  if(isMobileOcrDevice())await tryNative();
  if(missing().length){
    try{
      const local=pdfDoc?await ocrOpenedDocument(pdfDoc,missing(),undefined,true,add,true):await forceHighPrecisionOcr(buffer,undefined,missing(),true,add);
      local.forEach(add);
    }catch(error){lastError=error;if(error instanceof PartialOcrError)error.pages.forEach(add);}
  }
  if(!isMobileOcrDevice()&&missing().length)await tryNative();
  if(missing().length){
    try{(await recoverOcrPages(buffer,missing(),undefined,true)).forEach(add);}
    catch(error){lastError=error;if(error instanceof PartialOcrError)error.pages.forEach(add);}
  }
  if(missing().length)throw Error('OCR halaman '+missing().join(', ')+' belum berhasil. '+String((lastError as Error)?.message||lastError||'Coba lagi.'));
  return pages.map(p=>{
    const ocr=recovered.get(p.pageNumber);
    return ocr ? (ocr.text.replace(/[^\p{L}]/gu,'').length>p.text.replace(/[^\p{L}]/gu,'').length?ocr:{...p,isOcr:true}) : p;
  });
}

/**
 * Determine scan quality status of extracted pages
 */
export function getScanQualityStatus(pages: PageTextInfo[], isDocx = false, isImage = false): {
  status: 'digital_pdf' | 'scanned_pdf' | 'docx_word' | 'image_file';
  label: string;
  description: string;
  ocrPageCount: number;
} {
  if (isDocx) {
    return {
      status: 'docx_word',
      label: 'Naskah Word (.docx)',
      description: 'Struktur teks digital 100% presisi sempurna.',
      ocrPageCount: 0,
    };
  }

  if (isImage) {
    return {
      status: 'image_file',
      label: 'Dokumen Gambar (JPG/PNG)',
      description: 'Diolah via Full High-Precision OCR Tesseract.',
      ocrPageCount: pages.length,
    };
  }

  const ocrPages = pages.filter(p => p.isOcr || p.text.trim().length < 30);
  const ocrCount = ocrPages.length;

  if (ocrCount > 0 || pages.length === 0) {
    return {
      status: 'scanned_pdf',
      label: 'PDF Hasil Scan / Gambar OCR',
      description: `${ocrCount} dari ${pages.length} halaman terdeteksi hasil scan/fotokopi.`,
      ocrPageCount: ocrCount,
    };
  }

  return {
    status: 'digital_pdf',
    label: 'PDF Digital Native',
    description: 'Teks digital jernih. Presisi deteksi bab sangat tinggi.',
    ocrPageCount: 0,
  };
}

/**
 * Render a page to an image Data URL for thumbnails
 */
export async function renderPageToDataUrl(
  pdfDoc: any,
  pageNumber: number,
  scale = 0.5
): Promise<string> {
  if (pdfDoc?._cachedThumbs?.[pageNumber]) {
    return pdfDoc._cachedThumbs[pageNumber];
  }
  try {
    const page = await pdfDoc.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    return canvas.toDataURL('image/jpeg', 0.8);
  } catch (err) {
    return '';
  }
}


