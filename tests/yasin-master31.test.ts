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
