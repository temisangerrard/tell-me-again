import test from "node:test";
import assert from "node:assert/strict";
import { app } from "./app.mjs";

// The three tabs after the screen review: Stories, Book, Family. Each test says what a screen must do and what it must no longer carry.
async function withApp(fn) { const a = app(); try { await a.ready; await fn(a.w, a.w.document, a); } finally { await a.close(); } }
const mount = (w, d, fn) => { const box = d.createElement("div"); d.body.append(box); w.__b = box; w.eval(`${fn}(__b)`); return box; };
const story = (w, sid, who, text) => w.eval(`clips.push({ id: "${sid}", sid: "${sid}", q: "Where did you grow up?", who: "${who}", at: Date.now(), dur: 60, text: ${JSON.stringify(text)}, blob: new Blob(["x"]), url: "blob:${sid}" })`);

test("the tabs are Stories, Book and Family", () => withApp((w, d) => {
  w.eval('S.step = 7; S.name = "Ade"; render()');
  assert.deepEqual([...d.querySelectorAll(".tabbtn")].map((b) => b.textContent.trim()), ["Stories", "Book", "Family"]);
}));

test("an empty Book says where the first story comes from and sends you there, with no fake preview", () => withApp((w, d) => {
  w.eval('S.step = 7; S.name = "Ade"; render()');
  const box = mount(w, d, "renderMake");
  assert.match(box.textContent, /Your first story goes here/);
  assert.equal(box.querySelector(".bookhero"), null, "no cover until there is a story");
  box.querySelector(".bookempty button").click();
  assert.equal(d.querySelector('[data-t="sit"]').getAttribute("aria-selected"), "true", "off to Stories");
}));

test("with stories, Book shows the count and pages, the stories in it, and the magazine button", () => withApp((w, d) => {
  w.eval('S.step = 7; S.name = "Ade"; S.people = [{ n: "Mum", born: "1955" }]; render()');
  story(w, "s1", "Mum", "We lived by the river. ".repeat(40));
  const box = mount(w, d, "renderMake");
  assert.ok(box.querySelector(".bookhero .bookcover"), "a cover");
  assert.match(box.querySelector(".bookfacts").textContent, /1 story/);
  assert.equal(box.querySelectorAll(".booklist li").length, 1);
  assert.equal(box.querySelector(".bookhero .cta").textContent, "Preview the magazine", "one full-width button under the cover");
  assert.match(box.querySelector(".booklist .bknum").textContent, /01/, "numbered in magazine order");
  assert.doesNotMatch(box.textContent, /Extras/);
}));

test("Family is one page: people, the family, words to spell right, your stories, text size; no avatars, colours, themes or games", () => withApp((w, d) => {
  w.eval('S.step = 7; S.name = "Ade"; S.people = [{ n: "Mum", born: "1955" }]; render()');
  const box = mount(w, d, "renderFamily");
  assert.deepEqual([...box.querySelectorAll("h2.sec")].map((h) => h.textContent), ["Account", "Help improve the app", "How it looks", "People", "The family", "Hearing them right", "Your stories", "About"]);
  assert.match(box.textContent, /Where the family comes from/);
  assert.ok(box.querySelector("#hints"), "names to spell right");
  for (const gone of [/Avatar/, /Family colour/, /This season/, /Game sounds/, /Clean white/, /Theme/]) assert.doesNotMatch(box.textContent, gone);
  assert.equal(box.querySelector(".acctbar"), null, "no account section for someone not signed in");
}));

test("the names to spell right are saved as you type", () => withApp((w, d) => {
  w.eval('S.step = 7; render()');
  const box = mount(w, d, "renderFamily"), i = box.querySelector("#hints");
  i.value = "Onitsha, Adaeze, Nne"; i.dispatchEvent(new w.Event("input"));
  assert.equal(w.eval("S.hints"), "Onitsha, Adaeze, Nne");
}));

test("the theme follows the phone unless someone already picked one", () => withApp((w) => {
  w.eval('localStorage.removeItem("sitting-theme")');
  w.matchMedia = (q) => ({ matches: /dark/.test(q) }); w.eval("matchMedia = window.matchMedia");
  assert.equal(w.eval("getTheme()"), "night");
  w.matchMedia = () => ({ matches: false }); w.eval("matchMedia = window.matchMedia");
  assert.equal(w.eval("getTheme()"), "white");
  w.eval('localStorage.setItem("sitting-theme", "warm")'); assert.equal(w.eval("getTheme()"), "warm");
}));

