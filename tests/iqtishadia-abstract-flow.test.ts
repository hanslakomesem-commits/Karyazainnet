import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import JSZip from 'jszip';
import {recoveryAbstractExportFields} from '../src/journalConverter/utils/templateAbstractPolicy';

const engine=readFileSync(new URL('../public/articleTemplates/js/docx-engine.js',import.meta.url),'utf8');
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
class Node {
 nodeType=1; namespaceURI=W; childNodes:Node[]=[]; parentNode:Node|null=null; attrs=new Map<string,string>(); textContent='';
 constructor(public localName:string,public ownerDocument:any){}
 get firstChild(){return this.childNodes[0]||null;}
 appendChild(n:Node){return this.insertBefore(n,null);}
 insertBefore(n:Node,before:Node|null){n.remove();const i=before?this.childNodes.indexOf(before):-1;this.childNodes.splice(i<0?this.childNodes.length:i,0,n);n.parentNode=this;return n;}
 remove(){if(this.parentNode){const p=this.parentNode;p.childNodes.splice(p.childNodes.indexOf(this),1);this.parentNode=null;}}
 getElementsByTagNameNS(ns:string,name:string):Node[]{return this.childNodes.flatMap(n=>[...(n.namespaceURI===ns&&n.localName===name?[n]:[]),...n.getElementsByTagNameNS(ns,name)]);}
 setAttributeNS(_ns:string,key:string,v:string){this.attrs.set(key.split(':').pop()!,v);}
 getAttributeNS(_ns:string,key:string){return this.attrs.get(key)||null;}
 removeAttributeNS(_ns:string,key:string){this.attrs.delete(key);}
}
test('IQTISHADIA master contains the oversized minimum-height row',async()=>{
 const zip=await JSZip.loadAsync(readFileSync(new URL('../public/articleTemplates/templates/iqtishadia/original.docx',import.meta.url)));
 const xml=await zip.file('word/document.xml')!.async('string');
 assert.match(xml,/<w:trHeight\b[^>]*w:val="7715"[^>]*\/>/);
});
test('only IQTISHADIA content row flows; text and required cells remain',()=>{
 const win:any={};runInNewContext(engine.replace('global.ZainDocxEngine={build};','global.ZainDocxEngine={build,compactIqtishadiaAbstract};'),{window:win});
 const doc:any=new Node('document',null);doc.ownerDocument=doc;
 doc.createElementNS=(_ns:string,q:string)=>new Node(q.split(':').pop()!,doc);
 const n=(name:string,parent:Node,txt='')=>{const x=new Node(name,doc);x.textContent=txt;parent.appendChild(x);return x;};
 const body=n('body',doc);for(let i=0;i<10;i++)n('p',body);
 const tbl=n('tbl',body),header=n('tr',tbl),headPr=n('trPr',header),headHeight=n('trHeight',headPr);
 n('t',n('p',n('tc',header)),'ARTICLE INFO');n('t',n('p',n('tc',header)),'ABSTRACT');
 const row=n('tr',tbl),rp=n('trPr',row),height=n('trHeight',rp);height.setAttributeNS(W,'w:val','7715');
 const left=n('tc',row);n('t',n('p',left),'Keywords');const intentional=n('p',left);n('t',n('p',left),'Article history');n('p',left);n('p',left);
 const spacer=n('tc',row);n('p',spacer);
 const right=n('tc',row),abstract=n('p',right);n('t',abstract,'Complete original abstract.');n('p',right);
 const intro=n('p',body);n('t',intro,'PENDAHULUAN');
 const fn=win.ZainDocxEngine.compactIqtishadiaAbstract;
 fn(doc,{id:'other'},[]);assert.equal(height.parentNode,rp);
 const result=fn(doc,{id:'iqtishadia'},[]);
 assert.equal(result.heights,1);assert.equal(result.blankParagraphs,3);
 assert.equal(height.parentNode,null);assert.equal(headHeight.parentNode,headPr);
 assert.equal(intentional.parentNode,left);assert.equal(spacer.getElementsByTagNameNS(W,'p').length,1);
 assert.equal(right.getElementsByTagNameNS(W,'t')[0].textContent,'Complete original abstract.');
 assert.equal(intro.parentNode,body);
 assert.equal(rp.getElementsByTagNameNS(W,'cantSplit')[0].getAttributeNS(W,'val'),'0');
 assert.equal(fn(doc,{id:'iqtishadia'},[]).blankParagraphs,0);
});

