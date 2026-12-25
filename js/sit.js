"use strict";
// Sit tab: questions, recording, clips
const ROLES = ["Asker", "Storyteller", "Witness", "Witness"];
const SEAT_CLS = ["s-ask", "s-st", "s-w1", "s-w2"];
function nextQuestion(forName) { // forName: ask for this person's relationship, not the current storyteller's
  if (!forName && typeof pinnedQ !== "undefined" && pinnedQ && !S.asked.includes(pinnedQ.q)) return pinnedQ; // the question "Next up" suggested
  const who = forName || (Array.isArray(sitting) ? sitting[0] : S.elder && S.elder.name), pr = (S.people || []).find((x) => x.n === who);
  const pool = suggestFor(pr && pr.rel).filter((q) => S.chapters.includes(q.c)); // questions written for how this person is related to you
  const n = S.asked.length, maxD = n < 2 ? 1 : n < 4 ? 2 : n < 6 ? 3 : 4; // ease in: warm-up first
  const fresh = pool.filter((q) => !S.asked.includes(q.q) && q.d <= maxD).sort((a, b) => a.d - b.d || !!b.for - !!a.for);
  return fresh[0] || pool.find((q) => !S.asked.includes(q.q)) || null;
}

// Sit down together, then wrap up: a ten-second note on how it went, and two small things that carry the sitting back to the person.
// Closeness prompts: "what I heard" is one line the asker writes and can send back; "tell them" is a nudge to say one thing out loud.
const TELL_THEM = [
  (n) => `Tell ${n} one thing you learned about them today.`,
  (n) => `Tell ${n} which answer you'll remember longest.`,
  (n) => `Tell ${n} what surprised you.`,
  (n) => `Ask ${n} what they enjoyed telling.`
];
function tellPrompt(n, i) { return TELL_THEM[i % TELL_THEM.length](n); }
async function shareHeard(who, text) { // the person's own share sheet or clipboard; nothing goes through us
  const msg = `Something I heard from you, ${who}: ${text}`;
  try { if (navigator.share) { await navigator.share({ text: msg }); return "Shared."; } } catch (e) { if (e && e.name === "AbortError") return ""; }
  try { await navigator.clipboard.writeText(msg); return "Copied. Paste it into a message."; } catch { return "Couldn't copy. Select the text and copy it yourself."; }
}
function wrapUp(after) {
  let r = null; const tags = [], who = S.elder.name || ""; // the chosen storyteller; "Storyteller" in the seats is only a placeholder
  const tell = who ? tellPrompt(who, S.sittings.length) : "";
  const body = $(`<div><h2>How did that sitting go?</h2>
    <div class="thumbs"><button class="thumb" type="button" data-r="up" aria-pressed="false">Good one</button><button class="thumb" type="button" data-r="down" aria-pressed="false">Tough one</button></div>
    <div class="chips" role="group" aria-label="What was it like?"></div>
    ${who ? `<label class="field heard"><span class="lbl">What I heard <small>(optional)</small></span><textarea class="txt" rows="2" maxlength="400" placeholder="One thing that stayed with you from ${esc(who)}" id="hd"></textarea></label>
    <div class="row2 heardrow"><button class="btn" id="hs" type="button" disabled>Send it to ${esc(who)}</button></div><p class="hint" id="hm" role="status"></p>
    <label class="tellme"><input type="checkbox" id="tl"><span>${esc(tell)}</span></label>` : ""}
    <button class="cta" id="sv" type="button" style="margin-top:24px" disabled>Save this sitting</button>
    <button class="btn" id="cl" type="button" style="width:100%;margin-top:8px;background:transparent;color:var(--muted)">Not now</button></div>`);
  const sv = body.querySelector("#sv"), hd = body.querySelector("#hd"), hs = body.querySelector("#hs"), hm = body.querySelector("#hm");
  body.querySelectorAll(".thumb").forEach((b) => b.onclick = () => { r = b.dataset.r; body.querySelectorAll(".thumb").forEach((x) => x.setAttribute("aria-pressed", x === b)); sv.disabled = false; });
  if (hd) { hd.oninput = () => { hs.disabled = !hd.value.trim(); }; hs.onclick = async () => { hm.textContent = await shareHeard(who, hd.value.trim()); }; }
  ["Easy to talk", "Got emotional", "Lots of laughs", "Learned something", "Ran out of time"].forEach((t) => {
    const c = $(`<button class="chip" type="button" aria-pressed="false">${t}</button>`);
    c.onclick = () => { const i = tags.indexOf(t); if (i < 0) tags.push(t); else tags.splice(i, 1); c.setAttribute("aria-pressed", i < 0); };
    body.querySelector(".chips").append(c);
  });
  const close = sheet("Wrap up this sitting", body);
  body.querySelector("#cl").onclick = close;
  sv.onclick = () => {
    const heard = hd ? hd.value.trim().slice(0, 400) : "";
    S.sittings.push({ d: new Date().toISOString(), r, t: [...tags], ...(who ? { p: who } : {}), ...(heard ? { heard } : {}), ...(body.querySelector("#tl") && body.querySelector("#tl").checked ? { told: true } : {}) });
    sitting = null; pinnedQ = null; save(); close(); after();
  };
}
// 3-2-1, then a full-screen run screen: the family colour, a huge timer, one big stop button. Resolves with the overlay or null if cancelled.
// One recording: the audio, then its words (or the way to get them), then Save and Delete.
function clipRow(c, box) {
  const voiced = hasAudio(c);
  const li = $(`<li><div class="cq">${esc(c.q)}</div>${c.who ? `<div class="cwho">${esc(c.who)}</div>` : ""}<div class="cph"></div>${voiced ? `<audio controls preload="metadata" src="${c.url}"></audio>` : ""}${c._unsaved ? `<p class="err save-warning">Not saved to this device. Save the audio or download a backup before leaving.</p>` : ""}<div class="tx"></div>
    <div class="cm"><span>${new Date(c.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}${voiced ? ` · ${fmtDur(c.dur || 0)}` : " · Written"}</span>${voiced ? `<a href="${c.url}" download="tell-me-again-${new Date(c.at).toISOString().slice(0, 10)}.webm">Save audio</a>` : ""}<button class="lnk shr" type="button">Share</button><button class="lnk del" type="button">Delete</button></div><p class="hint shm" role="status"></p></li>`);
  const ph = li.querySelector(".cph"), paintPhoto = () => ph.replaceChildren(photoControls(c, paintPhoto)); paintPhoto();
  li.querySelector(".shr").onclick = async () => { li.querySelector(".shm").textContent = await shareStory(c); };
  const tx = li.querySelector(".tx"); let saveT;
  if (!voiced) c._typing = true; // a written story: its words are the story
  const paint = () => {
    tx.replaceChildren();
    if (!c._unsaved) li.querySelector(".save-warning")?.remove();
    li.querySelector(".del").disabled = txBusy.has(c.id);
    if (txBusy.has(c.id)) { tx.append($(`<p class="txs" role="status">Turning it into text. A short answer takes under half a minute; a long one can take a couple of minutes.</p>`)); tx.setAttribute("aria-busy", "true"); return; }
    tx.removeAttribute("aria-busy");
    if (c.text === undefined) {
      const b = $(`<button class="btn" type="button">Turn into text</button>`); b.onclick = () => run(); tx.append(b);
    } else if (!c.text.trim() && !c._typing) {
      tx.append($(`<p class="txs">We couldn't hear any speech in this one. Try again, or type what they said.</p>`));
      const b = $(`<button class="btn" type="button" style="margin-right:8px">Try again</button>`); b.onclick = () => run();
      const t = $(`<button class="btn" type="button">Type it myself</button>`); t.onclick = () => { c._typing = true; paint(); tx.querySelector("textarea").focus(); };
      tx.append(b, t);
    } else {
      const ta = $(`<textarea class="txt" rows="3" aria-label="What they said. You can edit it."></textarea>`); ta.value = c.text; ta.placeholder = voiced ? "Type what they said" : "Write the story";
      const fit = () => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + 2 + "px"; };
      ta.oninput = () => { c.originalText ??= c.text; c.text = ta.value; c.tx = c._typing ? "typed" : c.tx === "ai" ? "edited" : c.tx; fit(); note.textContent = c.tx === "edited" ? "Edited by you." : "Written by you."; clearTimeout(saveT);
        const persist = () => { clearTimeout(saveT); pendingClipEdits.delete(c.id); return saveClip(c); };
        persist.cancel = () => { clearTimeout(saveT); pendingClipEdits.delete(c.id); };
        pendingClipEdits.set(c.id, persist);
        saveT = setTimeout(() => persist().then(() => li.querySelector(".save-warning")?.remove()).catch(() => { note.textContent = "Changes couldn't be saved. Download a backup before leaving."; }), 500); };
      const note = $(`<p class="txs">${c.tx === "edited" ? "Edited by you." : c.tx === "typed" || c._typing ? "Written by you." : "Written by AI. Check the names and places."}</p>`);
      tx.append(ta, note); requestAnimationFrame(fit);
    }
  };
  const run = async () => {
    if (!S.consent.transcribe && !(await askTxConsent())) return;
    txBusy.add(c.id); paint();
    try { await transcribeClip(c); txBusy.delete(c.id); paint(); }
    catch (e) { txBusy.delete(c.id); paint(); const m = $(`<p class="txs err">${esc(e.message)}</p>`); tx.prepend(m); }
  };
  li.querySelector(".del").onclick = async () => {
    if (txBusy.has(c.id)) return;
    if (!confirm("Delete this story" + (voiced ? " and its recording" : "") + "? This can't be undone.")) return;
    if (pendingClipEdits.has(c.id)) pendingClipEdits.get(c.id).cancel();
    await Promise.allSettled([...clipWrites]);
    try { await idbDo("readwrite", (st) => st.delete(c.id)); } catch { tx.append($(`<p class="err">The recording couldn't be deleted.</p>`)); return; }
    dropUrls(c); clips = clips.filter((x) => x.id !== c.id); pruneStories(); if (storyView && !clips.some((x) => x.sid === storyView)) storyView = null; renderSit(box, "Story deleted.");
  };
  paint(); li._run = run; return li;
}

