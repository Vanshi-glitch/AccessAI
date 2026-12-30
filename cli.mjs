import {readFile,stat,writeFile} from 'node:fs/promises';
import {auditHtml,SIZE_LIMIT} from './lib/audit.mjs';
import {fetchPublicHtml} from './lib/public-html.mjs';

const args=process.argv.slice(2);
const help=`Usage:
  npm run audit -- --file fixtures/before.html --out report.json
  npm run audit -- --url https://your-public-site.com/page --authorized --out report.json

URL mode performs one public HTTPS fetch, then audits the static HTML offline.
Use it only on a site you own or have permission to review. No sign-in or crawling.`;
try {
  if(!args.length || args.includes('--help')) {console.log(help);process.exit(0);}
  const options={};
  for(let i=0;i<args.length;i++){
    const key=args[i];
    if(Object.hasOwn(options,key)) throw Error('Duplicate option: '+key);
    if(key==='--authorized') options[key]=true;
    else if(['--url','--file','--out'].includes(key)&&args[i+1]&&!args[i+1].startsWith('--'))options[key]=args[++i];
    else throw Error('Unexpected or incomplete option: '+key);
  }
  if(Boolean(options['--url'])===Boolean(options['--file']))throw Error('Choose exactly one of --file or --url.');
  if(options['--url']&&!options['--authorized'])throw Error('Use --authorized only if you have permission to audit this public page.');
  let html,name,mode='snapshot';
  if(options['--url']) {({html,name}=await fetchPublicHtml(options['--url']));mode='public-url-static';}
  else{const f=options['--file']; if((await stat(f)).size>SIZE_LIMIT)throw Error('HTML exceeds the 250 KB limit.');html=await readFile(f,'utf8');name=f.split(/[\\\\/]/).pop();}
  const report=await auditHtml(html,{name,mode});
  const out=JSON.stringify(report,null,2)+'\n';
  if(options['--out']){await writeFile(options['--out'],out,{flag:'wx'});console.error('Report saved: '+options['--out']);}
  else process.stdout.write(out);
}catch(e){console.error(e.message);process.exitCode=1;}
