import test from 'node:test';
import assert from 'node:assert/strict';
import {noteDefinition,reconstructLayout,coverInstitution,cleanInstitution,articleIntegrityWarnings,samplePublicationMetadata,qualitativeTopic,noteContinuation} from '../src/journalConverter/utils/documentReconstruction';
import {compactAbstract} from '../src/journalConverter/utils/academicQuality';
import {isFieldSource} from '../src/journalConverter/utils/referenceSync';
test('V15 explicit superscript definitions including missing space; reject body font',()=>{
 assert.deepEqual(noteDefinition('81','81Wawancara Langsung Dengan Informan A 14 Mei 2026.',['20','20']),{id:'81',text:'Wawancara Langsung Dengan Informan A 14 Mei 2026.'});
 assert.equal(noteDefinition('2','2 Rumus penelitian asli',['24','24']),null);
 assert.equal(noteDefinition('2','2',['20']),null);
});
test('V15 restores page continuation without inserting reference text or folio',()=>{
 const r=reconstructLayout([{text:'Penelitian ini mengkaji praktik jual',firstLine:true},{text:'29 Referensi asli buku tahun 2021.',noteId:'29'},{text:'25',page:true},{text:'beli hasil pertanian.[^29]'},{text:'Lokasi Penelitian',heading:true},{text:'Penelitian berlangsung di desa contoh.',firstLine:true}]);
 assert.equal(r.blocks[0].text,'Penelitian ini mengkaji praktik jual beli hasil pertanian.[^29]');assert.equal(r.blocks.length,3);
});
test('V15 religious and interview evidence kept with exact original marker',()=>{
 const r=reconstructLayout([{text:'Allah SWT menyatakan dalam Al-Quran ayat 275:'},{text:'وأحل الله البيع وحرم الربا'},{text:'Artinya: Allah menghalalkan jual beli dan mengharamkan riba.'},{text:'Bapak A mengatakan bahwasanya.'},{text:'“Barang diperiksa sebelum transaksi.”[^5]'}]);
 assert.equal(r.blocks.length,2);assert.match(r.blocks[0].text,/وأحل الله البيع/);assert.match(r.blocks[0].text,/Artinya:/);assert.match(r.blocks[1].text,/\[\^5\]/);
});
test('V15 complete ordered findings are never truncated for journal word budget',()=>{
 const t='Penelitian ini bertujuan mengkaji perdagangan hasil pertanian. Metode penelitian menggunakan wawancara. Hasil penelitian menunjukkan. Pertama, barang dijual tanpa pemilahan. Kedua, transaksi diperbolehkan apabila pembeli mengetahui kondisi barang dan tidak ada cacat yang disembunyikan oleh penjual.';
 const r=compactAbstract(t,[10,20]);assert.equal(r.text,t);assert.ok(r.warning);
});
test('V15 institution bounded and template sample metadata removed without touching bibliography',()=>{
 assert.equal(coverInstitution('SKRIPSI\nUNIVERSlTAS ISLAM NEGERI MADURA\n2026'),'Universitas Islam Negeri Madura');
 assert.equal(cleanInstitution('Universitas Islam Negeri Madura Untuk Memenuhi Salah Satu Persyaratan'),'Universitas Islam Negeri Madura');
 assert.equal(samplePublicationMetadata('DOI: http://dx.doi.org/10.19105/example','front','alhuquq'),true);
 assert.equal(samplePublicationMetadata('email koresproden: address@mail.ac.id','front','alhuquq'),true);
 assert.equal(samplePublicationMetadata('Sari, Buku Penelitian. 2021.','front','alhuquq'),false);
});
test('V15 field source retained and draft warnings visible for incomplete prose and bibliography',()=>{
 assert.equal(isFieldSource({id:'source_81',text:'Wawancara Langsung Dengan Informan A 14 Mei 2026.'} as any),true);
 const w=articleIntegrityWarnings({pendahuluan:'Penelitian ini dilakukan untuk memahami proses jual',metode:'',hasil:'Bapak A mengatakan bahwasanya.',pembahasan:'',kesimpulan:'',daftarPustaka:[]});
 assert.equal(w.length,3);
});

