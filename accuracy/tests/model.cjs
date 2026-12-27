"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const M = require("../src/model.js");
const { splitCSV } = require("../../forecast/src/forecast.js");

const read = (file) => fs.readFileSync(path.resolve(__dirname, file), "utf8");
const opening = read("../../count/examples/opening-assisted.csv");
const blind = read("../../count/examples/opening-blind.csv");
const friday = "2026-12-18";
const fridays = ["2026-11-27", "2026-12-04", "2026-12-11", friday];
const currentID = "LS-SAMPLE-Assisted";
const sample = () => M.resolve(M.prepare([M.exampleCSV()]));

function exportRows(text) {
  const [header, ...rows] = splitCSV(text);
  assert.equal(new Set(header).size, header.length);
  return rows.map((row) => {
    assert.equal(row.length, header.length);
    return Object.fromEntries(header.map((k, i) => [k, row[i]]));
  });
}

test("the downloadable history has 22 eligible openings, ending with the Case 01 sample", () => {
  const history = read("../examples/opening-history.csv");
  assert.equal(history.trimEnd().replaceAll("\r\n", "\n"), M.exampleCSV().replaceAll("\r\n", "\n"));
  const { days, excluded, duplicates, otherVersions } = M.resolve(M.prepare([history]));
  assert.equal(days.length, 22);
  assert.equal(new Set(days.map((d) => d.date)).size, 22);
  assert.equal(days[0].date, fridays[0]);
  assert.deepEqual(days.at(-1), M.resolve(M.prepare([opening])).days[0]);
  assert.deepEqual(
    excluded.map((e) => e.id),
    ["LS-AREA-1202", "LS-BLIND-1214"],
  );
  assert.equal(duplicates, 0);
  assert.equal(otherVersions, 0);
  assert.deepEqual(
    days[0].rows.map((r) => r.ingredient),
    M.names,
  );
  assert.deepEqual(
    days[0].rows.map((r) => r.where),
    M.place,
  );
});

test("a duplicate export counts once even if reordered, but conflicting quantities or dates block import", () => {
  const [head, ...rows] = splitCSV(opening);
  const staged = M.prepare([opening, M.csv([head, ...rows.slice().reverse()]), opening]);
  assert.equal(staged.duplicates, 2);
  assert.equal(M.resolve(staged).days.length, 1);
  assert.equal(M.resolve(staged).otherVersions, 0);
  const changed = opening.replace('"2","4","-4","-8"', '"3","6","-3","-6"');
  assert.notEqual(changed, opening);
  for (const conflict of [changed, opening.replaceAll(friday, "2026-12-17")])
    assert.throws(() => M.prepare([opening, conflict]), /conflict.*LS-SAMPLE-Assisted/i);
});

test("one explicit choice per disputed day, in calendar order, without changing the staged candidates", () => {
  const rev = opening.replaceAll(currentID, "LS-new").replace('"2","4","-4","-8"', '"3","6","-3","-6"');
  const earlier = "2026-12-15";
  const backdate = (csv) => csv.replaceAll(friday, earlier).replaceAll("LS-", "LS-old-");
  const staged = M.prepare([rev, opening, backdate(opening), backdate(rev), blind, rev]);
  assert.deepEqual(
    staged.groups.map(([date]) => date),
    [earlier, friday],
  );
  assert.throws(() => M.resolve(staged), /2026-12-15/);
  assert.throws(
    () => M.resolve(staged, { [earlier]: "LS-old-new", [friday]: "LS-unknown" }),
    /2026-12-18/,
  );
  const result = M.resolve(staged, { [earlier]: "LS-old-new", [friday]: currentID });
  assert.deepEqual(
    result.days.map((d) => d.rows[0].actual),
    [6, 4],
  );
  assert.equal(result.otherVersions, 2);
  assert.equal(result.duplicates, 1);
  assert.equal(result.excluded.length, 1);
  assert.equal(
    M.resolve(staged, { [earlier]: "LS-old-new", [friday]: "LS-new" }).days[1].rows[0].actual,
    6,
  );
  assert.equal(result.days[1].rows[0].actual, 4);
});

