import test from 'node:test';
import assert from 'node:assert/strict';
import {academicSentences,formatProgramName,narrativeObjectives,removableArticleHeading,normalizeArticleTables,formatStatNotation,validateOrganizationNames} from '../src/journalConverter/utils/academicV14';
import {formatBibliographyEntry} from '../src/journalConverter/utils/bibliographyFormat';
import {compactAbstract} from '../src/journalConverter/utils/academicQuality';
import {encodeSourceTable} from '../src/journalConverter/utils/sourceTable';
import {syncArticleReferences} from '../src/journalConverter/utils/referenceSync';
test('V14 green program name and acronyms',()=>{assert.equal(formatProgramName('EKONOMI SYARIAH'),'Ekonomi Syariah');assert.equal(formatProgramName('PENDIDIKAN GURU MADRASAH IBTIDAIYAH (PGMI)'),'Pendidikan Guru Madrasah Ibtidaiyah (PGMI)');assert.equal(formatProgramName('PGMI'),'PGMI');});
test('V14 removes exact red headings only, keeps method data and citations',()=>{
 for(const h of ['Rancangan penelitian','Sampel','Instrumen Penelitian','Uji Kualitas Data'])assert.equal(removableArticleHeading(h,'metode'),true);
 for(const h of ['Pengaruh Kualitas Pelayanan Terhadap Kepuasan Konsumen','Pengaruh Harga Terhadap Kepuasan Konsumen','Pengaruh Promosi Terhadap Kepuasan Konsumen'])assert.equal(removableArticleHeading(h,'pembahasan'),true);
 for(const h of ['Sampel penelitian ini berjumlah 92 responden.','Sampel[^1]','Pengaruh harga terhadap kepuasan konsumen tidak signifikan.'])assert.equal(removableArticleHeading(h,'metode')||removableArticleHeading(h,'pembahasan'),false);
});
test('V14 objectives as narrative, preserve uncited and cited evidence',()=>{
 const s=['Penulis melakukan penelitian mengenai layanan.','Berdasarkan latar belakang yang telah diuraikan maka rumusan masalah dalam penelitian ini adalah sebagai berikut:','Apakah Harga Berpengaruh Terhadap Kepuasan Konsumen?','Berdasarkan permasalahan di atas, maka penulis menyampaikan beberapa tujuan penelitian sebagai berikut:','Untuk Menganilis Pengaruh Harga Terhadap Kepuasan Konsumen.','Untuk Mengetahui Apakah Kualitas Pelayanan, Harga, Dan Promosi Secara Simultan Berpengaruh Terhadap Kepuasan Konsumen.','Data diambil dari 92 responden.[^1]'].join('\n\n');
 const r=narrativeObjectives(s);assert.equal(r.changed,true);assert.match(r.text,/Penelitian ini bertujuan untuk menganalisis pengaruh harga/);assert.match(r.text,/simultan/i);assert.doesNotMatch(r.text,/rumusan masalah|sebagai berikut/);assert.match(r.text,/92 responden\.\[\^1\]/);
});
test('V14 PT abbreviation does not split a company name; reject incomplete translation',()=>{
 const text='This study aims to assess service at PT. Madura Jaya TV (MJtv) Pamekasan. The study uses 92 respondents. The results show a significant effect.';
 assert.equal(academicSentences(text).length,3);assert.match(academicSentences(text)[0],/PT\. Madura Jaya TV/);
 assert.throws(()=>validateOrganizationNames('Penelitian dilakukan pada PT. Madura Jaya TV (MJtv) Pamekasan.','This study was conducted at PT. The results show a significant effect.'),/perusahaan/);
 assert.doesNotThrow(()=>validateOrganizationNames('Penelitian dilakukan pada PT.Madura Jaya TV (MJtv) Pamekasan.','This study was conducted at PT. Madura Jaya TV (MJtv) Pamekasan.'));
});
test('V14 bibliography coauthor suffix; match authentic author and preserve original notes',()=>{
 assert.equal(formatBibliographyEntry('Dkk, Erric Wijaya, Pengantar Statistika. Jambi: PT. Sonpedia Publishing Indonesia, 2024.'),'Erric Wijaya, dkk. Pengantar Statistika. Jambi: PT. Sonpedia Publishing Indonesia, 2024.');
 const ref='Dkk, Meysi Wulandari “Dampak Perkembangan IPTEK Terhadap Perubahan Sosial Dan Dinamika Kehidupan.” Jurnal Ilmu Sosial Dan Humaniora Vol. 3, No. 2. 2025.';
 const note='Meysi Wulandari, Dkk, Dampak Perkembangan IPTEK Terhadap Perubahan Sosial Dan Dinamika Kehidupan, Jurnal Ilmu Sosial Dan Humaniora 3, no. 2 (2025).';
 const a={abstract:{abstrakIndo:'',abstrakEnglish:''},pendahuluan:'Teks[^1]',metode:'',hasil:'',pembahasan:'',kesimpulan:'',footnotes:[{id:'source_1',number:1,text:note}]} as any;
 const r=syncArticleReferences(a,[ref]);assert.match(r.references[0],/^Meysi Wulandari, dkk\./);assert.equal(a.footnotes[0].text,note);assert.deepEqual(r.unmatched,[]);
});
test('V14 exact duplicate table and caption only; retain distinct data and update references',()=>{
 const t=encodeSourceTable([[{text:'B',span:1},{text:'t',span:1}],[{text:'0.419',span:1},{text:'4.666',span:1}]]);
 const a={pendahuluan:'',metode:'',hasil:['Tabel 4.19','Uji Regresi Linier Berganda',t,'Berdasarkan Tabel 4.19 hasil penelitian menunjukkan pengaruh.','Tabel 4.20','HASIL UJI T',t,'Pada Tabel 4.20 nilai t hitung sebesar 4,666.','Tabel 4.21',encodeSourceTable([[{text:'F',span:1},{text:'45.059',span:1}]])].join('\n\n'),pembahasan:'Berdasarkan Tabel 4.20, hasil penelitian dijelaskan.',kesimpulan:''} as any;
 const r=normalizeArticleTables(a);assert.equal(r.duplicates,1);assert.equal((a.hasil.match(/\[\[ZAIN_TABLE\]\]/g)||[]).length,2);assert.match(a.hasil,/Tabel 2/);assert.match(a.pembahasan,/Tabel 1/);assert.match(a.hasil,/4,666/);
 assert.equal(formatStatNotation('t_hitung 4,666; t_tabel 1,987; R^2 0,592'),'t hitung 4,666; t tabel 1,987; R² 0,592');
});

test('V14 protected table cross-reference prevents unsafe renumbering',()=>{
 const t=encodeSourceTable([[{text:'Data',span:1}]]);
 const a={pendahuluan:'',metode:'',hasil:'Tabel 4.19\n\n'+t,pembahasan:'Berdasarkan Tabel 4.19, data ini dicatat.[^1]',kesimpulan:''} as any;
 assert.equal(normalizeArticleTables(a).protectedReferences,true);assert.match(a.hasil,/Tabel 4\.19/);
});
test('V14 inverted author uses original note evidence',()=>{
 const ref='Dkk, Sukmawati, Anastasia Suci, Metode Penelitian Kuantitatif, Jambi: PT. Sonpedia Publishing Indonesia, 2023.';
 const note='Anastasia Suci Sukmawti, Dkk, Metode Penelitian Kuantitatif, (Jambi: PT. Sonpedia Publishing Indonesia, 2023), 38';
 assert.equal(formatBibliographyEntry(ref,note),'Sukmawati, Anastasia Suci, dkk. Metode Penelitian Kuantitatif, Jambi: PT. Sonpedia Publishing Indonesia, 2023.');
});
