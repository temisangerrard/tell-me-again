"use strict";
// Local checks and the offline arrangement. Nothing here sends anything, and nothing here removes words someone meant.
// "Um" is a word in Portuguese and German, so it only goes when it stands alone as a pause, or when the family says they speak English.
function memoirProse(text, question, lang = "") {
  let s = text.trim(), q = (question || "").trim().replace(/[?.!]+$/, "");
  const fill = (x) => {
    let t = x.replace(/\b(?:u+mm+|uhh+)\b[, ]*/gi, "").replace(/([,.!?]) uh, /gi, "$1 ").replace(/^uh, /i, "").replace(/([.!?]\s+)uh, /gi, "$1");
    if (!lang || lang === "en") t = t.replace(/(^|[.!?]\s+)um,\s+(?!(?:dois|duas)\b)/gi, "$1").replace(/, um, /gi, ", ");
    if (lang === "en") t = t.replace(/\b(?:um|uh(?![- ]huh))\b[, ]*/gi, "");
    return t.trim();
  };
  s = fill(s);
  if (q && q !== "Free story") {
    const prompt = new RegExp("^" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+") + "(?=[?.!,:\\s]|$)[?.!,:\\s]*", "iu");
    while (prompt.test(s)) s = s.replace(prompt, "");
    s = fill(s);
  }
  return s !== text.trim() ? s.replace(/^\p{Ll}/u, (c) => c.toUpperCase()) : s;
}
// How many letters apart two spellings are; stops caring past 2.
function memoirApart(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
// A word in the answer that looks like a family word spelled wrong. A name only ever matches a word written like a name.
function memoirMisheard(s, hints) {
  const terms = hints.split(/[,\s]+/).map((x) => x.trim()).filter((x) => x.length >= 4), known = new Set(hints.toLowerCase().split(/[,\s]+/));
  const lower = new Set(s.match(/(?<![\p{L}\p{N}])\p{Ll}[\p{L}’'-]*/gu) || []);
  for (const m of s.matchAll(/[\p{L}\p{N}’'-]+/gu)) {
    const word = m[0].replace(/[’']s$/, ""), w = word.toLowerCase(), first = !m.index || /[.!?]\s+$/.test(s.slice(0, m.index));
    if (w.length < 4 || known.has(w)) continue;
    for (const term of terms) {
      const t = term.toLowerCase(), name = term !== t;
      if (name && (word === w || lower.has(w) || (first && t.length < 5))) continue;
      const d = memoirApart(w, t), far = name && t.length >= 6 && w[0] === t[0] ? 2 : 1;
      if (d && d <= far) return word + " or " + term + "?";
    }
  }
  return "";
}
function memoirCheck(text, q, hints, lang) {
  const s = memoirProse(text, q, lang), words = s.match(/[\p{L}\p{N}’'-]+/gu) || [];
  if (!s || /^(?:(?:ok(?:ay)?|yes|no|yeah|right|thanks|thank you(?: very much| so much)?|mm+|uh huh|testing|test|one two three)[\s,.!]*)+$/i.test(s))
    return "Insufficient · prompt, test or acknowledgement";
  if (/\b(?:inaudible|unintelligible|unclear)\b|\?\?+|\b(\w+)(?:\s+\1){2,}\b/i.test(s)) return "Suspected error · replay this part";
  const said = s.split(/(?<=[.!?])\s+/).map((x) => x.toLowerCase()).filter((x) => x.length > 9);
  if (said.some((x, i) => i > 1 && x === said[i - 1] && x === said[i - 2])) return "Suspected error · the same words repeat";
  const heard = memoirMisheard(s, hints);
  if (heard) return "Suspected error · " + heard;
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
// Names, numbers and telling words in a passage that none of its recordings contain. A pointer for whoever is reading, not a verdict.
function memoirUnsaid(text, source) {
  const stem = (w) => w.toLowerCase().replace(/’/g, "'").replace(/'.*$/, "").slice(0, 5);
  const said = new Set((source.match(/[\p{L}\p{N}’']+/gu) || []).map(stem)), out = new Set();
  for (const m of text.matchAll(/[\p{L}\p{N}’']+/gu)) {
    const w = m[0], first = !m.index || /[.!?“"\n]\s*$/.test(text.slice(0, m.index));
    if (said.has(stem(w))) continue;
    if (/\d/.test(w) || (/^\p{Lu}./u.test(w) && !first) || (w.length > 5 && !/^(?:because|although|though|before|after|while|where|there|their|would|could|should|which|always|myself|himself|herself|themselves|around|another|between|without)$/i.test(w))) out.add(w);
  }
  return [...out].slice(0, 6);
}