test("an entirely excluded upload supplies no history or artificial zero day", () => {
  const result = M.resolve(M.prepare([blind]));
  assert.deepEqual(result.days, []);
  assert.equal(result.excluded.length, 1);
  assert.equal(M.score([]).pct, null);
  assert.throws(() => M.inspect(result.days, 0));
});

test("Friday's +1 kg net hides 17 kg gross and one exact match, with 104 / 121 kg shared", () => {
  const { days } = sample();
  const review = M.inspect(days, 21);
  assert.deepEqual(review.stats, {
    book: 112,
    actual: 113,
    net: 1,
    gross: 17,
    shared: 104,
    base: 121,
    matches: 1,
    total: 3,
    pct: 10400 / 121,
  });
  assert.equal(review.before.pct, 100);
  assert.equal(review.repeats, 1);
  assert.deepEqual(
    review.rows.map((r) => [r.type, r.delta, r.repeat]),
    [
      ["Quantity", -8, true],
      ["Match", 0, false],
      ["Off book", 9, false],
    ],
  );
  assert.equal(M.inspect(days, 3, 2).rows[0].type, "Missing");
  assert.equal(M.inspect(days, 12, 2).rows[0].type, "Quantity");
});

test("zero counts are observations, while all-empty balances have no kg denominator", () => {
  const pair = (book, actual) => ({ book, actual });
  const empty = pair(0, 0);
  assert.equal(M.kind(empty), "Match");
  assert.equal(M.score([empty]).matches, 1);
  assert.equal(M.score([empty]).pct, null);
  assert.equal(M.score([pair(5, 0), pair(0, 5)]).net, 0);
  assert.equal(M.score([pair(5, 0), pair(0, 5)]).pct, 0);
  assert.equal(M.score([pair(5, 5), empty]).pct, 100);
  assert.equal(M.kind(pair(0, 5)), "Off book");
  assert.equal(M.kind(pair(5, 0)), "Missing");
  assert.equal(M.kind(pair(5, 7)), "Quantity");
});

test("hundredth-kg arithmetic preserves differences and identical scores under a book/count swap", () => {
  const rows = [
    { book: 0.3, actual: 0.29 },
    { book: 0.1, actual: 0.11 },
    { book: 5.05, actual: 5.05 },
  ];
  const result = M.score(rows);
  assert.deepEqual(result, {
    book: 5.45,
    actual: 5.45,
    net: 0,
    gross: 0.02,
    base: 5.46,
    shared: 5.44,
    matches: 1,
    total: 3,
    pct: 54400 / 546,
  });
  assert.deepEqual(M.score(rows.map((r) => ({ book: r.actual, actual: r.book }))), result);
  assert.deepEqual(
    M.inspect([{ rows }], 0).rows.map((r) => r.delta),
    [-0.01, 0.01, 0],
  );
});

test("each stop uses only its own current and prior balances", () => {
  const { days } = sample();
  for (const [i, pct] of [100 / 3, 100, 0].entries()) {
    const review = M.inspect(days, 21, i);
    assert.equal(review.id, currentID);
    assert.equal(review.rows.length, 1);
    assert.equal(review.rows[0].i, i);
    assert.equal(review.stats.total, 1);
    assert.equal(review.stats.pct, pct);
    assert.equal(review.before.total, 1);
    assert.equal(review.before.pct, 100);
    assert.equal(review.repeats, i === 0 ? 1 : 0);
    assert.equal(M.trend(days, 21, i, 1)[0].pct, pct);
  }
  assert.equal(M.inspect(days, 0).before, null);
  for (const stop of [3, -2, 0.1, "0"]) assert.throws(() => M.inspect(days, 0, stop));
  for (const ix of [-1, 22]) assert.throws(() => M.inspect(days, ix));
});

