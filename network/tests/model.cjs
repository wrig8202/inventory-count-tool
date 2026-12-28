"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../src/model.js");
const { splitCSV } = require("../../forecast/src/forecast.js");

const plan = (move = 0, oven = false, prep = false) => ({ move, oven, prep });
const bands = [90, 100, 110];
const oldTown = [
  210, 195, 120, 200, 135, 230, 190, 145, 200, 155, 210, 170, 180, 210, 160, 185, 175, 190, 200,
];
const riverside = [
  90, 110, 200, 115, 170, 95, 150, 180, 165, 150, 170, 185, 160, 135, 200, 155, 195, 200, 180,
];
const periods = oldTown.map((_, t) => t);
const sum = (values) => values.reduce((a, b) => a + b, 0);

test("19 peak services run from February 2027 through August 2028 at three demand levels", () => {
  assert.deepEqual(M.bands, bands);
  assert.deepEqual(M.sites, ["Old Town", "Riverside"]);
  assert.deepEqual(M.stages, ["Dough prep", "Oven", "Boxing", "Mozzarella"]);
  for (const band of bands) {
    const horizon = M.horizon(band);
    assert.equal(horizon.length, 19);
    for (const t of periods) {
      const { c, base, current, best } = horizon[t];
      const orders = [oldTown[t], riverside[t]].map((q) => Math.floor((q * band + 50) / 100));
      const eligible = [
        Math.floor((orders[0] * (t === 5 ? 15 : 40)) / 100),
        Math.floor((orders[1] * 2) / 5),
      ];
      assert.equal(
        M.month(t),
        (t < 11 ? "2027-" : "2028-") + String(((t + 1) % 12) + 1).padStart(2, "0"),
      );
      assert.equal(c.t, t);
      assert.equal(c.band, band);
      assert.deepEqual(c.orders, orders);
      assert.equal(c.total, sum(orders));
      assert.deepEqual(c.free, eligible);
      assert.deepEqual(
        c.locked,
        orders.map((q, i) => q - eligible[i]),
      );
      assert.equal(c.pending, t === 4);
      assert.equal(best === null, t === 4);
      assert.equal(c.canOven, t >= 2);
      assert.equal(c.canPrep, t < 6);
      assert.deepEqual(current, base);
      assert.deepEqual(base.p, plan());
      assert.equal(base.fee, 0);
      assert.deepEqual(base.assigned, orders);
    }
  }
});

test("300 orders and 320 slots still leave 50 short locally, with a $50 remedy", () => {
  const c = M.context();
  const base = M.score(c);
  assert.deepEqual([c.total, base.capacity, base.served, base.gap], [300, 320, 250, 50]);
  assert.deepEqual(
    base.shops.map((s) => s.spare),
    [0, 70],
  );
  const even = M.score(c, M.balanced(c));
  assert.deepEqual(even.assigned, [150, 150]);
  assert.deepEqual([even.gap, even.fee], [0, 60]);
  const best = M.solve(c);
  assert.deepEqual(best.p, plan(50));
  assert.deepEqual(best.assigned, [160, 140]);
  assert.deepEqual([best.gap, best.fee, best.served, best.covered], [0, 50, 300, true]);
  assert.equal(M.score(c, plan(49)).gap, 1);
  assert.deepEqual(M.solve(M.context(2)).p, plan(-40));
});

test("maintenance, the mixer and action lead times change the binding stage without stacking", () => {
  for (const t of [0, 1]) assert.throws(() => M.score(M.context(t), plan(0, true)), RangeError);
  const april = M.score(M.context(2), plan(0, true, true));
  assert.deepEqual(
    april.shops.map((s) => s.limits),
    [
      [200, 190, 180, 190],
      [190, 200, 180, 200],
    ],
  );
  assert.equal(april.capacity, 360);
  assert.equal(april.fee, 145);
  const may = M.context(3);
  assert.deepEqual(M.score(may).shops[0].limits, [200, 120, 180, 190]);
  const best = M.solve(may);
  assert.deepEqual(best.p, plan(50, true, true));
  assert.deepEqual(
    best.shops.map((s) => s.limit),
    [150, 180],
  );
  assert.deepEqual([best.fee, best.gap], [195, 0]);
  for (let t = 6; t < 19; t++) {
    const c = M.context(t);
    assert.deepEqual(c.levels[1], [190, 200, 180, 200]);
    assert.deepEqual(M.score(c).shops[1].binds, ["Boxing"]);
    assert.throws(() => M.score(c, plan(0, false, true)), RangeError);
    assert.throws(() => M.score(c, plan(0, true, true)), RangeError);
  }
});

