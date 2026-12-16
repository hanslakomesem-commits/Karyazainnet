import {recoveryCoverMode,verifyCoverExport} from './recovery-bridge.js?v=unified6';
import {buildCoverCDWord,CD_WORD_MIME} from './cover-cd-word.js?v=word-cd-1';
import {readPDF,readWord,readPhoto,withTimeout,setOCRProgress} from './document-reader.js?v=unified6';
import {resetOCR} from './ocr-fast.js?v=5.1.1';
import {generatePDF,checkAssets,setUserFonts,setArabicCoverFont} from './pdf-engine.js?v=front12-arabic-original-1';
import {canonicalUniversity} from './classifier.js?v=word-cd-1';
import {recommendUinMaduraCoverStyle} from './cover-auto-style.js?v=4.55';
import {readAbstractFromFile,isAbstractMetadata} from './abstract-reader.js?v=4.55';
import {chooseDummyBackText,DUMMY_PAGE} from './dummybook-layout.js?v=4.58';
import {setDummyArialFonts} from './font-arial-compatible.js?v=4.55';
import {DUMMY_SIZES} from './dummybook-layout.js?v=4.55';
import {IPS_SIZES} from './soft-ips-layout.js?v=4.58';

'use strict';
// V4.37: unggahan otomatis diproses + status yang tidak menggantung; semua input lokal tanpa API.
const $ = id => document.getElementById(id);
const FIELDS=['nama','nim','prodi','fakultas','universitas','kota','jenis_dokumen','bulan_tahun','bahasa'];
const REQUIRED=['judul',...FIELDS.filter(name=>!['fakultas','kota','bahasa'].includes(name))];
const COVER_TYPES=['polos','poloslogoatas','polosv11','polosv22','merah','maroon','custom','customlogo1','customlogo2','unira','uim','dummybook','softips','covercd','coverartikel','artikelpolosv1','coverbarabv1','coverbarabv2'];
const sizesForStyle=style=>['covercd','coverartikel'].includes(style)?[]:style==='dummybook'?DUMMY_SIZES:style==='softips'?IPS_SIZES:availableMM;
const validThickness=o=>['covercd','coverartikel'].includes(o?.style)||(sizesForStyle(o?.style).includes(Number(o?.thickness))&&o.thickness!==null);
const unsafeProduction=o=>false; // V4.43: 28 mm now safe with rebuilt outer trim marker; spine folds unchanged.
const isCustomLogoStyle=style=>style==='customlogo1'||style==='customlogo2';
const PROGRAM_STYLES=['uim','custom','customlogo1','customlogo2','merah','maroon'];
// Null means automatic. The empty string means the user deliberately hid the line.
function autoProgramForOrder(o){
 if(!o)return '';
 const uni=String(canonicalUniversity(o.data?.universitas||'')).trim().toLocaleUpperCase('id-ID');
 const isUIM=/^(?:UNIVERSITAS ISLAM MADURA|UIM)$/u.test(uni);
 return o.style==='uim'||o.style==='customlogo1'||(PROGRAM_STYLES.includes(o.style)&&isUIM)?'PROGRAM MAGISTER (S2)':'';
}
function refreshProgramJenjang(){
 const o=active(),row=$('programJenjangRow');if(!row)return;
 const show=!!o&&PROGRAM_STYLES.includes(o.style);
 row.classList.toggle('hidden',!show);
 if(!show)return;
 const value=o.data?.program_jenjang;
 const desired=value===null||value===undefined?autoProgramForOrder(o):String(value);
 if($('programJenjangInput').value!==desired)$('programJenjangInput').value=desired;
 $('programJenjangHint').textContent=value===null||value===undefined?
  (desired?'Otomatis: '+desired+'. Edit untuk mengganti; hapus untuk menyembunyikan.':'Default kosong untuk pola UIN. Isi jika ingin menambah jenjang.'):
  (desired?'Nilai manual untuk pesanan ini. Tekan Otomatis untuk mengembalikan aturan sesuai template.':'Baris Program/Jenjang sengaja dikosongkan dan tidak dicetak. Tekan Otomatis untuk menampilkannya lagi.');
}
let lastCustomLogo=null;
const cloneLogo=logo=>({...logo,previewUrl:URL.createObjectURL(new Blob([logo.bytes],{type:logo.mime}))});
function reuseCustomLogo(o){if(o&&!o.custom_logo&&!o.custom_logo_removed&&lastCustomLogo)o.custom_logo=cloneLogo(lastCustomLogo);}
const hasCustomLogo=o=>!isCustomLogoStyle(o?.style)||!!o?.custom_logo?.bytes?.byteLength;
const isPdf=f=>!!f&&(/\.pdf$/iu.test(f.name)||f.type==='application/pdf');
const isWord=f=>!!f&&/\.docx$/iu.test(f.name);
const isPhoto=f=>!!f&&(['image/jpeg','image/png','image/webp'].includes(f.type)||/\.(jpg|jpeg|png|webp)$/iu.test(f.name));
const isAccepted=f=>isPhoto(f)||isPdf(f)||isWord(f);
const MAX_ORDERS=40, MAX_IMAGE_SIZE=25*1024*1024, MAX_TOTAL_SIZE=200*1024*1024;
const SAMPLE={judul:'KEMASLAHATAN DALAM SISTEM BAGI HASIL NELAYAN DI DESA BRANTA PESISIR KECAMATAN TLANAKAN KABUPATEN PAMEKASAN',nama:'SERLI ISTIQLALIA WAHDANIYAH',nim:'22383032023',prodi:'EKONOMI SYARIAH',fakultas:'EKONOMI DAN BISNIS ISLAM',universitas:'UNIVERSITAS ISLAM NEGERI MADURA',kota:'',jenis_dokumen:'SKRIPSI',bulan_tahun:'AGUSTUS 2026',bahasa:'id',nama_garis_bawah:false,title_segments:[{text:'KEMASLAHATAN DALAM SISTEM BAGI HASIL NELAYAN DI DESA BRANTA PESISIR KECAMATAN TLANAKAN KABUPATEN PAMEKASAN',italic:false}]};
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let orders=[],nextId=1,activeId=null,availableMM=Array.from({length:23},(_,i)=>i+6);
let pdfURL=null,painting=false,ocrBatchRunning=false,zipRunning=false;
let autoReadTimer=null,autoReadPending=false;
let pendingName='COVER.pdf';
const downloadURLs={single:null,batch:null};
function releaseDownload(which){
 const area=$(which==='single'?'singleDownloadArea':'batchDownloadArea');
 const link=$(which==='single'?'singleDownloadLink':'batchDownloadLink');
 if(downloadURLs[which]){URL.revokeObjectURL(downloadURLs[which]);downloadURLs[which]=null;}
 link.removeAttribute('href');area.classList.add('hidden');
}
function offerDownload(blob,name,which){
 releaseDownload(which);
 const url=URL.createObjectURL(blob);downloadURLs[which]=url;
 const link=$(which==='single'?'singleDownloadLink':'batchDownloadLink');
 link.href=url;link.download=name;
 link.textContent=`↓ Download ${name}`;
 $(which==='single'?'singleDownloadArea':'batchDownloadArea').classList.remove('hidden');
 if(which==='batch')$('batchDownloadMessage').textContent=`Berkas ${name} sudah siap.`;
 return link;
}
function active(){return orders.find(o=>o.id===activeId)||null;}
function newData(){return {judul:'',title_segments:[],nama:'',nim:'',prodi:'',fakultas:'',universitas:'',kota:'',jenis_dokumen:'',bulan_tahun:'',bahasa:'auto',nama_garis_bawah:false,abstract_text:'',program_jenjang:null};}
function notice(message,type='info'){
 const n=$('notice');n.textContent=message;n.className='notice '+type;
 const near=$('batchFeedback');
 if(near && type==='error') {near.textContent=message;near.classList.remove('hidden');near.classList.add('error');}
 if(near && type==='success'){near.textContent='';near.classList.add('hidden');near.classList.remove('error');}
}
function step(n){document.querySelectorAll('.stepper span').forEach(e=>e.classList.toggle('active',Number(e.dataset.step)===n));}
function progress(msg){$('batchProgress').classList.remove('hidden');$('batchProgress').textContent=msg;}
function clearProgress(){$('batchProgress').classList.add('hidden');}
function errorMessage(error){if(error?.detail?.errors?.length)return error.detail.errors.join('; ');if(typeof error?.detail==='string')return error.detail;return error?.message||'Terjadi kesalahan.';}
async function jsonError(response){const payload=await response.json().catch(()=>({detail:{errors:[`HTTP ${response.status}`]}}));return new Error(errorMessage(payload));}
function btnBusy(button,busy,message='Memproses...'){
  if(busy){button.dataset.originalText ??=button.textContent;button.textContent=message;button.disabled=true;}
  else{button.textContent=button.dataset.originalText||button.textContent;button.disabled=false;}
}
function safeName(value){return String(value||'MAHASISWA').toLocaleUpperCase('id-ID').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,45)||'MAHASISWA';}
const isCoverCD=o=>o?.style==='covercd';
const isCoverArtikel=o=>o?.style==='coverartikel';
const isArtikelPolos=o=>o?.style==='artikelpolosv1';
const isNoSpine=o=>isCoverCD(o)||isCoverArtikel(o);
const coverDescriptor=o=>isArtikelPolos(o)?`ARTIKEL POLOS V1 217 mm · punggung kosong ${o.thickness} mm`:isCoverCD(o)?'COVER CD WORD 137 × 137 mm':isCoverArtikel(o)?'COVER ARTIKEL 475 × 320 mm (tanpa punggung)':`${String(o.style).toUpperCase()} ${o.thickness} mm`;
const coverFileName=o=>`${String(orderNumber(o)).padStart(2,'0')}_${safeName(o.data.nama)}_${o.style.toUpperCase()}${isNoSpine(o)?'':`_${o.thickness}MM`}.${isCoverCD(o)?'docx':'pdf'}`;

