---
title: Ledgerline Loan Desk Copilot
emoji: "📄"
colorFrom: green
colorTo: gray
sdk: docker
app_port: 8000
---

# Ledgerline | Loan Desk Copilot

A credit officer reviewing a personal loan needs an answer to two questions: can the applicant afford the instalment, and can the documents support that conclusion? Ledgerline ingests synthetic payslips and statements, computes the financial metrics, cites the evidence behind each policy check, and prepares a draft for the officer.

## Run

With Docker Desktop running, execute **docker compose up --build** in this folder and open **http://127.0.0.1:8000**. The first build downloads dependencies and English OCR data. SQLite lives in the named reviews volume. Ten fictional applications appear on first startup.

**Windows without Docker:** install Python 3.11 and run **start.cmd**. It creates a virtual environment, installs pinned dependencies and starts the same API with the prebuilt React client. For scans, install English Tesseract data and set TESSDATA_PREFIX to the directory containing eng.traineddata before starting. Text PDFs and UTF-8 documents work without OCR data. On macOS or Linux use Python 3.11 in a virtual environment, run pip install -r requirements.txt and then python -m uvicorn backend.main:app. The web address is the same. Stop the server with Ctrl+C.

The default processing mode is local and offline after installation. All customer records and policies are fictional. Run this single-user demonstration on loopback. It has no account authentication. Reviewer names are self-reported.

## A three-minute review

1. Open LD-101. Expand P04 and inspect the payslip and instalment evidence. Change principal to 750000 in Simulator and calculate. Return to Assessment to see the stored request.
2. Open LD-106. The INR 62,000 payslip disagrees with INR 48,000 in salary credits. The EMI remains calculable. Verified income and FOIR are withheld.
3. Open LD-110. Examine the unknown debit. In Correction, select XQF 309. For this fictional example, classify it as other, enter your reviewer name and a reason, and save. Review the new assessment. Record a disposition and inspect Audit.
4. For fresh intake, choose New and enter **QA-201**. Upload the corresponding slip.pdf and statement.pdf from data/synthetic_documents/QA-201. Try QA-204 for a scanned slip. For LD-108, use Sources to add a missing payslip. Every synthetic source must carry the matching application ID.
5. Use Officer decision > Export note to download the draft, policy version, revision and officer disposition.

[Watch the 3:44 narrated demo](Demo.mp4) | [Architecture](ARCHITECTURE.md) | [Evaluation](EVALUATION.md) | [Final implementation report](FINAL_REPORT.md) | [AI use](AI_USAGE.md)

## Components and policy

React/TypeScript calls a Python FastAPI modular monolith. SQLAlchemy stores application state, original document bytes and append-only review events in SQLite. PyMuPDF reads PDF text and ruled transaction tables. Its Tesseract integration processes image-only pages. The officer can inspect original documents, page text, evidence quotes and classifications.

Edit **backend/policy.json** to change the fictional policy and assign a new version. P01 checks completeness and consistency. P02 permits at most 5% salary deviation. P03 requires INR 25,000 monthly income. P04 limits projected FOIR to 50%. P05 refers one returned mandate and rejects two or more. P06 refers an average balance below INR 5,000. An unresolved evidence problem takes priority over affordability findings. Existing records retain their last assessment until reassessed.

The engine calculates EMI using the reducing-balance annuity formula and a separate zero-interest path. FOIR is existing and proposed monthly instalments divided by verified net pay. The principal ceiling inverts the payment factor using remaining FOIR headroom. It is an affordability ceiling under P04. Other rules can still refer or reject the file. Average balance weights every signed transaction by the number of calendar days from posting to month-end, inclusive.

## Document scope and AI configuration

See the sample files for the supported layout. Inputs represent a complete **single calendar month** with INR amounts, day/date, narration and opening balance. A reported closing balance enables an arithmetic cross-check (`Matched`, `Mismatch`, or `Closing balance missing` in the reconciliation card). English text and legible scan quality matter. The service supports common synthetic field aliases (`Applicant ID`, `Pay Period`, `Net Take-Home`, `Opening Bal`, `Beginning Balance`, `Closing Bal`, `Ending Balance`, `Balance B/F`), INR currency formats (`INR 64,000.00`, `Rs. 4,500`, `₹1,20,000.50`, `(4,000.00)`, `DR`/`CR` suffixes), normalized dates/periods (`November 2026`, `2026/11`, `2026-11-02`, `02/11/2026`, `02 Nov 2026`), and both 3-column signed and 4-column Debit/Credit transaction tables (including ruled PDF tables).

Set `"require_closing_balance": false` in **backend/policy.json** only if you need **compatibility mode** for legacy `LD-*` and `FIN-*` fixtures that omit a reported closing balance. The default is **`true` (strict closing-balance verification)**: any statement missing a closing balance is referred (`Missing closing balance`) and verified income/FOIR are withheld until complete evidence is supplied. In compatibility mode, a missing closing balance still appears as a warning in the Assessment view.

