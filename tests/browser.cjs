/* Run with Node 22, installed Chrome, and the backend Python environment. */
const {spawn}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'loan-desk-e2e-'));
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn){for(let i=0;i<120;i++){try{const v=await fn();if(v)return v}catch{} await delay(150)}throw Error('Timed out waiting for browser state')}
async function main(){
 const port=process.env.TEST_PORT||'18841',url='http://127.0.0.1:'+port;
 const server=spawn(process.env.PYTHON||'python',['-m','uvicorn','backend.main:app','--port',port],{env:{...process.env,DATA_DIR:dir,SEED_DEMO:'1',LLM_BASE_URL:''},stdio:'ignore'});
 let chrome,ws;
 try{
 await until(async()=>{const r=await fetch(url+'/api/cases');return r.ok});
 const profile=path.join(dir,'browser');
 chrome=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-gpu','--remote-debugging-port=0','--window-size=1440,1080','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 const debug=await until(()=>fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);
 const tabs=await(await fetch('http://127.0.0.1:'+debug+'/json/list')).json();
 ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise(resolve=>ws.onopen=resolve);
 let id=0;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m.result);pending.delete(m.id)}};
 const call=(method,params={})=>new Promise(resolve=>{pending.set(++id,resolve);ws.send(JSON.stringify({id,method,params}))});
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(expression);return r.result.value};
 const click=async name=>evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==="+JSON.stringify(name)+").click()");
 const visible=t=>until(()=>evaluate('document.body.innerText.includes('+JSON.stringify(t)+')'));
 const capture=async n=>{if(process.env.CAPTURE_DIR){await delay(200);const r=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(process.env.CAPTURE_DIR,'scene'+n+'.png'),Buffer.from(r.data,'base64'))}};
 await call('Page.navigate',{url});await visible('Projected FOIR');await capture(0);
 await click('Sources');await visible('Payroll credit');await capture(1);
 await click('Simulator');await evaluate("document.querySelector('[name=amount]').value='750000'");await click('Calculate scenario');await visible('Scenario: Reject');await capture(2);
 await evaluate("Array.from(document.querySelectorAll('.item')).find(b=>b.textContent.includes('LD-106')).click()");await visible('Salary credit deviation');await capture(3);
 await click('Sources');await visible('48000');await capture(4);
 await evaluate("Array.from(document.querySelectorAll('.item')).find(b=>b.textContent.includes('LD-110')).click()");await visible('Unverified transaction classification');await capture(5);
 await click('Correction');
 await evaluate("const sel=document.querySelector('form select');sel.value=Array.from(sel.options).find(o=>o.textContent.includes('XQF')).value;sel.dispatchEvent(new Event('change',{bubbles:true}))");
 await until(()=>evaluate("!!document.querySelector('select[name=value]')"));
 await evaluate("document.querySelector('[name=value]').value='other';document.querySelector('[name=actor]').value='Demo officer';document.querySelector('[name=reason]').value='Synthetic ledger entry verified as a purchase'");await capture(6);
 await click('Save and reassess');await visible('Draft: Approve');
 await click('Officer decision');await evaluate("document.querySelector('[name=choice]').value='Refer';document.querySelector('[name=actor]').value='Demo officer';document.querySelector('[name=reason]').value='Request one additional month of supporting history'");await capture(7);
 await click('Record decision');await visible('Officer disposition: Refer');await click('Audit');await visible('Corrected and reassessed');await capture(8);
 await click('+ New');await visible('New application');
 await evaluate("document.querySelector('[name=key]').value='UI-001'");
 for(const [role,source] of [['slip','Payslip | UI-001\nPeriod | 2026-11\nNet pay | 48000'],['statement','Statement | UI-001\nPeriod | 2026-11\nOpening balance | 10000\nDay | Narration | Signed INR\n2 | Employer payroll | 48000']]){
 await evaluate("(()=>{const dt=new DataTransfer();dt.items.add(new File(["+JSON.stringify(source)+"],'source.txt',{type:'text/plain'}));document.querySelector('[name="+role+"]').files=dt.files})()");
 }
 await click('Process application');await visible('UI-001 | Draft: Approve');await capture(9);
 assert.equal((await(await fetch(url+'/api/cases/LD-110/audit')).json()).length,3);
 console.log('Browser workflow passed: intake, sources, simulation, correction, override and audit.');
 }finally{if(ws)ws.close();if(chrome)chrome.kill();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
