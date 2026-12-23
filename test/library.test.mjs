import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";

// What you made, on the Stories tab and in Book: rows under their month, pictures, films, the story page, the recording bar.
async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document); } finally { await a.close(); } }
const J = (w, code) => JSON.parse(w.eval(`JSON.stringify(${code})`));
const DEC = Date.UTC(2026, 11, 22, 12), NOV = Date.UTC(2026, 10, 3, 12);
function family(w) {
  w.eval(`S.step = 7; S.name = "Okafor"; S.me = { name: "Ada" }; S.people = [{ n: "Mum", born: "", rel: "parent" }, { n: "Dad", born: "", rel: "parent" }]; sitting = null; storyView = null; libView = "stories"; tabNow = "sit";
    const b = () => new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" });
    clips = [
      withUrls({ id: "a1", sid: "iv-1", q: "Where did you grow up?", who: "Mum", at: ${DEC}, dur: 200, blob: b() }),
      withUrls({ id: "a2", sid: "iv-1", q: "What did your mother sell?", who: "Mum", at: ${DEC} + 1000, dur: 52, blob: b() }),
      withUrls({ id: "b1", sid: "iv-2", q: "Your first job?", who: "Dad", at: ${NOV}, dur: 40, blob: b() }),
      withUrls({ id: "w1", q: "The wedding", who: "Ada", at: ${NOV} - 5000, dur: 0, blob: new Blob([]), text: "We danced till morning.", tx: "typed", photo: new Blob([1], { type: "image/jpeg" }) })];
    S.stories = [{ id: "iv-1", sid: "iv-1", who: "Mum", at: ${DEC}, title: "Under the zinc", text: "I grew up in Onitsha, near the market. My mother sold pepper.", state: "ai" }];
    render();`);
}

test("stories sit under their month, one row each: the day, the title, the first line, who, and the voice or picture", () => withApp((w, d) => {
  family(w); const sit = d.getElementById("sit");
  assert.deepEqual([...sit.querySelectorAll(".libmonth")].map((h) => h.textContent), [new Date(Date.UTC(2026, 11, 22, 12)).toLocaleDateString(undefined, { month: "long", year: "numeric" }), new Date(Date.UTC(2026, 10, 3, 12)).toLocaleDateString(undefined, { month: "long", year: "numeric" })]);
  const rows = [...sit.querySelectorAll(".strow")]; assert.equal(rows.length, 3);
  assert.equal(rows[0].querySelector(".stday b").textContent, String(new Date(Date.UTC(2026, 11, 22, 12)).getDate()));
  assert.equal(rows[0].querySelector(".stmeta b").textContent, "Under the zinc");
  assert.equal(rows[0].querySelector(".st1").textContent, "I grew up in Onitsha, near the market.", "the first sentence only");
  assert.match(rows[0].querySelector("em").textContent, /^Mum · 2 answers$/);
  assert.match(rows[0].querySelector(".stvoice").textContent, /4:12/, "no picture yet: how long the voice is");
  assert.match(rows[1].querySelector("em").textContent, /Dad · Ready to write up/);
  assert.ok(rows[2].querySelector(".stpic"), "a photo shows as the picture"); assert.match(rows[2].textContent, /Written/);
  rows[0].querySelector("button").click(); assert.equal(w.eval("storyView"), "iv-1");
}));

test("Pictures shows every painting and photo, each opening its story; Films shows one still per story with a voice", () => withApp((w, d) => {
  family(w); const sit = d.getElementById("sit");
  w.eval(`setArt(clips[0], [{ blob: new Blob([1], { type: "image/jpeg" }), line: "Pepper and crayfish." }]); clips[0]._artUrls = ["blob:art"]; renderSit(document.getElementById("sit"))`);
  assert.equal(sit.querySelector(".strow .stpic").getAttribute("src"), "blob:art", "a painting takes the row's picture");
  sit.querySelector('.libsw [data-v="pictures"]').click();
  const pics = [...sit.querySelectorAll(".libpics img")]; assert.equal(pics.length, 2, "the painting and the wedding photo");
  assert.equal(pics[0].alt, "Pepper and crayfish.");
  sit.querySelector('.libsw [data-v="films"]').click();
  const films = [...sit.querySelectorAll(".libfilms li")]; assert.equal(films.length, 1, "only the written-up story with a voice");
  assert.match(films[0].textContent, /Under the zinc/); assert.match(films[0].querySelector(".still small").textContent, /1:37/, "about as long as the film will be");
  sit.querySelector('.libsw [data-v="pictures"]').click(); sit.querySelector(".libpics button").click();
  assert.equal(w.eval("storyView"), "iv-1");
}));

test("the story page leads with its picture, and its voice plays every answer in turn", () => withApp((w, d) => {
  family(w);
  w.eval(`globalThis.__played = []; globalThis.Audio = class { constructor() { this.src = ""; this.currentTime = 0; this.ended = false; } play() { __played.push(this.src); return Promise.resolve(); } pause() {} };
    clips[0]._photoUrl = "blob:photo"; clips[0].photo = new Blob([1]); storyView = "iv-1"; renderSit(document.getElementById("sit"))`);
  const sit = d.getElementById("sit");
  assert.equal(sit.querySelector(".sthero img").getAttribute("src"), "blob:photo", "the picture first");
  assert.ok(sit.querySelector(".stclose"), "a close button, not a Back pill"); assert.equal(sit.querySelector(".gback"), null);
  const play = sit.querySelector(".stplay"); play.click();
  assert.equal(play.getAttribute("aria-pressed"), "true"); assert.deepEqual(J(w, "__played"), J(w, "[clips[0].url]"));
  w.eval("voiceNow.onended()"); assert.deepEqual(J(w, "__played"), J(w, "[clips[0].url, clips[1].url]"), "then the next answer");
  w.eval("voiceNow.onended()"); assert.equal(play.getAttribute("aria-pressed"), "false", "and stops after the last");
}));

