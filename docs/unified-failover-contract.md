# Unified Engine V1 — remaining module and failover acceptance contract

## Module inventory (from toolsData.ts)
- Shared in admin-only staging: art-6, art-7, split-3, num-2, num-3, foto-1, label-103, gabung-1, cover-3.
- Internal module not integrated: plag-2 (audit API authorization and export).
- Bundled static cover-2: existing renderer and OCR service; server Neon verification prepared, iframe credential/authorization and export path outstanding.
- Separate applications: art-1–5, split-1–2, num-1, mak-1–3, plag-1, prop-1, ref-1, cover-1. Do not expose unaudited external iframes, old authentication or production credentials.
- Independent production services: nota-1, toga-1. Do not change their separate Supabase or recovery data.

## Financial authority: design only, not implemented
1. A verified identity mapping, ledger checkpoint and reconciled current balance are mandatory; snapshots with REVIEW or unknown age are not spending authority.
2. Exactly one database must be the authorized writer for a wallet at any given time, including holds, settlement, refund and top-up. A coordinator with durable epoch/fencing must deny stale writers. A health timeout alone is not permission to promote.
3. Every operation has a stable operation ID and immutable canonical parameters. Replays with identical parameters return the original recorded result; conflicting replays are rejected. Reservation and settlement are atomic in the active authoritative database.
4. If the first writer's response is lost, resolve the same operation ID at the authoritative writer. Never replay the uncertain operation at a different database. Unresolved operations remain pending; reject new spending when authority cannot be proven.
5. Failover requires proof old writer is fenced, a consistent checkpoint, no unresolved operations, and verified identity/ledger equivalence. Failback repeats these gates; no automatic overwrite of either ledger.
6. Isolated tests: concurrent holds, insufficient funds, duplicate callbacks, lost acknowledgement, expired holds, repeat refunds, stale epoch, network partition, primary recovery, and exact ledger/balance reconciliation. Then real staging workflow tests for all roles and modules. No production activation until all gates pass.

The current document router is not a financial failover implementation. All Neon wallet mutations stay blocked.
