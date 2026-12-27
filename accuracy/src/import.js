/* Case 03 reads the pre-delivery snapshot from Case 01. No external dependencies. */
const AccuracyImport = (() => {
  "use strict";
  const stations = [
    ["Mozzarella", "Walk-in cooler / Shelf A", 2],
    ["Flour", "Dry storage / Shelf B", 25],
    ["Tomato sauce", "Prep station / Counter", 3],
  ];
  const required = [
    "date",
    "mode",
    "location_type",
    "where",
    "bol",
    "ingredient",
    "sys_kg",
    "counted_kg",
    "audit_id",
    "audit_scope",
    "audit_status",
    "snapshot_type",
    "stops_expected",
    "stops_checked",
    "schema_version",
  ];

  // Keep quoted commas, escaped quotes and newlines inside cells. Structural
  // errors fail the file because the audit ID column may no longer be reliable.
  function split(raw) {
    if (typeof raw !== "string" || raw.includes("\0")) throw Error("Choose a UTF-8 count CSV.");
    if (raw.length > 2 * 1024 * 1024) throw Error("Choose a smaller CSV (up to 2 million characters).");
    const records = [];
    let row = [],
      cell = "",
      quoted = false,
      closed = false;
    for (let i = raw.charCodeAt(0) === 0xfeff ? 1 : 0; i <= raw.length; i++) {
      const c = i === raw.length ? "\n" : raw[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (raw[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (c === "," || c === "\n" || c === "\r") {
        row.push(cell.trim());
        if (row.length > 80) throw Error("The CSV has more than 80 columns.");
        cell = "";
        closed = false;
        if (c !== ",") {
          if (row.length > 1 || row[0]) records.push(row);
          if (records.length > 3001) throw Error("Import up to 3,000 count rows at a time.");
          if (c === "\r" && raw[i + 1] === "\n") i++;
          row = [];
        }
      } else if (c === '"' && !cell && !closed) quoted = true;
      else if (closed && (c === " " || c === "\t")) continue;
      else if (closed || c === '"') throw Error("Broken CSV quoting. Export the count again.");
      else cell += c;
      if (cell.length > 4096) throw Error("A CSV field exceeds 4,096 characters.");
    }
    if (quoted) throw Error("Unclosed CSV quote. Export the count again.");
    if (records.length < 2) throw Error("No count rows found. Choose a Case 01 opening CSV.");
    return records;
  }

  function quantity(value) {
    if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(value) || +value > 100000)
      throw Error("Use a recorded and a counted kg value from 0 to 100,000 with up to two decimals.");
    return +value;
  }

  function readAudit(id, group) {
    const date = group[0].date;
    if (
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      throw Error("Invalid date. Use YYYY-MM-DD.");
    const byStop = new Map();
    for (const r of group) {
      if (r.schema_version !== "2") throw Error("Use version 2 of the Case 01 export.");
      if (r.date !== date) throw Error("One audit ID contains different dates.");
      if (r.audit_scope !== "FULL") throw Error("Area check or missing full-kitchen scope.");
      if (r.audit_status !== "COMPLETE") throw Error("Incomplete audit. Finish the opening count.");
      if (r.snapshot_type !== "OPENING") throw Error("Use the opening count, not a review snapshot.");
      if (r.mode !== "Assisted")
        throw Error("Only assisted counts qualify. Blind counts lack book balances.");
      if (r.stops_expected !== "3" || r.stops_checked !== "3")
        throw Error("Verify all three stops in Case 01.");
      if (r.location_type !== "Station" || r.bol) throw Error("Use station counts before any delivery.");
      if (["counter", "family", "start_time"].some((k) => r[k] !== group[0][k]))
        throw Error("Conflicting count sessions share this ID.");
      const stop = stations.find(([name]) => name === r.ingredient);
      if (!stop) throw Error("Unknown ingredient. Use the Last Slice kitchen.");
      const [ingredient, where, pack] = stop;
      if (where !== r.where) throw Error("Wrong location for " + ingredient + ".");
      if (byStop.has(ingredient)) throw Error("Duplicate stop for " + ingredient + ".");
      const book = quantity(r.sys_kg),
        actual = quantity(r.counted_kg);
      for (const [units, kg] of [
        [r.system_units, book],
        [r.counted_units, actual],
      ]) {
        if (units && Math.abs(quantity(units) * pack - kg) > 0.005)
          throw Error(ingredient + " containers disagree with kg.");
      }
      byStop.set(ingredient, { ingredient, where, book, actual });
    }
    if (byStop.size !== stations.length)
      throw Error("Missing stops. Include all three kitchen locations.");
    return { id, date, rows: stations.map(([name]) => byStop.get(name)) };
  }

  function parse(raw) {
    const [header, ...rows] = split(raw);
    const keys = header.map((name) => name.toLowerCase());
    if (keys.includes("") || new Set(keys).size !== keys.length)
      throw Error("Blank or duplicate column name. Choose a fresh opening CSV.");
    const missing = required.find((name) => !keys.includes(name));
    if (missing) throw Error("Missing " + missing + ". Use a Case 01 version 2 opening CSV.");
    const groups = new Map(),
      audits = [],
      excluded = [];
    for (const [i, row] of rows.entries()) {
      if (row.length !== header.length)
        throw Error("Wrong number of fields in CSV record " + (i + 2) + ".");
      const record = Object.create(null);
      keys.forEach((k, j) => {
        record[k] = row[j];
      });
      const id = record.audit_id;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(record);
    }
    for (const [id, group] of groups) {
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/i.test(id)) {
        excluded.push({ id: "Unknown", reason: "Missing or invalid audit ID." });
        continue;
      }
      try {
        audits.push(readAudit(id, group));
      } catch (error) {
        excluded.push({ id, reason: error.message });
      }
    }
    return { audits, excluded };
  }
  return { parse };
})();
if (typeof module !== "undefined" && module.exports) module.exports = AccuracyImport;
