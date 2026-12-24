"use strict";
// An interview becomes one story. Every answer is saved with the question that was asked and the interview it belongs to (sid).
// When the interview ends, the answers are turned into text, then the questions and answers go together to the story writer,
// which writes one piece in the storyteller's own voice. The story lives in S.stories; its photo rides on the first answer.
let storyView = null; // the interview whose story is open on the Sit tab, if any
const storiesOf = () => (S.stories ||= []);
const interviewClips = (sid) => clips.filter((c) => c.sid === sid).sort((a, b) => a.at - b.at);
const storyFor = (sid) => storiesOf().find((s) => s.sid === sid);
const isFreeQ = (q) => !q || q === "Free story";
const writing = new Map(); // sid -> the write-up in progress

// Recordings made before interviews were linked: one speaker's answers less than 20 minutes apart are one interview.
function groupOldClips() {
  let cur = null, last = null;
  clips.filter((c) => hasAudio(c) && !c.sid).sort((a, b) => a.at - b.at).forEach((c) => {
    if (!cur || c.who !== last.who || c.at - (last.at + (last.dur || 0) * 1000) > 20 * 60e3) cur = "old-" + c.id;
    c.sid = cur; last = c; saveClip(c).catch(() => {});
  });
}

// A written-up story whose recordings were all deleted goes too: from the library, the magazine and backups.
function pruneStories() {
  if (!clipsLoaded) return; pruneMemoir();
  const live = new Set(clips.map((c) => c.sid).filter(Boolean)), before = storiesOf().length;
  S.stories = storiesOf().filter((s) => live.has(s.sid)); if (S.stories.length !== before) save();
}
// Everything the family has to read, newest first: interviews (written up or not) and stories typed in.
function storyItems(who) {
  if (clips.some((c) => hasAudio(c) && !c.sid)) groupOldClips();
  const seen = new Map();
  clips.forEach((c) => { if (c.sid && (!who || c.who === who)) { const g = seen.get(c.sid) || []; g.push(c); seen.set(c.sid, g); } });
  const interviews = [...seen].map(([sid, g]) => { g.sort((a, b) => a.at - b.at); const s = storyFor(sid); return { kind: "interview", sid, who: g[0].who, at: g[0].at, title: s && s.title ? s.title : isFreeQ(g[0].q) ? `${g[0].who || "A"} story` : g[0].q, story: s, parts: g, photo: g.find((c) => c.photo) }; });
  const typed = clips.filter((c) => !c.sid && !hasAudio(c) && (!who || c.who === who)).map((c) => ({ kind: "written", id: c.id, who: c.who, at: c.at, title: c.q, clip: c, photo: c.photo ? c : null }));
  return [...interviews, ...typed].sort((a, b) => b.at - a.at);
}

