import { PDFDocument } from 'pdf-lib';
import { SectionRange, SplitPdfResult } from '../types';

/**
 * Split a master PDF ArrayBuffer into multiple standalone PDF files
 * based on section ranges without modifying original page quality.
 */
export async function splitPdfSections(
  pdfBuffer: ArrayBuffer,
  sections: SectionRange[],
  onProgress?: (index: number, total: number) => void,
  requireComplete = false
): Promise<SplitPdfResult[]> {
  // Use a sliced copy to ensure pdf-lib does not detach or mutate master ArrayBuffer
  const bufferCopy = pdfBuffer.slice(0);
  const masterDoc = await PDFDocument.load(bufferCopy, { ignoreEncryption: true });
  const totalPages = masterDoc.getPageCount();
  const activeSections = sections.filter(s => s.detected && s.startPage > 0 && s.endPage >= s.startPage);
  validateSplitRanges(activeSections,totalPages,requireComplete);
  const results: SplitPdfResult[] = [];

  for (let i = 0; i < activeSections.length; i++) {
    const sec = activeSections[i];
    const startIdx = Math.max(0, sec.startPage - 1); // 0-indexed
    const endIdx = Math.min(totalPages - 1, sec.endPage - 1);

    const pageIndices: number[] = [];
    for (let p = startIdx; p <= endIdx; p++) {
      pageIndices.push(p);
    }

    if (pageIndices.length === 0) continue;

    const newDoc = await PDFDocument.create();
    const copiedPages = await newDoc.copyPages(masterDoc, pageIndices);
    copiedPages.forEach(page => newDoc.addPage(page));

    const pdfBytes = await newDoc.save();
    const blob = new Blob([pdfBytes as any], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);

    results.push({
      key: sec.key,
      label: sec.label,
      filename: sec.filename,
      startPage: sec.startPage,
      endPage: sec.endPage,
      blob,
      url,
      byteSize: pdfBytes.byteLength,
    });

    if (onProgress) {
      onProgress(i + 1, activeSections.length);
    }
  }

  return results;
}

/** Full ZIP cannot silently lose or duplicate physical pages. Single-section downloads remain supported. */
export function validateSplitRanges(sections: SectionRange[], totalPages: number, requireComplete = false): void {
  const ordered = [...sections].sort((a,b)=>a.startPage-b.startPage);
  let last=0;
  const names = new Set<string>();
  for(const s of ordered){
    if(!Number.isInteger(s.startPage)||!Number.isInteger(s.endPage)||s.startPage<1||s.endPage>totalPages||s.endPage<s.startPage||s.startPage<=last||names.has(s.filename)) throw Error('Rentang halaman salah atau tumpang tindih: '+s.label+'. Periksa pemetaan.');
    if(requireComplete && s.startPage!==last+1)throw Error('Ada halaman yang belum masuk bagian skripsi sebelum '+s.label+'. Periksa pemetaan.');
    names.add(s.filename);last=s.endPage;
  }
  if(requireComplete && last!==totalPages)throw Error('Halaman terakhir belum terpetakan. Periksa pemetaan.');
}