test("M4 waits for evidence even when all known stages have room", () => {
  for (const band of bands) {
    const pending = M.context(4, band);
    assert.equal(pending.levels[1][3], null);
    assert.equal(M.solve(pending), null);
    const provisional = M.score(pending, plan(-10, true, true));
    assert.equal(provisional.gap, 0);
    assert.equal(provisional.confirmed, false);
    assert.equal(provisional.covered, false);
    assert.deepEqual(
      provisional.shops.map((s) => s.unknown),
      [false, true],
    );
    const confirmed = M.context(4, band, true);
    assert.equal(confirmed.levels[1][3], 28000 / 200);
    assert.equal(M.score(confirmed).confirmed, true);
    assert.deepEqual(M.score(confirmed).shops[1].binds, ["Mozzarella"]);
    assert.equal(M.score(confirmed, plan(0, false, true)).shops[1].limit, 140);
    assert.equal(M.context(4, band).pending, true);
  }
  const best = M.solve(M.context(4, 100, true));
  assert.deepEqual(best.p, plan(-30, true));
  assert.deepEqual([best.fee, best.gap], [115, 0]);
});

test("M5 has spare capacity but the local pickup rule locks 196 orders at Old Town", () => {
  const c = M.context(5);
  assert.deepEqual(c.free, [34, 38]);
  assert.deepEqual(c.locked, [196, 57]);
  assert.throws(() => M.score(c, plan(35, true)), RangeError);
  const best = M.solve(c);
  assert.deepEqual(best.p, plan(34, true));
  assert.deepEqual(best.assigned, [196, 129]);
  assert.deepEqual([c.total, best.capacity, best.gap, best.fee], [325, 340, 16, 119]);
  assert.equal(best.covered, false);
});

test("every eligible action and transfer conserves orders and respects all eight station limits", () => {
  for (const band of bands)
    for (const t of periods) {
      const c = M.context(t, band, true);
      for (const oven of [false, true])
        for (const prep of [false, true]) {
          if ((oven && t < 2) || (prep && t >= 6)) continue;
          const limits = [
            [200, (t === 3 ? 120 : 160) + (oven ? 30 : 0), 180, 190],
            [t >= 6 || prep ? 190 : 160, 200, 180, t === 4 ? 140 : 200],
          ];
          for (let move = -c.free[1]; move <= c.free[0]; move++) {
            const r = M.score(c, plan(move, oven, prep));
            assert.deepEqual(r.assigned, [c.orders[0] - move, c.orders[1] + move]);
            assert.equal(sum(r.assigned), c.total);
            assert.equal(r.net, 0);
            assert.equal(r.fee, Math.abs(move) + 85 * oven + 60 * prep);
            for (const [i, s] of r.shops.entries()) {
              assert.deepEqual(s.limits, limits[i]);
              assert.equal(s.limit, Math.min(...limits[i]));
              assert.deepEqual(
                s.binds,
                M.stages.filter((_, k) => limits[i][k] === s.limit),
              );
              assert.equal(s.assigned, r.assigned[i]);
              assert.ok(s.assigned >= c.locked[i]);
              assert.equal(s.served, Math.min(s.assigned, ...limits[i]));
              assert.equal(s.served + s.gap, s.assigned);
              assert.equal(s.served + s.spare, s.limit);
            }
            assert.equal(r.capacity, sum(r.shops.map((s) => s.limit)));
            assert.equal(r.served, sum(r.shops.map((s) => s.served)));
            assert.equal(r.gap + r.served, c.total);
            assert.equal(r.covered, r.gap === 0);
          }
        }
    }
});

// For fixed shop capacities, unavoidable shortage is the larger of the network
// deficit and either shop's locked-order deficit. To attain it, move only the
// excess above that bound. This calculation never calls score or loops over transfers.
function optimalBound(c) {
  const choices = [];
  for (const oven of c.t < 2 ? [false] : [false, true]) {
    for (const prep of c.t >= 6 ? [false] : [false, true]) {
      const left = c.t === 3 ? (oven ? 150 : 120) : oven ? 180 : 160;
      const right = c.t === 4 ? 140 : c.t >= 6 || prep ? 180 : 160;
      const gap = Math.max(0, c.total - left - right, c.locked[0] - left, c.locked[1] - right);
      const move = Math.max(0, c.orders[0] - left - gap) - Math.max(0, c.orders[1] - right - gap);
      const fee = 85 * oven + 60 * prep + Math.abs(move);
      choices.push({ gap, fee, move });
    }
  }
  return choices.sort(
    (a, b) => a.gap - b.gap || a.fee - b.fee || Math.abs(a.move) - Math.abs(b.move),
  )[0];
}

