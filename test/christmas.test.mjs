import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync(new URL("../questions.js", import.meta.url), "utf8"), ctx);
const bank = new Set(ctx.QUESTIONS.map((q) => q.q));
const page = readFileSync(new URL("../christmas.html", import.meta.url), "utf8");
const decode = (s) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

test("christmas page lists 20 questions, all from the hand-written bank", () => {
  const qs = [...page.matchAll(/<li><b>(.*?)<\/b>/g)].map((m) => decode(m[1]));
  assert.equal(qs.length, 20);
  for (const q of qs) assert.ok(bank.has(q), "not in bank: " + q);
});

test("christmas page is in the sitemap and links to the app", () => {
  assert.match(readFileSync(new URL("../sitemap.xml", import.meta.url), "utf8"), /tellagain\.app\/christmas/);
  assert.match(page, /href="\/"/);
});
