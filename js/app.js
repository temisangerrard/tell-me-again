"use strict";
// App shell: tabs, header, wipe
async function wipeAll() {
  stopLive(); await cancelClipEdits(); clips.forEach(dropUrls); clips = [];
  try { await idbDo("readwrite", (st) => st.clear()); } catch {}
  try { localStorage.removeItem(KEY); } catch {}
  S = fresh(); tabNow = "sit"; render(); window.scrollTo(0, 0);
}
let activeVoiceRecording = false;
let sitting = null; // who is in the interview in progress: the storyteller first
let sitFrom = 0; // when it began, so Finish shows only once something has been recorded in it
let live = null; // the recording in progress, if any: {mr, stream}
const paintHead = () => { const f = famName(S.name), h = document.querySelector(".rhead"); if (!h) return; h.querySelector(".tile").textContent = initial(f); h.querySelector(".who b").textContent = `The ${f} family`; h.querySelector(".who span").textContent = S.town || ""; };
function stopLive() { if (!live) return; live.mr.onstop = null; try { live.mr.stop(); } catch {} live.stream.getTracks().forEach((t) => t.stop()); live = null; document.querySelectorAll(".rov").forEach((o) => o.remove()); document.body.classList.remove("lock"); }
const TABS = [["sit", "Stories", ICON.sit], ["make", "Book", ICON.make], ["family", "Family", ICON.family]];
function home() {
  const f = famName(S.name);
  const el = $(`<div class="roomwrap">
    <header class="rhead"><div class="tile">${esc(initial(f))}</div><div class="who"><b>The ${esc(f)} family</b><span>${S.town ? esc(S.town) : ""}</span></div>
<button type="button" class="btn account-link">Account</button></header>
    <section id="sit" role="tabpanel" aria-labelledby="t-sit"></section>
    <section id="make" role="tabpanel" aria-labelledby="t-make" hidden></section>
    <section id="family" role="tabpanel" aria-labelledby="t-family" hidden></section></div>`);
  const bar = $(`<nav class="tabbar" role="tablist" aria-label="Stories, things to make, your family">${TABS.map(([id, l, ic], i) => `<button class="tabbtn" role="tab" id="t-${id}" aria-controls="${id}" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}" data-t="${id}">${ic}${l}</button>`).join("")}</nav>`);
  host.append(el, bar);
  const tabs = [...bar.querySelectorAll(".tabbtn")];
  const draw = { sit: renderSit, make: renderMake, family: renderFamily };
  const show = async (t, focus) => {
    if (t.getAttribute("aria-selected") === "true") return;
    tabs.forEach((x) => { x.setAttribute("aria-selected", x === t); x.tabIndex = x === t ? 0 : -1; });
    TABS.forEach(([id]) => el.querySelector("#" + id).hidden = id !== t.dataset.t);
    tabNow = t.dataset.t;
    if (voiceNow) { voiceNow.pause(); voiceNow = null; } // a story's voice stops when you leave it
    draw[t.dataset.t](el.querySelector("#" + t.dataset.t)); window.scrollTo(0, 0); navMark();
    if (focus) t.focus();
  };
  tabs.forEach((t, i) => {
    t.onclick = () => show(t);
    t.onkeydown = (e) => { const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (j !== undefined) { e.preventDefault(); show(tabs[(j + tabs.length) % tabs.length], true); } };
  });
  el.querySelector(".account-link").onclick = () => {
    const family = bar.querySelector("#t-family");
    if (family.getAttribute("aria-selected") !== "true") family.click();
    window.scrollTo(0, 0);
    el.querySelector("#family button")?.focus();
  };
  const start = tabs.find((t) => t.dataset.t === tabNow);
  if (start && tabNow !== "sit") show(start); else { tabNow = "sit"; renderSit(el.querySelector("#sit")); }
}

