// Count a web transfer once, after verified bytes are handed to the browser.
// Server receipts remain idempotent across retries, tabs and refreshes.
(function () {
  'use strict';
  const endpoint='https://br-ancient-glitter-bi9bbe1e-autosave.compute.c-5.ap-southeast-1.aws.neon.tech/downloads';
  const el=id=>document.getElementById(id);
  const info=el('download-total'), status=el('download-status');
  const key='zainnet.waaoutosave.receipt.v1.';
  const pending=new Map();
  let displayed=-1, ticket='', reporting=false, refreshing=null;
  const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  const human=n=>n.toLocaleString('id-ID');
  function render(data){
    if(!Number.isSafeInteger(data.total)||data.total<0)throw Error('count');
    if(data.total>=displayed){
      displayed=data.total;
      info.textContent=human(displayed)+' kali diunduh';
    }
    if(typeof data.ticket==='string')ticket=data.ticket;
  }
  async function api(entry){
    const abort=typeof AbortController==='function'?new AbortController():null;
    const timer=setTimeout(()=>{if(abort)abort.abort();},16000);
    try{
      const options={credentials:'omit',redirect:'error',cache:'no-store'};
      if(abort)options.signal=abort.signal;
      if(entry){
        options.method='POST';options.headers={'Content-Type':'text/plain;charset=UTF-8'};
        options.body=JSON.stringify(entry);options.keepalive=true;
      }
      const response=await fetch(endpoint,options);
      if(!response.ok)throw Object.assign(Error('stats'),{code:response.status});
      const data=await response.json();render(data);
    }finally{clearTimeout(timer);}
  }
  function refresh(){
    if(!refreshing)refreshing=api().catch(()=>{
      if(displayed<0)info.textContent='Jumlah unduhan belum tersedia';
    }).finally(()=>{refreshing=null;});
    return refreshing;
  }
  function store(entry){
    pending.set(entry.id,entry);
    try{localStorage.setItem(key+entry.id,JSON.stringify(entry));}catch(_){}
  }
  function forget(id){
    pending.delete(id);
    try{localStorage.removeItem(key+id);}catch(_){}
  }
  function restore(){
    try{
      const keys=Object.keys(localStorage).filter(k=>k.startsWith(key));
      for(const k of keys){
        let entry;
        try{entry=JSON.parse(localStorage.getItem(k));}catch(_){}
        if(entry && k===key+entry.id && Date.now()-entry.time<86400000)pending.set(entry.id,entry);
        else localStorage.removeItem(k);
      }
    }catch(_){}
  }
  async function drain(){
    if(reporting||!pending.size)return;
    reporting=true;
    try{
      for(const entry of pending.values()){
        if(Date.now()-entry.time>86400000){forget(entry.id);continue;}
        if(!entry.ticket){
          if(!ticket)await refresh();
          if(!ticket)break;
          entry.ticket=ticket;ticket='';store(entry);
        }
        try{await api(entry);forget(entry.id);}
        catch(e){
          if(e.code===409){entry.ticket='';ticket='';store(entry);}
          if([400,403,415,422].includes(e.code))forget(entry.id);
          break;
        }
      }
    }finally{
      reporting=false;
      if(pending.size)setTimeout(drain,12000);
    }
  }
  function report(format,code,size,digest){
    const id=hex(crypto.getRandomValues(new Uint8Array(16)));
    store({id,format,code,size,digest,time:Date.now()});
    drain();
  }
  const busy=new Set(),last={};
  let statusTimer;
  function message(text,delay=0){
    clearTimeout(statusTimer);
    status.textContent=text;
    if(delay)statusTimer=setTimeout(()=>{status.textContent='';},delay);
  }
  async function download(event){
    const link=event.currentTarget, archived=link.hasAttribute("data-archive-code"), next=link.id==="apk-next"||link.dataset.archiveCode==="43",format=archived||next?"apk":link.id;
    if(!event.isTrusted||event.defaultPrevented||event.button!==0||event.ctrlKey||event.shiftKey||event.metaKey||event.altKey||
       !window.crypto||!crypto.subtle||!window.fetch||!URL.createObjectURL||!('download' in link))return;
    event.preventDefault();
    if(busy.has(format)||Date.now()-(last[format]||0)<1200)return;
    const name=link.download;
    const match=(next?/^ZAINNET(\d+)-Terpisah\.(apk)$/:/^ZAINNET(\d+)\.(apk|zip)$/).exec(name);
    if(!match||match[2]!==format)return;
    const url=link.href,code=Number(match[1]);
    const expected=archived?link.dataset.digest:next?el('digest-next').textContent.trim():format==='zip'?'848d5376553383ec71271172613da8e1ae43c27737e317550e0ee6a8f5226938':el('digest').textContent.trim();
    busy.add(format);link.setAttribute('aria-busy','true');
    message('Mengunduh dan memeriksa '+format.toUpperCase()+'…');
    let completed=null;
    try{
      const res=await fetch(url,{credentials:'omit',redirect:'error',cache:'no-store'});
      if(!res.ok||Number(res.headers.get('Content-Length'))>4194304)throw Error();
      const bytes=await res.arrayBuffer();
      if(bytes.byteLength<4096||bytes.byteLength>4194304)throw Error();
      const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
      if(digest!==expected)throw Error();
      const type=format==='zip'?'application/zip':'application/vnd.android.package-archive';
      const target=document.createElement('a');
      target.href=URL.createObjectURL(new Blob([bytes],{type}));
      target.download=name;target.hidden=true;
      document.body.appendChild(target);
      target.click();target.remove();
      setTimeout(()=>URL.revokeObjectURL(target.href),60000);
      completed={size:bytes.byteLength,digest};
      last[format]=Date.now();
      message('Berkas terverifikasi. Lihat folder Unduhan di HP.',5500);
    }catch(_){
      message('Berkas belum berhasil diunduh. Periksa koneksi dan coba lagi.');
    }finally{
      busy.delete(format);link.removeAttribute('aria-busy');
    }
    if(completed)report(format,code,completed.size,completed.digest);
  }
  for(const id of ['apk-next','apk','zip'])if(el(id))el(id).addEventListener('click',download);
  for(const link of document.querySelectorAll('[data-archive-code]'))link.addEventListener('click',download);
  function sync(){refresh().then(drain);}
  restore();sync();
  window.addEventListener('online',sync);
  window.addEventListener('storage',e=>{
    if(e.key&&e.key.startsWith(key)&&!e.newValue)pending.delete(e.key.slice(key.length));
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
  setInterval(()=>{if(!document.hidden)sync();},60000);
})();
