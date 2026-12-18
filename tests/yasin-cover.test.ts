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

import {prayerText,titleFor,validateManifest,drawOverlay,initial,type Manifest,type Field} from '../src/yasin/yasin31Engine';
test('gender updates every Almarhum/Almarhumah occurrence, not just the name',()=>{
 const line='ijinkan kami dari keluarga Almarhumah menyampaikan kepada Almarhumah. Semoga Almarhumah ditempatkan di Surga-Nya Allah SWT';
 assert.equal(titleFor('male'),'Almarhum');
 assert.equal(titleFor('female'),'Almarhumah');
 assert.equal((prayerText(line,'male').match(/Almarhum\b/g)||[]).length,3);
 assert.doesNotMatch(prayerText(line,'male'),/Almarhumah/);
 assert.equal(prayerText(prayerText(line,'male'),'female'),line);
});
test('31-design manifest validation and transparent overlay protect fixed artwork',()=>{
 const mk=(k:string,y:number):Field=>({k,b:[380,y,590,y+15],size:12,color:0xffffff,font:'Poppins-Bold'});
 const m:Manifest={version:'ZAINNET_YASIN31_V1',width:651.968,height:439.37,templates:Array.from({length:31},(_,i)=>({page:i+1,fields:['event','name','parent','birth','death'].map((k,j)=>mk(k,300+j*20)),photo:[330,160,438,325,'ellipse']}))};
 assert.equal(validateManifest(m).templates.length,31);
 assert.throws(()=>validateManifest({...m,templates:m.templates.slice(1)}));
 const c=createCanvas(660,440),photo=createCanvas(100,100);photo.getContext('2d').fillRect(0,0,100,100);
 drawOverlay(c as unknown as HTMLCanvasElement,m,m.templates[0],{...initial,gender:'female',name:'Siti Aminah',relation:'Binti',parent:'Abdullah',birth:'1 Januari 1960',death:'1 Desember 2026'},Object.assign(photo,{naturalWidth:100,naturalHeight:100}) as unknown as HTMLImageElement,660);
 assert.equal(c.getContext('2d').getImageData(10,10,1,1).data[3],0);
 assert.equal(c.getContext('2d').getImageData(495,207,1,1).data[3],255);
});
