import assert from "node:assert/strict";
import test from "node:test";
import { app } from "./app.mjs";

test("landing initialises every control without an exception", () => {
  const a = app();
  try {
    assert.equal(a.error, undefined);
    a.w.document.querySelector("#go").click();
    assert.ok(a.w.document.querySelector(".ob, #app:not(.landing)"), "Start opens sign-up");
  } finally { a.close(); }
});

test("clearing the profile name clears the saved online display name", () => {
  const a = app();
  try {
    a.w.eval('S.step = 7; S.name = "Etim"; S.me.name = "Ada"; S.elder.name = "Papa"; reseat(); render(); lsSet("sitting-name", "Ada"); renderFamily(document.querySelector("#family"));');
    const input = [...a.w.document.querySelectorAll("#family label")].find(l => l.textContent.trim() === "Your name").querySelector("input");
    input.value = "";
    input.dispatchEvent(new a.w.Event("input"));
    assert.equal(a.w.localStorage.getItem("sitting-name"), "");
    assert.equal(a.w.eval("S.seats[0]"), "You");
  } finally { a.close(); }
});

