import { test } from "node:test";
import assert from "node:assert/strict";
import { core as C } from "./load-core.mjs";
let n = 0; const uid = () => "u" + (++n);
const V = o => ({ id: "v", name: "Truck", miles: 0, oilEvery: 5000, oilMonths: 6, tireEvery: 5000, todos: [], log: [], ...o });
const oil = (date, miles) => ({ id: date, kind: "oil", date, miles });

test("mileage is the highest reading known", () => {
  assert.equal(C.vehMiles(V({ miles: 1000, log: [oil("2026-01-01", 1500)] })), 1500);
  assert.equal(C.vehMiles(V()), 0);
});
test("oil comes due by miles or by date, whichever is first", () => {
  const due = (v, t) => C.vehDue(v, t).find(d => d.key === "oil");
  let d = due(V({ miles: 102000, log: [oil("2026-08-07", 100000)] }), "2026-10-01");
  assert.equal(d.atMiles, 105000); assert.equal(d.byDate, "2027-02-07"); assert.equal(d.milesLeft, 3000); assert.equal(d.status, "ok");
  assert.equal(due(V({ miles: 104600, log: [oil("2026-08-07", 100000)] }), "2026-10-01").status, "soon");
  assert.equal(due(V({ miles: 105001, log: [oil("2026-08-07", 100000)] }), "2026-10-01").status, "due");
  assert.equal(due(V({ miles: 101000, log: [oil("2026-08-07", 100000)] }), "2027-02-08").status, "due");
  assert.equal(due(V({ miles: 101000, log: [oil("2026-08-07", 100000)] }), "2027-01-20").status, "ok");
  assert.equal(due(V(), "2027-01-01").status, "none");
  assert.equal(C.vehDue(V({ oilEvery: 0, oilMonths: 0, tireEvery: 0 }), "2027-01-01").length, 0);
});
test("the latest oil change counts, whatever order they were entered in", () => {
  const d = C.vehDue(V({ log: [oil("2026-08-07", 100000), oil("2026-02-01", 95000)] }), "2026-09-01")[0];
  assert.equal(d.last.miles, 100000);
});
test("month ends don't overflow", () => assert.equal(C.vehAddMonths("2026-08-31", 6), "2027-02-28"));
const TXT = 'Here you go:\n{"vehicles":[{"name":"Truck","year":2013,"vin":"abc 123","oilType":"5W-30","miles":"193,051","log":[{"kind":"oil","date":"2026-08-07","miles":193051,"parts":"filter","cost":"$45.50"},{"kind":"bogus","date":"2026-06-20","title":"AC"},{"date":"nope","title":"x"}],"todos":["Radiator"]}]}';
test("import creates vehicles, cleans values, drops undated entries", () => {
  const list = []; const r = C.vehImport(list, TXT, uid);
  assert.deepEqual([r.added, r.entries, r.todos, r.skipped], [1, 2, 1, 1]);
  const v = list[0]; assert.equal(v.vin, "ABC123"); assert.equal(v.miles, 193051); assert.equal(v.oilEvery, 5000);
  assert.equal(v.log[0].cost, 45.5); assert.equal(v.log[1].kind, "repair"); assert.equal(v.todos[0].done, false);
});
test("importing again adds nothing and never overwrites what was typed", () => {
  const list = []; C.vehImport(list, TXT, uid); list[0].oilType = "0W-20"; list[0].plate = "XYZ";
  const r = C.vehImport(list, TXT, uid);
  assert.deepEqual([r.added, r.entries, r.todos], [0, 0, 0]); assert.equal(list.length, 1);
  assert.equal(list[0].oilType, "0W-20"); assert.equal(list[0].plate, "XYZ");
});
test("import survives curly quotes and rejects junk", () => {
  assert.equal(C.vehImport([], '{“vehicles”:[{“name”:“Car”}]}', uid).added, 1);
  assert.equal(C.vehImport([], "hello", uid), null);
  assert.equal(C.vehImport([], '{"vehicles":[]}', uid), null);
});