// Debounce agar banyak foto/PDF/DOCX yang dipilih bersama dibaca sebagai satu antrean.
function scheduleAutoRead(){
  if(autoReadTimer!==null)clearTimeout(autoReadTimer);
  autoReadTimer=setTimeout(()=>{
    autoReadTimer=null;
    if(ocrBatchRunning){autoReadPending=true;return;}
    void readAll({automatic:true});
  },150);
}
function processingHint(order){
  return isPdf(order?.file)?'PDF halaman 1':isWord(order?.file)?'Word DOCX cover':isPhoto(order?.file)?'Foto OCR lokal':'berkas';
}
function addOrders(files){
  const list=Array.from(files||[]);if(!list.length)return;
  releaseDownload('batch');
  let added=0,rejected=[];
  for(const file of list){
    if(orders.length>=MAX_ORDERS){rejected.push(`${file.name}: maksimal ${MAX_ORDERS} pesanan`);continue;}
    if(!isAccepted(file)){rejected.push(`${file.name}: format tidak didukung`);continue;}
    if(file.size>MAX_IMAGE_SIZE){rejected.push(`${file.name}: lebih dari 25 MB`);continue;}
    if(orders.reduce((n,o)=>n+(o.file?.size||0),0)+file.size>MAX_TOTAL_SIZE){rejected.push(`${file.name}: total unggahan melebihi 200 MB`);continue;}
    const order={id:nextId++,file,imageURL:isPhoto(file)?URL.createObjectURL(file):null,data:newData(),thickness:null,style:'polos',custom_color:'#1458A8',custom_logo:null,custom_logo_width_mm:58.5,status:'baru',verified:false,warnings:[],revision:0,pdfBlob:null};
    orders.push(order);added++;
    if(activeId===null)activeId=order.id;
  }
  if(added){selectOrder(activeId,false);step(1);}
  if(rejected.length)notice(`${added} berkas ditambahkan. ${rejected.length} tidak dimasukkan:\n${rejected.slice(0,5).join('\n')}`,'error');
  else notice(`${added} berkas diterima dan otomatis akan mulai dibaca. Tidak perlu menekan tombol Baca Semua.`,'success');
  renderOrders();
  if(added){
    progress(`Menyiapkan pembacaan otomatis ${orders.filter(o=>o.file&&o.status==='baru').length} berkas…`);
    scheduleAutoRead();
  }
}
function addManual(){
  releaseDownload('batch');
  if(orders.length>=MAX_ORDERS)return notice(`Maksimal ${MAX_ORDERS} pesanan.`,'error');
  const order={id:nextId++,file:null,imageURL:null,data:newData(),thickness:null,style:'polos',custom_color:'#1458A8',custom_logo:null,custom_logo_width_mm:58.5,status:'periksa',verified:false,warnings:[],revision:0,pdfBlob:null};
  orders.push(order);selectOrder(order.id);renderOrders();notice('Pesanan manual ditambahkan. Isi identitas, pilih ketebalan, lalu verifikasi.');
}
function orderNumber(order){return orders.indexOf(order)+1;}
function statusLabel(o){
  if(o.status==='membaca')return ['Sedang dibaca','waiting'];
  if(o.status==='gagal')return ['Pembacaan / ekspor gagal','error'];
  if(o.pdfBlob && o.verified)return [isCoverCD(o)?'Word berhasil':'PDF berhasil','ready'];
  if(o.verified)return ['Siap dibuat','ready'];
  if(o.status==='baru')return ['Belum dibaca','waiting'];
  return ['Perlu diperiksa','waiting'];
}
const copyCount=o=>Number.isInteger(o?.copies)&&o.copies>=1&&o.copies<=100?o.copies:1;
async function repeatCover(bytes,count){
 if(count===1)return bytes;
 const {PDFDocument}=globalThis.PDFLib;
 const source=await PDFDocument.load(bytes),out=await PDFDocument.create();
 for(let i=0;i<count;i++){const pages=await out.copyPages(source,source.getPageIndices());for(const page of pages)out.addPage(page);}
 return await out.save();
}
let comparisonToken=0,sourceTask=null,sourceDoc=null;
async function renderComparison(o){
 const token=++comparisonToken, host=$('compareSource'), link=$('compareOriginalLink');
 if(sourceTask){void sourceTask.destroy().catch(()=>{});sourceTask=null;sourceDoc=null;}
 host.replaceChildren();link.classList.add('hidden');link.removeAttribute('href');
 if(!o?.file){host.textContent='Tidak ada scan (pesanan manual).';return;}
 if(isPhoto(o.file)){
  const img=document.createElement('img');img.src=o.imageURL;img.alt='Scan asli '+o.file.name;host.append(img);return;
 }
 if(!isPdf(o.file)){host.textContent='Preview visual DOCX belum tersedia. Gunakan dokumen PDF atau foto untuk perbandingan visual.';return;}
 host.textContent='Memuat halaman pertama PDF asli...';
 try{
  globalThis.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const bytes=await o.file.arrayBuffer();if(token!==comparisonToken)return;
  const task=globalThis.pdfjsLib.getDocument({data:bytes});sourceTask=task;
  const doc=await task.promise;if(token!==comparisonToken)return;sourceDoc=doc;
  const page=await doc.getPage(1);if(token!==comparisonToken)return;
  const viewport=page.getViewport({scale:2.5}),canvas=document.createElement('canvas');
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
  if(token!==comparisonToken)return;host.replaceChildren(canvas);
 }catch(e){if(token===comparisonToken)host.textContent='Preview PDF asli gagal: '+String(e.message||e);}
}
const engineLabels={gemini:'Gemini 3.1 Flash-Lite (Oregon)',hybrid:'Hybrid Gemini + Lokal',local:'OCR Lokal',fallback:'OCR Lokal (disetujui)',source:'Ekstraksi PDF/Word asli',manual:'Input manual'};
function renderEngine(o){
 const el=$('ocrEngineResult');if(!el)return;
 const engine=o?.processingEngine||(!o?.file&&o?'manual':null);
 el.textContent=engine?'Mesin pembacaan: '+(engineLabels[engine]||'Belum terverifikasi'):'';
 el.style.color=engine==='gemini'?'#047857':engine==='hybrid'?'#0369a1':engine==='fallback'?'#92400e':'#334155';
 el.classList.toggle('hidden',!engine);
}
function renderOrders(){
  const target=$('ordersList');const oldScroll=target.scrollTop;target.replaceChildren();$('orderCount').textContent=`(${orders.length})`; $('totalCopies').textContent=String(orders.reduce((n,o)=>n+copyCount(o),0));
  if(!orders.length){const el=document.createElement('p');el.className='empty-orders';el.textContent='Belum ada pesanan. Pilih banyak foto dari galeri atau ambil foto menggunakan kamera.';target.append(el);return;}
  for(const o of orders){
    const row=document.createElement('div');row.className='order-row'+(activeId===o.id?' active':'');
    const open=document.createElement('button');open.type='button';open.className='order-open';open.title='Buka dan edit pesanan';
    const num=document.createElement('span');num.className='order-index';num.textContent=String(orderNumber(o)).padStart(2,'0');
    const desc=document.createElement('span');desc.className='order-description';
    const title=document.createElement('strong');title.textContent=o.data.nama?.trim()||o.file?.name||'PESANAN MANUAL';
    const [label,kind]=statusLabel(o);const sub=document.createElement('small');
    sub.className='order-badge '+kind;sub.textContent=`${label} · ${o.style.toUpperCase()} · ${o.data.nim||(o.style==='unira'?'NPM belum terbaca':'NIM belum terbaca')}`;
    desc.append(title,sub);if(o.processingEngine){const e=document.createElement('small');e.textContent=engineLabels[o.processingEngine]||'Mesin belum terverifikasi';e.style.color=o.processingEngine==='gemini'?'#047857':o.processingEngine==='hybrid'?'#0369a1':o.processingEngine==='fallback'?'#92400e':'#475569';e.style.whiteSpace='normal';desc.append(e);}open.append(num,desc);open.addEventListener('click',()=>selectOrder(o.id));
    const select=document.createElement('select');select.className='order-select';select.setAttribute('aria-label',`Ketebalan pesanan ${orderNumber(o)}`);
    const blank=document.createElement('option');blank.value='';blank.textContent='Pilih mm';select.append(blank);
    for(const mm of sizesForStyle(o.style)){const opt=document.createElement('option');opt.value=String(mm);opt.textContent=`${mm} mm`;select.append(opt);}
    if(isNoSpine(o)){select.disabled=true;select.innerHTML='<option value="">Tanpa punggung</option>';}
    else select.value=o.thickness===null?'':String(o.thickness);

    select.addEventListener('change',()=>setThickness(o.id,select.value?Number(select.value):null));
    const styleChoice=document.createElement('select');styleChoice.className='order-style';styleChoice.setAttribute('aria-label',`Jenis cover pesanan ${orderNumber(o)}`);
    for(const [v,label] of [['polos','Polos V1 (Lama, tanpa logo)'],['poloslogoatas','Polos V2 (217 mm, tanpa logo)'],['polosv11','Polos V1.1 (215 mm, tanpa logo)'],['polosv22','Polos V2.1 (215 mm, tanpa logo)'],['merah','Merah'],['maroon','Maroon #8B0000'],['custom','Custom Warna (lama)'],['customlogo1','Custom Logo V1 — UIM'],['customlogo2','Custom Logo V2 — UIN'],['unira','UNIRA'],['uim','UIM — Universitas Islam Madura'],['dummybook','Dummybook'],['softips','Soft Cover IPS'],['covercd','Cover CD'],['coverartikel','Cover Artikel (Tanpa Punggung)'],['artikelpolosv1','Artikel Polos V1 217 — punggung kosong'],['coverbarabv1','Cover B. Arab V1'],['coverbarabv2','Cover B. Arab V2']]){const opt=document.createElement('option');opt.value=v;opt.textContent=label;styleChoice.append(opt);}
    styleChoice.value=o.style;styleChoice.addEventListener('change',()=>setStyle(o.id,styleChoice.value));
    const remove=document.createElement('button');remove.type='button';remove.className='order-remove';remove.textContent='✕';remove.title=`Hapus pesanan ${orderNumber(o)}`;remove.addEventListener('click',()=>removeOrder(o.id));
    const copies=document.createElement('input');copies.type='number';copies.min='1';copies.max='100';copies.step='1';copies.placeholder='1';copies.className='order-copies';copies.title='Rangkap opsional; kosong = 1';copies.setAttribute('aria-label','Rangkap pesanan '+orderNumber(o));copies.value=o.copies??'';
    copies.addEventListener('change',()=>{if(copies.value!==''&&(!copies.validity.valid||!Number.isInteger(Number(copies.value)))){copies.value=o.copies??'';notice('Rangkap harus bilangan bulat 1–100, atau kosong.','error');return;}o.copies=copies.value===''?null:Number(copies.value);releaseDownload('batch');if(activeId===o.id){o.pdfBlob=null;clearPDFPreview();}else o.pdfBlob=null;renderOrders();});
    const copiesField=document.createElement('label');copiesField.className='order-copies-field';copiesField.append('Rangkap',copies);
    row.append(open,styleChoice,select,copiesField,remove);target.append(row);
  }
  target.scrollTop=oldScroll;
}
function renderThickness(){
  const target=$('thicknessOptions');target.replaceChildren();const a=active();
  if(isNoSpine(a)){const hint=document.createElement('p');hint.className='template-msg';hint.textContent=isCoverCD(a)?'Cover CD: ukuran tetap 137 × 137 mm. Tidak memerlukan ketebalan/punggung. Nama dan NIM di atas, logo kiri–kanan, judul di bawah.':'Cover Artikel: ukuran tetap 475 × 320 mm. Tidak memakai punggung atau lipatan. Sampul depan di kanan, sisi kiri putih kosong. Dua garis tanda pendek di atas dan dua di bawah tetap dicetak sesuai contoh.';target.append(hint);}
  for(const mm of sizesForStyle(a?.style)){
    const btn=document.createElement('button');btn.type='button';btn.className='size-button'+(a?.thickness===mm?' selected':'');
    btn.innerHTML=`<b>${mm}</b><span>mm</span><small>${mm===28&&['merah','maroon','custom','customlogo2'].includes(a?.style)?'Penanda luar menyesuaikan':'Tersedia'}</small>`;
    btn.disabled=!a;btn.addEventListener('click',()=>setThickness(a.id,mm));target.append(btn);
  }
  $('selectedSize').textContent=isArtikelPolos(a)?`ARTIKEL POLOS V1 · ${a.thickness??10} mm kosong`:isCoverCD(a)?'COVER CD · 137 × 137 mm':isCoverArtikel(a)?'COVER ARTIKEL · 475 × 320 mm':a?.thickness ? `${String(a.style||'polos').toUpperCase()} · ${a.thickness} mm` : 'Belum dipilih';
}
function renderPhoto(order){
  const im=$('imagePreview');const empty=$('emptyPreview');
  if(order?.imageURL){im.src=order.imageURL;im.classList.remove('hidden');empty.classList.add('hidden');}
  else if(order?.file){im.removeAttribute('src');im.classList.add('hidden');empty.classList.remove('hidden');empty.querySelector('h3').textContent=(isPdf(order.file)?'📄 PDF':'📝 WORD')+' — '+order.file.name;}
  else{im.removeAttribute('src');im.classList.add('hidden');empty.classList.remove('hidden');empty.querySelector('h3').textContent='Klik pilih foto, atau gunakan tombol PDF/Word di bawah';}
}
function paintData(obj){
  painting=true;
  for(const key of FIELDS){document.querySelector(`[name="${key}"]`).value=String(obj?.[key]??'');}
  $('nameUnderline').checked=obj?.nama_garis_bawah===true||obj?.nama_garis_bawah==='true';
  const editor=$('titleEditor');const segments=obj?.title_segments||obj?.titleSegments;
  if(Array.isArray(segments)&&segments.length&&segments.map(s=>s.text||'').join('')===(obj?.judul||'')){
    editor.innerHTML=segments.map(s=>`${s.italic?'<em>':''}${escapeHTML(s.text||'').replace(/\r\n?|\n/g,'<br>')}${s.italic?'</em>':''}`).join('');
  } else editor.textContent=obj?.judul||'';
  $('abstractText').value=String(obj?.abstract_text||'');
  painting=false;
}
function extractSegments(){
  const segments=[];
  function push(text,italic){if(!text)return;if(segments.at(-1)?.italic===italic)segments.at(-1).text+=text;else segments.push({text,italic});}
  function walk(node,italic){
    if(node.nodeType===3){push(node.nodeValue||'',italic);return;}
    if(node.nodeType!==1)return;
    const tag=node.tagName.toLowerCase();const useItalic=italic||tag==='em'||tag==='i'||node.style?.fontStyle==='italic';
    if(tag==='br'){push('\n',italic);return;}
    if(['div','p'].includes(tag)&&segments.length&&!segments.at(-1).text.endsWith('\n'))push('\n',italic);
    for(const child of node.childNodes)walk(child,useItalic);
  }
  for(const node of $('titleEditor').childNodes)walk(node,false);
  if(segments.length)segments[0].text=segments[0].text.replace(/^\s+/gu,'');
  if(segments.length)segments.at(-1).text=segments.at(-1).text.replace(/\s+$/gu,'');
  return segments.filter(s=>s.text);
}
function currentData(){
  const title_segments=extractSegments();const result={judul:title_segments.map(s=>s.text).join(''),title_segments};
  for(const field of FIELDS)result[field]=document.querySelector(`[name="${field}"]`).value.trim();
  result.nama_garis_bawah=$('nameUnderline').checked;
  result.abstract_text=$('abstractText').value.trim();
  result.program_jenjang=active()?.data?.program_jenjang??null;
  result.universitas=canonicalUniversity(result.universitas);
  result.tahun=(result.bulan_tahun.match(/\b\d{4}\b/u)||[])[0]||'';return result;
}
function clearPDFPreview(){
  if(pdfURL){URL.revokeObjectURL(pdfURL);pdfURL=null;}
  $('pdfPreview').removeAttribute('src');$('pdfPreview').classList.add('hidden');$('previewEmpty').classList.remove('hidden');$('previewEmpty').querySelector('strong').textContent='Pratinjau akan muncul di sini';$('previewEmpty').querySelector('p').textContent='Isi data, pilih jenis cover, lalu buat berkas.';releaseDownload('single');
}
function updatePDFPreview(o){
  clearPDFPreview();if(!o?.pdfBlob)return;
  if(isCoverCD(o)){$('previewEmpty').querySelector('strong').textContent='Cover CD Word siap';$('previewEmpty').querySelector('p').textContent='Unduh dan buka di Microsoft Word untuk melihat tata letak asli, mengedit dan mencetak. Tidak dikonversi ke PDF.';}else{pdfURL=URL.createObjectURL(o.pdfBlob);$('pdfPreview').src=pdfURL+'#view=FitH';$('pdfPreview').classList.remove('hidden');$('previewEmpty').classList.add('hidden');}
  offerDownload(o.pdfBlob,coverFileName(o),'single');
  pendingName=coverFileName(o);
}
function showWarnings(o){renderEngine(o);const w=$('ocrWarnings');const alternate=o?.data?.arabic_alternative||{};const extra=Object.entries(alternate).map(([field,value])=>'Pembanding '+field+': '+value);const msgs=[...(o?.warnings||[]),...extra];w.textContent=msgs.length?'Perlu diperiksa: '+msgs.join('\n'):'';w.style.whiteSpace='pre-wrap';w.classList.toggle('hidden',!msgs.length);}
function selectOrder(id,paint=true){
  const o=orders.find(e=>e.id===id);if(!o){activeId=null;renderEngine(null);paintData(newData());renderPhoto(null);void renderComparison(null);clearPDFPreview();renderOrders();renderThickness();renderCoverStyle();$('activeOrderHeader').textContent='Belum ada pesanan';return;}
  activeId=o.id;
  if(paint)paintData(o.data); else paintData(o.data);
  renderPhoto(o);void renderComparison(o);renderOrders();renderThickness();renderCoverStyle();showWarnings(o);updatePDFPreview(o);
  $('activeOrderHeader').textContent=`Pesanan ${String(orderNumber(o)).padStart(2,'0')} · ${o.file?.name||'Input manual'}`;
  $('approveOrder').textContent=o.verified?'✓ Sudah diperiksa (klik untuk ulang)':'✓ Tandai data sudah diperiksa';
}
function invalidateOrder(o){$('spineFontResult').textContent='Data diubah; buat PDF lagi untuk memeriksa ukuran font punggung.';releaseDownload('batch');o.pdfBlob=null;o.verified=false;if(o.status!=='membaca')o.status=(o.file&&!o.data.judul?'baru':'periksa');}
function markDirty(){
  if(painting)return;const o=active();if(!o)return;
  o.data=currentData();const coverChanged=applyUinCoverRecommendation(o);o.revision++;invalidateOrder(o);clearPDFPreview();
  if(coverChanged){renderCoverStyle();renderThickness();}
  else renderUinCoverAutoHint(o);
  $('approveOrder').textContent='✓ Tandai data sudah diperiksa';renderOrders();updateDummyParagraphPreview();refreshProgramJenjang();
}
function updateDummyParagraphPreview(){
 const el=$('dummyParagraphPreview');if(!el)return;
 const o=active();if(!o||o.style!=='dummybook'){el.textContent='';return;}
 const paragraphs=String(o.data.abstract_text||'').split(/\n\s*\n/u).map(x=>x.replace(/\s+/gu,' ').trim()).filter(Boolean).filter(p=>!isAbstractMetadata(p));
 if(!paragraphs.length){el.textContent='Belum ada PARAGRAF ISI ABSTRAK yang valid. Informasi nama, NIM, judul, dan pembimbing tidak boleh digunakan sebagai isi belakang.';return;}
 try{
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d');
  // Approximate preview only. Actual PDF rechecks with embedded font metrics.
  const fit=chooseDummyBackText(paragraphs,(txt,size)=>{context.font=`${size}px Arial, sans-serif`;return context.measureText(txt).width;});
  el.textContent=`PRATINJAU ${fit.paragraphCount} PARAGRAF TERAKHIR (hasil PDF dihitung ulang dengan font yang ditanam):\n\n${fit.paragraphs.join('\n\n')}`;
 }catch(e){el.textContent='Paragraf akhir belum muat atau pemisahan meragukan: '+(e.message||e);}
}
/** Pilihan otomatis hanya berlaku UIN Madura, per pesanan, jika belum diubah manual. */
function applyUinCoverRecommendation(order){
  if(!order || order.manualCoverStyle===true)return false;
  const recommendation=/[\u0600-\u06ff]/u.test(order.data?.judul||'')?{style:'coverbarabv1'}:recommendUinMaduraCoverStyle(order.data);
  if(!recommendation?.style || order.style===recommendation.style)return false;
  order.style=recommendation.style;
  if(order.thickness!==null&&!validThickness(order))order.thickness=null;
  order.verified=false;
  order.pdfBlob=null;
  return true;
}

