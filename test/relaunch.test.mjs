import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";

async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document, a); } finally { await a.close(); } }

test("Next up never asks someone of unknown relation a sibling-only question", () => withApp((w) => {
  w.eval('S.name = "Ade"; S.chapters = CHAPTERS.map((c) => c.id); S.people = [{ n: "Grandma Ada", born: "" }]; clips = []; S.asked = []');
  const q = w.eval("questionFor(S.people[0], personStats(S.people[0]))");
  assert.ok(q, "a question is suggested");
  assert.equal(q.for, undefined, `suggested "${q.q}" suits anyone`);
  w.eval('sitting = ["Grandma Ada"]; pinnedQ = null');
  assert.equal(w.eval("nextQuestion()").for, undefined, "the next question in a sitting suits anyone too");
  w.eval('S.people[0].rel = "sibling"');
  assert.ok(w.eval("suggestFor('sibling')").some((x) => x.for), "a known sibling still gets sibling questions");
}));

test("Someone else's: two screens, and a name typed but not added still counts", () => withApp((w, d) => {
  w.eval("go(FLOW_START)");
  assert.match(d.querySelector("h2").textContent, /Whose stories are we keeping/);
  assert.match(d.querySelector(".bar").getAttribute("aria-label"), /Step 1 of 2/);
  assert.equal(d.querySelector("#n").disabled, true, "nothing chosen yet");
  d.querySelector('[data-w="family"]').click();
  assert.equal(w.eval("S.mode"), "family"); assert.equal(w.eval("S.step"), 6, "straight to who you're asking");
  assert.match(d.querySelector("h2").textContent, /Who are you asking/);
  assert.match(d.querySelector(".bar").getAttribute("aria-label"), /Step 2 of 2/);
  assert.equal(d.querySelector("#saying"), null, "no family-saying field at sign-up");
  const set = (sel, v) => { const i = d.querySelector(sel); i.value = v; i.dispatchEvent(new w.Event("input")); };
  assert.equal(d.querySelector("#n").disabled, true, "needs someone and a family name");
  set(".padd input", "Dad"); set("#myname", "Ada"); set("#name", "Okafor");
  assert.equal(d.querySelector("#n").disabled, false);
  d.querySelector("#n").click();
  assert.equal(w.eval("S.step"), 7);
  assert.deepEqual(JSON.parse(w.eval("JSON.stringify(S.people.map((p) => p.n))")), ["Dad"], "Dad was added without pressing Add");
  assert.equal(w.eval("S.me.name"), "Ada");
}));

test("back from the second screen returns to the first, then the landing page", () => withApp((w, d) => {
  w.eval("go(FLOW_START)"); d.querySelector('[data-w="family"]').click();
  d.querySelector("#b").click(); assert.equal(w.eval("S.step"), 8);
  d.querySelector("#b").click(); assert.equal(w.eval("S.step"), 0);
}));

