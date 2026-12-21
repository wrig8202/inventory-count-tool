"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { defaults, items } = require("../src/forecast.js");
const { csv, render } = require("../src/history.js");

test("The 7-day mozzarella total hides the two separate supplier balances", () => {
  const plan = defaults();
  const rows = csv(0, plan, 7).slice(1);
  assert.deepEqual(
    rows.slice(-2).map((r) => [r[4], r[8]]),
    [
      ["Dairy A", -2],
      ["Dairy B", 2],
    ],
  );
  assert.equal(
    rows.reduce((n, r) => n + r[5], 0),
    42,
  );
  assert.equal(
    rows.reduce((n, r) => n + r[6], 0),
    42,
  );
  const html = render(0, plan, 7);
  assert.match(html, /Dairy A is 2 kg behind/);
  assert.match(html, /extra 2 kg from Dairy B/);
  assert.match(html, /−2</);
  assert.match(html, /\+2</);
  assert.match(html, /Fictional/);
});

test("All windows end on Thursday and accumulate original orders and receipts per supplier", () => {
  for (const [k, item] of items.entries()) {
    for (const span of [7, 30, 90]) {
      const [header, ...rows] = csv(k, defaults(), span);
      assert.equal(header[8], "Running_balance_kg");
      assert.equal(rows.length, span * 2);
      assert.equal(rows.at(-1)[3], "Thursday");
      const balance = new Map();
      for (const [i, row] of rows.entries()) {
        const [source, name, ago, , supplier, order, received, diff, running] = row;
        assert.equal(source, "Fictional");
        assert.equal(name, item.name);
        assert.equal(ago, span - Math.floor(i / 2));
        assert.ok(order >= 0 && received >= 0);
        assert.equal(diff, received - order);
        balance.set(supplier, (balance.get(supplier) ?? 0) + diff);
        assert.equal(running, balance.get(supplier));
      }
      assert.equal(balance.size, 2);
      const offset = item.pack * { 7: 1, 30: 2, 90: 3 }[span];
      assert.deepEqual([...balance.values()], [-offset, offset]);
    }
  }
});

test("A longer window preserves the same daily observations while recomputing balances", () => {
  const observations = (n) =>
    csv(0, null, n)
      .slice(-14)
      .map((r) => r.slice(0, -1));
  assert.deepEqual(observations(7), observations(30));
  assert.deepEqual(observations(7), observations(90));
});

test("Transfers, pickups, current receipts, and forecast changes never enter closed history", () => {
  const plan = defaults();
  for (const c of plan.changes) {
    Object.assign(c, {
      state: "received",
      kg: 500,
      at: 8,
      extra: 99,
      transfer: 10,
      demand: { 0: 0 },
    });
  }
  plan.rush = 100;
  for (const k of items.keys()) {
    assert.deepEqual(csv(k, plan, "30"), csv(k, defaults(), 30));
    assert.equal(render(k, plan, 30), render(k, defaults(), 30));
  }
});

test("The history fold exposes the window selector and export button once", () => {
  const html = render(1, defaults(), "30");
  for (const id of ["supplierHistory", "supplierWindow", "supplierCSV"])
    assert.equal(html.split('id="' + id + '"').length, 2);
  assert.match(html, /<option value="30" selected>30 days/);
  assert.match(html, /Supplier history · Flour/);
  assert.deepEqual(csv(1, null, 0), csv(1, null, 7));
});
