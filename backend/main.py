import json,logging,os,re,uuid
from contextlib import asynccontextmanager
from datetime import datetime,timezone
from pathlib import Path
from typing import Literal
from fastapi import FastAPI,Depends,HTTPException,Form,UploadFile,File
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel,Field,model_validator
from sqlalchemy import create_engine,Column,Integer,String,JSON,LargeBinary,select,update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import DeclarativeBase,Session
from .documents import extract,MAX_BYTES,LABELS,AMOUNT
from .engine import assess,Terms

ROOT=Path(__file__).resolve().parents[1]
STORE=Path(os.getenv("DATA_DIR",ROOT/"runtime"));STORE.mkdir(parents=True,exist_ok=True)
db=create_engine("sqlite:///"+(STORE/"loan.db").as_posix(),connect_args={"timeout":10})
class Base(DeclarativeBase): pass
class Case(Base):
    __tablename__="cases"
    id=Column(String,primary_key=True);revision=Column(Integer,nullable=False);state=Column(JSON,nullable=False)
class Original(Base):
    __tablename__="originals"
    id=Column(String,primary_key=True);case_id=Column(String,index=True);ext=Column(String);raw=Column(LargeBinary)
class Event(Base):
    __tablename__="events"
    id=Column(Integer,primary_key=True);case_id=Column(String,index=True);data=Column(JSON)
def session():
    with Session(db) as s: yield s
def get(s,key):
    row=s.get(Case,key)
    if row is None: raise HTTPException(404,"Application not found")
    return row
def event(s,key,state,kind,reason,actor):
    payload=dict(at=datetime.now(timezone.utc).isoformat(),action=kind,actor=actor,reason=reason,revision=state["revision"],policy=state["result"]["version"],recommendation=state["result"]["outcome"],decision=state["decision"])
    payload["findings"]=[{k:r[k] for k in ("id","status","observed","threshold")} for r in state["result"]["rules"]]
    s.add(Event(case_id=key,data=payload))
    logging.getLogger("uvicorn.error").info(json.dumps({k:payload[k] for k in ("action","revision","policy","recommendation")}))
def ingest(s,key,role,raw,ext):
    docid=uuid.uuid4().hex
    try: parsed=extract(raw,ext,role,docid)
    except (ValueError,OverflowError) as exc: raise HTTPException(422,str(exc)) from exc
    s.add(Original(id=docid,case_id=key,ext=ext,raw=raw))
    return dict(id=docid,ext=ext,**parsed)
def create(s,key,terms,uploads):
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}",key): raise HTTPException(422,"Use a 1-40 character synthetic case identifier")
    if s.get(Case,key): raise HTTPException(409,"Application already exists")
    docs={role:ingest(s,key,role,raw,ext) for role,(raw,ext) in uploads.items()}
    result=assess(key,docs,terms)
    state=dict(id=key,revision=1,source_audit=1,terms=terms.model_dump(mode="json"),docs=docs,result=result,decision=None)
    s.add(Case(id=key,revision=1,state=state));event(s,key,state,"Created","Original documents ingested","intake")
    try:s.commit()
    except IntegrityError: s.rollback();raise HTTPException(409,"Application already exists")
    return state
@asynccontextmanager
async def startup(app):
    Base.metadata.create_all(db)
    # Reopen only existing assessments affected by the new source checks.
    with Session(db) as s:
        for record in s.scalars(select(Case)):
            state=record.state.copy()
            if state.get("source_audit")==1: continue
            revised=assess(state["id"],state["docs"],Terms(**state["terms"]))
            state["source_audit"]=1
            if revised!=state["result"]:
                state["result"]=revised
                state["decision"]=None
                state["revision"]+=1
                record.revision=state["revision"]
                event(s,state["id"],state,"Reassessed","Source validation rules updated","system")
            record.state=state
        s.commit()
    if os.getenv("SEED_DEMO","1")=="1":
        with Session(db) as s:
            for folder in sorted((ROOT/"data/synthetic_documents").glob("LD-*")):
                if not s.get(Case,folder.name):
                    create(s,folder.name,Terms(amount=200000,rate=12,months=24),{p.stem:(p.read_bytes(),p.suffix) for p in folder.iterdir()})
    yield
app=FastAPI(title="Ledgerline loan desk",lifespan=startup)
from .limits import RequestLimit
app.add_middleware(RequestLimit)
@app.get("/api/cases")
def queue(s:Session=Depends(session)):
    return [dict(id=c.id,revision=c.revision,outcome=c.state["result"]["outcome"],status="Signed off" if c.state["decision"] else "Needs investigation" if c.state["result"]["outcome"]=="Refer" else "Awaiting officer") for c in s.scalars(select(Case).order_by(Case.id))]
def read_upload(f):
    return f.file.read(MAX_BYTES+1),Path(f.filename or "").suffix.lower()
@app.post("/api/cases",status_code=201)
def new(key:str=Form(...),amount:str=Form(...),rate:str=Form(...),months:int=Form(...),slip:UploadFile|None=File(None),statement:UploadFile|None=File(None),s:Session=Depends(session)):
    try: terms=Terms(amount=amount,rate=rate,months=months)
    except ValueError: raise HTTPException(422,"Invalid principal, rate or tenure")
    return create(s,key,terms,{k:read_upload(f) for k,f in (("slip",slip),("statement",statement)) if f})
