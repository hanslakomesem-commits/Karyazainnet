import test from 'node:test';
import assert from 'node:assert/strict';
import {buildExtractiveArticle} from '../src/journalConverter/utils/extractiveArticle';
import {respondentMatrix, encodeSourceTable} from '../src/journalConverter/utils/sourceTable';

const cells = (rows: string[][]) => rows.map(row => row.map(text => ({text, span: 1})));

test('independent variable tabulations match by respondent and flag precise duplicates only', () => {
  const values = [['2','4','1','5'], ['1','5','3','8'], ['3','2','2','4']];
  const x = respondentMatrix(cells([['Responden','X3.1','X3.2','Total'], ...values]));
  const y = respondentMatrix(cells([['Responden','Y1','Y2','Total'], ...values.toReversed()]));
  assert.ok(x && y);
  assert.equal(x.signature, y.signature);
  assert.equal(x.variable, 'X3');
  assert.equal(y.variable, 'Y');
  assert.equal(x.respondents, 3);
  const changed = respondentMatrix(cells([['Responden','Y1','Y2','Total'], ...values.slice(0,2), ['3','1','3','4']]));
  assert.notEqual(x.signature, changed?.signature);
  assert.equal(respondentMatrix(cells([['Frekuensi','Y1','Y2'], ...values])), undefined);
  assert.equal(respondentMatrix(cells([['Responden','Y1','Y2','Total'],values[0],values[0],values[2]])), undefined);
});

test('condenses long substantive chapters and scales real evidence while preserving citation, table and sampling criteria', () => {
  const paragraphs = (prefix: string) => Array.from({length:55}, (_, i) =>
    prefix+' '+i+'. '+('Uraian selengkapnya menyajikan konteks dan pengalaman mahasiswa yang tercatat dalam laporan pelaksanaan kegiatan. ').repeat(4));
  const table = encodeSourceTable(cells([['Variabel','Koefisien'],['Kemudahan','0,084[^1]']]));
  const rawText = ['BAB I','Pendahuluan', 'Tabel 1.5 Data yang tidak memiliki tabel pada sumber',
    ...paragraphs('Pengantar kegiatan'), 'BAB III','Metode Penelitian',
    'Penelitian ini menggunakan survei dengan jumlah minimal sampel sebanyak 95 responden.',
    'Kriteria sampel yang dipakai dalam penelitian ini adalah sebagai berikut:', 'Mahasiswa aktif.', 'Pernah menggunakan aplikasi.', 'Bersedia menjadi responden.',
    ...paragraphs('Catatan pelaksanaan'), 'BAB IV','Hasil Penelitian', 'Tabel 4.2','Hasil perhitungan uji t',table,
    'Sumber: Hasil survei.', ...paragraphs('Laporan kegiatan'), 'Pembahasan', ...paragraphs('Hasil penelitian ini sejalan dengan pengamatan lapangan'),
    'BAB V', 'Kesimpulan', 'Penelitian ini menemukan bahwa peserta survei memilih layanan berdasarkan kemudahan penggunaan.',
    'DAFTAR PUSTAKA','Rahman. Ekonomi Digital Modern. Jakarta: Penerbit, 2020.'].join('\n\n');
  const input = {rawText, metadata:{judul:'Keputusan Pengguna',nama:'Peneliti',prodi:'PS',email:''}, footnoteStyle:'custom_footnote' as const,
    sourceFootnotes:{'1':'Rahman, Ekonomi Digital Modern (Jakarta: Penerbit, 2020), 15.'}, targetLengthPages:16};
  const {article} = buildExtractiveArticle(input);
  const longer = buildExtractiveArticle(input,{selectionScale:1.55}).article;
  assert.doesNotMatch(article.pendahuluan,/Tabel 1.5/);
  assert.match(article.metode,/95 responden/);
  assert.match(article.metode,/Mahasiswa aktif\.\s+Pernah menggunakan aplikasi\.\s+Bersedia menjadi responden\./);
  assert.ok(article.hasil.includes(table));
  assert.match(article.hasil,/Tabel 4.2/);
  assert.equal(article.footnotes.length,1);
  assert.ok(article.pembahasan.length < longer.pembahasan.length);
  assert.ok(article.pendahuluan.length + article.metode.length + article.hasil.length + article.pembahasan.length < rawText.length * .5);
});
