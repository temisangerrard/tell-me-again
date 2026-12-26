"use strict";
// The Sit tab at rest: a dashboard for the family. Who to talk to next, how each person's story is coming along, and what's
// been happening. A person opens their own page; a sitting opens from either and closes back to where you were.
const ago = (ts) => {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return "just now"; if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24); return d === 1 ? "yesterday" : d < 14 ? `${d} days ago` : new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};
let pinnedQ = null;    // the question "Next up" suggested, asked first in the sitting it starts
let freeSession = false; // an open conversation
let freeTopic = "";
let autoRec = false;   // set by the main buttons: open the sitting and start recording at once
const renderSit = (box, msg) => { if (voiceNow) { voiceNow.pause(); voiceNow = null; } const r = sitting ? renderSitting(box, msg) : storyView ? renderStory(box, storyView, msg) : renderSitHome(box, msg); if (box.id === "sit" && !box.hidden) navMark(); return r; };


// Seat the chosen people for this sitting: the first is the storyteller.
function applySitting(names) {
  const pr = S.people.find((x) => x.n === names[0]);
  S.elder = { name: names[0] || "", born: (pr && pr.born) || "" }; S.seats = [meName(), names[0] || "Storyteller", ...names.slice(1, 3)]; sitting = names; sitFrom = Date.now(); save();
}
function chooseSitting(requirePerson = false) {
  return new Promise((res) => {
    let picked = sitting ? [...sitting] : [], done = false;
    const heading = requirePerson ? "Who’s telling the story?" : "Who\'s joining?";
    const b = $(`<div><h2>${heading}</h2><div class="chips plist2" role="group" aria-label="${heading}"></div>
      <div class="padd"><input class="inp sm" type="text" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="Add a name" aria-label="Add a name"><button class="btn" id="pa" type="button">Add</button></div>
      <button class="cta" id="here" type="button" style="margin-top:20px">${requirePerson ? "Continue" : "Start here"}</button></div>`);
    const chips = b.querySelector(".chips"), inp = b.querySelector("input");
    const draw = () => { b.querySelector("#here").disabled = requirePerson && !picked.length; chips.replaceChildren(...S.people.map((p) => { const i = picked.indexOf(p.n), c = $(`<button class="chip" type="button" aria-pressed="${i >= 0}">${esc(p.n)}${i === 0 ? (requirePerson ? " (storyteller)" : " · storyteller") : ""}</button>`);
      c.onclick = () => { picked = i >= 0 ? picked.filter((x) => x !== p.n) : [...picked, p.n].slice(0, 3); draw(); }; return c; })); };
    const add = () => { const n = inp.value.trim(); if (!n) return; if (!S.people.some((p) => p.n.toLowerCase() === n.toLowerCase())) S.people.push({ n, born: "" }); if (picked.length < 3 && !picked.includes(n)) picked.push(n); inp.value = ""; save(); draw(); inp.focus(); };
    b.querySelector("#pa").onclick = add; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
    const apply = () => applySitting(picked);
    const close = sheet(heading, b);
    b.querySelector("#here").onclick = () => { apply(); done = true; close(); res(true); };
    new MutationObserver((_, ob) => { if (!document.body.contains(b)) { ob.disconnect(); if (!done) res(false); } }).observe(document.body, { childList: true, subtree: true });
    draw(); inp.focus();
  });
}

// Begin a sitting with these people (the first is the storyteller), or ask who when none are given.
async function beginSitting(box, names, question, rec = false, free = false) {
  if (names) applySitting(names); else if (!(await chooseSitting(free))) return;
  if (!sitting) return;
  freeSession = free; freeTopic = ""; pinnedQ = question || null; autoRec = rec; renderSitting(box); navMark();
}

