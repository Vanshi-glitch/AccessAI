import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const { source } = require('axe-core');
export const SIZE_LIMIT = 250_000;
const WCAG = ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22a','wcag22aa'];
const clean = (s, n = 500) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, n);

export async function browserLaunchOptions() {
  if (process.env.CHROMIUM_PATH) return {headless:true, executablePath:process.env.CHROMIUM_PATH};
  return {headless:true};
}

export async function auditHtml(html, {name='Pasted HTML', mode='snapshot'} = {}) {
  if (typeof html !== 'string' || !html.trim()) throw new Error('Provide some HTML to audit.');
  if (Buffer.byteLength(html) > SIZE_LIMIT) throw new Error('HTML exceeds the 250 KB limit.');
  const browser = await chromium.launch({...await browserLaunchOptions(),timeout:8000});
  const stop = setTimeout(() => browser.close().catch(()=>{}), 22_000);
  try {
    const context = await browser.newContext({serviceWorkers:'block', acceptDownloads:false, viewport:{width:1280,height:800}});
    // Intercept the one synthetic navigation. A response-header CSP applies before
    // supplied markup is parsed and does not permit page scripts or remote assets.
    // All other requests (including navigation away) are stopped.
    const snapshotUrl='https://accessai.invalid/snapshot';
    let mainServed=false;
    await context.route('**/*', async route=>{
      const req=route.request();
      if(!mainServed && req.url()===snapshotUrl && req.isNavigationRequest()){
        mainServed=true;
        return route.fulfill({status:200,contentType:'text/html; charset=utf-8',headers:{
          'Content-Security-Policy': "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'",
          'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer'
        },body:html.replace(/<meta\b[^>]*http-equiv\s*=\s*(?:["']\s*)?refresh\b[^>]*>/gi,'')});
      }
      return route.abort();
    });
    await context.routeWebSocket('**/*', socket => socket.close());
    const page = await context.newPage();
    await page.goto(snapshotUrl,{waitUntil:'domcontentloaded',timeout:8000});
    const raw = await page.evaluate(async ({source, tags}) => {
      (0,eval)(source);
      return window.axe.run(document,{runOnly:{type:'tag',values:tags},resultTypes:['violations','incomplete','passes','inapplicable']});
    },{source,tags:WCAG});
    const trimRule = rule => ({
      id:clean(rule.id,100), help:clean(rule.help), impact:clean(rule.impact ?? 'review',40),
      description:clean(rule.description), helpUrl:clean(rule.helpUrl,1000),
      tags:rule.tags.filter(t=>WCAG.includes(t) || /^wcag\d{3,4}$/.test(t)),
      count:rule.nodes.length,
      enrichedCount:Math.min(rule.nodes.length,20),
      nodes:rule.nodes.slice(0,20).map(node=>({
        target:node.target.map(x=>clean(Array.isArray(x)?JSON.stringify(x):x,220)),
        html:clean(node.html,400), failure:clean(node.failureSummary,800)
      }))
    });
    return {
      schema:'accessai/1', engine:'axe-core', engineVersion:raw.testEngine.version,
      mode, name:clean(name,160), auditedAt:new Date().toISOString(), scope:WCAG,
      summary:{rulesFailed:raw.violations.length,nodesFailed:raw.violations.reduce((n,r)=>n+r.nodes.length,0),manualRules:raw.incomplete.length,passedRules:raw.passes.length,notApplicableRules:raw.inapplicable.length},
      violations:raw.violations.map(trimRule), incomplete:raw.incomplete.map(trimRule)
    };
  } finally { clearTimeout(stop); await browser.close().catch(()=>{}); }
}