test('V15 nested printed number and split URL from converted layout',()=>{
 assert.deepEqual(noteDefinition('91','91 62. Penulis A, Judul referensi tahun 2021.',['20','20']),{id:'91',text:'62. Penulis A, Judul referensi tahun 2021.'});
 assert.equal(noteContinuation('https://example.org/article%',['20'],'Penulis A, Judul artikel,'),' https://example.org/article%');
 assert.equal(noteContinuation('2C,lanjutan alamat.',['20'],'https://example.org/article%'),'2C,lanjutan alamat.');
 assert.equal(noteContinuation('bagian isi penelitian',['24'],'https://example.org/article%'),null);
});
test('V15 qualitative topics distinguish prose from headings',()=>{
 assert.equal(qualitativeTopic('Tinjauan Hukum Ekonomi Syariah terhadap Jual Beli Hasil Pertanian'),true);
 assert.equal(qualitativeTopic('Jual beli hasil pertanian merupakan kegiatan ekonomi masyarakat'),false);
});
import JSZip from 'jszip';
import {DOMParser as XmlParser} from '@xmldom/xmldom';
import {extractDocxSource} from '../src/journalConverter/utils/extractDocxSource';
import {buildExtractiveArticle} from '../src/journalConverter/utils/extractiveArticle';
test('V15 converted DOCX XML end-to-end: original superscript notes become linked native source, bibliography recovered',async()=>{
 // xmldom provides the DOM XML parser used by mammoth, with browser DOM shims.
 const sample=new XmlParser().parseFromString('<a><b/></a>','application/xml').documentElement;
 const proto=Object.getPrototypeOf(sample);
 if(!('children' in sample))Object.defineProperty(proto,'children',{get(){return Array.from(this.childNodes).filter((n:any)=>n.nodeType===1);}});
 (globalThis as any).DOMParser=XmlParser;(globalThis as any).Node={ELEMENT_NODE:1};
 const run=(t:string,sup=false,small=false)=>'<w:r><w:rPr>'+(sup?'<w:vertAlign w:val="superscript"/>':'')+(small?'<w:sz w:val="20"/>':'')+'</w:rPr><w:t xml:space="preserve">'+t+'</w:t></w:r>';
 const para=(...runs:string[])=>'<w:p>'+runs.join('')+'</w:p>';
 const xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+[
 para(run('BAB I PENDAHULUAN')),
 para(run('Penelitian ini membahas kegiatan perdagangan hasil pertanian dalam masyarakat dengan memperhatikan praktik transaksi yang adil.'),run('1',true)),
 para(run('BAB III METODE PENELITIAN')),
 para(run('Penelitian ini menggunakan metode kualitatif untuk mengumpulkan bukti dari wawancara dan observasi di lokasi penelitian.'),run('2',true)),
 para(run('Peneliti mengamati proses jual')),
 para(run('1',true,true),run(' Sari, Media Perdagangan (Bandung: Penerbit Contoh, 2021), 12.',false,true)),
 para(run('2',true,true),run(' Dewi, Metode Penelitian (Jakarta: Penerbit Contoh, 2020), 18.',false,true)),
 para(run('25')),para(run('beli hasil pertanian dalam masyarakat.')),
 para(run('BAB IV PAPARAN DATA, TEMUAN DAN PEMBAHASAN')),
 para(run('Hasil penelitian menunjukkan bahwa pembeli diberikan kesempatan untuk memeriksa barang sebelum transaksi.')),
 para(run('PEMBAHASAN')),
 para(run('Tinjauan Hukum Ekonomi Syariah terhadap Jual Beli Hasil Pertanian')),
 para(run('Dalam perspektif hukum ekonomi syariah, praktik tersebut dianalisis berdasarkan kesepakatan dan keterbukaan kedua belah pihak.')),
 para(run('BAB V PENUTUP')),
 para(run('Hasil penelitian menunjukkan transaksi dilakukan dengan kesepakatan antara penjual dan pembeli.')),
 para(run('DAFTAR PUSTAKA')),
 para(run('Sari. Media Perdagangan. Bandung: Penerbit Contoh, 2021.')),
 para(run('Dewi. Metode Penelitian. Jakarta: Penerbit Contoh, 2020.'))
 ].join('')+'</w:body></w:document>';
 const zip=new JSZip();zip.file('word/document.xml',xml);
 const file=new File([await zip.generateAsync({type:'uint8array'})],'anon.docx');
 const recovered=await extractDocxSource(file);
 assert.equal(Object.keys(recovered.sourceFootnotes).length,2);
 assert.match(recovered.rawText,/jual beli hasil pertanian/);
 assert.doesNotMatch(recovered.rawText,/1 Sari|2 Dewi/);
 assert.match(recovered.rawText,/\[\^1\]/);
 const {article}=buildExtractiveArticle({rawText:recovered.rawText,sourceFootnotes:recovered.sourceFootnotes,metadata:{judul:'Contoh',nama:'Anonim',prodi:'HES',email:''},footnoteStyle:'custom_footnote'},{academicQuality:true});
 assert.equal(article.footnotes.length,2);assert.equal(article.daftarPustaka.length,2);
});