@app.get("/api/cases/{key}")
def detail(key:str,s:Session=Depends(session)): return get(s,key).state
@app.get("/api/cases/{key}/audit")
def history(key:str,s:Session=Depends(session)):
    get(s,key)
    return [e.data for e in s.scalars(select(Event).where(Event.case_id==key).order_by(Event.id.desc()))]
@app.get("/api/cases/{key}/original/{docid}")
def original(key:str,docid:str,s:Session=Depends(session)):
    doc=s.get(Original,docid)
    if not doc or doc.case_id!=key: raise HTTPException(404,"Document not found")
    return Response(doc.raw,media_type="application/pdf" if doc.ext==".pdf" else "text/plain",headers={"X-Content-Type-Options":"nosniff"})
@app.post("/api/cases/{key}/simulate")
def simulate(key:str,terms:Terms,s:Session=Depends(session)):
    return assess(key,get(s,key).state["docs"],terms)
class Mutation(BaseModel):
    revision:int=Field(ge=1)
    actor:str=Field(min_length=1,max_length=80)
    reason:str=Field(min_length=3,max_length=600)
    @model_validator(mode="after")
    def nonblank(self):
        if not self.actor.strip() or len(self.reason.strip())<3: raise ValueError("Reviewer and justification required")
        return self
class Decision(Mutation):
    choice:Literal["Approve","Reject","Refer"]
class Correction(Mutation):
    role:Literal["slip","statement"]
    field:Literal["identity","period","income","opening","closing","label"]
    row:int|None=Field(default=None,ge=0)
    value:str=Field(min_length=1,max_length=100)
def save(s,state,body,action,reason):
    state["revision"]=body.revision+1
    changed=s.execute(update(Case).where(Case.id==state["id"],Case.revision==body.revision).values(revision=state["revision"],state=state))
    if not changed.rowcount: raise HTTPException(409,"Review changed; reload before saving")
    event(s,state["id"],state,action,reason,body.actor);s.commit()
    return state
@app.post("/api/cases/{key}/decision")
def decide(key:str,body:Decision,s:Session=Depends(session)):
    state=get(s,key).state.copy()
    state["decision"]=dict(choice=body.choice,actor=body.actor,reason=body.reason)
    return save(s,state,body,"Officer decision",body.reason)
@app.post("/api/cases/{key}/correct")
def correct(key:str,body:Correction,s:Session=Depends(session)):
    from copy import deepcopy
    state=deepcopy(get(s,key).state);doc=state["docs"].get(body.role)
    if not doc: raise HTTPException(422,"Missing source document")
    if body.field=="label":
        if body.row is None or body.row>=len(doc["rows"]) or body.value not in LABELS: raise HTTPException(422,"Invalid transaction correction")
        item=doc["rows"][body.row];old=item["label"];item["label"]=body.value;ev=item["evidence"]
    else:
        item=doc["fields"].get(body.field)
        if not item: raise HTTPException(422,"Select an existing extracted field")
        if body.field in ("income","opening","closing") and not re.fullmatch(AMOUNT,body.value): raise HTTPException(422,"Invalid amount")
        old=item["value"];item["value"]=body.value;ev=item["evidence"]
    if "semantic mapping" in ev["verification"]:
        issue=f"Review model field mapping on page {ev['page']} line {ev['line']}"
        doc["issues"]=[msg for msg in doc["issues"] if msg!=issue]
    ev["verification"]="officer corrected"
    state["result"]=assess(key,state["docs"],Terms(**state["terms"]));state["decision"]=None
    return save(s,state,body,"Corrected and reassessed",f"{body.role} {body.field} (p{ev['page']} line {ev['line']}): {old} -> {body.value}. {body.reason}")
@app.post("/api/cases/{key}/document")
def replace_document(key:str,role:Literal["slip","statement"]=Form(...),source:UploadFile=File(...),
                     actor:str=Form(...),reason:str=Form(...),revision:int=Form(...),s:Session=Depends(session)):
    try: change=Mutation(revision=revision,actor=actor,reason=reason)
    except ValueError: raise HTTPException(422,"Reviewer, revision and justification required")
    from copy import deepcopy
    state=deepcopy(get(s,key).state)
    old=state["docs"].get(role,{}).get("id","missing")
    raw,ext=read_upload(source)
    new=ingest(s,key,role,raw,ext)
    state["docs"][role]=new
    state["decision"]=None
    state["result"]=assess(key,state["docs"],Terms(**state["terms"]))
    return save(s,state,change,"Source updated",f"{role}: {old} -> {new['id']}. {reason}")
@app.get("/api/cases/{key}/note")
def export(key:str,s:Session=Depends(session)):
    st=get(s,key).state
    decision=st["decision"]
    final=f"{decision['choice']} by {decision['actor']} | {decision['reason']}" if decision else "Awaiting officer"
    return Response(f"{st['result']['note']}\nPolicy {st['result']['version']} | revision {st['revision']}\nOfficer disposition: {final}\n",media_type="text/plain",headers={"Content-Disposition":f'attachment; filename="{key}-note.txt"'})
if (ROOT/"frontend/dist").exists(): app.mount("/",StaticFiles(directory=ROOT/"frontend/dist",html=True),name="workspace")
