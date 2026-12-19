import { PageTextInfo, SectionKey, SectionRange, ThesisMetadata } from '../types';
import { getProdiCode } from './prodiMapping';

export function detectMetadataFromText(pages: PageTextInfo[], rawFilename?: string): ThesisMetadata {
  // Usually cover is in pages 1 and 2
  const coverPagesText = pages.slice(0, 3).map(p => p.text).join('\n');

  let nama = '';
  let nim = '';
  let prodi = '';
  let judul = '';
  let email = '';

  // NIM pattern: "NIM / N.I.M / NIM:" followed by numbers
  const nimMatch = coverPagesText.match(/(?:NIM|N\.I\.M\.?|NIM\s*\/|NPM)\s*[:\.]?\s*([0-9A-Z\/\.\-]{7,20})/i);
  if (nimMatch) {
    nim = nimMatch[1].replace(/[^0-9]/g, '') || nimMatch[1].trim();
  } else {
    // Search standalone 8-15 digit sequence
    const digitsMatch = coverPagesText.match(/\b\d{8,15}\b/);
    if (digitsMatch) nim = digitsMatch[0];
  }

  // Name pattern: "Oleh:" / "Disusun Oleh:" / "Oleh :" / "NAMA :" followed by uppercase name
  const nameMatch = coverPagesText.match(/(?:Oleh|Disusun Oleh|Nama|Mahasiswa)\s*[:\.]?\s*([A-Z\s'\.]{3,40})(?=\n|NIM|NPM|PRODI|PROGRAM|JUDUL)/i);
  if (nameMatch) {
    nama = nameMatch[1].trim().toUpperCase();
  } else {
    // Look for lines in ALL CAPS with 2-4 words that aren't SKRIPSI or UNIVERSITAS
    const lines = coverPagesText.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (/^[A-Z\s'\.]{5,35}$/.test(trimmed) &&
          !/SKRIPSI|THESIS|DIAJUKAN|UNIVERSITAS|INSTITUT|SEKOLAH|FAKULTAS|PROGRAM|NIM|NPM|AGUSTUS|JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER/i.test(trimmed)) {
        if (trimmed.split(/\s+/).length >= 2) {
          nama = trimmed;
          break;
        }
      }
    }
  }

  // Prodi pattern
  const prodiMatch = coverPagesText.match(/(?:Program\s+Studi|Jurusan|Prodi)\s*[:\.]?\s*([A-Za-z\s'\-]+)(?=\n|Fakultas|Universitas|Institut|Sekolah)/i);
  if (prodiMatch) {
    prodi = prodiMatch[1].trim();
  } else {
    // Look for keywords from the 22 official Study Programs
    const keywords = [
      "Pendidikan Agama Islam",
      "Pendidikan Bahasa Arab",
      "Tadris Bahasa Inggris",
      "Manajemen Pendidikan Islam",
      "Pendidikan Islam Anak Usia Dini",
      "Pendidikan Guru Madrasah Ibtidaiyah",
      "Tadris Bahasa Indonesia",
      "Tadris Ilmu Pengetahuan Sosial",
      "Bimbingan dan Konseling Pendidikan Islam",
      "Tadris Matematika",
      "Tadris Ilmu Pengetahuan Alam",
      "Tadris IPA",
      "Pendidikan Profesi Guru",
      "Ilmu Al-Qur'an dan Tafsir",
      "Ilmu Al Quran dan Tafsir",
      "Ilmu Al-Quran dan Tafsir",
      "Komunikasi dan Penyiaran Islam",
      "Ilmu Hadis",
      "Ilmu Hadits",
      "Hukum Keluarga Islam",
      "Hukum Ekonomi Syariah",
      "Hukum Tata Negara",
      "Ekonomi Syariah",
      "Perbankan Syariah",
      "Akuntansi Syariah",
      "Manajemen Bisnis Syariah",
    ];
    for (const kw of keywords) {
      if (new RegExp(kw, 'i').test(coverPagesText)) {
        prodi = kw;
        break;
      }
    }
  }

  // Title pattern: lines between "SKRIPSI" / "THESIS" and "Oleh" or "Diajukan"
  const titleMatch = coverPagesText.match(/(?:SKRIPSI|THESIS|TUGAS AKHIR|ARTIKEL ILMIAH)\s*\n+([\s\S]{10,350}?)(?=Diajukan|Oleh|Disusun|Untuk|Program|Fakultas|Pembimbing)/i);
  if (titleMatch) {
    judul = titleMatch[1].replace(/\s+/g, ' ').trim();
  } else {
    // Fallback 1: Search cover lines for candidate title block
    const coverLines = (pages[0]?.text || '').split('\n').map(l => l.trim()).filter(Boolean);
    const candidate = coverLines.find(l => l.length >= 20 && !/UNIVERSITAS|FAKULTAS|KEMENTERIAN|PROGRAM\s+STUDI|DISUSUN\s+OLEH|SKRIPSI|HALAMAN|PERSETUJUAN|PENGESAHAN|DEWAN|PENGUJI|ABSTRAK/i.test(l));
    if (candidate) {
      judul = candidate;
    } else if (rawFilename) {
      // Fallback 2: Extract title from rawFilename if provided
      const cleanName = rawFilename
        .replace(/\.(pdf|docx|doc)$/i, '')
        .replace(/^(SKRIPSI|THESIS|DRAFT|JURNAL|FILE)[_ -]*/i, '')
        .replace(/[_-]/g, ' ')
        .trim();
      if (cleanName.length >= 8) {
        judul = cleanName.toUpperCase();
      }
    }
  }

  // Email pattern
  const emailMatch = pages.slice(0, 5).map(p => p.text).join(' ').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) {
    email = emailMatch[0];
  }

  // Defaults if empty
  if (!nama) nama = 'MAHASISWA';
  if (!nim) nim = '00000000';
  if (!prodi) prodi = 'Hukum Keluarga Islam';
  if (!judul) judul = 'JUDUL ARTIKEL SKRIPSI';

  const prodiCode = getProdiCode(prodi);

  return { nama, nim, prodi, prodiCode, judul, email };
}

/**
 * Heuristically detect section start/end pages based on Indonesian Thesis Headings
 */
export function detectSectionsFromText(
  pages: PageTextInfo[],
  meta: ThesisMetadata,
  enhanced = false
): SectionRange[] {
  const total = pages.length;

  // Key headings regex rules
  const patterns: { key: SectionKey; label: string; regex: RegExp; filenameSuffix: string }[] = [
    { key: 'COVER', label: 'Cover Depan', regex: /^(?:COVER|SKRIPSI)/i, filenameSuffix: 'COVER' },
    { key: 'HALAMAN_PERSETUJUAN', label: 'Halaman Persetujuan', regex: /HALAMAN\s+PERSETUJUAN|PERSETUJUAN\s+PEMBIMBING/i, filenameSuffix: 'HALAMAN_PERSETUJUAN' },
    { key: 'HALAMAN_PENGESAHAN', label: 'Halaman Pengesahan', regex: /HALAMAN\s+PENGESAHAN|PENGESAHAN\s+PENGUJI|DEWAN\s+PENGUJI/i, filenameSuffix: 'HALAMAN_PENGESAHAN' },
    { key: 'MOTTO', label: 'Motto', regex: /^(?:MOTTO|MOTO)$/i, filenameSuffix: 'MOTTO' },
    { key: 'ABSTRAK', label: 'Abstrak', regex: /\b(?:ABSTRAK|ABSTRACT)\b/i, filenameSuffix: 'ABSTRAK' },
    { key: 'KATA_PENGANTAR', label: 'Kata Pengantar / Prakata', regex: /KATA\s+PENGANTAR|PRAKATA/i, filenameSuffix: 'KATA_PENGANTAR' },
    { key: 'DAFTAR_ISI', label: 'Daftar Isi', regex: /DAFTAR\s+ISI/i, filenameSuffix: 'DAFTAR_ISI' },
    { key: 'DAFTAR_TABEL', label: 'Daftar Tabel', regex: /^DAFTAR\s+TABEL$/i, filenameSuffix: 'DAFTAR_TABEL' },
    { key: 'DAFTAR_GAMBAR', label: 'Daftar Gambar', regex: /^DAFTAR\s+GAMBAR$/i, filenameSuffix: 'DAFTAR_GAMBAR' },
    { key: 'DAFTAR_LAMPIRAN', label: 'Daftar Lampiran', regex: /^DAFTAR\s+LAMPIRAN$/i, filenameSuffix: 'DAFTAR_LAMPIRAN' },
    { key: 'PEDOMAN_TRANSLITERASI', label: 'Pedoman Transliterasi', regex: /^(?:PEDOMAN\s+)?TRANSLITERASI/i, filenameSuffix: 'PEDOMAN_TRANSLITERASI' },
    { key: 'BAB_I', label: 'BAB I (Pendahuluan)', regex: /BAB\s+I[\.\s\:\-]*PENDAHULUAN|\bBAB\s+I\b|\bBAB\s+1\b/i, filenameSuffix: 'BAB_I' },
    { key: 'BAB_II', label: 'BAB II (Kajian Teori)', regex: /BAB\s+II[\.\s\:\-]*|\bBAB\s+II\b|\bBAB\s+2\b/i, filenameSuffix: 'BAB_II' },
    { key: 'BAB_III', label: 'BAB III (Metode Penelitian)', regex: /BAB\s+III[\.\s\:\-]*|\bBAB\s+III\b|\bBAB\s+3\b/i, filenameSuffix: 'BAB_III' },
    { key: 'BAB_IV', label: 'BAB IV (Hasil & Pembahasan)', regex: /BAB\s+IV[\.\s\:\-]*|\bBAB\s+IV\b|\bBAB\s+4\b/i, filenameSuffix: 'BAB_IV' },
    { key: 'BAB_V', label: 'BAB V (Penutup)', regex: /BAB\s+V[\.\s\:\-]*PENUTUP|BAB\s+V[\.\s\:\-]*KESIMPULAN|\bBAB\s+V\b|\bBAB\s+5\b/i, filenameSuffix: 'BAB_V' },
    { key: 'DAFTAR_PUSTAKA', label: 'Daftar Pustaka / Rujukan', regex: /DAFTAR\s+PUSTAKA|DAFTAR\s+RUJUKAN|BIBLIOGRAFI/i, filenameSuffix: 'DAFTAR_PUSTAKA' },
    { key: 'KEASLIAN_TULISAN', label: 'Keaslian Tulisan', regex: /PERNYATAAN\s+KEASLIAN|SURAT\s+PERNYATAAN\s+KEASLIAN|KEASLIAN\s+TULISAN/i, filenameSuffix: 'KEASLIAN_TULISAN' },
    { key: 'LAMPIRAN', label: 'Lampiran', regex: /LAMPIRAN|LAMPIRAN-LAMPIRAN/i, filenameSuffix: 'LAMPIRAN' },
    { key: 'RIWAYAT_HIDUP', label: 'Riwayat Hidup / CV', regex: /RIWAYAT\s+HIDUP|CURRICULUM\s+VITAE|BIODATA\s+PENULIS/i, filenameSuffix: 'RIWAYAT_HIDUP' },
  ];

  // Identify actual headings, not references in paragraphs or TOC rows.
  const chapterKeys: SectionKey[] = ['BAB_I','BAB_II','BAB_III','BAB_IV','BAB_V'];
  const chapterNumber = (token: string): number => {
    const t = token.toUpperCase();
    return ['I','II','III','IV','V'].includes(t) ? ['I','II','III','IV','V'].indexOf(t)+1 : Number(t);
  };
  const normalize = (s: string) => s.replace(/[\u00a0\u200b\u200c\u200d]/g,' ').replace(/\s+/g,' ').trim();
  const linesOf = (text: string) => text.split(/\r?\n/).map(normalize).filter(Boolean);
  const tocEntry = (line: string) => /(?:[.·…]\s*){2,}|[ \t]{3,}(?:\d{1,4}|[ivxlcdm]{1,8})\s*$/i.test(line) || /^(?:BAB|CHAPTER)\s+(?:III|IV|II|I|V|[1-5])\s+.{2,}\s+\d{1,4}$/i.test(line);
  const chapterPattern = /^(?:BAB|CHAPTER)\s+(III|IV|II|I|V|[1-5])\b(?:\s*[.:\-–]\s*|\s+)?(.*)$/i;
  const chapterTitle = /^(?:PENDAHULUAN|KAJIAN|TINJAUAN|LANDASAN|KERANGKA|METODE|METODOLOGI|DESKRIPSI\s+DATA|HASIL|PEMBAHASAN|PAPARAN|TEMUAN|PENUTUP|KESIMPULAN|SIMPULAN|INTRODUCTION|LITERATURE|RESEARCH|METHOD|FINDINGS|RESULTS|DISCUSSION|CONCLUSION)/i;
  const headingRules: {key: SectionKey; re: RegExp}[] = [
    {key:'HALAMAN_PERSETUJUAN', re:/^(?:HALAMAN\s+)?PERSETUJUAN(?:\s+(?:PEMBIMBING|SKRIPSI))?$/i},
    {key:'HALAMAN_PENGESAHAN', re:/^(?:HALAMAN\s+)?PENGESAHAN(?:\s+(?:PENGUJI|SKRIPSI|DEWAN PENGUJI))?$/i},
    {key:'MOTTO', re:/^(?:MOTTO|MOTO)(?:\s+DAN\s+PERSEMBAHAN)?$/i},
    {key:'ABSTRAK', re:/^(?:ABSTRAK|ABSTRACT)$/i},
    {key:'KATA_PENGANTAR', re:/^(?:KATA\s+PENGANTAR|PRAKATA|ACKNOWLEDGEMENTS?)$/i},
    {key:'DAFTAR_ISI', re:/^(?:DAFTAR\s+ISI|TABLE OF CONTENTS)$/i},
    {key:'DAFTAR_TABEL', re:/^(?:DAFTAR\s+TABEL|LIST OF TABLES)$/i},
    {key:'DAFTAR_GAMBAR', re:/^(?:DAFTAR\s+GAMBAR|LIST OF FIGURES)$/i},
    {key:'DAFTAR_LAMPIRAN', re:/^(?:DAFTAR\s+LAMPIRAN|LIST OF APPENDICES)$/i},
    {key:'PEDOMAN_TRANSLITERASI', re:/^(?:PEDOMAN\s+)?TRANSLITERASI(?:\s+(?:ARAB\s*[-–—]?\s*LATIN|ARAB|LATIN))?$/i},
    {key:'DAFTAR_PUSTAKA', re:/^(?:DAFTAR\s+(?:PUSTAKA|RUJUKAN|REFERENSI)|BIBLIOGRAFI|BIBLIOGRAPHY|REFERENCES)$/i},
    {key:'KEASLIAN_TULISAN', re:/^(?:(?:SURAT\s+)?PERNYATAAN\s+(?:KEASLIAN(?:\s+(?:TULISAN|SKRIPSI|KARYA ILMIAH))?|ORISINALITAS)|KEASLIAN\s+TULISAN)$/i},
    {key:'LAMPIRAN', re:/^(?:DAFTAR\s+LAMPIRAN|LAMPIRAN(?:\s*[- ]\s*LAMPIRAN)?|PEDOMAN\s+WAWANCARA|PEDOMAN\s+OBSERVASI|INSTRUMEN\s+PENELITIAN|APPENDICES|APPENDIX)(?:\s+\d+)?$/i},
    {key:'RIWAYAT_HIDUP', re:/^(?:DAFTAR\s+)?(?:RIWAYAT\s+HIDUP|CURRICULUM\s+VITAE|BIODATA\s+PENULIS)$/i}
  ];
  // Only trust TOC rows inside a real table of contents, including wrapped titles.
  // They corroborate a physical heading; they never create a chapter by themselves.
  const tocChapters = new Map<number, {printed:number; title:string}>();
  let tocAppendix: number | undefined;
  const titleKey=(s:string)=>normalize(s).toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(enhanced){
    let collecting=false;
    let pending='';
    for(const page of pages){
      const rows=linesOf(page.text||'');
      const first=rows.find(l=>!/^(?:\d+|[ivxlcdm]{1,8})$/i.test(l))||'';
      if(/^(?:DAFTAR ISI|TABLE OF CONTENTS)$/i.test(first)){collecting=true;pending='';}
      else if(collecting && /^(?:DAFTAR (?:TABEL|GAMBAR|LAMPIRAN)|BAB\s+(?:I|1)\b)/i.test(first) && !tocEntry(first))break;
      if(!collecting)continue;
      for(const line of rows){
        if(chapterPattern.test(line))pending=line;
        else if(pending && !/^(?:[A-Z]\.|\d+\.)/.test(line))pending+=' '+line;
        else pending='';
        const row=pending.match(/^(?:BAB|CHAPTER)\s+(III|IV|II|I|V|[1-5])\b\s*(.*?)\s*[.·…]{2,}\s*(\d{1,4})$/i);
        if(row){tocChapters.set(chapterNumber(row[1]),{printed:Number(row[3]),title:row[2]});pending='';}
        const appendix=line.match(/^LAMPIRAN\s*[.·…]{2,}\s*(\d{1,4})$/i);
        if(appendix)tocAppendix=Number(appendix[1]);
      }
    }
  }
  const printedNumber=(lines:string[], n:number)=>lines.slice(0,2).concat(lines.slice(-2)).some(l=>l===String(n));
  const chapterOffsets=new Set<number>();
  const sectionStarts: {key: SectionKey; startPage: number}[] = total ? [{key:'COVER',startPage:1}] : [];
  const seen = new Set<SectionKey>(total ? ['COVER'] : []);
  let lastChapter = 0;
  let inToc = false;
  let backMatter = false;
  const frontKeys = new Set<SectionKey>(['HALAMAN_PERSETUJUAN','HALAMAN_PENGESAHAN','MOTTO','ABSTRAK','KATA_PENGANTAR','DAFTAR_ISI','DAFTAR_TABEL','DAFTAR_GAMBAR','DAFTAR_LAMPIRAN','PEDOMAN_TRANSLITERASI']);
  const add = (key: SectionKey, startPage: number) => {
    // A declaration or CV may be embedded as a numbered appendix.
    // Resume LAMPIRAN when a later appendix heading is encountered, without
    // starting duplicate sections for ordinary continuation captions.
    if (seen.has(key) && !(key==='LAMPIRAN' && ['KEASLIAN_TULISAN','RIWAYAT_HIDUP'].includes(sectionStarts.at(-1)?.key||''))) return;
    seen.add(key);
    sectionStarts.push({key,startPage});
  };

  for (let i=1; i<total; i++) {
    const lines = linesOf(pages[i].text || '');
    const top = lines.slice(0, 5).filter(l => !/^(?:\d+|[ivxlcdm]{1,8})$/i.test(l));
    const first = top[0] || '';
    if (!first) continue;
    const hasTocTitle = /^(?:DAFTAR\s+ISI|TABLE OF CONTENTS)$/i.test(first);
    const hasListTitle = /^(?:DAFTAR\s+(?:TABEL|GAMBAR|LAMPIRAN|SINGKATAN|TRANSLITERASI)|LIST OF (?:TABLES|FIGURES))$/i.test(first);
    const rawLines = (pages[i].text || '').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    const rowCount = rawLines.filter(tocEntry).length;
    const chapterRows = lines.filter(l => chapterPattern.test(l) && tocEntry(l)).length;
    const distinctChapters = new Set(lines.map(l=>l.match(chapterPattern)?.[1]?.toUpperCase()).filter(Boolean)).size;
    const tocLike = chapterRows > 0 || (rowCount >= 3 && rowCount >= lines.length * 0.35) || distinctChapters >= 2;
    if (hasTocTitle && lastChapter===0 && !backMatter) {
      add('DAFTAR_ISI',i+1);
      inToc=true;
      continue;
    }
    // Explicit front-matter headings must be recognized even while inside the TOC.
    const frontHeading = headingRules.find(rule => frontKeys.has(rule.key) && rule.re.test(first));
    if (lastChapter===0 && !backMatter && frontHeading && !tocEntry(first) && (!tocLike || hasListTitle)) {
      add(frontHeading.key,i+1);
      if (hasListTitle || frontHeading.key==='PEDOMAN_TRANSLITERASI') inToc=true;
      continue;
    }
    if (lastChapter===0 && !backMatter && (hasListTitle || tocLike)) {
      inToc=true;
      continue;
    }
    // A real chapter title must occupy the first meaningful line, with a recognized
    // title on that line or the next; no page-number suffix or leaders.
    let chapterLineIndex=lines.indexOf(first);
    if(enhanced && !tocLike && !backMatter){
      // A chapter can begin mid-page. Require the exact TOC title and a
      // printed page number or a previously confirmed physical-page offset.
      const matched=lines.findIndex((line,idx)=>{
        const m=line.match(chapterPattern);
        if(!m||tocEntry(line))return false;
        const n=chapterNumber(m[1]), entry=tocChapters.get(n);
        if(!entry||n<=lastChapter)return false;
        const heading=m[2].trim()||lines[idx+1]||'';
        return titleKey(heading)===titleKey(entry.title) &&
          (printedNumber(lines,entry.printed)||chapterOffsets.has(i+1-entry.printed));
      });
      if(matched>=0)chapterLineIndex=matched;
    }
    const chapterLine=lines[chapterLineIndex]||first;
    const cm = chapterLine.match(chapterPattern);
    if (cm && !tocEntry(chapterLine) && !tocLike && !backMatter) {
      const n = chapterNumber(cm[1]);
      const tail = cm[2].trim();
      const next = lines[chapterLineIndex+1] || '';
      const entry=tocChapters.get(n);
      const heading=tail||next;
      const tocConfirmed=enhanced && !!entry && titleKey(heading)===titleKey(entry.title) &&
        (printedNumber(lines,entry.printed)||chapterOffsets.has(i+1-entry.printed));
      const validTitle = tocConfirmed || (tail ? chapterTitle.test(tail) && tail.length <= 100 : chapterTitle.test(next) && !tocEntry(next) && next.length <= 100);
      const bodyLines = lines.slice(chapterLineIndex + (tail ? 1 : 2));
      const nextPageLines = linesOf(pages[i+1]?.text || '');
      const hasProse = (ls: string[]) => ls.some(l => l.length >= 55 && !tocEntry(l) && !chapterPattern.test(l) && l.split(' ').length >= 7);
      const nextPageToc = nextPageLines.filter(tocEntry).length >= 2 || nextPageLines.some(l => chapterPattern.test(l) && tocEntry(l));
      const tocExitConfirmed = !inToc || hasProse(bodyLines) || (bodyLines.length <= 2 && !nextPageToc && hasProse(nextPageLines));
      if (validTitle && tocExitConfirmed && n > lastChapter && n <= 5) {
        add(chapterKeys[n-1],i+1);
        if(enhanced && entry && titleKey(heading)===titleKey(entry.title) &&
          (printedNumber(lines,entry.printed)||(n===1 && entry.printed===1)))chapterOffsets.add(i+1-entry.printed);
        lastChapter=n;
        inToc=false;
        continue;
      }
    }
    if (inToc && lastChapter===0) continue;
    if(enhanced && lastChapter>0 && !tocLike){
      const declaration=top.some(line=>headingRules.some(r=>r.key==='KEASLIAN_TULISAN'&&r.re.test(line)));
      if(declaration && !seen.has('KEASLIAN_TULISAN') && (backMatter||/^LAMPIRAN/i.test(first))){
        const previous=linesOf(pages[i-1]?.text||'');
        if(tocAppendix!==undefined && sectionStarts.at(-1)?.key==='DAFTAR_PUSTAKA' &&
           printedNumber(previous,tocAppendix) && previous.every(l=>/^(?:\d+|[ivxlcdm]{1,8})$/i.test(l))){
          add('LAMPIRAN',i);
        }
        add('KEASLIAN_TULISAN',i+1);backMatter=true;continue;
      }
      const appendixTitle=/^(?:KUESIONER|ANGKET(?: PENELITIAN)?|PEDOMAN WAWANCARA|PEDOMAN OBSERVASI|TABULASI DATA)$/i;
      // A declaration can end with the student's name/NIM at the top of the
      // next physical page, followed by an explicit numbered appendix heading.
      const nextAppendix=lines.slice(0,8).some((line,index)=>
        /^LAMPIRAN\s+(?:[2-9]|[1-9]\d+|II|III|IV|V|VI|VII|VIII|IX|X)\s*[.:−–-]?$/i.test(line)&&
        appendixTitle.test(lines[index+1]||''));
      if(sectionStarts.at(-1)?.key==='KEASLIAN_TULISAN' &&
        (appendixTitle.test(first)||nextAppendix)){
        add('LAMPIRAN',i+1);continue;
      }
    }
    // Front/back sections also require a standalone heading at the top.
    // Numbered appendix captions often precede an embedded scan (no other text).
    // Only recognize them after a real chapter; never interpret the front-matter list as an appendix.
    const appendixCaption=first.match(/^(?:LAMPIRAN|APPENDIX)\s+(?:\d+|[IVXLCDM]+|[A-Z])(?:\s*[.:\-–—)]\s*|\s+|$)(.*)$/i);
    if (lastChapter>0 && !tocEntry(first) && appendixCaption) {
      // A numbered appendix can actually be a CV. Check its exact title before
      // classifying it as generic LAMPIRAN; require a heading, not a TOC entry.
      const cvRule=headingRules.find(r=>r.key==='RIWAYAT_HIDUP')!;
      const captionTitle=appendixCaption[1].trim();
      const isCv=!tocLike && (cvRule.re.test(captionTitle) ||
        (!captionTitle && top.slice(1,3).some(l=>cvRule.re.test(l))));
      if (isCv) {
        add('RIWAYAT_HIDUP',i+1);
      } else if (/(?:PERNYATAAN\s+(?:KEASLIAN|ORISINALITAS)|KEASLIAN\s+TULISAN)/i.test(first) || top.slice(1,3).some(l => headingRules.some(r => r.key==='KEASLIAN_TULISAN' && r.re.test(l)))) {
        add('KEASLIAN_TULISAN',i+1);
      } else add('LAMPIRAN',i+1);
      backMatter=true;
      continue;
    }
    const heading = headingRules.find(rule => rule.re.test(first));
    if (!heading || tocLike && lastChapter===0) continue;
    if (frontKeys.has(heading.key)) {
      if (lastChapter===0 && !backMatter) add(heading.key,i+1);
    } else {
      // Never promote front-matter references into bibliography/appendix/CV.
      if (lastChapter>0 || (heading.key==='KEASLIAN_TULISAN' && !seen.has('DAFTAR_ISI'))) {
        add(heading.key,i+1);
        if (heading.key !== 'KEASLIAN_TULISAN' || lastChapter>0) backMatter=true;
      }
    }
  }

  // Sort sectionStarts by startPage
  sectionStarts.sort((a, b) => a.startPage - b.startPage);

  // Build full SectionRange objects
  const results: SectionRange[] = [];

  patterns.forEach(pat => {
    const physicalPages=sectionStarts.flatMap((s,i)=>s.key===pat.key
      ?Array.from({length:(sectionStarts[i+1]?.startPage||total+1)-s.startPage},(_,j)=>s.startPage+j):[]);
    const startPage=physicalPages[0]||0,endPage=physicalPages.at(-1)||0;
    const detected=physicalPages.length>0;
    const pageCount=physicalPages.length;
    const disjoint=detected&&pageCount!==endPage-startPage+1;
    const filename = `${meta.nama}_${meta.nim}_${pat.filenameSuffix}_${meta.prodiCode}.pdf`.replace(/\s+/g, '_');

    results.push({
      key: pat.key,
      label: pat.label,
      filename,
      startPage: detected ? startPage : 0,
      endPage: detected ? endPage : 0,
      pageCount,
      ...(disjoint?{pageNumbers:physicalPages}:{}),
      detected,
      notes: detected ? disjoint ? 'Halaman fisik '+physicalPages.join(', ') : `Halaman ${startPage}–${endPage}` : 'Tidak ditemukan dalam dokumen',
    });
  });

  return results;
}


