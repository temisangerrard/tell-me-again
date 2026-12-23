"use strict";
// Pictures painted from a story's words. They live on the phone with the interview's first answer, as { blob, line }:
// line is the phrase from the story that the picture shows. Paintings, never photo-like, and always captioned as drawn.
const ART_MAX = 6;
const artHost = (sid) => interviewClips(sid)[0] || null;
const artOf = (sid) => { const c = artHost(sid); return c && Array.isArray(c.art) ? c.art.map((a, i) => ({ ...a, url: (c._artUrls || [])[i] })) : []; };
const drawing = new Map(); // sid -> the drawing in progress
// What the painter needs to keep the pictures true to the family: how the storyteller is related, when they were born, where the family comes from.
function artContext(who) {
  const p = (S.people || []).find((x) => x.n === who), born = (p && p.born) || (S.elder && S.elder.name === who ? S.elder.born : "");
  return { rel: p && p.rel !== SELF ? p.rel || "" : "", born: rootsOk() && /^\d{4}$/.test(String(born || "")) ? Number(born) : 0, roots: familyRoots() };
}

function b64Blob(b64, type) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type }); }
function setArt(c, art) {
  (c._artUrls || []).forEach((u) => URL.revokeObjectURL(u));
  if (art.length) { c.art = art; c._artUrls = art.map((a) => URL.createObjectURL(a.blob)); } else { delete c.art; delete c._artUrls; }
}

function drawStory(sid) {
  if (drawing.has(sid)) return drawing.get(sid);
  const run = (async () => {
    const st = storyFor(sid), host = artHost(sid);
    if (!st || !st.text || !host) throw new Error("Write up the story first.");
    const have = host.art || [];
    if (have.length >= ART_MAX) throw new Error(`A story can have ${ART_MAX} pictures. Remove one to draw another.`);
    let r; try { r = await fetch("/api/illustrate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: st.title || "", who: st.who || "", ...artContext(st.who), text: st.text, count: Math.min(3, ART_MAX - have.length) }) }); }
    catch { throw new Error("You're offline. Draw the pictures when you're back online."); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "The pictures didn't come out. Please try again.");
    const fresh = [];
    for (const a of (j.art || []).slice(0, ART_MAX - have.length)) {
      if (typeof a.image !== "string" || !/^[A-Za-z0-9+/]+=*$/.test(a.image)) continue;
      let blob = b64Blob(a.image, "image/jpeg"); try { blob = await shrinkPhoto(blob); } catch {}
      fresh.push({ blob, line: typeof a.line === "string" ? a.line.slice(0, 120) : "" });
    }
    if (!fresh.length) throw new Error("The pictures didn't come out. Please try again.");
    if (!clips.includes(host)) throw new Error("This story was deleted while the pictures were being painted."); // saving would bring the recording back
    setArt(host, [...have, ...fresh]); await saveClip(host);
    return fresh.length;
  })();
  drawing.set(sid, run); run.finally(() => drawing.delete(sid)).catch(() => {});
  return run;
}

// The pictures part of the story screen.
function artSection(sid, onChange) {
  const st = storyFor(sid), who = (st && st.who) || "", art = artOf(sid);
  const box = $(`<section class="artsec"><h2 class="sec">Pictures${art.length ? ` <span class="cnt">${art.length}</span>` : ""}</h2><div class="artgrid"></div><p class="err" role="status"></p></section>`);
  const grid = box.querySelector(".artgrid"), err = box.querySelector(".err");
  art.forEach((a, i) => {
    const f = $(`<figure class="artfig"><img src="${a.url || ""}" alt="${esc(a.line ? "Painting: " + a.line : "Painting for this story")}"><figcaption>${a.line ? `“${esc(a.line)}”` : ""}<button class="lnk" type="button">Remove</button></figcaption></figure>`);
    f.querySelector("button").onclick = async () => { if (!confirm("Remove this picture?")) return; const host = artHost(sid); setArt(host, (host.art || []).filter((_, k) => k !== i)); try { await saveClip(host); } catch {} onChange(); };
    grid.append(f);
  });
  if (art.length < ART_MAX) {
    const go = $(`<button class="${art.length ? "btn" : "cta"}" type="button">${art.length ? "Draw more" : "Draw pictures from this story"}</button>`);
    const note = $(`<p class="hint">${art.length ? `Painted from ${esc(who ? who + "'s" : "their")} words.` : `Paintings of the moments ${esc(who || "they")} described. About half a minute.`}</p>`);
    const busy = () => { go.disabled = true; go.textContent = "Painting…"; box.classList.add("painting"); };
    go.onclick = async () => {
      if (!(await canWriteUp())) return;
      err.textContent = ""; busy();
      try { await drawStory(sid); onChange(); } catch (e) { err.textContent = e.message; go.disabled = false; go.textContent = art.length ? "Draw more" : "Draw pictures from this story"; box.classList.remove("painting"); }
    };
    if (drawing.has(sid)) { busy(); drawing.get(sid).then(onChange, (e) => { err.textContent = e.message; }); }
    box.append(go, note);
  }
  return box;
}
