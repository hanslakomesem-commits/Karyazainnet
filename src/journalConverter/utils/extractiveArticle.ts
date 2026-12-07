import {qualitativeTopic,interviewLead,verseLead} from './documentReconstruction';
import {dedupeOriginal,recoverCoverage,academicAudit} from './academicQuality';
import type {PlanningCandidate,GeminiSelection} from './geminiPlan';
import {decodeSourceTable,isSourceTable} from './sourceTable';
import {syncArticleReferences} from './referenceSync';
import {expandAttestedBookNotes} from './footnoteBibliography';
import {isThesisResultsHeading,cleanArticleResults} from '../../lib/articleStructureGuard';
import {isFrontMatterEnd,fallbackBodyBudget,cleanLocalAbstract,localAbstractHeading,recoverLocalAbstract,sourceExcerptAbstract} from '../../lib/articleFallbackGuards';
import {bibliographyHeading,normalizeChapterHeading,resolveLink6Notes,unresolvedNoteText} from '../../lib/link6Quality';
import type { FootnoteItem, JournalArticle, JournalMetadata, SkripsiInput } from '../types/journal';

/**
 * LINK 7 — SOURCE-ONLY selection. Not a paraphraser or LLM.
 * No content is generated. Incomplete or corrupt citations fail closed.
 */
type Section = 'pendahuluan' | 'metode' | 'hasil' | 'pembahasan' | 'kesimpulan';
type Label = Section | 'abstrakIndo' | 'abstrakEnglish' | 'daftarPustaka' | 'ignore';
type Block = { text: string; sourceIndex: number; chapter: number; section: Label; advice?: boolean };
const sectionNames: Section[] = ['pendahuluan', 'metode', 'hasil', 'pembahasan', 'kesimpulan'];
const roman: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8 };
const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLocaleLowerCase('id-ID');
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const headingText = (s: string) => s.replace(/^#+\s*/, '').replace(/^[*_]{1,3}\s*/, '').replace(/[*_]{1,3}\s*$/, '').replace(/^(?:\d+(?:\.\d+)*[.)]?|[A-Z][.)]|[IVX]+[.)])\s+/i, '').trim();
const isTOC = (s: string) => /^daftar\s+(?:isi|tabel|gambar|lampiran|bagan)\b/i.test(s);
export const isTocEntry=(s:string)=>{
 const t=s.trim();
 if(/\[\^\d+\]/.test(t)||isSourceTable(t))return false;
 if(/(?:\.{2,}|…{2,}|\t)\s*(?:\d{1,4}|[ivxlcdm]{1,8})\s*$/i.test(t))return true;
 return /^(?:BAB\s+[IVX\d]+\b|[A-Z][.)]\s+|(?:pendahuluan|metode(?: penelitian)?|hasil(?: penelitian)?|pembahasan|kesimpulan(?: dan saran)?|penutup|daftar pustaka)\b)/i.test(t)&&
  /\s+\d{1,3}$/.test(t)&&!/[.!?;:]/.test(t.replace(/^[A-Z][.)]\s+/i,''))&&
  !/\b(?:pasal|nomor|tahun|ayat|sebanyak|sebesar|halaman)\s+\d{1,3}$/i.test(t);
};
const proseEvidence=(s:string)=>!isTocEntry(s)&&!isTOC(s)&&!getChapter(s)&&!isCoreHeading(headingText(s))&&!sectionHeader(headingText(s))&&
 !isBackMatter(headingText(s))&&!isBibliography(headingText(s))&&
 (words(s)>=12&&/[.!?](?:\s*\[\^\d+\])*$/.test(s)||words(s)>=8&&/\[\^\d+\]/.test(s));
