import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sourceMetadata,equivalentArticleParagraph} from '../src/journalConverter/utils/templateOnly';
test('existing article metadata retains all authors, affiliations and source abstracts',()=>{
 const meta=sourceMetadata(['Kajian Pendidikan Madura','Ahmad Ibrahim','Siti Aminah','Universitas Islam Negeri Madura','Program Studi Pendidikan Agama Islam','Email: penulis@example.com','Abstrak','Penelitian dilakukan pada tahun 2026.','Kata Kunci: pendidikan, Madura','Abstract','Research was conducted in 2026.','Keywords: education, Madura']);
 assert.equal(meta.title,'Kajian Pendidikan Madura');
 assert.equal(meta.author,'Ahmad Ibrahim, Siti Aminah');
 assert.equal(meta.affiliation,'Universitas Islam Negeri Madura, Program Studi Pendidikan Agama Islam');
 assert.equal(meta.email,'penulis@example.com');
 assert.equal(meta.abstractId,'Penelitian dilakukan pada tahun 2026.');
 assert.equal(meta.abstractEn,'Research was conducted in 2026.');
 assert.equal(meta.keywordsId,'pendidikan, Madura');
 assert.equal(meta.keywordsEn,'education, Madura');
});
test('missing English abstract remains missing; never invent or translate content',()=>{
 const meta=sourceMetadata(['Judul Artikel','Penulis','Abstrak','Isi asli.','Kata Kunci: asli']);
 assert.equal(meta.abstractEn,'');assert.equal(meta.keywordsEn,'');
});
test('known template heading formatting is allowed but research data and references must remain intact',()=>{
 assert.equal(equivalentArticleParagraph('A. Metode Penelitian','METODE'),true);
 assert.equal(equivalentArticleParagraph('Daftar Pustaka','DAFTAR PUSTAKA'),true);
 assert.equal(equivalentArticleParagraph('Nilai sig. 0,001','Nilai sig. 0,01'),false);
 assert.equal(equivalentArticleParagraph('Ahmad, Buku A, 2020.','Ahmad, Buku A, 2021.'),false);
});
test('template-only menu, processing and download are admin-gated; original generation flow remains separate',()=>{
 const app=readFileSync('src/journalConverter/App.tsx','utf8'),view=readFileSync('src/journalConverter/TemplateOnlyView.tsx','utf8'),service=readFileSync('src/journalConverter/utils/templateOnly.ts','utf8');
 assert.match(app,/isAdmin&&templateOnlyMode/);
 assert.match(app,/isAdmin&&activeTab==='upload'&&!article&&!isLoading/);
 assert.match(service,/app_metadata\?\.academic_role!=='admin'/);
 assert.match(service,/rpc\('academic_is_admin'\)/);
 assert.match(service,/applyJournalMasterToWord\(file,templateId/);
 assert.doesNotMatch(service,/buildExtractiveArticle|buildJournalDocx|translateInBrowser|academic_wallet_purchase/);
 assert.match(view,/verifyAdmin=requireTemplateOnlyAdmin/);
 assert.match(view,/await verifyAdmin\(\)/);
 assert.match(service,/verifyAdmin:\(\)=>Promise<string>=requireTemplateOnlyAdmin/);
 assert.match(service,/const adminId=await verifyAdmin\(\)/);
 assert.match(service,/if\(await verifyAdmin\(\)!==adminId\)/);
 assert.match(app,/verifyAdmin=\{neonDocumentAccess\?async/);
 assert.doesNotMatch(view,/onArticleComplete|onGenerationStarted|academic_wallet_purchase/);
});

test('template-only export must use Office-resaved bytes, never return the raw browser draft',()=>{
 const service=readFileSync('src/journalConverter/utils/journalTemplateService.ts','utf8');
 const formatter=readFileSync('src/journalConverter/utils/templateOnly.ts','utf8');
 const branch=service.slice(service.indexOf('    if(templateOnly){'),service.indexOf('    const normalized=await normalizeWithLibreOffice(interim.blob,templateId);'));
 assert.match(branch,/normalizeWithLibreOffice\(cleaned\.blob,templateId\)/);
 assert.match(branch,/await assertUsableWord\(normalized\)/);
 assert.match(branch,/return \{blob:normalized,warnings,templateApplied:true\}/);
 assert.doesNotMatch(branch,/return \{blob:cleaned\.blob/);
 assert.match(service,/if\(templateOnly\)throw new Error\('Penyimpanan Word kompatibel belum berhasil/);
 assert.match(formatter,/const out=await inspect\(result\.blob\)/);
});
