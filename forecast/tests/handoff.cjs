"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readCount } = require("../src/forecast.js");

// Complete public example. The middle row uses a direct weight, and the last
// is explicitly empty. Field values are quoted to match the opening export.
const header =
  "Date,Counter,Family,Mode,Start_Time,Count_Time,Location_Type,Where,BOL,Ingredient,System_Units,SYS_kg,Counted_Units,Counted_kg,Variance_Units,Variance_kg,Status,Extra_Flag,Note,Age_Days,Audit_ID,Audit_Scope,Audit_Status,Snapshot_Type,Stops_Expected,Stops_Checked,Schema_Version,Daily_Demand_kg".split(
    ",",
  );
const base = [
  [
    "Walk-in cooler / Shelf A",
    "",
    "Mozzarella",
    "6.00",
    "12.00",
    "2.00",
    "4.00",
    "-4.00",
    "-8.00",
    "DISCREPANCY",
  ],
  ["Dry storage / Shelf B", "", "Flour", "4.00", "100.00", "", "90.23", "", "-9.77", "DISCREPANCY"],
  [
    "Prep station / Counter",
    "",
    "Tomato sauce",
    "0.00",
    "0.00",
    "0.00",
    "0.00",
    "0.00",
    "0.00",
    "MATCH",
  ],
].map((row, i) => [
  "2026-12-18",
  "Demo visitor",
  "Kitchen ingredients",
  "Assisted",
  "08:00 AM",
  "08:0" + (i + 1) + " AM",
  "Rack",
  ...row,
  "",
  'Counted, reviewed "in person"\nFriday',
  "",
  "LS-abc-123",
  "FULL",
  "COMPLETE",
  "OPENING",
  "3",
  "3",
  "2",
  ["6.25", "0.00", ""][i],
]);
function csv(edits = [], columns = header, indices = [0, 1, 2]) {
  const values = [
    columns,
    ...indices.map((i) => columns.map((key) => edits[i]?.[key] ?? base[i][header.indexOf(key)])),
  ];
  return values.map((row) => row.map((v) => '"' + v.replaceAll('"', '""') + '"').join(",")).join("\r\n");
}

test("v2 reads by header, preserves direct kg, explicit zeros, and optional ingredient demand", () => {
  const upload = readCount("\uFEFF" + csv([], header.slice().reverse(), [1, 2, 0]));
  assert.equal(upload.schemaVersion, 2);
  assert.equal(upload.auditId, "LS-abc-123");
  assert.equal(upload.date, "2026-12-18");
  assert.deepEqual(upload.values, [
    { stock: 4, system: 12, demand: 6.25 },
    { stock: 90.23, system: 100, demand: 0 },
    { stock: 0, system: 0 },
  ]);
  assert.equal(upload.warning, undefined);
  const optional = readCount(csv([], header.slice(0, -1)));
  assert.ok(optional.values.every((v) => !("demand" in v)));
  assert.equal(readCount(csv([{ Daily_Demand_kg: "999.00" }])).values[0].demand, 999);
});

test("blind counts preserve an unknown system balance, including a verified empty location", () => {
  const blind = [0, 1, 2].map((i) => ({
    Mode: "Blind",
    Status: i === 2 ? "EMPTY" : "COUNTED",
    System_Units: "",
    SYS_kg: "",
    Variance_Units: "",
    Variance_kg: "",
  }));
  const data = readCount(csv(blind));
  assert.deepEqual(
    data.values.map((v) => v.system),
    [null, null, null],
  );
  assert.equal(data.values[2].stock, 0);
  for (const edit of [
    { SYS_kg: "0" },
    { Variance_kg: "0" },
    { Status: "EMPTY" },
    { Status: "PENDING" },
  ]) {
    assert.throws(() => readCount(csv([{ ...blind[0], ...edit }, blind[1], blind[2]])));
  }
});

test("assisted status handles missing and newly found stock", () => {
  const data = readCount(
    csv([
      {
        Counted_Units: "0",
        Counted_kg: "0",
        Variance_Units: "-6",
        Variance_kg: "-12",
        Status: "MISSING",
      },
      {},
      { Counted_Units: "3", Counted_kg: "9", Variance_Units: "3", Variance_kg: "9", Status: "ADDED" },
    ]),
  );
  assert.deepEqual(
    data.values.map((v) => v.stock),
    [0, 90.23, 9],
  );
});