const introBoundary=/^(?:latar belakang(?: masalah)?|konteks penelitian|rumusan masalah|fokus penelitian|tujuan penelitian|manfaat penelitian|kegunaan penelitian|penelitian terdahulu|kajian penelitian terdahulu|definisi istilah|sistematika (?:penulisan|pembahasan)|kajian (?:teori|pustaka))\s*[:.]?$/i;
const methodBoundary=/^(?:metode(?: penelitian| analisis data)?|metodologi(?: penelitian)?|jenis(?: dan pendekatan)? penelitian|pendekatan(?: dan jenis)? penelitian|pendekatan penelitian|bahan hukum(?: primer| sekunder| tersier)?|sumber bahan hukum|jenis(?: dan sumber)? bahan hukum|teknik (?:pengumpulan|penelusuran|analisis|pengolahan) bahan hukum|(?:teknik|metode) pengumpulan data|(?:teknik|metode) analisis data|lokasi penelitian|sumber data)\s*[:.]?$/i;
const isAppendix = (s: string) => /^(?:pernyataan\s+keaslian\s+(?:tulisan|skripsi|karya(?:\s+ilmiah)?)|surat\s+keaslian\s+tulisan|pedoman\s+(?:wawancara|observasi|dokumentasi)|dokumentasi\s+penelitian)\s*[:.]?$/i.test(s) || /^(?:Lampiran|LAMPIRAN|Appendix|APPENDIX)(?:\s+\p{Lu}[\p{L}\p{M}-]*){1,8}$/u.test(s) || /^(?:lampiran(?:-lampiran)?|appendix)(?:\s+(?:ke-?)?(?:\d+|[IVX]+|[A-Z]))?(?:\s*[:.\-–]\s*.*)?$/i.test(s) || /^(?:daftar riwayat hidup|riwayat hidup|biodata penulis|curriculum vitae)\b/i.test(s);
// Appendix titles without the word LAMPIRAN are common in thesis DOCX.
const isBackMatter = (s:string) => isAppendix(s) || /^(?:(?:surat\s+)?pernyataan\s+keaslian(?:\s+(?:tulisan|skripsi|karya(?:\s+ilmiah)?))?|kuesioner(?:\s+penelitian)?|angket(?:\s+penelitian)?|identitas\s+responden|petunjuk\s+pengisian\s+(?:kuesioner|angket)|(?:data\s+)?tabulasi\s+data|hasil\s+uji\s+statistik|hasil\s+pengolahan\s+(?:data|spss)|instrumen\s+penelitian|surat\s+(?:izin|tugas|keterangan|permohonan|persetujuan)\s+penelitian|saya\s+yang\s+bertanda\s+tangan\s+di\s+bawah\s+ini)\s*[:.]?$/i.test(s);
const isAdvice = (s:string) => /^(?:saran(?:-saran)?|rekomendasi(?:\s+penelitian)?)\s*[:.]?$/i.test(s);
const isAdviceIntro = (s:string) => /^(?:berdasarkan|dari|mengacu|sehubungan|adapun|peneliti|saran)\b.*(?:memberikan|menyampaikan|mengajukan|mengemukakan|menyarankan|saran|rekomendasi).*[:：]$/i.test(s) && /\b(?:saran|rekomendasi)\b/i.test(s);
const isCoreHeading = (s:string) => /^(?:latar belakang(?: masalah)?|rumusan masalah|fokus penelitian|tujuan penelitian|manfaat penelitian|penelitian terdahulu|kajian penelitian terdahulu|hipotesis(?: penelitian)?|jenis(?: dan pendekatan)? penelitian|pendekatan(?: dan jenis)? penelitian|desain penelitian|rancangan penelitian|lokasi(?: dan waktu)? penelitian|waktu(?: dan tempat)? penelitian|populasi(?: dan sampel)?|sampel(?: penelitian)?|subjek penelitian|informan(?: penelitian)?|sumber data|jenis(?: dan sumber)? data|teknik pengumpulan data|prosedur pengumpulan data|instrumen(?: penelitian)?|teknik analisis data|analisis data|keabsahan data|pengecekan keabsahan(?: data| temuan)?|uji\s+[\p{L}\p{N}\s.²-]{1,65}|pengujian hipotesis|hasil pengujian hipotesis|koefisien determinasi|regresi(?: linier| linear)?(?: berganda| sederhana)?|deskripsi data|karakteristik responden|temuan penelitian)\s*[:.]?$/iu.test(s);
const isSubstantive = (s:string) => isSourceTable(s)||(/\p{L}{2}/u.test(s) && (words(s)>=6 || /[.!?](?:\[\^\d+\])*$/.test(s) || /\[\^\d+\]/.test(s)));
const isUsefulBlock = (b:Block) => !/^\s*(?:\d+|[ivxlcdm]+)\s*$/i.test(b.text) && (isSubstantive(b.text)||/\p{Script=Arabic}/u.test(b.text)||/^[“"‘]|^Artinya\s*:/i.test(b.text)||isCoreHeading(headingText(b.text))||isDiscussionTopic(headingText(b.text))||isAdvice(headingText(b.text))||isNumbered(b.text)||/^(?:tabel|gambar|bagan)\s+\d+[.\d]*\b/i.test(b.text)||/^sumber\s*:/i.test(b.text));
const isConclusionFinding = (b:Block) => !b.advice && words(headingText(b.text))>=3 && !/[:：]\s*$/.test(b.text) && !/(?:kesimpulan|simpulan)\s+sebagai\s+berikut\s*[.:]?\s*$/i.test(b.text) && !isAdvice(headingText(b.text));
const isDiscussionTopic = (s:string) => qualitativeTopic(s)||s.length<240 && /^(?:pengaruh|hubungan|peran|dampak|kontribusi|efektivitas|implementasi|analisis)\s+/i.test(s) && !/[.!?]$/.test(s);
const isNumbered = (s:string) => /^(?:\d+(?:\.\d+)*[.)]|[A-Z][.)])\s+/.test(s);
const isBibliography = bibliographyHeading;
const isAbstract = (s: string) => !!localAbstractHeading(s);
const isCombinedResults = (s: string) => isThesisResultsHeading(s) ||
  /^(?:hasil(?:\s+penelitian)?|temuan(?:\s+penelitian)?)\s+(?:dan|&)\s+pembahasan\s*[:.]?$/i.test(s);
const beginsDiscussion = (s: string) =>
  /^(?:pada (?:bagian )?pembahasan\b|pembahasan (?:ini|berikut)\b|(?:hasil|temuan)(?:\s+penelitian)?\s+ini\s+(?:sejalan|selaras|konsisten|berbeda|bertentangan)\s+dengan\b)/i.test(s);
// Conservative candidate for a missing boundary: explicit interpretation of
// already reported findings plus a theory/prior-study comparison. Never split
// solely because the paragraph says "hasil penelitian".
const possibleDiscussionStart=(s:string)=>s.length>=50&&
 /^(?:berdasarkan (?:hasil|temuan|data)(?: penelitian| pengujian)?|hasil (?:penelitian|pengujian)|temuan (?:penelitian|ini)|dari hasil|jika dikaitkan|ditinjau dari|dapat diinterpretasikan)\b/i.test(s)&&
 /\b(?:sejalan|selaras|konsisten|bertentangan|berbeda|mendukung|memperkuat|sesuai dengan|dikaitkan dengan|ditinjau dari)\b/i.test(s)&&
 /\b(?:teori|penelitian terdahulu|penelitian sebelumnya|kajian sebelumnya|pendapat|konsep|literatur|studi sebelumnya)\b/i.test(s);
