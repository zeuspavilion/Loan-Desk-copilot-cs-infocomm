import json,time,statistics,subprocess,csv
from pathlib import Path
from backend.documents import extract
from backend.engine import assess,Terms
ROOT=Path(__file__).resolve().parents[1]
def main():
    truth=json.loads((ROOT/"data/ground_truth/heldout.json").read_text())["cases"]
    scores={key:[0,0] for key in ["outcome","income","classification","quote","calculation","legacy classification"]}
    def grade(metric,actual,wanted):
        scores[metric][0]+=actual==wanted;scores[metric][1]+=1
    records=[];elapsed=[]
    for key,target in truth.items():
        start=time.perf_counter()
        docs={p.stem:extract(p.read_bytes(),p.suffix,p.stem,key+"-"+p.stem) for p in (ROOT/"data/synthetic_documents"/key).iterdir()}
        result=assess(key,docs,Terms(amount=200000,rate=12,months=24))
        elapsed.append((time.perf_counter()-start)*1000)
        grade("outcome",result["outcome"],target["outcome"])
        grade("income",docs["slip"]["fields"].get("income",{}).get("value"),str(target["income"]))
        rows=docs["statement"]["rows"]
        legacy=json.loads(subprocess.check_output(["node","-e","const f=require('./engine').classify;console.log(JSON.stringify(JSON.parse(process.argv[1]).map(f)))",json.dumps([r["description"] for r in rows])],cwd=ROOT))
        for i,wanted in enumerate(target["labels"]):
            grade("classification",rows[i]["label"] if i<len(rows) else None,wanted)
            grade("legacy classification",legacy[i] if i<len(legacy) else None,wanted)
        for d in docs.values():
            for e in d["evidence"]:
                lines=[s.strip() for s in d["pages"][e["page"]-1].splitlines() if s.strip()]
                grade("quote",lines[e["line"]-1],e["quote"])
        if "average" in target: grade("calculation",result["metrics"]["average_balance"],target["average"])
        records.append([key,target["outcome"],result["outcome"],docs["slip"]["method"]])
    print(json.dumps(dict(scores=scores,cases=records,median_ms=round(statistics.median(elapsed),2),max_ms=round(max(elapsed),2))),flush=True)
if __name__=="__main__":main()

