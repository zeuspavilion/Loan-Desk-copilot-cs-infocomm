"""Materialize fictional input documents independently of the review service."""
import json, subprocess
from pathlib import Path
import pymupdf
from PIL import Image, ImageDraw, ImageFont
import io

ROOT = Path(__file__).resolve().parents[1]
dest = ROOT / "data/synthetic_documents"
cases = json.loads(subprocess.check_output(["node","-p","JSON.stringify(require('./data/cases'))"],cwd=ROOT))
for i in range(201,205):
    key=f"QA-{i}"
    rows=["2 | Employer payroll | 48000","4 | Housing EMI | -4000","11 | Grocery purchase | -4800"]
    if i==202: rows.insert(2, rows[1])
    closing=51900 - (4000 if i==202 else 0) + (500 if i==203 else 0)
    cases.append(dict(id=key,slip=f"Payslip | {key}\nPeriod | 2026-11\nNet pay | 48000",statement=f"Statement | {key}\nPeriod | 2026-11\nOpening balance | 12700\nClosing balance | {closing}\nDay | Narration | Signed INR\n"+"\n".join(rows)))
for c in cases:
    folder=dest/c["id"];folder.mkdir(parents=True,exist_ok=True)
    for role in ["slip","statement"]:
        text=c[role]
        if not text: continue
        if c["id"].startswith("LD") or (c["id"]=="QA-204" and role=="statement"):
            (folder/(role+".txt")).write_text(text,encoding="utf8");continue
        doc=pymupdf.open();page=doc.new_page()
        if c["id"]=="QA-204":
            im=Image.new("RGB",(1200,400),"white");draw=ImageDraw.Draw(im)
            draw.multiline_text((30,30),text,font=ImageFont.truetype("C:/Windows/Fonts/consola.ttf",40),fill="black",spacing=14)
            stream=io.BytesIO();im.save(stream,"PNG");page.insert_image(pymupdf.Rect(20,20,575,205),stream=stream.getvalue())
        else: page.insert_text((40,60),text,fontsize=12)
        doc.save(folder/(role+".pdf"));doc.close()
