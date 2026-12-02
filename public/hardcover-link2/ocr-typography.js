import {createWordStyleMatcher,hocrItalicWords,wordStyleKey,hocrWordBoxes} from './word-style-visual.js?v=5.3.1';
import {TRANSLIT_GROUPS,AMBIGUOUS_GROUPS,translitVariants,chooseVisualVariant,allowedTitleCorrection,abortIfNeeded} from './ocr-quality.js?v=5.0';
/** Local visual verification. No network, no dictionary-based substitution.
 * OCR bounding boxes are essential; uncertain matches leave source text unchanged.
 * Scores are shape distances, not calibrated probabilities.
 */
const N=24;
const fonts=['Times New Roman','Georgia','Arial','serif'];
const STEM=/^[BEFHIKLMNPRTbdhiklmnprtu]$/u;
const clean=s=>String(s??'').normalize('NFC').trim();
const baseText=s=>clean(s).normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();
export function ocrWords(data){
 const out=[];
 function visit(node,depth=0){
  if(!node||depth>8)return;
  if(Array.isArray(node)){node.forEach(x=>visit(x,depth+1));return;}
  if(typeof node!=='object')return;
  if(Array.isArray(node.words)){out.push(...node.words.filter(w=>w?.bbox&&clean(w.text)));return;}
  for(const k of ['blocks','paragraphs','lines'])visit(node[k],depth+1);
 }
 visit(data);return out.length?out:hocrWordBoxes(data?.hocr);
}
export function decideQO(original,q,o){
 if(!/^[QOqo]$/.test(original)||!Number.isFinite(q)||!Number.isFinite(o))return original;
 // Require a good absolute match AND a separation from the competing shape.
 if(Math.min(q,o)>.19||Math.abs(q-o)<.055)return original;
 return original===original.toLowerCase()?(q<o?'q':'o'):(q<o?'Q':'O');
}
export function decideItalic(votes){
 const good=votes.filter(v=>Number.isFinite(v.normal)&&Number.isFinite(v.italic)&&Math.min(v.normal,v.italic)<=.20);
 const positive=good.filter(v=>v.normal-v.italic>=.045).length;
 const negative=good.filter(v=>v.italic-v.normal>=.045).length;
 return positive>=2&&positive>=negative+2&&positive/good.length>=.65;
}
export function glyphMask(image,box){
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
export function createMatcher(){
 const canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Canvas OCR tidak tersedia');
 const cache=new Map();
 function templates(ch,italic){
  const key=ch+'|'+italic;if(cache.has(key))return cache.get(key);
  const out=[];
  for(const family of fonts)for(const weight of ['normal','bold']){
   ctx.fillStyle='#fff';ctx.fillRect(0,0,100,100);
   ctx.fillStyle='#000';ctx.font=(italic?'italic ':'normal ')+weight+' 58px '+(family==='serif'?family:'"'+family+'"');ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillText(ch,50,77);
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
 if(!starts.length){
  for(let i=0;i<=words.length-tokens.length;i++)if(tokens.every((t,j)=>baseText(t[0])===baseText(words[i+j].original)))starts.push(i);
 }
 if(starts.length!==1){
  if(starts.length>1)return null;
  // Recover uniquely aligned character streams when OCR merely splits or joins a word.
  const stream=words.flatMap((w,i)=>Array.from(clean(w.original)).filter(ch=>! /\s/u.test(ch)).map((ch,k)=>({ch,i,k})));
  const target=Array.from(text).filter(ch=>! /\s/u.test(ch));
  const matches=[];for(let i=0;i<=stream.length-target.length;i++){if(target.every((ch,j)=>ch===stream[i+j].ch))matches.push(i);if(matches.length>1)return null;}
  if(matches.length!==1)return null;
  let index=matches[0],changes=0,italicWords=0;const segments=[],seen=new Set();
  const push=(ch,it)=>{if(segments.at(-1)?.italic===it)segments.at(-1).text+=ch;else segments.push({text:ch,italic:it});};
  for(const ch of Array.from(text)){if(/\s/u.test(ch)){push(ch,false);continue;}const ref=stream[index++],w=words[ref.i],candidate=Array.from(w.corrected||w.original)[ref.k]||ch;const replacement=allowedTitleCorrection(ch,candidate)?candidate:ch;if(replacement!==ch)changes++;const it=italic&&(Array.isArray(w.italicMask)?w.italicMask[ref.k]===true:w.italic===true);if(it&&!seen.has(ref.i))italicWords++;seen.add(ref.i);push(replacement,it);}
  return {text:segments.map(s=>s.text).join(''),segments,changes,italicWords,uncertain:[...seen].reduce((n,i)=>n+(words[i].uncertain||0),0)};
 }
 const segments=[];let cursor=0,changes=0,italicWords=0,uncertain=0;
 const push=(text,ital)=>{if(!text)return;if(segments.at(-1)?.italic===ital)segments.at(-1).text+=text;else segments.push({text,italic:ital});};
 for(const [i,token] of tokens.entries()){
  const word=words[starts[0]+i],replacement=word.corrected||word.original||token[0];
  // A visual check may change only uppercase Q/O, never any other character.
  const before=Array.from(token[0]),after=Array.from(replacement);
  const valid=before.length===after.length&&after.every((c,k)=>allowedTitleCorrection(before[k],c));
  const result=valid?replacement:token[0];
  if(result!==token[0])changes++;
  uncertain+=word.uncertain||0;
  const gap=text.slice(cursor,token.index);
  const previous=i>0?words[starts[0]+i-1]:null;
  push(gap,!!(italic&&previous?.italic&&!previous.italicMask&&word.italic&&!word.italicMask&&!/[\r\n]/u.test(gap)));
  const useItalic=italic&&word.italic===true;if(useItalic)italicWords++;
  if(italic&&Array.isArray(word.italicMask)&&word.italicMask.length===Array.from(result).length){Array.from(result).forEach((ch,k)=>push(ch,word.italicMask[k]===true));}else push(result,useItalic);cursor=token.index+token[0].length;
 }
 push(text.slice(cursor),false);
 return {text:segments.map(s=>s.text).join(''),segments,changes,italicWords,uncertain};
}
export async function inspectOCRTypography(ocr,signal){
 abortIfNeeded(signal);
 const words=ocrWords(ocr?.data);if(!words.length||!ocr.preparedImage)return [];
 let bitmap,canvas,matcher,wordMatcher;
 try{
  if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(ocr.preparedImage);
  else{const url=URL.createObjectURL(ocr.preparedImage);try{bitmap=new Image();await new Promise((ok,fail)=>{bitmap.onload=ok;bitmap.onerror=fail;bitmap.src=url;});}finally{URL.revokeObjectURL(url);}}
  canvas=document.createElement('canvas');canvas.width=bitmap.width||bitmap.naturalWidth;canvas.height=bitmap.height||bitmap.naturalHeight;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return [];
  ctx.drawImage(bitmap,0,0);
  const image=ctx.getImageData(0,0,canvas.width,canvas.height);
  matcher=createMatcher();wordMatcher=createWordStyleMatcher();
  const hocrStyles=hocrItalicWords(ocr?.data?.hocr);
  const results=[];
  for(const [wi,word] of words.slice(0,500).entries()){
   abortIfNeeded(signal);if(wi%12===0)await new Promise(resolve=>setTimeout(resolve,0));
   const original=clean(word.text),chars=Array.from(original);
   const symbols=Array.isArray(word.symbols)?word.symbols:[];
   // Never align mismatched symbol indices or guess where the character lies.
   const aligned=symbols.length===chars.length&&symbols.every((s,i)=>clean(s.text)===chars[i]);
   let uncertain=0;const votes=[],italicMask=[],suggestions=[];
   const corrected=chars.map((ch,i)=>{
    const variants=translitVariants(ch);
    const ambiguity=AMBIGUOUS_GROUPS.filter(g=>g.includes(ch)).flatMap(g=>Array.from(g));
    if(!variants.length&&!ambiguity.length&&!STEM.test(ch))return ch;
    const box=aligned&&symbols[i]?.bbox;
    const mask=box?glyphMask(image,box):null;
    if(!mask){if(ambiguity.length||variants.length)uncertain++;return ch;}
    const normal=matcher.score(mask,ch,false),italic=matcher.score(mask,ch,true);
    if(STEM.test(ch)){votes.push({normal,italic});if(Math.min(normal,italic)<=.17&&normal-italic>=.065)italicMask[i]=true;else if(Math.min(normal,italic)<=.17&&italic-normal>=.065)italicMask[i]=false;}
    let selected=ch;
    if(/[QOqo]/u.test(ch)){
      const q=ch===ch.toLowerCase()?'q':'Q',o=q==='q'?'o':'O';
      // Include a small bottom margin for descenders, not neighboring letters.
      const below=word.bbox?.y1??box.y1;
      const expanded=glyphMask(image,{...box,y1:Math.min(below,box.y1+Math.max(1,Math.round((box.y1-box.y0)*.14)))})||mask;
      const qs=Math.min(matcher.score(expanded,q,false),matcher.score(expanded,q,true));
      const os=Math.min(matcher.score(expanded,o,false),matcher.score(expanded,o,true));
      selected=decideQO(ch,qs,os);if(Math.min(qs,os)>.19||Math.abs(qs-os)<.055)uncertain++;
    }
    if(variants.length>1&&box&&box.y1-box.y0>=16){
      // Compare diacritic candidates at the original glyph AND an expanded crop.
      // Only add a mark when both views agree; never strip an existing mark.
      const height=box.y1-box.y0;
      const expanded=glyphMask(image,{...box,y0:box.y0-Math.round(height*.18),y1:box.y1+Math.round(height*.18)})||mask;
      const scores=m=>Object.fromEntries(variants.map(v=>[v,Math.min(matcher.score(m,v,false),matcher.score(m,v,true))]));
      const first=chooseVisualVariant(ch,scores(mask)),second=chooseVisualVariant(ch,scores(expanded));
      if(first===second&&first!==ch&&allowedTitleCorrection(ch,first))selected=first;
      else if(first!==ch||second!==ch)suggestions.push(ch+' → '+(first!==ch?first:second));
    }
    const others=[...new Set(ambiguity)];
    if(others.length>1&&/\d/u.test(others.join(''))){
      const scores=Object.fromEntries(others.map(v=>[v,Math.min(matcher.score(mask,v,false),matcher.score(mask,v,true))]));
      const guess=chooseVisualVariant(ch,scores);
      if(guess!==ch&&guess!==selected)suggestions.push(ch+' ↔ '+guess);
    }
    return selected;
   }).join('');
   const font=String(word.font_name||word.fontName||'');
   const explicit=word.is_italic===true||word.isItalic===true||/(?:italic|oblique|kursiv)/iu.test(font)||hocrStyles.has(wordStyleKey(word));
   // Evaluate complete words in the cover heading region, including GOOD (G/O/D
   // have no votes in the older stem-only classifier). No symbol boxes required.
   const wordEvidence=wi<60?wordMatcher.score(image,word.bbox,original,chars.map(ch=>translitVariants(ch).filter(c=>c!==ch))):null;
   const visual=wordEvidence?.style;
   const glyphWhole=decideItalic(votes);
   const positive=italicMask.filter(x=>x===true).length,negative=italicMask.filter(x=>x===false).length;
   // Strong word evidence takes priority over incomplete glyph masks; a few
   // uncertain characters must not fragment an otherwise entirely italic word.
   const partial=!explicit&&visual==null&&!glyphWhole&&positive>=2&&negative>=2;
   const whole=explicit||visual===true||(visual==null&&glyphWhole);
   results.push({original,corrected,uncertain,suggestions,italic:whole||partial,italicMask:partial?chars.map((_,i)=>italicMask[i]===true):undefined,styleEvidence:explicit?'metadata':visual===true?'word-italic':visual===false?'word-normal':glyphWhole?'glyph-italic':'unknown'});
  }
  return results;
 }finally{wordMatcher?.close();matcher?.close();if(canvas)canvas.width=canvas.height=0;bitmap?.close?.();}
}
export async function recoverLocalTypography(data,sources,signal){
 const warnings=data.warnings||(data.warnings=[]);
 let candidates=[];
 for(const source of sources.filter(Boolean)){
  abortIfNeeded(signal);
  try{const words=await inspectOCRTypography(source,signal);if(words.length)candidates.push(words);}catch(e){warnings.push('Pemeriksaan visual lokal belum tersedia: '+String(e.message||e));}
 }
 const select=(value,italic)=>{
  const matches=candidates.map(words=>applyVisualWords(value,words,{italic})).filter(Boolean);
  if(!matches.length)return null;
  matches.sort((a,b)=>italic?(b.italicWords-a.italicWords||a.uncertain-b.uncertain):(a.uncertain-b.uncertain));
  const best=matches[0];
  if(matches.some(m=>m.text!==best.text)){
   warnings.push('Pembacaan karakter antar zona berbeda; ejaan utama dipertahankan, bukti italic tetap diperiksa.');
   if(!italic)return null;
   // Typography is independent of spelling corrections; project formatting only
   // when the same character positions can be established.
   const projection=mergeTypography(value,[],{...best,text:value});
   return {...best,text:projection.text,segments:projection.segments,changes:0};
  }
  return best;
 };
 const title=select(data.judul,true),name=select(data.nama,false);
 if(title){const preserved=mergeTypography(data.judul,data.title_segments,title);data.judul=preserved.text;data.title_segments=preserved.segments;if(title.italicWords)warnings.push('OCR lokal: '+title.italicWords+' kata judul terindikasi italic berdasarkan bentuk huruf/metadata OCR. Periksa hasil miring.');}
 if(name)data.nama=name.text;
 const changes=(title?.changes||0)+(name?.changes||0),uncertain=(title?.uncertain||0)+(name?.uncertain||0);
 if(changes)warnings.push('OCR lokal: '+changes+' kata dikoreksi Q/O atau transliterasi berdasarkan bukti visual. Cocokkan dengan foto asli.');
 const suggestions=[...new Set(candidates.flatMap(words=>words.flatMap(w=>w.suggestions||[])))].slice(0,12);if(suggestions.length)warnings.push('Karakter yang perlu diperiksa (tidak diganti otomatis): '+suggestions.join(', '));
 if(uncertain||!title||(!name&&/[QO]/u.test(data.nama||'')))warnings.push('Sebagian Q/O atau posisi kata belum dapat dipastikan secara visual. Periksa judul dan nama; karakter yang meragukan tidak diganti.');
 if(!title?.italicWords)warnings.push('Italic belum dapat dikonfirmasi otomatis; periksa kata miring secara manual.');
 abortIfNeeded(signal);
 return data;
}

// Preserve explicit source styles and never strip an existing diacritic.
// New italic evidence is additive, but only on positions aligned to the title.
export function mergeTypography(original,originalSegments,visual){
 const text=String(original||'');
 const old=Array.from(text), proposed=Array.from(visual?.text||'');
 const flatten=segments=>segments.flatMap(s=>Array.from(s.text||'',ch=>({ch,italic:s.italic===true})));
 const previous=flatten(Array.isArray(originalSegments)?originalSegments:[]);
 const fresh=flatten(visual?.segments||[]);
 const compatible=(a,b)=>a.length===b.length&&a.every((ch,i)=>baseText(ch)===baseText(b[i])||allowedTitleCorrection(ch,b[i]));
 const styleOk=compatible(old,fresh.map(x=>x.ch));
 const spellingOk=compatible(old,proposed);
 const oldOk=previous.map(x=>x.ch).join('')===text;
 const segments=[];
 for(let i=0;i<old.length;i++){
  const ch=spellingOk&&allowedTitleCorrection(old[i],proposed[i])?proposed[i]:old[i];
  const italic=(oldOk&&previous[i].italic)||(styleOk&&fresh[i].italic);
  if(segments.at(-1)?.italic===!!italic)segments.at(-1).text+=ch;else segments.push({text:ch,italic:!!italic});
 }
 return {text:segments.map(s=>s.text).join(''),segments};
}