test('AL-MANHAJ master has a forced heading page break; catalog contains 22 masters',async()=>{
 const bundle=await JSZip.loadAsync(readFileSync(new URL('../public/articleTemplates/masters-6-20261130.zip',import.meta.url)));
 const master=await JSZip.loadAsync(await bundle.file('almanhaj/original.docx')!.async('uint8array'));
 const xml=await master.file('word/document.xml')!.async('string');
 assert.match(xml,/<w:pageBreakBefore\b[^>]*\/>/);
 const rules=JSON.parse(readFileSync(new URL('../public/articleTemplates/rules.json',import.meta.url),'utf8'));
 assert.equal(Object.keys(rules).length,22);
});
test('flow guard removes forced page breaks but retains inline breaks, footnotes and heading attachment',()=>{
 const win:any={};runInNewContext(engine.replace('global.ZainDocxEngine={build};','global.ZainDocxEngine={build,flowParagraph,compactJournalAbstractFlow};'),{window:win});
 const doc:any=new Node('document',null);doc.ownerDocument=doc;
 doc.createElementNS=(_ns:string,q:string)=>new Node(q.split(':').pop()!,doc);
 const n=(name:string,parent:Node,txt='')=>{const x=new Node(name,doc);x.textContent=txt;parent.appendChild(x);return x;};
 const body=n('body',doc),p=n('p',body),pp=n('pPr',p);n('pageBreakBefore',pp);n('keepLines',pp);
 const run=n('r',p),page=n('br',run),line=n('br',run);page.setAttributeNS(W,'w:type','page');line.setAttributeNS(W,'w:type','textWrapping');
 const note=n('footnoteReference',run);n('t',run,'PENDAHULUAN');
 const flow=win.ZainDocxEngine.flowParagraph;
 assert.equal(flow(p,true),1);assert.equal(page.parentNode,null);assert.equal(line.parentNode,run);assert.equal(note.parentNode,run);
 for(const [key,val] of [['pageBreakBefore','0'],['keepLines','0'],['keepNext','1']])assert.equal(pp.getElementsByTagNameNS(W,key)[0].getAttributeNS(W,'val'),val);
 flow(p,false);assert.equal(pp.getElementsByTagNameNS(W,'keepNext')[0].getAttributeNS(W,'val'),'0');
 const tbl=n('tbl',body),header=n('tr',tbl),headerHeight=n('trHeight',n('trPr',header));
 const row=n('tr',tbl),rp=n('trPr',row),height=n('trHeight',rp);n('cantSplit',rp);
 const cell=n('tc',row),text=n('p',cell);n('t',text,'Abstract intact.');n('p',cell);
 const blank=n('p',body),br=n('br',n('r',blank));br.setAttributeNS(W,'w:type','page');
 const logo=n('p',body),draw=n('drawing',n('r',logo)),logoBreak=n('br',n('r',logo));logoBreak.setAttributeNS(W,'w:type','page');
 const result=win.ZainDocxEngine.compactJournalAbstractFlow(doc,{id:'synthetic',cut:4,table:[[1,1,0,0,'abstractEn']]},[]);
 assert.equal(result.heights,1);assert.equal(result.blankParagraphs,1);assert.equal(headerHeight.parentNode?.localName,'trPr');
 assert.equal(height.parentNode,null);assert.equal(br.parentNode,null);assert.equal(draw.parentNode?.localName,'r');assert.equal(logoBreak.parentNode?.localName,'r');
 assert.equal(text.getElementsByTagNameNS(W,'t')[0].textContent,'Abstract intact.');
});


