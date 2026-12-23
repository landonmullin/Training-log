import { test } from "node:test";
import assert from "node:assert/strict";
import { core as C } from "./load-core.mjs";

function program(){
  const plan = C.planBuiltin();
  const W = { benchH: 155, benchV: 135, squatH: 135, squatV: 115 };
  for (const w of plan.workouts) for (const ex of w.exercises){ if (W[ex.key]) ex.weight = W[ex.key]; if (ex.key === "pull") ex.reps = 2; }
  return { startedAt: "2026-11-14", plan, state: C.planEnsureState(plan, {}, {}), next: "UA", log: [], live: null };
}
const L = (id, date, prog, exs) => ({ id, date, program: prog, exercises: exs.map(([name, sets]) => ({ name, sets: sets.map(([weight, reps]) => ({ weight, reps })) })) });
const x3 = (w, r) => [[w, r], [w, r], [w, r]];
const lifts = [
  L("1", "2026-11-14", "UA", [["Bench Press", x3(155, 5)], ["Pull-Up", [[0,2],[0,2],[0,2],[0,1],[0,1]]], ["Barbell Row", x3(95, 10)]]),
  L("2", "2026-11-17", "LA", [["Squat", [[135,5],[135,5]]], ["Bulgarian Split Squat", x3(10, 8)], ["Cable Crunch", x3(50, 15)]]),  // didn't finish squats
  L("3", "2026-11-19", "UB", [["Bench Press", x3(135, 8)], ["Pull-Up", [[0,2],[0,2],[0,2],[0,2],[0,1]]], ["Lat Pulldown", x3(120, 10)]]),
  L("4", "2026-11-21", "LB", [["Squat", x3(115, 8)], ["Leg Press", [[160,12],[170,10],[170,10]]]]),
  L("5", "2026-11-24", "UA", [["Bench Press", x3(160, 5)], ["Barbell Row", x3(100, 9)]]),
  L("6", "2026-11-26", "LA", [["Squat", x3(145, 5)], ["Bulgarian Split Squat", x3(15, 8)]]),
  L("7", "2026-11-28", "UB", [["Bench Press", [[140,8],[140,8],[140,6]]]]),  // missed
  L("0", "2026-10-01", null, [["Bench Press", x3(225, 3)]]),                 // before the program: ignored
];

test("planComeback reads the block and starts each lift well below where it left off", () => {
  const c = C.planComeback(program(), lifts, "2026-12-23");
  assert.equal(c.sessions, 7);
  assert.equal(c.daysOff, 25);
  const row = k => c.rows.find(r => r.key === k);
  // bench heavy: hit 155 then 160 → best 160 → start 75% = 120, ramp back to 160
  assert.equal(row("benchH").best, 160);
  assert.equal(c.state.benchH.w, 120);
  assert.deepEqual(c.state.benchH.ramp, [135, 150, 160]);
  // bench volume: 135 hit, 140 missed → best 135
  assert.equal(row("benchV").best, 135);
  assert.equal(c.state.benchV.w, 100);
  // squat heavy: 135 only 2 sets (miss), 145 all hit → best 145
  assert.equal(row("squatH").best, 145);
  assert.equal(c.state.squatH.w, 110);
  assert.equal(c.state.squatH.fails, 0);
  // accessories: last weight used, 75% to start, marked easy (fewer sets first time)
  assert.equal(c.state["Barbell Row"].w, 75);
  assert.equal(c.state["Barbell Row"].easy, true);
  assert.equal(c.state["Leg Press"].w, 130);
  assert.equal(c.state["Bulgarian Split Squat"].w, 10);
  assert.equal(c.state["Leg Curl"].w, null);            // never done → pick on the day
  // pull-ups: best set was 2 → start at 1 per set
  assert.deepEqual(c.state.pull.reps, [1, 1, 1, 1, 1]);
  assert.equal(c.next, "UA");
});

