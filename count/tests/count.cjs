"use strict";

// Run with node --test tests/count.cjs. No browser or third-party packages needed.
const test = require("node:test");
const assert = require("node:assert/strict");
const audit = require("../src/count.js");

function full(mode = "Assisted", amounts = ["2", "4", "3"]) {
  const session = audit.create(mode);
  amounts.forEach((raw, i) => audit.save(session, i, raw, "containers", ""));
  return session;
}

// Independent reader for the fully quoted export, including multiline notes.
function records(text) {
  const rows = [];
  let values = [];
  const cell = /"((?:[^"]|"")*)"(,|\r\n|$)/y;
  while (cell.lastIndex < text.length) {
    const match = cell.exec(text);
    assert.ok(match, "Every CSV cell must be quoted");
    values.push(match[1].replaceAll('""', '"'));
    if (match[2] !== ",") {
      rows.push(values);
      values = [];
    }
  }
  const headers = rows.shift();
  assert.equal(headers.length, new Set(headers).size);
  return rows.map((row) => {
    assert.equal(row.length, headers.length);
    return Object.fromEntries(headers.map((key, i) => [key, row[i]]));
  });
}

test("A fresh walk distinguishes an unvisited stop from a verified zero", () => {
  const a = audit.create();
  assert.equal(audit.check(a), a);
  assert.equal(audit.done(a), 0);
  assert.equal(audit.row(a, 0).kg, null);
  assert.equal(audit.row(a, 0).diff, null);
  assert.equal(audit.row(a, 0).status, "PENDING");
  assert.equal(audit.movement(a).stock, null);
  assert.deepEqual(audit.health(a), []);
  assert.throws(() => audit.exportCount(a));
  const missing = audit.save(a, 0, "0", "containers", "");
  assert.equal(missing.status, "MISSING");
  assert.equal(missing.kg, 0);
  assert.equal(missing.diff, -12);
  assert.equal(audit.done(a), 1);
  assert.equal(audit.save(a, 2, "0", "kg", "").status, "MATCH");
  assert.equal(audit.next(a, 2), 1, "Wrap back to the skipped stop");
  assert.throws(() => audit.exportCount(a));
});

test("The sample reconciles each kitchen location and exports one opening record per stop", () => {
  const a = full();
  assert.ok(audit.ready(a));
  assert.equal(audit.next(a, 2), undefined);
  const rows = records(audit.exportCount(a));
  assert.deepEqual(
    rows.map((r) => [r.Ingredient, r.Where, r.SYS_kg, r.Counted_kg, r.Variance_kg, r.Status]),
    [
      ["Mozzarella", "Walk-in cooler / Shelf A", "12", "4", "-8", "DISCREPANCY"],
      ["Flour", "Dry storage / Shelf B", "100", "100", "0", "MATCH"],
      ["Tomato sauce", "Prep station / Counter", "0", "9", "9", "ADDED"],
    ],
  );
  for (const r of rows) {
    assert.equal(r.Audit_ID, a.id);
    assert.equal(r.Mode, "Assisted");
    assert.equal(r.Audit_Scope, "FULL");
    assert.equal(r.Audit_Status, "COMPLETE");
    assert.equal(r.Snapshot_Type, "OPENING");
    assert.equal(r.Stops_Expected, "3");
    assert.equal(r.Stops_Checked, "3");
    assert.equal(r.Schema_Version, "2");
    assert.equal(r.BOL, "");
  }
  assert.deepEqual(
    rows.map((r) => r.Daily_Demand_kg),
    ["6", "25", "3"],
  );
  const [first] = audit.health(a);
  assert.equal(first.i, 0);
  assert.equal(first.dos, 4 / 6);
  assert.equal(first.gap, 2);
});