/** Status kecil di bawah pilihan cover, dengan tombol kembali ke otomatis. */
function renderUinCoverAutoHint(order){
  const list=$('coverStyleOptions');if(!list)return;
  let area=$('autoUinCoverArea');
  if(!area){
    area=document.createElement('div');area.id='autoUinCoverArea';
    area.className='template-msg';area.style.marginTop='12px';
    area.style.display='flex';area.style.alignItems='center';area.style.gap='12px';area.style.flexWrap='wrap';
    const message=document.createElement('span');message.id='autoUinCoverMessage';message.style.flex='1';
    const reset=document.createElement('button');reset.id='autoUinCoverReset';reset.type='button';reset.className='btn btn-outline';
    reset.textContent='Aktifkan otomatis';
    reset.addEventListener('click',()=>{
      const current=active();if(!current)return;
      current.manualCoverStyle=false;
      if(applyUinCoverRecommendation(current)){
        invalidateOrder(current);clearPDFPreview();
      }
      renderCoverStyle();renderThickness();renderOrders();
      const selected=recommendUinMaduraCoverStyle(current.data);
      notice(selected?.style?selected.reason:(selected?.reason||'Kampus ini tidak memiliki aturan otomatis khusus. Pilih jenis cover secara manual.'),'info');
    });
    area.append(message,reset);list.insertAdjacentElement('afterend',area);
  }
  const message=$('autoUinCoverMessage'),reset=$('autoUinCoverReset');
  if(!order){area.classList.add('hidden');return;}
  area.classList.remove('hidden');
  const selected=recommendUinMaduraCoverStyle(order.data);
  const manual=order.manualCoverStyle===true;
  reset.classList.toggle('hidden',!manual);
  message.textContent=manual
    ? 'Pilihan manual aktif. Deteksi otomatis tidak akan mengganti jenis cover pesanan ini.'
    : selected?.reason||'Aturan otomatis ini hanya berlaku untuk Universitas Islam Negeri Madura. Kampus lain mengikuti pilihan cover biasa.';
}

