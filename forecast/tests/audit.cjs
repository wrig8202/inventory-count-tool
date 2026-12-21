"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Kitchen = require("../src/forecast.js"),
  Coverage = require("../src/coverage.js"),
  Review = require("../src/compare.js");
const replay = (p, time, c = Kitchen.sample()) =>
  Coverage.inspect(0, c, p, { ...Coverage.defaults(), time });

test("Stock coverage preserves the side of a risk threshold after rounding", () => {
  for (const [stock, need, expected, label] of [
    [4, 6, "0.67 d", "Critical"],
    [4, 4.01, "<1 d", "Critical"],
    [4, 4, "1 d", "Expedite"],
    [5.99, 4, "<1.5 d", "Expedite"],
    [6, 4, "1.5 d", "Watch"],
    [11.99, 4, "<3 d", "Watch"],
    [12, 4, "3 d", "Covered"],
  ]) {
    const c = Kitchen.sample();
    Object.assign(c.values[0], { stock, demand: need });
    const row = replay(Kitchen.defaults(), 8, c);
    assert.equal(Coverage.displayDays(row.cover), expected);
    assert.equal(row.tier, label);
  }
});

test("A pickup replaces its draft at 4 PM without changing the supplier balance or opening count", () => {
  const p = Kitchen.defaults(),
    c = p.changes[0];
  const original = Kitchen.order(0, p);
  c.extra = 2;
  assert.equal(replay(p, 17).stock, 2);
  assert.equal(replay(p, 17).pending[0].id, "Local pickup");
  assert.equal(replay(p, 17).first, 19);
  c.extra = 0;
  c.collected = 2;
  assert.equal(replay(p, 15).stock, 2);
  const after = replay(p, 17);
  assert.equal(after.stock, 4);
  assert.equal(after.first, null);
  assert.equal(after.pending.length, 0);
  assert.deepEqual(Kitchen.order(0, p), original);
  assert.equal(Review.compareCount(Kitchen.sample(), p, 17, [4, 91.67, 8])[0].difference, 0);
  const friday = Kitchen.project(0, 4, p).rows[0];
  assert.deepEqual([friday.open, friday.received, friday.gap, friday.close], [4, 2, 0, 0]);
});

test("The comparison names changed timing even when the seven-day supply total is unchanged", () => {
  const c = Kitchen.sample(),
    p = Kitchen.defaults(),
    before = Review.snapshot(c, p);
  p.changes[0].at = 38;
  const after = Review.snapshot(c, p);
  assert.equal(before[0].supply, after[0].supply);
  assert.equal(after[0].unmet - before[0].unmet, 2);
  const [hdr, row] = Review.compare(c, before, after);
  assert.equal(row[hdr.indexOf("Earlier_first_order_time")], "Sat 8:00 AM");
  assert.equal(row[hdr.indexOf("Current_first_order_time")], "Sat 2:00 PM");
});

test("A closed service keeps its historical shortfall separate from future gaps", () => {
  const c = Kitchen.sample(),
    p = Kitchen.defaults();
  const opts = { ...Coverage.defaults(), time: 21, attention: true };
  const rows = Coverage.csv(c, p, opts),
    header = rows.shift();
  assert.ok(rows.every((row) => row.length === header.length));
  const fri = rows.find((r) => r[header.indexOf("Ingredient")] === "Mozzarella");
  assert.equal(fri[header.indexOf("Missed_before_checkpoint_kg")], 2);
  assert.equal(fri[header.indexOf("Gap_remaining_in_horizon_kg")], 0);
  assert.equal(fri[header.indexOf("Source")], "Sample count");
  const blind = Kitchen.sample();
  blind.values.forEach((row) => (row.system = null));
  const unknown = Coverage.csv(blind, p, { ...opts, basis: "system" });
  assert.ok(unknown.every((row) => row.length === header.length));
  assert.equal(unknown[1][header.indexOf("Status")], "Unknown");
  assert.equal(unknown[1][header.indexOf("Estimated_now_kg")], "");
});
