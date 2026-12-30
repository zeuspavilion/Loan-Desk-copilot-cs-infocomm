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
- Final backend suite: 55 passed. It exercises all ten original dispositions, independent arithmetic and boundary checks, malformed uploads, missing/contradictory data, provider failure, unsupported quotes, ruled PDF parsing, source replacement, stale writes, export and officer workflow. Upstream libraries emitted deprecation warnings.
- Original JavaScript regression suite: ten dispositions and five checks passed. Three original challenge narrations abstained.
- TypeScript check and Vite production build passed. A real Chrome end-to-end run created a file using two uploads, inspected sources, simulated an alternative term, corrected a label, overrode the recommendation, and verified audit history through the backend.
- Four held-out dispositions, four payslip net pay fields, thirteen transaction labels and forty-five quote/line checks matched. The single frozen average-balance oracle matched. In-process intake median was 126.11 ms over four files, with no paid calls.
- docker compose config -q passed. The local Docker daemon was unavailable, so container build/start has not been exercised. The Python startup path and prebuilt web client were exercised.
- Real local Qwen2.5 1.5B inference ran through Ollama. Final frozen five-case comparison: live net-pay target 5/5, transaction classification 5/5, rule recommendation 5/5; offline 3/5, 3/5, 5/5. On the earlier ten challenges the final pipeline missed four differently worded take-home amounts. Fees were zero. A live API intake plus officer-verification test went from Refer to Approve only after two confirmed corrections.
- The actual Windows start.cmd launcher served HTTP 200 and reopened all ten seeded applications from disk. TypeScript, the production build, Chrome workflow and original JavaScript tests passed. Docker Compose configuration passed; the Docker engine was unavailable.
- Correctness fixes cover numeric substring matches, unaccounted statement lines, unknown evidence states, permissive narration normalization, gross-pay proposals and explicit reviewer memos. Existing affected reviews reopen with an audit event. A live embedded-direction test returned no income, no FOIR and a referral. The system cannot guarantee detection of all adversarial wording or missing pages.


## Run and present

Run start.cmd with Python 3.11 on Windows, or docker compose up --build with a running Docker engine. Open http://127.0.0.1:8000. Start with LD-106 to explain policy precedence, then demonstrate a correction on LD-110. The root Demo.mp4 runs 3:44.

## Remaining improvements

The highest-value next test is a blind evaluation on more varied synthetic bank layouts, including false positives and OCR digit substitutions. A multi-month schema would support income stability and recurring obligation detection. A production deployment would need authenticated reviewer identity, a retention policy and operational controls. The present implementation targets a local interview demonstration.

## Submission assessment

Ready for the scoped take-home and an officer-assisted demo. Demonstrate FIN-1 live and show a failed layout as well as the successful example. The assignment core is covered. Live parsing of arbitrary bank layouts, multi-month completeness, authentication and production deployment remain outside the demonstrated scope. See EVALUATION.md for the original failed live run as well as the final results.
