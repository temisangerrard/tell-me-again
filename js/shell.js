"use strict";
// App shell and themes
/* ---------- shell ---------- */
const app = document.getElementById("app");
let host;
const applyColor = () => { const r = document.documentElement.style, c = getTheme() === "night" && lum(S.color) < .05 ? "#f4f3e8" : S.color; r.setProperty("--accent", c); r.setProperty("--on-accent", onAccent(c)); }; // a black accent turns light at night

/* ---------- themes ---------- */
const THEMES = [["white", "Clean white", "Bright and quiet"], ["warm", "Warm", "Soft cream"], ["night", "Night", "Easy on the eyes"]];
const THEME_BG = { white: "#fcfcfa", warm: "#fbf5ec", night: "#0b0b0c" };
const phoneDark = () => !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
const getTheme = () => { const t = lsGet("sitting-theme"); return THEMES.some(([k]) => k === t) ? t : phoneDark() ? "night" : "white"; }; // follows the phone unless one was chosen before
function applyTheme(t = getTheme()) { document.documentElement.dataset.theme = t; const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = THEME_BG[t]; }
// Looks: a background and an accent chosen together, for people who'd rather not pick each. The accent also colours the book.
const LOOKS = [["bright", "Bright", "white", "#e26b3f"], ["plain", "Plain", "white", "#1d1d1f"], ["warm", "Warm", "warm", "#b8532f"], ["night", "Night", "night", "#f0b232"]];
const PLAIN_INK = "#1d1d1f";
const PIC_STYLES = [["painted", "Painted"], ["ink", "Ink and wash"], ["print", "Print"]]; // the picture styles the server knows (src/illustrate.js)
const lookNow = () => (LOOKS.find(([, , t, c]) => t === getTheme() && c.toLowerCase() === String(S.color).toLowerCase()) || [""])[0];
function setLook(id) { const l = LOOKS.find(([k]) => k === id); if (!l) return; lsSet("sitting-theme", l[2]); S.color = l[3]; save(); applyTheme(l[2]); applyColor(); }
// Text size: scales everything set in rem, which is the app's text.
const TEXT_SIZES = [["m", "Standard", "100%"], ["l", "Large", "115%"], ["xl", "Largest", "130%"]];
// Someone telling their own stories starts on Large; anyone can change it under Family.
const getTextSize = () => { const t = lsGet("sitting-text"); return TEXT_SIZES.some(([k]) => k === t) ? t : S.mode === "self" ? "l" : "m"; };
function applyTextSize(t = getTextSize()) { document.documentElement.style.fontSize = TEXT_SIZES.find(([k]) => k === t)[2]; }
function themePicker() {
  const body = $(`<div><h2>Pick a look</h2><div class="picks"></div></div>`);
  const draw = () => { const cur = getTheme(); body.querySelector(".picks").replaceChildren(...THEMES.map(([k, n, d]) => {
    const prev = { white: ["#fcfcfa", "#f3f3f0", "#1d1d1f"], warm: ["#fbf5ec", "#f4eadb", "#3b2a22"], night: ["#0b0b0c", "#1f1f22", "#f4f3e8"] }[k];
    const b = $(`<button class="pick" type="button" aria-pressed="${k === cur}"><span class="ico" style="background:${prev[0]};box-shadow:inset 0 0 0 1.5px #8884"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="5" rx="2.5" fill="${prev[1]}"/><rect x="3" y="13" width="12" height="4" rx="2" fill="${prev[2]}"/></svg></span><span><b>${n}</b><span class="d">${d}</span></span></button>`);
    b.onclick = () => { lsSet("sitting-theme", k); applyTheme(k); draw(); }; return b; })); };
  draw(); body.append(closeBtn(sheet("Pick a look", body)));
}
// Screen change: re-render, jump to top, hand focus to the new heading so keyboard and screen-reader users land in the right place.
const go = (n) => {
  const completed = n === 7 && S.step !== 7; S.step = n; save(); render(); if(completed)measure("setup_completed"); navMark(); window.scrollTo(0, 0);
  const h = host.querySelector("h1, h2, .title"); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
};
const enterNext = (el, fn) => el.addEventListener("keydown", (e) => {
  const n = el.querySelector("#n");
  if (e.key === "Enter" && e.target.matches("input") && n && !n.disabled) { e.preventDefault(); fn(); }
});
function render() {
  applyTheme(); applyColor(); applyTextSize(); app.replaceChildren();
  app.className = S.step === 7 ? "app room" : S.step === 0 ? "app landing" : "app";
  host = app;
  ({0: welcome, 1: nameStep, 2: colorStep, 3: startStep, 4: makeStep, 5: topicsStep, 6: inviteStep, 7: home, 8: whoseStep}[S.step] || welcome)();
}
// Sign-up is two screens: whose stories (8), then either your own details (1, for "Mine") or who you're asking with your names
// (6, for "Someone else's"). Steps 2 to 5 stay only for anyone part way through the old sign-up; their settings live under Family.
// Step numbers are saved on the device, so they don't change.
const FLOW_START = 8;
const flowOf = () => S.mode === "self" ? [8, 1] : S.mode === "family" || S.step === 8 ? [8, 6] : [8, 1, 6];
const flowNext = (s) => { const f = flowOf(); return f.includes(s) ? (f[f.indexOf(s) + 1] ?? 7) : 6; };
const flowBack = (s) => { const f = flowOf(); return f.includes(s) ? (f[f.indexOf(s) - 1] ?? 0) : 1; };
// One question per screen: back + progress on top, big headline, one pill button pinned to the bottom.
function screen(n, title, sub, body, next = "Continue") {
  const FLOW = flowOf(), at = Math.max(1, FLOW.indexOf(S.step) + 1);
  const el = $(`<section class="screen">
    <div class="top"><button class="back" id="b" aria-label="Back" type="button">${ICON.back}</button>
      <div class="bar" role="img" aria-label="Step ${at} of ${FLOW.length}">${FLOW.map((_, i) => `<i class="${i < at ? "on" : ""}"></i>`).join("")}</div></div>
    <div class="content"><h2 class="display">${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ""}${body}</div>
    <div class="dock"><button class="cta" id="n" type="button">${next}</button></div></section>`);
  host.append(el);
  el.querySelector("#b").onclick = () => go(flowBack(S.step));
  el.querySelector("#n").onclick = () => go(flowNext(S.step));
  return el;
}

