import test from 'node:test';
import assert from 'node:assert/strict';
import {matchProgram,readCoverProgram} from '../src/journalConverter/utils/autoJournal';
import {JOURNAL_FACULTY_GROUPS,findJournalMaster} from '../src/journalConverter/data/journalTemplatesCatalog';
import {readFileSync} from 'node:fs';
test('all specific catalogue programs resolve to their declared master or explicit unavailable state',()=>{
 for(const group of JOURNAL_FACULTY_GROUPS.filter(g=>!g.label.startsWith('Jurnal lintas')))for(const e of group.entries){
  for(const alias of e.prodi.split('—').flatMap(s=>s.split('/')).map(s=>s.trim())){const r=matchProgram(alias);assert.equal(r?.templateId,findJournalMaster(e.templateId)?.hasMaster?e.templateId:null,alias);}
 }
});
test('PGMI cover, multiline, and later unrelated prodi',()=>{
 const raw='STRATEGI GURU DALAM PEMBELAJARAN\nSKRIPSI\nOLEH\nPENULIS\nNIM: 123456789\nPROGRAM STUDI PENDIDIKAN GURU\nMADRASAH IBTIDAIYAH\nFAKULTAS TARBIYAH\nUIN MADURA\nLEMBAR PENGESAHAN\nPROGRAM STUDI EKONOMI SYARIAH';
 assert.equal(matchProgram(readCoverProgram(raw))?.templateId,'mubtadi');
 assert.equal(readCoverProgram('SKRIPSI\nABSTRAK\nProgram Studi Ekonomi Syariah'),'');
 assert.equal(readCoverProgram('SKRIPSI\nProgram Studi PGMI\nProgram Studi PAI'),'');
});
test('exact acronym and full name; no title-based guess or unrelated program',()=>{
 assert.equal(matchProgram('Program Studi ES')?.templateId,'iqtishadia');
 assert.equal(matchProgram('Tadris Bahasa Indonesia')?.templateId,'ghancaran');
 assert.equal(matchProgram('Tadris Bahasa Inggris')?.templateId,'panyonara');
 assert.equal(matchProgram('Tadris Matematika')?.templateId,null);
 assert.equal(matchProgram('Teknik Mesin'),null);
 assert.equal(matchProgram('Strategi Guru di PGMI'),null);
});
test('UI selects before generation and blocks missing masters, preserving manual and Word/ZIP flow',()=>{
 const app=readFileSync(new URL('../src/journalConverter/App.tsx',import.meta.url),'utf8');
 const uploader=readFileSync(new URL('../src/journalConverter/components/SkripsiUploader.tsx',import.meta.url),'utf8');
 assert.match(app,/setSelectedJournalId\(autoJournalId\)/);assert.match(app,/if\(templateBlock\)\{setErrorMsg/);assert.match(app,/verifyAdditionalJournalsReady\(\)/);
 assert.match(app,/Pilih manual/);assert.match(app,/onProgramChange=\{setProgramEvidence\}/);
 assert.match(uploader,/readCoverProgram\(extractedText\)/);assert.match(uploader,/disabled=\{isLoading \|\| uploadingFile \|\| !!templateBlock\}/);
 assert.match(app,/articleOutputPlan\(outputMode\)/);
});
