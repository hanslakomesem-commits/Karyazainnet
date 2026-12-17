// Render the original PDF directly before composition. Nested PDF Form XObjects
// can lose transparency groups, producing black rectangles in older PDF readers.
export async function renderYasinMaster(bytes:Uint8Array,index:number,width:number,height:number):Promise<HTMLCanvasElement>{
 const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
 const {default:workerUrl}=await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
 pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;
 const task=pdfjs.getDocument({data:bytes.slice(),isEvalSupported:false});
 try{
  const doc=await task.promise,page=await doc.getPage(index+1);
  const viewport=page.getViewport({scale:1});
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d',{alpha:false});
  if(!context)throw Error('Canvas cetak tidak tersedia.');
  context.fillStyle='#ffffff';context.fillRect(0,0,width,height);
  await page.render({canvas,canvasContext:context,viewport,transform:[width/viewport.width,0,0,height/viewport.height,0,0],background:'#ffffff',intent:'print'}).promise;
  page.cleanup();
  return canvas;
 }finally{await task.destroy();}
}
