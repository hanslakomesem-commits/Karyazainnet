/**
 * PDF attachments -> JPEG for Menu 10. Browser fallback supports Firefox ESR
 * 115 / Chrome 109 and never waits indefinitely on a worker or canvas callback.
 */
import { backendUrl } from '../../utils/deploymentBridge';
import bundledWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

// Standard PDF fonts such as Helvetica and Times-Roman are often not embedded
// in university letters produced by FPDF. Keep fonts alongside the local worker.
function standardPdfFontUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  const relative = import.meta.env.DEV ? 'node_modules/pdfjs-dist/standard_fonts/' : 'pdfjs-standard-fonts/';
  return new URL(relative, new URL(base, window.location.origin)).href;
}

export interface ConvertedPdfPageResult {
  file: File;
  dataUrl: string;
  width: number;
  height: number;
  pageNumber: number;
  totalPdfPages: number;
  originalPdfName: string;
  extractedText?: string;
}

export function isPdfFile(file: File): boolean {
  return !!file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
}

export function withPdfDeadline<T>(
  promise: PromiseLike<T>, ms: number, label: string, cancel?: () => void
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(label + ' melebihi batas waktu.'));
      try { cancel?.(); } catch { /* cleanup must not hide timeout */ }
    }, ms);
    Promise.resolve(promise).then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); }
    );
  });
}

export async function mapPdfBatch<T,R>(items: readonly T[], limit: number, task: (item:T,index:number)=>Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const run = async () => {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await task(items[index], index);
    }
  };
  await Promise.all(Array.from({length: Math.min(items.length, Math.max(1, Math.floor(limit) || 1))}, run));
  return results;
}

// Only one server fallback at a time: Poppler allows one conversion per service.
let serverTail: Promise<void> = Promise.resolve();
let serverUnavailableUntil = 0;
async function withServerSlot<T>(task:()=>Promise<T>):Promise<T>{
  const previous=serverTail;
  let release!:()=>void;
  serverTail=new Promise<void>(resolve=>{release=resolve;});
  await previous;
  try{return await task();}finally{release();}
}

const PDFJS_CDNS = [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/',
  'https://unpkg.com/pdfjs-dist@3.11.174/build/',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/'
];
let libraryJob: Promise<any> | null = null;
async function loadLegacyPdfJsLibrary(): Promise<any> {
  const win = window as any;
  if (win.pdfjsLib?.version === '3.11.174' && win.pdfjsLib.GlobalWorkerOptions.workerSrc) return win.pdfjsLib;
  if (libraryJob) return libraryJob;
  const job = (async () => {
    for (const base of PDFJS_CDNS) {
      try {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          const clean = () => { clearTimeout(timer); script.onload = null; script.onerror = null; };
          const fail = () => { clean(); script.remove(); reject(new Error('Pembaca PDF tidak dapat dimuat.')); };
          const timer = setTimeout(fail, 5000);
          script.src = base + 'pdf.min.js';
          script.crossOrigin = 'anonymous';
          script.onload = () => {
            if (win.pdfjsLib?.version !== '3.11.174') return fail();
            clean();
            win.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
            resolve();
          };
          script.onerror = fail;
          document.head.appendChild(script);
        });
        return win.pdfjsLib;
      } catch { /* try another compatible CDN */ }
    }
    throw new Error('Pembaca PDF gagal dimuat. Periksa koneksi internet.');
  })();
  libraryJob = job;
  try { return await job; } finally { if (libraryJob === job) libraryJob = null; }
}

