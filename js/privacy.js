"use strict";
// Privacy notice, consent, recording permission
const PRIVACY_V = "2026-12-26.1", PRIVACY_MAIL = "temisan@settley.co";
// Consent given before this notice didn't cover sending family background (heritage, home town, birth year, names from lore).
const ROOTS_V = "2026-12-23", rootsOk = () => !!(S.consent && S.consent.write && (S.consent.v || "") >= ROOTS_V);
function grantConsent(k) { S.consent[k] = true; S.consent[k + "At"] = Date.now(); S.consent.v = PRIVACY_V; delete S.consent[k + "Off"]; save(); }
function withdrawConsent(k) { S.consent[k] = false; S.consent[k + "Off"] = Date.now(); save(); }
function privacySheet() {
  const b = $(`<div><h2>Privacy</h2><p class="hint" style="margin-top:6px">Version ${PRIVACY_V}</p>
    <h3 class="ph">Who's responsible</h3><p class="para">Tell Me Again is made by Settley Studio, run by Temisan Agbajoh, which is responsible for any information described here. Write to <a href="mailto:${PRIVACY_MAIL}">${PRIVACY_MAIL}</a> for anything below.</p>
    <h3 class="ph">What we hold</h3><p class="para"><b>On your device:</b> your family details (sent only with recordings you turn into text, as below), recordings and written-out words. We never see these.<br><b>If you make an account:</b> your email address, kept so we can send you a sign-in code. Cloudflare delivers that email for us. We send no marketing. We also keep a random account ID and creation date to count verified accounts. Delete the account under Family and the address and count record are erased. A random deletion marker lasts a day to prevent late requests recreating the count. <b>If you build lore:</b> the written-out words of a story are sent to an AI helper, which lists the people, places, years, foods and sayings in it and suggests questions. Cloudflare runs the helper and says it keeps no content and doesn't train on it. We keep nothing, and the lists live on your device. <b>If you turn a recording into text:</b> that audio is sent to Cloudflare's speech-to-text service and the words come back. Then the questions and the words go to a writing model on Cloudflare, which writes them up as one story. If you ask for a memoir, the answers you approve go to the same writing model together and come back as chapters. If you ask for a follow-up question, the answer so far is turned into text the same way and the writing model suggests what to ask next; you decide whether to ask it. To spell names and places right, the family's names and the places in their stories go with the audio and the words, and with the story go the family's heritage, where they come from and the storyteller's birth year. If you ask for pictures, the story's words and that background go to an image model on Cloudflare, which paints them. Cloudflare says it keeps no data from these services, and we keep neither the audio, the words nor the pictures. Films are made on your phone and never sent anywhere.<br><b>Technical data:</b> to stop abuse we briefly count requests per internet address, using a scrambled version of it that is erased after the limit window. Our host, Cloudflare, handles every request and may keep standard server records for security. We do not log the words you send or keep a page-by-page browsing history. The fonts are on our own server, so visiting sends nothing to Google or anyone else.</p>
    <h3 class="ph">Why, and your say</h3><p class="para">Recordings of a person's voice and what they say about health, faith, family and history can be sensitive. So we only send audio anywhere after you say yes, and you can say no and still use everything else. Say yes again or withdraw any time under Family. Only record people who know and are happy about it.</p>
    <h3 class="ph">Your rights</h3><p class="para">You can see and download what the app holds (and lock the backup file with a passphrase), fix any text it wrote, delete everything, and withdraw consent, all under Family, without asking us. You can also ask us by email, and you can complain to your data protection authority.</p>
    <h3 class="ph">Cookies and tracking</h3><p class="para">No advertising cookies or third-party analytics. If you choose Share usage data, we send a random device identifier, a date and simple actions such as opening the app, finishing setup, verifying email, saving a story or previewing, requesting a download or print, or sharing a book to our own Cloudflare service. No names, email, story text, recordings, photos, or links are included or joined to your account. We keep usage events for up to 90 days. Turn this off under Family to stop collection and request deletion of your device’s events; if offline, deletion retries when online. An unlinked deletion marker lasts up to 90 days to prevent delayed events restoring deleted usage. The identifier is stored on your device separately from your family backup. If you sign in, one login cookie keeps you signed in for 30 days; it is only readable by our server and is removed when you sign out. Your settings and family are kept on your device.</p>
    <h3 class="ph">Children</h3><p class="para">Don't record anyone under 16 unless a parent or guardian is happy with it and present.</p></div>`);
  b.append(closeBtn(sheet("Privacy", b)));
}

