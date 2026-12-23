"use strict";
// Family tab
/* ---------- Family: the people, the family's background, the words to spell right, your stories' safety, text size ---------- */
function renderFamily(box) {
  box.replaceChildren($(`<h1 class="title">Family</h1>`));

  const sec = (title) => { const s = $(`<section class="fam"><h2 class="sec">${title}</h2></section>`); box.append(s); return s; };
  const field = (parent, label, value, o) => {
    const l = $(`<label class="field"><span class="lbl">${label}</span><input class="inp sm" type="text" maxlength="${o.max || 60}" autocomplete="off" value="${esc(value)}" placeholder="${esc(o.ph || "")}"></label>`);
    parent.append(l); const i = l.querySelector("input"); i.oninput = () => { o.on(i.value.trim(), i); save(); paintHead(); }; return i;
  };
  const chipGroup = (parent, label, items, isOn, toggle, min = 0) => {
    const w = $(`<div class="field"><span class="lbl">${label}</span><div class="chips" role="group" aria-label="${label}"></div></div>`); parent.append(w);
    items.forEach(([id, t]) => { const b = $(`<button class="chip" type="button" aria-pressed="${isOn(id)}">${esc(t)}</button>`);
      b.onclick = () => { if (isOn(id) && min && items.filter(([k]) => isOn(k)).length <= min) return; toggle(id); w.querySelectorAll(".chip").forEach((c, i) => c.setAttribute("aria-pressed", isOn(items[i][0]))); save(); }; w.querySelector(".chips").append(b); });
  };

  if (account) { // only shown to someone already signed in, so they can sign out or delete it
    const acct = $(`<section class="fam acctbar"><p class="para">Signed in as <b>${esc(account.email)}</b>.</p></section>`); box.append(acct);
    const note = $(`<p class="err" role="status"></p>`);
    const out = $(`<button class="btn" type="button" style="margin-top:12px">Sign out</button>`); out.onclick = async () => { if (await signOut(false)) toLanding(); else note.textContent = "Couldn't reach the server, so you're still signed in. Try again when you're online."; };
    const dl = $(`<button class="btn danger" type="button" style="margin-top:8px">Delete my account</button>`); dl.onclick = async () => { if (confirm("Delete your account? We remove your email from our records. Your family and stories stay on this phone.")) { if (await signOut(true)) toLanding(); else note.textContent = "Couldn't reach the server. Try again when you're online."; } };
    const manage = $("<details><summary>Manage account</summary></details>");
    manage.append(dl);
    acct.append(out, $("<p>Signing out keeps stories accessible on this device.</p>"), note, manage);
  } else {
    const guest = $('<section class="local-access"><p>Using this device without an account</p><button class="btn" type="button">Back to start</button></section>');
    guest.querySelector("button").onclick = toLanding;
    box.append(guest);
  }

  installControl(box);
  const nudge = backupNudge(box); if (nudge) box.append(nudge);
  const look = sec("How it looks"); // near the top, where someone who needs it will find it
  chipGroup(look, "Look", LOOKS.map(([k, n]) => [k, n]), (id) => lookNow() === id, (id) => { setLook(id); drawSw(); });
  const swf = $(`<div class="field"><span class="lbl">Colour</span><div class="swatches sm" role="group" aria-label="Colour"></div></div>`), sws = swf.querySelector(".swatches");
  const drawSw = () => sws.replaceChildren(...[...COLORS, [PLAIN_INK, "Ink"]].map(([v, l]) => { const b = $(`<button class="sw" type="button" aria-label="${l}" title="${l}" style="background:${v}" aria-pressed="${String(S.color).toLowerCase() === v.toLowerCase()}"></button>`);
    b.onclick = () => { S.color = v; save(); applyColor(); drawSw(); look.querySelectorAll('[aria-label="Look"] .chip').forEach((c, i) => c.setAttribute("aria-pressed", lookNow() === LOOKS[i][0])); }; return b; }));
  drawSw(); look.append(swf);
  chipGroup(look, "Picture style", PIC_STYLES, (id) => (S.artStyle || "painted") === id, (id) => { S.artStyle = id; }); // for new pictures; one style keeps the book looking like one set
  chipGroup(look, "Text size", TEXT_SIZES.map(([k, n]) => [k, n]), (id) => getTextSize() === id, (id) => { lsSet("sitting-text", id); applyTextSize(id); });

  const people = sec("People");
  field(people, "Your name", S.me.name, { max: 30, ph: "What do they call you?", on: (v) => { S.me.name = v; reseat(); lsSet("sitting-name", v); } });
  peopleEditor(people, { born: true });

  const fam = sec("The family");
  field(fam, "Family name", S.name, { max: 40, ph: "e.g. " + pick(SUR), on: (v) => { S.name = v; } });
  field(fam, "Where the family comes from", S.town, { ph: "Town or city", on: (v) => { S.town = v; } });
  field(fam, "A saying your family lives by", S.saying, { max: 90, ph: "The one your mum always says", on: (v) => { S.saying = v; } });
  chipGroup(fam, "Topics to ask about", CHAPTERS.map((c) => [c.id, c.label]), (id) => S.chapters.includes(id), (id) => { S.chapters = S.chapters.includes(id) ? S.chapters.filter((x) => x !== id) : [...S.chapters, id]; }, 1);

  const words = sec("Hearing them right");
  const hint = $(`<label class="field"><span class="lbl">Names and places to spell right</span><input class="inp sm" id="hints" type="text" maxlength="300" autocomplete="off" value="${esc(S.hints || "")}" placeholder="Names, nicknames, foods, places and dialects"></label>`);
  // The words learned so far, one chip each, so a wrong one is one tap to drop; the box underneath stays the whole list.
  const hintList = () => String(S.hints || "").split(",").map((x) => x.trim()).filter(Boolean);
  const chips = $(`<ul class="words" aria-label="Words it hears right"></ul>`), hin = hint.querySelector("input");
  const drawWords = () => chips.replaceChildren(...hintList().map((x, i) => { const li = $(`<li>${esc(x)}<button type="button" aria-label="Remove ${esc(x)}">×</button></li>`);
    li.querySelector("button").onclick = () => { S.hints = hintList().filter((_, k) => k !== i).join(", "); hin.value = S.hints; save(); drawWords(); }; return li; }));
  hin.oninput = (e) => { S.hints = e.target.value; save(); drawWords(); };
  drawWords();
  const lang = $(`<label class="field"><span class="lbl">Language in the recordings</span><select class="inp sm" id="lang"></select></label>`);
  TX_LANGS.forEach(([v, l]) => lang.querySelector("select").append(new Option(l, v, false, S.lang === v)));
  lang.querySelector("select").onchange = (e) => { S.lang = e.target.value; save(); };
  words.append(hint, chips, lang);
  const at = $(`<div class="rule"><div class="t"><b>Turn each recording into text as it's saved</b></div><button class="tg" type="button" role="switch" aria-label="Turn each recording into text as it's saved" aria-checked="${!!(S.autoTx && S.consent.transcribe)}"><i></i></button></div>`);
  at.querySelector(".tg").onclick = async (e) => { const sw = e.currentTarget; if (!S.autoTx || !S.consent.transcribe) { if (!S.consent.transcribe && !(await askTxConsent())) return; S.autoTx = true; } else S.autoTx = false; save(); sw.setAttribute("aria-checked", !!(S.autoTx && S.consent.transcribe)); };
  const lr = $(`<div class="rule"><div class="t"><b>Suggest questions from their stories</b><span>Lists the people, places and years in each story to pick what to ask next. Only text is sent.</span></div><button class="tg" type="button" role="switch" aria-label="Suggest questions from their stories" aria-checked="${loreOn()}"><i></i></button></div>`);
  lr.querySelector(".tg").onclick = async (e) => { const sw = e.currentTarget; if (loreOn()) withdrawConsent("lore"); else if (!(await askLoreConsent())) return; save(); sw.setAttribute("aria-checked", loreOn()); };
  const more = $(`<details class="fold"><summary>More settings</summary></details>`); more.append(at, lr); words.append(more);
  if (S.consent.transcribe) { const wd = $(`<button class="btn" type="button" style="margin-top:12px">Stop sending audio to be written up</button>`);
    wd.onclick = () => { withdrawConsent("transcribe"); withdrawConsent("write"); S.autoTx = false; save(); renderFamily(box); }; more.append(wd); }

  const data = sec("Your stories");
  data.append($(`<ul class="facts"><li><span>On this phone</span><b>${storyItems().length} ${storyItems().length === 1 ? "story" : "stories"} · ${clips.length} ${clips.length === 1 ? "recording" : "recordings"} · ${fmtDur(clipTotal())}</b></li></ul>`));
  backupControls(data);
  const pv = $(`<button class="btn" type="button" style="margin-top:8px">Read the privacy notice</button>`); pv.onclick = privacySheet;
  const del = $(`<button class="btn danger" type="button" style="margin-top:8px">Delete everything</button>`);
  del.onclick = () => { if (confirm("Delete everything? This removes your family, stories and recordings from this phone. It can't be undone.")) wipeAll(); };
  data.append(pv, $(`<br>`), del);

  const about = sec("About");
  const about_p = $(`<p class="para">Tell Me Again by Settley Studio</p>`); about.append(about_p);
  const fb = $(`<button class="btn" type="button" style="margin-top:8px">Tell us what's wrong</button>`);
  fb.onclick = sendFeedback; about.append(fb);
  if (window.caches) caches.keys().then((k) => { const v = (k.find((x) => /^sitting-v\d+$/.test(x)) || "").replace("sitting-", ""); if (v && about_p.isConnected) about_p.textContent += ` · ${v}`; }).catch(() => {});
}

