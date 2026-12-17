import {PDFDocument} from 'pdf-lib';
export type YasinDirection='terjemah'|'tanpa-terjemah';
export type YasinOutput='single'|'print4';
export const PRINT_WIDTH_MM=475;
export const PRINT_HEIGHT_MM=320;
export const mmToPt=(mm:number)=>mm*72/25.4;
export function halfOrder(direction:YasinDirection):readonly [number,number]{
 return direction==='tanpa-terjemah'?[1,0]:[0,1];
}
export function printLayout(width:number,height:number){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||width*2>PRINT_WIDTH_MM||height*2>PRINT_HEIGHT_MM)return null;
 const gapX=(PRINT_WIDTH_MM-2*width)/3,gapY=(PRINT_HEIGHT_MM-2*height)/3;
 return {width:PRINT_WIDTH_MM,height:PRINT_HEIGHT_MM,gapX,gapY,positions:[{x:gapX,y:gapY},{x:2*gapX+width,y:gapY},{x:gapX,y:2*gapY+height},{x:2*gapX+width,y:2*gapY+height}]};
}
// Copy whole panels without mirroring any text, photo or ornament.
export function drawCoverPanels(ctx:CanvasRenderingContext2D,source:CanvasImageSource,sw:number,sh:number,dw:number,dh:number,direction:YasinDirection){
 if(direction==='terjemah'){ctx.drawImage(source,0,0,sw,sh,0,0,dw,dh);return;}
 halfOrder(direction).forEach((src,dst)=>ctx.drawImage(source,src*sw/2,0,sw/2,sh,dst*dw/2,0,dw/2,dh));
}
// Source is the finalized single-page cover with the original PDF background
// and personalized overlay. Embed it as PDF content, not a flattened screenshot.
export async function layoutYasinPDF(single:Uint8Array,direction:YasinDirection,output:YasinOutput,width:number,height:number):Promise<Uint8Array>{
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Ukuran cover tidak valid.');
 const source=await PDFDocument.load(single);
 if(source.getPageCount()!==1)throw Error('PDF cover harus terdiri dari satu halaman.');
 const original=source.getPage(0),w=mmToPt(width),h=mmToPt(height);
 if(Math.abs(original.getWidth()-w)>.01||Math.abs(original.getHeight()-h)>.01)throw Error('Ukuran cover tidak sesuai.');
 if(output==='single'&&direction==='terjemah')return single;
 const layout=output==='print4'?printLayout(width,height):null;
 if(output==='print4'&&!layout)throw Error('Empat cover tidak muat di lembar 475 × 320 mm. Gunakan ukuran yang sesuai tanpa memperkecil desain.');
 const doc=await PDFDocument.create(),page=doc.addPage(layout?[mmToPt(layout.width),mmToPt(layout.height)]:[w,h]);
 const boxes=layout?layout.positions:[{x:0,y:0}];
 if(direction==='terjemah'){
  const master=await doc.embedPage(original);
  for(const p of boxes)page.drawPage(master,{x:mmToPt(p.x),y:mmToPt(p.y),width:w,height:h});
 }else{
  const panels=await Promise.all([0,1].map(i=>doc.embedPage(original,{left:i*w/2,bottom:0,right:(i+1)*w/2,top:h})));
  for(const p of boxes)halfOrder(direction).forEach((src,dst)=>page.drawPage(panels[src],{x:mmToPt(p.x)+dst*w/2,y:mmToPt(p.y),width:w/2,height:h}));
 }
 return doc.save();
}

// Use a single opaque, high-resolution image of the finalized cover. Reusing
// the same PDF image object avoids nested transparent forms and duplicate data.
export async function layoutOpaqueYasinPDF(png:Uint8Array,output:YasinOutput,width:number,height:number):Promise<Uint8Array>{
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw Error('Ukuran cover tidak valid.');
 const layout=output==='print4'?printLayout(width,height):null;
 if(output==='print4'&&!layout)throw Error('Empat cover tidak muat di lembar 475 × 320 mm.');
 const doc=await PDFDocument.create(),w=mmToPt(width),h=mmToPt(height);
 const page=doc.addPage(layout?[mmToPt(layout.width),mmToPt(layout.height)]:[w,h]);
 const image=await doc.embedPng(png);
 for(const p of layout?layout.positions:[{x:0,y:0}])page.drawImage(image,{x:mmToPt(p.x),y:mmToPt(p.y),width:w,height:h});
 return doc.save();
}
