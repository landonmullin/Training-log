import { test } from "node:test";
import assert from "node:assert/strict";
import { core as C } from "./load-core.mjs";
test("computeShift: grats count as tips; old shifts without grat are unchanged", () => {
  const old = C.computeShift({ role: "server", hours: 5, sales: 1000, tips: 200 });
  assert.equal(old.finalTips, 180); assert.equal(old.tipRate, 20);
  const g = C.computeShift({ role: "server", hours: 5, sales: 1000, tips: 200, grat: 50 });
  assert.equal(g.tips, 250); assert.equal(g.finalTips, 230); assert.equal(g.tipRate, 25);
  assert.equal(C.computeShift({ role: "supervisor", hours: 2 }).hourly, 30);
});
test("clock helpers", () => {
  assert.equal(C.hoursBetween("17:00", "01:30"), 8.5);
  assert.equal(C.fmtClock("00:05"), "12:05 AM"); assert.equal(C.fmtClock("13:30"), "1:30 PM");
  assert.equal(C.fmtElapsed(3 * 3600e3 + 12 * 60e3), "3h 12m");
});
