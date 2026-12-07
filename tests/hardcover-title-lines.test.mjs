import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceTitleRows,fitSourceTitleRows} from '../public/hardcover-link2/title-lines.js';
import {categorize} from '../public/hardcover-link2/classifier.js';
import {titleFromZone} from '../public/hardcover-link2/ocr-zones.js';
import {computeCDTitle} from '../public/hardcover-link2/cover-cd-layout.js';
const rows=['DIQ AL-SADR DALAM AI-QUR’AN DAN RELEVANSINYA','TERHADAP FENOMINA KECEMASAN PADA MASYARAKAT','MODERN (Studi Tematik Terhadap Dinamika Psikologi Dalam','al-Qur’an)'];
const title=rows.join('\n');
const textOf=rows=>rows.map(r=>r.map(s=>s.text).join(''));
test('four original lines survive PDF layout and preserve case',()=>assert.deepEqual(textOf(sourceTitleRows([{text:title,italic:false}])),rows));
test('italic spans and CRLF do not rewrap',()=>assert.deepEqual(sourceTitleRows([{text:'ABC\r\nDef ',italic:false},{text:'al-Qur’an',italic:true}]),[[{text:'ABC',italic:false}],[{text:'Def ',italic:false},{text:'al-Qur’an',italic:true}]]));
test('oversized line requests smaller font rather than wrapping',()=>{const seg=[{text:title,italic:false}];const width=(r,pt)=>r.map(s=>s.text).join('').length*pt;assert.deepEqual(fitSourceTitleRows(seg,12,500,width),[]);assert.deepEqual(textOf(fitSourceTitleRows(seg,8,500,width)),rows);});
test('unbroken input still uses legacy auto layout',()=>assert.equal(sourceTitleRows([{text:'ABC DEF',italic:false}]),null));
test('local cover classifier and OCR zone preserve title lines',()=>{assert.equal(categorize([...rows,'SKRIPSI','Oleh:','AGUS','NIM: 22383031036']).judul,title);assert.equal(titleFromZone(title+'\nSKRIPSI'),title);});
test('CD retains explicit rows when physically possible',()=>{const got=computeCDTitle(title,(s,pt)=>s.length*pt/3);assert.deepEqual(got.lines,rows);});

import {computeCDStyledTitle,CD_LAYOUT,CD_PAGE_PT} from '../public/hardcover-link2/cover-cd-layout.js';
import {canonicalUniversity} from '../public/hardcover-link2/classifier.js';
test('CD reflows wide source lines; preserves all title characters and italics',()=>{
 const segments=[{text:'PENGARUH KUALITAS PELAYANAN DAN STRATEGI PEMASARAN TERHADAP ',italic:false},{text:'maqāṣid al-syarī‘ah',italic:true},{text:'\nPADA MASYARAKAT DI KABUPATEN CONTOH DALAM PERSPEKTIF EKONOMI SYARIAH',italic:false}];
 const measure=(r,pt)=>r.reduce((sum,s)=>sum+s.text.length*pt*(s.italic?.51:.52),0);
 const fit=computeCDStyledTitle(segments,measure);
 assert.equal(fit.reflowed,true);
 assert.equal(fit.lines.join(' ').replace(/\s+/g,' '),segments.map(s=>s.text).join('').replace(/\s+/g,' '));
 assert.equal(fit.rows.flat().filter(s=>s.italic).map(s=>s.text).join(''),'maqāṣidal-syarī‘ah');
 assert.ok(fit.size>=7);assert.ok(fit.top>=CD_LAYOUT.titleTop);
 assert.ok(fit.top+(fit.rows.length-1)*fit.pitch+fit.size<=CD_PAGE_PT-38+.01);
 assert.ok(fit.rows.every(r=>measure(r,fit.size)<=CD_LAYOUT.maxTextWidth+.01));
});
test('CD wider safe zone fits lengthy titles but never clips oversized input',()=>{
 const title=Array.from({length:46},()=> 'PENELITIAN').join(' ');
 const fit=computeCDTitle(title,(s,pt)=>s.length*pt*.52);
 assert.equal(fit.expanded,true);assert.equal(fit.lines.join(' '),title);
 assert.throws(()=>computeCDTitle('X'.repeat(1700),(s,pt)=>s.length*pt*.52),/tidak muat/);
});
test('PDF author and inline student number are separated; exact campus typo corrected',()=>{
 const a=categorize(['JUDUL PENELITIAN','SKRIPSI','Oleh:','NAMA CONTOH NIM : 12345678901','PROGRAM STUDI EKONOMI SYARIAH','UNIVERSITAS NEGERI ISLAM MADURA','OKTOBER 2026']);
 assert.equal(a.nama,'NAMA CONTOH');assert.equal(a.nim,'12345678901');
 assert.equal(a.universitas,'UNIVERSITAS ISLAM NEGERI MADURA');
 assert.equal(canonicalUniversity('UNIVERSITAS ISLAM MADURA'),'UNIVERSITAS ISLAM MADURA');
});
