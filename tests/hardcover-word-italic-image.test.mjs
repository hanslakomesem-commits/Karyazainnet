import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import fs from 'node:fs';
import {createWordStyleMatcher} from '../public/hardcover-link2/word-style-visual.js';
const root='/usr/share/fonts/truetype/liberation';
for(const suffix of ['Regular','Bold','Italic','BoldItalic']){
 const path=root+'/LiberationSerif-'+suffix+'.ttf';
 const alt='/usr/share/fonts/truetype/liberation2/LiberationSerif-'+suffix+'.ttf';
 if(fs.existsSync(path))GlobalFonts.registerFromPath(path,'Liberation Serif');
 else if(fs.existsSync(alt))GlobalFonts.registerFromPath(alt,'Liberation Serif');
}
test('actual rasterized bold-italic word shapes without OCR character boxes',()=>{
 const matcher=createWordStyleMatcher(()=>createCanvas(100,100));
 try{
  for(const [word,italic] of [['GOOD',true],['GOVERNANCE',true],['PENERAPAN',false],['DALAM',false],['SISTEM',false]]){
   const canvas=createCanvas(340,64),ctx=canvas.getContext('2d');
   ctx.fillStyle='white';ctx.fillRect(0,0,340,64);ctx.fillStyle='black';
   ctx.font=(italic?'italic ':'normal ')+'bold 28px "Liberation Serif"';
   ctx.fillText(word,10,38);
   const evidence=matcher.score(ctx.getImageData(0,0,340,64),{x0:0,y0:0,x1:340,y1:64},word);
   assert.equal(evidence?.style,italic,word+': '+JSON.stringify(evidence));
  }
 }finally{matcher.close();}
});

test('short transliterated italic word and nearby upright text in raster image',()=>{
 const matcher=createWordStyleMatcher(()=>createCanvas(100,100));
 try{
  for(const [word,ocr,it,variants] of [['ḤUZN','HUZN',true,[['Ḥ'],[],['Ẓ','Ż'],[]]],['TERM','TERM',false,[]],['PERSPEKTIF','PERSPEKTIF',false,[]]]){
   const canvas=createCanvas(240,46),ctx=canvas.getContext('2d');
   ctx.fillStyle='white';ctx.fillRect(0,0,240,46);ctx.fillStyle='black';ctx.font=(it?'italic ':'normal ')+'bold 20px "Liberation Serif"';ctx.fillText(word,8,29);
   const result=matcher.score(ctx.getImageData(0,0,240,46),{x0:0,y0:0,x1:240,y1:46},ocr,variants);
   assert.equal(result?.style,it,word+': '+JSON.stringify(result));
  }
 }finally{matcher.close();}
});
