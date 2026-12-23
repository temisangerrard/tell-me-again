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

test("sign-up is three screens: whose stories, your family's name, then who to ask", () => withApp((w, d) => {
  w.eval("go(FLOW[0])");
  assert.match(d.querySelector("h2").textContent, /Whose stories are we keeping/);
  assert.match(d.querySelector(".bar").getAttribute("aria-label"), /Step 1 of 3/);
  assert.equal(d.querySelector("#n").disabled, true, "nothing chosen yet");
  d.querySelector('[data-w="family"]').click();
  assert.equal(w.eval("S.mode"), "family"); assert.equal(w.eval("S.step"), 1, "choosing goes straight on");
  assert.equal(d.querySelector("#saying"), null, "no family-saying field at sign-up");
  assert.match(d.querySelector(".bar").getAttribute("aria-label"), /Step 2 of 3/);
  const nm = d.querySelector("#name"); nm.value = "Ade"; nm.dispatchEvent(new w.Event("input"));
  d.querySelector("#n").click();
  assert.equal(w.eval("S.step"), 6, "on to the people screen");
  assert.match(d.querySelector(".bar").getAttribute("aria-label"), /Step 3 of 3/);
  assert.match(d.querySelector("h2").textContent, /Whose stories/);
  d.querySelector("#b").click(); assert.equal(w.eval("S.step"), 1, "back returns to the name screen");
  d.querySelector("#b").click(); assert.equal(w.eval("S.step"), 8, "and back again to the first question");
  d.querySelector("#b").click(); assert.equal(w.eval("S.step"), 0, "and then the landing page");
}));

test("Mine: your name first, your birth year, anyone else to ask, then a home with your first question in large text", () => withApp((w, d) => {
  w.eval("go(FLOW[0])"); d.querySelector('[data-w="self"]').click();
  assert.equal(w.eval("S.mode"), "self");
  assert.equal(d.documentElement.style.fontSize, "115%", "large text from the start");
  assert.match(d.querySelector("h2").textContent, /What's your name/);
  const set = (sel, v) => { const i = d.querySelector(sel); i.value = v; i.dispatchEvent(new w.Event("input")); };
  set("#name", "Okafor"); assert.equal(d.querySelector("#n").disabled, true, "your own name is needed too");
  set("#myname", "Emeka"); assert.equal(d.querySelector("#n").disabled, false);
  d.querySelector("#n").click();
  assert.match(d.querySelector("h2").textContent, /Anyone you'd like to ask too/);
  set("#myborn", "19x64"); assert.equal(w.eval("selfPerson().born"), "1964");
  assert.equal(w.eval("selfPerson().n"), "Emeka", "you are one of the people");
  assert.equal(d.querySelectorAll(".plist li").length, 0, "you aren't listed as someone to ask");
  const add = d.querySelector(".padd input"); add.value = "Aunty Ngozi"; d.querySelector(".padd .btn").click();
  assert.deepEqual([...d.querySelectorAll(".plist .pn")].map((x) => x.textContent), ["Aunty Ngozi"]);
  w.eval('S.chapters = CHAPTERS.map((c) => c.id); clips = []'); d.querySelector("#n").click();
  assert.equal(w.eval("S.step"), 7);
  const card = d.querySelector(".nextup");
  assert.match(card.textContent, /Your first question/);
  assert.deepEqual([...card.querySelectorAll("button")].map((b) => b.textContent), ["Start answering", "Start with an old photo"]);
  assert.match(d.querySelector(".askothers").textContent, /Aunty Ngozi/, "the others are one tap away");
  assert.equal(d.querySelector(".owntell"), null);
  assert.equal(w.eval("questionFor(selfPerson(), personStats(selfPerson())).for"), undefined, "a question that suits anyone");
  assert.doesNotMatch(d.body.textContent, /Ask Emeka|we were small/);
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
