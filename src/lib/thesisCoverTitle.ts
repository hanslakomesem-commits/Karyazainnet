// On a title-first cover, the standalone document type ends the title block.
// Word wraps a title using line breaks or separate paragraphs, sometimes both.
export function readThesisCoverTitle(text: string): string {
  const lines = text.slice(0, 4000).split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);
  const end = lines.findIndex(line => /^(?:skripsi|tesis|disertasi|tugas\s+akhir)\s*$/i.test(line));
  if (end < 1 || end > 18) return '';
  const block = lines.slice(0, end);
  while (block.length && /^(?:(?:[-–— ]*)?(?:halaman|page)\s+\d+[-–— ]*|halaman\s+(?:judul|sampul)|(?:kementerian|universitas|institut|fakultas|program studi)\b.*)$/i.test(block[0])) block.shift();
  if (block.some(line => /^(?:oleh|disusun|diajukan|nim|abstrak|daftar isi|lembar persetujuan|lembar pengesahan)\b/i.test(line))) return '';
  const title = block.join(' ').replace(/\s+/g, ' ').trim();
  return title.length >= 18 && title.length <= 350 && title.split(' ').length >= 4 ? title : '';
}
