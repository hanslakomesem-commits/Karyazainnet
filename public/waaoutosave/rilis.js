// The local APK and ZIP remain available while the update service is offline.
(async function () {
  'use strict';
  const site = 'https://br-ancient-glitter-bi9bbe1e-autosave.compute.c-5.ap-southeast-1.aws.neon.tech';
  const pub = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAENTLGxtQQ2R+HQQNEC0AlW6li4QP19FPKvZvYJALFclELqoXzPUTDGu8sfZfTINlUjeedjYaK5J12lX6RE6Vciw==';
  const el = id => document.getElementById(id);
  const decode = x => Uint8Array.from(atob(x), ch => ch.charCodeAt(0));
  function ecdsa(bytes) {
    if (bytes[0] !== 48 || bytes[1] !== bytes.length - 2) throw Error();
    const raw = new Uint8Array(64);
    let i=2;
    for (let j=0;j<=32;j+=32) {
      if (bytes[i++]!==2) throw Error();
      const n=bytes[i++];
      if (n<1 || n>33 || i+n>bytes.length || (n===33 && bytes[i]!==0)) throw Error();
      raw.set(bytes.subarray(i+(n===33?1:0),i+n),j+32-Math.min(n,32));
      i+=n;
    }
    if (i!==bytes.length) throw Error();
    return raw;
  }
  try {
    const nonce=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
    const resp = await fetch(site+'/release?nonce='+nonce,{credentials:'omit',cache:'no-store',redirect:'error'});
    if(!resp.ok)return;
    const envelope=await resp.json();
    const key=await crypto.subtle.importKey('spki',decode(pub),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,ecdsa(decode(envelope.signature)),new TextEncoder().encode(envelope.payload)))return;
    const r=JSON.parse(envelope.payload);
    if(r.purpose!=='autosave-release'||r.nonce!==nonce||!Number.isSafeInteger(r.code)||r.code<42||!/^\d+(\.\d+){1,2}$/.test(r.name)||!/^[a-f0-9]{64}$/.test(r.digest))return;
    if(r.code>42){
      el('apk').href=site+'/apk/'+r.code;
      el('apk').download='ZAINNET'+r.code+'.apk';
      el('zip').hidden=true;
      el('digest').textContent=r.digest;
      el('version').textContent=r.name;
      el('size').textContent=Math.ceil(r.size/1024)+' KB';
      document.querySelector('li p').textContent='Ketuk Unduh APK di HP Android. Tunggu hingga berkas selesai diunduh.';
    }
    if(r.code===42){
      if(r.digest!==el('digest').textContent.trim())return;
      el('zip').hidden=true;
      document.querySelector('li p').textContent='Ketuk Unduh APK di HP Android. Tunggu hingga berkas selesai diunduh.';
    }
    el('notes').textContent=r.notes;
    document.documentElement.dataset.release=String(r.code);
  } catch (_) { /* Keep the bundled download. */ }
})();
