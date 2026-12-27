"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const fs = require("node:fs");
const M = require("../src/model.js");
const R = require("../src/receipts.js");
const { splitCSV } = require("../../forecast/src/forecast.js");

test("07:00 local starts a new operating day across month, year and leap-day boundaries", () => {
  for (const [local, date] of [
    ["2027-01-16T06:55", "2027-01-15"],
    ["2027-01-16T06:59", "2027-01-15"],
    ["2027-01-16T07:00", "2027-01-16"],
    ["2027-01-16T23:59", "2027-01-16"],
    ["2027-01-01T00:00", "2026-12-31"],
    ["2027-03-01T06:30", "2027-02-28"],
    ["2028-03-01T00:01", "2028-02-29"],
  ])
    assert.equal(R.operatingDay(local), date);
  for (const bad of [
    "",
    null,
    123,
    "2027-02-29T06:55",
    "2027-02-30T08:00",
    "2027-00-12T18:30",
    "2027-01-01",
    "2027-01-01T24:00",
    "2027-01-01T06:60",
    "2027-01-01T07:00Z",
    "2027-01-16T06:55-05:00",
    "2027-01-01T7:00",
  ])
    assert.throws(() => R.operatingDay(bad));
});

test("Saturday's 06:55 scan completes Friday's 14 kg, while 07:00 opens Saturday", () => {
  const dairy = R.week(1, 0);
  assert.deepEqual(dairy.days[5], {
    date: "2027-01-15",
    ordered: 16,
    received: 14,
    delta: -2,
    events: [
      { time: "2027-01-15T08:00", kg: 8 },
      { time: "2027-01-16T06:55", kg: 6 },
    ],
  });
  assert.deepEqual(dairy.days[6], {
    date: "2027-01-16",
    ordered: 8,
    received: 8,
    delta: 0,
    events: [{ time: "2027-01-16T07:00", kg: 8 }],
  });
  assert.equal(dairy.delta, -2);
  const nextFriday = R.week(2, 0).days[5];
  assert.deepEqual([nextFriday.ordered, nextFriday.received, nextFriday.delta], [12, 12, 0]);
  const tuesday = R.week(0, 0).days[2];
  assert.deepEqual([tuesday.ordered, tuesday.received, tuesday.delta], [8, 6, -2]);
});

test("flour is a confirmed Friday zero with a 50 kg Saturday catch-up", () => {
  const flour = R.week(1, 1);
  assert.deepEqual(flour.days[5], {
    date: "2027-01-15",
    ordered: 50,
    received: 0,
    delta: -50,
    events: [],
  });
  const sat = flour.days[6];
  assert.deepEqual([sat.ordered, sat.received, sat.delta], [0, 50, 50]);
  assert.equal(flour.covered, 7);
  assert.equal(flour.received, flour.ordered);
  assert.equal(flour.delta, 0);
});

test("one missing day leaves both weekly receipt totals unknown, preserving orders", () => {
  for (const [w, i, d, date] of [
    [2, 1, 3, "2027-01-20"],
    [3, 2, 6, "2027-01-30"],
  ]) {
    const result = R.week(w, i);
    assert.deepEqual(result.days[d], {
      date,
      ordered: M.filed(w, i)[d],
      received: null,
      delta: null,
      events: [],
    });
    assert.deepEqual([result.covered, result.received, result.delta], [6, null, null]);
    assert.equal(
      result.ordered,
      M.filed(w, i).reduce((a, b) => a + b, 0),
    );
  }
});

test("all 84 ingredient days reconcile against filed quantities and physical scans", () => {
  const differences = new Map([
    ["0/0/2", -2],
    ["1/0/5", -2],
    ["1/1/5", -50],
    ["1/1/6", 50],
    ["2/1/3", null],
    ["3/2/6", null],
  ]);
  for (let w = 0; w < 4; w++)
    for (let i = 0; i < 3; i++) {
      const report = R.week(w, i);
      assert.deepEqual(
        report.days.map((day) => day.ordered),
        M.filed(w, i),
      );
      assert.equal(report.days.length, 7);
      for (const [d, day] of report.days.entries()) {
        assert.equal(day.date, M.date(7 * w + d));
        const key = [w, i, d].join("/");
        const expected = differences.has(key) ? differences.get(key) : 0;
        assert.equal(day.delta, expected, key);
        assert.equal(day.received, expected === null ? null : day.ordered + expected, key);
        if (day.received === null) continue;
        assert.equal(
          day.events.reduce((sum, e) => sum + e.kg, 0),
          day.received,
        );
        for (const e of day.events) {
          assert.equal(R.operatingDay(e.time), day.date);
          assert.ok(Number.isInteger(e.kg) && e.kg > 0);
        }
      }
      const covered = report.days.filter((day) => day.received !== null).length;
      assert.equal(report.covered, covered);
      assert.equal(
        report.ordered,
        report.days.reduce((sum, day) => sum + day.ordered, 0),
      );
      if (covered === 7) {
        assert.equal(
          report.received,
          report.days.reduce((sum, day) => sum + day.received, 0),
        );
        assert.equal(report.delta, report.received - report.ordered);
      }
    }
  for (const args of [
    [-1, 1],
    [4, 1],
    [0, -1],
    [0, 3],
    ["1", 1],
    [0, 0.5],
  ])
    assert.throws(() => R.week(...args));
});

test("CSV preserves the frozen Wednesday, operating day, split scans and missing values", () => {
  const [header, ...rows] = splitCSV(R.csv());
  assert.deepEqual(header, [
    "Week_start",
    "Frozen_issue",
    "Ingredient",
    "Operating_day",
    "Ordered_kg",
    "Received_kg",
    "Variance_kg",
    "Coverage",
    "Event_1_local",
    "Event_1_kg",
    "Event_2_local",
    "Event_2_kg",
  ]);
  assert.equal(rows.length, 84);
  assert.equal(new Set(rows.map((row) => row[2] + row[3])).size, 84);
  const issues = {
    "2027-01-03": "2026-12-30",
    "2027-01-10": "2027-01-06",
    "2027-01-17": "2027-01-13",
    "2027-01-24": "2027-01-20",
  };
  for (const row of rows) {
    assert.equal(row.length, header.length);
    assert.equal(row[1], issues[row[0]]);
  }
  const find = (name, date) => rows.find((row) => row[2] === name && row[3] === date);
  assert.deepEqual(find("Mozzarella", "2027-01-15").slice(4), [
    "16",
    "14",
    "-2",
    "Known",
    "2027-01-15T08:00",
    "8",
    "2027-01-16T06:55",
    "6",
  ]);
  assert.deepEqual(find("Flour", "2027-01-15").slice(4), [
    "50",
    "0",
    "-50",
    "Known",
    "",
    "",
    "",
    "",
  ]);
  for (const row of [find("Flour", "2027-01-20"), find("Tomato sauce", "2027-01-30")])
    assert.deepEqual(row.slice(5), ["", "", "Missing", "", "", "", ""]);
});

test("browser and Node share the same results, and each call returns new events", () => {
  const source = fs.readFileSync(require.resolve("../src/receipts.js"), "utf8");
  const browser = vm.runInNewContext(source + "\nWeeklyReceipts", { WeeklyModel: M });
  const baseline = R.csv();
  R.week(1, 0).days[5].events[0].kg = 999;
  assert.equal(R.csv(), baseline);
  assert.equal(browser.csv(), baseline);
});
