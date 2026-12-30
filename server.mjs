import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {auditHtml,SIZE_LIMIT} from './lib/audit.mjs';

const port = Number(process.env.PORT || 4177);
if(!Number.isInteger(port) || port<1024 || port>65535) throw Error('PORT must be between 1024 and 65535.');
const origin='http://127.0.0.1:'+port;
const routes={'/':['app/index.html','text/html; charset=utf-8'],'/styles.css':['app/styles.css','text/css; charset=utf-8'],'/app.mjs':['app/app.mjs','text/javascript; charset=utf-8'],'/guidance.mjs':['app/guidance.mjs','text/javascript; charset=utf-8'],'/fixture/before':['fixtures/before.html','text/plain; charset=utf-8'],'/fixture/after':['fixtures/after.html','text/plain; charset=utf-8']};
const file=p=>readFile(fileURLToPath(new URL(p,import.meta.url)));
let busy=false;
const server = http.createServer(async (req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  res.setHeader('Referrer-Policy','no-referrer');
  const json=(code, value)=>{res.writeHead(code,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
  const isOwnHost=req.headers.host==='127.0.0.1:'+port;
  if(!isOwnHost) return json(403,{error:'Use the loopback address printed by npm start.'});
  if(req.method==='GET'&&Object.hasOwn(routes,req.url)) {
    const [p,type]=routes[req.url];
    try {const data=await file(p);res.writeHead(200,{'content-type':type});res.end(data);}catch{json(500,{error:'Application asset unavailable.'});}
    return;
  }
  if(req.method!=='POST'||req.url!=='/api/audit') return json(404,{error:'Not found.'});
  if(req.headers.origin!==origin || req.headers['content-type']!=='application/json') return json(403,{error:'Same-origin JSON is required.'});
  if(busy) return json(429,{error:'Another audit is running. Try again in a moment.'});
  busy=true;
  const chunks=[]; let size=0;
  try {
    for await(const chunk of req) {
      size+=chunk.length;
      if(size>SIZE_LIMIT*2) {json(413,{error:'Request too large.'});return;}
      chunks.push(chunk);
    }
    let body;
    try{body=JSON.parse(Buffer.concat(chunks).toString());}catch{return json(400,{error:'Invalid JSON.'});}
    if(!body || typeof body.html!=='string' || Buffer.byteLength(body.html)>SIZE_LIMIT || !body.html.trim())
      return json(400,{error:'Provide non-empty HTML under 250 KB.'});
    const report=await auditHtml(body.html,{name:typeof body.name==='string'?body.name:'Pasted HTML'});
    json(200,report);
  } catch(error) {
    console.error('Audit failed:',error.message);
    if(!res.headersSent)json(500,{error:'Audit could not run. Make sure Playwright Chromium is installed. See the terminal for details.'});
  }finally{busy=false;}
});
server.requestTimeout=15_000; server.headersTimeout=8_000;
server.listen(port,'127.0.0.1',()=>console.log('AccessAI locally at '+origin));
