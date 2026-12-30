# Ledgerline | Loan Desk Copilot

A credit officer needs to know whether the file supports the requested personal loan and which evidence deserves a second look. Ledgerline reads a synthetic payslip and one monthly statement, computes affordability, and produces a draft with numbered reasons. The officer makes the final call.

## Run the demo

Open **index.html** in Chrome or Edge. On Windows, run **start.cmd** from the extracted folder. No build, installation, API key, internet connection or server is required. The accompanying **Demo.mp4** is a 3 minute 25 second narrated walkthrough of the actual application.

Select LD-101, inspect Evidence, then open Documents. Change principal from 200000 to 750000 and click Run review. P04 changes from Pass to Reject. Choose LD-106 to see income reconciliation, or LD-110 to inspect an unresolved debit. Changes stay in memory until refresh. Only the ten fictional files ship with the app.

## From documents to a draft

1. data/cases.js contains paired source texts and requested terms. The parser checks the case identifier, month, net pay, opening balance and transaction structure. Paste synthetic text using the same pipe-delimited layout in Documents.
2. engine.js uses a local nearest-neighbour text classifier for narrations. Each labelled phrase is a binary bag of words. The winning class must have cosine similarity of at least 0.70 and lead the next class by 0.15. This tiny example-based NLP model needs no training service. The trace displays the source line and label for inspection.
3. Code sums instalment debits and payroll credits, counts return events and computes the mean of all calendar-day closing balances. Each transaction changes the balance for its posting day and all remaining days.
4. For principal P, monthly rate r and term n, the payment factor is r / (1 - (1+r)^(-n)), or 1/n at zero interest. EMI = P times factor. FOIR = (existing EMI + proposed EMI) / take-home pay. The principal ceiling = max(0, 50% of pay minus existing EMI) / factor. Decisions use unrounded values. The displayed rupee values are rounded.
5. A template builds the note directly from the evaluated findings. This keeps the narrative and numbers consistent and removes any dependency on an external language model.

## Fictional policy

| ID | Condition | Action |
|---|---|---|
| P01 | Missing or mismatched document, invalid terms, malformed row or unknown transaction | Refer and withhold downstream checks |
| P02 | Total monthly salary credits differ from net pay by more than 5% | Refer for reconciliation |
| P03 | Monthly net pay below INR 25,000 | Reject |
| P04 | Post-loan FOIR above 50% | Reject |
| P05 | One return in month / two or more | Refer / Reject |
| P06 | Average closing balance below INR 5,000 | Refer |

Evidence issues under P01 and P02 take precedence. With reliable inputs, any rejection takes precedence over a referral. All checks passing yields an approval draft. These are invented demonstration thresholds. The principal ceiling reflects only P04.

## Evaluation and limits

Run **node tests/check.js** using Node 18 or later. The expected labels are in tests/expected.csv. All 10 synthetic case dispositions match, and 5 additional checks cover EMI, existing debt, average balance, zero interest and invalid term. Cases cover clean approval, low income, excessive debt, one or two returned payments, income mismatch, low balance, a missing slip, reimbursement and unfamiliar narration. The fixtures share a single format and most narrations match the exemplar vocabulary. This score measures regression behavior on those cases.

Run **node tests/challenges.js** to see three out-of-vocabulary or ambiguous narrations beside their intended labels. Bank-specific abbreviations can trigger abstention. Reversals and multiword descriptions can overlap familiar classes and cannot reliably be resolved from keywords alone. A file with an unknown row is routed to the officer even if that row ultimately proves harmless.

This version accepts structured text. It assumes one complete statement month, one currency, and one row per transaction or return event. It cannot prove the statement is complete, independently verify a document, distinguish duplicated rows from separate payments, or establish recurring income from several months. The interface has no durable audit trail. In a pilot, collect independently labelled synthetic narrations, test on unseen bank formats, and show editable classification corrections before reevaluating. Measure how often officers change the recommendation and time the review against manual processing.

## AI use and interview notes

OpenAI Codex generated the synthetic documents, application code, tests, README and demo with synthetic Windows narration. The runtime classifier is local and example-based. There are no paid inference calls. The repository history records the actual build stages.

For a live policy change, find P04 and the matching capacity expression in engine.js. Change both affordability thresholds together, update the policy text and test a request just above and just below the new limit. Be ready to explain why LD-106 takes precedence over any ratio finding, why average balance counts days without transactions, and why a strong fixture score does not establish real-world accuracy.
