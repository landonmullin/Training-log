import { test } from "node:test";
import assert from "node:assert/strict";
import { core as C } from "./load-core.mjs";

function setupProgram(){
  const plan = C.planBuiltin();
  const W = { benchH: 155, benchV: 135, squatH: 135, squatV: 115 };
  for (const w of plan.workouts) for (const ex of w.exercises){ if (W[ex.key]) ex.weight = W[ex.key]; if (ex.key === "pull") ex.reps = 2; }
  return { startedAt: "2026-11-14", plan, state: C.planEnsureState(plan, {}, {}), next: "UA", log: [], live: null };
}
const lift = (id, date, exs) => ({ id, date, exercises: exs.map(([name, sets]) => ({ name, sets: sets.map(([weight, reps]) => ({ weight, reps })) })) });

test("planRestart puts every lift back at its starting point and keeps the history", () => {
  const p = setupProgram();
  // weeks of progress
  p.state.benchH = { w: 175, fails: 1, inc: 5 };
  p.state.squatH = { w: 165, fails: 0, inc: 5 };
  p.state.pull = { reps: [3, 3, 2, 2, 2], added: 0 };
  p.state["Leg Press"] = { w: 190 };
  p.state["Cable Crunch"] = { w: 70 };
  p.next = "LB";
  p.live = { day: "LB", items: [] };
  p.log = [
    { date: "2026-11-15", day: "LB", liftId: "b" },
    { date: "2026-11-14", day: "UA", liftId: "a" },
  ];
  const lifts = [
    lift("a", "2026-11-14", [["Bench Press", [[155, 5]]], ["Barbell Row", [[95, 10], [95, 9]]]]),
    lift("b", "2026-11-15", [["Leg Press", [[160, 12], [170, 10]]], ["Cable Crunch", [[50, 15]]], ["Barbell Row", [[105, 8]]]]),
    lift("x", "2026-10-01", [["Leg Extension", [[200, 10]]]]),   // before the program: ignored
  ];
  const r = C.planRestart(p, lifts, "2026-12-20");
  assert.deepEqual(r.state.benchH, { w: 155, fails: 0, inc: 5 });
  assert.equal(r.state.benchV.w, 135);
  assert.equal(r.state.squatH.w, 135);
  assert.equal(r.state.squatH.inc, 10);            // first squat jump is +10 again
  assert.equal(r.state.squatV.w, 115);
  assert.deepEqual(r.state.pull, { reps: [2, 2, 2, 2, 2], added: 0 });
  assert.equal(r.state["Barbell Row"].w, 95);      // first weight used in the program
  assert.equal(r.state["Leg Press"].w, 170);       // heaviest set that first session (rep-range rule)
  assert.equal(r.state["Cable Crunch"].w, 50);
  assert.equal(r.state["Leg Extension"].w, null);  // never done in the program → pick on the day
  assert.equal(r.next, "UA");
  assert.equal(r.live, null);
  assert.equal(r.log.length, 2);                   // history untouched
  assert.equal(r.restartedAt, "2026-12-20");
  assert.equal(p.state.benchH.w, 175);             // input not mutated
});

test("planRestart works for a custom plan without start weights", () => {
  const plan = { name: "Mine", schedule: "rotation", workouts: [{ id: "A", name: "A", days: [], exercises: [
    { name: "Incline Press", sets: 3, reps: 8, weight: null, progression: { type: "linear", increment: 5 } }] }] };
  const p = { startedAt: "2026-11-01", plan, state: { "A:Incline Press": { w: 150, fails: 0, inc: 5 } }, next: "A", log: [{ date: "2026-11-02", day: "A", liftId: "q" }] };
  const r = C.planRestart(p, [lift("q", "2026-11-02", [["Incline Press", [[120, 8], [120, 8]]]])], "2026-12-20");
  assert.equal(r.state["A:Incline Press"].w, 120);
});
