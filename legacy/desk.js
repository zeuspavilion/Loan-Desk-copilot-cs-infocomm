const el=id=>document.getElementById(id);
const sections=['summary','docs','trace'];
function show(index){
  sections.forEach((id,i)=>el(id).hidden=i!==index);
  document.querySelectorAll('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
}
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>show(i));
function node(tag,text){
  const result=document.createElement(tag); result.textContent=text; return result;
}
function rows(id,values){
  el(id).replaceChildren(...values.map(cells=>{
    const row=document.createElement('tr'); row.append(...cells.map(v=>node('td',v))); return row;
  }));
}
const fields=['slip','statement','amount','rate','months'];
function draw(){
  const file=cases[el('picker').selectedIndex], result=review(file);
  fields.forEach(k=>el(k).value=file[k]);
  el('metrics').replaceChildren(...[['Proposed EMI',money(result.emi)],['Post-loan FOIR',result.foir==null?'Unavailable':(100*result.foir).toFixed(2)+'%'],['FOIR principal ceiling',money(result.capacity)]].map(([k,v])=>{
    const card=document.createElement('div');card.append(node('small',k),node('strong',v));return card;
  }));
  el('badge').className='badge '+result.outcome; el('badge').textContent=result.outcome;el('note').textContent=result.note;
  rows('rules',result.findings.map(f=>[f.id,f.requirement,f.status,f.detail]));
  rows('lines',result.evidence.map(e=>[e.line,e.text,e.label]));
  el('facts').replaceChildren(...[
    'Payslip net pay: '+money(result.income),
    'Existing monthly EMI: '+money(result.existing)+' from statement instalment debits.',
    'Average balance: '+money(result.average)+' from all calendar-day closing balances, including days without transactions.',
    'Returned mandates: '+(result.bounces??'Unavailable')+' from return-event rows.',
    'Request: '+money(file.amount)+' at '+file.rate+'% annually over '+file.months+' months.'
  ].map(t=>node('p',t)));
}
cases.forEach(f=>el('picker').add(new Option(f.id,f.id)));
el('picker').onchange=()=>{draw();show(0)};
el('apply').onclick=()=>{
  const file=cases[el('picker').selectedIndex];
  fields.forEach(k=>file[k]=['slip','statement'].includes(k)?el(k).value:el(k).valueAsNumber);
  draw();show(0);
};
const [initial,section]=location.hash.slice(1).split('/');
if(cases.some(f=>f.id===initial)) el('picker').value=initial;
draw();show(Math.max(0,sections.indexOf(section)));