// Ask once, plainly, before any audio leaves the device.
function askTxConsent() {
  return new Promise((res) => {
    const b = $(`<div><h2>Write up the stories?</h2>
      <p class="para" style="margin-top:10px">To write a story, we send the recording to Cloudflare, the company that runs our servers. It writes down the words, turns them into one story, and paints pictures if you ask.</p>
      <p class="para" style="margin-top:10px">The family's names, heritage, home town and birth years go with it, so names come out right. Neither we nor Cloudflare keep any of it. You can turn this off under Family. <a href="#" id="pv">Privacy</a></p>
      <button class="cta" id="ok" type="button" style="margin-top:20px">Yes, write them up</button>
      <button class="btn" id="no" type="button" style="width:100%;margin-top:8px;background:transparent;color:var(--muted)">Not now</button></div>`);
    let done = false; const close = sheet("Write up the stories?", b);
    b.querySelector("#ok").onclick = () => { done = true; grantConsent("transcribe"); grantConsent("write"); close(); res(true); };
    b.querySelector("#no").onclick = () => { close(); res(false); };
    b.querySelector("#pv").onclick = (e) => { e.preventDefault(); privacySheet(); };
    new MutationObserver((_, ob) => { if (!document.body.contains(b)) { ob.disconnect(); if (!done) res(false); } }).observe(document.body, { childList: true, subtree: true });
  });
}

// One sheet before recording, only when something is still to be agreed: that the people being recorded are old enough
// (remembered per storyteller), and, the first time, whether the story may be written up. Both choices are one tap.
function beforeRecording(who, solo) {
  const needAge = !(S.okAge || []).includes(who), needWrite = !(S.consent.transcribe && rootsOk()) && !S.consent.askedAtRec;
  if (!needAge && !needWrite) return Promise.resolve(true);
  return new Promise((resolve) => {
    const body = $(`<div><h2>Before you record</h2><p class="para" style="margin:12px 0">${solo ? "Your voice will be saved on this phone." : "Ask everyone here first. Their voices will be saved on this phone."}</p>
      ${needAge ? `<label style="display:flex;gap:12px;align-items:flex-start;margin:16px 0"><input type="checkbox" id="brage" style="margin-top:5px"><span>${solo ? "I'm 16 or older." : "Everyone being recorded is 16 or older, or has a parent or guardian here who agrees."}</span></label>` : ""}
      ${needWrite ? `<p class="para" style="margin:12px 0">To write a story or suggest a question, we send the recording to Cloudflare, the company that runs our servers. The family's names, heritage, home town and birth years go with it, so names come out right. Neither we nor Cloudflare keep any of it. <a href="#" id="brpv">Privacy</a></p>` : ""}
      <button class="cta" id="brgo" type="button"${needAge ? " disabled" : ""}>${needWrite ? "Record and write it up" : "Start recording"}</button>
      ${needWrite ? `<button class="btn" id="bronly" type="button" style="width:100%;margin-top:10px"${needAge ? " disabled" : ""}>Record only</button>` : ""}</div>`);
    let settled = false; const close = sheet("Before you record", body);
    const done = (v) => { if (settled) return; settled = true; close(); resolve(v); };
    const ok = (write) => { if (needAge) { (S.okAge ||= []).push(who); } if (needWrite) { S.consent.askedAtRec = true; if (write) { grantConsent("transcribe"); grantConsent("write"); } } save(); done(true); };
    const age = body.querySelector("#brage"); if (age) age.onchange = () => body.querySelectorAll("#brgo, #bronly").forEach((b) => b.disabled = !age.checked);
    body.querySelector("#brgo").onclick = () => ok(true); const only = body.querySelector("#bronly"); if (only) only.onclick = () => ok(false);
    const pv = body.querySelector("#brpv"); if (pv) pv.onclick = (e) => { e.preventDefault(); privacySheet(); };
    const ob = new MutationObserver(() => { if (!body.isConnected) { ob.disconnect(); done(false); } }); ob.observe(document.body, { childList: true, subtree: true });
  });
}

// Recording permission belongs to the person speaking, separately from transcription permission.
function recordingPermission(consequence, solo) {
  return new Promise(resolve => {
    const body = $(`<div><h2>Allow this recording?</h2><p class="para" style="margin:16px 0">${esc(consequence)}</p><label style="display:flex;gap:12px;align-items:flex-start;margin:20px 0"><input type="checkbox" style="margin-top:5px"><span>${solo ? "I'm 16 or older." : "Everyone being recorded is 16 or older, or has a parent or guardian here who agrees."}</span></label><button class="cta" type="button" disabled>Allow recording</button><button class="btn" type="button" style="width:100%;margin-top:12px">Not now</button></div>`);
    let settled = false;
    const close = sheet("Recording permission", body);
    const finish = value => { if (settled) return; settled = true; close(); resolve(value); };
    const allow = body.querySelector(".cta");
    body.querySelector("input").onchange = e => { allow.disabled = !e.target.checked; };
    allow.onclick = () => { if (!allow.disabled) finish(true); };
    body.querySelector(".btn").onclick = () => finish(false);
    const observer = new MutationObserver(() => { if (!body.isConnected) { observer.disconnect(); finish(false); } });
    observer.observe(document.body, { childList: true, subtree: true });
  });
}
window.addEventListener("beforeunload", e => {
  if (live || activeVoiceRecording || restoring) { e.preventDefault(); e.returnValue = ""; }
});

// Wipe everything this app keeps on the device: family details and recordings. Used by "Delete everything".