type BrowserPdfEngine = 'local' | 'legacy';
let photoGridSuccessfulEngine: BrowserPdfEngine | null = null;
let localLibraryJob: Promise<any> | null = null;
function loadBundledPdfJs(): Promise<any> {
  if (!localLibraryJob) {
    localLibraryJob = import('pdfjs-dist/legacy/build/pdf.mjs').catch(error => {
      localLibraryJob = null;
      throw error;
    });
  }
  return localLibraryJob;
}
export function photoGridPdfEngine(preferLegacy: boolean): BrowserPdfEngine {
  return photoGridSuccessfulEngine || (preferLegacy ? 'legacy' : 'local');
}
/** Warm only library assets, never read/upload a customer document. */
export async function warmPhotoGridPdf(preferLegacy: boolean): Promise<void> {
  if (typeof window === 'undefined') return;
  const engine = photoGridPdfEngine(preferLegacy);
  try {
    const lib = engine === 'legacy' ? await loadLegacyPdfJsLibrary() : await loadBundledPdfJs();
    const workerUrl = engine === 'legacy' ? lib.GlobalWorkerOptions.workerSrc : bundledWorkerUrl;
    // Start fetching the version-matched worker before file selection.
    if (workerUrl && !document.querySelector('link[data-zain-photo-worker]')) {
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = workerUrl;
      link.setAttribute('data-zain-photo-worker', '');
      document.head.appendChild(link);
    }
  } catch { /* upload path retains normal retries and error reporting */ }
}
function dataUrlToBlob(dataUrl: string): Blob {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/jpeg;base64,')) {
    throw new Error('Hasil JPG tidak valid.');
  }
  const bytes = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  if (bytes.length < 4 || bytes.charCodeAt(0) !== 255 || bytes.charCodeAt(1) !== 216) {
    throw new Error('Hasil JPG kosong atau rusak.');
  }
  const array = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) array[i] = bytes.charCodeAt(i);
  return new Blob([array], { type: 'image/jpeg' });
}

function fileToBase64(file: File): Promise<string> {
  const reader = new FileReader();
  return withPdfDeadline(new Promise<string>((resolve, reject) => {
    reader.onload = () => {
      const data = String(reader.result || '').split(',')[1];
      if (data) resolve(data); else reject(new Error('PDF kosong.'));
    };
    reader.onerror = () => reject(new Error('PDF tidak dapat dibaca.'));
    reader.onabort = () => reject(new Error('Pembacaan PDF dibatalkan.'));
    reader.readAsDataURL(file);
  }), 15000, 'Pembacaan berkas PDF', () => reader.abort());
}

export function validatePdfPageSet(data: any): void {
  if (!Number.isInteger(data?.totalPages) || data.totalPages < 1 ||
      !Array.isArray(data.pages) || data.pages.length !== data.totalPages) {
    throw new Error('Server belum mengembalikan semua halaman PDF.');
  }
  data.pages.forEach((page: any, i: number) => {
    if (page?.pageNumber !== i + 1 || !Number.isFinite(page.width) || page.width <= 0 ||
        !Number.isFinite(page.height) || page.height <= 0 ||
        typeof page.dataUrl !== 'string' || !page.dataUrl.startsWith('data:image/jpeg;base64,')) {
      throw new Error('Halaman PDF dari server tidak valid atau tidak berurutan.');
    }
  });
}

export function boundedPdfScale(width: number, height: number, requested: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Ukuran halaman PDF tidak valid.');
  }
  // Keep a normal A4 page at the original requested quality; bound oversized pages.
  return Math.min(requested, 4096 / Math.max(width, height), Math.sqrt(12000000 / (width * height)));
}