test("An area check can finish without unlocking whole-kitchen planning or receiving", () => {
  const a = audit.create("Assisted", [0, 2]);
  assert.throws(() => audit.save(a, 1, "4", "containers", ""));
  audit.save(a, 0, "2", "containers", "");
  assert.equal(audit.next(a, 0), 2);
  const pending = records(audit.exportCount(a, false));
  assert.equal(pending.length, 2);
  assert.equal(pending[1].Status, "PENDING");
  assert.equal(pending[1].Counted_kg, "");
  assert.equal(pending[0].Audit_Status, "IN_PROGRESS");
  audit.save(a, 2, "3", "containers", "");
  assert.ok(audit.complete(a));
  assert.equal(audit.ready(a), false);
  assert.deepEqual(audit.health(a), []);
  assert.equal(audit.setDock(a, 1), false);
  assert.throws(() => audit.exportCount(a));
  const review = records(audit.exportCount(a, false));
  assert.ok(review.every((r) => r.Snapshot_Type === "REVIEW" && r.Audit_Scope === "AREA"));
  assert.ok(review.every((r) => r.Audit_Status === "COMPLETE" && r.Stops_Checked === "2"));
});

test("Blind counts never manufacture system quantities or variance", () => {
  const a = full("Blind", ["0", "4", "3"]);
  assert.ok(audit.ready(a));
  const rows = records(audit.exportCount(a));
  assert.deepEqual(
    rows.map((r) => r.Status),
    ["EMPTY", "COUNTED", "COUNTED"],
  );
  for (const [i, r] of rows.entries()) {
    assert.equal(r.Mode, "Blind");
    assert.equal(audit.row(a, i).within, null);
    for (const key of ["System_Units", "SYS_kg", "Variance_Units", "Variance_kg"]) {
      assert.equal(r[key], "");
    }
  }
  assert.equal(audit.health(a)[0].gap, 6);
});

test("Prevent invalid saves and preserve the previous observation on error", () => {
  const a = full();
  const original = structuredClone(a);
  for (const raw of ["", " ", "-1", "+2", "1.234", "999.01", "1e2", "1,25", "NaN", null, Infinity]) {
    assert.equal(audit.parseQty(raw), null);
    assert.throws(() => audit.save(a, 0, raw, "containers", ""));
  }
  assert.throws(() => audit.save(a, 0, "1", "liters", ""));
  assert.deepEqual(a, original);
  assert.equal(audit.parseQty(" 999 "), 999);
  assert.equal(audit.parseQty(".25"), 0.25);
});

test("Saving twice is idempotent, edits replace one record, and direct kg stay exact", () => {
  const a = full();
  const first = structuredClone(a.data[0]);
  audit.save(a, 0, "2.00", "containers", "   ");
  assert.deepEqual(a.data[0], first);
  const revised = audit.save(a, 0, "1.25", "containers", " Recounted ");
  assert.equal(revised.kg, 2.5);
  assert.equal(revised.diff, -9.5);
  assert.equal(revised.r.rev, first.rev + 1);
  assert.equal(revised.r.note, "Recounted");
  audit.save(a, 2, "1", "kg", "");
  const exportRows = records(audit.exportCount(a));
  assert.equal(exportRows.length, 3);
  assert.equal(exportRows[0].Counted_kg, "2.5");
  assert.equal(exportRows[2].Counted_kg, "1");
  assert.equal(exportRows[2].Counted_Units, "", "One third of a tub cannot be rounded to 0.33");
  assert.equal(exportRows[2].Variance_Units, "");
});

test("Tolerance and shelf capacity are independent of the exact discrepancy", () => {
  const a = full("Assisted", ["5.75", "6", "4.25"]);
  assert.equal(audit.row(a, 0).within, false);
  a.tolerance = 0.25;
  assert.equal(audit.row(a, 0).within, true);
  assert.equal(audit.row(a, 0).diff, -0.5);
  assert.equal(audit.row(a, 0).status, "DISCREPANCY");
  assert.equal(audit.row(a, 1).over, false);
  assert.equal(audit.row(a, 2).over, true);
});

test("Urgency follows actual stock and demand, including no-demand and coverage boundaries", () => {
  const a = full("Assisted", ["6", "0", "3"]);
  const rows = audit.health(a);
  assert.equal(rows[0].s.name, "Flour");
  assert.equal(rows[0].gap, 25);
  assert.equal(rows[0].risk, "Critical");
  a.demand[1] = 0;
  assert.equal(audit.health(a).at(-1).dos, null);
  assert.equal(audit.health(a).at(-1).risk, "No demand");
  for (const [amount, risk] of [
    ["5.99", "Critical"],
    ["6", "Expedite"],
    ["9", "Watch"],
    ["18", "Covered"],
  ]) {
    audit.save(a, 0, amount, "kg", "");
    assert.equal(audit.health(a).find((r) => r.i === 0).risk, risk);
  }
});

