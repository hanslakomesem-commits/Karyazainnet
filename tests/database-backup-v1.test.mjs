import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {TABLES,validatedUrl,sourceQuery,snapshotManifest,seal,unseal} from '../scripts/database-backup-v1.mjs';

test('source inventory includes operational records but excludes auth and trading data',()=>{
 assert.equal(TABLES.length,21);
 for(const t of ['academic_documents','academic_link7_holds','nota_orders','toga_rentals','zain_toga_coupons'])assert.ok(TABLES.includes(t));
 assert.ok(!TABLES.some(t=>t.startsWith('zain_experiment')||t.startsWith('zain_trade')));
 const sql=sourceQuery();
 assert.match(sql,/<>\s*'auth_accounts'/);
 assert.doesNotMatch(sql,/\bauth\.users\b|\bauth\.sessions\b|insert into|update public|delete from/i);
});
test('host restrictions, authenticated TLS and no arbitrary libpq options',()=>{
 const source=validatedUrl('postgresql://example:example@db.demo.supabase.co/postgres?sslmode=require','source');
 const target=validatedUrl('postgresql://example:example@ep-demo.neon.tech/neondb','target');
 for(const url of [source,target]){
  assert.equal(new URL(url).searchParams.get('sslmode'),'verify-full');
  assert.equal(new URL(url).searchParams.get('sslrootcert'),'system');
 }
 assert.throws(()=>validatedUrl('postgresql://example:example@db.demo.supabase.co/postgres','target'));
 assert.throws(()=>validatedUrl('postgresql://example:example@ep-demo.neon.tech/neondb?host=db.demo.supabase.co','target'));
});
test('complete snapshot round-trips under encryption without loss and rejects corruption',()=>{
 const tables=Object.fromEntries(TABLES.map(name=>[name,[]]));
 tables.academic_documents=[{path:'users/test/data/wallet',payload:{balance:12345}}];
 const raw=Buffer.from(JSON.stringify({format:'zainnet-operational-v1',captured_at:'2026-12-14T00:00:00Z',tables}));
 const key=randomBytes(32),blob=seal(raw,key);
 assert.ok(!blob.includes(Buffer.from('12345')));
 assert.deepEqual(unseal(blob,key),raw);
 assert.equal(snapshotManifest(raw).counts.academic_documents,1);
 const broken=Buffer.from(blob);broken[broken.length-1]^=1;
 assert.throws(()=>unseal(broken,key));
 assert.throws(()=>unseal(blob,randomBytes(32)));
 delete tables.nota_orders;
 assert.throws(()=>snapshotManifest(JSON.stringify({format:'zainnet-operational-v1',captured_at:'2026-12-14T00:00:00Z',tables})));
});