test('actual IQTISHADIA DOCX master: missing English clears student content but preserves table headers and compaction',async()=>{
 // Parse the actual shipped Word master, not a hand-built table. xmldom is
 // already locked as a transitive dependency; supply the standard DOM remove().
 const {DOMParser}=await import('@xmldom/xmldom');
 const zip=await JSZip.loadAsync(readFileSync(new URL('../public/articleTemplates/templates/iqtishadia/original.docx',import.meta.url)));
 const xml=await zip.file('word/document.xml')!.async('string');
 const rule=JSON.parse(readFileSync(new URL('../public/articleTemplates/rules.json',import.meta.url),'utf8')).iqtishadia;
 const win:any={};
 runInNewContext(engine.replace('global.ZainDocxEngine={build};','global.ZainDocxEngine={build,findIqtishadiaAbstractTable,resolveIqtishadiaMasterRule,clearMissingEnglishAbstract,compactIqtishadiaAbstract,locateCellP,replaceText,textOf};'),{window:win});
 const f=win.ZainDocxEngine;
 for(const missing of [true,false]){
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  const proto=Object.getPrototypeOf(doc.documentElement);
  if(!proto.remove)proto.remove=function(){if(this.parentNode)this.parentNode.removeChild(this);};
  const resolved=f.resolveIqtishadiaMasterRule(doc,rule);
  const before=f.findIqtishadiaAbstractTable(doc);
  const header=f.textOf(before.rows[0]);
  assert.match(header,/ARTICLE\s*INFO/i);assert.match(header,/ABSTRACT/i);
  const row=before.rows[1];
  const slots=resolved.table.map(([bi,ri,ci,pi,slot]:any[])=>({slot,p:f.locateCellP(doc,bi,ri,ci,pi)}));
  for(const {slot,p} of slots)f.replaceText(p,missing?'':slot==='abstractEn'?'The original English abstract.':'banking, research');
  if(missing)f.clearMissingEnglishAbstract(doc,resolved);
  assert.equal(f.findIqtishadiaAbstractTable(doc).table,before.table);
  assert.equal(f.textOf(before.rows[0]),header);
  const result=f.compactIqtishadiaAbstract(doc,resolved,[]);
  assert.ok(result.heights>=1);
  assert.equal(before.rows[1],row);
  const text=f.textOf(row);
  if(missing){assert.doesNotMatch(text,/The abstract explains|Provide 3-5 relevant keywords|The original English abstract/);}
  else{assert.match(text,/The original English abstract/);assert.match(text,/banking, research/);}
 }
});


