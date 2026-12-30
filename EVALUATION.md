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

The classifier comparison is between the two offline implementations. The expanded alias list recognizes these particular narrations. A live model was not benchmarked. Other scalar fields, novel narrations and OCR character accuracy do not have separate exhaustive ground truth.

## Timing and cost

One sequential Windows laptop run with pinned dependencies and English OCR data measured extraction plus assessment at median 18.30 ms, max 229.51 ms for four files. A separate end-to-end in-process HTTP intake run, including multipart parsing, extraction, evaluation, SQLite commit and JSON response, took 151.07, 25.84, 21.24 and 256.00 ms respectively (median 88.45 ms). This sample includes first-use overhead and excludes network transfer and browser rendering. No provider requests or API charges occurred.

## Failure analysis

An unseen abbreviation such as XQF 309 triggers manual review, even when it represents a harmless purchase. A repeated same-day amount and narration may be two legitimate instalments. A reported closing balance helps detect omitted data; without it a plausible but incomplete month may pass. A low-quality scan can misread a digit and still produce a syntactically valid amount. Reconcile the income and inspect originals before accepting the draft.

Unknown formats with valid-looking fields still require officer judgment. Per-page line verification prevents unsupported model text from flowing straight into the financial engine, but it cannot prove that a matching literal was assigned its correct meaning. Live proposals receive an explicit verification flag.

## Reproduce

Run python -m evaluation.run and python -m evaluation.latency from the repository root. Install Node for the legacy comparison and configure TESSDATA_PREFIX for local OCR. The latency script uses a temporary database. The QA PDFs and texts are checked in. Recreating fixtures is optional and uses Pillow and a Windows font. Keep fixture expectations separate from measured outputs.

