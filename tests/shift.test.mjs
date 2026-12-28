import { test } from "node:test";
import assert from "node:assert/strict";
import { core as C } from "./load-core.mjs";
const T = "2026-12-28";
const form = o => ({ id: null, role: "server", date: T, mode: "direct", hours: "", in: "", out: "", sales: "", tips: "", grat: "", notes: "", receipts: [], ...o });

test("receiptParse cleans numbers, times and dates", () => {
  const r = C.receiptParse('```json\n{"date":"2026-12-27","clock_in":"4:58 PM","clock_out":"22:41","hours":"5.72","net_sales":"$1,234.50","tips":210.255,"gratuity":"45","tips_include_gratuity":false}\n```');
  assert.deepEqual(r, { date: "2026-12-27", in: "16:58", out: "22:41", hours: 5.72, sales: 1234.5, tips: 210.26, grat: 45 });
});
test("receiptParse: gratuity already inside tips is not counted twice", () => {
  const r = C.receiptParse('{"net_sales":1000,"tips":250,"gratuity":50,"tips_include_gratuity":true}');
  assert.equal(r.tips, 200); assert.equal(r.grat, 50);
});
test("receiptParse: garbage gives nulls, not made-up values", () => {
  assert.equal(C.receiptParse("sorry, I can't read it"), null);
  assert.deepEqual(C.receiptParse('{"net_sales":null,"tips":"n/a","clock_in":"99:99","date":"yesterday","hours":-3}'),
    { date: null, in: null, out: null, hours: null, sales: null, tips: null, grat: null });
});
test("receiptMerge fills empty boxes and reports what it filled", () => {
  const f = form();
  const m = C.receiptMerge(f, { date: "2026-12-27", in: "16:58", out: "22:41", hours: 5.7, sales: 1234.5, tips: 210, grat: 45 }, T);
  assert.equal(f.sales, "1234.5"); assert.equal(f.tips, "210"); assert.equal(f.grat, "45");
  assert.equal(f.mode, "time"); assert.equal(f.in, "16:58"); assert.equal(f.date, "2026-12-27");
  assert.equal(m.differs.length, 0); assert.ok(m.filled.includes("sales") && m.filled.includes("hours"));
});
test("receiptMerge never silently overwrites typed values or the app's own clock", () => {
  const f = form({ sales: "1200", clocked: true, mode: "time", in: "17:00", out: "22:40" });
  const m = C.receiptMerge(f, { date: T, in: "16:58", out: "22:41", hours: null, sales: 1234.5, tips: 210, grat: null }, T);
  assert.equal(f.sales, "1200"); assert.equal(f.in, "17:00"); assert.equal(f.tips, "210");
  assert.deepEqual(m.differs, [{ key: "sales", value: 1234.5 }]);
});
test("receiptMerge ignores implausible dates", () => {
  const f = form(); C.receiptMerge(f, { date: "2019-01-01", sales: 5 }, T); assert.equal(f.date, T);
  const g = form(); C.receiptMerge(g, { date: "2027-03-01", sales: 5 }, T); assert.equal(g.date, T);
});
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
