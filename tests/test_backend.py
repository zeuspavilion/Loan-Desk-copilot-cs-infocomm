import csv,os
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from pydantic import ValidationError
from backend import main as api
from backend.documents import extract,read_pages,interpret
from backend.engine import POLICY,assess,Terms

ROOT=Path(__file__).resolve().parents[1]
T=Terms(amount=200000,rate=12,months=24)
# Explicit compatibility policy for legacy LD-* fixtures that omit a reported closing balance.
COMPAT_POLICY={**POLICY,"require_closing_balance":False}
def uploads(key):
    return {p.stem:p for p in (ROOT/"data/synthetic_documents"/key).iterdir()}
def parse(key):
    return {role:extract(p.read_bytes(),p.suffix,role,p.name) for role,p in uploads(key).items()}
@pytest.fixture
def client(tmp_path,monkeypatch):
    monkeypatch.setattr(api,"db",create_engine("sqlite:///"+str(tmp_path/"test.db")))
    monkeypatch.setenv("SEED_DEMO","0")
    with TestClient(api.app) as cl:yield cl

@pytest.mark.parametrize("row",list(csv.DictReader((ROOT/"tests/expected.csv").open())))
def test_baseline(row):
    key=row["Case ID"]
    assert assess(key,parse(key),T,COMPAT_POLICY)["outcome"]==row["Expected"]

def test_boundaries():
    key="LD-101";docs=parse(key)
    r=assess(key,docs,Terms(amount=26000,rate=0,months=1),COMPAT_POLICY)
    assert r["metrics"]["foir"]==0.5 and r["outcome"]=="Approve"
    assert r["metrics"]["principal_ceiling"]==26000
    assert r["metrics"]["average_balance"]==63680
    assert round(assess(key,docs,T,COMPAT_POLICY)["metrics"]["emi"],2)==9414.69
    assert assess(key,docs,Terms(amount=26000.01,rate=0,months=1),COMPAT_POLICY)["outcome"]=="Reject"
    with pytest.raises(ValidationError):Terms(amount=1,rate=12,months=0)

@pytest.mark.parametrize("raw,ext",[(b"x",".pdf"),(b"%PDF-bad",".pdf"),(b"",".txt"),(b"x"*2000001,".txt"),(b"x",".exe")],ids=["wrong-magic","corrupt-pdf","empty","oversize","extension"])
def test_bad_files(raw,ext):
    with pytest.raises(ValueError): read_pages(raw,ext)

def test_model_failure(monkeypatch):
    import httpx
    monkeypatch.setenv("LLM_BASE_URL","http://localhost");monkeypatch.setenv("LLM_MODEL","test")
    def broken(*args,**kw):raise httpx.ConnectError("fixture")
    monkeypatch.setattr(httpx.Client,"post",broken)
    assert interpret(["Net pay | 40000"])==([],"model unavailable")

def test_contradiction_and_unknowns():
    docs=parse("QA-203");r=assess("QA-203",docs,T)
    assert "Closing balance mismatch" in r["flags"]
    assert r["metrics"]["foir"] is None
    docs=parse("LD-101");docs["slip"]["fields"]["identity"]["value"]="OTHER"
    assert assess("LD-101",docs,T)["outcome"]=="Refer"

def test_review_lifecycle(client,monkeypatch):
    monkeypatch.setattr(api,"assess",lambda i,d,t:assess(i,d,t,COMPAT_POLICY))
    key="LD-110";url="/api/cases/"+key
    files={role:(p.name,p.read_bytes(),"text/plain") for role,p in uploads(key).items()}
    data=dict(key=key,amount="200000",rate="12",months="24")
    response=client.post("/api/cases",data=data,files=files)
    assert response.status_code==201,response.text
    st=response.json();assert st["result"]["outcome"]=="Refer"
    assert client.get(url+"/original/"+st["docs"]["slip"]["id"]).content==files["slip"][1]
    assert client.post("/api/cases",data=data,files=files).status_code==409
    row=next(i for i,r in enumerate(st["docs"]["statement"]["rows"]) if r["label"]=="unknown")
    change=dict(revision=1,role="statement",field="label",row=row,value="other",reason="Reviewed synthetic transaction",actor="Reviewer")
    fixed=client.post(url+"/correct",json=change).json()
    assert fixed["revision"]==2 and fixed["result"]["outcome"]=="Approve"
    assert client.post(url+"/correct",json=change).status_code==409
    assert client.post(url+"/simulate",json=dict(amount=900000,rate=12,months=24)).json()["outcome"]=="Reject"
    assert client.get(url).json()["revision"]==2
    decision=dict(choice="Refer",actor="Officer",reason="Await additional history",revision=2)
    assert client.post(url+"/decision",json=decision).json()["decision"]["choice"]=="Refer"
    assert "Await additional history" in client.get(url+"/note").text
    assert client.get("/api/cases").json()[0]["status"]=="Signed off"
    assert len(client.get(url+"/audit").json())==3
    change["revision"]=3
    assert client.post(url+"/correct",json=change).json()["decision"] is None

def test_invalid_intake(client):
    assert client.post("/api/cases",data=dict(key="bad",amount=-2,rate=12,months=24)).status_code==422
    assert client.get("/api/cases/missing").status_code==404

def test_live_structure_and_unsupported_quotes(monkeypatch):
    from backend.documents import Interpretation
    import backend.documents as mod
    proposals=[
      Interpretation(line=1,quote="Take home INR 48000",field="income",value="48000",label="unknown"),
      Interpretation(line=2,quote="Invented line",field="opening",value="1000",label="unknown")]
    monkeypatch.setattr(mod,"interpret",lambda lines:(proposals,"mock model"))
    d=extract(b"Take home INR 48000\nEmployer | Demo",".txt","slip","ABC")
    assert d["fields"]["income"]["value"]=="48000" and "opening" not in d["fields"]
    assert d["issues"]

def test_ruled_pdf():
    import pymupdf
    with pymupdf.open() as pdf:
        page=pdf.new_page()
        page.insert_text((40,40),"Statement | TEST\nPeriod | 2026-11\nOpening balance | 100")
        for x in [40,120,290,400]:page.draw_line((x,100),(x,160))
        for y in [100,130,160]:page.draw_line((40,y),(400,y))
        for y,cells in [(120,["Day","Narration","Signed INR"]),(150,["2","Employer payroll","48000"])]:
            for x,v in zip([45,125,295],cells):page.insert_text((x,y),v)
        d=extract(pdf.tobytes(),".pdf","statement","PDF1")
    assert d["rows"][0]["label"]=="salary" and "ruled table" in d["method"]
def test_body_limit(client):
    assert client.post("/api/cases",content=b"x"*4100001).status_code==413
def test_add_missing_document(client,monkeypatch):
    monkeypatch.setattr(api,"assess",lambda i,d,t:assess(i,d,t,COMPAT_POLICY))
    key="LD-108";statement=uploads(key)["statement"]
    data=dict(key=key,amount=200000,rate=12,months=24)
    st=client.post("/api/cases",data=data,files={"statement":("ledger.txt",statement.read_bytes())}).json()
    assert st["result"]["outcome"]=="Refer"
    slip=b"Payslip | LD-108\nPeriod | 2026-11\nNet pay | 56000"
    r=client.post("/api/cases/LD-108/document",data=dict(role="slip",actor="Officer",reason="Received missing slip",revision=1),files={"source":("slip.txt",slip)})
    assert r.json()["result"]["outcome"]=="Approve"
