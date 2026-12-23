"use strict";
// The phone's Back button moves between the app's own screens. Each screen change (sign-up step, tab, a person's page,
// a sitting) is one history entry; Back and Forward redraw it. history.state survives a reload, so the open tab does too.
// A recording in progress keeps its screen. An open sheet closes on Back before anything else moves.
let tabNow = "sit";
const viewNow = () => {
  const home = S.step === 7, sit = home && tabNow === "sit";
  return { step: S.step, tab: home ? tabNow : null, person: sit && !sitting ? personView || null : null, story: sit && !sitting ? storyView || null : null, sit: sit && !!sitting };
};
const sameView = (a, b) => !!a && !!b && a.step === b.step && a.tab === b.tab && a.person === b.person && a.story === b.story && a.sit === b.sit;
function navMark() {
  const cur = history.state && history.state.v, v = viewNow();
  if (sameView(cur, v)) return;
  history[cur ? "pushState" : "replaceState"]({ ...(history.state || {}), v }, "", location.pathname + location.search + location.hash);
}
// On a fresh load, pick up where this tab was before a reload.
function navRestore() {
  const v = history.state && history.state.v;
  if (!v || v.step !== S.step || S.step !== 7) return;
  if (v.tab && TABS.some(([id]) => id === v.tab)) tabNow = v.tab;
  if (v.person && (S.people || []).some((p) => p.n === v.person)) personView = v.person;
  if (v.story) storyView = v.story; // checked against the recordings when the story screen draws
}
function closeTopSheet() {
  const top = [...document.querySelectorAll(".sheetback")].pop(); if (!top) return false;
  const btn = [...top.querySelectorAll("button")].reverse().find((b) => /^(Close|Not now|Cancel)$/.test(b.textContent.trim()));
  if (btn) btn.click(); else top.querySelector(".sheet").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  return true;
}
window.addEventListener("popstate", (e) => {
  const v = e.state && e.state.v; if (!v) return;
  const busy = live || activeVoiceRecording || document.querySelector(".iv");
  if (busy || closeTopSheet()) { history.pushState({ ...(e.state || {}), v: viewNow() }, "", location.href); return; }
  if (v.step !== S.step) { S.step = v.step; save(); }
  if (!v.sit && sitting) { sitting = null; pinnedQ = null; }
  personView = v.person || null; storyView = v.story || null;
  tabNow = v.tab || "sit";
  render(); window.scrollTo(0, 0);
});
