import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';

type Ev={doc:string,page:number,line:number,quote:string,verification:string};
type Source={id:string,method:string,mode:string,pages:string[],fields:Record<string,{value:string,evidence:Ev}>,rows:{day:number,description:string,label:string,amount:string,evidence:Ev}[]};
type Recon={opening:number|null,reported_closing:number|null,computed_closing:number|null,difference:number|null,status:string,transaction_count:number,require_closing_balance:boolean};
type Result={outcome:string,note:string,version:string,flags:string[],warnings?:string[],reconciliation?:Recon,metrics:Record<string,number|null>,rules:{id:string,description:string,status:string,explanation:string,evidence:Ev[]}[]};
type FileCase={id:string,revision:number,docs:Record<string,Source>,terms:Record<string,string|number>,result:Result,decision:{choice:string,actor:string,reason:string}|null};
type Entry={id:string,status:string,outcome:string};
type History={at:string,actor:string,revision:number,action:string,reason:string,policy:string,recommendation:string};
type FocusRef={role:string,doc:string,page:number,line:number};

async function request<T,>(url:string,body?:object):Promise<T>{
 const r=await fetch(url,body instanceof FormData?{method:'POST',body}:body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 if(!r.ok){const e=await r.json();throw Error(typeof e.detail==='string'?e.detail:'Check the form values and try again.');}
 return r.json();
}

const terms=['amount','rate','months'];
const labels=['Requested amount (INR)','Annual rate (%)','Term (months)'];
function LoanTerms({values}:{values:Record<string,string|number>}){
 return <div className="grid">{terms.map((k,i)=><label key={k}>{labels[i]}<input required name={k} type="number" step={k==='months'?'1':'any'} defaultValue={values[k]}/></label>)}</div>;
}

const fmt=(n:number|null,key:string)=>n===null?'Unavailable':key==='foir'?(n*100).toFixed(2)+'%':key==='bounces'?String(n):'INR '+Math.round(n).toLocaleString('en-IN');
const fmtMoney=(n:number|null)=>n===null?'Not reported':'INR '+n.toLocaleString('en-IN',{minimumFractionDigits:0,maximumFractionDigits:2});

function Metrics({result}:{result:Result}){
 return <div className="metrics">{Object.entries(result.metrics).map(([k,v])=><div key={k}><small>{k.replace(/_/g,' ')}</small><strong>{fmt(v,k)}</strong></div>)}</div>;
}

function splitTokens(raw?:string){
 return (raw||'').split(',').map(s=>s.trim()).filter(Boolean);
}

function badgeMeta(token:string):{label:string,tone:string}{
 const t=token.toLowerCase();
 if(t==='deterministic')return {label:'Deterministic',tone:'det'};
 if(t==='offline')return {label:'Offline',tone:'muted'};
 if(t==='live model')return {label:'Live LLM',tone:'llm'};
 if(t==='model unavailable')return {label:'Model unavailable',tone:'warn'};
 if(t==='ocr')return {label:'OCR',tone:'ocr'};
 if(t==='ocr unavailable')return {label:'OCR unavailable',tone:'danger'};
 if(t==='ruled table')return {label:'Ruled table',tone:'det'};
 if(t==='pdf text')return {label:'PDF text',tone:'muted'};
 if(t==='text')return {label:'Text',tone:'muted'};
 return {label:token,tone:'muted'};
}

function ProcessingBadges({method,mode}:{method?:string,mode?:string}){
 const tokens=Array.from(new Set([...splitTokens(mode),...splitTokens(method)]));
 if(!tokens.length)return null;
 return <div className="badges">{tokens.map(tok=>{
  const m=badgeMeta(tok);
  return <span key={tok} className={'badge badge-'+m.tone}>{m.label}</span>;
 })}</div>;
}

function roleForDoc(docs:Record<string,Source>,docId:string):string{
 return Object.entries(docs).find(([,d])=>d.id===docId)?.[0]||Object.keys(docs)[0]||'statement';
}

function reconLabel(status:string):{text:string,tone:string}{
 if(status==='matched')return {text:'Reconciled',tone:'pass'};
 if(status==='mismatch')return {text:'Mismatch',tone:'fail'};
 if(status==='missing_closing')return {text:'Closing balance missing',tone:'warn'};
 return {text:'Opening balance missing',tone:'fail'};
}

function ReconciliationCard({recon,warnings}:{recon:Recon,warnings?:string[]}){
 const badge=reconLabel(recon.status);
 return <section className="recon-card">
  <div className="top"><h2>Statement reconciliation</h2><span className={'status-pill status-'+badge.tone}>{badge.text}</span></div>
  <div className="recon-grid">
   <div><small>Opening balance</small><strong>{fmtMoney(recon.opening)}</strong></div>
   <div><small>Computed closing</small><strong>{fmtMoney(recon.computed_closing)}</strong></div>
   <div><small>Reported closing</small><strong>{fmtMoney(recon.reported_closing)}</strong></div>
   <div><small>Difference</small><strong>{recon.difference===null?'N/A':fmtMoney(recon.difference)}</strong></div>
   <div><small>Transactions</small><strong>{recon.transaction_count}</strong></div>
  </div>
  {warnings&&warnings.length>0&&<div className="warning-list">{warnings.map(w=><p key={w}>{w}</p>)}</div>}
 </section>;
}

function EvidencePane({docs,route,focus,onSelectRole}:{docs:Record<string,Source>,route:string,focus:FocusRef|null,onSelectRole:(role:string)=>void}){
 const roles=Object.keys(docs);
 const activeRole=focus&&docs[focus.role]?focus.role:roles[0];
 const doc=activeRole?docs[activeRole]:null;
 const [pageIdx,setPageIdx]=useState(0);
 const lineRef=useRef<HTMLDivElement|null>(null);

 useEffect(()=>{
  if(focus&&focus.role===activeRole){
   setPageIdx(Math.max(0,focus.page-1));
  }
 },[focus,activeRole]);

 useEffect(()=>{
  if(lineRef.current){
   lineRef.current.scrollIntoView({block:'center',behavior:'smooth'});
  }
 },[focus,pageIdx,activeRole]);

 if(!doc)return <section className="evidence-pane"><p>No documents uploaded.</p></section>;
 const pages=doc.pages.length?doc.pages:[''];
 const safePage=Math.min(pageIdx,pages.length-1);
 const lines=pages[safePage].split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const targetLine=focus&&focus.doc===doc.id&&focus.page===safePage+1?focus.line:null;

 return <section className="evidence-pane">
  <div className="top">
   <h2>Document evidence</h2>
   <a href={route+'/original/'+doc.id} target="_blank" rel="noreferrer">Open original</a>
  </div>
  <div className="doc-switch" role="tablist">
   {roles.map(r=><button type="button" role="tab" aria-selected={r===activeRole} key={r} className={r===activeRole?'active':''} onClick={()=>{onSelectRole(r);setPageIdx(0)}}>{r==='slip'?'Salary slip':'Bank statement'}</button>)}
  </div>
  <ProcessingBadges method={doc.method} mode={doc.mode}/>
  {pages.length>1&&<div className="page-switch">{pages.map((_,i)=><button type="button" key={i} className={i===safePage?'active':''} onClick={()=>setPageIdx(i)}>Page {i+1}</button>)}</div>}
  <div className="doc-lines">
   {lines.length===0?<p className="muted-note">No readable text on this page.</p>:lines.map((txt,idx)=>{
    const lineNo=idx+1;
    const isHit=targetLine===lineNo;
    return <div key={lineNo} ref={isHit?lineRef:undefined} className={'doc-line'+(isHit?' highlighted':'')}>
     <span className="line-no">{lineNo}</span>
     <span className="line-text">{txt}</span>
    </div>;
   })}
  </div>
  {Object.keys(doc.fields).length>0&&<div className="compact-fields">
   <small>Extracted fields</small>
   {Object.entries(doc.fields).map(([k,f])=><div key={k} className="kv"><span>{k}</span><b>{f.value}</b></div>)}
  </div>}
 </section>;
}

function Desk(){
 const [queue,Q]=useState<Entry[]>([]),[file,F]=useState<FileCase|null>(null),[tab,T]=useState('Assessment'),[error,E]=useState(''),[busy,B]=useState(false),[history,H]=useState<History[]>([]),[sim,S]=useState<Result|null>(null),[adding,A]=useState(false),[target,C]=useState(''),[focus,setFocus]=useState<FocusRef|null>(null);
 const base='/api/cases';
 async function run(fn:()=>Promise<void>){B(true);E('');try{await fn()}catch(e){E(String(e))}finally{B(false)}}
 async function refresh(){const q=await request<Entry[]>(base);Q(q);return q}
 async function open(id:string){
  const f=await request<FileCase>(base+'/'+id);
  F(f);A(false);T('Assessment');S(null);C('');
  const firstRole=Object.keys(f.docs)[0];
  setFocus(firstRole?{role:firstRole,doc:f.docs[firstRole].id,page:1,line:0}:null);
  H(await request<History[]>(base+'/'+id+'/audit'));
 }
 useEffect(()=>{void run(async()=>{const q=await refresh();if(q.length)await open(q[0].id);else A(true)})},[]);
 const route=base+'/'+file?.id;
 async function submit(e:React.FormEvent<HTMLFormElement>,action:string){
  e.preventDefault();const data=new FormData(e.currentTarget),values=Object.fromEntries(data);
  await run(async()=>{
   if(action==='create'){for(const [k,v] of data)if(v instanceof File&&!v.size)data.delete(k);const f=await request<FileCase>(base,data);await refresh();await open(f.id);return}
   if(action==='document'){data.set('revision',String(file?.revision));const f=await request<FileCase>(route+'/document',data);await refresh();await open(f.id);return}
   if(action==='simulate'){S(await request<Result>(route+'/simulate',{...values,months:Number(values.months)}));return}
   const [role,field,index]=target.split('/');
   const body=action==='correct'?{...values,role,field,row:index===undefined?null:Number(index)}:values;
   const f=await request<FileCase>(route+'/'+action,{...body,revision:file?.revision});await refresh();await open(f.id)
  });
 }
 const reviewer=<div className="grid"><label>Reviewer<input required name="actor" maxLength={80}/></label><label>Justification<input required minLength={3} name="reason" maxLength={600}/></label></div>;
 const options=file?Object.entries(file.docs).flatMap(([role,d])=>[...Object.keys(d.fields).map(k=>[role+'/'+k,role+' / '+k+' = '+d.fields[k].value]),...d.rows.map((r,i)=>[role+'/label/'+i,r.description+' = '+r.label])]):[];
 const allModes=file?Object.values(file.docs).map(d=>d.mode).join(', '):'';
 const allMethods=file?Object.values(file.docs).map(d=>d.method).join(', '):'';

 function jumpTo(ev:Ev){
  if(!file)return;
  const role=roleForDoc(file.docs,ev.doc);
  setFocus({role,doc:ev.doc,page:ev.page,line:ev.line});
 }

 return <><header><b>Ledgerline</b><span>Credit operations</span></header><main><aside><div className="top"><h2>Applications</h2><button disabled={busy} onClick={()=>{A(true);E('')}}>+ New</button></div>{queue.map(q=><button disabled={busy} className={'item '+(file?.id===q.id&&!adding?'selected':'')} key={q.id} onClick={()=>run(()=>open(q.id))}><b>{q.id}</b><small>{q.status}</small></button>)}</aside><article aria-busy={busy}>{error&&<p role="alert">{error}</p>}{busy&&<small role="status">Processing request...</small>}
 {adding?<><small>Personal lending / Intake</small><h1>New application</h1><form onSubmit={e=>submit(e,'create')}><label>Synthetic applicant ID<input required name="key" pattern="[A-Za-z0-9_-]{1,40}"/></label><LoanTerms values={{amount:200000,rate:12,months:24}}/>{['slip','statement'].map(k=><label key={k}>{k==='slip'?'Salary slip':'Bank statement'} (PDF or UTF-8 text)<input type="file" accept=".txt,.pdf" name={k}/></label>)}<button disabled={busy}>Process application</button></form></>:file&&<><small>Personal lending / Application review</small><div className="top title-row"><h1>{file.id}</h1><ProcessingBadges method={allMethods} mode={allModes}/></div><nav>{['Assessment','Sources','Correction','Simulator','Officer decision','Audit'].map(t=><button key={t} aria-pressed={t===tab} onClick={()=>T(t)}>{t}</button>)}</nav>
 {tab==='Assessment'&&<><Metrics result={file.result}/>
  <section><div className="top"><small>{file.result.version} / Draft recommendation</small><span className={'status-pill status-'+file.result.outcome.toLowerCase()}>{file.result.outcome}</span></div><h2>{file.result.outcome}</h2><p>{file.result.note}</p>{file.decision&&<b>Officer disposition: {file.decision.choice} &middot; {file.decision.actor}</b>}</section>
  {file.result.reconciliation&&<ReconciliationCard recon={file.result.reconciliation} warnings={file.result.warnings}/>}
  <div className="split-review">
   <div className="findings-col">
    {file.result.flags.length>0&&<section className="flag-card"><h2>Investigate</h2>{file.result.flags.map(x=><p key={x}>{x}</p>)}</section>}
    <section><h2>Policy findings</h2>{file.result.rules.map(r=><details key={r.id} open={r.status==='fail'||r.status==='unknown'}><summary><b>{r.id}</b> {r.description} <em className={'rule-'+r.status}>{r.status}</em></summary><p>{r.explanation}</p><div className="ref-list">{r.evidence.map((ev,idx)=>{
     const role=roleForDoc(file.docs,ev.doc);
     const isActive=focus&&focus.doc===ev.doc&&focus.page===ev.page&&focus.line===ev.line;
     return <button type="button" key={ev.doc+'-'+ev.page+'-'+ev.line+'-'+idx} className={'ref-btn'+(isActive?' active':'')} onClick={()=>jumpTo(ev)}>
      <span className="ref-loc">{role==='slip'?'Slip':'Statement'} &middot; p{ev.page}:L{ev.line}</span>
      <span className="ref-ver">{ev.verification}</span>
      <span className="ref-quote">{ev.quote}</span>
     </button>;
    })}</div></details>)}</section>
   </div>
   <EvidencePane docs={file.docs} route={route} focus={focus} onSelectRole={r=>setFocus({role:r,doc:file.docs[r].id,page:1,line:0})}/>
  </div></>}
 {tab==='Sources'&&Object.entries(file.docs).map(([role,d])=><section key={role}><div className="top"><h2>{role==='slip'?'Salary slip':'Bank statement'}</h2><a href={route+'/original/'+d.id} target="_blank" rel="noreferrer">Open original</a></div><div className="meta-row"><small>{d.method} / {d.mode}</small><ProcessingBadges method={d.method} mode={d.mode}/></div>{d.pages.map((p,i)=><pre key={i}>Page {i+1}{'\n'}{p||'No readable text'}</pre>)}{d.rows.length>0&&<div className="tx-table">{d.rows.map((r,i)=><div className="tx-row" key={i}><span className="tx-day">Day {r.day}</span><span className="tx-desc">{r.description}</span><span className="tx-amt">{r.amount}</span><b>{r.label}</b></div>)}</div>}</section>)}
 {tab==='Sources'&&<details><summary>Add or replace a source document</summary><form onSubmit={e=>submit(e,'document')}><label>Document type<select name="role"><option value="slip">Salary slip</option><option value="statement">Bank statement</option></select></label><label>New source<input type="file" accept=".pdf,.txt" required name="source"/></label>{reviewer}<button disabled={busy}>Update source and reassess</button></form></details>}
 {tab==='Correction'&&<form onSubmit={e=>submit(e,'correct')}><h2>Correct extraction</h2><label>Source field<select required value={target} onChange={e=>C(e.target.value)}><option value="">Choose a field</option>{options.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label><label>Corrected value{target.includes('/label/')?<select name="value">{['salary','emi','bounce','other','unknown'].map(x=><option key={x}>{x}</option>)}</select>:<input name="value" required/>}</label>{reviewer}<button disabled={busy}>Save and reassess</button></form>}
 {tab==='Simulator'&&<><form onSubmit={e=>submit(e,'simulate')}><h2>What-if loan terms</h2><LoanTerms values={file.terms}/><button disabled={busy}>Calculate scenario</button></form>{sim&&<section><h2>Scenario: {sim.outcome}</h2><Metrics result={sim}/></section>}</>}
 {tab==='Officer decision'&&<form onSubmit={e=>submit(e,'decision')}><h2>Officer disposition</h2><p>{file.result.note}</p><label>Decision<select name="choice" defaultValue={file.decision?.choice||file.result.outcome}>{['Approve','Reject','Refer'].map(x=><option key={x}>{x}</option>)}</select></label>{reviewer}<button disabled={busy}>Record decision</button> <a href={route+'/note'}>Export note</a></form>}
 {tab==='Audit'&&<section><h2>Review history</h2>{history.map(h=><div className="event" key={h.revision}><small>Revision {h.revision} / {new Date(h.at).toLocaleString()}</small><h3>{h.action}</h3><p>{h.reason}</p><small>{h.actor} / {h.policy} / Draft {h.recommendation}</small></div>)}</section>}</>}</article></main></>
}
createRoot(document.getElementById('root')!).render(<Desk/>);