// Testers: a recording lives only on this phone, so say so once there is something worth losing.
const BACKUP_NUDGE_DAYS = 14;
function backupNudge(box) {
  let last = 0; try { last = Number(localStorage.getItem("sitting-lastbackup")) || 0; } catch {}
  let snoozed = 0; try { snoozed = Number(localStorage.getItem("sitting-nudge-snooze")) || 0; } catch {}
  const now = Date.now();
  if (!clips.length || now - last < BACKUP_NUDGE_DAYS * 864e5 || now < snoozed) return null;
  const el = $(`<div class="acctbar nudge"><span>${last ? "It's been a while since your last backup." : "Your stories are on this phone."} Save a copy to keep them safe.</span><button class="btn" type="button">Back up</button></div>`);
  el.querySelector("button").onclick = () => { const sec = [...box.querySelectorAll("button.btn")].find((x) => x.textContent === "Download full backup"); const acc = sec && sec.closest("details"); if (acc) acc.open = true; (sec || el).scrollIntoView({ behavior: "smooth", block: "center" }); };
  const later = $(`<button class="btn" type="button" aria-label="Remind me in a week">Later</button>`);
  later.onclick = () => { try { localStorage.setItem("sitting-nudge-snooze", String(now + 7 * 864e5)); } catch {} el.remove(); };
  el.append(later);
  return el;
}

