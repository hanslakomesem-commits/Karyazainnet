import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {equivalentWordSnapshot} from '../src/journalConverter/utils/recoveryWordCompatibility';
test('compatibility export rejects altered research content or removed/reordered notes',()=>{
 const original={body:'Judul\nHasil 15 siswa.',notes:['Ahmad, 2020, hlm. 15.','Ali, 2022.'],refs:2};
 assert.equal(equivalentWordSnapshot(original,{...original,body:'Judul Hasil 15 siswa.'}),true);
 assert.equal(equivalentWordSnapshot(original,{...original,body:'Judul Hasil 16 siswa.'}),false);
 assert.equal(equivalentWordSnapshot(original,{...original,notes:[...original.notes].reverse()}),false);
 assert.equal(equivalentWordSnapshot(original,{...original,notes:original.notes.slice(0,1),refs:1}),false);
});
test('recovery remains local if converter unavailable and supports explicit compatible retry',()=>{
 const code=readFileSync('src/components/NeonLink7Local.tsx','utf8');
 assert.match(code,/tryCompatibleWord\(output\.blob/);
 assert.match(code,/setTimeout\(\(\)=>controller\.abort\(\),5000\)/);
 assert.match(code,/Unduh Word kompatibel/);
 assert.match(code,/setFile\(output\);setWarnings/);
});