// ---- what we know about each person, from the recordings that say who spoke
const topicsOn = () => (S.chapters && S.chapters.length ? S.chapters : CHAPTERS.map((c) => c.id));
const chapterOfClip = (c) => { const q = QUESTIONS.find((x) => x.q === c.q); return q ? q.c : null; };
function personStats(p) {
  const mine = clips.filter((c) => c.who === p.n), topics = topicsOn();
  const covered = new Set(mine.map(chapterOfClip).filter((c) => c && topics.includes(c)));
  const last = mine.length ? Math.max(...mine.map((c) => c.at)) : 0;
  return { mine, covered, total: topics.length, last, stories: storyItems(p.n).length }; // one interview is one story
}
// Who most needs a story: never recorded first, then longest quiet; older relatives sooner. Higher score = sooner.
function needScore(p, st) {
  const days = st.last ? (Date.now() - st.last) / 86400000 : 9999;
  const born = parseInt(p.born, 10), age = born > 1900 ? new Date().getFullYear() - born : 0;
  return days + age / 5;
}
const orderedFamily = () => (S.people || []).map((p) => ({ p, st: personStats(p) })).sort((a, b) => needScore(b.p, b.st) - needScore(a.p, a.st));
// A question this person hasn't been asked about yet: a topic they haven't covered, else the next one in line.
function questionFor(p, st) {
  const asked = new Set(clips.map((c) => c.q)), topics = topicsOn();
  const open = suggestFor(p.rel).filter((q) => topics.includes(q.c) && !asked.has(q.q) && !S.asked.includes(q.q) && !st.covered.has(q.c)).sort((a, b) => a.d - b.d || !!b.for - !!a.for); // at the same depth, questions written for this relationship come first
  return open[0] || nextQuestion(p.n);
}
function ring(done, total, size = 34) {
  const r = 14, c = 2 * Math.PI * r, f = total ? Math.min(1, done / total) : 0;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 34 34" role="img" aria-label="${done} of ${total} topics"><circle cx="17" cy="17" r="${r}" fill="none" stroke="var(--line)" stroke-width="4"/><circle cx="17" cy="17" r="${r}" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(f * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 17 17)"/></svg>`;
}

const NEXTCOL = ["#f0b232", "#e26b3f", "#2fa8a0", "#5aa9e6", "#6db56d"];
// The Stories tab: who to ask next and what, then the stories so far. Everything else lives under Book and Family.
// Before the first story the question is the screen; after it, the stories are.
function renderSitHome(box, msg) {
  const order = orderedFamily(), count = storyItems().length;
  box.replaceChildren($(`<div class="sithead"><div><h1 class="title">Stories</h1><p class="sub">${count ? `${count} ${count === 1 ? "story" : "stories"} so far` : "Your first story starts here"}</p></div></div>`));
  if (msg) box.append($(`<p class="hint" role="status" style="margin-top:10px">${esc(msg)}</p>`));
  if (inAppBrowser()) box.append($(`<p class="err" style="margin-top:10px">${esc(micMessage())}</p>`)); // Instagram, Facebook: say so before they try to record

  const start = $(`<button class="cta" id="free-start" type="button">Start a session</button>`);
  start.onclick = () => beginSitting(box, null, null, false, true);
  box.append(start);
  const others = order.filter((x) => x.p.rel !== SELF);
  if (S.mode === "self") { selfHome(box, others, count, msg); return; }
  const top = others[0];
  if (!top) { // nobody to ask yet
    const first = $(`<section class="first"><h2>Who do you want to hear from?</h2><div class="padd"><input class="inp sm" type="text" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="Add a name" aria-label="Add a name">${relSel("")}<button class="btn" type="button">Add</button></div></section>`);
    const fin = first.querySelector("input"), fadd = () => { const v = fin.value.trim(); if (!v) return; S.people ||= []; if (!S.people.some((p) => p.n.toLowerCase() === v.toLowerCase())) S.people.push({ n: v, born: "", ...(first.querySelector(".rel").value ? { rel: first.querySelector(".rel").value } : {}) }); save(); renderSitHome(box, msg); };
    first.querySelector(".padd .btn").onclick = fadd; fin.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); fadd(); } };
    box.append(first);
  } else if (!count) { // before the first story, Next up leads: one person, one question, and the others one tap away
    const q = questionFor(top.p, top.st), hue = NEXTCOL[hashStr(top.p.n) % NEXTCOL.length];
    const card = $(`<section class="nextup" style="--bk:${hue}"><div class="nutop">${avHTML(top.p, top.p.n, 72, "nuav")}<div><small>Next up · No stories yet</small><b>${esc(top.p.n)}</b></div></div>${q ? `<p class="nuq">${esc(q.q)}</p>` : ""}<button class="cta" type="button">Ask ${esc(top.p.n)}</button></section>`);
    avPaint(card); card.querySelector("button").onclick = () => beginSitting(box, [top.p.n], q, true);
    box.append(card);
    if (others.length > 1) {
      const more = $(`<div class="askothers"><span>Or ask</span></div>`);
      others.slice(1).forEach(({ p, st }) => { const b = $(`<button class="chip" type="button">${esc(p.n)}</button>`); b.onclick = () => beginSitting(box, [p.n], questionFor(p, st), true); more.append(b); });
      box.append(more);
    }
  } else { // after it, what you made leads: Next up shrinks to one line, and Ask sits at the bottom
    const q = questionFor(top.p, top.st);
    const slim = $(`<section class="nextslim">${avHTML(top.p, top.p.n, 44, "nuav")}<div><small>Next for ${esc(top.p.n)}</small>${q ? `<p>${esc(q.q)}</p>` : ""}</div></section>`);
    avPaint(slim); box.append(slim, askDock(box, top, others.slice(1)));
  }
  if (!top || !count) {
    const own = $(`<div class="owntell"><button class="btn" type="button" data-a="talk">Tell your own story</button><button class="btn" type="button" data-a="write">Write or add a photo</button></div>`);
    own.querySelector('[data-a="talk"]').onclick = () => { const p = ensureSelf(); beginSitting(box, [p.n], questionFor(p, personStats(p)), true); };
    own.querySelector('[data-a="write"]').onclick = async () => { if (await writeStory({ who: ensureSelf().n })) renderSit(box, "Story saved on this device."); };
    box.append(own);
  }
  homeTail(box, msg);
}
function homeTail(box, msg) {
  if (loreOn()) { const lore = loreSection(box, (m) => renderSitHome(box, m || msg)); if (lore) box.append(lore); } // switched on under Family: what keeps coming up, and who to ask next
  const lib = storyLibrary(box); if (lib) box.append(lib);
  const acct=accountNudge(); if(acct)box.append(acct); // one story per interview, plus stories typed in
}
// Your own stories: the question is for you, an old photo is one tap away, and anyone else you'd ask sits just below.
function selfHome(box, others, count, msg) {
  const me = ensureSelf(), st = personStats(me), q = questionFor(me, st), answer = () => beginSitting(box, [me.n], q, true);
  if (!count) {
    const hue = NEXTCOL[hashStr(me.n) % NEXTCOL.length];
    const card = $(`<section class="nextup" style="--bk:${hue}"><div class="nutop">${avHTML(me, me.n, 72, "nuav")}<div><small>Your first question</small><b>${esc(me.n)}</b></div></div>${q ? `<p class="nuq">${esc(q.q)}</p>` : ""}<button class="cta" type="button" data-a="talk">Start answering</button><button class="btn nuphoto" type="button" data-a="photo">Start with an old photo</button></section>`);
    avPaint(card); card.querySelector('[data-a="talk"]').onclick = answer;
    card.querySelector('[data-a="photo"]').onclick = async () => { if (await writeStory({ who: me.n, photo: true })) renderSit(box, "Story saved on this device."); };
    box.append(card);
    if (others.length) {
      const more = $(`<div class="askothers"><span>Or ask</span></div>`);
      others.forEach(({ p, st: s }) => { const b = $(`<button class="chip" type="button">${esc(p.n)}</button>`); b.onclick = () => beginSitting(box, [p.n], questionFor(p, s), true); more.append(b); });
      box.append(more);
    }
  } else {
    const slim = $(`<section class="nextslim">${avHTML(me, me.n, 44, "nuav")}<div><small>Your next question</small>${q ? `<p>${esc(q.q)}</p>` : ""}</div></section>`);
    avPaint(slim); box.append(slim, askDock(box, { p: me, st }, others, "Answer the next question"));
  }
  homeTail(box, msg);
}