test("a story's voice stops when you switch to another tab", () => withApp((w, d) => {
  family(w);
  w.eval(`globalThis.__paused = 0; globalThis.Audio = class { constructor() { this.src = ""; } play() { return Promise.resolve(); } pause() { __paused++; } };
    storyView = "iv-1"; renderSit(document.getElementById("sit"))`);
  d.getElementById("sit").querySelector(".stplay").click();
  assert.ok(w.eval("voiceNow"), "playing");
  d.querySelector('[data-t="make"]').click();
  assert.equal(w.eval("__paused"), 1, "paused on leaving"); assert.equal(w.eval("voiceNow"), null);
}));

test("with a story made, one Ask button sits above the tabs and + holds the other ways in", () => withApp((w, d) => {
  family(w); const sit = d.getElementById("sit");
  assert.equal(sit.querySelector(".nextup"), null); assert.equal(sit.querySelector(".owntell"), null);
  const dock = sit.querySelector(".askdock"); assert.match(dock.querySelector(".cta").textContent, /^Ask (Mum|Dad)$/);
  dock.querySelector(".plus").click();
  const opts = [...d.querySelectorAll(".sheet .addopt")].map((b) => b.textContent);
  assert.equal(opts.length, 4); assert.deepEqual(opts.slice(1), ["Tell your own story", "Write a story", "Add a photo"]);
  d.querySelectorAll(".sheet .addopt")[2].click(); assert.ok(d.querySelector(".wstory"), "Write a story opens");
}));

test("the recording bar keeps Pause, a live sound meter with the time, and Finish together", () => withApp(async (w, d) => {
  w.eval(`globalThis.__recs = []; globalThis.MediaRecorder = class { constructor() { this.state = "inactive"; this.mimeType = "audio/webm"; __recs.push(this); } start() { this.state = "recording"; } pause() { this.state = "paused"; } resume() { this.state = "recording"; }
    stop() { this.state = "inactive"; setTimeout(() => { this.ondataavailable && this.ondataavailable({ data: new Blob(["x"]) }); this.onstop && this.onstop(); }, 0); } };
    let lvl = 128; globalThis.__lvl = (v) => { lvl = v; }; globalThis.__closed = 0;
    globalThis.AudioContext = class { createAnalyser() { return { fftSize: 0, getByteTimeDomainData(b) { for (let i = 0; i < b.length; i++) b[i] = i % 2 ? lvl : 256 - lvl; } }; } createMediaStreamSource() { return { connect() {} }; } close() { __closed++; return Promise.resolve(); } };
    globalThis.__stream = { getTracks: () => [{ stop() {} }], getAudioTracks: () => [{}] }; IV_MIN = 0; S.asked = []; S.chapters = ["names", "home"]; clips.length = 0;`);
  const done = w.eval(`runInterview(__stream, "Mum", nextQuestion())`);
  const row = d.querySelector(".iv .ivrow");
  assert.deepEqual([...row.children].map((x) => x.className), ["ivpause", "ivlevel", "ivend"]);
  assert.ok(row.querySelector(".ivtime"), "the time sits in the bar"); assert.equal(d.querySelector(".ivtop .ivtime"), null);
  const bars = [...row.querySelectorAll(".ivmeter i")]; assert.equal(bars.length, 5);
  assert.equal(bars[2].style.transform, "scaleY(0.12)", "silence: flat");
  w.eval("__lvl(180)"); await new Promise((r) => setTimeout(r, 60));
  assert.equal(bars[2].style.transform, "scaleY(1.00)", "a voice: the middle bar stands up"); assert.ok(parseFloat(bars[0].style.transform.slice(7)) < 1, "the outer bars less");
  row.querySelector(".ivpause").click(); await new Promise((r) => setTimeout(r, 60));
  assert.equal(bars[2].style.transform, "scaleY(0.12)", "paused: flat");
  row.querySelector(".ivend").click(); row.querySelector(".ivend").click(); await done;
  assert.equal(w.eval("__closed"), 1, "the meter lets go of the microphone at the end");
}));

test("Family lists the words it hears right, and a wrong one is one tap to drop", () => withApp((w, d) => {
  w.eval('S.step = 7; S.hints = "Onitsha, Adaeze, Nne"; render()');
  const box = d.createElement("div"); d.body.append(box); w.__b = box; w.eval("renderFamily(__b)");
  assert.deepEqual([...box.querySelectorAll(".words li")].map((x) => x.firstChild.textContent), ["Onitsha", "Adaeze", "Nne"]);
  box.querySelector('.words [aria-label="Remove Adaeze"]').click();
  assert.equal(w.eval("S.hints"), "Onitsha, Nne"); assert.equal(box.querySelector("#hints").value, "Onitsha, Nne");
  const i = box.querySelector("#hints"); i.value = "Onitsha, Nne, Uyo"; i.dispatchEvent(new w.Event("input"));
  assert.equal(box.querySelectorAll(".words li").length, 3, "typing updates the list");
}));
