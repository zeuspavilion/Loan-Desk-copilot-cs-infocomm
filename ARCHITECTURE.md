# Architecture

Single-process app serving both the React UI and FastAPI backend, so every UI action shares the same calculation and storage boundary.

```mermaid
flowchart LR
    Client[React officer workspace] --> API[FastAPI]
    API --> Reader[PDF text, ruled tables, UTF-8 or OCR]
    Reader --> Parse[Field and transaction parser]
    Reader -. optional .-> LLM[Configured structured model]
    LLM --> Verify[Schema, line and literal verification]
    Verify --> Parse
    Parse --> Reconcile[Identity, period, credit and ledger checks]
    Reconcile --> Policy[Decimal arithmetic and versioned rules]
    Policy --> Draft[Recommendation and evidence-linked note]
    Draft --> DB[(SQLite)]
    API --> DB
    DB --> Client
```

## Storage & Review Lifecycle

- **`Original`:** stores raw uploaded bytes keyed by generated ID and scoped to a case. Replacing a document keeps the previous original.
- **`Case`:** holds the latest review JSON (terms, extracted fields, page text, evidence, metrics, reconciliation, and officer disposition).
- **`Event`:** append-only audit log recording timestamp, reviewer, reason, policy version, rule snapshot, and revision.
- **Corrections:** record before/after values with exact source page and line, then reassess.
- **Simulator:** reads the same case state without writing to SQLite.

```mermaid
sequenceDiagram
    actor Officer
    participant UI as Workspace
    participant API as FastAPI
    participant DB as SQLite
    Officer->>UI: Correct a source field and explain
    UI->>API: Value, reason, actor, expected revision
    API->>API: Reconcile and recompute draft
    API->>DB: Update matching revision and append audit event
    alt Revision still current
        DB-->>UI: New revision and reopened review
    else Concurrent update
        API-->>UI: 409 (reload latest case before retry)
    end
```

## Limits & Failure Handling

- **Upload bounds:** max 2 MB per file, 4.1 MB HTTP body, 8 PDF pages, 90,000 characters, 250 non-empty lines per page; pixel area capped before OCR.
- **Validation:** checks file extensions, PDF magic bytes, encryption, and UTF-8 decoding; rejects invalid files with structured errors (`422`/`413`).
- **LLM timeouts:** 5s connect, 60s read, 1 retry. Provider failures fall back safely to deterministic facts and trigger `Refer` for unresolved items.
- **Logs:** structured events exclude document contents and credentials.
- **Evidence scope:** coordinates map to non-blank lines in extracted page text (source match proves textual provenance, not forgery-free authenticity).
- **Security scope:** single-user local demo without authentication; SQLite file is writable by its host user.

## AI Safety Boundary

- **Deterministic first:** known fields, aliases, and ruled tables bypass the LLM completely.
- **Strict schema & grounding:** ambiguous lines only accept Pydantic-validated proposals matching the full source quote, line index, document role, and literal token boundary.
- **Income protection:** explicit gross-pay, taxable, CTC, and instruction-like text are excluded from income candidates.
- **Row labeling:** unfamiliar narrations are classified in a separate batch; the model cannot alter amounts, dates, or drop rows. Missing/duplicate selections abstain.
- **Unverified = Refer:** only `source matched` and `officer corrected` values enter financial math. Missing/mismatched closing balances (strict default) and unregistered policy rule IDs also force `Refer`.
