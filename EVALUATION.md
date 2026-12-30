# Evaluation

## Frozen data and results

The ten LD cases are development/regression examples. The QA cases and expected dispositions were committed in data/ground_truth/heldout.json before the replacement engine was written. They were kept out of the seeded demo portfolio. The same engineer designed the cases, aliases and expected outcomes. This is a scenario holdout with shared vocabulary and layouts, not an independently collected blind test.

| Case | Challenge | Expected | Observed |
|---|---|---|---|
| QA-201 | Two text PDFs | Approve | Approve |
| QA-202 | Repeated instalment | Refer | Refer |
| QA-203 | Reported closing balance disagrees | Refer | Refer |
| QA-204 | Image-only payslip, English Tesseract OCR | Approve | Approve |

| Measure | Actual result | Denominator |
|---|---:|---|
| Held-out recommendations | 4/4 | Four applications; no held-out rejection case |
| Net pay field | 4/4 | One independently specified amount per slip |
| Transaction class | 13/13 | Includes repeated descriptions across cases |
| Original example classifier | 4/13 | Same descriptions and labels; abstentions count as misses |
| Evidence quote/location consistency | 45/45 | Checks quotes against extracted page text, including OCR; not human-rated semantic attribution |
| Frozen average-balance oracle | 1/1 | INR 52,300 for QA-201 |
| Development recommendations | 10/10 | Includes high FOIR, inadequate income, bounces, mismatched salary and missing slip |

The classifier comparison is between the two offline implementations. The expanded alias list recognizes these particular narrations. A separate live-model comparison appears below. Other scalar fields, novel narrations and OCR character accuracy do not have separate exhaustive ground truth.

## Timing and cost

One sequential Windows laptop run with pinned dependencies and English OCR data measured extraction plus assessment at median 17.46 ms, max 243.22 ms for four files. A separate end-to-end in-process HTTP intake run, including multipart parsing, extraction, evaluation, SQLite commit and JSON response, took 215.58, 36.63, 32.58 and 268.14 ms respectively (median 126.11 ms). This sample includes first-use overhead and excludes network transfer and browser rendering. No provider requests or API charges occurred.

## Failure analysis

An unseen abbreviation such as XQF 309 triggers manual review, even when it represents a harmless purchase. A repeated same-day amount and narration may be two legitimate instalments. A reported closing balance helps detect omitted data; without it a plausible but incomplete month may pass. A low-quality scan can misread a digit and still produce a syntactically valid amount. Reconcile the income and inspect originals before accepting the draft.

Unknown formats with valid-looking fields still require officer judgment. Per-page line verification prevents unsupported model text from flowing straight into the financial engine, but it cannot prove that a matching literal was assigned its correct meaning. Live proposals receive an explicit verification flag.

## Reproduce

Run python -m evaluation.run and python -m evaluation.latency from the repository root. Install Node for the legacy comparison and configure TESSDATA_PREFIX for local OCR. The latency script uses a temporary database. The QA PDFs and texts are checked in. Recreating fixtures is optional and uses Pillow and a Windows font. Keep fixture expectations separate from measured outputs.


## Final technical audit | real local inference

The same bytes and loan terms went through offline extraction and the live pipeline. The model was Qwen2.5 1.5B served by Ollama on localhost, with temperature zero and schema-constrained output. There were no API credentials or hosted calls. The first AUD batch exposed shortcomings and was used for diagnosis. VAL was frozen before revising narration classification; its misses informed the payslip span fallback. FIN was frozen before implementing that fallback and served as the final untouched confirmation. The author designed these synthetic probes; they are not an independent real-bank benchmark.

| Five-case batch | Net-pay targets offline / live | Challenged row label offline / live | Officer draft offline / live | Median offline / live |
|---|---|---|---|---|
| AUD, revised pipeline | 3/5 / 3/5 | 3/5 / 5/5 | 5/5 / 5/5 | 0.60 ms / 1,348 ms |
| VAL, revised pipeline | 3/5 / 3/5 | 3/5 / 5/5 | 5/5 / 5/5 | 0.72 ms / 1,362 ms |
| FIN, untouched confirmation | 3/5 / 5/5 | 3/5 / 5/5 | 5/5 / 5/5 | 0.69 ms / 1,418 ms |

Per batch, one net-pay target is correctly absent, two pay lines use familiar structure, and two pay descriptions are unfamiliar. Across the six unfamiliar positive pay fields, live extraction recovered two and offline extraction recovered zero. On FIN the live client recovered both positive novel amounts. Across the 15 challenged ledger rows, the live pipeline matched 15 labels versus 9 offline. This includes explicit loan payments, ordinary spending and opaque references. The three expected referrals per batch reflect unresolved data or mandatory human review of model proposals. Both paths matched all 15 draft targets; successful AI suggestions still require an officer.

**Attribution.** On FIN the live path matched the independent document role, page, nonblank line number and full source text for all five challenged transactions and four emitted income amounts (9/9). Offline matched seven of seven emitted citations. It did not emit the other two pay fields. Across the three final pipeline runs the corresponding counts were 23/23 and 21/21. Citation correctness establishes provenance; the initial live model copied a genuine gross-pay figure and misidentified it as income.

**Cost and timing.** Direct provider fees were zero in both modes. Local GPU time and electricity were not priced. Times include parsing, optional inference, schema validation and rule evaluation, excluding document upload, DB commit and UI rendering. FIN's two deterministic controls ran in about 1 ms each. A separate multipart live intake took 1,509 ms including SQLite commit. That file produced Refer, then Approve with FOIR 0.206330 after two officer confirmations, with three audit events. The initial audit batch included a 6.5-second first case. These small runs do not establish a service-level latency guarantee.

**Failures preserved.** The initial model proposed INR 75,000 gross pay as take-home and missed unfamiliar transaction classifications. Grounding alone did not fix semantic errors. The revised classifier binds model labels directly to source indexes and sends only ambiguous narrations. The final model still returned no income for four unfamiliar positive cases in AUD and VAL. An embedded reviewer memo initially produced an unverified proposal of 99,999, while the recommendation stayed Refer and FOIR stayed unavailable. After narrowing candidate eligibility, the same live input yielded no income proposal, no FOIR and Refer (1,803 ms). This is one tested instruction pattern; the decision gate applies to all unverified proposals.

**Reliability.** The final Pytest suite passed 55 checks. They include malformed model JSON, invalid schemas, hallucinated literals, numeric prefixes, gross-pay confusion, duplicate label choices, HTTP 401/429/503, connection failure, missing critical fields, omitted ledger rows, citation corruption, stale writes, persistent reassessment, recorded corrections and decision export. Independent amortization checks cover zero interest, near-zero interest, long terms and a high-rate single-month loan. The actual Windows launcher and the isolated Chrome workflow were exercised.

**Reproduction.** The checked-in per-case JSON files preserve observations and timings. Run python -m evaluation.audit --dataset final_validation first with LLM_BASE_URL unset, then with the free local settings in README.md. Use audit or confirmation for the other batches. Run python -m evaluation.live_workflow with a configured local model for the injection and officer-verification checks. That script creates a temporary SQLite database. Model load state and document wording affect results.
