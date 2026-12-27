const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Audit = require("../../count/src/count.js");
const { parse } = require("../src/import.js");

const fixture = (file) => fs.readFileSync(path.resolve(__dirname, "../..", file), "utf8");
const opening = fixture("count/examples/opening-assisted.csv");
const [header, ...stops] = opening.trim().split(/\r?\n/);
const id = "LS-SAMPLE-Assisted";
const count = (rows) => [header, ...rows].join("\n");
function exclude(raw, reason) {
  const { audits, excluded } = parse(raw);
  assert.equal(audits.length, 0);
  assert.equal(excluded.length, 1);
  assert.match(excluded[0].reason, reason);
}

test("one complete count maps to the three stops in shelf order, preserving its ID and date", () => {
  const raw = "\uFEFF" + count([...stops].reverse()) + "\n\n";
  assert.deepEqual(parse(raw), {
    audits: [
      {
        id,
        date: "2026-12-18",
        rows: [
          { ingredient: "Mozzarella", where: Audit.where(0), book: 12, actual: 4 },
          { ingredient: "Flour", where: Audit.where(1), book: 100, actual: 100 },
          { ingredient: "Tomato sauce", where: Audit.where(2), book: 0, actual: 9 },
        ],
      },
    ],
    excluded: [],
  });
});

test("Case 01 direct kilograms, checked zeros and multiline notes round-trip without importing notes", () => {
  const a = Audit.create();
  for (const [i, qty] of ["0", "90.23", "0"].entries())
    Audit.save(a, i, qty, "kg", 'staff, "quoted"\r\nnext line');
  const result = parse(Audit.exportCount(a));
  assert.equal(result.audits[0].id, a.id);
  assert.deepEqual(
    result.audits[0].rows.map((r) => r.actual),
    [0, 90.23, 0],
  );
  assert.doesNotMatch(JSON.stringify(result), /staff|quoted|visitor/i);
  assert.equal(parse(fixture("forecast/examples/opening-count-v2.csv")).audits[0].rows[1].actual, 90.23);
});

test("interleaved IDs stay separate and one bad audit cannot discard its valid neighbors", () => {
  const raw = count(
    stops.flatMap((s, i) => [
      s,
      s.replace(id, "LS-other").replace("2026-12-18", "2026-12-19"),
      s.replace(id, "LS-mismatch").replace("2026-12-18", i ? "2026-12-18" : "2026-12-20"),
    ]),
  );
  const { audits, excluded } = parse(raw);
  assert.deepEqual(
    audits.map((a) => a.id),
    [id, "LS-other"],
  );
  assert.equal(excluded[0].id, "LS-mismatch");
  assert.match(excluded[0].reason, /date/i);
});

test("area walks, reviews, incomplete walks and blind counts have distinct exclusion reasons", () => {
  const a = Audit.create("Assisted", [0]);
  Audit.save(a, 0, "1", "kg", "");
  exclude(Audit.exportCount(a, false), /full|area/i);
  exclude(Audit.exportCount(Audit.create(), false), /finish|incomplete|complete/i);
  exclude(opening.replaceAll('"OPENING"', '"REVIEW"'), /review|opening/i);
  exclude(fixture("count/examples/opening-blind.csv"), /blind/i);
  exclude(opening.replace('"COMPLETE"', '"IN_PROGRESS"'), /complete|finish/i);
  exclude(opening.replace('"3","3","2"', '"3","2","2"'), /three|3/i);
});

test("the same ID must describe one date and session, each shelf once, before receiving", () => {
  exclude(count(stops.slice(0, 2)), /three|3|missing/i);
  exclude(count([stops[0], stops[0], stops[2]]), /duplicate|repeated/i);
  exclude(count([...stops, ...stops]), /duplicate|repeated/i);
  exclude(opening.replace("Dry storage", "Walk-in cooler"), /location|shelf/i);
  exclude(opening.replace("Flour", "Cream"), /ingredient|unknown/i);
  exclude(opening.replace("Station", "Dock"), /station|receipt|delivery/i);
  exclude(opening.replace('A","","Mozzarella', 'A","inbound","Mozzarella'), /station|receipt|delivery/i);
  exclude(opening.replace("Demo visitor", "another visitor"), /session/i);
  exclude(opening.replaceAll("2026-12-18", "2026-02-29"), /date/i);
  exclude(opening.replaceAll(id, ""), /id/i);
  exclude(opening.replaceAll(id, "=not-an-id"), /id/i);
  exclude(opening.replace('"3","3","2","6"', '"3","3","1","6"'), /version/i);
});

test("books can change and direct kg fields drive comparison, never a stale variance label", () => {
  const raw = opening.replace('"6","12","2","4"', '"5","10","2","4"').replace("DISCREPANCY", "MATCH");
  assert.equal(parse(raw).audits[0].rows[0].book, 10);
  exclude(opening.replace('"6","12"', '"6","13"'), /unit|container/i);
  exclude(opening.replace('"2","4"', '"2","3"'), /unit|container/i);
  for (const value of ["", " ", "-1", "1e1", "1,000", "1.234", "Infinity", "100001"]) {
    exclude(opening.replace('"6","12"', '"","' + value + '"'), /kg|balance/i);
    exclude(opening.replace('"2","4"', '"","' + value + '"'), /kg|count/i);
  }
});

test("malformed or unbounded input fails before any data is admitted", () => {
  for (const raw of [
    null,
    "",
    header,
    opening + '"',
    opening.replace('"Mode"', '"Date"'),
    opening.replace('"Mode"', '"Other"'),
    opening.replace('"Mode"', '""'),
    opening + ",extra",
    opening.replace("Flour", 'F"lour'),
    opening.replace('"Flour"', '"Flour"x'),
    opening + "\0",
    opening + "x".repeat(2100000),
  ])
    assert.throws(() => parse(raw));
});