test("solver reaches the independent service and cost bounds in every period and band", () => {
  for (const band of bands)
    for (const t of periods) {
      const c = M.context(t, band, true);
      const expected = optimalBound(c);
      const best = M.solve(c);
      assert.deepEqual(
        { gap: best.gap, fee: best.fee, move: best.p.move },
        expected,
        "M" + t + " at " + band + "%",
      );
      assert.deepEqual(best, M.score(c, best.p));
      const split = M.score(c, M.balanced(c));
      const imbalances = [];
      for (let move = -c.free[1]; move <= c.free[0]; move++)
        imbalances.push(Math.abs(c.orders[0] - c.orders[1] - 2 * move));
      assert.equal(Math.abs(split.assigned[0] - split.assigned[1]), Math.min(...imbalances));
    }
});

test("equal service and cost favor fewer transfers, including tied station limits", () => {
  // Controlled tie. Both a prep cook with 25 transfers and the oven alone cost $85.
  const c = M.context(3);
  Object.assign(c, { orders: [145, 160], total: 305, free: [58, 64], locked: [87, 96] });
  c.levels[1][2] = 190;
  const staffed = M.score(c, plan(25, false, true));
  assert.deepEqual(staffed.shops[1].binds, ["Dough prep", "Boxing"]);
  assert.deepEqual([staffed.gap, staffed.fee], [0, 85]);
  const best = M.solve(c);
  assert.deepEqual([best.gap, best.fee], [0, 85]);
  assert.deepEqual(best.p, plan(0, true));
});

test("CSV balances both shops per service and keeps proposed moves separate from the trial", () => {
  const plans = {
    0: plan(60),
    2: plan(-20, false, true),
    3: plan(50, true, true),
    4: plan(-10, true, true),
  };
  const horizon = M.horizon(100, false, plans);
  const [header, ...rows] = splitCSV(M.csv(horizon));
  assert.deepEqual(header, [
    "Period",
    "Month",
    "Demand_percent",
    "Status",
    "Shop",
    "Original_orders",
    "Eligible_deliveries",
    "Locked_orders",
    "Net_in",
    "Assigned_orders",
    "Prep_slots",
    "Oven_slots",
    "Boxing_slots",
    "Cheese_slots",
    "Known_limit",
    "Limiting_known_stage",
    "Confirmed_shortfall",
    "Spare_according_to_known_limits",
    "Spare_oven",
    "Prep_cook",
    "Local_action_USD",
    "Outbound_delivery_USD",
    "Suggested_net_in",
    "Suggested_oven",
    "Suggested_cook",
    "Suggested_shortfall",
  ]);
  assert.equal(rows.length, 38);
  assert.ok(rows.every((row) => row.length === header.length));
  assert.deepEqual(rows[0], [
    "M0",
    "2027-02",
    "100",
    "Covered",
    "Old Town",
    "210",
    "84",
    "126",
    "-60",
    "150",
    "200",
    "160",
    "180",
    "190",
    "160",
    "Oven",
    "0",
    "10",
    "0",
    "0",
    "0",
    "60",
    "-50",
    "0",
    "0",
    "0",
  ]);
  assert.deepEqual(rows[5].slice(18), ["0", "1", "60", "20", "-40", "0", "0", "0"]);
  assert.deepEqual(rows[6].slice(18), ["1", "0", "85", "50", "-50", "1", "0", "0"]);
  assert.deepEqual(rows[7].slice(18), ["0", "1", "60", "0", "50", "0", "1", "0"]);
  assert.equal(rows[9][13], "");
  for (const { c, current, best } of horizon) {
    const pair = rows.slice(2 * c.t, 2 * c.t + 2);
    const total = (k) => sum(pair.map((row) => Number(row[k])));
    assert.deepEqual(
      pair.map((row) => row[4]),
      M.sites,
    );
    assert.equal(total(8), 0);
    assert.equal(total(9), c.total);
    assert.equal(total(20) + total(21), current.fee);
    for (const row of pair) {
      assert.equal(row[0], "M" + c.t);
      assert.equal(row[3], c.pending ? "Pending" : current.gap ? "Gap" : "Covered");
      assert.equal(Number(row[5]) + Number(row[8]), Number(row[9]));
      if (c.pending) {
        assert.equal(row[16], "");
        assert.deepEqual(row.slice(22), ["", "", "", ""]);
      }
    }
    if (!c.pending) {
      assert.equal(total(16), current.gap);
      assert.equal(total(22), 0);
      assert.equal(total(25), best.gap);
    }
  }
  const resolved = splitCSV(M.csv(M.horizon(100, true, plans)))[10];
  assert.equal(resolved[3], "Gap");
  assert.equal(resolved[13], "140");
  assert.equal(resolved[16], "20");
  assert.deepEqual(resolved.slice(22), ["-30", "0", "0", "0"]);
});

