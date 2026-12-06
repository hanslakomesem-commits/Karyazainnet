import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {formatBibliographyEntry,formatBibliographyEntries} from '../src/journalConverter/utils/bibliographyFormat';
import {syncArticleReferences,checkDraftExportReferences} from '../src/journalConverter/utils/referenceSync';
import {requiresArticleCover} from '../src/journalConverter/utils/autoJournal';
import {articleOutputPlan,matchesArticleOutput,matchesArticleOutputs,dispatchArticleOutputs} from '../src/journalConverter/utils/outputMode';
import {prepareArticleAndCoverFiles} from '../src/journalConverter/utils/bundleExport';
test('book pinpoint pages removed, no changes to journal publication ranges or URLs',()=>{
 const pairs=[
 ['Muhammad Syakroni, “Manajemen Sumber Daya Manusia Dalam Meningkatkan Mutu Pendidikan di Madrasah”, (Jawa Barat: PT. Arr Rad Pratama,2023). 1-9.','Muhammad Syakroni, “Manajemen Sumber Daya Manusia Dalam Meningkatkan Mutu Pendidikan di Madrasah”. Jawa Barat: PT. Arr Rad Pratama, 2023.'],
 ['Oemar Hamalik, Proses Belajar Mengajar (Jakarta: Bumi Aksara, 2020). 14.','Oemar Hamalik, Proses Belajar Mengajar. Jakarta: Bumi Aksara, 2020.'],
 ['Mohammad Syarif Sumantri, Strategi Pembelajaran: Teori dan Praktik di Tingkat Pendidikan Dasar. Jakarta: Rajagrafindo Persada, 2015. 210-215.','Mohammad Syarif Sumantri, Strategi Pembelajaran: Teori dan Praktik di Tingkat Pendidikan Dasar. Jakarta: Rajagrafindo Persada, 2015.'],
 ['Elfrianto dan Gusman Lesmana, Metodologi Penelitian Pendidikan. Medan: Umsu Press,2022. 144.','Elfrianto dan Gusman Lesmana, Metodologi Penelitian Pendidikan. Medan: Umsu Press, 2022.'],
 ['Wina Sanjaya, Strategi Pembelajaran Berorientasi Standar Proses Pendidikan, Jakarta: Kencana Prenada Media Group, 2021. 6.','Wina Sanjaya, Strategi Pembelajaran Berorientasi Standar Proses Pendidikan. Jakarta: Kencana Prenada Media Group, 2021.']
 ];
 for(const [raw,expected] of pairs){assert.equal(formatBibliographyEntry(raw),expected);assert.equal(formatBibliographyEntry(expected),expected);}
 for(const raw of ['Erliany Syaodih. Evaluasi Kurikulum Pendidikan Dasar. Jurnal Inovasi Kurikulum, 6, No. 2 (2009): 54-55.','Sari. Buku Literasi. Bandung: Penerbit, 2021.','Sari. Journal of Education, 2025, 100-120. https://doi.org/10.1234/abc.123','Sari. Buku jilid 2. 2021.'])assert.equal(formatBibliographyEntry(raw),raw);
 assert.equal(formatBibliographyEntries([pairs[0][0],pairs[0][1]]).length,1);
});
test('reference validation uses cleaned publication but native footnote remains unchanged',()=>{
 const note='Oemar Hamalik, Proses Belajar Mengajar (Jakarta: Bumi Aksara, 2020), 14.';
 const source=['Oemar Hamalik, Proses Belajar Mengajar (Jakarta: Bumi Aksara, 2020). 14.'];
 const a={abstract:{abstrakIndo:'',abstrakEnglish:''},pendahuluan:'Teks[^1]',metode:'',hasil:'',pembahasan:'',kesimpulan:'',footnotes:[{id:'source_1',number:1,text:note}],sourceBibliography:source,daftarPustaka:[]} as any;
 a.daftarPustaka=syncArticleReferences(a,source).references;
 assert.equal(a.daftarPustaka[0],'Oemar Hamalik, Proses Belajar Mengajar. Jakarta: Bumi Aksara, 2020.');
 assert.equal(a.footnotes[0].text,note);assert.equal(a.sourceBibliography[0],source[0]);assert.deepEqual(checkDraftExportReferences(a),[]);
});
test('faculty policy uses cover or known program, never a selected journal',()=>{
 for(const p of ['Ekonomi Syariah','PBS','Akuntansi Syariah','MBS','Hukum Keluarga Islam','HES','HTN'])assert.equal(requiresArticleCover('',p),true,p);
 assert.equal(requiresArticleCover('SKRIPSI\nFAKULTAS EKONOMI DAN BISNIS ISLAM\nUIN MADURA','Program Baru'),true);
 assert.equal(requiresArticleCover('SKRIPSI\nFAKULTAS\nSYARIAH\nUIN MADURA','Program Baru'),true);
 assert.equal(requiresArticleCover('SKRIPSI\nFAKULTAS TARBIYAH\nABSTRAK\nFAKULTAS SYARIAH','PGMI'),false);
 assert.equal(requiresArticleCover('SKRIPSI\nFAKULTAS TARBIYAH','HES'),false);
 assert.equal(requiresArticleCover('SKRIPSI\nABSTRAK\nFAKULTAS SYARIAH','PGMI'),false);
});
test('two separate Word files retain formatted bytes; single file or ZIP rejected',async()=>{
 const z=new JSZip();z.file('word/document.xml','<document>formatted</document>');z.file('[Content_Types].xml','<Types/>');const word=new Blob([await z.generateAsync({type:'uint8array'})]);
 const assets=await prepareArticleAndCoverFiles(word,word,'Artikel_MUBTADI_Test.docx','Test');
 assert.deepEqual(assets.map(a=>a.filename),['Artikel_MUBTADI_Test.docx','Cover_CD_Test.docx']);
 assert.equal(assets[0].blob,word);
 assert.equal(matchesArticleOutputs('word',assets.map(a=>a.filename),true),true);
 assert.equal(matchesArticleOutputs('word',[assets[0].filename],true),false);
 assert.equal(matchesArticleOutputs('word',['ZAINNET_Artikel_dan_Cover_CD_Test.zip'],true),false);
 assert.equal(matchesArticleOutputs('word',[assets[1].filename,assets[1].filename],true),false);
 assert.equal(matchesArticleOutput('word',assets[0].filename),true);
 assert.deepEqual(articleOutputPlan('word',true),{thesisPdf:false,articlePdf:false,coverCd:true,zip:false});
 assert.equal(articleOutputPlan('zip').zip,true);
 const dispatched:string[]=[];
 dispatchArticleOutputs(assets,(_,name)=>dispatched.push(name));
 assert.deepEqual(dispatched,assets.map(a=>a.filename));
 await assert.rejects(prepareArticleAndCoverFiles(word,new Blob([]),'Artikel_Test.docx','Test'));
 await assert.rejects(prepareArticleAndCoverFiles(word,new Blob(['not a docx']),'Artikel_Test.docx','Test'));
});
