"use strict";
// What families can buy, in dollars, pounds and euros (UK and EU prices include VAT). Payment goes through Stripe Payment
// Links: paste each link into BUY_LINKS. One link per plan; Stripe shows the buyer's currency from the price's currency options.
// The section stays off the page until the Family Book link is set, so nobody sees a button that goes nowhere.
const BUY_LINKS = { book: "", digital: "", copy: "", photos: "" };
const BUY_WHEN = "Books, moving photos and films arrive from February.";
const CURRENCIES = { usd: ["$", "US"], gbp: ["£", "UK"], eur: ["€", "EU"] };
const PLANS = [
  { id: "book", name: "Family Book", per: "a year", price: { usd: 99, gbp: 79, eur: 89 }, lead: true,
    items: ["Everyone in the family can tell their stories", "Talk, write or add photos", "Their stories written up in their own words", "A colour hardcover book, with a code on each story that plays their voice", "10 family photos brought to life", "A short film in their voice, with their photos", "PDF of the book to share"] },
  { id: "digital", name: "Digital", per: "a year", price: { usd: 49, gbp: 39, eur: 45 },
    items: ["Everyone in the family can tell their stories", "Talk, write or add photos", "Their stories written up in their own words", "10 family photos brought to life", "A short film in their voice, with their photos", "PDF of the book to share"] }
];
const EXTRAS = [
  { id: "copy", name: "Another copy of the book", price: { usd: 49, gbp: 39, eur: 45 } },
  { id: "photos", name: "10 more photos brought to life", price: { usd: 19, gbp: 15, eur: 17 } }
];
const RENEWAL = { usd: 59, gbp: 49, eur: 55 };
// The buyer's currency, from where their clock is set: London is pounds, the rest of Europe euros, everywhere else dollars.
function buyCurrency(tz) {
  try { tz = tz || Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { tz = tz || ""; }
  if (/^Europe\/(London|Belfast|Guernsey|Jersey|Isle_of_Man)$/.test(tz)) return "gbp";
  if (/^Europe\//.test(tz) || /^Atlantic\/(Canary|Madeira|Azores)$/.test(tz)) return "eur";
  return "usd";
}
const money = (cur, n) => CURRENCIES[cur][0] + n;
const buyReady = () => !!BUY_LINKS.book;
function pricingHTML(cur = buyCurrency()) {
  if (!buyReady()) return "";
  const link = (id) => BUY_LINKS[id] ? `href="${esc(BUY_LINKS[id])}" rel="noopener"` : "";
  const plan = (p) => `<div class="plan${p.lead ? " lead" : ""}"><h3>${esc(p.name)}</h3><p class="amt"><b data-p="${p.id}">${money(cur, p.price[cur])}</b> <span>${p.per}</span></p>
    <ul>${p.items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>${BUY_LINKS[p.id] ? `<a class="${p.lead ? "cta" : "btn"}" ${link(p.id)}>Get ${esc(p.name)}</a><a class="lnk gift" ${link(p.id)}>Give it as a gift</a>` : ""}</div>`;
  return `<section class="pricing" id="pricing" aria-labelledby="h-price"><div class="in">
    <h2 id="h-price" data-reveal>Get the book</h2>
    <div class="curs" role="group" aria-label="Currency">${Object.entries(CURRENCIES).map(([k, [s, r]]) => `<button class="chip" type="button" data-cur="${k}" aria-pressed="${k === cur}">${r} ${s}</button>`).join("")}</div>
    <div class="plans" data-reveal>${PLANS.map(plan).join("")}</div>
    <ul class="extras">${EXTRAS.map((x) => `<li><span>${esc(x.name)}</span><b data-p="${x.id}">${money(cur, x.price[cur])}</b>${BUY_LINKS[x.id] ? `<a class="lnk" ${link(x.id)}>Add</a>` : ""}</li>`).join("")}
      <li><span>Second year and after</span><b data-p="renew">${money(cur, RENEWAL[cur])}</b></li></ul>
    <p class="fine">${esc(BUY_WHEN)} Recording and the app are free, today.</p></div></section>`;
}
function wirePricing(root) {
  const sec = root.querySelector("#pricing"); if (!sec) return;
  if (location.hash === "#pricing") requestAnimationFrame(() => sec.scrollIntoView());
  sec.querySelectorAll("[data-cur]").forEach((b) => (b.onclick = () => {
    const cur = b.dataset.cur;
    sec.querySelectorAll("[data-cur]").forEach((x) => x.setAttribute("aria-pressed", x === b));
    sec.querySelectorAll("[data-p]").forEach((el) => { const id = el.dataset.p, item = [...PLANS, ...EXTRAS].find((x) => x.id === id); el.textContent = money(cur, id === "renew" ? RENEWAL[cur] : item.price[cur]); });
  }));
}
