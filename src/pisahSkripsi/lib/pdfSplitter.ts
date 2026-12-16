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
    const pageIndices = sectionPages(sec).map(p=>p-1);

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
      ...(sec.pageNumbers?{pageNumbers:[...sec.pageNumbers]}:{}),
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

/** Physical pages, not the enclosing interval, define membership. */
export function sectionPages(s:Pick<SectionRange,'startPage'|'endPage'|'pageNumbers'>):number[]{
 return s.pageNumbers??Array.from({length:Math.max(0,s.endPage-s.startPage+1)},(_,i)=>s.startPage+i);
}
export function sameSectionPages(a:Pick<SectionRange,'startPage'|'endPage'|'pageNumbers'>,b:Pick<SectionRange,'startPage'|'endPage'|'pageNumbers'>):boolean{
 const x=sectionPages(a),y=sectionPages(b);return x.length===y.length&&x.every((p,i)=>p===y[i]);
}
/** Full ZIP cannot silently lose or duplicate physical pages. */
export function validateSplitRanges(sections:SectionRange[],totalPages:number,requireComplete=false):void{
 const used=new Set<number>(),names=new Set<string>();
 for(const s of sections){
  if(!Number.isInteger(s.startPage)||!Number.isInteger(s.endPage)||s.startPage<1||s.endPage>totalPages||s.endPage<s.startPage||names.has(s.filename))throw Error('Rentang halaman salah atau tumpang tindih: '+s.label+'. Periksa pemetaan.');
  const pages=sectionPages(s);
  if(!pages.length||pages[0]!==s.startPage||pages.at(-1)!==s.endPage||pages.length!==s.pageCount)throw Error('Daftar halaman tidak cocok: '+s.label);
  for(let i=0;i<pages.length;i++){
   const p=pages[i];if(!Number.isInteger(p)||p<1||p>totalPages||i>0&&p<=pages[i-1]||used.has(p))throw Error('Rentang halaman salah atau tumpang tindih: '+s.label+'. Periksa pemetaan.');
   used.add(p);
  }
  names.add(s.filename);
 }
 if(requireComplete&&used.size!==totalPages)throw Error('Ada halaman yang belum terpetakan. Periksa pemetaan.');
}
