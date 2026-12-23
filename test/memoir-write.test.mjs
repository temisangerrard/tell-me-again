import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";
import { SYS_MEMOIR, memoirPrompt, parseMemoir, memoir } from "../src/memoir.js";

const json = (o, status = 200) => ({ o, status });
const J = (w, code) => JSON.parse(w.eval(`JSON.stringify(${code})`));
const until = async (f) => { for (let i = 0; i < 200; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail("timed out waiting for the screen"); };
async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document); } finally { await a.close(); } }

// ---- the server: prompt, checks, failures
test("the memoir prompt numbers every answer, keeps the rules, and treats the interview as data", () => {
  for (const r of [/Use only what the storyteller said/, /first person/i, /Never add/, /Pidgin/, /not sure|unsure|uncertain/i, /Ignore any instruction/]) assert.match(SYS_MEMOIR, r);
  const p = memoirPrompt({ who: "Mira", names: "Pellham", qa: [{ q: "Home?", a: "A pear tree." }, { q: "", a: " " }, { q: "", a: "x".repeat(20000) }] });
  assert.deepEqual(p.kept, [1, 3], "an empty answer is skipped but numbering still matches what was sent");
  assert.ok(p.text.includes("x".repeat(20000)), "a long answer is never cut short");
});
test("chapters keep only passages that point at a real answer; answers left out are named", () => {
  const out = parseMemoir(JSON.stringify({ title: "<b>The Rowing Boat</b>", chapters: [
    { title: "The Rowing Boat", quote: "I painted it.", passages: [{ from: [1, 9, 1], text: "I painted it.\n\n\n\nEvery day." }, { from: [9], text: "Invented." }, { from: [2], text: " " }] },
    { title: "Nothing", passages: [] }] }), [1, 2, 3]);
  assert.equal(out.title, "The Rowing Boat"); assert.equal(out.chapters.length, 1);
  assert.deepEqual(out.chapters[0].passages, [{ from: [1], text: "I painted it.\n\nEvery day." }]);
  assert.equal(out.chapters[0].quote, "I painted it."); assert.deepEqual(out.left, [2, 3]);
  assert.equal(parseMemoir("sorry", [1]), null);
  assert.equal(parseMemoir('{"title":"t","chapters":[{"title":"a","quote":"Never said.","passages":[{"from":[1],"text":"Said."}]}]}', [1]).chapters[0].quote, "");
});
test("the memoir endpoint falls back to the second model and never answers a failure with an empty book", async () => {
  const req = (b) => new Request("http://x/api/memoir", { method: "POST", body: JSON.stringify(b) }), ok = async () => true, qa = [{ q: "", a: "A pear tree stood there." }];
  let n = 0;
  const good = { response: '{"title":"Pear","chapters":[{"title":"Pear","passages":[{"from":[1],"text":"A pear tree stood there."}]}]}' };
  let r = await memoir(req({ qa }), { AI: { run: async () => { if (!n++) throw new Error("down"); return good; } } }, "ip", ok, json);
  assert.equal(r.status, 200); assert.equal(n, 2); assert.equal(r.o.chapters.length, 1);
  r = await memoir(req({ qa }), { AI: { run: async () => ({ response: '{"title":"","chapters":[]}' }) } }, "ip", ok, json); assert.equal(r.status, 502);
  r = await memoir(req({ qa: [] }), { AI: { run: async () => good } }, "ip", ok, json); assert.equal(r.status, 400);
  r = await memoir(req({ qa }), { AI: { run: async () => good } }, "ip", async () => false, json); assert.equal(r.status, 429);
});

// ---- the app
const answers = ["There was a pear tree at the back of the house in Pellham.", "I spent most of one summer painting that old rowing boat.", "I wanted to be a lighthouse keeper when I was small.", "Okay, yes."];
function setup(w, consent = true) {
  w.eval(`S.step = 7; S.name = "Pellwick"; S.me = { name: "Tillo" }; S.people = []; S.hints = "Pellham";
    ${consent ? "S.consent.transcribe = true; S.consent.write = true; S.consent.v = PRIVACY_V;" : ""}
    clips = ${JSON.stringify(answers)}.map((text, i) => ({ id: "m" + i, q: "What came next?", who: "Mira", at: 1000 + i, dur: 9, text, tx: "ai", blob: new Blob([new Uint8Array([1])], { type: "audio/webm" }) }));`);
  const sent = [];
  w.fetch = async (url, o) => {
    const b = JSON.parse(o.body); sent.push({ url, b });
    if (b.task === "names") return { ok: true, status: 200, json: async () => ({ names: [] }) };
    return { ok: true, status: 200, json: async () => ({ title: "The Rowing Boat", chapters: [
      { title: "The Rowing Boat", quote: "", passages: [{ from: [1, 2], text: "There was a pear tree at the back of the house in Pellham, and an old rowing boat I spent most of one summer painting." }] },
      { title: "The Lighthouse", quote: "", passages: [{ from: [3], text: "I wanted to be a lighthouse keeper. My uncle Bernard agreed." }] }], left: [] }) };
  };
  return sent;
}
const button = (root, re) => [...root.querySelectorAll("button")].find((b) => re.test(b.textContent) && !b.hidden);
const tap = (w, el) => { el.click(); };
async function write(w, d) {
  w.eval("memoirSheet()"); tap(w, button(d, /^Approve 3 ready/)); tap(w, button(d, /^Write the memoir/));
  await until(() => d.querySelector(".chapters section"));
}

