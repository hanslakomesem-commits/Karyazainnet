export interface PdfExtractionProgress {
 currentPage:number; totalPages:number; percent:number; stage?:string;
}
function deadline<T>(p:Promise<T>,ms:number,label:string):Promise<T>{
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(new Error(label+' melewati batas waktu.')),ms);
  p.then(v=>{clearTimeout(timer);resolve(v);},e=>{clearTimeout(timer);reject(e);});
 });
}
export async function extractTextFromPdfArrayBuffer(arrayBuffer:ArrayBuffer,onProgress?:(p:PdfExtractionProgress)=>void):Promise<string>{
 // Lazy imports avoid loading browser PDF.js on the Render server through shared metadata helpers.
 const [pdfjs,worker]=await deadline(Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'),import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]),12000,'Memuat mesin PDF');
 pdfjs.GlobalWorkerOptions.workerSrc=worker.default;
 const task=pdfjs.getDocument({data:new Uint8Array(arrayBuffer.slice(0)),useSystemFonts:true,disableFontFace:true,isEvalSupported:false,useWasm:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false});
 try{
  const doc=await deadline(task.promise,12000,'Membuka PDF');
  const start=Date.now(),parts:string[]=[];
  for(let i=1;i<=doc.numPages;i++){
   if(Date.now()-start>35000)throw Error('Pembacaan PDF lokal terlalu lama.');
   const page=await deadline(doc.getPage(i),8000,'Halaman '+i);
   try{
    const content=await deadline(page.getTextContent(),8000,'Teks halaman '+i);
    const lines:string[]=[];let lastY:number|null=null;
    for(const item of content.items){
     if(!('str' in item))continue;
     const y=item.transform[5];
     if(lastY!==null&&Math.abs(y-lastY)>5)lines.push('\n');
     lines.push(item.str+(item.hasEOL?'\n':' '));lastY=y;
    }
    parts.push(lines.join('').trim());
    onProgress?.({currentPage:i,totalPages:doc.numPages,percent:Math.round(i/doc.numPages*100)});
   }finally{try{page.cleanup();}catch{}}
  }
  const text=parts.join('\n\n').trim();
  if(text.length<30)throw Error('PDF tidak memiliki teks yang dapat dibaca.');
  return text;
 }finally{try{void task.destroy().catch(()=>{});}catch{}}
}
