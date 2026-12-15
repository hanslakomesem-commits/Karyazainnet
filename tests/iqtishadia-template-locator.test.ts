import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const engine=readFileSync(new URL('../public/articleTemplates/js/docx-engine.js',import.meta.url),'utf8');
const service=readFileSync(new URL('../src/journalConverter/utils/journalTemplateService.ts',import.meta.url),'utf8');
const dashboard=readFileSync(new URL('../src/components/NeonRecoveryDashboard.tsx',import.meta.url),'utf8');

test('IQTISHADIA abstract table is located by its own header, not a fixed body index',()=>{
 assert.match(engine,/function findIqtishadiaAbstractTable\(doc\)/);
 assert.match(engine,/ARTICLE\\s\*INFO/i);
 assert.match(engine,/resolveIqtishadiaMasterRule\(tplDoc,rule\)/);
 assert.match(engine,/return \[String\(found\.index\),ri,ci,pi,slot\]/);
 assert.doesNotMatch(engine,/const table=bodyEls\(tDoc\)\[10\]/);
});
test('IQTISHADIA intro boundary is resolved after the detected abstract table',()=>{
 assert.match(engine,/introIndex=elements\.findIndex\(\(el,i\)=>i>found\.index/);
 assert.match(engine,/return \{\.\.\.rule,table,cut:introIndex\}/);
});
test('new template engine version bypasses cached V3 browser engine and dashboard shows V4.11',()=>{
 assert.match(service,/TEMPLATE_ENGINE_VERSION='20261215-iqtishadia-header-v5'/);
 assert.match(engine,/ZainDocxEngineVersion='20261215-iqtishadia-header-v5'/);
 assert.match(dashboard,/Neon V4\.11/);
 assert.doesNotMatch(dashboard,/Neon V4\.7/);
});
