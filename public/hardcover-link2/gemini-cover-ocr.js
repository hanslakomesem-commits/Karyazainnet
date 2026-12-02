/** ZAIN.NET Menu 12 Link 2 — OCR multimodal via backend Render (tanpa kunci API di browser). */
import {auditCoverTransliteration} from './transliteration-check.js?v=4.48';
import {alignTitleFormatting} from './title-format.js?v=4.48';

import {testToken} from './test-access.js';
const API = '/api/hardcover-cover-ocr/read';
const str = value => String(value ?? '');
async function toBase64(blob) {
  // Kurangi memory spike akibat String.fromCharCode(...array) pada HP.
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error('Gagal membaca gambar untuk Gemini.'));
    reader.onload = () => resolve(str(reader.result).split(',')[1] || '');
    reader.readAsDataURL(blob);
  });
}
export function validateGeminiResult(value) {
  if (!value || typeof value !== 'object' || typeof value.judul !== 'string') throw Error('Format ekstraksi Gemini tidak lengkap.');
  const data = {...value};
  data.judul = data.judul.normalize('NFC');
  for (const key of ['nama','prodi','fakultas','universitas','kota','program_jenjang']) {
    if (typeof data[key] === 'string') data[key] = data[key].normalize('NFC');
  }
  const segments = Array.isArray(data.title_segments) ? data.title_segments.filter(x=>x && typeof x.text==='string').map(x=>({...x,text:x.text.normalize('NFC')})) : [];
  if (segments.length && segments.map(x=>x.text).join('') === data.judul) {
    data.title_segments = segments.map(x=>({text:x.text,italic:x.italic===true}));
  } else {
    const aligned = alignTitleFormatting(data.judul, segments);
    if (aligned.length) {
      data.title_segments = aligned;
      data.warnings = [...(Array.isArray(data.warnings)?data.warnings:[]),'Format italic dipetakan ulang setelah normalisasi spasi/karakter. Tetap cocokkan dengan foto asli.'];
    } else {
      data.title_segments = data.judul ? [{text:data.judul,italic:false}] : [];
      data.warnings = [...(Array.isArray(data.warnings)?data.warnings:[]),'Format miring dari layanan pembacaan tidak dapat dipetakan dengan aman; mohon periksa secara manual.'];
    }
  }
  const audit = auditCoverTransliteration(data);
  data.transliteration_detected = audit.hasTransliteration;
  data.warnings = [...(Array.isArray(data.warnings)?data.warnings:[]),...audit.warnings,
    'Sumber: Gemini 3.1 Flash-Lite. Validasi Q/O, italic, dan karakter transliterasi pada editor sebelum ekspor.'];
  return data;
}
export async function readCoverWithGemini(image, {onProgress=()=>{}}={}) {
  const token = testToken();
  onProgress('Mengirim foto asli ke server agar hasilnya sama di Android, iPhone, dan komputer...');
  const imageBase64 = await toBase64(image);
  const fileName = String(image?.name || '').toLowerCase();
  const mimeType = image?.type || (fileName.endsWith('.png') ? 'image/png' : fileName.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
  onProgress('Server menormalkan foto, memperbesar judul dan area nama, lalu Gemini memeriksa teks dan format...');
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(()=>controller.abort(),100_000) : null;
  const send = async bearer => {
    let response;
    try {
      response = await fetch(API,{
        method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer ' + bearer},
        body:JSON.stringify({imageBase64,mimeType}),
        ...(controller ? {signal:controller.signal} : {}),
        cache:'no-store'
      });
    } catch(error) {
      if(error?.name==='AbortError') throw error;
      throw Error('Koneksi ke layanan Gemini gagal: ' + String(error?.message||error) + '. Periksa internet dan server pengujian. Hasil tidak dialihkan diam-diam ke OCR lokal.');
    }
    const body=await response.json().catch(()=>({}));
    return {response,body};
  };
  try {
    const {response,body}=await send(token);
    if(response.status===401) throw Error('Token uji tidak sesuai. Tekan tombol Atur token uji, lalu coba kembali.');
    if(!response.ok || !body.success) throw Error(String(body.error || ('Layanan OCR gagal (HTTP ' + response.status + ').')));
    return validateGeminiResult(body.data);
  } catch(e) {
    if(e?.name==='AbortError') throw Error('Gemini melewati batas waktu 100 detik. Coba foto lebih kecil atau ulangi.');
    throw e;
  } finally {if(timer)clearTimeout(timer);}
}
