"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../src/model.js");
const { splitCSV } = require("../../forecast/src/forecast.js");

const zero = [0, 0, 0, 0, 0, 0, 0];
const friday = (kg) => [0, 0, 0, 0, 0, kg, 0];
const sum = (row) => row.reduce((a, b) => a + b, 0);

test("four Wednesday filings each contain three Sunday–Saturday weeks, with 14 shared dates", () => {
  const periods = [
    ["2026-12-30", "2027-01-03", "2027-01-23"],
    ["2027-01-06", "2027-01-10", "2027-01-30"],
    ["2027-01-13", "2027-01-17", "2027-02-06"],
    ["2027-01-20", "2027-01-24", "2027-02-13"],
  ];
  periods.forEach(([issue, first, last], i) => {
    const { dates, issue: actual } = M.period(i);
    assert.equal(actual, issue);
    assert.equal(dates.length, 21);
    assert.equal(dates[0], first);
    assert.equal(dates[20], last);
    for (let j = 1; j < dates.length; j++)
      assert.equal(Date.parse(dates[j]) - Date.parse(dates[j - 1]), 86400000);
  });
  assert.deepEqual(M.overlap(), M.period(0).dates.slice(7));
  assert.deepEqual(M.overlap(), M.period(1).dates.slice(0, 14));
  for (const n of [-1, 4, 0.5]) assert.throws(() => M.period(n), RangeError);
  for (const w of [0, 3, 1.5]) assert.throws(() => M.compare(w, 0), RangeError);
  for (const i of [-1, 3, 1.5]) assert.throws(() => M.compare(1, i), RangeError);
  assert.throws(() => M.snapshot(0, 3, 0), RangeError);
  assert.throws(() => M.snapshot(1, 0, 1), RangeError);
});

test("editing a returned order, delivery or demand series cannot rewrite a filing", () => {
  const before = M.archive();
  const s = M.snapshot(1, 1, 0);
  s.orders[5] = s.lots[0][5] = s.need[5] = 999;
  s.dates.reverse();
  M.filed(1, 0).fill(0);
  M.period(1).dates.pop();
  const c = M.compare();
  const copy = structuredClone(c);
  M.replay(c, 4).trial.fill(0);
  assert.deepEqual(c, copy);
  assert.equal(c.now.orders[5], 16);
  assert.equal(c.now.need[5], 6);
  assert.equal(M.archive(), before);
});

test("identical Friday increases can represent timing, volume or unpaired demand", () => {
  const scenarios = [
    // Week, ingredient, kind, daily order change, daily use change, shifted kg
    [1, 0, "Timing", [0, 0, -8, 0, 0, 8, 0], zero, 8],
    [1, 1, "Volume", friday(25), friday(25), 0],
    [1, 2, "Supplier split", zero, zero, 0],
    [2, 0, "Volume", friday(8), friday(8), 0],
    [2, 1, "Volume", friday(25), null, 0],
    [2, 2, "Timing", [0, -6, 0, 0, 0, 6, 0], zero, 6],
  ];
  for (const [w, i, kind, deltas, demand, shift] of scenarios) {
    const c = M.compare(w, i);
    assert.deepEqual(c.old.dates, c.now.dates);
    assert.deepEqual(c.now.dates, M.overlap().slice(7 * (w - 1), 7 * w));
    assert.equal(c.kind, kind);
    assert.deepEqual(c.deltas, deltas);
    assert.deepEqual(c.demand, demand);
    assert.equal(c.shift, shift);
    assert.equal(c.net, sum(deltas));
    assert.equal(sum(c.now.orders) - sum(c.old.orders), c.net);
    for (let j = 0; j < 7; j++) {
      const changes = c.supplierChange.map((row) => row[j]);
      assert.equal(sum(changes), deltas[j]);
      assert.equal(c.allocation[j], w === 1 && i === 2 && j === 5 ? 6 : 0);
    }
  }
  const sauce = M.compare(1, 2);
  assert.deepEqual(sauce.item.suppliers, ["Red Row", "Orchard Foods"]);
  assert.deepEqual(sauce.supplierChange, [friday(-6), friday(6)]);
  assert.equal(sum(sauce.allocation), 6, "Count the reallocated kilos once");
});

test("both delivery schedules face the latest consumption plan, or neither projects", () => {
  const next = M.replay(M.compare(2, 0));
  assert.deepEqual(next.original, { close: [4, 8, 12, 8, 4, -2, 0], unmet: 2, first: 5 });
  assert.deepEqual(next.latest, { close: [4, 8, 12, 8, 4, 6, 8], unmet: 0, first: -1 });
  const flour = M.compare(2, 1);
  assert.equal(flour.old.need[5], 15);
  assert.equal(flour.now.need, null);
  assert.equal(flour.demand, null);
  const replay = M.replay(flour, 25);
  for (const key of ["original", "latest", "proposal", "minimum"]) assert.equal(replay[key], null);
});

