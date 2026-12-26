"use strict";
// Landing, sign in, onboarding steps, people list
/* ---------- onboarding ---------- */
const FAQ = `<div class="faq">
      <details><summary>Who needs the app?</summary><p>Just the person holding the phone. Press record and talk, or hand it across the table.</p></details>
      <details><summary>Where do the recordings go?</summary><p>They stay on your phone. When you say yes, the audio is turned into words and written up as a story; nothing is kept on a server. Download a copy any time.</p></details>
      <details><summary>What languages work?</summary><p>Record in any language. Text comes in English, French, Portuguese, Arabic, Yoruba, Hausa and Swahili.</p></details>
      <details><summary>What can we make?</summary><p>A family magazine of their stories, with paintings of the moments they describe and your own photos, to print or save as a PDF. Every recording and story downloads too.</p></details>
    </div>`;
function welcome() {
  const el = $(`<section class="welcome">
    <header class="wtop"><div class="mark"><img src="art/icons/mark.svg" alt="" width="34" height="34">Tell me again</div><div class="acts">${account ? `<span class="signin signed" title="Signed in">${esc(account.email)}</span><button class="signin" type="button" id="so">Sign out</button>` : `<button class="signin" type="button" id="si">Sign in</button>`}</div></header>
    <div class="landing-hero">
      <div class="hero2">
        <h1>Keep the stories only <mark>your family</mark> can tell.</h1>
        <p class="sub">One good question at a time, for your parents, your brothers and sisters, or yourself. The answers become a book the whole family keeps.</p>
        <div class="row"><button class="cta" id="go" type="button">Start your family</button><a class="textlink" href="#h-sample">See the pages ↓</a></div>
        <p class="fine">Free to start.</p>
      </div>
      <div class="hero-mag" id="product-example">${samplePages("hero")}</div>
    </div>
    ${landingBody(FAQ)}
    <footer class="foot"><span>Made by Settley Studio</span><button type="button" id="restore-welcome">Restore backup</button><button type="button" id="pvl">Privacy</button><a href="mailto:${PRIVACY_MAIL}">Contact</a></footer>
  </section>`);
  host.append(el); wireLanding(el);
  const usage=usageInvite(); if(usage) el.querySelector(".landing-hero").after(usage);
  el.querySelector("#restore-welcome").onclick = () => { const b = $(`<div><h2>Restore backup</h2></div>`); backupControls(b, false); const close = sheet("Restore backup", b); b.append(closeBtn(close)); };
  el.querySelector("#pvl").onclick = privacySheet;
  const returning = S.step === 7; // someone with a family on this device, shown the landing after signing out
  el.querySelector("#go").onclick = () => returning ? render() : go(FLOW_START); el.querySelector("#go2").onclick = () => returning ? render() : go(FLOW_START);
  if (returning) { el.querySelector("#go").textContent = "Open my family"; el.querySelector("#go2").textContent = "Open my family"; }
  if (el.querySelector("#si")) el.querySelector("#si").onclick = () => authScreen();
  if (account?.owner) { const b=$('<button class="signin" type="button">Dashboard</button>'); b.onclick=()=>ownerDashboard(); el.querySelector(".acts").prepend(b); }
  if (el.querySelector("#so")) el.querySelector("#so").onclick = async () => { if (await signOut(false)) toLanding(); else el.querySelector("#so").textContent = "Offline, try again"; };
}