const sectionHeader = (s: string): Section | null => {
  if (/^(?:pendahuluan|latar belakang(?: masalah)?|konteks penelitian|kajian (?:teori|pustaka|literatur|kepustakaan)|landasan teori|tinjauan (?:pustaka|teoritis|teoretis)|kerangka teori(?:tis)?)\s*[:.]?$/i.test(s)) return 'pendahuluan';
  if (methodBoundary.test(s)) return 'metode';
  if (/^(?:hasil(?: penelitian)?|paparan data|temuan penelitian|penyajian data|deskripsi hasil penelitian)$/i.test(s)) return 'hasil';
  if (/^(?:pembahasan(?:\s+(?:temuan(?: penelitian)?|hasil(?: penelitian| analisis(?: data)?)?|data(?: penelitian)?|penelitian|hipotesis|dan interpretasi))?|(?:analisis|interpretasi|diskusi)\s+(?:temuan(?: penelitian)?|hasil(?: penelitian| analisis)?|data(?: penelitian)?)|diskusi(?: penelitian)?|discussion|analisis(?: data)?)\s*[:.]?$/i.test(s)) return 'pembahasan';
  if (/^(?:penutup|kesimpulan(?: dan saran)?|simpulan(?: dan saran)?|kesimpulan dan saran|kesimpulan)$/i.test(s)) return 'kesimpulan';
  return null;
};
function getChapter(s: string): number {
  // Reject TOC entries, normally ending in the printed page number.
  if (isTocEntry(s)) return 0;
  const m = normalizeChapterHeading(s).match(/^BAB\s+(VIII|VII|VI|IV|III|II|V|I|[1-8])\b(?:\s*[.:\-–]?\s*[^\t]*)?$/i);
  if (!m || s.length > 115) return 0;
  return roman[m[1].toUpperCase()] || Number(m[1]);
}
function splitBlocks(raw: string): string[] {
  const blocks: string[] = [];
  for (const chunk of raw.replace(/\r\n?/g, '\n').split(/\n\s*\n+/)) {
    let pending: string[] = [];
    const flush = () => { if (pending.length) blocks.push(pending.join(' ').replace(/\s+/g, ' ').trim()); pending = []; };
    for (const line of chunk.split('\n')) {
      const str = line.trim();
      if (!str) { flush(); continue; }
      if(isSourceTable(str)){flush();blocks.push(str);continue;}
      if(isTocEntry(str)){flush();continue;}
      const h = headingText(str);
      const abstractHeading=localAbstractHeading(h);
      if(abstractHeading){flush();blocks.push(abstractHeading.language==='abstrakEnglish'?'ABSTRACT':'ABSTRAK');if(abstractHeading.rest)blocks.push(abstractHeading.rest);continue;}
      if (getChapter(str) || introBoundary.test(h) || methodBoundary.test(h) || isTOC(h) || isBibliography(h) || isBackMatter(h) || isAdvice(h) || isAdviceIntro(str) || isCoreHeading(h) || isDiscussionTopic(h) || isNumbered(str) || isAbstract(h) || isFrontMatterEnd(h) || isCombinedResults(h) ||
          (h.length < 115 && sectionHeader(h))) { flush(); blocks.push(str); }
      else pending.push(str);
    }
    flush();
  }
  return blocks.filter(Boolean);
}
function score(block: Block, section: Section): number {
  const t = norm(block.text);
  const n = words(block.text);
  let score = n >= 30 && n <= 270 ? 2 : n > 270 ? 1 : 0;
  if (section === 'hasil' || section === 'pembahasan') {
    if (/wawancara|narasumber|informan|observasi|temuan|hasil penelitian|data lapangan|partisipan|responden|persentase/.test(t)) score += 5;
    if (/^(?:menurut|berdasarkan hasil|dari hasil|hasil wawancara)/.test(t)) score += 2;
  }
  if (section === 'metode' && /metode|lokasi|sumber data|teknik|instrumen|analisis|pengumpulan data|pendekatan/.test(t)) score += 3;
  if (section === 'pendahuluan' && /latar belakang|tujuan penelitian|rumusan masalah|penelitian terdahulu|gap|konteks/.test(t)) score += 3;
  if (section === 'kesimpulan' && /kesimpulan|simpulan|penelitian ini|temuan/.test(t)) score += 3;
  if (block.chapter === 2) score -= 2; // Theory should not bury actual field data.
  if (/^\s*(?:gambar|tabel|foto)\s+\d+|\.{3,}\s*\d+\s*$/.test(t)) score -= 8;
  return score;
}
function selectOriginalBlocks(pool: Block[], budget: number, section: Section, preferred?:Set<string>): Block[] {
  if (budget <= 0 || !pool.length) return [];
  const candidates = pool.filter(b => (words(b.text) >= 6 || (/\p{L}{2}/u.test(b.text) && /[.!?](?:\[\^\d+\])*$/.test(b.text))) && !/\.{3,}\s*\d+\s*$/.test(b.text));
  if (!candidates.length) return [];
  // Preserve the beginning and ending of each source section whenever they fit;
  // fill the remaining space from most informative original paragraphs.
  const ranked = candidates.map((b, i) => ({ b, i, rank: score(b, section) + (preferred?.has(norm(b.text.replace(/\[\^\d+\]/g,'')))?12:0) + (i === 0 ? 5 : 0) + (i === candidates.length - 1 ? 2 : 0) }));
  ranked.sort((a, b) => b.rank - a.rank || a.i - b.i);
  const kept = new Set<number>();
  let count = 0;
  for (const candidate of ranked) {
    const size = words(candidate.b.text);
    if (count + size > budget && kept.size > 0) continue;
    if (size > budget && kept.size === 0) continue;
    kept.add(candidate.b.sourceIndex);
    count += size;
  }
  if(!kept.size&&ranked.length){
    // Never cut a long source paragraph mid-sentence just to satisfy an estimated budget.
    const smallest=[...ranked].sort((a,b)=>words(a.b.text)-words(b.b.text)||b.rank-a.rank||a.i-b.i)[0];
    kept.add(smallest.b.sourceIndex);
  }
  return candidates.filter(b => kept.has(b.sourceIndex));
}

// A Likert table totals responses across questions. An item frequency summed
// across those rows cannot be reported as that many individual participants.
function conflictingResponseCount(tableText: string, prose: string): {count:number; perItem:number} | undefined {
  const counts = [...prose.matchAll(/\b(\d+)\s+(?:mahasiswa|responden|siswa|peserta)\s+(?:menyatakan|menjawab|memilih)\s+(?:sangat\s+|tidak\s+)?(?:setuju|netral)/gi)];
  if (!counts.length) return;
  const rows = decodeSourceTable(tableText);
  if (!rows || !rows[0].some(c => /^(?:SS|sangat setuju)$/i.test(c.text))) return;
  const items = rows.filter(row => /^\d+$/.test(row[0].text));
  const total = rows.at(-1);
  if (items.length < 2 || !total || !/^(?:jumlah|total)$/i.test(total[0].text)) return;
  const perItem = Number(items[0].at(-1)?.text);
  if (!Number.isSafeInteger(perItem) || perItem <= 0 || !items.every(row => Number(row.at(-1)?.text) === perItem) ||
      Number(total.at(-1)?.text) !== perItem * items.length) return;
  const count = counts.map(m => Number(m[1])).find(n => n > perItem && total.slice(1,-1).some(cell => cell.text === String(n)));
  if (count) return {count,perItem};
}

