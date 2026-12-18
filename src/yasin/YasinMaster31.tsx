import React,{useEffect,useRef,useState} from 'react';
import {database} from '../storage/client';
import JSZip from 'jszip';
import {PDFDocument} from 'pdf-lib';
import {drawCoverPanels,layoutOpaqueYasinPDF,printLayout,type YasinDirection,type YasinOutput} from './printLayout';
function withDeadline<T>(promise:Promise<T>,ms:number,message:string):Promise<T>{
 return new Promise((resolve,reject)=>{const timer=window.setTimeout(()=>reject(Error(message)),ms);promise.then(v=>{clearTimeout(timer);resolve(v);},e=>{clearTimeout(timer);reject(e);});});
}
import {canvasFont,loadYasinFonts,missingFonts,hasOriginalShadow,memorialOptions} from './typography';
import {prepareYasinExport} from './exportAccess';
import {readCatalog} from './progressiveCatalog';

type Field={k:string;b:number[];size:number;color:number;font:string;t?:string;format?:string};
type Template={page:number;fields:Field[];photo:[number,number,number,number,string];photoPolygon?:number[][]};
type Manifest={version:string;width:number;height:number;templates:Template[]};
type Pack={manifest:Manifest;pdf?:Uint8Array;printZip?:JSZip;thumbs:(HTMLImageElement|undefined)[];serverAuthorized?:boolean;remoteRevision?:string};
type Values=Record<string,string>;
const field='w-full rounded-xl border border-slate-300 bg-white p-3 text-sm';
const defaults:Values={event:'Mengenang 1000 hari wafatnya',name:'',parent:'',birth:'',death:'',family:'',children:'',inlaws:'',address:''};
const labels:Values={event:'Keterangan acara',name:'Nama lengkap',parent:'Nama ayah',birth:'Tanggal lahir',death:'Tanggal wafat',family:'Nama keluarga',children:'Daftar anak (satu nama per baris)',inlaws:'Daftar menantu (satu nama per baris)',address:'Alamat (satu baris per bagian)'};
const originalWidth=230,originalHeight=155;
// Approximate inner contours sampled from the original supplied PDF, 20 rays per design.
export const frameRadii=["86776867769666585666","31022643225546896533","55555555566665555555","86766866769677686776","86776867769677686666","55555555566666555566","55555555566666555566","52255855335336595623","53354755446446585633","86676767768677786766","01241314011103030321","89889898878998989899","47567676574111342101","66667777777666666666","66667777777666666666","55555556666666665666","56666667666667777666","77777777888877766667","66667777777666666666","56675444687848088636","77777777777777888777","66666666777766666666","66666666767777776666","86776867779776686776","42134855346323453212","55555555566665555556","86776667769677686666","55555555566665555555","86766867769677676766","86766867769677676766","55555555566666555566"];
export function framePoints(index:number,box:number[]){const [x,y,x1,y1]=box;const radii=frameRadii[index];if(!radii||radii.length!==20)throw Error('Bingkai tidak tersedia');return Array.from({length:20},(_,j)=>{const r=.70+Number(radii[j])*.05,a=j*Math.PI/10;return [(x+x1)/2+(x1-x)/2*Math.cos(a)*r,(y+y1)/2+(y1-y)/2*Math.sin(a)*r];});}

