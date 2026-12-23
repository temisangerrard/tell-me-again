"use strict";
// Follow-ups from what was just said. The person asking taps for them and decides what to ask; nothing here speaks to the storyteller,
// and nothing is sent without that tap and the consent already given for writing stories up.
const canSuggest = () => !!(S.consent.transcribe && rootsOk());
async function followUps(q, said, who, asked = []) {
  const p = (S.people || []).find((x) => x.n === who);
  let r; try { r = await fetch("/api/followup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: isFreeQ(q) ? "" : q, a: said, who, rel: p && p.rel !== SELF ? p.rel || "" : "", names: txNames(), asked }) }); }
  catch { throw new Error("You're offline."); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Couldn't suggest a question just now.");
  return Array.isArray(j.questions) ? j.questions.filter((x) => typeof x === "string" && x).slice(0, 3) : [];
}