// Only omit a thesis-only subsection when both boundaries can be located.
function articleBlocks(pool: Block[], section: Section, warnings: string[]): Block[] {
  const heading = (b: Block) => headingText(b.text);
  const introAdmin = /^(?:kegunaan penelitian|sistematika (?:penulisan|pembahasan)|definisi istilah)$/i;
  const introResume = /^(?:rumusan masalah|fokus penelitian|tujuan penelitian|hipotesis penelitian|ruang lingkup penelitian|(?:kajian )?penelitian terdahulu)$/i;
  const profile = /^(?:profil|gambaran umum)\s+(?!responden\b|informan\b|partisipan\b)[\p{L}\p{N} .-]{2,70}$/iu;
  const empiricalStart = /^(?:de(?:k)?skripsi data (?:penelitian|responden)|karakteristik responden|penyajian data|temuan penelitian|hasil pengujian hipotesis)$/i;
  const kept: Block[] = [];
  let criteria = false;
  for (let i = 0; i < pool.length; i++) {
    const block = pool[i], h = heading(block);
    const intro = section === 'pendahuluan' && block.chapter === 1 && introAdmin.test(h);
    const background = section === 'hasil' && profile.test(h);
    if (intro || background) {
      let end = i + 1;
      while (end < pool.length && pool[end].chapter === block.chapter &&
        !(intro ? introResume : empiricalStart).test(heading(pool[end]))) end++;
      const bounded = end < pool.length && pool[end].chapter === block.chapter;
      // Distinguish organizational background from a study whose findings are profiles.
      const context = pool.slice(i + 1, end);
      if (bounded && (intro || (context.some(b => /^(?:visi (?:dan|&) misi|sejarah)\b/i.test(heading(b))) &&
        !context.some(b => /(?:hasil wawancara|berdasarkan observasi|menurut informan)/i.test(b.text))))) {
        i = end - 1;
        continue;
      }
    }
    if (section === 'metode' && /\bkriteria\b.*(?:sampel|responden|informan|inklusi|eksklusi)/i.test(h) && /[:：]$/.test(h)) {
      criteria = true;
    } else if (criteria && (isCoreHeading(h) || words(h) > 18 || /^(?:dalam penelitian|berdasarkan|untuk menentukan)\b/i.test(h))) {
      criteria = false;
    }
    if (section === 'hasil' && isSourceTable(pool[i-1]?.text || '')) {
      const conflict = conflictingResponseCount(pool[i-1].text,block.text);
      if (conflict) {
        const label = pool.slice(Math.max(i-5,0),i-1).reverse().find(b => /^tabel\s+\d/i.test(b.text))?.text || 'tabel hasil';
        warnings.push(label + ': periksa narasi sumber yang menyebut ' + conflict.count + ' orang. Tabel mencatat ' + conflict.perItem + ' jawaban per butir; baris jumlah menjumlahkan beberapa butir.');
        if (!/\[\^\d+\]/.test(block.text) && block.text.split(/[.!?]+/).filter(t=>t.trim()).every(t=>/\b(?:menjawab|menyatakan|memilih)\b/i.test(t))) continue;
      }
    }
    const tableTitle = isSourceTable(pool[i+1]?.text || '') && /^(?:tabel)\s+\d/i.test(pool[i-1]?.text || '');
    // Flattened drawing labels can repeat verbatim without spaces between variables.
    if (section === 'metode' && /^(.{15,})\1$/u.test(h) && /\([XY]\d*\)\p{L}/u.test(h)) {
      // Remove the detached caption and its lead-in only for this missing diagram.
      const caption = /^gambar\s+\d/i.test(headingText(kept.at(-1)?.text || '')) ? kept.length - 1 :
        /^gambar\s+\d/i.test(headingText(kept.at(-2)?.text || '')) ? kept.length - 2 : -1;
      if (caption >= 0 && kept.length - caption <= 2) {
        kept.splice(caption);
        if (kept.length && /(?:sebagai berikut|berikut ini)\s*[:：]$/i.test(kept[kept.length-1].text)) kept.pop();
      }
      continue;
    }
    if (isUsefulBlock(block) || tableTitle || (criteria && /\p{L}/u.test(h))) {
      // In a mixed paragraph, retain the author's actual procedure and all
      // citations attached to it. A definition alone is never cut this way.
      if (section === 'metode' && /^(?:populasi|sampel|instrumen penelitian|data (?:primer|sekunder)|uji \p{L}+) (?:adalah|merupakan)\b/iu.test(h)) {
        const evidence = block.text.match(/[.!?](?:\[\^\d+\])*\s+(?=(?:pada penelitian ini|dalam penelitian ini|adapun teknik pengambilan sampel)\b)/i);
        if (evidence?.index !== undefined && !/\[\^\d+\]/.test(block.text.slice(0,evidence.index+evidence[0].length)) && !/\d/.test(block.text.slice(0,evidence.index).replace(/\[\^\d+\]/g,''))) {
          kept.push({...block,text:block.text.slice(evidence.index+evidence[0].length)});
          continue;
        }
      }
      kept.push(block);
    }
  }
  return kept;
}

