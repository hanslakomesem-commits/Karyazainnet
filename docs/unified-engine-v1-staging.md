# ZAIN.NET Unified Engine V1 — staging phase 4

This branch is intentionally not production-ready. Phase 1 passed all nine CI workflows. Phase 2 passed all nine CI workflows and connects Link 6 to the same production component, translation endpoint, template and page-rendering pipeline, with explicit server authorization at module entry, generation and export. It integrates the production Link 7 UI and document engine into the verified Neon recovery admin route, rather than copying article algorithms. The same engine provides source validation, Gemini planning, local fallback, original master templates, Word/PDF/CD and ZIP output. External services and render results still require integration verification.

Phase 3 passed all nine CI workflows and shares production CategorySection and ToolCard components, adds in-memory search and favorites, and connects local Menu 3 Link 2 and Link 3 numbering components. The old recovery mode is preserved when the opt-in flag is off. The rest of the dashboard, other modules and transaction failover remain incomplete; no external iframe modules are newly enabled.

Phase 4 connects the existing PhotoGrid, GabungFile and PisahSkripsi components and enables full Label103 UI in the opt-in admin staging mode. Splitter nested admin login and QRIS configuration/modal are not mounted in recovery. Entry and export require server verification; existing conversion/OCR endpoints retain their current authorization, and live staging credentials, API isolation and output parity still need end-to-end tests. Cover storage, external iframe modules, remaining dashboard/admin features and all financial failover remain out of scope of this phase.

## Safety boundary
- Default OFF: the frontend flag VITE_ZAIN_UNIFIED_NEON_DOCUMENTS and backend flag ZAIN_UNIFIED_NEON_DOCUMENTS must both be 1 for an isolated staging environment.
- ZAIN_UNIFIED_NEON_ADMIN_IDS must be an explicitly reviewed allowlist of Neon identity IDs. Do not infer admin rights from a client field or a stale balance. The server calls the existing verified academic_account_status RPC on Neon with the user's short-lived JWT. No cross-provider fallback of tokens or reservations.
- Neon is document-only, not a transaction authority. No automatic payment, refund, wallet write, account mutation, or replay is implemented by this router. Existing production access paths and emergency Supabase block remain unchanged.
- No service role, API secret or token is committed. No database migration, source data modification or deployment is included.
- Default recovery UI remains available while unified feature flags are off.

## Acceptance gates before production
1. Run CI, then isolated runtime build with dedicated staging Gemini quota. Verify actual OTP/session identity, role revocation, logout, invalid/expired tokens, header and reservation isolation. Confirm zero old-Supabase network requests when Neon mode runs.
2. Compare the same thesis fixtures through both providers using identical engine settings and versions. Verify title, author, program, template, native footnotes and bibliography, abstract policy, 15–17 target pages where applicable, Word compatibility, PDF, cover CD, five-file ZIP, signed-page library splits, errors and retry behavior. Compare normalized DOCX/PDF content rather than raw timestamps or ZIP metadata. Gemini output may vary; test semantic and layout invariants.
3. Inventory remaining menus and share their production UI and engine implementations; confirm each module's independent authorization, storage and export requirements. Link 6 and Link 7 code integration is staged; their real output comparison, remaining modules and dashboard parity are not complete.
4. Design financial migration on isolated branches: verify source user mapping and current wallet/holds/ledger, immutable operation IDs, authoritative single writer with fencing, idempotent settlement/refund, explicit cutover checkpoint, reconciliation and recovery. Never spend a recovery snapshot or retry uncertain payment against another database. No automated transaction failover until verified.
5. Run end-to-end role matrix and failure injection (timeouts, HTTP 402/429, interrupted export, stale snapshot, concurrent writes, failed primary recovery). Verify both independent Nota Jilid/Toga services, emergency stop and Neon recovery. Obtain verified staging results before enabling production flags or merging.

This is the first staged implementation, not full website equivalence.
