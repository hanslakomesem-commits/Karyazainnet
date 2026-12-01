
import test from 'node:test';
import assert from 'node:assert/strict';
import {decideQO,decideItalic,applyVisualWords,ocrWords} from '../public/hardcover-link2/ocr-typography.js';
test('Q/O correction requires shape evidence',()=>{assert.equal(decideQO('O',.08,.19),'Q');assert.equal(decideQO('Q',.21,.07),'O');assert.equal(decideQO('O',.11,.12),'O');assert.equal(decideQO('Q',.32,.25),'Q');assert.equal(decideQO('A',.01,.8),'A');});
test('italic requires multiple supporting glyphs',()=>{assert.equal(decideItalic([{normal:.2,italic:.07},{normal:.18,italic:.06}]),true);assert.equal(decideItalic([{normal:.2,italic:.07}]),false);assert.equal(decideItalic([{normal:.08,italic:.16},{normal:.07,italic:.2}]),false);});
test('correction and italics preserve exact line layout',()=>{const got=applyVisualWords('DIO AL-SADR\nal-Qur’an',[{original:'DIO',corrected:'DIQ'},{original:'AL-SADR',corrected:'AL-SADR'},{original:'al-Qur’an',italic:true}],{italic:true});assert.equal(got.text,'DIQ AL-SADR\nal-Qur’an');assert.equal(got.italicWords,1);assert.equal(got.segments.at(-1).italic,true);});
test('ambiguous position and unrelated substitutions rejected',()=>{assert.equal(applyVisualWords('O',[{original:'O'},{original:'O'}]),null);assert.equal(applyVisualWords('AL',[{original:'AL',corrected:'AX'}]).text,'AL');});
test('Tesseract nested blocks and flat words',()=>{const word={text:'Q',bbox:{x0:1,y0:1,x1:12,y1:12}};assert.deepEqual(ocrWords({blocks:[{paragraphs:[{lines:[{words:[word]}]}]}]}),[word]);assert.deepEqual(ocrWords({words:[word]}),[word]);});
