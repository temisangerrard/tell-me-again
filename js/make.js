"use strict";
// Make tab: magazine, storybook, film
// The Book tab: the magazine as it stands, made from real stories, and the extras made from them.
function renderMake(box) {
  const f = famName(S.name), items = bookItems(), stories = items.filter((x) => x.sid);
  box.replaceChildren($(`<h1 class="title">Book</h1>`));
  if (clips.length) {
    const memoir = $('<button class="cta" type="button">Make a memoir</button>');
    memoir.onclick = () => memoirSheet();
    box.append(memoir);
  }
  if (!items.length) {
    const e = $(`<section class="bookempty"><div class="thumb mag"><small>Issue 01</small><b>The ${esc(f || "family")} issue</b></div>
      <h2>Your first story goes here</h2><p class="para">Ask one question and the answer becomes the first pages.</p>
      <button class="cta" type="button">Ask a question</button></section>`);
    e.querySelector(".cta").onclick = () => { const t = document.querySelector('[data-t="sit"]'); if (t) t.click(); };
    box.append(e); return;
  }
  const lead = items.find((x) => x.art && x.art.length) || items.find((x) => x.photo) || items[0];
  const pic = (lead.art && lead.art.length && (artOf(lead.sid)[0] || {}).url) || lead.photoUrl || ""; // the object URL lives on the clip that holds the photo, not on the Blob
  const pages = 3 + items.reduce((n, x) => n + 1 + Math.ceil((x.text || "").length / 2200) + (x.art || []).length, 0);
  const cover = $(`<section class="bookhero"><div class="bookcover">${pic ? `<img src="${esc(pic)}" alt="">` : ""}<small>Issue 01</small><b>The ${esc(f || "family")}s</b></div>
    <p class="bookfacts"><b>${items.length}</b> ${items.length === 1 ? "story" : "stories"} · about <b>${pages}</b> pages</p>
    <button class="cta" type="button" id="mk">Preview the magazine</button></section>`);
  cover.querySelector("#mk").onclick = magazineSheet; box.append(cover);
  const list = $(`<section><h2 class="sec">In the book <span class="cnt">${items.length}</span></h2><ul class="booklist"></ul></section>`);
  items.forEach((x, i) => list.querySelector("ul").append($(`<li><span class="bknum">${String(i + 1).padStart(2, "0")}</span><div><b>${esc(x.q || "A story")}</b><span>${esc(x.who || "")}${x.who ? " · " : ""}${new Date(x.at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span></div></li>`)));
  box.append(list);
  if (stories.length) { const films = $(`<section><h2 class="sec">Films</h2></section>`); films.append(filmShelf(storyItems())); box.append(films); } // one still per story with a voice, made on this phone
}
const closeBtn = (close) => { const b = $(`<button class="btn" type="button" style="width:100%;margin-top:16px">Close</button>`); b.onclick = close; return b; };
/* ---------- A publication made from the family's selected words ---------- */
// photos: { story id: "data:image/...;base64,..." }, read ahead of time by magazinePhotos(), since this builds synchronously.
const SAFE_IMG = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
const magazineReady = (c) => !!c && (!!(c.text && c.text.trim()) || !!c.photo);
// A pull quote prints only while the story still says it, word for word: edits win.
const quoteIn = (q, text) => { const flat = (x) => String(x || "").replace(/[“”"]/g, "").replace(/\s+/g, " ").trim().toLowerCase().replace(/[.!?]+$/, ""); return q && flat(text).includes(flat(q)) ? q : ""; };
// What can go in the book: one story per written-up interview, then anything else with words or a photo, oldest first.
function bookItems() {
  const done = storiesOf().filter((s) => s.text && s.text.trim() && interviewClips(s.sid).length), inStory = new Set(done.map((s) => s.sid));
  const st = done.map((s) => { const parts = interviewClips(s.sid), host = parts[0] || {};
    return { id: s.id, sid: s.sid, q: s.title || "A story", text: s.text, quote: quoteIn(s.quote, s.text), at: s.at, who: s.who, photo: (parts.find((c) => c.photo) || {}).photo, photoUrl: (parts.find((c) => c.photo) || {})._photoUrl || "", art: host.art || [], voiced: true,
      qa: parts.filter((c) => c.text && c.text.trim()).map((c) => ({ q: isFreeQ(c.q) ? "" : c.q, a: c.text.trim() })) }; });
  const loose = clips.filter((c) => !(c.sid && inStory.has(c.sid)) && magazineReady(c)).map((c) => ({ id: c.id, q: c.q, text: c.text || "", at: c.at, who: c.who, photo: c.photo, photoUrl: c._photoUrl || "", art: [], qa: [], voiced: hasAudio(c) }));
  return [...st, ...loose].sort((a, b) => a.at - b.at);
}
const dataUrl = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(""); r.readAsDataURL(blob); });
async function magazinePhotos(ids) {
  const out = {}, items = bookItems();
  for (const id of ids) { const c = items.find((x) => x.id === id); if (c && c.photo) out[id] = await dataUrl(c.photo); }
  return out;
}
// Pictures painted for each story: { id: [{ src, line }] }, and the house display font, read ahead since the build is synchronous.
async function magazineArt(ids) {
  const out = {}, items = bookItems();
  for (const id of ids) { const c = items.find((x) => x.id === id); if (c && c.art.length) out[id] = await Promise.all(c.art.map(async (a) => ({ src: await dataUrl(a.blob), line: a.line || "" }))); }
  return out;
}
const MAG_FONT = "fonts/3b58e8bdf7.woff2"; // Bricolage Grotesque, Latin, every weight
async function magazineFont() { try { const r = await fetch(MAG_FONT); return r.ok ? await dataUrl(await r.blob()) : ""; } catch { return ""; } }
const SAFE_FONT = /^data:(font\/woff2|application\/octet-stream|application\/font-woff2);base64,[A-Za-z0-9+/]+=*$/;

// Book templates. Each is a full design, picked from a preview: paper, ink, type and how pictures sit.
// The family's colour is the accent in every one but Mono; it's darkened on white or lightened at night when it wouldn't read.
const SANS = '"House","Helvetica Neue",Arial,sans-serif', SERIF = '"Iowan Old Style","Palatino Linotype",Georgia,serif';
const BOOK_LOOKS = {
  editorial: { name: "Editorial", paper: "#ffffff", ink: "#111111", ink2: "#2e2e30", muted: "#6e6e73", rule: "#e4e4e7", around: "#ececee", display: SANS, body: SERIF },
  classic: { name: "Classic", paper: "#fdfcfa", ink: "#161616", ink2: "#333333", muted: "#707070", rule: "#e3e1dd", around: "#ebeae7", display: SERIF, body: SERIF },
  bold: { name: "Bold", paper: "#ffffff", ink: "#0d0d0d", ink2: "#2a2a2a", muted: "#5f5f63", rule: "#e4e4e7", around: "#ececee", display: SANS, body: SERIF },
  mono: { name: "Mono", paper: "#ffffff", ink: "#000000", ink2: "#222222", muted: "#666666", rule: "#dddddd", around: "#e6e6e6", display: SANS, body: '"Helvetica Neue",Arial,sans-serif', ink_accent: true },
  night: { name: "Night", paper: "#0f0f11", ink: "#f3f3f1", ink2: "#d4d4d2", muted: "#9b9ba1", rule: "#2b2b30", around: "#000000", display: SANS, body: SERIF, dark: true },
};
const BOOK_TPLS = Object.entries(BOOK_LOOKS).map(([k, v]) => [k, v.name]);
const bookTpl = (t) => (t === "magazine" ? "editorial" : typeof t === "string" && Object.hasOwn(BOOK_LOOKS, t) ? t : "editorial"); // "magazine" was the first template's name
const mixHex = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
function bookAccent(color, look) { // the accent as text on this paper: at least 4.5:1, nudged toward the ink
  if (look.ink_accent) return look.ink;
  let c = color; for (let t = .15; contrast(lum(c), lum(look.paper)) < 4.5 && t < 1.01; t += .15) c = mixHex(color, look.ink, Math.min(t, 1)); return c;
}
const MADE_WITH = "Made with Tell Me Again · tellagain.app"; // on every book, so people who see one know where it came from
function buildMagazine(ids, photos = {}, art = {}, font = "", tpl = S.bookTpl) {
  tpl = bookTpl(tpl); const look = BOOK_LOOKS[tpl];
  if (!Array.isArray(ids) || !ids.length) throw new Error("Choose at least one story with a transcript.");
  const items = bookItems(), selected = ids.map(id => items.find(c => c.id === id));
  if (new Set(ids).size !== ids.length || selected.some(c => !c || !((c.text && c.text.trim()) || photos[c.id]))) throw new Error("Every selected story needs a transcript.");
  const family = famName(S.name) || "Our family", color = /^#[0-9a-f]{6}$/i.test(S.color) ? S.color : "#e26b3f";
  const fill = look.ink_accent ? look.ink : look.dark && lum(color) < .02 ? look.ink : color, onFill = onAccent(fill), accentText = bookAccent(color, look);
  const me = (S.me && S.me.name) || "", issued = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const photoOf = (c) => (SAFE_IMG.test(photos[c.id] || "") ? photos[c.id] : "");
  const artOfItem = (c) => (Array.isArray(art[c.id]) ? art[c.id] : []).filter((a) => a && SAFE_IMG.test(a.src || "")).slice(0, 6);
  const heroOf = (c) => { const a = artOfItem(c)[0]; return a ? { src: a.src, line: a.line, painted: true } : photoOf(c) ? { src: photoOf(c), line: "", painted: false } : null; };
  const num = (i) => String(i + 1).padStart(2, "0");
  const said = (c) => (c.who ? `${c.who}'s words` : "their words");
  const paras = (text) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const leadIn = (p) => { const m = p.match(/^(\S+(?:\s+\S+){0,3}[,.]?)([\s\S]*)$/); return m ? `<span class="lead">${esc(m[1])}</span>${esc(m[2]).replace(/\n/g, "<br>")}` : esc(p); };
  const fig = (a, c, cls = "") => `<figure class="${cls}"><img src="${a.src}" alt=""><figcaption>${a.line ? `“${esc(a.line)}”` : ""}<span>${a.painted === false ? "Photo" : `Painted from ${esc(said(c))}`}</span></figcaption></figure>`;
  const coverItem = selected.find((c) => heroOf(c)) || selected[0], cover = heroOf(coverItem), lead = selected[0];
  const voices = [...new Set(selected.map((c) => c.who).filter(Boolean))];
  const story = (c, i) => {
    const onCover = c === coverItem && !!cover; // its first picture is already the cover
    const pics = artOfItem(c), photo = photoOf(c), hero = heroOf(c), ps = paras(c.text || ""), extra = pics.slice(1).map((a) => ({ ...a, painted: true }));
    if (photo && pics.length) extra.push({ src: photo, line: "", painted: false });
    const body = ps.map((p, k) => `<p${k === 0 ? ' class="first"' : ""}>${k === 0 ? leadIn(p) : esc(p).replace(/\n/g, "<br>")}</p>${extra.length && k % 2 === 1 && k < ps.length - 1 ? fig(extra.shift(), c, "inl") : ""}`).join("") + extra.map((a) => fig(a, c, "inl")).join("");
    const quote = c.quote && hero ? `<section class="sheet quote"><img class="bleed" src="${(pics[1] || pics[0] || { src: photo }).src}" alt=""><blockquote><p>“${esc(c.quote)}”</p><cite>${esc(c.who || family)}</cite></blockquote></section>` : "";
    const qa = c.qa && c.qa.length ? `<section class="iv"><span class="kick">From the interview</span><h3>What ${me ? esc(me) : "we"} asked</h3><dl>${c.qa.map((x) => `${x.q ? `<dt>${esc(x.q)}</dt>` : ""}<dd>${esc(x.a)}</dd>`).join("")}</dl></section>` : "";
    return `${hero && !onCover ? `<section class="sheet pic"><img class="bleed" src="${hero.src}" alt="">${hero.line ? `<p class="piccap">“${esc(hero.line)}”</p>` : ""}</section>` : ""}
    <article><span class="kick">${num(i)}${c.who ? ` · ${esc(c.who)}` : ""}</span><h2>${esc(c.q)}</h2>${c.quote && !hero ? `<p class="dek">“${esc(c.quote)}”</p>` : ""}${!hero && photo ? fig({ src: photo, line: "", painted: false }, c) : ""}
      <div class="story-text">${body}</div><p class="recorded">${c.voiced ? "Recorded" : "Written"} ${esc(new Date(c.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))}${c.who ? ` · ${esc(c.who)}` : ""}<span class="made">${MADE_WITH}</span></p>${qa}</article>${quote}`;
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'"><title>${esc(family)} — Family stories</title><style>
  ${SAFE_FONT.test(font) ? `@font-face{font-family:"House";src:url(${font}) format("woff2");font-weight:400 800;font-display:block}` : ""}
  :root{--accent:${fill};--on-accent:${onFill};--accent-text:${accentText};--ink:${look.ink};--ink2:${look.ink2};--paper:${look.paper};--muted:${look.muted};--rule:${look.rule};--display:${look.display};--serif:${look.body};--onpic:#ffffff;--onpic-soft:rgba(255,255,255,.8)}
  *{box-sizing:border-box;margin:0;padding:0}html{background:${look.around}}body{color:var(--ink);font:18px/1.65 var(--serif);padding:18px 0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .sheet,article{background:var(--paper);max-width:780px;margin:0 auto 18px;position:relative;overflow-wrap:anywhere;box-shadow:0 1px 2px rgba(0,0,0,.06),0 8px 28px rgba(0,0,0,.07)}
  .sheet{aspect-ratio:4/5;overflow:hidden}.bleed{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .kick{display:block;font:600 11px/1.4 var(--display);letter-spacing:.16em;text-transform:uppercase;color:var(--accent-text)}
  .cover::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.5),rgba(0,0,0,0) 26%,rgba(0,0,0,0) 48%,rgba(0,0,0,.82))}
  .cover.plain{background:var(--accent)}.cover.plain::after{display:none}.cover.plain .mast,.cover.plain .head,.cover.plain .head .kick{color:var(--on-accent)}.cover.plain .mast{border-color:currentColor}
  .mast{position:absolute;z-index:2;top:5%;left:7%;right:7%;display:flex;justify-content:space-between;align-items:baseline;gap:16px;color:var(--onpic);border-bottom:1px solid rgba(255,255,255,.55);padding-bottom:14px}
  .mast b{font:800 clamp(24px,5vw,40px)/1 var(--display);letter-spacing:-.01em}.mast span{font:600 10px var(--display);letter-spacing:.16em;text-transform:uppercase;text-align:right}
  .head{position:absolute;z-index:2;left:7%;right:7%;bottom:7%;color:var(--onpic)}.head .kick{color:var(--onpic-soft)}
  .head h1{font:800 clamp(40px,9vw,72px)/.92 var(--display);letter-spacing:-.02em;margin:10px 0 14px;text-wrap:balance}.head p{font:italic 19px/1.4 var(--serif);max-width:30em}
  .contents{padding:9% 8%}.contents h2,article h2{font:800 clamp(32px,6vw,48px)/.98 var(--display);letter-spacing:-.02em;margin:12px 0 26px;text-wrap:balance}
  .contents ol{list-style:none;border-top:2px solid var(--ink)}.contents li{display:grid;grid-template-columns:56px 1fr;gap:12px;padding:15px 0;border-bottom:1px solid var(--rule)}
  .contents li>span{font:800 22px var(--display);color:var(--accent-text)}.contents b{display:block;font:600 18px/1.25 var(--display)}.contents em{font:italic 15px var(--serif);color:var(--muted)}
  .facts{display:flex;gap:36px;flex-wrap:wrap;margin-top:34px;border-top:2px solid var(--ink);padding-top:18px}
  .facts div{font:600 10px var(--display);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}.facts b{display:block;font:800 26px var(--display);letter-spacing:-.01em;text-transform:none;color:var(--ink);margin-bottom:2px}
  .piccap{position:absolute;z-index:2;left:7%;right:7%;bottom:6%;color:var(--onpic);font:italic 20px/1.35 var(--serif);text-shadow:0 1px 18px rgba(0,0,0,.7)}
  article{padding:8% 8% 7%}.dek{font:italic 20px/1.4 var(--serif);color:var(--muted);margin:-8px 0 22px}
  .story-text p{margin:0 0 16px;hyphens:auto}.story-text .lead{font:800 1.05em var(--display);color:var(--accent-text);letter-spacing:-.01em}
  figure{margin:26px 0;break-inside:avoid}figure img{display:block;width:100%;height:auto}
  figcaption{display:flex;justify-content:space-between;gap:16px;font:italic 14px/1.4 var(--serif);color:var(--muted);margin-top:8px}figcaption span{font:600 10px var(--display);letter-spacing:.12em;text-transform:uppercase;font-style:normal;flex:none}
  .recorded{font:600 10px var(--display);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);border-top:1px solid var(--rule);padding-top:14px;margin-top:26px}
  .iv{margin-top:36px;padding-top:22px;border-top:2px solid var(--ink)}.iv h3{font:800 26px/1.1 var(--display);margin:8px 0 14px}
  .iv dt{font:600 15px/1.35 var(--display);color:var(--ink);margin-top:16px}.iv dd{font:15px/1.6 var(--serif);margin-top:4px;color:var(--ink2)}
  .quote::after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.88),rgba(0,0,0,.45) 45%,rgba(0,0,0,0) 75%)}
  .quote blockquote{position:absolute;z-index:2;left:8%;right:8%;bottom:9%;color:var(--onpic)}.quote p{font:800 clamp(30px,6vw,46px)/1.02 var(--display);letter-spacing:-.02em;text-wrap:balance}
  .quote cite{display:block;margin-top:16px;font:600 11px var(--display);letter-spacing:.16em;text-transform:uppercase;font-style:normal;color:var(--onpic-soft)}
  .back{background:var(--ink);color:var(--paper);display:flex;flex-direction:column;justify-content:flex-end;padding:9% 8%}.back b{font:800 40px/1 var(--display);letter-spacing:-.02em}
  .back p{font:italic 19px/1.45 var(--serif);margin:14px 0 30px;max-width:26em;opacity:.85}.back span{font:600 10px var(--display);letter-spacing:.16em;text-transform:uppercase;border-top:1px solid currentColor;padding-top:14px;opacity:.75}
  .back::before{content:"";width:48px;height:6px;background:var(--accent);margin-bottom:22px}
  .recorded .made{float:right;letter-spacing:.1em;opacity:.8}.madeby{margin-top:22px;font:600 10px var(--display);letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
  /* Classic: a book. Serif throughout, pictures framed on the page, centred titles, nothing dark. */
  .tpl-classic .cover,.tpl-classic .quote,.tpl-classic .back{background:var(--paper);color:var(--ink)}
  .tpl-classic .cover::after,.tpl-classic .quote::after,.tpl-classic .back::before{display:none}.tpl-classic .cover .bleed{top:19%;left:12%;width:76%;height:44%}
  .tpl-classic .mast{color:var(--ink);border-color:var(--rule);justify-content:center;flex-direction:column;align-items:center;text-align:center;gap:6px}.tpl-classic .mast span{text-align:center;color:var(--muted)}
  .tpl-classic .head{color:var(--ink);text-align:center;bottom:8%}.tpl-classic .head .kick{color:var(--accent-text)}.tpl-classic .head h1{font-weight:600;font-size:clamp(30px,6.5vw,50px);line-height:1.05}.tpl-classic .head p{margin:0 auto;color:var(--muted)}
  .tpl-classic .cover.plain .mast,.tpl-classic .cover.plain .head{color:var(--ink)}.tpl-classic .cover.plain .head .kick{color:var(--accent-text)}
  .tpl-classic .sheet.pic .bleed{top:9%;left:10%;width:80%;height:72%}.tpl-classic .piccap{color:var(--ink2);text-shadow:none;bottom:7%;text-align:center}
  .tpl-classic .quote .bleed{display:none}.tpl-classic .quote blockquote{color:var(--ink);top:30%;bottom:auto;text-align:center}.tpl-classic .quote p{font-weight:500;font-style:italic}.tpl-classic .quote cite{color:var(--accent-text)}
  .tpl-classic article h2,.tpl-classic .contents h2{font-weight:600;text-align:center}.tpl-classic article>.kick,.tpl-classic .contents>.kick{text-align:center}
  .tpl-classic .story-text .lead{font-variant:small-caps;color:var(--ink);font-weight:600;letter-spacing:.04em}
  .tpl-classic .back{align-items:center;text-align:center;justify-content:center}.tpl-classic .back b{font-weight:600}.tpl-classic .back span{border-color:var(--rule)}
  /* Bold: the family's colour fills the cover, the quotes and the back; pictures sit framed inside it. */
  .tpl-bold .cover,.tpl-bold .quote,.tpl-bold .back{background:var(--accent);color:var(--on-accent)}
  .tpl-bold .cover::after,.tpl-bold .quote::after,.tpl-bold .back::before{display:none}.tpl-bold .cover .bleed{top:17%;left:7%;width:86%;height:50%}
  .tpl-bold .mast,.tpl-bold .head,.tpl-bold .head .kick{color:var(--on-accent)}.tpl-bold .mast{border-color:currentColor}.tpl-bold .head h1{font-size:clamp(36px,8vw,64px)}
  .tpl-bold .quote .bleed{display:none}.tpl-bold .quote blockquote{color:var(--on-accent);top:12%;bottom:auto}.tpl-bold .quote p{font-size:clamp(36px,8vw,64px);line-height:.98}.tpl-bold .quote cite{color:var(--on-accent);opacity:.8}
  .tpl-bold .contents li>span{font-size:34px}.tpl-bold .contents ol,.tpl-bold .facts,.tpl-bold .iv{border-color:var(--accent);border-width:4px}
  .tpl-bold article h2{font-size:clamp(36px,7vw,58px)}.tpl-bold .back span{border-color:currentColor}
  /* Mono: black on white, pictures in black and white, sans throughout. Cheapest to print. */
  .tpl-mono img{filter:grayscale(1) contrast(1.05)}.tpl-mono{font-size:17px;line-height:1.6}
  .tpl-mono .back::before{background:var(--paper)}.tpl-mono .head h1,.tpl-mono article h2,.tpl-mono .contents h2{letter-spacing:-.03em}
  /* Night: dark paper, light type. Made for screens. */
  .tpl-night .back{background:#000;color:var(--ink)}.tpl-night .sheet,.tpl-night article{box-shadow:0 0 0 1px var(--rule)}
  @media(max-width:560px){body{font-size:17px}.contents,article{padding:36px 22px}}
  @page{size:A4;margin:0}
  @media print{html,body{background:var(--paper)}body{padding:0}.sheet,article{box-shadow:none}.sheet,article{max-width:none;margin:0}.sheet{width:210mm;height:297mm;aspect-ratio:auto;break-after:page}article{padding:20mm 20mm 18mm;break-after:page}.contents{width:auto;height:auto;min-height:297mm}h2,h3,dt{break-after:avoid}p,dd{orphans:3;widows:3}}
  </style></head><body class="tpl-${tpl}">
  <section class="sheet cover${cover ? "" : " plain"}">${cover ? `<img class="bleed" src="${cover.src}" alt="">` : ""}<div class="mast"><b>The ${esc(family)}s</b><span>Issue one · ${esc(issued)}</span></div>
    <div class="head"><span class="kick">${esc([lead.who, S.town].filter(Boolean).join(" · ") || "Family stories")}</span><h1>${esc(lead.q)}</h1><p>${selected.length === 1 ? `${esc(lead.who || "A story")}, in ${lead.who ? "their" : "our"} own words` : `${selected.length} stories, in ${voices.length === 1 ? esc(voices[0]) + "'s" : "our"} own words`}${me ? `. Told to ${esc(me)}.` : "."}</p></div></section>
  <section class="sheet contents"><span class="kick">In this issue</span><h2>${voices.length === 1 ? `${esc(voices[0])}, in their own words` : "Our stories"}</h2>
    <ol>${selected.map((c, i) => `<li><span>${num(i)}</span><div><b>${esc(c.q)}</b><em>${esc(c.who || "")}</em></div></li>`).join("")}</ol>
    <div class="facts"><div><b>${selected.length}</b>${selected.length === 1 ? "story" : "stories"}</div><div><b>${voices.length || 1}</b>${voices.length === 1 ? "voice" : "voices"}</div><div><b>${esc(issued)}</b>issued</div></div><p class="madeby">${MADE_WITH}</p></section>
  ${selected.map(story).join("")}
  <section class="sheet back"><b>The ${esc(family)}s</b>${S.saying ? `<p>“${esc(S.saying)}”</p>` : `<p>Recorded at home, in their own words.</p>`}<span>${MADE_WITH} · ${esc(issued)}</span></section>
  </body></html>`;
}
// A small cover in the template's own paper, ink, type and colour, so people choose by eye.
function tplMini(k) {
  const L = BOOK_LOOKS[k], c = /^#[0-9a-f]{6}$/i.test(S.color) ? S.color : "#e26b3f", fill = L.ink_accent ? L.ink : c, acc = bookAccent(c, L);
  const fam = esc(famName(S.name) || "Family"), font = L.display.replace(/"/g, "'");
  // picture over the whole cover (Editorial, Mono) or framed on the page (Classic, Bold, Night)
  const [bg, ink, kick, bleed] = { editorial: ["#111", "#fff", "#fff", true], mono: ["#000", "#fff", "#fff", true], classic: [L.paper, L.ink, acc, false], bold: [fill, onAccent(fill), onAccent(fill), false], night: [L.paper, L.ink, acc, false] }[k];
  return `<span class="mini${bleed ? " bleed" : ""}${k === "classic" ? " centre" : ""}${k === "mono" ? " grey" : ""}" style="background:${bg};color:${ink};font-family:${font}"><b>The ${fam}s</b><i></i><em style="color:${kick}">Story one</em></span>`;
}
function magazineSheet() {
  const available = bookItems();
  const body = $(`<div><h2>Make a magazine</h2><div class="mag-stories"></div><label style="display:flex;gap:12px;align-items:flex-start;margin:24px 0"><input id="reviewed" type="checkbox" style="margin-top:5px"><span>I've reviewed these transcripts and have permission to include them.</span></label><button class="cta" type="button" disabled>Preview magazine</button><p class="err" role="status"></p></div>`);
  const selected = new Set(available.map((c) => c.id)); // every story starts in the book; untick any to leave out
  // The book's look, chosen once and kept.
  const tpl = $(`<div class="field"><span class="lbl">Template</span><div class="tpls" role="group" aria-label="Template">${BOOK_TPLS.map(([k, l]) => `<button class="tpl" type="button" data-tpl="${k}" aria-pressed="${bookTpl(S.bookTpl) === k}">${tplMini(k)}<span>${l}</span></button>`).join("")}</div></div>`);
  tpl.querySelectorAll(".tpl").forEach((b) => b.onclick = () => { S.bookTpl = b.dataset.tpl; save(); tpl.querySelectorAll(".tpl").forEach((x) => x.setAttribute("aria-pressed", x === b)); });
  body.querySelector("h2").after(tpl);
  const go = body.querySelector(".cta"), reviewed = body.querySelector("#reviewed");
  const sync = () => { go.disabled = !selected.size || !reviewed.checked; };
  available.forEach(c => {
    const row = $(`<label style="display:flex;gap:12px;align-items:flex-start;border-bottom:1px solid var(--line);padding:16px 0"><input type="checkbox" style="margin-top:5px"><span>${esc(c.q)}${c.art && c.art.length ? ` · ${c.art.length} ${c.art.length === 1 ? "picture" : "pictures"}` : c.photo ? " · with photo" : ""}</span></label>`);
    row.querySelector("input").checked = true;
    row.querySelector("input").onchange = e => { if (e.target.checked) selected.add(c.id); else selected.delete(c.id); reviewed.checked = false; sync(); };
    body.querySelector(".mag-stories").append(row);
  });
  if (!available.length) body.querySelector(".mag-stories").append($(`<p class="para" style="margin-top:16px">Stories with words or a photo go here. Under Sit, turn a recording into text, write a story or add a photo.</p>`));
  reviewed.onchange = sync;
  const close = sheet("Make a family magazine", body); body.append(closeBtn(close));
  go.onclick = async () => {
    try {
      const ids = [...selected], html = buildMagazine(ids, await magazinePhotos(ids), await magazineArt(ids), await magazineFont());
      publicationPreview(html);
    } catch (e) { body.querySelector(".err").textContent = e.message; }
  };
}

function publicationPreview(html, label = "Family magazine") {
  const preview = $(`<div><h2>${label}</h2><iframe title="${label} preview" sandbox="" style="width:100%;height:55vh;border:1px solid var(--line);margin:20px 0"></iframe><button class="cta" type="button">Print / Save PDF</button><button class="btn" type="button" style="width:100%;margin-top:12px">Download ${label === "Book" ? "book" : "magazine"}</button><p class="err" role="status"></p></div>`);
  preview.querySelector("iframe").srcdoc = html; measure("book_previewed");
  const closePreview = sheet(label, preview); preview.append(closeBtn(closePreview));
  const file = `${(famName(S.name) || "family").replace(/[^\p{L}\p{N}]+/gu, "-")}-stories.html`, blob = new Blob([html], { type: "text/html" });
  preview.querySelector(".btn").onclick = () => { downloadFile(blob, file); measure("book_downloaded"); };
  const share = $(`<button class="btn" type="button" style="width:100%;margin-top:12px">Share with the family</button>`); preview.querySelector(".btn").before(share);
  share.onclick = async () => { // the whole book as one file they can open on any phone; a download where sharing isn't offered
    const f = typeof File === "function" ? new File([blob], file, { type: "text/html" }) : null;
    try { if (f && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: `The ${famName(S.name) || "family"} stories` }); measure("book_shared"); return; } } catch (e) { if (e && e.name === "AbortError") return; }
    downloadFile(blob, file); measure("book_downloaded");
  };
  preview.querySelector(".cta").onclick = () => {
    const publication = window.open("", "_blank");
    if (!publication) { preview.querySelector(".err").textContent = "Allow pop-ups to print the book, or download it and print from your browser."; return; }
    measure("print_requested"); publication.opener = null; publication.document.write(html); publication.document.close();
    publication.focus(); Promise.all([...publication.document.images].map(img => img.decode().catch(() => {}))).then(() => publication.document.fonts.ready).then(() => publication.print());
  };
}
