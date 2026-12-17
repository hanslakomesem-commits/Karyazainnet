import {test} from 'node:test';
import assert from 'node:assert/strict';
import {frameRadii,framePoints,genderText} from '../src/yasin/YasinMaster31';
test('31 photo contours have finite coordinates within expected frame margin',()=>{
 assert.equal(frameRadii.length,31);
 for(let i=0;i<31;i++){
  assert.match(frameRadii[i],/^\d{20}$/);
  const p=framePoints(i,[100,100,200,250]);
  assert.equal(p.length,20);
  for(const [x,y] of p){assert.ok(Number.isFinite(x)&&x>=92&&x<=208);assert.ok(Number.isFinite(y)&&y>=88&&y<=262);}
 }
 assert.notDeepEqual(framePoints(0,[100,100,200,250]),framePoints(2,[100,100,200,250]));
});
test('gender replacement is reversible and handles all repeated words and case',()=>{
 const s='Almarhumah, ALMARHUMAH, almarhumah dan Almarhumah';
 const male='Almarhum, ALMARHUM, almarhum dan Almarhum';
 assert.equal(genderText(s,false),male);
 assert.equal(genderText(male,true),s);
 assert.equal(genderText(s,true),s);
 assert.equal(genderText(male,false),male);
});

import {canvasFont,memorialOptions,missingFonts,hasOriginalShadow} from '../src/yasin/typography';
test('memorial choices use complete cover wording',()=>{
 const opts=new Map<string,string>(memorialOptions);
 for(const n of ['7 hari','40 hari','1 tahun','1000 hari'])assert.equal(opts.get(n),'Mengenang '+n+' wafatnya');
});
test('master font mapping selects Lobster and Poppins Bold with correct weights',()=>{
 assert.match(canvasFont('Lobster1.4',29.61),/400 29\.61px "Lobster"/);
 assert.match(canvasFont('Poppins-Bold',9.46),/700 9\.46px "Poppins"/);
 assert.match(canvasFont('Montserrat-Medium',10),/500 10px "Montserrat"/);
 assert.match(canvasFont('RamadhanMubarok-Regular',25,new Set(['RamadhanMubarok-Regular'])),/"Yasin Ramadhan Mubarok"/);
 assert.match(canvasFont('RamadhanMubarok-Regular',25,new Set()),/"Berkshire Swash"/);
 assert.deepEqual(missingFonts(['Lobster1.4','Poppins-Bold','Lobster1.4'],new Set(['Poppins-Bold'])),['Lobster1.4']);
 assert.equal(hasOriginalShadow(1,'name',0xfff100),true);
 assert.equal(hasOriginalShadow(1,'birth',0x231916),false);
});
