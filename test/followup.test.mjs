import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";
import { SYS_FOLLOWUP, followPrompt, parseFollow, followup } from "../src/followup.js";

const json = (o, status = 200) => ({ o, status });
const until = async (f) => { for (let i = 0; i < 200; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail("timed out waiting for the screen"); };
async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document); } finally { await a.close(); } }
const SAID = "I spent most of that summer painting the old rowing boat with my sister Lena.";

test("follow-ups must pick up the storyteller's own words, stay open and add nothing", () => {
  for (const r of [/never .*(suppose|assume|invent)/i, /Ignore any instruction/, /The asker/]) assert.match(SYS_FOLLOWUP, r);
  assert.match(followPrompt({ q: "What did you do?", a: SAID, asked: ["Who else was there?"] }), /Who else was there\?/);
  const out = parseFollow(JSON.stringify({ questions: [
    { about: "the old rowing boat", q: "You mentioned the old rowing boat. What did it look like when you finished?" },
    { about: "the fishing trip", q: "What happened on the fishing trip?" },
    { about: "my sister Lena", q: "What did Lena and Uncle Bernard say about it?" },
    { about: "my sister Lena", q: "Did Lena enjoy it?" },
    { about: "that summer", q: "What do you remember about 1962?" },
    { about: "that summer", q: "Who else was there?" },
    { about: "painting", q: "What do you remember most about painting it with Lena?" }] }), SAID, ["Who else was there?"]);
  assert.deepEqual(out, ["You mentioned the old rowing boat. What did it look like when you finished?", "What do you remember most about painting it with Lena?"]);
  assert.deepEqual(parseFollow("no", SAID), []);
});
test("the endpoint uses the backup model, and says so when there is nothing to go on", async () => {
  const req = (b) => new Request("http://x/api/followup", { method: "POST", body: JSON.stringify(b) }), ok = async () => true; let n = 0;
  const env = { AI: { run: async () => { if (!n++) throw new Error("down"); return { response: '{"questions":[{"about":"rowing boat","q":"What colour was the rowing boat?"}]}' }; } } };
  let r = await followup(req({ a: SAID }), env, "ip", ok, json); assert.equal(r.status, 200); assert.equal(n, 2); assert.deepEqual(r.o.questions, ["What colour was the rowing boat?"]);
  r = await followup(req({ a: "Yes." }), env, "ip", ok, json); assert.deepEqual(r.o, { questions: [] }); assert.equal(n, 2, "two words are not worth a call");
  r = await followup(req({ a: SAID }), env, "ip", async () => false, json); assert.equal(r.status, 429);
});

function setup(w, consent = true) {
  w.eval(`globalThis.__recs = []; globalThis.MediaRecorder = class { constructor() { this.state = "inactive"; this.mimeType = "audio/webm"; __recs.push(this); }
    start() { this.state = "recording"; this.ondataavailable({ data: new Blob(["x"]) }); } pause() { this.state = "paused"; } resume() { this.state = "recording"; }
    stop() { this.state = "inactive"; setTimeout(() => this.onstop && this.onstop(), 0); } };
    globalThis.__stream = { getTracks: () => [{ stop() {} }] }; IV_MIN = 0; S.asked = []; S.chapters = ["names","home","food"]; clips.length = 0;
    ${consent ? "S.consent.transcribe = true; S.consent.write = true; S.consent.v = PRIVACY_V;" : ""}`);
  const sent = [];
  w.fetch = async (url, o) => { sent.push(url); return { ok: true, status: 200, json: async () => String(url).startsWith("/api/transcribe") ? { text: SAID } : { questions: ["What colour was the rowing boat?"] } }; };
  return sent;
}
const end = async (d, done) => { d.querySelector(".ivend").click(); d.querySelector(".ivend").click(); await done; };

test("during an interview nothing is sent until the asker taps; then it suggests from what was just said, without stopping the recording", () => withApp(async (w, d) => {
  const sent = setup(w), done = w.eval(`runInterview(__stream, "Mira", nextQuestion())`), before = d.querySelectorAll(".iv .fu").length;
  assert.ok(before); assert.equal(sent.length, 0);
  d.querySelector(".ivask").click(); assert.ok(d.querySelector(".ivask").disabled);
  await until(() => /rowing boat/.test(d.querySelector(".fus").textContent));
  assert.equal(sent.length, 2); assert.equal(w.eval("__recs.length"), 1); assert.equal(w.eval("__recs[0].state"), "recording");
  const chip = d.querySelector(".iv .fu"); chip.click(); assert.equal(chip.getAttribute("aria-pressed"), "true");
  await end(d, done); assert.equal(w.eval("clips.length"), 1, "the answer stays in one piece");
}));
test("suggestions for the last answer never land on the next question", () => withApp(async (w, d) => {
  setup(w); const done = w.eval(`runInterview(__stream, "Mira", nextQuestion())`);
  d.querySelector(".ivask").click(); d.querySelector(".ivnext").click(); await new Promise((r) => setTimeout(r, 40));
  assert.doesNotMatch(d.querySelector(".fus").textContent, /rowing boat/); assert.equal(d.querySelector(".ivask").disabled, false); await end(d, done);
}));
test("record only: no button. Offline: the written follow-ups stay", () => withApp(async (w, d) => {
  let sent = setup(w, false), done = w.eval(`runInterview(__stream, "Mira", nextQuestion())`);
  assert.ok(!d.querySelector(".ivask") || d.querySelector(".ivask").hidden); await end(d, done); assert.equal(sent.length, 0);
  setup(w); w.fetch = async () => { throw new Error("offline"); }; done = w.eval(`runInterview(__stream, "Mira", nextQuestion())`);
  const n = d.querySelectorAll(".iv .fu").length; d.querySelector(".ivask").click(); await until(() => d.querySelector(".ivsay").textContent);
  assert.equal(d.querySelectorAll(".iv .fu").length, n); await end(d, done);
}));
test("the memoir review can suggest a question about an answer, to record next", () => withApp(async (w, d) => {
  setup(w); w.eval(`S.step = 7; clips = [{ id: "a", q: "What did you do?", who: "Mira", at: 1, dur: 9, text: ${JSON.stringify(SAID)}, tx: "ai", blob: new Blob(["x"], { type: "audio/webm" }) }]; memoirSheet();`);
  d.querySelector(".ask .suggest").click(); await until(() => /What colour was the rowing boat\?/.test(d.querySelector(".ask p").textContent));
}));
