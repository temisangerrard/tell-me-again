"use strict";
// Turning a recording into text
/* ---------- Turning a recording into text ----------
 * The audio goes to /api/transcribe, which hands it to Cloudflare's speech model and returns the words. Nothing is kept there.
 * The words are saved with the recording on this device, and the family can edit them: AI mishears names and places. */
const TX_LANGS = [["", "Detect automatically"], ["en", "English"], ["fr", "French"], ["pt", "Portuguese"], ["ar", "Arabic"], ["yo", "Yoruba"], ["ha", "Hausa"], ["sw", "Swahili"]];
const txBusy = new Set(); // clip ids being transcribed right now
const clipRecord = (c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== "url" && k[0] !== "_")); // what gets stored: no blob URL, no UI flags
const pendingClipEdits = new Map(), clipWrites = new Set();
const saveClip = c => {
  if (DEV.has("data")) return Promise.resolve();
  const write = idbDo("readwrite", st => st.put(clipRecord(c)));
  clipWrites.add(write); write.then(() => { c._unsaved = false; clipWrites.delete(write); }, () => clipWrites.delete(write));
  return write;
};
async function flushClipEdits() {
  const queued = [...pendingClipEdits.values()].map(save => save());
  await Promise.all([...queued, ...clipWrites]);
}
async function cancelClipEdits() {
  for (const save of pendingClipEdits.values()) save.cancel();
  pendingClipEdits.clear(); await Promise.allSettled([...clipWrites]);
}
// Where the family comes from, in their own words: "Igbo, Nigerian; lives in London".
const familyRoots = () => rootsOk() ? [(S.heritage || []).join(", "), S.town ? `comes from ${S.town}` : ""].filter(Boolean).join("; ").slice(0, 160) : "";
// Names and places the family's stories already mention, most mentioned first (from lore, when it's on).
function loreNames() {
  if (!loreOn() || !rootsOk()) return []; // lore withdrawn, or consent given before this use was described
  const n = new Map(), add = (x) => { x = String(x || "").trim(); if (x) n.set(x, (n.get(x) || 0) + 1); };
  Object.values((S.lore && S.lore.clips) || {}).forEach((e) => { (e.people || []).forEach((p) => add(p.n)); (e.places || []).forEach(add); });
  return [...n].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
// Hints first, then people, home, roots and family, then what the stories have mentioned; trimmed whole, never mid-name.
const txNames = () => {
  const all = [...new Set([...String(S.hints || "").split(","), ...(S.people || []).map((x) => x.n), S.elder.name, ...S.seats.slice(2), S.me.name, S.town, ...(rootsOk() ? S.heritage || [] : []), famName(S.name), ...loreNames()].map((x) => String(x || "").trim()).filter(Boolean))];
  let out = ""; for (const x of all) { const t = out ? out + ", " + x : x; if (t.length > 170) break; out = t; } return out;
};
// One piece of audio to words. Used for a saved recording, and for an answer still being recorded when a follow-up is asked for.
async function hearWords(blob) {
  const q = new URLSearchParams(); if (S.lang) q.set("lang", S.lang); const nm = txNames(); // names go in a header, never the address, so they cannot end up in a URL log
  let r; try { r = await fetch("/api/transcribe?" + q, { method: "POST", headers: { "content-type": blob.type || "audio/webm", ...(nm ? { "x-names": encodeURIComponent(nm) } : {}) }, body: blob }); } catch { throw new Error("Couldn't reach the speech service. Check your connection and try again."); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Couldn't turn that into text. Please try again.");
  return j;
}
async function transcribeClip(c) {
  if (c.dur > 720) throw new Error("That recording is longer than 12 minutes, which is too long to turn into text in one go.");
  const j = await hearWords(c.blob);
  c.originalText ??= c.text ?? j.text ?? ""; c.text = j.text || ""; c.tx = "ai"; c.txAt = Date.now(); await saveClip(c);
  if (loreOn()) extractLore(c).catch(() => {}); // lore is a bonus; a failure here never loses the words
}
