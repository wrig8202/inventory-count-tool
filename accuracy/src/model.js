/* Pure, offline inventory accuracy model. An audit is one opening, a date gets one vote.
 * All additive comparisons use hundredths of kg. Percentages are rounded by the view.
 */
const AccuracyModel = (() => {
  "use strict";
  const reader = typeof AccuracyImport === "undefined" ? require("./import.js") : AccuracyImport;
  const place = ["Walk-in cooler / Shelf A", "Dry storage / Shelf B", "Prep station / Counter"];
  const names = ["Mozzarella", "Flour", "Tomato sauce"];
  const cents = (v) => Math.round(v * 100);
  function csv(records) {
    return records
      .map((r) => r.map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"').join(","))
      .join("\r\n");
  }
  // Twenty-two consecutive openings, plus two deliberately ineligible visits.
  function exampleCSV() {
    const out = [
      [
        "Date",
        "Counter",
        "Family",
        "Mode",
        "Start_Time",
        "Count_Time",
        "Location_Type",
        "Where",
        "BOL",
        "Ingredient",
        "System_Units",
        "SYS_kg",
        "Counted_Units",
        "Counted_kg",
        "Variance_Units",
        "Variance_kg",
        "Status",
        "Extra_Flag",
        "Note",
        "Age_Days",
        "Audit_ID",
        "Audit_Scope",
        "Audit_Status",
        "Snapshot_Type",
        "Stops_Expected",
        "Stops_Checked",
        "Schema_Version",
        "Daily_Demand_kg",
      ],
    ];
    for (let i = 0; i < 22; i++) {
      const date = new Date(Date.UTC(2026, 10, 27 + i)).toISOString().slice(0, 10);
      const id = i === 21 ? "LS-SAMPLE-Assisted" : "LS-" + date;
      const book = [12, 100, i === 21 ? 0 : 6];
      const seen = [
        12 - (i % 7 === 0 ? 2 * (i / 7 + 1) : 0),
        100,
        i === 21 ? 9 : i === 3 ? 0 : i === 12 ? 3 : 6,
      ];
      for (let j = 0; j < 3; j++) {
        const u = [2, 25, 3][j],
          diff = seen[j] - book[j];
        const status =
          diff === 0 ? "MATCH" : seen[j] === 0 ? "MISSING" : book[j] === 0 ? "ADDED" : "DISCREPANCY";
        out.push([
          date,
          "Demo visitor",
          "Kitchen ingredients",
          "Assisted",
          "08:00 AM",
          "08:00 AM",
          "Station",
          place[j],
          "",
          names[j],
          book[j] / u,
          book[j],
          seen[j] / u,
          seen[j],
          diff / u,
          diff,
          status,
          "",
          "",
          "",
          id,
          "FULL",
          "COMPLETE",
          "OPENING",
          3,
          3,
          2,
          [6, 25, 3][j],
        ]);
      }
      if (i === 5)
        out.push([
          date,
          "Demo visitor",
          "Kitchen ingredients",
          "Assisted",
          "09:15 AM",
          "09:15 AM",
          "Station",
          place[0],
          "",
          names[0],
          6,
          12,
          2,
          4,
          -4,
          -8,
          "DISCREPANCY",
          "",
          "",
          "",
          "LS-AREA-1202",
          "AREA",
          "COMPLETE",
          "REVIEW",
          1,
          1,
          2,
          6,
        ]);
      if (i === 17)
        for (let j = 0; j < 3; j++) {
          const row = out[out.length - 3].slice();
          row[3] = "Blind";
          row[4] = row[5] = "09:00 AM";
          row[10] = row[11] = row[14] = row[15] = "";
          row[16] = "COUNTED";
          row[20] = "LS-BLIND-1214";
          out.push(row);
        }
    }
    return csv(out);
  }
  function prepare(files) {
    const ids = new Map(),
      dates = new Map(),
      excluded = [];
    let duplicates = 0;
    for (const data of files) {
      const parsed = reader.parse(data);
      excluded.push(...parsed.excluded);
      for (const a of parsed.audits) {
        if (ids.has(a.id)) {
          const old = ids.get(a.id);
          if (JSON.stringify(a) !== JSON.stringify(old))
            throw Error("Conflicting data for " + a.id + ". Choose one version and retry.");
          duplicates++;
          continue;
        }
        ids.set(a.id, a);
        if (!dates.has(a.date)) dates.set(a.date, []);
        dates.get(a.date).push(a);
      }
    }
    // An upload is staged. No same-day revisions are mixed or chosen implicitly.
    const groups = [...dates.entries()].sort(([a], [b]) => a.localeCompare(b));
    return { groups, duplicates, excluded };
  }
  function resolve(staged, choices = {}) {
    const days = staged.groups.map(([date, options]) => {
      if (options.length === 1) return options[0];
      const selected = options.find((a) => a.id === choices[date]);
      if (!selected) throw Error("Choose the count for " + date + ".");
      return selected;
    });
    return {
      days,
      excluded: staged.excluded,
      duplicates: staged.duplicates,
      otherVersions: staged.groups.reduce((n, [, a]) => n + a.length - 1, 0),
    };
  }
  function kind({ book, actual }) {
    return book === actual ? "Match" : !book ? "Off book" : !actual ? "Missing" : "Quantity";
  }
  function score(rows) {
    let base = 0,
      gross = 0,
      book = 0,
      actual = 0,
      matches = 0;
    for (const r of rows) {
      const b = cents(r.book),
        a = cents(r.actual);
      base += Math.max(b, a);
      gross += Math.abs(a - b);
      book += b;
      actual += a;
      matches += Number(b === a);
    }
    return {
      book: book / 100,
      actual: actual / 100,
      net: (actual - book) / 100,
      gross: gross / 100,
      base: base / 100,
      shared: (base - gross) / 100,
      pct: base ? (100 * (base - gross)) / base : null,
      matches,
      total: rows.length,
    };
  }
  function inspect(days, ix, stop = -1) {
    if (!days[ix] || !Number.isInteger(stop) || stop < -1 || stop > 2)
      throw Error("Select a valid opening and stop.");
    const d = days[ix],
      prior = days.slice(0, ix);
    const rows = d.rows
      .map((r, i) => {
        const type = kind(r);
        // Compare the same station, ingredient and finding class, even outside a chart window.
        const earlier =
          type === "Match"
            ? []
            : prior
                .filter(
                  (p) =>
                    p.rows[i].ingredient === r.ingredient &&
                    p.rows[i].where === r.where &&
                    kind(p.rows[i]) === type,
                )
                .map((p) => p.date);
        return {
          ...r,
          i,
          type,
          delta: (cents(r.actual) - cents(r.book)) / 100,
          earlier,
          repeat: earlier.length > 0,
        };
      })
      .filter((r) => stop < 0 || r.i === stop);
    const older = days[ix - 1];
    const before = older ? score(stop < 0 ? older.rows : [older.rows[stop]]) : null;
    return {
      date: d.date,
      id: d.id,
      rows,
      stats: score(rows),
      before,
      repeats: rows.filter((r) => r.repeat).length,
    };
  }
  function trend(days, ix, stop = -1, n = 22) {
    return days
      .slice(0, ix + 1)
      .slice(-n)
      .map((d, j, list) => ({
        date: d.date,
        ix: ix + 1 - list.length + j,
        ...score(stop < 0 ? d.rows : [d.rows[stop]]),
      }));
  }
  function detailCSV(days, ix, stop = -1) {
    const results = [
      [
        "Date",
        "Audit_ID",
        "Scope",
        "Ingredient",
        "Where",
        "On_file_kg",
        "Counted_kg",
        "Delta_kg",
        "Absolute_kg",
        "Finding",
        "Prior_dates_same_type",
        "Repeat",
        "Scope_agreement_pct",
        "Scope_matched",
        "Scope_stops",
      ],
    ];
    for (let i = 0; i <= ix; i++) {
      const r = inspect(days, i, stop);
      for (const row of r.rows)
        results.push([
          r.date,
          r.id,
          stop === -1 ? "Kitchen" : names[stop],
          row.ingredient,
          row.where,
          row.book,
          row.actual,
          row.delta,
          Math.abs(row.delta),
          row.type,
          row.earlier.join(" | "),
          row.repeat ? "Yes" : "No",
          r.stats.pct === null ? "" : r.stats.pct.toFixed(4),
          r.stats.matches,
          r.stats.total,
        ]);
    }
    return csv(results);
  }
  // Independent fictional tickets for the guided investigation only. No imported
  // count ever inherits these assumptions. Reported book stock is never rewritten.
  const tickets = [
    ["2026-11-27", "T-031", "07:45", "08:10", 2],
    ["2026-12-04", "T-052", "07:52", "08:12", 4],
    ["2026-12-11", "T-074", "07:48", "08:06", 6],
    ["2026-12-18", "T-095", "07:50", "08:14", 6],
  ];
  function trace(sample) {
    return tickets.map(([date, id, moved, posted, kg]) => {
      const day = sample.days.find((d) => d.date === date);
      const { book, actual } = day.rows[0];
      const expected = book - (moved < "08:00" && posted > "08:00" ? kg : 0);
      return {
        date,
        id,
        moved,
        posted,
        kg,
        book,
        actual,
        expected,
        delta: actual - book,
        residual: actual - expected,
      };
    });
  }
  return {
    names,
    place,
    prepare,
    resolve,
    kind,
    score,
    inspect,
    trend,
    detailCSV,
    exampleCSV,
    trace,
    csv,
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = AccuracyModel;
