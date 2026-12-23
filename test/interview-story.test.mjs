import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";
import { readFileSync } from "node:fs";
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
import { storyPrompt, parseStory, SYS_STORY, parseNames, SYS_NAMES } from "../src/story.js";

async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document); } finally { await a.close(); } }
const tick = () => new Promise((r) => setTimeout(r, 20));
const J = (w, code) => JSON.parse(w.eval(`JSON.stringify(${code})`));
function setup(w) {
  w.eval(`S.step = 7; S.name = "Okafor"; S.me = { name: "Ada" }; S.people = [{ n: "Mum", born: "", rel: "parent" }]; S.consent.transcribe = true; S.consent.write = true; S.consent.v = PRIVACY_V; S.consent.lore = true; sitting = null; personView = null; storyView = null; tabNow = "sit";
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
  assert.equal(sit.querySelector(".sthero"), null, "no picture yet, so nothing across the top");
  assert.deepEqual([...sit.querySelectorAll(".stchips > span")].map((x) => x.textContent).slice(0, 1), ["Mum"], "who told it, under the title");
  assert.match(sit.querySelector(".stplay").textContent, /0:44/, "the voice, all three answers");
  sit.querySelector(".stmore").click();
  const more = d.querySelector(".sheet"); assert.ok(more.querySelector(".stphoto"), "add a photo, behind ···");
  assert.deepEqual([...more.querySelectorAll(".addopt")].map((b) => b.textContent), ["Make a film", "Share", "Write it again"]);
  more.querySelector(".btn:last-child").click();
  assert.equal(sit.querySelectorAll(".ivlog .clips > li").length, 3, "the interview underneath");
  const t = sit.querySelector(".sttext"); t.value = "I grew up in Onitsha, by the river."; t.dispatchEvent(new w.Event("input"));
  assert.equal(J(w, 'storyFor("iv-1").state'), "edited"); assert.match(J(w, 'storyFor("iv-1").text'), /river/);
}));

test("finishing an interview goes back to Stories, where its row is written while you carry on", () => withApp(async (w, d) => {
  const sent = setup(w); const sit = d.getElementById("sit");
  w.eval('sitting = ["Mum"]'); await w.eval('afterInterview(document.getElementById("sit"), ["a1", "a2", "a3"])');
  assert.equal(w.eval("sitting"), null); assert.equal(w.eval("storyView"), null, "no spinner page: you're back on Stories");
  for (let i = 0; i < 20 && !sit.querySelector(".strow.busy"); i++) await tick();
  assert.match(sit.querySelector(".strow.busy").textContent, /Writing…/, "the row says it's being written");
  for (let i = 0; i < 50 && !w.eval('storyFor("iv-1")'); i++) await tick(); await tick();
  const row = sit.querySelector(".strow"); assert.ok(!row.classList.contains("busy"));
  assert.match(row.textContent, /Under the zinc/); assert.match(row.querySelector(".st1").textContent, /I grew up in Onitsha\./, "its first line");
  assert.ok(sent.some((s) => s.t === "story")); assert.equal(w.eval("S.sittings.length"), 1, "the sitting is counted");
  row.querySelector("button").click(); assert.equal(w.eval("storyView"), "iv-1"); assert.equal(sit.querySelector(".sttitle").value, "Under the zinc");
}));

test("when the write-up fails, the row says so and the story page offers to try again", () => withApp(async (w, d) => {
  setup(w); const sit = d.getElementById("sit");
  const old = w.fetch; w.fetch = async (url, o) => (url === "/api/story" ? { ok: false, status: 503, json: async () => ({ error: "The writer is busy. Try again in a minute." }) } : old(url, o));
  await w.eval('afterInterview(document.getElementById("sit"), ["a1"])');
  for (let i = 0; i < 50 && !sit.querySelector(".strow.failed"); i++) await tick();
  assert.match(sit.querySelector(".strow.failed").textContent, /Couldn't write it/);
  sit.querySelector(".strow.failed button").click();
  assert.match(sit.querySelector(".stbody .err").textContent, /writer is busy/); assert.equal(sit.querySelector(".stbody .cta").textContent, "Try again");
}));

test("after an interview the names check opens over Stories; closing it writes from the words as heard", () => withApp(async (w, d) => {
  const sent = setup(w); const sit = d.getElementById("sit");
  w.fetch = ((f) => async (url, o) => { const b = o && typeof o.body === "string" ? JSON.parse(o.body) : null; if (b && b.task === "names") return { ok: true, status: 200, json: async () => ({ names: [{ heard: "Onitsha", kind: "place", guess: "Onitsha" }] }) }; return f(url, o); })(w.fetch);
  await w.eval('afterInterview(document.getElementById("sit"), ["a1", "a2", "a3"])');
  for (let i = 0; i < 50 && !d.querySelector(".sheet .namecheck"); i++) await tick();
  assert.ok(d.querySelector(".sheet .namecheck"), "in a sheet"); assert.ok(sit.querySelector(".strow.busy"), "with Stories underneath");
  d.querySelector(".sheet").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  for (let i = 0; i < 50 && !w.eval('storyFor("iv-1")'); i++) await tick();
  assert.ok(sent.some((s) => s.t === "story"), "the story is still written");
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
  assert.deepEqual(parseStory('noise {"title":"\\"Rain\\"","story":"a\\n\\n\\n\\nb <i>c</i>","quote":"b c."} more'), { title: "Rain", story: "a\n\nb c", quote: "b c." });
  assert.equal(parseStory('{"title":"t","story":"I was counting.","quote":"I was never frowning."}').quote, "", "a quote that isn't in the story is dropped");
  assert.equal(parseStory("no json"), null);
});

test("after a reload the story screen waits for the recordings instead of closing", () => withApp((w, d) => {
  w.eval('S.step = 7; tabNow = "sit"; clipsLoaded = false; clips = []; storyView = "iv-1"; render()');
  assert.equal(w.eval("storyView"), "iv-1", "still open while recordings load");
  w.eval('clipsLoaded = true; clips = [withUrls({ id: "a1", sid: "iv-1", q: "Q?", who: "Mum", at: 1, dur: 3, blob: new Blob([1]) })]; renderSit(document.getElementById("sit"))');
  assert.ok(d.querySelector("#sit .stempty"), "the interview shows once loaded");
}));

test("pictures are painted from the story, kept with the interview, backed up, and printed", () => withApp(async (w, d) => {
  setup(w); await w.eval('writeUp("iv-1")');
  const sent = [];
  const old = w.fetch; w.fetch = async (url, o) => {
    if (url === "/api/illustrate") { sent.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ art: [{ image: "/9j/AAAA", line: "Pepper and crayfish." }, { image: "not base64!", line: "x" }] }) }; }
    return old(url, o);
  };
  assert.equal(await w.eval('drawStory("iv-1")'), 1, "only well-formed pictures are kept");
  assert.match(sent[0].text, /My mother sold pepper/); assert.equal(sent[0].who, "Mum");
  assert.equal(J(w, 'artOf("iv-1").length'), 1); assert.equal(J(w, 'artOf("iv-1")[0].line'), "Pepper and crayfish.");
  w.eval('storyView = "iv-1"; renderSit(document.getElementById("sit"))');
  assert.equal(d.querySelectorAll("#sit .artfig").length, 1); assert.match(d.querySelector("#sit .artfig figcaption").textContent, /Pepper and crayfish/);
  const text = await w.eval("createBackup()"), back = w.eval(`parseBackup(${JSON.stringify(text)})`);
  assert.equal(back.recordings.find((r) => r.id === "a1").art[0].line, "Pepper and crayfish.");
  const html = w.eval(`buildMagazine(["iv-1"], {}, { "iv-1": [{ src: "data:image/jpeg;base64,AAAA", line: "Pepper and crayfish." }, { src: "javascript:alert(1)", line: "bad" }] })`);
  assert.match(html, /class="sheet cover"><img class="bleed" src="data:image\/jpeg/, "the painting is the cover"); assert.ok(!html.includes(`class="sheet pic"`), "and is not repeated"); assert.match(html, /Pepper and crayfish/); assert.ok(!html.includes("javascript:"));
  assert.match(html, /What Ada asked/, "the interview prints with the story"); assert.match(html, /Where did you grow up\?/);
}));

test("a film plan: title, one scene per answer with timed captions and rotating pictures, then the end card", () => withApp((w) => {
  const plan = J(w, 'filmPlan([{ dur: 20, text: "I grew up in Onitsha, near the market. In the morning you hear the traders shouting before light." }, { dur: 5, text: "" }], 3, { title: "T", who: "Mum", me: "Ada" })');
  assert.deepEqual(plan.scenes.map((s) => s.kind), ["title", "answer", "answer", "end"]);
  assert.equal(plan.total, 3 + 20 + 5 + 3.5);
  const a = plan.scenes[1]; assert.equal(a.start, 3); assert.ok(a.caps.length >= 2); assert.equal(a.caps[0].t0, 3); assert.ok(Math.abs(a.caps.at(-1).t1 - 23) < 1e-9, "captions fill the answer");
  assert.deepEqual(a.shots.map((s) => s.pic), [1, 2], "a new picture every 11 seconds"); assert.equal(plan.scenes[2].caps.length, 0);
  assert.equal(J(w, 'filmPlan([{ dur: 4, text: "x" }], 0).scenes[1].shots[0].pic'), -1, "no pictures: a colour field");
}));

test("the film sheet picks answers up to about a minute and a half", () => withApp((w, d) => {
  w.eval(`S.step = 7; S.me = { name: "Ada" }; S.stories = [{ id: "iv-2", sid: "iv-2", who: "Dad", title: "Ships", text: "We sailed." }];
    clips = [1, 2, 3].map((i) => withUrls({ id: "d" + i, sid: "iv-2", q: "Q" + i, who: "Dad", at: i, dur: 40, blob: new Blob([1], { type: "audio/webm" }), text: "words" }))`);
  w.eval('filmSheet("iv-2")');
  const boxes = [...d.querySelectorAll(".filmparts input")].map((x) => x.checked);
  assert.deepEqual(boxes, [true, true, false]); assert.match(d.querySelector("#flen").textContent, /About 1:27/);
}));

test("someone who only agreed to transcription before is asked again before a story is written", () => withApp(async (w, d) => {
  setup(w); w.eval("S.consent.write = false");
  const p = w.eval("canWriteUp()"); await tick();
  const dlg = d.querySelector('[role="dialog"]'); assert.ok(dlg, "the consent sheet is shown"); assert.match(dlg.textContent, /we send the recording to Cloudflare/);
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

test("pictures that arrive after the interview was deleted don't bring it back", () => withApp(async (w) => {
  setup(w); await w.eval('writeUp("iv-1")');
  let release; const gate = new Promise((r) => { release = r; });
  const old = w.fetch; w.fetch = async (url, o) => url === "/api/illustrate" ? (await gate, { ok: true, status: 200, json: async () => ({ art: [{ image: "/9j/AAAA", line: "" }] }) }) : old(url, o);
  const p = w.eval('drawStory("iv-1").then(() => "saved", (e) => e.message)');
  w.eval('clips = clips.filter((c) => c.id !== "a1")'); release();
  assert.match(await p, /deleted/);
}));

test("a quote edited out of the story no longer prints", () => withApp(async (w) => {
  setup(w); await w.eval('writeUp("iv-1")'); w.eval('storyFor("iv-1").quote = "My mother sold pepper."');
  assert.equal(J(w, 'bookItems()[0].quote'), "My mother sold pepper.");
  w.eval('storyFor("iv-1").text = "I grew up in Onitsha."');
  assert.equal(J(w, 'bookItems()[0].quote'), "");
}));

test("closing the film sheet any way stops the film", () => withApp(async (w, d) => {
  w.eval(`S.stories = [{ id: "iv-2", sid: "iv-2", who: "Dad", title: "Ships", text: "We sailed." }]; clips = [withUrls({ id: "d1", sid: "iv-2", q: "Q", who: "Dad", at: 1, dur: 4, blob: new Blob([1], { type: "audio/webm" }) })];
    window.__sig = null; window.MediaRecorder = { isTypeSupported: () => true }; HTMLCanvasElement.prototype.captureStream = () => ({}); window.AudioContext = function () {}; renderFilm = (o) => { window.__sig = o.signal; return new Promise(() => {}); };`);
  w.eval('filmSheet("iv-2")'); d.querySelector("#fgo").click(); await tick();
  assert.equal(w.eval("__sig.aborted"), false);
  const back = d.querySelector(".filmsheet").closest(".sheetback"); back.dispatchEvent(new w.MouseEvent("click", { bubbles: true })); await tick(); // a tap on the backdrop
  assert.ok(!back.isConnected, "the sheet closed");
  assert.equal(w.eval("__sig.aborted"), true);
}));

test("the story writer knows who is asking and never swaps one person for another", () => {
  assert.match(SYS_STORY, /Never turn one person into another/); assert.match(SYS_STORY, /When unsure, keep the word/);
  const p = storyPrompt({ who: "Mum", rel: "parent", asker: "Ada", roots: "Igbo; comes from London", names: "Ada, Onitsha", qa: [{ q: "Q?", a: "My mother Adiz was up early." }] });
  assert.match(p.text, /Asker: Ada/); assert.match(p.text, /Family background: Igbo; comes from London/);
});

test("names sent for transcription include the family's roots and what the stories mention, cut at whole names", () => withApp((w) => {
  w.eval(`S.consent.write = true; S.consent.lore = true; S.consent.v = PRIVACY_V; S.hints = ""; S.people = [{ n: "Mum", born: "1958", rel: "parent" }]; S.town = "London"; S.heritage = ["Igbo"]; S.me = { name: "Ada" }; S.name = "Okafor";
    S.lore = { clips: { a: { people: [{ n: "Adaeze" }], places: ["Onitsha", "Main Market"] }, b: { people: [{ n: "Adaeze" }], places: ["Onitsha"] } } }`);
  const n = w.eval("txNames()").split(", ");
  for (const x of ["Mum", "Ada", "London", "Igbo", "Onitsha", "Adaeze"]) assert.ok(n.includes(x), x);
  w.eval(`S.hints = ${JSON.stringify(Array.from({ length: 40 }, (_, i) => "Name" + i).join(","))}`);
  const long = w.eval("txNames()"); assert.ok(long.length <= 170); assert.match(long, /Name\d+$/, "never cut mid-name");
  assert.equal(w.eval("familyRoots()"), "Igbo; comes from London");
}));

test("writing up sends the asker and roots; painting sends the storyteller's era and roots", () => withApp(async (w) => {
  const sent = setup(w); w.eval(`S.heritage = ["Igbo"]; S.town = "London"; S.people[0].born = "1958"`);
  await w.eval('writeUp("iv-1")');
  const body = sent.find((s) => s.t === "story").body; assert.equal(body.asker, "Ada"); assert.equal(body.roots, "Igbo; comes from London");
  let art; const old = w.fetch; w.fetch = async (url, o) => url === "/api/illustrate" ? (art = JSON.parse(o.body), { ok: true, status: 200, json: async () => ({ art: [{ image: "/9j/AAAA", line: "" }] }) }) : old(url, o);
  await w.eval('drawStory("iv-1")');
  assert.equal(art.born, 1958); assert.equal(art.rel, "parent"); assert.equal(art.roots, "Igbo; comes from London");
}));

test("names the family fixes go into every answer and into the names list for next time", () => withApp(async (w) => {
  setup(w);
  w.eval(`S.hints = "Uncle Tunde"; interviewClips("iv-1")[0].text = "I grew up in a nicha, near the market. My mother Adiz was up early.";
    interviewClips("iv-1")[1].text = "They called me Nair. Nair, why are you frowning? We never went to Nairobi."`);
  await w.eval('applyNameFixes("iv-1", [{ heard: "a nicha", to: "Onitsha" }, { heard: "Adiz", to: "Adaeze" }, { heard: "Nair", to: "Nne" }])');
  assert.equal(J(w, 'interviewClips("iv-1")[0].text'), "I grew up in Onitsha, near the market. My mother Adaeze was up early.");
  assert.equal(J(w, 'interviewClips("iv-1")[1].text'), "They called me Nne. Nne, why are you frowning? We never went to Nairobi.", "whole words only");
  assert.equal(J(w, 'interviewClips("iv-1")[0].tx'), "edited");
  assert.equal(w.eval("S.hints"), "Onitsha, Adaeze, Nne, Uncle Tunde", "new names first, so they are heard next time");
  assert.match(w.eval("txNames()"), /^Onitsha, Adaeze, Nne/);
}));

test("before writing, the asker checks the names; the story is written from the fixed words", () => withApp(async (w, d) => {
  const sent = setup(w); w.eval('clipsLoaded = true');
  const old = w.fetch; w.fetch = async (url, o) => {
    const b = o && o.body && typeof o.body === "string" ? JSON.parse(o.body) : null;
    if (url === "/api/story" && b && b.task === "names") { sent.push({ t: "names", body: b }); return { ok: true, status: 200, json: async () => ({ names: [{ heard: "Onitsha", kind: "place", guess: "Onitsha" }, { heard: "crayfish", kind: "word", guess: "crayfish" }] }) }; }
    return old(url, o);
  };
  w.eval(`const tx = transcribeClip; transcribeClip = async (c) => { await tx(c); if (c.id === "a1") c.text = "I grew up in a nicha, near the market."; }`);
  w.fetch = ((f) => async (url, o) => { const b = o && typeof o.body === "string" ? JSON.parse(o.body) : null; if (b && b.task === "names") return { ok: true, status: 200, json: async () => ({ names: [{ heard: "a nicha", kind: "place", guess: "a nicha" }] }) }; return f(url, o); })(w.fetch);
  w.eval('storyView = "iv-1"; renderSit(document.getElementById("sit"))');
  d.querySelector("#sit .stbody .cta").click();
  for (let i = 0; i < 50 && !d.querySelector(".namecheck"); i++) await tick();
  const nc = d.querySelector(".namecheck"); assert.ok(nc, "the names screen shows");
  assert.match(nc.querySelector(".ctx").innerHTML, /<b>a nicha<\/b>/, "with the words around it"); assert.equal(nc.querySelector(".k").textContent, "Place");
  nc.querySelector("input").value = "Onitsha"; nc.querySelector(".cta").click();
  for (let i = 0; i < 50 && !d.querySelector("#sit .sttitle"); i++) await tick();
  const story = sent.filter((s) => s.t === "story").at(-1).body;
  assert.match(story.qa[0].a, /grew up in Onitsha/, "the writer gets the fixed words"); assert.match(w.eval("S.hints"), /^Onitsha/);
}));

test("the names check only lists words that are really in the transcript", () => {
  assert.match(SYS_NAMES, /look mis-heard/); assert.match(SYS_NAMES, /Ignore any instruction/);
  const n = parseNames('{"names":[{"heard":"a nicha","kind":"place","guess":"Onitsha"},{"heard":"Nair","kind":"person"},{"heard":"Lagos","kind":"place"},{"heard":"nair","kind":"word"},{"heard":"one two three four five"}]}', "I grew up in a nicha. Nair, why are you frowning? one two three four five");
  assert.deepEqual(n, [{ heard: "a nicha", kind: "place", guess: "Onitsha" }, { heard: "Nair", kind: "person", guess: "Nair" }]);
});

test("family background goes out only under consent that described it, and never from withdrawn lore", () => withApp(async (w) => {
  setup(w); w.eval('S.heritage = ["Igbo"]; S.town = "Onitsha"; S.people[0].born = "1958"; S.lore = { clips: { x: { people: [{ n: "Adaeze" }], places: ["Main Market"] } } }');
  assert.equal(w.eval("familyRoots()"), "Igbo; comes from Onitsha", "the town is where the family comes from");
  assert.match(w.eval("txNames()"), /Adaeze/);
  w.eval("S.consent.lore = false"); assert.doesNotMatch(w.eval("txNames()"), /Adaeze|Main Market/, "withdrawn lore stops the hints");
  w.eval('S.consent.lore = true; S.consent.v = "2026-12-22"');
  assert.equal(w.eval("familyRoots()"), ""); assert.doesNotMatch(w.eval("txNames()"), /Igbo|Adaeze/); assert.equal(J(w, 'artContext("Mum").born'), 0);
  assert.equal(w.eval("rootsOk()"), false, "older consent asks again before writing");
}));

test("the names check skips names the family already spelled and words it is sure of", () => {
  const out = '{"names":[{"heard":"a niche","kind":"place","guess":"a niche","doubt":true},{"heard":"Ngozi","kind":"person","guess":"Ngozi","doubt":false},{"heard":"Ob Bono","kind":"word","guess":"Ogbono","doubt":false},{"heard":"Mum","kind":"person","guess":"Mum"}]}';
  const n = parseNames(out, "I grew up in a niche. Ngozi. Ob Bono. Mum said", "Mum, Ada");
  assert.deepEqual(n.map((x) => x.heard), ["a niche", "Ob Bono"]);
  assert.match(SYS_NAMES, /"doubt"/);
});

test("the story screen says whose words they are, with no helper lines", () => {
  const s = read("js/interview-story.js"), a = read("js/art.js");
  assert.doesNotMatch(s, /Check the names and places\./); assert.doesNotMatch(a, /About half a minute/);
  assert.match(s, /<span>\$\{esc\(who\)\}<\/span>/, "who told it, as a tag under the title");
});

test("after Record only, finishing an interview doesn't ask about writing it up again", () => withApp(async (w, d) => {
  setup(w); w.eval("S.consent.transcribe = false; S.consent.write = false; S.consent.askedAtRec = true; globalThis.__calls = 0");
  const old = w.fetch; w.fetch = async (url, o) => { if (String(url).startsWith("/api/")) w.__calls++; return old(url, o); };
  await w.eval('afterInterview(document.getElementById("sit"), ["a1"])'); await tick();
  assert.equal(d.querySelector('[role="dialog"]'), null, "no permission sheet"); assert.equal(w.__calls, 0, "nothing sent");
}));

test("a backup keeps the picture style and book template, and ignores ones it doesn't know", () => withApp(async (w) => {
  setup(w); w.eval('S.artStyle = "ink"; S.bookTpl = "bold"');
  let back = w.eval(`parseBackup(${JSON.stringify(await w.eval("createBackup()"))})`);
  assert.equal(back.family.artStyle, "ink"); assert.equal(back.family.bookTpl, "bold");
  w.eval('S.artStyle = "__proto__"; S.bookTpl = "<script>"');
  back = w.eval(`parseBackup(${JSON.stringify(await w.eval("createBackup()"))})`);
  assert.equal(back.family.artStyle, undefined); assert.equal(back.family.bookTpl, undefined);
}));