test("the interview card shows who you're asking, not you; Finish appears only once something is recorded", () => withApp((w, d) => {
  w.eval('S.step = 7; S.name = "Ade"; S.me.name = "Tolu"; S.people = [{ n: "Mum", born: "1955" }]; render()');
  const box = d.querySelector("#sit"); w.__s = box; w.eval('beginSitting(__s, ["Mum"])');
  assert.equal(box.querySelector("h1").textContent, "Asking Mum");
  assert.equal(box.querySelectorAll(".seat").length, 1, "only the storyteller's circle");
  assert.doesNotMatch(box.textContent, /Season one|Tolu/);
  assert.ok(![...box.querySelectorAll("button")].some((b) => /Finish this sitting/.test(b.textContent)), "nothing to finish yet");
  story(w, "s1", "Mum", "We lived by the river."); w.eval("renderSitting(__s)");
  assert.ok([...box.querySelectorAll("button")].some((b) => /Finish this sitting/.test(b.textContent)));
}));

test("sign-up asks for birth years and where the family comes from, and keeps them", () => withApp((w, d) => {
  w.eval('S.step = 6; S.name = "Ade"; render()');
  assert.ok(d.querySelector(".people"), "the people list"); assert.ok(d.querySelector(".plist, .padd"));
  const t = d.querySelector("#town"); t.value = "Onitsha"; t.dispatchEvent(new w.Event("input"));
  assert.equal(w.eval("S.town"), "Onitsha");
  const add = d.querySelector(".padd input"); add.value = "Mum"; d.querySelector(".padd .btn").click();
  assert.ok(d.querySelector('.plist input[inputmode="numeric"]'), "a year-born field for each person");
}));

test("a story with a photo and no painting puts that photo on the Book cover", () => withApp((w, d) => {
  w.eval('S.step = 7; S.name = "Ade"; render()');
  w.eval(`clips.push({ id: "p1", q: "Our first house", who: "Mum", at: Date.now(), dur: 0, text: "We moved in the rain.", tx: "typed", blob: new Blob([]), photo: new Blob(["img"], { type: "image/jpeg" }), _photoUrl: "blob:photo-1" })`);
  const box = mount(w, d, "renderMake");
  assert.match(box.querySelector(".bookcover").outerHTML, /blob:photo-1/);
}));

test("with story suggestions switched on, Stories shows the family lore and who to ask next; off, it stays quiet", () => withApp((w, d) => {
  w.eval('S.step = 7; S.name = "Ade"; S.people = [{ n: "Mum", born: "1955" }]; render()');
  story(w, "s1", "Mum", "We lived by the river in Onitsha.");
  w.eval('withdrawConsent("lore")'); let box = mount(w, d, "renderSitHome");
  assert.equal(box.querySelector(".lore"), null, "off: nothing");
  w.eval('S.consent.lore = true; S.consent.v = PRIVACY_V; S.lore = { clips: {} }');
  box = mount(w, d, "renderSitHome");
  assert.ok(box.querySelector(".lore"), "on: the lore section, with a way to read the stories");
}));

