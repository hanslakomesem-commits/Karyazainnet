// Shared, deterministic guard: never remove legitimate academic text by keyword alone.
const heading = (line: string) => line.trim().replace(/^#{1,6}\s*/, '').replace(/^(?:[A-Z]|\d+)[.)]\s+/i, '').replace(/^[*_]{1,3}\s*/, '').replace(/[*_]{1,3}\s*$/, '').trim();
const abs = /^(?:ABSTRAK|ABSTRACT|ABSTRAK BAHASA INDONESIA|ABSTRACT IN ENGLISH|ABSTRAK BAHASA INGGRIS|ENGLISH ABSTRACT)\s*[:.]?$/i;
const keys = /^(?:KATA\s+KUNCI|KEY\s*WORDS?)\s*(?:[*_]{1,3})?\s*[:：]/i;
const divider = /^\s*(?:\*{3,}|-{3,}|_{3,})\s*$/;
const other = /^(?:PENDAHULUAN|METODE(?: PENELITIAN)?|HASIL(?: PENELITIAN| DAN PEMBAHASAN)?|PEMBAHASAN|KESIMPULAN(?: DAN SARAN)?|DAFTAR (?:PUSTAKA|RUJUKAN)|INTRODUCTION|METHODS?|RESULTS?|DISCUSSION|CONCLUSION|REFERENCES)\s*[:.]?$/i;
export function misplacedAbstract(text: string): boolean {
  return String(text || '').split(/\r?\n/).some(line => abs.test(heading(line)) || keys.test(heading(line)) || /^(?:ABSTRAK|ABSTRACT)\s*[:：]\s+\S/i.test(heading(line)));
}
export function assertNoMisplacedAbstract(text: string, section: string): void {
  if (misplacedAbstract(text)) throw Error('Struktur artikel: Abstract/Keywords salah posisi di '+section+'. Periksa bagian tersebut sebelum ekspor.');
}
// Only auto-remove a clearly delimited, trailing Abstract + Keywords pair from generated AI prose.
// If ambiguous, or a citation marker is present, fail closed rather than deleting source evidence.
export function repairGeneratedBody(text: string, section: string): string {
  const lines = String(text || '').split(/\r?\n/);
  const i = lines.findIndex(line => abs.test(heading(line)));
  if (i > 0) {
    const k = lines.findIndex((line,n) => n > i && keys.test(heading(line)));
    const suffix = lines.slice(i).join('\n');
    const prose = lines.slice(i+1,k).join(' ').replace(/[*_]/g,'').trim();
    const remaining = lines.slice(k+1).filter(line => line.trim() && !divider.test(line));
    const nextHeading = lines.slice(i+1).some(line => other.test(heading(line)) || abs.test(heading(line)));
    // A trailing, explicitly labelled abstract (with keywords on last line) is unambiguous.
    if (k > i && prose.length >= 40 && remaining.length === 0 && !nextHeading &&
        !/\[\^?\d+\]|\[\[FN|<sup|[¹²³⁴⁵⁶⁷⁸⁹⁰]/i.test(suffix)) {
      let end = i;
      while (end > 0 && (!lines[end-1].trim() || divider.test(lines[end-1]))) end--;
      const repaired = lines.slice(0,end).join('\n').trim();
      assertNoMisplacedAbstract(repaired,section);
      return repaired;
    }
  }
  assertNoMisplacedAbstract(text,section);
  return text;
}
export function assertArticleBodyStructure(article: {pendahuluan:string;metode:string;hasil:string;pembahasan:string;kesimpulan:string}): void {
  for(const key of ['pendahuluan','metode','hasil','pembahasan','kesimpulan'] as const) assertNoMisplacedAbstract(article[key],key);
}
