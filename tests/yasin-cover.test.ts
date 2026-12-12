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

import {renderFixedYasin,fixedInitial,fixedPixels} from '../src/yasin/fixedTemplate01';
test('fixed master retains original pixels outside editable areas and clips the portrait',()=>{
 const master=createCanvas(1536,1035),m=master.getContext('2d');m.fillStyle='#064632';m.fillRect(0,0,1536,1035);
 const photo=createCanvas(400,500),p=photo.getContext('2d');p.fillStyle='#dd0000';p.fillRect(0,0,400,500);
 const out=createCanvas(768,518);renderFixedYasin(out as unknown as HTMLCanvasElement,master as unknown as HTMLImageElement,{...fixedInitial,name:'Ahmad Ibrahim',parent:'Abdullah',event:'1000',birth:'1 Januari 1960',death:'12 Desember 2026'},Object.assign(photo,{naturalWidth:400,naturalHeight:500}) as unknown as HTMLImageElement,768,518);
 const c=out.getContext('2d');
 const pixel=(x:number,y:number)=>Array.from(c.getImageData(x,y,1,1).data);
 assert.deepEqual(pixel(10,10),[6,70,50,255]);
 assert.deepEqual(pixel(576,259),[221,0,0,255]);
 assert.deepEqual(pixel(710,214),[6,70,50,255]);
 assert.ok(out.toBuffer('image/png').length>4000);
 assert.deepEqual(fixedPixels(210),{width:2480,height:1671});
});
