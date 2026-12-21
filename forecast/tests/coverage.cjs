const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../src/forecast.js"),
  C = require("../src/coverage.js"),
  R = require("../src/compare.js");
const check = (i, plan = K.defaults(), opts = {}) =>
  C.inspect(i, K.sample(), plan, { ...C.defaults(), ...opts });
test("The count reveals a hidden gap and removes a false alarm", () => {
  const cheese = check(0),
    sauce = check(2);
  assert.deepEqual([cheese.gap, cheese.altGap, cheese.first, cheese.tier], [2, 0, 19, "Critical"]);
  assert.deepEqual([sauce.gap, sauce.altGap, sauce.relies], [0, 9, 3]);
  assert.equal(check(1).relies, 4);
  assert.equal(check(0, K.defaults(), { basis: "system" }).gap, 0);
});
test("Stock cover skips idle days and distinguishes no demand from a lower bound", () => {
  assert.equal(C.daysLeft(0, [0, 0]), null);
  assert.deepEqual(C.daysLeft(4, [0, 2, 0, 4]), { n: 1.5, floor: false });
  assert.deepEqual(C.daysLeft(4, [0, 2, 0, 2]), { n: 2, floor: true });
  const p = K.defaults();
  p.changes[0].demand = { 0: 0, 1: 21 };
  assert.equal(check(0, p).first > 24, true);
});
test("At the door stays out of observed stock. An expired ETA needs review", () => {
  const p = K.defaults(),
    c = p.changes[0];
  c.state = "door";
  const arrival = check(0, p, { time: 32 });
  assert.equal(arrival.stock, 0);
  assert.equal(arrival.pending[0].id, "DEMO-01");
  c.state = "received";
  c.kg = 6;
  assert.deepEqual([check(0, p, { time: 32 }).stock, check(0, p, { time: 21 }).stock], [6, 0]);
  assert.equal(check(0, p, { time: 32 }).pending.length, 0);
});
test("A saved check freezes the receipt evidence. Plans and missing observations cannot rebase it", () => {
  const p = K.defaults(),
    a = K.sample();
  const observations = [1.5, 91.67, 8];
  const xs = R.compareCount(a, p, 15, observations);
  assert.equal(xs[0].difference, -0.5);
  assert.equal(xs[0].expected, 2);
  assert.throws(() => R.compareCount(a, p, 15, [1, 2]));
  assert.throws(() => R.compareCount(a, p, 15, [1, null, 2]));
  p.changes[0].extra = 4;
  p.changes[0].transfer = 2;
  const onShelf = R.compareCount(a, p, 17, observations)[0];
  assert.equal(onShelf.posted, 2);
  assert.equal(onShelf.used, 2);
  assert.equal(onShelf.expected, 4);
  assert.equal(xs[0].posted, 0);
  assert.equal(a.values[0].stock, 4);
});
test("Snapshot exports isolate changed demand, covered service and receipt timing", () => {
  const c = K.sample(),
    p = K.defaults(),
    before = R.snapshot(c, p);
  p.rush = 30;
  p.changes[0].at = 38;
  p.changes[0].extra = 4;
  const after = R.snapshot(c, p);
  assert.equal(before[0].unmet, 2);
  assert.equal(after[0].unmet, 1.2);
  const rows = R.compare(c, before, after);
  assert.equal(rows.length, 22);
  assert.ok(rows.every((r) => r.length === rows[0].length));
  assert.deepEqual(rows[1].slice(3, 8), [6, 7.2, 1.2, 0, 4]);
  assert.equal(rows[1].at(-1), "Sat 12:12 PM");
});
test("Every replay conserves stock with bounded cover, including zero-stock and busy periods", () => {
  const p = K.defaults();
  p.rush = 30;
  p.changes[1].demand = { 0: 0, 1: 53 };
  p.changes[0].transfer = 2;
  for (const time of C.windows)
    for (const scope of Object.keys(C.sources))
      for (const basis of ["stock", "system"])
        for (const horizon of [7, 14]) {
          for (const r of C.view(K.sample(), p, { time, scope, basis, horizon })) {
            assert.ok(Math.abs(r.start + r.posted - r.used - r.stock) < 1e-6);
            assert.ok(r.stock >= 0 && r.used >= 0);
            assert.ok(!r.cover || (r.cover.n >= 0 && r.cover.n <= horizon));
            assert.equal(r.byDay.length, horizon);
            assert.equal(K.round(r.byDay.reduce((s, row) => s + row.qty, 0)), r.gap);
            if (r.first !== null) assert.ok(r.first >= time);
          }
        }
});
test("Reject impossible partial receipts and invalid overrides", () => {
  const p = K.defaults(),
    c = p.changes[0];
  c.state = "partial";
  for (const kg of [0, 8, 10]) {
    c.kg = kg;
    assert.throws(() => check(0, p), /received/);
  }
  c.kg = 4;
  c.demand[2] = -1;
  assert.throws(() => check(0, p), /demand/);
});
