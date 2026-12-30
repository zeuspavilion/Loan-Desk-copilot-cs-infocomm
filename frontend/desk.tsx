import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
type Ev={doc:string,page:number,line:number,quote:string,verification:string};
type Source={id:string,method:string,mode:string,pages:string[],fields:Record<string,{value:string,evidence:Ev}>,rows:{description:string,label:string,amount:string,evidence:Ev}[]};
type Result={outcome:string,note:string,version:string,flags:string[],metrics:Record<string,number|null>,rules:{id:string,description:string,status:string,explanation:string,evidence:Ev[]}[]};
type FileCase={id:string,revision:number,docs:Record<string,Source>,terms:Record<string,string|number>,result:Result,decision:{choice:string,actor:string,reason:string}|null};
type Entry={id:string,status:string,outcome:string};
type History={at:string,actor:string,revision:number,action:string,reason:string,policy:string,recommendation:string};
async function request<T,>(url:string,body?:object):Promise<T>{
 const r=await fetch(url,body instanceof FormData?{method:'POST',body}:body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 if(!r.ok){const e=await r.json();throw Error(typeof e.detail==='string'?e.detail:'Check the form values and try again.');}
 return r.json();
}
const terms=['amount','rate','months'];
const labels=['Requested amount (INR)','Annual rate (%)','Term (months)'];
function LoanTerms({values}:{values:Record<string,string|number>}){return <div className="grid">{terms.map((k,i)=><label key={k}>{labels[i]}<input required name={k} type="number" step={k==='months'?'1':'any'} defaultValue={values[k]}/></label>)}</div>}
const fmt=(n:number|null,key:string)=>n===null?'Unavailable':key==='foir'?(n*100).toFixed(2)+'%':key==='bounces'?String(n):'INR '+Math.round(n).toLocaleString('en-IN');
function Metrics({result}:{result:Result}){return <div className="metrics">{Object.entries(result.metrics).map(([k,v])=><div key={k}><small>{k.replace(/_/g,' ')}</small><strong>{fmt(v,k)}</strong></div>)}</div>}
function Desk(){
 const [queue,Q]=useState<Entry[]>([]),[file,F]=useState<FileCase|null>(null),[tab,T]=useState('Assessment'),[error,E]=useState(''),[busy,B]=useState(false),[history,H]=useState<History[]>([]),[sim,S]=useState<Result|null>(null),[adding,A]=useState(false),[target,C]=useState('');
 const base='/api/cases';
 async function run(fn:()=>Promise<void>){B(true);E('');try{await fn()}catch(e){E(String(e))}finally{B(false)}}
 async function refresh(){const q=await request<Entry[]>(base);Q(q);return q}
 async function open(id:string){const f=await request<FileCase>(base+'/'+id);F(f);A(false);T('Assessment');S(null);C('');H(await request<History[]>(base+'/'+id+'/audit'))}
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
 })}
 const reviewer=<div className="grid"><label>Reviewer<input required name="actor" maxLength={80}/></label><label>Justification<input required minLength={3} name="reason" maxLength={600}/></label></div>;
 const options=file?Object.entries(file.docs).flatMap(([role,d])=>[...Object.keys(d.fields).map(k=>[role+'/'+k,role+' / '+k+' = '+d.fields[k].value]),...d.rows.map((r,i)=>[role+'/label/'+i,r.description+' = '+r.label])]):[];
 return <><header><b>Ledgerline</b><span>Credit operations</span></header><main><aside><div className="top"><h2>Applications</h2><button disabled={busy} onClick={()=>{A(true);E('')}}>+ New</button></div>{queue.map(q=><button disabled={busy} className={'item '+(file?.id===q.id&&!adding?'selected':'')} key={q.id} onClick={()=>run(()=>open(q.id))}><b>{q.id}</b><small>{q.status}</small></button>)}</aside><article aria-busy={busy}>{error&&<p role="alert">{error}</p>}{busy&&<small role="status">Processing request...</small>}
 {adding?<><small>Personal lending / Intake</small><h1>New application</h1><form onSubmit={e=>submit(e,'create')}><label>Synthetic applicant ID<input required name="key" pattern="[A-Za-z0-9_-]{1,40}"/></label><LoanTerms values={{amount:200000,rate:12,months:24}}/>{['slip','statement'].map(k=><label key={k}>{k==='slip'?'Salary slip':'Bank statement'} (PDF or UTF-8 text)<input type="file" accept=".txt,.pdf" name={k}/></label>)}<button disabled={busy}>Process application</button></form></>:file&&<><small>Personal lending / Application review</small><h1>{file.id}</h1><nav>{['Assessment','Sources','Correction','Simulator','Officer decision','Audit'].map(t=><button key={t} aria-pressed={t===tab} onClick={()=>T(t)}>{t}</button>)}</nav>
 {tab==='Assessment'&&<><Metrics result={file.result}/><section><small>{file.result.version} / Draft recommendation</small><h2>{file.result.outcome}</h2><p>{file.result.note}</p>{file.decision&&<b>Officer disposition: {file.decision.choice} &middot; {file.decision.actor}</b>}</section>{file.result.flags.length>0&&<section><h2>Investigate</h2>{file.result.flags.map(x=><p key={x}>{x}</p>)}</section>}<section><h2>Policy findings</h2>{file.result.rules.map(r=><details key={r.id}><summary><b>{r.id}</b> {r.description} <em>{r.status}</em></summary><p>{r.explanation}</p>{r.evidence.map(ev=><blockquote key={ev.doc+ev.line+ev.page}><small>Page {ev.page} / line {ev.line} / {ev.verification}</small><br/>{ev.quote}</blockquote>)}</details>)}</section></>}
 {tab==='Sources'&&Object.entries(file.docs).map(([role,d])=><section key={role}><div className="top"><h2>{role==='slip'?'Salary slip':'Bank statement'}</h2><a href={route+'/original/'+d.id} target="_blank" rel="noreferrer">Open original</a></div><small>{d.method} / {d.mode}</small>{d.pages.map((p,i)=><pre key={i}>Page {i+1}{'\n'}{p||'No readable text'}</pre>)}{d.rows.map((r,i)=><p key={i}>{r.description} &middot; {r.amount} &middot; <b>{r.label}</b></p>)}</section>)}
 {tab==='Sources'&&<details><summary>Add or replace a source document</summary><form onSubmit={e=>submit(e,'document')}><label>Document type<select name="role"><option value="slip">Salary slip</option><option value="statement">Bank statement</option></select></label><label>New source<input type="file" accept=".pdf,.txt" required name="source"/></label>{reviewer}<button disabled={busy}>Update source and reassess</button></form></details>}
 {tab==='Correction'&&<form onSubmit={e=>submit(e,'correct')}><h2>Correct extraction</h2><label>Source field<select required value={target} onChange={e=>C(e.target.value)}><option value="">Choose a field</option>{options.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label><label>Corrected value{target.includes('/label/')?<select name="value">{['salary','emi','bounce','other','unknown'].map(x=><option key={x}>{x}</option>)}</select>:<input name="value" required/>}</label>{reviewer}<button disabled={busy}>Save and reassess</button></form>}
 {tab==='Simulator'&&<><form onSubmit={e=>submit(e,'simulate')}><h2>What-if loan terms</h2><LoanTerms values={file.terms}/><button disabled={busy}>Calculate scenario</button></form>{sim&&<section><h2>Scenario: {sim.outcome}</h2><Metrics result={sim}/></section>}</>}
 {tab==='Officer decision'&&<form onSubmit={e=>submit(e,'decision')}><h2>Officer disposition</h2><p>{file.result.note}</p><label>Decision<select name="choice" defaultValue={file.decision?.choice||file.result.outcome}>{['Approve','Reject','Refer'].map(x=><option key={x}>{x}</option>)}</select></label>{reviewer}<button disabled={busy}>Record decision</button> <a href={route+'/note'}>Export note</a></form>}
 {tab==='Audit'&&<section><h2>Review history</h2>{history.map(h=><div className="event" key={h.revision}><small>Revision {h.revision} / {new Date(h.at).toLocaleString()}</small><h3>{h.action}</h3><p>{h.reason}</p><small>{h.actor} / {h.policy} / Draft {h.recommendation}</small></div>)}</section>}</>}</article></main></>
}
createRoot(document.getElementById('root')!).render(<Desk/>);
