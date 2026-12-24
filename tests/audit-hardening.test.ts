import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import JSZip from 'jszip';
import { unavailableToolNotice, categoriesData } from '../src/data/toolsData';

test('public Cover CD master has only synthetic identity and keeps both logos', async () => {
 const zip=await JSZip.loadAsync(fs.readFileSync('public/covercd-template.docx'));
 const xml=await zip.file('word/document.xml')!.async('string');
 assert.equal((xml.match(/NAMA MAHASISWA/g)||[]).length,2);
 assert.equal((xml.match(/NIM\. 00000000000/g)||[]).length,2);
 const numeric=xml.match(/\b[1-9]\d{9,13}\b/g)||[];
 assert.equal(numeric.length,0,'No original NIM-like identifiers in the template');
 assert.equal(Object.keys(zip.files).filter(p=>p.startsWith('word/media/')&&!zip.files[p].dir).length,2);
 assert.match(xml,/<w:sectPr\b/);
});

test('confirmed unavailable external links retain their IDs and show recovery notices',() => {
 const tools=categoriesData.flatMap(c=>c.tools);
 assert.equal(tools.length,29);
 assert.match(unavailableToolNotice('num-1')||'',/sementara tidak tersedia/);
 assert.match(unavailableToolNotice('mak-3')||'',/sementara tidak tersedia/);
 assert.equal(unavailableToolNotice('art-7'),undefined);
});

test('public entry pages exist without modifying admin authorization',() => {
 const config=fs.readFileSync('vite.config.ts','utf8');
 for(const route of ['notajilid','sewatoga','artikel-gemini','journal-converter','pisah-skripsi'])assert.ok(config.includes("'"+route+"'"));
 const apk=fs.readFileSync('public/apk/index.html','utf8');
 assert.match(apk,/Auto Save WA/);assert.match(apk,/ZAIN.NET Scanner/);assert.match(apk,/\/waaoutosave\//);
 assert.match(fs.readFileSync('public/robots.txt','utf8'),/sitemap\.xml/);
 assert.match(fs.readFileSync('public/sitemap.xml','utf8'),/<urlset/);
 const app=fs.readFileSync('src/App.tsx','utf8');
 assert.match(app,/if \(!isAdmin\)/);
 assert.match(app,/const lightMode = coarse \|\| reduceMotion/);
});
