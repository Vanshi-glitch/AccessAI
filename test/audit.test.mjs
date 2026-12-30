import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {auditHtml} from '../lib/audit.mjs';
const fixture=part=>readFile(new URL('../fixtures/'+part+'.html',import.meta.url),'utf8');
test('the broken demo reports six expected WCAG rule failures',async()=>{
  const r=await auditHtml(await fixture('before'));
  assert.equal(r.schema,'accessai/1');
  assert.equal(r.engine,'axe-core');
  assert.equal(r.summary.rulesFailed,6);
  assert.equal(r.summary.nodesFailed,6);
  assert.deepEqual(r.violations.map(v=>v.id).sort(),['button-name','color-contrast','document-title','html-has-lang','image-alt','label']);
  assert.equal(r.summary.manualRules,1);
});
test('the fixed demo clears the six automated failures',async()=>{
  const r=await auditHtml(await fixture('after'));
  assert.equal(r.summary.rulesFailed,0);
  assert.equal(r.summary.nodesFailed,0);
  assert.equal(r.summary.manualRules,0);
});
test('submitted page scripts cannot alter the audited DOM',async()=>{
  const r=await auditHtml(`<!doctype html><html lang="en"><head><title>Snapshot</title></head><body>
    <main><h1>Page</h1><button id="button"></button><script>document.getElementById('button').textContent='Unexpected script';</script></main>
    </body></html>`);
  assert.ok(r.violations.some(x=>x.id==='button-name'));
});
test('audit input bound is checked before browser startup',async()=>{
  await assert.rejects(auditHtml(''),/some HTML/);
  await assert.rejects(auditHtml('x'.repeat(250_001)),/250 KB/);
});
