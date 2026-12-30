"""Measure complete synchronous intake using in-process HTTP and a fresh SQLite file."""
import os,tempfile,time,statistics
from pathlib import Path
os.environ["SEED_DEMO"]="0"
with tempfile.TemporaryDirectory() as tmp:
    os.environ["DATA_DIR"]=tmp
    from backend.main import app,db,ROOT
    from fastapi.testclient import TestClient
    with TestClient(app) as client:
        timings=[]
        for folder in sorted((ROOT/"data/synthetic_documents").glob("QA-*")):
            files={p.stem:(p.name,p.read_bytes()) for p in folder.iterdir()}
            start=time.perf_counter()
            reply=client.post("/api/cases",data=dict(key=folder.name,amount=200000,rate=12,months=24),files=files)
            reply.raise_for_status()
            elapsed=(time.perf_counter()-start)*1000;timings.append(elapsed)
            print(folder.name,round(elapsed,2),"ms",reply.json()["result"]["outcome"])
        print("Median",round(statistics.median(timings),2),"ms")
    db.dispose()
