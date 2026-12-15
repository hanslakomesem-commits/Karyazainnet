import {readThesisCoverTitle} from '../lib/thesisCoverTitle';
// For local Word-only recovery, verify the actual cover or an explicitly corrected title.
// Do not reject legitimate legal titles containing "dokumen", "skripsi" or article numbers.
export function recoveryArticleCoverRequired(recoveryLocalOnly:boolean,normalCoverRequired:boolean){return !recoveryLocalOnly&&normalCoverRequired;}
export function recoveryTitleCandidate(title:string){
 const clean=title.trim().replace(/\s+/g,' ');
 if(clean.length<18||clean.length>350||clean.split(' ').length<4||/\.(docx?|pdf|txt|rtf)$/i.test(clean)||/^(?:skripsi|tesis|disertasi|tugas akhir|draft|revisi|file|bab\s+[ivx]+|halaman|daftar isi|kata pengantar|lembar pengesahan|oleh|diajukan|disusun|program studi|fakultas|universitas|institut)(?:\s|$)/i.test(clean)||/^artikel ilmiah hasil penelitian$/i.test(clean))return '';
 return clean;
}
export function resolveRecoveryArticleTitle(raw:string,entered:string,edited:boolean,strictValid:boolean){
 const value=recoveryTitleCandidate(entered);
 if(edited)return value;
 const cover=recoveryTitleCandidate(readThesisCoverTitle(raw));
 return cover||(strictValid?value:'');
}
export function recoveryFileRead(raw:string){return raw.trim().length>=50;}
