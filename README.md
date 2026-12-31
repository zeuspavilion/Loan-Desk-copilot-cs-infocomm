---
title: Ledgerline Loan Desk Copilot
emoji: "📄"
colorFrom: green
colorTo: gray
sdk: docker
app_port: 8000
---

# Ledgerline | Loan Desk Copilot

An AI copilot for NBFC credit officers reviewing personal-loan applications. It ingests synthetic salary slips and bank statements (text, PDF, ruled tables, or scans), extracts facts with provenance, runs all financial math and policy checks in deterministic Python code, and drafts an `Approve` / `Reject` / `Refer` note so a human makes the final decision.

[Demo Video](Demo.mp4) · [Architecture](ARCHITECTURE.md) · [Evaluation](EVALUATION.md) · [AI Usage](AI_USAGE.md)

## Quick Start

**Windows (local, offline + OCR):**
```powershell
$env:TESSDATA_PREFIX = 'C:\path\to\tessdata'   # folder containing eng.traineddata (optional for text PDFs)
.\start.cmd
```

**Docker:**
```bash
docker compose up --build
```

Open **http://127.0.0.1:8000** (API docs: `/docs`). Ten synthetic applications (`LD-101`–`LD-110`) seed on startup.

**Optional local LLM (Ollama, ₹0 cost):**
```powershell
ollama pull qwen2.5:1.5b
$env:LLM_BASE_URL = 'http://127.0.0.1:11434/v1'
$env:LLM_MODEL = 'qwen2.5:1.5b'
$env:LLM_RESPONSE_FORMAT = 'schema'
.\start.cmd
```

## How It Works

```text
React/TypeScript UI  ──►  FastAPI (backend/main.py)
                            ├── Document Extractor (backend/documents.py)
                            │     PyMuPDF + ruled tables + Tesseract OCR + optional LLM (ambiguous lines only)
                            ├── Financial & Policy Engine (backend/engine.py + backend/policy.json)
                            │     Exact Decimal math (EMI, FOIR, balance) + rules P01–P06
                            └── SQLite (runtime/loan.db)
                                  Cases, original files, append-only audit log
```

## Key Decisions

- **AI reads; code calculates:** EMI, FOIR, principal ceiling, average daily closing balance, and closing-balance reconciliation use Python `Decimal`, never the LLM.
- **Fail closed:** Missing/mismatched closing balance (`require_closing_balance: true` by default), `OCR unavailable`, unverified LLM proposals, or unregistered rule IDs force **`Refer`** and withhold `FOIR`. (Set `"require_closing_balance": false` in `backend/policy.json` only for legacy compatibility.)
- **Source provenance:** Every extracted field and row stores page, line, verbatim quote, and verification status, re-checked by `source_flags()`.
- **Human-in-the-loop:** Officers can inspect originals, correct extractions, simulate loan terms, record overrides with mandatory reasons, and export notes. Optimistic locking (`revision`) prevents silent overwrites.

## Policy Rules (`backend/policy.json`)

| Rule | Check | Limit |
|---|---|---|
| `P01` | Source consistency flags | max `0` |
| `P02` | Salary credit deviation from payslip | max `5%` |
| `P03` | Verified monthly take-home | min `INR 25,000` |
| `P04` | Projected FOIR | max `50%` |
| `P05` | Returned mandates in period | max `0` (reject at `>= 2`) |
| `P06` | Average daily closing balance | min `INR 5,000` |

## Evaluation & Verification

```powershell
python -m pytest -q          # 82 passed (strict default closing-balance mode)
python -m evaluation.run     # QA-201..204 (incl. QA-204 OCR): 4/4 outcomes, 4/4 income, 13/13 labels, 45/45 quotes
```

- **Local live LLM (`FIN` batch, Qwen2.5 1.5B via Ollama):** 5/5 net-pay and 5/5 row labels live vs 3/5 each offline (~1.4s median live, <1 ms offline, ₹0 API cost).
- **Format variants (`FMT-301`–`303`):** covers INR/Rs./₹/comma/`(x)`/`DR`/`CR` amounts, aliases, date formats, and ruled 4-column Debit/Credit PDFs.

See [EVALUATION.md](EVALUATION.md) for full denominators, timings, and failure analysis.

## Limitations & Next Steps

- Single calendar month per application (real NBFCs typically review 3–6 months).
- Synthetic English-only documents; no Hindi/Marathi OCR or multi-bank forgery detection yet.
- No large-model vs small-model benchmark yet (only Qwen2.5 1.5B vs offline).
- Single-user demo without authentication or RBAC (add auth, retention policies, and multi-month statements before production).
