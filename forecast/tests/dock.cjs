"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { readCount, sample } = require("../src/forecast.js");
const { read } = require("../src/dock.js");
const example = (name) => fs.readFileSync(path.resolve(__dirname, "../examples", name + ".csv"), "utf8");
const opening = readCount(example("opening-count-v2"));
const delivery = example("delivery-v2");
const row = (status, kg) =>
  delivery.replace('"Received"', '"' + status + '"').replace('"6"', '"' + kg + '"');

test("a short receipt keeps the original order, audit and opening stock intact on repeat imports", () => {
  const before = JSON.stringify(opening);
  const expected = {
    id: "DEMO-01",
    status: "Received",
    kg: 6,
    expected: 8,
    auditId: "LS-Friday-01",
    at: 32,
    final: true,
  };
  assert.deepEqual(read(delivery, opening), expected);
  const shuffled = delivery
    .trim()
    .split(/\r?\n/)
    .map((s) => s.split(",").reverse().join(","))
    .join("\r\n");
  assert.deepEqual(read("\uFEFF" + shuffled, opening), expected);
  assert.equal(JSON.stringify(opening), before);
});

test("a truck at any stage before receipt contributes no confirmed stock", () => {
  for (const status of ["In transit", "At the door", "Unloading"]) {
    const result = read(row(status, 0), opening);
    assert.equal(result.status, status);
    assert.equal(result.final, false);
    assert.equal(result.kg, 0);
    assert.throws(() => read(row(status, 6), opening), /add stock/);
  }
});

test("a shipment matches both the audit and the original order, even after the count is edited", () => {
  for (const data of [null, sample(), readCount(example("opening-count"))])
    assert.throws(() => read(delivery, data), /full v2/);
  for (const [key, value] of [
    ["LS-Friday-01", "LS-Friday-02"],
    ['"4"', '"5"'],
    ["Mozzarella", "Flour"],
    ["DEMO-01", "DEMO-02"],
    ["Saturday 8 AM", "Friday 8 AM"],
    ['"8"', '"7"'],
    ["Received", "Approved"],
  ])
    assert.throws(() => read(delivery.replace(key, value), opening), key);
});

test("receipt weights must come from a valid case count", () => {
  for (const kg of ["", "-4", "0", "0.01", "6.123", "8e0", "NaN", "1998.02"])
    assert.throws(() => read(row("Received", kg), opening), kg);
  for (const kg of [0.02, 6.12, 8, 9.5, 1998]) assert.equal(read(row("Received", kg), opening).kg, kg);
});

test("ambiguous, duplicate and malformed delivery records fail closed", () => {
  for (const bad of [
    "",
    delivery.trim() + "\n" + delivery.trim().split("\n")[1],
    delivery.replace("Received_kg", "Expected_kg"),
    delivery.replace(',"Status"', ""),
    delivery.trim() + ',"extra"',
    delivery.trim().slice(0, -1),
    example("opening-count-v2"),
  ])
    assert.throws(() => read(bad, opening));
});
