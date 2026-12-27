"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const M = require("../src/model.js");
const { parse } = require("../src/log.js");
const R = require("../../receiving/src/model.js");
const { splitCSV } = require("../../forecast/src/forecast.js");
const opening = fs.readFileSync(path.resolve(__dirname, "../../count/examples/opening-assisted.csv"), "utf8")
  .replaceAll("LS-SAMPLE-Assisted", "LS-Example");

function shift(first, delay) {
  let state = R.step(R.create(opening), "delay", delay);
  state = R.step(state, "choose", first);
  do {
    if (state.stage === "wait") state = R.step(state, "arrive");
    const packages = state.queue[0] === 0 ? 3 : 4;
    state = R.step(state, "start");
    state = R.step(state, "finish");
    state = R.step(state, "confirm", packages);
  } while (!state.posted.some(p => p.i === 0));
  return parse(R.log(state));
}

function check(actual, expected) {
  for (const [key, value] of Object.entries(expected)) assert.deepEqual(actual[key], value, key);
}

test("12 Saturday scorecards count each order once, with separate short and net kg", () => {
  const [clover, bell] = M.compare().vendors;
  check(clover, {
    name: "Clover Dairy", weeks: 12, ordered: 96, received: 88, fill: 86, net: -8,
    onTime: 11, full: 7, otif: 7, short: 10, counts: 5, longest: 2,
    used: 86, backup: 10, trips: 5, deal: 52800, extras: 9500, total: 62300,
  });
  check(bell, {
    name: "Bell Meadow", weeks: 12, ordered: 96, received: 94, fill: 94, net: -2,
    onTime: 10, full: 11, otif: 10, short: 2, counts: 1, longest: 1,
    used: 94, backup: 2, trips: 1, deal: 57600, extras: 1800, total: 59400,
  });
  assert.deepEqual(clover.rows.map(r => r.balance), [0,-2,-2,0,-2,-2,-2,-2,-4,-4,-6,-8]);
  assert.deepEqual(bell.rows.map(r => r.balance), [0,0,0,0,0,0,0,0,-2,-2,-2,-2]);
  check(clover.rows[3], { received: 10, used: 8, short: 0, full: true, otif: true, charge: 4400 });
  check(bell.rows[5], { onTime: false, full: true, otif: false, backup: 0 });
  check(bell.rows[8], { onTime: false, full: false, otif: false, backup: 2 });
  assert.equal(M.pct(clover.otif, 12), "58.3%");
  assert.equal(M.pct(bell.otif, 12), "83.3%");
});

test("shorter windows match dates and reset both balances at the first selected order", () => {
  for (const [weeks, start, balances, totals, otif] of [
    [4, "2026-11-28", [-2,-2,-4,-6], [23300,21000], [1,3]],
    [8, "2026-10-31", [-2,-2,-2,-2,-4,-4,-6,-8], [42800,40200], [4,6]],
  ]) {
    const { vendors } = M.compare({ weeks });
    const [a, b] = vendors;
    assert.equal(a.rows[0].date, start);
    assert.equal(a.rows.at(-1).date, "2026-12-19");
    assert.deepEqual(a.rows.map(r => r.date), b.rows.map(r => r.date));
    assert.deepEqual(a.rows.map(r => r.balance), balances);
    assert.deepEqual(vendors.map(v => v.total), totals);
    assert.deepEqual(vendors.map(v => v.otif), otif);
    for (const v of vendors) {
      assert.equal(v.rows.length, weeks);
      assert.equal(v.rows[0].balance, v.rows[0].delta);
      assert.equal(v.rows.at(-1).balance, v.net);
    }
  }
});

test("gate due and prep cutoff are inclusive and affect separate measures", () => {
  const early = M.compare({ cutoff: 495 });
  const [a, b] = early.vendors;
  check(a.rows[6], { gate: 480, posted: 495, onTime: true, used: 8, backup: 0 });
  check(a, { otif: 7, short: 10, used: 80, backup: 16, trips: 5, total: 64400 });
  check(b, { otif: 10, short: 2, used: 80, backup: 16, trips: 2, total: 64800 });
  check(early, { delta: -400, winner: 0 });
  assert.ok(Math.abs(early.tie - 4000 / 3) < 1e-8);
  check(M.compare({ cutoff: 495, fee: 1333 }), { delta: -1, winner: 0 });
  check(M.compare({ cutoff: 495, fee: 1334 }), { delta: 2, winner: 1 });
  check(M.compare({ cutoff: 540 }), { delta: 5000, winner: 1 });
});

