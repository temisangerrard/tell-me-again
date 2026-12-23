"use strict";
// Make tab: magazine, storybook, film
const BADGES = [
  ["First story", () => S.told >= 1], ["Five stories", () => S.told >= 5], ["Ten stories", () => S.told >= 10],
  ["Full table", () => S.seats.length >= 4], ["First win", () => totalWins() >= 1], ["Two weeks running", () => streak() >= 2],
  ["Half a season", () => S.sittings.length >= SEASON / 2], ["Season done", () => S.sittings.length >= SEASON], ["Games night", () => totalWins() >= 5]
];
function renderMake(box) {
  const f = famName(S.name);
  const kinds = {
    magazine: { thumb: `<div class="thumb mag"><small>Issue 01</small><b>The ${esc(f)} issue</b></div>`, d: "" },
    storybook: { thumb: `<div class="thumb book"><small>Storybook</small><b>${esc(f)} family tales</b><i></i><i></i></div>`, d: "" },
    short: { thumb: `<div class="thumb film"><b style="margin-top:auto">The ${esc(f)} short</b></div>`, d: "" }
  };
  box.replaceChildren($(`<h1 class="title">Make something</h1>`));
  const makeMagazine = $(`<button class="cta" type="button" style="margin-top:24px">Make a magazine</button>`);
  makeMagazine.onclick = magazineSheet; box.append(makeMagazine);
  const list = $(`<ul class="works"></ul>`);
  MAKES.filter(([id]) => READY_MAKES.includes(id)).forEach(([id, label]) => {
    const k = kinds[id], mine = S.makes.includes(id);
    const li = $(`<li class="work">${k.thumb}<div><h3>${label}${mine ? `<span class="chosen">Chosen</span>` : ""}</h3><button class="btn" type="button">Preview</button></div></li>`);
    li.querySelector("button").onclick = () => ({ magazine: previewMag, storybook: previewBook, short: previewShort })[id]();
    list.append(li);
  });
  box.append(list);
  const hit = BADGES.filter(([, ok]) => ok()).length;
  box.append($(`<h2 class="sec">Milestones <span class="cnt">${hit} of ${BADGES.length}</span></h2>`),
    $(`<ul class="miles">${BADGES.map(([n, ok]) => `<li class="${ok() ? "on" : ""}">${esc(n)}<span style="position:absolute;left:-9999px">${ok() ? ", done" : ", not yet"}</span></li>`).join("")}</ul>`));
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
    return { id: s.id, sid: s.sid, q: s.title || "A story", text: s.text, quote: quoteIn(s.quote, s.text), at: s.at, who: s.who, photo: (parts.find((c) => c.photo) || {}).photo, art: host.art || [], voiced: true,
      qa: parts.filter((c) => c.text && c.text.trim()).map((c) => ({ q: isFreeQ(c.q) ? "" : c.q, a: c.text.trim() })) }; });
  const loose = clips.filter((c) => !(c.sid && inStory.has(c.sid)) && magazineReady(c)).map((c) => ({ id: c.id, q: c.q, text: c.text || "", at: c.at, who: c.who, photo: c.photo, art: [], qa: [], voiced: hasAudio(c) }));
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

