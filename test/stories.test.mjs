import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";

async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document, a); } finally { await a.close(); } }
const family = (w, people = '[{ n: "Mum", born: "", rel: "parent" }]') => w.eval(`S.step = 7; S.name = "Ade"; S.me = { name: "Tolu" }; S.people = ${people}; clips = []; sitting = null; personView = null; tabNow = "sit"; render()`);
const tick = () => new Promise((r) => setTimeout(r, 20));

test("you can tell your own story: Write saves a story under your name, with no audio", () => withApp(async (w, d) => {
  family(w);
  const own = d.querySelector(".ownst"); assert.ok(own, "Your own stories section");
  assert.deepEqual([...own.querySelectorAll(".sact button")].map((b) => b.textContent), ["Talk", "Write", "Add a photo"]);
  own.querySelector('[data-a="write"]').click(); await tick();
  const sh = d.querySelector(".wstory"); assert.ok(sh, "write sheet open");
  sh.querySelector("#wq").value = "The day I left Lagos";
  const t = sh.querySelector("#wt"); t.value = "We took the night bus."; t.dispatchEvent(new w.Event("input"));
  sh.querySelector("#ws").click(); await tick(); await tick();
  const c = w.eval("clips[0]");
  assert.equal(c.who, "Tolu"); assert.equal(c.q, "The day I left Lagos"); assert.equal(c.text, "We took the night bus."); assert.equal(c.tx, "typed"); assert.equal(c.blob.size, 0);
  assert.equal(w.eval("selfPerson().n"), "Tolu"); assert.equal(w.eval("selfPerson().rel"), "self");
  const stored = await w.eval('idbDo("readonly", (st) => st.getAll())'); assert.equal(stored.length, 1); assert.equal(stored[0].text, "We took the night bus.");
  assert.equal(stored[0]._photoUrl, undefined);
  const row = d.querySelector(".stlist > li"); assert.ok(row, "story in the library");
  assert.equal(row.querySelector("audio"), null, "a written story has no player"); assert.ok(row.querySelector(".shr"), "Share"); assert.match(row.textContent, /Written/);
}));

test("Next up is someone else; your own questions are ones anyone can answer", () => withApp((w, d) => {
  family(w, '[{ n: "Tolu", born: "", rel: "self" }, { n: "Mum", born: "", rel: "parent" }]');
  assert.match(d.querySelector(".nextup b").textContent, /Mum/);
  const qs = w.eval('suggestFor("self")'); assert.ok(qs.length > 20); assert.ok(qs.every((q) => !q.for));
  assert.ok(w.eval('RELATIONS.some(([k]) => k === "self")'));
}));

test("a person's page offers Talk, Write and Add a photo", () => withApp((w, d) => {
  family(w); d.querySelector(".sitopen").click();
  assert.deepEqual([...d.querySelectorAll("#sit .sact button")].map((b) => b.textContent), ["Talk", "Write", "Add a photo"]);
}));

test("in a sitting, Write it instead saves the answer to the question and moves on", () => withApp(async (w, d) => {
  family(w); d.querySelector(".nextup .cta").click(); await tick();
  const q = d.querySelector(".whisper .q").textContent;
  d.querySelector("#wr").click(); await tick();
  const sh = d.querySelector(".wstory"); assert.equal(sh.querySelector("#wq").value, q);
  const t = sh.querySelector("#wt"); t.value = "She laughed."; t.dispatchEvent(new w.Event("input")); sh.querySelector("#ws").click(); await tick(); await tick();
  assert.equal(w.eval("clips[0].who"), "Mum"); assert.ok(w.eval("S.asked").includes(q));
  assert.notEqual(d.querySelector(".whisper .q").textContent, q);
}));

test("a photo travels with its story through a backup", () => withApp(async (w) => {
  family(w);
  w.eval('clips = [withUrls({ id: "p1", q: "Wedding", who: "Mum", at: 1700000000000, dur: 0, blob: new Blob([], { type: "audio/webm" }), text: "Lagos, 1974.", tx: "typed", photo: new Blob([new Uint8Array([255, 216, 255, 1, 2, 3])], { type: "image/jpeg" }) })]');
  const text = await w.eval("createBackup()");
  const back = w.eval(`parseBackup(${JSON.stringify(text)})`);
  assert.equal(back.recordings[0].photo.size, 6); assert.equal(back.recordings[0].photo.type, "image/jpeg"); assert.equal(back.recordings[0].blob.size, 0);
  const bad = JSON.parse(text); bad.recordings[0].photoType = "text/html";
  assert.throws(() => w.eval(`parseBackup(${JSON.stringify(JSON.stringify(bad))})`));
}));

test("the magazine prints photos and photo-only stories, and only safe images", () => withApp((w) => {
  family(w);
  w.eval('clips = [withUrls({ id: "a", q: "Wedding", who: "Mum", at: 1, dur: 0, blob: new Blob([]), text: "", tx: "typed", photo: new Blob([1]) }), withUrls({ id: "b", q: "Bus", who: "Mum", at: 2, dur: 0, blob: new Blob([]), text: "Night bus.", tx: "typed" })]');
  const png = "data:image/png;base64,iVBORw0KGgo=";
  const html = w.eval(`buildMagazine(["a", "b"], { a: ${JSON.stringify(png)} })`);
  assert.ok(html.includes(`src="${png}"`)); assert.match(html, /img-src data:/); assert.match(html, /Written/);
  const evil = w.eval(`buildMagazine(["a", "b"], { a: "data:image/png;base64,AA\\" onerror=\\"x", b: "javascript:alert(1)" })`);
  assert.ok(!evil.includes("onerror")); assert.ok(!evil.includes("javascript:"));
  assert.throws(() => w.eval('buildMagazine(["a"])'), /transcript/, "a photo story needs its photo");
}));

test("text size scales the app and is remembered", () => withApp((w, d) => {
  family(w); d.querySelector('[data-t="family"]').click();
  d.querySelectorAll("details").forEach((x) => (x.open = true));
  const large = [...d.querySelectorAll('[aria-label="Text size"] .chip')].find((b) => b.textContent === "Largest"); large.click();
  assert.equal(d.documentElement.style.fontSize, "130%"); assert.equal(w.localStorage.getItem("sitting-text"), "xl");
  d.documentElement.style.fontSize = ""; w.eval("render()"); assert.equal(d.documentElement.style.fontSize, "130%");
}));

test("calls are off: no call controls in the app or promises on the landing", () => withApp((w, d) => {
  w.eval("S = fresh(); render()");
  assert.doesNotMatch(d.body.textContent, /voice call|send a link|join by link/i);
  assert.equal(typeof w.eval("typeof callDock"), "string"); assert.equal(w.eval("typeof callDock"), "undefined", "no call code in the app");
}));
