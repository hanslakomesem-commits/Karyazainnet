import test from 'node:test';
import assert from 'node:assert/strict';
import {recoveryArticleCoverRequired,resolveRecoveryArticleTitle,recoveryFileRead,extractRecoveryThesisTitle} from '../src/utils/neonArticleInput';
import {readFileSync} from 'node:fs';

test('Neon Word only does not require cover CD for HKI/FEBI; normal flow unchanged',()=>{assert.equal(recoveryArticleCoverRequired(true,true),false);assert.equal(recoveryArticleCoverRequired(false,true),true);assert.equal(recoveryArticleCoverRequired(false,false),false);});
test('extracts title before SKRIPSI after institutional header and preserves legal article number',()=>{
 const title='ANALISIS HUKUM ISLAM TERHADAP PENERAPAN PASAL 2 DALAM PERKAWINAN';
 const raw='KEMENTERIAN AGAMA REPUBLIK INDONESIA\nUNIVERSITAS ISLAM NEGERI MADURA\nFAKULTAS SYARIAH\n'+title+'\nSKRIPSI\nDiajukan untuk memenuhi salah satu syarat\nOleh\nFebry Afifatul AtiQoh\nNIM: 22382012023';
 assert.equal(extractRecoveryThesisTitle(raw),title);
 assert.equal(resolveRecoveryArticleTitle(raw,'',false,false),title);
});
test('extracts title after SKRIPSI heading and before Diajukan',()=>{
 const title='TINJAUAN HUKUM TERHADAP PELAKSANAAN PERLINDUNGAN HAK KELUARGA';
 const raw='UNIVERSITAS ISLAM NEGERI MADURA\nFAKULTAS SYARIAH\nSKRIPSI\n'+title+'\nDiajukan untuk memenuhi persyaratan\nOleh\nFebry Afifatul AtiQoh';
 assert.equal(extractRecoveryThesisTitle(raw),title);
});
test('extracts explicit Judul Skripsi label and approval page berjudul text',()=>{
 const title='IMPLEMENTASI KOMPILASI HUKUM ISLAM DALAM PENYELESAIAN SENGKETA KELUARGA';
 assert.equal(extractRecoveryThesisTitle('Judul Skripsi: '+title+'\nOleh\nFebry Afifatul AtiQoh'),title);
 assert.equal(extractRecoveryThesisTitle('Skripsi yang berjudul: '+title+' yang disusun oleh\nFebry Afifatul AtiQoh'),title);
});
test('manual original title may be corrected without uploading; no generic title or filename',()=>{
 const title='TINJAUAN HUKUM TERHADAP PELAKSANAAN PASAL 2';
 assert.equal(resolveRecoveryArticleTitle('',title,true,false),title);
 assert.equal(resolveRecoveryArticleTitle('','SKRIPSI RATRI FINAL.docx',true,false),'');
 assert.equal(resolveRecoveryArticleTitle('','ARTIKEL ILMIAH HASIL PENELITIAN',true,true),'');
 assert.equal(resolveRecoveryArticleTitle('','',false,false),'');
});
test('valid source remains read after form validation and word-only UI matches output',()=>{
 assert.equal(recoveryFileRead('a'.repeat(70)),true);assert.equal(recoveryFileRead(''),false);
 const ui=readFileSync(new URL('../src/journalConverter/components/SkripsiUploader.tsx',import.meta.url),'utf8');
 assert.match(ui,/uploadError && !recoveryFileRead\(rawText\)/);
 assert.match(ui,/!uploadingFile && recoveryFileRead\(rawText\)/);
 assert.match(ui,/recoveryLocalOnly&&!finalJudul/);
 assert.match(ui,/const articleCover=useMemo\(\(\)=>recoveryArticleCoverRequired/);
});
