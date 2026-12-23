"use strict";
// Writing the memoir: the approved answers go to the writing model together, and come back as chapters whose passages each name the
// recordings they came from. The draft lives in S.memoir: { title, made, edited, chapters: [{ title, who, quote, parts: [{ from: [clip ids], text, ai, basis }] }], left: [clip ids] }.
const memoirBasis = (rows) => hashStr(rows.map((r) => r.source).join("\n"));
const memoirBody = (rows) => {
  const who = rows[0].who, p = (S.people || []).find((x) => x.n === who), self = p && p.rel === SELF;
  return { who, rel: p && !self ? p.rel || "" : "", asker: self ? "" : (S.me && S.me.name) || "", roots: familyRoots(), names: txNames(), qa: rows.map((r) => ({ q: isFreeQ(r.c.q) ? "" : r.c.q, a: r.source })) };
};
// One storyteller at a time ("I" is one person), in pieces the server takes whole.
function memoirBatches(rows, count = 30, size = 45000) {
  const out = [];
  for (const who of new Set(rows.map((r) => r.who))) {
    let now = null, used = 0;
    for (const r of rows.filter((x) => x.who === who)) {
      if (!now || now.length >= count || used + r.source.length > size) { out.push(now = []); used = 0; }
      now.push(r); used += r.source.length;
    }
  }
  return out;
}
async function memoirPost(url, body) {
  let r; try { r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); }
  catch { throw new Error("You're offline. Your answers are safe; write the memoir when you're back online."); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Couldn't write the memoir. Please try again.");
  return j;
}
// Words that were probably heard wrong, across every chosen answer. A failed check never stops the writing.
async function memoirNames(rows) {
  const found = await Promise.all(memoirBatches(rows).map((b) => memoirPost("/api/story", { ...memoirBody(b), task: "names" }).then((j) => Array.isArray(j.names) ? j.names : [], () => [])));
  const seen = new Set((S.memoirWords || []).map((x) => x.toLowerCase()));
  return found.flat().filter((x) => !seen.has(x.heard.toLowerCase()) && seen.add(x.heard.toLowerCase())).slice(0, 12);
}
// Nothing is saved until every part has come back, so a failure leaves the last draft exactly as it was.
async function writeMemoir(rows) {
  const chapters = [], left = [], titles = [];
  const done = await Promise.all(memoirBatches(rows).map(async (b) => [b, await memoirPost("/api/memoir", memoirBody(b))]));
  for (const [b, j] of done) {
    titles.push(j.title);
    for (const c of j.chapters || []) chapters.push({ title: c.title, who: b[0].who, quote: c.quote || "", parts: c.passages.map((p) => {
      const from = p.from.map((n) => b[n - 1]).filter(Boolean);
      return { from: from.map((r) => r.c.id), text: p.text, ai: p.text, basis: memoirBasis(from) };
    }).filter((p) => p.from.length) });
    left.push(...(j.left || []).map((n) => b[n - 1]).filter(Boolean).map((r) => r.c.id));
  }
  if (!chapters.length) throw new Error("There wasn't enough said to make a memoir. Add an answer or two and try again.");
  S.memoir = { title: titles.find(Boolean) || "", made: Date.now(), edited: false, chapters, left }; save();
  return S.memoir;
}
// The draft as the editor and the book read it. `rows` is every answer on the review screen, chosen or not.
function memoirGroups(rows) {
  const by = new Map(rows.map((r) => [r.c.id, r])), shown = new Set();
  return S.memoir.chapters.map((ch) => {
    const words = ch.parts.reduce((n, p) => n + p.text.split(/\s+/).length, 0), at = words > 110 ? ch.parts.findIndex((p) => ch.quote && p.text.includes(ch.quote)) : -1;
    return { title: ch.title, who: ch.who, saved: ch, parts: ch.parts.map((p, i) => {
      const from = p.from.map((id) => by.get(id)).filter(Boolean);
      return { from, who: ch.who, prose: p.text, saved: p, quote: i === at ? ch.quote : "", c: from[0] && from[0].c, source: from.map((r) => r.source).join("\n\n"),
        blocked: from.length < p.from.length || from.some((r) => !r.chosen), stale: p.basis !== memoirBasis(from),
        photos: from.filter((r) => r.photo && !shown.has(r) && shown.add(r)) };
    }) };
  });
}
// A deleted recording takes the passages written from it.
function pruneMemoir() {
  if (!S.memoir) return;
  const live = new Set(clips.map((c) => c.id)), before = JSON.stringify(S.memoir);
  S.memoir.chapters.forEach((c) => { c.parts = c.parts.filter((p) => p.from.every((id) => live.has(id))); if (c.quote && !c.parts.some((p) => p.text.includes(c.quote))) c.quote = ""; });
  S.memoir.chapters = S.memoir.chapters.filter((c) => c.parts.length); S.memoir.left = S.memoir.left.filter((id) => live.has(id));
  if (!S.memoir.chapters.length) delete S.memoir;
  if (before !== JSON.stringify(S.memoir)) save();
}