async function img(blob:Blob){const u=URL.createObjectURL(blob);try{const i=new Image();i.src=u;await i.decode();return i;}finally{URL.revokeObjectURL(u);}}
function cache(mode:'readonly'|'readwrite',blob?:Blob):Promise<Blob|undefined>{
 return new Promise((resolve,reject)=>{const req=indexedDB.open('zain-yasin31',1);req.onupgradeneeded=()=>req.result.createObjectStore('master');req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result;const tx=db.transaction('master',mode),store=tx.objectStore('master'),r=blob?store.put(blob,'zip'):store.get('zip');tx.oncomplete=()=>{db.close();resolve(blob?undefined:r.result);};tx.onerror=()=>{db.close();reject(tx.error);};tx.onabort=()=>{db.close();reject(tx.error);};};});
}
export function genderText(s:string,female:boolean){return s.replace(/almarhum(?:ah)?/gi,x=>{const y=female?'almarhumah':'almarhum';return x===x.toUpperCase()?y.toUpperCase():x[0]===x[0].toUpperCase()?y[0].toUpperCase()+y.slice(1):y;});}
function validateManifest(m:Manifest,extra:boolean):Manifest{
 if(!(extra?['ZAINNET_YASIN_EXTRA_V1']:['ZAINNET_YASIN31_V1','ZAINNET_YASIN31_V2']).includes(m.version)||!Number.isFinite(m.width)||!Number.isFinite(m.height)||Math.abs(m.width-originalWidth*72/25.4)>1||Math.abs(m.height-originalHeight*72/25.4)>1||!Array.isArray(m.templates)||m.templates.length!==(extra?21:31))throw Error('Manifest desain tidak sesuai.');
 for(const [i,t] of m.templates.entries()){
  if(t.page!==i+(extra?32:1)||!Array.isArray(t.fields)||!Array.isArray(t.photo)||t.photo.length!==5||!t.photo.slice(0,4).every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=512)||t.photo[0]>=t.photo[2]||t.photo[1]>=t.photo[3]||!['ellipse','ornate','star'].includes(t.photo[4]))throw Error('Posisi foto/desain tidak valid: '+(i+1));
  if(extra&&(!Array.isArray(t.photoPolygon)||t.photoPolygon.length<3||t.photoPolygon.length>100||t.photoPolygon.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)||v<0||v>512))))throw Error('Kontur foto tidak valid.');
  if(t.fields.some(f=>!Array.isArray(f.b)||f.b.length!==4||!f.b.every(Number.isFinite)||f.b[0]<0||f.b[1]<0||f.b[2]>m.width+1||f.b[3]>m.height+1||f.b[2]<=f.b[0]||f.b[3]<=f.b[1]||!Number.isFinite(f.size)||f.size<=0||!Number.isInteger(f.color)||typeof f.font!=='string'))throw Error('Posisi teks tidak valid: '+(i+1));
 }
 return m;
}
async function parse(blob:Blob,extra=false):Promise<Pack>{
 if(blob.size>65*1024*1024)throw Error('ZIP melebihi 65 MB.');
 const z=await JSZip.loadAsync(blob);const mf=z.file('manifest.json'),pf=z.file('master.pdf');
 if(!mf)throw Error('ZIP harus berisi manifest.json.');
 const m=validateManifest(JSON.parse(await mf.async('string')),extra);
 let pdf:Uint8Array|undefined;
 const preRendered=extra||m.version==='ZAINNET_YASIN31_V2';
 if(preRendered){
  if(m.templates.some(t=>!z.file('print/'+String(t.page).padStart(2,'0')+'.jpg')))throw Error('Gambar cetak V2 belum lengkap.');
 }else{
  if(!pf)throw Error('Master PDF lama tidak tersedia.');
  pdf=await pf.async('uint8array');const doc=await PDFDocument.load(pdf);
  if(doc.getPageCount()!==31||doc.getPages().some(p=>Math.abs(p.getWidth()-m.width)>1||Math.abs(p.getHeight()-m.height)>1))throw Error('Ukuran atau jumlah halaman master tidak sesuai.');
 }
 const thumbs=await Promise.all(m.templates.map(async t=>{const f=z.file('thumbs/'+String(t.page).padStart(2,'0')+'.jpg');if(!f)throw Error('Pratinjau tidak lengkap');return img(new Blob([await f.async('arraybuffer')],{type:'image/jpeg'}));}));
 return {manifest:m,pdf,printZip:preRendered?z:undefined,thumbs};
}
function overlay(canvas:HTMLCanvasElement,pack:Pack,index:number,values:Values,female:boolean,photo:HTMLImageElement|null,zoom:number,dx:number,dy:number,w:number,h:number,background:boolean,fonts:ReadonlySet<string>){
 const {manifest:m}=pack,t=m.templates[index];canvas.width=w;canvas.height=h;const c=canvas.getContext('2d');if(!c)throw Error('Canvas tidak tersedia');
 const thumb=pack.thumbs[index];if(background&&thumb)c.drawImage(thumb,0,0,w,h);
 c.scale(w/m.width,h/m.height);
 if(photo){
  const points=t.photoPolygon?t.photoPolygon.map(([x,y])=>[x*m.width/512,y*m.height/512]):framePoints(index,t.photo.slice(0,4).map((v,j)=>Number(v)*(j%2?m.height:m.width)/512));
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),pw=Math.max(...xs)-x,ph=Math.max(...ys)-y;
  c.save();c.beginPath();points.forEach(([xx,yy],j)=>j?c.lineTo(xx,yy):c.moveTo(xx,yy));c.closePath();
  c.clip();const scale=Math.max(pw/photo.width,ph/photo.height)*zoom,iw=photo.width*scale,ih=photo.height*scale;
  c.drawImage(photo,x+(pw-iw)/2+dx*Math.max(0,iw-pw)/200,y+(ph-ih)/2+dy*Math.max(0,ih-ph)/200,iw,ih);c.restore();
 }
 const seen:Record<string,number>={};
 const honor=female?'Almarhumah':'Almarhum',relation=female?'Binti':'Bin';
 for(const f of t.fields){const n=seen[f.k]||0;seen[f.k]=n+1;let text='';
  switch(f.k){
   case 'prayer':text=genderText(f.t||'',female);break;
   case 'honor':case 'backHonor':text=honor;break;
   case 'backName':text=values.name;break;
   case 'event':text=values.event+(f.format==='withHonor'?' '+honor:'');break;
   case 'nameParent':text=[values.name,values.parent?relation+' '+values.parent:''].filter(Boolean).join(' ');break;
   case 'relation':text=values.parent?relation:'';break;
   case 'parentName':text=values.parent;break;
   case 'birthLabel':text=values.birth?'Lahir :':'';break;
   case 'deathLabel':text=values.death?'Wafat :':'';break;
   case 'birthValue':text=values.birth;break;
   case 'deathValue':text=values.death;break;
   case 'dates':text=[values.birth?'Lahir : '+values.birth:'',values.death?'Wafat : '+values.death:''].filter(Boolean).join(' / ');break;
   case 'parent':case 'backParent':text=values.parent?relation+' '+values.parent:'';break;
   case 'birth':text=values.birth?'Lahir : '+values.birth:'';break;
   case 'death':text=values.death?'Wafat : '+values.death:'';break;
   case 'children':case 'inlaws':case 'address':text=(values[f.k]||'').split(/\r?\n/)[n]||'';break;
   default:text=values[f.k]||'';
  }
  text=genderText(text,female);if(!text)continue;const [x,y,x1,y1]=f.b,center=(x+x1)/2;let size=Math.min(f.size,(y1-y)*.96);
  const font=(s:number)=>canvasFont(f.font,s,fonts);
  c.save();c.font=font(size);const max=x1-x;const measured=c.measureText(text).width;if(measured>max)size*=max/measured;c.font=font(size);
  c.fillStyle='#'+(f.color&0xffffff).toString(16).padStart(6,'0');c.textBaseline='alphabetic';c.textAlign=f.k==='children'?'left':f.k==='inlaws'?'right':'center';
  const metrics=c.measureText(text),ascent=metrics.actualBoundingBoxAscent,descent=metrics.actualBoundingBoxDescent;
  const baseline=Number.isFinite(ascent)&&Number.isFinite(descent)?(y+y1+ascent-descent)/2:(y+y1)/2+size*.30;
  if(hasOriginalShadow(t.page,f.k,f.color)){c.shadowColor='rgba(0,0,0,.82)';c.shadowBlur=Math.max(1,size*.09*w/m.width);c.shadowOffsetX=size*.045*w/m.width;c.shadowOffsetY=size*.07*h/m.height;}
  c.fillText(text,f.k==='children'?x:f.k==='inlaws'?x1:center,baseline);c.restore();
 }
}
function save(blob:Blob,name:string){const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);}
export default function YasinMaster31({recoveryDocumentOnly=false,onExportComplete,masterToken,assertLoadedMasterSession}:{recoveryDocumentOnly?:boolean;onExportComplete?:(name:string)=>Promise<void>;masterToken?:()=>Promise<string>;assertLoadedMasterSession?:()=>void}={}){
 const [pack,setPack]=useState<Pack|null>(null),[index,setIndex]=useState(0),[values,setValues]=useState<Values>(defaults),[female,setFemale]=useState(false),[photo,setPhoto]=useState<HTMLImageElement|null>(null),[zoom,setZoom]=useState(1),[dx,setDx]=useState(0),[dy,setDy]=useState(0),[width,setWidth]=useState(originalWidth),[height,setHeight]=useState(originalHeight),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[loading,setLoading]=useState(true);
 const canvas=useRef<HTMLCanvasElement>(null),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const [readyFile,setReadyFile]=useState<{url:string;name:string}|null>(null);
 useEffect(()=>()=>{if(readyFile)URL.revokeObjectURL(readyFile.url);},[readyFile]);
 const [direction,setDirection]=useState<YasinDirection>('terjemah');
 const [fonts,setFonts]=useState<Set<string>|null>(null);
 const [eventChoice,setEventChoice]=useState<string>('Mengenang 1000 hari wafatnya');
 useEffect(()=>{let active=true;const timer=window.setTimeout(()=>{if(active)setFonts(prev=>prev??new Set());},20000);void loadYasinFonts().then(f=>{if(active)setFonts(f);}).catch(()=>{if(active)setFonts(new Set());}).finally(()=>clearTimeout(timer));return()=>{active=false;clearTimeout(timer);};},[]);
 const [retry,setRetry]=useState(0);
 const [extra,setExtra]=useState(false);
 const [fullZip,setFullZip]=useState(false),[catalogError,setCatalogError]=useState('');
 const catalogCache=useRef(new Map<boolean,Pack>());
 const printCache=useRef<{key:string;image:HTMLImageElement}|null>(null);
 const endpoint='https://zainnet-api.onrender.com/api/yasin/master31';
 const authHeaders=(token:string)=>({Authorization:'Bearer '+token,'X-Zain-Auth-Provider':recoveryDocumentOnly?'neon':'supabase'});
 const getMasterToken=async()=>recoveryDocumentOnly?await tokenRef.current?.():(await database().auth.getSession()).data.session?.access_token;
 const tokenRef=useRef(masterToken);
 tokenRef.current=masterToken;
 useEffect(()=>{
  let active=true;const controller=new AbortController();
  setCatalogError('');setStatus('');setIndex(0);setReadyFile(null);
  const cached=!fullZip?catalogCache.current.get(extra):undefined;
  if(cached){
   try{assertLoadedMasterSession?.();setPack(cached);setLoading(false);return;}catch{catalogCache.current.clear();}
  }
  setLoading(true);setPack(null);
  const timer=window.setTimeout(()=>controller.abort(),180000);
  (async()=>{
   try{
    const token=await getMasterToken();
    if(!token)throw Error('Sesi admin belum tersedia.');
    const options={headers:authHeaders(token),cache:'no-store' as const,redirect:'error' as const,signal:controller.signal};
    const query=extra?'?collection=extra':'';
    if(!fullZip){
     const response=await fetch(endpoint+'/catalog'+query,options);
     if(!response.ok)throw Error('Katalog server belum tersedia ('+response.status+').');
     if(!response.headers.get('content-type')?.startsWith('application/x-ndjson'))throw Error('Katalog cepat belum tersedia.');
     let current:Pack|undefined;
     await readCatalog(response,async record=>{
      if(!active||controller.signal.aborted)throw Error('Pemuatan dihentikan.');
      if(record.type==='manifest'){
       if(current||typeof record.revision!=='string'||!/^[a-f0-9]{64}$/.test(record.revision))throw Error('Versi katalog tidak valid.');
       const manifest=validateManifest(record.manifest,extra);
       current={manifest,thumbs:Array.from({length:manifest.templates.length},()=>undefined),remoteRevision:record.revision,serverAuthorized:true};
       setPack(current);
      }else if(record.type==='thumb'){
       if(!current||typeof record.data!=='string')throw Error('Pratinjau tidak valid.');
       const i=record.page-(extra?32:1);
       if(!Number.isInteger(i)||i<0||i>=current.thumbs.length||current.thumbs[i])throw Error('Nomor pratinjau tidak valid.');
       const bytes=Uint8Array.from(atob(record.data),ch=>ch.charCodeAt(0));
       const image=await img(new Blob([bytes],{type:'image/jpeg'}));
       if(!active||controller.signal.aborted)throw Error('Pemuatan dihentikan.');
       const thumbs=[...current.thumbs];thumbs[i]=image;current={...current,thumbs};setPack(current);
      }else if(record.type==='done'){
       if(!current||current.thumbs.some(im=>!im))throw Error('Pratinjau belum lengkap.');
      }else throw Error('Katalog tidak valid.');
     });
     if(active&&current)catalogCache.current.set(extra,current);
    }else{
     const response=await fetch(endpoint+query,options);
     if(!response.ok)throw Error('Master server belum tersedia ('+response.status+').');
     const p=await parse(await response.blob(),extra);
     if(!active)return;
     setPack({...p,serverAuthorized:true});setIndex(0);
    }
   }catch(e){
    if(!active)return;
    if(fullZip&&!extra&&!recoveryDocumentOnly){
     try{const b=await cache('readonly');if(b){const p=await parse(b);if(active){setPack(p);setStatus('Menggunakan master cadangan perangkat.');}return;}}catch{}
    }
    setCatalogError('Pemuatan terhenti. Desain yang sudah tampil tetap dapat digunakan. Coba muat ulang atau gunakan ZIP cadangan.');
   }finally{window.clearTimeout(timer);if(active)setLoading(false);}
  })();
  return()=>{active=false;window.clearTimeout(timer);controller.abort();};
 },[recoveryDocumentOnly,retry,extra,fullZip]);
 useEffect(()=>{
  if(!pack?.thumbs[index]||!canvas.current||!fonts)return;
  const c=canvas.current,original=document.createElement('canvas');
  overlay(original,pack,index,values,female,photo,zoom,dx,dy,1000,674,true,fonts);
  c.width=original.width;c.height=original.height;
  const ctx=c.getContext('2d');if(ctx)drawCoverPanels(ctx,original,original.width,original.height,c.width,c.height,direction);
  original.width=1;original.height=1;
 },[pack?.manifest,pack?.thumbs[index],index,values,female,photo,zoom,dx,dy,fonts,direction]);
 async function load(file?:File){if(!file||busy)return;setBusy(true);try{const p=await parse(file,extra);setPack(p);setIndex(0);setCatalogError('');if(extra||recoveryDocumentOnly)setStatus('Master siap selama sesi cadangan.');else{try{await cache('readwrite',file);setStatus('Master 31 desain tersimpan di perangkat ini.');}catch{setStatus('Master siap, tetapi penyimpanan browser gagal; impor kembali bila diperlukan.');}}}catch(e){setStatus(String(e));}finally{setBusy(false);}}
 async function uploadPhoto(file?:File){if(!file||busy)return;if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20*1024*1024){setStatus('Pilih JPG, PNG atau WEBP maksimal 20 MB.');return;}setBusy(true);try{setPhoto(await img(file));setZoom(1);setDx(0);setDy(0);}catch{setStatus('Foto tidak dapat dibuka.');}finally{setBusy(false);}}
 const valid=Number.isFinite(width)&&Number.isFinite(height)&&width>=50&&width<=500&&height>=50&&height<=500;
 const sheet=printLayout(width,height);
 async function exportPDF(output:YasinOutput){if(!pack?.thumbs[index]||!fonts||busy||!valid||!values.name.trim()||overflow.length||!values.event.trim()||(output==='print4'&&!sheet))return;setBusy(true);setReadyFile(null);try{
  setStatus('Menyiapkan sesi cetak…');
   const assertMounted=()=>{if(!mounted.current)throw Error('Sesi modul telah ditutup.');};
   let remoteImage:HTMLImageElement|undefined,requestedToken:string|undefined;
   if(pack.remoteRevision){
    assertMounted();assertLoadedMasterSession?.();
    const page=pack.manifest.templates[index].page,key=pack.remoteRevision+':'+page;
    if(printCache.current?.key===key)remoteImage=printCache.current.image;
    else{
     setStatus('Mengambil satu master cetak 300 DPI…');
     requestedToken=await withDeadline(getMasterToken(),20000,'Verifikasi sesi terlalu lama. Coba unduh kembali.');
     if(!requestedToken)throw Error('Sesi admin belum tersedia.');
     const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),105000);
     try{
      const response=await fetch(endpoint+'/print/'+page+'?revision='+pack.remoteRevision,{headers:authHeaders(requestedToken),signal:controller.signal,cache:'no-store',redirect:'error'});
      if(!response.ok||!response.headers.get('content-type')?.startsWith('image/jpeg')){
       const detail=await response.json().catch(()=>null);
       throw Error('HTTP '+response.status+': '+(typeof detail?.error==='string'?detail.error:'Master cetak belum tersedia.'));
      }
      const image=await withDeadline(img(await response.blob()),10000,'Gambar master gagal dibuka.');
      if(image.naturalWidth<2716||image.naturalHeight<1830)throw Error('Resolusi master V2 tidak sesuai.');
      assertMounted();assertLoadedMasterSession?.();remoteImage=image;printCache.current={key,image};
     }finally{clearTimeout(timer);}
    }
   }
   const access=await prepareYasinExport({
    recoveryDocumentOnly,serverAuthorized:pack.serverAuthorized===true,preRendered:!!pack.printZip||!!remoteImage,
    assertLocalSession:assertLoadedMasterSession?()=>{assertMounted();assertLoadedMasterSession();}:undefined,
    getToken:()=>withDeadline(Promise.resolve().then(async()=>requestedToken||await getMasterToken()),20000,'Verifikasi sesi terlalu lama. Coba unduh kembali.'),
    verifyExport:async name=>{assertMounted();await withDeadline(Promise.resolve().then(()=>onExportComplete?.(name)),20000,'Verifikasi unduhan terlalu lama. Coba kembali.');assertMounted();}
   });
   const token=access.token;
   assertMounted();
  // Always use an even pixel width so the panel boundary lands on an exact pixel.
  const pixelWidth=Math.ceil(width*300/25.4/2)*2,pixelHeight=Math.ceil(height*300/25.4);
  setStatus('Menyiapkan background bersih 300 DPI…');
  const controller=new AbortController();
  const timer=window.setTimeout(()=>controller.abort(),105000);
  let base:HTMLCanvasElement;
  try{
   let image:HTMLImageElement;
   if(remoteImage)image=remoteImage;
   else if(pack.printZip){
    const entry=pack.printZip.file('print/'+String(pack.manifest.templates[index].page).padStart(2,'0')+'.jpg');
    if(!entry)throw Error('Gambar cetak tidak tersedia.');
    image=await withDeadline(img(new Blob([await entry.async('arraybuffer')],{type:'image/jpeg'})),10000,'Gambar master V2 gagal dibuka.');
    if(image.naturalWidth<2716||image.naturalHeight<1830)throw Error('Resolusi master V2 tidak sesuai.');
   }else{
    if(!token)throw Error('Sesi admin belum tersedia.');
     const response=await fetch('https://zainnet-api.onrender.com/api/yasin/master31/render/'+(index+1),{headers:{Authorization:'Bearer '+token,'X-Zain-Auth-Provider':recoveryDocumentOnly?'neon':'supabase'},signal:controller.signal,redirect:'error',cache:'no-store'});
    if(!response.ok||!response.headers.get('content-type')?.startsWith('image/png')){
     const detail=await response.json().catch(()=>null);
     throw Error('HTTP '+response.status+': '+(typeof detail?.error==='string'?detail.error:'Render server belum tersedia.')+' Gunakan master cetak V2.');
    }
    image=await withDeadline(img(await response.blob()),10000,'Gambar master gagal dibuka.');
   }
   base=document.createElement('canvas');base.width=pixelWidth;base.height=pixelHeight;
   const ctx=base.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas cetak tidak tersedia.');
   ctx.fillStyle='#ffffff';ctx.fillRect(0,0,pixelWidth,pixelHeight);ctx.drawImage(image,0,0,pixelWidth,pixelHeight);
  }finally{window.clearTimeout(timer);}
  setStatus('Menyusun foto dan teks ke PDF…');
  const layer=document.createElement('canvas'),out=document.createElement('canvas');
  let bytes:Uint8Array;
  try{
   overlay(layer,pack,index,values,female,photo,zoom,dx,dy,pixelWidth,pixelHeight,false,fonts);
   const baseCtx=base.getContext('2d');if(!baseCtx)throw Error('Canvas master tidak tersedia.');
   baseCtx.drawImage(layer,0,0);
   out.width=pixelWidth;out.height=pixelHeight;
   const ctx=out.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas hasil tidak tersedia.');
   ctx.fillStyle='#ffffff';ctx.fillRect(0,0,pixelWidth,pixelHeight);
   drawCoverPanels(ctx,base,pixelWidth,pixelHeight,pixelWidth,pixelHeight,direction);
   const blob=await withDeadline(new Promise<Blob>((resolve,reject)=>out.toBlob(b=>b?.size?resolve(b):reject(Error('Gagal membuat gambar cetak')),'image/png')),60000,'Pembuatan gambar cetak terlalu lama. Coba tutup tab lain dan unduh kembali.');
   bytes=await layoutOpaqueYasinPDF(new Uint8Array(await blob.arrayBuffer()),output,width,height);
  }finally{for(const c of [base,layer,out]){c.width=1;c.height=1;}}
  const name='Cover_Yasin_'+values.name.trim().replace(/[^\p{L}\p{N}]+/gu,'_').slice(0,80)+'_'+(direction==='terjemah'?'Terjemah':'Tanpa_Terjemah')+(output==='print4'?'_Cetak_4up_475x320mm':'_Asli')+'.pdf';setStatus('Menyiapkan unduhan PDF…');await access.complete(name);assertMounted();const file=new Blob([new Uint8Array(bytes)],{type:'application/pdf'});setReadyFile({url:URL.createObjectURL(file),name});save(file,name);setStatus(output==='print4'?'PDF cetak 4 cover (475 × 320 mm) berhasil dibuat. Cetak pada skala 100%.':'PDF asli dibuat. Periksa ukuran, teks dan bingkai sebelum mencetak.'); 
 }catch(e){setStatus('Unduhan gagal: '+String(e));}finally{setBusy(false);}}
 const loadedCount=pack?.thumbs.filter(Boolean).length??0;
 const total=extra?21:31;
 const changeCollection=(next:boolean)=>{if(next===extra)return;setPack(null);setLoading(true);setCatalogError('');setIndex(0);setExtra(next);setFullZip(false);};
 const missing=pack&&fonts?missingFonts(pack.manifest.templates[index].fields.map(f=>f.font),fonts):[];
 const keys=pack?new Set(pack.manifest.templates[index].fields.map(f=>f.k)):new Set<string>();
 if(keys.has('nameParent')){keys.add('name');keys.add('parent');}
 if(keys.has('parentName'))keys.add('parent');
 if(keys.has('birthValue')||keys.has('dates'))keys.add('birth');
 if(keys.has('deathValue')||keys.has('dates'))keys.add('death');
 const limits:Record<string,number>={};for(const f of pack?.manifest.templates[index].fields||[])limits[f.k]=(limits[f.k]||0)+1;
 const overflow=['children','inlaws','address'].filter(k=>keys.has(k)&&values[k].split(/\r?\n/).length>limits[k]);
 return <main className="min-h-full bg-slate-100 p-4 text-slate-900"><div className="mx-auto max-w-6xl space-y-4">
 <header className="rounded-2xl bg-emerald-950 p-5 text-white"><p className="text-xs font-bold">ZAIN.NET · MENU 12 LINK 3</p><h1 className="text-2xl font-black">Cover Yasin — 52 Desain (uji integrasi)</h1><p className="text-sm">Master 230 × 155 mm · Penyimpanan terpusat</p></header>
 <section className="rounded-xl bg-white p-4"><div className="flex gap-2 mb-3"><button type="button" disabled={busy} onClick={()=>changeCollection(false)} aria-pressed={!extra} className="rounded border p-2">Desain 01–31</button><button type="button" disabled={busy} onClick={()=>changeCollection(true)} aria-pressed={extra} className="rounded border p-2">Desain 32–52 (uji)</button></div>
 <p role="status" className="text-sm">{loading?(fullZip?'Memuat ZIP cadangan…':loadedCount?loadedCount+' dari '+total+' desain siap — silakan pilih, desain lain menyusul.':'Menghubungkan ke penyimpanan… desain akan tampil satu per satu.'):loadedCount===total?total+' desain siap dipilih.':catalogError||status}</p>
 {loading&&<div role="progressbar" aria-label="Desain siap" aria-valuenow={loadedCount} aria-valuemax={total} className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-emerald-600 transition-all" style={{width:(loadedCount/total*100)+'%'}}/></div>}
 {catalogError&&<div className="mt-2 text-sm text-amber-800">{catalogError}<div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={busy||loading} onClick={()=>{catalogCache.current.delete(extra);setFullZip(false);setRetry(v=>v+1);}} className="rounded border p-2">Coba muat kembali</button><button type="button" disabled={busy||loading} onClick={()=>{setFullZip(true);setRetry(v=>v+1);}} className="rounded border p-2">Muat ZIP cadangan</button></div><details className="mt-3"><summary className="cursor-pointer">Impor master ZIP</summary><input type="file" accept=".zip,application/zip" disabled={busy||loading} className={field} onChange={e=>{void load(e.target.files?.[0]);e.target.value='';}}/></details></div>}</section>
 {!pack&&loading&&<div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">{Array.from({length:total},(_,i)=><div key={i} className="rounded-lg bg-white p-1 text-center text-xs text-slate-500"><div className="aspect-[230/155] animate-pulse rounded bg-slate-200"/><span>Desain {String(i+(extra?32:1)).padStart(2,'0')}</span></div>)}</div>}
 {pack&&<>{!pack.printZip&&!pack.remoteRevision&&<details className="rounded-xl bg-white p-4"><summary className="cursor-pointer font-bold">Impor master cetak V2 (cadangan admin)</summary><input type="file" accept=".zip,application/zip" disabled={busy||loading} className={field} onChange={e=>{void load(e.target.files?.[0]);e.target.value='';}}/></details>}<section className="rounded-xl bg-white p-4"><h2 className="font-bold">Jenis Yasin</h2><div className="mt-2 grid gap-2 sm:grid-cols-2">{([['terjemah','Yasin Terjemah — buka kiri'],['tanpa-terjemah','Yasin Tanpa Terjemah — buka kanan']] as const).map(([v,label])=><button type="button" disabled={busy} key={v} aria-pressed={direction===v} onClick={()=>setDirection(v)} className={'rounded-xl border-2 p-3 text-sm font-bold '+(direction===v?'border-emerald-600 bg-emerald-50 text-emerald-900':'border-slate-200')}>{label}</button>)}</div><p className="mt-2 text-xs text-slate-600">{direction==='terjemah'?'Cover belakang di kiri, cover depan di kanan.':'Cover depan di kiri, cover belakang di kanan.'} Tulisan dan foto tetap menghadap normal.</p></section><div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">{pack.thumbs.map((im,i)=><button type="button" disabled={busy||!im} key={i} onClick={()=>{setIndex(i);setReadyFile(null);}} aria-pressed={index===i} className={'rounded-lg border-2 bg-white p-1 text-xs '+(index===i?'border-emerald-600':'border-transparent')}>{im?<Thumb im={im} direction={direction}/>:<div className="aspect-[230/155] animate-pulse rounded bg-slate-200"/>}<span>Desain {String(pack.manifest.templates[i].page).padStart(2,'0')}</span></button>)}</div>
 <div className="grid gap-4 lg:grid-cols-2"><section className="space-y-3 rounded-xl bg-white p-4"><label className="block font-bold">Jenis kelamin<select className={field} value={female?'female':'male'} onChange={e=>setFemale(e.target.value==='female')}><option value="male">Laki-laki — Almarhum</option><option value="female">Perempuan — Almarhumah</option></select></label>
 {keys.has('event')&&<div className="space-y-2"><label className="block text-sm font-bold">Peringatan wafat<select className={field} value={eventChoice} onChange={e=>{const v=e.target.value;setEventChoice(v);if(v!=='custom')setValues(p=>({...p,event:v}));}}>{memorialOptions.map(([label,value])=><option key={value} value={value}>{label}</option>)}<option value="custom">Lainnya / isi sendiri</option></select></label>{eventChoice==='custom'?<label className="block text-sm font-bold">Keterangan acara<input className={field} maxLength={160} value={values.event} onChange={e=>setValues(p=>({...p,event:e.target.value}))}/></label>:<p className="text-xs text-slate-600">{values.event}</p>}</div>}
 {Object.entries(labels).filter(([k])=>k!=='event'&&keys.has(k)).map(([k,label])=><label key={k} className="block text-sm font-bold">{label}{['children','inlaws','address'].includes(k)?<textarea rows={k==='address'?2:5} className={field} value={values[k]} onChange={e=>setValues(v=>({...v,[k]:e.target.value}))}/>:<input className={field} value={values[k]} maxLength={160} onChange={e=>setValues(v=>({...v,[k]:e.target.value}))}/>}</label>)}
 <label className="block text-sm font-bold">Foto<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className={field} onChange={e=>{void uploadPhoto(e.target.files?.[0]);e.target.value='';}}/></label>
 {photo&&<><button className="rounded border p-2 text-sm" type="button" onClick={()=>setPhoto(null)}>Hapus foto</button>{([['Zoom',zoom,setZoom,1,3,.05],['Geser horizontal',dx,setDx,-100,100,1],['Geser vertikal',dy,setDy,-100,100,1]] as const).map(([label,v,set,min,max,step])=><label key={label} className="block text-sm">{label}<input type="range" className="block w-full" value={v} min={min} max={max} step={step} onChange={e=>set(Number(e.target.value))}/></label>)}</>}
 </section><section className="rounded-xl bg-white p-4 lg:self-start lg:sticky lg:top-3"><h2 className="font-bold">Pratinjau desain {pack.manifest.templates[index].page}</h2><div className="mt-2 grid grid-cols-2 text-center text-xs font-bold text-slate-600"><span>{direction==='terjemah'?'Cover belakang':'Cover depan'}</span><span>{direction==='terjemah'?'Cover depan':'Cover belakang'}</span></div>{!pack.thumbs[index]&&<p className="mt-2 text-sm text-slate-500">Pratinjau sedang disiapkan…</p>}<canvas ref={canvas} className={"mt-2 w-full border "+(pack.thumbs[index]?"block":"hidden")}/><p className="mt-2 text-xs">{!fonts?'Memuat font master…':missing.length?'Font asli belum tersedia: '+missing.join(', ')+'. Font pengganti digunakan (Tinos untuk Times New Roman); periksa hasil cetak.':'Font sesuai keluarga font master. Periksa hasil sebelum cetak.'}</p>
 {overflow.length>0&&<p role="alert" className="text-red-700 text-sm">Jumlah baris melebihi kapasitas: {overflow.map(k=>labels[k]+' (maks. '+limits[k]+')').join(', ')}</p>}<div className="mt-3 grid grid-cols-2 gap-2"><label className="text-sm">Lebar (mm)<input className={field} type="number" min={50} max={500} value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><label className="text-sm">Tinggi (mm)<input className={field} type="number" min={50} max={500} value={height} onChange={e=>setHeight(Number(e.target.value))}/></label></div><button type="button" onClick={()=>{setWidth(originalWidth);setHeight(originalHeight);}} className="mt-2 text-sm underline">Kembalikan ukuran asli</button>
 <div className="mt-3 space-y-2">{readyFile&&<a href={readyFile.url} download={readyFile.name} className="block rounded-lg bg-emerald-100 p-3 text-center font-bold text-emerald-900 underline">PDF siap — klik untuk unduh jika belum otomatis</a>}<p role={status.startsWith("Unduhan gagal")?"alert":"status"} aria-live="polite" className={"text-sm font-medium "+(status.startsWith("Unduhan gagal")?"rounded-lg bg-red-50 p-3 text-red-800":"text-slate-700")}>{status}</p><button type="button" disabled={busy||!pack.thumbs[index]||!fonts||!valid||!values.name.trim()||!values.event.trim()||overflow.length>0} onClick={()=>void exportPDF('single')} className="block w-full rounded-xl border-2 border-emerald-700 p-3 font-bold text-emerald-800 disabled:opacity-40">{busy?'Memproses…':'Unduh PDF Asli (1 Cover)'}</button><button type="button" disabled={busy||!pack.thumbs[index]||!fonts||!valid||!sheet||!values.name.trim()||!values.event.trim()||overflow.length>0} onClick={()=>void exportPDF('print4')} className="block w-full rounded-xl bg-emerald-700 p-3 font-bold text-white disabled:opacity-40">{busy?'Memproses…':'Unduh PDF Proses Cetak (4 Cover)'}</button><p className="text-xs text-slate-600">Lembar 475 × 320 mm landscape • 2 × 2 • ukuran tiap cover tetap {width} × {height} mm • tanpa pengecilan.</p>{!sheet&&<p role="alert" className="text-sm text-red-700">Ukuran ini tidak muat 4 cover pada lembar 475 × 320 mm. Sesuaikan ukuran atau unduh PDF asli.</p>}</div></section></div></>}
 </div></main>;
}
function Thumb({im,direction}:{im:HTMLImageElement;direction:YasinDirection}){const ref=useRef<HTMLCanvasElement>(null);useEffect(()=>{if(ref.current){ref.current.width=212;ref.current.height=143;const ctx=ref.current.getContext('2d');if(ctx)drawCoverPanels(ctx,im,im.naturalWidth,im.naturalHeight,212,143,direction);}},[im,direction]);return <canvas ref={ref} className="block w-full"/>;}
