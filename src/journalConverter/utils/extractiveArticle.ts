import {isSourceTable} from './sourceTable';
import {syncArticleReferences} from './referenceSync';
import {isThesisResultsHeading,cleanArticleResults} from '../../lib/articleStructureGuard';
import {isFrontMatterEnd,fallbackBodyBudget,cleanLocalAbstract,localAbstractHeading,recoverLocalAbstract,sourceExcerptAbstract} from '../../lib/articleFallbackGuards';
import {bibliographyHeading,joinBibliographyParts,normalizeChapterHeading,resolveLink6Notes,unresolvedNoteText} from '../../lib/link6Quality';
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
const headingText = (s: string) => s.replace(/^#+\s*/, '').replace(/^(?:\d+(?:\.\d+)*[.)]?|[A-E][.)])\s+/, '').trim();
const isTOC = (s: string) => /^daftar\s+(?:isi|tabel|gambar|lampiran|bagan)\b/i.test(s);
const isAppendix = (s: string) => /^(?:pernyataan\s+keaslian\s+(?:tulisan|skripsi|karya(?:\s+ilmiah)?)|surat\s+keaslian\s+tulisan|pedoman\s+(?:wawancara|observasi|dokumentasi)|dokumentasi\s+penelitian)\s*[:.]?$/i.test(s) || /^(?:Lampiran|LAMPIRAN|Appendix|APPENDIX)(?:\s+\p{Lu}[\p{L}\p{M}-]*){1,8}$/u.test(s) || /^(?:lampiran(?:-lampiran)?|appendix)(?:\s+(?:ke-?)?(?:\d+|[IVX]+|[A-Z]))?(?:\s*[:.\-–]\s*.*)?$/i.test(s) || /^(?:daftar riwayat hidup|riwayat hidup|biodata penulis|curriculum vitae)\b/i.test(s);
// Appendix titles without the word LAMPIRAN are common in thesis DOCX.
const isBackMatter = (s:string) => isAppendix(s) || /^(?:(?:surat\s+)?pernyataan\s+keaslian(?:\s+(?:tulisan|skripsi|karya(?:\s+ilmiah)?))?|kuesioner(?:\s+penelitian)?|angket(?:\s+penelitian)?|identitas\s+responden|petunjuk\s+pengisian\s+(?:kuesioner|angket)|(?:data\s+)?tabulasi\s+data|hasil\s+uji\s+statistik|hasil\s+pengolahan\s+(?:data|spss)|instrumen\s+penelitian|surat\s+(?:izin|tugas|keterangan|permohonan|persetujuan)\s+penelitian|saya\s+yang\s+bertanda\s+tangan\s+di\s+bawah\s+ini)\s*[:.]?$/i.test(s);
const isAdvice = (s:string) => /^(?:saran(?:-saran)?|rekomendasi(?:\s+penelitian)?)\s*[:.]?$/i.test(s);
const isAdviceIntro = (s:string) => /^(?:berdasarkan|dari|mengacu|sehubungan|adapun|peneliti|saran)\b.*(?:memberikan|menyampaikan|mengajukan|mengemukakan|menyarankan|saran|rekomendasi).*[:：]$/i.test(s) && /\b(?:saran|rekomendasi)\b/i.test(s);
const isCoreHeading = (s:string) => /^(?:latar belakang(?: masalah)?|rumusan masalah|fokus penelitian|tujuan penelitian|manfaat penelitian|penelitian terdahulu|kajian penelitian terdahulu|hipotesis(?: penelitian)?|jenis(?: dan pendekatan)? penelitian|pendekatan(?: dan jenis)? penelitian|desain penelitian|rancangan penelitian|lokasi(?: dan waktu)? penelitian|waktu(?: dan tempat)? penelitian|populasi(?: dan sampel)?|sampel(?: penelitian)?|subjek penelitian|informan(?: penelitian)?|sumber data|jenis(?: dan sumber)? data|teknik pengumpulan data|prosedur pengumpulan data|instrumen(?: penelitian)?|teknik analisis data|analisis data|keabsahan data|pengecekan keabsahan(?: data| temuan)?|uji\s+[\p{L}\p{N}\s.²-]{1,65}|pengujian hipotesis|hasil pengujian hipotesis|koefisien determinasi|regresi(?: linier| linear)?(?: berganda| sederhana)?|deskripsi data|karakteristik responden|temuan penelitian)\s*[:.]?$/iu.test(s);
const isSubstantive = (s:string) => isSourceTable(s)||(/\p{L}{2}/u.test(s) && (words(s)>=6 || /[.!?](?:\[\^\d+\])*$/.test(s) || /\[\^\d+\]/.test(s)));
const isUsefulBlock = (b:Block) => !/^\s*(?:\d+|[ivxlcdm]+)\s*$/i.test(b.text) && (isSubstantive(b.text)||isCoreHeading(headingText(b.text))||isDiscussionTopic(headingText(b.text))||isAdvice(headingText(b.text))||isNumbered(b.text)||/^(?:tabel|gambar|bagan)\s+\d+[.\d]*\b/i.test(b.text)||/^sumber\s*:/i.test(b.text));
const isConclusionFinding = (b:Block) => !b.advice && words(headingText(b.text))>=3 && !/[:：]\s*$/.test(b.text) && !/(?:kesimpulan|simpulan)\s+sebagai\s+berikut\s*[.:]?\s*$/i.test(b.text) && !isAdvice(headingText(b.text));
const isDiscussionTopic = (s:string) => s.length<240 && /^(?:pengaruh|hubungan|peran|dampak|kontribusi|efektivitas|implementasi|analisis)\s+/i.test(s) && !/[.!?]$/.test(s);
const isNumbered = (s:string) => /^(?:\d+(?:\.\d+)*[.)]|[A-Z][.)])\s+/.test(s);
const isBibliography = bibliographyHeading;
const isAbstract = (s: string) => !!localAbstractHeading(s);
const isCombinedResults = (s: string) => isThesisResultsHeading(s) ||
  /^(?:hasil(?:\s+penelitian)?|temuan(?:\s+penelitian)?)\s+(?:dan|&)\s+pembahasan\s*[:.]?$/i.test(s);
