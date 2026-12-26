import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { validMeasurement, setupMetrics, recordMetric, removeMetric, pruneMetrics, recordAccount, removeAccount, metricSnapshot } from "../src/metrics-core.js";
import { metrics } from "../src/metrics-api.js";
import { auth } from "../src/auth.js";
import { startOtp,verifyOtp,checkSession,endSession,wipeAccount } from "../src/account-core.js";
import { app } from "./app.mjs";
const one=crypto.randomUUID(),two=crypto.randomUUID();
const date=Date.UTC(2026,11,26);
function sqlite() {
  const db=new DatabaseSync(":memory:");
  const sql={exec(q,...args){if(/^SELECT/i.test(q))return db.prepare(q).all(...args);db.prepare(q).run(...args);return [];}};
  setupMetrics(sql);return {db,sql};
}

test("measurement accepts only random ID, enumerated event and consent version; no content",()=>{
  assert.ok(validMeasurement({id:one,event:"story_saved",version:1}));
  for(const body of [{id:one,event:"story_saved",version:1,email:"example@example.com"},{id:one,event:"secret family story",version:1},{id:"Ada",event:"app_open",version:1},{id:one,event:"app_open",version:0}])assert.equal(validMeasurement(body),false);
  assert.ok(validMeasurement({id:one,version:1},true));assert.equal(validMeasurement({id:one,event:"app_open",version:1},true),false);
});
test("SQL counts distinct consented devices, returns, retention and verified account IDs separately",()=>{
  const {db,sql}=sqlite();
  recordMetric(sql,one,"app_open",date);recordMetric(sql,one,"app_open",date);
  recordMetric(sql,one,"app_open",date-86400000);recordMetric(sql,two,"app_open",date);
  recordMetric(sql,one,"story_saved",date);recordMetric(sql,two,"book_downloaded",date);
  recordMetric(sql,two,"book_previewed",date-100*86400000);
  recordAccount(sql,one,date);recordAccount(sql,one,date);
  let r=metricSnapshot(sql,date);assert.equal(r.counts.app_open,2);assert.equal(r.counts.story_saved,1);assert.equal(r.counts.book_previewed,0);assert.equal(r.returned,1);assert.equal(r.registered,1);
  assert.equal(db.prepare("select count(*) as n from activity where event='book_previewed'").get().n,0);
  removeMetric(sql,one,date);recordMetric(sql,one,"story_saved",date);r=metricSnapshot(sql,date);assert.equal(r.counts.story_saved,0);assert.equal(r.registered,1,"analytics withdrawal does not delete account");
  removeAccount(sql,one,date);recordAccount(sql,one,date,date);assert.equal(metricSnapshot(sql,date).registered,0);db.close();
});
const json=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
function world(){
  const {db,sql}=sqlite(),users=new Map(),sent=[];
  const mem=()=>{const m=new Map();return{get:async k=>m.get(k),put:async(k,v)=>m.set(k,structuredClone(v)),delete:async k=>m.delete(k)}};
  const stub={track:async(i,e)=>recordMetric(sql,i,e,date),forget:async i=>removeMetric(sql,i),account:async(i,c)=>recordAccount(sql,i,c),remove:async i=>removeAccount(sql,i),snapshot:async()=>metricSnapshot(sql,date)};
  const env={ADMIN_EMAIL:"owner@example.com",MAIL_DOMAIN:"example.com",EMAIL:{send:async m=>sent.push(m)},METRICS:{idFromName:n=>n,get:()=>stub},ACCOUNTS:{idFromName:n=>n,get:n=>{if(!users.has(n)){const st=mem();users.set(n,{start:e=>startOtp(st,e),verify:(e,c,m,cc)=>verifyOtp(st,e,c,m,Date.now(),cc),session:t=>checkSession(st,t),logout:t=>endSession(st,t),remove:()=>wipeAccount(st)})}return users.get(n)}}};
  const call=(path,body,method="POST",cookie="",origin="https://example.test")=>{
    const u=new URL("https://example.test"+path),req=new Request(u,{method,headers:{"content-type":"application/json",cookie,origin},body:method==="GET"?undefined:JSON.stringify(body)});
    return (path.startsWith("/api/auth")||path==="/api/me"||path==="/api/account/delete"?auth:metrics)(req,env,u,"test",async()=>true,json);
  };
  const sign=async email=>{
    assert.equal((await call("/api/auth/start",{email,mode:"continue"})).status,200);
    const code=sent.at(-1).text.match(/\d{6}/)[0];
    const res=await call("/api/auth/verify",{email,code,mode:"continue"});assert.equal(res.status,200);
    return {cookie:res.headers.get("set-cookie").split(";")[0],user:(await res.json()).user};
  };
  return {db,env,call,sign};
}
test("dashboard requires exact verified owner, registry excludes owner and removes deleted account",async()=>{
  const w=world();assert.equal((await w.call("/api/admin/metrics",null,"GET")).status,401);
  const member=await w.sign("member@example.com");assert.equal(member.user.owner,false);
  assert.equal((await w.call("/api/admin/metrics",null,"GET",member.cookie)).status,403);
  const owner=await w.sign("OWNER@example.com");assert.equal(owner.user.owner,true);
  let r=await w.call("/api/admin/metrics",null,"GET",owner.cookie);assert.equal(r.status,200);assert.equal((await r.json()).registered,1);
  assert.equal((await w.call("/api/me",null,"GET",member.cookie)).status,200);
  assert.equal((await w.call("/api/account/delete",{},"POST",member.cookie)).status,200);
  assert.equal((await (await w.call("/api/admin/metrics",null,"GET",owner.cookie)).json()).registered,0);
  delete w.env.ADMIN_EMAIL;assert.equal((await w.call("/api/admin/metrics",null,"GET",owner.cookie)).status,403);w.db.close();
});
test("event endpoint is bounded, same-origin, consent-versioned and supports withdrawal",async()=>{
  const w=world(),payload={id:one,event:"story_saved",version:1};
  assert.equal((await w.call("/api/metrics",payload,"POST","","https://wrong.test")).status,403);
  assert.equal((await w.call("/api/metrics",{...payload,story:"private text"})).status,400);
  assert.equal((await w.call("/api/metrics",{...payload,event:"x".repeat(1000)})).status,400);
  assert.equal((await w.call("/api/metrics",payload)).status,200);
  assert.equal((await w.call("/api/metrics",payload)).status,200);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM activity").get().n,1);
  assert.equal((await w.call("/api/metrics",{id:one,version:1},"DELETE")).status,200);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM activity").get().n,0);w.db.close();
});
test("guest measurement sends nothing before positive consent, omits credentials and stops/deletes on withdrawal",async()=>{
  const a=app();try{
    await a.ready;const {w}=a,calls=[];
    w.fetch=async(url,opts)=>{if(url==="/api/me")return{ok:false,status:401};calls.push({url,opts});return{ok:true}};
    await w.eval("refreshAccount()");assert.equal(w.eval("metricsIdentityReady"),true);
    w.eval('measure("story_saved")');await w.eval("usageQueue");assert.equal(calls.length,0);
    assert.ok(w.document.querySelector("#go"),"guest start works despite no consent");
    w.eval('setUsageConsent(true); measure("story_saved")');await w.eval("usageQueue");
    assert.deepEqual(calls.map(c=>JSON.parse(c.opts.body).event),["app_open","story_saved"]);
    const id=JSON.parse(calls[0].opts.body).id;
    for(const c of calls){assert.equal(c.url,"/api/metrics");assert.equal(c.opts.credentials,"omit");assert.equal(c.opts.referrerPolicy,"no-referrer");assert.deepEqual(Object.keys(JSON.parse(c.opts.body)).sort(),["event","id","version"]);}
    w.eval('setUsageConsent(false); measure("book_previewed")');await w.eval("usageQueue");
    assert.equal(calls.length,3);assert.equal(calls[2].opts.method,"DELETE");assert.equal(JSON.parse(calls[2].opts.body).id,id);
    assert.equal(w.localStorage.getItem("tma-usage-id-v1"),null);
    assert.equal(w.eval("usageAllowed()"),false);
  }finally{await a.close();}
});

test("a session-store outage cannot falsely report deletion or clear the cookie",async()=>{
  const w=world();
  const member=await w.sign("member@example.com");
  const get=w.env.ACCOUNTS.get;
  w.env.ACCOUNTS.get=()=>({session:async()=>{throw Error("temporary storage outage");}});
  for(const path of ["/api/account/delete","/api/auth/logout"]){
    const failed=await w.call(path,{},"POST",member.cookie);
    assert.equal(failed.status,503);
    assert.equal(failed.headers.get("set-cookie"),null,"retain cookie for retry");
  }
  assert.equal((await w.call("/api/me",null,"GET",member.cookie)).status,503);
  assert.equal((await w.call("/api/admin/metrics",null,"GET",member.cookie)).status,503);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM accounts").get().n,1);
  w.env.ACCOUNTS.get=get;
  assert.equal((await w.call("/api/account/delete",{},"POST","")).status,401);
  const ok=await w.call("/api/account/delete",{},"POST",member.cookie);
  assert.equal(ok.status,200);
  assert.match(ok.headers.get("set-cookie"),/Max-Age=0/);
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM accounts").get().n,0);
  w.db.close();
});
