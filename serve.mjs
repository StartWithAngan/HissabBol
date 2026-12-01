// Hisaab Bol local application server + secure same-origin Groq proxy.
// Node 20+; no runtime dependencies. The .env file is read only on the server.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const MIME = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml' };
function loadEnv() {
  try { for (const line of readFileSync(resolve(root,'.env'),'utf8').split(/\r?\n/)) { const m=line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*?)\s*$/); if (!m || Object.hasOwn(process.env,m[1])) continue; let v=m[2]; if ((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'"))) v=v.slice(1,-1); process.env[m[1]]=v; } } catch {}
}
loadEnv();
const port = Number(process.env.PORT || process.argv[2] || 5173);
const host = process.env.HOST || '127.0.0.1';
const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
const hasKey = () => Boolean(process.env.GROQ_API_KEY?.trim());
const limiter = new Map();
const MAX_BODY = 18_000;
function json(res,status,payload,extra={}) { res.writeHead(status,{ 'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...extra }); res.end(JSON.stringify(payload)); }
function clean(s,max=1500) { return typeof s==='string' ? s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').slice(0,max).trim() : ''; }
function allowed(req) { const ip=(req.socket.remoteAddress||'local').replace(/^::ffff:/,''); const now=Date.now(); let b=limiter.get(ip)||{start:now,count:0}; if(now-b.start>60_000)b={start:now,count:0}; b.count++; limiter.set(ip,b); return b.count<=15; }
async function bodyJson(req) { let raw=''; for await (const c of req) { raw+=c; if(raw.length>MAX_BODY) throw Object.assign(new Error('Request is too large'),{status:413}); } try{return JSON.parse(raw||'{}')}catch{throw Object.assign(new Error('Invalid JSON'),{status:400})} }

const responseSchema = {
  type:'object', additionalProperties:false,
  properties:{
    intent:{type:'string',enum:['record','query','unknown']},
    transactions:{type:'array',items:{type:'object',additionalProperties:false,properties:{
      worker_name:{type:'string'}, type:{type:'string',enum:['work','advance','advance_repayment','advance_recovery','deduction','bonus','payout','overtime','unknown']},
      work_days:{type:'number'}, amount_rupees:{type:'number'}, overtime_minutes:{type:'integer'},
      date_phrase:{type:'string'}, note:{type:'string'}, uncertain:{type:'boolean'}, uncertainty_reason:{type:'string'}
    },required:['worker_name','type','work_days','amount_rupees','overtime_minutes','date_phrase','note','uncertain','uncertainty_reason']}},
    query_worker_name:{type:'string'}, query_period:{type:'string',enum:['today','week','month','all']},
    clarification_needed:{type:'boolean'}, clarification_question:{type:'string'}, assistant_message:{type:'string'}
  },
  required:['intent','transactions','query_worker_name','query_period','clarification_needed','clarification_question','assistant_message']
};

async function interpret(req,res) {
  if(req.method!=='POST') return json(res,405,{error:'method_not_allowed'},{allow:'POST'});
  if(!allowed(req)) return json(res,429,{error:'rate_limited',message:'Too many AI requests. Wait a minute and retry.'});
  let body; try{body=await bodyJson(req)}catch(e){return json(res,e.status||400,{error:'bad_request',message:e.message})}
  const text=clean(body.text,1500); if(!text) return json(res,400,{error:'empty_transcript',message:'Enter or dictate an instruction first.'});
  if(!hasKey()) return json(res,503,{error:'groq_not_configured',message:'Groq is not configured. Add GROQ_API_KEY to .env and restart the server.'});
  const workers=Array.isArray(body.workers)?body.workers.slice(0,120).map(w=>({name:clean(w?.name,80),aliases:Array.isArray(w?.aliases)?w.aliases.slice(0,6).map(a=>clean(a,60)).filter(Boolean):[]})).filter(w=>w.name):[];
  const system = `You interpret wage and attendance instructions for Hisaab Bol, an Indian contractor ledger. Understand Hindi, Roman Hindi, Hinglish, Marathi and English. Use the worker directory exactly; do not invent workers. Return only the JSON schema. Never calculate a wage balance or invent a wage rate. Work instructions: type=work and work_days is a number (dedh 1.5, aadha 0.5, paune 0.75, sava 1.25, poora 1). Absence is type=work, work_days=0 and note must say absent. Clearly labelled money: advance (money given to worker, reduces outstanding), advance_repayment (worker returns money in cash, increases outstanding), advance_recovery (employer deducts part of wages to recover an earlier advance; reclassifies wage payable against outstanding advance), deduction (reduces outstanding), bonus (additional amount earned, increases outstanding), or payout (money paid to worker, reduces outstanding). Never confuse cash repayment with payroll recovery. Overtime is integer minutes. amount_rupees is the amount in INR (not paise). Use date_phrase=today by default, yesterday if explicitly said, or an ISO date only if explicitly stated. If unsure about worker, amount, transaction meaning or date, set uncertain=true and explain. For questions about a worker's balance, use intent=query and fill query_worker_name/query_period; do not invent results. If the instruction is not a wage operation or worker query, use intent=unknown and ask a concise clarification. Keep assistant_message brief and in the user's language.`;
  const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),20_000);
  try {
    const upstream=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',signal:controller.signal,headers:{authorization:`Bearer ${process.env.GROQ_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({
      model:MODEL,temperature:0.1,max_tokens:1200,
      messages:[{role:'system',content:system},{role:'user',content:JSON.stringify({worker_directory:workers,instruction:text})}],
      response_format:{type:'json_schema',json_schema:{name:'hisaab_bol_interpretation',strict:true,schema:responseSchema}}
    })});
    const data=await upstream.json().catch(()=>({}));
    if(!upstream.ok){ const status=upstream.status===429?429:502; return json(res,status,{error:upstream.status===429?'groq_rate_limited':'groq_error',message:upstream.status===429?'Groq free-tier rate limit reached. Wait and retry, or use manual parsing.':'Groq could not interpret this request. Check model availability and API configuration.'}); }
    const raw=data?.choices?.[0]?.message?.content;
    let parsed; try{parsed=typeof raw==='string'?JSON.parse(raw):raw}catch{return json(res,502,{error:'invalid_ai_response',message:'The AI response was not valid structured data. Please retry.'})}
    if(!parsed||!['record','query','unknown'].includes(parsed.intent)||!Array.isArray(parsed.transactions)) return json(res,502,{error:'invalid_ai_response',message:'The AI response did not match the expected structure.'});
    return json(res,200,{result:parsed,model:MODEL,usage:data.usage||null});
  } catch(e) {
    return json(res,e.name==='AbortError'?504:502,{error:e.name==='AbortError'?'groq_timeout':'groq_unavailable',message:e.name==='AbortError'?'Groq took too long to respond. Please retry.':'Could not reach Groq. Check your internet connection and try again.'});
  } finally { clearTimeout(timer); }
}