test("A draft survives backup, reopens the stop, and blocks the opening CSV until confirmed", () => {
  const a = full();
  a.at = 1;
  a.pending[1] = { raw: "1.", unit: "kg", note: "Double-check the bag" };
  const restored = audit.check(JSON.parse(JSON.stringify(a)));
  assert.deepEqual(restored, a);
  assert.equal(audit.done(restored), 2);
  assert.equal(audit.next(restored, 0), 1);
  assert.equal(audit.row(restored, 1).kg, null);
  assert.deepEqual(audit.health(restored), []);
  assert.throws(() => audit.exportCount(restored));
  const review = records(audit.exportCount(restored, false));
  assert.equal(review[1].Status, "PENDING");
  assert.equal(review[1].Counted_kg, "");
  assert.equal(review[1].Note, "");
  audit.save(restored, 1, "1.5", "kg", "Confirmed");
  assert.equal(restored.pending[1], null);
  assert.equal(audit.row(restored, 1).kg, 1.5);
  assert.equal(audit.ready(restored), true);
});

test("Reject inconsistent or malformed backups", () => {
  for (const corrupt of [
    (a) => (a.version = 1),
    (a) => (a.mode = "Unknown"),
    (a) => (a.id = ""),
    (a) => (a.scope = [0, 0]),
    (a) => (a.scope = [0, 1]),
    (a) => (a.at = 3),
    (a) => (a.data[0].unit = "lb"),
    (a) => (a.data[1].qty = -1),
    (a) => (a.data[2].rev = 0),
    (a) => (a.data[1].time = "yesterday"),
    (a) => (a.data[0].note = "a".repeat(161)),
    (a) => (a.pending[0] = { unit: "kg", raw: 1, note: "" }),
    (a) => (a.demand = [6, 25, null]),
    (a) => (a.tolerance = -0.25),
    (a) => (a.dock = { step: 3, qty: 0 }),
  ]) {
    const a = full();
    corrupt(a);
    assert.throws(() => audit.check(a));
    assert.throws(() => audit.exportCount(a));
  }
});

test("Protect spreadsheet notes while preserving punctuation and multiline text", () => {
  const a = full();
  for (const example of ["=2+2", "+10", "-10", "@sample"]) {
    audit.save(a, 0, "2", "containers", " \t" + example);
    assert.equal(records(audit.exportCount(a))[0].Note, "'" + example);
  }
  const note = 'Shelf "A", verified\nby the opener';
  audit.save(a, 0, "2", "containers", note);
  const rows = records(audit.exportCount(a));
  assert.equal(rows.length, 3);
  assert.equal(rows[0].Note, note);
});

test("A load stays outside until confirmed, posts only once, and reverses cleanly", () => {
  const a = full();
  const opening = audit.exportCount(a);
  const transit = { received: 0, inbound: 8, outside: 0, stock: 4 };
  assert.deepEqual(audit.movement(a), transit);
  assert.equal(audit.setDock(a, 3), false, "Do not jump straight to received");
  for (const stage of [1, 2]) {
    assert.ok(audit.setDock(a, stage));
    assert.deepEqual(audit.movement(a), { received: 0, inbound: 0, outside: 8, stock: 4 });
  }
  assert.equal(audit.setDock(a, 3, 0), false);
  assert.equal(audit.setDock(a, 3, -1), false);
  assert.ok(audit.setDock(a, 3, 2.5));
  const received = { received: 5, inbound: 0, outside: 0, stock: 9 };
  assert.deepEqual(audit.movement(a), received);
  assert.equal(audit.setDock(a, 3, 4), false);
  assert.deepEqual(audit.movement(a), received);
  assert.equal(audit.exportCount(a), opening);
  const restored = audit.check(JSON.parse(JSON.stringify(a)));
  assert.deepEqual(audit.movement(restored), received);
  assert.ok(audit.setDock(restored, 0));
  assert.deepEqual(audit.movement(restored), transit);
  assert.equal(audit.exportCount(restored), opening);
});
