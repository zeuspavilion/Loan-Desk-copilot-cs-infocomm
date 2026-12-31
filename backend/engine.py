"""Synthetic monthly policy, independent of storage and model providers."""
import calendar,json,re
from decimal import Decimal as D, localcontext
from pathlib import Path
from pydantic import BaseModel,Field,ConfigDict

POLICY=json.loads(Path(__file__).with_name("policy.json").read_text())
class Terms(BaseModel):
    model_config=ConfigDict(extra="forbid")
    amount:D=Field(gt=0,le=100000000,max_digits=12,decimal_places=2)
    rate:D=Field(ge=0,le=100,max_digits=7,decimal_places=4)
    months:int=Field(ge=1,le=360,strict=True)

def factor(terms):
    with localcontext() as ctx:
        ctx.prec=40
        rate=terms.rate/1200
        return rate/(1-(1+rate)**(-terms.months)) if rate else D(1)/terms.months

def source_flags(doc,role):
    """Recheck provenance, including extractions persisted by older parsers."""
    from .documents import (
        FIELDS, METADATA_FIELDS, label_for, normalize_amount, normalize_period,
        parse_tx_row, split_line, tx_header_kind,
    )
    issues=[]
    lines={(page_no,line_no):text for page_no,page in enumerate(doc.get("pages",[]),1)
           for line_no,text in enumerate((s.strip() for s in page.splitlines() if s.strip()),1)}
    # Track active table header kind per line for accurate multi-format row re-verification.
    header_kinds={}
    current_kind="signed"
    for loc in sorted(lines):
        parts=split_line(lines[loc])
        detected=tx_header_kind(parts)
        if detected:
            current_kind=detected
        header_kinds[loc]=current_kind
    covered=set()
    def quote_of(item):
        ev=item.get("evidence",{})
        loc=(ev.get("page"),ev.get("line"))
        quote=lines.get(loc)
        if not quote or quote!=ev.get("quote") or (doc.get("id") and ev.get("doc")!=doc["id"]):
            issues.append("Source citation cannot be verified")
        covered.add(loc)
        return quote or "",ev.get("verification"),loc
    allowed={"identity","period","income"} if role=="slip" else {"identity","period","opening","closing"}
    for key,item in doc.get("fields",{}).items():
        quote,status,_=quote_of(item)
        if key not in allowed: issues.append("Unexpected field for document type")
        if status=="source matched":
            parts=split_line(quote)
            if len(parts)!=2 or FIELDS.get(parts[0].lower())!=key:
                issues.append("Extracted field differs from source")
            else:
                expected_val=parts[1]
                if key in ("income","opening","closing"):
                    expected_val=normalize_amount(parts[1])
                elif key=="period":
                    expected_val=normalize_period(parts[1]) or parts[1]
                if expected_val!=item["value"]:
                    issues.append("Extracted field differs from source")
    for row in doc.get("rows",[]):
        quote,status,loc=quote_of(row)
        parts=split_line(quote)
        parsed=parse_tx_row(parts,header_kinds.get(loc,"signed"))
        if parsed is None or parsed!=(row["day"],row["description"],row["amount"]):
            issues.append("Transaction differs from source")
        if status=="source matched" and label_for(row["description"])!=row["label"]:
            issues.append("Unverified transaction classification")
    if role=="statement":
        meta=METADATA_FIELDS.get("statement",set())
        for loc,line in lines.items():
            if loc in covered: continue
            parts=split_line(line)
            if tx_header_kind(parts) is not None: continue
            if len(parts)==2 and parts[0].lower() in meta: continue
            issues.append("Unaccounted statement line")
    return issues

def evaluate_rule(rule_id, spec, evaluator_entry):
    """Evaluate a single policy rule from an explicit rule-ID binding."""
    if evaluator_entry is None:
        return dict(
            id=rule_id,
            description=spec["description"],
            observed=None,
            threshold=spec,
            status="unknown",
            evidence=[],
            explanation=f"No evaluator registered for rule {rule_id}.",
        )
    value, evidence = evaluator_entry
    op = "minimum" if "minimum" in spec else "maximum"
    limit = D(str(spec[op]))
    status = "unknown" if value is None else "pass" if (value >= limit if op == "minimum" else value <= limit) else "fail"
    display = None if value is None else round(float(value), 6)
    reason = "Insufficient verified evidence" if value is None else f"Observed {display}; {op} {limit}."
    return dict(
        id=rule_id,
        description=spec["description"],
        observed=display,
        threshold=spec,
        status=status,
        evidence=evidence,
        explanation=reason,
    )

