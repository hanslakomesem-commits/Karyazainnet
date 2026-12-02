// Local word-shape evidence: independent of Tesseract character boxes and language.
const W=96,H=24;
export function wordMask(image,box){
 if(!image||!box||![box.x0,box.y0,box.x1,box.y1].every(Number.isFinite))return null;
 const x0=Math.max(0,Math.floor(box.x0)),y0=Math.max(0,Math.floor(box.y0));
 const x1=Math.min(image.width,Math.ceil(box.x1)),y1=Math.min(image.height,Math.ceil(box.y1));
 if(x1-x0<5||y1-y0<7||x1-x0>2000||y1-y0>180)return null;
 const gray=(x,y)=>{const i=(y*image.width+x)*4;return .299*image.data[i]+.587*image.data[i+1]+.114*image.data[i+2];};
 let lo=255,hi=0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const g=gray(x,y);lo=Math.min(lo,g);hi=Math.max(hi,g);}
 if(hi-lo<65)return null;
 const th=lo+(hi-lo)*.52;
 let l=x1,r=x0,t=y1,b=y0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(gray(x,y)<th){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
 const w=r-l+1,h=b-t+1;
 if(w<5||h<7||w/h>40)return null;
 const ink=(x,y)=>gray(Math.max(l,Math.min(r,x)),Math.max(t,Math.min(b,y)))<th?1:0;
 const values=new Float32Array(W*H);
 // Bilinear sample of the ink mask at four subpixel positions.
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  let sum=0;
  for(const u of [.25,.75])for(const v of [.25,.75]){
   const x=l+(i+u)*w/W-.5,y=t+(j+v)*h/H-.5,ix=Math.floor(x),iy=Math.floor(y),a=x-ix,c=y-iy;
   sum+=(1-a)*(1-c)*ink(ix,iy)+a*(1-c)*ink(ix+1,iy)+(1-a)*c*ink(ix,iy+1)+a*c*ink(ix+1,iy+1);
  }
  values[j*W+i]=sum/4;
 }
 const density=values.reduce((a,b)=>a+b,0)/values.length;
 return density>.07&&density<.86?{values,aspect:w/h,height:h}:null;
}
export function wordShapeDistance(a,b){
 if(!a||!b)return Infinity;
 let diff=0;
 for(let i=0;i<a.values.length;i++)diff+=Math.abs(a.values[i]-b.values[i]);
 return diff/a.values.length+Math.min(.14,Math.abs(Math.log(a.aspect/b.aspect))*.12);
}
export function decideWordStyle(normal,italic){
 if(!Number.isFinite(normal)||!Number.isFinite(italic)||Math.min(normal,italic)>.31||Math.abs(normal-italic)<.045)return null;
 return italic<normal;
}
export function createWordStyleMatcher(makeCanvas=()=>document.createElement('canvas')){
 const canvas=makeCanvas(),families=['Times New Roman','Tinos','Liberation Serif','Georgia','Arial','serif'];
 const cache=new Map();
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)throw Error('Canvas italic tidak tersedia');
 function templates(text,it){
  const key=text+'|'+it;if(cache.has(key))return cache.get(key);
  const out=[];
  for(const family of families)for(const weight of ['bold','normal']){
   const font=(it?'italic':'normal')+' '+weight+' 54px '+(family==='serif'?family:'"'+family+'"');
   ctx.font=font;
   const width=Math.max(80,Math.ceil(ctx.measureText(text).width)+48);
   if(width>2000)continue;
   canvas.width=width;canvas.height=96;
   ctx.fillStyle='#fff';ctx.fillRect(0,0,width,96);
   ctx.font=font;ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle='#000';ctx.fillText(text,22,69);
   const mask=wordMask(ctx.getImageData(0,0,width,96),{x0:0,y0:0,x1:width,y1:96});
   if(mask)out.push(mask);
  }
  cache.set(key,out);return out;
 }
 return {score(image,box,text){
   if(!/^[\p{Script=Latin}\p{M}][\p{Script=Latin}\p{M}'’.-]{1,31}$/u.test(text))return null;
   const mask=wordMask(image,box);if(!mask)return null;
   const normal=Math.min(Infinity,...templates(text,false).map(t=>wordShapeDistance(mask,t)));
   const italic=Math.min(Infinity,...templates(text,true).map(t=>wordShapeDistance(mask,t)));
   return {normal,italic,style:decideWordStyle(normal,italic)};
  },close(){cache.clear();canvas.width=canvas.height=0;}};
}
// Tesseract hOCR can provide <em>/<i> or x_font hints even if blocks omit font flags.
export function hocrItalicWords(hocr,Parser=globalThis.DOMParser){
 if(typeof hocr!=='string'||!hocr||typeof Parser!=='function')return new Set();
 const out=new Set();
 try{
  const dom=new Parser().parseFromString(hocr,'text/html');
  for(const el of dom.querySelectorAll('.ocrx_word')){
   const bbox=(el.getAttribute('title')||'').match(/\bbbox\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/i);
   const font=(el.getAttribute('title')||'').match(/\bx_font\s+([^;]+)/i)?.[1]||'';
   if(!bbox)continue;
   if(el.closest('em,i')||el.querySelector('em,i')||/(?:italic|oblique|kursiv)/i.test(font)){
    out.add(bbox.slice(1).join(',')+'|'+String(el.textContent||'').normalize('NFC').trim());
   }
  }
 }catch{/* Visual matching remains available. */}
 return out;
}
export const wordStyleKey=w=>[w.bbox?.x0,w.bbox?.y0,w.bbox?.x1,w.bbox?.y1].join(',')+'|'+String(w.text||'').normalize('NFC').trim();
