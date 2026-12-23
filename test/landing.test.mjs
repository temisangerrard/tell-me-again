import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { app } from "./app.mjs";

// Always closes the page, even when an assertion fails, so a failing test can't leave timers running and hang the run.
async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document, a); } finally { await a.close(); } }

test("the landing tells the story in colour blocks, leads with the book, and promises nothing the app can't make", () => withApp((w, d, a) => {
  assert.equal(a.error, undefined);
  const blocks = [...d.querySelectorAll(".lp > section, .lp > .marquee")].map((s) => s.className.replace("blk ", "").split(" ")[0]);
  for (const c of ["coral", "honey", "sky", "leaf", "ink"]) assert.ok(blocks.includes(c), `a ${c} block`);
  assert.ok(d.querySelector(".marquee .track"), "a band of questions");
  assert.ok(d.querySelectorAll(".ch3d").length >= 10, "a cast of characters");
  assert.ok(d.querySelector("#sample-book"), "the sample book");
  assert.doesNotMatch(d.body.textContent, /Ludo|Ayo|Whot/, "no games");
  assert.doesNotMatch(d.querySelector(".welcome").textContent, /Storybook|short film|Preview|in development/i);
  for (const id of ["go", "go2", "si", "th", "pvl", "restore-welcome"]) assert.ok(d.getElementById(id), `#${id} is there`);
  assert.ok(d.querySelectorAll(".faq details").length >= 4, "the questions are still answered");
}));

test("the 3D cast: every character has a looping animation and a still for reduced motion, with names and sizes", () => withApp((w, d) => {
  for (const n of ["gran", "dad", "aunty", "mum", "kid", "pebble"]) {
    for (const f of [`art/characters/${n}.webp`, `art/characters/${n}-still.webp`]) {
      const path = new URL(`../${f}`, import.meta.url); assert.ok(existsSync(path), `${f} exists`);
      assert.ok(statSync(path).size < 400 * 1024, `${f} is light enough to load on a phone`);
    }
  }
  const pics = [...d.querySelectorAll(".ch3d")], img = (p) => p.querySelector("img");
  assert.ok(pics.every((p) => img(p).alt.length > 2 && img(p).getAttribute("width") && img(p).getAttribute("loading") === "lazy"), "named, sized and lazy-loaded");
  assert.ok(pics.every((p) => /-still\.webp$/.test(p.querySelector("source").getAttribute("srcset")) && p.querySelector("source").getAttribute("media").includes("reduced-motion")), "reduced motion gets the still");
  assert.deepEqual([...new Set(pics.map((p) => img(p).alt))].sort(), ["A child", "Aunty", "Dad", "Grandma", "Mum"]);
}));