test("a review, partial count or mixed session can never fall back to legacy import", () => {
  for (const edit of [
    { Audit_ID: "" },
    { Audit_ID: "LS-abc-456" },
    { Audit_ID: "bad/id" },
    { Audit_Scope: "AREA" },
    { Audit_Status: "IN_PROGRESS" },
    { Snapshot_Type: "REVIEW" },
    { Stops_Expected: "4" },
    { Stops_Checked: "2" },
    { Schema_Version: "1" },
    { Schema_Version: "" },
    { Date: "2026-12-19" },
    { Date: "" },
    { Date: "2026-02-30" },
    { Location_Type: "Reception" },
    { BOL: "DEMO-01" },
    { Start_Time: "09:00 AM" },
    { Mode: "Other" },
  ])
    assert.throws(() => readCount(csv([{}, edit])), JSON.stringify(edit));
  assert.throws(() => readCount(csv(base.map(() => ({ Snapshot_Type: "REVIEW" })))));
  assert.throws(() => readCount(csv(base.map(() => ({ Audit_Scope: "AREA" })))));
  assert.throws(() => readCount(csv(base.map(() => ({ Date: "2026-02-30" })))));
  for (const key of header.slice(20, -1))
    assert.throws(
      () =>
        readCount(
          csv(
            [],
            header.filter((x) => x !== key),
          ),
        ),
      /header/,
    );
  assert.throws(() => readCount(csv([], header.slice(0, 20).concat("Daily_Demand_kg"))), /header/);
});

test("v2 requires every ingredient at the correct stop exactly once", () => {
  assert.throws(() => readCount(csv([], header, [0, 1])), /Missing Tomato sauce/);
  assert.throws(() => readCount(csv([], header, [0, 1, 2, 0])), /Duplicate/);
  for (const edit of [
    { Where: "" },
    { Where: "Walk-in cooler / Shelf B" },
    { Where: "Prep station / Counter" },
    { Counted_kg: "" },
    { Counted_kg: "3" },
    { SYS_kg: "" },
    { System_Units: "1" },
    { Variance_kg: "8" },
    { Status: "MATCH" },
    { Status: "PENDING" },
    { Status: "SKIPPED" },
  ])
    assert.throws(() => readCount(csv([edit])), JSON.stringify(edit));
});

test("v2 rejects negative, excessive or malformed demand", () => {
  for (const demand of ["-1", "1.234", "1e1", "NaN", "1,20", "999.01", "Infinity"])
    assert.throws(() => readCount(csv([{ Daily_Demand_kg: demand }])), /demand/);
});

test("legacy detail rows still work, and ambiguous totals warn about double counting", () => {
  const detail = readCount(csv([], header.slice(0, 20)));
  assert.equal(detail.values[0].stock, 4);
  assert.equal(detail.warning, undefined);
  for (const text of [
    "Product,OnHand_Conv,Unit\nFlour,100,kg\nTomato sauce,9,kg\nMozzarella,4,kg",
    "Ingredient,Total_kg\nMozzarella,4\nTomato sauce,9\nFlour,100",
  ])
    assert.match(readCount(text).warning, /receipt history/);
});

test("daily rates travel with each verified count, including an explicit zero", () => {
  const { defaults, project } = require("../src/forecast.js");
  const { values } = readCount(csv());
  const plan = defaults();
  for (const omit of [false, true]) {
    const noDemand = project(1, 0, plan, omit, values[1].demand);
    assert.equal(noDemand.total, 0);
    assert.equal(noDemand.first, null);
    assert.ok(noDemand.rows.every((r) => r.need === 0));
    const cheese = project(0, values[0].stock, plan, omit, values[0].demand);
    assert.equal(cheese.rows[0].gap, 2.25);
    assert.equal(project(2, 0, plan, omit, values[2].demand).rows[0].need, 3);
  }
  plan.rush = 30;
  assert.equal(project(0, 4, plan, false, 6.25).rows[0].need, 7.5);
  assert.equal(project(1, 0, plan, true, 0).rows[0].need, 0);
  for (const rate of [-1, Infinity, NaN]) assert.throws(() => project(1, 0, plan, true, rate), /demand/);
});
