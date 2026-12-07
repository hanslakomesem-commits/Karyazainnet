import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {DOMParser as XmlParser} from '@xmldom/xmldom';
import {extractDocxSource} from '../src/journalConverter/utils/extractDocxSource';
import {buildExtractiveArticle} from '../src/journalConverter/utils/extractiveArticle';

test('Inherited Word BAB numbering, automatic TOC and four-chapter normative thesis',async()=>{
 const sample=new XmlParser().parseFromString('<a><b/></a>','application/xml').documentElement;
 const proto=Object.getPrototypeOf(sample);
 if(!('children' in sample))Object.defineProperty(proto,'children',{get(){return Array.from(this.childNodes).filter((n:any)=>n.nodeType===1);}});
 (globalThis as any).DOMParser=XmlParser;(globalThis as any).Node={ELEMENT_NODE:1};
 const ns=' xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
 const p=(text:string,style='',zero=false)=>'<w:p><w:pPr>'+(style?'<w:pStyle w:val="'+style+'"/>':'')+(zero?'<w:numPr><w:numId w:val="0"/></w:numPr>':'')+'</w:pPr><w:r><w:t>'+text+'</w:t></w:r></w:p>';
 const intro='Penelitian ini mengkaji kedudukan lembaga negara independen dalam sistem ketatanegaraan berdasarkan peraturan perundang-undangan yang berlaku.';
 const method='Penelitian ini menggunakan metode yuridis-normatif dengan pendekatan perundang-undangan serta bahan hukum primer dan sekunder melalui studi kepustakaan dan analisis kualitatif.';
 const closing='Berdasarkan penelitian ini dapat disimpulkan bahwa lembaga negara tetap menjalankan tugasnya berdasarkan ketentuan hukum yang berlaku.';
 const zip=new JSZip();
 zip.file('word/styles.xml','<w:styles'+ns+'><w:style w:styleId="Heading1"><w:pPr><w:numPr><w:numId w:val="14"/></w:numPr></w:pPr></w:style><w:style w:styleId="Heading2"><w:pPr><w:numPr><w:numId w:val="14"/></w:numPr></w:pPr></w:style></w:styles>');
 zip.file('word/numbering.xml','<w:numbering'+ns+'><w:abstractNum w:abstractNumId="2"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="upperRoman"/><w:pStyle w:val="Heading1"/><w:lvlText w:val="BAB %1"/></w:lvl><w:lvl w:ilvl="1"><w:pStyle w:val="Heading2"/><w:lvlText w:val="%2."/></w:lvl></w:abstractNum><w:num w:numId="14"><w:abstractNumId w:val="2"/></w:num></w:numbering>');
 zip.file('word/document.xml','<w:document'+ns+'><w:body>'+[
 p('ABSTRAK','Heading1',true),p(intro),p('DAFTAR ISI','Heading1',true),
 '<w:sdt><w:sdtPr><w:docPartObj><w:docPartGallery w:val="Table of Contents"/></w:docPartObj></w:sdtPr><w:sdtContent>'+p('A. ENTRI DAFTAR ISI PALSU 43')+'</w:sdtContent></w:sdt>',
 p('PENDAHULUAN','Heading1'),p('Latar Belakang Masalah','Heading2'),p(intro),
 p('Metode Penelitian','Heading2'),p(method),
 p('KAJIAN PUSTAKA','Heading1'),p('Teori negara hukum membahas dasar pembatasan kekuasaan dan perlindungan hak dalam sistem pemerintahan.'),
 p('','Heading1'),p('HASIL DAN PEMBAHASAN','Heading1'),p('Hasil penelitian menunjukkan bahwa kedudukan lembaga ditentukan oleh norma hukum dan kewenangan yang ditetapkan dalam undang-undang.'),
 p('PEMBAHASAN','Heading2'),p('Analisis menunjukkan bahwa prinsip negara hukum menuntut pengawasan terhadap pelaksanaan wewenang lembaga secara profesional.'),
 p('PENUTUP','Heading1'),p('Kesimpulan','Heading2'),p(closing),p('DAFTAR PUSTAKA','Heading1',true)
 ].join('')+'</w:body></w:document>');
 const file=new File([await zip.generateAsync({type:'uint8array'})],'normatif-anonim.docx');
 const source=await extractDocxSource(file);
 assert.match(source.rawText,/BAB I PENDAHULUAN/);
 assert.match(source.rawText,/BAB II KAJIAN PUSTAKA/);
 assert.match(source.rawText,/BAB III HASIL DAN PEMBAHASAN/);
 assert.match(source.rawText,/BAB IV PENUTUP/);
 assert.doesNotMatch(source.rawText,/ENTRI DAFTAR ISI PALSU|BAB \w+ ABSTRAK|BAB \w+ Metode Penelitian|BAB \w+ DAFTAR PUSTAKA/);
 const {article,warnings}=buildExtractiveArticle({...source,metadata:{judul:'Contoh',nama:'Anonim',prodi:'HTN',email:''},footnoteStyle:'custom_footnote'},{academicQuality:true});
 assert.ok(article.pendahuluan.includes(intro));
 assert.ok(article.metode.includes(method));
 assert.ok(article.kesimpulan.includes(closing));
 assert.ok(article.hasil.trim());
 assert.ok(article.pembahasan.trim());
 assert.ok(!warnings.some(w=>/Metode perlu diperiksa|Bagian (?:PENDAHULUAN|KESIMPULAN) tidak tersedia/.test(w)));
});

test('Normative combined results use original legal analysis instead of leaving discussion empty',()=>{
 const finding='Lembaga negara dibentuk berdasarkan ketentuan undang-undang untuk menjalankan kewenangan tertentu dalam sistem pemerintahan.';
 const analysis='Dalam perspektif teori negara hukum, kedudukan lembaga tersebut mencerminkan pembatasan kekuasaan dan perlindungan terhadap hak masyarakat.';
 const rawText=['BAB I PENDAHULUAN','Penelitian ini mengkaji kedudukan lembaga negara dalam sistem ketatanegaraan berdasarkan ketentuan perundang-undangan yang berlaku.','Metode Penelitian','Penelitian ini menggunakan metode yuridis-normatif dengan pendekatan perundang-undangan serta bahan hukum primer melalui studi kepustakaan dan analisis kualitatif.','BAB II KAJIAN PUSTAKA','Teori negara hukum membahas dasar pembatasan kekuasaan dalam sistem pemerintahan yang demokratis.','BAB III HASIL DAN PEMBAHASAN',finding,analysis,'Lembaga tersebut tetap menjalankan kewenangan berdasarkan ketentuan hukum dan bertanggung jawab secara profesional.','BAB IV PENUTUP','Kesimpulan','Berdasarkan penelitian ini lembaga negara menjalankan tugasnya berdasarkan ketentuan hukum yang berlaku.','DAFTAR PUSTAKA'].join('\n\n');
 const {article}=buildExtractiveArticle({rawText,metadata:{judul:'Contoh',nama:'Anonim',prodi:'HTN',email:''},footnoteStyle:'custom_footnote'},{academicQuality:true});
 assert.ok(article.hasil.includes(finding));
 assert.ok(article.pembahasan.includes(analysis));
 assert.ok(!article.hasil.includes(analysis));
});
