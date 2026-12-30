# Implementation plan
Baseline: clean at 8c3c4d3. Ten labels and five arithmetic checks pass. Three unseen descriptions abstain. No runtime dependencies. UI, data and decisions all live in browser memory.
Retain original tests and case texts as regression controls. Replace UI and engine at the primary entry point. Archive legacy implementation. Current parser assumes fixed header position, one monthly period and uniquely identifiable salary. No independent closing balance, identity checks beyond file ID, audit history or page citations. Duplicate events inflate aggregates.
1. Freeze independent fixture expectations and provenance before tuning.
2. Parse uploaded bytes, preserve original and page text. Unknown rows must block approval.
3. Centralize deterministic calculations and versioned rules. Contradictions take precedence.
4. Persist immutable review revisions. Simulator must leave case unchanged. Corrections and final disposition require justification.
5. Wire a typed browser workspace to the API. Package one service and persistent volume.
6. Run regression, held-out, API, UI and clean-start checks. Record measured limits and unavailable integrations.

## Acceptance record

| Phase | Accepted work | Check |
|---|---|---|
| 0 | Clean baseline, limitations and frozen labels recorded | Legacy tests passed |
| 1 | Typed frontend, Python backend, database and pinned setup | Build and fresh environment verified |
| 2 | Original document storage, PDF, tables, OCR, schema and source lines | Table, malformed input, quote and scan checks |
| 3 | Decimal arithmetic and six configurable rules | Boundary and known-value checks |
| 4 | Identity, period, payroll, deposit, duplicate and balance checks | Synthetic contradictions produce referrals |
| 5 | Editable fields, source updates, final officer decision, audit and export | API lifecycle and stale-write checks |
| 6 | Complete API-backed review workspace and simulator | Browser workflow passed |
| 7 | Independent expected results and measured evaluation | See EVALUATION.md for counts and denominators |
| 8 | Persistent local service, size limits, structured logs, Compose definition | Local service verified; Docker runtime unverified |
| 9 | Setup, architecture, evaluation, AI disclosure and updated video | FINAL_REPORT.md lists scope and remaining limits |
