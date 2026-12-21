"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { defaults, order, project, attach, readCount, when } = require("../src/forecast.js");
const { read } = require("../src/dock.js");

// The sample starts with 4 kg of mozzarella and uses 2 kg at lunch and 4 kg at dinner.
const replay = (plan, options) => project(0, 4, plan, false, 6, options);
const example = (name) =>
  fs.readFileSync(path.join(__dirname, "../examples", name + ".csv"), "utf8");

test("Reimporting a reviewed delivery replaces one order and preserves the opening and Friday gap", () => {
  const opening = readCount(example("opening-count-v2"));
  const doc = read(example("delivery-v2"), opening);
  const plan = defaults();
  const { stock, demand } = opening.values[0];
  const run = () => project(0, stock, plan, false, demand);
  const original = run();
  assert.equal(original.rows[1].received, 8);
  attach(plan, doc);
  const once = run();
  attach(plan, doc);
  assert.deepEqual(run(), once);
  assert.equal(once.loads.filter((l) => l.id === "DEMO-01").length, 1);
  assert.deepEqual(once.rows[0], original.rows[0]);
  assert.equal(once.rows[1].received, 6);
  assert.equal(once.rows[1].gap, 3);
  assert.equal(order(0, plan).variance, -2);
});

test("A delivery update keeps the open order until receiving is confirmed", () => {
  const plan = defaults();
  for (const [status, state] of [
    ["In transit", "transit"],
    ["At the door", "door"],
    ["Unloading", "unloading"],
  ]) {
    attach(plan, { status, expected: 8, kg: 0, at: 32, final: false });
    const o = order(0, plan);
    assert.equal(o.state, state);
    assert.equal(o.received, 0);
    assert.equal(o.remaining, 8);
    assert.equal(o.variance, null);
    assert.equal(replay(plan, { scope: "firm" }).rows[1].received, 8);
    assert.equal(replay(plan, { scope: "posted" }).rows[1].received, 0);
  }
});

test("Planned includes future orders and draft pickups, firm only supported arrivals, held neither", () => {
  const plan = defaults();
  plan.changes[0].extra = 2;
  for (const [state, planned, firm] of [
    ["scheduled", 8, 0],
    ["transit", 8, 8],
    ["door", 8, 8],
    ["unloading", 8, 8],
    ["held", 0, 0],
  ]) {
    plan.changes[0].state = state;
    for (const [scope, expected] of [
      ["planned", [2, planned, 12]],
      ["firm", [0, firm, 0]],
      ["posted", [0, 0, 0]],
      ["noSupplier", [2, 0, 0]],
    ]) {
      const rows = replay(plan, { scope, asOf: 15 }).rows;
      assert.deepEqual(
        rows.slice(0, 3).map((r) => r.received),
        expected,
        state + " / " + scope,
      );
    }
  }
});

test("The checkpoint credits posted quantities at their precise time and drops missed ETAs", () => {
  const plan = defaults();
  Object.assign(plan.changes[0], { at: 18, kg: 3, extra: 5 });
  const check = (asOf) => replay(plan, { asOf }).rows[0];
  assert.equal(check(15).atCheck, 2);
  assert.equal(check(16).atCheck, 2); // The pickup is a draft.
  assert.equal(check(17).received, 3); // The supplier is still expected.
  assert.equal(check(18).atCheck, 1);
  assert.equal(check(18).received, 0);
  assert.equal(check(19).atCheck, 0);
  plan.changes[0].state = "received";
  assert.equal(check(17).atCheck, 2);
  assert.equal(check(18).atCheck, 4);
  assert.equal(check(19).atCheck, 3);
  assert.equal(check(21).atCheck, 1);
});

test("A kitchen transfer adds stock once, without settling the supplier order", () => {
  const plan = defaults();
  const before = order(0, plan);
  plan.changes[0].transfer = 2;
  assert.deepEqual(order(0, plan), before);
  assert.equal(replay(plan, { asOf: 15 }).rows[0].atCheck, 2);
  for (const scope of ["planned", "firm", "posted", "noSupplier"]) {
    const friday = replay(plan, { scope, asOf: 16 }).rows[0];
    assert.equal(friday.atCheck, 4);
    assert.equal(friday.received, 2);
    assert.equal(friday.gap, 0);
  }
});

test("Partial receipt leaves just the outstanding balance due 24 hours later", () => {
  const plan = defaults();
  Object.assign(plan.changes[0], { state: "partial", kg: 3 });
  const o = order(0, plan);
  assert.equal(o.received, 3);
  assert.equal(o.remaining, 5);
  assert.equal(o.closed, false);
  assert.equal(o.variance, null);
  const planned = replay(plan, { asOf: 32 });
  assert.equal(planned.rows[1].atCheck, 3);
  assert.equal(planned.rows[1].gap, 3);
  assert.deepEqual(
    planned.loads.filter((l) => l.id === "DEMO-01").map((l) => [l.t, l.q, l.posted]),
    [
      [32, 3, true],
      [56, 5, false],
    ],
  );
  assert.equal(planned.rows[2].received, 17); // 5 kg balance plus Sunday's separate 12 kg.
  for (const scope of ["firm", "posted", "noSupplier"]) {
    const rows = replay(plan, { scope }).rows;
    assert.equal(rows[1].received, 3);
    assert.equal(rows[2].received, 0);
  }
});

test("Final receipt closes the order at actual weight even when future suppliers are omitted", () => {
  const plan = defaults();
  for (const kg of [6, 8, 10]) {
    Object.assign(plan.changes[0], { state: "received", kg });
    const o = order(0, plan);
    assert.equal(o.closed, true);
    assert.equal(o.remaining, 0);
    assert.equal(o.variance, kg - 8);
    const dry = replay(plan, { scope: "noSupplier" });
    assert.deepEqual(dry, project(0, 4, plan, true));
    assert.deepEqual(
      dry.rows.map((r) => r.received),
      [0, kg, 0, 0, 0, 0, 0],
    );
  }
});

test("Dated demand overrides the imported rate including zero, with rush limited to Friday dinner", () => {
  const plan = defaults();
  plan.rush = 50;
  plan.changes[0].demand = { 0: 9, 1: 0, 3: 12, 7: 3 };
  const { rows } = project(0, 4, plan, false, 7.5, { horizon: 14 });
  assert.equal(rows[0].afterLunch, 1);
  assert.deepEqual(
    rows.slice(0, 9).map((r) => r.need),
    [12, 0, 7.5, 12, 7.5, 7.5, 7.5, 3, 7.5],
  );
  assert.equal(rows[1].gap, 0);
  assert.equal(project(1, 100, plan).rows[1].need, 25);
});

test("The second week carries closing stock and restores only baseline orders", () => {
  const plan = defaults();
  Object.assign(plan.changes[0], { state: "received", at: 40, kg: 5, transfer: 2, extra: 1 });
  const first = replay(plan);
  const both = replay(plan, { horizon: 14 });
  assert.equal(both.rows.length, 14);
  assert.deepEqual(both.rows.slice(0, 7), first.rows);
  assert.equal(both.rows[7].open, first.rows[6].close);
  assert.deepEqual(
    both.rows.slice(7).map((r) => r.received),
    [0, 8, 12, 0, 12, 0, 6],
  );
  const next = both.loads.filter((l) => l.t >= 168);
  assert.equal(when(next[0].t), "W2 Sat 8:00 AM");
  assert.ok(next.every((l) => l.source === "supplier" && !l.posted));
  assert.equal(new Set(both.loads.map((l) => l.id)).size, both.loads.length);
});
