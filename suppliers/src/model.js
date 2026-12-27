/* Twelve matched, fictional Saturday orders per vendor. Times are local minutes,
   amounts are whole kg, and monetary calculations use integer cents. */
const SupplierModel = (() => {
  "use strict";
  const offers = [
    { name: "Clover Dairy", unit: 550 },
    { name: "Bell Meadow", unit: 600 },
  ];
  const due = 480,
    defaults = { weeks: 12, cutoff: 735, fee: 1200, spot: 900 };
  const sample = {
    auditId: "LS-SAMPLE-Assisted",
    gate: 705,
    posted: 720,
    ordered: 8,
    received: 6,
    missed: 0,
  };
  // Gate time and actual kg. The final Clover row is supplied by Case 04.
  const records = [
    [
      [466, 8],
      [473, 6],
      [478, 8],
      [468, 10],
      [475, 6],
      [479, 8],
      [480, 8],
      [469, 8],
      [478, 6],
      [470, 8],
      [474, 6],
    ],
    [
      [473, 8],
      [476, 8],
      [455, 8],
      [479, 8],
      [478, 8],
      [500, 8],
      [466, 8],
      [475, 8],
      [510, 6],
      [469, 8],
      [478, 8],
      [475, 8],
    ],
  ];
  const clock = (t) =>
    (Math.floor(t / 60) % 12 || 12) + ":" + String(t % 60).padStart(2, "0") + (t < 720 ? " AM" : " PM");
  const money = (c) => (c < 0 ? "−" : "") + "$" + (Math.abs(c) / 100).toFixed(2);
  const date = (i) => new Date(Date.UTC(2026, 9, 3 + 7 * i)).toISOString().slice(0, 10);
  const label = (i) =>
    new Date(date(i) + "T12:00:00Z").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const pct = (a, b) => ((100 * a) / b).toFixed(1).replace(/\.0$/, "") + "%";
  function analyze(i, options = {}, shift = sample) {
    const { weeks, cutoff, fee, spot } = { ...defaults, ...options };
    if (
      ![0, 1].includes(i) ||
      ![4, 8, 12].includes(weeks) ||
      ![495, 540, 735, 780].includes(cutoff) ||
      !Number.isInteger(fee) ||
      fee < 0 ||
      fee > 3000 ||
      !Number.isInteger(spot) ||
      spot < 600 ||
      spot > 1600
    )
      throw Error("Check the purchasing assumptions.");
    const source = records[i].slice();
    if (i === 0) source.push([shift.gate, shift.received]);
    const offer = offers[i];
    let net = 0;
    const rows = source
      .map(([gate, received], j) => {
        const isShift = !i && j === 11;
        const id = isShift ? "DEMO-01" : (i ? "BM-" : "CD-") + String(j + 1).padStart(2, "0");
        const posted = isShift ? shift.posted : gate + 15;
        const ordered = isShift ? shift.ordered : 8;
        const delta = received - ordered,
          short = Math.max(0, -delta),
          full = delta >= 0,
          onTime = gate <= due;
        const used = posted <= cutoff ? Math.min(received, ordered) : 0;
        const backup = ordered - used,
          charge = used * offer.unit + backup * spot + (backup ? fee : 0);
        return {
          id,
          j,
          date: date(j),
          gate,
          posted,
          ordered,
          received,
          delta,
          short,
          onTime,
          full,
          otif: onTime && full,
          used,
          backup,
          charge,
          source: isShift ? shift.auditId : "Simulation",
        };
      })
      .slice(-weeks)
      .map((r) => ({ ...r, balance: (net += r.delta) }));
    const sum = (field) => rows.reduce((total, r) => total + Number(r[field]), 0);
    const ordered = sum("ordered"),
      deal = offer.unit * ordered;
    const trips = rows.filter((r) => r.backup).length;
    const counts = rows.filter((r) => r.short).length;
    return {
      ...offer,
      i,
      rows,
      weeks,
      ordered,
      received: sum("received"),
      net,
      short: sum("short"),
      counts,
      fill: ordered - sum("short"),
      onTime: sum("onTime"),
      full: sum("full"),
      otif: sum("otif"),
      trips,
      deal,
      backup: sum("backup"),
      used: sum("used"),
      total: sum("charge"),
      extras: sum("charge") - deal,
      longest: Math.max(
        ...rows.map((r, k) => {
          let n = 0;
          while (rows[k] && rows[k--].short > 0) n++;
          return n;
        }),
      ),
    };
  }
  function compare(opts = {}, shift = sample) {
    const settings = { ...defaults, ...opts };
    const vendors = [analyze(0, settings, shift), analyze(1, settings, shift)];
    const [a, b] = vendors,
      delta = a.total - b.total,
      trips = a.trips - b.trips;
    const tie = trips ? settings.fee - delta / trips : null;
    return { vendors, delta, tie, settings, winner: delta === 0 ? null : delta > 0 ? 1 : 0 };
  }
  function csv(report) {
    const { vendors, settings: s } = report;
    const rows = [
      [
        "Supplier",
        "Saturday",
        "Order",
        "Evidence",
        "Gate_due",
        "Gate_scan",
        "Available",
        "Ordered_kg",
        "Received_kg",
        "Net_kg",
        "Running_balance_kg",
        "Short_kg",
        "On_time",
        "In_full",
        "OTIF",
        "Prep_cutoff",
        "Usable_for_order_kg",
        "Backup_kg",
        "Supplier_USD_kg",
        "Backup_USD_kg",
        "Trip_USD",
        "Modeled_total_USD",
      ],
    ];
    for (const v of vendors)
      for (const r of v.rows)
        rows.push([
          v.name,
          r.date,
          r.id,
          r.source,
          clock(due),
          clock(r.gate),
          clock(r.posted),
          r.ordered,
          r.received,
          r.delta,
          r.balance,
          r.short,
          ...[r.onTime, r.full, r.otif].map((t) => (t ? "Yes" : "No")),
          clock(s.cutoff),
          r.used,
          r.backup,
          ...[v.unit, s.spot, r.backup ? s.fee : 0, r.charge].map((n) => (n / 100).toFixed(2)),
        ]);
    return rows
      .map((row) => row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(","))
      .join("\r\n");
  }
  return { offers, due, defaults, sample, date, label, clock, pct, money, analyze, compare, csv };
})();
if (typeof module !== "undefined" && module.exports) module.exports = SupplierModel;