function condenseSection(blocks: Block[], key: Section, budget: number, geminiPriority?:Set<number>): Block[] {
  const cost = (block: Block) => {
    const rows = decodeSourceTable(block.text);
    if (!rows) return words(block.text) + 7;
    return 40 + rows.reduce((sum, row) => sum + Math.max(19, ...row.map(cell => words(cell.text) * row.length)), 0);
  };
  // Short research sections keep their complete method, findings and advice.
  if (blocks.reduce((sum, block) => sum + cost(block), 0) <= Math.max(300, budget)) return blocks;

  const caption = /^(?:tabel|table)\s+\d/i;
  const image = /^(?:gambar|bagan|grafik)\s+\d/i;
  const source = /^sumber\s*:/i;
  const heading = (text: string) => isCoreHeading(headingText(text)) || isDiscussionTopic(headingText(text)) || isAdvice(headingText(text));
  const units: { parts: Block[]; weight: number; rank: number; index: number }[] = [];
  let labels: Block[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const text = block.text;
    const next = () => blocks[i + 1]?.text || '';
    if (image.test(text) || source.test(text)) {
      labels = [];
      continue;
    }
    if (caption.test(text)) {
      // A caption may have a second title line. Only keep it with a native table.
      if (isSourceTable(next()) || isSourceTable(blocks[i + 2]?.text || '')) labels.push(block);
      continue;
    }
    if (heading(text) || (isSourceTable(next()) && words(text) <= 22)) {
      labels.push(block);
      continue;
    }

    const group = [...labels, block];
    labels = [];
    let rank = score(block, key);
    if (isSourceTable(text)) {
      const title = group.slice(0, -1).map(part => part.text).join(' ');
      const diagnostic = /glejser|heteroskedastisitas|autokorelasi|normalitas|multikolinearitas/i.test(title);
      const mainResult = /regresi|uji (?:t|f)\b|determinasi|hipotesis|anova/i.test(title);
      rank = key === 'hasil' && mainResult && !diagnostic ? 32 : -3;
      if (source.test(next())) group.push(blocks[++i]);
      if (/\btabel\b.{0,24}\b(?:di\s*atas|tersebut)/i.test(next())) group.push(blocks[++i]);
    } else {
      if(interviewLead(text)&&/^[“"‘]/.test(next()))group.push(blocks[++i]);
      if(verseLead(text)&&/\p{Script=Arabic}/u.test(next())){group.push(blocks[++i]);if(/^Artinya\s*:/i.test(next()))group.push(blocks[++i]);}
      if (/[:：]$/.test(text)&&group.at(-1)===block) {
        while (next() && words(next()) <= 18 && !heading(next()) && !isSourceTable(next()) &&
          !caption.test(next()) && !image.test(next()) && !source.test(next()) && !/[:：]$/.test(next())) {
          group.push(blocks[++i]);
        }
        if (group.at(-1) === block) continue;
      }
      if (words(text) < 8 && !/\[\^\d+\]/.test(text) && group.length === 1 && key === 'pendahuluan') continue;
      if (/^(?:jika|apabila|dasar pengambilan|secara umum|hipotesis penelitian adalah)/i.test(text)) rank -= 12;
      if (/(?:grafik|tabel|gambar) (?:di\s*atas|tersebut)/i.test(text)) rank -= 12;
      if (key === 'pendahuluan' && (units.length === 0 || /pra-survei|kesenjangan|belum konsisten|penelitian ini (?:bertujuan|difokuskan)/i.test(text))) rank += 18;
      if ((key==='hasil'||key==='pembahasan')&&/\b(?:penelitian yang saya kaji|persamaan (?:dan|serta) perbedaan penelitian|penelitian terdahulu|perbedaan antara (?:artikel|penelitian) ini)\b/i.test(text))rank-=18;
      if ((key==='hasil'||key==='pembahasan')&&/\b(?:analisis yuridis|berdasarkan ketentuan|implikasi hukum|akibat hukum|kedudukan hukum|putusan mahkamah|berdasarkan pasal)\b/i.test(text))rank+=10;
      if (key === 'metode') {
        if (/penelitian ini menggunakan|teknik pengambilan sampel|skala pengukuran|purposive sampling/i.test(text)) rank += 15;
        if (/jumlah minimal sampel|kriteria (?:sampel|responden)|\b\d[\d.]* (?:mahasiswa|responden|informan)|skor yang tinggi/i.test(text)) rank += 28;
      }
      if (key === 'hasil' && /\d/.test(text) && /diperoleh|sebesar|signifikan|ditemukan/i.test(text)) rank += 14;
      if (key === 'pembahasan' && /sejalan|selaras|berbeda dengan|hasil penelitian ini/i.test(text)) rank += 8;
      if (key === 'pembahasan' && group.some(part => isDiscussionTopic(headingText(part.text)))) rank += 17;
      if (key === 'kesimpulan' && isConclusionFinding(block)) rank += 10;
    }
    units.push({ parts: group, weight: group.reduce((sum, part) => sum + cost(part), 0), rank, index: units.length });
  }
  if (!units.length) return [];
  const chosen = new Set<number>();
  let remaining = budget;
  const ranked = [...units].sort((a, b) => b.rank - a.rank || a.index - b.index);
  for (const unit of ranked) {
    if (unit.weight > remaining) continue;
    chosen.add(unit.index);
    remaining -= unit.weight;
  }
  // Retain at least one complete source passage if every unit exceeds the budget.
  if (!chosen.size) {
    const passage = ranked.find(unit => unit.parts.some(part => !isSourceTable(part.text) && words(part.text) >= 14));
    chosen.add((passage || ranked[0]).index);
  }
  // Keep the local evidence floor; Gemini may recover relevant missing units,
  // never delete original tables, findings or footnotes selected by local QC.
  if(geminiPriority?.size){
    let extra=Math.max(180,Math.floor(budget*.15));
    for(const unit of units.filter(u=>!chosen.has(u.index)&&u.parts.some(p=>geminiPriority.has(p.sourceIndex)))){
      if(unit.weight>extra)continue;
      chosen.add(unit.index);extra-=unit.weight;
    }
  }
  const selected = new Set(units.filter(unit => chosen.has(unit.index)).flatMap(unit => unit.parts));
  // A later paragraph may survive when the first paragraph below its heading does not.
  if (key === 'pembahasan') {
    let topic: Block | undefined;
    for (const block of blocks) {
      if (isDiscussionTopic(headingText(block.text))) topic = block;
      else if (topic && selected.has(block)) selected.add(topic);
    }
  }
  return blocks.filter(block => selected.has(block));
}

/** Resolve shortened notes using original anchor order, never article selection order. */
export function resolveOriginalNotes(raw: string, notes: Record<string, string>, warnings?:Map<string,string>, keepUnresolved=false): Record<string, string> {
  const ids=[...new Set([...raw.replace(/^\[\^\d+\]:.*$/gm,'').matchAll(/\[\^(\d+)\]/g)].map(m=>m[1]))];
  // A shortened title or op. cit. can be expanded only when a unique original
  // earlier footnote supplies the complete publication, never from thesis bibliography.
  const expanded=expandAttestedBookNotes(ids,notes);
  const key=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const history=new Map<string,{author:string;head:string;publication:string}>();
  for(const id of ids){
    const raw=(notes[id]||'').replace(/\s+/g,' ').trim();
    const book=raw.match(/^(.+?)\s*\(([^()]+:\s*[^()]+,\s*(?:18|19|20)\d{2}[a-z]?)\)\s*(?:[,;:]\s*(?:(?:hlm|hal)\.?\s*)?\d+(?:\s*[-–]\s*\d+)?)?\s*\.?$/i);
    if(book&&book[1].includes(',')){
      const publication=book[1]+' ('+book[2]+')';
      history.set(key(publication),{author:key(book[1].split(',')[0]),head:key(book[1]),publication});
      continue;
    }
    const shortened=raw.match(/^(.+?),\s*(.+?)\s*,\s*(?:(?:hlm|hal)\.?\s*)?(\d+(?:\s*[-–]\s*\d+)?)\.?$/i);
    if(!shortened||/\b(?:18|19|20)\d{2}\b/.test(raw))continue;
    const [,name,title,page]=shortened, a=key(name), t=key(title);
    const op=/^(?:op|loc)\s*cit$/.test(t);
    if(!a||(!op&&t.length<5))continue;
    const candidates=[...history.values()].filter(item=>item.author===a&&(op||item.head.startsWith(a+' '+t)));
    if(candidates.length===1)expanded[id]=candidates[0].publication+', '+page+'.';
  }
  const resolved=resolveLink6Notes(ids.map(id=>({footnoteIds:[id]})),new Map(Object.entries(expanded)),warnings);
  return Object.fromEntries(ids.filter(id=>resolved.has(id)||(keepUnresolved&&notes[id]?.trim())).map(id=>[id,resolved.get(id)?.text||unresolvedNoteText(notes[id])]));
}

export interface ExtractiveOptions { academicQuality?:boolean; selectionScale?: number; preferredParagraphs?: Partial<Record<Section,Set<string>>>; geminiPriority?:GeminiSelection; collectCandidate?:(candidate:PlanningCandidate)=>void; }
export function buildExtractiveArticle(input: SkripsiInput, options: ExtractiveOptions = {}): { article: JournalArticle; warnings: string[] } {
  const raw = input.rawText || '';
  if (raw.trim().length < 150) throw new Error('Naskah terlalu pendek atau gagal dibaca.');
  // Markdown definitions are citation metadata, even when they follow the bibliography.
  const blocks = splitBlocks(raw.replace(/^\[\^\d+\]:[^\r\n]*/gm, ''));
  const warnings: string[] = [];
  const tagged: Block[] = [];
  let chapter = 0;
  let active: Label = 'ignore';
  let insideTOC = false;
  const realChapter=(index:number)=>{
    const next=blocks.findIndex((b,i)=>i>index&&!!getChapter(b));
    return blocks.slice(index+1,Math.min(next<0?blocks.length:next,index+24)).some(proseEvidence);
  };
  const frontToc=blocks.findIndex(b=>isTOC(headingText(b)));
  const confirmedStart=frontToc<0?-1:blocks.findIndex((b,i)=>i>frontToc&&getChapter(b)===1&&realChapter(i));
  let bibliographyFinished = false;
  let sawBodyChapter = false;
  let sawDiscussion = false;
  let combinedResults = false;
  let chapterRole: Label = 'ignore';
  let sawAbstract = false;
  let inAdvice = false;
  const chapterSection = (number: number): Label => number === 1 || number === 2 ? 'pendahuluan' : number === 3 ? 'metode' : number === 4 ? 'hasil' : number === 5 ? 'kesimpulan' : 'ignore';

  for (let index = 0; index < blocks.length; index++) {
    const text = blocks[index];
    const h = headingText(text);
    if (bibliographyFinished) break; // No appendix can re-open chapters or bibliography.
    if (isTOC(h)) { if (!sawBodyChapter) { insideTOC = true; active = 'ignore'; } continue; }
    if (active === 'daftarPustaka' && (isBackMatter(h)||isSourceTable(text))) { bibliographyFinished = true; break; }
    if (chapterRole === 'kesimpulan' && isAppendix(h)) { bibliographyFinished = true; break; }
    if (active !== 'daftarPustaka' && chapterRole === 'kesimpulan' && (isAdvice(h)||isAdviceIntro(text))) {
      inAdvice=true; active='kesimpulan';
      tagged.push({text,sourceIndex:index,chapter,section:active,advice:true});
      continue;
    }
    if(active==='daftarPustaka'){
      if(!isBibliography(h)&&!/\.{3,}\s*(?:\d+|[ivxlcdm]+)\s*$/i.test(text))tagged.push({text,sourceIndex:index,chapter,section:active});
      continue;
    }
    const number = getChapter(text);
    if (number) {
      if (insideTOC) {
        // In a TOC, BAB entries have page leaders or do not have following prose.
        // An actual BAB must be followed soon by substantive body text.
        if ((confirmedStart>=0&&index<confirmedStart)||!realChapter(index)) continue;
        insideTOC = false;
      }
      sawBodyChapter = true;
      chapter = number;
      inAdvice = false;
      const inlineTitle = normalizeChapterHeading(text).replace(/^BAB\s+(?:VIII|VII|VI|IV|III|II|V|I|[1-8])\b\s*[:.\-–—]?\s*/i, '');
      const title = headingText((inlineTitle || blocks[index + 1] || '').trim());
      combinedResults = isCombinedResults(title);
      chapterRole = combinedResults ? 'hasil' : sectionHeader(title) || chapterSection(chapter);
      active = chapterRole;
      if (active === 'pembahasan') sawDiscussion = true;
      continue;
    }
    if (insideTOC) continue;
    if(!sawBodyChapter&&isFrontMatterEnd(h)){active='ignore';continue;}
    if (isBibliography(h)) {
      // Ignore any bibliography mention in front-matter TOC; real bibliography is after the body.
      if (!sawBodyChapter || (chapterRole !== 'kesimpulan' && chapter < 4)) continue;
      active = 'daftarPustaka';
      continue;
    }
    if (isAbstract(h)) { if(!sawBodyChapter){active=localAbstractHeading(h)!.language;sawAbstract=true;}else active='ignore'; continue; }
    if(chapterRole==='hasil'&&isCombinedResults(h)){active='hasil';combinedResults=true;continue;}
    const section = h.length < 115 ? sectionHeader(h) : null;
    if(sawBodyChapter&&chapterRole==='pendahuluan'&&chapter===1){
      if(methodBoundary.test(h)){active='metode';continue;}
      if(introBoundary.test(h)||/^definisi\s+op(?:e|ra)rasional$/i.test(h)||/^definisi\s+oprasional$/i.test(h)){active='pendahuluan';if(!isCoreHeading(h))continue;}
    }
    if (section && sawBodyChapter) {
      // A title like "latar belakang" in a bibliography is not a new article section.
      if (section === chapterRole || (chapterRole === 'hasil' && section === 'pembahasan') || (chapterRole==='pembahasan'&&section==='hasil')) {
        active = section;
        if (section === 'kesimpulan') inAdvice=false;
        if (section === 'pembahasan') sawDiscussion = true;
      }
      continue;
    }
    if (active === 'ignore') continue;
    if (isSourceTable(text) && !sectionNames.includes(active as Section)) continue;
    if (/^(?:daftar\s+(?:tabel|gambar|isi)|halaman\s+\d+|nomor\s+halaman)\b/i.test(h)) continue;
    if (/\.{3,}\s*(?:\d+|[ivxlcdm]+)\s*$/i.test(text)) continue;
    if (combinedResults && active === 'hasil' && beginsDiscussion(text) && tagged.some(b => b.chapter === chapter && b.section === 'hasil' && words(b.text) >= 6)) {
      active = 'pembahasan';
      sawDiscussion = true;
      warnings.push('Hasil dan Pembahasan dipisahkan berdasarkan kalimat pembuka analisis pada bab hasil penelitian. Periksa batas kedua bagian.');
    }
    tagged.push({ text, sourceIndex: index, chapter, section: active, advice: inAdvice });
  }
  if (!sawBodyChapter) throw new Error('BAB skripsi sebenarnya tidak terdeteksi. Periksa struktur heading BAB I–V.');
  // Gemini can confirm a locally eligible discussion boundary only when no
  // explicit discussion was found. All blocks retain native source indices.
  const eligible=new Set<number>();
  if(!sawDiscussion){
    for(let i=1;i<tagged.length;i++){
      const b=tagged[i];
      if(b.section!=='hasil'||!possibleDiscussionStart(b.text))continue;
      if(!tagged.slice(0,i).some(p=>p.chapter===b.chapter&&p.section==='hasil'&&isSubstantive(p.text)))continue;
      eligible.add(b.sourceIndex);
    }
    const boundary=options.geminiPriority?.discussionStartId;
    if(boundary!==undefined&&eligible.has(boundary)){
      const first=tagged.find(b=>b.sourceIndex===boundary)!;
      for(const b of tagged)if(b.chapter===first.chapter&&b.section==='hasil'&&b.sourceIndex>=boundary)b.section='pembahasan';
      sawDiscussion=true;
      warnings.push('Hasil dan Pembahasan dipisahkan menggunakan batas sumber yang dikonfirmasi Gemini; periksa kesesuaiannya.');
    }
  }
  // In doctrinal research, findings and legal analysis are often interleaved
  // in one BAB. Use the first actual analytical transition, never generated prose.
  if(!sawDiscussion){
    const methodText=tagged.filter(b=>b.section==='metode').map(b=>b.text).join(' ');
    if(/\b(?:yuridis[-\s]+normatif|hukum normatif|penelitian normatif|doktrinal|normative legal research)\b/i.test(methodText)){
      const findings=tagged.filter(b=>b.section==='hasil');
      const transition=findings.find((b,i)=>i>0&&findings.slice(0,i).some(x=>proseEvidence(x.text))&&proseEvidence(b.text)&&
        /\b(?:teori|perspektif|secara (?:yuridis|gramatikal|konseptual|sistematis)|dalam kerangka|dari sudut|implikasi hukum|analisis)\b/i.test(b.text)&&
        /^(?:dalam|dari|jika|secara|menurut|berdasarkan|kedudukan|teori|analisis|putusan|perubahan)\b/i.test(b.text)&&
        findings.slice(i+1).some(x=>proseEvidence(x.text)));
      if(transition){
        for(const b of findings)if(b.chapter===transition.chapter&&b.sourceIndex>=transition.sourceIndex)b.section='pembahasan';
        sawDiscussion=true;
        warnings.push('Hasil dan Pembahasan dipisahkan pada paragraf analisis hukum asli; periksa batas bila diperlukan.');
      }
    }
  }
  const byLabel = (label: Label) => tagged.filter(b => b.section === label);
  // 16-page baseline; adjustable only by selecting MORE or FEWER ORIGINAL blocks.
  const scale = Math.max(0.25, Math.min(3, options.selectionScale ?? 1));
  const frontWords=byLabel('abstrakIndo').reduce((n,b)=>n+words(b.text),0)+Math.max(250,byLabel('abstrakEnglish').reduce((n,b)=>n+words(b.text),0));
  // Reserve bibliography space from source notes, not the often very long thesis bibliography.
  const referenceWords=Math.min(500,Math.round(Object.keys(input.sourceFootnotes||{}).length*8));
  const totalBudget=fallbackBodyBudget(input.targetLengthPages||16,frontWords,referenceWords);
  const articleBudget = Math.max(totalBudget,(input.targetLengthPages || 16)*205);
  const budget: Record<Section, number> = { pendahuluan: totalBudget*.17, metode: totalBudget*.12, hasil: totalBudget*.32, pembahasan: totalBudget*.30, kesimpulan: totalBudget*.09 };
  const sections: Record<Section, string> = { pendahuluan: '', metode: '', hasil: '', pembahasan: '', kesimpulan: '' };
  const share = { pendahuluan: .21, metode: .15, hasil: .29, pembahasan: .26, kesimpulan: .09 };
  for (const key of sectionNames) {
    const pool = byLabel(key);
    let selected:Block[];
    if(key==='pendahuluan'){
      const essential=articleBlocks(pool.filter(b=>b.chapter!==2),key,warnings);
      const optional=pool.filter(b=>b.chapter===2);
      const remaining=Math.max(0,Math.round(budget[key]*scale)-essential.reduce((n,b)=>n+words(b.text),0));
      selected=[...essential,...selectOriginalBlocks(optional,remaining,key,options.preferredParagraphs?.[key])].sort((a,b)=>a.sourceIndex-b.sourceIndex);
    }else{
      selected=articleBlocks(pool,key,warnings);
    }
    if(options.academicQuality)selected=dedupeOriginal(selected);
    const planningPool=selected;
    if (key === 'kesimpulan') {
      // Keep findings and recommendations independently so one cannot displace the other.
      const closingBudget = Math.max(650, articleBudget * share[key] * scale);
      if (selected.reduce((sum, block) => sum + words(block.text), 0) > closingBudget) {
        const advice = selected.filter(block => block.advice);
        selected = [
          ...condenseSection(selected.filter(block => !block.advice), key, closingBudget * (advice.length ? .75 : 1),options.geminiPriority),
          ...condenseSection(advice, key, closingBudget * .25,options.geminiPriority),
        ];
      }
    } else {
      selected = condenseSection(selected, key, articleBudget * share[key] * scale,options.geminiPriority);
    }
    if(options.academicQuality)selected=recoverCoverage(planningPool,selected,key);
    if(key==='kesimpulan'&&!selected.some(isConclusionFinding))selected=[];
    if(key==='kesimpulan'&&selected.length&&pool.some(b=>b.advice)&&!selected.some(b=>b.advice&&!isAdvice(headingText(b.text))&&!isAdviceIntro(b.text)))warnings.push('Saran pada sumber belum memiliki isi yang dapat dikenali.');
    // Preserve short valid findings; reject isolated table labels as section content.
    if(key!=='kesimpulan'&&!selected.some(b=>isSubstantive(b.text)&&!isCoreHeading(headingText(b.text))))selected=[];
    if(!selected.length){const recovery=planningPool.filter(b=>proseEvidence(b.text)&&(key!=='kesimpulan'||isConclusionFinding(b)));if(recovery.length)selected=[recovery[0]];}
    if(options.collectCandidate){
      const retained=new Set(selected.map(b=>b.sourceIndex));
      for(const b of planningPool){
        if(isSourceTable(b.text)||!isSubstantive(b.text))continue;
        options.collectCandidate({id:b.sourceIndex,section:key,text:b.text.replace(/\[\^\d+\]/g,''),retained:retained.has(b.sourceIndex),...(eligible.has(b.sourceIndex)?{discussionBoundary:true}:{})});
      }
    }
    sections[key] = selected.map(b => b.text).join('\n\n');
    if (!selected.length) warnings.push(`Bagian ${key.toUpperCase()} tidak tersedia; tidak membuat teks pengganti.`);
  }
  warnings.push('Artikel disusun dari kelompok paragraf dan tabel sumber sesuai target panjang. Periksa kecukupan bukti tiap bagian.');
  if (!sawDiscussion) warnings.push('Heading PEMBAHASAN tidak ditemukan; tidak membuat pembahasan rekaan.');
  if (!sawAbstract) warnings.push('Abstrak asli tidak ditemukan.');
  let cleanIndo=cleanLocalAbstract(byLabel('abstrakIndo').map(b=>b.text),input.metadata.nama);
  let cleanEnglish=cleanLocalAbstract(byLabel('abstrakEnglish').map(b=>b.text),input.metadata.nama);
  if(cleanIndo.body.trim().split(/\s+/).length<20){
   const recovered=recoverLocalAbstract(raw,input.metadata.nama,'abstrakIndo');
   if(recovered.body){cleanIndo=recovered;warnings.push('Abstrak Indonesia dipulihkan dari bagian awal naskah asli.');}
  }
  if(!cleanEnglish.body.trim()){
   const recovered=recoverLocalAbstract(raw,input.metadata.nama,'abstrakEnglish');
   if(recovered.body)cleanEnglish=recovered;
  }
  if(!cleanIndo.body.trim()){
   const draft=sourceExcerptAbstract(sections);
   if(draft){cleanIndo={body:draft,keywords:cleanIndo.keywords};warnings.push('DRAF ABSTRAK INDONESIA — abstrak asli belum dikenali; isi disusun dari paragraf asli pendahuluan, metode, hasil, dan/atau kesimpulan tanpa fakta baru. Wajib periksa dan sunting sebelum publikasi.');}
  }

  const sourceFootnotes: Record<string, string> = { ...(input.sourceFootnotes || {}) };
  for (const match of raw.matchAll(/^\[\^(\d+)\]:\s*(.+)$/gm)) if (!sourceFootnotes[match[1]]) sourceFootnotes[match[1]] = match[2];
  const noteWarnings=new Map<string,string>();
  const resolvedNotes = resolveOriginalNotes(raw, sourceFootnotes,noteWarnings,true);
  const footnotes: FootnoteItem[] = [];
  const occurrences = new Map<string,number>();
  for (const key of sectionNames) {
    sections[key] = sections[key].replace(/\[\^(\d+)\]/g, (_marker,oldId:string) => {
      const source = resolvedNotes[oldId];
      if(noteWarnings.has(oldId))warnings.push('Footnote asli '+oldId+': '+noteWarnings.get(oldId));
      if(source?.startsWith('[Rujukan singkat asli'))warnings.push('Footnote asli '+oldId+': sumber singkatan perlu verifikasi.');
      if(!source?.trim())throw new Error('Catatan kaki [^'+oldId+'] tidak memiliki sumber lengkap. Periksa dokumen asli; sistem tidak menebak sumber.');
      const occurrence=(occurrences.get(oldId)||0)+1;occurrences.set(oldId,occurrence);
      const next=footnotes.length+1;
      footnotes.push({id:'source_'+oldId+(occurrence>1?'_occ'+occurrence:''),number:next,text:source,sectionId:key});
      return '[^'+next+']';
    });
  }
  if (!footnotes.length) warnings.push('Tidak ada footnote asli tertaut dalam paragraf terpilih.');
  const metadata: JournalMetadata = { ...input.metadata };
  if (!metadata.judul?.trim()) {
    metadata.judul = 'ARTIKEL ILMIAH HASIL PENELITIAN';
  }
  const article: JournalArticle = {
    id: `extractive_${Date.now()}`, createdAt: new Date().toISOString(), metadata, extractive: true,
    abstract: { abstrakIndo: cleanIndo.body, abstrakEnglish: cleanEnglish.body,
      keywordsIndo: cleanIndo.keywords, keywordsEnglish: cleanEnglish.keywords },
    ...sections, daftarPustaka: [], bibliographyMode: 'footnotes', footnotes,
  };
  const cleaned=cleanArticleResults(article);
  const synced=syncArticleReferences(cleaned,[]);
  cleaned.daftarPustaka=synced.references;
  warnings.push(...synced.unmatched);
  if(synced.primarySources.length) warnings.push('Sumber primer dipertahankan sesuai catatan kaki asli. Periksa cara penulisan sumber primer menurut pedoman jurnal.');
  if(!synced.references.length)warnings.push('Tidak ada rujukan publikasi yang dapat dibentuk dari footnote artikel. Sitasi nama-tahun tanpa catatan kaki perlu dilengkapi secara manual.');
  assertArticleFromSource(cleaned, raw, sourceFootnotes);
  if(options.academicQuality)warnings.push(...academicAudit(cleaned,byLabel('metode').map(b=>b.text).join(' '),[...byLabel('hasil'),...byLabel('pembahasan')].map(b=>b.text).join(' '),byLabel('kesimpulan').map(b=>b.text).join(' ')));
  return { article:cleaned, warnings };
}

export function assertArticleFromSource(article: JournalArticle, rawText: string, sourceFootnotes: Record<string, string> = {}): string[] {
  const warnings: string[] = [];
  if (!rawText || !article) return warnings;
  const withoutMarkers = (text: string) => norm(text.replace(/\[\^\d+\]/g, ''));
  const source = withoutMarkers(rawText);
  for (const section of sectionNames) {
    for (const paragraph of String(article[section] || '').split(/\n\s*\n/)) {
      const expected = withoutMarkers(paragraph);
      if (expected && !source.includes(expected)) {
        throw new Error('Paragraf '+section+' tidak dapat diverifikasi terhadap naskah sumber.');
      }
    }
  }
  const resolved = resolveOriginalNotes(rawText, sourceFootnotes,undefined,true);
  for (const note of article.footnotes || []) {
    const match = /^source_(\d+)(?:_occ\d+)?$/.exec(note.id);
    if (!match || !resolved[match[1]] || norm(note.text) !== norm(resolved[match[1]])) {
      throw new Error('Catatan kaki tidak dapat diverifikasi terhadap sumber asli: ' + note.number);
    }
  }
  return warnings;
}