// The signed-in account, if there is one. Everything else still works without it; the account only holds an email address for now.
let account = null, metricsIdentityReady = false;
async function refreshAccount() { metricsIdentityReady = false; try { const r = await fetch("/api/me"); if (r.ok) { account = (await r.json()).user; metricsIdentityReady = true; } else if (r.status === 401) { account = null; metricsIdentityReady = true; } } catch { /* offline: keep what we knew; do not measure until identity is known */ } return account; }
async function signOut(wipe) { // true only when the server confirmed; otherwise the account stays and the caller says so
  try { const r = await fetch(wipe ? "/api/account/delete" : "/api/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); if (!r.ok) return false; } catch { return false; }
  account = null; metricsIdentityReady = true; return true;
}
// After signing out of the Family tab: back to the landing page. The family stays on the device; "Open my family" returns to it.
function toLanding() { app.className = "app landing"; app.replaceChildren(); host = app; welcome(); window.scrollTo(0, 0); }
// After a good code: say so, then carry on (to the Family tab if there is a family, where the account is shown).
function signedInScreen() {
  app.className = "app"; app.replaceChildren();
  const el = $(`<section class="authwrap"><h1>You're in.</h1><p class="sub">Signed in as <b>${esc(account && account.email || "")}</b>. Your family and recordings stay on this device. You can sign out or delete the account any time under Family.</p><button class="cta" id="ok" type="button">Continue</button></section>`);
  app.append(el); host = app;
  el.querySelector("#ok").onclick = () => { if (S.step === 0) { go(FLOW_START); return; } /* no family on this device yet: carry on into making one */ render(); if (S.step === 7) { const f = document.querySelector('[data-t="family"]'); if (f) f.click(); } };
  if(account?.owner){const b=$('<button class="btn" type="button">Product dashboard</button>'); b.onclick=()=>ownerDashboard();el.append(b);}
  el.querySelector("#ok").focus();
}
// One email-code entry for returning and new members; accounts are never a recording gate.
function authScreen() {
  app.className = "app"; app.replaceChildren();
  const el = $(`<section class="authwrap">
    <div class="top"><button class="back" id="ab" aria-label="Back" type="button">${ICON.back}</button></div>
    <h1>Continue with email</h1><p class="sub">Optional. Your stories stay on this device.</p>
    <label class="field" id="ef"><span class="lbl">Email</span><input class="inp sm" id="em" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="you@example.com"></label>
    <label class="field" id="cf" hidden><span class="lbl">Code</span><input class="inp" id="cd" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></label>
    <button class="cta" id="go" type="button">Email me a code</button>
    <button class="btn ghost" id="skip" type="button" style="color:var(--muted)">Continue without an account</button>
    <p class="msg" id="mg" role="status"></p>
    <p class="legal">Read the <button type="button" id="pv">privacy notice</button>.</p></section>`);
  app.append(el); host = app;
  const $e = (i) => el.querySelector(i), msg = (t, bad) => { $e("#mg").textContent = t; $e("#mg").className = "msg" + (bad ? " bad" : ""); };
  let step = "email";
  const paint = () => {
    $e("#cf").hidden = step === "email"; $e("#go").textContent = step === "email" ? "Email me a code" : "Check the code";
  };
  $e("#ab").onclick = () => render(); $e("#skip").onclick = () => (S.step > 0 ? render() : go(FLOW_START)); $e("#pv").onclick = privacySheet;
  $e("#go").onclick = async () => {
    const email = $e("#em").value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return msg("That email doesn't look right.", true);
    const b = $e("#go"); b.disabled = true; msg("");
    try {
      const r = await fetch(step === "email" ? "/api/auth/start" : "/api/auth/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, code: $e("#cd").value.trim(), mode: "continue" }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) msg(j.error || "Something went wrong. Try again.", true);
      else if (step === "email") { step = "code"; paint(); msg("Code sent."); $e("#cd").focus(); }
      else { account = j.user || null; metricsIdentityReady = true; measure("account_verified"); signedInScreen(); }
    } catch { msg("We couldn't reach the server. Check your connection.", true); }
    b.disabled = false;
  };
  paint(); $e("#em").focus({ preventScroll: true });
}

// The first question: is this for your own stories, or for someone else's? It sets the words, the questions and the text size.
const WHOSE = [["self", "Mine", "I'll answer the questions myself"], ["family", "Someone else's", "I'll ask a parent, a grandparent, a brother or a sister"]];
function whoseStep() {
  const el = screen(8, "Whose stories are we keeping?", "", `<div class="picks"></div>`), box = el.querySelector(".picks"), n = el.querySelector("#n");
  WHOSE.forEach(([id, t, d]) => {
    const b = $(`<button class="pick" type="button" data-w="${id}"><span><b>${t}</b><span class="d">${d}</span></span></button>`);
    b.setAttribute("aria-pressed", S.mode === id);
    b.onclick = () => { S.mode = id; save(); applyTextSize(); go(flowNext(8)); };
    box.append(b);
  });
  n.disabled = !S.mode;
}
// When it's your own stories, you are one of the people: kept in step with your name.
function syncSelf() { if (S.mode !== "self" || !S.me.name) return; const p = ensureSelf(); if (p.n !== S.me.name && !S.people.some((x) => x !== p && x.n.toLowerCase() === S.me.name.toLowerCase())) { p.n = S.me.name; save(); } }
function nameStep() {
  const self = S.mode === "self";
  const famF = `<label class="field"><span class="lbl">Family name</span>
      <input class="inp${self ? " sm" : ""}" id="name" type="text" maxlength="40" autocomplete="off" enterkeyhint="next" value="${esc(S.name)}" placeholder="e.g. ${pick(SUR)}"></label>`;
  const meF = `<label class="field"><span class="lbl">Your name</span>
      <input class="inp${self ? "" : " sm"}" id="myname" type="text" maxlength="30" autocomplete="off" enterkeyhint="next" value="${esc(S.me.name)}"></label>`;
  // Your own stories: everything on one screen, then straight to your first question.
  const aboutF = self ? `<label class="field"><span class="lbl">The year you were born</span><input class="inp sm" id="myborn" type="text" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc((selfPerson() || {}).born || "")}" placeholder="e.g. 1964"></label>
    <label class="field"><span class="lbl">Where the family comes from</span><input class="inp sm" id="town" type="text" maxlength="60" autocomplete="off" enterkeyhint="done" value="${esc(S.town)}" placeholder="e.g. ${pick(PLACE)}"></label>` : "";
  const el = screen(1, self ? "What's your name?" : "What's your family called?", "", self ? meF + famF + aboutF : famF + meF, self ? "Done" : "Continue");
  const sync = () => {
    S.name = el.querySelector("#name").value.trim(); S.me.name = el.querySelector("#myname").value.trim(); if (S.me.name) lsSet("sitting-name", S.me.name);
    if (self) { const by = el.querySelector("#myborn"); by.value = by.value.replace(/\D/g, "").slice(0, 4); S.town = el.querySelector("#town").value.trim(); if (S.me.name) { syncSelf(); ensureSelf().born = by.value; } }
    reseat(); save(); el.querySelector("#n").disabled = !famName(S.name) || (self && !S.me.name);
  };
  el.querySelectorAll("input").forEach((i) => i.oninput = sync); sync(); enterNext(el, () => go(flowNext(1)));
}

function colorStep() {
  const el = screen(2, "Pick your colour", "", `
    <div class="preview"><div class="tile xl">${esc(initial(famName(S.name) || "?"))}</div>
      <div style="min-width:0"><div class="nm">${esc(famName(S.name) || "Your family")}</div><div class="sg">${esc(S.saying)}</div></div></div>
    <div class="swatches" role="group" aria-label="Family colour"></div>`);
  const box = el.querySelector(".swatches");
  COLORS.forEach(([v, l]) => {
    const b = $(`<button class="sw" type="button" aria-label="${l}" title="${l}" style="background:${v}"></button>`);
    b.setAttribute("aria-pressed", S.color === v);
    b.onclick = () => { S.color = v; box.querySelectorAll(".sw").forEach((x) => x.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", "true"); applyColor(); save(); };
    box.append(b);
  });
}

function startStep() {
  const el = screen(3, "Where does your story start?", "", `
    <label class="field"><span class="lbl">Town or city your people come from</span>
      <input class="inp sm" id="town" type="text" maxlength="60" autocomplete="off" enterkeyhint="done" value="${esc(S.town)}" placeholder="e.g. ${pick(PLACE)}"></label>
    <div class="field"><span class="lbl" id="hl">Heritage</span>
      <div class="chips" id="hc" role="group" aria-labelledby="hl"></div></div>
    <label class="field"><span class="lbl">Not listed? Add your own</span>
      <input class="inp sm" id="own" type="text" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="Type it and press Enter"></label>`);
  heritageUI(el.querySelector("#hc"), el.querySelector("#own"));
  el.querySelector("#town").oninput = (e) => { S.town = e.target.value.trim(); save(); };
}
function heritageUI(box, own) { // chips for any that apply, plus an "add your own" field (used in onboarding and on the Family tab)
  const tail = ["Mixed", "Not sure yet", "Somewhere else"];
  const chip = (v) => { const b = $(`<button class="chip" type="button" aria-pressed="${S.heritage.includes(v)}">${esc(v)}</button>`);
    b.onclick = () => { S.heritage = S.heritage.includes(v) ? S.heritage.filter((x) => x !== v) : [...S.heritage, v]; b.setAttribute("aria-pressed", S.heritage.includes(v)); save(); }; return b; };
  [...new Set([...HERITAGE, ...S.heritage.filter((h) => !HERITAGE.includes(h) && !tail.includes(h)), ...tail])].forEach((v) => box.append(chip(v)));
  own.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return; e.preventDefault(); e.stopPropagation();
    const v = e.target.value.trim(); if (!v || S.heritage.includes(v)) { e.target.value = ""; return; }
    S.heritage.push(v); save(); const c = chip(v); box.append(c); e.target.value = ""; c.scrollIntoView({ block: "nearest" });
  });
}

function makeStep() {
  const el = screen(4, "What do you want to make?", "", `<div class="picks"></div>`);
  const box = el.querySelector(".picks");
  MAKES.forEach(([id, t, d, ic]) => {
    const b = $(`<button class="pick" type="button"><span class="ico">${ic}</span><span><b>${t}</b><span class="d">${d}</span></span></button>`);
    b.setAttribute("aria-pressed", S.makes.includes(id));
    b.onclick = () => { S.makes = S.makes.includes(id) ? S.makes.filter((x) => x !== id) : [...S.makes, id]; b.setAttribute("aria-pressed", S.makes.includes(id)); save(); };
    box.append(b);
  });
}

function topicsStep() {
  const el = screen(5, "What do you want to know about?", "", `<div class="chips" id="ch" role="group" aria-label="Topics"></div>`);
  const box = el.querySelector("#ch"), n = el.querySelector("#n");
  CHAPTERS.forEach((ch) => {
    const b = $(`<button class="chip" type="button" title="${esc(ch.blurb)}">${esc(ch.label)}</button>`);
    b.setAttribute("aria-pressed", S.chapters.includes(ch.id));
    b.onclick = () => { S.chapters = S.chapters.includes(ch.id) ? S.chapters.filter((x) => x !== ch.id) : [...S.chapters, ch.id]; b.setAttribute("aria-pressed", S.chapters.includes(ch.id)); save(); n.disabled = !S.chapters.length; };
    box.append(b);
  });
  n.disabled = !S.chapters.length;
}

function inviteStep() {
  const self = S.mode === "self", family = S.mode === "family";
  const el = screen(6, self ? "Anyone you'd like to ask too?" : family ? "Who are you asking?" : "Whose stories do you want to keep?", "", ``, "Done");
  if (self) { // your own birth year first: it picks the history to ask about
    syncSelf(); const me = ensureSelf();
    const by = $(`<label class="field"><span class="lbl">The year you were born</span><input class="inp sm" id="myborn" type="text" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc(me.born || "")}" placeholder="e.g. 1964"></label>`);
    el.querySelector(".content").append(by); const bi = by.querySelector("input");
    bi.oninput = () => { bi.value = bi.value.replace(/\D/g, "").slice(0, 4); me.born = bi.value; save(); };
  }
  peopleEditor(el.querySelector(".content"), { born: true, skipSelf: self });
  const town = $(`<label class="field" style="margin-top:28px"><span class="lbl">Where the family comes from</span>
    <input class="inp sm" id="town" type="text" maxlength="60" autocomplete="off" enterkeyhint="done" value="${esc(S.town)}" placeholder="e.g. ${pick(PLACE)}"></label>`);
  el.querySelector(".content").append(town); town.querySelector("input").oninput = (e) => { S.town = e.target.value.trim(); save(); };
  const n = el.querySelector("#n"), pending = el.querySelector(".padd input");
  if (family) { // asking someone else: your names go here too, so this is the only screen after the first
    const names = $(`<div><label class="field"><span class="lbl">Your name</span><input class="inp sm" id="myname" type="text" maxlength="30" autocomplete="off" value="${esc(S.me.name)}"></label>
      <label class="field"><span class="lbl">Family name</span><input class="inp sm" id="name" type="text" maxlength="40" autocomplete="off" value="${esc(S.name)}" placeholder="e.g. ${pick(SUR)}"></label></div>`);
    town.before(names);
    const ready = () => { n.disabled = !famName(S.name) || !((S.people || []).length || pending.value.trim()); };
    names.querySelector("#myname").oninput = (e) => { S.me.name = e.target.value.trim(); if (S.me.name) lsSet("sitting-name", S.me.name); reseat(); save(); };
    names.querySelector("#name").oninput = (e) => { S.name = e.target.value.trim(); save(); ready(); };
    pending.addEventListener("input", ready); el.querySelector(".padd .btn").addEventListener("click", ready); ready();
  }
  n.onclick = () => { if (pending && pending.value.trim()) el.querySelector(".padd .btn").click(); reseat(); go(7); }; // a name typed but not added still counts
}

// A plain list of the people you'll record or play with. Birth year is optional and only used for era prompts.
const relSel = (v, label = "Who they are to you") => `<select class="rel" aria-label="${label}"><option value="">Who are they to you?</option>${RELATIONS.map(([k, t]) => `<option value="${k}"${k === v ? " selected" : ""}>${t}</option>`).join("")}</select>`;
function peopleEditor(parent, o = {}) {
  S.people ||= [];
  const wrap = $(`<div class="people"><ul class="plist"></ul><div class="padd"><input class="inp sm" type="text" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="Add a name" aria-label="Add a name"><button class="btn" type="button">Add</button></div></div>`);
  const ul = wrap.querySelector("ul"), inp = wrap.querySelector("input");
  const draw = () => ul.replaceChildren(...S.people.map((p, i) => [p, i]).filter(([p]) => !(o.skipSelf && p.rel === SELF)).map(([p, i]) => {
    const li = $(`<li>${avHTML(p, p.n, 32)}<span class="pn">${esc(p.n)}</span>${relSel(p.rel, `Who ${esc(p.n)} is to you`)}${o.born ? `<input class="by" type="text" inputmode="numeric" maxlength="4" placeholder="Born" aria-label="Year ${esc(p.n)} was born" value="${esc(p.born || "")}">` : ""}<button class="x" type="button" aria-label="Remove ${esc(p.n)}">×</button></li>`);
    avPaint(li); li.querySelector(".rel").onchange = (e) => { if (e.target.value) p.rel = e.target.value; else delete p.rel; save(); };
    const by = li.querySelector(".by"); if (by) by.oninput = () => { by.value = by.value.replace(/\D/g, "").slice(0, 4); p.born = by.value; save(); };
    li.querySelector(".x").onclick = () => { S.people.splice(i, 1); save(); draw(); };
    return li;
  }));
  const add = () => { const n = inp.value.trim(); if (!n) return; if (!S.people.some((p) => p.n.toLowerCase() === n.toLowerCase())) S.people.push({ n, born: "" }); inp.value = ""; save(); draw(); inp.focus(); };
  wrap.querySelector(".btn").onclick = add; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
  draw(); parent.append(wrap); return wrap;
}