export async function convertPdfToJpgPages(
  file: File,
  options?: { quality?: number; scale?: number; onProgress?: (status: string) => void; extractText?: boolean; localOnly?: boolean; preferLegacy?: boolean; preferServer?: boolean; fastFallback?: boolean; photoGridFast?: boolean }
): Promise<ConvertedPdfPageResult[]> {
  const quality = options?.quality ?? 0.94;
  const scale = options?.scale ?? 2.4;
  const onProgress = options?.onProgress;
  const baseName = file.name.replace(/\.pdf$/i, '').trim();
  if (!file.size) throw new Error('Berkas PDF kosong.');
  const result = (dataUrl: string, width: number, height: number, pageNumber: number, total: number): ConvertedPdfPageResult => {
    const name = total === 1 ? baseName + '.jpg' : baseName + '_hal_' + pageNumber + '.jpg';
    return {
      file: new File([dataUrlToBlob(dataUrl)], name, { type: 'image/jpeg', lastModified: Date.now() }),
      dataUrl, width, height, pageNumber, totalPdfPages: total, originalPdfName: file.name
    };
  };

  // Read only once. Each worker receives its own copy because PDF.js transfers buffers.
  const originalBuffer = await withPdfDeadline(file.arrayBuffer(), 15000, 'Membaca PDF');
  const renderBrowser = async (engine: 'local' | 'legacy'): Promise<ConvertedPdfPageResult[]> => {
  let loadingTask: any;
  try {
    onProgress?.(engine === 'local' ? 'Membuka PDF dengan worker lokal...' : 'Mencoba pembaca PDF kompatibilitas...');
    const pdfjsLib: any = engine === 'local'
      ? await withPdfDeadline(loadBundledPdfJs(), 20000, 'Memuat pembaca PDF lokal')
      : await loadLegacyPdfJsLibrary();
    if (engine === 'local') pdfjsLib.GlobalWorkerOptions.workerSrc = bundledWorkerUrl;
    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(originalBuffer.slice(0)), isEvalSupported: false,
      // PDF.js 3.x supports older browsers; no modern Promise APIs required.
      // Allow PDF.js to load embedded fonts and substitute Base-14 fonts.
      // Disabling FontFace without standard font data can render only images/QR.
      useSystemFonts: true, disableFontFace: false,
      standardFontDataUrl: engine === 'legacy' ? 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/standard_fonts/' : standardPdfFontUrl(), useWorkerFetch: engine === 'legacy',
      ...(options?.fastFallback ? {stopAtErrors: true} : {}),
      useWasm: false,
      isOffscreenCanvasSupported: false, isImageDecoderSupported: false, verbosity: 0
    });
    const destroy = () => { void Promise.resolve(loadingTask?.destroy()).catch(() => {}); };
    const pdf: any = await withPdfDeadline(loadingTask.promise, options?.fastFallback ? 12000 : 20000, 'Membuka PDF', destroy);
    const pages: ConvertedPdfPageResult[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      onProgress?.('Mengonversi halaman ' + pageNum + ' dari ' + pdf.numPages + ' pada "' + file.name + '" ke JPG...');
      const page: any = await withPdfDeadline(pdf.getPage(pageNum), options?.fastFallback ? 8000 : 15000, 'Membaca halaman ' + pageNum, destroy);
      let extractedText = '';
      const unit = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: boundedPdfScale(unit.width, unit.height, scale) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      let renderTask: any;
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas tidak tersedia.');
        onProgress?.('Merender halaman ' + pageNum + '/' + pdf.numPages + ' (' + (engine === 'legacy' ? 'mode kompatibilitas' : 'worker lokal') + ')...');
        renderTask = page.render({ canvasContext: ctx, ...(engine === 'local' ? {canvas} : {}), viewport, background: '#FFFFFF' });
        await withPdfDeadline(renderTask.promise, options?.fastFallback ? 15000 : 60000, 'Render halaman ' + pageNum, () => renderTask.cancel());
        // Encode once: the previous code waited again on canvas.toBlob(), which
        // may never invoke its callback on some legacy browser/driver combinations.
        onProgress?.('Menyimpan JPG halaman ' + pageNum + ' dari ' + pdf.numPages + '...');
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (options?.extractText) {
        try {
          const text = await withPdfDeadline<any>(page.getTextContent(), options?.fastFallback ? 2000 : 5000, 'Membaca teks PDF');
          extractedText = text.items.map((item: any) => item.str || '').join(' ');
        } catch { /* scanned PDFs and failed text extraction still render */ }
      }
        pages.push({...result(dataUrl, canvas.width, canvas.height, pageNum, pdf.numPages), ...(options?.extractText ? {extractedText} : {})});
      } finally {
        try { page.cleanup(); } catch {}
        canvas.width = 0; canvas.height = 0;
      }
    }
    if (!pages.length) throw new Error('PDF tidak berisi halaman yang dapat dibaca.');
    return pages;
  } catch (error: any) {
    throw new Error((engine === 'local' ? 'Worker lokal: ' : 'Pembaca kompatibilitas: ') + (error?.message || 'Konversi gagal'));
  } finally {
    if (loadingTask) {
      try { void Promise.resolve(loadingTask.destroy()).catch(() => {}); } catch {}
    }
  }
  };

  const failures: string[] = [];
  const firstEngine = options?.photoGridFast ? photoGridPdfEngine(!!options.preferLegacy) : options?.preferLegacy ? 'legacy' : 'local';
  const engines: BrowserPdfEngine[] = [firstEngine, firstEngine === 'legacy' ? 'local' : 'legacy'];
  const tried = new Set<string>();
  const tryBrowser = async (engine: 'local'|'legacy') => {
    tried.add(engine);
    try {
      const pages = await renderBrowser(engine);
      if (options?.photoGridFast) photoGridSuccessfulEngine = engine;
      return pages;
    }
    catch (e: any) {
      if (options?.photoGridFast && photoGridSuccessfulEngine === engine) photoGridSuccessfulEngine = null;
      failures.push(e?.message || String(e));
      onProgress?.('Mesin PDF gagal atau tidak merespons; mencoba jalur cadangan...');
      return null;
    }
  };
  if (typeof window !== 'undefined' && (!options?.preferServer || options?.localOnly)) {
    const first = await tryBrowser(engines[0]);
    if (first) return first;
  }
  if (options?.localOnly) {
    if (typeof window !== 'undefined') {
      for (const engine of engines) {
        if (tried.has(engine)) continue;
        const pages = await tryBrowser(engine);
        if (pages) return pages;
      }
    }
    throw new Error('PDF "' + file.name + '" belum dapat dikonversi secara lokal. ' + failures.join(' | '));
  }
  // Dedicated Poppler route; old deployments still support the previous endpoint.
  let serverError = '';
  try {
    return await withServerSlot(async () => {
    if(Date.now()<serverUnavailableUntil)throw new Error('Server sedang tidak terjangkau; menggunakan pembaca cadangan.');
    const controller = new AbortController();
    try {
    onProgress?.('Memproses PDF melalui server: ' + file.name);
    const fileBase64 = await fileToBase64(file);
    const data = await withPdfDeadline((async () => {
      const body = JSON.stringify({ fileBase64, scale, quality: Math.round(quality * 100) });
      const request = (route: string) => fetch(backendUrl(route), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body,
        signal: controller.signal
      });
      let resp = await request('/api/menu10/convert-pdf');
      if (resp.status === 404 || resp.status === 405) resp = await request('/api/convert-pdf-to-jpg');
      if (!resp.ok) throw new Error('Server PDF HTTP ' + resp.status);
      return await resp.json();
    })(), options?.photoGridFast ? 35000 : 100000, 'Konversi PDF server', () => controller.abort());
    validatePdfPageSet(data);
    return data.pages.map((p: any) => ({...result(p.dataUrl, p.width, p.height, p.pageNumber, data.totalPages), ...(options?.extractText ? {extractedText: p.text || ''} : {})}));
    } catch (error:any) {
      // Network and deadline failures are likely shared by the next queued PDF.
      // Do not retry an unavailable host for every attachment in this batch.
      if(error?.name==='TypeError'||error?.name==='AbortError'||/NetworkError|Failed to fetch|batas waktu/i.test(error?.message||'')){
        serverUnavailableUntil=Date.now()+60000;
      }
      throw error;
    } finally { controller.abort(); }
    });
  } catch (error: any) {
    serverError = error?.message || 'Server tidak tersedia';
    console.warn('[Menu 10] Server PDF gagal:', serverError);
  }

  failures.push('Server: ' + serverError);
  if (typeof window !== 'undefined') {
    for (const engine of engines) {
      if (tried.has(engine)) continue;
      const pages = await tryBrowser(engine);
      if (pages) return pages;
    }
  }
  throw new Error('PDF "' + file.name + '" belum dapat dikonversi. ' + failures.join(' | '));
}
