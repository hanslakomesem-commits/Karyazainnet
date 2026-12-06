import {JOURNAL_FACULTY_GROUPS,findJournalMaster} from '../data/journalTemplatesCatalog';
const normalize=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’'‘]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/^(?:program studi|prodi|jurusan|study program|department)\s+/,'');
const extra:Record<string,string[]>={'mubtadi':['PGSD','Pendidikan Guru Sekolah Dasar'],'sociale':['Tadris IPS','Pendidikan IPS','Tadris Ilmu Pengetahuan Sosial'],'enasa':['Tadris Ilmu Pengetahuan Alam','Pendidikan IPA'],'panyonara':['Pendidikan Bahasa Inggris'],'elnubuwwah':['Ilmu Hadits'],'revelatia':['Ilmu Al Quran dan Tafsir','Ilmu Alquran dan Tafsir'],'iqtishadia':['Ekonomi dan Perbankan Syariah']};
export function matchProgram(prodi:string){
 const key=normalize(prodi);if(!key)return null;
 for(const group of JOURNAL_FACULTY_GROUPS.filter(g=>!g.label.startsWith('Jurnal lintas'))){
 for(const entry of group.entries){
  const aliases=[...entry.prodi.split('—').flatMap(p=>p.split('/')),...(entry.templateId?extra[entry.templateId]||[]:[])].map(normalize);
  if(aliases.includes(key)){
   const master=findJournalMaster(entry.templateId);
   return {faculty:group.label,prodi:entry.prodi,templateId:master?.hasMaster?master.id:null,name:master?.name||entry.candidate||'Template belum tersedia'};
  }
 }
 }
 return null;
}
// Only labelled front-cover program values, or exact standalone program lines
// after the author identity. Never choose from title, abstract or literature.
export function readCoverProgram(raw:string):string{
 const front=raw.slice(0,9000).replace(/\r\n?/g,'\n').split(/\n/);
 const lines:string[]=[];
 for(const line of front){
  const s=line.trim();if(!s)continue;
  if(/^(?:---+\s*)?(?:halaman|page)\s+(?:[2-9]|\d{2,})(?:\s*---+)?$/i.test(s)||/^(?:lembar\s+(?:persetujuan|pengesahan)|halaman\s+(?:persetujuan|pengesahan)|persetujuan pembimbing|pengesahan|nota dinas|abstrak|abstract|kata pengantar|daftar isi|bab\s+i)\b/i.test(s))break;
  lines.push(s);if(lines.length>=45)break;
 }
 const found=new Map<string,string>();
 for(let i=0;i<lines.length;i++){
  const l=lines[i];const m=l.match(/^(?:program\s+studi|prodi|jurusan|study\s+program|department)\b\s*[:\-–]?\s*(.*)$/i);
  if(m){
   let value=m[1].trim();
   for(let j=i+1;j<=Math.min(i+2,lines.length-1);j++){
    if(matchProgram(value)||/^(?:fakultas|universitas|institut|sekolah tinggi|nim|npm|oleh|kementerian|tahun)\b/i.test(lines[j]))break;
    value=(value+' '+lines[j]).trim();
   }
   value=value.replace(/\s+(?:fakultas|universitas|institut)\b.*$/i,'').trim();
   if(value&&value.length<=100){const match=matchProgram(value);found.set(match?.prodi||normalize(value),value);}
  }else if(lines.slice(0,i).some(x=>/^(?:nim|npm|nrm)\b/i.test(x))&&matchProgram(l)){
   const match=matchProgram(l)!;found.set(match.prodi,l);
  }
 }
 return found.size===1?[...found.values()][0]:'';
}

export function resolveAutoProgram(evidence:{prodi:string;coverProdi:string;hasSource:boolean;confirmed?:boolean}){
 if(!evidence.hasSource)return null;
 if(evidence.confirmed)return matchProgram(evidence.prodi);
 const cover=matchProgram(evidence.coverProdi),current=matchProgram(evidence.prodi);
 return cover&&current&&cover.prodi===current.prodi?cover:null;
}

// Faculty policy is independent of the journal manually chosen by the customer.
export function requiresArticleCover(raw:string,prodi:string):boolean{
 const front=raw.slice(0,9000).replace(/\r\n?/g,'\n').split('\n').map(x=>x.trim()).filter(Boolean);
 const cover:string[]=[];
 for(const line of front){
  if(/^(?:---+\s*)?(?:halaman|page)\s+(?:[2-9]|\d{2,})(?:\s*---+)?$/i.test(line)||/^(?:lembar\s+(?:persetujuan|pengesahan)|halaman\s+(?:persetujuan|pengesahan)|persetujuan pembimbing|pengesahan|nota dinas|abstrak|abstract|kata pengantar|daftar isi|bab\s+i)\b/i.test(line))break;
  cover.push(line);if(cover.length>=45)break;
 }
 const faculties=cover.flatMap((line,i)=>/^fakultas\b/i.test(line)?[normalize(line+' '+(/^(?:ekonomi dan bisnis islam|syariah|syari[’']ah|tarbiyah|ushuluddin dan dakwah)$/i.test(cover[i+1]||'')?cover[i+1]:''))]:[]);
 if(faculties.length){
  return faculties.some(f=>/^fakultas (?:ekonomi dan bisnis islam|febi|syariah|syariah dan hukum)(?:\s|$)/.test(f))&&!faculties.some(f=>/^fakultas (?:tarbiyah|ushuluddin|dakwah|sains|teknik|kedokteran|psikologi)(?:\s|$)/.test(f));
 }
 const faculty=matchProgram(prodi)?.faculty||'';
 return /^Fakultas (?:Ekonomi dan Bisnis Islam|Syariah)\b/i.test(faculty);
}
