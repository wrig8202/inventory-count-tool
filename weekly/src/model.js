/* The Friday Effect. All quantities are fictional whole kilos.
   Week zero begins on Sunday, Jan 3, 2027. A filing covers 21 delivery days. */
const WeeklyModel = (() => {
  "use strict";
  const date = (j) => new Date(Date.UTC(2027, 0, 3 + j)).toISOString().slice(0, 10);
  const label = (d) =>
    new Date(d + "T12:00:00Z").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const items = [
    { name: "Mozzarella", pack: 2, opening: 8, suppliers: ["Clover Dairy", "Bell Meadow"] },
    { name: "Flour", pack: 25, opening: 25, suppliers: ["Field Mill"] },
    { name: "Tomato sauce", pack: 6, opening: 6, suppliers: ["Red Row", "Orchard Foods"] },
  ];
  const sum = (a) => a.reduce((n, v) => n + v, 0);
  const each = (f, n = 7) => Array.from({ length: n }, (_, i) => f(i));
  const baseline = [
    {
      lots: [
        [0, 0, 8, 0, 0, 8, 0],
        [0, 8, 0, 0, 0, 0, 8],
      ],
      need: [4, 4, 4, 4, 4, 6, 6],
    },
    { lots: [[0, 25, 0, 25, 0, 25, 0]], need: [5, 10, 10, 10, 10, 15, 15] },
    {
      lots: [
        [0, 6, 0, 0, 0, 6, 0],
        [0, 0, 0, 6, 0, 0, 0],
      ],
      need: [2, 2, 2, 2, 2, 4, 4],
    },
  ];
  function period(issue) {
    if (!Number.isInteger(issue) || issue < 0 || issue > 3)
      throw RangeError("Choose a Wednesday filing.");
    return { issue: date(7 * issue - 4), dates: each((j) => date(7 * issue + j), 21) };
  }
  function overlap() {
    const a = period(0),
      b = period(1);
    return a.dates.filter((d) => b.dates.includes(d));
  }
  function snapshot(issue, w, i) {
    const info = period(issue),
      dates = each((j) => date(7 * w + j));
    if (!items[i] || !Number.isInteger(w) || !dates.every((d) => info.dates.includes(d)))
      throw RangeError("Week is outside this filing.");
    const lots = baseline[i].lots.map((a) => a.slice());
    let need = baseline[i].need.slice();
    if (issue >= 1 && w === 1) {
      // Same mozzarella contract, same total. Flour rises with the prep plan.
      if (i === 0) {
        lots[0][2] = 0;
        lots[0][5] = 16;
      }
      if (i === 1) {
        lots[0][5] += 25;
        need[5] += 25;
      }
      if (i === 2) {
        lots[0][5] = 0;
        lots[1][5] = 6;
      }
    }
    if (issue >= 1 && w === 2) {
      if (i === 0) {
        lots[0][5] += issue === 1 ? 8 : 4;
        need[5] += issue === 1 ? 8 : 4;
      }
      if (i === 1) {
        lots[0][5] += 25;
        need = issue === 1 ? null : [5, 10, 10, 10, 10, 40, 15];
      }
      if (i === 2) {
        lots[0][1] = 0;
        lots[0][5] = 12;
      }
    }
    return { issue: info.issue, dates, lots, need, orders: each((j) => sum(lots.map((a) => a[j]))) };
  }
  const filed = (w, i) => snapshot(w, w, i).orders;
  function compare(w = 1, i = 0) {
    if (![1, 2].includes(w) || !Number.isInteger(i) || !items[i])
      throw RangeError("Choose a shared week and ingredient.");
    const old = snapshot(0, w, i),
      now = snapshot(1, w, i);
    const change = (a, b) => each((j) => b[j] - a[j]);
    const deltas = change(old.orders, now.orders),
      net = sum(deltas);
    const demand = old.need && now.need ? change(old.need, now.need) : null;
    const supplierChange = now.lots.map((x, k) => change(old.lots[k], x));
    const shift = Math.min(sum(deltas.filter((n) => n > 0)), -sum(deltas.filter((n) => n < 0))) || 0;
    const allocation = each(
      (j) => (sum(supplierChange.map((a) => Math.abs(a[j]))) - Math.abs(deltas[j])) / 2,
    );
    const kind =
      net !== 0 ? "Volume" : shift ? "Timing" : sum(allocation) ? "Supplier split" : "Unchanged";
    return {
      w,
      i,
      item: items[i],
      old,
      now,
      deltas,
      net,
      demand,
      shift,
      supplierChange,
      allocation,
      kind,
    };
  }
  function project(opening, arrivals, need) {
    if (!need) return null;
    let net = opening;
    const close = each((j) => (net += arrivals[j] - need[j]));
    const unmet = Math.max(0, -Math.min(...close)),
      first = close.findIndex((n) => n < 0);
    return { close, unmet, first };
  }
  function replay(c, moved = 0, opening = c.item.opening) {
    const { item, old, now } = c;
    if (
      !Number.isInteger(opening) ||
      opening < 0 ||
      opening > item.opening * 3 ||
      !Number.isInteger(moved) ||
      moved < 0 ||
      moved > now.orders[5] ||
      moved % item.pack
    )
      throw RangeError("Use whole packs and the selected plan’s available stock.");
    const trial = now.orders.slice();
    trial[5] -= moved;
    trial[2] += moved;
    // Both schedules face the SAME most recent consumption plan.
    const run = (x) => project(opening, x, now.need);
    const options = each((k) => k * item.pack, now.orders[5] / item.pack + 1);
    const minimum = now.need
      ? (options.find((q) => {
          const deliveries = now.orders.slice();
          deliveries[2] += q;
          deliveries[5] -= q;
          return run(deliveries).unmet === 0;
        }) ?? null)
      : null;
    return {
      moved,
      opening,
      trial,
      original: run(old.orders),
      latest: run(now.orders),
      proposal: run(trial),
      minimum,
    };
  }
  function csv(rows) {
    return rows
      .map((row) => row.map((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"').join(","))
      .join("\r\n");
  }
  function exportPlan(c, r) {
    const { item, old, now } = c;
    const cols = [
      "Ingredient",
      "Delivery_date",
      "Prior_issue",
      "Revised_issue",
      "Earlier_kg",
      "Revised_kg",
      "Change_kg",
      "Earlier_demand_kg",
      "Revised_demand_kg",
      "Demand_change_kg",
      "Opening_week_kg",
      "Trial_order_kg",
      "Revised_projected_close_kg",
      "Trial_projected_close_kg",
      ...item.suppliers.flatMap((n) => [n + "_earlier_kg", n + "_revised_kg"]),
    ];
    return csv([
      cols,
      ...each((j) => [
        item.name,
        now.dates[j],
        old.issue,
        now.issue,
        old.orders[j],
        now.orders[j],
        c.deltas[j],
        old.need?.[j],
        now.need?.[j],
        c.demand?.[j],
        r.proposal ? r.opening : null,
        r.proposal ? r.trial[j] : null,
        r.latest?.close[j],
        r.proposal?.close[j],
        ...item.suppliers.flatMap((_, k) => [old.lots[k][j], now.lots[k][j]]),
      ]),
    ]);
  }
  function archive() {
    const rows = [
      [
        "Issue",
        "Delivery_date",
        "Ingredient",
        "Total_order_kg",
        "Planned_use_kg",
        "Supplier_1",
        "Supplier_1_kg",
        "Supplier_2",
        "Supplier_2_kg",
      ],
    ];
    for (let k = 0; k < 4; k++)
      for (let w = k; w < k + 3; w++)
        items.forEach((item, i) => {
          const s = snapshot(k, w, i);
          s.dates.forEach((d, j) =>
            rows.push([
              s.issue,
              d,
              item.name,
              s.orders[j],
              s.need?.[j],
              item.suppliers[0],
              s.lots[0][j],
              item.suppliers[1],
              s.lots[1]?.[j],
            ]),
          );
        });
    return csv(rows);
  }
  return {
    date,
    label,
    days,
    items,
    sum,
    period,
    overlap,
    snapshot,
    filed,
    compare,
    project,
    replay,
    csv,
    exportPlan,
    archive,
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = WeeklyModel;
