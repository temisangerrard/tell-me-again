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

test("sign-up is two screens: your family's name, then whose stories to keep", () => withApp((w, d) => {
  w.eval("go(1)");
  assert.equal(d.querySelector("#saying"), null, "no family-saying field at sign-up");
  assert.match(d.querySelector(".bar").getAttribute("aria-label"), /Step 1 of 2/);
  const nm = d.querySelector("#name"); nm.value = "Ade"; nm.dispatchEvent(new w.Event("input"));
  d.querySelector("#n").click();
  assert.equal(w.eval("S.step"), 6, "straight to the people screen");
  assert.match(d.querySelector(".bar").getAttribute("aria-label"), /Step 2 of 2/);
  assert.match(d.querySelector("h2").textContent, /Whose stories/);
  d.querySelector("#b").click();
  assert.equal(w.eval("S.step"), 1, "back returns to the name screen");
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
