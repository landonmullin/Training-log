import { test } from "node:test";
import assert from "node:assert/strict";
import { core as C } from "./load-core.mjs";
const T = "2026-12-28";
const form = o => ({ id: null, role: "server", date: T, mode: "direct", hours: "", in: "", out: "", sales: "", tips: "", notes: "", receipts: [], ...o });

const rep = o => ({ date: "2026-12-27", gross_revenues: 1210, discounts: 10, net_revenues: 1200, taxes: 100, tips: 250, grats: 5.5, service_charge: 0, total: 1555.5, ...o });
const parse = (...r) => C.receiptParse(JSON.stringify({ reports: r }));

test("tips and grats are added together, sales is net revenues", () => {
  const r = parse(rep());
  assert.equal(r.sales, 1200); assert.equal(r.tips, 255.5); assert.equal(r.tipLine, 250); assert.equal(r.grat, 5.5);
  assert.equal(r.date, "2026-12-27"); assert.equal(r.off, false);
  assert.equal(parse(rep({ tips: "1,250.10", grats: null })).tips, 1250.1);
});
test("numbers that don't add up to the printed total are flagged; cut-off lines are not", () => {
  assert.equal(parse(rep({ tips: 280 })).off, true);
  assert.equal(parse(rep({ net_revenues: 1300, total: 1655.5 })).off, true);
  assert.equal(parse(rep({ total: null })).off, false);
});
test("two reports are added, the same one twice is not, garbage is nothing", () => {
  const two = parse(rep(), rep({ gross_revenues: 300, discounts: 0, net_revenues: 300, taxes: 30, tips: 10, grats: 50, total: 390 }));
  assert.equal(two.sales, 1500); assert.equal(two.tips, 315.5); assert.equal(two.count, 2);
  assert.equal(parse(rep(), rep()).sales, 1200);
  assert.equal(parse(rep(), rep({ date: "2026-12-24" })).dates.length, 2);
  assert.equal(C.receiptParse("can't read it"), null);
  assert.equal(parse({ net_revenues: null, tips: "n/a", date: "?" }).sales, null);
});
test("merge fills sales, tips and date but never hours", () => {
  const f = form(); const m = C.receiptMerge(f, parse(rep()), T);
  assert.equal(f.sales, "1200"); assert.equal(f.tips, "255.5"); assert.equal(f.date, "2026-12-27");
  assert.equal(f.hours, ""); assert.equal(f.in, ""); assert.deepEqual(m.filled, ["sales", "tips", "date"]);
});
test("typed values are kept; values from an earlier read are updated", () => {
  const f = form({ sales: "1100" });
  const m = C.receiptMerge(f, parse(rep()), T);
  assert.equal(f.sales, "1100"); assert.deepEqual(m.differs, [{ key: "sales", value: 1200 }]);
  C.receiptMerge(f, parse(rep({ tips: 300, total: null })), T); assert.equal(f.tips, "305.5");
});
test("a receipt from another day is pointed out, implausible dates ignored", () => {
  const f = form({ live: true, date: "2026-12-28" });
  assert.equal(C.receiptMerge(f, parse(rep({ date: "2026-12-20" })), T).otherDay, "2026-12-20"); assert.equal(f.date, "2026-12-28");
  const g = form(); C.receiptMerge(g, parse(rep({ date: "2019-01-01" })), T); assert.equal(g.date, T);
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