function renderCoverStyle(){
 const o=active();
 const arab=['coverbarabv1','coverbarabv2'].includes(o?.style);
 $('arabicFontPanel').classList.toggle('hidden',!arab);
 for(const el of document.querySelectorAll('#titleEditor,#dataForm input[type=text],#dataForm input:not([type])'))el.dir=arab?'rtl':'auto';
 renderUinCoverAutoHint(o);
 refreshProgramJenjang();
 document.querySelectorAll('[data-cover-style]').forEach(b=>{b.classList.toggle('selected',b.dataset.coverStyle===(o?.style||'polos'));b.disabled=!o;});
 $('studentIdLabel').innerHTML=o?.style==='unira'?'NPM <i>*</i>':'NIM <i>*</i>';
 const optionalCD=isCoverCD(o);
 $('generateButton').textContent=optionalCD?'◫ Buat Cover CD Word':'◫ Buat & Lihat PDF';
 $('downloadButton').textContent=optionalCD?'↓ Buat & Download Word':'↓ Buat & Download PDF';
 document.querySelectorAll('[name="universitas"],[name="jenis_dokumen"],[name="prodi"],[name="bulan_tahun"]').forEach(e=>{e.required=!optionalCD;});
 const facultyInput=document.querySelector('[name="fakultas"]');if(facultyInput)facultyInput.required=false;const cityInput=document.querySelector('[name="kota"]');if(cityInput)cityInput.required=false;
 const cdHint=$('cdCoverHint');if(cdHint)cdHint.classList.toggle('hidden',!optionalCD);
 const articleHint=$('articleCoverHint');if(articleHint)articleHint.classList.toggle('hidden',!isCoverArtikel(o));
 const documentTypeInput=document.querySelector('[name="jenis_dokumen"]');if(documentTypeInput)documentTypeInput.readOnly=isCoverArtikel(o)||isArtikelPolos(o);
 const flatHint=$('artikelPolosHint');if(flatHint)flatHint.classList.toggle('hidden',!isArtikelPolos(o));
 $('dummyAbstractPanel').classList.toggle('hidden',o?.style!=='dummybook');
 $('dummyAbstractStatus').textContent=o?.abstractStatus||'Tempel abstrak asli; pisahkan antarparagraf dengan satu baris kosong. Otomatis: 2 paragraf terakhir, atau 1/3 jika perlu.';
 updateDummyParagraphPreview();
 const show=['custom','customlogo1','customlogo2'].includes(o?.style);
 $('customColorRow').classList.toggle('hidden',!show);
 $('customTextColorRow').classList.toggle('hidden',!show);
 $('customTextColorPicker').value=o?.custom_text_color||'#000000';$('customTextColorCode').textContent=o?.custom_text_color||'#000000';
 $('customColorPicker').value=o?.custom_color||'#1458A8';$('customColorCode').textContent=o?.custom_color||'#1458A8';
 const logoMode=isCustomLogoStyle(o?.style);
 $('customLogoPanel').classList.toggle('hidden',!logoMode);
 $('customLogoHeading').textContent=o?.style==='customlogo1'?'Custom Logo V1 — titik logo UIM (setelah nama)':'Custom Logo V2 — titik logo UIN Maroon (sebelum nama)';
 $('customLogoInfo').textContent=logoMode?`Titik pusat mengikuti PDF ${o.style==='customlogo1'?'UIM':'UIN Maroon'} dan tidak bergeser saat lebar logo diubah. Tinggi mengikuti rasio asli. Jika logo menimpa teks, PDF diblokir. Gunakan PNG transparan bila ada.`:'';
 $('customLogoWidth').value=Number(o?.custom_logo_width_mm??(o?.style==='customlogo2'?75.3:58.5));
 const preview=$('customLogoPreview');
 if(logoMode&&o?.custom_logo?.previewUrl){preview.src=o.custom_logo.previewUrl;preview.classList.remove('hidden');}
 else{preview.removeAttribute('src');preview.classList.add('hidden');}
 $('customLogoStatus').textContent=o?.custom_logo?.name?`Logo pesanan ini: ${o.custom_logo.name}`:'Belum ada logo. Upload PNG/JPG/WebP dahulu.';
 $('customLogoRemove').disabled=!o?.custom_logo;
}
function setStyle(id,style){
 const o=orders.find(x=>x.id===id);if(!o||!COVER_TYPES.includes(style))return;
 if(o.id===activeId)o.data=currentData();
 o.manualCoverStyle=true; // Pilihan operator lebih tinggi prioritasnya daripada hasil OCR.
  const previous=o.style;o.style=style;
 if(['coverbarabv1','coverbarabv2'].includes(style)){o.data.bahasa='ar';if(o.id===activeId)document.querySelector('[name="bahasa"]').value='ar';}
 if(style==='artikelpolosv1'&&!validThickness(o))o.thickness=10;
 if(style==='coverartikel'||style==='artikelpolosv1'){
  o.data.jenis_dokumen='ARTIKEL';
  if(o.id===activeId)document.querySelector('[name="jenis_dokumen"]').value='ARTIKEL';
 }
 if(isCustomLogoStyle(style))reuseCustomLogo(o);
 if(isCustomLogoStyle(style)&&previous!==style)o.custom_logo_width_mm=style==='customlogo1'?58.5:75.3;
 if(isCustomLogoStyle(style)&&!['custom','customlogo1','customlogo2'].includes(previous)&&o.custom_color==='#1458A8')o.custom_color='#8B0000';
 invalidateOrder(o);
 let reset=false;
 if(isNoSpine(o) && o.thickness!==null){o.thickness=null;reset=true;}
 if(!isNoSpine(o)&&o.thickness!==null&&!validThickness(o)){o.thickness=null;reset=true;}
 if(o.id===activeId){renderCoverStyle();renderThickness();clearPDFPreview();}
 renderOrders();
 notice(`Pesanan ${orderNumber(o)}: cover ${style.toUpperCase()} (${style==='dummybook'?'spread 420 × 297':style==='softips'?'330 × 210':style==='covercd'?'137 × 137':style==='coverartikel'?'475 × 320':['artikelpolosv1','polos','poloslogoatas','polosv11','polosv22'].includes(style)?'480 × 330':style==='unira'?'484 × 330':style==='uim'?'475 × 320':'475 × 320'} mm).`+(reset?' Ukuran punggung lama direset; pilih ukuran yang berlaku.':''),'info');
 if(style==='dummybook'&&!o.data.abstract_text && o.file&&(isPdf(o.file)||isWord(o.file)))void populateAbstract(o,o.file);
}
function setThickness(id,mm){
 const o=orders.find(x=>x.id===id);if(!o)return;

 if(mm!==null&&!sizesForStyle(o.style).includes(mm))return notice(`Ukuran punggung ${mm} mm tidak tersedia untuk ${o.style}.`,'error');
 o.thickness=mm;invalidateOrder(o);
 if(o.id===activeId){clearPDFPreview();renderThickness();$('approveOrder').textContent='✓ Tandai data sudah diperiksa';}
 renderOrders();step(3);
}
async function populateAbstract(order,file,{replace=false}={}){
 if(!file)return;
 const canReplace=replace && (!order.data.abstract_text?.trim()||confirm('Ganti seluruh isi abstrak yang sedang ada dengan hasil pembacaan file baru? Jika gagal, teks lama tetap dipertahankan.'));
 if(replace&&!canReplace)return;
 const rev=order.revision;
 order.abstractStatus='Sedang mencari paragraf ABSTRAK dari '+file.name+' ...';
 if(activeId===order.id)renderCoverStyle();
 try{
  const result=await withTimeout(readAbstractFromFile(file,{onProgress:s=>{
    if(activeId===order.id){$('dummyAbstractStatus').textContent=s;}
  }}),165000,'Pencarian abstrak lengkap');
  if(!orders.includes(order)||order.style!=='dummybook')return;
  if(order.revision!==rev || (!canReplace && order.data.abstract_text?.trim())){
   order.abstractStatus=`Abstrak ditemukan (${result.paragraphs.length} paragraf), tetapi edit manual dipertahankan. Gunakan tombol baca ulang untuk mencoba mengganti teks.`;
   if(activeId===order.id)renderCoverStyle();return;
  }
  order.data.abstract_text=result.paragraphs.join('\n\n');
  order.abstractStatus=`Ditemukan ${result.paragraphs.length} paragraf ISI ABSTRAK dari ${result.source}. Generator hanya memilih paragraf TERAKHIR. ${result.warnings?.join(' ')||''} Periksa kotak pratinjau akhir.`;
  invalidateOrder(order);
  if(activeId===order.id){paintData(order.data);renderCoverStyle();showWarnings(order);}
  notice(`Abstrak: ${result.paragraphs.length} paragraf isi ditemukan. Periksa PRATINJAU PARAGRAF TERAKHIR sebelum mencetak.`, 'success');
 }catch(e){
  order.abstractStatus='Tidak terbaca otomatis: '+(e?.message||e)+'. Tempel paragraf abstrak manual pada kotak teks.';
  if(activeId===order.id)renderCoverStyle();
 }
}
function removeOrder(id){
  const o=orders.find(x=>x.id===id);if(!o)return;
  if(!confirm(`Hapus pesanan ${String(orderNumber(o)).padStart(2,'0')} (${o.data.nama||o.file?.name||'manual'})?`))return;
  releaseDownload('batch');
  if(o.imageURL)URL.revokeObjectURL(o.imageURL);
 if(o.custom_logo?.previewUrl)URL.revokeObjectURL(o.custom_logo.previewUrl);
  if(activeId===o.id)releaseDownload('single');
  orders=orders.filter(x=>x.id!==id);
  if(activeId===id)selectOrder(orders[0]?.id||null);
  else renderOrders();
}
function validData(data,style='polos'){const fields=style==='covercd'?['judul','nama','nim']:[...REQUIRED,...(style==='dummybook'?['abstract_text']:[])];return fields.filter(f=>!String(data?.[f]??'').trim());}
// Ask for a fresh, per-file decision. No global engine selection is changed.
function requestLocalOcrConsent(order,error){
 const message='Gemini 3.1 Flash-Lite tidak dapat menyelesaikan pembacaan.\n\nBerkas: '+order.file.name+'\nAlasan: '+String(error?.message||error)+'\n\nLanjutkan menggunakan OCR Lokal?';
 const dialog=$('geminiFallbackDialog');
 if(!dialog||typeof dialog.showModal!=='function')return Promise.resolve(window.confirm(message));
 return new Promise(resolve=>{
  const detail=$('geminiFallbackDetail'),yes=$('geminiFallbackYes'),no=$('geminiFallbackNo');
  detail.textContent=message;
  dialog.returnValue='';
  const done=()=>{yes.removeEventListener('click',accept);no.removeEventListener('click',decline);dialog.removeEventListener('close',done);resolve(dialog.returnValue==='local');};
  const accept=()=>dialog.close('local'),decline=()=>dialog.close('cancel');
  yes.addEventListener('click',accept);no.addEventListener('click',decline);dialog.addEventListener('close',done,{once:true});
  try{dialog.showModal();no.focus();}catch(e){yes.removeEventListener('click',accept);no.removeEventListener('click',decline);dialog.removeEventListener('close',done);resolve(window.confirm(message));}
 });
}
async function ocrOne(order){
  if(!order.file){order.status='periksa';order.warnings=['Pesanan manual. Isi data pada editor.'];renderOrders();return false;}
  const revision=order.revision;let controller=new AbortController(),timer;order.status='membaca';order.warnings=[];order.processingEngine=null;if(activeId===order.id)renderEngine(order);renderOrders();
  try{
     // Foto/PDF scan: fallback lokal hanya dengan persetujuan eksplisit; DOCX/PDF teks tetap lokal.
    const kind=isPdf(order.file)?'PDF':isWord(order.file)?'Word':isPhoto(order.file)?'Foto':null;
    if(!kind)throw Error('Format berkas tidak didukung.');
    const method=kind==='PDF'?readPDF:kind==='Word'?readWord:readPhoto;
    const isLocal=$('ocrEngine')?.value!=='gemini';const timeout=kind==='Word'?70000:isLocal?($('ocrAccuracy')?.value==='detail'?320000:240000):250000;
    timer=setTimeout(()=>controller.abort(),timeout);
    const setStage=message=>{
      if (order.status!=='membaca') return;
      const label=`${orderNumber(order)}/${orders.length} · ${order.file.name} — ${message}`;
      progress(label);
    };
    setOCRProgress(setStage);
    const options={ detail:$('ocrAccuracy')?.value==='detail', preferGemini:!isLocal, lang:($('ocrEngine')?.value==='local-arab'||(isLocal&&['coverbarabv1','coverbarabv2'].includes(order.style)))?'ara':'ind+eng',signal:controller.signal, onProgress:setStage };
    let ocr;
    try{ocr=await withTimeout(method(order.file,options),timeout,`Pembacaan ${kind}`);}
    catch(error){
      if(isLocal||error?.code!=='GEMINI_COVER_CONSENT_REQUIRED')throw error;
      clearTimeout(timer);controller.abort();
      setStage('Gemini gagal — menunggu persetujuan penggunaan OCR Lokal...');
      const accepted=await requestLocalOcrConsent(order,error);
      if(!accepted)throw Error('OCR Lokal tidak disetujui. Berkas tetap tersedia; klik Baca Berkas Terpilih untuk mencoba Gemini kembali.');
      if(!orders.includes(order)||revision!==order.revision)throw Error('Pesanan berubah saat menunggu persetujuan. Baca ulang berkas jika diperlukan.');
      controller=new AbortController();
      const localTimeout=options.detail?320000:240000;
      timer=setTimeout(()=>controller.abort(),localTimeout);
      setStage('OCR Lokal disetujui — melanjutkan pembacaan...');
      ocr=await withTimeout(method(order.file,{...options,preferGemini:false,lang:['coverbarabv1','coverbarabv2'].includes(order.style)?'ara':'ind+eng',signal:controller.signal}),localTimeout,'Pembacaan OCR Lokal');
      ocr.processingEngine='fallback';
      ocr.warnings=[...(ocr.warnings||[]),'Gemini gagal; OCR Lokal digunakan atas persetujuan pengguna. Cocokkan hasil dengan foto.'];
    }
    if(revision!==order.revision){order.warnings=['Data berubah saat proses berlangsung; koreksi Anda dipertahankan.'];order.status='periksa';}
    else {order.processingEngine=ocr.processingEngine||null;order.data={...newData(),...ocr,universitas:canonicalUniversity(ocr.universitas),abstract_text:order.data.abstract_text||ocr.abstract_text||''};if(isArtikelPolos(order)){order.data.jenis_dokumen='ARTIKEL';if(!validThickness(order))order.thickness=10;}applyUinCoverRecommendation(order);order.warnings=Array.isArray(ocr.warnings)?ocr.warnings:[];order.status='periksa';order.verified=false;order.pdfBlob=null;}
    if(activeId===order.id){paintData(order.data);renderCoverStyle();renderThickness();showWarnings(order);clearPDFPreview();}
    renderOrders();
    if(!order.data?.judul && !order.data?.nama && !order.data?.nim){
      order.status='gagal';order.processingEngine=null;
      order.warnings=[...(order.warnings||[]),'Tidak ada identitas yang terbaca. Pastikan PDF/Word memiliki teks, atau coba OCR lokal untuk foto/scan. Anda tetap boleh mengisi formulir manual.'];
      if(activeId===order.id)showWarnings(order);
      renderOrders();
      return false;
    }
    return true;
  }catch(error){controller.abort();if(/melewati|timeout|waktu proses|dibatalkan/iu.test(String(error?.message||error)))await resetOCR();order.status='gagal';order.warnings=[String(error?.message||error)];if(activeId===order.id)showWarnings(order);renderOrders();return false;}finally{clearTimeout(timer);controller.abort();}
}
async function readSelected(){
  if(ocrBatchRunning)return notice('Antrean otomatis masih memproses berkas. Tunggu hingga selesai atau pilih berkas setelahnya.','info');
  const a=active();if(!a)return notice('Tambahkan foto terlebih dahulu.','error');
  if(!a.file)return notice('Pesanan ini manual; tidak ada foto untuk dianalisis.','error');
  const btn=$('ocrButton');btnBusy(btn,true,'Membaca...');
  try{const success=await ocrOne(a);notice(success?`Berkas pesanan ${orderNumber(a)} terbaca. Periksa data dan pilih ketebalan.`:`Pembacaan gagal: ${a.warnings.join('; ')}`,success?'success':'error');if(success)step(2);}finally{btnBusy(btn,false);clearProgress();}
}
async function readAll({automatic=false}={}){
  if(ocrBatchRunning){if(automatic)autoReadPending=true;return;}
  releaseDownload('batch');
  // Otomatis tidak mengulang file gagal tanpa henti. Tombol manual mengulang file gagal.
  const queue=orders.filter(o=>o.file && (automatic?o.status==='baru':['baru','gagal'].includes(o.status)));
  if(!queue.length){if(!automatic)notice('Tidak ada berkas baru atau gagal yang perlu dibaca.','info');return;}
  notice(`${queue.length} berkas sedang dibaca ${automatic?'otomatis':''}. Foto/PDF scan menggunakan mesin pilihan; jika Gemini gagal, OCR lokal memerlukan persetujuan. PDF teks dan Word tetap dibaca lokal.`, 'info');
  
  ocrBatchRunning=true;btnBusy($('ocrAllButton'),true,'Sedang baca...');
  let completed=0,success=0;
  progress(`Membaca berkas 0/${queue.length} ...`);
  // Serial di HP: DOCX/PDF lokal tidak membebani memori dan progres selalu bergerak.
  let cursor=0;
  async function worker(){
    while(cursor<queue.length){const o=queue[cursor++];if(await ocrOne(o))success++;
      completed++;progress(`Membaca berkas ${completed}/${queue.length} · berhasil ${success} · gagal ${completed-success}`);
    }
  }
  try{await worker();notice(`Pembacaan selesai: ${success}/${queue.length} berhasil. Periksa setiap nama/NIM/judul dan tentukan ukuran punggung masing-masing.`,success===queue.length?'success':'info');step(2);}
  catch(error){notice('Antrean terhenti: '+String(error?.message||error),'error');}
  finally{
    for(const o of queue){if(o.status==='membaca'){o.status='gagal';o.warnings=['Proses terhenti tanpa hasil; coba satu berkas kembali.'];}}
    renderOrders();ocrBatchRunning=false;btnBusy($('ocrAllButton'),false);clearProgress();
    // Bila pengguna menambah file saat antrean sebelumnya berjalan, baca berkas baru setelahnya.
    if(autoReadPending||orders.some(o=>o.file&&o.status==='baru')){autoReadPending=false;scheduleAutoRead();}
  }
}
function approveActive(){
  const a=active();if(!a)return notice('Pilih pesanan terlebih dahulu.','error');
  a.data=currentData();const missing=[...validData(a.data,a.style),...(!hasCustomLogo(a)?['logo custom']:[])];
  if(missing.length)return notice(`Pesanan ${orderNumber(a)} belum lengkap: ${missing.join(', ')}.`,'error');
  if(!validThickness(a))return notice(`Pilih ukuran punggung untuk pesanan ${orderNumber(a)} terlebih dahulu.`,'error');
  a.verified=true;a.status='disetujui';renderOrders();
  $('approveOrder').textContent='✓ Sudah diperiksa (klik untuk ulang)';
  notice(`Pesanan ${orderNumber(a)} ${a.data.nama} disetujui: ${coverDescriptor(a)}.`,'success');
}
async function makeSelectedPDF({downloadAfter=false}={}){
 const a=active();if(!a)return notice('Pilih pesanan terlebih dahulu.','error');
 a.data=currentData();const missing=[...validData(a.data,a.style),...(!hasCustomLogo(a)?['logo custom']:[])];
 if(missing.length)return notice(`Lengkapi: ${missing.join(', ')}.`,'error');
 if(!validThickness(a))return notice('Pilih ketebalan punggung untuk jenis cover ini terlebih dahulu.','error');
 const button=$('generateButton');btnBusy(button,true,isCoverCD(a)?'Membuat Word...':'Membuat PDF...');
 try{
  await verifyCoverExport();
  if(isCoverCD(a)){
   const result=await withTimeout(buildCoverCDWord(a.data,copyCount(a)),90000,'Pembuatan Cover CD Word');
   a.pdfBlob=new Blob([result.bytes],{type:CD_WORD_MIME});a.status=a.verified?'disetujui':'periksa';
   a.warnings=result.warnings||[];$('spineFontResult').textContent='Cover CD Word • 137 × 137 mm • '+copyCount(a)+' rangkap • dua logo asli';
   if(activeId===a.id){updatePDFPreview(a);showWarnings(a);}renderOrders();step(4);
   if(downloadAfter)await triggerDownload(a.pdfBlob,coverFileName(a));
   notice('Cover CD Word berhasil dibuat. Buka di Word untuk melihat atau mencetak.'+(result.warnings.length?'\n'+result.warnings.join('\n'):''),result.warnings.length?'info':'success');
   return;
  }
  const result=await withTimeout(generatePDF({...a.data,custom_text_color:a.custom_text_color||'#000000'},a.thickness,a.style,a.custom_color,isCustomLogoStyle(a.style)?{...a.custom_logo,widthMm:a.custom_logo_width_mm}:null),90000,'Pembuatan PDF lokal');
  a.pdfBlob=new Blob([await repeatCover(result.bytes,copyCount(a))],{type:'application/pdf'});
  $('spineFontResult').textContent=isArtikelPolos(a)?`Artikel Polos V1 · 480 × 330 mm · punggung ${a.thickness} mm kosong`:isCoverArtikel(a)?`Cover Artikel • 475 × 320 mm • tanpa punggung • judul ${result.details?.title_lines||'?'} baris • font ${result.details?.title_font_pt||'?'} pt`:isCoverCD(a)?`Hasil Cover CD 137 × 137 mm • Judul ${result.details?.title_lines||'?'} baris • font ${result.details?.title_font_pt||'?'} pt • 2 logo`:`Hasil aktual: ${a.style.toUpperCase()} ${a.thickness} mm • ${result.details?.spine_lines??'?'} baris • font punggung ${result.details?.spine_font_pt??'?'} pt`+(a.style==='dummybook'?` • ${result.details?.back_paragraph_count} paragraf abstrak • 1 halaman 420 × 297 mm`:``)+(['polos','polosv11'].includes(a.style)&&result.details?.spine_year_font_pt?` • font tahun punggung ${result.details.spine_year_font_pt} pt`:``);

  if(result.details?.logo_geometry){const g=result.details.logo_geometry;$('spineFontResult').textContent+=` • ukuran logo ${g.width_mm.toFixed(1)} × ${g.height_mm.toFixed(1)} mm (titik pusat tetap)`;}
  if(activeId===a.id)updatePDFPreview(a);renderOrders();step(4);
  if(downloadAfter)await triggerDownload(a.pdfBlob,coverFileName(a));
  notice(`PDF ${a.data.nama} — ${coverDescriptor(a)} berhasil. ${isArtikelPolos(a)?`Punggung ${a.thickness} mm tanpa tulisan; periksa garis dan cover depan.`:isCoverArtikel(a)?'Tanpa punggung: periksa judul, identitas kampus, serta dua tanda kecil di atas dan dua di bawah sebelum cetak.':isCoverCD(a)?'Periksa nama/NIM, dua logo, dan judul sebelum cetak.':`Judul punggung: ${result.details?.spine_lines||'?'} baris, font ${result.details?.spine_font_pt||'?'} pt. Periksa preview dan cetak uji.`}`+(result.warnings?.length?'\n'+result.warnings.join('\n'):''),result.warnings?.length?'info':'success');
 }catch(error){a.status='gagal';a.warnings=[String(error.message||error)];renderOrders();showWarnings(a);notice(`${isCoverCD(a)?'Word':'PDF'} gagal: ${error.message||error}`,'error');}
 finally{btnBusy(button,false);delete button.dataset.originalText;renderCoverStyle();}
}
/** Best effort auto-save; the persistent manual <a download> is the reliable fallback. */
async function triggerDownload(blob,name){
 await verifyCoverExport();
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.style.display='none';
 document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),120000);
}
async function makeOrderZIP(){
 if(zipRunning)return;
 // Never silently treat the green Download Batch button as an inert control.
 // Show actionable validation and explicit verification for every ready order.
 if(!orders.length)return notice('Tambahkan berkas atau pesanan manual terlebih dahulu.','error');
 const incomplete=orders.filter(o=>validData(o.data,o.style).length || !hasCustomLogo(o) || !validThickness(o) || unsafeProduction(o));
 const eligible=orders.filter(o=>!incomplete.includes(o));
 if(incomplete.length){
  const details=incomplete.slice(0,4).map(o=>`Pesanan ${orderNumber(o)} (${o.data.nama||o.file?.name||'belum terbaca'}): ${[...validData(o.data,o.style),...(!hasCustomLogo(o)?['logo custom']:[]),...(!validThickness(o)?['pilih ketebalan']:[]),].join(', ')}`).join('\n');
  if(!eligible.length){
   notice(`Belum bisa ekspor batch: semua pesanan belum lengkap. Perbaiki:\n${details}${incomplete.length>4?'\n...':''}`,'error');
   selectOrder(incomplete[0].id);return;
  }
  if(!confirm(`${incomplete.length} pesanan masih belum lengkap dan akan dilewati. Ekspor ${eligible.length} pesanan yang siap saja?\n\nBelum siap:\n${details}`)){
   notice('Batch belum dimulai. Perbaiki pesanan yang belum lengkap, atau ulangi dan pilih lewati.','error');
   selectOrder(incomplete[0].id);return;
  }
 }
 const unchecked=eligible.filter(o=>!o.verified);
 if(unchecked.length){
  if(!confirm(`${unchecked.length} pesanan belum ditandai diperiksa. Apakah Anda sudah memeriksa judul, nama, NIM, universitas, jenis cover, dan ketebalan tiap pesanan, lalu SETUJU membuat berkas?`))return;
  for(const o of unchecked){o.verified=true;o.status='disetujui';}
  renderOrders();
 }
 let output=$('batchOutputMode').value;
 const hasWord=eligible.some(isCoverCD),hasPdf=eligible.some(o=>!isCoverCD(o));
 if(hasWord&&output==='combined')output=hasPdf?'both':'separate';
 if(hasWord&&!hasPdf)output='separate';
 if((output!=='combined'||hasWord)&&!globalThis.JSZip)return notice('JSZip belum termuat. Periksa koneksi pustaka CDN.','error');
 if(hasPdf&&!globalThis.PDFLib?.PDFDocument)return notice('pdf-lib belum termuat. Periksa CDN.','error');
 releaseDownload('batch');zipRunning=true;btnBusy($('batchJobsButton'),true,'Menyiapkan batch...');
 progress(`Mempersiapkan 0/${eligible.length} berkas.`);
 const archive=output==='combined'?null:new globalThis.JSZip(),generated=[],failures=[];
 try{
  for(let i=0;i<eligible.length;i++){
   const order=eligible[i],name=coverFileName(order);
   try{
    if(isCoverCD(order)){
     const result=await withTimeout(buildCoverCDWord(order.data,copyCount(order)),90000,`Word pesanan ${i+1}`);
     generated.push({bytes:result.bytes,name,kind:'word'});archive.file(name,result.bytes);
     order.warnings=result.warnings;order.status='disetujui';
    }else{
    const result=await withTimeout(generatePDF({...order.data,custom_text_color:order.custom_text_color||'#000000'},order.thickness,order.style,order.custom_color,isCustomLogoStyle(order.style)?{...order.custom_logo,widthMm:order.custom_logo_width_mm}:null),90000,`PDF pesanan ${i+1}`);
    const bytes=await repeatCover(result.bytes,copyCount(order));
    generated.push({bytes,name,kind:'pdf'});
    if(output!=='combined')archive.file(name,bytes);
    }
   }catch(error){failures.push(`${name} : ${error.message||error}`);order.status='gagal';order.warnings=[String(error.message||error)];}
   progress(`Memproses ${i+1}/${eligible.length} • berhasil ${generated.length} • gagal ${failures.length}`);renderOrders();
   await new Promise(r=>setTimeout(r,0));
  }
  if(!generated.length)throw Error('Tidak ada berkas yang berhasil. '+failures.join('; ').slice(0,500));
  const pdfs=generated.filter(item=>item.kind==='pdf');
  if(pdfs.length&&(output==='combined'||output==='both')){
   const joined=await globalThis.PDFLib.PDFDocument.create();
   for(const item of pdfs){const part=await globalThis.PDFLib.PDFDocument.load(item.bytes);const idx=Array.from({length:part.getPageCount()},(_,j)=>j);const pages=await joined.copyPages(part,idx);for(const page of pages)joined.addPage(page);}
   const combined=new Uint8Array(await joined.save());
   if(output==='combined'){const filename=`ZAINNET_GABUNG_${pdfs.length}_COVER.pdf`;const blob=new Blob([combined],{type:'application/pdf'});offerDownload(blob,filename,'batch');await triggerDownload(blob,filename);}
   else archive.file(`ZAINNET_GABUNG_${pdfs.length}_COVER.pdf`,combined);
  }
  if(output!=='combined'){
    archive.file('LAPORAN_BATCH.txt',`ZAIN.NET • ${generated.length} berkas berhasil (Cover CD Word; cover lain PDF); ${failures.length} gagal.\n`+failures.join('\n'));
    const bytes=await archive.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:5}});
    const filename=`ZAINNET_${generated.length}_COVER_${output.toUpperCase()}.zip`;offerDownload(bytes,filename,'batch');await triggerDownload(bytes,filename);
  }
  notice(`Selesai: ${generated.length} berkas berhasil dan ${failures.length} gagal.${failures.length?'\n'+failures.slice(0,4).join('\n'):''}`,failures.length?'info':'success');
 }catch(error){notice('Batch gagal: '+String(error.message||error),'error');}
 finally{zipRunning=false;btnBusy($('batchJobsButton'),false);clearProgress();}
}
// File intake
$('universalInput').addEventListener('change',event=>{addOrders(event.target.files);event.target.value='';});
$('cameraInput').addEventListener('change',event=>{addOrders(event.target.files);event.target.value='';});
$('cameraButton').addEventListener('click',()=>$('cameraInput').click());
$('manualButton').addEventListener('click',addManual);
$('dummyAbstractFile').addEventListener('change',e=>{const a=active();const f=e.target.files?.[0];if(a&&f&&a.style==='dummybook')void populateAbstract(a,f,{replace:true});e.target.value='';});
$('dummyReadAbstract').addEventListener('click',()=>{const a=active();if(a?.style==='dummybook'&&a.file&&(isPdf(a.file)||isWord(a.file)))void populateAbstract(a,a.file,{replace:true});else notice('Untuk ekstraksi otomatis, gunakan PDF atau DOCX berisi ABSTRAK. Foto perlu disalin manual.','info');});
for(const evt of ['dragenter','dragover'])$('dropzone').addEventListener(evt,event=>{event.preventDefault();$('dropzone').classList.add('dragover');});
for(const evt of ['dragleave','drop'])$('dropzone').addEventListener(evt,event=>{event.preventDefault();$('dropzone').classList.remove('dragover');if(evt==='drop')addOrders(event.dataTransfer.files);});
$('clearPhoto').addEventListener('click',()=>{const a=active();if(a)removeOrder(a.id);else notice('Tidak ada pesanan yang dipilih.');});
$('ocrButton').addEventListener('click',readSelected);$('ocrAllButton').addEventListener('click',()=>readAll({automatic:false}));
$('titleEditor').addEventListener('input',markDirty);
$('abstractText').addEventListener('input',()=>{markDirty();updateDummyParagraphPreview();});
$('titleEditor').addEventListener('paste',event=>{event.preventDefault();document.execCommand('insertText',false,(event.clipboardData||window.clipboardData).getData('text/plain'));});
// Program/Jenjang keeps a separate nullable field so erasing it does not auto-fill again.
$('programJenjangInput').addEventListener('input',event=>{const a=active();if(!a)return;a.data.program_jenjang=event.target.value;markDirty();});
$('programJenjangAuto').addEventListener('click',()=>{const a=active();if(!a)return;a.data.program_jenjang=null;markDirty();refreshProgramJenjang();});
document.querySelectorAll('#dataForm input:not(#programJenjangInput)').forEach(input=>input.addEventListener('input',markDirty));
$('nameUnderline').addEventListener('change',markDirty);
 document.querySelectorAll('#dataForm select').forEach(input=>input.addEventListener('change',markDirty));
