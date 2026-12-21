"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs"),
  path = require("node:path");
const { items, sample, readCount, project, defaults, when } = require("../src/forecast.js");
const csv = fs.readFileSync(path.join(__dirname, "../examples/opening-count.csv"), "utf8");
const custom = fs.readFileSync(path.join(__dirname, "custom.csv"), "utf8");
const rows = csv.trim().split(/\r?\n/);
test("Original export, including a zero system balance, is the sample", () => {
  assert.deepEqual(readCount(csv).values, sample().values);
  assert.deepEqual(
    readCount(custom).values.map((v) => v.stock),
    [6.5, 0, 2.25],
  );
  const quoted = "\uFEFF" + csv.replaceAll("Demo visitor", 'Visitor, ""A""\nFriday');
  assert.deepEqual(readCount(quoted).values, sample().values);
});
test("Missing, duplicate, malformed, negative and mixed-session files fail closed", () => {
  for (const bad of [
    "",
    rows.slice(0, 3).join("\n"),
    csv + "\n" + rows[1],
    csv.replace("Mozzarella", "Pepper"),
    csv.replace('"2","4","-4"', '"2","-4","-4"'),
    csv.replace('"2","4","-4"', '"2","","-4"'),
    csv.replace('"2","4","-4"', '"2","44","-4"'),
    csv.replace("Demo visitor", "Other counter"),
    csv.replace('"Rack"', '"Reception"'),
    csv.slice(0, -1),
    csv.replace("Counted_kg", "Counted_lb"),
  ]) {
    assert.throws(() => readCount(bad));
  }
});
test("One observation per location and summed counts across distinct locations", () => {
  const more = csv + "\n" + rows[1].replace("Shelf A", "Shelf B");
  assert.equal(readCount(more).values[0].stock, 8);
});
test("Other kilogram exports from the first workspace retain unknown system balances", () => {
  const a = readCount("Product,OnHand_Conv,Unit\nFlour,100,kg\nTomato sauce,9,kg\nMozzarella,4,kg");
  const b = readCount("Ingredient,Total_kg\nMOZZARELLA,4\nTomato sauce,9\nFlour,100");
  assert.deepEqual(a.values, b.values);
  assert.equal(b.values[0].system, null);
});
test("The first gap persists after Saturday's delivery", () => {
  let p = defaults(),
    f = project(0, 4, p);
  assert.equal(f.first, 19);
  assert.equal(f.recovery, 32);
  assert.equal(when(f.first), "Fri 7:00 PM");
  assert.equal(f.total, 2);
  assert.deepEqual(
    f.rows.map((r) => r.close),
    [0, 2, 8, 2, 8, 2, 2],
  );
  assert.equal(project(0, 12, p).total, 0);
  assert.equal(project(0, 4, p, true).total, 38);
  assert.equal(project(0, 6, p).first, null);
  assert.equal(project(0, 6, p).rows[0].close, 0);
  p.changes[0].extra = 2;
  assert.equal(project(0, 4, p).total, 0);
});
test("Rush affects only Friday dinner. An afternoon pickup never erases lunch", () => {
  let p = defaults();
  p.rush = 30;
  assert.equal(project(0, 4, p).dinnerGap, 3.2);
  p.changes[0].extra = 3.2;
  assert.equal(project(0, 4, p).rows[0].gap, 0);
  p.changes[0].extra = 20;
  let f = project(0, 0, p);
  assert.equal(f.rows[0].gap, 2);
  assert.equal(f.rows[0].first, 11);
  assert.equal(f.rows[1].need, 6);
});
test("Late, reduced, early and mid-service loads are applied only at ETA", () => {
  let p = defaults(),
    c = p.changes[0];
  c.at = 38;
  assert.equal(project(0, 4, p).rows[1].gap, 2);
  c.at = 32;
  c.kg = 4;
  assert.equal(project(0, 4, p).rows[1].gap, 2);
  c.at = 19;
  assert.equal(project(0, 4, p).rows[0].gap, 0);
  c.at = 20;
  assert.equal(project(0, 4, p).rows[0].gap, 1);
  c.at = 22;
  assert.equal(project(0, 4, p).rows[0].gap, 2);
  c.at = 8;
  assert.equal(project(0, 4, p).rows[0].close, 2);
  c.kg = 0;
  assert.equal(project(0, 4, p).rows[0].gap, 2);
});
test("Conservation and no negative stock for every load hour across all ingredients", () => {
  for (const [i, item] of items.entries())
    for (let t = 8; t <= item.loads[0][0] + 24; t++)
      for (const rush of [-50, 0, 30, 100]) {
        const p = defaults(),
          c = p.changes[i];
        p.rush = rush;
        c.kg = t % 27;
        c.at = t;
        c.extra = t % 3;
        const f = project(i, t % 14, p);
        for (const r of f.rows) {
          assert.ok(r.close >= 0 && r.gap >= 0 && r.gap <= r.need + 1e-6);
          assert.ok(Math.abs(r.open + r.received - r.need + r.gap - r.close) < 1e-6);
          if (r.d) assert.equal(r.open, f.rows[r.d - 1].close);
          assert.equal(r.first === null, r.gap === 0);
        }
      }
});
