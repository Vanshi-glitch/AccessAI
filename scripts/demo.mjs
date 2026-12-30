import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {auditHtml} from '../lib/audit.mjs';
await mkdir(new URL('../examples/',import.meta.url),{recursive:true});
for (const which of ['before','after']){
  const html=await readFile(new URL('../fixtures/'+which+'.html',import.meta.url),'utf8');
  const report=await auditHtml(html,{name:'Northstar Market · '+which});
  await writeFile(new URL('../examples/'+which+'.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
  console.log(which, report.summary);
}
