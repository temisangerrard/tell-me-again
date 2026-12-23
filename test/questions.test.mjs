import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const w = {}; w.window = w; runInNewContext(readFileSync(new URL("../questions.js", import.meta.url), "utf8"), w);
const { QUESTIONS: Q, CHAPTERS: C, RELATIONS: R } = w, rels = R.map(([k]) => k), pages = ["story", "recipe", "timeline", "tree", "saying", "portrait", "object"];

test("every question is complete and well-formed", () => {
  const ids = new Set();
  for (const q of Q) {
    assert.ok(q.id && !ids.has(q.id), `unique id: ${q.id}`); ids.add(q.id);
    assert.ok(C.some((c) => c.id === q.c), `${q.id}: chapter exists`);
    assert.ok([1, 2, 3, 4].includes(q.d), `${q.id}: depth 1 to 4`);
    assert.ok(q.q.length > 15, `${q.id}: a real prompt`); assert.equal((q.q.match(/\?/g) || []).length <= 2, true, `${q.id}: one idea at a time`);
    assert.ok(Array.isArray(q.f) && q.f.length >= 3 && q.f.every((f) => /\?/.test(f)) && new Set(q.f).size === q.f.length, `${q.id}: at least three different follow-ups, all questions`);
    assert.ok(q.tip && q.tip.length > 10, `${q.id}: a tip for the asker`);
    assert.ok(pages.includes(q.page), `${q.id}: a book page type`);
    if (q.for) assert.ok(q.for.length && q.for.every((r) => rels.includes(r)), `${q.id}: for uses known relations`);
    if (q.photo !== undefined) assert.ok(typeof q.photo === "string" && q.photo.length > 5, `${q.id}: photo prompt`);
  }
});

test("the writing stays human: no em dashes, no 'not this, it's that', no banned words", () => {
  for (const q of Q) for (const t of [q.q, q.tip, ...q.f]) {
    assert.ok(!/[—–]/.test(t), `${q.id}: no dashes in "${t}"`);
    assert.ok(!/\bnot (just|only|a|an|about)\b[^.?]*[,;] (it'?s|but)/i.test(t), `${q.id}: "${t}"`);
    assert.ok(!/\bmotto\b/i.test(t), `${q.id}: avoid that word`);
  }
});

test("the bank covers every chapter, every kind of relationship and every depth", () => {
  for (const c of C) assert.ok(Q.filter((q) => q.c === c.id).length >= 3, `${c.id} has questions`);
  for (const r of rels.filter((x) => x !== "other")) {
    const mine = w.questionsFor(r); assert.ok(mine.length >= 30, `${r}: ${mine.length} questions`);
    for (const d of [1, 2, 3]) assert.ok(mine.some((q) => q.d === d), `${r}: depth ${d}`);
  }
  assert.ok(Q.filter((q) => q.for && q.for.includes("sibling")).length >= 8, "siblings have questions written for them");
  assert.ok(Q.filter((q) => q.photo).length >= 10, "photo prompts exist for the book");
});

test("questions written for one relationship are not offered to another", () => {
  const sib = w.questionsFor("sibling").map((q) => q.id), gp = w.questionsFor("grandparent").map((q) => q.id);
  assert.ok(sib.includes("us-room") && !gp.includes("us-room"), "shared-room question is for siblings");
  assert.ok(gp.includes("par-grand") && !sib.includes("par-grand"), "grandparent question is for grandparents");
  assert.equal(w.questionsFor("").length, Q.length, "an unknown relationship sees everything");
});

test("when we don't know who someone is to you, we only suggest questions that suit anyone", () => {
  for (const rel of [undefined, "", "other"]) {
    const s = w.suggestFor(rel);
    assert.ok(s.length >= 30, "still plenty to ask");
    assert.ok(s.every((q) => !q.for), `no relationship-specific question for ${JSON.stringify(rel)}`);
  }
  assert.ok(w.suggestFor("sibling").some((q) => q.id === "us-room"), "a known sibling still gets sibling questions");
});

const YES_NO = /^(is|are|was|were|am|do|does|did|have|has|had|can|could|would|will|should|shall)\b/i;
test("questions and follow-ups open stories: none starts with a yes/no word", () => {
  for (const q of Q) {
    assert.ok(!YES_NO.test(q.q), `${q.id}: "${q.q}" can be answered yes or no`);
    for (const f of q.f) assert.ok(!YES_NO.test(f), `${q.id}: follow-up "${f}" can be answered yes or no`);
  }
});

test("sensitive questions tell the asker how to offer a way out", () => {
  const sens = Q.filter((q) => q.sensitive);
  assert.ok(sens.length >= 10, "hard topics are marked");
  for (const q of sens) assert.match(q.tip, /skip|stop|break|pass|say no/i, `${q.id}: tip offers a way out`);
});

test("the bank follows a life spine, with turning points in every era", () => {
  assert.ok(Q.length >= 200, `${Q.length} questions`);
  const spine = ["names", "home", "fun", "work", "money", "journey", "travel", "love", "parent", "turns", "faith", "hard", "wisdom"];
  for (const c of spine) {
    assert.ok(C.some((x) => x.id === c), `${c} is a chapter`);
    assert.ok(Q.some((q) => q.c === c && q.d >= 3), `${c} has a deeper question that opens a turning point`);
  }
  assert.ok(Q.filter((q) => q.c === "work").length >= 15, "first job, second job and how each one came");
  assert.ok(Q.filter((q) => q.c === "money").length >= 10, "how money was earned, saved and lost");
  assert.equal(Object.keys(w.CHAPTER_PAGE).sort().join(), C.map((c) => c.id).sort().join(), "every chapter has a book page type");
});

test("questions for anyone work read aloud or answered about your own life", () => {
  for (const q of Q.filter((x) => !x.for)) for (const t of [q.q, ...q.f]) assert.ok(!/\b(me|my|I)\b/.test(t), `${q.id}: "${t}" speaks as the asker`);
  const mine = w.suggestFor("self");
  assert.ok(mine.length >= 150, "someone telling their own life gets the whole spine");
  for (const c of ["work", "money", "journey", "travel", "love", "turns", "hard", "wisdom"]) assert.ok(mine.some((q) => q.c === c), `self: ${c}`);
});

test("questions kept from the old bank keep their ids, and a retired id stays retired", () => {
  const ids = new Set(Q.map((q) => q.id));
  for (const id of ["names-10oxgwg", "home-1sgtqm0", "work-1pi3dc4", "work-13aaxr6", "love-1agvsse", "journey-1w7cijf", "us-room", "par-news", "thg-old", "wisdom-zjh00n"]) assert.ok(ids.has(id), id);
  assert.ok(!ids.has("love-w3rbdj"));
  const src = readFileSync(new URL("../questions.js", import.meta.url), "utf8");
  assert.equal((src.match(/\{ id: "[^"]+", c: "/g) || []).length, Q.length, "every question has its id written out, so rewording never changes it");
});