const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/api/firebase-config' && req.method==='GET') {
    const firebase={apiKey:clean(process.env.FIREBASE_API_KEY,200),authDomain:clean(process.env.FIREBASE_AUTH_DOMAIN,200),projectId:clean(process.env.FIREBASE_PROJECT_ID,200),appId:clean(process.env.FIREBASE_APP_ID,200)};
    const configured=Boolean(firebase.apiKey&&firebase.authDomain&&firebase.projectId&&firebase.appId);
    return json(res,200,{configured,firebase:configured?firebase:null,message:configured?'Firebase Email/Password configuration loaded.':'Set FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID and FIREBASE_APP_ID in .env. No Firestore is used.'});
  }
  if(pathname==='/api/health' && req.method==='GET') return json(res,200,{ok:true,provider:'Groq',configured:hasKey(),model:MODEL,mode:hasKey()?'ai':'local-fallback'});
  if(pathname==='/api/interpret') return interpret(req,res);
  if(req.method!=='GET'&&req.method!=='HEAD') return json(res,405,{error:'method_not_allowed'});
  try {
    let p=decodeURIComponent(pathname); if(p.includes('\\')||p.includes('\0')||p.split('/').includes('..')) return json(res,400,{error:'bad_path'});
    if(p.endsWith('/')) p+='index.html';
    const f=resolve(root,`.${p.startsWith('/')?p:`/${p}`}`); const rel=relative(root,f);
    if(rel==='..'||rel.startsWith(`..${sep}`)||resolve(root,rel)!==f||rel==='.env'||rel.startsWith('.env/')) return json(res,403,{error:'forbidden'});
    const data=await readFile(f);
    res.writeHead(200,{'content-type':MIME[extname(f)]||'application/octet-stream','cache-control':extname(f)==='.html'?'no-cache':'no-cache','x-content-type-options':'nosniff','referrer-policy':'same-origin','permissions-policy':'microphone=(self), camera=(), geolocation=()'});
    res.end(req.method==='HEAD'?undefined:data);
  } catch { res.writeHead(404,{'content-type':'text/plain; charset=utf-8','x-content-type-options':'nosniff'}).end('not found'); }
});
server.listen(port,host,()=>console.log(`Hisaab Bol ready at http://localhost:${port} | Groq ${hasKey()?'configured':'not configured (manual fallback active)'}`));
