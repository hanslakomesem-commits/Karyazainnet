/**
 * PDF attachments -> JPEG for Menu 10. Browser fallback supports Firefox ESR
 * 115 / Chrome 109 and never waits indefinitely on a worker or canvas callback.
 */
import { backendUrl } from '../../utils/deploymentBridge';

export interface ConvertedPdfPageResult {
  file: File;
  dataUrl: string;
  width: number;
  height: number;
  pageNumber: number;
  totalPdfPages: number;
  originalPdfName: string;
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

const PDFJS_CDNS = [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/',
  'https://unpkg.com/pdfjs-dist@3.11.174/build/',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/'
];
let libraryJob: Promise<any> | null = null;
async function loadPdfJsLibrary(): Promise<any> {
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
  options?: { quality?: number; scale?: number; onProgress?: (status: string) => void }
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

  // Bound the complete HTTP response, including JSON body. Try local rendering
  // if Render is asleep, unavailable or sends only a partial page set.
  const controller = new AbortController();
  let serverError = '';
  try {
    onProgress?.('Memproses PDF melalui server: ' + file.name);
    const fileBase64 = await fileToBase64(file);
    const data = await withPdfDeadline((async () => {
      const resp = await fetch(backendUrl('/api/convert-pdf-to-jpg'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileBase64, scale, quality: Math.round(quality * 100) }),
        signal: controller.signal
      });
      if (!resp.ok) throw new Error('Server PDF HTTP ' + resp.status);
      return await resp.json();
    })(), 30000, 'Konversi PDF server', () => controller.abort());
    validatePdfPageSet(data);
    return data.pages.map((p: any) => result(p.dataUrl, p.width, p.height, p.pageNumber, data.totalPages));
  } catch (error: any) {
    serverError = error?.message || 'Server tidak tersedia';
    console.warn('[Menu 10] Server PDF gagal; mencoba browser:', serverError);
  } finally { controller.abort(); }

  if (typeof window === 'undefined') throw new Error(serverError);
  let loadingTask: any;
  try {
    onProgress?.('Server belum siap. Membuka PDF melalui browser...');
    const pdfjsLib = await loadPdfJsLibrary();
    const buffer = await withPdfDeadline(file.arrayBuffer(), 15000, 'Membaca PDF');
    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer), isEvalSupported: false,
      // PDF.js 3.x supports older browsers; no modern Promise APIs required.
      useSystemFonts: true, verbosity: 0
    });
    const destroy = () => { void Promise.resolve(loadingTask?.destroy()).catch(() => {}); };
    const pdf: any = await withPdfDeadline(loadingTask.promise, 20000, 'Membuka PDF', destroy);
    const pages: ConvertedPdfPageResult[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      onProgress?.('Mengonversi halaman ' + pageNum + ' dari ' + pdf.numPages + ' pada "' + file.name + '" ke JPG...');
      const page: any = await withPdfDeadline(pdf.getPage(pageNum), 15000, 'Membaca halaman ' + pageNum, destroy);
      const unit = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: boundedPdfScale(unit.width, unit.height, scale) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      let renderTask: any;
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas tidak tersedia.');
        renderTask = page.render({ canvasContext: ctx, viewport, background: '#FFFFFF' });
        await withPdfDeadline(renderTask.promise, 25000, 'Render halaman ' + pageNum, () => renderTask.cancel());
        // Encode once: the previous code waited again on canvas.toBlob(), which
        // may never invoke its callback on some legacy browser/driver combinations.
        onProgress?.('Menyimpan JPG halaman ' + pageNum + ' dari ' + pdf.numPages + '...');
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        pages.push(result(dataUrl, canvas.width, canvas.height, pageNum, pdf.numPages));
      } finally {
        try { page.cleanup(); } catch {}
        canvas.width = 0; canvas.height = 0;
      }
    }
    if (!pages.length) throw new Error('PDF tidak berisi halaman yang dapat dibaca.');
    return pages;
  } catch (error: any) {
    throw new Error('PDF "' + file.name + '" gagal dikonversi. Server: ' + serverError +
      '. Browser: ' + (error?.message || 'Konversi gagal') + '. Coba ulang atau gunakan JPG/PNG.');
  } finally {
    if (loadingTask) {
      try { void Promise.resolve(loadingTask.destroy()).catch(() => {}); } catch {}
    }
  }
}