test("a four-kilo move covers Thursday, and an earlier shortage cannot wait until Tuesday", () => {
  const cheese = M.compare();
  const r = M.replay(cheese, 4);
  assert.deepEqual(r.original.close, [4, 8, 12, 8, 4, 6, 8]);
  assert.deepEqual(r.latest, { close: [4, 8, 4, 0, -4, 6, 8], unmet: 4, first: 4 });
  assert.deepEqual(r.trial, [0, 8, 4, 0, 0, 12, 8]);
  assert.deepEqual(r.proposal, { close: [4, 8, 8, 4, 0, 6, 8], unmet: 0, first: -1 });
  assert.equal(r.minimum, 4);
  assert.equal(M.replay(cheese, 2).proposal.unmet, 2);
  assert.equal(M.replay(cheese, 0, 7).minimum, 6, "Round up to a full pack");
  assert.equal(M.replay(cheese, 0, 12).minimum, 0);
  assert.equal(M.replay(cheese, 16, 3).minimum, null);
  assert.equal(M.replay(cheese, 16, 3).proposal.first, 0);
  assert.equal(M.replay(M.compare(2, 2), 0, 4).minimum, 6);
});

test("all legal pack moves preserve weekly kg and give the smallest feasible move", () => {
  // Independent check. Cumulative deliveries must cover cumulative use by each close.
  for (const w of [1, 2]) for (const i of [0, 1, 2]) {
    const c = M.compare(w, i);
    const { orders, need } = c.now;
    const { opening, pack } = c.item;
    for (let start = 0; start <= 3 * opening; start++) {
      let minimum = null;
      for (let moved = 0; moved <= orders[5]; moved += pack) {
        const r = M.replay(c, moved, start);
        assert.equal(sum(r.trial), sum(orders));
        assert.deepEqual(r.trial.map((q, j) => q - orders[j]), [0, 0, moved, 0, 0, moved ? -moved : 0, 0]);
        if (!need) {
          assert.equal(r.proposal, null);
          continue;
        }
        const close = need.map((_, j) =>
          start + sum(r.trial.slice(0, j + 1)) - sum(need.slice(0, j + 1)));
        assert.deepEqual(r.proposal.close, close);
        assert.equal(r.proposal.first, close.findIndex((n) => n < 0));
        assert.equal(r.proposal.unmet, Math.max(0, -Math.min(...close)));
        assert.equal(r.proposal.close[6], r.latest.close[6]);
        if (minimum === null && close.every((n) => n >= 0)) minimum = moved;
      }
      assert.equal(M.replay(c, orders[5], start).minimum, minimum);
    }
    for (const qty of [-pack, 1, 0.5, orders[5] + pack])
      assert.throws(() => M.replay(c, qty), RangeError);
    for (const start of [-1, 0.5, 3 * opening + 1])
      assert.throws(() => M.replay(c, 0, start), RangeError);
  }
});

test("frozen orders use the last eligible filing without changing the earlier comparison", () => {
  const c = M.compare(2, 0);
  assert.deepEqual([c.old.orders[5], c.now.orders[5], M.filed(2, 0)[5]], [8, 16, 12]);
  for (const w of [1, 2]) for (const i of [0, 1, 2]) {
    const { now } = M.compare(w, i);
    const difference = M.filed(w, i).map((qty, j) => qty - now.orders[j]);
    assert.deepEqual(difference, w === 2 && i === 0 ? friday(-4) : zero);
  }
  assert.equal(M.snapshot(2, 2, 1).need[5], 40);
  assert.equal(M.compare(2, 1).now.need, null);
  assert.equal(M.compare(2, 0).net, 8);
});

test("export separates the submitted orders and trial, with blanks for unknown use and coverage", () => {
  const c = M.compare();
  const [header, ...rows] = splitCSV(M.exportPlan(c, M.replay(c, 4)));
  assert.equal(rows.length, 7);
  assert.ok(rows.every((r) => r.length === header.length));
  assert.doesNotMatch(header.join(","), /cost|price|usd|fee/i);
  assert.deepEqual(header.slice(-4), [
    "Clover Dairy_earlier_kg", "Clover Dairy_revised_kg",
    "Bell Meadow_earlier_kg", "Bell Meadow_revised_kg",
  ]);
  assert.deepEqual(rows[2], [
    "Mozzarella", "2027-01-12", "2026-12-30", "2027-01-06", "8", "0", "-8", "4", "4",
    "0", "8", "4", "4", "8", "8", "0", "0", "0",
  ]);
  assert.deepEqual(rows[4].slice(12, 14), ["-4", "0"]);
  assert.deepEqual(rows[5].slice(4, 12), ["8", "16", "8", "6", "6", "0", "8", "12"]);
  const flour = M.compare(2, 1);
  const [, ...unknown] = splitCSV(M.exportPlan(flour, M.replay(flour, 25)));
  assert.equal(unknown.length, 7);
  for (const row of unknown) assert.deepEqual(row.slice(8, 14), ["", "", "", "", "", ""]);
  assert.deepEqual(unknown[5].slice(4, 8), ["25", "50", "25", "15"]);
});

test("the archive keeps 252 distinct filing, delivery and ingredient combinations", () => {
  const [header, ...rows] = splitCSV(M.archive());
  assert.equal(rows.length, 4 * 21 * 3);
  assert.equal(new Set(rows.map((r) => r.slice(0, 3).join("|"))).size, rows.length);
  assert.equal(rows.filter((r) => r[4] === "").length, 7);
  for (const row of rows) {
    assert.equal(row.length, header.length);
    assert.equal(+row[3], +row[6] + +row[8]);
    if (row[4] === "") assert.deepEqual([row[0], row[2]], ["2027-01-06", "Flour"]);
  }
  const changes = rows.filter((r) => r[1] === "2027-01-22" && r[2] === "Mozzarella");
  assert.deepEqual(changes.map((r) => [r[0], r[3], r[4]]), [
    ["2026-12-30", "8", "6"], ["2027-01-06", "16", "14"], ["2027-01-13", "12", "10"],
  ]);
});