test("first comeback session is lighter on accessory sets, then ramps back fast", () => {
  const p = program();
  const c = C.planComeback(p, lifts, "2026-12-23");
  const q = { ...p, ...c };
  const s = C.planSession(q.plan, q.state, "UA");
  const row = s.items.find(i => i.name === "Barbell Row");
  const bench = s.items.find(i => i.name === "Bench Press");
  assert.equal(row.sets.length, 2);                      // easy first time back
  assert.equal(bench.sets.length, 3);
  // bench: all reps hit at 120 → jumps to next ramp step, not +5
  bench.sets.forEach(x => { x.done = true; x.r = 5; });
  let r = C.planApply(bench, q.state.benchH);
  assert.equal(r.next.w, 135); assert.deepEqual(r.next.ramp, [150, 160]);
  r = C.planApply({ ...bench, sets: bench.sets.map(x => ({ ...x, w: 135 })) }, r.next);
  r = C.planApply({ ...bench, sets: bench.sets.map(x => ({ ...x, w: 150 })) }, r.next);
  assert.equal(r.next.w, 160);
  r = C.planApply({ ...bench, sets: bench.sets.map(x => ({ ...x, w: 160 })) }, r.next);
  assert.equal(r.next.w, 165);                           // back to normal +5
  assert.ok(!r.next.ramp?.length);
  // accessory: in range on both sets → next ramp weight, and back to full sets
  row.sets.forEach(x => { x.done = true; x.r = 10; });
  const a = C.planApply(row, q.state["Barbell Row"]);
  assert.equal(a.next.w, 90); assert.ok(!a.next.easy);
  const s2 = C.planSession(q.plan, { ...q.state, "Barbell Row": a.next }, "UA");
  assert.equal(s2.items.find(i => i.name === "Barbell Row").sets.length, 3);
});

test("comeback keeps history, form cues are outside the program", () => {
  const p = program(); p.log = [{ date: "2026-11-28", day: "UB", liftId: "7" }];
  const c = C.planComeback(p, lifts, "2026-12-23");
  assert.equal(c.log, undefined);   // only state/next are returned; caller merges into the program
});

test("assisted pull-ups: start easy from bodyweight, less assistance at the top of the range", () => {
  const p = program();
  assert.equal(C.planUseAssistedPull(p, 192), true);
  for (const id of ["UA", "UB"]) {
    const names = p.plan.workouts.find(w => w.id === id).exercises.map(e => e.name);
    assert.ok(names.includes("Assisted Pull-Up") && !names.includes("Pull-Up"));
  }
  assert.deepEqual(p.state.apull, { w: 80, easy: true });
  assert.equal(C.planAssistStart(null), 80);
  const s = C.planSession(p.plan, p.state, "UA");
  const it = s.items.find(i => i.name === "Assisted Pull-Up");
  assert.equal(it.sets.length, 3);                       // 4 sets, one fewer the first time
  assert.equal(it.sets[0].w, 80);
  // in range but not the top → same assistance
  it.sets.forEach(x => { x.done = true; x.r = 8; });
  let r = C.planApply(it, p.state.apull);
  assert.equal(r.next.w, 80); assert.ok(!r.next.easy);
  // top of range on every set → 10 lb less help
  it.sets.forEach(x => { x.r = 10; });
  r = C.planApply(it, r.next);
  assert.equal(r.next.w, 70);
  assert.match(r.change, /80 → 70 lb assist/);
  // typed a different assistance → that's what counts
  it.sets.forEach(x => { x.w = 50; });
  r = C.planApply(it, r.next);
  assert.equal(r.next.w, 40);
  // never below zero
  it.sets.forEach(x => { x.w = 5; });
  assert.equal(C.planApply(it, r.next).next.w, 0);
});

test("negatives removed, assisted pull-ups get a 4th set", () => {
  const p = program();
  C.planUseAssistedPull(p, 190);
  p.plan.workouts.find(w => w.id === "UA").exercises.find(e => e.key === "apull").sets = 3;   // as saved by v104
  assert.equal(C.planDropNegatives(p), true);
  for (const w of p.plan.workouts){
    assert.ok(!w.exercises.some(e => e.name === "Pull-Up Negative"));
    for (const e of w.exercises) if (e.key === "apull") assert.equal(e.sets, 4);
  }
  assert.equal(C.planDropNegatives(p), false);
});
