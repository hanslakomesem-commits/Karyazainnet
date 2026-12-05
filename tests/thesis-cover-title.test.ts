import test from 'node:test';
import assert from 'node:assert/strict';
import { readThesisCoverTitle } from '../src/lib/thesisCoverTitle';

test('complete cover title survives Word paragraph breaks, abbreviations and a short last line', () => {
  const lines = ['PENGARUH KUALITAS PELAYANAN, HARGA DAN PROMOSI TERHADAP',
    'KEPUASAN KONSUMEN PADA TV KABEL PT. MADURA JAYA TV (MJtv)', 'PAMEKASAN'];
  for (const separator of [' ', '\n', '\n\n']) {
    const cover = [lines.join(separator), 'SKRIPSI', 'OLEH:', 'SITI JAMILATUS SHOLEHAH', 'NIM: 23383032148'].join('\n\n');
    assert.equal(readThesisCoverTitle(cover), lines.join(' '));
  }
  assert.equal(readThesisCoverTitle('SKRIPSI\n'+lines.join('\n')), '');
});

test('upload metadata prefers the cover over a partial title on the approval page', async () => {
  const {extractMetadataFromSkripsiText} = await import('../src/journalConverter/components/SkripsiUploader');
  const prefix = 'PENGARUH KUALITAS PELAYANAN, HARGA DAN PROMOSI TERHADAP KEPUASAN KONSUMEN PADA TV KABEL PT';
  const full = prefix + '. MADURA JAYA TV (MJtv) PAMEKASAN';
  const text = full.replace(' PAMEKASAN', '\n\nPAMEKASAN') + '\n\nSKRIPSI\n\nOLEH:\n\nSITI JAMILATUS SHOLEHAH\n\nSkripsi yang berjudul: ' + full + ' yang disusun oleh penulis.';
  assert.equal(extractMetadataFromSkripsiText(text).judul, full);
});
