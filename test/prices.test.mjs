import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";

async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document); } finally { await a.close(); } }
const landing = (w) => w.eval("S = fresh(); render()");

test("the prices match the agreed offer in all three currencies", () => withApp((w) => {
  const P = JSON.parse(w.eval("JSON.stringify(Object.fromEntries([...PLANS, ...EXTRAS].map((p) => [p.id, p.price])))"));
  assert.deepEqual(P.book, { usd: 99, gbp: 79, eur: 89 }); assert.deepEqual(P.digital, { usd: 49, gbp: 39, eur: 45 });
  assert.deepEqual(P.copy, { usd: 49, gbp: 39, eur: 45 }); assert.deepEqual(P.photos, { usd: 19, gbp: 15, eur: 17 });
  assert.deepEqual(JSON.parse(w.eval("JSON.stringify(RENEWAL)")), { usd: 59, gbp: 49, eur: 55 });
}));

test("currency follows where the buyer is", () => withApp((w) => {
  assert.equal(w.eval('buyCurrency("Europe/London")'), "gbp"); assert.equal(w.eval('buyCurrency("Europe/Berlin")'), "eur");
  assert.equal(w.eval('buyCurrency("America/Chicago")'), "usd"); assert.equal(w.eval('buyCurrency("Africa/Lagos")'), "usd");
}));

test("with no payment link set, the landing shows no buy section", () => withApp((w, d) => {
  landing(w); assert.equal(d.querySelector("#pricing"), null);
}));

test("with payment links set, both plans show with working buttons and a currency switch", () => withApp((w, d) => {
  w.eval('BUY_LINKS.book = "https://buy.stripe.com/test_book"; BUY_LINKS.digital = "https://buy.stripe.com/test_dig"; BUY_LINKS.copy = "https://buy.stripe.com/test_copy"');
  landing(w);
  const sec = d.querySelector("#pricing"); assert.ok(sec);
  assert.deepEqual([...sec.querySelectorAll(".plan h3")].map((h) => h.textContent), ["Family Book", "Digital"]);
  assert.equal(sec.querySelector(".plan.lead a.cta").getAttribute("href"), "https://buy.stripe.com/test_book");
  assert.equal(sec.querySelectorAll(".extras a").length, 1, "only extras with a link get a button");
  sec.querySelector('[data-cur="gbp"]').click(); assert.equal(sec.querySelector('[data-p="book"]').textContent, "£79"); assert.equal(sec.querySelector('[data-p="renew"]').textContent, "£49");
  sec.querySelector('[data-cur="eur"]').click(); assert.equal(sec.querySelector('[data-p="digital"]').textContent, "€45");
  assert.doesNotMatch(sec.textContent, /\bnot\b|coming soon/i);
}));