test("How it looks: four looks set the background and colour together, any colour can be picked, and the book follows", () => withApp((w, d) => {
  w.eval('S.step = 7; S.name = "Ade"; render()');
  const box = mount(w, d, "renderFamily"), looks = [...box.querySelectorAll('[aria-label="Look"] .chip')];
  assert.deepEqual(looks.map((b) => b.textContent), ["Bright", "Plain", "Warm", "Night"]);
  looks[1].click();
  assert.equal(d.documentElement.dataset.theme, "white"); assert.equal(w.eval("S.color"), "#1d1d1f");
  assert.equal(looks[1].getAttribute("aria-pressed"), "true", "Plain is shown as chosen");
  looks[3].click(); assert.equal(d.documentElement.dataset.theme, "night");
  const sw = [...box.querySelectorAll('[aria-label="Colour"] .sw')]; assert.equal(sw.length, 9);
  sw.find((b) => b.title === "Ink").click();
  assert.equal(d.documentElement.style.getPropertyValue("--accent"), "#f4f3e8", "black ink turns light at night");
  assert.equal(looks.some((b) => b.getAttribute("aria-pressed") === "true"), false, "a custom pick isn't one of the looks");
  w.eval('clips = [{ id: "a", who: "Mum", q: "Q", at: 1, dur: 0, blob: new Blob([]), text: "Words." }]');
  assert.match(w.eval('buildMagazine(["a"])'), /--accent:#1d1d1f/, "the book uses the chosen colour");
}));

test("the book: every story starts ticked, two styles, a made-with mark on each story, and Share falls back to a download", () => withApp(async (w, d) => {
  w.eval('S.name = "Okafor"; clips = [{ id: "a", who: "Mum", q: "The house", at: 1, dur: 0, blob: new Blob([]), text: "Words." }, { id: "b", who: "Dad", q: "First job", at: 2, dur: 0, blob: new Blob([]), text: "More." }]');
  const mag = w.eval('buildMagazine(["a", "b"])');
  assert.match(mag, /<body class="tpl-editorial">/);
  assert.equal((mag.match(/Made with Tell Me Again · tellagain\.app/g) || []).length, 4, "both stories, the contents page and the back page");
  assert.match(w.eval('buildMagazine(["a"], {}, {}, "", "classic")'), /<body class="tpl-classic">/);
  assert.match(w.eval('buildMagazine(["a"], {}, {}, "", "<script>")'), /<body class="tpl-editorial">/, "an unknown style falls back");
  w.eval("magazineSheet()");
  const sh = d.querySelector('[role="dialog"]');
  assert.deepEqual([...sh.querySelectorAll(".mag-stories input")].map((i) => i.checked), [true, true]);
  const chips = [...sh.querySelectorAll('[aria-label="Template"] .tpl')]; assert.deepEqual(chips.map((c) => c.querySelector("span:last-child").textContent), ["Editorial", "Classic", "Bold", "Mono", "Night"]);
  chips[1].click(); assert.equal(w.eval("S.bookTpl"), "classic");
  const rv = sh.querySelector("#reviewed"); rv.checked = true; rv.dispatchEvent(new w.Event("change"));
  w.eval('globalThis.__dl = []; downloadFile = (b, n) => __dl.push(n); magazinePhotos = async () => ({}); magazineArt = async () => ({}); magazineFont = async () => ""');
  sh.querySelector(".cta").click(); await new Promise((r) => setTimeout(r, 20));
  const pv = [...d.querySelectorAll('[role="dialog"]')].at(-1);
  assert.match(pv.querySelector("iframe").srcdoc, /tpl-classic/, "the preview uses the chosen style");
  [...pv.querySelectorAll("button")].find((b) => b.textContent === "Share with the family").click(); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(JSON.parse(w.eval("JSON.stringify(__dl)")), ["Okafor-stories.html"]);
}));

test("Family picks the picture style, and new pictures ask for it", () => withApp((w, d) => {
  w.eval('S.step = 7; S.name = "Ade"; render()');
  const box = mount(w, d, "renderFamily"), chips = [...box.querySelectorAll('[aria-label="Picture style"] .chip')];
  assert.deepEqual(chips.map((c) => c.textContent), ["Painted", "Ink and wash", "Print"]);
  assert.equal(chips[0].getAttribute("aria-pressed"), "true");
  chips[2].click(); assert.equal(w.eval("S.artStyle"), "print");
}));

test("book templates: neutral colours, a readable accent on every paper, Mono in black and white, and old saves still work", () => withApp((w) => {
  w.eval('S.name = "Okafor"; clips = [{ id: "a", who: "Mum", q: "The house", at: 1, dur: 0, blob: new Blob([]), text: "Words." }]');
  const css = (t) => w.eval(`buildMagazine(["a"], {}, {}, "", "${t}")`).match(/<style>([\s\S]*?)<\/style>/)[1];
  for (const t of ["editorial", "classic", "bold", "mono", "night"]) {
    const c = css(t); for (const brown of ["#3a332c", "#1d1712", "#f6efe3", "#7a6a58", "#2f4a3a", "#3b3129", "rgba(20,14,9"]) assert.ok(!c.includes(brown), `${t} has no ${brown}`);
  }
  assert.match(w.eval('buildMagazine(["a"], {}, {}, "", "magazine")'), /tpl-editorial/, "a family that chose Magazine gets Editorial");
  assert.match(css("mono"), /--accent:#000000/); assert.match(css("mono"), /grayscale\(1\)/);
  for (const col of ["#f0b232", "#6dbb6a", "#4ea6e8", "#1d1d1f"]) {
    w.eval(`S.color = "${col}"`);
    for (const t of ["editorial", "classic", "bold", "night"]) {
      const L = w.eval(`BOOK_LOOKS.${t}.paper`), acc = css(t).match(/--accent-text:(#[0-9a-f]{6})/)[1];
      assert.ok(w.eval(`contrast(lum("${acc}"), lum("${L}"))`) >= 4.5, `${col} reads on ${t}`);
    }
  }
}));