test("trend ends on the selected date and keeps full-history indices, even when the window starts later", () => {
  const { days } = sample();
  assert.deepEqual(
    M.trend(days, 14, 0, 3).map((d) => [d.ix, d.date, d.pct]),
    [
      [12, "2026-12-09", 100],
      [13, "2026-12-10", 100],
      [14, "2026-12-11", 50],
    ],
  );
  assert.equal(M.trend(days, 0).length, 1);
  assert.equal(M.trend(days, 21).length, 22);
  assert.equal(
    M.trend(days, 14, 0, 7).some((d) => d.date === fridays[1]),
    false,
  );
  assert.deepEqual(M.inspect(days, 14, 0).rows[0].earlier, fridays.slice(0, 2));
  assert.deepEqual(M.inspect(days, 21, 0).rows[0].earlier, fridays.slice(0, 3));
  assert.equal(M.inspect(days, 0, 0).repeats, 0);
});

test("repeat history requires the same ingredient, location and finding class; matches never repeat", () => {
  const { days } = sample();
  days[0].rows[0].where = "A different shelf";
  days[7].rows[0].ingredient = "A different ingredient";
  days[14].rows[0].actual = 0;
  assert.deepEqual(M.inspect(days, 21, 0).rows[0].earlier, []);
  assert.deepEqual(M.inspect(days, 21, 1).rows[0].earlier, []);
  days[14].rows[0].actual = 14;
  assert.deepEqual(M.inspect(days, 21, 0).rows[0].earlier, [fridays[2]]);
});

test("ticket timing explains only 6 of Friday's 8 missing kg, without rewriting source balances", () => {
  const history = sample();
  const original = JSON.stringify(history);
  const trace = M.trace(history);
  assert.deepEqual(
    trace.map((t) => t.date),
    fridays,
  );
  assert.ok(trace.every((t) => t.moved < "08:00" && t.posted > "08:00"));
  assert.deepEqual(
    trace.map((t) => t.delta),
    [-2, -4, -6, -8],
  );
  assert.deepEqual(
    trace.map((t) => t.kg),
    [2, 4, 6, 6],
  );
  assert.deepEqual(
    trace.map((t) => t.expected),
    [10, 8, 6, 6],
  );
  assert.deepEqual(
    trace.map((t) => t.residual),
    [0, 0, 0, -2],
  );
  assert.equal(JSON.stringify(history), original);
});

test("detail export respects scope and cutoff, includes audit IDs and prior dates, and preserves signs", () => {
  const { days } = sample();
  const kitchen = exportRows(M.detailCSV(days, 21));
  assert.equal(kitchen.length, 22 * 3);
  assert.deepEqual(
    kitchen.slice(-3).map((r) => r.Delta_kg),
    ["-8", "0", "9"],
  );
  assert.deepEqual(
    kitchen.slice(-3).map((r) => r.Absolute_kg),
    ["8", "0", "9"],
  );
  assert.ok(
    kitchen
      .slice(-3)
      .every(
        (r) =>
          r.Audit_ID === currentID &&
          r.Scope === "Kitchen" &&
          r.Scope_agreement_pct === "85.9504" &&
          r.Scope_matched === "1" &&
          r.Scope_stops === "3",
      ),
  );
  const cheese = exportRows(M.detailCSV(days, 14, 0));
  assert.equal(cheese.length, 15);
  assert.ok(
    cheese.every(
      (r) =>
        r.Scope === r.Ingredient &&
        r.Ingredient === "Mozzarella" &&
        r.Where === M.place[0] &&
        r.Date <= fridays[2],
    ),
  );
  assert.equal(cheese.at(-1).Scope_agreement_pct, "50.0000");
  assert.equal(cheese.at(-1).Repeat, "Yes");
  assert.equal(cheese.at(-1).Prior_dates_same_type, "2026-11-27 | 2026-12-04");
  assert.equal(cheese[0].Repeat, "No");
  assert.equal(cheese[0].Prior_dates_same_type, "");
  days[0].rows[2].book = days[0].rows[2].actual = 0;
  assert.equal(exportRows(M.detailCSV(days, 0, 2))[0].Scope_agreement_pct, "");
});

test("CSV quotes embedded delimiters and quotes, writes null as an empty cell, and keeps zero", () => {
  const rows = [
    ["A, B", 'the "walk"', "a\r\nb", "", "0"],
    ["x", "y", "z", "", "0"],
  ];
  assert.deepEqual(splitCSV(M.csv([rows[0], ["x", "y", "z", null, 0]])), rows);
});