function buildMagazine(ids, photos = {}, art = {}, font = "") {
  if (!Array.isArray(ids) || !ids.length) throw new Error("Choose at least one story with a transcript.");
  const items = bookItems(), selected = ids.map(id => items.find(c => c.id === id));
  if (new Set(ids).size !== ids.length || selected.some(c => !c || !((c.text && c.text.trim()) || photos[c.id]))) throw new Error("Every selected story needs a transcript.");
  const family = famName(S.name) || "Our family", color = /^#[0-9a-f]{6}$/i.test(S.color) ? S.color : "#b8532f";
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
      <div class="story-text">${body}</div><p class="recorded">${c.voiced ? "Recorded" : "Written"} ${esc(new Date(c.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))}${c.who ? ` · ${esc(c.who)}` : ""}</p>${qa}</article>${quote}`;
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'"><title>${esc(family)} — Family stories</title><style>
  ${SAFE_FONT.test(font) ? `@font-face{font-family:"House";src:url(${font}) format("woff2");font-weight:400 800;font-display:block}` : ""}
  :root{--accent:${color};--ink:#1d1712;--paper:#f6efe3;--muted:#7a6a58;--rule:#d8cbb7;--cream:#f6efe3;--warm:#f0b27a;--display:"House","Avenir Next","Helvetica Neue",Arial,sans-serif;--serif:"Iowan Old Style","Palatino Linotype",Georgia,serif}
  *{box-sizing:border-box;margin:0;padding:0}html{background:#3a332c}body{color:var(--ink);font:18px/1.65 var(--serif);-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .sheet,article{background:var(--paper);max-width:780px;margin:0 auto 18px;position:relative;overflow-wrap:anywhere}
  .sheet{aspect-ratio:4/5;overflow:hidden}.bleed{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
  .kick{display:block;font:600 11px/1.4 var(--display);letter-spacing:.18em;text-transform:uppercase;color:var(--accent)}
  .cover::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,14,9,.55),rgba(20,14,9,0) 26%,rgba(20,14,9,0) 50%,rgba(20,14,9,.85))}
  .cover.plain{background:var(--accent)}.cover.plain::after{background:linear-gradient(180deg,rgba(0,0,0,.1),rgba(0,0,0,.35))}
  .mast{position:absolute;z-index:2;top:5%;left:7%;right:7%;display:flex;justify-content:space-between;align-items:baseline;gap:16px;color:var(--cream);border-bottom:1px solid rgba(246,239,227,.6);padding-bottom:14px}
  .mast b{font:800 clamp(24px,5vw,40px)/1 var(--display);letter-spacing:-.01em}.mast span{font:600 10px var(--display);letter-spacing:.18em;text-transform:uppercase;text-align:right}
  .head{position:absolute;z-index:2;left:7%;right:7%;bottom:7%;color:var(--cream)}.head .kick{color:var(--warm)}
  .head h1{font:800 clamp(40px,9vw,72px)/.92 var(--display);letter-spacing:-.02em;margin:10px 0 14px;text-wrap:balance}.head p{font:italic 19px/1.4 var(--serif);max-width:30em}
  .contents{padding:9% 8%}.contents h2,article h2{font:800 clamp(32px,6vw,48px)/.98 var(--display);letter-spacing:-.02em;margin:12px 0 26px;text-wrap:balance}
  .contents ol{list-style:none;border-top:1.5px solid var(--ink)}.contents li{display:grid;grid-template-columns:56px 1fr;gap:12px;padding:15px 0;border-bottom:1px solid var(--rule)}
  .contents li>span{font:800 22px var(--display);color:var(--accent)}.contents b{display:block;font:600 18px/1.25 var(--display)}.contents em{font:italic 15px var(--serif);color:var(--muted)}
  .facts{display:flex;gap:30px;flex-wrap:wrap;margin-top:34px;background:#2f4a3a;color:var(--cream);padding:22px 24px;border-radius:4px}
  .facts div{font:600 10px var(--display);letter-spacing:.14em;text-transform:uppercase}.facts b{display:block;font:800 24px var(--display);letter-spacing:0;text-transform:none;color:var(--warm)}
  .piccap{position:absolute;z-index:2;left:7%;right:7%;bottom:6%;color:var(--cream);font:italic 20px/1.35 var(--serif);text-shadow:0 1px 18px rgba(0,0,0,.7)}
  article{padding:8% 8% 7%}.dek{font:italic 20px/1.4 var(--serif);color:var(--muted);margin:-8px 0 22px}
  .story-text p{margin:0 0 16px;hyphens:auto}.story-text .lead{font:800 1.05em var(--display);color:var(--accent);letter-spacing:-.01em}
  figure{margin:26px 0;break-inside:avoid}figure img{display:block;width:100%;height:auto;border-radius:3px}
  figcaption{display:flex;justify-content:space-between;gap:16px;font:italic 14px/1.4 var(--serif);color:var(--muted);margin-top:8px}figcaption span{font:600 10px var(--display);letter-spacing:.12em;text-transform:uppercase;font-style:normal;flex:none}
  .recorded{font:600 10px var(--display);letter-spacing:.14em;text-transform:uppercase;color:var(--muted);border-top:1px solid var(--rule);padding-top:14px;margin-top:26px}
  .iv{margin-top:36px;padding-top:22px;border-top:1.5px solid var(--ink)}.iv h3{font:800 26px/1.1 var(--display);margin:8px 0 14px}
  .iv dt{font:600 15px/1.35 var(--display);color:var(--accent);margin-top:14px}.iv dd{font:15px/1.55 var(--serif);margin-top:4px;color:#3b3129}
  .quote::after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,rgba(29,23,18,.92),rgba(29,23,18,.5) 45%,rgba(29,23,18,0) 75%)}
  .quote blockquote{position:absolute;z-index:2;left:8%;right:8%;bottom:9%;color:var(--cream)}.quote p{font:800 clamp(30px,6vw,46px)/1.02 var(--display);letter-spacing:-.02em;text-wrap:balance}
  .quote cite{display:block;margin-top:16px;font:600 11px var(--display);letter-spacing:.18em;text-transform:uppercase;font-style:normal;color:var(--warm)}
  .back{background:var(--accent);color:var(--cream);display:flex;flex-direction:column;justify-content:flex-end;padding:9% 8%}.back b{font:800 40px/1 var(--display);letter-spacing:-.02em}
  .back p{font:italic 19px/1.45 var(--serif);margin:14px 0 30px;max-width:26em}.back span{font:600 10px var(--display);letter-spacing:.16em;text-transform:uppercase;border-top:1px solid rgba(246,239,227,.45);padding-top:14px}
  @media(max-width:560px){body{font-size:17px}.contents,article{padding:36px 22px}}
  @page{size:A4;margin:0}
  @media print{html,body{background:var(--paper)}.sheet,article{max-width:none;margin:0}.sheet{width:210mm;height:297mm;aspect-ratio:auto;break-after:page}article{padding:20mm 20mm 18mm;break-after:page}.contents{width:auto;height:auto;min-height:297mm}h2,h3,dt{break-after:avoid}p,dd{orphans:3;widows:3}}
  </style></head><body>
  <section class="sheet cover${cover ? "" : " plain"}">${cover ? `<img class="bleed" src="${cover.src}" alt="">` : ""}<div class="mast"><b>The ${esc(family)}s</b><span>Issue one · ${esc(issued)}</span></div>
    <div class="head"><span class="kick">${esc([lead.who, S.town].filter(Boolean).join(" · ") || "Family stories")}</span><h1>${esc(lead.q)}</h1><p>${selected.length === 1 ? `${esc(lead.who || "A story")}, in ${lead.who ? "their" : "our"} own words` : `${selected.length} stories, in ${voices.length === 1 ? esc(voices[0]) + "'s" : "our"} own words`}${me ? `. Told to ${esc(me)}.` : "."}</p></div></section>
  <section class="sheet contents"><span class="kick">In this issue</span><h2>${voices.length === 1 ? `${esc(voices[0])}, in their own words` : "Our stories"}</h2>
    <ol>${selected.map((c, i) => `<li><span>${num(i)}</span><div><b>${esc(c.q)}</b><em>${esc(c.who || "")}</em></div></li>`).join("")}</ol>
    <div class="facts"><div><b>${selected.length}</b>${selected.length === 1 ? "story" : "stories"}</div><div><b>${voices.length || 1}</b>${voices.length === 1 ? "voice" : "voices"}</div><div><b>${esc(issued)}</b>issued</div></div></section>
  ${selected.map(story).join("")}
  <section class="sheet back"><b>The ${esc(family)}s</b>${S.saying ? `<p>“${esc(S.saying)}”</p>` : `<p>Recorded at home, in their own words.</p>`}<span>Tell Me Again · ${esc(issued)}</span></section>
  </body></html>`;
}
function magazineSheet() {
  const available = bookItems();
  const body = $(`<div><h2>Make a magazine</h2><div class="mag-stories"></div><label style="display:flex;gap:12px;align-items:flex-start;margin:24px 0"><input id="reviewed" type="checkbox" style="margin-top:5px"><span>I've reviewed these transcripts and have permission to include them.</span></label><button class="cta" type="button" disabled>Preview magazine</button><p class="err" role="status"></p></div>`);
  const selected = new Set();
  const go = body.querySelector(".cta"), reviewed = body.querySelector("#reviewed");
  const sync = () => { go.disabled = !selected.size || !reviewed.checked; };
  available.forEach(c => {
    const row = $(`<label style="display:flex;gap:12px;align-items:flex-start;border-bottom:1px solid var(--line);padding:16px 0"><input type="checkbox" style="margin-top:5px"><span>${esc(c.q)}${c.art && c.art.length ? ` · ${c.art.length} ${c.art.length === 1 ? "picture" : "pictures"}` : c.photo ? " · with photo" : ""}</span></label>`);
    row.querySelector("input").onchange = e => { if (e.target.checked) selected.add(c.id); else selected.delete(c.id); reviewed.checked = false; sync(); };
    body.querySelector(".mag-stories").append(row);
  });
  if (!available.length) body.querySelector(".mag-stories").append($(`<p class="para" style="margin-top:16px">Stories with words or a photo go here. Under Sit, turn a recording into text, write a story or add a photo.</p>`));
  reviewed.onchange = sync;
  const close = sheet("Make a family magazine", body); body.append(closeBtn(close));
  go.onclick = async () => {
    try {
      const ids = [...selected], html = buildMagazine(ids, await magazinePhotos(ids), await magazineArt(ids), await magazineFont());
      const preview = $(`<div><h2>Family magazine</h2><iframe title="Family magazine preview" sandbox="" style="width:100%;height:55vh;border:1px solid var(--line);margin:20px 0"></iframe><button class="cta" type="button">Print / Save PDF</button><button class="btn" type="button" style="width:100%;margin-top:12px">Download magazine</button><p class="err" role="status"></p></div>`);
      preview.querySelector("iframe").srcdoc = html;
      const closePreview = sheet("Family magazine", preview); preview.append(closeBtn(closePreview));
      preview.querySelector(".btn").onclick = () => downloadFile(new Blob([html], { type: "text/html" }), "family-magazine.html");
      preview.querySelector(".cta").onclick = () => {
        const publication = window.open("", "_blank");
        if (!publication) { preview.querySelector(".err").textContent = "Allow pop-ups to print the magazine, or download it and print from your browser."; return; }
        publication.opener = null; publication.document.write(html); publication.document.close();
        publication.focus(); setTimeout(() => publication.print(), 150);
      };
    } catch (e) { body.querySelector(".err").textContent = e.message; }
  };
}

