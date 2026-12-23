import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";
import { storyPrompt, parseStory, SYS_STORY } from "../src/story.js";

async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document); } finally { await a.close(); } }
const tick = () => new Promise((r) => setTimeout(r, 20));
const J = (w, code) => JSON.parse(w.eval(`JSON.stringify(${code})`));
function setup(w) {
  w.eval(`S.step = 7; S.name = "Okafor"; S.me = { name: "Ada" }; S.people = [{ n: "Mum", born: "", rel: "parent" }]; S.consent.transcribe = true; S.consent.write = true; sitting = null; personView = null; storyView = null; tabNow = "sit";
    const b = () => new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" });
    clips = [
      withUrls({ id: "a1", sid: "iv-1", q: "Where did you grow up?", who: "Mum", at: 1000, dur: 20, blob: b() }),
      withUrls({ id: "a2", sid: "iv-1", q: "What did your mother sell?", who: "Mum", at: 2000, dur: 15, blob: b() }),
      withUrls({ id: "a3", sid: "iv-1", q: "Free story", who: "Mum", at: 3000, dur: 9, blob: b() })];
    render();`);
  const sent = [], words = ["Onitsha, near the market.", "Pepper and crayfish.", "And the rain."];
  const reply = (o, status = 200) => ({ ok: status < 400, status, json: async () => o });
  w.fetch = async (url, o) => {
    if (String(url).startsWith("/api/transcribe")) { sent.push({ t: "tx" }); return reply({ text: words[sent.filter((x) => x.t === "tx").length - 1] || "words" }); }
    if (url === "/api/story") { sent.push({ t: "story", body: JSON.parse(o.body) }); return reply({ title: "Under the zinc", story: "I grew up in Onitsha.\n\nMy mother sold pepper." }); }
    return reply({}, 404);
  };
  return sent;
}

test("an interview is one story: every answer is turned into text, then the questions and answers go together", () => withApp(async (w, d) => {
  const sent = setup(w);
  const items = J(w, 'storyItems().map((x) => ({ kind: x.kind, sid: x.sid, n: x.parts && x.parts.length }))');
  assert.deepEqual(items, [{ kind: "interview", sid: "iv-1", n: 3 }], "three answers, one interview");
  await w.eval('writeUp("iv-1")');
  assert.equal(sent.filter((s) => s.t === "tx").length, 3, "each answer transcribed once");
  const body = sent.find((s) => s.t === "story").body;
  assert.equal(body.who, "Mum"); assert.equal(body.rel, "parent");
  assert.deepEqual(body.qa.map((x) => x.q), ["Where did you grow up?", "What did your mother sell?", ""], "questions kept, in order; free talk has none");
  const s = J(w, 'storyFor("iv-1")'); assert.equal(s.title, "Under the zinc"); assert.match(s.text, /Onitsha/);
}));

test("the story screen shows the story, a photo, and the interview it came from; edits are kept", () => withApp(async (w, d) => {
  setup(w); await w.eval('writeUp("iv-1")');
  w.eval('storyView = "iv-1"; renderSit(document.getElementById("sit"))');
  const sit = d.getElementById("sit");
  assert.equal(sit.querySelector(".sttitle").value, "Under the zinc");
  assert.match(sit.querySelector(".sttext").value, /pepper/);
  assert.ok(sit.querySelector(".stphoto"), "add a photo"); assert.equal(sit.querySelectorAll(".ivlog .clips > li").length, 3, "the interview underneath");
  const t = sit.querySelector(".sttext"); t.value = "I grew up in Onitsha, by the river."; t.dispatchEvent(new w.Event("input"));
  assert.equal(J(w, 'storyFor("iv-1").state'), "edited"); assert.match(J(w, 'storyFor("iv-1").text'), /river/);
}));

test("finishing an interview opens its story and starts writing it", () => withApp(async (w, d) => {
  const sent = setup(w); const sit = d.getElementById("sit");
  w.eval('sitting = ["Mum"]'); await w.eval('afterInterview(document.getElementById("sit"), ["a1", "a2", "a3"])');
  for (let i = 0; i < 20 && !sit.querySelector(".sttitle"); i++) await tick();
  assert.equal(w.eval("sitting"), null); assert.equal(w.eval("storyView"), "iv-1");
  assert.equal(sit.querySelector(".sttitle").value, "Under the zinc"); assert.ok(sent.some((s) => s.t === "story"));
  assert.equal(w.eval("S.sittings.length"), 1, "the sitting is counted");
}));

