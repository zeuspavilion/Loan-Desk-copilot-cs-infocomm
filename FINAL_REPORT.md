# Final implementation report

## Delivery and verification

The primary application is now a full-stack local credit desk. The submitted package includes source, compiled frontend, synthetic originals, ground truth, tests, evaluation scripts, deployment configuration, a narrated demonstration and incremental Git history. The API uses SQLite on disk. Runtime inputs enter through document uploads. The deterministic engine owns both the recommendation and the draft note.

| Assignment requirement | Implementation and verification |
|---|---|
| Extract income, EMIs, average balance and returned payments | UTF-8 text, text PDFs, ruled ledger tables and English scanned PDF pages. Pytest covers table parsing. QA-204 passed real OCR. |
| Calculate EMI, FOIR and eligibility in code | Decimal arithmetic, zero-rate path, verified dependencies and principal ceiling. Tests cover the exact 50% boundary and a request just above it. |
| Explain at least five rules | Six versioned synthetic rules with status, observed value, threshold, explanation and document evidence. Missing evidence yields unknown values. |
| Draft a decision for an officer | Approve, Reject or Refer draft, separate officer decision with rationale, note export, corrections, source replacement and audit. |
| Synthetic data and evaluation | Ten development applicants and four additional frozen scenarios. Metrics and failure examples are in EVALUATION.md. |
| Reproducible setup and communication | Windows local launcher, Compose configuration, architecture diagram, demo recording, AI-use note and original commit history. |

## Executed checks

- Clean Python 3.11 virtual environment installed from requirements-dev.txt. A fresh checkout ran the API against an isolated SQLite database.
- Final backend suite: 24 passed. It exercises all ten original dispositions, independent arithmetic and boundary checks, malformed uploads, missing/contradictory data, provider failure, unsupported quotes, ruled PDF parsing, source replacement, stale writes, export and officer workflow. Upstream libraries emitted deprecation warnings.
- Original JavaScript regression suite: ten dispositions and five checks passed. Three original challenge narrations abstained.
- TypeScript check and Vite production build passed. A real Chrome end-to-end run created a file using two uploads, inspected sources, simulated an alternative term, corrected a label, overrode the recommendation, and verified audit history through the backend.
- Four held-out dispositions, four payslip net pay fields, thirteen transaction labels and forty-five quote/line checks matched. The single frozen average-balance oracle matched. In-process intake median was 88.45 ms over four files, with no paid calls.
- docker compose config -q passed. The local Docker daemon was unavailable, so container build/start has not been exercised. The Python startup path and prebuilt web client were exercised.
- No live model service was connected for the measured run. The provider interface, grounding checks and failure handling are implemented. Tests use explicit controlled provider outputs. Live model quality, latency and token cost remain unmeasured.

## Run and present

Run start.cmd with Python 3.11 on Windows, or docker compose up --build with a running Docker engine. Open http://127.0.0.1:8000. Start with LD-106 to explain policy precedence, then demonstrate a correction on LD-110. The root Demo.mp4 runs 3:44.

## Remaining improvements

The highest-value next test is a blind evaluation on more varied synthetic bank layouts, including false positives and OCR digit substitutions. A multi-month schema would support income stability and recurring obligation detection. A production deployment would need authenticated reviewer identity, a retention policy and operational controls. The present implementation targets a local interview demonstration.