document.querySelector('[name="universitas"]').addEventListener('blur',event=>{
 const value=canonicalUniversity(event.target.value);
 if(value!==event.target.value){event.target.value=value;markDirty();notice('Nama perguruan tinggi ditulis lengkap: '+value,'info');}
});
$('italicButton').addEventListener('mousedown',event=>event.preventDefault());
$('italicButton').addEventListener('click',()=>{
  const editor=$('titleEditor'),sel=window.getSelection();
  if(!sel||!sel.rangeCount||sel.isCollapsed||!editor.contains(sel.anchorNode))return notice('Blok kata di dalam judul terlebih dahulu.','error');
  document.execCommand('italic',false,null);markDirty();
});
$('clearFormatting').addEventListener('click',()=>{const text=extractSegments().map(s=>s.text).join('');$('titleEditor').textContent=text;markDirty();});
$('fillExample').addEventListener('click',()=>{
  if(!active())addManual();const a=active();a.data=JSON.parse(JSON.stringify(SAMPLE));a.verified=false;a.status='periksa';a.revision++;
  selectOrder(a.id);step(2);notice('Data Serli dimasukkan hanya untuk uji coba, bukan hasil OCR. Pilih ketebalan terlebih dahulu.');
});
$('resetForm').addEventListener('click',()=>{
  const a=active();if(!a)return;
  if(!confirm('Kosongkan data mahasiswa pada pesanan ini saja?'))return;
  a.data=newData();a.processingEngine=null;a.revision++;invalidateOrder(a);a.warnings=[];selectOrder(a.id);
});
document.querySelectorAll('[data-cover-style]').forEach(b=>b.addEventListener('click',()=>{const a=active();if(a)setStyle(a.id,b.dataset.coverStyle);}));
$('arabicFontInput').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{await setArabicCoverFont(f);notice('Font Arabic siap digunakan.','success');}catch(err){notice('Font Arab gagal: '+err.message,'error');}});
$('customColorPicker').addEventListener('input',e=>{const a=active();if(!a)return;a.custom_color=e.target.value.toUpperCase();invalidateOrder(a);renderCoverStyle();clearPDFPreview();renderOrders();});
$('customTextColorPicker').addEventListener('input',e=>{const a=active();if(!a)return;a.custom_text_color=e.target.value.toUpperCase();invalidateOrder(a);renderCoverStyle();clearPDFPreview();renderOrders();});
// V4.40: convert WebP locally to PNG; preserve alpha and never upload logo to a server.
async function decodeCustomLogoFile(file){
 if(!file||!(/\.(png|jpe?g|webp)$/i.test(file.name)||['image/png','image/jpeg','image/webp'].includes(file.type)))throw Error('Pilih logo PNG, JPG, JPEG, atau WebP.');
 if(file.size>8*1024*1024)throw Error('File logo maksimal 8 MB.');
 let mime=['image/png','image/jpeg','image/webp'].includes(file.type)?file.type:(/\.webp$/i.test(file.name)?'image/webp':/\.png$/i.test(file.name)?'image/png':'image/jpeg');
 let bytes=new Uint8Array(await file.arrayBuffer());
 if(mime==='image/webp'){
   if(typeof createImageBitmap!=='function')throw Error('Browser belum mendukung konversi WebP. Ubah logo ke PNG terlebih dahulu.');
   const bmp=await createImageBitmap(file);
   try{
    if(bmp.width>5000||bmp.height>5000)throw Error('Resolusi logo terlalu besar (maksimum 5000 piksel per sisi).');
    const c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;
    const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas gambar tidak tersedia.');
    ctx.drawImage(bmp,0,0);
    const out=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Konversi logo WebP gagal')),'image/png'));
    bytes=new Uint8Array(await out.arrayBuffer());mime='image/png';
   }finally{bmp.close?.();}
 }
 if(bytes.length>8*1024*1024)throw Error('Logo setelah konversi lebih dari 8 MB. Perkecil ukurannya.');
 if(!((mime==='image/png'&&bytes[0]===137&&bytes[1]===80)||(mime==='image/jpeg'&&bytes[0]===255&&bytes[1]===216)))throw Error('Isi gambar tidak cocok dengan format PNG/JPG.');
 return {bytes,mime,name:file.name,previewUrl:URL.createObjectURL(file)};
}
$('customLogoFile').addEventListener('change',async e=>{
 const a=active(),file=e.target.files?.[0];e.target.value='';if(!a||!file)return;
 try{
   const logo=await decodeCustomLogoFile(file);
   if(a.custom_logo?.previewUrl)URL.revokeObjectURL(a.custom_logo.previewUrl);
   a.custom_logo=logo;a.custom_logo_removed=false;lastCustomLogo={bytes:logo.bytes,mime:logo.mime,name:logo.name};invalidateOrder(a);
   for(const o of orders){if(o!==a&&isCustomLogoStyle(o.style)&&!o.custom_logo&&!o.custom_logo_removed){reuseCustomLogo(o);invalidateOrder(o);}}
   if(a.id===activeId){renderCoverStyle();clearPDFPreview();}
   renderOrders();notice(`Logo custom ${file.name} siap untuk pesanan ${orderNumber(a)}. Atur lebar logo sebelum membuat PDF.`,'success');
 }catch(err){notice('Gagal membaca logo: '+String(err.message||err),'error');}
});
$('customLogoWidth').addEventListener('change',e=>{
 const a=active();if(!a)return;
 const v=Number(e.target.value);
 if(!Number.isFinite(v)||v<10||v>100){notice('Lebar logo harus 10–100 mm.','error');renderCoverStyle();return;}
 a.custom_logo_width_mm=v;invalidateOrder(a);clearPDFPreview();renderCoverStyle();renderOrders();
});
$('customLogoRemove').addEventListener('click',()=>{
 const a=active();if(!a||!a.custom_logo)return;
 if(a.custom_logo.previewUrl)URL.revokeObjectURL(a.custom_logo.previewUrl);
 a.custom_logo=null;a.custom_logo_removed=true;invalidateOrder(a);clearPDFPreview();renderCoverStyle();renderOrders();
 notice('Logo pada pesanan ini dihapus. Logo pesanan lain tetap ada. Upload logo lain untuk pesanan ini.','info');
});
$('approveOrder').addEventListener('click',approveActive);
$('generateButton').addEventListener('click',()=>makeSelectedPDF());
$('batchJobsButton').addEventListener('click',makeOrderZIP);
$('downloadButton').addEventListener('click',async()=>{
  const a=active();if(!a)return notice('Unggah atau pilih pesanan terlebih dahulu.','error');
  if(!a.pdfBlob){makeSelectedPDF({downloadAfter:true});return;}
  try{await triggerDownload(a.pdfBlob,coverFileName(a));}catch(error){return notice(String(error.message||error),'error');}
  notice('Berkas telah disiapkan. Jika browser tidak langsung mengunduh, gunakan tombol hijau "Download" di bawah pratinjau.','success');
});
if(recoveryCoverMode){
 for(const id of ['singleDownloadLink','batchDownloadLink'])$(id).addEventListener('click',async event=>{
   event.preventDefault();
   const link=event.currentTarget,href=link.href,name=link.download;
   if(!href.startsWith('blob:'))return;
   try{await verifyCoverExport();const a=document.createElement('a');a.href=href;a.download=name;document.body.appendChild(a);a.click();a.remove();}
   catch(error){notice(String(error.message||error),'error');}
 });
}
async function loadStatus(){
 $('connection').textContent='GitHub Pages • Gemini 3.1 Flash-Lite • OCR lokal dengan persetujuan';
 $('serverDot').classList.add('online');
  notice('Foto dan PDF scan memakai Gemini 3.1 Flash-Lite secara default. Jika gagal, OCR Lokal hanya berjalan setelah disetujui. Word dan PDF teks tetap diekstrak lokal.','info');
 // JANGAN menunggu template saat memuat UI; tidak membuat tombol membaca macet.
 renderThickness();renderOrders();
 checkAssets().catch(error=>notice('Master PDF belum termuat: '+error.message+'. Upload seluruh folder assets saat deploy.','error'));
}
const fontBold=$('fontBoldInput'),fontItalic=$('fontItalicInput');
window.addEventListener('zainnet-font-status',event=>{if($('fontStatus'))$('fontStatus').textContent=String(event.detail||'Sedang memuat font Unicode…');});
async function updateFonts(){
 try{
 const [b,i]=await Promise.all([fontBold.files[0]?.arrayBuffer(),fontItalic.files[0]?.arrayBuffer()]);
 if(Boolean(b)!==Boolean(i)){$('fontStatus').textContent='Unggah kedua font Bold dan Bold Italic. Sementara itu font Unicode otomatis tetap digunakan.';setUserFonts(null,null);return;}
 setUserFonts(b?new Uint8Array(b):null,i?new Uint8Array(i):null);
 $('fontStatus').textContent=b?'Font kustom siap dipakai untuk PDF Unicode.':'Font Unicode Tinos otomatis akan diambil saat membuat PDF pertama; internet diperlukan jika belum tersimpan di cache browser.';
 }catch(error){$('fontStatus').textContent='Font gagal dibaca: '+error.message;}
}
fontBold.addEventListener('change',updateFonts);fontItalic.addEventListener('change',updateFonts);
const arialRegular=$('dummyArialRegularInput'),arialBold=$('dummyArialBoldInput');
async function updateDummyArial(){
 try{
  const [reg,bold]=await Promise.all([arialRegular.files[0]?.arrayBuffer(),arialBold.files[0]?.arrayBuffer()]);
  if(!!reg!==!!bold){$('dummyArialStatus').textContent='Unggah Arial Regular dan Arial Bold sekaligus; font otomatis tetap berlaku.';setDummyArialFonts(null,null);return;}
  setDummyArialFonts(reg?new Uint8Array(reg):null,bold?new Uint8Array(bold):null);
  $('dummyArialStatus').textContent=reg?'Arial asli dari komputer siap dipakai untuk Dummybook.':'Otomatis memakai Arimo (metrik kompatibel Arial); font Arial tidak ikut dibagikan.';
 }catch(e){$('dummyArialStatus').textContent='Gagal membaca font: '+(e.message||e);}
}
if(arialRegular&&arialBold){arialRegular.addEventListener('change',updateDummyArial);arialBold.addEventListener('change',updateDummyArial);}
paintData(newData());renderCoverStyle();loadStatus();
globalThis.__zainnetAppBooted=true;
