/** Keep internal provider and implementation names out of customer-facing messages. */
export function sanitizePublicServiceText(value: unknown): string {
  return String(value ?? '')
    .replace(/\b(?:Gemini(?:\s+Oregon)?|Oregon|OpenAI|ChatGPT|Claude|Anthropic|Vertex\s+AI|Google\s+AI\s+Studio|AI\s+Studio|Google|Grok|DeepSeek|Mistral|Qwen|Llama|OpenRouter|Groq|Cohere|Perplexity)\b/gi, 'layanan ZAIN.NET')
    .replace(/\bAI\b/gi, 'layanan penyusunan')
    .replace(/\bmesin(?:\s+ekstraktif)?\s+lokal\b/gi, 'sistem penyusunan')
    .replace(/\blokal\b/gi, '')
    .replace(/\b(?:API|SDK)\b/gi, 'layanan')
    .replace(/\bprovider\b/gi, 'penyedia layanan')
    .replace(/\bengine\b/gi, 'sistem')
    .replace(/\bfallback\b/gi, 'cadangan')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}


/** Diagnostics describe work performed, not deficiencies in the final article.
 * Only these known informational messages are hidden from the public summary.
 * Unknown academic warnings remain visible rather than being silently discarded.
 */
export function summarizeArticleWarnings(groups:readonly (readonly string[])[]){
 const unique=new Map<string,string>();
 for(const raw of groups.flat()){
  const msg=String(raw||'').trim().replace(/\s+/g,' ');
  if(!msg)continue;
  const key=msg.replace(/^(?:Referensi|Pemeriksaan sumber|Catatan kaki):\s*/i,'').replace(/[.]+$/,'').toLowerCase();
  if(!unique.has(key))unique.set(key,msg);
 }
 const admin=[...unique.values()];
 const notes:string[]=[],references=new Set<number>();
 const hasRecovered=admin.some(s=>/Abstrak Indonesia dipulihkan/i.test(s));
 const translated=admin.some(s=>/Abstract Inggris (?:dan Keywords )?diterjemahkan/i.test(s));
 for(const msg of admin){
  const ref=msg.match(/^Footnote\s+(\d+):\s*data publikasi pada catatan kaki belum lengkap/i);
  if(ref){references.add(Number(ref[1]));continue;}
  if(/^(?:Pemilihan paragraf mengikuti|Pemilihan bukti penelitian telah|Seluruh artikel disusun berdasarkan|Penyusunan cadangan:|Pemetaan prioritas paragraf tidak dapat digunakan|Artikel disusun dari kelompok paragraf|Terjemahan belum sesuai atau belum tersedia; mencoba|Abstrak Indonesia dipulihkan|Sumber primer dipertahankan|Daftar pustaka artikel baru dibentuk|Koreksi ejaan terbatas:|V\d+(?:\.\d+)?: format subjudul|IQTISHADIA: tinggi minimum|Aliran tabel\/abstrak IQTISHADIA|(?:\d+ )?metadata contoh penerbitan dihapus|Master .+ berhasil diterapkan\. Normalisasi tambahan)/i.test(msg))continue;
  if(hasRecovered&&/^Abstrak asli tidak ditemukan\.?$/i.test(msg))continue;
  if(translated&&/^Penerjemah cadangan belum berhasil:/i.test(msg))continue;
  if(/^Abstract Inggris (?:dan Keywords )?diterjemahkan/i.test(msg)){notes.push('Periksa kembali ketepatan terjemahan abstrak sebelum publikasi.');continue;}
  if(/^(?:Terjemahan abstrak dipadatkan|Abstrak abstrak(?:Indo|English) dipadatkan)/i.test(msg)){notes.push('Periksa kelengkapan makna abstrak setelah penyesuaian panjang.');continue;}
  if(/^(?:Abstract Inggris dan Keywords sementara memakai|Abstract Inggris masih memakai|Abstract atau Keywords Inggris belum lengkap|Abstract Inggris dan abstrak sumber belum tersedia)/i.test(msg)){notes.push('Abstrak atau kata kunci bahasa Inggris belum lengkap; periksa ketentuan jurnal.');continue;}
  if(/^(?:Volume\/nomor\/tahun\/DOI contoh|Draf .+\. Lengkapi)/i.test(msg)){notes.push('Periksa metadata penerbitan dan ketentuan jurnal sebelum publikasi.');continue;}
  if(/^V\d+(?:\.\d+)?: penomoran tabel/i.test(msg)){notes.push('Periksa kesesuaian nomor tabel dengan rujukan di dalam artikel.');continue;}
  if(/^Pengukuran halaman belum selesai:/i.test(msg)){notes.push('Jumlah halaman aktual belum dapat diverifikasi.');continue;}
  // Remove raw transport error identifiers from academic-facing notes.
  notes.push(sanitizePublicServiceText(msg).replace(/^V\d+(?:\.\d+)?:\s*/i,'').replace(/\bHTTP\s+\d{3}\b/gi,'layanan sementara terkendala'));
 }
 const numbers=[...references].sort((a,b)=>a-b);
 if(numbers.length)notes.unshift(numbers.length+' catatan kaki perlu diperiksa kelengkapan data publikasinya (nomor '+numbers.join(', ')+').');
 return {admin,publicNotes:[...new Set(notes.filter(Boolean))],referenceNumbers:numbers};
}
