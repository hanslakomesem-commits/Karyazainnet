import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import JSZip from 'jszip';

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
