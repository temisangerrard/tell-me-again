import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = vm.createContext({});
vm.runInContext(readFileSync("js/memoir.js","utf8"),context);
const {memoirProse, memoirCheck, memoirChapters, memoirFollow} = context;

test("local review flags noise, gaps, repeated prompts and family vocabulary without rewriting them", () => {
  for (const [s,type] of [["Okay, yes.","Insufficient"],["Testing one two three","Insufficient"],["I went home because","Incomplete"],["The the the road","Suspected error"],["My first stop was Pellwik.","Suspected error"],["By the river","Clarify"],["Who came? My brother came to see me.","Clarify"]])
    assert.ok(memoirCheck(s,"Who came?","Pellwick").startsWith(type),s);
  assert.equal(memoirProse("Who came? Who came? Um, I think na my sister.","Who came?"),"I think na my sister.");
  assert.equal(memoirProse("I walked to Pellwik.",""),"I walked to Pellwik.");
  assert.match(memoirFollow("My sister came home."),/My sister came home/);
});
test("nonadjacent memories stay with their own speaker and retain evidence", () => {
  const rows=["I kept the lantern.","I rode to school.","We lit the lantern.","I bought a lantern."].map((prose,n)=>Object.freeze({prose,n,who:n===3?"B":"A"}));
  const groups = memoirChapters(rows);
  assert.equal(groups.length,3);
  assert.equal(groups[0].parts[1],rows[2]);
  assert.equal(groups[2].who,"B");
  assert.equal(memoirChapters([rows[0]]).length,1);
});
test("local composition needs no network or consent and keeps long narratives intact", () => {
  const text = "I crossed the water on foot. ".repeat(3000)+"I might have been ten.";
  assert.equal(memoirChapters([{prose:text}])[0].parts[0].prose,text);
  assert.equal(memoirProse("x".repeat(90000),"").length,90000);
});
