// Copies the web app's question bank (questions.js) into the iOS app as JSON, so both ask the same questions.
// Run from the repo root after editing questions.js:  node ios/tools/export-questions.mjs
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";
const ctx = { window: {} }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync(new URL("../../questions.js", import.meta.url), "utf8"), ctx);
const questions = ctx.QUESTIONS.map(({ id, c, d, q, f, tip, sensitive, for: forRel }) => ({ id, c, d, q, f: f || [], tip: tip || "", ...(sensitive ? { sensitive: true } : {}), ...(forRel ? { for: forRel } : {}) }));
const out = { chapters: ctx.CHAPTERS.map(({ id, label }) => ({ id, label })), relations: ctx.RELATIONS.map(([id, label]) => ({ id, label })), questions };
writeFileSync(new URL("../TellMeAgain/Resources/questions.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(`${questions.length} questions`);
