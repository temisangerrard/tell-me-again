"use strict";
// Local, extractive editing. A passage always belongs to exactly one recording.
// Keep wording, tense and uncertainty. Never complete a sentence by guessing.
function memoirProse(text, question) {
  let s = text.trim().replace(/^(?:(?:umm*|uh+)[, ]+)+/i, ""), q = (question || "").trim().replace(/[?.!]+$/, "");
  if (q && q !== "Free story") {
    const prompt = new RegExp("^" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+") + "(?=[?.!,:\\s]|$)[?.!,:\\s]*", "iu");
    while (prompt.test(s)) s = s.replace(prompt, "");
  }
  return s.replace(/\b(?:umm+|um|uh+)\b[, ]*/gi, "").replace(/([^.!?\n]{10,240}[.!?])(?:\s+\1)+/gi, "$1").trim();
}
function memoirCheck(text, q, hints) {
  const s = memoirProse(text, q), words = s.match(/[\p{L}\p{N}’'-]+/gu) || [];
  if (!s || /^(?:(?:ok(?:ay)?|yes|no|yeah|right|thanks|thank you|mm+|uh huh|testing|test|one two three)[\s,.!]*)+$/i.test(s))
    return "Insufficient · prompt, test or acknowledgement";
  if (/\b(?:inaudible|unintelligible|unclear)\b|\?\?+|\b(\w+)(?:\s+\1){2,}\b/i.test(s)) return "Suspected error · replay this part";
  for (const term of hints.split(",").map(x => x.trim()).filter(x => x.length >= 4)) {
    const a = term.toLowerCase();
    for (const word of words) {
      const b = word.toLowerCase();
      if (a === b || Math.abs(a.length - b.length) > 1) continue;
      let i = 0;
      while (a[i] === b[i]) i++;
      if (a.slice(i + +(a.length >= b.length)) === b.slice(i + +(a.length <= b.length))) return "Suspected error · " + word + " or " + term + "?";
    }
  }
  if (/(?:\b(?:and|but|because|then|the|to)|…|\.\.\.|-)\s*$/i.test(s)) return "Incomplete · check the ending";
  if (/\b(?:mic(?:rophone)? check|testing (?:1|one)|can you hear me)\b/i.test(s)) return "Insufficient · possible sound check";
  if (words.length >= 5 && (new Set(words.map(w => w.toLowerCase())).size < words.length / 3 || words.filter(w => w.length === 1).length > words.length * .65)) return "Suspected error · fragmented speech";
  if (words.length < 5 || /\?/.test(s) || (q && text.trim().toLowerCase().startsWith(q.toLowerCase()))) return "Clarify · short answer or question";
  return "Ready";
}
function memoirTopics(s) {
  return new Set((s.toLowerCase().match(/[\p{L}’']{4,}/gu) || []).filter(w => !/^(?:there|that|they|their|with|what|when|where|then|this|from|could|would|were|have|been|about|into|only|always|never|every|remember|think|just|more|said|some|very|first|after|before|again|because|still|used|went|back|your|them|which|like|made|once|time|really|didn’t|didn't)$/.test(w)));
}
function memoirChapters(rows) {
  const groups = [];
  for (const row of rows) {
    const terms = memoirTopics(row.prose);
    let best, score = 0;
    for (const g of groups) {
      if (g.who !== row.who) continue;
      const weight = row.theme ? +(g.theme === row.theme) : g.theme ? 0 :
        [...terms].reduce((n, t) => n + (g.count.get(t) || 0), 0);
      if (weight > score) { best = g; score = weight; }
    }
    if (!best) {
      best = { who: row.who, theme: row.theme, count: new Map(), parts: [] };
      groups.push(best);
    }
    best.parts.push(row);
    for (const t of terms) best.count.set(t, (best.count.get(t) || 0) + 1);
  }
  for (const g of groups) {
    const key = [...g.count].sort((a,b) => b[1] - a[1])[0]?.[0];
    const phrases = g.parts.flatMap(p => p.prose.split(/[.!?,;:\n]/).map(x => x.trim()).filter(Boolean));
    const phrase = phrases.find(x => x.toLowerCase().includes(key) && x.split(/\s+/).length <= 8);
    g.title = g.theme || phrase || (key && key[0].toUpperCase() + key.slice(1)) || phrases[0] || "";
  }
  return groups;
}
function memoirFollow(s) {
  const focus = s.split(/[.!?\n]/).map(x => x.trim()).find(x => x.length > 3);
  if (!focus) return "What would you like to add?";
  const ask = /\b(mother|father|sister|friend|brother|aunt|uncle)\b/i.test(focus) ? "What was that relationship like for you?" :
    /\b(smell|taste|cook|sound|kitchen)\b/i.test(focus) ? "What do you remember noticing?" :
    /\b(moved|left|later|grew)\b/i.test(focus) ? "What changed for you, if anything?" :
    /\b(home|street|town|village)\b/i.test(focus) ? "How would you describe that place?" :
    /\b(felt|feel)\b/i.test(focus) ? "How do you feel about it now?" : "Is there a particular moment you’d like to describe?";
  return "“" + focus.split(/\s+/).slice(0,12).join(" ") + "” — " + ask;
}