test('IQTISHADIA recovery export writes actual Indonesian abstract and keywords into original master when translation unavailable',async()=>{
 const {DOMParser}=await import('@xmldom/xmldom');
 const zip=await JSZip.loadAsync(readFileSync(new URL('../public/articleTemplates/templates/iqtishadia/original.docx',import.meta.url)));
 const xml=await zip.file('word/document.xml')!.async('string');
 const rule=JSON.parse(readFileSync(new URL('../public/articleTemplates/rules.json',import.meta.url),'utf8')).iqtishadia;
 const win:any={};
 runInNewContext(engine.replace('global.ZainDocxEngine={build};','global.ZainDocxEngine={build,findIqtishadiaAbstractTable,resolveIqtishadiaMasterRule,replaceFront,compactIqtishadiaAbstract,locateCellP,textOf};'),{window:win});
 const f=win.ZainDocxEngine;
 const original='Penelitian ini menggunakan metode kuantitatif dengan 75 responden. Hasil pengujian menunjukkan hubungan antara kualitas layanan dan kepuasan anggota.';
 const source={title:'Judul penelitian contoh',author:'Penulis',affiliation:'Universitas',email:'',abstractId:original,keywordsId:'kualitas layanan, kepuasan anggota',abstractEn:'',keywordsEn:''};
 for(const hasTranslation of [false,true]){
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  const proto=Object.getPrototypeOf(doc.documentElement);
  if(!proto.remove)proto.remove=function(){if(this.parentNode)this.parentNode.removeChild(this);};
  const metadata=hasTranslation?{...source,abstractEn:'This research uses a quantitative method with 75 respondents.',keywordsEn:'service quality, member satisfaction'}:source;
  const fields=recoveryAbstractExportFields('en-only',metadata);
  assert.notEqual(fields.omitEnglishAbstract,'1');
  const mapped=f.resolveIqtishadiaMasterRule(doc,rule);
  f.replaceFront(doc,mapped,fields,fields,[]);
  f.compactIqtishadiaAbstract(doc,mapped,[]);
  const row=f.findIqtishadiaAbstractTable(doc).rows[1];
  const rendered=f.textOf(row);
  assert.ok(rendered.includes(hasTranslation?metadata.abstractEn:original));
  assert.ok(rendered.includes(hasTranslation?metadata.keywordsEn:source.keywordsId));
  if(!hasTranslation)assert.match(rendered,/Abstrak \(Bahasa Indonesia\)/);
  assert.doesNotMatch(rendered,/The abstract explains|Provide 3-5 relevant keywords/);
 }
});


test('SOCIALE and KARSA shared keyword slots preserve source Indonesian even without English abstract',async()=>{
 const {DOMParser}=await import('@xmldom/xmldom');
 const rules=JSON.parse(readFileSync(new URL('../public/articleTemplates/rules.json',import.meta.url),'utf8'));
 const win:any={};
 runInNewContext(engine.replace('global.ZainDocxEngine={build};','global.ZainDocxEngine={build,sharedKeywordSlot,valueOf,replaceFront,clearMissingEnglishAbstract,locateCellP,locateP,textOf};'),{window:win});
 const f=win.ZainDocxEngine;
 for(const id of ['sociale','karsa']){
  const rule=rules[id];
  const zip=await JSZip.loadAsync(readFileSync(new URL('../public/articleTemplates/templates/'+id+'/original.docx',import.meta.url)));
  const xml=await zip.file('word/document.xml')!.async('string');
  for(const missing of [true,false]){
   const doc=new DOMParser().parseFromString(xml,'application/xml');
   const proto=Object.getPrototypeOf(doc.documentElement);
   if(!proto.remove)proto.remove=function(){if(this.parentNode)this.parentNode.removeChild(this);};
   const source={title:'Judul penelitian contoh',author:'Penulis',affiliation:'Universitas',abstractId:'Isi abstrak sumber.',keywordsId:'solidaritas sosial, pendidikan',abstractEn:missing?'':'Original English abstract.',keywordsEn:missing?'':'social solidarity, education'};
   const fields=recoveryAbstractExportFields('bilingual',source);
   f.replaceFront(doc,rule,fields,fields,[]);
   if(missing)f.clearMissingEnglishAbstract(doc,rule);
   const slots=[...Object.entries(rule.fields||{}).filter(([,s])=>f.sharedKeywordSlot(rule,s)).map(([idx])=>f.locateP(doc,idx)),...(rule.table||[]).filter((x:any[])=>f.sharedKeywordSlot(rule,x.at(-1))).map(([bi,ri,ci,pi]:any[])=>f.locateCellP(doc,bi,ri,ci,pi))];
   assert.equal(slots.length,1);
   assert.match(f.textOf(slots[0]),/Kata kunci: solidaritas sosial, pendidikan/);
   if(!missing)assert.match(f.textOf(slots[0]),/Keywords: social solidarity, education/);
   else assert.doesNotMatch(f.textOf(slots[0]),/Keywords:/);
  }
 }
 assert.equal(f.sharedKeywordSlot(rules.mubtadi,'keywordsEnLabel'),false);
 assert.equal(f.sharedKeywordSlot(rules.iqtishadia,'keywordsEn'),false);
});
