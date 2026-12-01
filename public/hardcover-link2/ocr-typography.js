/** Local visual verification. No network, no dictionary-based substitution.
 * OCR bounding boxes are essential; uncertain matches leave source text unchanged.
 * Scores are shape distances, not calibrated probabilities.
 */
const N=24;
const fonts=['Times New Roman','Georgia','Arial','serif'];
const STEM=/^[BEFHIKLMNPRTbdhiklmnprtu]$/u;
const clean=s=>String(s??'').normalize('NFC').trim();
export function ocrWords(data){
 const out=[];
 function visit(node,depth=0){
  if(!node||depth>8)return;
  if(Array.isArray(node)){node.forEach(x=>visit(x,depth+1));return;}
  if(typeof node!=='object')return;
  if(Array.isArray(node.words)){out.push(...node.words.filter(w=>w?.bbox&&clean(w.text)));return;}
  for(const k of ['blocks','paragraphs','lines'])visit(node[k],depth+1);
 }
 visit(data);return out;
}
export function decideQO(original,q,o){
 if(!/^[QO]$/.test(original)||!Number.isFinite(q)||!Number.isFinite(o))return original;
 // Require a good absolute match AND a separation from the competing shape.
 if(Math.min(q,o)>.19||Math.abs(q-o)<.055)return original;
 return q<o?'Q':'O';
}
export function decideItalic(votes){
 const good=votes.filter(v=>Number.isFinite(v.normal)&&Number.isFinite(v.italic)&&Math.min(v.normal,v.italic)<=.20);
 const positive=good.filter(v=>v.normal-v.italic>=.045).length;
 const negative=good.filter(v=>v.italic-v.normal>=.045).length;
 return positive>=2&&positive>=negative+2&&positive/good.length>=.65;
}
function glyphMask(image,box){
 const W=image.width,H=image.height,d=image.data;
 const x0=Math.max(0,Math.floor(box.x0)),y0=Math.max(0,Math.floor(box.y0)),x1=Math.min(W,Math.ceil(box.x1)),y1=Math.min(H,Math.ceil(box.y1));
 if(x1-x0<4||y1-y0<9||x1-x0>180||y1-y0>200)return null;
 const gray=(x,y)=>{const i=4*(y*W+x);return .299*d[i]+.587*d[i+1]+.114*d[i+2];};
 let lo=255,hi=0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const v=gray(x,y);lo=Math.min(lo,v);hi=Math.max(hi,v);}
 if(hi-lo<65)return null;
 const threshold=lo+(hi-lo)*.52;
 let l=x1,r=x0,t=y1,b=y0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(gray(x,y)<threshold){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
 const w=r-l+1,h=b-t+1;if(w<3||h<8)return null;
 const values=new Float32Array(N*N);
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  let count=0;
  for(const u of [.25,.75])for(const v of [.25,.75]){
   const x=Math.min(r,l+Math.floor((i+u)*w/N)),y=Math.min(b,t+Math.floor((j+v)*h/N));
   if(gray(x,y)<threshold)count++;
  }
  values[j*N+i]=count/4;
 }
 const density=values.reduce((x,y)=>x+y,0)/(N*N);
 if(density<.08||density>.85)return null;
 return {values,aspect:w/h};
}
function distance(a,b){
 let diff=0;for(let i=0;i<a.values.length;i++)diff+=Math.abs(a.values[i]-b.values[i]);
 return diff/a.values.length+Math.min(.16,Math.abs(Math.log(a.aspect/b.aspect))*.16);
}
function createMatcher(){
 const canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Canvas OCR tidak tersedia');
 const cache=new Map();
 function templates(ch,italic){
  const key=ch+'|'+italic;if(cache.has(key))return cache.get(key);
  const out=[];
  for(const family of fonts)for(const weight of ['normal','bold']){
   ctx.fillStyle='#fff';ctx.fillRect(0,0,100,100);
   ctx.fillStyle='#000';ctx.font=(italic?'italic ':'normal ')+weight+' 58px "'+family+'"';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillText(ch,50,77);
   const mask=glyphMask(ctx.getImageData(0,0,100,100),{x0:4,y0:4,x1:96,y1:96});if(mask)out.push(mask);
  }
  cache.set(key,out);return out;
 }
 return {score(mask,ch,italic){return Math.min(Infinity,...templates(ch,italic).map(t=>distance(mask,t)));},close(){canvas.width=canvas.height=0;cache.clear();}};
}
export function applyVisualWords(value,words,{italic=false}={}){
 const text=String(value??'');const tokens=[...text.matchAll(/\S+/gu)];if(!tokens.length)return null;
 const starts=[];
 for(let i=0;i<=words.length-tokens.length;i++)if(tokens.every((t,j)=>clean(t[0])===clean(words[i+j].original)))starts.push(i);
 if(starts.length!==1)return null;
 const segments=[];let cursor=0,changes=0,italicWords=0,uncertain=0;
 const push=(text,ital)=>{if(!text)return;if(segments.at(-1)?.italic===ital)segments.at(-1).text+=text;else segments.push({text,italic:ital});};
 for(const [i,token] of tokens.entries()){
  const word=words[starts[0]+i],replacement=word.corrected||token[0];
  // A visual check may change only uppercase Q/O, never any other character.
  const valid=replacement.length===token[0].length&&Array.from(replacement).every((c,k)=>c===token[0][k]||(/[QO]/u.test(c)&&/[QO]/u.test(token[0][k])));
  const result=valid?replacement:token[0];
  if(result!==token[0])changes++;
  uncertain+=word.uncertain||0;
  push(text.slice(cursor,token.index),false);
  const useItalic=italic&&word.italic===true;if(useItalic)italicWords++;
  push(result,useItalic);cursor=token.index+token[0].length;
 }
 push(text.slice(cursor),false);
 return {text:segments.map(s=>s.text).join(''),segments,changes,italicWords,uncertain};
}
export async function inspectOCRTypography(ocr){
 const words=ocrWords(ocr?.data);if(!words.length||!ocr.preparedImage)return [];
 let bitmap,canvas,matcher;
 try{
  if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(ocr.preparedImage);
  else{const url=URL.createObjectURL(ocr.preparedImage);try{bitmap=new Image();await new Promise((ok,fail)=>{bitmap.onload=ok;bitmap.onerror=fail;bitmap.src=url;});}finally{URL.revokeObjectURL(url);}}
  canvas=document.createElement('canvas');canvas.width=bitmap.width||bitmap.naturalWidth;canvas.height=bitmap.height||bitmap.naturalHeight;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return [];
  ctx.drawImage(bitmap,0,0);
  const image=ctx.getImageData(0,0,canvas.width,canvas.height);
  matcher=createMatcher();
  return words.slice(0,180).map(word=>{
   const original=clean(word.text),chars=Array.from(original);
   const symbols=Array.isArray(word.symbols)?word.symbols:[];
   // Never align mismatched symbol indices or guess where the character lies.
   const aligned=symbols.length===chars.length&&symbols.every((s,i)=>clean(s.text)===chars[i]);
   let uncertain=0;const votes=[];
   const corrected=chars.map((ch,i)=>{
    if(!/[QO]/u.test(ch)&&!STEM.test(ch))return ch;
    const mask=aligned&&symbols[i]?.bbox?glyphMask(image,symbols[i].bbox):null;
    if(!mask){if(/[QO]/u.test(ch))uncertain++;return ch;}
    if(/[QO]/u.test(ch)){
     const q=Math.min(matcher.score(mask,'Q',false),matcher.score(mask,'Q',true));
     const o=Math.min(matcher.score(mask,'O',false),matcher.score(mask,'O',true));
     if(Math.min(q,o)>.19||Math.abs(q-o)<.055)uncertain++;
     return decideQO(ch,q,o);
    }
    votes.push({normal:matcher.score(mask,ch,false),italic:matcher.score(mask,ch,true)});
    return ch;
   }).join('');
   const font=String(word.font_name||word.fontName||'');
   const explicit=word.is_italic===true||/(?:italic|oblique|kursiv)/iu.test(font);
   return {original,corrected,uncertain,italic:explicit||decideItalic(votes)};
  });
 }finally{matcher?.close();if(canvas)canvas.width=canvas.height=0;bitmap?.close?.();}
}
export async function recoverLocalTypography(data,sources){
 const warnings=data.warnings||(data.warnings=[]);
 let candidates=[];
 for(const source of sources.filter(Boolean)){
  try{const words=await inspectOCRTypography(source);if(words.length)candidates.push(words);}catch(e){warnings.push('Pemeriksaan visual lokal belum tersedia: '+String(e.message||e));}
 }
 const select=(value,italic)=>{for(const words of candidates){const got=applyVisualWords(value,words,{italic});if(got)return got;}return null;};
 const title=select(data.judul,true),name=select(data.nama,false);
 if(title){data.judul=title.text;data.title_segments=title.segments;if(title.italicWords)warnings.push('OCR lokal: '+title.italicWords+' kata judul terindikasi italic berdasarkan bentuk huruf/metadata OCR. Periksa hasil miring.');}
 if(name)data.nama=name.text;
 const changes=(title?.changes||0)+(name?.changes||0),uncertain=(title?.uncertain||0)+(name?.uncertain||0);
 if(changes)warnings.push('OCR lokal: '+changes+' kata diperbaiki Q/O berdasarkan perbandingan bentuk karakter. Cocokkan dengan foto asli.');
 if(uncertain||!title||(!name&&/[QO]/u.test(data.nama||'')))warnings.push('Sebagian Q/O atau posisi kata belum dapat dipastikan secara visual. Periksa judul dan nama; karakter yang meragukan tidak diganti.');
 if(!title?.italicWords)warnings.push('Italic belum dapat dikonfirmasi otomatis; periksa kata miring secara manual.');
 return data;
}
