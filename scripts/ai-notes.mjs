import {readFile} from 'node:fs/promises';
import {guidance} from '../app/guidance.mjs';

const [file, ruleId, confirmation]=process.argv.slice(2);
function safeId(value){return typeof value==='string' && /^[a-z][a-z0-9-]{0,80}$/.test(value);}
try {
  if(!file || !safeId(ruleId))throw Error('Usage: npm run explain -- report.json rule-id [--send-to-ai]');
  if(confirmation && confirmation!=='--send-to-ai')throw Error('Use --send-to-ai to opt in, or omit it for local guidance.');
  const report=JSON.parse(await readFile(file,'utf8'));
  if(report.schema!=='accessai/1' || !Array.isArray(report.violations))throw Error('Not an AccessAI report.');
  if(!report.violations.some(rule=>rule.id===ruleId))throw Error('Rule not found among this report’s failed rules.');
  if(!confirmation){
    const [note,code]=guidance({id:ruleId});console.log('Local rule guidance (not AI-generated):\n'+note+'\n'+code);
  }else{
    const key=process.env.OPENAI_API_KEY, model=process.env.OPENAI_MODEL;
    if(!key||!model)throw Error('Set OPENAI_API_KEY and OPENAI_MODEL in your shell. No request was made.');
    const response=await fetch('https://api.openai.com/v1/responses',{
      method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(20000),
      body:JSON.stringify({
        model,store:false,max_output_tokens:450,
        instructions:'You write practical web accessibility notes. Explain the axe-core rule named by the user, suggest a generic HTML or CSS fix, and recommend a manual test. Do not claim WCAG conformance. Do not assume access to the page. Return concise plain text.',
        input:'axe-core rule ID: '+ruleId
      })
    });
    if(!response.ok)throw Error('AI provider returned HTTP '+response.status+'. Local guidance still works.');
    const result=await response.json();
    const notes=(result.output??[]).flatMap(item=>item.content??[]).filter(part=>part.type==='output_text').map(part=>part.text).join('\n');
    if(!notes)throw Error('No AI text returned.');
    console.log('AI-generated guidance; verify independently.\n'+notes);
  }
}catch(e){console.error(e.message);process.exitCode=1;}