test("repeated trials and solver calls preserve demand, capacity, choices and later services", () => {
  const c = M.context(3);
  const initial = structuredClone(c);
  const plans = { 3: plan(50, true, true) };
  const before = structuredClone(plans);
  const first = M.score(c, plans[3]);
  const second = M.score(c, plans[3]);
  assert.deepEqual(first, second);
  M.solve(c);
  M.balanced(c);
  first.shops[0].limits[1] = 999;
  first.p.move = 999;
  first.assigned.fill(0);
  assert.deepEqual(c, initial);
  assert.deepEqual(M.score(c, plans[3]), second);
  const horizon = M.horizon(100, true, plans);
  assert.deepEqual(horizon[3].current, second);
  assert.deepEqual(horizon[3].base, M.score(initial));
  for (const { c, current, base } of horizon) if (c.t !== 3) assert.deepEqual(current, base);
  const saved = structuredClone(horizon);
  M.csv(horizon);
  assert.deepEqual(horizon, saved);
  horizon[3].current.shops[1].limits.fill(0);
  horizon[3].current.p.prep = false;
  assert.deepEqual(plans, before);
  assert.deepEqual(horizon[3].best, second);
  c.orders.fill(0);
  c.free.fill(0);
  c.levels[0].fill(0);
  assert.deepEqual(M.context(3), initial);
});

test("invalid windows, non-integer moves, excess transfers and repeat action counts are rejected", () => {
  for (const t of [-1, 19, 2.5, NaN, Infinity, "0", null]) assert.throws(() => M.context(t), RangeError);
  for (const band of [0, 91, 120, "100", null, NaN]) assert.throws(() => M.context(0, band), RangeError);
  for (const verified of [0, 1, "false", null])
    assert.throws(() => M.context(4, 100, verified), RangeError);
  const c = M.context(2);
  for (const move of [49, -81, 0.5, -0.5, NaN, Infinity, -Infinity, "5", null])
    assert.throws(() => M.score(c, plan(move)), RangeError);
  for (const p of [{}, { move: 0 }, plan(0, 2), plan(0, false, 2), plan(0, "true"), plan(0, true, null)])
    assert.throws(() => M.score(c, p), RangeError);
  assert.throws(() => M.score(c, null));
  assert.throws(() => M.horizon(100, false, { 1: plan(0, true) }), RangeError);
  assert.throws(() => M.horizon(100, true, { 6: plan(0, false, true) }), RangeError);
});

test("published examples reproduce both reviews and isolate the six unresolved peak services", () => {
  const fs = require("node:fs"),
    path = require("node:path");
  const example = (name) =>
    fs
      .readFileSync(path.join(__dirname, "..", "examples", name + "-plan.csv"), "utf8")
      .trim()
      .replace(/\r?\n/g, "\n");
  const normalize = (s) => s.trim().replace(/\r?\n/g, "\n");
  assert.equal(normalize(M.csv(M.horizon())), example("opening"));
  const full = M.horizon(100, true);
  for (const row of full) row.current = row.best;
  assert.equal(normalize(M.csv(full)), example("reviewed"));
  assert.equal(sum(full.map((x) => x.current.gap)), 101);
  assert.equal(sum(full.map((x) => x.current.fee)), 1394);
  assert.deepEqual(
    full.filter((x) => x.current.gap).map((x) => [x.c.t, x.current.gap]),
    [
      [5, 16],
      [8, 5],
      [10, 20],
      [16, 10],
      [17, 30],
      [18, 20],
    ],
  );
});
