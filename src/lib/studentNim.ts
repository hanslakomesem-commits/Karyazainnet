// Acknowledgements, respondent IDs and supervisor NIP cannot override a cover ID.
export function detectStudentNim(text:string, author=''): string {
 const first=String(text||'').slice(0,20000).normalize('NFKC').replace(/[\u200b-\u200d\u00ad]/g,'');
 const front=first.split(/(?:^|\n)\s*(?:ABSTRAK|ABSTRACT|KATA\s+PENGANTAR|PRAKATA|DAFTAR\s+ISI|MOTTO|MOTO|BAB\s+I\b)\s*(?=\n|$)/i)[0];
 const cover=front.split(/(?:^|\n)\s*(?:(?:HALAMAN|LEMBAR)\s+(?:PERSETUJUAN|PENGESAHAN)|PERSETUJUAN\s+PEMBIMBING|NOTA\s+DINAS)\s*(?=\n|$)/i)[0];
 const idPattern=/\b(?:NIM|NPM|N\s*\.\s*I\s*\.\s*M\.?|NOMOR\s+INDUK\s+MAHASISWA)\s*[:.]?\s*(\d{7,15})(?!\d)/gi;
 const ids=(s:string)=>[...new Set([...s.matchAll(idPattern)].map(m=>m[1]))];
 const coverIds=ids(cover);
 // Conflicting cover IDs always require review.
 if(coverIds.length>1)return '';
 if(coverIds.length===1)return coverIds[0];
 // Bare numeric IDs are accepted only adjacent to the exact detected author
 // and an author label on a cover, not anywhere else in the manuscript.
 const canon=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const name=canon(author);
 const lines=cover.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(name){
  const bare=new Set<string>();
  for(let i=0;i<lines.length-1;i++){
   if(canon(lines[i])===name && /^\d{7,15}$/.test(lines[i+1]) && /^(?:oleh|disusun oleh|nama|penulis)\s*[:.]?$/i.test(lines[i-1]||''))bare.add(lines[i+1]);
  }
  if(bare.size>1)return '';
  if(bare.size===1)return [...bare][0];
 }
 // Approval/signature pages: accept an ID only if the author's name occurs nearby.
 if(!name)return '';
 const approval=front.slice(cover.length);
 const matches=[...approval.matchAll(idPattern)].filter(m=>canon(approval.slice(Math.max(0,(m.index||0)-160),m.index)).includes(name));
 const unique=[...new Set(matches.map(m=>m[1]))];
 return unique.length===1?unique[0]:'';
}
