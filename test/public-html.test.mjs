import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {fetchPublicHtml,isGlobalIp,validateUrl} from '../lib/public-html.mjs';

test('accepts public HTTPS paths but not IPs, local domains, credentials, tokens, non-HTTPS or nondefault ports',()=>{
  assert.equal(validateUrl('https://example.com/a').pathname,'/a');
  for(const x of ['http://example.com','https://example.com:8080','https://user@example.com','https://example.com/?token=1','https://127.0.0.1','https://localhost','https://something.local','https://[::1]','https://0x7f000001','https://example.com/#private'])
    assert.throws(()=>validateUrl(x),undefined,x);
});
test('private, mapped, multicast and special-use addresses are rejected',()=>{
  for(const x of ['127.0.0.1','0.0.0.0','10.0.0.1','172.16.0.1','192.168.1.1','169.254.169.254','100.64.1.1','224.0.0.1','::','::1','fc00::1','fe80::2','::ffff:127.0.0.1','2001:db8::1'])
    assert.equal(isGlobalIp(x),false,x);
  assert.equal(isGlobalIp('93.184.216.34'),true);
  assert.equal(isGlobalIp('2606:2800:220:1:248:1893:25c8:1946'),true);
});
test('DNS result containing any private address fails before any HTTPS request',async()=>{
  let called=false;
  await assert.rejects(fetchPublicHtml('https://example.com',{
    resolve:async()=>[{address:'93.184.216.34',family:4},{address:'127.0.0.1',family:4}],
    get:()=>{called=true;}
  }),/non-public address/);
  assert.equal(called,false);
});
function fakeTransport(statusCode=200,headers={'content-type':'text/html'},chunks=[Buffer.from('<h1>Hello</h1>')]){
  return (url,options,onResponse)=>{
    options.lookup(url.hostname,{all:true},(error,pins)=>{assert.ifError(error);assert.deepEqual(pins,[{address:'93.184.216.34',family:4}]);});
    assert.equal(options.agent,false);
    assert.equal(options.headers.Cookie,undefined);
    const req=new EventEmitter();
    req.destroy=error=>req.emit('error',error);
    setImmediate(()=>{
      const res=Readable.from(chunks);res.statusCode=statusCode;res.headers=headers;
      res.on('close',()=>req.emit('close'));onResponse(res);
    });
    return req;
  };
}
const resolve=async()=>[{address:'93.184.216.34',family:4}];
test('uses pinned public DNS answer and reads bounded HTML',async()=>{
  const r=await fetchPublicHtml('https://example.com/home',{resolve,get:fakeTransport()});
  assert.deepEqual(r,{name:'example.com/home',html:'<h1>Hello</h1>'});
});
test('does not follow redirects or accept unsupported content',async()=>{
  await assert.rejects(fetchPublicHtml('https://example.com',{resolve,get:fakeTransport(302,{location:'https://private.invalid/'})}),/Redirects/);
  await assert.rejects(fetchPublicHtml('https://example.com',{resolve,get:fakeTransport(200,{'content-type':'application/json'})}),/text\/html/);
  await assert.rejects(fetchPublicHtml('https://example.com',{resolve,get:fakeTransport(200,{'content-type':'text/html'},[Buffer.alloc(250001)])}),/250 KB/);
});