import {genericLiteratureLead,applyAcademicV14} from '../src/journalConverter/utils/academicV14';
import {recoverCoverage} from '../src/journalConverter/utils/academicQuality';
test('V15.2 remove generic literature review definition and dangling list intro, preserve actual prior findings',()=>{
 const filler='Kajian terdahulu ialah penulusuran terhadap karya ilmiah yang pernah dilakukan oleh orang lain. Keberadaan kajian terdahulu ini bagaimana kemudian peneliti dapat membandingkan persamaan dan perbedaan karya ilmiah orang lain dengan karya ilmiah peneliti. Adapun penelitian terdahulu yang berkaitan dengan komunikasi organisasi sebagai berikut:';
 const lead='Adapun penelitian terdahulu yang berkaitan dengan komunikasi organisasi sebagai berikut:';
 const evidence='Penelitian terdahulu oleh penulis A menunjukkan bahwa komunikasi kelompok memperkuat koordinasi kerja.[^1]';
 const gap='Perbedaan hasil penelitian mengenai komunikasi organisasi menunjukkan adanya research gap.';
 const intro='Penelitian ini mengkaji praktik komunikasi dalam organisasi masyarakat.';
 assert.equal(genericLiteratureLead(filler),true);
 assert.equal(genericLiteratureLead(lead),true);
 for(const text of [evidence,gap,filler+'[^2]',filler+' Penelitian Sari (2023).',filler+' Hasil penelitian menunjukkan perbedaan.'])assert.equal(genericLiteratureLead(text),false);
 const a={metadata:{prodi:'KPI'},abstract:{abstrakIndo:''},pendahuluan:[intro,evidence,gap,filler,lead].join('\n\n'),metode:'Metode penelitian menggunakan wawancara.',hasil:'',pembahasan:'',kesimpulan:''} as any;
 applyAcademicV14(a);
 assert.equal(a.pendahuluan,[intro,evidence,gap].join('\n\n'));
 const pool=[filler,evidence,gap].map((text,sourceIndex)=>({text,sourceIndex,chapter:1}));
 assert.deepEqual(recoverCoverage(pool,[pool[0]],'pendahuluan').map(b=>b.sourceIndex),[1,2]);
});
test('V15.2 Meyarsa alternating sample issue labels removed only outside manuscript body',()=>{
 for(const volume of [1,18]){
 const text='Meyarsa: Jurnal Ilmu Komunikasi dan Dakwah, '+volume+' (1), 2023: 1-25';
 assert.equal(samplePublicationMetadata(text,'footer','meyarsa'),true);
 assert.equal(samplePublicationMetadata(text,'front','meyarsa'),false);
 }
 assert.equal(samplePublicationMetadata('Meyarsa: Jurnal Ilmu Komunikasi dan Dakwah','footer','meyarsa'),false);
});
