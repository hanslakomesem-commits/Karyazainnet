import test from 'node:test';
import assert from 'node:assert/strict';
import {noteDefinition,reconstructLayout,coverInstitution,cleanInstitution,articleIntegrityWarnings,samplePublicationMetadata} from '../src/journalConverter/utils/documentReconstruction';
import {compactAbstract} from '../src/journalConverter/utils/academicQuality';
import {isFieldSource} from '../src/journalConverter/utils/referenceSync';
test('V15 explicit superscript definitions including missing space; reject body font',()=>{
 assert.deepEqual(noteDefinition('81','81Wawancara Langsung Dengan Informan A 14 Mei 2026.',['20','20']),{id:'81',text:'Wawancara Langsung Dengan Informan A 14 Mei 2026.'});
 assert.equal(noteDefinition('2','2 Rumus penelitian asli',['24','24']),null);
 assert.equal(noteDefinition('2','2',['20']),null);
});
test('V15 restores page continuation without inserting reference text or folio',()=>{
 const r=reconstructLayout([{text:'Penelitian ini mengkaji praktik jual',firstLine:true},{text:'29 Referensi asli buku tahun 2021.',noteId:'29'},{text:'25',page:true},{text:'beli hasil pertanian.[^29]'},{text:'Lokasi Penelitian',heading:true},{text:'Penelitian berlangsung di desa contoh.',firstLine:true}]);
 assert.equal(r.blocks[0].text,'Penelitian ini mengkaji praktik jual beli hasil pertanian.[^29]');assert.equal(r.blocks.length,3);
});
test('V15 religious and interview evidence kept with exact original marker',()=>{
 const r=reconstructLayout([{text:'Allah SWT menyatakan dalam Al-Quran ayat 275:'},{text:'وأحل الله البيع وحرم الربا'},{text:'Artinya: Allah menghalalkan jual beli dan mengharamkan riba.'},{text:'Bapak A mengatakan bahwasanya.'},{text:'“Barang diperiksa sebelum transaksi.”[^5]'}]);
 assert.equal(r.blocks.length,2);assert.match(r.blocks[0].text,/وأحل الله البيع/);assert.match(r.blocks[0].text,/Artinya:/);assert.match(r.blocks[1].text,/\[\^5\]/);
});
test('V15 complete ordered findings are never truncated for journal word budget',()=>{
 const t='Penelitian ini bertujuan mengkaji perdagangan hasil pertanian. Metode penelitian menggunakan wawancara. Hasil penelitian menunjukkan. Pertama, barang dijual tanpa pemilahan. Kedua, transaksi diperbolehkan apabila pembeli mengetahui kondisi barang dan tidak ada cacat yang disembunyikan oleh penjual.';
 const r=compactAbstract(t,[10,20]);assert.equal(r.text,t);assert.ok(r.warning);
});
test('V15 institution bounded and template sample metadata removed without touching bibliography',()=>{
 assert.equal(coverInstitution('SKRIPSI\nUNIVERSlTAS ISLAM NEGERI MADURA\n2026'),'Universitas Islam Negeri Madura');
 assert.equal(cleanInstitution('Universitas Islam Negeri Madura Untuk Memenuhi Salah Satu Persyaratan'),'Universitas Islam Negeri Madura');
 assert.equal(samplePublicationMetadata('DOI: http://dx.doi.org/10.19105/example','front','alhuquq'),true);
 assert.equal(samplePublicationMetadata('email koresproden: address@mail.ac.id','front','alhuquq'),true);
 assert.equal(samplePublicationMetadata('Sari, Buku Penelitian. 2021.','front','alhuquq'),false);
});
test('V15 field source retained and draft warnings visible for incomplete prose and bibliography',()=>{
 assert.equal(isFieldSource({id:'source_81',text:'Wawancara Langsung Dengan Informan A 14 Mei 2026.'} as any),true);
 const w=articleIntegrityWarnings({pendahuluan:'Penelitian ini dilakukan untuk memahami proses jual',metode:'',hasil:'Bapak A mengatakan bahwasanya.',pembahasan:'',kesimpulan:'',daftarPustaka:[]});
 assert.equal(w.length,3);
});