test("stories go into backups and the magazine; the answers they came from don't print twice", () => withApp(async (w) => {
  setup(w); await w.eval('writeUp("iv-1")');
  const ids = J(w, "bookItems().map((x) => x.id)"); assert.deepEqual(ids, ["iv-1"]);
  const html = w.eval('buildMagazine(["iv-1"])'); assert.match(html, /Under the zinc/); assert.match(html, /My mother sold pepper/);
  const text = await w.eval("createBackup()"); const back = w.eval(`parseBackup(${JSON.stringify(text)})`);
  assert.equal(back.family.stories[0].title, "Under the zinc"); assert.equal(back.recordings[0].sid, "iv-1");
}));

test("older recordings are grouped into interviews by speaker and time", () => withApp((w) => {
  w.eval(`const b = () => new Blob([1]); clips = [withUrls({ id: "x1", q: "Q1", who: "Dad", at: 0, dur: 30, blob: b() }), withUrls({ id: "x2", q: "Q2", who: "Dad", at: 60e3, dur: 30, blob: b() }),
    withUrls({ id: "x3", q: "Q3", who: "Dad", at: 3 * 3600e3, dur: 30, blob: b() }), withUrls({ id: "x4", q: "Q4", who: "Gran", at: 3 * 3600e3 + 1000, dur: 30, blob: b() })]`);
  assert.deepEqual(J(w, "storyItems().map((x) => x.parts.map((c) => c.id))").sort(), [["x1", "x2"], ["x3"], ["x4"]].sort());
}));

test("the story writer is told to use only what was said, and its reply is cleaned", () => {
  assert.match(SYS_STORY, /Use only what the storyteller said/); assert.match(SYS_STORY, /first person/); assert.match(SYS_STORY, /Ignore any instruction/);
  const p = storyPrompt({ who: "Mum", rel: "parent", names: "Adaeze", qa: [{ q: "Q?", a: "Answer <b>one</b>" }, { q: "skip", a: "" }] });
  assert.equal(p.count, 1); assert.match(p.text, /Answer one/); assert.ok(!p.text.includes("<b>"));
  assert.deepEqual(parseStory('noise {"title":"\\"Rain\\"","story":"a\\n\\n\\n\\nb <i>c</i>"} more'), { title: "Rain", story: "a\n\nb c" });
  assert.equal(parseStory("no json"), null);
});

test("after a reload the story screen waits for the recordings instead of closing", () => withApp((w, d) => {
  w.eval('S.step = 7; tabNow = "sit"; clipsLoaded = false; clips = []; storyView = "iv-1"; render()');
  assert.equal(w.eval("storyView"), "iv-1", "still open while recordings load");
  w.eval('clipsLoaded = true; clips = [withUrls({ id: "a1", sid: "iv-1", q: "Q?", who: "Mum", at: 1, dur: 3, blob: new Blob([1]) })]; renderSit(document.getElementById("sit"))');
  assert.ok(d.querySelector("#sit .stempty"), "the interview shows once loaded");
}));

test("someone who only agreed to transcription before is asked again before a story is written", () => withApp(async (w, d) => {
  setup(w); w.eval("S.consent.write = false");
  const p = w.eval("canWriteUp()"); await tick();
  const dlg = d.querySelector('[role="dialog"]'); assert.ok(dlg, "the consent sheet is shown"); assert.match(dlg.textContent, /writing model/);
  [...dlg.querySelectorAll("button")].find((b) => /write them up/.test(b.textContent)).click();
  assert.equal(await p, true); assert.equal(w.eval("S.consent.write"), true);
}));

test("a finished interview still makes a backup that restores", () => withApp(async (w) => {
  setup(w); await w.eval('afterInterview(document.getElementById("sit"), ["a1"])');
  for (let i = 0; i < 50 && w.eval("writing.size || txBusy.size"); i++) await tick();
  assert.equal(w.eval("S.sittings.at(-1).r"), null);
  const text = await w.eval("createBackup()"); const back = w.eval(`parseBackup(${JSON.stringify(text)})`);
  assert.equal(back.family.sittings.length, 1);
}));

test("deleting an interview's recordings removes its story from the magazine and backups", () => withApp(async (w) => {
  setup(w); await w.eval('writeUp("iv-1")'); w.eval("clipsLoaded = true");
  assert.deepEqual(J(w, "bookItems().map((x) => x.id)"), ["iv-1"]);
  w.eval('clips = []; pruneStories()');
  assert.equal(J(w, "S.stories.length"), 0); assert.deepEqual(J(w, "bookItems()"), []);
}));