async function previewMag() {
  const body = $(`<div><h2>Cover preview</h2><canvas class="cvs" role="img" aria-label="Magazine cover preview"></canvas>
    <button class="cta" type="button" id="dl" style="margin-top:16px">Save the cover</button></div>`);
  const close = sheet("Magazine cover preview", body); body.append(closeBtn(close));
  const cv = body.querySelector("canvas"), W = 800, H = 1060, ctx = cv.getContext("2d"), f = famName(S.name).toUpperCase();
  cv.width = W; cv.height = H;
  try { await Promise.all([document.fonts.load('800 100px "Barlow Condensed"'), document.fonts.load("600 30px Inter")]); } catch {}
  ctx.fillStyle = S.color; ctx.fillRect(0, 0, W, H);
  const ink = onAccent(S.color); // dark text on light covers, white on dark ones
  ctx.globalAlpha = .13; ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(W - 40, 150, 290, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = ink; ctx.textBaseline = "alphabetic";
  ctx.font = '700 26px -apple-system, Inter, sans-serif'; ctx.fillText("ISSUE 01  ·  SEASON ONE", 60, 86);
  ctx.font = '800 120px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.fillText("THE", 56, 250);
  let fs = 330; ctx.font = `800 ${fs}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  while (ctx.measureText(f).width > W - 110 && fs > 70) { fs -= 6; ctx.font = `800 ${fs}px "Barlow Condensed", "Arial Narrow", sans-serif`; }
  ctx.fillText(f, 52, 250 + fs * .82);
  ctx.font = '800 120px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.fillText("ISSUE", 56, 250 + fs * .82 + 120);
  const topics = S.chapters.map((id) => (CHAPTERS.find((c) => c.id === id) || {}).label).filter(Boolean).slice(0, 4);
  ctx.font = '600 34px -apple-system, Inter, sans-serif'; topics.forEach((t, i) => ctx.fillText("— " + t, 60, H - 330 + i * 52));
  const spoken = (clips.find((c) => c.text && c.text.trim()) || {}).text, firstLine = spoken ? (spoken.trim().match(/^.{20,110}?[.!?](\s|$)/) || [spoken.trim().slice(0, 100)])[0].trim() : "";
  const pull = S.saying || firstLine;
  if (pull) { ctx.font = 'italic 500 30px -apple-system, Inter, sans-serif'; const q = "“" + pull + "”"; let line = "", y = H - 110, lines = [];
    q.split(" ").forEach((w) => { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > W - 120 && line) { lines.push(line); line = w; } else line = t; }); lines.push(line);
    lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, 60, y - (Math.min(lines.length, 2) - 1 - i) * -40 - 40)); }
  ctx.font = '700 22px -apple-system, Inter, sans-serif'; ctx.fillText("TELL ME AGAIN", 60, H - 40);
  body.querySelector("#dl").onclick = () => cv.toBlob((bl) => { const a = document.createElement("a"); a.href = URL.createObjectURL(bl); a.download = `${famName(S.name).toLowerCase().replace(/[^a-z0-9]+/g, "-") || "family"}-issue-01.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); });
}
function previewBook() {
  const f = famName(S.name), told = S.asked.slice(0, 5), pages = [{ cover: true }];
  const words = clips.filter((c) => c.text && c.text.trim()).slice().reverse().slice(0, 8); // their actual words, oldest first
  if (words.length) words.forEach((c) => pages.push({ q: c.q, a: c.text.trim() }));
  else (told.length ? told : QUESTIONS.filter((q) => S.chapters.includes(q.c)).slice(0, 3).map((q) => q.q)).forEach((q) => pages.push({ q, idea: !told.length }));
  pages.push({ end: true });
  const body = $(`<div><h2>Storybook preview</h2><div class="pager" tabindex="0" aria-label="Storybook pages"></div><p class="hint" id="pn" style="text-align:center;margin-top:8px" role="status"></p></div>`);
  const pg = body.querySelector(".pager");
  pages.forEach((p, i) => pg.append($(p.cover ? `<div class="pg cv"><small>A family storybook</small><b>${esc(f)} family tales</b><p>Told by ${esc(S.elder.name || "the family")}</p><span class="shape"></span></div>`
    : p.end ? `<div class="pg"><small>The end</small><b>To be continued</b><p>Every sitting adds a page.</p><span class="shape"></span></div>`
    : `<div class="pg"><small>${p.idea ? "Page idea" : "Page " + i}</small><div class="q">${esc(p.q)}</div>${p.a ? `<p class="ans">${esc(p.a)}</p>` : `<p>Their answer goes here, in their own words.</p>`}</div>`)));
  const pn = body.querySelector("#pn"), upd = () => { const w = pg.firstChild.getBoundingClientRect().width + 12; pn.textContent = `Page ${Math.min(pages.length, Math.round(pg.scrollLeft / w) + 1)} of ${pages.length}`; };
  pg.addEventListener("scroll", upd, { passive: true }); upd();
  const close = sheet("Storybook preview", body); body.append(closeBtn(close));
}
function previewShort() {
  const f = famName(S.name), body = $(`<div><h2>Short film preview</h2><p class="hint" style="margin-top:8px">Title sequence only</p><div id="stage"></div>
    <button class="cta" type="button" id="rp" style="margin-top:16px">Play again</button></div>`);
  const lines = [["sm", "A Tell Me Again film"], ["", `The ${f} family`], ["sm", "Starring"], ...S.seats.filter(Boolean).slice(0, 4).map((n) => ["", n]), ["sm", "Season one"]];
  const play = () => { const st = body.querySelector("#stage"); const r = $(`<div class="reel" aria-label="Title sequence">${lines.map(([c, t], i) => `<div class="${c}" style="--i:${i}">${esc(t)}</div>`).join("")}</div>`); st.replaceChildren(r); };
  body.querySelector("#rp").onclick = play; play();
  const close = sheet("Short film preview", body); body.append(closeBtn(close));
}