def assess(identity,docs,terms,policy=POLICY):
    slip,bank=(docs.get(k,{}) for k in ("slip","statement"))
    def get(doc,key): return doc.get("fields",{}).get(key,{}).get("value")
    def number(doc,key):
        value=get(doc,key)
        return D(value) if value is not None else None
    flags=[msg for doc in docs.values() for msg in doc["issues"]]
    flags.extend(msg for role,doc in docs.items() for msg in source_flags(doc,role))
    warnings=[]
    def flag(condition,message):
        if condition: flags.append(message)
    for role,doc in (("slip",slip),("statement",bank)):
        if "OCR unavailable" in doc.get("method",""):
            flag(True,f"OCR unavailable for {role}; readable evidence required")
    flag(any(get(doc,"identity")!=identity for doc in (slip,bank)),"Missing document or inconsistent applicant identifier")
    trusted={"source matched","officer corrected"}
    for doc in (slip,bank):
        for entry in doc.get("fields",{}).values():
            flag(entry.get("evidence",{}).get("verification") not in trusted,"Unverified extracted field")
    period=get(bank,"period") or ""
    valid_period=re.fullmatch(r"20\d\d-(0[1-9]|1[012])",period)
    flag(not valid_period or period!=get(slip,"period"),"Missing or inconsistent statement period")
    days=calendar.monthrange(*map(int,period.split("-")))[1] if valid_period else 0
    income=number(slip,"income");opening=number(bank,"opening");closing=number(bank,"closing")
    flag(income is None or income<=0,"Missing or invalid net pay")
    flag(opening is None,"Missing opening balance")
    rows=bank.get("rows",[]);flag(not rows,"Missing transaction evidence")
    seen=set();salaries=[];debt=D(0);returns=0;change=D(0);weighted=D(0)
    for row in rows:
        day,desc,label=row["day"],row["description"],row["label"];value=D(row["amount"])
        key=(day,desc.casefold(),value)
        flag(key in seen,"Duplicate transaction");seen.add(key)
        flag(not 1<=day<=days,"Invalid transaction date")
        flag(label=="unknown" or row.get("evidence",{}).get("verification") not in trusted,"Unverified transaction classification")
        flag((label=="salary" and value<=0) or (label=="emi" and value>=0) or (label=="bounce" and value!=0),"Unexpected transaction sign")
        flag(value>=D(str(policy["large_credit"])) and label!="salary","Unexplained large deposit")
        if label=="salary": salaries.append(value)
        if label=="emi": debt-=value
        if label=="bounce": returns+=1
        change+=value;weighted+=value*(days-day+1)
    flag(len(salaries)!=1,"Missing or irregular monthly payroll")
    computed_closing=opening+change if opening is not None else None
    difference=(closing-computed_closing) if (closing is not None and computed_closing is not None) else None
    if opening is None:
        recon_status="missing_opening"
    elif closing is None:
        recon_status="missing_closing"
        if policy.get("require_closing_balance",True):
            flag(True,"Missing closing balance")
        else:
            warnings.append("Closing balance not reported; arithmetic completeness cannot be verified")
    elif computed_closing!=closing:
        recon_status="mismatch"
        flag(True,"Closing balance mismatch")
    else:
        recon_status="matched"
    reconciliation=dict(
        opening=round(float(opening),2) if opening is not None else None,
        reported_closing=round(float(closing),2) if closing is not None else None,
        computed_closing=round(float(computed_closing),2) if computed_closing is not None else None,
        difference=round(float(difference),2) if difference is not None else None,
        status=recon_status,
        transaction_count=len(rows),
        require_closing_balance=bool(policy.get("require_closing_balance",True)),
    )
    clean=not flags;rules=policy["rules"]
    deviation=abs(sum(salaries)-income)/income if clean else None
    verified=clean and deviation<=D(str(rules["P02"]["maximum"]))
    f=factor(terms);emi=terms.amount*f
    ratio=(debt+emi)/income if verified else None
    capacity=max(D(0),income*D(str(rules["P04"]["maximum"]))-debt)/f if verified else None
    average=opening+weighted/days if clean else None
    all_ev=[e for doc in docs.values() for e in doc["evidence"]]
    def refs(doc,key):
        entry=doc.get("fields",{}).get(key)
        return [entry["evidence"]] if entry else []
    payroll=[r["evidence"] for r in rows if r["label"]=="salary"]
    emi_rows=[r["evidence"] for r in rows if r["label"]=="emi"]
    # Explicit rule-ID association avoids positional coupling to policy.json key order.
    evaluations={
        "P01":(len(set(flags)),all_ev),
        "P02":(deviation,refs(slip,"income")+payroll),
        "P03":(income if verified else None,refs(slip,"income")+payroll),
        "P04":(ratio,refs(slip,"income")+emi_rows),
        "P05":(returns if clean else None,[r["evidence"] for r in rows]),
        "P06":(average,refs(bank,"opening")+[r["evidence"] for r in rows]),
    }
    findings=[evaluate_rule(key,spec,evaluations.get(key)) for key,spec in sorted(rules.items())]
    failed={r["id"] for r in findings if r["status"]=="fail"}
    unregistered=[r["id"] for r in findings if r["id"] not in evaluations]
    if unregistered:
        warnings.append("Unregistered policy rule(s): "+", ".join(unregistered))
    outcome="Refer" if (not verified or unregistered) else "Reject" if failed & {"P03","P04"} or returns>=rules["P05"]["reject_at"] else "Refer" if failed else "Approve"
    note=f"{identity} | Draft: {outcome}. "+" ".join(f'{r["id"]} {r["description"]}: {r["explanation"]}' for r in findings if r["status"]=="fail" or r["id"] in unregistered or (outcome=="Approve" and r["id"]=="P04"))
    if flags: note+=" "+"; ".join(dict.fromkeys(flags))+"."
    metrics=dict(emi=emi,verified_income=income if verified else None,existing_emi=debt if clean else None,average_balance=average,foir=ratio,principal_ceiling=capacity,bounces=returns if clean else None)
    return dict(outcome=outcome,note=note,flags=list(dict.fromkeys(flags)),warnings=warnings,reconciliation=reconciliation,rules=findings,version=policy["version"],metrics={k:round(float(v),6) if v is not None else None for k,v in metrics.items()})
