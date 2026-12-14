# ZAIN.NET Database Backup V1 — Neon Free

Status: passive encrypted snapshot only. No runtime failover, no write to Supabase, no live customer migration, no auto-promotion. Never use snapshot data as authoritative balance.

## Scope
21 operational public tables (academic documents including wallets/quotas/transactions, payment holds, completions, catalog, nota orders and audit, toga stock/rentals/coupons). Legacy auth_accounts documents, Supabase Auth credentials/sessions, storage object bytes, notifications and trading research are excluded. A snapshot is a logical JSON export, not a PostgreSQL replica or complete disaster recovery image.

## Setup
Create a dedicated Neon Free project/database in your own account. Use a trusted private backup runner with Node 22 and psql/libpq 17+ (system CA support). Set the following environment secrets locally; never put credentials or customer snapshots in the public GitHub repo or VITE_ frontend variables:
- SUPABASE_BACKUP_DATABASE_URL: preferably a restricted read-only PostgreSQL role that can select all scoped records. Full source access must be verified; do not silently use RLS-filtered snapshots.
- NEON_BACKUP_DATABASE_URL: dedicated Neon database role with schema creation rights for the initial setup.
- ZAIN_BACKUP_KEY: base64 32 random bytes. Generate and store offline securely, e.g. node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))". Losing the key makes recovery impossible. Do not disclose it to chat or logs.

Commands (from repository root):
```sh
node scripts/database-backup-v1.mjs check
node scripts/database-backup-v1.mjs snapshot
# set ZAIN_BACKUP_SNAPSHOT_ID to the printed ID
node scripts/database-backup-v1.mjs verify
node --test tests/database-backup-v1.test.mjs
```

Source read uses one PostgreSQL statement and one MVCC snapshot; transaction read-only, no repeated polling. Gzip + AES-256-GCM encryption before upload, SHA-256 and decryption verification after storage, counts only in console. No credentials in command arguments. Up to 20 snapshots; retention review is manual, no automatic deletion. Snapshot V1 limit 16 MiB uncompressed. Free tier limits apply. A connection check doesn't prove full source access; compare exact counts with source admin independently before relying on backup. No schedule is installed.

## Next phase (not implemented)
After a verified snapshot and separate restore drill, create relational schema/API compatible with Supabase, migrate identities securely with session invalidation/re-login, cover storage, reconcile balances and transaction holds, fence writes to the primary, and test failback. Keep automatic switching and backup-side financial writes disabled until those tests pass. A Neon JSON snapshot alone cannot serve the website or authenticate users.