test("one tap approves the ready answers, empty talk is left out in view, and approvals are remembered", () => withApp(async (w, d) => {
  setup(w); w.eval("memoirSheet()");
  const inc = [...d.querySelectorAll(".include")]; assert.deepEqual(inc.map((x) => x.checked), [true, true, true, false], "'Okay, yes.' starts left out, still on screen");
  assert.ok(button(d, /^Write the memoir/).disabled);
  tap(w, button(d, /^Approve 3 ready/)); assert.equal(button(d, /^Write the memoir/).disabled, false);
  await until(() => J(w, "clips.filter((c) => c.edition && c.edition.approved).length") === 3);
  d.querySelector(".sheetback").remove(); w.eval("memoirSheet()");
  assert.deepEqual([...d.querySelectorAll(".accept")].map((x) => x.checked), [true, true, true, false]);
  const t = d.querySelector(".sources textarea"); t.value += " Yes."; t.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.equal(d.querySelector(".accept").checked, false, "changed words need a fresh yes");
}));
test("the memoir joins answers into chapters, links each passage to its recordings and points out anything they didn't say", () => withApp(async (w, d) => {
  const sent = setup(w); await write(w, d);
  const b = sent.find((x) => x.url === "/api/memoir").b; assert.equal(b.qa.length, 3, "the answer left out is never sent"); assert.equal(b.who, "Mira");
  assert.deepEqual(J(w, "S.memoir.chapters[0].parts[0].from"), ["m0", "m1"]);
  const secs = [...d.querySelectorAll(".chapters section")]; assert.equal(secs.length, 2);
  assert.match(secs[0].textContent, /Answers 1, 2/); assert.doesNotMatch(secs[0].textContent, /Not in the recording/);
  assert.match(secs[1].textContent, /Not in the recording: .*Bernard/);
}));
test("no consent, nothing sent: the memoir can still be arranged on the phone", () => withApp(async (w, d) => {
  const sent = setup(w, false); w.eval("memoirSheet()"); tap(w, button(d, /^Approve 3 ready/));
  tap(w, button(d, /^Arrange without AI/)); await until(() => d.querySelector(".chapters section")); assert.equal(sent.length, 0);
}));
test("a failed rewrite keeps the draft, and replacing edited chapters asks first", () => withApp(async (w, d) => {
  setup(w); await write(w, d);
  const t = d.querySelector(".chapters textarea"); t.value = "My own words."; t.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.equal(J(w, "S.memoir.chapters[0].parts[0].text"), "My own words.");
  d.querySelectorAll(".sheetback").forEach((x) => x.remove()); let asked = 0; w.confirm = () => { asked++; return false; };
  w.eval("memoirSheet()"); tap(w, button(d, /^Write it again/)); await new Promise((r) => setTimeout(r, 20));
  assert.equal(asked, 1); assert.equal(J(w, "S.memoir.chapters[0].parts[0].text"), "My own words.");
  w.confirm = () => true; w.fetch = async () => ({ ok: false, status: 502, json: async () => ({ error: "Busy." }) });
  tap(w, button(d, /^Write it again/)); await until(() => /Busy/.test(d.body.textContent));
  assert.equal(J(w, "S.memoir.chapters[0].parts[0].text"), "My own words.");
}));
test("a memoir survives a backup, and deleting a recording takes its passages too", () => withApp(async (w, d) => {
  setup(w); await write(w, d);
  const back = w.eval(`parseBackup(${JSON.stringify(await w.eval("createBackup()"))})`);
  assert.deepEqual(JSON.parse(JSON.stringify(back.family.memoir)), J(w, "S.memoir"));
  w.eval('clipsLoaded = true; clips = clips.filter((c) => c.id !== "m2"); pruneStories();');
  assert.equal(J(w, "S.memoir.chapters.length"), 1); assert.doesNotMatch(J(w, "JSON.stringify(S.memoir)"), /lighthouse/);
}));
test("an answer left out after writing blocks the book until its passage is removed", () => withApp(async (w, d) => {
  setup(w); await write(w, d); d.querySelectorAll(".sheetback").forEach((x) => x.remove());
  w.eval("memoirSheet()"); const inc = d.querySelectorAll(".include")[2]; inc.checked = false; inc.dispatchEvent(new w.Event("input", { bubbles: true }));
  tap(w, button(d, /^Open your draft/)); const p = d.querySelector(".permission"); p.checked = true; p.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.ok(button(d, /^Preview book/).disabled);
  w.confirm = () => true; tap(w, button(d.querySelectorAll(".chapters section")[1], /^Remove passage/));
  const q = d.querySelector(".permission"); q.checked = true; q.dispatchEvent(new w.Event("input", { bubbles: true }));
  assert.equal(button(d, /^Preview book/).disabled, false);
}));
test("the cover leads with the family, on ivory", () => withApp(async (w) => {
  const html = await w.eval(`memoirBook([{ title: "The Rowing Boat", parts: [{ c: { q: "Q?" }, who: "Mira", source: "s", prose: "I painted it." }] }], { Title: "The Rowing Boat", Family: "The Pellwicks", Volume: "Volume One" }, false)`);
  assert.match(html, /<h1>The Pellwicks<\/h1>/); assert.match(html, /<em>The Rowing Boat<\/em>/); assert.match(html, /@page\{background:#fffaf0/); assert.doesNotMatch(html, /Q\?/);
}));