// Opens the person's own mail app with the device details filled in. Nothing is sent by us, and no name or email is included.
async function feedbackBody() {
  let v = ""; try { v = ((await caches.keys()).find((x) => /^sitting-v\d+$/.test(x)) || "").replace("sitting-", ""); } catch {}
  const standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  return `What happened:\n\n\n\nWhat you expected:\n\n\n\n---\nApp version: ${v || "unknown"}\nInstalled to home screen: ${standalone ? "yes" : "no"}\nScreen: ${innerWidth}x${innerHeight}\nDevice: ${navigator.userAgent}\n`;
}
async function sendFeedback() {
  const body = await feedbackBody();
  location.href = "mailto:temisan@settley.co?subject=" + encodeURIComponent("Tell Me Again: something's wrong") + "&body=" + encodeURIComponent(body);
}


// The browser owns installation. Keep its prompt only until it is used.
let installEvent = null;
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installEvent = event;
});
window.addEventListener("appinstalled", () => {
  installEvent = null;
  document.querySelector(".install-app")?.remove();
});
function installControl(box) {
  if (navigator.standalone || window.matchMedia?.("(display-mode: standalone)").matches) return;
  const button = $('<button type="button" class="btn install-app">Install Tell Me Again</button>');
  box.append(button);
  button.onclick = async () => {
    if (installEvent) {
      const event = installEvent;
      installEvent = null;
      try { await event.prompt(); await event.userChoice; return; }
      catch { /* The browser may have withdrawn the prompt. */ }
    }
    const guide = $('<div><h2>Add to Home Screen</h2><h3>iPhone or iPad</h3><p class="para">Open tellagain.app in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App if shown, then tap Add.</p><h3>Android or desktop</h3><p class="para">Open the browser menu and choose Install app or Add to Home screen.</p><p class="para">Stories stay in the browser where you recorded them. Save a backup before switching to the installed app.</p></div>');
    guide.append(closeBtn(sheet("Add to Home Screen",guide)));
  };
}