function renderSitting(box, msg) {
  const solo = !!(selfPerson() && sitting && sitting[0] === selfPerson().n), START = freeSession ? "Start recording" : solo ? "Start talking" : "Start the interview";
  const back = $(`<button class="btn gback" type="button">‹ Stories</button>`);
  back.onclick = () => { if (live) return; sitting = null; pinnedQ = null; renderSit(box); };
  box.replaceChildren(back, $(`<h1 class="title">${freeSession ? (solo ? "Your story" : (S.seats[1] ? `${esc(S.seats[1])}’s story` : "Record a story")) : solo ? "Your story" : S.seats[1] && S.seats[1] !== "Storyteller" ? `Asking ${esc(S.seats[1])}` : "Ask a question"}</h1>`));
  const mode = $(`<button class="btn wide" id="session-mode" type="button">${freeSession ? "Use suggested questions" : "Ask your own question"}</button>`);
  if (!freeSession) box.append(mode);
  // The table: you at the bottom, the storyteller across from you, witnesses either side, the question in the middle.
  const table = $(`<div class="${freeSession ? "open-session" : "table"}" role="group" aria-label="${freeSession ? "Recording setup" : "Who is at the table"}"></div>`);
  const seatEls = [0, 1, 2, 3].map((i) => {
    const who = S.seats[i];
    const el = $(`<div class="seat ${SEAT_CLS[i]} ${who ? "on" : ""}"><div class="av" aria-hidden="true" style="--tint:${tintFor(who || "")}">${who ? esc(initial(who)) : "+"}</div><div class="role">${ROLES[i]}</div><div class="nm"${who ? ` title="${esc(who)}"` : ""}>${who ? esc(who) : "Empty chair"}</div></div>`);
    if (!freeSession && i && (who || i === 1)) table.append(el); return el; // the storyteller and anyone listening; not you, you're holding the phone
  });
  const q = freeSession ? null : nextQuestion(), ch = q && CHAPTERS.find((c) => c.id === q.c), fu = q ? (q.f && q.f.length ? q.f : FOLLOWUPS.slice(0, 3)) : [];
  const w = $(`<div class="whisper">
    ${freeSession ? `<label class="field"><span class="lbl">Question or topic (optional)</span><input class="inp sm" id="free-topic" type="text" maxlength="200" autocomplete="off"></label>` : `${q ? `<small>${esc(ch ? ch.label : "")}</small>` : ""}
    <div class="q">${q ? esc(q.q) : "That's every question we have for these topics. Add more topics under Family."}</div>`}
    ${q && q.tip && !solo ? `<p class="tip">${esc(q.tip)}</p>` : ""}
    ${q && q.photo ? `<p class="photoidea"><b>Photo to have to hand:</b> ${esc(q.photo)}</p>` : ""}
    ${q && q.sensitive ? `<p class="warn">${solo ? "This one can bring up hard memories. Skip it if you'd rather." : "This one can bring up hard memories. Check they're happy to go there, and let them skip it."}</p>` : ""}
    ${q ? `<p class="hint" id="fuh">${solo ? "If you get stuck" : "If they go quiet"}</p><div class="fus" role="group" aria-labelledby="fuh"></div>` : ""}
    <button class="cta" id="rec" type="button">${START}</button>
    <p class="rs" id="rs" role="status"></p>
    <div class="row2${freeSession ? " open-session-actions" : ""}"><button class="btn" id="wr" type="button">Write it instead</button><button class="btn skip" id="skip" type="button"${freeSession ? " hidden" : q ? "" : " disabled"}>Skip this question</button></div></div>`);
  fu.forEach((t) => { const c = $(`<button class="fu" type="button" aria-pressed="false">${esc(t)}</button>`); c.onclick = () => c.setAttribute("aria-pressed", c.getAttribute("aria-pressed") !== "true"); w.querySelector(".fus").append(c); });
  const topic = w.querySelector("#free-topic"); if (topic) { topic.value = freeTopic; topic.oninput = () => { freeTopic = topic.value; }; }
  mode.onclick = () => { if (live || w.querySelector("#rec").disabled) return; freeSession = !freeSession; renderSitting(box); };
  w.querySelector("#skip").onclick = () => { if (q) { S.asked.push(q.q); save(); renderSitting(box); } };
  w.querySelector("#wr").onclick = async () => { if (live) return; const c = await writeStory({ who: S.seats[1] || "Storyteller", q: freeSession ? freeTopic.trim() : q ? q.q : "" }); if (!c || !box.isConnected) return; if (q) S.asked.push(q.q); save(); renderSitting(box, "Story saved on this device."); };
  table.append(w); box.append(table); if (freeSession) box.append(mode);

  const rec = w.querySelector("#rec"), rs = w.querySelector("#rs"), skip = w.querySelector("#skip"), role = seatEls[1].querySelector(".role");
  rs.textContent = msg || "";
  // The ring means "someone is speaking", so it follows the recording.
  const setLive = (on) => { seatEls[1].classList.toggle("speaking", on); role.textContent = on ? "Speaking" : ROLES[1]; rec.textContent = on ? "Stop" : START; skip.disabled = on || !q; };
  if (live) { setLive(true); rs.textContent = "Recording…"; }
  // While a call is live, Record goes through the call (both voices) and the current question is pushed to the other phone.
  rec.onclick = async () => {
    if (live) { live.mr.stop(); return; }
    if (!sitting) { if (!(await chooseSitting())) return; renderSitting(box); box.querySelector("#rec").click(); return; }
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") { rs.textContent = "This browser can't record yet. Try the latest Chrome or Safari."; return; }
    if (restoring) return;
    const isFree = freeSession, first = isFree ? (freeTopic.trim() ? { q: freeTopic.trim() } : null) : q;
    rec.disabled = true;
    const permitted = await beforeRecording(S.seats[1] || "Storyteller", solo);
    if (!permitted || !box.isConnected || box.hidden || restoring) { rec.disabled = false; return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { rec.disabled = false; let state = null; if (e && e.name === "NotAllowedError") { try { state = (await navigator.permissions.query({ name: "microphone" })).state; } catch {} } rs.textContent = micMessage(e, state); return; }
    if (!box.isConnected || box.hidden || restoring) { stream.getTracks().forEach(t => t.stop()); rec.disabled = false; return; }
    rec.disabled = false;
    const who = S.seats[1] || "Storyteller", made = await runInterview(stream, who, first, isFree);
    if (!box.isConnected) return;
    if (made.length && (await afterInterview(box, made))) return;
    renderSitting(box, made.length ? `Saved ${made.length} ${made.length === 1 ? "recording" : "recordings"} on this device. You'll find them under Recorded.` : isFree ? "Recording was too short to save." : "Nothing was kept. Answers under a few seconds are treated as skips.");
    if (S.consent.transcribe && S.autoTx) made.forEach((id) => { const c = clips.find((x) => x.id === id), li = c && [...document.querySelectorAll(".clips li")].find((x) => x.querySelector("audio") && x.querySelector("audio").src === c.url); if (li && li._run) li._run(); });
  };

  if (clips.length) {
    const sec = $(`<section><h2 class="sec">Recorded <span class="cnt">${clips.length} · ${fmtDur(clipTotal())}</span></h2><ul class="clips"></ul></section>`);
    clips.forEach((c) => sec.querySelector(".clips").append(clipRow(c, box)));
    box.append(sec);
  }

  const born = parseInt(S.elder.born, 10); // era anchors: ages ~10–30 are where memory is richest
  if (born > 1900 && born <= new Date().getFullYear()) {
    const hits = ERAS.filter((e) => e.y >= born + 10 && e.y <= born + 30);
    const era = $(`<section><h2 class="sec">What was happening</h2><p class="hint" style="margin:4px 0 0">${esc(S.elder.name)} at 10 to 30</p><ul class="eras2"></ul></section>`);
    if (hits.length) hits.forEach((e) => era.querySelector(".eras2").append($(`<li><b>${e.y}</b><span>${esc(e.t)}</span><em>${e.y - born} years old</em></li>`)));
    else era.querySelector(".eras2").replaceWith($(`<p class="hint">Nothing for those years.</p>`));
    box.append(era);
  }
  const wu = $(`<button class="btn wide" type="button">Finish this sitting</button>`);
  wu.onclick = () => wrapUp(() => renderSit(box, `Sitting saved. ${streak() > 1 ? `${streak()} weeks running.` : "See you next week."}`));
  if (clips.some((c) => c.at >= sitFrom)) box.append(wu); // nothing to finish until something is recorded
  if (autoRec) { autoRec = false; rec.click(); } // "Ask Dad" and "Start answering" go straight to recording
}

