import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";

async function setup() {
  const a = app(); await a.ready; const { w } = a;
  w.eval('S.name = "Ade"; S.people = [{ n: "Grandma Ese", born: "1950" }, { n: "Uncle Tunde", born: "" }]; S.chapters = ["names", "home"]; sitting = null; clips = []');
  const box = w.document.createElement("div"); w.document.body.append(box); w.__box = box;
  return { a, w, box, txt: () => box.innerText ?? box.textContent };
}

test("who spoke survives a backup and restore; old archives without it still load; a bad value is refused", async () => {
  const a = app(); await a.ready; const { w } = a;
  w.eval('S.name = "Etim"; S.step = 7');
  w.sample = new w.Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" });
  await w.eval('clips = [{ id: "c1", q: "First home?", who: "Grandma Ese", at: 1700000000000, dur: 9, blob: sample, url: "blob:1" }, { id: "c2", q: "No speaker", at: 1700000001000, dur: 5, blob: sample, url: "blob:2" }]');
  w.backup = await w.eval("createBackup()");
  const raw = typeof w.backup === "string" ? JSON.parse(w.backup) : w.backup;
  assert.equal(raw.recordings.find((r) => r.id === "c1").who, "Grandma Ese");
  assert.equal("who" in raw.recordings.find((r) => r.id === "c2"), false, "older recordings stay as they were");
  const parsed = w.eval("parseBackup(backup)");
  assert.equal(parsed.recordings.find((r) => r.id === "c1").who, "Grandma Ese");
  assert.equal(parsed.recordings.find((r) => r.id === "c2").who, undefined);
  raw.recordings[0].who = 42; w.bad = typeof w.backup === "string" ? JSON.stringify(raw) : raw;
  assert.throws(() => w.eval("parseBackup(bad)"));
  await a.close();
});

test("Next up suggests the person who most needs a story, with a question they haven't covered, and starts the sitting with it", async () => {
  const { a, w, box } = await setup();
  w.eval("renderSit(__box)");
  const card = box.querySelector(".nextup"); assert.ok(card);
  assert.match(card.textContent, /Grandma Ese/, "the eldest with no stories comes first");
  assert.match(card.textContent, /No stories yet/);
  const q = card.querySelector("p").textContent; assert.ok(q.length > 10, "a question is suggested");
  card.querySelector("button").click();
  assert.ok(box.querySelector("#rec")); assert.equal(w.eval("S.seats[1]"), "Grandma Ese");
  assert.equal(box.querySelector(".whisper .q").textContent, q, "the sitting asks the suggested question first");
  await a.close();
});

test("the Stories tab is who to ask next, then the stories: no seasons, mascot, activity feed or family list", async () => {
  const { a, w, box } = await setup();
  w.eval("renderSit(__box)");
  assert.equal(box.querySelector("h1").textContent, "Stories");
  assert.ok(box.querySelector(".nextup"), "Next up");
  assert.equal(box.querySelector("#rec"), null, "no recording screen until you start one");
  for (const gone of [".season", ".ch3d", ".feed", ".sitlist", ".lorecard"]) assert.equal(box.querySelector(gone), null, `no ${gone}`);
  assert.doesNotMatch(box.textContent, /Season|sittings done|Activity/);
  assert.deepEqual([...box.querySelectorAll(".askothers .chip")].map((x) => x.textContent), ["Uncle Tunde"], "the others are one tap away");
  await a.close();
});

test("asking someone else from the chips starts a sitting with them; Back returns to Stories", async () => {
  const { a, w, box } = await setup();
  w.eval("renderSit(__box)");
  box.querySelector(".askothers .chip").click();
  assert.ok(box.querySelector("#rec")); assert.equal(w.eval("S.elder.name"), "Uncle Tunde"); assert.equal(w.eval("sitting.join()"), "Uncle Tunde");
  w.eval("renderSit(__box)"); assert.ok(box.querySelector("#rec"), "a tab revisit keeps the sitting open");
  box.querySelector(".gback").click();
  assert.equal(box.querySelector("#rec"), null); assert.ok(box.querySelector(".nextup")); assert.equal(w.eval("sitting"), null);
  await a.close();
});

test("whoever needs a story most is next: someone recorded yesterday comes after someone never recorded", async () => {
  const { a, w, box } = await setup();
  w.eval(`clips = [{ id: "a", q: "Where did you grow up?", who: "Grandma Ese", at: ${Date.now() - 86400e3}, dur: 30, blob: new Blob(["x"]), url: "blob:a" }]`);
  w.eval("renderSit(__box)");
  assert.match(box.querySelector(".nextslim").textContent, /Uncle Tunde/, "once there's a story, Next up is one line");
  assert.equal(box.querySelector(".nextup"), null);
  assert.equal(box.querySelector(".askdock .cta").textContent, "Ask Uncle Tunde");
  box.querySelector(".askdock .plus").click();
  assert.deepEqual([...w.document.querySelectorAll(".sheet .addopt")].map((x) => x.textContent), ["Ask Grandma Ese", "Tell your own story", "Write a story", "Add a photo"]);
  await a.close();
});

test("with nobody to ask, Stories asks who you want to hear from and adds them", async () => {
  const { a, w, box } = await setup();
  w.eval("S.people = []; renderSit(__box)");
  assert.match(box.querySelector(".first h2").textContent, /Who do you want to hear from/);
  box.querySelector(".first input").value = "Aunty Bisi"; box.querySelector(".first .rel").value = "aunt"; box.querySelector(".first .btn").click();
  assert.equal(w.eval("S.people[0].n"), "Aunty Bisi"); assert.match(box.querySelector(".nextup").textContent, /Aunty Bisi/);
  await a.close();
});


test("start a session selects the storyteller without forcing a question", async () => {
  const { a, w, box } = await setup();
  try {
    w.eval("renderSit(__box)");
    box.querySelector("#free-start").click();
    const sh = w.document.querySelector(".sheet");
    assert.ok(sh.querySelector("#here").disabled);
    sh.querySelector(".chip").click(); sh.querySelector("#here").click();
    await new Promise(r => setTimeout(r, 0));
    assert.equal(w.eval("S.seats[1]"), "Grandma Ese");
    assert.equal(box.querySelector("#rec").textContent, "Start recording");
    assert.ok(box.querySelector("#free-topic"));
    assert.equal(box.querySelector(".whisper .q"), null);
    box.querySelector("#session-mode").click();
    assert.ok(box.querySelector(".whisper .q"));
    box.querySelector("#session-mode").click();
    assert.ok(box.querySelector("#free-topic"));
    assert.equal(w.eval("S.asked.length"), 0);
  } finally { await a.close(); }
});
