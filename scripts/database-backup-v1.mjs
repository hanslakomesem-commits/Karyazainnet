// ZAIN.NET passive backup V1. Manual CLI only; never imported by the website.
import {spawnSync} from 'node:child_process';
import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';

export const TABLES=Object.freeze([
 'academic_catalog','academic_completions','academic_documents','academic_link6_holds',
 'academic_link7_holds','academic_tool_holds','academic_trial_claims',
 'nota_admins','nota_member_payment_audit','nota_orders','nota_overdue_payment_audit',
 'nota_partners','nota_v10_audit','nota_v10_cancelled','nota_v10_operations',
 'toga_audit','toga_location_stock','toga_rentals','toga_stock',
 'zain_coupon_check_limits','zain_toga_coupons'
]);
const MAX=16*1024*1024;
const hash=b=>createHash('sha256').update(b).digest('hex');
export function validatedUrl(raw,provider){
 let u;try{u=new URL(raw);}catch{throw Error('Connection string '+provider+' belum valid.');}
 const host=u.hostname.toLowerCase();
 const allowed=provider==='source'?host.endsWith('.supabase.co')||host.endsWith('.pooler.supabase.com'):host.endsWith('.neon.tech');
 if(!allowed||!['postgres:','postgresql:'].includes(u.protocol)||!u.username||!u.password||u.hash||!u.pathname.slice(1))throw Error('Host atau kredensial '+provider+' tidak valid.');
 // No arbitrary libpq parameters that can override host, user, TLS or command options.
 for(const k of [...u.searchParams.keys()])if(!['sslmode','sslrootcert','channel_binding','connect_timeout'].includes(k))throw Error('Parameter koneksi tidak diizinkan: '+k);
 u.searchParams.set('sslmode','verify-full');u.searchParams.set('sslrootcert','system');u.searchParams.set('connect_timeout','10');
 return u.toString();
}
export function sourceQuery(){
 const entries=TABLES.map(t=>"'"+t+"', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public."+t+" x"+(t==='academic_documents'?" where split_part(trim(both '/' from x.path),'/',1)<>'auth_accounts'":"")+")");
 return "select jsonb_build_object('format','zainnet-operational-v1','captured_at',transaction_timestamp(),'tables',jsonb_build_object("+entries.join(',')+"))::text;";
}
export function snapshotManifest(raw){
 const s=JSON.parse(raw);
 if(s.format!=='zainnet-operational-v1'||!Number.isFinite(Date.parse(s.captured_at))||Object.keys(s.tables||{}).length!==TABLES.length)throw Error('Snapshot tidak lengkap.');
 const counts={};for(const name of TABLES){if(!Array.isArray(s.tables[name]))throw Error('Tabel tidak lengkap: '+name);counts[name]=s.tables[name].length;}
 return {capturedAt:s.captured_at,counts};
}
export function seal(raw,key){
 if(key.length!==32)throw Error('Kunci backup harus 32 byte.');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 const encrypted=Buffer.concat([cipher.update(gzipSync(raw)),cipher.final()]);
 return Buffer.concat([Buffer.from('ZNB1'),iv,cipher.getAuthTag(),encrypted]);
}
export function unseal(blob,key){
 if(blob.subarray(0,4).toString()!=='ZNB1')throw Error('Format cadangan tidak valid.');
 const decipher=createDecipheriv('aes-256-gcm',key,blob.subarray(4,16));
 decipher.setAuthTag(blob.subarray(16,32));
 return gunzipSync(Buffer.concat([decipher.update(blob.subarray(32)),decipher.final()]),{maxOutputLength:MAX});
}
function psql(uri,sql,readOnly){
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')&&!k.endsWith('_DATABASE_URL')&&k!=='ZAIN_BACKUP_KEY'));
 Object.assign(env,{PGDATABASE:uri,PGCLIENTENCODING:'UTF8',PGOPTIONS:'-c statement_timeout=30000 -c lock_timeout=5000'+(readOnly?' -c default_transaction_read_only=on':'')});
 const p=spawnSync('psql',['-X','-qAt','-w','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',maxBuffer:MAX*2,timeout:60000,env});
 if(p.error||p.status!==0)throw Error('Koneksi/SQL '+(readOnly?'baca':'tulis')+' gagal. Periksa psql 17+, TLS, izin database, kuota dan konfigurasi. Detail sensitif tidak dicetak.');
 return p.stdout.trim();
}
const init=`begin;
create schema if not exists zainnet_backup;
revoke all on schema zainnet_backup from public;
create table if not exists zainnet_backup.snapshots (
 id uuid primary key, captured_at timestamptz not null, sha256 text not null,
 payload bytea not null, created_at timestamptz not null default now()
);
revoke all on zainnet_backup.snapshots from public;
commit;`;
export function main(command,env=process.env){
 if(!['check','snapshot','verify'].includes(command))throw Error('Pilih check, snapshot, atau verify.');
 const source=command==='verify'?null:validatedUrl(env.SUPABASE_BACKUP_DATABASE_URL,'source');
 const target=validatedUrl(env.NEON_BACKUP_DATABASE_URL,'target');
 if(command==='check'){
  const check=uri=>psql(uri,'select 1;',true)==='1';
  if(!check(source)||!check(target))throw Error('Tes koneksi gagal.');
  console.log(JSON.stringify({source:'reachable',backup:'reachable',mode:'passive',promotion:'blocked'}));return;
 }
 const key=Buffer.from(env.ZAIN_BACKUP_KEY||'','base64');
 if(key.length!==32)throw Error('Atur ZAIN_BACKUP_KEY secara privat: kunci base64 32 byte.');
 if(command==='snapshot'){
  // One SQL statement => one consistent MVCC snapshot. Source is read-only.
  const raw=Buffer.from(psql(source,sourceQuery(),true),'utf8');
  if(raw.length>MAX)throw Error('Snapshot melebihi batas V1 16 MB.');
  const manifest=snapshotManifest(raw),blob=seal(raw,key),digest=hash(blob),id=randomUUID();
  // Encrypt before leaving the backup runner. No user rows in stdout or GitHub.
  psql(target,init,false);
  psql(target,`begin;
select pg_advisory_xact_lock(7284101);
do $$ begin if (select count(*) from zainnet_backup.snapshots)>=20 then raise exception 'Snapshot limit 20; review retention offline'; end if; end $$;
insert into zainnet_backup.snapshots(id,captured_at,sha256,payload)
 values ('${id}', '${new Date(manifest.capturedAt).toISOString()}', '${digest}', decode('${blob.toString('base64')}','base64'));
commit;`,false);
  verify(target,key,id);
  console.log(JSON.stringify({id,...manifest,bytes:blob.length,mode:'passive',verified:true,promotion:'blocked'}));
 }else{
  const id=env.ZAIN_BACKUP_SNAPSHOT_ID||'';
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('Atur ZAIN_BACKUP_SNAPSHOT_ID ke ID snapshot yang ingin diuji.');
  const manifest=verify(target,key,id);
  console.log(JSON.stringify({id,...manifest,verified:true,mode:'passive',promotion:'blocked'}));
 }
}
function verify(target,key,id){
 const raw=psql(target,`select json_build_object('sha256',sha256,'payload',encode(payload,'base64'))::text from zainnet_backup.snapshots where id='${id}';`,true);
 if(!raw)throw Error('Snapshot tidak ditemukan.');
 const row=JSON.parse(raw),blob=Buffer.from(row.payload,'base64');
 if(hash(blob)!==row.sha256)throw Error('Checksum snapshot berbeda.');
 return snapshotManifest(unseal(blob,key).toString('utf8'));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{main(process.argv[2]);}catch(e){console.error(e.message);process.exitCode=1;}
}
