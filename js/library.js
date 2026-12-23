"use strict";
// What you've made, on the Stories tab. Stories sit under their month, one row each: the day, the title, the first line,
// who told it, and its picture or the length of the voice. Pictures and Films show the same stories another way.
// After an interview the story is written here, in its row, while you carry on; nobody waits on a spinner.
let libView = "stories"; // stories | pictures | films
let voiceNow = null; // the story voice playing, stopped when the screen changes
const writeErr = new Map(); // sid -> why the last write-up failed
const VOICE_IC = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>`;
const PLUS_IC = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;

const voiceSecs = (parts) => (parts || []).filter(hasAudio).reduce((n, c) => n + (c.dur || 0), 0);
const firstLine = (t) => { const s = String(t || "").replace(/\s+/g, " ").trim(), m = s.match(/^.{12,140}?[.!?](?=\s|$)/); return m ? m[0] : s.slice(0, 120); };
const itemPic = (it) => (it.parts && it.parts[0] && it.parts[0]._artUrls && it.parts[0]._artUrls[0]) || (it.photo && it.photo._photoUrl) || "";
const itemText = (it) => (it.kind === "written" ? it.clip.text : it.story && it.story.text) || "";

function openItem(it, box) {
  if (it.kind === "written") return openWritten(it.clip, box);
  storyView = it.sid; renderSit(box); window.scrollTo(0, 0);
}
// A written story opens in a sheet over the list, with its words, photo, Share and Delete.
function openWritten(c, box) {
  const b = $(`<div><ul class="clips"></ul></div>`), li = clipRow(c, box); b.firstChild.append(li);
  const close = sheet(c.q || "A story", b); b.append(closeBtn(close));
  const del = li.querySelector(".del"), orig = del.onclick; del.onclick = async (e) => { await orig(e); if (!clips.includes(c)) close(); };
  new MutationObserver((_, ob) => { if (!b.isConnected) { ob.disconnect(); if (box.isConnected && !sitting && !storyView) renderSit(box); } }).observe(document.body, { childList: true });
}

function storyRow(it, box) {
  const voiced = it.kind === "interview", text = itemText(it), busy = voiced && !text && writing.has(it.sid), failed = voiced && !text && !busy && writeErr.has(it.sid);
  const n = voiced ? it.parts.length : 0, secs = voiceSecs(voiced ? it.parts : [it.clip]), pic = itemPic(it), d = new Date(it.at);
  const state = busy ? "Writing…" : failed ? "Couldn't write it. Tap to try again" : !voiced ? "Written" : !text ? "Ready to write up" : `${n} ${n === 1 ? "answer" : "answers"}`;
  const side = pic ? `<img class="stpic" src="${pic}" alt="">` : secs ? `<span class="stvoice">${VOICE_IC}${fmtDur(secs)}</span>` : "";
  const li = $(`<li class="strow${busy ? " busy" : ""}${failed ? " failed" : ""}"><button type="button"${busy ? ' aria-busy="true"' : ""}>
    <span class="stday" aria-hidden="true"><small>${esc(d.toLocaleDateString(undefined, { weekday: "short" }))}</small><b>${d.getDate()}</b></span>
    <span class="stmeta"><b>${esc(it.title)}</b>${text ? `<span class="st1">${esc(firstLine(text))}</span>` : busy ? `<span class="st1 shim" aria-hidden="true"></span>` : ""}<em>${esc([it.who, state].filter(Boolean).join(" · "))}</em></span>${side}</button></li>`);
  li.querySelector("button").onclick = () => openItem(it, box);
  return li;
}
function storyRows(items, box) {
  const out = document.createDocumentFragment(); let month = "", ul = null;
  items.forEach((it) => {
    const m = new Date(it.at).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    if (m !== month) { month = m; out.append($(`<h3 class="libmonth">${esc(m)}</h3>`)); ul = $(`<ul class="stlist"></ul>`); out.append(ul); }
    ul.append(storyRow(it, box));
  });
  return out;
}
function pictureGrid(items, box) {
  const pics = items.flatMap((it) => [...(it.sid ? artOf(it.sid).map((a) => ({ url: a.url, line: a.line || "" })) : []), ...(it.photo && it.photo._photoUrl ? [{ url: it.photo._photoUrl, line: "" }] : [])].filter((p) => p.url).map((p) => ({ ...p, it })));
  if (!pics.length) return $(`<p class="libnone">No pictures yet. Open a story to draw some.</p>`);
  const g = $(`<div class="libpics"></div>`);
  pics.forEach((p) => { const b = $(`<button type="button"><img src="${p.url}" alt="${esc(p.line || p.it.title)}"></button>`); b.onclick = () => openItem(p.it, box); g.append(b); });
  return g;
}
// Films are made on the phone from a written-up story with a voice: each one shows as a still, ready to make.
function filmShelf(items) {
  const ok = items.filter((it) => it.kind === "interview" && itemText(it) && voiceSecs(it.parts));
  if (!ok.length) return $(`<p class="libnone">No films yet. Any story with a voice can become one.</p>`);
  const ul = $(`<ul class="libfilms"></ul>`);
  ok.forEach((it) => {
    const pic = itemPic(it), len = fmtDur(Math.min(voiceSecs(it.parts), FILM_DEFAULT) + FILM_TITLE + FILM_END);
    const li = $(`<li><button type="button"><span class="still">${pic ? `<img src="${pic}" alt="">` : ""}<i>${VOICE_IC}</i><small>${len}</small></span><b>${esc(it.title)}</b><em>${esc(it.who || "")}${it.who ? " · " : ""}Make the film</em></button></li>`);
    li.querySelector("button").onclick = () => filmSheet(it.sid); ul.append(li);
  });
  return ul;
}
function storyLibrary(box) {
  const items = storyItems(); if (!items.length) return null;
  const sec = $(`<section class="library"><div class="libsw" role="group" aria-label="Show"></div><div class="libbody"></div></section>`), sw = sec.firstChild, body = sec.lastChild;
  const draw = () => {
    sw.replaceChildren(...[["stories", "Stories"], ["pictures", "Pictures"], ["films", "Films"]].map(([k, l]) => { const b = $(`<button type="button" data-v="${k}" aria-pressed="${libView === k}">${l}</button>`); b.onclick = () => { libView = k; draw(); }; return b; }));
    body.replaceChildren(libView === "pictures" ? pictureGrid(items, box) : libView === "films" ? filmShelf(items) : storyRows(items, box));
  };
  draw(); return sec;
}

// One button for what to do next, always in the same place above the tabs; + holds the other ways in.
function askDock(box, top, others, label) {
  const d = $(`<div class="askdock"><button class="cta" type="button" data-a="ask">${esc(label || `Ask ${top.p.n}`)}</button><button class="plus" type="button" aria-label="Add a story another way">${PLUS_IC}</button></div>`);
  d.querySelector('[data-a="ask"]').onclick = () => beginSitting(box, [top.p.n], questionFor(top.p, top.st), true);
  d.querySelector(".plus").onclick = () => addSheet(box, others);
  return d;
}
function addSheet(box, others) {
  const b = $(`<div><h2>Add a story</h2><div class="addlist"></div></div>`), list = b.querySelector(".addlist");
  let close = () => {};
  const opt = (label, fn) => { const x = $(`<button class="addopt" type="button">${esc(label)}</button>`); x.onclick = () => { close(); fn(); }; list.append(x); };
  const saved = (c) => { if (c) renderSit(box, "Story saved on this device."); };
  const self = S.mode === "self";
  if (self) opt("Tell the story of an old photo", async () => saved(await writeStory({ who: ensureSelf().n, photo: true })));
  others.forEach(({ p, st }) => opt(`Ask ${p.n}`, () => beginSitting(box, [p.n], questionFor(p, st), true)));
  if (self) opt("Ask someone else", () => beginSitting(box, null));
  else opt("Tell your own story", () => { const p = ensureSelf(); beginSitting(box, [p.n], questionFor(p, personStats(p)), true); });
  opt("Write a story", async () => saved(await writeStory({ who: ensureSelf().n })));
  if (!self) opt("Add a photo", async () => saved(await writeStory({ who: ensureSelf().n, photo: true })));
  close = sheet("Add a story", b); b.append(closeBtn(close));
}

// The names check, in a sheet over Stories. Closing it without checking writes the story from the words as heard.
function checkNamesSheet(items, sid) {
  return new Promise((res) => {
    const holder = $(`<div></div>`); let done = false;
    const close = sheet("Check the names", holder);
    checkNames(holder, items, sid).then((f) => { if (done) return; done = true; close(); res(f); });
    new MutationObserver((_, ob) => { if (!holder.isConnected) { ob.disconnect(); if (!done) { done = true; res([]); } } }).observe(document.body, { childList: true });
  });
}
async function writeInBackground(box, sid) {
  if (!(await canWriteUp())) return;
  const redraw = () => { if (box.isConnected && !sitting && !storyView) renderSit(box); };
  writeErr.delete(sid);
  const run = writeUp(sid, () => {}, (items) => checkNamesSheet(items, sid)); redraw();
  try { await run; } catch (e) { writeErr.set(sid, e.message); }
  redraw();
}

// The voice behind a story: every answer, one after another.
function voiceButton(parts) {
  const v = parts.filter(hasAudio); if (!v.length) return null;
  const b = $(`<button class="stplay" type="button" aria-pressed="false" aria-label="Play the recording">${VOICE_IC}<span>${fmtDur(voiceSecs(v))}</span></button>`);
  let a = null, i = 0;
  const stop = () => { if (a) a.pause(); b.setAttribute("aria-pressed", "false"); };
  const play = () => { try { const p = a.play(); if (p && p.catch) p.catch(stop); } catch { stop(); } };
  const next = () => { if (i >= v.length) { i = 0; stop(); return; } a.src = v[i++].url; play(); };
  b.onclick = () => {
    if (b.getAttribute("aria-pressed") === "true") { stop(); return; }
    if (!a) { a = new Audio(); a.onended = next; }
    if (voiceNow && voiceNow !== a) voiceNow.pause(); voiceNow = a;
    b.setAttribute("aria-pressed", "true"); if (a.src && a.currentTime > 0 && !a.ended) play(); else next();
  };
  return b;
}
