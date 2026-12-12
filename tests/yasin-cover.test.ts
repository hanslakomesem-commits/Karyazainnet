import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {themes,renderCover,coverPixels,defaultPrayer,type CoverData} from '../src/yasin/coverEngine';
test('all ten Yasin templates render distinct complete covers',()=>{
 const data:CoverData={name:'Ahmad Ibrahim',parent:'Bin Abdullah',gender:'Almarhum',event:'Mengenang 40 hari wafatnya',birth:'1 Januari 1960',death:'12 Desember 2026',backText:defaultPrayer,family:'Keluarga A\nKeluarga B',mode:'no-photo',zoom:1,offsetX:0,offsetY:0};
 const hashes=new Set<string>();
 assert.equal(themes.length,10);
 for(const t of themes){const c=createCanvas(360,243);renderCover(c as unknown as HTMLCanvasElement,t,data,null,360,243);const b=c.toBuffer('image/png');assert.ok(b.length>10000,t.name);hashes.add(b.toString('base64'));}
 assert.equal(hashes.size,10);
});
test('physical print dimensions match 300 DPI',()=>{
 assert.deepEqual(coverPixels(210,148),{width:2480,height:1748});
 assert.deepEqual(coverPixels(300,200),{width:3543,height:2362});
});
