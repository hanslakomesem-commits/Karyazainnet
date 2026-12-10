import {PDFDocument} from 'pdf-lib';
/** Validate actual PDF bytes, not merely the extension or browser MIME. */
export async function validateOriginalThesisPdf(file:File):Promise<number>{
 if(!/\.pdf$/i.test(file.name)||file.size<100)throw Error('Pilih file PDF skripsi asli (.pdf) yang tidak kosong.');
 const sig=new Uint8Array(await file.slice(0,5).arrayBuffer());
 if(sig.length!==5||String.fromCharCode(...sig)!=='%PDF-')throw Error('Berkas bukan PDF asli. Jangan mengganti ekstensi file.');
 try{
  const pdf=await PDFDocument.load(await file.arrayBuffer());
  const count=pdf.getPageCount();
  if(count<1)throw Error('PDF kosong');
  return count;
 }catch{throw Error('PDF skripsi rusak, kosong, atau terkunci. Gunakan PDF yang dapat dibuka tanpa sandi.');}
}
