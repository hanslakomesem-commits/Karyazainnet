# V4.3 Link 6/7 recovery: production activation gates

Status: private synthetic SQL lab verified on existing Neon test branch. Not a live wallet, no browser grants, no customer funds.

Live audit (14 Dec 2026 WIB): 7 verified source accounts mapped, 2 UID/email balances match both current source and snapshot, 1 disagrees, 1 has only one usable source, 3 lack valid matching records. One account has existing Link 6/7 quota. No pending Link 6 or Link 7 source holds observed at audit time. This does not prove a globally quiescent wallet.

Live catalog: both Rp20,000; configured reseller discount 50%, Link 6 denied to reseller, Link 7 Rp10,000. Admin free follows application policy; verify all paths before release. Prices in tests are synthetic fixtures, not a permanently hard-coded production tariff.

Before enabling payments:
1. Reconcile each source UID and all wallet mutations from authoritative journal, topups, holds, refunds, adjustments and legacy quota. Missing != zero. Block any unresolved account. Never copy a snapshot balance as available funds.
2. Implement and verify one authoritative wallet writer for ALL wallet operations (legacy Supabase RPCs, direct writes, admin adjustments, Midtrans webhooks, shared tool holds, background expiry jobs). Fence old writer with a durable epoch and deny stale operations. If no exclusive writer can be proven during outage, fail closed. Do not merely toggle a frontend flag on connectivity failure.
3. Persist a durable operation ID, source UID, tool, tariff version and state in ledger/outbox. Deduplicate all writes and replay. Keep consistent ownership across providers; do not accept client-supplied UID/role/price as authority. Preserve existing quotas and admin/reseller rules.
4. Integrate the original Link 6/7 components and all job endpoints with live Neon token verification, reservation ownership and trusted server-issued output/delivery receipt. Lab receipt strings are synthetic placeholders, not evidence of actual file delivery. A web browser cannot conclusively prove that a file reached the user's disk; choose recoverable server delivery and an explicit confirmation/refund policy. Failed generation, cancellation and expired uncompleted holds must refund exactly once; a completed hold cannot be automatically refunded twice.
5. Test concurrency across Link 6/7 and other paid tools, duplicate webhook, network timeout after commit, failed or interrupted download, browser refresh, expiration, retry, account switch, auth revocation, stale tariff, database cutover/failback and ledger replay. Test on a separate environment without customer funds. Verify storage of output and download retry without extra charge.
6. Activate only after full end-to-end test and audited reconciliation; monitor both balances and ledger. If verification fails keep read-only recovery mode. No paid infrastructure required by this lab.

SQL lab uses advisory locking and row locks, an immutable terminal status, one held reservation per UID/tool, server-supplied tariff fixtures and unique delivery receipts. 22 sequential synthetic scenarios executed with rollback; concurrency, browser OTP, real document delivery and failover not yet tested. SQL functions remain security invoker and unavailable to anonymous/authenticated Data API roles.