async function canWriteUp() { return (S.consent.transcribe && rootsOk()) || askTxConsent(); } // "write" was asked for with the notice that names the writing step
// Names: the few words speech-to-text gets wrong and only the family knows. Fixed once, they go into the words, the story,
// and the names list every later recording is heard with.
const nameRe = (heard) => new RegExp(`(^|[^\\p{L}\\p{N}])(${heard.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")})(?=[^\\p{L}\\p{N}]|$)`, "giu");
async function applyNameFixes(sid, fixes) {
  const parts = interviewClips(sid);
  for (const c of parts) {
    if (!c.text) continue; let t = c.text;
    for (const f of fixes) t = t.replace(nameRe(f.heard), (_, pre) => pre + f.to);
    if (t !== c.text) { c.originalText ??= c.text; c.text = t; c.tx = "edited"; try { await saveClip(c); } catch {} }
  }
  addHints(fixes);
}
function addHints(fixes) {
  const have = String(S.hints || "").split(",").map((x) => x.trim()).filter(Boolean);
  const add = fixes.map((f) => f.to).filter((x) => !have.some((h) => h.toLowerCase() === x.toLowerCase()));
  if (add.length) { S.hints = [...new Set([...add, ...have])].join(", ").slice(0, 300); save(); }
}
async function findNames(sid) {
  const parts = interviewClips(sid), who = parts[0] && parts[0].who || "", pr = (S.people || []).find((p) => p.n === who);
  const qa = parts.filter((c) => c.text && c.text.trim()).map((c) => ({ q: isFreeQ(c.q) ? "" : c.q, a: c.text.trim() }));
  try {
    const r = await fetch("/api/story", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task: "names", who, rel: pr && pr.rel !== SELF ? pr.rel || "" : "", asker: (S.me && S.me.name) || "", roots: familyRoots(), names: txNames(), qa }) });
    const j = await r.json().catch(() => ({})); return r.ok && Array.isArray(j.names) ? j.names : [];
  } catch { return []; } // no names check offline; the story is still written
}
// The screen: each word as it was heard, a few words around it, and a box with the best guess. Resolves with what changed.
function checkNames(box, items, sid, opts = {}) { // opts: { text, label } when the words come from more than one interview
  return new Promise((res) => {
    const all = opts.text || interviewClips(sid).map((c) => c.text || "").join(" ");
    const around = (h) => { const m = nameRe(h).exec(all); if (!m) return ""; const i = m.index + m[1].length, a = all.slice(Math.max(0, i - 40), i).replace(/^\S*\s/, ""), b = all.slice(i + m[2].length, i + m[2].length + 40).replace(/\s\S*$/, ""); return `…${esc(a)}<b>${esc(m[2])}</b>${esc(b)}…`; };
    const label = { person: "Name", place: "Place", word: "Word" };
    const el = $(`<div class="namecheck"><h2>Check the names</h2><p class="para">Fix any that came out wrong. Your spelling goes into the ${opts.label ? "memoir" : "story"} and every recording after.</p><ul></ul><button class="cta" type="button">${opts.label || "Write the story"}</button></div>`);
    items.forEach((x, i) => el.querySelector("ul").append($(`<li><label for="nc${i}"><span class="k">${label[x.kind] || "Word"}</span><span class="ctx">${around(x.heard)}</span></label><input class="inp sm" id="nc${i}" type="text" maxlength="60" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(x.guess || x.heard)}"></li>`)));
    el.querySelector(".cta").onclick = () => res(items.map((x, i) => ({ heard: x.heard, to: el.querySelector(`#nc${i}`).value.trim().replace(/\s+/g, " ") })).filter((f) => f.to && f.to !== f.heard));
    box.replaceChildren(el); const first = el.querySelector("input"); if (first) first.focus({ preventScroll: true });
  });
}
function writeUp(sid, onStep = () => {}, check = null) {
  if (writing.has(sid)) return writing.get(sid);
  const run = (async () => {
    const parts = interviewClips(sid); if (!parts.length) throw new Error("This interview has no recordings.");
    const who = parts[0].who || "", todo = parts.filter((c) => hasAudio(c) && c.text === undefined);
    for (const [i, c] of todo.entries()) {
      onStep(todo.length > 1 ? `Listening to answer ${i + 1} of ${todo.length}` : "Listening to the answer");
      if (txBusy.has(c.id)) continue; txBusy.add(c.id);
      try { await transcribeClip(c); } finally { txBusy.delete(c.id); }
    }
    if (!parts.some((c) => c.text && c.text.trim())) throw new Error("We couldn't hear any speech in this interview. Record a little more and try again.");
    if (check) { onStep("Looking for names"); const found = await findNames(sid); if (found.length) { const fixes = await check(found); if (fixes.length) await applyNameFixes(sid, fixes); } }
    const qa = parts.filter((c) => c.text && c.text.trim()).map((c) => ({ q: isFreeQ(c.q) ? "" : c.q, a: c.text.trim() }));
    onStep(`Writing ${who ? who + "'s" : "the"} story`);
    const pr = (S.people || []).find((p) => p.n === who);
    let r; try { r = await fetch("/api/story", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ who, rel: pr && pr.rel !== SELF ? pr.rel || "" : "", asker: pr && pr.rel === SELF ? "" : (S.me && S.me.name) || "", roots: familyRoots(), names: txNames(), qa }) }); }
    catch { throw new Error("You're offline. The recordings are safe; write up the story when you're back online."); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Couldn't write the story. Please try again.");
    if (!j.story) throw new Error("There wasn't enough said to make a story. Record a little more and try again.");
    let s = storyFor(sid); if (!s) { s = { id: sid, sid, who, at: parts[0].at }; storiesOf().unshift(s); }
    Object.assign(s, { title: j.title || (isFreeQ(parts[0].q) ? "" : parts[0].q), text: j.story, quote: j.quote || "", made: Date.now(), state: "ai" }); save();
    captureMilestone("story created");
    return s;
  })();
  writing.set(sid, run); run.finally(() => writing.delete(sid)).catch(() => {});
  return run;
}

