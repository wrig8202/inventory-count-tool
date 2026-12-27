"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (p) => fs.readFileSync(path.resolve(__dirname, p), "utf8");
const R = require("../../receiving/src/model.js");
const { parse } = require("../src/log.js");
const sample = read("../../count/examples/opening-assisted.csv");
const blind = read("../../count/examples/opening-blind.csv");
const custom = read("../../forecast/examples/opening-count-v2.csv");

// Capture real exports at each action, including mid-shift snapshots.
function shift(first = 1, delay = 0, at = 99, input = sample) {
  let state = R.step(R.create(input), "delay", delay);
  const logs = [];
  let n = 0;
  function step(action, value) {
    state = R.step(state, action, value);
    logs.push({ state, raw: R.log(state) });
  }
  while (state.stage !== "done") {
    if ((!state.verified && n++ === at) || state.stage === "hold") step("verify", "R-08");
    else if (state.stage === "plan") step("choose", first);
    else if (state.stage === "wait") step("arrive");
    else if (state.stage === "ready") step("start");
    else if (state.stage === "unload") step("finish");
    else if (state.stage === "check") step("confirm", state.queue[0] === 0 ? 3 : 4);
    else throw Error("Unrecognized receiving stage");
  }
  return logs;
}
const complete = shift().at(-1);
const partial = shift(0).find(({ state }) => state.posted.length === 1);

test("Case 04 dairy receipt identifies the true gate scan and retains the gap at posting", () => {
  assert.deepEqual(parse(complete.raw), {
    auditId: "LS-SAMPLE-Assisted", gate: 705, posted: 750, ordered: 8, received: 6, missed: 18,
  });
  assert.deepEqual(parse(partial.raw), {
    auditId: "LS-SAMPLE-Assisted", gate: 705, posted: 720, ordered: 8, received: 6, missed: 0,
  });
  const early = shift(0, 0, 1, custom).at(-1);
  const actual = parse(early.raw);
  assert.equal(actual.auditId, early.state.count.auditId);
  assert.equal(actual.missed, R.kitchen(early.state, early.state.posted.slice(0,1), 720)
    .reduce((sum, item) => sum + item.missed, 0));
});

test("all delays, both first choices, correction timing and partial logs through confirmation", () => {
  for (const first of [0, 1])
    for (const delay of [0, 15, 30, 45, 60])
      for (let correction = 0; correction <= 8; correction++) {
        const logs = shift(first, delay, correction, [sample, blind, custom][correction % 3]);
        let outcome;
        for (const { raw, state } of logs) {
          const dairy = state.posted.find((p) => p.i === 0);
          if (!dairy) {
            assert.throws(() => parse(raw));
            continue;
          }
          outcome ??= {
            auditId: state.count.auditId, gate: 705 + delay, posted: dairy.end, ordered: 8, received: 6,
            missed: R.kitchen(state).reduce((sum, item) => sum + item.missed, 0),
          };
          assert.deepEqual(parse(raw), outcome);
        }
      }
});

test("ambiguous sessions, edits, incomplete rows and conflicts stay out of the scorecard", () => {
  const original = complete.raw;
  const lines = original.split("\r\n");
  const edit = (row, column, value) => {
    const modified = lines.slice();
    const cells = modified[row].split(",");
    cells[column] = '"' + value + '"';
    modified[row] = cells.join(",");
    return modified.join("\r\n");
  };
  for (const bad of [
    "", null, sample, R.delivery(complete.state), "X".repeat(17000),
    original + "\r\n" + partial.raw, original + "\r\n" + lines.at(-1),
    lines.filter((r) => !r.includes("Unload started")).join("\r\n"),
    original.replace('"Dairy_ETA"', '"Saturday_time"'), original.replace('"Gate scan"', '"Gate scan'),
    original.replace('"DEMO-01"', '"DEMO-02"'), original.replace('"D-07"', '"D-99"'),
    original.replace('"6","-2"', '"8","0"'), original.replace('"-2"', '"2"'),
    original.replace('"Mozzarella"', '"Flour"'), original.replaceAll('"11:45 AM"', '"12:75 PM"'),
    original.replaceAll('"LS-SAMPLE-Assisted"', '"=formula"'),
    edit(3,0,"different"), edit(3,9,"12:00 PM"), edit(4,10,"999"), edit(7,10,"0"),
    edit(3,7,"6"), edit(4,1,"11:31 AM"), edit(2,4,"PO-301"),
    edit(5,1,"11:50 AM"), edit(8,10,""), edit(10,10,"-1"),
  ]) assert.throws(() => parse(bad));
});

test("a browser script can import quoted and unquoted shift logs with BOM or LF endings", () => {
  const parseInPage = vm.runInNewContext(read("../src/log.js") + "\nSupplierLog.parse");
  for (const text of [complete.raw, "\uFEFF" + complete.raw.replaceAll("\r\n", "\n") + "\n", complete.raw.replaceAll('"', "")])
    assert.deepEqual({ ...parseInPage(text) }, parse(complete.raw));
});