test("Mine: one screen for your name, family, birth year and town, then your first question in large text", () => withApp((w, d) => {
  w.eval("go(FLOW_START)"); d.querySelector('[data-w="self"]').click();
  assert.equal(w.eval("S.mode"), "self"); assert.equal(w.eval("S.step"), 1);
  assert.equal(d.documentElement.style.fontSize, "115%", "large text from the start");
  assert.match(d.querySelector("h2").textContent, /What's your name/);
  assert.equal(d.querySelector("#n").textContent, "Done");
  const set = (sel, v) => { const i = d.querySelector(sel); i.value = v; i.dispatchEvent(new w.Event("input")); };
  set("#name", "Okafor"); assert.equal(d.querySelector("#n").disabled, true, "your own name is needed too");
  set("#myname", "Emeka"); set("#myborn", "19x64"); set("#town", "Onitsha");
  assert.equal(d.querySelector("#n").disabled, false);
  assert.equal(w.eval("selfPerson().n"), "Emeka", "you are one of the people"); assert.equal(w.eval("selfPerson().born"), "1964");
  w.eval('S.chapters = CHAPTERS.map((c) => c.id); clips = []'); d.querySelector("#n").click();
  assert.equal(w.eval("S.step"), 7, "no third screen");
  const card = d.querySelector(".nextup");
  assert.match(card.textContent, /Your first question/);
  assert.deepEqual([...card.querySelectorAll("button")].map((b) => b.textContent), ["Start answering", "Start with an old photo"]);
  assert.equal(d.querySelector(".owntell"), null);
  assert.equal(w.eval("questionFor(selfPerson(), personStats(selfPerson())).for"), undefined, "a question that suits anyone");
  assert.doesNotMatch(d.body.textContent, /Ask Emeka|we were small/);
}));

test("before the first recording: one sheet, one tick and one button; after that, recording starts straight away", () => withApp(async (w, d) => {
  w.eval('S.consent = { transcribe: false }; S.okAge = []');
  let p = w.eval('globalThis.__p = beforeRecording("Dad", false); __p');
  const dlg = d.querySelector('[role="dialog"]'); assert.match(dlg.textContent, /Before you record/);
  const go = dlg.querySelector("#brgo"), only = dlg.querySelector("#bronly");
  assert.equal(go.textContent, "Record and write it up"); assert.equal(only.textContent, "Record only");
  assert.equal(go.disabled, true, "the age tick comes first");
  const age = dlg.querySelector("#brage"); age.checked = true; age.dispatchEvent(new w.Event("change"));
  go.click(); assert.equal(await p, true);
  assert.equal(w.eval("S.consent.transcribe && S.consent.write"), true, "write-up agreed in the same tap");
  assert.equal(await w.eval('beforeRecording("Dad", false)'), true); assert.equal(d.querySelector('[role="dialog"]'), null, "nothing asked the second time");
  p = w.eval('beforeRecording("Aunty Ngozi", false)');
  const d2 = d.querySelector('[role="dialog"]'); assert.equal(d2.querySelector("#bronly"), null, "write-up isn't asked again"); assert.equal(d2.querySelector("#brgo").textContent, "Start recording");
  d2.querySelector("#brage").checked = true; d2.querySelector("#brage").dispatchEvent(new w.Event("change")); d2.querySelector("#brgo").click(); assert.equal(await p, true);
}));

test("Record only keeps the recording on the phone and doesn't ask again at the next recording", () => withApp(async (w, d) => {
  w.eval('S.consent = { transcribe: false }; S.okAge = ["Dad"]');
  const p = w.eval('beforeRecording("Dad", false)'); d.querySelector('[role="dialog"] #bronly').click();
  assert.equal(await p, true); assert.equal(w.eval("!!S.consent.transcribe"), false);
  assert.equal(await w.eval('beforeRecording("Dad", false)'), true); assert.equal(d.querySelector('[role="dialog"]'), null);
}));

test("Ask Dad opens the sitting and goes straight to recording", () => withApp(async (w, d) => {
  w.eval('S.step = 7; S.name = "Okafor"; S.people = [{ n: "Dad", rel: "parent", born: "" }]; S.okAge = []; clips = []; render(); navigator.mediaDevices = { getUserMedia: () => new Promise(() => {}) }; window.MediaRecorder = function () {}');
  d.querySelector(".nextup .cta").click(); await new Promise((r) => setTimeout(r, 0));
  assert.ok(w.eval("sitting"), "the sitting is open"); assert.equal(w.eval("autoRec"), false, "the flag is used once");
  assert.match(d.querySelector('[role="dialog"]').getAttribute("aria-label"), /Before you record/, "recording starts without a second button");
}));

test("Mine, after a story: one button to answer the next question, and + to ask someone else or tell an old photo", () => withApp((w, d) => {
  w.eval('S.mode = "self"; S.step = 7; S.name = "Okafor"; S.me.name = "Emeka"; ensureSelf(); S.people.push({ n: "Aunty Ngozi", born: "" }); clips = [{ id: "a", sid: "iv-1", who: "Emeka", q: "x", at: Date.now(), dur: 30, blob: new Blob(["a"], { type: "audio/webm" }), url: "blob:a", text: "We lived by the river." }]; render()');
  assert.match(d.querySelector(".nextslim small").textContent, /Your next question/);
  assert.equal(d.querySelector(".askdock .cta").textContent, "Answer the next question");
  d.querySelector(".askdock .plus").click();
  assert.deepEqual([...d.querySelectorAll(".addopt")].map((b) => b.textContent), ["Tell the story of an old photo", "Ask Aunty Ngozi", "Ask someone else", "Write a story"]);
}));

test("telling your own story: no coaching meant for an asker, and the recording check is about you", () => withApp(async (w, d) => {
  w.eval('S.mode = "self"; S.step = 7; S.name = "Okafor"; S.me.name = "Emeka"; S.chapters = ["parent"]; ensureSelf(); clips = []; render()');
  w.eval('applySitting([selfPerson().n]); pinnedQ = QUESTIONS.find((q) => q.tip && q.sensitive && !q.for); renderSit(document.getElementById("sit"))');
  const box = d.getElementById("sit");
  assert.equal(box.querySelector("h1").textContent, "Your story");
  assert.equal(box.querySelector(".whisper .tip"), null, "no tip for an asker");
  assert.match(box.querySelector("#fuh").textContent, /If you get stuck/);
  assert.match(box.querySelector(".warn").textContent, /Skip it if you'd rather/);
  w.eval('recordingPermission("Your voice will be saved on this phone.", true)');
  const dlg = d.querySelector('[role="dialog"]'); assert.match(dlg.textContent, /I'm 16 or older\./);
  dlg.querySelector(".btn").click(); await new Promise((r) => setTimeout(r, 0));
}));

test("someone part way through the old sign-up goes on to the people screen", () => withApp((w, d) => {
  w.eval('S.name = "Ade"; go(3)'); d.querySelector("#n").click();
  assert.equal(w.eval("S.step"), 6);
}));

test("the app shows only what it makes today, and Family has no heritage list", () => withApp((w, d) => {
  w.eval('S.step = 7; S.name = "Ade"; render()');
  const mk = d.createElement("div"); d.body.append(mk); w.__mk = mk; w.eval("renderMake(__mk)");
  assert.doesNotMatch(mk.textContent, /Storybook|Animated short/);
  assert.match(mk.querySelector(".bookempty").textContent, /Your first story goes here/, "an honest empty book, no preview of a magazine that isn't there");
  const fm = d.createElement("div"); d.body.append(fm); w.__fm = fm; w.eval("renderFamily(__fm)");
  assert.doesNotMatch(fm.textContent, /Heritage|Igbo|What you're making|Not listed/);
}));

test("an old backup that chose a storybook still restores", () => withApp((w) => {
  const fam = w.eval('JSON.stringify(Object.assign(fresh(), { name: "Ade", makes: ["magazine", "storybook", "short"] }))');
  const b = w.parseBackup(JSON.stringify({ app: "Tell Me Again", version: 1, recordings: [], family: JSON.parse(fam) }));
  assert.ok(b, "accepted");
}));

test("a new family gets the whole life spine; one made earlier gets work, money and moving added once", async () => {
  const fresh = app(); await fresh.ready;
  assert.equal(fresh.w.eval("JSON.stringify(S.chapters)"), fresh.w.eval("JSON.stringify(CHAPTERS.map((c) => c.id))"), "every topic on for a new family");
  await fresh.close();
  const old = app({ step: 7, name: "Ade", chapNew: 1, chapters: ["names", "home", "food", "us", "parent", "things"] }); await old.ready;
  const ch = old.w.eval("S.chapters");
  for (const id of ["work", "money", "journey", "travel", "turns", "hard"]) assert.ok(ch.includes(id), id);
  assert.ok(!ch.includes("faith") && !ch.includes("nation"), "topics they left off stay off");
  assert.equal(old.w.eval("S.chapNew"), 2);
  await old.close();
  const chose = app({ step: 7, name: "Ade", chapNew: 2, chapters: ["names"] }); await chose.ready;
  assert.equal(chose.w.eval("JSON.stringify(S.chapters)"), '["names"]', "a family that has already had the new topics keeps its own choice");
  await chose.close();
});
