// Labelled examples for a small nearest-neighbour text classifier.
const examples = {
  salary: ['payroll credit','monthly salary','salary deposit'],
  emi: ['loan instalment','home loan emi','vehicle finance repayment'],
  bounce: ['mandate returned','emi bounced','nach return unpaid'],
  other: ['card purchase','travel reimbursement','rent payment','grocery purchase']
};
function classify(description) {
  const tokens = s => new Set(s.toLowerCase().match(/[a-z]+/g) || []);
  const input = tokens(description);
  const scores = Object.entries(examples).map(([label, phrases]) => {
    const score = Math.max(...phrases.map(phrase => {
      const ref = tokens(phrase);
      const matches = [...ref].filter(word => input.has(word)).length;
      return matches / Math.sqrt(ref.size * input.size || 1);
    }));
    return {label, score};
  }).sort((a,b) => b.score-a.score);
  return scores[0].score >= 0.70 && scores[0].score-scores[1].score >= 0.15 ? scores[0].label : 'unknown';
}
const money = n => n == null ? 'Unavailable' : 'INR ' + Math.round(n).toLocaleString('en-IN');
function review(file) {
  const findings=[], evidence=[];
  function check(id, requirement, ok, severity, detail) {
    findings.push({id,requirement,status:ok?'Pass':severity,detail});
  }
  function field(doc, key) {
    const matches=doc.split(/\r?\n/).map(s=>s.split('|').map(v=>v.trim())).filter(r=>r[0]===key);
    return matches.length===1 && matches[0].length===2 ? matches[0][1] : '';
  }
  const number = s => /^-?\d+(\.\d{1,2})?$/.test(s) && Number.isSafeInteger(Math.round(Number(s)*100)) ? Number(s) : NaN;
  const income=number(field(file.slip,'Net pay')), period=field(file.statement,'Period');
  const aligned=field(file.slip,'Payslip')===file.id && field(file.statement,'Statement')===file.id &&
    /^20\d\d-(0[1-9]|1[0-2])$/.test(period) && period===field(file.slip,'Period') && income>0;
  const [year,month]=period.split('-').map(Number);
  const days=new Date(Date.UTC(year,month,0)).getUTCDate();
  const opening=number(field(file.statement,'Opening balance'));
  const lines=file.statement.trim().split(/\r?\n/);
  const header=lines.findIndex(l=>l.trim()==='Day | Narration | Signed INR');
  let valid=header===3 && Number.isFinite(opening) && lines.length>header+1 && days>0;
  let salary=0,existing=0,bounces=0,average=opening*100*days;
  for (let i=header+1;header>=0 && i<lines.length;i++) {
    const parts=lines[i].split('|').map(v=>v.trim());
    const [date,narration,raw]=parts, day=Number(date), value=number(raw||'');
    let label=classify(narration||'');
    if(parts.length!==3 || !Number.isInteger(day)||day<1||day>days||!Number.isFinite(value)) label='unknown';
    if((label==='salary' && value<=0)||(label==='emi' && value>=0)||(label==='bounce' && value!==0)) label='unknown';
    if(label==='unknown') valid=false;
    if(label==='salary') salary+=value;
    if(label==='emi') existing-=value;
    if(label==='bounce') bounces++;
    average+= Math.round(value*100)*(days-day+1);
    evidence.push({line:i+1,text:lines[i],label});
  }
  average=average/(100*days);
  const {amount,rate,months}=file;
  const terms=Number.isFinite(amount)&&amount>0&&Number.isFinite(rate)&&rate>=0&&rate<=100&&Number.isInteger(months)&&months>=1&&months<=360;
  const r=rate/1200, factor=r ? r/-Math.expm1(-months*Math.log1p(r)) : 1/months;
  const emi=terms ? factor*amount : null;
  const ready=valid && aligned && terms;
  const foir=ready?(existing+emi)/income:null;
  const capacity=ready?Math.max(0,income*0.5-existing)/factor:null;
  check('P01','Complete, matching documents and valid request',ready,'Refer',ready?'Identifiers, period, rows and terms validated.':'Check identifiers, period, net pay, terms and unclassified or malformed rows.');
  if(ready){
    check('P02','Salary credit within 5% of net pay',Math.abs(salary-income)<=income*.05,'Refer',money(salary)+' credited versus '+money(income)+' on slip.');
    check('P03','Monthly net pay at least INR 25,000',income>=25000,'Reject',money(income)+' net pay.');
    check('P04','Post-loan FOIR at most 50%',foir<=.5,'Reject',(100*foir).toFixed(2)+'% including proposed EMI.');
    check('P05','Review one return; decline two or more',bounces===0,bounces>=2?'Reject':'Refer',bounces+' returned payment(s).');
    check('P06','Average closing balance at least INR 5,000',average>=5000,'Refer',money(average)+' across '+days+' calendar days.');
  }
  const failed=findings.filter(f=>f.status!=='Pass');
  const outcome=!ready || findings.some(f=>f.id==='P02' && f.status==='Refer') ? 'Refer' :
    failed.some(f=>f.status==='Reject')?'Reject':failed.length?'Refer':'Approve';
  const note=file.id+' | Draft recommendation: '+outcome+'. '+(failed.length?failed:findings.filter(f=>['P03','P04','P05'].includes(f.id))).map(f=>f.id+' '+f.detail).join(' ')+' Final decision requires credit officer review.';
  return {outcome,note,findings,evidence,income:aligned?income:null,existing:valid?existing:null,average:valid?average:null,bounces:valid?bounces:null,emi,foir,capacity};
}
if(typeof module!=='undefined') module.exports={review,classify};

