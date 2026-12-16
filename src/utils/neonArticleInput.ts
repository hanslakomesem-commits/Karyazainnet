import {readThesisCoverTitle} from '../lib/thesisCoverTitle';

// Recovery mode accepts real academic titles without the production filename heuristic.
// DOCX extraction can flatten title paragraphs and preserve the cover in different orders.
export function recoveryArticleCoverRequired(recoveryLocalOnly:boolean,normalCoverRequired:boolean){return !recoveryLocalOnly&&normalCoverRequired;}

export function recoveryTitleCandidate(title:string){
 const clean=title.replace(/[\u00a0\u200b]/g,' ').replace(/\s+/g,' ').replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g,'').trim();
 if(clean.length<18||clean.length>350||clean.split(/\s+/).length<4||/\.(?:docx?|pdf|txt|rtf)(?:$|\s)/i.test(clean)||/^(?:skripsi|tesis|disertasi|tugas akhir|draft|revisi|file|bab\s+[ivx]+|halaman|daftar isi|kata pengantar|lembar pengesahan|oleh|diajukan|disusun|program studi|fakultas|universitas|institut|nama|nim|npm|abstrak)(?:\s|$)/i.test(clean)||/^artikel ilmiah hasil penelitian$/i.test(clean))return '';
 return clean;
}

const ADMIN_LINE=/^(?:kementerian\b|departemen\b|universitas\b|universltas\b|uin\b|iain\b|institut\b|sekolah tinggi\b|politeknik\b|akademi\b|fakultas\b|jurusan\b|program studi\b|prodi\b|konsentrasi\b|diajukan\b|disusun\b|oleh\b|nama\b|nim\b|npm\b|nip\b|nrm\b|lembar\b|nota dinas\b|persetujuan\b|pengesahan\b|pembimbing\b|karya tulis\b|sebagai salah satu syarat\b|untuk memenuhi\b|gelar\b|abstrak\b|abstract\b|kata pengantar\b|daftar isi\b|daftar tabel\b|daftar gambar\b|motto\b|persembahan\b|tahun\s*[:.]?\s*\d{4}\b|\d{4}\s*$)/i;
const END_LINE=/^(?:(?:yang\s+)?disusun\b|diajukan\b|oleh\b|nama\b|nim\b|npm\b|nip\b|nrm\b|program studi\b|fakultas\b|universitas\b|abstrak\b|abstract\b|lembar\b|kata pengantar\b|daftar isi\b)/i;
const TITLE_MARKER=/^(?:skripsi|tesis|disertasi|tugas\s+akhir|proposal\s+penelitian)\s*[:.]?$/i;

function normalizedLines(raw:string){
 return raw.slice(0,24000).replace(/\r/g,'\n').replace(/\u00a0/g,' ').split('\n').map(line=>line.replace(/---+\s*(?:HALAMAN|PAGE)\s*\d+\s*---+/ig,' ').replace(/^\s*(?:HALAMAN|PAGE)\s*\d+\s*[-–—:]?\s*/i,'').replace(/\s+/g,' ').trim()).filter(line=>line&&!/^(?:[-–—_\s]*|\d{1,3}|[ivxlcdm]{1,8})$/i.test(line));
}
function cleanBlock(lines:string[]){
 const kept=lines.map(x=>x.replace(/^[\s:：–—-]+|[\s:：–—-]+$/g,'').trim()).filter(x=>x&&!ADMIN_LINE.test(x)&&!TITLE_MARKER.test(x)&&!/^\d{6,}$/.test(x));
 return recoveryTitleCandidate(kept.join(' '));
}
function collect(lines:string[],start:number,direction:-1|1,max=6){
 const out:string[]=[];let i=start;
 while(i>=0&&i<lines.length&&out.length<max){
  const line=lines[i];
  if(END_LINE.test(line)||TITLE_MARKER.test(line)||ADMIN_LINE.test(line))break;
  out.push(line);i+=direction;
 }
 if(direction===-1)out.reverse();
 return out;
}

/** Extract the original thesis title from common Indonesian university cover layouts. */
export function extractRecoveryThesisTitle(raw:string){
 if(!raw||raw.trim().length<20)return '';
 const lines=normalizedLines(raw);
 const add=(value:string)=>{const c=recoveryTitleCandidate(value);if(c)candidates.push(c);};
 const candidates:string[]=[];

 // 1. Existing title-first cover layout.
 add(readThesisCoverTitle(raw));

 // 2. Explicit title labels and approval-page wording.
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  const label=line.match(/^(?:judul(?:\s+(?:skripsi|penelitian|tesis|tugas akhir))?)\s*[:：]\s*(.*)$/i);
  if(label){
   const rest=label[1]? [label[1],...collect(lines,i+1,1,5)]:collect(lines,i+1,1,5);
   add(cleanBlock(rest));
  }
  const berjudul=line.match(/(?:skripsi\s+(?:yang\s+)?berjudul|dengan\s+judul|berjudul)\s*[:：]?\s*(.{15,300})$/i);
  if(berjudul){
   const hasTerminator=/(?:yang\s+disusun|disusun\s+oleh|telah\s+(?:diuji|disetujui|disahkan)|oleh\s*:)/i.test(berjudul[1]);
   const same=berjudul[1].replace(/\s+(?:yang\s+disusun|disusun\s+oleh|telah\s+(?:diuji|disetujui|disahkan)|oleh\s*:)[\s\S]*$/i,'').trim();
   add(cleanBlock(hasTerminator?[same]:[same,...collect(lines,i+1,1,4)]));
  }
 }

 // 3. The title is commonly immediately before a standalone "SKRIPSI" heading.
 for(let i=0;i<lines.length;i++){
  if(TITLE_MARKER.test(lines[i])){
   add(cleanBlock(collect(lines,i-1,-1,6)));
   add(cleanBlock(collect(lines,i+1,1,6)));
  }
 }

 // 4. The cover title often sits directly above "Diajukan untuk..." or "Disusun oleh".
 for(let i=0;i<lines.length;i++){
  if(/^(?:diajukan\s+(?:untuk|kepada)|disusun\s+oleh|oleh\s*:)/i.test(lines[i])){
   add(cleanBlock(collect(lines,i-1,-1,6)));
  }
 }

 // 5. Abstract bibliographic header: Name, year, title, Skripsi...
 const joined=lines.join('\n');
 const abstract=joined.match(/(?:^|\n)ABSTRAK\s*\n+[^\n]{3,100}?[,.;]\s*\d{4}[,.;]\s*([^\n]{18,350}?)(?:[,.;]\s*(?:Skripsi|Tesis|Program|Fakultas)\b|$)/i);
 if(abstract?.[1])add(abstract[1]);

 // Prefer the earliest high-confidence cover candidate, not a title guessed from body prose.
 return candidates.find(Boolean)||'';
}

export function resolveRecoveryArticleTitle(raw:string,entered:string,edited:boolean,strictValid:boolean){
 const value=recoveryTitleCandidate(entered);
 if(edited)return value;
 const cover=extractRecoveryThesisTitle(raw)||recoveryTitleCandidate(readThesisCoverTitle(raw));
 return cover||(strictValid?value:'');
}
export function recoveryFileRead(raw:string){return raw.trim().length>=50;}

/** Both article source formats are supported; ZIP rules remain separate. */
export function recoverySourceFileSupported(name?:string){return /\.(?:pdf|docx)$/i.test(name||'');}
