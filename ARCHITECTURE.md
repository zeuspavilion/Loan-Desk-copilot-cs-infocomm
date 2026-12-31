# Architecture

One application process serves both the browser client and the API. This makes a reproducible single-laptop review possible while giving every UI control the same calculation and persistence boundary.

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

## Storage and review lifecycle

Original stores bytes keyed by a generated ID and scoped to a case. Case holds the latest review JSON, including terms, fields, page text, evidence, financial metrics and officer disposition. Event records the timestamp, reviewer, reason, policy, rule snapshot and revision. Source replacement preserves the previous original. Corrections record before and after values with a source location. Simulator requests read the same state without writing.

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

## Failure behavior

Uploads are bounded to 2 MB per source, 4.1 MB per HTTP body, eight PDF pages, 90,000 extracted characters and 250 nonempty lines per page. Pixel area is bounded before OCR. Extensions, PDF signatures, encryption and UTF-8 decoding are checked. Size and format failures return structured errors. The client uses a 5-second connection timeout, a 60-second read timeout and one connection retry. OCR and analysis run synchronously, with a Docker concurrency limit. Structured log events exclude source documents and credentials. This is a local single-user service; the audit database is editable by its filesystem owner.

Evidence coordinates refer to nonblank lines in extracted page text. Ruled table cells are joined in reading order. OCR text is evidence of the transcription, and the original page is the visual reference. A source match establishes textual provenance; it cannot establish document authenticity.

## Audited inference boundary

Known fields and ledger aliases bypass inference. Ambiguous scalar lines use structured field proposals; the backend checks the full source quote, line index, role and complete literal boundaries. For an unresolved payslip, an optional second pass selects a printed numeric span by index. The backend owns the span characters and citation. Explicit gross-pay and decision-instruction text is excluded from income candidates. This filter supplements the mandatory officer-verification gate.

Unfamiliar parsed transaction narrations are sent in a separate batch. The model can suggest one label for an indexed input. It cannot supply an amount, change a transaction date, suppress a ledger row, or write a rule outcome through that interface. Missing and duplicate label selections abstain. Provider failures leave the deterministic facts intact; unresolved data leads to referral.

Before evaluation, the engine checks the original extracted page location, source line and document identifier, verifies deterministic values and transaction amounts against that line, and accounts for every non-header statement line. Only source-matched and officer-verified facts enter financial decisions. Each application created by an older parser receives one startup reassessment; a changed finding reopens the review and appends an event. OCR transcription and the completeness of the supplied file remain external trust boundaries.
