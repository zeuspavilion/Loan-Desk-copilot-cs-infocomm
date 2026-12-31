# Evaluation

All benchmarks use synthetic documents authored for this project (not real bank data).

## 1. Held-out PDF & OCR Benchmark (`QA-201`–`QA-204`)

- **Command:** `TESSDATA_PREFIX=<tessdata-dir> python -m evaluation.run`
- **Results (with Tesseract OCR configured):**
  - `QA-201` (two text PDFs): expected `Approve`, got `Approve`
  - `QA-202` (duplicate instalment): expected `Refer`, got `Refer`
  - `QA-203` (closing-balance mismatch): expected `Refer`, got `Refer`
  - `QA-204` (image-only scanned slip, OCR): expected `Approve`, got `Approve`
- **Scores:**
  - Outcomes: **4/4**
  - Net-pay field: **4/4**
  - Transaction classification: **13/13** (vs **4/13** in original `engine.js` baseline)
  - Quote/location consistency: **45/45**
  - Average-balance oracle (`QA-201`, INR 52,300): **1/1**
- **Timing:** median `380.8 ms`, max `1,764.18 ms` (₹0 API cost).

## 2. Format Variants (`FMT-301`–`FMT-303`)

Ground truth: `data/ground_truth/format_variants.json`

- `FMT-301` (`INR`/`Rs.` currency, commas, aliases, ISO dates, reconciled): `Approve` (`matched`)
- `FMT-302` (ruled 4-column Debit/Credit PDF table, mismatch of `1,200.00`): `Refer` (`mismatch`)
- `FMT-303` (parenthesized negatives, `DR`/`CR` suffixes, omitted closing balance):
  - Default strict mode (`require_closing_balance: true`): `Refer` (FOIR withheld)
  - Compatibility mode (`require_closing_balance: false`): `Approve` (warning shown)

## 3. Local Live LLM Audit (Qwen2.5 1.5B via Ollama, ₹0 API cost)

| Batch (5 cases each) | Net-pay (offline / live) | Row labels (offline / live) | Draft outcome (offline / live) | Median time (offline / live) |
|---|---|---|---|---|
| `AUD` | 3/5 / 3/5 | 3/5 / 5/5 | 5/5 / 5/5 | 0.60 ms / 1,348 ms |
| `VAL` | 3/5 / 3/5 | 3/5 / 5/5 | 5/5 / 5/5 | 0.72 ms / 1,362 ms |
| `FIN` (untouched) | 3/5 / 5/5 | 3/5 / 5/5 | 5/5 / 5/5 | 0.69 ms / 1,418 ms |

- **Citation check (`FIN`):** 9/9 live citations matched source document, page, line, and quote (7/7 offline).
- **Reproduce:** `python -m evaluation.audit --dataset final_validation` (offline first, then with Ollama `LLM_BASE_URL` / `LLM_MODEL` set).

## 4. Automated Test Suite

- **Command:** `python -m pytest -q`
- **Result:** **82 passed** under strict default closing-balance mode (`require_closing_balance: true`).
- Covers math boundaries (0%, near-0%, 100%, 360 months), currency/date/period parsing, ruled PDFs, missing fields, closing-balance mismatch, prompt injection, malformed LLM JSON, HTTP 401/429/503, unregistered rule-ID guard, `OCR unavailable`, stale writes (`409`), and full review/audit lifecycle.

## 5. Honest Failures & Limitations

- **Unseen narrations (offline):** opaque labels like `XQF 309` abstain and trigger `Refer`.
- **Small model misses:** Qwen2.5 1.5B missed 4 unfamiliar positive net-pay descriptions across `AUD` and `VAL`.
- **Gross-pay & injection probes:** early live runs proposed gross pay (`75,000`) and an injected memo (`99,999`) as income; candidate filtering and mandatory officer review kept recommendations at `Refer` with `FOIR` withheld.
- **No large-model comparison:** only small local model (1.5B) vs offline was benchmarked.
- **Scope:** single calendar month per application, English-only OCR/aliases, synthetic documents, no subtle PDF forgery detection, and no multi-user auth/RBAC.
