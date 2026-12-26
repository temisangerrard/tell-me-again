"use strict";
// Optional first-party usage measurement. The ID is independent of the account,
// stored outside the family backup, never sent with a cookie or content.
const M_PREF = "tma-usage-choice-v1", M_ID = "tma-usage-id-v1", M_DELETE = "tma-usage-delete-v1";
const usageAllowed = () => lsGet(M_PREF) === "yes";
let usageQueue = Promise.resolve();
function metricCall(method, payload) {
  if (typeof fetch !== "function") return Promise.resolve(false);
  return fetch("/api/metrics", {method, credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store",
    headers:{"content-type":"application/json"}, body:JSON.stringify(payload), keepalive:true}).then(r=>r.ok,()=>false);
}
function usageId() {
  let id=lsGet(M_ID);
  if(!id && typeof crypto.randomUUID==="function") { id=crypto.randomUUID(); lsSet(M_ID,id); }
  return id;
}
function measure(event) {
  if (!usageAllowed() || DEV.has("data") || !metricsIdentityReady || account?.owner) return;
  const id=usageId(); if(!id) return;
  usageQueue=usageQueue.then(()=>usageAllowed() && metricsIdentityReady && !account?.owner && lsGet(M_ID)===id ? metricCall("POST",{id,event,version:1}) : false);
}
function retryUsageDeletion() {
  let pending=[]; try { pending=JSON.parse(lsGet(M_DELETE)||"[]"); } catch {}
  if(!Array.isArray(pending)) return;
  usageQueue=usageQueue.then(async()=>{
    for(const id of pending) if(await metricCall("DELETE",{id,version:1})) {
      let current=[];try { current=JSON.parse(lsGet(M_DELETE)||"[]"); } catch {}
      lsSet(M_DELETE,JSON.stringify(current.filter(x=>x!==id)));
    }
  });
}
function setUsageConsent(allow) {
  if(DEV.has("data"))return;
  lsSet(M_PREF,allow?"yes":"no");
  if(allow){measure("app_open");return;}
  const id=lsGet(M_ID); if(!id)return;
  try { localStorage.removeItem(M_ID); } catch {}
  let pending=[];try {pending=JSON.parse(lsGet(M_DELETE)||"[]");}catch{}
  lsSet(M_DELETE,JSON.stringify([...new Set([...pending,id])]));
  retryUsageDeletion();
}
window.addEventListener("online",()=>{retryUsageDeletion();refreshAccount().then(()=>measure("app_open"));});

function usageSettings() {
  const el=$(`<section class="fam usage-settings"><h2 class="sec">Help improve the app</h2>
    <p class="para">Share visits and story/book actions with a random device ID for 90 days. No names or content.</p>
    <div class="rule"><div class="t"><b>Share usage data</b></div><button class="tg" type="button" role="switch" aria-label="Share usage data" aria-checked="${usageAllowed()}"><i></i></button></div></section>`);
  const sw=el.querySelector("button");sw.onclick=()=>{setUsageConsent(!usageAllowed());sw.setAttribute("aria-checked",usageAllowed());};
  return el;
}
function usageInvite() {
  if(lsGet(M_PREF)) return null;
  const el=$(`<div class="usage-invite"><p>Help improve Tell Me Again. Share visits and story/book actions with a random device ID for 90 days. No names or content.</p><div><button type="button">Allow</button><button type="button">No thanks</button></div></div>`);
  const buttons=el.querySelectorAll("button");
  buttons[0].onclick=()=>{setUsageConsent(true);el.remove();};
  buttons[1].onclick=()=>{setUsageConsent(false);el.remove();};
  return el;
}
function accountNudge() {
  if(account || !clipsLoaded || !storyItems().length) return null;
  const el=$(`<p class="account-nudge"><button type="button" class="lnk">Create an account</button><span>Optional. Stories stay on this device.</span></p>`);
  el.querySelector("button").onclick=()=>authScreen(); return el;
}
async function ownerDashboard(parent) {
  if(!account?.owner)return;
  const body=$(`<div class="owner-metrics"><h2>Product dashboard</h2><p role="status">Loading…</p><div class="owner-results"></div><button class="btn" type="button">Refresh</button></div>`);
  const close=sheet("Product dashboard",body);body.append(closeBtn(close));
  const status=body.querySelector("[role=status]"), results=body.querySelector(".owner-results"), refresh=body.querySelector(".btn");
  const draw=async()=>{
    refresh.disabled=true; status.textContent="Loading…";results.replaceChildren();
    try {
      const r=await fetch("/api/admin/metrics",{cache:"no-store"});if(!r.ok)throw Error();
      const d=await r.json(), c=d.counts||{};
      const row=(label,value)=>`<li><span>${label}</span><b>${Number(value)||0}</b></li>`;
      results.innerHTML=`<p class="owner-total">${Number(d.registered)||0}</p><p>Verified member accounts recorded since this release</p>
        <h3>Last 30 days</h3><p class="hint">${esc(d.since)} to ${esc(d.end)} (UTC). Consenting devices, not people.</p>
        <ul class="facts">${row("Opened the app",c.app_open)}${row("Finished setup",c.setup_completed)}${row("Verified email",c.account_verified)}${row("Saved a story",c.story_saved)}${row("Previewed a book",c.book_previewed)}${row("Requested book download",c.book_downloaded)}${row("Shared a book",c.book_shared)}${row("Requested print / PDF",c.print_requested)}${row("Returned on another day",d.returned)}</ul>`;
      status.textContent="";
    } catch {status.textContent="Dashboard unavailable. Try again when online.";}
    finally{refresh.disabled=false;}
  };
  refresh.onclick=draw;await draw();
}