Any unregistered policy rule ID added to **backend/policy.json** cannot silently pass: it is reported as `unknown`, added to `warnings` and the decision note, and forces the draft outcome to `Refer`.

For scanned PDFs on Windows (such as `QA-204`), point `TESSDATA_PREFIX` at the directory containing `eng.traineddata` before launching (verified locally with `C:\Users\Ronit\Documents\Codex\2026-12-30\i\work`):

    $env:TESSDATA_PREFIX = 'C:\Users\Ronit\Documents\Codex\2026-12-30\i\work'
    .\start.cmd

The offline path uses deterministic label aliases. Optional live mode accepts an OpenAI-compatible chat-completions endpoint. Copy .env.example to .env for Compose, set LLM_BASE_URL including the API prefix, LLM_MODEL, and an optional LLM_API_KEY, then restart. For direct Python startup set these environment variables in the shell. Only configure an endpoint permitted to receive the synthetic documents. Inside Docker, localhost refers to the container. Use a reachable endpoint address. No remote key is needed for the demo.

The backend sends per-page lines as untrusted input. A strict schema restricts model output, quote and line checks reject unsupported values, and proposed semantic mappings require officer review. The structured model can map scalar fields and suggest classifications on parsed rows. Both the Assessment and Sources views expose explicit processing-state badges (`Deterministic`, `Offline`, `Live LLM`, `Model unavailable`, `OCR`, `OCR unavailable`, `Ruled table`, `PDF text`, `Text`). Unknown table shapes still require a replacement source. The final audit exercised Qwen2.5 1.5B through a real local Ollama endpoint.

The Assessment view pairs policy findings side-by-side with a sticky Document Evidence viewer. Clicking any source reference chip jumps directly to the matching document, page, and highlighted line.

Three additional format-variant PDF cases are included in `data/synthetic_documents/FMT-301` through `FMT-303` (ground truth in `data/ground_truth/format_variants.json`) to demonstrate alias, currency, date, and ruled 4-column Debit/Credit table handling without altering the seeded `LD-*` portfolio.

## Reproduce the live AI path on Windows

The verified launcher is **start.cmd**. Keep its terminal open while using the site. A refused connection means there is no listener at that address; check the launcher output for dependency or port errors. The default database is runtime/loan.db. Relaunching preserves applications and event history.

For free local AI, start Ollama and run `ollama pull qwen2.5:1.5b` once. With Ollama serving on its usual port 11434, run these commands in PowerShell from the project folder:

    $env:LLM_BASE_URL = 'http://127.0.0.1:11434/v1'
    $env:LLM_MODEL = 'qwen2.5:1.5b'
    $env:LLM_RESPONSE_FORMAT = 'schema'
    .\start.cmd

The audit used a dedicated Ollama process on port 11439. Substitute that port if using this machine's running audit endpoint. For OCR, set TESSDATA_PREFIX before launch. The Windows tests used English traineddata and Python 3.11. A first model download is about 1 GB. No key is required. To use offline mode in a fresh shell, leave LLM_BASE_URL unset. The packaged default is offline.

To see genuine inference, create application **FIN-1** and upload the two text files in data/synthetic_documents/FIN-1. Inspect the payslip amount and transaction label in Sources, alongside the processing mode. In the recorded live run both proposals matched their evidence, the initial outcome was Refer, and officer confirmation of both values produced Approve. Unchanged seeded records retain their historical processing mode.

Across the final five frozen cases, live processing matched 5/5 net-pay targets and 5/5 transaction labels, versus 3/5 for each offline. On two earlier batches the final model still missed four unfamiliar take-home descriptions. See EVALUATION.md for denominators, costs, and failure analysis.

## Development

Use Node 22. In frontend, run npm ci and npm run build. The built assets are included so reviewers can use the Python path without Node. Install requirements-dev.txt in the backend environment.

    python -m pytest -q
    node tests/check.js
    python -m evaluation.run
    python -m evaluation.latency
    node tests/browser.cjs

The browser check starts an isolated backend and a headless Chrome session. Set CHROME_PATH and PYTHON to executable paths if necessary. Set TESSDATA_PREFIX for the scan benchmark. API explorer: http://127.0.0.1:8000/docs. The original browser prototype and video are retained in legacy for comparison. The assignment submission uses the root-level Demo.mp4.

## Boundaries

The ten development files and four frozen evaluation cases are small and template-oriented. The system cannot prove a statement is complete, detect deliberate forgery, estimate default probability or validate long-term salary stability. Officers must investigate referrals and review any approval draft. Before piloting with actual applicants, add authenticated identities, access controls, operational retention rules and independently labelled multi-bank statements.
