import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { app } from "./app.mjs";

// Always closes the page, even when an assertion fails, so a failing test can't leave timers running and hang the run.
async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document, a); } finally { await a.close(); } }

test("the landing leads with the real magazine pages, in five short sections, and promises nothing the app can't make", () => withApp((w, d, a) => {
  assert.equal(a.error, undefined);
  assert.ok(d.querySelectorAll(".hero-mag .mag-strip img").length >= 5, "magazine pages in the hero");
  assert.deepEqual([...d.querySelectorAll(".lp > section")].map((s) => s.className.split(" ")[0]), ["lp-how", "lp-sample", "lp-private", "faqwrap", "lp-end"]);
  assert.equal(d.querySelectorAll(".lp-steps li").length, 3, "three steps");
  assert.match(d.querySelector(".lp-sample").textContent, /made up/, "the sample family is said to be made up");
  assert.doesNotMatch(d.body.textContent, /Ludo|Ayo|Whot|How it was built/, "no games, no build log");
  assert.equal(d.querySelectorAll(".ch3d").length, 0, "no clay characters");
  assert.equal(d.getElementById("si"), null, "no sign-in until an account holds something");
  assert.equal(d.getElementById("th"), null, "the theme follows the phone");
  for (const id of ["go", "go2", "pvl", "restore-welcome"]) assert.ok(d.getElementById(id), `#${id} is there`);
  assert.ok(d.querySelectorAll(".faq details").length >= 4, "the questions are still answered");
}));

test("every sample page exists, is light enough for a phone, and is described", () => withApp((w, d) => {
  const imgs = [...d.querySelectorAll(".lp-sample img")];
  assert.equal(imgs.length, 7);
  for (const i of imgs) {
    const path = new URL(`../${i.getAttribute("src")}`, import.meta.url); assert.ok(existsSync(path), `${i.getAttribute("src")} exists`);
    assert.ok(statSync(path).size < 120 * 1024, "light"); assert.ok(i.alt.length > 5, "described"); assert.equal(i.getAttribute("loading"), "lazy");
  }
}));
