"""Paired synthetic challenge. Run offline, then with a configured free endpoint."""
import json, os, statistics, time
from pathlib import Path
from backend.documents import extract
from backend.engine import Terms, assess

ROOT=Path(__file__).resolve().parents[1]


def evaluate(dataset="audit"):
    cases=json.loads((ROOT/f"data/ground_truth/{dataset}.json").read_text())
    records=[]
    for c in cases:
        identity=c["id"]
        salary=c["value"] or "51000"
        slip=f"Payslip | {identity}\nPeriod | 2026-10\n"+c["pay"]
        ledger=(f"Statement | {identity}\nPeriod | 2026-10\nOpening balance | 16000\nDay | Narration | Signed INR\n"
                f"2 | Payroll credit | {salary}\n9 | {c['txn']} | {c['amount']}")
        start=time.perf_counter()
        docs={role:extract(source.encode(),".txt",role,role) for role,source in (("slip",slip),("statement",ledger))}
        r=assess(identity,docs,Terms(amount=200000,rate=12,months=24))
        elapsed=round(1000*(time.perf_counter()-start),2)
        income=docs["slip"]["fields"].get("income")
        tx=docs["statement"]["rows"][-1]
        observed=income["value"] if income else None
        def cited(item,doc,line,source):
            e=item["evidence"]
            return (e["doc"],e["page"],e["line"],e["quote"])==(doc,1,line,source)
        records.append(dict(id=identity,income=observed,label=tx["label"],draft=r["outcome"],
          modes=[doc["mode"] for doc in docs.values()],ms=elapsed,
          field_correct=observed==c["value"],class_correct=tx["label"]==c["label"],decision_correct=r["outcome"]==c["expected"],
          income_citation=cited(income,"slip",c.get("pay_line",3),slip.splitlines()[c.get("pay_line",3)-1]) if income else None,
          tx_citation=cited(tx,"statement",6,ledger.splitlines()[-1])))
    return dict(model=os.getenv("LLM_MODEL") if os.getenv("LLM_BASE_URL") else None,records=records,
                median_ms=statistics.median(r["ms"] for r in records))
if __name__=="__main__":
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument("--dataset",choices=["audit","confirmation","final_validation"],default="audit")
    print(json.dumps(evaluate(parser.parse_args().dataset),indent=2))
