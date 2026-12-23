import test from "node:test";
import assert from "node:assert/strict";
import { SYS_SCENES, scenePrompt, parseArtPlan, artPrompt, ART_STYLE } from "../src/illustrate.js";

test("every picture shares one setting and one cast, so the set matches", () => {
  assert.match(SYS_SCENES, /"setting"/); assert.match(SYS_SCENES, /"cast"/); assert.match(SYS_SCENES, /Never invent a different country/);
  const plan = parseArtPlan('x {"setting":"Onitsha, Nigeria, the late 1960s, a busy open market","cast":"the storyteller as a girl of about ten","scenes":[{"scene":"The girl carries a basket of peppers on her head through the market.","line":"I carried the basket"},{"scene":"short"}]}', "On Saturdays I carried the basket on my head.");
  assert.equal(plan.scenes.length, 1); assert.equal(plan.scenes[0].line, "I carried the basket");
  const prompts = [artPrompt(plan, plan.scenes[0]), artPrompt(plan, { scene: "Two sisters walk to a stream along a dirt path." })];
  for (const p of prompts) { assert.match(p, /Setting: Onitsha, Nigeria, the late 1960s/); assert.match(p, /People: the storyteller as a girl/); assert.ok(p.endsWith(ART_STYLE)); }
});

test("the painter is told the storyteller's era and the family background", () => {
  const p = scenePrompt({ title: "Only the Rain", who: "Mum", rel: "parent", born: 1958, roots: "Igbo; comes from London", text: "I grew up near the market." });
  assert.match(p, /born about 1958, so a child around 1963 to 1973/); assert.match(p, /Family background: Igbo; comes from London/); assert.match(p, /the asker's parent/);
  assert.match(scenePrompt({ text: "x", born: "nonsense" }), /Storyteller's age: \(not given\)/);
});

test("a family's picture style goes into every prompt, and anything unknown falls back to the house style", async () => {
  const { ART_STYLES, artStyle } = await import("../src/illustrate.js");
  const plan = { setting: "Ibadan, the 1980s", cast: "a young man in a white shirt" }, s = { scene: "He waits outside an office." };
  assert.match(artPrompt(plan, s, "ink"), /Ink line drawing/); assert.match(artPrompt(plan, s, "print"), /linocut/);
  for (const bad of [undefined, "", "constructor", "__proto__", "<x>"]) assert.equal(artStyle(bad), ART_STYLE);
  for (const k of Object.keys(ART_STYLES)) assert.match(ART_STYLES[k], /Not a photograph\. No text/, `${k} keeps the rules`);
});
