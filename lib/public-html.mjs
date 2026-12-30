import {lookup} from 'node:dns/promises';
import https from 'node:https';
import ipaddr from 'ipaddr.js';
import {SIZE_LIMIT} from './audit.mjs';
import {isIP} from 'node:net';

export function isGlobalIp(address) {
  try {
    const ip=ipaddr.process(address);
    // Scope IPv6 to globally routed unicast, excluding special-purpose ranges.
    return ip.range()==='unicast' && (ip.kind()==='ipv4' || ip.match(ipaddr.parse('2000::'),3));
  } catch { return false; }
}

export function validateUrl(value) {
  let url;
  try { url=new URL(value); } catch { throw Error('Enter a complete https:// URL.'); }
  if (url.protocol!=='https:' || url.username || url.password || url.port || url.hash)
    throw Error('Only HTTPS on its default port, without credentials or fragments, is allowed.');
  if (url.search) throw Error('Remove query parameters. They may contain private tokens.');
  const host=url.hostname.toLowerCase();
  if (!/^[a-z0-9][a-z0-9.-]*\.[a-z][a-z0-9-]+$/.test(host) || isIP(host) || /\.(localhost|local|test|invalid|lan|internal|home|example|onion)$/.test(host))
    throw Error('Use a public DNS hostname, not a local or literal IP address.');
  return url;
}

export async function fetchPublicHtml(value, {resolve=lookup, get=https.get} = {}) {
  const url=validateUrl(value);
  let timer;
  const answers=await Promise.race([
    resolve(url.hostname,{all:true,verbatim:true}),
    new Promise((_,reject)=>{ timer=setTimeout(()=>reject(Error('DNS lookup timed out.')),4000); })
  ]).finally(()=>clearTimeout(timer));
  if (!answers.length || answers.some(a=>!isGlobalIp(a.address))) throw Error('Target resolved to a non-public address.');
  const pinned=answers[0];
  return new Promise((resolve,reject)=>{
    // Native HTTPS uses the pinned DNS answer and validates TLS for the original host.
    // No redirects, Express proxy trust, cookies, compression, sessions, or browser loads.
    const req=get(url,{
      agent:false,
      headers:{'User-Agent':'AccessAI/1.0 (single-page accessibility snapshot)','Accept':'text/html','Accept-Encoding':'identity'},
      lookup:(_host,opts,done)=>opts.all?done(null,[pinned]):done(null,pinned.address,pinned.family)
    },res=>{
      const fail = message=>{ res.destroy(); reject(Error(message)); };
      if (res.statusCode !== 200) return fail('Only a direct HTTP 200 response is supported. Redirects and gated pages are not followed.');
      if (!/^text\/html\b/i.test(res.headers['content-type']??'')) return fail('Target did not return text/html.');
      if (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity') return fail('Compressed responses are not supported.');
      if (Number(res.headers['content-length']) > SIZE_LIMIT) return fail('HTML exceeds the 250 KB limit.');
      let size=0; const chunks=[];
      res.on('data',chunk=>{size+=chunk.length; if(size>SIZE_LIMIT) fail('HTML exceeds the 250 KB limit.'); else chunks.push(chunk);});
      res.once('error',reject);
      res.once('end',()=>resolve({html:Buffer.concat(chunks).toString('utf8'),name:url.hostname+url.pathname}));
    });
    const deadline=setTimeout(()=>req.destroy(Error('Request exceeded eight seconds.')),8000);
    req.once('close',()=>clearTimeout(deadline));
    req.once('error',reject);
  });
}
