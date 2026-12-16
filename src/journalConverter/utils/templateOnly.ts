import JSZip from 'jszip';
import {database} from '../../storage/client';
import {findJournalMaster} from '../data/journalTemplatesCatalog';
import {applyJournalMasterToWord} from './journalTemplateService';
const NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const get=(el:Document|Element,k:string)=>Array.from(el.getElementsByTagNameNS(NS,k));
const text=(el:Element)=>get(el,'t').map(n=>n.textContent||'').join('');
const norm=(s:string)=>s.normalize('NFC').replace(/\s+/gu,'').trim();
const frontNorm=(s:string)=>norm(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu,'');
const intro=/^(?:(?:[A-H]|\d{1,2})[.)]\s*)?(?:PENDAHULUAN|INTRODUCTION|LATAR BELAKANG|BACKGROUND)\s*:?$/i;
const abstract=/^(ABSTRAK|ABSTRACT)\s*:?(?:\s+|$)/i;
const keywords=/^(KATA\s*KUNCI|KEYWORDS?)\s*:?\s*/i;
const heading=(s:string)=>s.trim().replace(/^(?:[A-H]|\d{1,2})[.)]\s*/i,'').replace(/:$/,'').toLowerCase();
export function equivalentArticleParagraph(source:string,output:string){
 if(norm(source)===norm(output))return true;
 const a=heading(source),b=heading(output);
 const groups=[['pendahuluan','introduction','latar belakang','background'],['metode','metode penelitian','metodologi penelitian','methods','methodology','research methods'],['hasil','hasil penelitian','hasil dan pembahasan','hasil penelitian dan pembahasan','results','results and discussion'],['pembahasan','discussion'],['kesimpulan','kesimpulan dan saran','conclusion','conclusions','penutup'],['daftar pustaka','daftar rujukan','references','bibliography'],['ucapan terima kasih','acknowledgments','acknowledgements']];
 return groups.some(g=>g.includes(a)&&g.includes(b));
}
function xml(raw:string){const d=new DOMParser().parseFromString(raw,'application/xml');if(d.getElementsByTagName('parsererror').length)throw Error('Struktur XML Word rusak.');return d;}
async function readPart(z:JSZip,name:string){const part=z.file(name);return part?xml(await part.async('string')):null;}
const rows=(el:Element)=>get(el,'tr').map(tr=>Array.from(tr.children).filter(tc=>tc.localName==='tc').map(tc=>norm(text(tc))));
function ordered<T>(before:T[],after:T[],eq:(a:T,b:T)=>boolean){let j=0;return before.every(x=>{while(j<after.length&&!eq(x,after[j]))j++;if(j===after.length)return false;j++;return true;});}
export async function requireTemplateOnlyAdmin(){
 const client=database();
 const {data,error}=await client.auth.getUser();
 if(error||!data.user)throw Error('Sesi admin tidak aktif. Masuk kembali.');
 if(data.user.app_metadata?.academic_role!=='admin')throw Error('Fitur ini hanya tersedia untuk admin.');
 const access=await client.rpc('academic_is_admin');
 if(access.error||access.data!==true)throw Error('Pakai Template Artikel Saja hanya tersedia untuk admin terverifikasi.');
 return data.user.id;
}
async function inspect(blob:Blob){
 const zip=await JSZip.loadAsync(await blob.arrayBuffer()),doc=await readPart(zip,'word/document.xml');
 if(!doc)throw Error('Dokumen Word tidak valid.');
 const body=get(doc,'body')[0];if(!body)throw Error('Isi artikel tidak ditemukan.');
 const children=Array.from(body.children);
 const start=children.findIndex((el,i)=>i>0&&el.localName==='p'&&intro.test(text(el).trim()));
 const main=start<0?[]:children.slice(start);
 const front=start<0?[]:children.slice(0,start);
 const frontLines=front.flatMap(el=>el.localName==='p'?[text(el)]:get(el,'p').map(text)).map(s=>s.trim()).filter(Boolean);
 const paragraphs=main.flatMap(el=>el.localName==='p'?[text(el)]:get(el,'p').map(text)).map(s=>s.trim()).filter(Boolean);
 const tables=main.flatMap(el=>el.localName==='tbl'?[rows(el)]:get(el,'tbl').map(rows));
 const notes:Record<string,string[]>={};
 for(const kind of ['footnote','endnote']){
  const part=await readPart(zip,'word/'+kind+'s.xml');
  const map=new Map(part?get(part,kind).map(el=>[el.getAttributeNS(NS,'id'),norm(text(el))]):[]);
  notes[kind]=get(doc,kind+'Reference').map(el=>{const id=el.getAttributeNS(NS,'id');if(!map.has(id))throw Error('Referensi '+kind+' tidak valid.');return map.get(id)!;});
 }
 const drawings=(els:Element[])=>els.reduce((n,el)=>n+get(el,'drawing').length+get(el,'pict').length+get(el,'object').length,0);
 return {doc,start,frontLines,paragraphs,tables,notes,drawings:drawings(main),frontDrawings:drawings(front)};
}
export function sourceMetadata(lines:string[]){
 const result:Record<string,string>={title:lines[0]||'',author:'',affiliation:'',email:'',abstractId:'',abstractEn:'',keywordsId:'',keywordsEn:''};
 let mode='';let front=true;const author:string[]=[],affiliation:string[]=[],emails:string[]=[];
 for(const line of lines.slice(1)){
  const a=abstract.exec(line),k=keywords.exec(line);
  if(a){front=false;mode=a[1].toUpperCase()==='ABSTRAK'?'abstractId':'abstractEn';result[mode]+=(result[mode]?' ':'')+line.slice(a[0].length).trim();continue;}
  if(k){front=false;mode=/^kata/i.test(k[1])?'keywordsId':'keywordsEn';result[mode]+=(result[mode]?' ':'')+line.slice(k[0].length).trim();continue;}
  if(mode){result[mode]+=(result[mode]?' ':'')+line;continue;}
  if(front){
   const email=line.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi);
   if(email){emails.push(...email);const remaining=line.replace(/(?:e-?mail|korespondensi|corresponding author)\s*:?/gi,'').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'').replace(/^[\s,;:]+|[\s,;:]+$/g,'');if(!remaining)continue;affiliation.push(remaining);}
   else if(/(?:program studi|prodi|fakultas|universitas|university|department|institut|sekolah tinggi|uin\b|iain\b|affiliation)/i.test(line))affiliation.push(line);
   else author.push(line);
  }
 }
 result.author=author.join(', ');result.affiliation=affiliation.join(', ');result.email=emails.join(', ');return result;
}
export async function formatExistingArticle(file:File,templateId:string,verifyAdmin:()=>Promise<string>=requireTemplateOnlyAdmin){
 const adminId=await verifyAdmin();
 const selected=findJournalMaster(templateId);
 if(!selected||!selected.hasMaster)throw Error('Pilih master jurnal yang tersedia.');
 if(!/\.docx$/i.test(file.name)||file.size<1||file.size>30*1024*1024)throw Error('Gunakan artikel Word DOCX maksimal 30 MB.');
 const source=await inspect(file);
 if(source.start<0||!source.paragraphs.length)throw Error('Heading Pendahuluan/Introduction belum ditemukan. Periksa struktur artikel asli.');
 if(source.frontDrawings)throw Error('Bagian awal artikel memiliki objek/gambar. Periksa naskah secara manual agar objek tidak hilang.');
 const metadata=sourceMetadata(source.frontLines);
 if(!metadata.title)throw Error('Judul artikel tidak ditemukan.');
 if(selected.abstractLanguage==='id-only'&&(metadata.abstractEn||metadata.keywordsEn)||selected.abstractLanguage==='en-only'&&(metadata.abstractId||metadata.keywordsId))throw Error('Bahasa abstrak sumber berbeda dengan ketentuan template. Pilih jurnal yang sesuai atau sesuaikan naskah sumber terlebih dahulu agar tidak ada abstrak yang terhapus.');
 const result=await applyJournalMasterToWord(file,templateId,{...metadata,templateOnly:'1',qcLink7:'1'});
 if(!result.templateApplied)throw Error('Master jurnal tidak terkonfirmasi.');
 const out=await inspect(result.blob);
 const allFront=frontNorm(get(out.doc,'body').map(text).join(' '));
 const missingFront=source.frontLines.filter(s=>{const content=s.replace(/^(?:ABSTRAK|ABSTRACT|KATA\s*KUNCI|KEYWORDS?|E-?MAIL|KORESPONDENSI)\s*:?\s*/i,'');const n=frontNorm(content);return !!n&&!allFront.includes(n);});
 if(missingFront.length)throw Error('Ada '+missingFront.length+' bagian identitas/abstrak yang belum terpetakan ke master. Hasil tidak dikeluarkan agar isi asli tidak hilang. Periksa struktur awal artikel.');
 if(out.start<0||!ordered(source.paragraphs,out.paragraphs,equivalentArticleParagraph))throw Error('Validasi isi gagal: paragraf atau daftar pustaka sumber berubah/hilang.');
 if(!ordered(source.tables,out.tables,(a,b)=>JSON.stringify(a)===JSON.stringify(b)))throw Error('Validasi isi gagal: tabel sumber berubah atau hilang.');
 if(out.drawings<source.drawings)throw Error('Validasi isi gagal: gambar/objek sumber berkurang.');
 for(const k of ['footnote','endnote'])if(!ordered(source.notes[k],out.notes[k],(a,b)=>a===b))throw Error('Validasi isi gagal: isi atau urutan catatan kaki/akhir berubah.');
 if(await verifyAdmin()!==adminId)throw Error('Akun admin berubah. Ulangi proses.');
 return {blob:result.blob,warnings:result.warnings,stats:{paragraphs:source.paragraphs.length,tables:source.tables.length,images:source.drawings,notes:source.notes.footnote.length+source.notes.endnote.length}};
}
