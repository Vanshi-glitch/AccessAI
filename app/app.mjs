import {guidance} from './guidance.mjs';
const $=id=>document.getElementById(id);
const source=$('source'), status=$('status'), run=$('run');
let title='Pasted HTML', report=null, prior=null;
const el=(type,value)=>{const n=document.createElement(type); if(value!==undefined)n.textContent=value;return n;};
const announce=(msg,error=false)=>{status.textContent=msg;status.classList.toggle('error',error);};
source.addEventListener('input',()=>{title='Pasted HTML';});
for(const which of ['before','after']) $(which).addEventListener('click',async()=>{
  try{
    const res=await fetch('/fixture/'+which);
    if(!res.ok)throw Error('Demo failed to load.');
    source.value=await res.text();title='Northstar Market · '+(which==='before'?'Broken demo':'Fixed demo');
    announce('Demo loaded. Run the audit when ready.');
  }catch(e){announce(e.message,true);}
});

function safeDoc(url){
  try{const u=new URL(url);return u.protocol==='https:'&&['dequeuniversity.com','www.dequeuniversity.com'].includes(u.hostname)?u.href:null;}catch{return null;}
}
function displayFindings(){
  const filter=$('filter').value, box=$('findings');
  const rows=[
    ...report.violations.map(rule=>({rule,review:false})),
    ...report.incomplete.map(rule=>({rule,review:true}))
  ].filter(({rule,review})=>filter==='all'||(filter==='review'?review:!review&&rule.impact===filter));
  box.replaceChildren();
  if(!rows.length){box.append(el('p',filter==='all'?'No automated violations or review flags in this snapshot.':'No findings match this filter.'));return;}
  for(const {rule,review} of rows){
    const item=el('details');item.className='finding';
    const summary=el('summary',rule.help+' '), chip=el('span',review?'manual review':rule.impact);
    chip.className='badge '+(!review&&['critical','serious'].includes(rule.impact)?rule.impact:'');
    summary.append(chip);item.append(summary);
    const body=el('div');body.className='finding-inner';
    body.append(el('p',rule.id+' · '+rule.count+' affected element(s)'));
    for(const node of rule.nodes.slice(0,3)){
      if(node.target.length){const p=el('p');p.append(el('code',node.target.join(' → ')));body.append(p);}
      if(node.html)body.append(el('pre',node.html));
      if(node.failure)body.append(el('p',node.failure));
    }
    if(rule.count>3)body.append(el('p','See JSON for more matched elements (up to 20 per rule).'));
    const [note,example]=guidance(rule);body.append(el('p',review?'Review next: '+note:'Local fix guidance: '+note));
    if(example && !review)body.append(el('pre',example));
    const href=safeDoc(rule.helpUrl);
    if(href){const a=el('a','axe rule documentation');a.href=href;a.target='_blank';a.rel='noopener noreferrer';body.append(a);}
    item.append(body);box.append(item);
  }
}
function valid(value){
  const rule=r=>r&&['help','id','impact','helpUrl'].every(k=>typeof r[k]==='string')&&Number.isInteger(r.count)&&r.count>=0&&Array.isArray(r.nodes)&&r.nodes.length<=20&&r.nodes.every(n=>n&&typeof n.html==='string'&&typeof n.failure==='string'&&Array.isArray(n.target)&&n.target.every(t=>typeof t==='string'));
  return value?.schema==='accessai/1'&&value.engine==='axe-core'&&typeof value.name==='string'&&typeof value.engineVersion==='string'&&['rulesFailed','nodesFailed','manualRules','passedRules'].every(k=>Number.isInteger(value.summary?.[k])&&value.summary[k]>=0)&&['violations','incomplete'].every(k=>Array.isArray(value[k])&&value[k].length<500&&value[k].every(rule));
}
function show(value){
  if(!valid(value))throw Error('This isn’t a compatible AccessAI report.');
  prior=report;report=value;
  $('report-name').textContent=value.name+' · axe-core '+value.engineVersion;
  $('rules').textContent=value.summary.rulesFailed;
  $('nodes').textContent=value.summary.nodesFailed;
  $('manual').textContent=value.summary.manualRules;
  $('passed').textContent=value.summary.passedRules;
  $('filter').value='all';
  const c=$('comparison');c.hidden=!prior;
  if(prior) {
    const a=prior.summary.rulesFailed,b=value.summary.rulesFailed;
    c.textContent='Previous loaded report: '+a+' failed '+(a===1?'rule':'rules')+'. Current report: '+b+'. Compare only when scopes match.';
  }
  $('report').hidden=false;$('download').hidden=false;displayFindings();
}
$('filter').addEventListener('change',displayFindings);
$('audit').addEventListener('submit',async event=>{
  event.preventDefault();run.disabled=true;run.textContent='Running audit…';announce('Checking this snapshot…');
  const snapshot={html:source.value,name:title};
  try{
    const response=await fetch('/api/audit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(snapshot)});
    const data=await response.json();if(!response.ok)throw Error(data.error||'Audit failed.');
    show(data);announce('Audit completed. '+data.summary.rulesFailed+' failed rules.');
  }catch(e){announce(e.message,true);}finally{run.disabled=false;run.textContent='Run accessibility audit';}
});
$('import').addEventListener('change',async event=>{
  try{
    const file=event.target.files[0];if(!file)return;
    if(file.size>2_000_000)throw Error('Reports must be under 2 MB.');
    show(JSON.parse(await file.text()));announce('Report imported; no new audit ran.');
  }catch(e){announce(e.message,true);}finally{event.target.value='';}
});
$('download').addEventListener('click',()=>{
  const a=el('a'), url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  a.href=url;a.download='accessai-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