// The story screen, picture first: the painting or photo across the top, the title, who told it and when, the voice, then the words.
// Share, film, photo and writing it again sit behind the ··· button; the interview it came from is folded underneath.
function renderStory(box, sid, msg) {
  const parts = interviewClips(sid), s = storyFor(sid);
  if (!parts.length && !clipsLoaded) { box.replaceChildren($(`<p class="hint" role="status">Opening the story</p>`)); return true; } // main.js redraws once loaded
  if (!parts.length) { storyView = null; return renderSitHome(box, msg); }
  const who = parts[0].who || "", first = parts[0];
  const when = new Date(first.at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  const bar = $(`<div class="stbar"><button class="stclose" type="button" aria-label="Back to Stories">${ICON.back}</button></div>`);
  bar.firstChild.onclick = () => { storyView = null; renderSit(box); window.scrollTo(0, 0); };
  box.replaceChildren(bar);
  const pic = (artOf(sid)[0] || {}).url || first._photoUrl || "";
  if (pic) box.append($(`<figure class="sthero"><img src="${pic}" alt=""></figure>`));
  if (msg) box.append($(`<p class="hint" role="status">${esc(msg)}</p>`));
  const body = $(`<div class="stbody"></div>`); box.append(body);
  const start = async () => {
    if (!(await canWriteUp())) { paint(); return; }
    writeErr.delete(sid);
    const w = $(`<div class="writing" role="status" aria-live="polite"><div class="pen" aria-hidden="true"></div><h2>Writing up ${esc(who ? who + "'s" : "the")} story</h2><p class="step">Getting ready</p></div>`);
    body.replaceChildren(w);
    const spinner = [...w.childNodes];
    const check = async (items) => { const fixes = await checkNames(w, items, sid); w.replaceChildren(...spinner); return fixes; };
    try { await writeUp(sid, (t) => { const s = w.querySelector(".step"); if (s) s.textContent = t; }, check); if (box.isConnected && storyView === sid) renderStory(box, sid); }
    catch (e) { writeErr.set(sid, e.message); if (box.isConnected && storyView === sid) paint(e.message); }
  };
  const moreSheet = (st) => {
    const b = $(`<div><h2>${esc(st.title || "This story")}</h2><div class="addlist"></div><div class="stphoto"></div><p class="hint" role="status" id="stm"></p></div>`), list = b.querySelector(".addlist");
    let close = () => {};
    const opt = (label, fn) => { const x = $(`<button class="addopt" type="button">${label}</button>`); x.onclick = fn; list.append(x); };
    if (parts.some(hasAudio)) opt("Make a film", () => { close(); filmSheet(sid); });
    opt("Share", async () => { b.querySelector("#stm").textContent = await shareStory({ who, q: st.title || "", text: st.text, blob: parts.length === 1 ? first.blob : null, photo: first.photo }); });
    opt("Write it again", () => { if (st.state === "edited" && !confirm("Write it again from the interview? Your edits to this story will be replaced.")) return; close(); start(); });
    const ph = b.querySelector(".stphoto"), paintPhoto = () => { ph.replaceChildren(photoControls(first, () => { paintPhoto(); renderStory(box, sid); })); }; paintPhoto();
    close = sheet(st.title || "This story", b); b.append(closeBtn(close));
  };
  function paint(err) {
    const st = storyFor(sid); body.replaceChildren();
    bar.querySelector(".stmore")?.remove();
    const chips = $(`<div class="stchips">${who ? `<span>${esc(who)}</span>` : ""}<span>${esc(when)}</span></div>`), voice = voiceButton(parts); if (voice) chips.append(voice);
    if (st && st.text) {
      const more = $(`<button class="stmore" type="button" aria-label="More for this story">···</button>`); more.onclick = () => moreSheet(st); bar.append(more);
      const title = $(`<textarea class="sttitle" rows="1" maxlength="80" aria-label="Story title"></textarea>`); title.value = st.title || ""; title.placeholder = "Give it a title";
      title.onkeydown = (e) => { if (e.key === "Enter") e.preventDefault(); };
      const text = $(`<textarea class="sttext" aria-label="The story. You can edit it."></textarea>`); text.value = st.text;
      const fit = () => { for (const t of [title, text]) { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; } };
      const note = $(`<p class="txs">${st.state === "edited" ? "Edited by you." : ""}</p>`);
      title.oninput = () => { title.value = title.value.replace(/\n/g, " "); fit(); st.title = title.value; st.state = "edited"; note.textContent = "Edited by you."; save(); };
      text.oninput = () => { st.text = text.value; st.state = "edited"; note.textContent = "Edited by you."; fit(); save(); };
      body.append(title, chips, text, note); requestAnimationFrame(fit);
      body.append(artSection(sid, () => renderStory(box, sid)));
    } else {
      body.append($(`<div class="stempty"><h2>${parts.length} ${parts.length === 1 ? "answer" : "answers"} from ${esc(who || "this interview")}</h2></div>`), chips);
      if (err) body.append($(`<p class="err" role="status">${esc(err)}</p>`));
      const go = $(`<button class="cta" type="button">${err ? "Try again" : "Write up the story"}</button>`); go.onclick = start; body.append(go);
      const ph = $(`<div class="stphoto"></div>`), paintPhoto = () => ph.replaceChildren(photoControls(first, paintPhoto)); paintPhoto(); body.append(ph);
    }
    const iv = $(`<details class="fold ivlog"${st && st.text ? "" : " open"}><summary>The interview <span class="cnt">${parts.length} ${parts.length === 1 ? "answer" : "answers"}</span></summary><ul class="clips"></ul></details>`);
    parts.forEach((c) => iv.querySelector(".clips").append(clipRow(c, box)));
    body.append(iv);
  }
  if (!s && writing.has(sid)) start(); else paint(writeErr.get(sid));
  return true;
}

// When an interview ends: back to Stories, where its row says it's being written, and the writing starts.
async function afterInterview(box, made) {
  const c = clips.find((x) => made.includes(x.id) && x.sid); if (!c) return false;
  S.sittings.push({ d: new Date().toISOString(), r: null, t: [], ...(c.who ? { p: c.who } : {}) });
  sitting = null; pinnedQ = null; storyView = null; save();
  renderSit(box); window.scrollTo(0, 0);
  const recordOnly = S.consent.askedAtRec && !S.consent.transcribe; // they chose Record only: the story waits until they ask for it
  if (!storyFor(c.sid) && !recordOnly) writeInBackground(box, c.sid);
  return true;
}