const beginsDiscussion = (s: string) =>
  /^(?:pada (?:bagian )?pembahasan\b|pembahasan (?:ini|berikut)\b|(?:hasil|temuan)(?:\s+penelitian)?\s+ini\s+(?:sejalan|selaras|konsisten|berbeda|bertentangan)\s+dengan\b)/i.test(s);
const sectionHeader = (s: string): Section | null => {
  if (/^(?:pendahuluan|latar belakang|konteks penelitian)$/i.test(s)) return 'pendahuluan';
  if (/^(?:metode(?: penelitian)?|metodologi(?: penelitian)?|pendekatan dan jenis penelitian)$/i.test(s)) return 'metode';
  if (/^(?:hasil(?: penelitian)?|paparan data|temuan penelitian|penyajian data|deskripsi hasil penelitian)$/i.test(s)) return 'hasil';
  if (/^(?:pembahasan|analisis(?: data)?|interpretasi hasil(?: penelitian)?|pembahasan hasil(?: penelitian)?)$/i.test(s)) return 'pembahasan';
  if (/^(?:penutup|kesimpulan(?: dan saran)?|simpulan(?: dan saran)?|kesimpulan dan saran|kesimpulan)$/i.test(s)) return 'kesimpulan';
  return null;
};
function getChapter(s: string): number {
  // Reject TOC entries, normally ending in the printed page number.
  if (/\t\s*(?:\d+|[ivxlcdm]+)\s*$/i.test(s) || /\.{3,}\s*(?:\d+|[ivxlcdm]+)\s*$/i.test(s)) return 0;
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
      const h = headingText(str);
      const abstractHeading=localAbstractHeading(h);
      if(abstractHeading){flush();blocks.push(abstractHeading.language==='abstrakEnglish'?'ABSTRACT':'ABSTRAK');if(abstractHeading.rest)blocks.push(abstractHeading.rest);continue;}
      if (getChapter(str) || isTOC(h) || isBibliography(h) || isBackMatter(h) || isAdvice(h) || isAdviceIntro(str) || isCoreHeading(h) || isDiscussionTopic(h) || isNumbered(str) || isAbstract(h) || isFrontMatterEnd(h) || isCombinedResults(h) ||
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

/** Resolve shortened notes using original anchor order, never article selection order. */
export function resolveOriginalNotes(raw: string, notes: Record<string, string>, warnings?:Map<string,string>, keepUnresolved=false): Record<string, string> {
  const ids=[...new Set([...raw.replace(/^\[\^\d+\]:.*$/gm,'').matchAll(/\[\^(\d+)\]/g)].map(m=>m[1]))];
  const resolved=resolveLink6Notes(ids.map(id=>({footnoteIds:[id]})),new Map(Object.entries(notes)),warnings);
  return Object.fromEntries(ids.filter(id=>resolved.has(id)||(keepUnresolved&&notes[id]?.trim())).map(id=>[id,resolved.get(id)?.text||unresolvedNoteText(notes[id])]));
}

export interface ExtractiveOptions { selectionScale?: number; preferredParagraphs?: Partial<Record<Section,Set<string>>>; }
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
        const lookahead = blocks.slice(index + 1, index + 8);
        const isReal = !/\t\s*(?:\d+|[ivxlcdm]+)\s*$/i.test(text) &&
          lookahead.some(s => words(s) >= 22 && !/\.{3,}\s*\d+\s*$/.test(s));
        if (!isReal) continue;
        insideTOC = false;
      }
      sawBodyChapter = true;
      chapter = number;
      inAdvice = false;
      const inlineTitle = normalizeChapterHeading(text).replace(/^BAB\s+(?:VIII|VII|VI|IV|III|II|V|I|[1-8])\b\s*[:.\-–—]?\s*/i, '');
      const title = (inlineTitle || blocks[index + 1] || '').trim();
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
      if (!sawBodyChapter || chapter < 4) continue;
      active = 'daftarPustaka';
      continue;
    }
    if (isAbstract(h)) { if(!sawBodyChapter){active=localAbstractHeading(h)!.language;sawAbstract=true;}else active='ignore'; continue; }
    if(chapterRole==='hasil'&&isCombinedResults(h)){active='hasil';combinedResults=true;continue;}
    const section = h.length < 115 ? sectionHeader(h) : null;
    if (section && sawBodyChapter) {
      // A title like "latar belakang" in a bibliography is not a new article section.
      if (section === chapterRole || (chapterRole === 'hasil' && section === 'pembahasan')) {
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
  const byLabel = (label: Label) => tagged.filter(b => b.section === label);
  // 16-page baseline; adjustable only by selecting MORE or FEWER ORIGINAL blocks.
  const scale = Math.max(0.25, Math.min(3, options.selectionScale ?? 1));
  const frontWords=byLabel('abstrakIndo').reduce((n,b)=>n+words(b.text),0)+Math.max(250,byLabel('abstrakEnglish').reduce((n,b)=>n+words(b.text),0));
  const referenceWords=byLabel('daftarPustaka').reduce((n,b)=>n+words(b.text),0);
  const totalBudget=fallbackBodyBudget(input.targetLengthPages||18,frontWords,referenceWords);
  const budget: Record<Section, number> = { pendahuluan: totalBudget*.17, metode: totalBudget*.12, hasil: totalBudget*.32, pembahasan: totalBudget*.30, kesimpulan: totalBudget*.09 };
  const sections: Record<Section, string> = { pendahuluan: '', metode: '', hasil: '', pembahasan: '', kesimpulan: '' };
  for (const key of sectionNames) {
    const pool = byLabel(key);
    // Quality-first: retain original substantive evidence in BAB I, method,
    // results, discussion and closing. Only optional BAB II theory is budgeted.
    // Page fitting must never drop research findings or methodology.
    let selected:Block[];
    if(key==='pendahuluan'){
      const essential=pool.filter(b=>b.chapter!==2&&isUsefulBlock(b));
      const optional=pool.filter(b=>b.chapter===2);
      const remaining=Math.max(0,Math.round(budget[key]*scale)-essential.reduce((n,b)=>n+words(b.text),0));
      selected=[...essential,...selectOriginalBlocks(optional,remaining,key,options.preferredParagraphs?.[key])].sort((a,b)=>a.sourceIndex-b.sourceIndex);
    }else{
      selected=pool.filter(isUsefulBlock);
    }
    if(key==='kesimpulan'&&!selected.some(isConclusionFinding))selected=[];
    if(key==='kesimpulan'&&selected.length&&pool.some(b=>b.advice)&&!selected.some(b=>b.advice&&!isAdvice(headingText(b.text))&&!isAdviceIntro(b.text)))warnings.push('Saran pada sumber belum memiliki isi yang dapat dikenali.');
    // Preserve short valid findings; reject isolated table labels as section content.
    if(key!=='kesimpulan'&&!selected.some(b=>isSubstantive(b.text)&&!isCoreHeading(headingText(b.text))))selected=[];
    sections[key] = selected.map(b => b.text).join('\n\n');
    if (!selected.length) warnings.push(`Bagian ${key.toUpperCase()} tidak tersedia; tidak membuat teks pengganti.`);
  }
  warnings.push('Mode kualitas: metode, hasil, pembahasan, kesimpulan dan saran asli dipertahankan; target halaman tidak boleh menghapus substansi.');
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
  const referenceParts=joinBibliographyParts(byLabel('daftarPustaka').map(b=>({i:b.sourceIndex,text:b.text})));
  const references=[...new Map(referenceParts.filter(entry=>entry.text.length>6).map(({text})=>[norm(text),text])).values()];
  if (!references.length) warnings.push('Daftar pustaka asli tidak ditemukan; tidak dibuat rujukan rekaan.');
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
    ...sections, daftarPustaka: references, sourceBibliography: references, footnotes,
  };
  const cleaned=cleanArticleResults(article);
  const synced=syncArticleReferences(cleaned,references);
  cleaned.daftarPustaka=synced.references;
  warnings.push(...synced.unmatched);
  if(references.length>synced.references.length)warnings.push('Daftar pustaka disaring berdasarkan kutipan aktual artikel.');
  assertArticleFromSource(cleaned, raw, sourceFootnotes);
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
