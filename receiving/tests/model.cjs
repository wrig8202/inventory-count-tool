const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const R = require("../src/model.js"),
  K = require("../../forecast/src/forecast.js"),
  Dock = require("../../forecast/src/dock.js");
const read = (name) => fs.readFileSync(path.join(__dirname, "../../", name), "utf8");
const sample = read("count/examples/opening-assisted.csv"),
  fresh = () => R.create(sample);
function run(s, ...commands) {
  return commands.reduce((v, c) => R.step(v, ...(Array.isArray(c) ? c : [c])), s);
}
const cheese = [["choose", 0], "arrive", "start", "finish", ["confirm", 3]],
  flour = ["start", "finish", ["confirm", 4]];
test("the same Friday consumption clock puts the next gap at 12:12", () => {
  const s = fresh(),
    [d, f, r] = R.kitchen(s);
  assert.equal(d.open, 0.8);
  assert.equal(d.deadline, 732);
  assert.equal(R.clock(d.deadline), "12:12 PM");
  assert.equal(d.hot, true);
  assert.equal(f.hot, false);
  assert.equal(r.hot, false);
  assert.equal(d.stock, 0.46666667);
  assert.equal(d.gap, 1.2);
  assert.equal(R.stage(s, 0), "In transit");
  assert.equal(R.stage(s, 1), "On site");
  assert.equal(R.stage(s, 2), "ID check");
});
test("ETA sensitivity and single-door feasibility across both possible orders", () => {
  for (const [delay, dairy, first] of [
    [0, 0, 18],
    [15, 3, 18],
    [30, 18, 18],
    [45, 33, 33],
    [60, 48, 48],
  ]) {
    const s = R.step(fresh(), "delay", delay);
    for (const i of [0, 1]) {
      const plan = R.compare(s, i);
      assert.equal(plan.mins, i ? first : dairy);
      assert.equal(plan.order[0].i, i);
      assert.equal(plan.order[2].i, 2);
      plan.order.forEach((r, j) => {
        assert.ok(r.begin >= R.eta(s, r.i));
        assert.equal(r.end - r.begin, R.loads[r.i].duration);
        if (j) assert.ok(plan.order[j - 1].end <= r.begin);
      });
    }
    assert.equal(R.counsel(s), delay >= 30 ? 1 : 0);
  }
});
test("no gate or unloading stock and no double posting", () => {
  const start = fresh(),
    wait = run(start, ["choose", 0]),
    yard = run(wait, "arrive"),
    busy = run(yard, "start"),
    count = run(busy, "finish");
  assert.equal(R.stage(busy, 0), "Unloading");
  assert.equal(R.kitchen(yard)[0].stock, R.kitchen(busy)[0].stock);
  assert.equal(R.kitchen(count)[0].stock, 0.13333333);
  assert.throws(() => R.delivery(count));
  assert.throws(() => R.step(count, "confirm", 4));
  const posted = R.step(count, "confirm", 3);
  assert.equal(R.kitchen(posted)[0].stock, 6.13333333);
  assert.equal(count.posted.length, 0);
  assert.equal(start.events.length, 0);
  assert.throws(() => R.step(posted, "confirm", 3));
});
test("the ID hold survives a wrong match, and an explicit correction clears it", () => {
  const hold = run(fresh(), ...cheese, ...flour);
  assert.equal(hold.stage, "hold");
  assert.throws(() => R.step(hold, "start"));
  assert.throws(() => R.step(hold, "verify", "R-03"));
  assert.equal(hold.verified, false);
  const done = run(hold, ["verify", "R-08"], ...flour);
  assert.equal(done.stage, "done");
  assert.deepEqual(
    done.posted.map((r) => r.kg),
    [6, 100, 12],
  );
  assert.equal(done.now, 785);
  assert.equal(R.kitchen(done)[0].missed, 0);
  assert.throws(() => R.step(done, "start"));
});
test("a late short receipt preserves missed lunch and links to the established Case 02 importer", () => {
  const s = run(fresh(), ["choose", 1], ...flour, "start", "finish", ["confirm", 3]);
  const d = R.kitchen(s)[0];
  assert.equal(d.gap, 0.2);
  assert.equal(d.missed, 18);
  assert.equal(d.stock, 6);
  const doc = Dock.read(R.delivery(s), s.count);
  assert.equal(doc.final, true);
  assert.equal(doc.kg, 6);
  assert.equal(doc.expected, 8);
  const csv = K.splitCSV(R.log(s));
  assert.equal(csv.at(-1).at(-1), "18");
  assert.equal(csv.filter((row) => row[2] === "Gate scan" && row[3] === "D-07").length, 1);
  assert.equal(csv[2][5], "");
  assert.deepEqual(csv.at(-1).slice(1, 9), [
    "12:30 PM",
    "Receipt confirmed",
    "D-07",
    "DEMO-01",
    "Mozzarella",
    "8",
    "6",
    "-2",
  ]);
  assert.throws(() => Dock.read(R.delivery(s), { ...s.count, auditId: "other" }));
});
test("independent custom counts, zero demand, blind and incomplete counts", () => {
  const blind = R.create(read("count/examples/opening-blind.csv"));
  assert.equal(blind.count.mode, "Blind");
  const s = R.create(read("forecast/examples/opening-count-v2.csv"));
  assert.equal(R.kitchen(s)[1].dos, null);
  assert.equal(R.kitchen(s)[1].hot, false);
  assert.throws(() => R.create(sample.replaceAll('"FULL"', '"AREA"')));
  assert.throws(() => R.create(sample.replaceAll('"OPENING"', '"REVIEW"')));
  assert.throws(() => R.create(sample.split(/\r?\n/).slice(0, 3).join("\n")));
  const blank = R.create(sample.replace('"2","6"\r', '"2",""\r'));
  assert.equal(R.kitchen(blank)[0].demand, 6);
  assert.equal(R.counsel(fresh()), 0);
});
test("guard the order, clock and posting gates", () => {
  const s = fresh();
  for (const a of ["confirm", "arrive", "finish", "start"]) assert.throws(() => R.step(s, a));
  assert.throws(() => R.step(s, "delay", -2));
  assert.throws(() => R.step(s, "choose", 2));
  assert.throws(() => R.step(R.step(s, "choose", 0), "delay", 30));
});
