"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { defaults, project } = require("../src/forecast.js");
const { rows, render } = require("../src/stress.js");

test("Whole case suggestions protect Friday, then the model checks the next six days again", () => {
  const p = defaults();
  const [normal, rush, late, both] = rows(0, 4, p, 6);
  assert.equal(normal.before.first, 19);
  assert.equal(normal.packs, 1);
  assert.equal(normal.after.week, 0);
  assert.equal(rush.before.friday, 3.2);
  assert.equal(rush.add, 4);
  assert.equal(rush.after.week, 0);
  assert.equal(late.before.week, 4);
  assert.equal(late.after.week, 2);
  assert.equal(late.after.first, 35);
  assert.equal(both.before.week, 5.2);
  assert.equal(both.after.friday, 0);
  assert.equal(both.after.week, 1.2);
  assert.equal(both.after.first, 36.2);
  assert.equal(project(0, 4, both.draft, false, 6).total, both.after.week);
  assert.deepEqual(p, defaults());
  assert.equal(render(0, 4, p, 6).match(/data-stress="/g).length, 4);
});

test("ETA changes start at the edited time. Top-ups preserve the original pickup and other ingredients", () => {
  const p = defaults();
  p.rush = 50;
  Object.assign(p.changes[0], { at: 34, extra: 1.5, kg: 5 });
  p.changes[1].extra = 2;
  const saved = JSON.stringify(p);
  const both = rows(0, 4, p, 6)[3];
  assert.equal(both.draft.rush, 30);
  assert.equal(both.draft.changes[0].at, 40);
  assert.equal(both.draft.changes[0].extra, 3.5);
  assert.deepEqual(both.draft.changes.slice(1), p.changes.slice(1));
  assert.equal(both.draft.changes[0].kg, 5);
  assert.equal(JSON.stringify(p), saved);
});

test("Zero demand never triggers a pickup. Lunch stays missed even when dinner is covered", () => {
  assert.ok(rows(1, 0, defaults(), 0).every((r) => !r.add && !r.after.week));
  const flour = rows(1, 0, defaults(), 25)[0];
  assert.equal(flour.add, 25);
  assert.ok(flour.after.lunch > 8 && flour.after.lunch < 9);
  assert.equal(flour.after.dinner, 0);
  assert.equal(flour.after.first, 11);
  assert.match(render(1, 0, defaults(), 25), /too late for lunch/);
  assert.equal(rows(2, 2.75, defaults(), 3)[0].add, 3);
});

test("Only timed, open loads can be delayed", () => {
  for (const state of ["partial", "received", "held", "scheduled"]) {
    const p = defaults();
    Object.assign(p.changes[0], { state, kg: state === "scheduled" ? 0 : 6 });
    const both = rows(0, 4, p, 6)[3];
    assert.ok(both.unavailable);
    assert.equal(both.draft.changes[0].at, 32);
    assert.doesNotMatch(render(0, 4, p, 6), /data-stress="[23]"/);
  }
});

test("A transfer covers service once, and drafts keep independent demand schedules", () => {
  const p = defaults();
  p.changes[0].transfer = 2;
  const [normal, rush] = rows(0, 4, p, 6);
  assert.equal(normal.before.friday, 0);
  assert.equal(normal.packs, 0);
  assert.equal(rush.before.friday, 1.2);
  assert.equal(rush.packs, 1);
  p.changes[0].demand[0] = 9;
  const [busy] = rows(0, 4, p, 6);
  assert.equal(busy.before.friday, 3);
  assert.equal(busy.add, 4);
  busy.draft.changes[0].demand[0] = 0;
  assert.equal(p.changes[0].demand[0], 9);
  assert.equal(normal.draft.changes[0].demand[0], undefined);
});