test("backup trip fees move the recommendation through a true break-even in cents", () => {
  check(M.compare(), { delta: 2900, tie: 475, winner: 1 });
  for (const [fee, delta, winner] of [[0,-1900,0], [474,-4,0], [475,0,null], [476,4,1], [3000,10100,1]])
    check(M.compare({ fee }), { delta, winner, tie: 475 });
  check(M.compare({ fee: 0, spot: 1600 }), { delta: 3700, tie: -925, winner: 1 });
  assert.equal(M.money(475), "$4.75");
});

test("Case 04 receipt timing changes usable supply, preserving observed supplier performance", () => {
  for (const [first, delay, cutoff, gate, posted, used] of [
    [0,0,735,705,720,6], [1,0,735,705,750,0], [0,15,735,720,735,6],
    [0,30,735,735,750,0], [1,60,780,765,780,6],
  ]) {
    const receipt = shift(first, delay);
    const [a, b] = M.compare({ cutoff }, receipt).vendors;
    check(a.rows.at(-1), {
      id: "DEMO-01", source: "LS-Example", gate, posted, ordered: 8, received: 6, short: 2,
      used, backup: 8 - used, charge: used ? 6300 : 8400,
    });
    check(a, { net: -8, otif: 7, onTime: 11, full: 7, trips: 5, total: used ? 62300 : 64400 });
    assert.deepEqual(b, M.analyze(1, { cutoff }));
  }
  assert.equal(M.analyze(0).rows.at(-1).source, "LS-SAMPLE-Assisted");
});

test("exported CSV preserves the evidence, dates, flags, prices, charges and running balances", () => {
  const report = M.compare({ weeks: 4, fee: 475, spot: 925 }, shift(0, 15));
  const [header, ...rows] = splitCSV(M.csv(report));
  assert.deepEqual(header, [
    "Supplier","Saturday","Order","Evidence","Gate_due","Gate_scan","Available","Ordered_kg",
    "Received_kg","Net_kg","Running_balance_kg","Short_kg","On_time","In_full","OTIF",
    "Prep_cutoff","Usable_for_order_kg","Backup_kg","Supplier_USD_kg","Backup_USD_kg",
    "Trip_USD","Modeled_total_USD",
  ]);
  assert.equal(rows.length, 8);
  assert.ok(rows.every(row => row.length === header.length));
  assert.deepEqual(rows[3], [
    "Clover Dairy","2026-12-19","DEMO-01","LS-Example","8:00 AM","12:00 PM","12:15 PM",
    "8","6","-2","-6","2","No","No","No","12:15 PM","6","2","5.50","9.25","4.75","56.25",
  ]);
  assert.deepEqual(rows[7], [
    "Bell Meadow","2026-12-19","BM-12","Simulation","8:00 AM","7:55 AM","8:10 AM",
    "8","8","0","-2","0","Yes","Yes","Yes","12:15 PM","8","0","6.00","9.25","0.00","48.00",
  ]);
  for (const vendor of report.vendors)
    assert.equal(rows.filter(row => row[0] === vendor.name)
      .reduce((sum, row) => sum + Math.round(100 * Number(row.at(-1))), 0), vendor.total);
});

test("all boundary scenarios reconcile to kg and cents, invalid purchasing settings fail", () => {
  for (const weeks of [4,8,12]) for (const cutoff of [495,540,735,780])
    for (const fee of [0,3000]) for (const spot of [600,1600]) {
      const { vendors } = M.compare({ weeks, cutoff, fee, spot });
      for (const v of vendors) {
        assert.equal(v.used + v.backup, 8 * weeks);
        assert.equal(v.total, v.used * v.unit + v.backup * spot + v.trips * fee);
        assert.equal(v.extras, v.total - v.deal);
        assert.equal(v.net, v.received - v.ordered);
        assert.equal(v.short, v.ordered - v.fill);
      }
    }
  for (const settings of [
    { weeks: 0 }, { weeks: 6 }, { weeks: "4" }, { cutoff: 736 }, { cutoff: "495" },
    { fee: -1 }, { fee: 3001 }, { fee: 50.5 }, { fee: NaN }, { spot: 599 }, { spot: 1601 },
    { spot: 900.5 }, { spot: "600" }, { spot: Infinity },
  ]) assert.throws(() => M.compare(settings), /assumptions/);
  for (const vendor of [-1, 2, "1", undefined]) assert.throws(() => M.analyze(vendor), /assumptions/);
});
